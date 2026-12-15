import { cliEnvironment } from "./cli-environment";
import {
  execFile,
  spawn,
  type ChildProcessByStdio,
  type SpawnOptions,
} from "node:child_process";
import { constants } from "node:fs";
import {
  access,
  mkdtemp,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import {
  CodexStdioUnavailable,
  codexStdioArgs,
  codexStdioSession,
  supportsCodexStream,
} from "./managed-codex-stream";
import { managedTextStream, safeCliText } from "./managed-text-stream";
import type {
  HarnessStreamEvent,
  DesignTaskPlan,
} from "../src/agent/harness/types";
import type {
  HarnessMcpExecutor,
  HarnessMcpSessionRegistry,
} from "./mcp-harness-tools";

export type ManagedCliId = "claude" | "codex" | "opencode" | "dsh";
export interface DetectedManagedCli {
  id: ManagedCliId;
  name: string;
  installed: boolean;
  executablePath?: string;
  version?: string;
  supportsMcp: boolean;
  supportsWebSearch: boolean;
  installHint: string;
}

const cliInfo = {
  claude: {
    name: "Claude Code",
    installHint: "安装 Claude Code 并运行 claude 登录。",
  },
  codex: {
    name: "Codex CLI",
    installHint: "安装 @openai/codex 并运行 codex login。",
  },
  opencode: {
    name: "OpenCode",
    installHint: "安装 opencode-ai 并运行 opencode auth login。",
  },
  dsh: {
    name: "DeepSeek CLI",
    installHint: "安装 @deepseek-ai/dsh 并配置 DeepSeek 凭据。",
  },
};

interface DetectOptions {
  filesystemOnly?: boolean;
  env?: NodeJS.ProcessEnv;
  probePaths?: Partial<Record<ManagedCliId, string[]>>;
}

async function detectCli(
  id: ManagedCliId,
  options: DetectOptions,
): Promise<DetectedManagedCli> {
  const env = options.env ?? process.env;
  const homeDir = env.HOME || homedir();
  const dirs = [
    ...(env.PATH ?? "").split(path.delimiter).filter(path.isAbsolute),
    path.join(homeDir, ".local/bin"),
    path.join(homeDir, ".opencode/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(homeDir, ".npm-global/bin"),
    path.join(homeDir, ".bun/bin"),
    ...(id === "codex" ? ["/Applications/Codex.app/Contents/Resources"] : []),
  ];
  const candidates = new Set([
    ...(options.probePaths?.[id] ?? []),
    ...dirs.map((dir) => path.join(dir, id)),
  ]);
  const info = {
    id,
    ...cliInfo[id],
    supportsMcp: true,
    supportsWebSearch: true,
  };
  for (const executablePath of candidates) {
    try {
      await access(executablePath, constants.X_OK);
      if (!(await stat(executablePath)).isFile()) continue;
    } catch {
      continue;
    }
    if (options.filesystemOnly)
      return { ...info, installed: true, executablePath };
    const version = await new Promise<string | undefined>((resolve) => {
      execFile(
        executablePath,
        ["--version"],
        {
          env: cliEnvironment(env),
          timeout: 2000,
          killSignal: "SIGKILL",
          maxBuffer: 16384,
        },
        (error, stdout, stderr) => {
          const line = stripVTControlCharacters(stdout.trim() || stderr.trim())
            .trim()
            .split(/\r?\n/)[0];
          resolve(!error && line ? line.slice(0, 200) : undefined);
        },
      );
    });
    return { ...info, installed: true, executablePath, version };
  }
  return { ...info, installed: false };
}

export function detectManagedClis(
  options: DetectOptions = {},
): Promise<DetectedManagedCli[]> {
  return Promise.all(
    (["claude", "codex", "opencode", "dsh"] as const).map((id) =>
      detectCli(id, options),
    ),
  );
}

interface InvocationInput {
  afterPageTool?: (
    step: number,
    signal: AbortSignal,
    tool: "set_design_plan" | "finish_artboard",
  ) => Promise<{ parallelPages: string; plan?: DesignTaskPlan } | undefined>;
  cliId: ManagedCliId;
  executablePath: string;
  mcpUrl: string;
  tokenEnvVar: string;
  prompt: string;
  systemPrompt: string;
  webSearchEnabled?: boolean;
  tempDir: string;
  model?: string;
  cwd?: string;
}
interface Invocation {
  command: string;
  args: string[];
  stdin: string;
  plainOutput: boolean;
  envPatch: Record<string, string>;
  tempFiles: string[];
}

function loopbackEndpoint(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Harness MCP 地址必须使用本机 HTTP 回环地址");
  return new URL("/mcp/harness", url.origin).href;
}

// The official npm launcher uses a Cordis headless profile. Stream-json
// distributions expose the Claude-compatible --mcp-config interface instead.
async function isHeadlessDsh(command: string) {
  try {
    const root = path.dirname(path.dirname(await realpath(command)));
    const manifest: unknown = JSON.parse(
      await readFile(path.join(root, "package.json"), "utf8"),
    );
    return record(manifest).name === "@deepseek-ai/dsh";
  } catch {
    return false;
  }
}

async function invocation(
  input: InvocationInput,
  token?: string,
): Promise<Invocation> {
  const { cliId, executablePath, tokenEnvVar, model } = input;
  let command = executablePath;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tokenEnvVar))
    throw new Error("无效的令牌环境变量名");
  const url = loopbackEndpoint(input.mcpUrl);
  const prompt = [input.systemPrompt, input.prompt]
    .filter(Boolean)
    .join("\n\n");
  let stdin = prompt;
  let plainOutput = false;
  const modelArgs = model ? ["-m", model] : [];
  const tempFiles: string[] = [];
  const envPatch: Record<string, string> = {};
  async function config(name: string, contents: unknown) {
    const file = path.join(input.tempDir, name);
    await writeFile(file, JSON.stringify(contents), {
      flag: "wx",
      mode: 0o600,
    });
    tempFiles.push(file);
    return file;
  }
  let args: string[];
  if (cliId === "codex") {
    args = [
      "exec",
      "--json",
      "--skip-git-repo-check",
      "-s",
      "read-only",
      "-c",
      'model_reasoning_effort="medium"',
      "-c",
      "mcp_servers.forma.url=" + JSON.stringify(url),
      "-c",
      "mcp_servers.forma.bearer_token_env_var=" + JSON.stringify(tokenEnvVar),
      "-c",
      'mcp_servers.forma.default_tools_approval_mode="approve"',
      ...(input.afterPageTool
        ? ["-c", "mcp_servers.forma.tool_timeout_sec=180"]
        : []),
      ...modelArgs,
      "-",
    ];
  } else if (cliId === "opencode") {
    const headers = {
      Authorization: "Bearer " + (token ?? "{env:" + tokenEnvVar + "}"),
    };
    envPatch.OPENCODE_CONFIG = await config("opencode.json", {
      $schema: "https://opencode.ai/config.json",
      mcp: { forma: { type: "remote", url, enabled: true, headers } },
    });
    args = ["run", "--format", "json", ...modelArgs];
  } else if (cliId === "dsh" && (await isHeadlessDsh(command))) {
    if (!token) throw new Error("缺少本轮 dsh MCP 令牌");
    const file = await config("dsh-mcp.json", [
      ...(model
        ? [
            {
              id: "agent-default-model",
              config: { provider: "deepseek-official", model },
            },
          ]
        : []),
      {
        insert: [
          {
            id: "forma-mcp",
            name: "@deepseek-ai/dsh-mcp-client",
            config: {
              serverName: "forma",
              transport: "streamable-http",
              url,
              headers: { Authorization: "Bearer " + token },
            },
          },
        ],
      },
    ]);
    // The official Node launcher parses a positional task. Populate its JS argv
    // after exec, leaving the OS argument list independent of the task length.
    const preload =
      "import { text } from 'node:stream/consumers'; process.argv.push('--', await text(process.stdin));";
    command = "node";
    plainOutput = true;
    args = [
      "--import",
      "data:text/javascript," + encodeURIComponent(preload),
      executablePath,
      "--profile",
      "headless",
      "--patch",
      file,
    ];
  } else {
    const headers = {
      Authorization:
        "Bearer " +
        (cliId === "dsh" && token ? token : "${" + tokenEnvVar + "}"),
    };
    const file = await config(
      cliId === "claude" ? "mcp-config.json" : "dsh-mcp.json",
      {
        mcpServers: { forma: { type: "http", url, headers } },
      },
    );
    let systemFile: string | undefined;
    if (cliId === "claude") {
      stdin = input.prompt;
      if (input.systemPrompt) {
        systemFile = path.join(input.tempDir, "system-prompt.txt");
        await writeFile(systemFile, input.systemPrompt, {
          flag: "wx",
          mode: 0o600,
        });
        tempFiles.push(systemFile);
      }
    }
    args =
      cliId === "claude"
        ? [
            "-p",
            "--output-format",
            "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--mcp-config",
            file,
            "--strict-mcp-config",
            ...(systemFile ? ["--append-system-prompt-file", systemFile] : []),
            "--permission-mode",
            "dontAsk",
            "--tools",
            input.webSearchEnabled ? "WebSearch,WebFetch" : "",
            "--disallowedTools",
            "Bash,Edit,Write,NotebookEdit,MultiEdit,Read,Glob,Grep",
            "--allowedTools",
            input.webSearchEnabled
              ? "mcp__forma__*,WebSearch,WebFetch"
              : "mcp__forma__*",
            ...(model ? ["--model", model] : []),
          ]
        : [
            "--mcp-config",
            file,
            "--output-format",
            "stream-json",
            ...(model ? ["--model", model] : []),
            "-p",
          ];
  }
  return { command, args, stdin, plainOutput, envPatch, tempFiles };
}

export function buildManagedCliInvocation(
  input: InvocationInput,
): Promise<Invocation> {
  return invocation(input, process.env[input.tokenEnvVar]);
}

export type ManagedCliParsedEvent =
  | { kind: "thought_delta"; text: string }
  | { kind: "text_delta"; text: string }
  | { kind: "tool_start"; callId: string; name: string; targetSummary?: string }
  | {
      kind: "tool_result";
      callId: string;
      name: string;
      ok: boolean;
      summary: string;
    }
  | { kind: "error"; message: string }
  | { kind: "done"; finalText?: string };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function str(value: unknown) {
  return typeof value === "string" ? value : "";
}
function detail(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 500);
  if (Array.isArray(value))
    return value
      .map((v) => str(v) || str(record(v).text) || str(record(v).message))
      .filter(Boolean)
      .join("\n")
      .slice(0, 500);
  const obj = record(value);
  return (
    str(obj.message) ||
    str(record(obj.data).message) ||
    (value == null ? "" : JSON.stringify(value))
  ).slice(0, 500);
}

function delta(
  kind: "thought_delta" | "text_delta",
  value: unknown,
): ManagedCliParsedEvent[] {
  return typeof value === "string" && value.length
    ? [{ kind, text: value }]
    : [];
}

function started(id: unknown, tool: unknown): ManagedCliParsedEvent[] {
  const callId = str(id),
    name = str(tool);
  return callId && name ? [{ kind: "tool_start", callId, name }] : [];
}
function ended(
  id: unknown,
  tool: unknown,
  ok: boolean,
  value: unknown,
): ManagedCliParsedEvent[] {
  return str(id)
    ? [
        {
          kind: "tool_result",
          callId: str(id),
          name: str(tool),
          ok,
          summary: detail(value),
        },
      ]
    : [];
}
function done(finalText?: unknown): ManagedCliParsedEvent[] {
  return [
    { kind: "done", ...(typeof finalText === "string" ? { finalText } : {}) },
  ];
}
function failure(value: unknown): ManagedCliParsedEvent[] {
  return [{ kind: "error", message: detail(value) || "CLI 执行失败" }];
}

function claudeEvent(row: Record<string, unknown>): ManagedCliParsedEvent[] {
  if (row.type === "result")
    return row.is_error || (row.subtype && row.subtype !== "success")
      ? failure(row.result || row.errors || row.subtype)
      : done(row.result);
  if (row.type !== "assistant" && row.type !== "user") return [];
  const content = record(row.message).content;
  if (!Array.isArray(content)) return [];
  return content.flatMap((value: unknown) => {
    const block = record(value);
    if (row.type === "user")
      return block.type === "tool_result"
        ? ended(block.tool_use_id, block.name, !block.is_error, block.content)
        : [];
    switch (block.type) {
      case "thinking":
        return delta("thought_delta", block.thinking);
      case "text":
        return delta("text_delta", block.text);
      case "tool_use":
        return started(block.id, block.name);
      default:
        return [];
    }
  });
}

function codexEvent(row: Record<string, unknown>): ManagedCliParsedEvent[] {
  if (row.type === "turn.completed") return done();
  if (row.type === "turn.failed") return failure(row.error);
  const completed = row.type === "item.completed";
  if (!completed && row.type !== "item.started") return [];
  const item = record(row.item);
  if (item.type === "reasoning")
    return completed ? delta("thought_delta", item.text) : [];
  if (item.type === "agent_message")
    return completed ? delta("text_delta", item.text) : [];
  if (item.type === "error") return failure(item.message);
  if (item.type !== "mcp_tool_call") return [];
  const tool = str(item.tool);
  const name =
    item.server && !tool.startsWith("mcp__")
      ? "mcp__" + str(item.server) + "__" + tool
      : tool;
  if (!completed) return started(item.id, name);
  const result = record(item.result);
  return ended(
    item.id,
    name,
    item.status !== "failed" && !item.error && !result.isError,
    item.error ?? result.content ?? item.result,
  );
}

function openCodeEvent(row: Record<string, unknown>): ManagedCliParsedEvent[] {
  const part = record(row.part);
  switch (row.type) {
    case "text":
      return delta("text_delta", part.text);
    case "reasoning":
      return delta("thought_delta", part.text);
    case "step_finish":
      return part.reason && part.reason !== "stop" && part.reason !== "end_turn"
        ? []
        : done();
    case "tool_use": {
      const state = record(part.state);
      if (state.status === "completed" || state.status === "error")
        return ended(
          part.callID,
          part.tool,
          state.status !== "error",
          state.error ?? state.output,
        );
      return started(part.callID, part.tool);
    }
    default:
      return [];
  }
}

export function parseManagedCliNdjsonLine(
  cliId: ManagedCliId,
  line: string,
): ManagedCliParsedEvent[] {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return [];
  }
  const row = record(value);
  if (row.type === "error") return failure(row.message ?? row.error);
  if (cliId === "codex") return codexEvent(row);
  if (cliId === "opencode") return openCodeEvent(row);
  if (cliId === "dsh") {
    switch (row.type) {
      case "thinking":
      case "reasoning":
        return delta("thought_delta", row.text);
      case "text":
        return delta("text_delta", row.text);
      case "tool_call":
        return started(row.callId, row.tool);
      case "tool_result":
        return ended(
          row.callId,
          row.tool,
          row.status !== "error" && !row.error,
          row.error ?? row.result,
        );
      case "final":
        return row.reason === "error" || row.reason === "aborted"
          ? failure(row.error || row.reason)
          : done(row.text);
    }
  }
  return claudeEvent(row);
}

type ManagedChild = ChildProcessByStdio<Writable, Readable, Readable>;
type ManagedSpawnOptions = SpawnOptions & { stdio: ["pipe", "pipe", "pipe"] };
interface RunOptions {
  afterPageTool?: InvocationInput["afterPageTool"];
  cliId: ManagedCliId;
  executablePath?: string;
  mcpBaseUrl: string;
  registry: HarnessMcpSessionRegistry;
  executor: HarnessMcpExecutor;
  runId: string;
  prompt: string;
  systemPrompt: string;
  webSearchEnabled?: boolean;
  model?: string;
  signal: AbortSignal;
  timeoutMs?: number;
  onEvent: (event: HarnessStreamEvent) => void;
  codexTransport?: "app-server" | "exec";
  spawnImpl?: (
    command: string,
    args: string[],
    options: ManagedSpawnOptions,
  ) => ManagedChild;
}
interface RunResult {
  reply: string;
  summary: string;
  stoppedReason: "completed" | "aborted" | "idle_timeout";
  cliId: ManagedCliId;
  version?: string;
}

// A CLI can exit before its worker, or leave a worker holding a stdout pipe.
// POSIX children start in their own group so both cases are reaped.
function signalProcess(child: ManagedChild, signal: NodeJS.Signals | 0) {
  if (!child.pid) return false;
  if (process.platform !== "win32") {
    try {
      return process.kill(-child.pid, signal);
    } catch (error) {
      if (record(error).code !== "ESRCH") throw error;
    }
  }
  return (
    child.exitCode === null && child.signalCode === null && child.kill(signal)
  );
}

async function stopProcess(child: ManagedChild) {
  if (!signalProcess(child, "SIGTERM")) return;
  const deadline = performance.now() + 400;
  // On macOS a disappearing group can briefly deny the existence probe.
  // Retry that probe once. Never mask a failure to send a signal.
  let retryProbe = process.platform === "darwin";
  while (performance.now() < deadline) {
    try {
      if (!signalProcess(child, 0)) return;
    } catch (error) {
      if (!retryProbe || record(error).code !== "EPERM") throw error;
      retryProbe = false;
    }
    await delay(20);
  }
  if (signalProcess(child, 0)) {
    const exited = new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", () => resolve());
    });
    signalProcess(child, "SIGKILL");
    await exited;
  }
}

// Resolve only after draining stdout. Some CLI wrappers keep pipes open after
// a terminal event, so permit a short grace period to receive the exit status.
async function readCli(
  proc: ManagedChild,
  cliId: ManagedCliId,
  plainOutput: boolean,
  token: string,
  signal: AbortSignal,
  receive: (event: ManagedCliParsedEvent) => void,
  stdio?: ReturnType<typeof codexStdioSession>,
) {
  const safe = safeCliText(token, receive);
  let legacyAnswerComplete = false;
  const parse = managedTextStream(
    cliId,
    (line) => parseManagedCliNdjsonLine(cliId, line),
    (complete) => {
      legacyAnswerComplete = complete;
    },
  );
  const lines = plainOutput
    ? undefined
    : createInterface({ input: proc.stdout, crlfDelay: Infinity });
  const redact = (text: string) => text.replaceAll(token, "[redacted]");
  let stderr = "",
    cliError = "";
  let grace: NodeJS.Timeout | undefined;
  const diagnostic = (chunk: string) => {
    stderr = (stderr + chunk).slice(-4096);
  };
  proc.stderr.setEncoding("utf8").on("data", diagnostic);
  // Install all listeners before yielding, including spawn failures.
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  function finish() {
    const failed =
      proc.signalCode || (proc.exitCode !== null && proc.exitCode !== 0);
    if (
      stdio &&
      !stdio.dispatched &&
      !signal.aborted &&
      /(?:unrecognized|unknown|unsupported|invalid) (?:subcommand|option|argument)|unexpected argument/i.test(
        stderr,
      )
    ) {
      reject(new CodexStdioUnavailable("Codex 不支持本版 app-server 启动参数"));
      return;
    }
    if (stdio && !stdio.done && !signal.aborted && !cliError)
      cliError = "Codex 流式会话提前结束，未确认本轮完成";
    if (cliError || failed) {
      reject(
        new Error(
          cliError ||
            redact(stderr).trim() ||
            cliInfo[cliId].name +
              " 退出（" +
              (proc.exitCode ?? proc.signalCode) +
              "）",
        ),
      );
    } else resolve();
  }
  function finishSoon() {
    grace ??= setTimeout(finish, 1000);
  }
  proc.once("error", reject);
  proc.stdin.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") reject(error);
  });
  proc.stdout.once("error", reject);
  proc.stderr.once("error", reject);
  proc.once("exit", finishSoon);
  proc.once("close", finish);
  // DSH headless emits unframed UTF-8. Forward each write without waiting
  // for a newline, holding only the possible final line terminator.
  let boundary = "";
  function plainChunk(chunk: string) {
    if (signal.aborted) return;
    const value = (boundary + chunk).replaceAll("\r\n", "\n");
    boundary = value.match(/[\n\r]$/)?.[0] ?? "";
    const text = value.slice(0, value.length - boundary.length);
    try {
      if (text) safe.push({ kind: "text_delta", text });
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
  if (plainOutput) proc.stdout.setEncoding("utf8").on("data", plainChunk);
  lines?.on("line", (line: string) => {
    if (signal.aborted) return;
    try {
      const clean = redact(line);
      const parsed = stdio
        ? stdio.parse(record(JSON.parse(clean)))
        : parse(clean);
      for (const event of parsed) {
        safe.push(event);
        if (event.kind === "error") cliError = event.message;
        if (event.kind === "done") {
          cliError = "";
          if (stdio) resolve();
          else finishSoon();
        }
      }
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  if (signal.aborted) resolve();
  else signal.addEventListener("abort", resolve, { once: true });
  try {
    if (!signal.aborted) stdio?.start();
    await promise;
    if (!signal.aborted) safe.flush();
    return legacyAnswerComplete;
  } finally {
    clearTimeout(grace);
    lines?.close();
    if (plainOutput) proc.stdout.off("data", plainChunk);
    signal.removeEventListener("abort", resolve);
    proc.stderr.off("data", diagnostic);
    proc.off("exit", finishSoon);
    proc.off("close", finish);
  }
}

export async function runManagedCliHarness(
  options: RunOptions,
): Promise<RunResult> {
  try {
    return await runCliAttempt(options);
  } catch (error) {
    // Retry only protocol incompatibilities detected before turn/start. The
    // first attempt has already killed the child and revoked its bearer.
    if (!(error instanceof CodexStdioUnavailable) || options.cliId !== "codex")
      throw error;
    return runCliAttempt({ ...options, codexTransport: "exec" });
  }
}

async function runCliAttempt(options: RunOptions): Promise<RunResult> {
  const { cliId, signal, onEvent } = options;
  let reply = "",
    summary = "",
    version: string | undefined;
  function result(stoppedReason: RunResult["stoppedReason"]): RunResult {
    return { reply, summary: summary || reply, stoppedReason, cliId, version };
  }
  if (signal.aborted) return result("aborted");
  const mcpUrl = loopbackEndpoint(options.mcpBaseUrl);
  const detected = options.executablePath
    ? undefined
    : await detectCli(cliId, {});
  if (signal.aborted) return result("aborted");
  const executablePath = options.executablePath ?? detected?.executablePath;
  if (!executablePath) throw new Error(cliInfo[cliId].installHint);
  version = detected?.version;

  const run = new AbortController();
  const runSignal = AbortSignal.any([signal, run.signal]);
  const ownedTools = new Set(
    options.executor.listTools().map((spec) => spec.name),
  );
  const observedMcpCalls = new Map<string, number>();
  const cliCalls = new Map<
    string,
    { name: string; step: number; start: number }
  >();
  let step = 0;
  let idle: NodeJS.Timeout | undefined;
  let timedOut = false;
  function activity() {
    if (idle) idle.refresh();
  }
  // Remain inside the MCP session's write queue until the page workers have
  // settled. A second tool from the coordinator cannot race a page write.
  const afterPageTool = options.afterPageTool;
  const registered: HarnessMcpExecutor = afterPageTool
    ? {
        listTools: () => options.executor.listTools(),
        async executeTool(call, index, signal) {
          const result = await options.executor.executeTool(
            call,
            index,
            signal,
          );
          if (
            result.ok &&
            (call.name === "set_design_plan" || call.name === "finish_artboard")
          ) {
            activity();
            const receipt = await afterPageTool(index, signal, call.name);
            if (receipt)
              return {
                ...result,
                result: { ...result.result, ...receipt },
              };
          }
          return result;
        },
      }
    : options.executor;
  const { token, unregister } = options.registry.register(
    options.runId,
    registered,
    {
      signal: runSignal,
      onToolEvent(event) {
        if (runSignal.aborted) return;
        activity();
        step = Math.max(step, event.step);
        const executor = options.executor;
        const label =
          "labelForTool" in executor &&
          typeof executor.labelForTool === "function"
            ? str(record(executor.labelForTool(event.name, "")).label)
            : "";
        const tool = {
          step: event.step,
          callId: event.callId,
          name: event.name,
          label: label || event.name,
        };
        if (event.phase === "start") {
          observedMcpCalls.set(
            event.name,
            (observedMcpCalls.get(event.name) ?? 0) + 1,
          );
          onEvent({ type: "tool_start", ...tool });
        } else {
          summary = event.summary ?? "";
          onEvent({
            type: "tool_result",
            ...tool,
            status: event.status ?? (event.ok ? "ok" : "error"),
            summary,
            error: event.error,
            durationMs: event.durationMs ?? 0,
          });
        }
      },
    },
  );
  let tempDir: string | undefined;
  let child: ManagedChild | undefined;
  try {
    tempDir = await mkdtemp(path.join(tmpdir(), "forma-harness-cli-"));
    const cmd = await invocation(
      {
        ...options,
        executablePath,
        mcpUrl,
        tokenEnvVar: "FORMA_HARNESS_TOKEN",
        tempDir,
      },
      token,
    );
    if (signal.aborted) return result("aborted");
    const cwd = await realpath(tempDir);
    if (signal.aborted) return result("aborted");
    const appServer =
      cliId === "codex" &&
      (options.codexTransport
        ? options.codexTransport === "app-server"
        : supportsCodexStream(version));
    const args = appServer
      ? codexStdioArgs(cmd.args, options.webSearchEnabled)
      : cmd.args;
    if (cliId === "codex" && options.codexTransport === "exec") {
      args.splice(
        1,
        0,
        "--ephemeral",
        "-c",
        'approval_policy="never"',
        ...(!options.webSearchEnabled ? ["-c", 'web_search="disabled"'] : []),
      );
    }
    const spawnCli = options.spawnImpl ?? spawn;
    const proc = spawnCli(cmd.command, args, {
      cwd: tempDir,
      env: {
        ...cliEnvironment(process.env),
        ...cmd.envPatch,
        FORMA_HARNESS_TOKEN: token,
      },
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    child = proc;
    let finalReply: string | undefined;
    let receivedDone = false;
    idle = setTimeout(() => {
      timedOut = true;
      run.abort();
    }, options.timeoutMs ?? 180_000);
    function announce(label: string) {
      const executor = options.executor;
      if (
        runSignal.aborted ||
        !("getActiveArtboardIds" in executor) ||
        typeof executor.getActiveArtboardIds !== "function"
      )
        return;
      onEvent({
        type: "working_state",
        state: {
          runId: options.runId,
          activeArtboardIds: executor.getActiveArtboardIds(),
          completedSections:
            "completedSections" in executor &&
            typeof executor.completedSections === "number"
              ? executor.completedSections
              : 0,
          currentLabel: label,
        },
      });
    }
    proc.once("spawn", () => announce("已启动 " + cliInfo[cliId].name));
    const stdio = appServer
      ? codexStdioSession({
          cwd,
          prompt: cmd.stdin,
          model: options.model,
          onModelFallback: (model) =>
            onEvent({
              type: "warning",
              title: "已切换到当前账户的默认模型",
              message:
                "本机配置的模型未列在当前账户中，本轮使用 Codex 默认模型 " +
                model,
            }),
          send: (row) => {
            if (!runSignal.aborted)
              proc.stdin.write(JSON.stringify(row) + "\n");
          },
          ready: () => {
            activity();
            announce("Codex 已接收本轮设计需求");
          },
        })
      : undefined;
    const reading = readCli(
      proc,
      cliId,
      cmd.plainOutput,
      token,
      runSignal,
      (event) => {
        activity();
        if (event.kind === "thought_delta" || event.kind === "text_delta") {
          if (event.kind === "text_delta") reply += event.text;
          onEvent({
            type: event.kind,
            step: Math.max(step, 1),
            delta: event.text,
          });
        } else if (event.kind === "done") {
          receivedDone = true;
          finalReply = event.finalText;
        } else if (
          event.kind === "tool_start" ||
          event.kind === "tool_result"
        ) {
          const pending = cliCalls.get(event.callId);
          const name = event.name || pending?.name || "tool";
          const rawName = name.startsWith("mcp__forma__")
            ? name.slice("mcp__forma__".length)
            : cliId === "opencode" && name.startsWith("forma_")
              ? name.slice("forma_".length)
              : ownedTools.has(name)
                ? name
                : undefined;
          const tool = {
            step: Math.max(step, 1),
            callId: event.callId,
            name,
            label: name,
          };
          if (event.kind === "tool_start") {
            if (pending) return;
            cliCalls.set(event.callId, {
              name,
              step: tool.step,
              start: performance.now(),
            });
            if (!rawName)
              onEvent({
                type: "tool_start",
                ...tool,
                targetSummary: event.targetSummary,
              });
          } else {
            cliCalls.delete(event.callId);
            // Child-side IDs and MCP request IDs are independent. Consume an
            // observed invocation, or show the client's own pre-dispatch failure.
            const count = rawName ? (observedMcpCalls.get(rawName) ?? 0) : 0;
            if (rawName && count) {
              observedMcpCalls.set(rawName, count - 1);
              return;
            }
            if (pending) tool.step = pending.step;
            if (!pending || rawName) onEvent({ type: "tool_start", ...tool });
            onEvent({
              type: "tool_result",
              ...tool,
              status: event.ok ? "ok" : "error",
              summary: event.summary,
              durationMs: pending ? performance.now() - pending.start : 0,
            });
          }
        }
      },
      stdio,
    );
    if (!stdio) proc.stdin.end(cmd.stdin);
    const committedLegacyAnswer = await reading;
    reply = finalReply ?? reply;
    if (timedOut) return result("idle_timeout");
    if (signal.aborted) return result("aborted");
    if (cliId === "codex" && !receivedDone && !committedLegacyAnswer)
      throw new Error("Codex 已退出，未确认本轮完成");
    if (!reply && !summary && !step && !receivedDone)
      throw new Error("CLI 已退出，未返回可用的运行事件");
    return result("completed");
  } finally {
    clearTimeout(idle);
    unregister();
    run.abort();
    try {
      if (child) await stopProcess(child);
    } finally {
      if (tempDir) await rm(tempDir, { recursive: true, force: true });
    }
  }
}
