import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { isEditActionEnabled } from "./actions";
import {
  actionMap,
  editorCatalog,
  commandSections,
  workspaceIds,
  type Command,
} from "./command-catalog";
import { useEditorPort } from "./useEditorPort";
import { useDesktopMenu, useWorkspaceCommands } from "./useDesktopMenu";
import { usePanelIntents } from "./usePanelIntent";
import { usePlugins } from "./usePlugins";
import { useInstanceInspector } from "./useInstanceInspector";
import type { useApp } from "./useApp";
import type { Tool } from "./useEditor";
import { addPage, duplicatePage, pageList, removePage } from "../domain/pages";
import {
  ancestors,
  instanceOwner,
  isLocked,
  instanceAncestor,
} from "../domain/tree";
import { localMasters } from "../domain/component-masters";
import { instanceSource } from "../domain/library";
import { inspectNodeForDev } from "../compiler/dev-inspect";
import { exportNodeToSvg } from "../compiler/svg-export";
import { emptyDesignSystem } from "../domain/design-system-schema";

type AppModel = ReturnType<typeof useApp>;
const tools = new Map<string, Tool>([
  ["frameTool", "frame"],
  ["sectionTool", "section"],
  ["sliceTool", "slice"],
  ["textTool", "text"],
  ["rectangle", "rectangle"],
  ["ellipse", "ellipse"],
  ["line", "line"],
  ["polygon", "polygon"],
  ["star", "star"],
  ["pen", "pen"],
  ["selectTool", "select"],
  ["hand", "hand"],
]);
const viewKeys = {
  guides: "showLayoutGuides",
  pixels: "showPixelGrid",
  outline: "outlineMode",
  map: "showMinimap",
  snap: "snapEnabled",
  comments: "showComments",
  rulers: "showRulers",
} as const;
const manager = new Set([
  "libraries",
  "importLib",
  "exportLib",
  "extract",
  "pack",
  "publish",
  "subscribe",
  "codeConnect",
]);
const inspectAreas = new Set([
  "layout",
  "appearance",
  "paint",
  "effects",
  "rotate",
  "variants",
  "typography",
  "fonts",
  "assets.export",
  "studio",
]);
const inspectOnly = new Set([
  "master",
  "css",
  "svg",
  "selectMatching",
  "fitSelection",
]);
const writes = new Set([
  "replace",
  "recover",
  "profile",
  "writeback",
  "chat",
  "pin",
  "studio",
  "vision",
  "direction",
  "insertComponent",
  "template",
  "pageNew",
  "pageCopy",
  "pageRename",
  "pageRemove",
  "resetInstance",
  "detach",
  "flatten",
  "path",
  "crop",
  "promote",
  "flow",
  "addInteraction",
  "image",
  "importTokens",
]);
const editOnly = new Set([
  "assets",
  "tokens",
  "exportTokens",
  "inspector",
  "assistant",
  "memory",
  "skills",
  "prototype",
  "origin",
  "flows",
  "protoVars",
  "compare",
  "layers.rename",
]);
const workspaceFallbacks = new Set(["newTab", "home", "ios", "aura", "atlas"]);
const unavailable = "当前不可用";
function editReason(id: string, e: AppModel["editor"]) {
  if (id === "undo" || id === "redo")
    return id === "undo" ? "没有可撤销的操作" : "没有可重做的操作";
  if (!e.selection.length && actionMap.get(id)?.selection)
    return "请先选择图层";
  if (id === "createComponent" && e.componentUnavailable)
    return e.componentUnavailable;
  if (e.devMode) return "请退出开发检查";
  if (e.hasPreview) return "请先结束预览";
  if (id === "pasteStyle") return "请先复制样式并选择可编辑图层";
  if (id === "distributeX" || id === "distributeY")
    return "请选择至少三个可分布的图层";
  if (id === "outlineText") return "请单选可转轮廓的文字";
  if (id === "outlineStroke") return "请单选有描边且可转轮廓的图层";
  if (id === "wrapSection") return "请选择顶层或同一分区中的图层";
  if (id === "ungroup") return "请选择未锁定的普通编组";
  return "当前选区不支持此操作";
}

export function useEditorCommands(app: AppModel) {
  const { actions: a, editor: e, state: s, refs: r, devMode, tabActive } = app;
  const host = useEditorPort("host");
  const { download } = useEditorPort("files");
  const { requestWorkspaceCommand, workspaceCommandEnabled } =
    useWorkspaceCommands();
  const { goToMaster, detachSelectedInstance, resetVariantOverrides } =
    useInstanceInspector({ editor: e });
  const plugins = usePlugins(
    e,
    tabActive,
    !!(s.busyReason || s.pendingProposal || s.committingProposal),
  );
  const [initialSection, setInitialSection] = useState("");
  const [chooseFlow, setChooseFlow] = useState(false);
  const doc = e.committed;
  const node = e.selected.length === 1 ? e.selected[0] : undefined;
  const selectionKey = JSON.stringify(e.selection);
  const scope = useMemo(
    () => ({}),
    [
      tabActive,
      doc,
      e.documentSession,
      selectionKey,
      devMode,
      e.hasPreview,
      e.editing,
      e.cropping,
      s.busyReason,
      plugins.menuScope,
    ],
  );
  const panelScope = useMemo(
    () => ({}),
    [tabActive, doc, e.documentSession, selectionKey],
  );
  const { request, pending } = usePanelIntents(panelScope);
  const latest = useRef(scope);
  useLayoutEffect(() => {
    latest.current = scope;
    return () => {
      latest.current = {};
    };
  }, [scope]);
  const source = node?.instance ? instanceSource(doc, node) : null;
  const master =
    source?.component.master?.documentId === doc.id
      ? (source.variant.masterNodeId ?? source.component.master.nodeId)
      : null;
  const masters = useMemo(() => localMasters(doc), [doc]);
  const isMaster = !!node && masters.some((m) => m.nodeId === node.id);
  const locked = !!node && isLocked(doc, node.id);
  const inInstance = !!node && !!instanceAncestor(doc, node.id);
  const flows = useMemo(
    () =>
      doc.nodes.filter(
        (n) =>
          n.type === "frame" &&
          n.interaction?.flow &&
          !n.hidden &&
          ancestors(doc, n.id).every((p) => p.type === "section" && !p.hidden),
      ),
    [doc],
  );
  const hasFlows = useMemo(
    () =>
      !!flows.length ||
      doc.pages?.some((p) => p.nodes?.some((n) => n.interaction?.flow)),
    [doc, flows],
  );
  const pages = pageList(doc);
  const frame =
    !!node &&
    node.type === "frame" &&
    ancestors(doc, node.id).every((n) => n.type === "section");
  const editingBlocked = devMode
    ? "请退出开发检查"
    : e.hasPreview
      ? "请先结束预览"
      : undefined;
  const editState = useMemo(() => {
    const result = new Map<string, string | undefined>();
    for (const [id, action] of actionMap)
      result.set(
        id,
        isEditActionEnabled(action.id, { ...e.actionEligibility, doc })
          ? undefined
          : editReason(id, e),
      );
    return result;
  }, [
    doc,
    selectionKey,
    e.hasPreview,
    e.canUndo,
    e.canRedo,
    e.canPasteStyle,
    e.componentUnavailable,
    !!e.smartGrid,
    devMode,
  ]);
  function reason(id: string): string | undefined {
    if (editState.has(id)) return editState.get(id);
    if (workspaceIds.has(id)) {
      if (
        ["ios", "aura", "atlas"].includes(id) &&
        !app.options.onOpenExampleTab &&
        workspaceCommandEnabled(id) === undefined
      )
        return unavailable;
      const enabled = workspaceCommandEnabled(id);
      return enabled || (enabled === undefined && workspaceFallbacks.has(id))
        ? undefined
        : unavailable;
    }
    if (
      (writes.has(id) ||
        manager.has(id) ||
        inspectAreas.has(id) ||
        tools.has(id)) &&
      editingBlocked
    )
      return editingBlocked;
    if (devMode && editOnly.has(id)) return "请退出开发检查";
    if ((inspectAreas.has(id) || inspectOnly.has(id)) && !e.selected.length)
      return "请先选择图层";
    if (
      inspectAreas.has(id) &&
      id !== "assets.export" &&
      e.selected.some((n) => n.type === "section" || n.type === "slice")
    )
      return "请选择普通图层";
    if (
      [
        "resetInstance",
        "detach",
        "path",
        "crop",
        "promote",
        "flow",
        "addInteraction",
        "studio",
      ].includes(id)
    ) {
      if (!node) return "请单选一个图层";
      if (locked || (inInstance && id !== "addInteraction"))
        return "请先解除锁定或选择所属实例";
    }
    switch (id) {
      case "publish":
        return masters.length ? undefined : "请先在本文件创建主组件";
      case "exportLib":
        return Object.keys(doc.libraries ?? {}).length
          ? undefined
          : "当前文件尚未安装组件库";
      case "report":
        return doc.importReport ? undefined : "当前文件无导入报告";
      case "replace":
        return e.protectCache || s.busyReason
          ? "当前文件有未完成的操作"
          : undefined;
      case "inbox":
        return s.showAgentInboxButton ? undefined : "尚无外部任务或连接";
      case "compare":
        return (s.comparison.flow || s.comparison.problem) && !e.hasPreview
          ? undefined
          : "当前文件没有可对照的流程";
      case "inspect":
        return !devMode &&
          (s.busyReason === "ai" ||
            e.hasPreview ||
            s.pendingProposal ||
            s.committingProposal ||
            e.editing ||
            e.cropping)
          ? "请先结束当前编辑或提案"
          : undefined;
      case "annotation":
        if (!devMode && reason("inspect")) return reason("inspect");
        return e.selected.length === 1 ? undefined : "请单选一个图层";
      case "studio":
        return node &&
          ["vector", "text", "group", "section", "slice"].includes(node.type)
          ? "请选择可设置图像填充的图层"
          : undefined;
      case "pageRemove":
        return pages.length > 1 ? undefined : "至少保留一页";
      case "master":
        return master ? undefined : "请选择有本文件主组件的实例";
      case "resetInstance":
      case "detach":
        return node?.instance ? undefined : "请选择组件实例";
      case "variants":
        return isMaster || node?.componentSet || node?.instance
          ? undefined
          : "请选择主组件、组件集或实例";
      case "typography":
      case "fonts":
        return e.selected.every((n) => n.type === "text" || n.type === "button")
          ? undefined
          : "请先选择文字或按钮";
      case "path":
        return node?.type === "vector" && !instanceOwner(doc, node.id)
          ? undefined
          : "请单选可编辑的矢量";
      case "flatten":
        return node?.booleanOperation && !locked && !instanceOwner(doc, node.id)
          ? undefined
          : "请单选可编辑的布尔图形";
      case "crop":
        return node?.image && doc.images?.[node.image.assetId]
          ? undefined
          : "请单选带有图像的图层";
      case "flow":
        return frame ? undefined : "请选择顶层或分区中的画板";
      case "addInteraction":
        return node?.type === "section" || node?.type === "slice"
          ? "分区和切片不参与原型"
          : undefined;
      case "flows":
        return hasFlows ? undefined : "尚未设置流程起点";
      case "playFlow":
        return flows.length ? undefined : "本页尚未设置流程起点";
      case "origin":
        return e.prototypeOrigin?.file === doc.id
          ? undefined
          : "请先从原型面板定位目标";
    }
  }
  function checked(id: string) {
    if (Object.hasOwn(viewKeys, id))
      return s.viewOptions[viewKeys[id as keyof typeof viewKeys]];
    if (id === "inspect") return devMode;
    if (id === "prototype") return !devMode && s.inspectorTab === "prototype";
    const tool = tools.get(id);
    if (tool) return tool === e.tool;
  }
  const items: Command[] = [];
  for (const c of editorCatalog) {
    if (c.id.startsWith("plugin.") || (c.id === "saveAs" && !s.desktopClient))
      continue;
    if (
      workspaceIds.has(c.id) &&
      workspaceCommandEnabled(c.id) === undefined &&
      !workspaceFallbacks.has(c.id)
    )
      continue;
    items.push({ ...c, disabledReason: reason(c.id), checked: checked(c.id) });
  }
  for (const p of plugins.commands)
    items.push({
      ...p,
      category: "插件",
      path: "插件",
      keywords:
        "插件 plugin " +
        p.id +
        " " +
        (editorCatalog.find((c) => c.id === p.id)?.keywords || ""),
    });
  items.sort(
    (a, b) =>
      commandSections.indexOf(a.category) - commandSections.indexOf(b.category),
  );
  function openPalette(section = "", flow = false) {
    setInitialSection(section);
    setChooseFlow(flow);
    a.showCommands();
  }
  function closePalette() {
    setInitialSection("");
    setChooseFlow(false);
    a.hideCommands();
  }
  function left(tab: "agent" | "assets" | "layers") {
    if (!s.showLeft) a.togglePanel("left");
    a.setTab(tab);
  }
  function right(tab: "design" | "prototype") {
    if (!s.showRight) a.togglePanel("right");
    a.setInspectorTab(tab);
  }
  function reveal(selector: string) {
    requestAnimationFrame(() => {
      if (scope !== latest.current || !tabActive) return;
      const target = r.appRef.current?.querySelector<HTMLElement>(selector);
      if (!target) return;
      for (
        let p = target.parentElement;
        p && p !== r.appRef.current;
        p = p.parentElement
      )
        if (p instanceof HTMLDetailsElement) p.open = true;
      target.scrollIntoView({ block: "nearest" });
      const control = target.matches("input,button,select,textarea")
        ? target
        : target.querySelector<HTMLElement>(
            "input:not(:disabled):not([type=hidden]),button:not(:disabled),select:not(:disabled),textarea",
          );
      control?.focus({ preventScroll: true });
    });
  }
  const handlers: Record<string, () => void> = {
    theme: () => a.setUiTheme(s.uiTheme === "dark" ? "light" : "dark"),
    models: a.openModelConfig,
    connections: a.openIntegrations,
    newTab: a.createBlankDesign,
    home: a.openHome,
    open: () => a.showFileChooser(),
    ios: () => app.options.onOpenExampleTab?.({ example: "forma-mobile" }),
    aura: () => app.options.onOpenExampleTab?.({ example: "aura-showcase" }),
    atlas: () =>
      app.options.onOpenExampleTab?.({
        example: "mobile-studio",
        edition: "atlas",
        page: "atlas",
        node: "atlas-tablet-root",
      }),
    recent: () => {
      if (r.fileMenu.current) r.fileMenu.current.open = true;
      a.setFileMenuOpen(true);
      reveal(".file-menu-submenu > button");
    },
    browse: () => a.setFilesOpen(true),
    save: () => void a.handleSaveNative(false),
    saveAs: () => void a.handleSaveNative(true),
    copyFile: a.downloadCurrentDesign,
    replace: () => a.showFileChooser("replace"),
    report: () => a.setShowImportReport(true),
    recover: a.recoverSavedVersion,
    backup: a.downloadRecoveryData,
    profile: () => a.setProfileOpen(true),
    batch: () => a.setBatchExportOpen(true),
    "project.scene": a.exportSelectionProject,
    "project.all": a.exportFileProject,
    css: () => copy("css"),
    svg: () => copy("svg"),
    find: () => {
      left("layers");
      reveal('[aria-label="搜索图层"]');
    },
    chat: a.openInlineAgent,
    pin: () => a.setPinToolActive(true),
    direction: a.toggleStyleSliders,
    vision: () => a.openSketchReconstructModal(node),
    search: () => openPalette(),
    zoomIn: () => e.api.current?.zoom(1.2),
    zoomOut: () => e.api.current?.zoom(1 / 1.2),
    layers: () => left("layers"),
    inspector: () => right("design"),
    reviews: () => a.setCommentsOpen(true),
    inbox: () => a.setInboxOpen(true),
    assistant: a.openFullChat,
    memory: () => {
      a.openFullChat();
      request("memory");
    },
    skills: () => {
      a.openFullChat();
      request("skills");
    },
    panels: a.toggleAllUI,
    image: () =>
      r.appRef.current
        ?.querySelector<HTMLInputElement>("[data-insert-image]")
        ?.click(),
    pageNew: () => {
      left("layers");
      e.importDocument(addPage(doc, "页面 " + (pages.length + 1)));
      e.setSelection([]);
    },
    pageCopy: () => {
      left("layers");
      e.importDocument(duplicatePage(doc));
      e.setSelection([]);
    },
    pageRemove: () => {
      left("layers");
      e.importDocument(removePage(doc));
      e.setSelection([]);
    },
    pageRename: () => {
      left("layers");
      request("pageRename");
    },
    master: () => goToMaster(master),
    resetInstance: () => node && resetVariantOverrides(node),
    detach: () => node && detachSelectedInstance(node),
    flatten: () => node && e.apply([{ type: "flattenBoolean", id: node.id }]),
    path: () => {
      e.setTool("select");
      e.setEditing(node!.id);
    },
    crop: () => {
      e.setTool("select");
      e.setEditing(null);
      e.setCropping(node!.id);
    },
    flipX: () => e.flipSelection("x"),
    flipY: () => e.flipSelection("y"),
    assets: () => left("assets"),
    insertComponent: () => {
      left("assets");
      request("insertComponent");
    },
    template: () => {
      left("assets");
      request("template");
    },
    tokens: () => a.openDesignSystem(),
    importTokens: () => {
      a.openDesignSystem();
      request("importTokens");
    },
    exportTokens: () =>
      download(
        "forma-design-system.json",
        JSON.stringify(
          {
            format: "forma/design-system",
            version: 1,
            system: doc.designSystem ?? emptyDesignSystem(),
          },
          null,
          2,
        ),
      ),
    promote: () => a.setPromoteModalOpen(true),
    prototype: () =>
      right(s.inspectorTab === "prototype" ? "design" : "prototype"),
    flows: () => {
      right("prototype");
      request("flows");
      reveal(".prototype-flows");
    },
    flow: () => {
      right("prototype");
      reveal('[aria-label="流程名称"]');
    },
    addInteraction: () => {
      right("prototype");
      request("addInteraction");
    },
    protoVars: () => a.openDesignSystem("variables"),
    origin: () => {
      right("prototype");
      request("origin");
    },
    play: a.playPrototype,
    playFlow: () => {
      if (flows.length === 1) a.playFlow(flows[0].id);
      else openPalette("", true);
    },
    inspect: a.toggleDevMode,
    annotation: () => {
      if (!devMode) a.toggleDevMode();
      else if (!s.showRight) a.togglePanel("right");
      request("annotation");
    },
    code: a.openFullCode,
    compare: s.comparison.show,
    lint: () => a.setLintOpen(true),
    update: () => r.projectFile.current?.click(),
    writeback: a.chooseWritebackSource,
    shortcuts: a.showHelp,
    notes: a.showReleaseNotes,
  };
  function copy(format: "css" | "svg") {
    const id = e.selected[0].id;
    const text =
      format === "css"
        ? inspectNodeForDev(e.doc, id, "px").snippets.css
        : exportNodeToSvg(e.doc, id, 1);
    void host.writeClipboard(text).catch(() => {
      if (latest.current === scope) e.setError("无法写入剪贴板");
    });
  }
  function run(id: string) {
    if (!tabActive || latest.current !== scope || e.isReplacingFile()) return;
    if (chooseFlow && id.startsWith("flow:")) {
      const flow = flows.find((f) => "flow:" + f.id === id);
      if (flow) a.playFlow(flow.id);
      return;
    }
    const command = items.find((c) => c.id === id);
    if (!command || command.disabledReason) return;
    if (id.startsWith("plugin.")) {
      plugins.run(id);
      return;
    }
    if (workspaceIds.has(id) && requestWorkspaceCommand(id)) return;
    const action = actionMap.get(id);
    if (action) {
      e.perform(action.id);
      return;
    }
    const tool = tools.get(id);
    if (tool) {
      e.setTool(tool);
      e.api.current?.focus();
      return;
    }
    if (Object.hasOwn(viewKeys, id)) {
      const key = viewKeys[id as keyof typeof viewKeys];
      a.toggleViewOption(key, !s.viewOptions[key]);
      return;
    }
    if (manager.has(id)) {
      left("assets");
      a.setLibraryManagerOpen(true);
      if (id !== "libraries") request(id);
      return;
    }
    if (inspectAreas.has(id)) {
      if (e.tool === "frame") e.setTool("select");
      right("design");
      if (id === "studio") request("studio");
      reveal('[data-inspector-area~="' + id + '"]');
      return;
    }
    if (Object.hasOwn(handlers, id)) e.attempt(handlers[id]);
    else e.setError("当前工作台不支持此命令");
  }
  const desktopEntries = items
    .filter((c) => !workspaceIds.has(c.id))
    .map(({ id, checked, disabledReason, label }) => ({
      id,
      enabled: !disabledReason,
      checked,
      ...(id.startsWith("plugin.") ? { label } : {}),
    }));
  useDesktopMenu(tabActive, desktopEntries, run, scope);
  const flowCommands: Command[] = chooseFlow
    ? flows.map((n) => ({
        id: "flow:" + n.id,
        label: n.interaction!.flow + " · " + n.name,
        category: "流程起点",
        path: "原型 › 从流程起点预览",
        keywords: n.name,
      }))
    : [];
  return {
    items: chooseFlow ? flowCommands : items.filter((c) => c.id !== "search"),
    run,
    closePalette,
    initialSection,
    chooseFlow,
    openPlugins: () => openPalette("插件"),
    plugins,
    pending,
  };
}
