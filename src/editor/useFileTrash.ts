import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState } from "react";
import type { DeletedFile } from "../application/ports/files";
import { useModalDialog } from "./useModalDialog";

function problem(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError")
    return "本机空间不足，请释放空间后重试。";
  return error instanceof Error
    ? error.message
    : "本机存储不可用，请稍后重试。";
}

export type FileTrashProps = {
  close(): void;
  refresh(): void;
};
export function useFileTrash({ close, refresh }: FileTrashProps) {
  const { listDeletedFiles, restoreDeletedFile, permanentlyDeleteFile } =
    useEditorPort("files");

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
  const confirmDelete = async () => {
    if (!target) return;

    await permanentlyDeleteFile(target.id);
    removed(target.id);
    setMessage("已永久删除「" + target.name + "」。");
    setError("");
  };
  return {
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
  };
}

export type DeleteConfirmationProps = {
  name: string;
  project?: string;
  permanent?: boolean;
  active?: boolean;
  close(): void;
  confirm(): Promise<void>;
};
export function useDeleteConfirmation({
  name,
  project,
  permanent = false,
  active = false,
  close,
  confirm,
}: DeleteConfirmationProps) {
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
  return {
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
  };
}
