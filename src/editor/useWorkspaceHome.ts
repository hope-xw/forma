import { useDesktopMenu } from "./useDesktopMenu";
import { listenAll } from "./events";
import { recentLimit } from "../application/ports/host";
import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ProjectSpace } from "../domain/project-memory";
import { BUILTIN_LIBRARIES } from "../design-system/catalog";
import { checkDesignFileSize } from "../application/design-files";
import {
  editorFileUrl,
  type FileSummary,
  type OpenFileTab,
  type QuickStartPreset,
} from "../application/ports/files";

import { isPlainClick, sessionGroupingNotice } from "./useFileBrowser";

import { storageUnavailableCopy } from "./ux-copy";

export interface WorkspaceHomeProps {
  initialTheme?: "dark" | "light";
  onOpenModelConfig?: () => void;
  onOpenIntegrations?: () => void;
  onOpenReleaseNotes?: () => void;
  onImportExternalFile?: (file: File, projectId: string | null) => void;
  onOpenNativeFile?: (file: File, projectId: string | null) => Promise<void>;
  onOpenFileTab?: OpenFileTab;
  onOpenExampleTab?: (target: {
    example: string;
    edition?: string;
    page?: string;
    node?: string;
    title: string;
  }) => void;
  openFileKeys?: ReadonlySet<string>;
  agentConnectedLabel?: string | null;
}

type Theme = "dark" | "light";

type LibraryChoice = { id: string; name: string };

function workspaceError(error: unknown, isDesktop: boolean) {
  const text = error instanceof Error ? error.message : String(error);
  if (/indexeddb|IDBDatabase|IDBTransaction/i.test(text))
    return isDesktop
      ? "暂时无法访问本机设计文件，请重新打开工作台。"
      : "暂时无法访问设计文件，请检查浏览器的本地存储权限。";
  return text.replace(
    "当前浏览器未启用本地持久存储，跨页跳转后项目归属无法保存",
    storageUnavailableCopy(isDesktop),
  );
}

export function useCatalog() {
  const { cachedRecentFiles, recentFiles } = useEditorPort("files");
  const { recentOpens, returningFromEditor, rememberOpen } =
    useEditorPort("preferences");
  const {
    listProjectSpaces,
    listFileProjectAssignments,
    countEpisodesByScope,
    subscribeProjectMemory,
  } = useEditorPort("memory");
  const { listWorkspaceLibraries } = useEditorPort("libraries");
  const { isDesktopRuntime } = useEditorPort("host");

  const [files, setFiles] = useState(cachedRecentFiles);
  const [projects, setProjects] = useState<ProjectSpace[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [episodes, setEpisodes] = useState<Record<string, number>>({});
  const [libraries, setLibraries] = useState<LibraryChoice[]>(
    BUILTIN_LIBRARIES.map(({ id, name }) => ({ id, name })),
  );
  const [error, setError] = useState("");
  const [opens, setOpens] = useState(recentOpens);
  const refreshCatalog = useRef<() => Promise<void>>(undefined);
  useEffect(() => {
    let generation = 0;
    const previous = returningFromEditor();
    if (previous) rememberOpen(previous);
    async function refresh() {
      const read = ++generation;
      setOpens(recentOpens());
      const [filesResult, projectsResult, libraryResult] =
        await Promise.allSettled([
          recentFiles(),
          Promise.all([
            listProjectSpaces(),
            listFileProjectAssignments(),
            countEpisodesByScope(),
          ]),
          listWorkspaceLibraries(),
        ]);
      if (read !== generation) return;
      if (filesResult.status === "fulfilled") setFiles(filesResult.value);
      if (projectsResult.status === "fulfilled") {
        const [spaces, assigned, counts] = projectsResult.value;
        setProjects(spaces);
        setAssignments(assigned);
        setEpisodes(counts);
      }
      if (libraryResult.status === "fulfilled") {
        const unique = new Map(
          [...BUILTIN_LIBRARIES, ...libraryResult.value].map(({ id, name }) => [
            id,
            { id, name },
          ]),
        );
        setLibraries([...unique.values()]);
      }
      const failed = [filesResult, projectsResult, libraryResult].find(
        (result) => result.status === "rejected",
      );
      setError(
        failed?.status === "rejected"
          ? workspaceError(failed.reason, isDesktopRuntime())
          : "",
      );
    }
    const unsubscribe = subscribeProjectMemory(refresh);
    refreshCatalog.current = refresh;
    void refresh();
    const stopWindowEvents = listenAll((on) => {
      on(window, "focus", refresh);
      on(window, "pageshow", refresh);
    });
    return () => {
      generation++;
      refreshCatalog.current = undefined;
      unsubscribe();
      stopWindowEvents();
    };
  }, []);
  function updateProject(project: ProjectSpace) {
    setProjects((existing) => [
      project,
      ...existing.filter(({ id }) => id !== project.id),
    ]);
  }
  return {
    files,
    projects,
    assignments,
    episodes,
    libraries,
    opens,
    error,
    updateProject,
    refresh: () => void refreshCatalog.current?.(),
  };
}

type Run = (operation: () => Promise<void>) => Promise<void>;

export type ProjectFormProps = {
  project?: ProjectSpace;
  libraries: LibraryChoice[];
  onSave: (project: ProjectSpace) => void | Promise<void>;
  cancel: () => void;
  run: Run;
};
export function useProjectForm({
  project,
  libraries,
  onSave,
  cancel,
  run,
}: ProjectFormProps) {
  const { updateProjectSpace, createProjectSpace } = useEditorPort("memory");

  const [name, setName] = useState(project?.name ?? "");
  const [library, setLibrary] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    void run(async () => {
      const result = project
        ? await updateProjectSpace(project.id, { name: trimmed })
        : await createProjectSpace({
            name: trimmed,
            defaultLibraryId: library || undefined,
          });
      await onSave(result);
    });
  }
  function handleProjectKey(event: React.KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) cancel();
  }
  return {
    handleProjectKey,
    project,
    libraries,
    cancel,
    name,
    setName,
    library,
    setLibrary,
    submit,
  };
}

export type FileTileProps = {
  file: FileSummary;
  project?: string;
  isOpen?: boolean;
  onOpenFileTab?: OpenFileTab;
};
export function useFileTile({
  file,
  project,
  isOpen,
  onOpenFileTab,
}: FileTileProps) {
  const { fileUrl } = useEditorPort("files");
  const { rememberOpen } = useEditorPort("preferences");
  const href = editorFileUrl(fileUrl(file.key));
  const openTile = (event: React.MouseEvent<HTMLAnchorElement>) => {
    rememberOpen(file.key);
    if (onOpenFileTab && isPlainClick(event)) {
      event.preventDefault();
      onOpenFileTab({ fileKey: file.key, title: file.name });
    }
  };
  return { file, project, isOpen, href, openTile };
}

export function useWorkspaceHome(
  {
    initialTheme,
    onOpenModelConfig,
    onOpenIntegrations,
    onOpenReleaseNotes,
    onImportExternalFile,
    onOpenNativeFile,
    onOpenFileTab,
    onOpenExampleTab,
    openFileKeys,
    agentConnectedLabel,
  }: WorkspaceHomeProps,
  views: readonly { id: string }[],
) {
  const preferences = useEditorPort("preferences");
  const { savedTheme } = preferences;
  const host = useEditorPort("host");
  const { isDesktopRuntime } = host;
  const {
    createDesignTab,
    newDesignFile,
    readNativeDocument,
    createDocumentTab,
    createBrowserFile,
  } = useEditorPort("files");
  const { isExternalDesign } = useEditorPort("assets");
  const { isProjectMemoryDurable, updateProjectSpace, deleteProjectSpace } =
    useEditorPort("memory");

  const catalog = useCatalog();
  const [trash, setTrash] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => initialTheme ?? savedTheme());
  const [view, setView] = useState("recent");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"updated" | "name" | "opened">("opened");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [edit, setEdit] = useState<"new" | "rename" | "delete" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [externalImport, setExternalImport] = useState<{
    file: File;
    projectId: string | null;
  } | null>(null);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const newProjectButton = useRef<HTMLButtonElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const dragDepth = useRef(0);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      preferences.put("forma.ui-theme", theme);
    } catch {
      /* Apply the theme for this session. */
    }
  }, [theme]);
  const activeProject = catalog.projects.find((project) => project.id === view);
  const currentView =
    activeProject?.id ??
    (views.some((item) => item.id === view) ? view : "all");
  const targetProjectId = activeProject?.id ?? null;
  const projectNames = new Map(
    catalog.projects.map(({ id, name }) => [id, name]),
  );
  const counts = new Map<string, number>();
  const projectForFile = (key: string) =>
    Object.hasOwn(catalog.assignments, key)
      ? catalog.assignments[key]
      : "unassigned";
  for (const file of catalog.files) {
    const id = projectForFile(file.key);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const recentRank = new Map(catalog.opens.map((key, rank) => [key, rank]));
  const scopeFiles =
    currentView === "recent"
      ? [...catalog.files]
          .sort(
            (a, b) =>
              (recentRank.get(a.key) ?? recentLimit) -
                (recentRank.get(b.key) ?? recentLimit) ||
              b.updatedAt - a.updatedAt,
          )
          .slice(0, recentLimit)
      : catalog.files.filter(
          (file) =>
            currentView === "all" || projectForFile(file.key) === currentView,
        );
  const search = query.trim().toLocaleLowerCase();
  const filtered = scopeFiles.filter(({ name }) =>
    name.toLocaleLowerCase().includes(search),
  );
  if (sort === "name")
    filtered.sort((a, b) =>
      a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
    );
  else if (sort === "updated" || currentView !== "recent")
    filtered.sort((a, b) => b.updatedAt - a.updatedAt);

  const appVersion =
    (typeof window !== "undefined" && host.desktop()?.version) ||
    (typeof __FORMA_VERSION__ === "string" ? __FORMA_VERSION__ : "");
  const themeLabel = theme === "light" ? "切换深色主题" : "切换浅色主题";
  function selectView(id: string) {
    setView(id);
    setQuery("");
    setEdit(null);
    setExpanded(false);
    setError("");
    setSort(id === "recent" ? "opened" : "updated");
    if (expanded) menuButton.current?.focus();
  }
  useDesktopMenu(
    true,
    [
      { id: "theme", enabled: true, label: themeLabel },
      { id: "recent", enabled: true },
      { id: "browse", enabled: true },
      { id: "models", enabled: !!onOpenModelConfig },
      { id: "connections", enabled: !!onOpenIntegrations },
      { id: "notes", enabled: !!onOpenReleaseNotes },
    ],
    (id) => {
      switch (id) {
        case "theme":
          return setTheme((current) =>
            current === "light" ? "dark" : "light",
          );
        case "recent":
          return selectView("recent");
        case "browse":
          return selectView("all");
        case "models":
          return onOpenModelConfig?.();
        case "connections":
          return onOpenIntegrations?.();
        case "notes":
          return onOpenReleaseNotes?.();
      }
    },
  );
  async function run(operation: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (cause) {
      setError(workspaceError(cause, isDesktopRuntime()));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function start(preset: QuickStartPreset) {
    void run(() =>
      onOpenFileTab
        ? createDesignTab(onOpenFileTab, preset, targetProjectId)
        : newDesignFile({ projectId: targetProjectId, preset }),
    );
  }
  function openFile(file: File) {
    void run(async () => {
      const external = await isExternalDesign(file);
      checkDesignFileSize(file.size, external);
      if (external) {
        if (onImportExternalFile)
          await onImportExternalFile(file, targetProjectId);
        else setExternalImport({ file, projectId: targetProjectId });
      } else if (onOpenNativeFile)
        await onOpenNativeFile(file, targetProjectId);
      else {
        const doc = await readNativeDocument(file);
        if (onOpenFileTab)
          await createDocumentTab(onOpenFileTab, doc, targetProjectId);
        else
          host.navigate(
            editorFileUrl(await createBrowserFile(doc, targetProjectId)),
          );
      }
    });
  }
  const displayIssue = error || catalog.error;
  const projectSaved = async (project: ProjectSpace) => {
    catalog.updateProject(project);
    selectView(project.id);
    if (!(await isProjectMemoryDurable()))
      setError(sessionGroupingNotice(isDesktopRuntime()));
  };
  const setDefaultLibrary = (event: React.ChangeEvent<HTMLSelectElement>) => {
    if (!activeProject) return;

    const defaultLibraryId = event.target.value || null;
    void run(async () => {
      catalog.updateProject(
        await updateProjectSpace(activeProject.id, {
          defaultLibraryId,
        }),
      );
    });
  };
  const deleteActiveProject = () =>
    void run(async () => {
      if (!activeProject) return;

      await deleteProjectSpace(activeProject.id);
      selectView("unassigned");
    });
  const dropFile = (event: React.DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (event.dataTransfer.files.length > 1)
      setError("请每次拖入一个设计文件。");
    else if (event.dataTransfer.files[0]) openFile(event.dataTransfer.files[0]);
  };
  const handleProjectKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (expanded && !edit && event.key === "Escape") {
      setExpanded(false);
      menuButton.current?.focus();
    }
  };

  function enterWorkspace(event: React.DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current++;
    setDragging(true);
  }
  function dragOverWorkspace(event: React.DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.types.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }
  function leaveWorkspace() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setDragging(false);
  }
  return {
    currentView,
    actions: {
      cancelNewProject() {
        setEdit(null);
        newProjectButton.current?.focus();
      },
      selectExample(
        target: Parameters<NonNullable<typeof onOpenExampleTab>>[0],
      ) {
        return (event: React.MouseEvent) => {
          if (!onOpenExampleTab || !isPlainClick(event)) return;
          event.preventDefault();
          onOpenExampleTab(target);
        };
      },
      finishRename(project?: ProjectSpace) {
        if (project) catalog.updateProject(project);
        setEdit(null);
        renameButton.current?.focus();
      },

      enterWorkspace,
      dragOverWorkspace,
      leaveWorkspace,
      dropFile,
      handleProjectKeys,
      onOpenModelConfig,
      onOpenIntegrations,
      onOpenReleaseNotes,
      onOpenFileTab,
      openImportedFile: onOpenFileTab
        ? (target: Parameters<OpenFileTab>[0]) => {
            setExternalImport(null);
            onOpenFileTab(target);
          }
        : undefined,
      onOpenExampleTab,
      setTrash,
      setTheme,
      setQuery,
      setSort,
      setLayout,
      setEdit,
      setExpanded,
      setExternalImport,
      projectForFile,
      selectView,
      run,
      start,
      openFile,
      projectSaved,
      setDefaultLibrary,
      deleteActiveProject,
    },
    state: {
      desktop: isDesktopRuntime(),
      openFileKeys,
      agentConnectedLabel,
      catalog,
      trash,
      theme,
      query,
      sort,
      layout,
      edit,
      expanded,
      dragging,
      busy,
      externalImport,
      activeProject,
      projectNames,
      counts,
      scopeFiles,
      search,
      filtered,
      appVersion,
      themeLabel,
      displayIssue,
    },
    refs: { input, menuButton, newProjectButton, renameButton },
  };
}
