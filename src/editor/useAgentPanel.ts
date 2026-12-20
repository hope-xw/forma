import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAnchoredPopover } from "./useAnchoredPopover";
import { listen, listenAll } from "./events";

import { useAgentSession, type AgentPanelProps } from "./agent/useAgentSession";

export type AgentSession = ReturnType<typeof useAgentSession>;

export type ComposerProps = AgentSession["composer"];
export function useComposer(view: ComposerProps) {
  const toolGroup = useRef<HTMLDivElement>(null);
  const toolTrigger = useRef<HTMLButtonElement>(null);
  const mentionGroup = useRef<HTMLDivElement>(null);
  const mentionTrigger = useRef<HTMLButtonElement>(null);
  const { mentionOpen, setMentionOpen } = view;
  useEffect(() => {
    if (!mentionOpen) return;
    if (view.busy || view.localCodex) {
      setMentionOpen(false);
      return;
    }
    function dismiss(e: Event) {
      if (
        e.target instanceof Node &&
        !mentionGroup.current?.contains(e.target) &&
        !mentionTrigger.current?.contains(e.target)
      )
        setMentionOpen(false);
    }
    return listenAll((on) => {
      on(document, "pointerdown", dismiss, true);
      on(document, "focusin", dismiss, true);
    });
  }, [mentionOpen, setMentionOpen, view.busy, view.localCodex]);
  const toolsId = useId();
  const [toolsOpen, setToolsOpen] = useState(false);
  const managed = !view.localCodex && view.engineMode === "managed-cli";
  const hasModel =
    !view.localCodex &&
    !managed &&
    view.connection === "ready" &&
    !!view.activeProfile;
  const libraryName = view.libraries.find(
    (l) => l.id === view.selectedLibraryId,
  )?.name;
  function closeTools() {
    setToolsOpen(false);
    toolTrigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!toolsOpen) return;
    if (view.busy || view.localCodex || view.mentionOpen) {
      setToolsOpen(false);
      return;
    }
    toolGroup.current
      ?.querySelector<HTMLElement>(".agent-tools-menu button:enabled")
      ?.focus({ preventScroll: true });
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !toolGroup.current?.contains(e.target))
        setToolsOpen(false);
    }
    return listen(document, "pointerdown", outside, true);
  }, [toolsOpen, view.busy, view.localCodex, view.mentionOpen]);
  const handleToolsKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (toolsOpen && e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      closeTools();
    }
  };
  const handleMentionKeys = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (mentionOpen && e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      view.picker?.onClose();
    }
  };

  return {
    handleToolsKeys,
    handleMentionKeys,
    view,
    toolGroup,
    toolTrigger,
    mentionGroup,
    mentionTrigger,
    toggleTools() {
      setMentionOpen(false);
      setToolsOpen(!toolsOpen);
    },
    toolsId,
    toolsOpen,
    setToolsOpen,
    managed,
    hasModel,
    libraryName,
    tools: {
      addImages() {
        closeTools();
        view.fileInputRef.current?.click();
      },
      reconstruct() {
        closeTools();
        view.onOpenSketchReconstruct?.();
      },
      toggleWebSearch() {
        closeTools();
        void view.toggleWebSearch();
      },
    },
  };
}

export type { AgentPanelProps } from "./agent/useAgentSession";
export function useAgentPanel(props: AgentPanelProps) {
  const session = useAgentSession(props);
  return { session, handlePanelKeys };
}

function handlePanelKeys(event: React.KeyboardEvent<HTMLDivElement>) {
  // The editor listens on window. Keep native typing, buttons and
  // portaled menus local while preserving explicit workspace shortcuts.
  if (event.key === "Escape") return;
  if (
    (event.metaKey || event.ctrlKey) &&
    ["z", "s", "enter", "\\"].includes(event.key.toLowerCase())
  )
    return;
  if (
    (event.key === "Backspace" || event.key === "Delete") &&
    event.target instanceof Element &&
    event.target.closest("button")
  )
    event.preventDefault();
  event.stopPropagation();
}

export type ConversationProps = AgentSession["conversation"];
export function useConversation(view: ConversationProps) {
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  function jumpToLatest() {
    follow.current = true;
    setShowLatest(false);
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }
  const lastMessage = view.messages.at(-1);
  useLayoutEffect(() => {
    if (!lastMessage || lastMessage.role === "user") {
      follow.current = true;
      setShowLatest(false);
    }
  }, [lastMessage?.id, lastMessage?.role]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el || !follow.current) return;
    // Keep newly delivered files in view even in a short window. A reader
    // already reviewing earlier messages keeps their scroll position.
    const files =
      !view.busy && lastMessage?.delivery
        ? el.querySelectorAll<HTMLElement>(".agent-files")
        : undefined;
    const card = files?.item(files.length - 1);
    el.scrollTop = card
      ? el.scrollTop +
        card.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        8
      : el.scrollHeight;
  }, [
    view.replySource,
    view.thoughtSource,
    view.liveTimeline,
    view.messages,
    view.preview,
    view.busy,
  ]);
  // The streamed text grows outside React. Follow real line wraps, without
  // pulling a designer back down after they scroll up to review earlier turns.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!view.busy || !el || typeof ResizeObserver === "undefined") return;
    const thread = el.querySelector(".agent-chat-thread");
    if (!thread) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(thread);
    observer.observe(el);
    return () => observer.disconnect();
  }, [view.busy, view.isEmptyConversation]);
  function trackScroll({ currentTarget: el }: React.UIEvent<HTMLDivElement>) {
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 32;
    setShowLatest(!follow.current);
  }
  return { trackScroll, view, scroll, showLatest, jumpToLatest, lastMessage };
}

export type EnginePickerProps = { view: AgentSession["composer"] };
export function useEnginePicker({ view }: EnginePickerProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => view.setEngineOpen(false);
  useAnchoredPopover({
    open: view.engineOpen,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: "bottom",
    onClose: close,
  });
  useEffect(() => {
    if (view.engineOpen)
      popup.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [view.engineOpen]);
  function handleEngineKeys(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      trigger.current?.focus();
    }
  }
  return { handleEngineKeys, view, trigger, popup, id, close };
}
