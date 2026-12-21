import {
  composerDock,
  type SelectionAnchor,
  type WatchSelectionAnchor,
} from "./selection-anchor";
import {
  episodeLimitReached,
  episodeMentionLimitNote,
  type CanvasEngineOptions,
  type CodexSourceProps,
  type MentionPopoverProps,
  type PendingAgentProposal,
} from "./agent/models";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { collectDocumentMentions } from "./agent/presentation";
import { useEditorPort } from "./useEditorPort";

import type { LiveTextSource } from "./agent/live-text";
import type { DesignDocument } from "../domain/document";
import {
  resolveProjectMemoryScope,
  type DesignEpisode,
} from "../domain/project-memory";
import type {
  AgentAttachment,
  AgentMention,
  AgentStatusResponse,
  RoutingPreference,
} from "../application/ports/agent";
import {
  codexEditPrompts,
  contextualStarters,
  type ComposerInput,
} from "./agent/agent-copy";

export interface CanvasAgentBarProps extends CodexSourceProps {
  open: boolean;
  focusTick?: number;
  watchSelection?: WatchSelectionAnchor;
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

export function useCanvasAgentBar({
  open,
  focusTick = 0,
  watchSelection,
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
  const { readImageFileAsAttachment } = useEditorPort("agent");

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

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack || !watchSelection) return;
    let current: SelectionAnchor | undefined;
    const place = () => {
      const dock = composerDock(current, stack.offsetHeight);
      if (dock) stack.dataset.dock = dock;
      else stack.removeAttribute("data-dock");
    };
    const unsubscribe = watchSelection((anchor) => {
      current = anchor;
      place();
    });
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(place)
        : undefined;
    observer?.observe(stack);
    return () => {
      unsubscribe();
      observer?.disconnect();
    };
  }, [open, watchSelection, !!pendingProposal]);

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
  const keepCanvasFocus = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    // WebKit can otherwise navigate back, including from a picker button.
    if (
      (ev.key === "Backspace" || ev.key === "Delete") &&
      ev.target instanceof Element &&
      ev.target.closest("button")
    )
      ev.preventDefault();
  };
  const handleComposerKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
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
  };
  const editPrompt = (ev: React.ChangeEvent<HTMLTextAreaElement>) => {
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
  };
  const handlePromptKeys = (ev: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (ev.nativeEvent.isComposing || ev.keyCode === 229) return;
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      handleSubmit();
    }
  };

  function closeMentionPanel() {
    setMentionOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }
  function chooseStarterPrompt(starter: (typeof starters)[number]) {
    setPrompt(starter);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }
  return {
    selection,
    state: {
      open,
      document,
      projectEpisodes,
      selectionCount,
      localCodex,
      status,
      pendingProposal,
      applyingProposal,
      busy,
      progressText,
      progressSource,
      thoughtSource,
      engine,
      prompt,
      mentions,
      attachments,
      mentionOpen,
      mentionQuery,
      routingPreference,
      explorationCount,
      effectiveExplorationCount,
      selectedNode,
      starters,
      isConfigured,
      supportsVision,
      hasContext,
      localContextBlocked,
      submitBlocked,
      isProposalStale,
      scopeText,
      displayError,
      showSuggestions,
      reply,
    },
    actions: {
      toggleMentions() {
        setMentionQuery("");
        setMentionOpen((previous) => !previous);
      },

      closeMentionPanel,
      chooseStarterPrompt,
      keepCanvasFocus,
      handleComposerKeys,
      editPrompt,
      handlePromptKeys,
      onClose,
      onLocalCodexChange,
      onOpenConfig,
      onCancel,
      onApplyProposal,
      onDiscardProposal,
      onOpenFullChat,
      setMentions,
      setAttachments,
      setMentionOpen,
      setMentionQuery,
      setRoutingPreference,
      setExplorationCount,
      handleSubmit,
      handleSelectMention,
      handleAddImages,
      expandChat,
    },
    refs: { stackRef, textareaRef, fileInputRef },
  };
}

export const MENTION_KIND_LABELS: Record<AgentMention["kind"], string> = {
  component: "组件",
  variable: "变量",
  style: "样式",
  node: "画板",
  episode: "历史设计",
};

const noEpisodes: DesignEpisode[] = [];

export function useAgentMentionPopover({
  document,
  episodes = noEpisodes,
  attached,
  initialQuery = "",
  placement = "top",
  onSelect,
  onClose,
}: MentionPopoverProps) {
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
  function handleMentionKey(ev: React.KeyboardEvent<HTMLDivElement>) {
    ev.stopPropagation();
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      onClose();
    } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (!filtered.length) return;
      const step = ev.key === "ArrowDown" ? 1 : -1;
      const index = (activeIndex + step + filtered.length) % filtered.length;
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
  }
  return {
    handleMentionKey,
    placement,
    selectMention(item: AgentMention) {
      if (!blocked(item)) onSelect(item);
    },
    onClose,
    query,
    setQuery,
    kindFilter,
    filterMentions(kind: typeof kindFilter) {
      setKindFilter(kind);
      inputRef.current?.focus();
    },
    activeIndex,
    setActiveIndex,
    inputRef,
    listRef,
    allItems,
    episodeById,
    filtered,
    listboxId,
    activeItem,
    optionId,
    atLimit,
    blocked,
  };
}
