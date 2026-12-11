import {
  AdapterHttpError,
  AdapterIdleTimeoutError,
  extractJsonPayload,
  stripThinkingTags,
  type AdapterImageAttachment,
  type AdapterMessage,
  type AdapterResponse,
  type AdapterToolCall,
  type AdapterToolDefinition,
  type UnifiedModelAdapter,
} from "../adapters";
import type { ModelCapabilities } from "../capabilities";
import { compactConversationIfNeeded } from "./context-manager";
import { compactArtboardHistoryMessages } from "./design-plan";
import { resumeMessages } from "./delivery-checkpoint";
import { ToolSectionPreviews } from "./section-preview";
import { LoopGuard } from "./loop-guard";
import type {
  HarnessChatResult,
  HarnessNodeLedgerEntry,
  HarnessStreamEvent,
  HarnessTimelineItem,
} from "./types";

export interface HarnessToolExecutionOutcome {
  result: Record<string, unknown>;
  ok: boolean;
  status: "ok" | "warning" | "error";
  summary: string;
  mutatedCanvas: boolean;
  error?: string;
  imageAttachment?: AdapterImageAttachment;
  stopWithClarify?: boolean;
}

interface HarnessLoopControls {
  getMaxSteps?: () => number;
  evaluateCompletionGate?: (response?: AdapterResponse) => {
    allowStop: boolean;
    reminderMessage?: string;
  };
  onArtboardCompleted?: (artboardId: string) => void;
}

export interface HarnessToolExecutorInterface extends HarnessLoopControls {
  listTools(): AdapterToolDefinition[];
  labelForTool(
    name: string,
    rawArgs: string,
  ): { label: string; targetSummary?: string };
  executeTool(
    call: AdapterToolCall,
    step: number,
    signal: AbortSignal,
  ): Promise<HarnessToolExecutionOutcome>;
  hasCanvasProgress(): boolean;
  getNodeLedger(): HarnessNodeLedgerEntry[];
  getActiveArtboardIds(): string[];
  canPreviewSection?(artboardId: string, replaceNodeId?: string): boolean;
  finishRemainingArtboards?(step: number): void;
}

export interface HarnessLoopInput extends HarnessLoopControls {
  adapter: UnifiedModelAdapter;
  executor: HarnessToolExecutorInterface;
  messages: AdapterMessage[];
  capabilities: ModelCapabilities;
  signal: AbortSignal;
  maxSteps?: number;
  idleTimeoutMs?: number;
  sessionSummary?: string;
  forceCompact?: boolean;
  checkpoint?: () => { milestone: number; text: string } | undefined;
  requestBudget?: { denied: boolean };
  afterToolBatch?: (
    step: number,
    signal: AbortSignal,
  ) => Promise<string | undefined>;
  summarize?: (transcript: string) => Promise<string>;
  onEvent?: (event: HarnessStreamEvent) => void;
}

function cleanReply(text: string) {
  const clean = stripThinkingTags(text);
  let visible = "";
  const stream = publicTextStream((piece) => {
    visible += piece;
  });
  stream.feed(clean);
  stream.finish();
  const prose = visible.trim();
  if (prose || replyPrefix(clean) !== "json")
    return { reply: prose, summary: prose };
  try {
    const value = extractJsonPayload(clean);
    if (value && typeof value === "object") {
      const reply =
        "reply" in value && typeof value.reply === "string"
          ? value.reply.trim()
          : "";
      const summary =
        "summary" in value && typeof value.summary === "string"
          ? value.summary.trim()
          : "";
      return { reply: reply || summary, summary: summary || reply };
    }
  } catch {
    /* Partial structured responses have no public prose. */
  }
  return { reply: "", summary: "" };
}

function replyPrefix(input: string): "pending" | "json" | "prose" {
  const head = input.trimStart();
  if (!head || head === "`" || head === "``") return "pending";
  if (head.startsWith("```")) {
    const language = head.slice(3).trimStart().toLowerCase();
    if (!language || (language.length < 4 && "json".startsWith(language)))
      return "pending";
    return /^(?:json\b|[\[{])/.test(language) ? "json" : "prose";
  }
  if (head.startsWith("{")) return "json";
  if (!head.startsWith("[")) return "prose";
  const element = head.slice(1).trimStart();
  if (
    !element ||
    ["true", "false", "null"].some((literal) => literal.startsWith(element))
  )
    return "pending";
  return /^(?:[\[\]{}"\d-]|(?:true|false|null)[\s,\]])/.test(element)
    ? "json"
    : "prose";
}

// Hold ambiguous prefixes across chunks, including at the beginning of a new line.
function publicTextStream(emit: (piece: string) => void) {
  let pending = "",
    started = false,
    hidden = false;
  let tagPrefix = "";
  const privateTags = ["<think>", "<reasoning>"];
  const closing: string[] = [];
  function feedLine(piece: string) {
    pending += piece;
    if (!started) {
      const kind = replyPrefix(pending);
      if (kind === "pending") return;
      if (kind === "json") {
        hidden = true;
        return;
      }
      started = true;
    }
    const tag = pending.search(/<\/?[|｜]+DSML/i);
    if (tag >= 0) {
      if (tag) emit(pending.slice(0, tag));
      hidden = true;
      return;
    }
    const tail =
      /<\/?(?:[|｜]+(?:D(?:S(?:M(?:L)?)?)?)?)?$/i.exec(pending)?.[0] ?? "";
    const safe = pending.slice(0, pending.length - tail.length);
    if (safe) emit(safe);
    pending = tail;
    if (piece.endsWith("\n")) started = false;
  }
  function prose(piece: string) {
    if (closing.length || !piece) return;
    for (const line of piece.split(/(?<=\n)/)) {
      if (hidden) break;
      feedLine(line);
    }
  }
  return {
    feed(piece: string) {
      if (hidden) return;
      // Only retain an ambiguous tag prefix. In particular, don't accumulate
      // hidden text while waiting for its closing tag across network chunks.
      const input = tagPrefix + piece;
      tagPrefix = "";
      let start = 0;
      for (
        let i = input.indexOf("<");
        i !== -1;
        i = input.indexOf("<", i + 1)
      ) {
        const candidate = input.slice(i, i + 12).toLowerCase();
        const end = closing.at(-1);
        const options = end ? [...privateTags, end] : privateTags;
        const tag = options.find((t) => candidate.startsWith(t));
        if (tag) {
          prose(input.slice(start, i));
          if (tag === end) closing.pop();
          else closing.push("</" + tag.slice(1));
          start = i + tag.length;
        } else if (options.some((t) => t.startsWith(candidate))) {
          prose(input.slice(start, i));
          tagPrefix = input.slice(i);
          return;
        }
      }
      prose(input.slice(start));
    },
    finish() {
      prose(tagPrefix);
      if (!hidden && pending.trim() && !/^<\/?[|｜]/.test(pending))
        emit(pending);
    },
  };
}

export async function runHarnessAgentLoop(input: HarnessLoopInput) {
  const { adapter, executor, signal, capabilities, onEvent } = input;
  const previews = new ToolSectionPreviews(
    onEvent,
    executor.canPreviewSection?.bind(executor),
  );
  signal.addEventListener("abort", previews.clear, { once: true });
  let guard = new LoopGuard();
  const timeline: HarnessTimelineItem[] = [];
  const budget = () => {
    const value =
      input.getMaxSteps?.() ?? executor.getMaxSteps?.() ?? input.maxSteps ?? 16;
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 16;
  };
  let maxSteps = budget();
  let gateRejections = 0;
  let messages = input.messages.slice();
  let sessionSummary = input.sessionSummary;
  if (
    sessionSummary &&
    !messages.some((m) => m.text.includes(sessionSummary!))
  ) {
    const index = messages.findIndex((m) => m.role !== "system");
    messages.splice(index < 0 ? messages.length : index, 0, {
      role: "user",
      text: sessionSummary.startsWith("<session_summary>")
        ? sessionSummary
        : "<session_summary>\n" + sessionSummary + "\n</session_summary>",
    });
  }
  let compacted = false,
    step = 0;
  function result(
    stoppedReason: NonNullable<HarnessChatResult["stoppedReason"]>,
    reply: string,
    summary = reply,
  ) {
    return {
      reply,
      summary,
      timeline,
      sessionSummary,
      compacted,
      stoppedReason,
    };
  }
  function progress() {
    if (!executor.hasCanvasProgress()) return "本轮尚未写入画布。";
    const changed = timeline.filter(
      (item) => item.kind === "canvas" && item.status !== "error",
    );
    return (
      "已保留画布上完成的修改" +
      (changed.length
        ? "：" +
          changed
            .slice(-3)
            .map((item) => item.detail || item.title)
            .join("、")
        : "。")
    );
  }
  let start = 0,
    lastRecoveryMilestone = -1;
  function recover(reason: string) {
    signal.throwIfAborted();
    const checkpoint = input.checkpoint?.();
    if (
      !checkpoint ||
      checkpoint.milestone <= lastRecoveryMilestone ||
      input.requestBudget?.denied
    )
      return false;
    lastRecoveryMilestone = checkpoint.milestone;
    messages = resumeMessages(input.messages, checkpoint.text);
    guard = new LoopGuard();
    gateRejections = 0;
    start = step;
    const detail = reason + "，正在依据画布记录继续剩余设计。";
    timeline.push({
      id: "resume-" + step,
      step,
      kind: "compaction",
      title: "继续剩余设计",
      detail,
      status: "ok",
    });
    onEvent?.({ type: "warning", message: detail });
    return true;
  }
  try {
    for (step = 1; ; step++) {
      maxSteps = start + budget();
      if (step > maxSteps) {
        step--;
        if (recover("本段已用完绘制步数")) continue;
        return result(
          "step_budget",
          "本段预算用尽，当前没有可自动恢复的新进展。" + progress(),
        );
      }
      signal.throwIfAborted();
      const context = await compactConversationIfNeeded({
        messages,
        existingSummary: sessionSummary,
        maxContextTokens: capabilities.maxContextTokens,
        maxOutputTokens: capabilities.maxOutputTokens,
        force: step === 1 && input.forceCompact,
        nodeLedger: executor.getNodeLedger(),
        summarize: input.summarize,
      });
      messages = context.messages.slice();
      if (context.compacted && context.summary) {
        sessionSummary = context.summary;
        compacted = true;
        timeline.push({
          id: "compact-" + step,
          kind: "compaction",
          step,
          title: "整理上下文",
          detail: context.summary,
          status: "ok",
        });
        onEvent?.({
          type: "compaction",
          reason: step === 1 && input.forceCompact ? "manual" : "threshold",
          removedTurns: context.removedTurns,
          summary: context.summary,
          estimatedTokensBefore: context.tokensBefore,
          estimatedTokensAfter: context.tokensAfter,
        });
      }
      if (guard.shouldInjectSoftWrapUp(step, maxSteps))
        messages.push({ role: "user", text: guard.softWrapUpMessage() });

      let thought: HarnessTimelineItem | undefined,
        pending = "",
        lastThought = -Infinity;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const flushThought = () => {
        clearTimeout(timer);
        timer = undefined;
        if (!pending) return;
        if (!thought) {
          thought = {
            id: "thought-" + step,
            step,
            kind: "thought",
            title: "思考",
            detail: "",
            status: "running",
          };
          timeline.push(thought);
        }
        thought.detail += pending;
        onEvent?.({ type: "thought_delta", step, delta: pending });
        pending = "";
        lastThought = performance.now();
      };
      let emittedText = false;
      const textStream = publicTextStream((delta) => {
        emittedText = true;
        onEvent?.({ type: "text_delta", step, delta });
      });
      const discardReply = () => {
        if (emittedText)
          onEvent?.({ type: "text_delta", step, delta: "", discardStep: true });
      };
      let response: AdapterResponse;
      let readingInput = true;
      try {
        signal.throwIfAborted();
        response = await adapter.stream(
          { messages: messages.slice(), tools: executor.listTools() },
          textStream.feed,
          signal,
          (index, call) => {
            if (readingInput && !signal.aborted) previews.receive(index, call);
          },
          {
            idleTimeoutMs: input.idleTimeoutMs ?? 45_000,
            onReasoningDelta(delta) {
              pending += delta;
              const delay = lastThought + 120 - performance.now();
              if (delay <= 0) flushThought();
              else timer ??= setTimeout(flushThought, delay);
            },
          },
        );
        textStream.finish();
      } catch (error) {
        readingInput = false;
        previews.clear();
        signal.throwIfAborted();
        discardReply();
        if (input.requestBudget?.denied)
          return result(
            "request_limit",
            "已达到本次生成请求上限。" + progress(),
          );
        if (
          error instanceof AdapterHttpError &&
          [429, 503].includes(error.status) &&
          recover("模型服务暂时繁忙")
        ) {
          const { setTimeout: sleep } = await import("node:timers/promises");
          await sleep(1000, undefined, { signal });
          continue;
        }
        if (!(error instanceof AdapterIdleTimeoutError)) throw error;
        if (recover("模型响应超时")) continue;
        if (!executor.hasCanvasProgress())
          throw new Error(
            "模型长时间未返回数据，尚未绘制画板。请检查模型服务，或缩小到一个区块后重试。",
            { cause: error },
          );
        flushThought();
        timeline.push({
          id: "idle-" + step,
          kind: "warning",
          step,
          title: "模型响应超时",
          status: "warning",
        });
        return result("idle_timeout", "模型长时间未返回数据。" + progress());
      } finally {
        readingInput = false;
        flushThought();
        if (thought) thought.status = "ok";
      }
      signal.throwIfAborted();
      if (!response.toolCalls?.length) {
        previews.clear();
        const gate =
          input.evaluateCompletionGate?.(response) ??
          executor.evaluateCompletionGate?.();
        if (gate && !gate.allowStop) {
          discardReply();
          const reminder =
            gate.reminderMessage ??
            "请继续完成所有画板并调用 finish_artboard。";
          if (step < maxSteps - 1 && gateRejections < 4) {
            gateRejections++;
            if (response.text)
              messages.push({ role: "assistant", text: response.text });
            messages.push({ role: "user", text: reminder });
            continue;
          }
          if (recover("尚有未完成的交付项")) continue;
          return result("step_budget", progress() + "\n" + reminder);
        }
        const { reply, summary } = cleanReply(response.text);
        return result(
          "completed",
          reply || progress(),
          summary || reply || progress(),
        );
      }

      messages.push({
        role: "assistant",
        text: response.text,
        reasoningContent: response.reasoningContent,
        geminiParts: response.geminiParts,
        toolCalls: response.toolCalls,
      });
      const images: AdapterImageAttachment[] = [],
        steering: string[] = [];
      let madeCanvasOrPlanProgress = false;
      let completedArtboard = false;
      for (const [index, call] of response.toolCalls.entries()) {
        signal.throwIfAborted();
        const { label, targetSummary } = executor.labelForTool(
          call.name,
          call.arguments,
        );
        const event = { step, callId: call.id, name: call.name, label };
        const item: HarnessTimelineItem = {
          id: "tool-" + step + "-" + index,
          step,
          kind: "tool",
          title: label,
          toolName: call.name,
          detail: targetSummary,
          status: "running",
        };
        timeline.push(item);
        onEvent?.({ type: "tool_start", ...event, targetSummary });
        const start = performance.now();
        let outcome: HarnessToolExecutionOutcome;
        try {
          outcome = await executor.executeTool(call, step, signal);
        } catch (error) {
          signal.throwIfAborted();
          const reason = error instanceof Error ? error.message : String(error);
          outcome = {
            ok: false,
            status: "error",
            summary: reason,
            error: reason,
            mutatedCanvas: false,
            result: { ok: false, error: reason },
          };
        } finally {
          previews.finish(call.id);
        }
        madeCanvasOrPlanProgress ||=
          outcome.mutatedCanvas ||
          (outcome.ok &&
            [
              "set_design_plan",
              "finish_artboard",
              "wire_prototype",
              "set_design_tokens",
            ].includes(call.name));
        const durationMs = Math.round(performance.now() - start);
        Object.assign(item, {
          detail: outcome.summary,
          status: outcome.status,
          durationMs,
        });
        if (!outcome.ok && emittedText) {
          discardReply();
          emittedText = false;
        }
        if (outcome.mutatedCanvas) item.kind = "canvas";
        else if (call.name === "finish_artboard") item.kind = "qa";
        else if (call.name === "web_search" || call.name === "fetch_reference")
          item.kind = "search";
        if (typeof outcome.result.artboardId === "string")
          item.artboardId = outcome.result.artboardId;
        if (Array.isArray(outcome.result.createdNodeIds))
          item.createdNodeIds = outcome.result.createdNodeIds.filter(
            (id): id is string => typeof id === "string",
          );
        signal.throwIfAborted();
        onEvent?.({
          type: "tool_result",
          ...event,
          status: outcome.status,
          summary: outcome.summary,
          durationMs,
          error: outcome.error,
        });
        messages.push({
          role: "tool",
          toolCallId: call.id,
          toolName: call.name,
          text: JSON.stringify(outcome.result),
        });
        if (
          call.name === "finish_artboard" &&
          outcome.ok &&
          item.artboardId &&
          outcome.result.qaPass !== false
        ) {
          completedArtboard = true;
          const name =
            executor.getNodeLedger().find((n) => n.nodeId === item.artboardId)
              ?.name ?? item.artboardId;
          const nextMessages = compactArtboardHistoryMessages(
            messages,
            item.artboardId,
            name,
            outcome.summary,
          );
          if (nextMessages !== messages) compacted = true;
          messages = nextMessages;
          executor.onArtboardCompleted?.(item.artboardId);
          input.onArtboardCompleted?.(item.artboardId);
        }
        if (outcome.imageAttachment && capabilities.supportsVision)
          images.push(outcome.imageAttachment);
        if (outcome.stopWithClarify)
          return result("scope_clarify", outcome.summary);
        const next = guard.recordToolOutcome({
          name: call.name,
          rawArgs: call.arguments,
          ...outcome,
        });
        if (next.action === "abort_doom_loop") {
          const detail = next.reason ?? "工具重复失败。";
          timeline.push({
            id: "stop-" + step,
            kind: "warning",
            step,
            title: "已停止重复尝试",
            detail,
            status: "warning",
          });
          if (recover("工具连续失败")) break;
          return result(
            "doom_loop",
            progress() + "\n已停止重复尝试。" + detail,
          );
        }
        if (next.steeringMessage) steering.push(next.steeringMessage);
      }
      previews.clear();
      if (start === step) continue;
      const batchSummary = await input.afterToolBatch?.(step, signal);
      if (batchSummary) {
        steering.push(batchSummary);
        madeCanvasOrPlanProgress = true;
      }
      const stall = guard.recordTurnProgress({
        madeCanvasOrPlanProgress,
        completedArtboard,
      });
      if (madeCanvasOrPlanProgress) gateRejections = 0;
      if (stall.action === "steer") steering.push(stall.steeringMessage);
      if (stall.action === "abort_stalled") {
        timeline.push({
          id: "stall-" + step,
          kind: "warning",
          step,
          title: "长时间无画布进展，已自动停止",
          detail: stall.reason,
          status: "warning",
        });
        if (recover("原执行方式没有取得进展")) continue;
        return result("doom_loop", progress() + "\n" + stall.reason);
      }
      if (images.length)
        messages.push({
          role: "user",
          text: "请查看这些画板截图，检查排版及对比度。",
          images,
        });
      if (steering.length)
        messages.push({ role: "user", text: steering.join("\n") });
    }
  } finally {
    signal.removeEventListener("abort", previews.clear);
    previews.clear();
    executor.finishRemainingArtboards?.(Math.min(step, maxSteps));
  }
}
