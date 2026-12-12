import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { cliEnvironment } from "./cli-environment";
import {
  codexStdioArgs,
  codexStdioSession,
  supportsCodexStream,
} from "./managed-codex-stream";

export interface CodexProgress {
  onSnapshot?: (text: string) => void;
  onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void;
  timeoutMs?: number;
}

const workerArgs = [
  ...codexStdioArgs([]),
  "-c",
  "project_doc_max_bytes=0",
  ...[
    "hooks",
    "unified_exec",
    "memories",
    "computer_use",
    "browser_use",
    "image_generation",
  ].flatMap((name) => ["-c", "features." + name + "=false"]),
];

// exec --json reports only the finished message on recent CLIs. The app
// server also delivers the in-progress schema-bound answer. Never put it on
// the chat channel: the caller extracts inert previews or a public message.
export async function structuredCodex(
  bin: string,
  cwd: string,
  schema: object,
  prompt: string,
  signal: AbortSignal,
  options: CodexProgress,
): Promise<unknown> {
  const env = cliEnvironment(process.env);
  const supported = await new Promise<boolean>((resolve) =>
    execFile(
      bin,
      ["--version"],
      {
        cwd,
        env,
        signal,
        timeout: 2000,
        maxBuffer: 16384,
        killSignal: "SIGKILL",
      },
      (error, stdout) => resolve(!error && supportsCodexStream(stdout.trim())),
    ),
  );
  signal.throwIfAborted();
  if (!supported) return;
  const child = spawn(bin, workerArgs, {
    cwd,
    env,
    stdio: ["pipe", "pipe", "ignore"],
  });
  let failed = false;
  const kill = () => {
    child.kill("SIGKILL");
  };
  const stop = () => {
    failed = true;
    kill();
  };
  child.once("error", stop);
  child.stdin.on("error", stop);
  signal.addEventListener("abort", kill, { once: true });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const session = codexStdioSession({
    cwd,
    prompt,
    send: (row) => child.stdin.write(JSON.stringify(row) + "\n"),
    structured: { schema, onUsage: options.onUsage },
  });
  let timer: ReturnType<typeof setTimeout>;
  const arm = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(stop, ms);
  };
  const idle = Math.min(175000, options.timeoutMs ?? 175000);
  let received = 0,
    snapshot = "";
  try {
    arm(Math.min(idle, 8000));
    session.start();
    for await (const line of lines) {
      if (failed || signal.aborted) break;
      if (
        (received += Buffer.byteLength(line)) > 32 * 1024 * 1024 ||
        line.length > 2 * 1024 * 1024
      )
        break;
      const row: unknown = JSON.parse(line);
      if (!row || typeof row !== "object" || Array.isArray(row)) break;
      const pending = !session.dispatched;
      const events = session.parse(row as Record<string, unknown>);
      if (pending && session.dispatched) arm(idle);
      for (const event of events) {
        if (event.kind === "text_delta") {
          arm(idle);
          snapshot += event.text;
          if (snapshot.length > 2 * 1024 * 1024) throw Error("output limit");
          options.onSnapshot?.(snapshot);
        } else if (event.kind === "done" && event.finalText) {
          signal.throwIfAborted();
          return JSON.parse(event.finalText);
        }
      }
      if (session.done) break;
    }
  } catch (error) {
    if (
      session.dispatched &&
      error instanceof Error &&
      /rate.limit|usage.limit|quota/i.test(error.message)
    )
      throw Error("Codex 使用额度暂时不可用");
  } finally {
    clearTimeout(timer!);
    signal.removeEventListener("abort", kill);
    lines.close();
    kill();
  }
  signal.throwIfAborted();
  // undefined is a pre-dispatch capability miss only. The same logical
  // request must never run twice even if the CLI exits after its last delta.
  if (session.dispatched)
    throw Error(
      failed
        ? "本机 Codex 任务已停止或超时"
        : "本机 Codex 未返回完整的设计结果",
    );
}
