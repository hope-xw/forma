import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DeletedFile } from "../infrastructure/local-trash";
import {
  listDeletedFiles,
  permanentlyDeleteFile,
  restoreDeletedFile,
} from "../infrastructure/storage";
import { useModalDialog } from "./useModalDialog";

function problem(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError")
    return "本机空间不足，请释放空间后重试。";
  return error instanceof Error
    ? error.message
    : "本机存储不可用，请稍后重试。";
}

function size(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

export function DeleteConfirmation({
  name,
  project,
  permanent = false,
  active = false,
  close,
  confirm,
}: {
  name: string;
  project?: string;
  permanent?: boolean;
  active?: boolean;
  close(): void;
  confirm(): Promise<void>;
}) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dismiss = () => {
    if (!running.current) close();
  };
  const ref = useModalDialog(true, dismiss);
  const action = permanent ? "永久删除" : "移至最近删除";
  async function submit() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await confirm();
      close();
    } catch (error) {
      setError(
        (permanent ? "未能永久删除。" : "原文件已保留。") + problem(error),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return createPortal(
    <div
      className="modal-backdrop file-trash-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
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

export function FileTrash({
  close,
  refresh,
}: {
  close(): void;
  refresh(): void;
}) {
  const [rows, setRows] = useState<DeletedFile[]>();
  const [target, setTarget] = useState<DeletedFile>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const dismiss = () => {
    if (!busy && !target) close();
  };
  const ref = useModalDialog(true, dismiss);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let active = true;
    listDeletedFiles().then(
      (data) => {
        if (active) setRows(data);
      },
      (err) => {
        if (active) setError(problem(err));
      },
    );
    return () => {
      active = false;
    };
  }, []);
  function removed(id: string) {
    setRows((current) => current?.filter((row) => row.id !== id));
    closeButton.current?.focus();
  }
  async function restore(row: DeletedFile) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await restoreDeletedFile(row.id);
      if (!result.retained) removed(row.id);
      const place = result.project?.name ?? "未归类草稿";
      setMessage(
        (row.project && !result.project ? "原项目已移除。" : "") +
          "已将「" +
          result.name +
          "」恢复到「" +
          place +
          "」。" +
          (result.retained ? "原恢复记录未能清理，请核对后手动删除。" : ""),
      );
      refresh();
    } catch (error) {
      setError("恢复未完成。" + problem(error));
    } finally {
      setBusy(false);
    }
  }
  return createPortal(
    <div
      className="modal-backdrop file-trash-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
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
            confirm={async () => {
              await permanentlyDeleteFile(target.id);
              removed(target.id);
              setMessage("已永久删除「" + target.name + "」。");
              setError("");
            }}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
