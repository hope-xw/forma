import { usePanelIntent } from "./usePanelIntent";
import { hasGlass } from "./useAssetPreview";
import { templatePreview } from "./useTemplatePreviewDialog";
import type { KitTypographySpec } from "../design-system/kit-builder";
import { useEditorPort } from "./useEditorPort";
import { extractComponentManifest } from "../domain/library-intelligence";
import { useModalDialog } from "./useModalDialog";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BUILTIN_LIBRARIES,
  BUILTIN_LIBRARY_IDS,
  BUILTIN_TEMPLATES,
  DEFAULT_ENABLED_BUILTIN_IDS,
  findBuiltinEntry,
  planFoundationColor,
  createBuiltinTemplate,
  type Appearance,
  type BuiltinLibraryEntry,
} from "../design-system/catalog";
import { createNode, type DesignDocument } from "../domain/document";
import { browsableLibrary } from "./useLibraryManagerModal";
import { instantiateComponent, installLibrary } from "../domain/library";
import type {
  ComponentLibrary,
  ComponentVariant,
  LibraryComponent,
} from "../domain/library-schema";
import { insertionParent, isLocked } from "../domain/tree";
import { layoutBounds } from "../domain/geometry";
import type { EditorController } from "./useEditor";

const builtinTokenIds = new Set(
  BUILTIN_LIBRARIES.flatMap((entry) => Object.keys(entry.tokens)),
);

function preferredIds(
  doc: DesignDocument,
  getEnabledBuiltinLibraries: import("../application/ports/libraries").LibraryPort["getEnabledBuiltinLibraries"],
) {
  const installedBuiltinIds = Object.keys(doc.libraries ?? {}).filter((id) =>
    BUILTIN_LIBRARY_IDS.has(id),
  );
  return getEnabledBuiltinLibraries(
    doc.id,
    installedBuiltinIds,
    DEFAULT_ENABLED_BUILTIN_IDS,
  ).filter((id) => BUILTIN_LIBRARY_IDS.has(id));
}

// A preference changed alongside a library transaction follows that definition
// through undo/redo. Hiding a library with live instances stays independent.
const installationPreferences = new WeakMap<
  EditorController["historyRef"],
  Map<string, Set<string>>
>();

export const templatePlatforms = {
  ios: "iOS",
  android: "Android",
  "web-enterprise": "Web 中后台",
  "web-modern": "现代 Web",
};

export const phoneFilter = "iOS 手机";
export const tabletFilter = "iPadOS 平板";
export const glassFilter = "液态玻璃";
const glassKeywords = "液态玻璃 Liquid Glass";
const glassQuery = /玻璃|液态|glass|liquid/i;
function mobileDevice(id: string) {
  if (id.startsWith("ipad-") || ["menu-bar", "window", "sidebar"].includes(id))
    return tabletFilter;
  if (
    [
      "ios-mail-row",
      "ios-search-bar",
      "ios-home-folder",
      "ios-app-icon",
      "ios-app-badge",
      "ios-home-search",
    ].includes(id)
  )
    return "shared";
  if (
    id.startsWith("ios-") ||
    [
      "navigation",
      "status-bar",
      "home-indicator",
      "keyboard",
      "tab-bar",
    ].includes(id)
  )
    return phoneFilter;
  return "shared";
}

function filterComponents(
  library: ComponentLibrary,
  category: string,
  query: string,
) {
  const mobile = findBuiltinEntry(library.id)?.platform === "ios";
  const device = category === phoneFilter || category === tabletFilter;
  const results = library.components.filter((c) => {
    const supported = mobile ? mobileDevice(c.id) : undefined;
    if (device) {
      if (supported !== "shared" && supported !== category) return false;
    } else if (category === glassFilter) {
      if (c.category !== category && !c.variants.some(hasGlass)) return false;
    } else if (category !== "全部" && category !== c.category) return false;
    const keywords = mobile
      ? [
          supported !== tabletFilter ? "iOS 手机 iPhone" : "",
          supported !== phoneFilter ? "iPadOS 平板" : "",
        ].join(" ")
      : "";
    return matchesSearch(
      query,
      [
        c.name,
        c.category,
        c.description,
        c.id,
        keywords,
        query.trim() && c.variants.some(hasGlass) ? glassKeywords : "",
      ].join(" "),
    );
  });
  // Dedicated controls above shared primitives, retaining the authored order.
  if (mobile && device)
    results.sort(
      (a, b) =>
        Number(mobileDevice(b.id) === category) -
        Number(mobileDevice(a.id) === category),
    );
  return results;
}

function matchesSearch(query: string, text: string) {
  const haystack = text.toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

// Keep card dimensions and keyboard navigation stable while only mounting
// native canvas layers near the scroll viewport.
export function usePreviewStage() {
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(entries[entries.length - 1].isIntersecting);
      },
      { root: el.closest(".assets-list"), rootMargin: "120px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { stage, visible };
}

export function useTemplatePreview(id: string, appearance: Appearance) {
  const { stage, visible } = usePreviewStage();
  return {
    stage,
    preview: visible ? templatePreview(id, appearance) : undefined,
  };
}
export type AssetsPanelProps = {
  editor: EditorController;
  managerOpen: boolean;
  setManagerOpen: (open: boolean) => void;
  onPromoteModule?(): void;
  onOpenMobileExample?(): void;
};
export function useAssetsPanel({
  editor: e,
  managerOpen,
  setManagerOpen,
  onPromoteModule,
  onOpenMobileExample,
}: AssetsPanelProps) {
  const {
    getEnabledBuiltinLibraries,
    setEnabledBuiltinLibraries,
    readLibraryFile,
    downloadLibrary,
  } = useEditorPort("libraries");

  const [preferred, setPreferred] = useState(() =>
    preferredIds(e.doc, getEnabledBuiltinLibraries),
  );
  const [coupled] = useState(() => {
    const files =
      installationPreferences.get(e.historyRef) ??
      new Map<string, Set<string>>();
    installationPreferences.set(e.historyRef, files);
    const ids = files.get(e.doc.id) ?? new Set<string>();
    files.set(e.doc.id, ids);
    return ids;
  });
  const enabledIds = useMemo(() => {
    const ids = new Set(preferred);
    for (const id of coupled) {
      if (e.committed.libraries?.[id]) ids.add(id);
      else ids.delete(id);
    }
    return [...ids];
  }, [preferred, coupled, e.committed.libraries]);
  const latestEnabled = useRef(enabledIds);
  latestEnabled.current = enabledIds;
  useEffect(() => {
    if (
      enabledIds.length !== preferred.length ||
      enabledIds.some((id) => !preferred.includes(id))
    )
      setPreferred(setEnabledBuiltinLibraries(e.doc.id, enabledIds));
  }, [enabledIds, preferred, e.doc.id]);
  const [subscriptionVersion, setSubscriptionVersion] = useState(0);
  const [foundationId, setFoundationId] = useState("");
  const [templateLibFilter, setTemplateLibFilter] = useState("all");
  const foundation =
    findBuiltinEntry(foundationId || enabledIds[0]) ?? BUILTIN_LIBRARIES[0];
  function changeEnabled(next: string[], before = e.committed) {
    for (const entry of BUILTIN_LIBRARIES) {
      if (latestEnabled.current.includes(entry.id) === next.includes(entry.id))
        continue;
      if (
        !!before.libraries?.[entry.id] !==
        !!e.historyRef.current.present.libraries?.[entry.id]
      )
        coupled.add(entry.id);
      else coupled.delete(entry.id);
    }
    latestEnabled.current = next;
    setPreferred(setEnabledBuiltinLibraries(e.doc.id, next));
  }
  const [query, setQuery] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [templateQuery, setTemplateQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [appearance, setAppearance] = useState<Appearance>("Light");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [view, setView] = useState<"components" | "templates" | "foundations">(
    "components",
  );
  const searchingTemplates = view === "templates";
  const searchValue = searchingTemplates ? templateQuery : query;
  const setSearchValue = searchingTemplates ? setTemplateQuery : setQuery;
  const searchTarget = searchingTemplates ? "页面" : "组件";
  const visibleTemplates = BUILTIN_TEMPLATES.filter(
    (t) =>
      (templateLibFilter === "all" ||
        (templateLibFilter === glassFilter && t.glassOrder !== undefined) ||
        templateLibFilter === t.libraryId ||
        templateLibFilter === t.device) &&
      matchesSearch(
        templateQuery,
        [
          t.name,
          t.description,
          t.glassOrder !== undefined ? glassKeywords : "",
          t.device ?? templatePlatforms[t.platform],
          t.device === "iOS" ? "iPhone" : "",
          t.id,
          t.width,
          t.height,
        ].join(" "),
      ),
  );
  if (templateLibFilter === glassFilter || glassQuery.test(templateQuery))
    visibleTemplates.sort(
      (a, b) => (a.glassOrder ?? Infinity) - (b.glassOrder ?? Infinity),
    );
  usePanelIntent(["insertComponent", "template"], (id) =>
    setView(id === "template" ? "templates" : "components"),
  );
  const [detailIds, setDetail] = useState<{
    libraryId: string;
    componentId: string;
    variantId: string;
  } | null>(null);
  const [upgrade, setUpgrade] = useState<{
    lib: ComponentLibrary;
    base: typeof e.committed;
  } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  function importLibrary(parsed: ComponentLibrary) {
    const current = e.historyRef.current.present;
    if (current.id !== e.doc.id) throw Error("文件已切换，请重新导入");
    const old = current.libraries?.[parsed.id];
    if (old && parsed.revision > old.revision) {
      setManagerOpen(false);
      setUpgrade({ lib: parsed, base: current });
      return;
    }
    const library = installLibrary(current, parsed);
    e.apply([{ type: "putLibrary", library }]);
    if (
      BUILTIN_LIBRARY_IDS.has(library.id) &&
      !latestEnabled.current.includes(library.id)
    )
      changeEnabled([...latestEnabled.current, library.id], current);
  }
  const libraries = useMemo(
    () => [
      ...BUILTIN_LIBRARIES.filter((entry) => enabledIds.includes(entry.id)).map(
        (entry) => browsableLibrary(entry, e.doc),
      ),
      ...Object.values(e.doc.libraries ?? {}).filter(
        (lib) => !BUILTIN_LIBRARY_IDS.has(lib.id),
      ),
    ],
    [enabledIds, e.doc.libraries],
  );
  const detailLibrary = detailIds
    ? libraries.find((lib) => lib.id === detailIds.libraryId)
    : undefined;
  const detailComponent = detailLibrary?.components.find(
    (c) => c.id === detailIds?.componentId,
  );
  const detail =
    detailLibrary && detailComponent
      ? {
          library: detailLibrary,
          component: detailComponent,
          variant:
            detailComponent.variants.find(
              (v) => v.id === detailIds?.variantId,
            ) ?? detailComponent.variants[0],
        }
      : null;
  const modal = useModalDialog(!!detail, () => setDetail(null));
  const upgradeAvailable = BUILTIN_LIBRARIES.find(
    (entry) =>
      enabledIds.includes(entry.id) &&
      (e.doc.libraries?.[entry.id]?.revision ?? Infinity) <
        entry.library.revision,
  );
  const categories = [
    ...new Set([
      "全部",
      ...(libraries.some((lib) => findBuiltinEntry(lib.id)?.platform === "ios")
        ? [phoneFilter, tabletFilter, glassFilter]
        : []),
      ...libraries.flatMap((lib) => lib.components.map((c) => c.category)),
    ]),
  ];
  const activeCategory = categories.includes(category) ? category : "全部";
  const groupedVisible = libraries
    .map((library) => ({
      library,
      components: filterComponents(library, activeCategory, query),
    }))
    .filter((group) => group.components.length);
  const insertPage = (id: string, mode: Appearance) =>
    e.attempt(() => {
      const result = createBuiltinTemplate(
        e.historyRef.current.present,
        id,
        mode,
        e.api.current?.center() ?? { x: 0, y: 0 },
      );
      e.apply(result.operations);
      e.setSelection([result.id]);
      setPreviewIndex(null);
      requestAnimationFrame(() => e.api.current?.fit([result.id]));
    });
  const insert = (
    library: ComponentLibrary,
    component: LibraryComponent,
    variant: ComponentVariant,
  ) =>
    e.attempt(() => {
      const current = e.historyRef.current.present,
        selected = current.nodes.find((n) => n.id === e.selection[0]);
      const parent = insertionParent(current, selected);
      if (parent && isLocked(current, parent))
        throw new Error("目标容器已锁定");
      const box = parent ? layoutBounds(current).get(parent) : null;
      const position = box
        ? { x: box.x + 24, y: box.y + 24 }
        : (e.api.current?.center() ?? { x: 80, y: 80 });
      const scoped = { ...library, components: [component] };
      const result = instantiateComponent(
        current,
        scoped,
        component.id,
        variant.id,
        parent,
        position,
      );
      e.apply(result.operations);
      e.setSelection([result.id]);
      setDetail(null);
      requestAnimationFrame(() => e.api.current?.fit([result.id]));
    });
  const reviewLibrary = (lib: ComponentLibrary) =>
    e.attempt(() => importLibrary(lib));
  const reviewUpgrade = () =>
    upgradeAvailable &&
    e.attempt(() => importLibrary(upgradeAvailable.library));
  const allowAgentLibrary = () =>
    e.attempt(() => {
      const current = e.historyRef.current.present;
      e.apply(
        BUILTIN_LIBRARIES.filter((entry) => enabledIds.includes(entry.id))
          .map((entry) => browsableLibrary(entry, current))
          .filter((library) => library !== current.libraries?.[library.id])
          .map((library) => ({
            type: "putLibrary",
            library,
          })),
      );
    });
  const saveAsComponent = () =>
    e.attempt(() => {
      e.saveComponent();
      setCategory("自定义");
      setQuery("");
      setView("components");
    });
  const addPrimitive = (type: Parameters<typeof e.add>[0]) => e.add(type);
  const importLibraryFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const input = ev.currentTarget,
      selected = input.files?.[0];
    if (!selected) return;
    try {
      const parsed = await readLibraryFile(selected);
      importLibrary(parsed);
      setCategory("全部");
      setQuery("");
      setView("components");
    } catch (error) {
      e.setError(`组件库导入失败：${String(error)}`);
    }
    input.value = "";
  };
  const downloadSelectedLibrary = () =>
    detail &&
    downloadLibrary(
      detail.library,
      detail.library.components.length === 1
        ? detail.component.name || detail.component.id
        : detail.library.name,
    );
  function beginAssetDrag(
    library: ComponentLibrary,
    component: LibraryComponent,
    variant: ComponentVariant,
    ev: React.DragEvent<HTMLButtonElement>,
  ) {
    ev.dataTransfer.setData(
      "application/x-forma-asset",
      JSON.stringify({
        libraryId: library.id,
        componentId: component.id,
        variantId: variant.id,
      }),
    );
    ev.dataTransfer.effectAllowed = "copy";
  }
  function chooseProperty(
    key: string,
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) {
    if (!detail) return;
    const value = ev.target.value;
    const candidates = detail.component.variants.filter(
      (v) => v.properties[key] === value,
    );
    const variant =
      candidates.find((v) =>
        Object.entries(detail.variant.properties).every(
          ([k, x]) => k === key || v.properties[k] === x,
        ),
      ) ?? candidates[0];
    setDetail({
      libraryId: detail.library.id,
      componentId: detail.component.id,
      variantId: variant.id,
    });
  }
  return {
    e,
    view,
    state: {
      managerOpen,
      enabledIds,
      subscriptionVersion,
      templateLibFilter,
      foundation,
      previewIndex,
      visibleTemplates,
      searchValue,
      searchTarget,
      searchingTemplates,
      templateQuery,
      appearance,
      layoutMode,
      upgrade,
      libraries,
      detail,
      upgradeAvailable,
      categories,
      activeCategory,
      groupedVisible,
    },
    actions: {
      filterLibrary(id: string) {
        if (view === "templates") setTemplateLibFilter(id);
        else setFoundationId(id);
      },

      openFoundations(id: string) {
        setFoundationId(id);
        setView("foundations");
        setManagerOpen(false);
      },
      reviewFromManager(lib: ComponentLibrary) {
        setManagerOpen(false);
        importLibrary(lib);
      },

      beginAssetDrag,
      chooseProperty,
      setManagerOpen,
      onPromoteModule,
      setSubscriptionVersion,
      setFoundationId,
      setTemplateLibFilter,
      changeEnabled,
      setQuery,
      setCategory,
      setAppearance,
      setLayoutMode,
      setView,
      openDetail(
        library: ComponentLibrary,
        component: LibraryComponent,
        variant: ComponentVariant,
      ) {
        setDetail({
          libraryId: library.id,
          componentId: component.id,
          variantId: variant.id,
        });
      },
      setDetail,
      setUpgrade,
      importLibrary,
      insert,
      reviewLibrary,
      reviewUpgrade,
      allowAgentLibrary,
      saveAsComponent,
      setPreviewIndex,
      insertPage,
      onOpenMobileExample,
      setSearchValue,
      previewVariant(component: LibraryComponent) {
        const glass = activeCategory === glassFilter || glassQuery.test(query);
        return (
          (glass &&
            component.variants.find(
              (v) => v.properties.Appearance === appearance && hasGlass(v),
            )) ||
          component.variants.find(
            (v) => v.properties.Appearance === appearance,
          ) ||
          component.variants[0]
        );
      },
      addPrimitive,
      importLibraryFile,
      downloadSelectedLibrary,
    },
    refs: { file, modal },
  };
}

export type AssetAnnotationsProps = {
  editor: EditorController;
  library: ComponentLibrary;
  component: LibraryComponent;
};
export function useAssetAnnotations({
  editor: e,
  library,
  component,
}: AssetAnnotationsProps) {
  const manifest = useMemo(
    () => extractComponentManifest(library, component),
    [library, component],
  );
  const defaultKeys = new Set(
    component.variants[0].nodes.map((n) => n.templateKey),
  );
  const slots = [
    ...manifest.textSlots
      .filter((s) => defaultKeys.has(s.templateKey))
      .map((s) => s.name + "（文案）"),
    ...manifest.imageSlots
      .filter((s) => defaultKeys.has(s.templateKey))
      .map((s) => s.name + "（图像）"),
    ...manifest.swapSlots
      .filter((s) => defaultKeys.has(s.targetTemplateKey))
      .map((s) => s.name + "（替换）"),
  ];
  const scenario = component.aiHints?.whenToUse ?? "";
  const [tier, setTier] = useState(manifest.assetTier);
  const [hint, setHint] = useState(scenario);
  useEffect(() => {
    setTier(manifest.assetTier);
    setHint(scenario);
  }, [manifest.assetTier, scenario]);
  const installed = !!e.doc.libraries?.[library.id];
  const unchanged = component.assetTier === tier && scenario === hint.trim();
  const saveAnnotation = () =>
    e.attempt(() => {
      const doc = e.historyRef.current.present;
      const current = doc.libraries?.[library.id];
      if (!current) throw Error("组件库已移除");
      const entry = findBuiltinEntry(library.id);
      const installedComponent = current.components.find(
        (c) => c.id === component.id,
      );
      // Official kits may be only partly installed. Add the annotated asset on demand.
      const source =
        !installedComponent && entry ? browsableLibrary(entry, doc) : current;
      const target =
        installedComponent ??
        source.components.find((c) => c.id === component.id);
      if (!target) throw Error("组件已移除");
      const components = installedComponent
        ? current.components
        : [...current.components, target];
      e.apply([
        {
          type: "putLibrary",
          library: {
            ...source,
            components: components.map((c) =>
              c.id === component.id
                ? {
                    ...c,
                    assetTier: tier,
                    aiHints: {
                      ...c.aiHints,
                      whenToUse: hint.trim() || undefined,
                    },
                  }
                : c,
            ),
          },
        },
      ]);
    });
  return {
    component,
    manifest,
    slots,
    tier,
    setTier,
    hint,
    setHint,
    installed,
    unchanged,
    saveAnnotation,
  };
}

export type FoundationsProps = {
  editor: EditorController;
  entry: BuiltinLibraryEntry;
  appearance: Appearance;
};
export function useFoundations({
  editor: e,
  entry,
  appearance,
}: FoundationsProps) {
  const host = useEditorPort("host");

  const tokens = entry.getAppearanceTokens(appearance);
  const fileTokens = Object.entries(e.doc.tokens)
    .filter(([id]) => !builtinTokenIds.has(id))
    .map(([id, t]) => ({ id, label: t.name, value: t.value }));
  const missing = Object.entries(entry.tokens).filter(
    ([id]) => !e.doc.tokens[id],
  );
  const [feedback, setFeedback] = useState<{
    id: string;
    message: string;
  } | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 1300);
    return () => clearTimeout(timer);
  }, [feedback]);
  const unlocked = e.selected.filter((n) => !isLocked(e.doc, n.id));
  const [bindColor, setBindColor] = useState(true);
  const textTarget =
    e.selected.length === 1 && unlocked[0]?.type === "text"
      ? unlocked[0]
      : undefined;
  const applyColorToken = async (
    token: { id: string; value: string },
    binding: Parameters<typeof planFoundationColor>[3],
  ) => {
    if (!e.selected.length) {
      try {
        await host.writeClipboard(token.value.toUpperCase());
        setFeedback({ id: token.id, message: "已复制" });
      } catch {
        e.setError("无法写入系统剪贴板");
      }
      return;
    }
    e.attempt(() => {
      e.apply(planFoundationColor(e.doc, unlocked, token, binding));
      setFeedback({
        id: token.id,
        message: binding ? "已绑定" : "已应用",
      });
    });
  };
  const installTokens = () =>
    e.attempt(() =>
      e.apply(
        missing.map(([id, token]) => ({
          type: "putToken",
          id,
          token,
        })),
      ),
    );
  const applyTypography = (t: KitTypographySpec) =>
    e.attempt(() => {
      const style = {
        fontSize: t.size,
        lineHeight: t.lineHeight,
        fontWeight: t.weight,
      };
      if (textTarget) {
        e.apply([{ type: "update", id: textTarget.id, patch: {}, style }]);
      } else {
        const node = createNode("text");
        const center = e.api.current?.center() ?? { x: 80, y: 80 };
        node.name = node.text = t.name;
        Object.assign(node.style, style, {
          height: t.lineHeight,
          width: Math.max(160, Math.ceil(t.size * t.name.length)),
          padding: 0,
        });
        node.style.x = Math.round(center.x - node.style.width / 2);
        node.style.y = Math.round(center.y - node.style.height / 2);
        e.apply([{ type: "create", node }]);
        e.setSelection([node.id]);
      }
    });
  return {
    e,
    entry,
    appearance,
    tokens,
    fileTokens,
    missing,
    feedback,
    unlocked,
    bindColor,
    setBindColor,
    textTarget,
    applyColorToken,
    installTokens,
    applyTypography,
  };
}
