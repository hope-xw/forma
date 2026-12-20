import {
  type LeaveDraftDialogProps,
  useLeaveDraftDialog,
} from "./useLeaveDraftDialog";

export function LeaveDraftDialog(props: LeaveDraftDialogProps) {
  const {
    blocked,
    stay,
    finish,
    busy,
    discard,
    setDiscard,
    message,
    ref,
    doc,
    copy,
    exportBeforeLeaving,
  } = useLeaveDraftDialog(props);

  return (
    <div className="modal-backdrop leave-draft-backdrop">
      <section
        className="leave-draft"
        role="dialog"
        aria-modal="true"
        aria-label="保留未保存的修改"
        aria-describedby="draft-explanation"
        ref={ref}
        tabIndex={-1}
      >
        <h2>{discard ? "放弃本窗的修改？" : "「" + doc.name + "」尚未保存"}</h2>
        <p id="draft-explanation">
          {discard
            ? "本窗未保存的内容将无法恢复。请先核对已下载的文件。"
            : blocked.reason + "可以把本窗的修改保留为新文件，原稿不会被覆盖。"}
        </p>
        {message && <p role="status">{message}</p>}
        <div className="leave-actions">
          <button disabled={busy} onClick={stay}>
            留在这里
          </button>
          {discard ? (
            <button className="leave-discard" onClick={() => finish()}>
              确认放弃并离开
            </button>
          ) : (
            <>
              <button disabled={busy} onClick={exportBeforeLeaving}>
                下载当前稿
              </button>
              <button
                disabled={busy}
                className="leave-copy"
                onClick={() => void copy()}
              >
                {busy ? "正在保存…" : "保留为新文件"}
              </button>
            </>
          )}
        </div>
        {!discard && (
          <button
            disabled={busy}
            className="leave-discard"
            onClick={() => setDiscard(true)}
          >
            放弃本窗修改…
          </button>
        )}
      </section>
    </div>
  );
}
