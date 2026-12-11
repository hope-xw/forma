import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { PageDraftControls } from "./page-task-controls";
import { z } from "zod";
import { documentTransactionSchema } from "../src/domain/commands";
import type {
  ClientBridgeDispatcher,
  HarnessBridgeRequest,
} from "../src/agent/harness/types";

const id = z.string().min(1).max(256);
const count = z.number().int().nonnegative();
const dimension = z.number().nonnegative();
const sectionResult = z.strictObject({
  sectionNodeId: id,
  createdNodeIds: z.array(id).max(20000),
  nodeCount: count,
  measuredWidth: dimension,
  measuredHeight: dimension,
  artboardWidth: dimension,
  artboardHeight: dimension,
  usedHeight: dimension,
  remainingHeight: z.number(),
  componentsInserted: count,
  tokensBound: count,
  layoutWarnings: z.array(z.string().max(2000)).max(2000),
  appliedOperations: z
    .array(documentTransactionSchema.shape.operations.element)
    .max(20000),
});
const screenshotResult = z.strictObject({
  artboardId: id,
  name: z.string().max(512),
  width: dimension,
  height: dimension,
  dataUrl: z
    .string()
    .max(20_000_000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/),
});
export const bridgeSubmissionSchema = z.strictObject({
  runId: id,
  callId: id,
  ok: z.boolean(),
  data: z.unknown().optional(),
  error: z.string().max(2000).optional(),
});
interface PendingCall {
  accept(data: unknown): boolean;
  reject(error: Error): void;
}
interface Run {
  drafts: PageDraftControls;
  token: Buffer;
  pendingCalls: Map<string, PendingCall>;
}

export class HarnessBridgeHub {
  private readonly runs = new Map<string, Run>();

  ownsToken(token: string) {
    if (!/^[0-9a-f]{64}$/.test(token)) return false;
    const received = Buffer.from(token);
    for (const run of this.runs.values())
      if (timingSafeEqual(received, run.token)) return true;
    return false;
  }

  registerRun(runId: string, emit?: (request: HarnessBridgeRequest) => void) {
    if (this.runs.has(runId)) throw Error("画布任务 ID 已在使用");
    const bridgeToken = randomBytes(32).toString("hex");
    const run: Run = {
      drafts: new PageDraftControls(),
      token: Buffer.from(bridgeToken),
      pendingCalls: new Map(),
    };
    this.runs.set(runId, run);
    const request = <T>(
      message: HarnessBridgeRequest,
      signal: AbortSignal,
      schema: z.ZodType<T>,
    ): Promise<T> =>
      new Promise((resolve, reject) => {
        signal.throwIfAborted();
        if (this.runs.get(runId) !== run || !emit)
          throw Error("画布桥接未连接");
        const { callId } = message;
        const clear = () => {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          run.pendingCalls.delete(callId);
        };
        const fail = (reason: unknown) => {
          clear();
          reject(reason);
        };
        const abort = () => fail(signal.reason);
        const timer = setTimeout(() => fail(Error("画布桥接响应超时")), 25_000);
        signal.addEventListener("abort", abort, { once: true });
        run.pendingCalls.set(callId, {
          accept(raw) {
            const parsed = schema.safeParse(raw);
            if (!parsed.success) return false;
            clear();
            resolve(parsed.data);
            return true;
          },
          reject: fail,
        });
        try {
          emit(message);
        } catch (error) {
          fail(error);
        }
      });
    const dispatcher: ClientBridgeDispatcher = {
      openPageDraftAttempt: run.drafts.open,
      requestCompileHtmlSection: (payload, signal) =>
        request(
          {
            runId,
            callId: randomUUID(),
            kind: "compile_html_section",
            payload,
          },
          signal,
          sectionResult,
        ),
      requestCaptureScreenshot: (payload, signal) =>
        request(
          { runId, callId: randomUUID(), kind: "capture_screenshot", payload },
          signal,
          screenshotResult,
        ),
    };
    return {
      runId,
      bridgeToken,
      dispatcher,
      cleanup: () => {
        if (this.runs.get(runId) === run) this.cleanupRun(runId);
      },
    };
  }

  private authorizeRun(
    token: string,
    runId: string,
  ): { ok: true; run: Run } | { ok: false; status: number; error: string } {
    const run = this.runs.get(runId);
    if (!run) return { ok: false, status: 404, error: "画布任务不存在" };
    const received = Buffer.from(token);
    if (
      received.length !== run.token.length ||
      !timingSafeEqual(received, run.token)
    )
      return { ok: false, status: 403, error: "画布桥接凭据无效" };
    return { ok: true, run };
  }

  cancelPageDraft(token: string, runId: string, taskId: string) {
    const checked = this.authorizeRun(token, runId);
    if (!checked.ok) return checked;
    return checked.run.drafts.cancel(taskId)
      ? { ok: true as const }
      : {
          ok: false as const,
          status: 409,
          error: "该页已开始写入画布或起稿已结束",
        };
  }
  submitResult(
    token: string,
    submission: z.infer<typeof bridgeSubmissionSchema>,
  ): { ok: true } | { ok: false; status: number; error: string } {
    const checked = this.authorizeRun(token, submission.runId);
    if (!checked.ok) return checked;
    const run = checked.run;
    const pending = run.pendingCalls.get(submission.callId);
    if (!pending)
      return { ok: false, status: 404, error: "画布请求已结束或不存在" };
    if (!submission.ok)
      pending.reject(
        Error((submission.error || "画布操作失败").replaceAll(token, "••••")),
      );
    else if (!pending.accept(submission.data))
      return { ok: false, status: 400, error: "画布响应数据无效" };
    return { ok: true };
  }

  cleanupRun(runId: string) {
    const run = this.runs.get(runId);
    this.runs.delete(runId);
    run?.drafts.end();
    for (const call of run?.pendingCalls.values() ?? [])
      call.reject(Error("画布任务已结束"));
  }
}
