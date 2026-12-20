import { z } from "zod";
import {
  pairSchema,
  syncSchema,
  SessionEndedError,
  type BridgePort,
  type Pair,
} from "../application/ports/bridge";

const route = "/api/agent/sessions";
function auth(pair: Pair) {
  return { Authorization: "Bearer " + pair.key, "X-Forma-Editor": pair.editor };
}

async function responseError(response: Response) {
  const payload = z
    .object({ error: z.string() })
    .safeParse(await response.json().catch(() => null));
  return payload.success
    ? payload.data.error
    : `本机服务请求失败（${response.status}）`;
}

export const externalSession: BridgePort = {
  origin: () => window.location?.origin,
  async connect(initial) {
    const response = await fetch(route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...initial,
        approvalMode: "review",
        writeEnabled: true,
        persistent: true,
      }),
    });
    if (!response.ok) throw new Error(await responseError(response));
    return pairSchema.parse(await response.json());
  },
  async close(pair) {
    const response = await fetch(route, {
      method: "DELETE",
      headers: auth(pair),
      keepalive: true,
    });
    if (!response.ok && response.status !== 401)
      throw new Error(await responseError(response));
  },
  async sync(pair, changes, legacy, signal) {
    const headers = auth(pair);
    const proposal = () => fetch(route + "/proposal", { headers, signal });
    let response = legacy
      ? await proposal()
      : await fetch(route + "/sync", {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(changes),
          signal,
        });
    // Servers predating workspace sync only understand the proposal endpoint.
    if (!legacy && response.status === 400 && !signal.aborted) {
      const detail = await responseError(response.clone());
      if (
        detail === "会话操作无效" ||
        (!pair.approvalMode && pair.writeEnabled === undefined)
      ) {
        signal.throwIfAborted();
        response = await proposal();
        legacy = true;
      }
    }
    if (!response.ok) {
      const detail = await responseError(response);
      if (response.status === 401 || detail.includes("会话已结束"))
        throw new SessionEndedError(detail);
      throw new Error(detail);
    }
    return { data: syncSchema.parse(await response.json()), legacy };
  },
  async send(pair, command) {
    const path =
      command.kind === "ack"
        ? "/proposal/ack"
        : "/tasks/" + encodeURIComponent(command.taskId) + "/" + command.kind;
    const body =
      command.kind === "ack"
        ? { proposalId: command.proposalId, status: command.status }
        : command.kind === "complete"
          ? { document: command.document, note: command.note }
          : { reason: command.reason };
    const response = await fetch(route + path, {
      method: "POST",
      headers: { ...auth(pair), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(await responseError(response));
  },
};
