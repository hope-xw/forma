import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { AdapterImageAttachment } from "../src/agent/adapters";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export interface HarnessMcpToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface HarnessMcpExecutor {
  listTools(): HarnessMcpToolSpec[];
  executeTool(
    call: { id: string; name: string; arguments: string },
    step: number,
    signal: AbortSignal,
  ): Promise<{
    result: Record<string, unknown>;
    ok: boolean;
    status: "ok" | "warning" | "error";
    summary: string;
    mutatedCanvas: boolean;
    imageAttachment?: AdapterImageAttachment;
    error?: string;
  }>;
}

interface HarnessMcpToolEvent {
  phase: "start" | "end";
  name: string;
  callId: string;
  step: number;
  summary?: string;
  ok?: boolean;
  status?: "ok" | "warning" | "error";
  error?: string;
  durationMs?: number;
}

interface SessionOptions {
  signal?: AbortSignal;
  onToolEvent?: (event: HarnessMcpToolEvent) => void;
}

interface HarnessMcpSession {
  runId: string;
  executor: HarnessMcpExecutor;
  signal: AbortSignal;
  onToolEvent?: SessionOptions["onToolEvent"];
  step: number;
  // The live document and browser bridge must observe the same mutation order.
  pending: Promise<void>;
}

export class HarnessMcpSessionRegistry {
  private readonly sessions = new Map<Buffer, HarnessMcpSession>();

  register(
    runId: string,
    executor: HarnessMcpExecutor,
    options: SessionOptions = {},
  ) {
    const token = randomBytes(32).toString("hex");
    const key = Buffer.from(token);
    const controller = new AbortController();
    this.sessions.set(key, {
      runId,
      executor,
      signal: controller.signal,
      onToolEvent: options.onToolEvent,
      step: 0,
      pending: Promise.resolve(),
    });
    const unregister = () => {
      options.signal?.removeEventListener("abort", unregister);
      this.sessions.delete(key);
      key.fill(0);
      controller.abort();
    };
    if (options.signal?.aborted) unregister();
    else options.signal?.addEventListener("abort", unregister, { once: true });
    return { token, unregister };
  }

  resolve(bearerHeader?: string) {
    const match = /^Bearer ([0-9a-f]{64})$/i.exec(bearerHeader ?? "");
    if (!match) return undefined;
    const candidate = Buffer.from(match[1]);
    for (const [key, session] of this.sessions) {
      if (timingSafeEqual(key, candidate)) return session;
    }
    return undefined;
  }
}

const READ_ONLY_HARNESS_TOOLS = new Set([
  "inspect_layout",
  "capture_screenshot",
  "resolve_icon",
  "resolve_visual_asset",
  "web_search",
  "fetch_reference",
  "activate_skill",
  "read_skill_resource",
  "search_skill_resources",
  "get_library_playbook",
  "search_library_components",
  "search_project_episodes",
  "get_episode_details",
  "search_stock_images",
  "search_nodes",
  "get_node_details",
]);

export function createHarnessMcpServer(
  session: HarnessMcpSession,
  version = "1.0.0",
) {
  const server = new McpServer({ name: "forma-harness", version });
  for (const {
    name,
    description,
    parameters,
  } of session.executor.listTools()) {
    const inputSchema = z.fromJSONSchema({ type: "object", ...parameters });
    const annotations = {
      readOnlyHint: READ_ONLY_HARNESS_TOOLS.has(name),
      destructiveHint: false,
      openWorldHint: name === "web_search" || name === "fetch_reference",
    };
    server.registerTool(
      name,
      { description, inputSchema, annotations },
      (args, ctx) => {
        const signal = AbortSignal.any([session.signal, ctx.mcpReq.signal]);
        const call = {
          id: randomUUID(),
          name,
          arguments: JSON.stringify(args),
        };
        const execute = async () => {
          signal.throwIfAborted();
          const event = { name, callId: call.id, step: ++session.step };
          const start = performance.now();
          session.onToolEvent?.({ ...event, phase: "start" });
          let outcome: Awaited<ReturnType<HarnessMcpExecutor["executeTool"]>>;
          let text: string;
          try {
            signal.throwIfAborted();
            outcome = await session.executor.executeTool(
              call,
              event.step,
              signal,
            );
            text = JSON.stringify(outcome.result);
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            session.onToolEvent?.({
              ...event,
              phase: "end",
              ok: false,
              status: "error",
              summary: message,
              error: message,
              durationMs: Math.round(performance.now() - start),
            });
            throw error;
          }
          session.onToolEvent?.({
            ...event,
            phase: "end",
            ok: outcome.ok,
            status: outcome.status,
            summary: outcome.summary,
            error: outcome.error,
            durationMs: Math.round(performance.now() - start),
          });
          return {
            content: [
              { type: "text" as const, text },
              ...(outcome.imageAttachment
                ? [
                    {
                      type: "image" as const,
                      data: outcome.imageAttachment.dataUrl.slice(
                        outcome.imageAttachment.dataUrl.indexOf(",") + 1,
                      ),
                      mimeType: outcome.imageAttachment.mimeType,
                    },
                  ]
                : []),
            ],
            ...(outcome.ok ? {} : { isError: true }),
          };
        };
        const result = session.pending.then(execute);
        session.pending = result.then(
          () => {},
          () => {},
        );
        return result;
      },
    );
  }
  return server;
}
