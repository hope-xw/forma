import {
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Check,
  Code2,
  FolderOpen,
  FolderSearch,
  PackageCheck,
  Upload,
  X,
} from "lucide-react";
import type { ComponentLibrary } from "../domain/library-schema";
import { useModalDialog } from "./useModalDialog";
import "./agent-wave-b.css";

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

export function CodeConnectModal({
  open,
  existingLibraries,
  busy = false,
  error,
  result,
  onScanRepoPath,
  onScanFiles,
  onInstallLibrary,
  onClose,
}: CodeConnectModalProps) {
  if (!open) return null;
  return (
    <CodeConnectModalInner
      existingLibraries={existingLibraries}
      busy={busy}
      error={error}
      result={result}
      onScanRepoPath={onScanRepoPath}
      onScanFiles={onScanFiles}
      onInstallLibrary={onInstallLibrary}
      onClose={onClose}
    />
  );
}

function CodeConnectModalInner({
  existingLibraries,
  busy = false,
  error,
  result,
  onScanRepoPath,
  onScanFiles,
  onInstallLibrary,
  onClose,
}: Omit<CodeConnectModalProps, "open">) {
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
            content: await file.text(),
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

  return (
    <div
      className="modal-backdrop wave-modal-backdrop"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-connect-modal-title"
        tabIndex={-1}
        className="wave-modal-dialog is-wide"
      >
        <div className="wave-modal-head">
          <div className="wave-modal-title-wrap">
            <span className="wave-modal-title-icon is-blue" aria-hidden="true">
              <Code2 size={15} />
            </span>
            <div>
              <h2 id="code-connect-modal-title" className="wave-modal-title">
                Code Connect 代码库扫描与同步
              </h2>
              <p className="wave-modal-subtitle">
                从本地前端组件仓库或源码文件提取组件、Props 变体、Story 与
                Design Token，一键同步到 Forma 组件库
              </p>
            </div>
          </div>
          <button
            type="button"
            className="wave-icon-btn"
            disabled={busy}
            aria-label="关闭 Code Connect 同步对话框"
            title="关闭"
            data-tip="关闭"
            data-tip-desc="关闭 Code Connect 代码扫描同步面板（Esc）"
            data-tip-side="left"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="wave-modal-body">
          {/* Input Mode Tabs */}
          <div
            className="wave-segmented"
            role="tablist"
            aria-label="Code Connect 源码输入方式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "repo"}
              aria-label="本地仓库路径扫描"
              title="本地仓库路径扫描"
              data-tip="本地仓库路径扫描"
              data-tip-desc="通过本机服务直接扫描指定前端设计系统仓库目录"
              data-tip-side="bottom"
              className={`wave-segmented-btn${mode === "repo" ? " is-active" : ""}`}
              onClick={() => setMode("repo")}
            >
              <FolderSearch size={13} aria-hidden="true" />
              本地仓库路径扫描
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "files"}
              aria-label="浏览器选择前端源码目录或文件"
              title="浏览器选择前端源码目录 / 文件"
              data-tip="选择前端源码文件"
              data-tip-desc="在浏览器端读取 .tsx / .jsx / .ts / .css / .json 源码并执行同步扫描"
              data-tip-side="bottom"
              className={`wave-segmented-btn${mode === "files" ? " is-active" : ""}`}
              onClick={() => setMode("files")}
            >
              <FolderOpen size={13} aria-hidden="true" />
              浏览器选择前端源码目录 / 文件
            </button>
          </div>

          {/* Shared Scan Options */}
          <div className="wave-cc-grid-3">
            <div className="wave-field-group">
              <label
                htmlFor="wave-cc-import-prefix"
                className="wave-field-label"
              >
                包导入前缀（可选）
              </label>
              <input
                id="wave-cc-import-prefix"
                type="text"
                className="wave-text-input"
                value={importPrefix}
                disabled={busy}
                placeholder="例如 @acme/ui"
                aria-label="包导入前缀"
                title="包导入前缀"
                data-tip="包导入前缀"
                data-tip-desc="导出代码或 Code Connect 映射时使用的包路径前缀（如 @acme/ui）"
                data-tip-side="bottom"
                onChange={(ev) => setImportPrefix(ev.target.value)}
                onKeyDown={stopHotkeyPropagation}
              />
            </div>

            <div className="wave-field-group">
              <label
                htmlFor="wave-cc-library-name"
                className="wave-field-label"
              >
                目标组件库名称（可选）
              </label>
              <input
                id="wave-cc-library-name"
                type="text"
                className="wave-text-input"
                value={libraryName}
                disabled={busy}
                placeholder="例如 Acme Design System"
                aria-label="目标组件库名称"
                title="目标组件库名称"
                data-tip="目标组件库名称"
                data-tip-desc="自定义生成或更新后的 Forma 组件库显示名称"
                data-tip-side="bottom"
                onChange={(ev) => setLibraryName(ev.target.value)}
                onKeyDown={stopHotkeyPropagation}
              />
            </div>

            <div className="wave-field-group">
              <label
                htmlFor="wave-cc-existing-library"
                className="wave-field-label"
              >
                增量同步到已有组件库（可选）
              </label>
              <select
                id="wave-cc-existing-library"
                className="wave-select-input"
                value={existingLibraryId}
                disabled={busy}
                aria-label="选择要增量同步的已有组件库"
                title="增量同步目标库"
                data-tip="增量同步目标库"
                data-tip-desc="保留既有组件库 ID 与版本序列并合并最新代码组件映射"
                data-tip-side="bottom"
                onChange={(ev) => setExistingLibraryId(ev.target.value)}
                onKeyDown={stopHotkeyPropagation}
              >
                <option value="">新建独立组件库</option>
                {existingLibraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name} (rev {lib.revision})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mode-Specific Input */}
          {mode === "repo" ? (
            <div className="wave-field-group">
              <label htmlFor="wave-cc-repo-path" className="wave-field-label">
                本地设计系统仓库路径
              </label>
              <div className="wave-cc-repo-row">
                <input
                  id="wave-cc-repo-path"
                  type="text"
                  className="wave-text-input"
                  value={repoPath}
                  disabled={busy}
                  placeholder="/Users/dev/design-system"
                  aria-label="本地设计系统仓库路径"
                  title="本地仓库路径"
                  data-tip="本地仓库路径"
                  data-tip-desc="输入包含 src/components、tokens 或 stories 的本地前端仓库绝对路径"
                  data-tip-side="bottom"
                  onChange={(ev) => setRepoPath(ev.target.value)}
                  onKeyDown={stopHotkeyPropagation}
                />
                <button
                  type="button"
                  className="wave-b-btn-primary"
                  disabled={busy || !repoPath.trim()}
                  aria-label="开始扫描本地仓库"
                  title="扫描仓库"
                  data-tip="扫描本地仓库"
                  data-tip-desc="分析本地组件 Props、变体、Storybook 示例与 CSS/JSON Token"
                  data-tip-side="bottom"
                  onClick={() => {
                    setLocalError("");
                    void onScanRepoPath({
                      repoPath: repoPath.trim(),
                      ...sharedScanOptions(),
                    });
                  }}
                >
                  <FolderSearch size={13} aria-hidden="true" />
                  {busy ? "扫描中..." : "扫描仓库"}
                </button>
              </div>
            </div>
          ) : (
            <div className="wave-field-group">
              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                onChange={(ev) => {
                  void handleLoadBrowserFiles(ev.target.files);
                  ev.target.value = "";
                }}
              />
              <div
                className={`wave-dropzone${dragOver ? " is-drag-over" : ""}`}
                onDragOver={(ev) => {
                  ev.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <Upload size={18} aria-hidden="true" />
                <div className="wave-field-hint">
                  {fileStatsNote ||
                    "拖拽或选择前端源码（自动过滤 node_modules / .git，支持 .tsx .jsx .ts .css .json，最多 300 个文件、单文件 ≤ 512 KiB、总计 ≤ 12 MiB）"}
                </div>
                <div className="wave-dropzone-actions">
                  <button
                    type="button"
                    className="wave-b-btn-secondary wave-b-btn-sm"
                    disabled={busy}
                    aria-label="选择前端源码文件"
                    title="选择源码文件"
                    data-tip="选择源码文件"
                    data-tip-desc="选择多个组件源码、Token 或 Story 文件用于浏览器端解析"
                    data-tip-side="bottom"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FolderOpen size={13} aria-hidden="true" />
                    选择源码文件
                  </button>
                  <button
                    type="button"
                    className="wave-b-btn-primary wave-b-btn-sm"
                    disabled={busy || selectedFiles.length === 0}
                    aria-label="开始扫描已选源码文件"
                    title="开始扫描已选文件"
                    data-tip="开始扫描已选文件"
                    data-tip-desc="解析已读取的前端文件并生成组件库与 Code Connect 映射"
                    data-tip-side="bottom"
                    onClick={() => {
                      if (selectedFiles.length === 0) return;
                      setLocalError("");
                      void onScanFiles({
                        files: selectedFiles,
                        ...sharedScanOptions(),
                      });
                    }}
                  >
                    {busy ? "扫描中..." : "开始扫描已选文件"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {displayError && (
            <div className="wave-alert-banner is-error" role="alert">
              <span>{displayError}</span>
            </div>
          )}

          {/* Scan Result Summary & Mapping Table */}
          {result && (
            <>
              <div
                className="wave-cc-metrics"
                aria-label="Code Connect 扫描统计"
              >
                <div className="wave-cc-metric-card">
                  <span className="wave-cc-metric-val">
                    {result.report.scannedFiles}
                  </span>
                  <span className="wave-cc-metric-label">扫描文件</span>
                </div>
                <div className="wave-cc-metric-card">
                  <span className="wave-cc-metric-val">
                    {result.report.componentsExtracted}
                  </span>
                  <span className="wave-cc-metric-label">提取组件</span>
                </div>
                <div className="wave-cc-metric-card">
                  <span className="wave-cc-metric-val">
                    {result.report.variantsExtracted}
                  </span>
                  <span className="wave-cc-metric-label">提取变体</span>
                </div>
                <div className="wave-cc-metric-card">
                  <span className="wave-cc-metric-val">
                    {result.report.tokensExtracted}
                  </span>
                  <span className="wave-cc-metric-label">设计 Token</span>
                </div>
                <div className="wave-cc-metric-card">
                  <span className="wave-cc-metric-val">
                    {result.report.storiesMatched}
                  </span>
                  <span className="wave-cc-metric-label">Story 匹配</span>
                </div>
              </div>

              <div className="wave-cc-table-wrap">
                <table className="wave-cc-table">
                  <thead>
                    <tr>
                      <th>组件名</th>
                      <th>导出符号 &amp; Import</th>
                      <th>源码路径</th>
                      <th>变体数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.report.componentMappings.map((mapping) => (
                      <tr key={mapping.componentId}>
                        <td>
                          <strong>{mapping.name}</strong>
                        </td>
                        <td>
                          <span className="wave-cc-code">
                            {mapping.exportName} · {mapping.importPath}
                          </span>
                        </td>
                        <td>
                          <span className="wave-cc-code">
                            {mapping.sourcePath}
                          </span>
                        </td>
                        <td>
                          <span className="wave-cc-badge">
                            {mapping.variantCount}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.report.warnings.length > 0 && (
                <ul className="wave-cc-warnings" aria-label="扫描提示与告警">
                  {result.report.warnings.map((warn, idx) => (
                    <li key={idx}>{warn}</li>
                  ))}
                </ul>
              )}

              {aiGuideText && (
                <details className="wave-cc-guide-preview">
                  <summary>
                    AI 组件使用指南预览（aiGuide · {result.library.name}）
                  </summary>
                  <div className="wave-cc-guide-body">{aiGuideText}</div>
                </details>
              )}
            </>
          )}
        </div>

        <div className="wave-modal-footer">
          <span className="wave-field-hint">
            {result
              ? `已就绪：${result.library.name}（${result.library.components.length} 个组件）`
              : "支持 React TSX/JSX、Storybook 与 CSS/JSON Design Tokens"}
          </span>
          <div className="wave-modal-footer-actions">
            <button
              type="button"
              className="wave-b-btn-secondary"
              disabled={busy}
              aria-label="取消 Code Connect 同步"
              title="关闭"
              data-tip="关闭"
              data-tip-desc="关闭 Code Connect 同步对话框"
              data-tip-side="top"
              onClick={onClose}
            >
              关闭
            </button>
            {result && (
              <button
                type="button"
                className="wave-b-btn-primary"
                disabled={busy}
                aria-label="一键安装或同步到当前文件组件库"
                title="一键安装 / 同步到当前文件组件库"
                data-tip="安装 / 同步组件库"
                data-tip-desc="将扫描提取的组件、变体和 Design Token 写入当前文件组件库"
                data-tip-side="top"
                onClick={() => onInstallLibrary(result.library)}
              >
                <PackageCheck size={13} aria-hidden="true" />
                <Check size={12} aria-hidden="true" />
                一键安装 / 同步到当前文件组件库
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
