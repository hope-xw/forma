import { useEditorPort } from "./useEditorPort";
import { useMemo, useState } from "react";
import type { DesignDocument } from "../domain/document";
import { exportInteractiveReact, pageForExport } from "../compiler/runtime";
import { exportTokenFiles } from "../compiler/design-tokens";
import { exportReact } from "../compiler/react";
import type { ProjectRevisionPreview } from "../application/ports/delivery";
import { useModalDialog } from "./useModalDialog";

export type CodePreviewModalProps = {
  doc: DesignDocument;
  selection: string[];
  close: () => void;
};
export function useCodePreviewModal({
  doc,
  selection,
  close,
}: CodePreviewModalProps) {
  const host = useEditorPort("host");
  const { download } = useEditorPort("files");

  const ref = useModalDialog(true, close);
  const [activeTab, setActiveTab] = useState<"page" | "tokens" | "static">(
    "page",
  );
  const [copyError, setCopyError] = useState("");
  const [copied, setCopied] = useState(false);

  const files = useMemo(() => {
    const scoped = pageForExport(doc, selection);
    const pageCode = exportInteractiveReact(scoped);
    const tokenFiles = exportTokenFiles(scoped);
    const tokensCss =
      tokenFiles["src/tokens.css"] ??
      Object.values(tokenFiles)[0] ??
      "/* 当前文件暂无导出变量 Token */\n";
    let staticCode = "";
    try {
      staticCode = exportReact(scoped);
    } catch {
      staticCode = "// 静态 JSX 预览不可用\n";
    }
    return {
      page: { filename: "DesignPage.tsx", code: pageCode, isCss: false },
      tokens: { filename: "tokens.css", code: tokensCss, isCss: true },
      static: {
        filename: "StaticComponent.tsx",
        code: staticCode,
        isCss: false,
      },
    };
  }, [doc, selection]);

  const current = files[activeTab];
  const lines = useMemo(() => current.code.split("\n"), [current.code]);

  async function copyCode() {
    setCopyError("");
    try {
      await host.writeClipboard(current.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyError("浏览器未允许复制，可以下载当前源码文件。");
    }
  }
  const saveCode = () => download(current.filename, current.code, "text/plain");
  function handleCodeTabKey(ev: React.KeyboardEvent<HTMLButtonElement>) {
    const tabs = Array.from(
      ev.currentTarget.parentElement!.querySelectorAll("button"),
    );
    const i = tabs.indexOf(ev.currentTarget);
    const next =
      ev.key === "Home"
        ? 0
        : ev.key === "End"
          ? tabs.length - 1
          : ev.key === "ArrowLeft"
            ? (i + tabs.length - 1) % tabs.length
            : ev.key === "ArrowRight"
              ? (i + 1) % tabs.length
              : -1;
    if (next < 0) return;
    ev.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }
  return {
    chooseTab(key: typeof activeTab) {
      setCopyError("");
      setActiveTab(key);
      setCopied(false);
    },

    handleCodeTabKey,
    close,
    ref,
    activeTab,
    setActiveTab,
    copyError,
    setCopyError,
    copied,
    setCopied,
    current,
    lines,
    copyCode,
    saveCode,
  };
}

export type ProjectUpdateModalProps = {
  doc: DesignDocument;
  zipBytes: Uint8Array;
  preview: ProjectRevisionPreview;
  close: () => void;
  onError: (message: string) => void;
};
export function useProjectUpdateModal({
  doc,
  zipBytes,
  preview,
  close,
  onError,
}: ProjectUpdateModalProps) {
  const { applyReactProjectUpdate } = useEditorPort("delivery");

  const ref = useModalDialog(true, close);
  const [resolutions, setResolutions] = useState<
    Record<string, "local" | "incoming">
  >({});
  const [busy, setBusy] = useState(false);

  const unresolved = preview.conflicts.filter((c) => !resolutions[c.path]);

  function resolveAll(choice: "local" | "incoming") {
    const next: Record<string, "local" | "incoming"> = {};
    for (const c of preview.conflicts) next[c.path] = choice;
    setResolutions(next);
  }

  async function applyMerge() {
    setBusy(true);
    try {
      await applyReactProjectUpdate(doc, zipBytes, resolutions);
      close();
    } catch (error) {
      onError(String(error));
    } finally {
      setBusy(false);
    }
  }
  return {
    preview,
    close,
    ref,
    resolutions,
    resolvePath(path: string, decision: string) {
      if (decision === "local" || decision === "incoming")
        setResolutions({ ...resolutions, [path]: decision });
    },
    busy,
    unresolved,
    resolveAll,
    applyMerge,
  };
}
