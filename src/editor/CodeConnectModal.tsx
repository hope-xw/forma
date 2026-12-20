import {
  cancelAndRun,
  onBackdrop,
  openPicker,
  takeFiles,
} from "./react-events";
import {
  useCodeConnectModalInner,
  type CodeConnectModalProps,
} from "./useCodeConnectModal";
import {
  Code2,
  FolderOpen,
  FolderSearch,
  PackageCheck,
  Upload,
  X,
} from "./icons";
import "./agent-wave-b.css";
export { type CodeConnectComponentMappingView } from "./useCodeConnectModal";

export { type CodeConnectScanResultView } from "./useCodeConnectModal";

export { type CodeConnectModalProps } from "./useCodeConnectModal";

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

function CodeConnectModalInner(props: Omit<CodeConnectModalProps, "open">) {
  const { state, actions, refs } = useCodeConnectModalInner(props);
  const { result } = state;

  return (
    <div
      className="modal-backdrop wave-modal-backdrop"
      onMouseDown={onBackdrop(actions.onClose, state.busy)}
    >
      <div
        ref={refs.dialog}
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
            disabled={state.busy}
            aria-label="关闭 Code Connect 同步对话框"
            title="关闭"
            data-tip="关闭"
            data-tip-desc="关闭 Code Connect 代码扫描同步面板（Esc）"
            data-tip-side="left"
            onClick={actions.onClose}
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
              aria-selected={state.mode === "repo"}
              aria-label="本地仓库路径扫描"
              title="本地仓库路径扫描"
              data-tip="本地仓库路径扫描"
              data-tip-desc="通过本机服务直接扫描指定前端设计系统仓库目录"
              data-tip-side="bottom"
              className={`wave-segmented-btn${state.mode === "repo" ? " is-active" : ""}`}
              onClick={() => actions.setMode("repo")}
            >
              <FolderSearch size={13} aria-hidden="true" />
              本地仓库路径扫描
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={state.mode === "files"}
              aria-label="浏览器选择前端源码目录或文件"
              title="浏览器选择前端源码目录 / 文件"
              data-tip="选择前端源码文件"
              data-tip-desc="在浏览器端读取 .tsx / .jsx / .ts / .css / .json 源码并执行同步扫描"
              data-tip-side="bottom"
              className={`wave-segmented-btn${state.mode === "files" ? " is-active" : ""}`}
              onClick={() => actions.setMode("files")}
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
                value={state.importPrefix}
                disabled={state.busy}
                placeholder="例如 @acme/ui"
                aria-label="包导入前缀"
                title="包导入前缀"
                data-tip="包导入前缀"
                data-tip-desc="导出代码或 Code Connect 映射时使用的包路径前缀（如 @acme/ui）"
                data-tip-side="bottom"
                onChange={(ev) => actions.setImportPrefix(ev.target.value)}
                onKeyDown={actions.stopHotkeyPropagation}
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
                value={state.libraryName}
                disabled={state.busy}
                placeholder="例如 Acme Design System"
                aria-label="目标组件库名称"
                title="目标组件库名称"
                data-tip="目标组件库名称"
                data-tip-desc="自定义生成或更新后的 Forma 组件库显示名称"
                data-tip-side="bottom"
                onChange={(ev) => actions.setLibraryName(ev.target.value)}
                onKeyDown={actions.stopHotkeyPropagation}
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
                value={state.existingLibraryId}
                disabled={state.busy}
                aria-label="选择要增量同步的已有组件库"
                title="增量同步目标库"
                data-tip="增量同步目标库"
                data-tip-desc="保留既有组件库 ID 与版本序列并合并最新代码组件映射"
                data-tip-side="bottom"
                onChange={(ev) => actions.setExistingLibraryId(ev.target.value)}
                onKeyDown={actions.stopHotkeyPropagation}
              >
                <option value="">新建独立组件库</option>
                {state.existingLibraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name} (rev {lib.revision})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mode-Specific Input */}
          {state.mode === "repo" ? (
            <div className="wave-field-group">
              <label htmlFor="wave-cc-repo-path" className="wave-field-label">
                本地设计系统仓库路径
              </label>
              <div className="wave-cc-repo-row">
                <input
                  id="wave-cc-repo-path"
                  type="text"
                  className="wave-text-input"
                  value={state.repoPath}
                  disabled={state.busy}
                  placeholder="/Users/dev/design-system"
                  aria-label="本地设计系统仓库路径"
                  title="本地仓库路径"
                  data-tip="本地仓库路径"
                  data-tip-desc="输入包含 src/components、tokens 或 stories 的本地前端仓库绝对路径"
                  data-tip-side="bottom"
                  onChange={(ev) => actions.setRepoPath(ev.target.value)}
                  onKeyDown={actions.stopHotkeyPropagation}
                />
                <button
                  type="button"
                  className="wave-b-btn-primary"
                  disabled={state.busy || !state.repoPath.trim()}
                  aria-label="开始扫描本地仓库"
                  title="扫描仓库"
                  data-tip="扫描本地仓库"
                  data-tip-desc="分析本地组件 Props、变体、Storybook 示例与 CSS/JSON Token"
                  data-tip-side="bottom"
                  onClick={actions.scanLocalProject}
                >
                  <FolderSearch size={13} aria-hidden="true" />
                  {state.busy ? "扫描中..." : "扫描仓库"}
                </button>
              </div>
            </div>
          ) : (
            <div className="wave-field-group">
              <input
                ref={refs.fileInputRef}
                type="file"
                hidden
                multiple
                onChange={takeFiles(actions.handleLoadBrowserFiles)}
              />
              <div
                className={`wave-dropzone${state.dragOver ? " is-drag-over" : ""}`}
                onDragOver={cancelAndRun(() => actions.setDragOver(true))}
                onDragLeave={() => actions.setDragOver(false)}
                onDrop={actions.handleDrop}
              >
                <Upload size={18} aria-hidden="true" />
                <div className="wave-field-hint">
                  {state.fileStatsNote ||
                    "拖拽或选择前端源码（自动过滤 node_modules / .git，支持 .tsx .jsx .ts .css .json，最多 300 个文件、单文件 ≤ 512 KiB、总计 ≤ 12 MiB）"}
                </div>
                <div className="wave-dropzone-actions">
                  <button
                    type="button"
                    className="wave-b-btn-secondary wave-b-btn-sm"
                    disabled={state.busy}
                    aria-label="选择前端源码文件"
                    title="选择源码文件"
                    data-tip="选择源码文件"
                    data-tip-desc="选择多个组件源码、Token 或 Story 文件用于浏览器端解析"
                    data-tip-side="bottom"
                    onClick={openPicker(refs.fileInputRef)}
                  >
                    <FolderOpen size={13} aria-hidden="true" />
                    选择源码文件
                  </button>
                  <button
                    type="button"
                    className="wave-b-btn-primary wave-b-btn-sm"
                    disabled={state.busy || state.selectedFiles.length === 0}
                    aria-label="开始扫描已选源码文件"
                    title="开始扫描已选文件"
                    data-tip="开始扫描已选文件"
                    data-tip-desc="解析已读取的前端文件并生成组件库与 Code Connect 映射"
                    data-tip-side="bottom"
                    onClick={actions.startFileScan}
                  >
                    {state.busy ? "扫描中..." : "开始扫描已选文件"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {state.displayError && (
            <div className="wave-alert-banner is-error" role="alert">
              <span>{state.displayError}</span>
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

              {state.aiGuideText && (
                <details className="wave-cc-guide-preview">
                  <summary>
                    AI 组件使用指南预览（aiGuide · {result.library.name}）
                  </summary>
                  <div className="wave-cc-guide-body">{state.aiGuideText}</div>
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
              disabled={state.busy}
              aria-label="取消 Code Connect 同步"
              title="关闭"
              data-tip="关闭"
              data-tip-desc="关闭 Code Connect 同步对话框"
              data-tip-side="top"
              onClick={actions.onClose}
            >
              关闭
            </button>
            {result && (
              <button
                type="button"
                className="wave-b-btn-primary"
                disabled={state.busy}
                aria-label="一键安装或同步到当前文件组件库"
                title="一键安装 / 同步到当前文件组件库"
                data-tip="安装 / 同步组件库"
                data-tip-desc="将扫描提取的组件、变体和 Design Token 写入当前文件组件库"
                data-tip-side="top"
                onClick={() => actions.onInstallLibrary(result.library)}
              >
                <PackageCheck size={13} aria-hidden="true" />
                一键安装 / 同步到当前文件组件库
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
