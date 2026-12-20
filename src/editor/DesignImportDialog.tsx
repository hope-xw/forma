import { onBackdrop } from "./react-events";
import {
  type DesignImportDialogProps,
  useDesignImportDialog,
} from "./useDesignImportDialog";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  LocateFixed,
  Search,
  X,
} from "./icons";
import {
  importIssueCategoryLabels,
  type ImportIssueCategory,
} from "../application/import-summary";
import type { ImportIssue } from "../domain/document";

import { SourceName } from "./SourceName";
import "./design-import.css";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function DesignImportDialog(props: DesignImportDialogProps) {
  const {
    changeMode,
    filterCategory,
    filterIssues,
    file,
    existing,
    locate,
    preview,
    error,
    stage,
    saving,
    limit,
    setLimit,
    query,
    category,
    expandedGroups,
    setExpandedGroups,
    dismiss,
    modal,
    report,
    summary,
    resolveLabel,
    categoryCounts,
    visibleIssues,
    groupedIssues,
    effectiveMode,
    commit,
    totalIssues,
    saveReport,
  } = useDesignImportDialog(props);

  function renderNodeTag(issue: ImportIssue) {
    const pos = summary?.positions.get(issue.node);
    const label = resolveLabel(issue.node);
    if (existing && locate && pos) {
      return (
        <button
          type="button"
          className="design-import-locate"
          data-tip={pos.pageName ? `定位到 ${pos.pageName}` : "在画布中定位"}
          onClick={() => locate(pos.page, issue.node)}
        >
          <LocateFixed size={12} />
          <span className="truncate">
            <SourceName name={label} />
          </span>
          {pos.pageName && (
            <small className="design-import-page-tag">
              <SourceName name={pos.pageName} />
            </small>
          )}
        </button>
      );
    }
    return (
      <b className="design-import-target">
        <SourceName name={label} />
        {pos?.pageName && (
          <small className="design-import-page-tag">
            <SourceName name={pos.pageName} />
          </small>
        )}
      </b>
    );
  }

  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(dismiss)}>
      <div
        className="file-browser design-import-dialog"
        ref={modal}
        role="dialog"
        aria-label="设计文件导入报告"
        aria-modal="true"
        tabIndex={-1}
      >
        <div className="panel-heading">
          <div className="design-import-heading">
            <strong>{existing ? "导入报告" : "导入设计文件"}</strong>
            {report && (
              <span
                className={`design-import-badge is-${report.format.toLowerCase()}`}
              >
                {report.format}
              </span>
            )}
          </div>
          <button
            className="icon-btn"
            aria-label="关闭导入报告"
            data-tip="关闭"
            data-tip-kbd="Esc"
            onClick={dismiss}
            disabled={saving}
          >
            <X size={15} />
          </button>
        </div>
        <div className="design-import-body">
          <div className="design-import-file">
            <h3 title={report?.filename ?? file?.name}>
              {report?.filename ?? file?.name}
            </h3>
            <p className="design-import-meta">
              {report
                ? `${report.format} · ${report.sourceNodes.toLocaleString()} 个源记录`
                : error
                  ? "解析未完成"
                  : "离线解析中"}
              {file ? ` · ${formatFileSize(file.size)}` : ""}
            </p>
          </div>
          {!report && !error && (
            <div className="design-import-status" role="status">
              <span className="design-import-spinner" aria-hidden="true" />
              <span>{stage}…</span>
            </div>
          )}
          {saving && (
            <div className="design-import-status" role="status">
              <span className="design-import-spinner" aria-hidden="true" />
              <span>正在写入本机工作空间，大文件可能需要数秒…</span>
            </div>
          )}
          {report && summary && (
            <>
              <dl className="design-import-stats">
                {summary.values.map(([key, value]) => (
                  <div key={key} className="design-import-stat">
                    <dt>{key}</dt>
                    <dd>{value.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
              {totalIssues === 0 ? (
                <div className="design-import-clean">
                  <CheckCircle2 size={15} />
                  <div>
                    <h4>转换检查完成</h4>
                    <p>所有页面、图层、组件与样式均已映射，未发现兼容差异。</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="design-import-issues-head">
                    <h4>
                      兼容性说明
                      <span className="design-import-count">
                        {totalIssues.toLocaleString()} 条
                      </span>
                    </h4>
                    {totalIssues > 15 && (
                      <div
                        className="design-import-mode"
                        role="group"
                        aria-label="问题显示方式"
                      >
                        <button
                          type="button"
                          aria-pressed={effectiveMode === "grouped"}
                          onClick={() => changeMode("grouped")}
                        >
                          归类 ({groupedIssues.length})
                        </button>
                        <button
                          type="button"
                          aria-pressed={effectiveMode === "flat"}
                          onClick={() => changeMode("flat")}
                        >
                          明细
                        </button>
                      </div>
                    )}
                  </div>
                  {totalIssues > 5 && (
                    <div
                      className="design-import-chips"
                      role="group"
                      aria-label="按类别筛选"
                    >
                      <button
                        type="button"
                        className={category === "all" ? "active" : ""}
                        onClick={() => filterCategory("all")}
                      >
                        {importIssueCategoryLabels.all}
                        <span>{totalIssues.toLocaleString()}</span>
                      </button>
                      {(
                        [
                          "font",
                          "style",
                          "component",
                          "layout",
                          "other",
                        ] as ImportIssueCategory[]
                      )
                        .filter((key) => categoryCounts[key] > 0)
                        .map((key) => (
                          <button
                            key={key}
                            type="button"
                            className={category === key ? "active" : ""}
                            onClick={() => filterCategory(key)}
                          >
                            {importIssueCategoryLabels[key]}
                            <span>{categoryCounts[key].toLocaleString()}</span>
                          </button>
                        ))}
                    </div>
                  )}
                  {totalIssues > 10 && (
                    <div className="design-import-search">
                      <Search size={13} aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="筛选导入问题"
                        placeholder="按图层、样式、变量或说明筛选…"
                        value={query}
                        onChange={(event) => filterIssues(event.target.value)}
                      />
                      {query && (
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          aria-label="清空问题筛选"
                          data-tip="清空筛选"
                          onClick={() => filterIssues("")}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  )}
                  {visibleIssues.length === 0 && (
                    <p className="design-import-empty">没有匹配的问题</p>
                  )}
                  {visibleIssues.length > 0 && effectiveMode === "grouped" && (
                    <ul className="design-import-groups">
                      {groupedIssues.slice(0, limit).map((group) => {
                        const open = !!expandedGroups[group.key];
                        return (
                          <li key={group.key} className="design-import-group">
                            <button
                              type="button"
                              className="design-import-group-toggle"
                              aria-expanded={open}
                              onClick={() =>
                                setExpandedGroups((cur) => ({
                                  ...cur,
                                  [group.key]: !cur[group.key],
                                }))
                              }
                            >
                              {open ? (
                                <ChevronDown size={13} />
                              ) : (
                                <ChevronRight size={13} />
                              )}
                              <span className="design-import-group-label">
                                {group.label}
                              </span>
                              <span className="design-import-group-count">
                                {group.total.toLocaleString()} 处
                              </span>
                            </button>
                            {open && (
                              <ul className="design-import-group-items">
                                {group.items.slice(0, 30).map((issue, idx) => (
                                  <li key={idx}>
                                    {renderNodeTag(issue)}
                                    {issue.detail !== group.label && (
                                      <span className="design-import-detail">
                                        {issue.detail}
                                      </span>
                                    )}
                                  </li>
                                ))}
                                {group.items.length > 30 && (
                                  <li className="design-import-more-note">
                                    还有{" "}
                                    {(group.items.length - 30).toLocaleString()}{" "}
                                    条同类记录，可下载完整 JSON
                                    报告或切换「明细」查看
                                  </li>
                                )}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {visibleIssues.length > 0 && effectiveMode === "flat" && (
                    <ul className="design-import-list">
                      {visibleIssues.slice(0, limit).map((issue, i) => (
                        <li key={i}>
                          {renderNodeTag(issue)}
                          <span className="design-import-detail">
                            {issue.detail}
                            {issue.count && issue.count > 1
                              ? " × " + issue.count.toLocaleString()
                              : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {effectiveMode === "flat" && visibleIssues.length > limit && (
                    <button
                      type="button"
                      className="design-import-more"
                      onClick={() => setLimit(limit + 50)}
                    >
                      显示更多（剩余{" "}
                      {(visibleIssues.length - limit).toLocaleString()}）
                    </button>
                  )}
                  {effectiveMode === "grouped" &&
                    groupedIssues.length > limit && (
                      <button
                        type="button"
                        className="design-import-more"
                        onClick={() => setLimit(limit + 50)}
                      >
                        显示更多分类（剩余{" "}
                        {(groupedIssues.length - limit).toLocaleString()}）
                      </button>
                    )}
                </>
              )}
            </>
          )}
          {error && (
            <div className="design-import-error" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>
        <div className="design-import-actions">
          {report && (
            <button
              className="icon-btn"
              data-tip="下载导入报告"
              data-tip-desc="保存完整兼容性诊断 JSON 以便核对"
              aria-label="下载导入报告"
              onClick={saveReport}
            >
              <Download size={15} />
            </button>
          )}
          <button type="button" onClick={dismiss} disabled={saving}>
            {existing ? "关闭" : "取消"}
          </button>
          {!existing && (
            <button
              type="button"
              className="primary"
              disabled={!preview || saving}
              onClick={() => void commit()}
            >
              {saving ? "正在保存…" : "导入为新文件"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
