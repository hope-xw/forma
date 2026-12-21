import { useWorkspaceMenu } from "./useDesktopMenu";
import { hasActiveModal } from "./modal-stack";
import { listen, listenAll } from "./events";
import {
  activateTab,
  closeOtherTabs,
  closeTab,
  closeTabsToRight,
  createInitialTabsState,
  HOME_TAB_ID,
  LEGACY_DEFAULT_FILE_KEY,
  makeExampleTab,
  makeFileTab,
  openTab,
  parseLocationToTab,
  pruneMissingFileTabs,
  reopenClosedTab,
  reorderTab,
  serializeTabsState,
  switchAdjacentTab,
  switchTabByIndex,
  tabToUrl,
  updateTabMeta,
  WORKSPACE_TABS_STORAGE_KEY,
  type QuickStartPreset,
  type WorkspaceTab,
  type WorkspaceTabsState,
} from "../application/workspace-tabs";

import { useEditorPort } from "./useEditorPort";
import type { FilePort } from "../application/ports/files";
import type { AssetPort } from "../application/ports/assets";
import { useTabGuard, type DraftSession } from "./useTabGuard";
import type { ShellNotice } from "./useToastHost";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { BridgeTabSummary } from "../application/external-bridge";
import type { DesignDocument } from "../domain/document";
import type { Viewport } from "../domain/geometry";
import { openPage } from "../domain/pages";
import { createStarter } from "../domain/seed";
import { checkDesignFileSize } from "../application/design-files";
import type { EditorFileOptions } from "./useDocument";

interface TabSnapshot {
  activePage?: string;
  selectionIds: string[];
  views: Map<string, Viewport>;
}

interface LoadedEditorOptions extends EditorFileOptions {
  loadKey: string;
}

function repositoryKeyForTab(tab: WorkspaceTab): string | undefined {
  if (tab.kind === "example") {
    if (tab.example === "forma-mobile") return "forma.example.forma-mobile.v1";
    if (tab.example === "aura-showcase")
      return "forma.example.aura-showcase.v1";
    if (tab.example === "mobile-studio") {
      if (tab.edition === "atlas") return "forma.example.mobile-studio.atlas";
      if (tab.edition === "flows") return "forma.example.mobile-studio.flows";
      return "forma.example.mobile-studio.v1";
    }
    return undefined;
  }
  if (tab.kind === "file") {
    if (tab.fileKey === LEGACY_DEFAULT_FILE_KEY) return undefined;
    if (tab.fileKey && /^forma\.file\.[a-f0-9-]{36}$/.test(tab.fileKey))
      return tab.fileKey;
    return tab.fileKey;
  }
  return undefined;
}

async function loadTabEditorOptions(
  files: FilePort,
  tab: WorkspaceTab,
  snapshot?: TabSnapshot,
  externalFile?: File,
): Promise<LoadedEditorOptions> {
  const repository = files.repository(repositoryKeyForTab(tab));
  const options: LoadedEditorOptions = {
    loadKey: `${tab.id}:${Date.now()}`,
    repository,
    fileKey: repository.key,
    externalFile,
  };
  try {
    options.initialDocument = (await repository.load()) ?? undefined;
  } catch {
    options.loadError =
      "本机文件无法读取。可以从文件菜单下载存储备份，或恢复上个版本。";
  }
  const sample =
    tab.kind === "example" &&
    (tab.example === "mobile-studio" ||
      tab.example === "aura-showcase" ||
      tab.example === "forma-mobile")
      ? tab.example
      : undefined;
  if (sample && !options.initialDocument && !options.loadError) {
    options.initialDocument = await files.readExample(sample);
    options.initialSaved = false;
  }
  let doc: DesignDocument | undefined = options.initialDocument;
  const targetPage = snapshot?.activePage ?? tab.page;
  if (doc && targetPage && doc.pages?.some((p) => p.id === targetPage)) {
    doc = openPage(doc, targetPage);
    options.initialDocument = doc;
  }
  if (snapshot?.selectionIds.length && doc) {
    const valid = snapshot.selectionIds.filter((id) =>
      doc!.nodes.some((n) => n.id === id),
    );
    if (valid.length) options.initialSelection = valid;
  } else if (tab.node && doc?.nodes.some((n) => n.id === tab.node)) {
    options.initialSelection = [tab.node];
  }
  return options;
}

async function importNativeFile(
  files: FilePort,
  assets: AssetPort,
  file: File,
) {
  const { readNativeDocument, createLocalFileWithKey } = files;
  const { retainDocumentFonts, releaseDocumentFonts } = assets;
  const doc = await readNativeDocument(file);
  const owner = `file-import:${crypto.randomUUID()}`;
  try {
    await retainDocumentFonts(owner, doc.fonts);
    const { key } = await createLocalFileWithKey(doc);
    return { fileKey: key, title: doc.name };
  } finally {
    releaseDocumentFonts(owner);
  }
}

export type EditorTabPaneProps = {
  tab: WorkspaceTab;
  active: boolean;
  workspaceTabs: BridgeTabSummary[];
  activeWorkspaceTabId: string;
  shellNotices?: ShellNotice[];
  onDismissShellNotice(id: string): void;
  onActiveAppChange(tabId: string | null): void;
  snapshot?: TabSnapshot;
  onSnapshot(snapshot: TabSnapshot): void;
  registerDraft(session: DraftSession): () => void;
  onMetaChange(meta: {
    title: string;
    dirty: boolean;
    busyReason: "ai" | "mcp" | null;
    nativePath?: string | null;
  }): void;
  onPresetConsumed(): void;
  onOpenHome(): void;
  onOpenFileTab(target: {
    fileKey: string;
    title: string;
    preset?: QuickStartPreset;
  }): void;
  onOpenExampleTab(target: {
    example: string;
    edition?: string;
    page?: string;
    node?: string;
    title?: string;
  }): void;
  onNewDesignTab(options?: {
    projectId?: string | null;
    preset?: QuickStartPreset;
  }): void;
  onThemeSync(theme: "dark" | "light"): void;
};
export function useEditorTabPane({
  tab,
  active,
  workspaceTabs,
  activeWorkspaceTabId,
  shellNotices,
  onActiveAppChange,
  onDismissShellNotice,
  snapshot,
  onSnapshot,
  onMetaChange,
  registerDraft,
  onPresetConsumed,
  onOpenHome,
  onOpenFileTab,
  onOpenExampleTab,
  onNewDesignTab,
  onThemeSync,
}: EditorTabPaneProps) {
  const { retainDocumentFonts, releaseDocumentFonts } = useEditorPort("assets");

  const [loaded, setLoaded] = useState<LoadedEditorOptions | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const files = useEditorPort("files");
  const initialSnapshotRef = useRef(snapshot);
  // Tab panes are keyed by ID. StrictMode may replay the effect, but loading
  // and decoding the same native sample twice would double its peak cost.
  const initialLoad = useRef<Promise<LoadedEditorOptions> | null>(null);
  const preloadedFontOwner = `tab-preload:${tab.id}`;

  useEffect(() => {
    let alive = true;
    setLoaded(null);
    setLoadErr("");
    initialLoad.current ??= loadTabEditorOptions(
      files,
      tab,
      initialSnapshotRef.current,
    );
    void initialLoad.current
      .then(async (opts) => {
        if (!alive) return;
        await retainDocumentFonts(
          preloadedFontOwner,
          opts.initialDocument?.fonts,
        );
        if (!alive) return;
        setLoaded(opts);
        if (opts.initialDocument?.name) {
          onMetaChange({
            title: opts.initialDocument.name,
            dirty: opts.initialSaved === false,
            busyReason: null,
          });
        }
      })
      .catch((error) => {
        if (!alive) return;
        releaseDocumentFonts(preloadedFontOwner);
        setLoadErr(error instanceof Error ? error.message : String(error));
      });
    return () => {
      alive = false;
      releaseDocumentFonts(preloadedFontOwner);
    };
  }, [tab.id, preloadedFontOwner]);
  return {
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
  };
}

export function useWorkspaceShell() {
  const host = useEditorPort("host");
  const preferences = useEditorPort("preferences");
  const { readPersistedTabs } = preferences;
  const {
    recentFiles,
    preferredProfile,
    createLocalFileWithKey,
    deleteLocalFile,
  } = useEditorPort("files");
  const { assignFileToProject } = useEditorPort("memory");
  const { isExternalDesign } = useEditorPort("assets");

  const files = useEditorPort("files");
  const assets = useEditorPort("assets");
  const [state, setState] = useState<WorkspaceTabsState>(() =>
    createInitialTabsState(host.currentUrl().search, readPersistedTabs()),
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  const [theme, setTheme] = useState<"dark" | "light">(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  const [homeVisit, setHomeVisit] = useState(0);
  const [shellNotices, setShellNotices] = useState<ShellNotice[]>([]);
  const addShellError = useCallback((text: string) => {
    const notice: ShellNotice = {
      id: crypto.randomUUID(),
      text,
      severity: "error",
    };
    setShellNotices((current) =>
      current.some((item) => item.text === text)
        ? current
        : [...current.slice(-3), notice],
    );
  }, []);
  const { navigate, register, dialog } = useTabGuard(
    stateRef,
    setState,
    addShellError,
  );
  const dismissShellNotice = useCallback((id: string) => {
    setShellNotices((current) => current.filter((item) => item.id !== id));
  }, []);
  // Preload and Suspense can both delay the editor's own toast host.
  const [readyTabId, setReadyTabId] = useState<string | null>(null);
  const activeTabReady =
    state.activeTabId !== HOME_TAB_ID && state.activeTabId === readyTabId;
  const [pendingExternalImport, setPendingExternalImport] =
    useState<File | null>(null);
  const snapshotsRef = useRef(new Map<string, TabSnapshot>());
  useEffect(() => {
    for (const id of snapshotsRef.current.keys())
      if (!state.tabs.some((tab) => tab.id === id))
        snapshotsRef.current.delete(id);
  }, [state.tabs]);
  const desktopQueueRef = useRef<Promise<void>>(Promise.resolve());
  const skipNextHistoryPushRef = useRef(true);
  const isMacDesktop = host.desktop()?.platform === "darwin";

  // Keep shell theme synced whenever Home or any Editor toggles data-theme
  useEffect(() => {
    const sync = () => {
      const next =
        document.documentElement.dataset.theme === "light" ? "light" : "dark";
      setTheme((prev) => (prev === next ? prev : next));
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // Persist open tabs session
  useEffect(() => {
    try {
      preferences.put(WORKSPACE_TABS_STORAGE_KEY, serializeTabsState(state));
    } catch {
      /* Ignore storage quota/privacy mode errors */
    }
  }, [state]);

  // Prune stale deleted file tabs once on boot
  useEffect(() => {
    let alive = true;
    void recentFiles()
      .then((files) => {
        if (!alive) return;
        const existing = new Set(files.map((f) => f.key));
        setState((prev) => pruneMissingFileTabs(prev, existing));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Sync browser URL via History API without full page reload
  const activeTab = useMemo(
    () => state.tabs.find((t) => t.id === state.activeTabId) ?? state.tabs[0],
    [state.tabs, state.activeTabId],
  );
  useEffect(() => {
    if (activeTab.id === HOME_TAB_ID) setHomeVisit((n) => n + 1);
    const targetUrl = tabToUrl(activeTab);
    const resolved = new URL(targetUrl, host.currentUrl().href);
    const same =
      resolved.pathname === host.currentUrl().pathname &&
      resolved.search === host.currentUrl().search;
    if (skipNextHistoryPushRef.current) {
      skipNextHistoryPushRef.current = false;
      if (!same) host.setRoute(targetUrl, activeTab.id, true);
      return;
    }
    if (!same) {
      host.setRoute(targetUrl, activeTab.id, false);
    }
  }, [activeTab]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationToTab(host.currentUrl().search);
      const current = stateRef.current;
      const active = current.tabs.find((t) => t.id === current.activeTabId);
      if (active?.dirty) {
        host.setRoute(tabToUrl(active), active.id, true);
      } else skipNextHistoryPushRef.current = true;
      navigate((prev) =>
        parsed ? openTab(prev, parsed) : activateTab(prev, HOME_TAB_ID),
      );
    };
    return listen(window, "popstate", onPopState);
  }, [navigate]);

  const openFileInTab = useCallback(
    (target: {
      fileKey: string;
      title: string;
      preset?: QuickStartPreset;
      nativePath?: string | null;
    }) => {
      navigate((prev) =>
        openTab(
          prev,
          makeFileTab({
            fileKey: target.fileKey,
            title: target.title,
            preset: target.preset,
            nativePath: target.nativePath,
          }),
        ),
      );
    },
    [navigate],
  );

  const openExampleInTab = useCallback(
    (target: {
      example: string;
      edition?: string;
      page?: string;
      node?: string;
      title?: string;
    }) => {
      navigate((prev) => openTab(prev, makeExampleTab(target)));
    },
    [navigate],
  );

  const createFile = useCallback(
    async (options?: {
      projectId?: string | null;
      preset?: QuickStartPreset;
      name?: string;
    }) => {
      const doc = createStarter();
      doc.colorProfile = preferredProfile();
      doc.name = options?.name ?? "无标题设计";
      doc.nodes = [];
      doc.revision = 0;
      const { key } = await createLocalFileWithKey(doc);
      if (options?.projectId) {
        try {
          await assignFileToProject(key, options.projectId, {
            migrateDraftEpisodes: false,
            requireDurable: true,
          });
        } catch (error) {
          await deleteLocalFile(key).catch(() => {});
          throw error;
        }
      }
      openFileInTab({
        fileKey: key,
        title: doc.name,
        preset: options?.preset,
      });
    },
    [openFileInTab],
  );

  const createNewDesignTab = useCallback(
    async (options?: Parameters<typeof createFile>[0]) => {
      navigate(
        (prev) => activateTab(prev, HOME_TAB_ID),
        () => {
          void createFile(options).catch((error) =>
            addShellError(
              error instanceof Error ? error.message : String(error),
            ),
          );
        },
      );
    },
    [navigate, createFile, addShellError],
  );
  const openDroppedOrSelectedFiles = useCallback(
    async (selection: FileList | File[]) => {
      const list = Array.from(selection);
      for (const file of list) {
        try {
          const external = await isExternalDesign(file);
          checkDesignFileSize(file.size, external);
          if (external) {
            setPendingExternalImport(file);
            return;
          }
          openFileInTab(await importNativeFile(files, assets, file));
        } catch (error) {
          addShellError(
            `打开 ${file.name} 失败：${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    },
    [openFileInTab, addShellError],
  );

  // Process Electron pending files (cold start & live Finder / Cmd+O open-file-in-tab) strictly in FIFO order
  const drainDesktopPendingFile = useCallback(() => {
    let filename: string | undefined;
    desktopQueueRef.current = desktopQueueRef.current
      .then(async () => {
        const bridge = host.desktop();
        if (!bridge) return;
        const pending = await bridge.nextFile();
        if (!pending) return;
        filename = pending.name;
        const file = await pending.read();
        const nativePath = pending.nativePath ?? null;
        const external = await isExternalDesign(file);
        checkDesignFileSize(file.size, external);
        if (external) {
          setPendingExternalImport(file);
          return;
        }
        if (nativePath) {
          const existing = stateRef.current.tabs.find(
            (t) => t.nativePath === nativePath,
          );
          if (existing) {
            navigate((prev) => activateTab(prev, existing.id));
            return;
          }
        }
        const target = await importNativeFile(files, assets, file);
        try {
          await bridge.bindPendingFile?.(target.fileKey);
        } catch {
          /* Opening succeeds even if disk path binding is unavailable. */
        }
        openFileInTab({ ...target, nativePath });
      })
      .catch((error) => {
        addShellError(
          `打开 ${filename ?? "文件"} 失败：${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }, [openFileInTab, addShellError]);

  useEffect(() => {
    const bridge = host.desktop();
    if (!bridge) return;
    drainDesktopPendingFile();
    const offOpen = bridge.onOpenFileInTab?.(() => {
      drainDesktopPendingFile();
    });
    const offMenu = bridge.onMenuAction(
      () => {},
      (fileAction) => {
        if (fileAction === "newTab") {
          void createNewDesignTab({ preset: "blank" }).catch((err) =>
            addShellError(err instanceof Error ? err.message : String(err)),
          );
        } else if (fileAction === "reopenTab") {
          navigate((prev) => reopenClosedTab(prev));
        } else if (fileAction === "closeTab") {
          if (stateRef.current.activeTabId === HOME_TAB_ID) {
            void bridge.closeCurrentWindow?.();
          } else {
            const closing = stateRef.current.activeTabId;

            navigate((prev) => closeTab(prev, closing));
          }
        }
      },
    );
    return () => {
      offOpen?.();
      offMenu?.();
    };
  }, [createNewDesignTab, drainDesktopPendingFile, addShellError, navigate]);

  // Global tab switching shortcuts
  useEffect(() => {
    // Switch before a picker's local Tab focus trap handles the keystroke.
    const switchTab = (event: KeyboardEvent) => {
      if (
        event.key !== "Tab" ||
        !event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.isComposing ||
        event.defaultPrevented ||
        hasActiveModal(document, true)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      navigate((prev) => switchAdjacentTab(prev, event.shiftKey ? -1 : 1));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (hasActiveModal(document)) return;
      const inInput =
        event.target instanceof HTMLElement &&
        !!event.target.closest(
          'input,textarea,select,[contenteditable="true"],[role="dialog"]',
        );
      if (inInput) return;
      const mod = event.metaKey || event.ctrlKey;
      // Cmd/Ctrl+1..9 jumps directly to Home (1) or open tabs (2..9)
      if (
        mod &&
        !event.altKey &&
        !event.shiftKey &&
        /^Digit[1-9]$/.test(event.code)
      ) {
        const index = Number(event.code.slice(5));
        event.preventDefault();
        navigate((prev) => switchTabByIndex(prev, index));
        return;
      }
      // Cmd/Ctrl+Shift+T reopens last closed tab
      if (mod && event.shiftKey && !event.altKey && event.code === "KeyT") {
        if (stateRef.current.closedStack.length > 0) {
          event.preventDefault();
          navigate((prev) => reopenClosedTab(prev));
        }
        return;
      }
      // Alt+W safely closes active file tab in Web browsers (Desktop uses native Cmd+W menu IPC)
      if (
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        event.code === "KeyW" &&
        stateRef.current.activeTabId !== HOME_TAB_ID
      ) {
        event.preventDefault();
        const closing = stateRef.current.activeTabId;

        navigate((prev) => closeTab(prev, closing));
      }
    };
    return listenAll((on) => {
      on(window, "keydown", switchTab, true);
      on(window, "keydown", onKeyDown);
    });
  }, [navigate]);

  const openFileKeys = useMemo(
    () =>
      new Set(
        state.tabs.flatMap((t) => {
          const key = repositoryKeyForTab(t);
          return key ? [key] : [];
        }),
      ),
    [state.tabs],
  );

  const bridgeTabs = useMemo<BridgeTabSummary[]>(
    () =>
      state.tabs.map((t) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        fileKey: t.fileKey,
        active: t.id === state.activeTabId,
      })),
    [state.tabs, state.activeTabId],
  );

  // Keep background drafts alive until their pending writes and generation finish.
  const mountedEditorTabs = useMemo(
    () =>
      state.tabs.filter(
        (t) =>
          t.kind !== "home" &&
          (t.id === state.activeTabId ||
            Boolean(t.busyReason) ||
            Boolean(t.dirty)),
      ),
    [state.tabs, state.activeTabId],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      navigate((prev) => closeTab(prev, tabId));
    },
    [navigate],
  );

  const handleOpenInNewWindow = useCallback((tab: WorkspaceTab) => {
    const query = tabToUrl(tab);
    host.openWindow(query);
  }, []);
  const readSnapshot = (id: string) => snapshotsRef.current.get(id);
  const saveSnapshot = (id: string, snapshot: TabSnapshot) =>
    snapshotsRef.current.set(id, snapshot);
  const openNewDesign: EditorTabPaneProps["onNewDesignTab"] = (options) => {
    void createNewDesignTab(options).catch((err) =>
      addShellError(err instanceof Error ? err.message : String(err)),
    );
  };
  const createFromPreset = (preset: QuickStartPreset = "blank") =>
    openNewDesign({ preset });
  const selectWorkspaceTab = (tabId: string) =>
    navigate((prev) => activateTab(prev, tabId));
  const reopenRecentTab = () => navigate((prev) => reopenClosedTab(prev));
  const closeOtherDesigns = (tabId: string) =>
    navigate((prev) => closeOtherTabs(prev, tabId));
  const closeDesignsToRight = (tabId: string) =>
    navigate((prev) => closeTabsToRight(prev, tabId));
  const reorderDesigns = (fromId: string, toId: string) =>
    setState((prev) => reorderTab(prev, fromId, toId));
  const registerTabDraft = (tab: WorkspaceTab, session: DraftSession) =>
    register(tab.id, session);
  const updateTab = (
    tab: WorkspaceTab,
    meta: Parameters<EditorTabPaneProps["onMetaChange"]>[0],
  ) => setState((prev) => updateTabMeta(prev, tab.id, meta));
  const consumePreset = (tab: WorkspaceTab) =>
    setState((prev) => updateTabMeta(prev, tab.id, { preset: undefined }));
  const selectHome = () => navigate((prev) => activateTab(prev, HOME_TAB_ID));

  const home = activeTab.id === HOME_TAB_ID;
  const workspaceMenu = useWorkspaceMenu(
    activeTab.id,
    home,
    {
      newTab: true,
      mobile: true,
      web: true,
      newAI: true,
      ios: true,
      atlas: true,
      aura: true,
      home: !home,
      reopenTab: state.closedStack.length > 0,
      closeTab: !home || !!host.desktop(),
      prev: state.tabs.length > 1,
      next: state.tabs.length > 1,
      move: !home,
      closeOther: state.tabs.length > (home ? 1 : 2),
      closeRight: state.tabs.at(-1)?.id !== activeTab.id,
    },
    (id) => {
      if (activeTab.id !== stateRef.current.activeTabId) return;
      switch (id) {
        case "newTab":
          return createFromPreset("blank");
        case "mobile":
          return createFromPreset("mobile");
        case "web":
          return createFromPreset("desktop");
        case "newAI":
          return createFromPreset("ai");
        case "ios":
          return openExampleInTab({
            example: "forma-mobile",
            title: "iOS 与 iPadOS 设计系统",
          });
        case "atlas":
          return openExampleInTab({
            example: "mobile-studio",
            edition: "atlas",
            page: "atlas",
            node: "atlas-tablet-root",
            title: "移动设计研究室",
          });
        case "aura":
          return openExampleInTab({
            example: "aura-showcase",
            title: "SaaS 工作台样例",
          });
        case "home":
          return selectHome();
        case "reopenTab":
          return reopenRecentTab();
        case "closeTab":
          if (home) void host.desktop()?.closeCurrentWindow();
          else handleCloseTab(activeTab.id);
          return;
        case "prev":
        case "next":
          return navigate((prev) =>
            switchAdjacentTab(prev, id === "prev" ? -1 : 1),
          );
        case "move":
          return handleOpenInNewWindow(activeTab);
        case "closeOther":
          return closeOtherDesigns(activeTab.id);
        case "closeRight":
          return closeDesignsToRight(activeTab.id);
      }
    },
  );

  return {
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
    closeExternalImport: () => setPendingExternalImport(null),
    completeExternalImport(target: Parameters<typeof openFileInTab>[0]) {
      setPendingExternalImport(null);
      openFileInTab(target);
    },
    isMacDesktop,
    openFileInTab,
    openExampleInTab,
    openDroppedOrSelectedFiles,
    openFileKeys,
    bridgeTabs,
    mountedEditorTabs,
    handleCloseTab,
    handleOpenInNewWindow,
  };
}
