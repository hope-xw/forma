import { useEditorPort } from "./useEditorPort";
import { useId, useMemo, useRef, useState } from "react";
import type { DesignDocument } from "../domain/document";
import { useModalDialog } from "./useModalDialog";

export interface ReplacementRequest {
  original: DesignDocument;
  incoming: DesignDocument;
  filename: string;
  stillCurrent(): boolean;
}

export type ReplaceDesignDialogProps = {
  request: ReplacementRequest;
  replace: (copy: DesignDocument) => Promise<void>;
  close(): void;
};
export function useReplaceDesignDialog({
  request,
  replace,
  close,
}: ReplaceDesignDialogProps) {
  const { replacementCopy, nativeDocumentBlob } = useEditorPort("files");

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
  return {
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
  };
}
