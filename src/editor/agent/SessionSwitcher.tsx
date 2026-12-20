import { whenFocusLeaves } from "../react-events";
import {
  useSessionSwitcher,
  type SessionSwitcherProps,
} from "./useSessionSwitcher";
import { MessagesSquare, Minimize2, MessageSquarePlus, Trash2 } from "../icons";
export { type SessionSwitcherProps } from "./useSessionSwitcher";

export function SessionSwitcher(props: SessionSwitcherProps) {
  const {
    startSession,
    chooseSession,
    compactSession,
    handleSwitchKeys,
    view,
    open,
    setOpen,
    group,
    trigger,
    id,
  } = useSessionSwitcher(props);

  return (
    <div
      className="harness-session-switcher"
      ref={group}
      onBlur={whenFocusLeaves(() => setOpen(false))}
      onKeyDown={handleSwitchKeys}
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
        onClick={startSession}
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
                onClick={() => chooseSession(s.id)}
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
          onClick={compactSession}
        >
          <Minimize2 size={13} />
          整理上下文
        </button>
      </div>
    </div>
  );
}
