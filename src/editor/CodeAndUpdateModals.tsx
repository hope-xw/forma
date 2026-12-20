import { onBackdrop } from "./react-events";
import {
  type CodePreviewModalProps,
  useCodePreviewModal,
  type ProjectUpdateModalProps,
  useProjectUpdateModal,
} from "./useCodeAndUpdateModals";
import { Check, Copy, Download, FileDiff, X } from "./icons";

const KW_RE =
  /\b(import|export|from|default|function|return|const|let|var|type|interface|if|else|for|of|in|new|true|false|null|undefined|as|extends|switch|case|break)\b/g;

function highlightLine(line: string, isCss: boolean): React.ReactNode {
  if (/^\s*(\/\/|\/\*|\*)/.test(line)) {
    return <span className="tok-cmt">{line}</span>;
  }
  const tokens: React.ReactNode[] = [];
  const pattern = isCss
    ? /(--[a-zA-Z0-9_-]+)|("[^"]*"|'[^']*')|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|ms|deg)?\b)/g
    : /("[^"]*"|'[^']*'|`[^`]*`)|(\/\/.*$)|(\b(?:import|export|from|default|function|return|const|let|var|type|interface|if|else|for|of|in|new|true|false|null|undefined|as)\b)|(\b\d+(?:\.\d+)?\b)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(line)) !== null) {
    if (match.index > last) tokens.push(line.slice(last, match.index));
    const text = match[0];
    if (isCss) {
      const cls = match[1] ? "tok-kw" : match[2] ? "tok-str" : "tok-num";
      tokens.push(
        <span key={key++} className={cls}>
          {text}
        </span>,
      );
    } else {
      const cls = match[1]
        ? "tok-str"
        : match[2]
          ? "tok-cmt"
          : match[3] || KW_RE.test(text)
            ? "tok-kw"
            : "tok-num";
      KW_RE.lastIndex = 0;
      tokens.push(
        <span key={key++} className={cls}>
          {text}
        </span>,
      );
    }
    last = match.index + text.length;
  }
  if (last < line.length) tokens.push(line.slice(last));
  return tokens.length ? tokens : " ";
}

export function CodePreviewModal(props: CodePreviewModalProps) {
  const {
    chooseTab,
    handleCodeTabKey,
    close,
    ref,
    activeTab,
    copyError,
    copied,
    current,
    lines,
    copyCode,
    saveCode,
  } = useCodePreviewModal(props);

  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop(close)}>
      <div
        ref={ref}
        tabIndex={-1}
        className="code-modal"
        aria-modal="true"
        role="dialog"
        aria-label="React 代码"
      >
        <div className="code-modal-header">
          <div className="code-file-tabs" role="tablist" aria-label="代码文件">
            {(
              [
                ["page", "DesignPage.tsx"],
                ["tokens", "tokens.css"],
                ["static", "StaticComponent.tsx"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                tabIndex={activeTab === key ? 0 : -1}
                onKeyDown={handleCodeTabKey}
                aria-selected={activeTab === key}
                className={activeTab === key ? "active" : ""}
                onClick={() => chooseTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="复制当前代码"
            data-tip={copied ? "已复制到剪贴板" : "复制代码"}
            data-tip-side="bottom"
            onClick={() => void copyCode()}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭代码"
            data-tip="关闭代码预览"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        {copyError && <p role="alert">{copyError}</p>}
        <pre role="tabpanel" aria-label={current.filename}>
          {lines.map((line, i) => (
            <div className="code-line" key={i}>
              <span className="code-ln" aria-hidden="true">
                {i + 1}
              </span>
              <span>{highlightLine(line, current.isCss)}</span>
            </div>
          ))}
        </pre>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="primary" onClick={saveCode}>
            <Download size={13} /> 下载源码文件
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProjectUpdateModal(props: ProjectUpdateModalProps) {
  const {
    preview,
    close,
    ref,
    resolutions,
    resolvePath,
    busy,
    unresolved,
    resolveAll,
    applyMerge,
  } = useProjectUpdateModal(props);

  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop(close)}>
      <div
        ref={ref}
        tabIndex={-1}
        className="library-update-dialog review-wide"
        role="dialog"
        aria-modal="true"
        aria-label="审阅 React 工程冲突"
      >
        <div className="review-sticky-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileDiff size={16} />
            <div>
              <strong style={{ fontSize: 13 }}>React 工程增量更新冲突</strong>
              <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                新增 {preview.added.length} · 更新 {preview.modified.length} ·
                保留开发文件 {preview.preserved.length} · 冲突{" "}
                {preview.conflicts.length}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭错误"
            data-tip="关闭"
            data-tip-kbd="Esc"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        <div className="review-scroll-body">
          <p role="alert" style={{ marginTop: 0 }}>
            检测到 {preview.conflicts.length} 处生成文件被本地修改（
            {preview.conflicts.map((c) => c.path).join("、")}
            ）。请为每个冲突文件选择保留本地版本或采用设计新版：
          </p>
          <div
            style={{
              display: "flex",
              gap: 6,
              justifyContent: "flex-end",
              marginBottom: 10,
            }}
          >
            <button type="button" onClick={() => resolveAll("local")}>
              全部保留本地
            </button>
            <button type="button" onClick={() => resolveAll("incoming")}>
              全部采用设计新版
            </button>
          </div>
          {preview.conflicts.map((conflict) => (
            <section
              key={conflict.path}
              style={{
                padding: "10px 0",
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <strong style={{ fontFamily: "ui-monospace, monospace" }}>
                  {conflict.path}
                </strong>
                <select
                  aria-label={`解决冲突 ${conflict.path}`}
                  value={resolutions[conflict.path] ?? ""}
                  onChange={(ev) => resolvePath(conflict.path, ev.target.value)}
                >
                  <option value="" disabled>
                    选择处理方式
                  </option>
                  <option value="local">保留本地修改</option>
                  <option value="incoming">采用设计新版</option>
                </select>
              </div>
              <div className="conflict-diff-grid">
                <div>
                  <small style={{ color: "var(--text-muted)" }}>
                    本地已有代码
                  </small>
                  <pre className="conflict-diff-pane">
                    {conflict.localContent.slice(0, 2400)}
                  </pre>
                </div>
                <div>
                  <small style={{ color: "var(--text-muted)" }}>
                    设计最新生成
                  </small>
                  <pre className="conflict-diff-pane">
                    {conflict.incomingContent.slice(0, 2400)}
                  </pre>
                </div>
              </div>
            </section>
          ))}
        </div>
        <footer className="review-sticky-footer">
          <button type="button" onClick={close}>
            取消
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || unresolved.length > 0}
            onClick={() => void applyMerge()}
          >
            {busy
              ? "正在生成 ZIP…"
              : unresolved.length > 0
                ? `还有 ${unresolved.length} 处冲突未选择`
                : "合并并下载更新后的 ZIP"}
          </button>
        </footer>
      </div>
    </div>
  );
}
