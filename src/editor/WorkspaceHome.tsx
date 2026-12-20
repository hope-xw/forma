import { openPicker, takeFile } from "./react-events";
import {
  type ProjectFormProps,
  useProjectForm,
  type FileTileProps,
  useFileTile,
  useWorkspaceHome,
  type WorkspaceHomeProps,
} from "./useWorkspaceHome";
import { FormaLogo } from "./FormaLogo";
import {
  AppWindow,
  ArrowUpRight,
  Clock3,
  Files,
  Folder,
  FolderOpen,
  Grid2X2,
  Layers2,
  List,
  Menu,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  SquareDashed,
  Sun,
  Trash2,
  Upload,
  X,
} from "./icons";
import { projectScopeId } from "../agent/project-memory";
import { acceptedDesignFiles } from "../application/design-files";

import {
  FilePreview,
  LibraryOptions,
  WorkspaceImportDialog,
} from "./FileBrowser";
import { TooltipHost } from "./TooltipHost";
import { FileTrash } from "./FileTrash";
import { WELCOME_FRAME_PRESETS } from "./ux-copy";
import "./workspace-home.css";
export { type WorkspaceHomeProps } from "./useWorkspaceHome";

const examples = [
  { title: "iOS 与 iPadOS 设计系统", params: { example: "forma-mobile" } },
  { title: "SaaS 工作台样例", params: { example: "aura-showcase" } },
  {
    title: "移动设计研究室",
    params: {
      example: "mobile-studio",
      edition: "atlas",
      page: "atlas",
      node: "atlas-tablet-root",
    },
  },
] as const;

const views = [
  { id: "recent", label: "最近打开", icon: Clock3 },
  { id: "all", label: "全部文件", icon: Files },
  { id: "unassigned", label: "未归类草稿", icon: FolderOpen },
] as const;
const { mobile, desktop } = WELCOME_FRAME_PRESETS;
const starts = [
  {
    preset: "mobile",
    label: "新建移动端设计",
    detail: `${mobile.label} · ${mobile.w} × ${mobile.h}`,
    icon: Smartphone,
  },
  {
    preset: "desktop",
    label: "新建桌面端设计",
    detail: `Web · ${desktop.w} × ${desktop.h}`,
    icon: Monitor,
  },
  {
    preset: "ai",
    label: "用 Forma AI 起稿",
    detail: "自然语言生成可编辑画板",
    icon: Sparkles,
  },
  {
    preset: "blank",
    label: "空白画布",
    detail: "从零开始自由绘制",
    icon: SquareDashed,
  },
] as const;

function ProjectForm(props: ProjectFormProps) {
  const {
    handleProjectKey,
    project,
    libraries,
    cancel,
    name,
    setName,
    library,
    setLibrary,
    submit,
  } = useProjectForm(props);

  return (
    <form
      className="wh-project-form"
      aria-label={project ? "重命名项目" : "创建项目"}
      onSubmit={submit}
      onKeyDown={handleProjectKey}
    >
      <input
        aria-label="项目名称"
        placeholder="项目名称"
        autoFocus
        required
        maxLength={120}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {!project && (
        <select
          aria-label="默认组件库"
          value={library}
          onChange={(event) => setLibrary(event.target.value)}
        >
          <LibraryOptions libraries={libraries} />
        </select>
      )}
      <div className="wh-inline">
        <button className="wh-secondary" type="submit" disabled={!name.trim()}>
          {project ? "保存" : "创建项目"}
        </button>
        <button type="button" onClick={cancel}>
          取消
        </button>
      </div>
    </form>
  );
}

function FileTile(props: FileTileProps) {
  const { file, project, isOpen, href, openTile } = useFileTile(props);

  return (
    <a
      className="wh-file"
      href={href}
      aria-label={`打开 ${file.name}`}
      aria-description={isOpen ? "已打开" : undefined}
      onClick={openTile}
    >
      <span className="wh-cover">
        <FilePreview file={file} />
      </span>
      <span className="wh-file-info">
        <strong>{file.name}</strong>
        <small>
          {project ?? "未归类草稿"} · {file.pages} 页
          {isOpen && (
            <>
              {" "}
              <span className="wh-pill">已打开</span>
            </>
          )}
        </small>
      </span>
      {file.updatedAt > 0 && (
        <time dateTime={new Date(file.updatedAt).toISOString()}>
          {new Date(file.updatedAt).toLocaleDateString("zh-CN", {
            month: "short",
            day: "numeric",
          })}
        </time>
      )}
    </a>
  );
}

export function WorkspaceHome(props: WorkspaceHomeProps) {
  const { currentView, actions, state, refs } = useWorkspaceHome(props, views);
  const title =
    state.activeProject?.name ??
    views.find((item) => item.id === currentView)?.label;

  return (
    <>
      <div
        className="workspace-home"
        data-theme={state.theme}
        onDragEnter={actions.enterWorkspace}
        onDragOver={actions.dragOverWorkspace}
        onDragLeave={actions.leaveWorkspace}
        onDrop={actions.dropFile}
      >
        <aside className="wh-sidebar" aria-label="工作台导航">
          <div className="wh-brand-row">
            <FormaLogo placement="home" theme={state.theme} />
            <button
              className="wh-version"
              aria-label="版本日志"
              data-tip="版本日志"
              data-tip-side="bottom"
              disabled={!actions.onOpenReleaseNotes}
              onClick={actions.onOpenReleaseNotes}
            >
              v{state.appVersion}
            </button>
            <button
              className="icon-btn wh-theme"
              aria-label={state.themeLabel}
              data-tip={state.themeLabel}
              data-tip-side="bottom"
              onClick={() =>
                actions.setTheme(state.theme === "dark" ? "light" : "dark")
              }
            >
              {state.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              ref={refs.menuButton}
              className="icon-btn wh-menu"
              aria-label="工作台导航"
              aria-expanded={state.expanded}
              aria-controls="wh-navigation"
              data-tip="工作台导航"
              data-tip-side="bottom"
              onClick={() => actions.setExpanded(!state.expanded)}
            >
              {state.expanded ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
          <div
            className="wh-navigation"
            id="wh-navigation"
            data-expanded={state.expanded}
            onKeyDown={actions.handleProjectKeys}
          >
            <nav className="wh-nav" aria-label="工作台视图">
              {views.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  aria-label={label}
                  aria-current={currentView === id ? "page" : undefined}
                  onClick={() => actions.selectView(id)}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  {id !== "recent" && (
                    <small className="wh-count">
                      {id === "all"
                        ? state.catalog.files.length
                        : (state.counts.get(id) ?? 0)}
                    </small>
                  )}
                </button>
              ))}
              <button type="button" onClick={() => actions.setTrash(true)}>
                <Trash2 size={17} />
                <span>最近删除</span>
              </button>
            </nav>
            <nav className="wh-projects" aria-label="项目空间">
              <div className="wh-project-heading">
                <h2>项目空间</h2>
                <button
                  ref={refs.newProjectButton}
                  aria-label="新建项目"
                  aria-expanded={state.edit === "new"}
                  onClick={() =>
                    actions.setEdit(state.edit === "new" ? null : "new")
                  }
                >
                  <Plus size={13} />
                  新建项目
                </button>
              </div>
              {state.edit === "new" && (
                <ProjectForm
                  libraries={state.catalog.libraries}
                  run={actions.run}
                  onSave={actions.projectSaved}
                  cancel={actions.cancelNewProject}
                />
              )}
              {state.catalog.projects.map((project) => (
                <button
                  key={project.id}
                  className="wh-project"
                  aria-label={project.name}
                  aria-current={currentView === project.id ? "page" : undefined}
                  onClick={() => actions.selectView(project.id)}
                >
                  <Folder size={16} />
                  <span className="wh-project-name">
                    {project.name}
                    {project.defaultLibraryId && (
                      <small>
                        {state.catalog.libraries.find(
                          (lib) => lib.id === project.defaultLibraryId,
                        )?.name ?? "默认组件库"}
                      </small>
                    )}
                  </span>
                  <small className="wh-count">
                    {state.counts.get(project.id) ?? 0}
                  </small>
                </button>
              ))}
            </nav>
            <div className="wh-utilities">
              <button
                disabled={!actions.onOpenModelConfig}
                onClick={actions.onOpenModelConfig}
              >
                <SlidersHorizontal size={16} />
                <span>AI 模型配置</span>
                <small
                  className={state.agentConnectedLabel ? "wh-connected" : ""}
                >
                  {state.agentConnectedLabel || "未连接"}
                </small>
              </button>
              <button
                disabled={!actions.onOpenIntegrations}
                onClick={actions.onOpenIntegrations}
              >
                <Layers2 size={16} />
                外部工具集成 (MCP)
              </button>
              <div className="wh-samples">
                {examples.map(({ title, params }) => (
                  <a
                    key={params.example}
                    href={`?${new URLSearchParams(params)}`}
                    onClick={actions.selectExample({ ...params, title })}
                  >
                    {title} <ArrowUpRight size={14} />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </aside>
        <main className="wh-main" aria-label="Forma 工作台">
          <div className="wh-content">
            <header className="wh-header">
              <div className="wh-context">
                <div className="wh-inline">
                  <h1>{title}</h1>
                  {state.activeProject && (
                    <button
                      ref={refs.renameButton}
                      className="icon-btn"
                      aria-label="重命名项目"
                      data-tip="重命名项目"
                      data-tip-side="bottom"
                      onClick={() => actions.setEdit("rename")}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
                {state.activeProject && (
                  <small>将自动归入「{state.activeProject.name}」</small>
                )}
              </div>
              <div className="wh-actions">
                <button
                  className="primary wh-primary-cta"
                  aria-label="新建设计"
                  disabled={state.busy}
                  onClick={() => actions.start("blank")}
                >
                  <Plus size={16} />
                  新建设计
                </button>
                <button
                  className="wh-secondary"
                  disabled={state.busy}
                  onClick={openPicker(refs.input)}
                >
                  <Upload size={16} />
                  导入设计文件
                </button>
              </div>
            </header>
            {state.activeProject && (
              <div className="wh-project-settings" key={state.activeProject.id}>
                {state.edit === "rename" && (
                  <ProjectForm
                    project={state.activeProject}
                    libraries={state.catalog.libraries}
                    run={actions.run}
                    onSave={actions.finishRename}
                    cancel={() => actions.finishRename()}
                  />
                )}
                <label>
                  默认组件库
                  <select
                    aria-label="项目默认组件库"
                    value={state.activeProject.defaultLibraryId ?? ""}
                    disabled={state.busy}
                    onChange={actions.setDefaultLibrary}
                  >
                    <LibraryOptions
                      libraries={state.catalog.libraries}
                      value={state.activeProject.defaultLibraryId}
                    />
                  </select>
                </label>
                <small className="wh-pill">
                  {state.catalog.episodes[
                    projectScopeId(state.activeProject.id)
                  ] ?? 0}{" "}
                  条历史需求档案
                </small>
                <button
                  className="icon-btn"
                  aria-label="删除项目"
                  data-tip="删除项目"
                  data-tip-desc="保留设计文件，移除项目历史档案"
                  data-tip-side="bottom"
                  onClick={() => actions.setEdit("delete")}
                >
                  <Trash2 size={15} />
                </button>
                {state.edit === "delete" && (
                  <div
                    className="wh-confirm"
                    role="group"
                    aria-label="确认删除项目"
                  >
                    <span>
                      删除「{state.activeProject.name}
                      」及其历史需求档案？设计文件将移至未归类草稿。
                    </span>
                    <button
                      disabled={state.busy}
                      className="wh-danger"
                      onClick={actions.deleteActiveProject}
                    >
                      确认删除
                    </button>
                    <button onClick={() => actions.setEdit(null)}>取消</button>
                  </div>
                )}
              </div>
            )}
            {state.displayIssue && (
              <p className="wh-issue" role="alert">
                {state.displayIssue}
              </p>
            )}
            {(currentView === "recent" ||
              currentView === "all" ||
              !state.scopeFiles.length) && (
              <section className="wh-quickstart" aria-label="快速开始">
                {starts.map(({ preset, label, detail, icon: Icon }) => (
                  <button
                    key={preset}
                    data-preset={preset}
                    aria-label={label}
                    disabled={state.busy}
                    onClick={() => actions.start(preset)}
                  >
                    <span className="wh-art" aria-hidden="true">
                      <Icon size={32} strokeWidth={1.5} />
                      <ArrowUpRight className="wh-start-arrow" size={15} />
                    </span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </button>
                ))}
              </section>
            )}
            <section className="wh-gallery" aria-label="设计文件">
              <div className="wh-toolbar">
                <h2>
                  设计文件 <span>{state.filtered.length}</span>
                </h2>
                <label className="wh-search">
                  <Search size={15} />
                  <input
                    type="search"
                    aria-label="搜索设计文件"
                    placeholder="搜索设计文件…"
                    value={state.query}
                    onChange={(event) => actions.setQuery(event.target.value)}
                  />
                </label>
                <select
                  aria-label="文件排序"
                  value={
                    state.sort === "opened" && currentView !== "recent"
                      ? "updated"
                      : state.sort
                  }
                  onChange={(event) =>
                    actions.setSort(event.target.value as typeof state.sort)
                  }
                >
                  {currentView === "recent" && (
                    <option value="opened">最近打开</option>
                  )}
                  <option value="updated">最近更新</option>
                  <option value="name">名称</option>
                </select>
                <div className="wh-layout" role="group" aria-label="文件视图">
                  {(
                    [
                      { id: "grid", label: "网格视图", icon: Grid2X2 },
                      { id: "list", label: "列表视图", icon: List },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      className="icon-btn"
                      aria-label={label}
                      data-tip={label}
                      data-tip-side="bottom"
                      aria-pressed={state.layout === id}
                      onClick={() => actions.setLayout(id)}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              </div>
              {state.filtered.length ? (
                <div className={`wh-files wh-${state.layout}`}>
                  {state.filtered.map((file) => (
                    <FileTile
                      key={file.key}
                      file={file}
                      project={state.projectNames.get(
                        actions.projectForFile(file.key),
                      )}
                      isOpen={state.openFileKeys?.has(file.key)}
                      onOpenFileTab={actions.onOpenFileTab}
                    />
                  ))}
                </div>
              ) : (
                <div className="wh-empty" role="status">
                  {state.search ? (
                    <Search size={24} />
                  ) : (
                    <AppWindow size={30} strokeWidth={1.25} />
                  )}
                  <strong>
                    {state.search
                      ? "未找到匹配的设计文件"
                      : state.activeProject
                        ? "这个项目还没有设计文件"
                        : currentView === "unassigned"
                          ? "暂无未归类草稿"
                          : state.desktop
                            ? "本机工作空间暂无已保存的设计文件"
                            : "当前浏览器暂无已保存的设计文件"}
                  </strong>
                  {state.search ? (
                    <button onClick={() => actions.setQuery("")}>
                      清空搜索
                    </button>
                  ) : (
                    <span>拖入 Forma、Figma 或 Sketch 文件即可开始。</span>
                  )}
                </div>
              )}
            </section>
          </div>
        </main>
        <input
          type="file"
          ref={refs.input}
          hidden
          aria-label="选择设计文件"
          accept={acceptedDesignFiles}
          onChange={takeFile(actions.openFile)}
        />
        {state.dragging && (
          <div className="wh-drop" role="status">
            <Upload size={28} />
            松开以导入设计文件
          </div>
        )}
        <TooltipHost />
      </div>
      {state.trash && (
        <FileTrash
          close={() => actions.setTrash(false)}
          refresh={state.catalog.refresh}
        />
      )}
      {state.externalImport && (
        <WorkspaceImportDialog
          file={state.externalImport.file}
          targetProjectId={state.externalImport.projectId}
          onImported={
            actions.onOpenFileTab &&
            ((target) => {
              actions.setExternalImport(null);
              actions.onOpenFileTab?.(target);
            })
          }
          close={() => actions.setExternalImport(null)}
        />
      )}
    </>
  );
}
