import { useState } from "react";
import type { Blocked } from "./useTabGuard";
import { parseDocument } from "../domain/document";
import {
  createLocalFileWithKey,
  readLocalDocument,
} from "../infrastructure/storage";
import { downloadFormaFile } from "./file-actions";
import { useModalDialog } from "./useModalDialog";

export function LeaveDraftDialog({
  blocked,
  stay,
  finish,
}: {
  blocked: Blocked;
  stay(): void;
  finish(copy?: { key: string; name: string }): void;
}) {
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [message, setMessage] = useState("");
  const ref = useModalDialog(true, () => {
    if (!busy) stay();
  });
  const doc = blocked.snapshot;
  const copy = async () => {
    setBusy(true);
    try {
      const content = parseDocument({
        ...doc,
        name: doc.name.slice(0, 100) + " · 保留副本",
      });
      const { key } = await createLocalFileWithKey(content);
      const read = await readLocalDocument(key);
      if (!read || JSON.stringify(read) !== JSON.stringify(content))
        throw Error("保存副本后未能确认内容一致");
      finish({ key, name: read.name });
    } catch {
      setMessage("副本未能完整保存。已保留当前稿，请下载后核对。");
      setBusy(false);
    }
  };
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
              <button
                disabled={busy}
                onClick={() => {
                  try {
                    downloadFormaFile(
                      doc,
                      window.formaDesktop?.version || __FORMA_VERSION__,
                    );
                    setMessage("已请求下载。请确认文件能打开后再离开。");
                  } catch {
                    setMessage("未能下载，请留在这里或保留副本。");
                  }
                }}
              >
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
