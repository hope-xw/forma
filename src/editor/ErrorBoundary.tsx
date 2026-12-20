import { Component, type ErrorInfo, type ReactNode } from "react";
export interface ErrorBoundaryProps {
  scope: "workspace" | "panel" | "modal";
  title?: string;
  resetKey?: string | number;
  onExportBackup?: () => string;
  onReset?: () => void;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  backupStatus: string;
}

const fallbackCopy = {
  workspace: {
    title: "画布视图遇到意外错误",
    body: "你的设计文件依然安全。可以尝试重新加载视图，或先立即导出本地备份。",
  },
  panel: {
    title: "此面板加载异常",
    body: "不会影响画布中的设计内容，可尝试重新加载此面板。",
  },
  modal: {
    title: "窗口暂时无法显示",
    body: "你可以重试或关闭此窗口继续编辑画布。",
  },
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null, backupStatus: "" };

  static getDerivedStateFromError(cause: unknown): ErrorBoundaryState {
    return {
      error: cause instanceof Error ? cause : new Error(String(cause)),
      backupStatus: "",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Forma (${this.props.scope})`, error, info.componentStack);
  }

  componentDidUpdate(
    previous: ErrorBoundaryProps,
    previousState: ErrorBoundaryState,
  ) {
    if (
      previousState.error &&
      this.state.error &&
      previous.resetKey !== this.props.resetKey
    ) {
      this.setState({ error: null, backupStatus: "" });
    }
  }

  private retry = () => {
    this.setState({ error: null, backupStatus: "" });
    this.props.onReset?.();
  };

  render() {
    const { scope, title, onExportBackup, children } = this.props;
    const { error, backupStatus } = this.state;
    if (!error) return children;
    const copy = fallbackCopy[scope];
    return (
      <section role="alert" className={`forma-error-boundary is-${scope}`}>
        <h2>{title ?? copy.title}</h2>
        <p>{copy.body}</p>
        <div className="forma-error-actions">
          <button type="button" className="primary" onClick={this.retry}>
            重新加载
          </button>
          {onExportBackup && (
            <button
              type="button"
              onClick={() => this.setState({ backupStatus: onExportBackup() })}
            >
              导出设计备份
            </button>
          )}
        </div>
        {backupStatus && <p role="status">{backupStatus}</p>}
        <details className="forma-error-details">
          <summary>查看错误详情</summary>
          <pre>{error.message}</pre>
        </details>
      </section>
    );
  }
}
