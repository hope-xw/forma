import { useEditorPort } from "./useEditorPort";
import { useState } from "react";
import type { Blocked } from "./useTabGuard";
import { parseDocument } from "../domain/document";
import { useModalDialog } from "./useModalDialog";

export type LeaveDraftDialogProps = {
  blocked: Blocked;
  stay(): void;
  finish(copy?: { key: string; name: string }): void;
};
export function useLeaveDraftDialog({
  blocked,
  stay,
  finish,
}: LeaveDraftDialogProps) {
  const { createLocalFileWithKey, readLocalDocument, downloadFormaFile } =
    useEditorPort("files");
  const host = useEditorPort("host");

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
  const exportBeforeLeaving = () => {
    try {
      downloadFormaFile(doc, host.desktop()?.version || __FORMA_VERSION__);
      setMessage("已请求下载。请确认文件能打开后再离开。");
    } catch {
      setMessage("未能下载，请留在这里或保留副本。");
    }
  };
  return {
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
  };
}
