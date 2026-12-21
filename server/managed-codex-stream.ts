import type { ManagedCliParsedEvent } from "./managed-cli-events";

type Row = Record<string, unknown>;
function obj(v: unknown): Row {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {};
}
function str(v: unknown) {
  return typeof v === "string" ? v : "";
}

// Keep the old exec transport for unknown wrappers and older installations.
// 0.171 is the local protocol baseline for the validated ephemeral sandbox.
export class CodexStdioUnavailable extends Error {}
export function supportsCodexStream(version?: string) {
  const parts = /^codex-cli (\d+)\.(\d+)\./.exec(version ?? "");
  return !!parts && (Number(parts[1]) > 0 || Number(parts[2]) >= 171);
}

export function codexStdioArgs(exec: string[], webSearchEnabled?: boolean) {
  // Inherit the exact same per-run Forma MCP URL, token env name and tool policy.
  const config = exec.flatMap((arg, i) =>
    arg === "-c" ? [arg, exec[i + 1]] : [],
  );
  return [
    "app-server",
    "--listen",
    "stdio://",
    ...config,
    "-c",
    'sandbox_mode="read-only"',
    "-c",
    'approval_policy="never"',
    "-c",
    "features.apps=false",
    "-c",
    "features.plugins=false",
    "-c",
    "features.shell_tool=false",
    "-c",
    "features.multi_agent=false",
    ...(!webSearchEnabled ? ["-c", 'web_search="disabled"'] : []),
  ];
}

/** One child per run. Only emit public answer deltas for its own thread and turn.
 * No approvals, reasoning, shell output, raw tool arguments or server-side prompts
 * are forwarded. Do not fall back after dispatch: a retry might apply edits twice.
 */
export function codexStdioSession(input: {
  send: (row: Row) => void;
  cwd: string;
  prompt: string;
  model?: string;
  onModelFallback?: (model: string) => void;
  ready?: () => void;
  // A schema-bound worker gets no editor registration and must verify that all
  // inherited MCP servers are disabled before sending any design material.
  structured?: {
    schema: object;
    onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void;
  };
}) {
  let awaiting = 1,
    thread = "",
    turn = "",
    done = false;
  const text = new Map<string, string>();
  let finalText: string | undefined;
  let dispatched = false;
  let configured = "";
  const worker = input.structured;
  const startThread = (extra: Row = {}) =>
    request(2, "thread/start", {
      ephemeral: true,
      cwd: input.cwd,
      sandbox: "read-only",
      approvalPolicy: "never",
      model: input.model,
      ...extra,
    });
  const completed = new Set<string>();
  const request = (id: number, method: string, params: Row) => {
    awaiting = id;
    input.send({ id, method, params });
  };
  const dispatch = (model?: string) => {
    dispatched = true;
    request(3, "turn/start", {
      threadId: thread,
      input: [{ type: "text", text: input.prompt }],
      effort: worker ? "low" : "medium",
      ...(worker && { outputSchema: worker.schema }),
      ...(model ? { model } : {}),
    });
  };
  const fail = (error: unknown) => {
    throw new Error(str(obj(error).message) || "Codex 未能完成本轮设计");
  };
  return {
    start() {
      request(1, "initialize", {
        clientInfo: { name: "forma", version: "1.0.0" },
        capabilities: { experimentalApi: false },
      });
    },
    get dispatched() {
      return dispatched;
    },
    get done() {
      return done;
    },
    parse(row: Row): ManagedCliParsedEvent[] {
      if (done) return [];
      if (row.method && row.id != null) {
        // The client never grants an interactive permission/elicitation request.
        input.send({
          id: row.id,
          error: {
            code: -32601,
            message: "Unsupported request in Forma read-only session",
          },
        });
        return [];
      }
      if (row.id != null) {
        if (!awaiting || row.id !== awaiting) return [];
        if (awaiting === 4) {
          // No prompt has left the editor yet. Only use an advertised default
          // when a complete first-party list excludes the inherited model.
          const list = obj(row.result);
          const choices = Array.isArray(list.data) ? list.data.map(obj) : [];
          const fallback = choices.find(
            (m) => m.isDefault === true && !m.hidden,
          );
          const model = str(fallback?.model);
          if (worker) {
            if (row.error || list.nextCursor || !model)
              throw new CodexStdioUnavailable("未确认 Codex 默认模型");
            dispatch(model);
            return [];
          }
          if (
            !row.error &&
            !list.nextCursor &&
            model &&
            !choices.some((m) => m.model === configured || m.id === configured)
          ) {
            input.onModelFallback?.(model);
            dispatch(model);
          } else dispatch();
          return [];
        }
        if (row.error) {
          if (
            !dispatched &&
            [-32601, -32602].includes(Number(obj(row.error).code))
          )
            throw new CodexStdioUnavailable("Codex 不支持本版会话接口");
          fail(row.error);
        }
        const result = obj(row.result);
        if (awaiting === 1) {
          input.send({ method: "initialized", params: {} });
          if (worker)
            request(5, "mcpServerStatus/list", { detail: "toolsAndAuthOnly" });
          else startThread();
        } else if (awaiting === 5 || awaiting === 6) {
          if (!Array.isArray(result.data) || result.nextCursor)
            throw new CodexStdioUnavailable("未确认 Codex 工具状态");
          const servers = result.data.map(obj);
          if (awaiting === 5) {
            const names = servers.map((s) => str(s.name));
            if (names.some((name) => !/^[A-Za-z0-9_-]{1,128}$/.test(name)))
              throw new CodexStdioUnavailable("无法停用本机工具");
            startThread({
              modelProvider: "openai",
              baseInstructions:
                "You are a Forma design worker. Return only the requested JSON. No tools, files, external requests or commentary.",
              config: {
                mcp_servers: Object.fromEntries(
                  names.map((name) => [name, { enabled: false }]),
                ),
              },
            });
          } else {
            if (
              servers.some(
                (s) =>
                  s.runtimeStatus !== "disabled" ||
                  !s.tools ||
                  typeof s.tools !== "object" ||
                  Array.isArray(s.tools) ||
                  Object.keys(s.tools).length,
              )
            )
              throw new CodexStdioUnavailable("Codex 未停用全部工具");
            request(4, "model/list", { includeHidden: true });
          }
        } else if (awaiting === 2) {
          const sandbox = obj(result.sandbox),
            info = obj(result.thread);
          thread = str(info.id);
          if (
            !thread ||
            info.ephemeral !== true ||
            sandbox.type !== "readOnly" ||
            sandbox.networkAccess !== false ||
            result.approvalPolicy !== "never" ||
            result.cwd !== input.cwd
          )
            throw new Error(
              "Codex 未确认临时只读会话及网络限制，未发送设计需求",
            );
          configured = str(result.model);
          if (worker) {
            if (
              result.modelProvider !== "openai" ||
              !Array.isArray(result.instructionSources) ||
              result.instructionSources.length
            )
              throw new CodexStdioUnavailable("未确认 Codex 独立工作环境");
            request(6, "mcpServerStatus/list", { threadId: thread });
          } else if (
            !input.model &&
            result.modelProvider === "openai" &&
            /^gpt-/.test(configured)
          )
            request(4, "model/list", { includeHidden: true });
          else dispatch();
        } else {
          const id = str(obj(result.turn).id);
          if (!id || (turn && id !== turn))
            throw new Error("Codex 返回了不匹配的任务标识");
          turn = id;
          awaiting = 0;
          input.ready?.();
        }
        return [];
      }
      const p = obj(row.params);
      if (!thread || p.threadId !== thread) return [];
      if (row.method === "turn/started" && awaiting === 3 && !turn)
        turn = str(obj(p.turn).id);
      if (!turn || (p.turnId ?? obj(p.turn).id) !== turn) return [];
      if (row.method === "turn/completed") {
        const end = obj(p.turn);
        if (end.status !== "completed") fail(end.error);
        done = true;
        return [finalText ? { kind: "done", finalText } : { kind: "done" }];
      }
      if (row.method === "error" && p.willRetry === false) fail(p.error);
      if (worker && row.method === "thread/tokenUsage/updated") {
        const { inputTokens, outputTokens } = obj(obj(p.tokenUsage).total);
        if (
          typeof inputTokens === "number" &&
          Number.isSafeInteger(inputTokens) &&
          inputTokens >= 0 &&
          typeof outputTokens === "number" &&
          Number.isSafeInteger(outputTokens) &&
          outputTokens >= 0
        )
          worker.onUsage?.({ inputTokens, outputTokens });
        return [];
      }
      const item = obj(p.item);
      if (row.method === "item/agentMessage/delta") {
        const id = str(p.itemId),
          value = str(p.delta);
        if (!id || !value || completed.has(id)) return [];
        text.set(id, (text.get(id) ?? "") + value);
        return [{ kind: "text_delta", text: value }];
      }
      if (row.method !== "item/started" && row.method !== "item/completed")
        return [];
      const id = str(item.id);
      if (!id || completed.has(id)) return [];
      const end = row.method === "item/completed";
      if (end) completed.add(id);
      if (item.type === "agentMessage" && end) {
        const full = str(item.text),
          seen = text.get(id) ?? "";
        // Commentary is useful while drawing. Keep only the explicit final
        // answer in conversation history when the CLI distinguishes phases.
        if (
          (item.phase === "final_answer" || (worker && item.phase == null)) &&
          full
        )
          finalText = full;
        text.delete(id);
        const tail = full.startsWith(seen) ? full.slice(seen.length) : "";
        return tail ? [{ kind: "text_delta", text: tail }] : [];
      }
      if (
        !worker &&
        item.type === "mcpToolCall" &&
        item.server === "forma" &&
        item.tool
      ) {
        const name = "mcp__forma__" + str(item.tool);
        if (!end) return [{ kind: "tool_start", callId: id, name }];
        const ok =
          item.status === "completed" &&
          !item.error &&
          !obj(item.result).isError;
        return [
          {
            kind: "tool_result",
            callId: id,
            name,
            ok,
            summary: ok ? "设计工具已返回" : "设计工具调用未完成",
          },
        ];
      }
      return [];
    },
  };
}
