import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AssistantReply } from "./AssistantReply";
import { MAX_CATCHUP_MS, RevealCursor } from "./live-text";
import { DeliveryFilesCard } from "./DeliveryFilesCard";
import { incompleteTurnSummary } from "./incomplete-turn";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  CopyCheck,
  Globe,
  History,
  Sparkles,
} from "../icons";
import { clipboardRequest } from "../../infrastructure/clipboard";
import "../agent-messages.css";
import type { DesignDocument } from "../../domain/document";
import type { AgentChatResult, ScopeProposal } from "../agent-client";
import { MentionKindIcon, type PendingAgentProposal } from "../CanvasAgentBar";
import {
  formatOperationType,
  formatToolName,
  mentionIdentity,
  SCREEN_ROLE_LABELS,
  type ChatMessage,
} from "./agent-copy";

import type { PersistedAgentTurn } from "../../agent/harness/types";
import { AgentTimeline, visibleSteps } from "./AgentTimeline";

interface FinalTail {
  at: number;
  unseen: number;
}

// A result can share a network packet with the last delta. Commit the entire
// formatted answer immediately for copy, accessibility and undo. Advance only
// a paint range across its remaining text, without mutating React's DOM.
const CommittedReply = memo(function CommittedReply({
  text,
  tail,
}: {
  text: string;
  tail?: FinalTail;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!tail || !element || !window.CSS?.highlights || !window.Highlight)
      return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const value = element.textContent ?? "";
    const cursor = new RevealCursor();
    cursor.offset = Math.max(0, value.length - tail.unseen);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    let start = 0;
    const rest = document.createRange();
    rest.selectNodeContents(element);
    const name = "forma-agent-tail";
    const highlight = CSS.highlights.get(name) ?? new Highlight();
    let frame = 0;
    function finish() {
      cancelAnimationFrame(frame);
      highlight.delete(rest);
      if (!highlight.size && CSS.highlights.get(name) === highlight)
        CSS.highlights.delete(name);
      motion.removeEventListener("change", finish);
      document.removeEventListener("visibilitychange", finish);
    }
    const deadline = tail.at + MAX_CATCHUP_MS;
    function paint() {
      const now = performance.now();
      if (
        motion.matches ||
        document.hidden ||
        now >= deadline ||
        !cursor.next(value, now)
      ) {
        finish();
        return;
      }
      while (node && start + node.length <= cursor.offset) {
        start += node.length;
        node = walker.nextNode() as Text | null;
      }
      if (!node) return finish();
      rest.setStart(node, cursor.offset - start);
      frame = requestAnimationFrame(paint);
    }
    highlight.add(rest);
    CSS.highlights.set(name, highlight);
    motion.addEventListener("change", finish);
    document.addEventListener("visibilitychange", finish);
    paint();
    return finish;
  }, [tail, text]);
  const answer = <AssistantReply text={text} />;
  return tail ? <span ref={ref}>{answer}</span> : answer;
});

export type SessionMessage = ChatMessage & Partial<PersistedAgentTurn>;

function CopyMessage({ msg }: { msg: SessionMessage }) {
  const [result, setResult] = useState<"ready" | "done" | "failed">("ready");
  useEffect(() => {
    if (result === "ready") return;
    const timer = setTimeout(() => setResult("ready"), 2200);
    return () => clearTimeout(timer);
  }, [result]);
  if (!msg.text) return null;
  const label = msg.role === "user" ? "复制需求" : "复制回复";
  const status =
    result === "done"
      ? "已复制"
      : result === "failed"
        ? "复制失败，请手动选择文字"
        : "";
  const Icon =
    result === "done" ? CopyCheck : result === "failed" ? AlertTriangle : Copy;
  return (
    <div className="agent-message-copy" data-result={result}>
      <button
        className="icon-btn icon-btn-sm"
        type="button"
        aria-label={label}
        data-tip={status || label}
        data-tip-side="top"
        data-tip-desc={
          msg.role === "user" && msg.webSearchRequested === false
            ? "本轮未请求联网"
            : undefined
        }
        onClick={async () => {
          try {
            await clipboardRequest(navigator.clipboard.writeText(msg.text));
            setResult("done");
          } catch {
            setResult("failed");
          }
        }}
      >
        <Icon size={13} aria-hidden="true" />
      </button>
      <span role="status">{status}</span>
    </div>
  );
}

export function StatsPills({ stats }: { stats: AgentChatResult["stats"] }) {
  const items = [
    stats.created > 0 && `新增 ${stats.created} 层`,
    stats.updated > 0 && `调整 ${stats.updated} 层`,
    stats.removed > 0 && `移除 ${stats.removed} 层`,
    stats.componentsInserted > 0 && `${stats.componentsInserted} 组件`,
    stats.tokensBound > 0 && `${stats.tokensBound} 变量`,
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="agent-cap-pills agent-change-stats">
      {items.map((label) => (
        <span key={String(label)} className="agent-cap-pill">
          {label}
        </span>
      ))}
    </div>
  );
}

export function ScopeProposalCard({
  scope,
  confirmed,
  disabled,
  choices,
  invalidatedReason,
  onChoice,
  onConfirm,
}: {
  scope: ScopeProposal;
  confirmed: boolean;
  disabled: boolean;
  choices: string[];
  invalidatedReason?: string;
  onChoice: (index: number, choice: string) => void;
  onConfirm: () => void;
}) {
  const libraryLabel = scope.targetLibraryName ?? scope.targetLibraryId;
  return (
    <div className="agent-scope-card" role="group" aria-label="生成范围确认">
      <div className="agent-scope-heading">
        <strong>方案范围 · {scope.screens.length} 页</strong>
        {libraryLabel && (
          <span className="agent-scope-library">{libraryLabel}</span>
        )}
      </div>
      <p>{scope.summary}</p>
      <ol className="agent-scope-screens">
        {scope.screens.map((screen) => (
          <li key={screen.refId}>
            <div>
              <strong>{screen.name}</strong>
              <span>{SCREEN_ROLE_LABELS[screen.role]}</span>
              <small>
                {screen.width} × {screen.height}
              </small>
            </div>
            <p>{screen.summary}</p>
          </li>
        ))}
      </ol>
      {!!scope.reusedAssets.length && (
        <p className="agent-scope-meta">
          <strong>复用组件</strong> · {scope.reusedAssets.join("、")}
        </p>
      )}
      {!!scope.customModules.length && (
        <p className="agent-scope-meta">
          <strong>新建模块</strong> · {scope.customModules.join("、")}
        </p>
      )}
      {scope.decisions?.map((decision, i) => (
        <fieldset
          key={i}
          disabled={disabled || confirmed || !!invalidatedReason}
        >
          <legend>{decision.question}</legend>
          <div>
            {[
              ...new Set([
                decision.defaultChoice,
                ...(decision.alternatives ?? []),
              ]),
            ].map((choice) => (
              <button
                type="button"
                key={choice}
                aria-pressed={choices[i] === choice}
                onClick={() => onChoice(i, choice)}
              >
                {choices[i] === choice && (
                  <Check aria-hidden="true" size={12} />
                )}
                {choice}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      {invalidatedReason && (
        <p className="agent-scope-invalid" role="status">
          {invalidatedReason}
        </p>
      )}
      <button
        type="button"
        className="primary wide"
        disabled={disabled || confirmed || !!invalidatedReason}
        onClick={onConfirm}
      >
        {confirmed ? "范围已确认" : "确认并直接生成"}
      </button>
    </div>
  );
}

export function CallDetails({
  message,
  onFocusNode,
}: {
  message: SessionMessage;
  onFocusNode?(id: string): void;
}) {
  const {
    toolTrace = [],
    activatedSkills = [],
    diagnostics = [],
    critiqueNotes = [],
    recalledEpisodes = [],
  } = message;
  if (
    message.modelRequests === undefined &&
    !message.timeline?.length &&
    !message.thoughtText &&
    !toolTrace.length &&
    !activatedSkills.length &&
    !diagnostics.length &&
    !critiqueNotes.length &&
    !recalledEpisodes.length
  )
    return null;

  const steps = message.timeline?.length
    ? visibleSteps(message.timeline, message.thoughtText)
    : toolTrace;
  const errors =
    diagnostics.filter((d) => d.severity === "error").length +
    steps.filter((s) => s.status === "error").length;
  const warnings =
    diagnostics.length + steps.filter((s) => s.status === "warning").length;
  return (
    <details className="agent-call-details">
      <summary>
        <ChevronRight aria-hidden="true" size={12} />
        生成过程{steps.length ? ` · ${steps.length} 步` : ""}
        {errors ? (
          <span className="agent-detail-errors">{errors} 条错误</span>
        ) : (
          warnings > 0 && <span>{warnings} 条提醒</span>
        )}
      </summary>
      {message.modelRequests !== undefined && (
        <small
          data-tip="主模型生成请求，含并行起稿与自动续做"
          data-tip-side="top"
        >
          {message.modelRequests} 次生成请求
        </small>
      )}
      {message.timeline?.length || message.thoughtText ? (
        <AgentTimeline
          busy={false}
          items={message.timeline ?? []}
          thoughtText={message.thoughtText ?? ""}
          onFocusNode={onFocusNode}
        />
      ) : null}
      {recalledEpisodes.length > 0 && (
        <div className="agent-detail-block">
          <strong>
            <History size={12} aria-hidden="true" /> 参考的历史设计 ·{" "}
            {recalledEpisodes.length}
          </strong>
          <ul aria-label="参考的项目记忆">
            {recalledEpisodes.map((ep) => (
              <li key={ep.id}>
                <span>{ep.title}</span>
                <small> · {ep.sourceFileName}</small>
                {!!ep.matchReasons?.length && (
                  <div className="agent-skill-meta">
                    {ep.matchReasons.join(" · ")}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {critiqueNotes.length > 0 && (
        <div className="agent-critique-notes">
          <strong>画面细节优化</strong>
          <ul>
            {critiqueNotes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </div>
      )}
      {!message.timeline?.length && toolTrace.length > 0 && (
        <ol className="agent-trace-list">
          {toolTrace.map((item, i) => (
            <li key={i}>
              <div className="agent-tool-step">
                <span className="agent-tool-human">
                  {formatToolName(item.name)}
                </span>
                <span className="agent-cap-pill" data-status={item.status}>
                  {{ ok: "完成", warning: "提醒", error: "失败" }[item.status]}
                </span>
              </div>
              <span className="agent-skill-meta">
                {item.summary}
                {" · "}
                <code className="agent-tool-raw">{item.name}</code>
              </span>
              {item.detail && <p>{item.detail}</p>}
            </li>
          ))}
        </ol>
      )}
      {activatedSkills.length > 0 && (
        <div className="agent-chips-row" aria-label="已激活技能">
          {activatedSkills.map((name) => (
            <span className="agent-skill-badge" key={name}>
              <BookOpen size={10} />
              {name}
            </span>
          ))}
        </div>
      )}
      {diagnostics.map((d, i) => (
        <p key={i} className="agent-diagnostic" data-severity={d.severity}>
          <strong>{d.severity === "error" ? "错误" : "提醒"}</strong> ·{" "}
          {d.message}
          {d.suggestion && <span>{d.suggestion}</span>}
        </p>
      ))}
    </details>
  );
}

export function ProposalPreviewCard({
  proposal,
  document,
  applying,
  focusNode,
  onApply,
  onDiscard,
}: {
  proposal: PendingAgentProposal;
  document: DesignDocument;
  applying: boolean;
  focusNode?(id: string): void;
  onApply(): void;
  onDiscard(): void;
}) {
  const isStale = proposal.transaction.baseRevision !== document.revision;
  const opCount = proposal.transaction.operations.length;

  return (
    <div className="proposal" role="region" aria-label="设计预览待确认">
      <div className="agent-proposal-head">
        <h3>
          <Sparkles size={14} aria-hidden="true" />
          设计预览已就绪
        </h3>
      </div>
      {proposal.summary && (
        <p className="agent-proposal-summary">{proposal.summary}</p>
      )}
      {proposal.stats && <StatsPills stats={proposal.stats} />}
      {isStale && (
        <p className="agent-proposal-stale" role="status">
          <AlertTriangle size={12} />
          画布在生成后已有改动，请重新生成以应用
        </p>
      )}
      <details className="agent-proposal-ops">
        <summary>
          <ChevronRight aria-hidden="true" size={12} />
          查看改动明细 · {opCount} 项
        </summary>
        <ul>
          {proposal.transaction.operations.map((op, i) => {
            const id =
              op.type === "create"
                ? op.node.parentId
                : op.type === "insertComponent"
                  ? op.parentId
                  : "id" in op &&
                      !["putToken", "putImage", "putFont"].includes(op.type)
                    ? op.id
                    : undefined;
            const target = document.nodes.find((n) => n.id === id);
            const targetName =
              op.type === "create"
                ? op.node.name
                : op.type === "insertComponent"
                  ? op.componentId
                  : op.type === "putLibrary" || op.type === "updateLibrary"
                    ? op.library.name
                    : (target?.name ?? ("id" in op ? op.id : "设计规范"));
            const verb = formatOperationType(op.type);
            return (
              <li key={i}>
                {target && focusNode ? (
                  <button
                    type="button"
                    className="agent-op-link"
                    data-tip={`在画布定位「${target.name}」`}
                    onClick={() => focusNode(target.id)}
                  >
                    <span className="agent-op-verb">{verb}</span>
                    <span className="agent-op-target">{targetName}</span>
                  </button>
                ) : (
                  <span className="agent-op-row">
                    <span className="agent-op-verb">{verb}</span>
                    <span className="agent-op-target">{targetName}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </details>
      <div className="agent-proposal-actions">
        <button
          type="button"
          className="primary"
          disabled={applying || isStale}
          onClick={onApply}
        >
          <Check size={13} />
          应用到画布
        </button>
        <button type="button" disabled={applying} onClick={onDiscard}>
          丢弃
        </button>
      </div>
    </div>
  );
}

export function ChatMessageItem({
  msg,
  tail,
  canLocateDelivery,
  onPreviewDelivery,
  canRollbackTurn,
  onRollbackTurn,
  onFocusNode,
  isLatestAssistant,
  scopeDisabled,
  invalidatedReason,
  onScopeChoice,
  onScopeConfirm,
}: {
  msg: SessionMessage;
  tail?: FinalTail;
  canLocateDelivery?: boolean;
  onPreviewDelivery?(id: string): void;
  canRollbackTurn?: boolean;
  onRollbackTurn?(): void;
  onFocusNode?(id: string): void;
  isLatestAssistant: boolean;
  scopeDisabled: boolean;
  invalidatedReason?: string;
  onScopeChoice(index: number, choice: string): void;
  onScopeConfirm(): void;
}) {
  const partial =
    msg.directApplied &&
    !msg.rolledBack &&
    Boolean(
      (msg.stoppedReason && msg.stoppedReason !== "completed") ||
      incompleteTurnSummary(msg),
    );
  const delivery =
    !partial && !msg.rolledBack && !msg.discarded ? msg.delivery : undefined;
  const user = msg.role === "user";
  return (
    <div
      role="group"
      aria-label={user ? "我的需求" : "助手回复"}
      className={`agent-msg agent-msg-${msg.role}`}
    >
      {user ? (
        <CopyMessage msg={msg} />
      ) : (
        <div className="agent-msg-head">
          <span
            className="agent-msg-role"
            data-tip={msg.modelUsed}
            data-tip-side="top"
          >
            <Sparkles aria-hidden="true" size={14} />
            {msg.providerName === "本机 Codex" ? msg.providerName : "Forma AI"}
          </span>
          {(msg.directApplied || msg.rolledBack) && (
            <div className="harness-direct-bar">
              <span
                className="agent-msg-badge"
                data-incomplete={partial || undefined}
                data-reverted={msg.rolledBack || undefined}
              >
                {!msg.rolledBack && !partial && (
                  <Check size={12} aria-hidden="true" />
                )}
                {msg.rolledBack
                  ? "已撤回"
                  : partial
                    ? "部分完成"
                    : "已写入画布"}
              </span>
              {canRollbackTurn && !msg.rolledBack && (
                <button
                  type="button"
                  onClick={onRollbackTurn}
                  data-tip="撤回本轮（⌘Z）"
                  data-tip-side="top"
                >
                  撤回本轮
                </button>
              )}
            </div>
          )}
          {msg.applied && !msg.directApplied && (
            <span className="agent-msg-badge">
              <Check size={10} />
              已应用
            </span>
          )}
          {msg.discarded && (
            <span className="agent-msg-badge is-discarded">已丢弃</span>
          )}
          <CopyMessage msg={msg} />
        </div>
      )}

      {msg.mentions && msg.mentions.length > 0 && (
        <div className="agent-chips-row">
          {msg.mentions.map((m) => (
            <span key={mentionIdentity(m)} className="agent-mention-chip">
              <MentionKindIcon kind={m.kind} />
              <span className="agent-chip-label">@{m.label}</span>
            </span>
          ))}
        </div>
      )}

      {msg.attachments && msg.attachments.length > 0 && (
        <div className="agent-chips-row">
          {msg.attachments.map((att, idx) => (
            <span key={`${att.name}:${idx}`} className="agent-attachment-chip">
              <img
                className="agent-attachment-thumb"
                src={att.dataUrl}
                alt={att.name}
              />
              <span className="agent-chip-label">{att.name}</span>
            </span>
          ))}
        </div>
      )}

      {delivery && (
        <DeliveryFilesCard
          delivery={delivery}
          locate={canLocateDelivery ? onFocusNode : undefined}
          preview={
            canLocateDelivery && msg.designPlan?.flows.length
              ? onPreviewDelivery
              : undefined
          }
        />
      )}
      {delivery ? (
        <details className="agent-delivery-explanation">
          <summary>
            <ChevronRight aria-hidden="true" size={12} />
            查看生成说明
          </summary>
          <div className="agent-msg-text">
            <CommittedReply text={msg.text} />
          </div>
          {msg.stats && <StatsPills stats={msg.stats} />}
        </details>
      ) : (
        <div className="agent-msg-text">
          {msg.role === "assistant" ? (
            <CommittedReply text={msg.text} tail={tail} />
          ) : (
            msg.text
          )}
        </div>
      )}
      {user && msg.webSearchRequested !== undefined && (
        <small
          className="agent-request-receipt"
          data-requested={msg.webSearchRequested}
          data-tip="本轮发送时的联网参考选项"
          data-tip-side="top"
        >
          {msg.webSearchRequested && <Globe aria-hidden="true" size={11} />}
          {msg.webSearchRequested ? "已请求联网" : "未请求联网"}
        </small>
      )}
      {msg.scopeProposal && (
        <ScopeProposalCard
          scope={msg.scopeProposal}
          choices={
            msg.scopeChoices ??
            msg.scopeProposal.decisions?.map((d) => d.defaultChoice) ??
            []
          }
          invalidatedReason={invalidatedReason}
          onChoice={onScopeChoice}
          confirmed={!!msg.scopeConfirmed}
          disabled={scopeDisabled || !isLatestAssistant}
          onConfirm={onScopeConfirm}
        />
      )}
      {msg.stats &&
        !delivery &&
        (!msg.proposalId ||
          msg.applied ||
          msg.directApplied ||
          msg.discarded) && <StatsPills stats={msg.stats} />}
      {msg.role === "assistant" && (
        <CallDetails message={msg} onFocusNode={onFocusNode} />
      )}
    </div>
  );
}
