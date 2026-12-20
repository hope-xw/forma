import { useEditorPort } from "./useEditorPort";
import {
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { ComponentLibrary } from "../domain/library-schema";
import { useModalDialog } from "./useModalDialog";

export interface CodeConnectComponentMappingView {
  componentId: string;
  name: string;
  sourcePath: string;
  importPath: string;
  exportName: string;
  variantCount: number;
}

export interface CodeConnectScanResultView {
  library: ComponentLibrary;
  report: {
    scannedFiles: number;
    componentsExtracted: number;
    variantsExtracted: number;
    tokensExtracted: number;
    storiesMatched: number;
    warnings: string[];
    componentMappings: CodeConnectComponentMappingView[];
  };
}

export interface CodeConnectModalProps {
  open: boolean;
  existingLibraries: ComponentLibrary[];
  busy?: boolean;
  error?: string;
  result: CodeConnectScanResultView | null;
  onScanRepoPath(input: {
    repoPath: string;
    importPrefix?: string;
    libraryName?: string;
    existingLibraryId?: string;
  }): void | Promise<void>;
  onScanFiles(input: {
    files: Array<{ path: string; content: string }>;
    importPrefix?: string;
    libraryName?: string;
    existingLibraryId?: string;
  }): void | Promise<void>;
  onInstallLibrary(library: ComponentLibrary): void;
  onClose(): void;
}

const ALLOWED_SOURCE_EXTENSIONS = [".tsx", ".jsx", ".ts", ".css", ".json"];

const MAX_BROWSER_SCAN_FILES = 300;

const MAX_BYTES_PER_FILE = 512 * 1024;

const MAX_TOTAL_BYTES = 12 * 1024 * 1024;

const FILE_READ_BATCH_SIZE = 16;

function isAllowedSourcePath(relPath: string): boolean {
  const normalized = relPath.replaceAll("\\", "/").toLowerCase();
  if (
    normalized.includes("/node_modules/") ||
    normalized.startsWith("node_modules/") ||
    normalized.includes("/.git/") ||
    normalized.startsWith(".git/")
  ) {
    return false;
  }
  return ALLOWED_SOURCE_EXTENSIONS.some((ext) => normalized.endsWith(ext));
}

function getRelativeFilePath(file: File): string {
  const withRel = file as File & { webkitRelativePath?: string };
  return (withRel.webkitRelativePath || file.name || "unknown.tsx").trim();
}

export function useCodeConnectModalInner({
  existingLibraries,
  busy = false,
  error,
  result,
  onScanRepoPath,
  onScanFiles,
  onInstallLibrary,
  onClose,
}: Omit<CodeConnectModalProps, "open">) {
  const host = useEditorPort("host");

  const dialog = useModalDialog(true, onClose);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"repo" | "files">("repo");
  const [repoPath, setRepoPath] = useState("");
  const [importPrefix, setImportPrefix] = useState("");
  const [libraryName, setLibraryName] = useState("");
  const [existingLibraryId, setExistingLibraryId] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<
    Array<{ path: string; content: string }>
  >([]);
  const [fileStatsNote, setFileStatsNote] = useState("");
  const [localError, setLocalError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const stopHotkeyPropagation = (ev: ReactKeyboardEvent<HTMLElement>) => {
    if (ev.key !== "Escape") {
      ev.stopPropagation();
    }
  };

  const sharedScanOptions = () => ({
    ...(importPrefix.trim() ? { importPrefix: importPrefix.trim() } : {}),
    ...(libraryName.trim() ? { libraryName: libraryName.trim() } : {}),
    ...(existingLibraryId ? { existingLibraryId } : {}),
  });

  const handleLoadBrowserFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLocalError("");
    const candidates: File[] = [];
    let totalBytes = 0;
    let skippedUnsupported = 0;
    let skippedTooLarge = 0;
    let skippedBudget = 0;
    let budgetReached = false;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const rel = getRelativeFilePath(file);
      if (!isAllowedSourcePath(rel)) {
        skippedUnsupported++;
        continue;
      }
      const size = typeof file.size === "number" ? file.size : 0;
      if (size > MAX_BYTES_PER_FILE) {
        skippedTooLarge++;
        continue;
      }
      if (
        budgetReached ||
        candidates.length >= MAX_BROWSER_SCAN_FILES ||
        totalBytes + size > MAX_TOTAL_BYTES
      ) {
        budgetReached = true;
        skippedBudget++;
        continue;
      }
      candidates.push(file);
      totalBytes += size;
    }

    if (candidates.length === 0) {
      setLocalError(
        skippedTooLarge > 0 || skippedBudget > 0
          ? "所选文件均超出大小或数量限制（单文件上限 512 KiB，总计上限 12 MiB）。"
          : "未检测到有效的 .tsx / .jsx / .ts / .css / .json 前端源码文件。",
      );
      return;
    }

    try {
      const loaded: Array<{ path: string; content: string }> = [];
      for (let i = 0; i < candidates.length; i += FILE_READ_BATCH_SIZE) {
        const chunk = candidates.slice(i, i + FILE_READ_BATCH_SIZE);
        const chunkLoaded = await Promise.all(
          chunk.map(async (file) => ({
            path: getRelativeFilePath(file),
            content: await host.readText(file),
          })),
        );
        loaded.push(...chunkLoaded);
      }
      setSelectedFiles(loaded);
      const skipReasons: string[] = [];
      if (skippedUnsupported > 0)
        skipReasons.push(`${skippedUnsupported} 个非源码`);
      if (skippedTooLarge > 0)
        skipReasons.push(`${skippedTooLarge} 个超过 512 KiB`);
      if (skippedBudget > 0)
        skipReasons.push(`${skippedBudget} 个超出 300 文件 / 12 MiB 上限`);
      setFileStatsNote(
        `已载入 ${loaded.length} 个源码文件${skipReasons.length > 0 ? `（已跳过 ${skipReasons.join("、")}）` : ""}`,
      );
    } catch {
      setLocalError("读取所选源码文件失败，请重试。");
    }
  };

  const handleDrop = (ev: ReactDragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    setDragOver(false);
    void handleLoadBrowserFiles(ev.dataTransfer?.files ?? null);
  };

  const displayError = error || localError;
  const aiGuideText = result?.library.aiGuide?.playbookMarkdown
    ? result.library.aiGuide.playbookMarkdown
    : result?.library.aiGuide?.summary ||
      result?.library.aiGuide?.visualPrinciples?.join("\n") ||
      "";
  function startFileScan() {
    if (selectedFiles.length === 0) return;
    setLocalError("");
    void onScanFiles({
      files: selectedFiles,
      ...sharedScanOptions(),
    });
  }
  return {
    state: {
      existingLibraries,
      busy,
      result,
      mode,
      repoPath,
      importPrefix,
      libraryName,
      existingLibraryId,
      selectedFiles,
      fileStatsNote,
      dragOver,
      displayError,
      aiGuideText,
    },
    actions: {
      scanLocalProject() {
        setLocalError("");
        void onScanRepoPath({
          repoPath: repoPath.trim(),
          ...sharedScanOptions(),
        });
      },

      startFileScan,
      onScanRepoPath,
      onInstallLibrary,
      onClose,
      setMode,
      setRepoPath,
      setImportPrefix,
      setLibraryName,
      setExistingLibraryId,
      setLocalError,
      setDragOver,
      stopHotkeyPropagation,
      sharedScanOptions,
      handleLoadBrowserFiles,
      handleDrop,
    },
    refs: { dialog, fileInputRef },
  };
}
