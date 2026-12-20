import { onBackdrop, preventDefault } from "./react-events";
import {
  type ReplaceDesignDialogProps,
  useReplaceDesignDialog,
} from "./useReplaceDesignDialog";

export { type ReplacementRequest } from "./useReplaceDesignDialog";

export function ReplaceDesignDialog(props: ReplaceDesignDialogProps) {
  const {
    writing,
    error,
    cancel,
    ref,
    description,
    original,
    incoming,
    filename,
    copy,
    estimate,
    confirm,
  } = useReplaceDesignDialog(props);

  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(cancel)}>
      <div
        ref={ref}
        className="file-browser profile-dialog"
        style={{ width: "min(416px, 94vw)" }}
        role="alertdialog"
        aria-modal="true"
        aria-label="替换当前设计"
        aria-describedby={description}
        tabIndex={-1}
      >
        <div className="panel-heading">
          <strong>替换当前设计？</strong>
        </div>
        <form onSubmit={preventDefault}>
          <div
            id={description}
            style={{ overflowWrap: "anywhere", lineHeight: 1.6, fontSize: 13 }}
          >
            当前稿「{original.name}」将替换为「{incoming.name}」。
            <div style={{ color: "var(--text-muted)", fontSize: 12 }}>
              来源文件　{filename}
            </div>
            <div style={{ marginTop: 12 }}>
              旧稿将另存为「{copy.name}」（约 {estimate}
              ）。可在「本机文件」中打开或手动删除。
            </div>
          </div>
          {error && (
            <div
              role="alert"
              style={{ overflowWrap: "anywhere", fontSize: 12 }}
            >
              未替换原稿。{error}
            </div>
          )}
          <footer>
            <button type="button" disabled={writing} onClick={cancel}>
              取消
            </button>
            <button
              type="button"
              className="primary"
              disabled={writing}
              onClick={() => void confirm()}
            >
              {writing ? "正在保存…" : "备份并替换"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
