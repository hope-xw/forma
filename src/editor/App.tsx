import { useEditorCommands } from "./useEditorCommands";
import { PanelIntentContext } from "./usePanelIntent";
import { PluginDialog } from "./PluginDialog";
import { whenFocusLeaves, onDetailsToggle, openPicker } from "./react-events";
import { keepInspectorFocus } from "./inspector-keys";
import {
  useApp,
  useCanvasChatDraft,
  type AppProps,
  type CanvasChatDraftProps,
} from "./useApp";
import { UNIFIED_FRAME_PRESET_GROUPS } from "./FramePresets";

import "./inspector-controls.css";
import "./effect-inspector.css";
import { FormaLogo } from "./FormaLogo";
import { compareProtectedFlow } from "../domain/protected-flow";
import { sourceNameFonts } from "./SourceName";

import { displayColor, profileLabel } from "../domain/color-profile";
import { ColorProfileDialog, FileColorContext } from "./ColorProfileDialog";
import { ReplaceDesignDialog } from "./ReplaceDesignDialog";

import { ModeSelectors } from "./TokenBinding";
import {
  ArrowUpRight,
  Plus,
  GitCompareArrows,
  Variable,
  Cable,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FolderOpen,
  FolderArchive,
  FileCode2,
  FolderSync,
  History,
  House,
  HardDriveDownload,
  Inbox,
  MessageSquare,
  Palette,
  Package,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Moon,
  LayoutGrid,
  EffectStyle,
  Type as TypeIcon,
  ExportProject,
  Code2,
  Download,
  FilePlus2,
  HelpCircle,
  Layers,
  ListFilter,
  PanelLeft,
  PanelRight,
  Play,
  ScanLine,
  Shapes,
  Sparkles,
  Upload,
  X,
} from "./icons";
import { PagesPanel } from "./PagesPanel";
import { resolveVariable } from "../domain/design-system";
import { PrototypeInspector } from "./PrototypeInspector";
import { lazy, Suspense } from "react";

import { RecentFilesSubmenu } from "./RecentFilesSubmenu";
import { SketchReconstructModal } from "./SketchReconstructModal";
import { AgentPanel } from "./AgentPanel";
import { CanvasAgentBar } from "./CanvasAgentBar";
import { StyleSlidersPopover } from "./StyleSlidersPopover";
import { BatchExportModal } from "./ExportPanel";
import { CommentsPanel } from "./CommentsOverlay";
import { Canvas } from "./Canvas";
import { CanvasWelcomeOverlay } from "./CanvasWelcomeOverlay";
import { ColorField } from "./ColorField";
import { ErrorBoundary } from "./ErrorBoundary";
import { Inspector } from "./Inspector";
import { LayersPanel } from "./LayersPanel";
import { CommandPalette, ShortcutHelp } from "./ActionMenu";
import { ContextMenu } from "./ContextMenu";
import {
  PopoverDocumentSessionContext,
  PopoverOwnerContext,
  PopoverSurfaceContext,
} from "./useAnchoredPopover";
import { ToastHost } from "./ToastHost";
import { PanelDivider } from "./PanelDivider";
import { TooltipHost } from "./TooltipHost";

import { acceptedDesignFiles } from "../application/design-files";

const STYLE_GROUPS = [
  { kind: "paint", label: "颜色样式" },
  { kind: "stroke", label: "描边样式" },
  { kind: "text", label: "文字样式" },
  { kind: "effect", label: "效果样式" },
  { kind: "grid", label: "网格样式" },
] as const;
const DesignSystemDialog = lazy(() =>
  import("./DesignSystemDialog").then((m) => ({
    default: m.DesignSystemDialog,
  })),
);
const AssetsPanel = lazy(() =>
  import("./AssetsPanel").then((m) => ({ default: m.AssetsPanel })),
);
const FileBrowser = lazy(() =>
  import("./FileBrowser").then((m) => ({ default: m.FileBrowser })),
);
const PromoteModuleModal = lazy(() =>
  import("./PromoteModuleModal").then((m) => ({
    default: m.PromoteModuleModal,
  })),
);
const DesignImportDialog = lazy(() =>
  import("./DesignImportDialog").then((m) => ({
    default: m.DesignImportDialog,
  })),
);
const DevModePanel = lazy(() =>
  import("./DevModePanel").then((m) => ({ default: m.DevModePanel })),
);
const DesignLintPanel = lazy(() =>
  import("./DesignLintPanel").then((m) => ({ default: m.DesignLintPanel })),
);
const ModelConfigModal = lazy(() =>
  import("./ModelConfigModal").then((m) => ({ default: m.ModelConfigModal })),
);
const PreviewDialog = lazy(() =>
  import("./PreviewDialog").then((m) => ({ default: m.PreviewDialog })),
);
const CodePreviewModal = lazy(() =>
  import("./CodeAndUpdateModals").then((m) => ({
    default: m.CodePreviewModal,
  })),
);
const FlowComparisonDialog = lazy(() => import("./FlowComparisonDialog"));
const ProjectWritebackDialog = lazy(() => import("./ProjectWritebackDialog"));
const ProjectUpdateModal = lazy(() =>
  import("./CodeAndUpdateModals").then((m) => ({
    default: m.ProjectUpdateModal,
  })),
);
const ReleaseNotesDialog = lazy(() =>
  import("./ReleaseNotesDialog").then((m) => ({
    default: m.ReleaseNotesDialog,
  })),
);
const IntegrationsModal = lazy(() =>
  import("./IntegrationsModal").then((m) => ({
    default: m.IntegrationsModal,
  })),
);
const AgentInboxPopover = lazy(() =>
  import("./AgentInboxPopover").then((m) => ({
    default: m.AgentInboxPopover,
  })),
);

// The canvas composer removes chips absent from its picker options. Keep the
// options offered to this draft until send, so the panel can reject a retired
// reference instead of receiving a request with the reference silently omitted.
function CanvasChatDraft(inputProps: CanvasChatDraftProps) {
  const { props, offered, send } = useCanvasChatDraft(inputProps);

  return (
    <CanvasAgentBar {...props} projectEpisodes={offered} onSendPrompt={send} />
  );
}
export { type AppProps } from "./useApp";

export function App(props: AppProps) {
  const app = useApp(props);
  const commands = useEditorCommands(app);
  const {
    options,
    tabActive,
    devMode,
    editor,
    doc,
    views,
    actions,
    state,
    refs,
  } = app;

  const shell = (
    <FileColorContext.Provider value={doc.colorProfile ?? "srgb"}>
      <div
        ref={refs.appRef}
        inert={!tabActive}
        className="app"
        style={sourceNameFonts(doc.fonts)}
        data-theme={state.uiTheme}
        data-left-open={state.showLeft}
        data-right-open={state.showRight}
      >
        <input
          ref={refs.writebackFile}
          hidden
          type="file"
          accept=".zip"
          aria-label="选择要回写的 React 工程"
          onChange={actions.reviewWriteback}
        />
        <input
          type="file"
          hidden
          ref={refs.projectFile}
          accept=".zip"
          aria-label="选择已有 React 源码 ZIP"
          onChange={actions.inspectProject}
        />
        {state.releaseNotesOpen && (
          <ErrorBoundary
            scope="modal"
            title="版本日志加载异常"
            onReset={() => actions.setReleaseNotesOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载版本日志…
                </div>
              }
            >
              <ReleaseNotesDialog
                version={state.appVersion}
                close={() => actions.setReleaseNotesOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.profileOpen && (
          <ColorProfileDialog
            doc={editor.committed}
            save={actions.importDocument}
            close={actions.closeProfile}
          />
        )}
        <header ref={refs.headerRef}>
          <details
            className="file-menu"
            ref={refs.fileMenu}
            onToggle={onDetailsToggle(actions.setFileMenuOpen)}
            onBlur={whenFocusLeaves(actions.closeFileMenu)}
            onKeyDown={actions.handleFileMenuKeys}
          >
            <summary
              className="brand"
              aria-label="文件菜单"
              title="文件菜单"
              data-tip="文件与项目菜单"
              data-tip-desc="打开本地文件、切换界面主题、整文件导出与版本恢复"
              data-tip-side="bottom"
            >
              <FormaLogo placement="editor" theme={state.uiTheme} />
              <ChevronDown size={12} className="brand-chevron" />
            </summary>
            <div onClick={actions.closeFileMenu}>
              <button onClick={actions.showCommands}>
                <ListFilter size={13} />
                <span>全部命令与工具…</span>
                <kbd>⌘K</kbd>
              </button>
              <button onClick={commands.openPlugins}>
                <Package size={13} />
                <span>插件…</span>
              </button>
              <hr />
              <button onClick={actions.openHome}>
                <House size={13} />
                <span>返回工作台首页</span>
              </button>
              <button onClick={actions.createBlankDesign}>
                <FilePlus2 size={13} />
                <span>新建空白文件</span>
              </button>
              <button onClick={() => actions.showFileChooser()}>
                <FolderOpen size={13} />
                <span>打开设计文件…</span>
              </button>
              <button
                disabled={
                  devMode || editor.protectCache || Boolean(state.busyReason)
                }
                onClick={() => actions.showFileChooser("replace")}
              >
                <FolderSync size={13} />
                <span>替换当前设计…</span>
              </button>
              <RecentFilesSubmenu
                currentFileKey={state.currentFileKey}
                menuOpen={state.fileMenuOpen}
                onOpenFile={actions.openRecentDesign}
                onOpenHome={actions.openRecentHome}
              />
              {editor.committed.importReport && (
                <button onClick={() => actions.setShowImportReport(true)}>
                  <Layers size={13} />
                  <span>查看导入报告…</span>
                </button>
              )}
              <button onClick={() => actions.setFilesOpen(true)}>
                <Layers size={13} />
                <span>浏览本机文件…</span>
              </button>
              <button onClick={() => void actions.handleSaveNative(false)}>
                <Save size={13} />
                <span>
                  {state.boundFile
                    ? `保存到 ${state.boundFile.fileName}`
                    : "保存设计文件 (.forma)"}
                </span>
                <kbd>⌘S</kbd>
              </button>
              {state.desktopClient && (
                <button onClick={() => void actions.handleSaveNative(true)}>
                  <Save size={13} />
                  <span>另存为 .forma…</span>
                  <kbd>⇧⌘S</kbd>
                </button>
              )}
              <button onClick={actions.downloadCurrentDesign}>
                <Download size={13} />
                <span>保存本地副本 (.forma)</span>
              </button>
              <hr />
              <button
                disabled={devMode}
                onClick={() => actions.setProfileOpen(true)}
              >
                <Palette size={13} />
                <span>颜色配置 · {profileLabel(doc.colorProfile)}…</span>
              </button>
              <button
                onClick={() =>
                  actions.setUiTheme((t) => (t === "dark" ? "light" : "dark"))
                }
              >
                {state.uiTheme === "dark" ? (
                  <Sun size={13} />
                ) : (
                  <Moon size={13} />
                )}
                <span>
                  切换至{state.uiTheme === "dark" ? "浅色" : "深色"}界面主题
                </span>
              </button>
              <hr />
              <button onClick={actions.exportFileProject}>
                <FileCode2 size={13} />
                <span>导出整个文件为 React 项目…</span>
              </button>
              <button
                disabled={devMode || editor.hasPreview}
                onClick={actions.chooseWritebackSource}
              >
                <FileCode2 size={13} />
                <span>从 React 工程回写设计稿…</span>
              </button>
              <button onClick={openPicker(refs.projectFile)}>
                <FolderSync size={13} />
                <span>更新已有 React 工程…</span>
              </button>
              <button onClick={() => actions.setBatchExportOpen(true)}>
                <Package size={13} />
                <span>批量导出切片与资源…</span>
                <kbd>⇧⌘E</kbd>
              </button>
              <hr />
              <button onClick={() => actions.setLintOpen(true)}>
                <ShieldCheck size={13} />
                <span>设计规范校验 (Check designs)…</span>
              </button>
              <button onClick={() => actions.setModelConfigOpen(true)}>
                <Settings2 size={13} />
                <span>配置 AI 模型供应商…</span>
              </button>
              <button onClick={actions.openIntegrations}>
                <Cable size={13} />
                <span>外部工具集成（MCP）…</span>
              </button>
              <hr />
              <a
                href="?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root"
                target="_blank"
                rel="noreferrer"
                onClick={actions.openMobileExample}
              >
                打开移动设计研究室 <ArrowUpRight size={14} />
              </a>
              <a
                href="?example=aura-showcase"
                target="_blank"
                rel="noreferrer"
                onClick={actions.openShowcase}
              >
                打开 SaaS 产品与营销样例 <ArrowUpRight size={14} />
              </a>
              <hr />
              <button disabled={devMode} onClick={actions.recoverSavedVersion}>
                <History size={13} />
                <span>恢复上次保存版本</span>
              </button>
              <button onClick={actions.downloadRecoveryData}>
                <HardDriveDownload size={13} />
                <span>下载存储备份</span>
              </button>
              <hr />
              <button
                type="button"
                className="file-menu-version"
                aria-haspopup="dialog"
                onClick={actions.showReleaseNotes}
              >
                <span>
                  Forma v{state.appVersion}
                  {state.desktopClient ? " · 桌面客户端" : " · Web"}
                </span>
                <span>版本日志</span>
              </button>
            </div>
          </details>
          {!options.onOpenHome && (
            <a
              href={actions.homeUrl()}
              className="header-home-btn"
              aria-label="返回工作台"
              data-tip="返回工作台首页"
              data-tip-desc="管理项目空间、最近文件或新建设计"
              data-tip-side="bottom"
            >
              <House size={14} />
              <span>工作台</span>
            </a>
          )}
          <div className="panel-switches">
            {(["left", "right"] as const).map((side) => {
              const left = side === "left";
              const label = left ? "图层与资源面板" : "属性面板";
              const open = left ? state.showLeft : state.showRight;
              const Icon = left ? PanelLeft : PanelRight;
              return (
                <button
                  key={side}
                  className="icon-btn"
                  aria-label={label}
                  aria-expanded={open}
                  aria-controls={left ? state.leftPanelId : state.rightPanelId}
                  data-tip={(open ? "收起" : "打开") + label}
                  data-tip-side="bottom"
                  onClick={() => actions.togglePanel(side)}
                >
                  <Icon size={15} />
                </button>
              );
            })}
          </div>
          <div className="breadcrumb">
            <button
              type="button"
              className="breadcrumb-workspace"
              aria-label="打开本机工作空间文件列表"
              data-tip={
                state.activeProject === null
                  ? "未归类草稿 · 点击归入项目空间或浏览本机文件"
                  : "点击管理项目与本机文件"
              }
              data-tip-side="bottom"
              onClick={() => actions.setFilesOpen(true)}
            >
              {state.activeProject === undefined
                ? "项目归属待核验"
                : (state.activeProject?.name ?? "个人空间")}
            </button>
            <span className="breadcrumb-sep">/</span>
            <input
              readOnly={devMode}
              aria-label="文件名"
              key={doc.id + ":" + doc.name}
              defaultValue={doc.name}
              onBlur={actions.renameOnBlur}
              onKeyDown={actions.handleFileNameKey}
            />
            <span
              className="save-state"
              title={state.saveCopy.title}
              data-tip={state.saveCopy.tip}
              data-tip-desc={state.saveCopy.desc}
              data-tip-side="bottom"
            >
              {editor.saved ? (
                <Check size={12} />
              ) : (
                <span aria-label="保存中">·</span>
              )}
            </span>
          </div>
          <div className="header-actions">
            <button
              className="icon-btn"
              aria-label={
                state.uiTheme === "dark" ? "切换浅色主题" : "切换深色主题"
              }
              data-tip={
                state.uiTheme === "dark" ? "切换浅色主题" : "切换深色主题"
              }
              data-tip-desc="在 Figma UI3 深色与浅色外观之间切换"
              data-tip-side="bottom"
              onClick={() =>
                actions.setUiTheme((t) => (t === "dark" ? "light" : "dark"))
              }
            >
              {state.uiTheme === "dark" ? (
                <Sun size={15} />
              ) : (
                <Moon size={15} />
              )}
            </button>
            {(!state.showLeft || state.compact) && (
              <button
                className="icon-btn"
                title="变量与样式"
                disabled={devMode}
                aria-label="变量与样式"
                data-tip="变量与样式"
                data-tip-desc="管理颜色/数值/文本变量集合、多模式主题与复用样式"
                data-tip-side="bottom"
                onClick={() => actions.openDesignSystem("variables")}
              >
                <Variable size={16} />
              </button>
            )}
            <button
              ref={refs.styleSlidersBtnRef}
              type="button"
              className={`icon-btn ${state.styleSlidersOpen ? "active" : ""}`}
              title="动态视觉风格"
              aria-label="动态视觉风格"
              aria-expanded={state.styleSlidersOpen}
              aria-haspopup="dialog"
              data-tip="动态视觉风格"
              data-tip-desc="实时调节画布留白密度、圆角、饱和度、主色倾向与字体气质（支持单步撤销）"
              data-tip-side="bottom"
              disabled={
                devMode ||
                (editor.hasPreview && refs.stylePreviewDocRef.current === null)
              }
              onClick={actions.toggleStyleSliders}
            >
              <SlidersHorizontal size={15} />
            </button>
            <button
              type="button"
              className={`icon-btn ${state.sketchReconstructOpen ? "active" : ""}`}
              title="截图 / 草图逆向重构"
              aria-label="截图或草图逆向重构"
              aria-haspopup="dialog"
              aria-expanded={state.sketchReconstructOpen}
              data-tip="截图 / 草图逆向重构"
              data-tip-desc="导入竞品截图或手绘草图，按目标组件库重构为可编辑原生图层"
              data-tip-side="bottom"
              onClick={() => actions.openSketchReconstructModal()}
            >
              <ScanLine size={15} />
            </button>
            <button
              className={`icon-btn ${state.lintOpen ? "active" : ""}`}
              title="设计规范校验"
              aria-label="设计规范校验"
              aria-pressed={state.lintOpen}
              data-tip="设计规范校验"
              data-tip-desc="检查未绑定变量、字体规范与 WCAG 对比度并支持一键修复"
              data-tip-side="bottom"
              onClick={() => actions.setLintOpen((v) => !v)}
            >
              <ShieldCheck size={15} />
            </button>
            <button
              className={`icon-btn ${state.commentsOpen ? "active" : ""}`}
              title="画布评审评论"
              aria-label="画布评审评论"
              aria-pressed={state.commentsOpen}
              data-tip="评审评论"
              data-tip-kbd="C"
              data-tip-desc="查看和管理画布评论图钉，或按 C 在画布上添加评论"
              data-tip-side="bottom"
              onClick={() => actions.setCommentsOpen((v) => !v)}
            >
              <MessageSquare size={15} />
            </button>
            {state.showAgentInboxButton && (
              <button
                type="button"
                className={`icon-btn header-inbox-btn ${state.inboxOpen ? "active" : ""}`}
                title="外部 Agent 任务"
                aria-label="外部 Agent 任务"
                aria-expanded={state.inboxOpen}
                aria-haspopup="dialog"
                data-tip="外部 Agent 任务收件箱"
                data-tip-desc="查看、审阅并回传通过 MCP / A2A 委派的设计任务"
                data-tip-side="bottom"
                onClick={() => actions.setInboxOpen((v) => !v)}
              >
                <Inbox size={15} />
                {state.pendingInboxCount > 0 && (
                  <span className="header-inbox-badge">
                    {state.pendingInboxCount > 9
                      ? "9+"
                      : state.pendingInboxCount}
                  </span>
                )}
              </button>
            )}
            <button
              className="icon-btn"
              title="快捷键 ?"
              aria-label="快捷键 ?"
              data-tip="快捷键指南"
              data-tip-kbd="?"
              data-tip-desc="查看画布导航、选择、编辑与绘图快捷键"
              data-tip-side="bottom"
              onClick={actions.showHelp}
            >
              <HelpCircle size={16} />
            </button>
            <span className="toolbar-sep" aria-hidden="true" />
            <button
              className="header-new-btn"
              title="新建空白文件"
              aria-label="新建空白文件"
              data-tip="新建设计文件"
              data-tip-desc={
                state.activeProject
                  ? `在「${state.activeProject.name}」项目中新建设计文件`
                  : "创建一份新的空白设计文件"
              }
              data-tip-side="bottom"
              onClick={actions.createBlankDesign}
            >
              <FilePlus2 size={14} />
              <span>新建</span>
            </button>
            {(!state.showLeft || state.compact) && (
              <button
                className="icon-btn"
                title="编辑菜单 / ⌘ K"
                aria-label="操作"
                data-tip="命令面板"
                data-tip-kbd="⌘K"
                data-tip-desc="查找编辑、资源、原型、交付与插件命令"
                data-tip-side="bottom"
                onClick={actions.showCommands}
              >
                <ListFilter size={15} />
              </button>
            )}
            <button
              className="icon-btn"
              title="下载设计文件"
              aria-label="设计文件"
              data-tip={
                state.boundFile
                  ? `保存到 ${state.boundFile.fileName}`
                  : "保存 .forma 设计文件"
              }
              data-tip-kbd="⌘S"
              data-tip-desc="保存可双击直接打开的 .forma 原生设计文件"
              data-tip-side="bottom"
              onClick={() => void actions.handleSaveNative(false)}
            >
              <Download size={15} />
            </button>
            <span className="toolbar-sep" aria-hidden="true" />
            <button
              className="icon-btn"
              title="代码"
              aria-label="代码"
              data-tip="查看 React / Token 代码"
              data-tip-desc="预览当前画板的 React + TypeScript 源码与 CSS Tokens"
              data-tip-side="bottom"
              onClick={actions.openCodePreview}
            >
              <Code2 size={15} />
            </button>
            {!devMode &&
              (state.comparison.flow || state.comparison.problem) && (
                <button
                  className="flow-indicator"
                  aria-label="改版对照"
                  data-tip="改版对照"
                  data-tip-side="bottom"
                  data-tip-desc={
                    state.comparison.problem || state.comparison.flow?.name
                  }
                  disabled={editor.hasPreview}
                  onClick={state.comparison.show}
                >
                  <GitCompareArrows size={15} />
                  {state.comparison.affected > 0 && (
                    <>
                      <span>{state.comparison.flow?.name}</span>
                      <b>{state.comparison.affected} 处变化</b>
                    </>
                  )}
                </button>
              )}
            <button
              className="icon-btn"
              title="预览"
              aria-label="预览"
              data-tip="原型交互预览"
              data-tip-desc="在播放器中测试跨页跳转、浮层与响应式视口"
              data-tip-side="bottom"
              onClick={actions.playPrototype}
            >
              <Play size={15} />
            </button>
            <button
              className="primary header-export-btn"
              aria-label="导出 React 项目"
              data-tip="导出独立 React 工程"
              data-tip-desc="打包选中画板与原型依赖为可直接构建的 Vite + TS ZIP"
              data-tip-side="bottom"
              onClick={actions.exportSelectionProject}
            >
              导出 React 项目 <ExportProject size={15} />
            </button>
          </div>
        </header>
        <aside
          ref={refs.leftPanelRef}
          id={state.leftPanelId}
          hidden={!state.showLeft}
          className="left-panel"
        >
          <nav className="panel-tabs" aria-label="工作区导航">
            <button
              title="图层"
              data-tip="图层与页面"
              data-tip-desc="管理当前文件的多页目录与图层层级"
              data-tip-side="bottom"
              aria-pressed={state.tab === "layers"}
              className={state.tab === "layers" ? "active" : ""}
              onClick={() => actions.setTab("layers")}
            >
              <Layers size={14} />
              图层
            </button>
            <button
              disabled={devMode}
              title="资源"
              data-tip="组件与资源库"
              data-tip-desc="浏览并插入原生组件、页面模板与设计规范"
              data-tip-side="bottom"
              aria-pressed={state.tab === "assets"}
              className={state.tab === "assets" ? "active" : ""}
              onClick={() => actions.setTab("assets")}
            >
              <Shapes size={14} />
              资源
            </button>
            <button
              aria-pressed={state.tab === "agent"}
              className={state.tab === "agent" ? "active" : ""}
              title="Agent"
              disabled={devMode}
              aria-label="AI 设计助手"
              data-tip="AI 设计助手"
              data-tip-desc="使用自然语言基于设计系统生成或局部修改可编辑图层"
              data-tip-side="bottom"
              onClick={() => actions.setTab("agent")}
            >
              <Sparkles size={14} />
              <span>助手</span>
            </button>
            <span className="panel-tabs-sep" aria-hidden="true" />
            <button
              className="icon-btn"
              title="导入设计文件"
              disabled={devMode}
              aria-label="导入设计文件"
              data-tip="导入设计文件"
              data-tip-desc="在新标签中打开 Forma、Sketch 或 Figma 文件，保留当前稿"
              data-tip-side="bottom"
              onClick={() => actions.showFileChooser()}
            >
              <Upload size={14} />
              <span>导入</span>
            </button>
            {!state.compact && (
              <>
                <button
                  aria-label="操作"
                  data-tip="搜索操作"
                  data-tip-kbd="⌘K"
                  data-tip-side="right"
                  onClick={actions.showCommands}
                >
                  <ListFilter size={15} />
                  <span>操作</span>
                </button>
                <button
                  disabled={devMode}
                  aria-label="变量与样式"
                  data-tip="变量与样式"
                  data-tip-side="right"
                  aria-pressed={!!state.designSystemTarget}
                  onClick={() => actions.openDesignSystem()}
                >
                  <Variable size={15} />
                  <span>变量</span>
                </button>
              </>
            )}
          </nav>
          <div className={`sidebar-content ${state.tab}-sidebar`}>
            <ErrorBoundary
              scope="panel"
              title="侧栏面板加载异常"
              resetKey={`${state.tab}:${doc.id}`}
            >
              {state.tab === "layers" ? (
                <>
                  <PagesPanel editor={editor} />
                  <LayersPanel
                    key={doc.id + ":" + doc.activePage}
                    editor={editor}
                    contextMenu={actions.openMenu}
                    onSelectMatching={actions.selectMatching}
                  />
                </>
              ) : state.tab === "assets" ? (
                <Suspense
                  fallback={<div className="compact-empty">加载资源…</div>}
                >
                  <AssetsPanel
                    key={doc.id}
                    editor={editor}
                    managerOpen={state.libraryManagerOpen}
                    setManagerOpen={actions.setLibraryManagerOpen}
                    onOpenMobileExample={actions.openMobileKit}
                    onPromoteModule={() => actions.setPromoteModalOpen(true)}
                  />
                </Suspense>
              ) : null}
              <div
                className="agent-sidebar-host"
                hidden={state.tab !== "agent"}
              >
                <AgentPanel
                  key={state.chatSessionKey}
                  document={
                    state.localCodex ? editor.committed : state.agentDocument
                  }
                  localCodex={state.localCodex}
                  tabActive={tabActive}
                  codexTabActive={tabActive}
                  onLocalCodexChange={actions.setLocalCodex}
                  activePageId={doc.activePage}
                  fileKey={state.currentFileKey}
                  getFileLifetimeToken={actions.getLifetimeToken}
                  getFileDocumentEpoch={actions.getDocumentEpoch}
                  fileLifetimeInvalid={state.fileLifetimeInvalid}
                  onFileLifetimeInvalidated={actions.invalidateFileLifetime}
                  activeProject={state.activeProject}
                  onProjectScopeChanged={actions.resetProjectScope}
                  episodeArchive={state.episodeArchive}
                  onRefreshEpisodes={actions.refreshProjectMemory}
                  onOpenFileBrowser={() => actions.setFilesOpen(true)}
                  onOpenPromoteModule={() => actions.setPromoteModalOpen(true)}
                  onOpenSketchReconstruct={() =>
                    actions.openSketchReconstructModal()
                  }
                  appVersion={state.appVersion}
                  onOpenPrototypePreview={actions.previewPrototype}
                  canPromoteSelection={!editor.componentUnavailable}
                  onInstallProjectLibrary={actions.installProjectLibrary}
                  selectionCount={editor.selection.length}
                  selection={
                    editor.selection.length === 1 ? editor.selection[0] : null
                  }
                  selectionIds={editor.selection}
                  getLatestDocument={actions.getLatestDocument}
                  onBeginAgentTurn={actions.beginAgentTurn}
                  onApplyAgentTurnStep={actions.applyAgentTurnStep}
                  onFinishAgentTurn={actions.finishAgentTurn}
                  onRollbackAgentTurn={actions.rollbackAgentTurn}
                  sectionPreviews={state.sectionPreviews}
                  inlineAgentOpen={state.inlineAgentOpen}
                  onCanvasScopeReady={actions.openFullChat}
                  registerCanvasDraftReceiver={
                    actions.registerCanvasDraftReceiver
                  }
                  onCanvasEngineChange={actions.setCanvasEngine}
                  onWorkingStateChange={actions.setAgentWorkingState}
                  onExplorationReady={actions.showExplorations}
                  onApplyOperations={actions.applyChanges}
                  onStreamingPreview={actions.handleStreamingPreview}
                  followDrawing={actions.followDrawing}
                  onFocusNodes={actions.focusNodes}
                  onCommitProposal={actions.commitAgentProposal}
                  applyingProposal={state.committingProposal}
                  lastAppliedProposalEvent={state.lastAppliedProposalEvent}
                  onExternalChatConsumed={(id) =>
                    actions.setExternalChatRequest((cur) =>
                      cur?.id === id ? null : cur,
                    )
                  }
                  focusNode={actions.focusNode}
                  status={state.agentStatus}
                  onStatusChange={actions.setAgentStatus}
                  onOpenConfig={actions.openModelConfig}
                  pendingProposal={state.pendingProposal}
                  onPendingProposalChange={actions.setPendingProposal}
                  viewportCenter={actions.viewportCenter()}
                  externalChatRequest={state.externalChatRequest}
                  cancelToken={state.agentCancelToken}
                  onBusyChange={actions.updateAgentBusyState}
                  onUndoLastApply={actions.undoAgentChange}
                />
              </div>
            </ErrorBoundary>
            <div
              className="milestone"
              title={`文档修订 ${doc.revision} · ${state.saveCopy.title}`}
            >
              <i />
              {doc.nodes.length} 图层
            </div>
          </div>
        </aside>
        <PanelDivider
          panelRef={refs.leftPanelRef}
          panelId={state.leftPanelId}
          side="left"
          visible={state.showLeft && !state.compact}
        />
        <PanelDivider
          panelRef={refs.rightPanelRef}
          panelId={state.rightPanelId}
          side="right"
          visible={state.showRight && !state.compact}
        />
        <ErrorBoundary
          scope="workspace"
          title="画布视图遇到意外错误"
          resetKey={`${doc.id}:${doc.activePage}`}
          onExportBackup={actions.exportBackup}
        >
          <Canvas
            surfaceRef={refs.canvasStageRef}
            reportSelection={state.selectionAnchor.publish}
            active={tabActive}
            onImportDesign={actions.openExternalFile}
            onOpenNativeDesign={(selected) =>
              void actions.openNativeDroppedFile(selected)
            }
            prototypeMode={state.inspectorTab === "prototype"}
            views={views}
            key={doc.id + ":" + doc.activePage}
            editor={editor}
            contextMenu={actions.openMenu}
            onPlayFlow={actions.playFlow}
            viewOptions={state.viewOptions}
            onToggleViewOption={actions.toggleViewOption}
            onToggleUI={actions.toggleAllUI}
            uiHidden={state.uiHidden}
            devMode={devMode}
            onToggleDevMode={actions.toggleDevMode}
            comments={doc.comments ?? []}
            activeCommentId={state.activeCommentId}
            onSelectComment={actions.setActiveCommentId}
            onUpdateComments={actions.updateComments}
            onOpenInlineAgent={
              state.inlineAgentOpen
                ? () => actions.setInlineAgentOpen(false)
                : actions.openInlineAgent
            }
            inlineAgentOpen={state.inlineAgentOpen}
            pinToolActive={state.pinToolActive}
            onTogglePinTool={() => actions.setPinToolActive((v) => !v)}
            pins={state.pins}
            activePinId={state.activePinId}
            pinBusy={state.agentBusyState.busy}
            onAddPin={actions.handleAddPin}
            onSelectPin={actions.setActivePinId}
            onUpdatePinPrompt={actions.handleUpdatePinPrompt}
            onRemovePin={actions.handleRemovePin}
            onSubmitPins={actions.handleSubmitPins}
            onClearPins={actions.handleClearPins}
            onOpenSketchReconstruct={() => actions.openSketchReconstructModal()}
            onDropPinAtNode={actions.handleDropPinAtNode}
            aiPreviewNodeIds={state.aiPreviewState?.changedIds}
            sectionPreviews={state.sectionPreviews}
            agentWorkingState={state.agentWorkingState}
            onCancelAgent={actions.cancelAgent}
            exploration={state.exploration}
            onOpenDesignLint={() => actions.setLintOpen((v) => !v)}
          />
        </ErrorBoundary>
        <CanvasWelcomeOverlay
          visible={
            doc.nodes.length === 0 &&
            editor.tool === "select" &&
            !state.pendingProposal &&
            !state.welcomeDismissed &&
            !state.inlineAgentOpen
          }
          onCreateFrame={actions.createWelcomeFrame}
          onOpenAi={actions.startWelcomeChat}
          onImportFile={() => actions.showFileChooser()}
          onDismiss={() => actions.setWelcomeDismissed(true)}
        />
        <CanvasChatDraft
          watchSelection={state.selectionAnchor.watch}
          key={JSON.stringify([
            state.chatSessionKey,
            state.fileLifetimeInvalid,
          ])}
          scopeProjectId={state.currentScopeId}
          projectEpisodes={state.episodeArchive.pickerEpisodes}
          open={!devMode && state.inlineAgentOpen}
          focusTick={state.inlineAgentFocusTick}
          onClose={actions.closeInlineAgent}
          document={state.agentDocument}
          selection={editor.selection.length === 1 ? editor.selection[0] : null}
          selectionCount={editor.selection.length}
          viewportCenter={actions.viewportCenter()}
          status={state.agentStatus}
          pendingProposal={state.pendingProposal}
          applyingProposal={state.committingProposal}
          busy={state.agentBusyState.busy}
          progressText={state.agentBusyState.progressText}
          progressSource={state.agentBusyState.progressSource}
          thoughtSource={state.agentBusyState.thoughtSource}
          completion={state.agentBusyState.completion}
          engine={state.canvasEngine}
          error={state.agentBusyState.error}
          onOpenConfig={actions.openModelConfig}
          localCodex={state.localCodex}
          onLocalCodexChange={actions.setLocalCodex}
          onSendPrompt={actions.submitCanvasPrompt}
          onCancel={actions.cancelAgent}
          onApplyProposal={actions.applyPendingProposal}
          onDiscardProposal={actions.discardPendingProposal}
          transferDraft={actions.transferDraft}
          onOpenFullChat={actions.openFullChat}
        />
        <aside
          ref={refs.rightPanelRef}
          tabIndex={-1}
          onClick={keepInspectorFocus}
          id={state.rightPanelId}
          className={`right-panel ${devMode ? "is-dev-mode" : ""}`}
          hidden={!state.showRight}
        >
          <ErrorBoundary
            scope="panel"
            title="属性面板加载异常"
            resetKey={`${devMode ? "dev" : state.inspectorTab}:${doc.id}:${editor.selection.join(",")}`}
          >
            {devMode ? (
              <>
                <div className="inspector-tabs fp-dev-header-tabs">
                  <span className="fp-dev-mode-pill">
                    <Code2 size={12} />
                    开发检查 (Dev Mode)
                  </span>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label="退出开发模式"
                    title="退出开发模式"
                    data-tip="退出开发模式"
                    data-tip-kbd="⇧D"
                    data-tip-side="left"
                    onClick={() => actions.setDevMode(false)}
                  >
                    <X size={13} />
                  </button>
                </div>
                <Suspense
                  fallback={<div className="compact-empty">加载开发检查…</div>}
                >
                  <DevModePanel
                    previewBlocked={editor.hasExternalPreview}
                    document={editor.committed}
                    selectedIds={editor.selection}
                    onSelectNode={actions.focusNode}
                    onUpdateNode={actions.updateDeveloperMetadata}
                    onOpenFullCode={actions.openFullCode}
                    onExportReact={actions.exportSelectionProject}
                  />
                </Suspense>
              </>
            ) : (
              <>
                <div className="inspector-tabs">
                  <button
                    aria-pressed={state.inspectorTab === "design"}
                    onClick={() => actions.setInspectorTab("design")}
                  >
                    设计
                  </button>
                  <button
                    aria-pressed={state.inspectorTab === "prototype"}
                    onClick={() => actions.setInspectorTab("prototype")}
                  >
                    原型
                  </button>
                  {editor.selected.length > 1 && editor.tool !== "frame" ? (
                    <span className="selection-pill">
                      {editor.selection.length} 项
                    </span>
                  ) : !editor.selected.length || editor.tool === "frame" ? (
                    <button
                      type="button"
                      className={`inspector-ai-btn inspector-tabs-ai ${state.agentStatus?.configured && state.agentStatus.activeProfile ? "is-ready" : ""}`}
                      title="用 AI 对话生成设计稿"
                      aria-label="用 AI 对话生成新画板"
                      data-tip="AI 对话生成"
                      data-tip-kbd="⌘↵"
                      data-tip-desc={
                        state.agentStatus?.configured &&
                        state.agentStatus.activeProfile
                          ? "生成新的页面或组件"
                          : "打开对话并配置模型"
                      }
                      data-tip-side="left"
                      onClick={actions.openInlineAgent}
                    >
                      <Sparkles size={16} />
                    </button>
                  ) : null}
                </div>
                {state.inspectorTab === "prototype" ? (
                  <PrototypeInspector
                    editor={editor}
                    openVariables={() => actions.openDesignSystem("variables")}
                  />
                ) : editor.selected.length && editor.tool !== "frame" ? (
                  <Inspector
                    tabActive={tabActive && state.showRight}
                    canvasBackground={
                      state.uiTheme === "dark" ? "#1e1e1e" : "#f5f5f5"
                    }
                    editor={editor}
                    tool={editor.tool}
                    onExitScale={actions.exitScale}
                    onOpenBatchExport={() => actions.setBatchExportOpen(true)}
                    onOpenDesignLint={() => actions.setLintOpen(true)}
                    onOpenInlineAgent={actions.openInlineAgent}
                    agentConfigured={Boolean(
                      state.agentStatus?.configured &&
                      state.agentStatus.activeProfile,
                    )}
                    onApplyOperations={actions.applyChanges}
                  />
                ) : (
                  <div className="page-inspector">
                    <section>
                      <div className="section-title">页面背景</div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <ColorField
                            label="页面背景色"
                            disabled={editor.hasExternalPreview}
                            color={
                              doc.pageBackground ??
                              (state.uiTheme === "dark" ? "#1e1e1e" : "#f5f5f5")
                            }
                            alpha={doc.pageBackgroundOpacity ?? 1}
                            onChange={actions.setPageColor}
                          />
                        </div>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          disabled={editor.hasExternalPreview}
                          aria-label={
                            doc.pageBackgroundVisible === false
                              ? "显示页面背景"
                              : "隐藏页面背景"
                          }
                          data-tip={
                            doc.pageBackgroundVisible === false
                              ? "显示页面背景"
                              : "隐藏页面背景"
                          }
                          data-tip-side="left"
                          onClick={actions.togglePageColor}
                        >
                          {doc.pageBackgroundVisible === false ? (
                            <EyeOff size={13} />
                          ) : (
                            <Eye size={13} />
                          )}
                        </button>
                      </div>
                    </section>
                    {editor.tool === "frame" && (
                      <section>
                        <div className="section-title">画板预设</div>
                        {UNIFIED_FRAME_PRESET_GROUPS.map((group) => {
                          const GroupIcon = group.icon;
                          return (
                            <details
                              key={group.id}
                              className="preset-category"
                              open={group.defaultOpen}
                            >
                              <summary>
                                <GroupIcon size={12} />
                                <span>{group.label}</span>
                              </summary>
                              <div className="preset-list">
                                {group.items.map((item) => (
                                  <button
                                    key={item.label}
                                    type="button"
                                    className="preset-row-btn"
                                    disabled={editor.hasExternalPreview}
                                    onClick={() => actions.insertPreset(item)}
                                  >
                                    <span>{item.label}</span>
                                    <small>
                                      {item.w}×{item.h}
                                    </small>
                                  </button>
                                ))}
                              </div>
                            </details>
                          );
                        })}
                      </section>
                    )}
                    <section>
                      <div className="section-title">
                        本地变量
                        <button
                          className="icon-btn icon-btn-sm"
                          title="管理变量与样式"
                          aria-label="管理变量与样式"
                          data-tip="管理本地变量"
                          data-tip-desc="编辑颜色、尺寸、圆角与文字变量及多主题模式"
                          data-tip-side="left"
                          onClick={() => actions.openDesignSystem("variables")}
                        >
                          <Variable size={15} />
                        </button>
                      </div>
                      <button
                        className="wide local-system-button"
                        onClick={() => actions.openDesignSystem("variables")}
                      >
                        <Variable size={14} />
                        变量与样式
                        <span>
                          {
                            Object.keys(doc.designSystem?.variables ?? {})
                              .length
                          }
                        </span>
                      </button>
                    </section>
                    <ModeSelectors editor={editor} document />
                    <section
                      className={
                        !Object.keys(doc.designSystem?.styles ?? {}).length
                          ? "is-collapsed-section"
                          : undefined
                      }
                    >
                      <div className="section-title">
                        本地样式
                        <button
                          className="icon-btn icon-btn-sm"
                          title="管理样式"
                          aria-label="管理样式"
                          data-tip="新建或管理本地样式"
                          data-tip-desc="打开样式库以创建或编辑颜色、文本与效果样式"
                          data-tip-side="left"
                          onClick={() => actions.openDesignSystem("styles")}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      {(() => {
                        const allStyles = Object.values(
                          doc.designSystem?.styles ?? {},
                        );
                        const activeStyles = allStyles.filter(
                          (s) => !s.sourceArchived,
                        );
                        const archivedStyles = allStyles.filter(
                          (s) => s.sourceArchived,
                        );
                        const renderStyleRow = (
                          style: (typeof allStyles)[number],
                        ) => {
                          let swatchColor: string | undefined;
                          if (style.kind === "paint") {
                            const boundId = style.bindings.fill;
                            if (boundId && doc.designSystem) {
                              try {
                                swatchColor = String(
                                  resolveVariable(
                                    doc.designSystem,
                                    boundId,
                                    doc.designSystem.activeModes,
                                  ),
                                );
                              } catch {
                                swatchColor = style.properties.fill;
                              }
                            } else {
                              swatchColor = style.properties.fill;
                            }
                          }
                          return (
                            <button
                              className="local-style-row"
                              key={style.id}
                              title={style.description || style.name}
                              onClick={() =>
                                actions.openDesignSystem("styles", style.id)
                              }
                            >
                              {style.kind === "paint" && swatchColor ? (
                                <i
                                  className="local-style-swatch"
                                  style={{
                                    background: displayColor(
                                      swatchColor,
                                      doc.colorProfile,
                                    ),
                                  }}
                                />
                              ) : style.kind === "text" ? (
                                <TypeIcon size={12} />
                              ) : style.kind === "grid" ? (
                                <LayoutGrid size={12} />
                              ) : (
                                <EffectStyle size={12} />
                              )}
                              <span className="truncate">{style.name}</span>
                            </button>
                          );
                        };
                        return (
                          <>
                            {STYLE_GROUPS.map(({ kind, label }) => {
                              const list = activeStyles.filter(
                                (s) => s.kind === kind,
                              );
                              if (!list.length) return null;
                              return (
                                <div key={kind}>
                                  <div className="local-style-group-title">
                                    {label}
                                  </div>
                                  {list.map(renderStyleRow)}
                                </div>
                              );
                            })}
                            {archivedStyles.length > 0 && (
                              <details className="archived-styles-group">
                                <summary className="local-style-group-title archived-styles-summary">
                                  <span>已归档源样式</span>
                                  <span className="fp-count-pill">
                                    {archivedStyles.length}
                                  </span>
                                </summary>
                                {archivedStyles.map(renderStyleRow)}
                              </details>
                            )}
                          </>
                        );
                      })()}
                    </section>
                    {(() => {
                      const exportCount = doc.nodes.filter(
                        (n) =>
                          n.type === "slice" ||
                          (n.exportSettings?.length ?? 0) > 0,
                      ).length;
                      return (
                        <section
                          className={
                            exportCount === 0
                              ? "is-collapsed-section"
                              : undefined
                          }
                        >
                          <div className="section-title">
                            <span className="fp-section-heading">
                              导出
                              {exportCount > 0 && (
                                <span className="fp-count-pill">
                                  {exportCount}
                                </span>
                              )}
                            </span>
                            <button
                              className="icon-btn icon-btn-sm"
                              title="批量导出资源"
                              aria-label="批量导出资源"
                              data-tip="批量导出切片与资源"
                              data-tip-kbd="⇧⌘E"
                              data-tip-desc="导出文档内所有已配置导出预设的图层与切片"
                              data-tip-side="left"
                              onClick={() => actions.setBatchExportOpen(true)}
                            >
                              <FolderArchive size={13} />
                            </button>
                          </div>
                          {exportCount > 0 && (
                            <button
                              type="button"
                              className="wide local-system-button"
                              onClick={() => actions.setBatchExportOpen(true)}
                            >
                              <Package size={14} />
                              批量导出切图与切片
                              <span>{exportCount}</span>
                            </button>
                          )}
                        </section>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </ErrorBoundary>
        </aside>
        {state.designSystemTarget && (
          <ErrorBoundary
            scope="modal"
            title="变量与样式窗口加载异常"
            onReset={() => actions.setDesignSystemTarget(null)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载变量与样式…
                </div>
              }
            >
              <DesignSystemDialog
                editor={editor}
                key={
                  state.designSystemTarget.view +
                  ":" +
                  (state.designSystemTarget.styleId ?? "")
                }
                initialView={state.designSystemTarget.view}
                initialStyleId={state.designSystemTarget.styleId}
                close={() => actions.setDesignSystemTarget(null)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.filesOpen && (
          <ErrorBoundary
            scope="modal"
            title="本机文件浏览器加载异常"
            onReset={() => actions.setFilesOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载本机文件列表…
                </div>
              }
            >
              <FileBrowser
                externalImport={actions.openFromFiles}
                onOpenFileTab={options.onOpenFileTab}
                current={editor.committed}
                currentKey={state.currentFileKey}
                renameCurrent={actions.renameCurrent}
                close={() => actions.setFilesOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.promoteModalOpen && (
          <ErrorBoundary
            scope="modal"
            title="沉淀组件模块窗口异常"
            onReset={() => actions.setPromoteModalOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载组件沉淀窗口…
                </div>
              }
            >
              <PromoteModuleModal
                key={JSON.stringify([
                  state.currentFileKey,
                  doc.id,
                  state.activeProject?.id,
                ])}
                editor={editor}
                fileKey={state.currentFileKey}
                fileLifetimeInvalid={state.fileLifetimeInvalid}
                getFileLifetimeToken={actions.getLifetimeToken}
                onFileLifetimeInvalidated={actions.invalidateFileLifetime}
                activeProject={state.activeProject}
                preferredLibraryId={state.activeProject?.defaultLibraryId}
                onSuccess={actions.setStatusToast}
                close={() => actions.setPromoteModalOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {(state.externalFile || state.showImportReport) && (
          <ErrorBoundary
            scope="modal"
            title="设计文件导入窗口异常"
            onReset={actions.closeImportReport}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载设计导入工具…
                </div>
              }
            >
              <DesignImportDialog
                file={state.externalFile}
                targetProjectId={state.externalImportProjectId}
                existing={
                  state.showImportReport && !state.externalFile
                    ? editor.committed
                    : undefined
                }
                onImported={options.onOpenFileTab}
                close={actions.closeImportReport}
                locate={actions.revealIssue}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {tabActive && (
          <ToastHost
            anchorRef={refs.canvasStageRef}
            error={editor.error}
            onDismissError={actions.dismissError}
            shellNotice={options.shellNotice}
            shellNotices={options.shellNotices}
            onDismissShellNotice={options.onDismissShellNotice}
            status={state.statusNotice?.text}
            statusSeverity={state.statusNotice?.severity}
            onDismissStatus={() => actions.setStatusNotice(null)}
            notice={state.memoryNotice}
            onDismissNotice={() => actions.setMemoryNotice("")}
          />
        )}
        {commands.plugins.dialog && (
          <PluginDialog {...commands.plugins.dialog} />
        )}
        {state.menu && (
          <ContextMenu
            editor={editor}
            position={state.menu}
            close={() => actions.setMenu(null)}
            onEditWithAgent={
              !state.agentBusyState.busy && !state.pendingProposal
                ? actions.openInlineAgent
                : undefined
            }
            onPlugins={commands.openPlugins}
            onWrapSection={actions.wrapSelection}
            onSelectMatching={actions.selectMatching}
            onToggleDevStatus={actions.toggleDevStatus}
            onPromoteModule={() => actions.setPromoteModalOpen(true)}
            onOpenSketchReconstruct={actions.openSketchReconstructModal}
            onDropPinAtNode={actions.handleDropPinAtNode}
          />
        )}
        <SketchReconstructModal
          open={state.sketchReconstructOpen}
          libraries={Object.values(editor.committed.libraries ?? {})}
          activeLibraryId={
            state.activeProject?.defaultLibraryId ??
            Object.keys(editor.committed.libraries ?? {})[0] ??
            null
          }
          supportsVision={Boolean(
            state.agentStatus?.activeProfile?.capabilities.supportsVision,
          )}
          initialAttachment={state.sketchReconstructInitialAttachment}
          busy={state.agentBusyState.busy}
          onOpenModelConfig={actions.openModelConfig}
          onClose={actions.closeSketchReconstruction}
          onSubmit={actions.handleSubmitSketchReconstruct}
        />
        <BatchExportModal
          open={state.batchExportOpen}
          document={editor.committed}
          onClose={() => actions.setBatchExportOpen(false)}
        />
        {state.lintOpen && (
          <ErrorBoundary
            scope="modal"
            title="设计规范校验面板异常"
            onReset={() => actions.setLintOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载规范校验…
                </div>
              }
            >
              <DesignLintPanel
                open={state.lintOpen}
                document={editor.committed}
                selectedIds={editor.selection}
                onClose={() => actions.setLintOpen(false)}
                onFocusNode={actions.focusNode}
                onApplyOperations={actions.applyChanges}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        <CommentsPanel
          open={state.commentsOpen}
          comments={doc.comments ?? []}
          activeCommentId={state.activeCommentId}
          onSelectComment={actions.selectComment}
          onUpdateComments={actions.updateComments}
          onClose={() => actions.setCommentsOpen(false)}
        />
        {state.modelConfigOpen && (
          <ErrorBoundary
            scope="modal"
            title="模型配置窗口异常"
            onReset={() => actions.setModelConfigOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载模型配置…
                </div>
              }
            >
              <ModelConfigModal
                open={state.modelConfigOpen}
                initialTab={state.modelConfigInitialTab}
                onClose={actions.closeModelConfig}
                status={state.agentStatus}
                onStatusChange={actions.setAgentStatus}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.integrationsMounted && (
          <ErrorBoundary
            scope="modal"
            title="外部工具集成窗口异常"
            onReset={actions.resetIntegrations}
          >
            <Suspense
              fallback={
                state.integrationsOpen ? (
                  <div role="status" className="panel-loading-pill">
                    加载外部工具集成…
                  </div>
                ) : null
              }
            >
              <IntegrationsModal
                open={state.integrationsOpen}
                onClose={() => actions.setIntegrationsOpen(false)}
                document={state.agentDocument}
                selection={
                  editor.selection.length === 1 ? editor.selection[0] : null
                }
                scopeProjectId={state.currentScopeId}
                fileKey={state.currentFileKey}
                tabs={options.workspaceTabs}
                activeTabId={options.activeWorkspaceTabId}
                onPendingProposalChange={actions.handleExternalPendingProposal}
                onAutoApplyTransaction={actions.handleAutoApplyTransaction}
                onSessionActiveChange={actions.setMcpSessionActive}
                onBridgeSnapshotChange={actions.setBridgeSnapshot}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.inboxOpen && (
          <ErrorBoundary
            scope="modal"
            title="外部任务收件箱异常"
            onReset={() => actions.setInboxOpen(false)}
          >
            <Suspense fallback={null}>
              <AgentInboxPopover
                open={state.inboxOpen}
                onClose={() => actions.setInboxOpen(false)}
                connected={Boolean(state.bridgeSnapshot?.connected)}
                tasks={state.bridgeSnapshot?.tasks ?? []}
                onOpenIntegrations={actions.openIntegrations}
                onPreviewTaskProposal={actions.previewTaskProposal}
                onCompleteTask={actions.handleCompleteInboxTask}
                onRejectTask={actions.handleRejectInboxTask}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {editor.palette && (
          <CommandPalette
            key={commands.chooseFlow ? "flows" : "commands"}
            editor={editor}
            close={commands.closePalette}
            commands={commands.items}
            initialSection={commands.initialSection}
            flowPicker={commands.chooseFlow}
            onRun={commands.run}
          />
        )}
        {editor.help && <ShortcutHelp close={actions.hideHelp} />}
        {state.comparison.opened && tabActive && !devMode && (
          <ErrorBoundary
            scope="modal"
            title="改版对照窗口异常"
            onReset={state.comparison.close}
          >
            <Suspense fallback={null}>
              <FlowComparisonDialog
                key={state.comparison.flow?.id}
                comparison={state.comparison}
                doc={editor.committed}
                locate={actions.locateFlowIssue}
                check={actions.checkPrototype}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.preview.open && (
          <ErrorBoundary
            scope="modal"
            title="原型预览窗口异常"
            onReset={() => actions.setPreview({ open: false })}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载原型预览…
                </div>
              }
            >
              <PreviewDialog
                flowControl={
                  state.comparison.control && {
                    ...state.comparison.control,
                    startCheck: state.preview.check,
                  }
                }
                document={editor.committed}
                selection={
                  state.preview.startFrameId
                    ? [state.preview.startFrameId]
                    : editor.selection
                }
                close={() => actions.setPreview({ open: false })}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.codeOpen && (
          <ErrorBoundary
            scope="modal"
            title="代码预览窗口异常"
            onReset={() => actions.setCodeOpen(false)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载代码预览…
                </div>
              }
            >
              <CodePreviewModal
                doc={editor.committed}
                selection={editor.selection}
                close={() => actions.setCodeOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {state.writeback && tabActive && (
          <Suspense fallback={null}>
            <ProjectWritebackDialog
              review={state.writeback.review}
              impact={
                state.comparison.flow
                  ? compareProtectedFlow(
                      state.writeback.review.next,
                      state.comparison.flow,
                    )
                  : undefined
              }
              close={() => actions.setWriteback(null)}
              apply={actions.applyWriteback}
            />
          </Suspense>
        )}
        {state.projectUpdate && (
          <ErrorBoundary
            scope="modal"
            title="工程更新窗口异常"
            onReset={() => actions.setProjectUpdate(null)}
          >
            <Suspense
              fallback={
                <div role="status" className="panel-loading-pill">
                  加载工程更新视图…
                </div>
              }
            >
              <ProjectUpdateModal
                doc={editor.committed}
                zipBytes={state.projectUpdate.zipBytes}
                preview={state.projectUpdate.preview}
                close={() => actions.setProjectUpdate(null)}
                onError={actions.reportError}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        <StyleSlidersPopover
          open={state.styleSlidersOpen}
          triggerRef={refs.styleSlidersBtnRef}
          values={state.styleSliderValues}
          preferredSide="bottom"
          disabled={editor.hasExternalPreview}
          targetLabel={state.styleTargetLabel}
          onPreview={actions.previewStyleSliders}
          onCancelPreview={actions.cancelStyleSliderPreview}
          onCommit={actions.commitStyleSliders}
          onReset={actions.resetStyleSliders}
          onClose={actions.closeStyleSliders}
        />
        <TooltipHost />
        {state.replacement && (
          <ReplaceDesignDialog
            request={state.replacement}
            close={() => actions.setReplacement(null)}
            replace={actions.replaceCurrentDesign}
          />
        )}
        <input
          ref={refs.file}
          data-testid="design-file-input"
          type="file"
          accept={acceptedDesignFiles}
          hidden
          onClick={actions.activateFileInput}
          onChange={actions.openDesignSelection}
        />
      </div>
    </FileColorContext.Provider>
  );
  return (
    <PopoverSurfaceContext.Provider value={tabActive}>
      <PopoverDocumentSessionContext.Provider value={editor.documentSession}>
        <PopoverOwnerContext.Provider value={refs.appRef}>
          <PanelIntentContext.Provider value={commands.pending}>
            {shell}
          </PanelIntentContext.Provider>
        </PopoverOwnerContext.Provider>
      </PopoverDocumentSessionContext.Provider>
    </PopoverSurfaceContext.Provider>
  );
}
