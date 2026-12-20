import {
  buildLibraryManifest,
  generateLibraryPlaybook,
} from "../agent/library-intelligence";
import { useEditorPort } from "./useEditorPort";
import type {
  Subscription,
  WorkspaceAiGuideUpdateResult,
  WorkspaceLibraryRecord,
} from "../application/ports/libraries";
import type { ImportJob } from "../application/ports/assets";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BUILTIN_LIBRARIES,
  BUILTIN_LIBRARY_IDS,
  type BuiltinLibraryEntry,
} from "../design-system/catalog";
import { installLibrary } from "../domain/library";
import { integrateLibrarySystem } from "../domain/library-design-system";
import type { DesignDocument } from "../domain/document";
import {
  allLibraryInstanceCounts,
  countLibraryInstances,
  packageDocumentAsLibrary,
} from "../domain/library-packaging";
import type {
  ComponentLibrary,
  LibraryAiGuide,
} from "../domain/library-schema";

import type { CodeConnectScanResult } from "../application/ports/agent";
import { useModalDialog } from "./useModalDialog";
import type { EditorController } from "./useEditor";

// A file can contain only the official components that have been inserted.
export function browsableLibrary(
  entry: BuiltinLibraryEntry,
  doc: DesignDocument,
): ComponentLibrary {
  const installed = doc.libraries?.[entry.id];
  if (!installed) return entry.library;
  if (installed.revision !== entry.library.revision) return installed;
  const ids = new Set(installed.components.map((c) => c.id));
  const missing = entry.library.components.filter((c) => !ids.has(c.id));
  if (!missing.length) return installed;
  const extra = integrateLibrarySystem(
    { ...doc, designSystem: installed.designSystem },
    { ...entry.library, components: missing },
  );
  return {
    ...installed,
    designSystem: extra.system,
    components: [...installed.components, ...extra.library.components],
  };
}

export type ManagerProps = {
  editor: EditorController;
  enabledIds: string[];
  onEnabledChange: (ids: string[]) => void;
  close: () => void;
  onFoundations: (id: string) => void;
  onImportLibrary: (lib: ComponentLibrary) => void;
  onReviewLibrary: (lib: ComponentLibrary) => void;
  onSubscriptionsChange: () => void;
};

type Notice = { message: string; error?: boolean };

export function guideSaveNotice(
  name: string,
  res: WorkspaceAiGuideUpdateResult,
  editorError?: string,
): Notice {
  let message = `已应用「${name}」AI 说明书到当前文档`;
  if (res.status === "updated") message += "（工作区已同步）";
  if (res.status === "conflict")
    message = `已应用到当前文档；工作区中已有更新版本 r${res.currentRevision}，未覆盖工作区副本`;
  if (res.status === "error")
    message = "已应用到当前文档；工作区同步失败：" + res.message;
  if (editorError) message += "；" + editorError;
  return {
    message,
    error:
      Boolean(editorError) ||
      res.status === "conflict" ||
      res.status === "error",
  };
}

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const tabNames = [
  ["builtin", "官方体系"],
  ["custom", "本文件与自定义"],
  ["subscriptions", "在线订阅"],
] as const;

type Tab = (typeof tabNames)[number][0];

export function useLibraryManagerModal(props: ManagerProps) {
  const { downloadLibrary, updateWorkspaceLibraryAiGuide } =
    useEditorPort("libraries");

  const { editor: e, enabledIds, onEnabledChange, close } = props;
  const [tab, setTab] = useState<Tab>("builtin");
  const [guideId, setGuideId] = useState("");
  const returnGuideFocusId = useRef("");
  const modal = useModalDialog(true, () =>
    guideId ? setGuideId("") : close(),
  );
  useLayoutEffect(() => {
    if (guideId || !returnGuideFocusId.current) return;
    modal.current
      ?.querySelector<HTMLButtonElement>(
        `button[data-guide-trigger="${CSS.escape(returnGuideFocusId.current)}"]`,
      )
      ?.focus();
    returnGuideFocusId.current = "";
  }, [guideId, modal]);
  const guideLibrary = useMemo(() => {
    if (!guideId) return;
    const entry =
      tab === "builtin" &&
      BUILTIN_LIBRARIES.find((item) => item.id === guideId);
    return entry ? browsableLibrary(entry, e.doc) : e.doc.libraries?.[guideId];
  }, [guideId, tab, e.doc.libraries]);
  function openGuide(id: string) {
    setNotice(undefined);
    returnGuideFocusId.current = id;
    setGuideId(id);
  }
  const [notice, setNotice] = useState<Notice>();
  const counts = useMemo(() => allLibraryInstanceCounts(e.doc), [e.doc]);
  const selectTab = (next: Tab) => {
    returnGuideFocusId.current = "";
    setGuideId("");
    setTab(next);
    setNotice(undefined);
  };
  function toggle(entry: BuiltinLibraryEntry, enabled: boolean) {
    try {
      const current = e.historyRef.current.present;
      const installed = current.libraries?.[entry.id];
      const count = countLibraryInstances(current, entry.id);
      if (enabled) {
        const complete = browsableLibrary(entry, current);
        if (complete !== installed)
          e.apply([
            {
              type: "putLibrary",
              library: installed
                ? complete
                : installLibrary(current, entry.library),
            },
          ]);
      }
      const hasAnnotations =
        Boolean(installed?.aiGuide) ||
        installed?.components.some(
          (c) => c.assetTier !== undefined || c.aiHints !== undefined,
        );
      if (!enabled && !count && installed && !hasAnnotations)
        e.apply([{ type: "removeLibrary", libraryId: entry.id }]);
      onEnabledChange(
        enabled
          ? [...enabledIds, entry.id]
          : enabledIds.filter((id) => id !== entry.id),
      );
      setNotice(
        !enabled && count
          ? { message: `画布仍有 ${count} 个实例，已隐藏浏览并保留实例定义` }
          : !enabled && hasAnnotations
            ? { message: "已保留你编辑的 AI 说明书与标注，重新启用后自动恢复" }
            : undefined,
      );
    } catch (err) {
      setNotice({ error: true, message: errorText(err) });
    }
  }
  async function saveGuide(guide: LibraryAiGuide) {
    const current = e.historyRef.current.present;
    const entry =
      tab === "builtin" &&
      BUILTIN_LIBRARIES.find((item) => item.id === guideId);
    const lib = entry
      ? browsableLibrary(entry, current)
      : current.libraries?.[guideId];
    if (!lib || current.id !== e.doc.id)
      throw Error("组件库已移除或文件已切换");
    const aiGuide = { ...lib.aiGuide, ...guide };
    e.apply([{ type: "putLibrary", library: { ...lib, aiGuide } }]);
    if (entry && !current.libraries?.[lib.id] && !enabledIds.includes(lib.id))
      onEnabledChange([...enabledIds, lib.id]);
    const res = await updateWorkspaceLibraryAiGuide(
      lib.id,
      lib.revision,
      aiGuide,
    );
    return guideSaveNotice(lib.name, res, e.error);
  }
  const downloadBuiltin = (entry: (typeof BUILTIN_LIBRARIES)[number]) =>
    downloadLibrary(browsableLibrary(entry, e.doc));
  const handleTabs = (
    i: number,
    ev: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    const target =
      ev.key === "ArrowRight"
        ? (i + 1) % 3
        : ev.key === "ArrowLeft"
          ? (i + 2) % 3
          : ev.key === "Home"
            ? 0
            : ev.key === "End"
              ? 2
              : -1;
    if (target < 0) return;
    ev.preventDefault();
    selectTab(tabNames[target][0]);
    ev.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("button")
      [target].focus();
  };

  return {
    handleTabs,
    props,
    e,
    enabledIds,
    close,
    tab,
    setGuideId,
    modal,
    guideLibrary,
    openGuide,
    notice,
    setNotice,
    counts,
    selectTab,
    toggle,
    saveGuide,
    downloadBuiltin,
  };
}

export type CustomLibrariesProps = ManagerProps & {
  counts: Record<string, number>;
  openGuide: (id: string) => void;
  notify: (notice: Notice | undefined) => void;
};
export function useCustomLibraries({
  editor: e,
  counts,
  enabledIds,
  onEnabledChange,
  onImportLibrary,
  openGuide,
  notify,
}: CustomLibrariesProps) {
  const {
    readLibraryFile,
    downloadLibrary,
    listWorkspaceLibraries,
    saveWorkspaceLibrary,
    deleteWorkspaceLibrary,
  } = useEditorPort("libraries");
  const { extractLibrary, loadFonts } = useEditorPort("assets");
  const { scanCodeConnectRepo, scanCodeConnectBrowserFiles } =
    useEditorPort("agent");
  const host = useEditorPort("host");

  const [records, setRecords] = useState<WorkspaceLibraryRecord[]>([]);
  const [stage, setStage] = useState("");
  const [packageName, setPackageName] = useState(
    e.doc.name.slice(0, 196) + " 组件库",
  );
  const [includeImported, setIncludeImported] = useState(false);
  const [publishing, setPublishing] = useState("");
  const [codeConnectOpen, setCodeConnectOpen] = useState(false);
  const [codeConnectBusy, setCodeConnectBusy] = useState(false);
  const [codeConnectError, setCodeConnectError] = useState("");
  const [codeConnectResult, setCodeConnectResult] =
    useState<CodeConnectScanResult | null>(null);
  const json = useRef<HTMLInputElement>(null),
    design = useRef<HTMLInputElement>(null);
  const worker = useRef<ImportJob | null>(null);
  const life = useRef(new AbortController());
  const refreshVersion = useRef(0);
  const scanRequestIdRef = useRef(0);
  async function refresh() {
    const version = ++refreshVersion.current;
    const next = await listWorkspaceLibraries();
    if (!life.current.signal.aborted && refreshVersion.current === version)
      setRecords(next);
  }
  useEffect(() => {
    life.current = new AbortController();
    void refresh();
    return () => {
      life.current.abort();
      worker.current?.cancel();
      worker.current = null;
    };
  }, []);
  async function run(action: () => Promise<void>) {
    notify(undefined);
    try {
      await action();
    } catch (err) {
      if (!life.current.signal.aborted)
        notify({ error: true, message: errorText(err) });
    }
  }
  function cancelExtraction() {
    worker.current?.cancel();
    worker.current = null;
    setStage("");
  }
  async function importJson(file: File) {
    const parsed = await readLibraryFile(file);
    if (life.current.signal.aborted) return;
    onImportLibrary(parsed);
    await saveWorkspaceLibrary(parsed, "json");
    await refresh();
    if (!life.current.signal.aborted)
      notify({
        message: `已导入并保存「${parsed.name}」 · ${parsed.components.length} 组件`,
      });
  }
  function extract(file: File) {
    cancelExtraction();
    setStage("正在读取 " + file.name);
    const job = extractLibrary(
      file,
      (data) => {
        if (worker.current !== job) return;
        if ("stage" in data) {
          setStage(data.stage);
          return;
        }
        if ("error" in data) {
          cancelExtraction();
          notify({ message: data.error, error: true });
          return;
        }
        job.cancel();
        setStage("正在载入字体与组件");
        void run(async () => {
          try {
            await loadFonts(data.library.fonts);
            if (worker.current !== job || life.current.signal.aborted) return;
            worker.current = null;
            setStage("");
            onImportLibrary(data.library);
            await saveWorkspaceLibrary(
              data.library,
              data.format === "Figma" ? "figma" : "sketch",
            );
            await refresh();
            if (!life.current.signal.aborted)
              notify({
                message: `已提取并保存「${data.library.name}」 · ${data.componentCount} 组件 · ${data.variantCount} 变体${data.issueCount ? " · " + data.issueCount + " 条导入提示" : ""}`,
              });
          } finally {
            if (worker.current === job) cancelExtraction();
          }
        });
      },
      (message) => {
        if (worker.current === job) {
          cancelExtraction();
          notify({ error: true, message: message || "原稿读取失败" });
        }
      },
    );
    worker.current = job;
  }
  function remove(lib: ComponentLibrary) {
    const users = countLibraryInstances(e.historyRef.current.present, lib.id);
    if (users) {
      notify({ error: true, message: `画布仍有 ${users} 个实例正在使用此库` });
      return;
    }
    e.attempt(() => {
      e.apply([{ type: "removeLibrary", libraryId: lib.id }]);
      if (BUILTIN_LIBRARY_IDS.has(lib.id))
        onEnabledChange(enabledIds.filter((id) => id !== lib.id));
      notify({ message: "已移除「" + lib.name + "」" });
    });
  }
  async function runCodeConnectScan(
    existingLibraryId: string | undefined,
    task: (
      existingLibrary: ComponentLibrary | undefined,
    ) => CodeConnectScanResult | Promise<CodeConnectScanResult>,
  ) {
    const requestId = ++scanRequestIdRef.current;
    setCodeConnectBusy(true);
    setCodeConnectError("");
    setCodeConnectResult(null);
    try {
      const existingLibrary = existingLibraryId
        ? (e.historyRef?.current?.present?.libraries ?? e.doc.libraries)?.[
            existingLibraryId
          ]
        : undefined;
      const next = await task(existingLibrary);
      if (
        !life.current.signal.aborted &&
        scanRequestIdRef.current === requestId
      ) {
        setCodeConnectResult(next);
      }
    } catch (err) {
      if (
        !life.current.signal.aborted &&
        scanRequestIdRef.current === requestId
      ) {
        setCodeConnectError(errorText(err));
      }
    } finally {
      if (
        !life.current.signal.aborted &&
        scanRequestIdRef.current === requestId
      ) {
        setCodeConnectBusy(false);
      }
    }
  }

  function handleScanRepo(input: {
    repoPath: string;
    importPrefix?: string;
    libraryName?: string;
    existingLibraryId?: string;
  }) {
    return runCodeConnectScan(input.existingLibraryId, (existingLibrary) =>
      scanCodeConnectRepo({
        repoPath: input.repoPath,
        importPrefix: input.importPrefix,
        libraryName: input.libraryName,
        existingLibrary,
      }),
    );
  }

  function handleScanFiles(input: {
    files: Array<{ path: string; content: string }>;
    importPrefix?: string;
    libraryName?: string;
    existingLibraryId?: string;
  }) {
    return runCodeConnectScan(input.existingLibraryId, (existingLibrary) =>
      scanCodeConnectBrowserFiles({
        files: input.files,
        importPrefix: input.importPrefix,
        libraryName: input.libraryName,
        existingLibrary,
      }),
    );
  }

  const installed = Object.values(e.doc.libraries ?? {});
  const publishDocumentLibrary = () =>
    void run(async () => {
      const lib = packageDocumentAsLibrary(e.historyRef.current.present, {
        name: packageName.trim(),
        includeImportedLibraries: includeImported,
      });
      await saveWorkspaceLibrary(lib, "packaged");
      await refresh();
      if (!life.current.signal.aborted)
        notify({
          message: `已打包「${lib.name}」 · ${lib.components.length} 组件，可从工作区导出 JSON`,
        });
    });
  const downloadLocal = (lib: ComponentLibrary) => downloadLibrary(lib);
  const saveLocal = (lib: ComponentLibrary, local: boolean) =>
    void run(async () => {
      await saveWorkspaceLibrary(
        lib,
        records.find((r) => r.id === lib.id)?.sourceKind ??
          (local ? "packaged" : "json"),
      );
      await refresh();
      if (!life.current.signal.aborted)
        notify({
          message: "已保存「" + lib.name + "」至工作区",
        });
    });
  const installWorkspaceLibrary = (r: WorkspaceLibraryRecord) =>
    void run(async () => {
      await loadFonts(r.library.fonts);
      if (!life.current.signal.aborted) {
        onImportLibrary(r.library);
        notify({ message: "已启用「" + r.name + "」" });
      }
    });
  const downloadWorkspaceLibrary = (r: WorkspaceLibraryRecord) =>
    downloadLibrary(r.library);
  const removeWorkspaceLibrary = (r: WorkspaceLibraryRecord) =>
    void run(async () => {
      await deleteWorkspaceLibrary(r.id);
      await refresh();
      if (!life.current.signal.aborted)
        notify({ message: "已从工作区删除「" + r.name + "」" });
    });
  const installConnectedLibrary = (lib: ComponentLibrary) => {
    void run(async () => {
      await loadFonts(lib.fonts);
      if (life.current.signal.aborted) return;
      onImportLibrary(lib);
      let workspaceSuffix = "";
      try {
        await saveWorkspaceLibrary(lib, "json");
        await refresh();
      } catch (persistErr) {
        if (host.hasDatabase()) {
          workspaceSuffix = `（工作区保存失败：${errorText(persistErr)}）`;
        }
      }
      if (!life.current.signal.aborted) {
        setCodeConnectOpen(false);
        notify({
          message: `已同步 Code Connect 组件库「${lib.name}」 · ${lib.components.length} 组件${workspaceSuffix}`,
        });
      }
    });
  };
  const importLibrarySelection = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (file) void run(() => importJson(file));
  };
  const extractLibrarySelection = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (file) void run(async () => extract(file));
  };

  return {
    e,
    state: {
      counts,
      records,
      stage,
      packageName,
      includeImported,
      publishing,
      codeConnectOpen,
      codeConnectBusy,
      codeConnectError,
      codeConnectResult,
      installed,
    },
    actions: {
      openCodeConnect() {
        setCodeConnectError("");
        setCodeConnectOpen(true);
      },

      importLibrarySelection,
      extractLibrarySelection,
      openGuide,
      setPackageName,
      setIncludeImported,
      setPublishing,
      setCodeConnectOpen,
      setCodeConnectError,
      refresh,
      cancelExtraction,
      remove,
      handleScanRepo,
      handleScanFiles,
      publishDocumentLibrary,
      downloadLocal,
      saveLocal,
      installWorkspaceLibrary,
      downloadWorkspaceLibrary,
      removeWorkspaceLibrary,
      installConnectedLibrary,
    },
    refs: { json, design },
  };
}

export type OnlineLibrariesProps = Pick<
  ManagerProps,
  "editor" | "onReviewLibrary" | "onImportLibrary" | "onSubscriptionsChange"
>;
export function useOnlineLibraries({
  editor: e,
  onReviewLibrary,
  onImportLibrary,
  onSubscriptionsChange,
}: OnlineLibrariesProps) {
  const { subscriptions, fetchLibrary, saveSubscription } =
    useEditorPort("libraries");
  const { loadFonts } = useEditorPort("assets");

  const docId = e.doc.id;
  const [links, setLinks] = useState(() => subscriptions(docId));
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<
    Record<string, { library?: ComponentLibrary; message?: string }>
  >({});
  const life = useRef(new AbortController());
  async function check(link: Subscription, signal: AbortSignal) {
    setResults((old) => ({ ...old, [link.id]: { message: "检查中…" } }));
    try {
      const library = await fetchLibrary(link.url, signal);
      if (library.id !== link.id) throw Error("此地址已改为另一组件库");
      if (!signal.aborted)
        setResults((old) => ({ ...old, [link.id]: { library } }));
    } catch (err) {
      if (!signal.aborted)
        setResults((old) => ({
          ...old,
          [link.id]: { message: "检查失败 · " + errorText(err) },
        }));
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    life.current = controller;
    for (const link of subscriptions(docId))
      void check(link, controller.signal);
    return () => controller.abort();
  }, [docId]);
  async function subscribeLibrary() {
    const signal = life.current.signal;
    setBusy(true);
    setError("");
    try {
      const url = new URL(address.trim()).href;
      const library = await fetchLibrary(url, signal);
      await loadFonts(library.fonts);
      if (signal.aborted || e.historyRef.current.present.id !== docId) return;
      if (!e.historyRef.current.present.libraries?.[library.id])
        onImportLibrary(library);
      setLinks(
        saveSubscription(docId, library.id, {
          id: library.id,
          name: library.name,
          url,
        }),
      );
      setResults((old) => ({ ...old, [library.id]: { library } }));
      setAddress("");
      onSubscriptionsChange();
    } catch (err) {
      if (!signal.aborted) setError(errorText(err));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  const installOnlineLibrary = async (lib: ComponentLibrary) => {
    try {
      await loadFonts(lib.fonts);
      if (!life.current.signal.aborted) onReviewLibrary(lib);
    } catch (err) {
      if (!life.current.signal.aborted) setError(errorText(err));
    }
  };
  const removeSubscription = (link: Subscription) => {
    try {
      setLinks(saveSubscription(docId, link.id));
      onSubscriptionsChange();
    } catch (err) {
      setError(errorText(err));
    }
  };
  return {
    e,
    links,
    address,
    setAddress,
    busy,
    error,
    results,
    life,
    check,
    subscribeLibrary,
    installOnlineLibrary,
    removeSubscription,
  };
}

export type LibraryPlaybookEditorProps = {
  library: ComponentLibrary;
  back: () => void;
  editorError: string;
  save: (guide: LibraryAiGuide) => Promise<Notice>;
};
export function useLibraryPlaybookEditor({
  library,
  back,
  editorError,
  save,
}: LibraryPlaybookEditorProps) {
  const { manifest, aiGuide } = useMemo(
    () =>
      library.aiGuide?.playbookMarkdown !== undefined
        ? { manifest: buildLibraryManifest(library), aiGuide: library.aiGuide }
        : generateLibraryPlaybook(library),
    [library],
  );
  const [draft, setDraft] = useState(aiGuide);
  const [notice, setNotice] = useState<Notice>();
  const [saving, setSaving] = useState(false);
  const savePlaybook = async () => {
    if (saving) return;
    setSaving(true);
    try {
      setNotice(await save(draft));
    } catch (err) {
      setNotice({ error: true, message: errorText(err) });
    } finally {
      setSaving(false);
    }
  };
  const { page, block, component } = manifest.tierCounts;
  function generateGuide() {
    const next = generateLibraryPlaybook(library, {
      ...library.aiGuide,
      playbookMarkdown: draft.playbookMarkdown,
    });
    setDraft({ ...library.aiGuide, ...next.aiGuide });
    setNotice({ message: "已刷新资产清单" });
  }
  return {
    editPlaybook(value: string) {
      setDraft({ ...draft, playbookMarkdown: value });
      setNotice(undefined);
    },

    generateGuide,
    library,
    back,
    editorError,
    manifest,
    draft,
    setDraft,
    notice,
    setNotice,
    saving,
    savePlaybook,
    page,
    block,
    component,
  };
}

export type ExpandedPublisherProps = { library: ComponentLibrary };
export function useExpandedPublisher({ library }: ExpandedPublisherProps) {
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const details = container.current?.querySelector("details");
    if (details) details.open = true;
  }, []);
  return { library, container };
}
