import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { BUILTIN_LIBRARIES } from "../design-system/catalog";
import type { ProjectSpace } from "../domain/project-memory";
import { WorkspaceLibraryConflictError } from "../application/ports/libraries";
import {
  editorFileUrl,
  type FileSummary,
  type OpenFileTab,
} from "../application/ports/files";
import { exportNodeToSvg } from "../compiler/svg-export";
import { cloneDocument, type DesignDocument } from "../domain/document";
import { useModalDialog } from "./useModalDialog";
import { storageUnavailableCopy } from "./ux-copy";

import { findInstalledLibrary as ownLibrary } from "../domain/library-lookup";
import { checkDesignFileSize } from "../application/design-files";

export function isPlainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    !event.button &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function sessionGroupingNotice(isDesktop = false) {
  return `${storageUnavailableCopy(isDesktop)}。分组仅在当前页面有效，离开后将丢失。`;
}

export type LibraryChoice = { id: string; name: string };

export type FilePreviewProps = {
  file: FileSummary;
  current?: DesignDocument;
};
export function useFilePreview({ file, current }: FilePreviewProps) {
  const { createSvgPreview } = useEditorPort("assets");
  const { readLocalPreview } = useEditorPort("files");

  const holder = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    let release: (() => void) | undefined;
    setSrc("");
    const load = async () => {
      const doc = current ?? (await readLocalPreview(file.key));
      if (!active || !doc) return;
      const root =
        doc.nodes.find((n) => !n.parentId && !n.hidden && n.type === "frame") ??
        doc.nodes.find((n) => !n.parentId && !n.hidden);
      if (!root) return;
      const svg = exportNodeToSvg(doc, root.id);
      const preview = createSvgPreview(svg);
      release = () => preview.release();
      setSrc(preview.url);
    };
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void load().catch(() => {
        /* A file can still be opened when its preview is unavailable. */
      });
    });
    observer.observe(holder.current!);
    return () => {
      active = false;
      observer.disconnect();
      release?.();
    };
  }, [
    file.key,
    file.updatedAt,
    file.lifetimeToken,
    current,
    createSvgPreview,
    readLocalPreview,
  ]);
  return { holder, src };
}

export type FileThumbnailProps = {
  file: FileSummary;
  current?: DesignDocument;
  onOpen?: OpenFileTab;
};
export function useFileThumbnail({
  file,
  current,
  onOpen,
}: FileThumbnailProps) {
  const host = useEditorPort("host");
  const { fileUrl } = useEditorPort("files");
  const openPreview = () => {
    if (onOpen) onOpen({ fileKey: file.key, title: file.name });
    else host.navigate(editorFileUrl(fileUrl(file.key)));
  };
  return { file, current, openPreview };
}

export type ProjectSidebarProps = {
  openTrash(): void;
  projects: ProjectSpace[];
  filter: string;
  selectFilter(filter: string): void;
  fileCounts: Map<string, number>;
  total: number;
  episodeCounts: Record<string, number>;
  libraries: LibraryChoice[];
  ensureDefaultLibrary(id: string | null): Promise<void>;
  run(work: () => Promise<void>): void;
  notify(message: string): void;
};
export function useProjectSidebar({
  openTrash,
  projects,
  filter,
  selectFilter,
  fileCounts,
  total,
  episodeCounts,
  libraries,
  ensureDefaultLibrary,
  run,
  notify,
}: ProjectSidebarProps) {
  const {
    updateProjectSpace,
    createProjectSpace,
    isProjectMemoryDurable,
    deleteProjectSpace,
  } = useEditorPort("memory");
  const { isDesktopRuntime } = useEditorPort("host");

  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const sidebar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [name, setName] = useState("");
  const [libraryId, setLibraryId] = useState("");
  function finishEdit() {
    setEditing(null);
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus();
      else
        sidebar.current
          ?.querySelector<HTMLButtonElement>(".project-add")
          ?.focus();
    });
  }
  function edit(
    event: React.MouseEvent<HTMLButtonElement>,
    project?: ProjectSpace,
  ) {
    const button = event.currentTarget;
    trigger.current = button;
    setDeleting(null);
    setEditing(project?.id ?? "new");
    setName(project?.name ?? "");
    setLibraryId("");
  }
  const saveProject = (
    project: ProjectSpace | undefined,
    event: React.SubmitEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!name.trim()) return;
    run(async () => {
      if (project) await updateProjectSpace(project.id, { name: name.trim() });
      else {
        await ensureDefaultLibrary(libraryId);
        const created = await createProjectSpace({
          name: name.trim(),
          defaultLibraryId: libraryId || undefined,
        });
        selectFilter(created.id);
        if (!(await isProjectMemoryDurable()))
          notify(sessionGroupingNotice(isDesktopRuntime()));
      }
      finishEdit();
    });
  };
  const removeProject = (project: ProjectSpace) =>
    run(async () => {
      const { unassignedFiles } = await deleteProjectSpace(project.id);
      if (filter === project.id) selectFilter("drafts");
      setDeleting(null);
      notify(
        `已删除项目「${project.name}」，其下 ${unassignedFiles.length} 份设计稿已保留在未归类草稿中`,
      );
    });
  const handleProjectEscape = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      finishEdit();
    }
  };

  return {
    askDeleteProject(id: string) {
      setEditing(null);
      setDeleting(id);
    },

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
    setEditing,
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
  };
}

export type FileBrowserProps = {
  close(): void;
  currentKey: string;
  current: DesignDocument;
  renameCurrent(name: string): void;
  externalImport(file: File, projectId?: string | null): void;
  onOpenFileTab?: OpenFileTab;
};
export function useFileBrowser({
  close,
  currentKey,
  current,
  renameCurrent,
  externalImport,
  onOpenFileTab,
}: FileBrowserProps) {
  const {
    createDesignTab,
    createDocumentTab,
    cachedRecentFiles,
    newBlankFile,
    recentFiles,
    recycleLocalFile,
    fileUrl,
    renameLocalFile,
    readLocalDocument,
    createBrowserFile,
    downloadFormaFile,
    readNativeDocument,
  } = useEditorPort("files");
  const host = useEditorPort("host");
  const { isDesktopRuntime } = host;
  const {
    listProjectSpaces,
    listFileProjectAssignments,
    countEpisodesByScope,
    subscribeProjectMemory,
    assignFileToProject,
    isProjectMemoryDurable,
    getFileProjectSpace,
    updateProjectSpace,
  } = useEditorPort("memory");
  const {
    listWorkspaceLibraries,
    getWorkspaceLibraryRecord,
    saveWorkspaceLibraryDurable,
  } = useEditorPort("libraries");
  const { isExternalDesign } = useEditorPort("assets");

  const ref = useModalDialog(true, close),
    input = useRef<HTMLInputElement>(null),
    searchRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileSummary[]>(cachedRecentFiles),
    [query, search] = useState(""),
    [view, setView] = useState<"grid" | "list">("grid"),
    [renaming, setRenaming] = useState<FileSummary | null>(null),
    [error, setError] = useState("");

  const [projects, setProjects] = useState<ProjectSpace[]>([]);
  const [removal, setRemoval] = useState<{
    file: FileSummary;
    project?: ProjectSpace;
  }>();
  const [trash, setTrash] = useState(false);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [episodeCounts, setEpisodeCounts] = useState<Record<string, number>>(
    {},
  );
  const [workspaceChoices, setWorkspaceChoices] = useState<LibraryChoice[]>([]);
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [tabImport, setTabImport] = useState<{
    file: File;
    projectId: string | null;
  } | null>(null);
  const pending = useRef(false);
  const refreshCatalog = useRef<(() => Promise<void>) | null>(null);
  const openTab: OpenFileTab | undefined = onOpenFileTab
    ? (target) => {
        close();
        onOpenFileTab(target);
      }
    : undefined;
  function openLink(event: MouseEvent<HTMLAnchorElement>, file: FileSummary) {
    if (openTab && isPlainClick(event)) {
      event.preventDefault();
      openTab({ fileKey: file.key, title: file.name });
    }
  }
  function createFile(projectId?: string) {
    return run(() =>
      openTab
        ? createDesignTab(openTab, "blank", projectId)
        : newBlankFile(projectId),
    );
  }
  function reportError(err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    setError(
      message.replace(
        "当前浏览器未启用本地持久存储，跨页跳转后项目归属无法保存",
        storageUnavailableCopy(isDesktopRuntime()),
      ),
    );
  }
  async function run(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setError("");
    setNotice("");
    try {
      await work();
    } catch (err) {
      reportError(err);
    } finally {
      pending.current = false;
    }
  }

  useEffect(() => {
    let generation = 0;
    let mounted = true;
    const refresh = async () => {
      const read = ++generation;
      try {
        const [spaces, assigned, counts, catalog] = await Promise.all([
          listProjectSpaces(),
          listFileProjectAssignments(),
          countEpisodesByScope(),
          recentFiles().catch((err) => {
            if (mounted && read === generation) reportError(err);
            return cachedRecentFiles();
          }),
        ]);
        if (!mounted || read !== generation) return;
        setProjects(spaces);
        setAssignments(assigned);
        setEpisodeCounts(counts);
        setFiles(catalog);
      } catch (err) {
        if (mounted && read === generation) reportError(err);
      }
    };
    refreshCatalog.current = refresh;
    const unsubscribe = subscribeProjectMemory(refresh);
    void refresh();
    void listWorkspaceLibraries()
      .then((records) => {
        if (mounted)
          setWorkspaceChoices(records.map(({ id, name }) => ({ id, name })));
      })
      .catch((err) => {
        if (mounted) reportError(err);
      });
    const focus = requestAnimationFrame(() => searchRef.current?.focus());
    return () => {
      mounted = false;
      refreshCatalog.current = null;
      unsubscribe();
      cancelAnimationFrame(focus);
    };
  }, []);

  const selectedProject = projects.find((p) => p.id === filter);
  const activeFilter =
    selectedProject?.id ?? (filter === "drafts" ? "drafts" : "all");
  const fileCounts = new Map<string, number>();
  function assignedProjectId(key: string) {
    return Object.hasOwn(assignments, key) ? assignments[key] : undefined;
  }
  for (const file of files) {
    const id = assignedProjectId(file.key) ?? "drafts";
    fileCounts.set(id, (fileCounts.get(id) ?? 0) + 1);
  }
  const filtered = files.filter(
    (f) =>
      (activeFilter === "all" ||
        (assignedProjectId(f.key) ?? "drafts") === activeFilter) &&
      f.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const libraries = Array.from(
    new Map(
      [
        ...BUILTIN_LIBRARIES,
        ...workspaceChoices,
        ...Object.values(current.libraries ?? {}),
      ].map((lib) => [lib.id, { id: lib.id, name: lib.name }]),
    ).values(),
  );
  async function ensureDefaultLibrary(id: string | null) {
    if (!id || BUILTIN_LIBRARIES.some((library) => library.id === id)) return;
    try {
      if (await getWorkspaceLibraryRecord(id)) return;
      const library = ownLibrary(current.libraries, id);
      if (!library) throw new Error("本机找不到该组件库");
      await saveWorkspaceLibraryDurable(library, "packaged");
    } catch (error) {
      if (error instanceof WorkspaceLibraryConflictError) return;
      throw new Error(
        `无法保存项目默认组件库：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const removeFile = async () => {
    if (!removal) return;
    const target = removal.file;
    await recycleLocalFile({
      file: target,
      projectId: removal.project?.id ?? null,
      active: target.key === currentKey ? current : undefined,
    });
    if (target.key === currentKey) {
      const remaining = files.find((f) => f.key !== target.key);
      if (remaining) host.navigate(editorFileUrl(fileUrl(remaining.key)), true);
      else await newBlankFile().catch(() => host.navigate("./", true));
      return;
    }
    setNotice("已移至最近删除，可从左侧恢复。");
    setError("");
    await refreshCatalog.current?.();
    searchRef.current?.focus();
  };

  const commitRename = async (target: FileSummary, nextName: string) => {
    const { key, lifetimeToken } = target;
    const trimmed = nextName.trim();
    setRenaming(null);
    requestAnimationFrame(() => {
      const row = ref.current?.querySelector<HTMLElement>(
        `[data-file-key="${CSS.escape(key)}"] a[href]`,
      );
      (row ?? searchRef.current)?.focus();
    });
    if (!trimmed || target.name === trimmed) return;
    try {
      if (key === currentKey) renameCurrent(trimmed);
      else
        await renameLocalFile(
          key,
          trimmed,
          lifetimeToken ? { expectedLifetimeToken: lifetimeToken } : undefined,
        );
      setFiles((cur) =>
        cur.map((f) =>
          f.key === key && f.lifetimeToken === lifetimeToken
            ? { ...f, name: trimmed }
            : f,
        ),
      );
    } catch (err) {
      reportError(err);
      await refreshCatalog.current?.();
    }
  };

  async function duplicateFile(target: FileSummary) {
    try {
      const original = await readLocalDocument(
        target.key,
        target.lifetimeToken
          ? { expectedLifetimeToken: target.lifetimeToken }
          : undefined,
      );
      if (!original) throw new Error("文件已移除");
      const liveProject = await getFileProjectSpace(target.key, {
        requireDurable: host.hasDatabase(),
        expectedLifetimeToken: target.lifetimeToken,
        requireBoundLifetime: host.hasDatabase(),
      });
      if ((liveProject?.id ?? null) !== (assignedProjectId(target.key) ?? null))
        throw new Error("该设计文件的项目归属已变更，请刷新文件列表后重试");
      const copy = cloneDocument(original);
      copy.id = crypto.randomUUID();
      copy.revision = 0;
      copy.name = original.name.slice(0, 116) + " 副本";
      for (const library of Object.values(copy.libraries ?? {}))
        for (const component of library.components)
          if (component.master?.documentId === original.id)
            component.master.documentId = copy.id;
      await createBrowserFile(
        copy,
        selectedProject ? liveProject?.id : undefined,
      );
      setFiles(await recentFiles());
    } catch (err) {
      reportError(err);
      await refreshCatalog.current?.();
    }
  }
  const moveFileToProject = (
    f: FileSummary,
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const id = event.target.value || null;
    void run(async () => {
      let assignment;
      try {
        assignment = await assignFileToProject(f.key, id, {
          migrateDraftEpisodes: true,
          expectedLifetimeToken: f.lifetimeToken,
        });
      } catch (error) {
        reportError(error);
        await refreshCatalog.current?.();
        return;
      }
      const { migratedEpisodes, project } = assignment;
      setAssignments((current) => {
        if (project) return { ...current, [f.key]: project.id };
        const next = { ...current };
        delete next[f.key];
        return next;
      });
      const [counts, durable] = await Promise.all([
        countEpisodesByScope(),
        isProjectMemoryDurable(),
      ]);
      setEpisodeCounts(counts);
      if (!durable) setNotice(sessionGroupingNotice(isDesktopRuntime()));
      else if (project && migratedEpisodes)
        setNotice(
          `已将「${f.name}」归入「${project.name}」，同步迁移 ${migratedEpisodes} 条历史需求档案`,
        );
    });
  };
  const downloadFile = (f: FileSummary) =>
    void run(async () => {
      const doc =
        f.key === currentKey
          ? current
          : await readLocalDocument(f.key, {
              expectedLifetimeToken: f.lifetimeToken,
            });
      if (!doc) throw new Error("该设计文件已移除");
      await downloadFormaFile(doc);
    });
  const setDefaultLibrary = (event: React.ChangeEvent<HTMLSelectElement>) => {
    if (!selectedProject) return;

    const defaultLibraryId = event.target.value || null;
    void run(async () => {
      await ensureDefaultLibrary(defaultLibraryId);
      await updateProjectSpace(selectedProject.id, {
        defaultLibraryId,
      });
    });
  };
  const linkFor = (key: string) => editorFileUrl(fileUrl(key));
  const importSelectedFile = async (
    ev: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const external = await isExternalDesign(file);
      checkDesignFileSize(file.size, external);
      if (external) {
        const projectId = selectedProject?.id ?? null;
        if (openTab) setTabImport({ file, projectId });
        else externalImport(file, projectId);
        return;
      }
      const doc = await readNativeDocument(file);
      if (openTab) await createDocumentTab(openTab, doc, selectedProject?.id);
      else host.navigate(await createBrowserFile(doc, selectedProject?.id));
    } catch (err) {
      reportError(err);
    }
  };
  const handleRenameKeys = (
    f: FileSummary,
    ev: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Enter") ev.currentTarget.blur();
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.currentTarget.value = f.name;
      ev.currentTarget.blur();
    }
  };

  return {
    view,
    actions: {
      refreshCatalog: () => void refreshCatalog.current?.(),

      handleRenameKeys,
      close,
      search,
      setView,
      setRenaming,
      setRemoval,
      setTrash,
      setFilter,
      setNotice,
      openTab,
      openLink,
      createFile,
      run,
      assignedProjectId,
      ensureDefaultLibrary,
      removeFile,
      commitRename,
      duplicateFile,
      moveFileToProject,
      downloadFile,
      setDefaultLibrary,
      linkFor,
      importSelectedFile,
    },
    state: {
      desktop: isDesktopRuntime(),
      currentKey,
      current,
      files,
      query,
      renaming,
      error,
      projects,
      removal,
      trash,
      episodeCounts,
      notice,
      tabImport,
      selectedProject,
      activeFilter,
      fileCounts,
      filtered,
      libraries,
    },
    refs: { ref, input, searchRef },
  };
}
