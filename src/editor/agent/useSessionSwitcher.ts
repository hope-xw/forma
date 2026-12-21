import { listen } from "../events";
import { useEffect, useId, useRef, useState } from "react";
import type { PersistedAgentSession } from "../../contracts/agent-session";

export interface SessionSwitcherProps {
  sessions: PersistedAgentSession[];
  activeSessionId: string;
  busy: boolean;
  canCompact: boolean;
  compacting?: boolean;
  onSelectSession(id: string): void;
  onNewSession(): void;
  onDeleteSession(id: string): void;
  onCompactContext(): void;
}

export function useSessionSwitcher(view: SessionSwitcherProps) {
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    group.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.focus({ preventScroll: true });
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !group.current?.contains(e.target))
        setOpen(false);
    }
    return listen(document, "pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  const handleSwitchKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (open && e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };

  return {
    startSession() {
      setOpen(false);
      view.onNewSession();
    },
    chooseSession(sessionId: string) {
      view.onSelectSession(sessionId);
      close();
    },
    compactSession() {
      close();
      view.onCompactContext();
    },
    handleSwitchKeys,
    view,
    open,
    setOpen,
    group,
    trigger,
    id,
    close,
  };
}
