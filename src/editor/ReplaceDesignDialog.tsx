import { useId, useMemo, useRef, useState } from "react";
import type { DesignDocument } from "../domain/document";
import { nativeDocumentBlob } from "../infrastructure/native-document";
import { replacementCopy } from "../infrastructure/replacement-backup";
import { useModalDialog } from "./useModalDialog";

export interface ReplacementRequest {
  original: DesignDocument;
  incoming: DesignDocument;
  filename: string;
  stillCurrent(): boolean;
}

export function ReplaceDesignDialog({
  request,
  replace,
  close,
}: {
  request: ReplacementRequest;
  replace: (copy: DesignDocument) => Promise<void>;
  close(): void;
}) {
  const [writing, setWriting] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const cancel = () => {
    if (!locked.current) close();
  };
  const ref = useModalDialog(true, cancel);
  const description = useId();
  const { original, incoming, filename } = request;
  const copy = useMemo(() => replacementCopy(original), [original]);
  const bytes = useMemo(() => nativeDocumentBlob(copy).size, [copy]);
  const estimate =
    bytes < 1024 * 1024
      ? Math.ceil(bytes / 1024) + " KB"
      : (bytes / 1024 / 1024).toFixed(1) + " MB";
  async function confirm() {
    if (locked.current) return;
    locked.current = true;
    setError("");
    setWriting(true);
    try {
      await replace(copy);
      close();
    } catch (err) {
      locked.current = false;
      setWriting(false);
      setError(
        err instanceof Error ? err.message : "无法保存副本，请检查可用空间。",
      );
    }
  }
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        if (e.currentTarget === e.target) cancel();
      }}
    >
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
        <form onSubmit={(e) => e.preventDefault()}>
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
