import { WorkspaceMenuContext } from "./useDesktopMenu";
import {
  type EditorTabPaneProps,
  useEditorTabPane,
  useWorkspaceShell,
} from "./useWorkspaceShell";
import { LeaveDraftDialog } from "./LeaveDraftDialog";
import { ToastHost } from "./ToastHost";
import { lazy, Suspense } from "react";
import { HOME_TAB_ID } from "../application/workspace-tabs";

import { ErrorBoundary } from "./ErrorBoundary";
import { TooltipHost } from "./TooltipHost";
import { WorkspaceTabBar } from "./WorkspaceTabBar";
import "./workspace-tabs.css";

const App = lazy(() => import("./App").then((m) => ({ default: m.App })));
const WorkspaceHomeShell = lazy(() =>
  import("./WorkspaceHomeShell").then((m) => ({
    default: m.WorkspaceHomeShell,
  })),
);
const DesignImportDialog = lazy(() =>
  import("./DesignImportDialog").then((m) => ({
    default: m.DesignImportDialog,
  })),
);

function EditorTabPane(props: EditorTabPaneProps) {
  const {
    tab,
    active,
    workspaceTabs,
    activeWorkspaceTabId,
    shellNotices,
    onActiveAppChange,
    onDismissShellNotice,
    onSnapshot,
    onMetaChange,
    registerDraft,
    onPresetConsumed,
    onOpenHome,
    onOpenFileTab,
    onOpenExampleTab,
    onNewDesignTab,
    onThemeSync,
    loaded,
    loadErr,
    initialSnapshotRef,
    preloadedFontOwner,
  } = useEditorTabPane(props);

  if (loadErr) {
    return (
      <div className="workspace-pane" hidden={!active}>
        <main role="alert" className="forma-boot-loading">
          <span>文件加载失败：{loadErr}</span>
          <button type="button" onClick={onOpenHome}>
            返回工作台
          </button>
        </main>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="workspace-pane" hidden={!active}>
        <main className="forma-boot-loading" role="status" aria-live="polite">
          <span className="design-import-spinner" aria-hidden="true" />
          <span>正在载入画布…</span>
        </main>
      </div>
    );
  }

  return (
    <div className="workspace-pane" hidden={!active}>
      <ErrorBoundary
        scope="workspace"
        title={`「${tab.title}」遇到意外错误`}
        resetKey={loaded.loadKey}
      >
        <Suspense
          fallback={
            <main
              className="forma-boot-loading"
              role="status"
              aria-live="polite"
            >
              <span className="design-import-spinner" aria-hidden="true" />
              <span>正在载入画布…</span>
            </main>
          }
        >
          <App
            {...loaded}
            tabActive={active}
            preloadedFontOwner={preloadedFontOwner}
            shellNotices={shellNotices}
            onActiveAppChange={onActiveAppChange}
            onDismissShellNotice={onDismissShellNotice}
            workspaceTabs={workspaceTabs}
            activeWorkspaceTabId={activeWorkspaceTabId}
            initialPreset={tab.preset}
            initialViews={initialSnapshotRef.current?.views}
            registerDraft={registerDraft}
            onTabMetaChange={onMetaChange}
            onTabViewSnapshot={onSnapshot}
            onTabPresetConsumed={onPresetConsumed}
            onOpenHome={onOpenHome}
            onOpenFileTab={onOpenFileTab}
            onOpenExampleTab={onOpenExampleTab}
            onNewDesignTab={onNewDesignTab}
            onThemeSync={onThemeSync}
          />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export function WorkspaceShell() {
  const {
    workspaceMenu,
    readSnapshot,
    saveSnapshot,
    openNewDesign,
    createFromPreset,
    selectWorkspaceTab,
    reopenRecentTab,
    closeOtherDesigns,
    closeDesignsToRight,
    reorderDesigns,
    registerTabDraft,
    updateTab,
    consumePreset,
    selectHome,
    state,
    theme,
    setTheme,
    homeVisit,
    shellNotices,
    dialog,
    dismissShellNotice,
    setReadyTabId,
    activeTabReady,
    pendingExternalImport,
    closeExternalImport,
    completeExternalImport,
    isMacDesktop,
    openFileInTab,
    openExampleInTab,
    openDroppedOrSelectedFiles,
    openFileKeys,
    bridgeTabs,
    mountedEditorTabs,
    handleCloseTab,
    handleOpenInNewWindow,
  } = useWorkspaceShell();

  const shell = (
    <div className="workspace-shell" data-theme={theme}>
      <WorkspaceTabBar
        tabs={state.tabs}
        activeTabId={state.activeTabId}
        canReopenClosed={state.closedStack.length > 0}
        isMacDesktop={isMacDesktop}
        onSelectTab={selectWorkspaceTab}
        onCloseTab={handleCloseTab}
        onNewTab={createFromPreset}
        onReopenClosed={reopenRecentTab}
        onCloseOthers={closeOtherDesigns}
        onCloseToRight={closeDesignsToRight}
        onReorderTab={reorderDesigns}
        onOpenInNewWindow={handleOpenInNewWindow}
        onDropFiles={(files) => void openDroppedOrSelectedFiles(files)}
      />

      <div className="workspace-shell-body">
        {state.activeTabId === HOME_TAB_ID && (
          <div className="workspace-pane">
            <ErrorBoundary scope="workspace" title="Forma 工作台遇到意外错误">
              <Suspense
                fallback={
                  <main
                    className="forma-boot-loading"
                    role="status"
                    aria-live="polite"
                  >
                    <span
                      className="design-import-spinner"
                      aria-hidden="true"
                    />
                    <span>正在打开工作台…</span>
                  </main>
                }
              >
                <WorkspaceHomeShell
                  key={homeVisit}
                  openFileKeys={openFileKeys}
                  onOpenFileTab={openFileInTab}
                  onOpenExampleTab={openExampleInTab}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedEditorTabs.map((tab) => (
          <EditorTabPane
            key={tab.id}
            tab={tab}
            active={tab.id === state.activeTabId}
            shellNotices={
              activeTabReady && tab.id === state.activeTabId
                ? shellNotices
                : undefined
            }
            onDismissShellNotice={dismissShellNotice}
            onActiveAppChange={setReadyTabId}
            workspaceTabs={bridgeTabs}
            activeWorkspaceTabId={state.activeTabId}
            snapshot={readSnapshot(tab.id)}
            onSnapshot={(snap) => saveSnapshot(tab.id, snap)}
            registerDraft={(session) => registerTabDraft(tab, session)}
            onMetaChange={(meta) => updateTab(tab, meta)}
            onPresetConsumed={() => consumePreset(tab)}
            onOpenHome={selectHome}
            onOpenFileTab={openFileInTab}
            onOpenExampleTab={openExampleInTab}
            onNewDesignTab={openNewDesign}
            onThemeSync={setTheme}
          />
        ))}
      </div>

      {pendingExternalImport && (
        <ErrorBoundary
          scope="modal"
          title="设计文件导入窗口异常"
          onReset={closeExternalImport}
        >
          <Suspense
            fallback={
              <div role="status" className="panel-loading-pill">
                加载设计导入工具…
              </div>
            }
          >
            <DesignImportDialog
              file={pendingExternalImport}
              close={closeExternalImport}
              onImported={completeExternalImport}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {!activeTabReady && (
        <ToastHost
          shellNotices={shellNotices}
          onDismissShellNotice={dismissShellNotice}
        />
      )}

      {dialog && <LeaveDraftDialog {...dialog} />}
      <TooltipHost />
    </div>
  );
  return (
    <WorkspaceMenuContext.Provider value={workspaceMenu}>
      {shell}
    </WorkspaceMenuContext.Provider>
  );
}
