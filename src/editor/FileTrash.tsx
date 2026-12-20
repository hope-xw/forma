import { onBackdrop } from "./react-events";
import {
  useDeleteConfirmation,
  useFileTrash,
  type DeleteConfirmationProps,
  type FileTrashProps,
} from "./useFileTrash";

import { createPortal } from "react-dom";

function size(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

export function DeleteConfirmation(props: DeleteConfirmationProps) {
  const {
    name,
    project,
    permanent,
    active,
    busy,
    error,
    dismiss,
    ref,
    action,
    submit,
  } = useDeleteConfirmation(props);

  return createPortal(
    <div
      className="modal-backdrop file-trash-overlay"
      onPointerDown={onBackdrop(dismiss)}
    >
      <div
        className="file-trash-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="file-delete-title"
        aria-describedby="file-delete-note"
        tabIndex={-1}
        ref={ref}
      >
        <h2 id="file-delete-title">
          {permanent ? "永久删除" : "删除"}「{name}」？
        </h2>
        <p id="file-delete-note">
          {project || "未归类草稿"} ·{" "}
          {permanent
            ? "将清除本机恢复副本和其中的资源。此操作无法撤销。"
            : (active ? "当前稿将关闭。" : "") +
              "可在本机「最近删除」中恢复。不会删除磁盘上的原文件。"}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="file-trash-actions">
          <button type="button" disabled={busy} onClick={dismiss}>
            取消
          </button>
          <button
            type="button"
            className="file-trash-danger"
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? "处理中…" : action}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function FileTrash(props: FileTrashProps) {
  const {
    rows,
    target,
    setTarget,
    busy,
    message,
    error,
    dismiss,
    ref,
    closeButton,
    restore,
    confirmDelete,
  } = useFileTrash(props);

  return createPortal(
    <div
      className="modal-backdrop file-trash-overlay"
      onPointerDown={onBackdrop(dismiss)}
    >
      <div
        className="file-trash-dialog file-trash-list"
        role="dialog"
        aria-modal="true"
        aria-label="最近删除"
        tabIndex={-1}
        ref={ref}
      >
        <div className="file-trash-heading">
          <h2>最近删除</h2>
          <button
            type="button"
            ref={closeButton}
            disabled={busy}
            aria-label="关闭最近删除"
            onClick={dismiss}
          >
            关闭
          </button>
        </div>
        {rows && (
          <p>
            {rows.length} 份文件 · 内容共{" "}
            {size(rows.reduce((sum, row) => sum + row.bytes, 0))} · 仅手动清除
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {!rows && !error && <p role="status">正在读取…</p>}
        {rows?.length === 0 && !message && <p>没有待恢复的文件</p>}
        {rows?.map((row) => (
          <div className="file-trash-item" key={row.id}>
            <div>
              <strong>{row.name}</strong>
              <small>
                {row.project?.name ?? "未归类草稿"} ·{" "}
                {new Date(row.deletedAt).toLocaleString("zh-CN")} · {row.pages}{" "}
                页 · {size(row.bytes)}
              </small>
            </div>
            <div className="file-trash-actions">
              <button
                type="button"
                disabled={busy}
                aria-label={"恢复 " + row.name}
                onClick={() => void restore(row)}
              >
                恢复
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={"永久删除 " + row.name}
                onClick={() => setTarget(row)}
              >
                永久删除
              </button>
            </div>
          </div>
        ))}
        {target && (
          <DeleteConfirmation
            name={target.name}
            project={target.project?.name}
            permanent
            close={() => setTarget(undefined)}
            confirm={confirmDelete}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
