import {
  useLayoutEffect,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  AtSign,
  Box,
  Check,
  Columns3,
  Component,
  History,
  ImagePlus,
  LoaderCircle,
  MessageSquare,
  StyleSwatch,
  Search,
  Sparkles,
  Stop,
  Variable,
  X,
  Zap,
} from "./icons";
import {
  ParallelPagesButton,
  type CanvasEngineOptions,
} from "./agent/ParallelPagesButton";
import { AgentActivity } from "./agent/AgentActivity";
import { AssistantReply } from "./agent/AssistantReply";
import { LiveText } from "./agent/LiveText";
import type { LiveTextSource } from "./agent/live-text";
import type { DesignDocument } from "../domain/document";
import {
  resolveProjectMemoryScope,
  type DesignEpisode,
} from "../agent/project-memory";
import {
  collectDocumentMentions,
  readImageFileAsAttachment,
  type AgentAttachment,
  type AgentMention,
  type AgentStatusResponse,
  type PendingAgentProposal as ClientProposal,
  type RoutingPreference,
} from "./agent-client";
import {
  codexEditPrompts,
  compactModelLabel,
  contextualStarters,
  type ComposerInput,
} from "./agent/agent-copy";
import "./agent-ui.css";
import "./agent-wave-a.css";
import "./agent-canvas-experience.css";

export type PendingAgentProposal = ClientProposal & {
  scopeProjectId: string;
  explorationCount?: 1 | 3;
};
export const MAX_EPISODE_MENTIONS = 8;
export const episodeMentionLimitNote = "单轮最多引用 8 条历史需求";

export function episodeLimitReached(mentions: AgentMention[]) {
  return (
    mentions.filter((mention) => mention.kind === "episode").length >=
    MAX_EPISODE_MENTIONS
  );
}
export const canvasScopeReady = "forma:canvas-scope-ready";

import { CodexSourcePicker, type CodexSourceProps } from "./CodexSourcePicker";
export interface CanvasAgentBarProps extends CodexSourceProps {
  open: boolean;
  focusTick?: number;
  onClose(): void;
  document: DesignDocument;
  scopeProjectId?: string;
  projectEpisodes?: DesignEpisode[];
  selection: string | null;
  selectionCount: number;
  viewportCenter?: { x: number; y: number };
  status: AgentStatusResponse | null;
  pendingProposal: PendingAgentProposal | null;
  applyingProposal?: boolean;
  busy: boolean;
  progressText: string;
  progressSource?: LiveTextSource;
  thoughtSource?: LiveTextSource;
  completion?: { id: string; text: string };
  engine?: CanvasEngineOptions;
  error: string;
  onOpenConfig(): void;
  onSendPrompt(input: {
    pageId: string | undefined;
    scopeProjectId: string;
    prompt: string;
    mentions: AgentMention[];
    attachments?: { name: string; mimeType: string; dataUrl: string }[];
    routingPreference?: RoutingPreference;
    explorationCount?: 1 | 3;
  }): void;
  onCancel(): void;
  onApplyProposal(): void;
  onDiscardProposal(): void;
  onOpenFullChat(): void;
  transferDraft?(draft: ComposerInput): boolean;
}

const MENTION_KIND_LABELS: Record<AgentMention["kind"], string> = {
  component: "组件",
  variable: "变量",
  style: "样式",
  node: "画板",
  episode: "历史设计",
};

const ROUTING_PREF_LABELS: Record<RoutingPreference, string> = {
  auto: "智能路由",
  fast: "极速",
  flagship: "旗舰",
};

const noEpisodes: DesignEpisode[] = [];

export function MentionKindIcon({ kind }: { kind: AgentMention["kind"] }) {
  switch (kind) {
    case "component":
      return (
        <Component size={12} style={{ color: "var(--figma-purple-soft)" }} />
      );
    case "variable":
      return <Variable size={12} />;
    case "style":
      return <StyleSwatch size={12} />;
    case "node":
      return <Box size={12} />;
    case "episode":
      return <History size={12} />;
  }
}

export function AgentMentionPopover({
  document,
  episodes = noEpisodes,
  attached,
  initialQuery = "",
  placement = "top",
  onSelect,
  onClose,
}: {
  document: DesignDocument;
  episodes?: DesignEpisode[];
  attached: AgentMention[];
  initialQuery?: string;
  placement?: "top" | "inline";
  onSelect(item: AgentMention): void;
  onClose(): void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [kindFilter, setKindFilter] = useState<"all" | AgentMention["kind"]>(
    "all",
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo(
    () => collectDocumentMentions(document, episodes),
    [document, episodes],
  );
  const episodeById = useMemo(
    () => new Map(episodes.map((ep) => [ep.id, ep])),
    [episodes],
  );
  const attachedKeys = useMemo(
    () => new Set(attached.map((m) => `${m.kind}:${m.id}`)),
    [attached],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems
      .filter((item) => {
        if (attachedKeys.has(`${item.kind}:${item.id}`)) return false;
        if (kindFilter !== "all" && item.kind !== kindFilter) return false;
        if (!q) return true;
        const ep = item.kind === "episode" && episodeById.get(item.id);
        return (
          item.label.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          MENTION_KIND_LABELS[item.kind].includes(q) ||
          (ep &&
            [
              ep.sourceFileName,
              ep.libraryName ?? "",
              ep.summary,
              ...ep.tags,
            ].some((text) => text.toLowerCase().includes(q)))
        );
      })
      .slice(0, 40);
  }, [allItems, attachedKeys, episodeById, kindFilter, query]);

  const listboxId = useId();
  const activeItem = filtered[activeIndex];
  const optionId = (item: AgentMention) =>
    listboxId + "-" + item.kind + "-" + encodeURIComponent(item.id);
  const atLimit = episodeLimitReached(attached);
  const blocked = (item: AgentMention) => item.kind === "episode" && atLimit;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, kindFilter]);

  return (
    <div
      className={`agent-mention-popover ${placement === "inline" ? "is-inline" : ""}`}
      role="dialog"
      aria-label="引用设计元素"
      data-escape-local="true"
      onKeyDown={(ev) => {
        ev.stopPropagation();
        if (ev.nativeEvent.isComposing) return;
        if (ev.key === "Escape") {
          ev.preventDefault();
          onClose();
        } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
          ev.preventDefault();
          if (!filtered.length) return;
          const step = ev.key === "ArrowDown" ? 1 : -1;
          const index =
            (activeIndex + step + filtered.length) % filtered.length;
          setActiveIndex(index);
          inputRef.current?.focus({ preventScroll: true });
          listRef.current?.children[index]?.scrollIntoView({
            block: "nearest",
          });
        } else if (
          ev.key === "Enter" &&
          ev.target === inputRef.current &&
          filtered[activeIndex]
        ) {
          ev.preventDefault();
          if (!blocked(filtered[activeIndex])) onSelect(filtered[activeIndex]);
        }
      }}
    >
      <div className="agent-mention-search-row">
        <Search size={12} />
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeItem ? optionId(activeItem) : undefined}
          type="text"
          aria-label="搜索组件、变量、样式、画板或历史需求"
          placeholder="搜索组件、样式、画板或历史设计…"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="关闭引用列表"
          title="关闭引用列表"
          data-tip="关闭引用列表"
          data-tip-kbd="Esc"
          data-tip-side="top"
          onClick={onClose}
        >
          <X size={12} />
        </button>
      </div>
      <div className="agent-mention-tabs" role="tablist" aria-label="引用类别">
        {(
          [
            ["all", "全部"],
            ["component", "组件"],
            ["variable", "变量"],
            ["style", "样式"],
            ["node", "画板"],
            ["episode", "历史需求"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kindFilter === k}
            className={kindFilter === k ? "active" : ""}
            onClick={() => {
              setKindFilter(k);
              inputRef.current?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {atLimit && (
        <div role="status" className="agent-memory-note">
          {episodeMentionLimitNote}
        </div>
      )}
      <div
        id={listboxId}
        ref={listRef}
        className="agent-mention-list"
        role="listbox"
        aria-label="可引用项"
      >
        {filtered.length === 0 ? (
          <div className="agent-mention-empty">
            {allItems.length === 0
              ? "当前文档暂无可引用的组件、变量或画板"
              : "没有匹配的引用项"}
          </div>
        ) : (
          filtered.map((item, idx) => {
            const ep = item.kind === "episode" && episodeById.get(item.id);
            return (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                id={optionId(item)}
                role="option"
                aria-disabled={blocked(item)}
                aria-selected={idx === activeIndex}
                className={`agent-mention-item ${idx === activeIndex ? "is-active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onClick={() => {
                  if (!blocked(item)) onSelect(item);
                }}
              >
                <MentionKindIcon kind={item.kind} />
                <span className="agent-mention-item-name">
                  {item.label}
                  {ep && (
                    <small className="agent-mention-item-sub">
                      {[ep.sourceFileName, ep.libraryName]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                </span>
                <span className="agent-mention-item-kind">
                  {MENTION_KIND_LABELS[item.kind]}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function formatProposalHudSummary(proposal: PendingAgentProposal): string {
  const s = proposal.stats;
  if (s) {
    const parts: string[] = [];
    if (s.created > 0) parts.push(`新增 ${s.created} 层`);
    if (s.updated > 0) parts.push(`调整 ${s.updated} 层`);
    if (s.componentsInserted > 0) parts.push(`${s.componentsInserted} 个组件`);
    if (s.tokensBound > 0) parts.push(`${s.tokensBound} 处变量`);
    if (parts.length > 0) {
      return `预览中 · ${parts.join(" · ")}`;
    }
  }
  if (proposal.summary.trim()) {
    return `预览中 · ${proposal.summary.trim()}`;
  }
  return `预览中 · ${proposal.transaction.operations.length} 项改动`;
}

export function CanvasAgentBar({
  open,
  focusTick = 0,
  onClose,
  document,
  scopeProjectId,
  projectEpisodes,
  selection,
  selectionCount,
  localCodex = false,
  onLocalCodexChange,
  status,
  pendingProposal,
  applyingProposal = false,
  busy,
  progressText,
  progressSource,
  thoughtSource,
  completion,
  engine,
  error,
  onOpenConfig,
  onSendPrompt,
  onCancel,
  onApplyProposal,
  onDiscardProposal,
  onOpenFullChat,
  transferDraft,
}: CanvasAgentBarProps) {
  const [prompt, setPrompt] = useState("");
  const [mentions, setMentions] = useState<AgentMention[]>([]);
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [localError, setLocalError] = useState("");
  const [routingPreference, setRoutingPreference] = useState<
    "" | RoutingPreference
  >("");
  const routeOverride =
    !localCodex && !engine?.managedCli && routingPreference
      ? { routingPreference }
      : {};
  const [draftExploration, setDraftExploration] = useState<1 | 3>(1);
  const explorationCount = engine?.explorationCount ?? draftExploration;
  const setExplorationCount =
    engine?.setExplorationCount ?? setDraftExploration;
  const effectiveExplorationCount: 1 | 3 =
    localCodex || selectionCount > 0 ? 1 : explorationCount;

  const stackRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const runningHere = useRef(false);
  const [replyId, setReplyId] = useState<string>();

  // Only surface a completed turn seen in this dock. A historical message
  // must not appear to be the result of a new selection or cancelled request.
  useLayoutEffect(() => {
    if (!open || busy || pendingProposal || error) setReplyId(undefined);
    else if (runningHere.current) setReplyId(completion?.id);
    runningHere.current = open && busy;
  }, [open, busy, pendingProposal, error, completion?.id]);
  useLayoutEffect(() => {
    setReplyId(undefined);
  }, [selection, selectionCount, localCodex]);

  const selectedNode = useMemo(
    () => (selection ? document.nodes.find((n) => n.id === selection) : null),
    [document.nodes, selection],
  );
  const starters = useMemo(
    () =>
      localCodex
        ? codexEditPrompts(selectedNode, selectionCount)
        : contextualStarters(selectedNode, document, selectionCount),
    [localCodex, selectedNode, document, selectionCount],
  );

  useEffect(() => {
    if (!projectEpisodes) return;
    setMentions((previous) => {
      const scoped = previous.filter(
        (m) =>
          m.kind !== "episode" || projectEpisodes.some((ep) => ep.id === m.id),
      );
      return scoped.length === previous.length ? previous : scoped;
    });
  }, [projectEpisodes]);

  // Recheck only on selection or workspace resize, never for each streamed token.
  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack) return;
    const stage = stack.closest?.(".app")?.querySelector(".editor-canvas");
    if (!stage) return;
    const place = () => {
      const target = stage
        .querySelector(".selection-overlay")
        ?.getBoundingClientRect();
      if (!target) {
        stack.removeAttribute("data-dock");
        return;
      }
      const canvas = stage.getBoundingClientRect();
      const below = canvas.bottom - target.bottom - 72;
      const above = target.top - canvas.top - 12;
      stack.dataset.dock =
        below < stack.offsetHeight + 8 && above > below ? "top" : "bottom";
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [open, focusTick, selection, selectionCount, !!pendingProposal]);

  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => {
        const target =
          textareaRef.current ??
          stackRef.current?.querySelector<HTMLButtonElement>(
            ".canvas-agent-stop-btn, .hud-refine",
          );
        target?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame?.(frame);
    } else {
      setMentionOpen(false);
      setLocalError("");
    }
  }, [open, focusTick]);

  // A replaced submit / stop control relinquishes focus to the body. Keep
  // keyboard edits inside the dock unless the user has focused another surface.
  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (
      !open ||
      !stack ||
      stack.ownerDocument.activeElement !== stack.ownerDocument.body
    )
      return;
    const target =
      textareaRef.current ??
      stack.querySelector?.<HTMLButtonElement>(
        ".canvas-agent-stop-btn, .hud-refine",
      );
    target?.focus({ preventScroll: true });
  }, [
    open,
    busy,
    !!pendingProposal,
    applyingProposal,
    mentions.length,
    attachments.length,
  ]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener(canvasScopeReady, onOpenFullChat);
    return () => window.removeEventListener(canvasScopeReady, onOpenFullChat);
  }, [open, onOpenFullChat]);

  // Auto-grow textarea cleanly up to 96px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof el.scrollHeight !== "number") return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [prompt, open, busy, !!pendingProposal]);

  if (!open && !pendingProposal) return null;

  const isConfigured =
    localCodex ||
    !!engine?.managedCli ||
    Boolean(status?.configured && status.activeProfile);
  const supportsVision = Boolean(
    status?.activeProfile?.capabilities.supportsVision,
  );
  const hasContext = mentions.length > 0 || attachments.length > 0;
  const localContextBlocked = localCodex && hasContext;
  const submitBlocked =
    localContextBlocked || (localCodex && selectionCount > 1);
  const isProposalStale =
    pendingProposal != null &&
    pendingProposal.transaction.baseRevision !== document.revision;

  const scopeText = selectedNode
    ? `当前选区：${selectedNode.name}`
    : selectionCount > 1
      ? `已选 ${selectionCount} 个图层`
      : localCodex
        ? "当前页面 · 新建流程"
        : "新建画板 · 当前页面";

  function handleSubmit() {
    const trimmed = prompt.trim();
    if (!trimmed || busy || submitBlocked) return;
    if (!isConfigured) {
      onOpenConfig();
      return;
    }
    setLocalError("");
    setMentionOpen(false);
    onSendPrompt({
      pageId: document.activePage,
      scopeProjectId:
        scopeProjectId ??
        resolveProjectMemoryScope({ fileKey: "forma.document.v1" })
          .scopeProjectId,
      prompt: trimmed,
      mentions: localCodex ? [] : mentions,
      attachments:
        !localCodex && supportsVision && attachments.length
          ? attachments
          : undefined,
      ...(localCodex
        ? {}
        : {
            ...routeOverride,
            explorationCount: effectiveExplorationCount,
          }),
    });
    setPrompt("");
    setMentions([]);
    setAttachments([]);
  }

  function handleSelectMention(item: AgentMention) {
    if (item.kind === "episode" && episodeLimitReached(mentions)) {
      setLocalError(episodeMentionLimitNote);
      return;
    }
    setMentions((prev) =>
      prev.some((m) => m.kind === item.kind && m.id === item.id)
        ? prev
        : [...prev, item],
    );
    setPrompt((prev) =>
      prev.replace(/(?:^|\s)@[^\s@]*$/, (m) => (m.startsWith(" ") ? " " : "")),
    );
    setMentionOpen(false);
    setMentionQuery("");
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  async function handleAddImages(files: FileList | null) {
    if (!files || !files.length) return;
    setLocalError("");
    const next: AgentAttachment[] = [];
    for (const file of Array.from(files).slice(0, 3 - attachments.length)) {
      try {
        next.push(await readImageFileAsAttachment(file));
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : "读取参考图失败");
      }
    }
    if (next.length) {
      setAttachments((prev) => [...prev, ...next].slice(0, 3));
    }
  }

  function expandChat() {
    if (!busy && transferDraft && (prompt || hasContext)) {
      if (localContextBlocked) return;
      if (!transferDraft({ prompt, mentions, attachments, ...routeOverride })) {
        setLocalError("侧栏已有草稿。两份草稿已分别保留，请先处理侧栏内容。");
        return;
      }
      setPrompt("");
      setMentions([]);
      setAttachments([]);
    }
    onOpenFullChat();
  }

  const displayError = localError || error;
  const showSuggestions = !mentionOpen && !prompt.trim() && !hasContext;
  const reply = replyId && completion?.id === replyId ? completion.text : "";

  return (
    <div
      className="canvas-agent-stack"
      ref={stackRef}
      onPointerDown={(ev) => ev.stopPropagation()}
      onCopy={(ev) => ev.stopPropagation()}
      onCut={(ev) => ev.stopPropagation()}
      onPaste={(ev) => ev.stopPropagation()}
      onKeyDownCapture={(ev) => {
        // WebKit can otherwise navigate back, including from a picker button.
        if (
          (ev.key === "Backspace" || ev.key === "Delete") &&
          ev.target instanceof Element &&
          ev.target.closest("button")
        )
          ev.preventDefault();
      }}
      onKeyDown={(ev) => {
        // Isolate keyboard input from canvas shortcuts (V, F, R, T, Space, Backspace)
        if (ev.key === "F6") return;
        ev.stopPropagation();
        if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
          ev.preventDefault();
          if (mentionOpen) {
            setMentionOpen(false);
          } else if (open) {
            onClose();
          }
        }
      }}
    >
      {/* 1. Live Preview HUD */}
      {pendingProposal && (
        <div
          className="canvas-agent-hud"
          role="region"
          aria-label="AI 预览操作栏"
        >
          <span className="canvas-agent-hud-summary" role="status">
            {busy ? (
              <LoaderCircle
                size={14}
                className="agent-spin"
                aria-hidden="true"
              />
            ) : (
              <Sparkles
                size={14}
                style={{ color: "var(--forma-action)", flexShrink: 0 }}
              />
            )}
            <span title={formatProposalHudSummary(pendingProposal)}>
              {busy && !open && progressText
                ? progressText
                : formatProposalHudSummary(pendingProposal)}
            </span>
          </span>

          {pendingProposal.codexSelection !== undefined && (
            <details className="codex-change-list">
              <summary>查看改动</summary>
              <p>{pendingProposal.reply}</p>
            </details>
          )}
          {isProposalStale && (
            <span className="canvas-agent-hud-stale" role="status">
              <AlertTriangle size={11} />
              画布已变更，请重新生成
            </span>
          )}

          <div className="canvas-agent-hud-actions">
            <button
              type="button"
              className="hud-accept"
              disabled={isProposalStale || applyingProposal || busy}
              onClick={onApplyProposal}
            >
              <Check size={12} />
              采纳到画布
            </button>
            <button
              type="button"
              className="hud-refine"
              disabled={applyingProposal || busy}
              onClick={onOpenFullChat}
            >
              继续微调
            </button>
            <button
              type="button"
              className="hud-discard"
              disabled={applyingProposal || busy}
              onClick={onDiscardProposal}
            >
              丢弃
            </button>
          </div>
        </div>
      )}

      {/* 2. Canvas Inline Prompt Bar */}
      {open && (!pendingProposal || busy) && (
        <div
          className="canvas-agent-bar"
          role="region"
          aria-label="画布 AI 快捷对话栏"
        >
          {!localCodex && mentionOpen && (
            <AgentMentionPopover
              document={document}
              episodes={projectEpisodes}
              attached={mentions}
              initialQuery={mentionQuery}
              onSelect={handleSelectMention}
              onClose={() => {
                setMentionOpen(false);
                requestAnimationFrame(() => textareaRef.current?.focus());
              }}
            />
          )}

          <div className="canvas-agent-bar-top">
            <span className="canvas-agent-scope-pill" title={scopeText}>
              <Sparkles size={14} aria-hidden="true" />
              <span>{scopeText}</span>
            </span>

            <div className="canvas-agent-top-right">
              {!busy && (
                <>
                  <CodexSourcePicker
                    localCodex={localCodex}
                    onLocalCodexChange={onLocalCodexChange}
                    disabled={busy}
                  />
                  {!localCodex && engine?.managedCli && (
                    <button
                      type="button"
                      className="canvas-agent-model-chip"
                      aria-label={`当前设计引擎 本机 CLI · ${engine.managedCli}，打开完整对话`}
                      data-tip="本机 CLI"
                      data-tip-desc="在完整对话的设计引擎菜单中切换"
                      data-tip-side="top"
                      onClick={expandChat}
                    >
                      <span>本机 CLI · {engine.managedCli}</span>
                    </button>
                  )}
                  {!localCodex &&
                    !engine?.managedCli &&
                    isConfigured &&
                    status?.activeProfile && (
                      <button
                        type="button"
                        className="canvas-agent-model-chip"
                        aria-label={`当前模型 ${status.activeProfile.providerName} ${status.activeProfile.selectedModel}，点击切换或配置`}
                        data-tip="切换或管理 AI 模型"
                        data-tip-side="top"
                        onClick={onOpenConfig}
                      >
                        <span
                          className="agent-status-dot is-ready"
                          aria-hidden="true"
                        />
                        <span>
                          {compactModelLabel(
                            status.activeProfile.selectedModel,
                          )}
                        </span>
                      </button>
                    )}
                </>
              )}
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="展开完整 AI 对话面板"
                disabled={!busy && localContextBlocked}
                data-tip="打开侧栏完整对话"
                data-tip-desc="查看多轮对话、历史设计与更多创作偏好"
                data-tip-side="top"
                onClick={expandChat}
              >
                <MessageSquare size={15} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭画布 AI 对话栏"
                data-tip="关闭"
                data-tip-kbd="Esc"
                data-tip-side="top"
                onClick={onClose}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {busy ? (
            <div className="canvas-agent-busy">
              <div className="canvas-agent-progress">
                {progressSource && (
                  <LiveText source={progressSource} limit={80} />
                )}
                <AgentActivity
                  source={progressSource}
                  thoughtSource={thoughtSource}
                  tool={progressText}
                />
              </div>
              <button
                type="button"
                className="canvas-agent-stop-btn"
                aria-label="停止生成"
                data-tip="停止生成"
                data-tip-side="top"
                onClick={onCancel}
              >
                <Stop size={10} fill="currentColor" />
                停止
              </button>
            </div>
          ) : (
            <>
              {hasContext && (
                <div className="agent-chips-row">
                  {mentions.map((m) => (
                    <span
                      key={`${m.kind}:${m.id}`}
                      className="agent-mention-chip"
                    >
                      <MentionKindIcon kind={m.kind} />
                      <span className="agent-chip-label">@{m.label}</span>
                      <button
                        type="button"
                        className="agent-chip-remove"
                        aria-label={`移除引用 ${m.label}`}
                        data-tip="移除引用"
                        data-tip-side="top"
                        onClick={() =>
                          setMentions((prev) =>
                            prev.filter(
                              (item) =>
                                !(item.kind === m.kind && item.id === m.id),
                            ),
                          )
                        }
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                  {attachments.map((att, idx) => (
                    <span
                      key={`${att.name}:${idx}`}
                      className="agent-attachment-chip"
                    >
                      <img
                        className="agent-attachment-thumb"
                        src={att.dataUrl}
                        alt={att.name}
                      />
                      <span className="agent-chip-label">{att.name}</span>
                      <button
                        type="button"
                        className="agent-chip-remove"
                        aria-label={`移除参考图 ${att.name}`}
                        data-tip="移除参考图"
                        data-tip-side="top"
                        onClick={() =>
                          setAttachments((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {localContextBlocked && (
                <div className="harness-search-note" role="status">
                  本机 Codex 不支持参考图或引用。请切回模型服务，或移除后发送。
                </div>
              )}
              {showSuggestions && reply ? (
                <button
                  type="button"
                  className="canvas-agent-reply"
                  aria-label="在侧栏查看完整回复"
                  data-tip="查看完整回复"
                  data-tip-side="top"
                  onClick={onOpenFullChat}
                >
                  <span>
                    <AssistantReply text={reply} />
                  </span>
                  <span>
                    查看回复 <ArrowUpRight size={13} aria-hidden="true" />
                  </span>
                </button>
              ) : (
                showSuggestions &&
                starters.length > 0 && (
                  <div
                    className="canvas-agent-starters"
                    aria-label="快捷设计提示"
                  >
                    {starters.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        className="canvas-agent-starter-chip"
                        onClick={() => {
                          setPrompt(starter);
                          requestAnimationFrame(() =>
                            textareaRef.current?.focus(),
                          );
                        }}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                )
              )}
              <textarea
                ref={textareaRef}
                rows={1}
                aria-label="画布 AI 指令"
                placeholder={
                  localCodex
                    ? selection
                      ? "让 Codex 修改当前选区…"
                      : selectionCount > 1
                        ? "请选择一个图层，或清空选区"
                        : "描述页面、弹窗与成功和失败路径…"
                    : selectedNode
                      ? "想怎么调整这个图层？"
                      : selectionCount > 1
                        ? "想怎么调整这些图层？"
                        : "描述想创建的页面或组件…"
                }
                value={prompt}
                onChange={(ev) => {
                  setLocalError("");
                  const val = ev.target.value;
                  setPrompt(val);
                  const inlineMatch = val.match(/(?:^|\s)@([^\s@]*)$/);
                  if (!localCodex && inlineMatch) {
                    setMentionQuery(inlineMatch[1] ?? "");
                    setMentionOpen(true);
                  } else if (mentionOpen && mentionQuery !== "") {
                    setMentionOpen(false);
                    setMentionQuery("");
                  }
                }}
                onKeyDown={(ev) => {
                  if (ev.nativeEvent.isComposing || ev.keyCode === 229) return;
                  if (ev.key === "Enter" && !ev.shiftKey) {
                    ev.preventDefault();
                    handleSubmit();
                  }
                }}
              />

              <div className="canvas-agent-input-row">
                {!localCodex && (
                  <>
                    <button
                      type="button"
                      className={`icon-btn icon-btn-sm ${mentionOpen ? "active" : ""}`}
                      aria-label="引用组件、变量、样式、画板或历史需求"
                      aria-expanded={mentionOpen}
                      data-tip="引用设计元素"
                      data-tip-kbd="@"
                      data-tip-desc="引用画布中的组件、样式变量或历史设计"
                      data-tip-side="top"
                      disabled={busy}
                      onClick={() => {
                        setMentionQuery("");
                        setMentionOpen((v) => !v);
                      }}
                    >
                      <AtSign size={14} />
                    </button>

                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label="添加参考图"
                      data-tip="添加参考图"
                      data-tip-desc={
                        !isConfigured
                          ? "连接支持识图的模型后可上传参考图"
                          : supportsVision
                            ? "上传截图或草图供 AI 参考（最多 3 张）"
                            : "当前模型未开启识图，可在模型设置中调整"
                      }
                      data-tip-side="top"
                      disabled={
                        busy ||
                        !isConfigured ||
                        !supportsVision ||
                        attachments.length >= 3
                      }
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus size={14} />
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      hidden
                      onChange={(ev) => {
                        void handleAddImages(ev.currentTarget.files);
                        ev.currentTarget.value = "";
                      }}
                    />
                  </>
                )}
                {!localCodex && isConfigured && (
                  <div
                    className="wave-canvas-bar-footer"
                    role="group"
                    aria-label="画布生成偏好"
                  >
                    {!selectionCount && (
                      <button
                        type="button"
                        className={`wave-composer-pill-btn ${effectiveExplorationCount === 3 ? "is-active" : ""}`}
                        aria-pressed={effectiveExplorationCount === 3}
                        aria-label="3方案并排探索"
                        disabled={busy}
                        data-tip="1 Prompt 并排探索 3 套方案"
                        data-tip-desc="同时生成极简、专业高密与品牌张力 3 个方向供画布对比选用"
                        data-tip-side="top"
                        onClick={() =>
                          setExplorationCount(explorationCount === 3 ? 1 : 3)
                        }
                      >
                        <Columns3 size={12} aria-hidden="true" />
                        <span>3方案</span>
                      </button>
                    )}

                    {engine && (
                      <ParallelPagesButton
                        options={engine}
                        busy={busy}
                        exploring={effectiveExplorationCount === 3}
                      />
                    )}
                    {!engine?.managedCli && (
                      <label
                        className="wave-composer-route-pill"
                        data-tip="模型路由策略"
                        data-tip-desc="默认遵循模型配置中的路由策略，也可为本轮对话临时覆盖"
                        data-tip-side="top"
                      >
                        <Zap size={11} aria-hidden="true" />
                        <select
                          aria-label="模型路由策略"
                          data-tip="模型路由策略"
                          data-tip-desc="选择遵循配置，或临时切换智能路由、极速、旗舰策略"
                          data-tip-side="top"
                          value={routingPreference}
                          disabled={busy}
                          onChange={(ev) =>
                            setRoutingPreference(
                              ev.target.value as "" | RoutingPreference,
                            )
                          }
                        >
                          <option value="">
                            {status?.activeProfile?.routingPreference
                              ? `默认 · ${ROUTING_PREF_LABELS[status.activeProfile.routingPreference]}`
                              : "遵循配置"}
                          </option>
                          <option value="auto">智能路由</option>
                          <option value="fast">极速</option>
                          <option value="flagship">旗舰</option>
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {isConfigured ? (
                  <button
                    type="button"
                    className="canvas-agent-send-btn"
                    aria-label="发送 AI 指令"
                    data-tip="发送 AI 指令"
                    data-tip-kbd="Enter"
                    data-tip-desc="按 Shift + Enter 换行"
                    data-tip-side="top"
                    disabled={!prompt.trim() || submitBlocked}
                    onClick={handleSubmit}
                  >
                    <ArrowUp size={17} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="canvas-agent-send-btn is-connect"
                    onClick={onOpenConfig}
                  >
                    连接模型
                  </button>
                )}
              </div>
            </>
          )}
          {displayError && (
            <p className="canvas-agent-error" role="alert">
              {displayError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
