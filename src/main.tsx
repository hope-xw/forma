import { savedTheme } from "./infrastructure/theme";
import "./editor/layers.css";
import "./editor/styles.css";
import "./editor/design-system.css";
import "./editor/ui3-theme.css";
import "./editor/file-trash.css";
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { EditorPortsContext } from "./editor/useEditorPort";
import { configureTextMetrics } from "./domain/sizing";
import { ErrorBoundary } from "./editor/ErrorBoundary";
import { browserTextMetrics } from "./infrastructure/text-metrics";

const Workspace = lazy(async () => {
  const [{ WorkspaceShell }, { browserPorts }] = await Promise.all([
    import("./editor/WorkspaceShell"),
    import("./infrastructure/browser-ports"),
  ]);
  return {
    default: function BrowserWorkspace() {
      return (
        <EditorPortsContext.Provider value={browserPorts}>
          <WorkspaceShell />
        </EditorPortsContext.Provider>
      );
    },
  };
});

const root = createRoot(document.getElementById("root")!);
configureTextMetrics(browserTextMetrics());
document.documentElement.dataset.theme = savedTheme();

root.render(
  <React.StrictMode>
    <ErrorBoundary scope="workspace" title="Forma 工作台遇到意外错误">
      <Suspense
        fallback={
          <main className="forma-boot-loading" role="status" aria-live="polite">
            <span className="design-import-spinner" aria-hidden="true" />
            <span>正在启动 Forma…</span>
          </main>
        }
      >
        <Workspace />
      </Suspense>
    </ErrorBoundary>
  </React.StrictMode>,
);
