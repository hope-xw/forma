import { useEffect, useId, useRef, useState } from "react";
import { MessagesSquare, Minimize2, MessageSquarePlus, Trash2 } from "../icons";
import type { PersistedAgentSession } from "../../agent/harness/types";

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

export function SessionSwitcher(view: SessionSwitcherProps) {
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
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="harness-session-switcher"
      ref={group}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label="切换对话会话"
        data-tip="多轮对话历史"
        data-tip-side="bottom"
        aria-expanded={open}
        aria-controls={id}
        disabled={view.busy}
        onClick={() => setOpen(!open)}
      >
        <MessagesSquare size={14} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label="新建对话"
        data-tip="新建对话"
        data-tip-side="bottom"
        disabled={view.busy}
        onClick={() => {
          setOpen(false);
          view.onNewSession();
        }}
      >
        <MessageSquarePlus size={14} />
      </button>
      <div
        hidden={!open}
        className="harness-session-popover"
        id={id}
        role="group"
        aria-label="对话会话"
      >
        {open &&
          view.sessions.map((s) => (
            <div className="harness-session-row" key={s.id}>
              <button
                type="button"
                disabled={view.busy}
                aria-current={view.activeSessionId === s.id}
                onClick={() => {
                  view.onSelectSession(s.id);
                  close();
                }}
              >
                <strong>{s.title}</strong>
                <small>
                  {s.turns.filter((t) => t.role === "user").length} 轮 ·{" "}
                  {new Date(s.updatedAt).toLocaleString("zh-CN", {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`删除对话 ${s.title}`}
                data-tip="删除对话"
                data-tip-side="left"
                disabled={view.busy}
                onClick={() => view.onDeleteSession(s.id)}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        <button
          type="button"
          className="agent-session-compact"
          aria-label="整理并压缩当前对话上下文"
          data-tip="整理上下文"
          data-tip-desc={
            view.canCompact
              ? "压缩较早的对话，保留最近的设计上下文"
              : "对话超过 4 条消息后可用"
          }
          data-tip-side="bottom"
          disabled={!view.canCompact || view.busy || view.compacting}
          onClick={() => {
            close();
            view.onCompactContext();
          }}
        >
          <Minimize2 size={13} />
          整理上下文
        </button>
      </div>
    </div>
  );
}
