import { onBackdrop, openPicker, selectInput } from "./react-events";
import {
  type FilePreviewProps,
  useFilePreview,
  type FileThumbnailProps,
  useFileThumbnail,
  type ProjectSidebarProps,
  useProjectSidebar,
  type FileBrowserProps,
  useFileBrowser,
  type LibraryChoice,
} from "./useFileBrowser";

import { lazy, Suspense } from "react";
import { projectScopeId, type ProjectSpace } from "../domain/project-memory";

import {
  Plus,
  File,
  FilePlus2,
  FolderPlus,
  Copy,
  Download,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from "./icons";
import type { FileSummary, OpenFileTab } from "../application/ports/files";

import { DeleteConfirmation, FileTrash } from "./FileTrash";
import { findInstalledLibrary as ownLibrary } from "../domain/library-lookup";

import { acceptedDesignFiles } from "../application/design-files";

export { ownLibrary };

export type { OpenFileTab } from "../application/ports/files";
const DesignImportDialog = lazy(() =>
  import("./DesignImportDialog").then(({ DesignImportDialog }) => ({
    default: DesignImportDialog,
  })),
);

export function WorkspaceImportDialog(props: {
  file: File;
  targetProjectId: string | null;
  close(): void;
  onImported?: OpenFileTab;
}) {
  return (
    <Suspense
      fallback={
        <div className="forma-boot-loading" role="status">
          正在打开导入预览…
        </div>
      }
    >
      <DesignImportDialog {...props} />
    </Suspense>
  );
}
export { isPlainClick } from "./useFileBrowser";

export { sessionGroupingNotice } from "./useFileBrowser";

export function FilePreview(props: FilePreviewProps) {
  const { holder, src } = useFilePreview(props);

  return (
    <span
      ref={holder}
      className="file-preview"
      aria-hidden="true"
      style={{
        display: "grid",
        placeItems: "center",
        width: "100%",
        height: "100%",
        minHeight: 0,
      }}
    >
      {src ? <img alt="" src={src} /> : <File size={26} strokeWidth={1.4} />}
    </span>
  );
}

function FileThumbnail(props: FileThumbnailProps) {
  const { file, current, openPreview } = useFileThumbnail(props);

  return (
    <button
      className="file-card-thumb"
      aria-label={`打开 ${file.name}`}
      data-tip="打开设计文件"
      data-tip-side="top"
      onClick={openPreview}
    >
      <FilePreview file={file} current={current} />
    </button>
  );
}

export function LibraryOptions({
  libraries,
  value,
}: {
  libraries: LibraryChoice[];
  value?: string;
}) {
  return (
    <>
      <option value="">无默认组件库</option>
      {value && !libraries.some((lib) => lib.id === value) && (
        <option value={value}>{value}（本机未载入）</option>
      )}
      {libraries.map((lib) => (
        <option key={lib.id} value={lib.id}>
          {lib.name}
        </option>
      ))}
    </>
  );
}

function ProjectSidebar(props: ProjectSidebarProps) {
  const {
    askDeleteProject,
    handleProjectEscape,
    openTrash,
    projects,
    filter,
    selectFilter,
    fileCounts,
    total,
    episodeCounts,
    libraries,
    editing,
    deleting,
    setDeleting,
    sidebar,
    name,
    setName,
    libraryId,
    setLibraryId,
    finishEdit,
    edit,
    saveProject,
    removeProject,
  } = useProjectSidebar(props);

  function form(project?: ProjectSpace) {
    return (
      <form
        className="project-create-form"
        data-escape-local
        onKeyDown={handleProjectEscape}
        onSubmit={(event) => saveProject(project, event)}
      >
        <label>
          项目名称
          <input
            aria-label="项目名称"
            autoFocus
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {!project && (
          <label>
            默认组件库
            <select
              aria-label="默认组件库"
              value={libraryId}
              onChange={(event) => setLibraryId(event.target.value)}
            >
              <LibraryOptions libraries={libraries} />
            </select>
          </label>
        )}
        <div className="project-form-actions">
          <button
            type="submit"
            className="project-submit"
            disabled={!name.trim()}
          >
            {project ? "保存" : "创建"}
          </button>
          <button type="button" onClick={() => finishEdit()}>
            取消
          </button>
        </div>
      </form>
    );
  }
  function filterButton(
    id: string,
    label: string,
    count: number,
    episodes?: number,
  ) {
    return (
      <button
        type="button"
        className={`project-nav-item${filter === id ? " active" : ""}`}
        aria-label={label}
        aria-description={`${count} 份设计稿${episodes !== undefined ? `，${episodes} 条记忆` : ""}`}
        aria-pressed={filter === id}
        onClick={() => selectFilter(id)}
      >
        <span className="project-name">{label}</span>
        <span className="project-count" aria-label={`${count} 份设计稿`}>
          {count}
        </span>
        {episodes !== undefined && (
          <small className="project-memory-count">{episodes} 条记忆</small>
        )}
      </button>
    );
  }

  return (
    <nav ref={sidebar} className="project-sidebar" aria-label="项目空间">
      {filterButton("all", "全部文件", total)}
      {filterButton("drafts", "未归类草稿", fileCounts.get("drafts") ?? 0)}
      <button className="project-nav-item" type="button" onClick={openTrash}>
        <span className="project-name">最近删除</span>
      </button>
      <div className="project-sidebar-heading">项目空间</div>
      {projects.map((project) => (
        <div className="project-item" key={project.id}>
          <div className="project-nav-row">
            {filterButton(
              project.id,
              project.name,
              fileCounts.get(project.id) ?? 0,
              episodeCounts[projectScopeId(project.id)] ?? 0,
            )}
            <button
              className="icon-btn icon-btn-sm"
              aria-label={`重命名项目 ${project.name}`}
              data-tip="重命名项目"
              data-tip-side="bottom"
              onClick={(event) => edit(event, project)}
            >
              <Pencil size={12} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              aria-label={`删除项目 ${project.name}`}
              data-tip="删除项目"
              data-tip-desc="保留设计稿，移除项目历史档案"
              data-tip-side="bottom"
              onClick={() => askDeleteProject(project.id)}
            >
              <Trash2 size={12} />
            </button>
          </div>
          {editing === project.id && form(project)}
          {deleting === project.id && (
            <div className="project-create-form">
              <span>
                删除「{project.name}
                」及其历史需求档案？设计稿将保留在未归类草稿中。
              </span>
              <div className="project-form-actions">
                <button type="button" onClick={() => removeProject(project)}>
                  确认删除
                </button>
                <button onClick={() => setDeleting(null)}>取消</button>
              </div>
            </div>
          )}
        </div>
      ))}
      {editing === "new" ? (
        form()
      ) : (
        <button className="project-add" onClick={(event) => edit(event)}>
          <FolderPlus size={14} />
          新建项目空间
        </button>
      )}
    </nav>
  );
}

export function FileBrowser(props: FileBrowserProps) {
  const { view, actions, state, refs } = useFileBrowser(props);
  const { selectedProject } = state;

  function projectSelect(f: FileSummary) {
    return (
      <select
        className="file-project-select"
        aria-label={`设置 ${f.name} 所属项目`}
        value={actions.assignedProjectId(f.key) ?? ""}
        onChange={(event) => actions.moveFileToProject(f, event)}
      >
        <option value="">未归类草稿</option>
        {state.projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    );
  }
  const fileActions = (f: FileSummary) => (
    <>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={`重命名 ${f.name}`}
        data-tip="重命名文件"
        data-tip-side="top"
        onClick={() => actions.setRenaming(f)}
      >
        <Pencil size={12} />
      </button>
      <button
        className="icon-btn icon-btn-sm"
        aria-label={`复制 ${f.name}`}
        data-tip="创建独立副本"
        data-tip-side="top"
        onClick={() => void actions.duplicateFile(f)}
      >
        <Copy size={12} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={`下载 ${f.name}`}
        data-tip="下载设计源文件"
        data-tip-side="top"
        onClick={() => actions.downloadFile(f)}
      >
        <Download size={12} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={`删除 ${f.name}`}
        data-tip="移至最近删除"
        data-tip-side="top"
        onClick={() =>
          actions.setRemoval({
            file: f,
            project: state.projects.find(
              (p) => p.id === actions.assignedProjectId(f.key),
            ),
          })
        }
      >
        <Trash2 size={12} />
      </button>
    </>
  );
  const renameInput = (f: FileSummary) => (
    <input
      autoFocus
      aria-label="重命名文件"
      data-escape-local
      defaultValue={f.name}
      maxLength={120}
      onFocus={selectInput}
      onBlur={(ev) => void actions.commitRename(f, ev.target.value)}
      onKeyDown={(ev) => actions.handleRenameKeys(f, ev)}
    />
  );

  if (state.tabImport && actions.openTab)
    return (
      <WorkspaceImportDialog
        file={state.tabImport.file}
        targetProjectId={state.tabImport.projectId}
        close={actions.close}
        onImported={actions.openTab}
      />
    );
  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(actions.close)}>
      <div
        className="file-browser file-browser-wide"
        role="dialog"
        aria-modal="true"
        aria-label="本机文件"
        tabIndex={-1}
        ref={refs.ref}
      >
        <div className="panel-heading">
          <strong>本机文件与项目空间</strong>
          <button
            className="icon-btn icon-btn-sm"
            aria-label="关闭本机文件"
            data-tip="关闭本机文件"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={actions.close}
          >
            <X size={16} />
          </button>
        </div>
        <div className="file-browser-shell">
          <ProjectSidebar
            openTrash={() => actions.setTrash(true)}
            projects={state.projects}
            filter={state.activeFilter}
            selectFilter={actions.setFilter}
            fileCounts={state.fileCounts}
            total={state.files.length}
            episodeCounts={state.episodeCounts}
            libraries={state.libraries}
            ensureDefaultLibrary={actions.ensureDefaultLibrary}
            run={actions.run}
            notify={actions.setNotice}
          />
          <div className="file-browser-content">
            {selectedProject && (
              <div className="project-banner">
                <div className="project-banner-title">
                  <strong>{selectedProject.name}</strong>
                  <small className="project-memory-count">
                    {state.episodeCounts[projectScopeId(selectedProject.id)] ??
                      0}{" "}
                    条历史需求档案
                  </small>
                </div>
                <div className="project-banner-actions">
                  <label>
                    默认组件库
                    <select
                      aria-label="项目默认组件库"
                      value={selectedProject.defaultLibraryId ?? ""}
                      onChange={actions.setDefaultLibrary}
                    >
                      <LibraryOptions
                        libraries={state.libraries}
                        value={selectedProject.defaultLibraryId}
                      />
                    </select>
                  </label>
                  <button
                    onClick={() => actions.createFile(selectedProject.id)}
                  >
                    <FilePlus2 size={14} />
                    在此项目中新建
                  </button>
                </div>
              </div>
            )}
            <div className="file-browser-toolbar">
              <label className="search">
                <Search size={14} />
                <input
                  ref={refs.searchRef}
                  aria-label="搜索文件"
                  placeholder="搜索本机设计文件…"
                  value={state.query}
                  onChange={(ev) => actions.search(ev.target.value)}
                />
                {state.query && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label="清空搜索"
                    data-tip="清空搜索"
                    data-tip-side="bottom"
                    onClick={() => actions.search("")}
                  >
                    <X size={12} />
                  </button>
                )}
              </label>
              <button
                className="icon-btn icon-btn-sm"
                aria-label="网格视图"
                data-tip="网格视图"
                data-tip-side="bottom"
                aria-pressed={view === "grid"}
                onClick={() => actions.setView("grid")}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                className="icon-btn icon-btn-sm"
                aria-label="列表视图"
                data-tip="列表视图"
                data-tip-side="bottom"
                aria-pressed={view === "list"}
                onClick={() => actions.setView("list")}
              >
                <List size={14} />
              </button>
              <span className="toolbar-sep" aria-hidden="true" />
              <button
                title="导入为独立文件"
                aria-label="导入为独立文件"
                data-tip="导入为独立文件"
                data-tip-desc="从 Forma、Sketch 或 Figma 原生文件创建本机副本"
                data-tip-side="bottom"
                onClick={openPicker(refs.input)}
              >
                <Upload size={15} />
                导入
              </button>
              <button
                className="primary"
                title="新建设计文件"
                aria-label="新建空白文件"
                data-tip="新建设计文件"
                data-tip-desc="创建一个空白设计文件并立即切换"
                data-tip-side="bottom"
                onClick={() => actions.createFile(selectedProject?.id)}
              >
                <Plus size={16} />
                新建设计
              </button>
            </div>
            {!state.filtered.length ? (
              <p className="compact-empty" role="status">
                {state.query
                  ? "未找到匹配的本机文件"
                  : state.desktop
                    ? "本机工作空间暂无已保存的设计文件"
                    : "暂无已保存的本机文件"}
              </p>
            ) : view === "grid" ? (
              <div className="recent-files file-grid">
                {state.filtered.map((f) => (
                  <div className="file-card" key={f.key} data-file-key={f.key}>
                    <FileThumbnail
                      file={f}
                      current={
                        f.key === state.currentKey ? state.current : undefined
                      }
                      onOpen={actions.openTab}
                    />
                    <div className="file-card-meta">
                      {state.renaming?.key === f.key ? (
                        renameInput(state.renaming)
                      ) : (
                        <a
                          href={actions.linkFor(f.key)}
                          title={f.name}
                          onClick={(event) => actions.openLink(event, f)}
                        >
                          {f.name}
                        </a>
                      )}
                      {fileActions(f)}
                    </div>
                    {projectSelect(f)}
                    <div className="file-card-detail">
                      <span>{f.pages} 页</span>
                      <time>
                        {f.updatedAt
                          ? new Date(f.updatedAt).toLocaleString([], {
                              month: "numeric",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </time>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="recent-files">
                {state.filtered.map((f) => (
                  <div
                    key={f.key}
                    className="file-list-row"
                    data-file-key={f.key}
                  >
                    {state.renaming?.key === f.key ? (
                      renameInput(state.renaming)
                    ) : (
                      <a
                        href={actions.linkFor(f.key)}
                        onClick={(event) => actions.openLink(event, f)}
                      >
                        <File size={15} />
                        <span className="truncate">{f.name}</span>
                        <small>{f.pages} 页</small>
                        <time>
                          {f.updatedAt
                            ? new Date(f.updatedAt).toLocaleDateString()
                            : null}
                        </time>
                      </a>
                    )}
                    {projectSelect(f)}
                    {fileActions(f)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {state.removal && (
          <DeleteConfirmation
            name={state.removal.file.name}
            project={state.removal.project?.name}
            active={state.removal.file.key === state.currentKey}
            close={() => actions.setRemoval(undefined)}
            confirm={actions.removeFile}
          />
        )}
        {state.trash && (
          <FileTrash
            close={() => actions.setTrash(false)}
            refresh={actions.refreshCatalog}
          />
        )}
        {state.notice && (
          <p className="file-browser-notice" role="status">
            {state.notice}
          </p>
        )}
        {state.error && (
          <p className="file-browser-notice" role="alert">
            {state.error}
          </p>
        )}
        <input
          type="file"
          hidden
          ref={refs.input}
          data-testid="browser-design-file-input"
          accept={acceptedDesignFiles}
          onChange={actions.importSelectedFile}
        />
      </div>
    </div>
  );
}
