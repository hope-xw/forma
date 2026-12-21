import { hasActiveModal } from "./modal-stack";
import { createSelectionAnchor } from "./selection-anchor";
import { workspaceShortcut } from "../application/editor-shortcuts";
import { listen, listenAll } from "./events";
import {
  capturePickerMention,
  staleProposalMessage,
} from "../application/agent-session";
import { recoveryAction } from "../application/recovery-action";
import { useEditorPort } from "./useEditorPort";
import { useFlowComparison } from "./useFlowComparison";
import type { DraftSession } from "./useTabGuard";
import type {
  ProjectRevisionPreview,
  WritebackReview,
} from "../application/ports/delivery";
import type { ReplacementRequest } from "./useReplaceDesignDialog";
import {
  resolveProjectMemoryScope,
  type ProjectSpace,
} from "../domain/project-memory";
import type { LiveTextSource } from "./agent/live-text";
import { SectionPreviewStore } from "./agent/section-preview-store";
import type { CanvasWorkingState } from "../contracts/agent-session";
import { isFileLifetimeMismatchError } from "../application/ports/memory";
import { parseLibrary } from "../domain/library-schema";
import { indexPublishedScene } from "../domain/scene-index";
import { linkedPrototypeScene } from "../domain/prototype";
import { currentPageOnly } from "../domain/pages";

import { prototypeProgram } from "../compiler/runtime";
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useEffect,
  useLayoutEffect,
} from "react";
import { layoutBounds, type Viewport } from "../domain/geometry";
import { homeUrl, type QuickStartPreset } from "../application/ports/files";
import { findInstalledLibrary as ownLibrary } from "../domain/library-lookup";
import { transact, type Operation } from "../domain/commands";
import {
  countPendingInboxTasks,
  type BridgeTabSummary,
} from "../application/external-bridge";
import type { Transaction } from "../domain/proposal";
import type { ExternalBridgeSnapshot } from "./useExternalAgentSession";
import type { PendingIntegrationProposal } from "./useIntegrationsModal";
import type { EditorFileOptions } from "./useDocument";
import type {
  DesignComment,
  DesignDocument,
  DesignNode,
} from "../domain/document";
import {
  createCanvasTouchPin,
  removeCanvasPin,
  updateCanvasPinPrompt,
  validateCanvasPins,
  type CanvasTouchPin,
} from "../application/canvas-pins";
import { buildVisionReconstructPrompt } from "../application/vision-reconstruct";
import type {
  SketchReconstructAttachment,
  SketchReconstructSubmitPayload,
} from "./useSketchReconstructModal";
import {
  archiveAppliedProposal,
  projectMemoryReadErrorMessage,
  readFileProjectEpisodes,
  useEpisodeArchive,
} from "./agent/useEpisodeArchive";

import type {
  AppliedProposalEvent,
  ComposerInput,
  ExternalChatRequest,
} from "./agent/agent-copy";

import type { CanvasAgentBarProps } from "./useCanvasAgentBar";
import type {
  AgentStatusResponse,
  GenerationMode,
  PinContextPayload,
  RoutingPreference,
} from "../application/ports/agent";
import {
  EXPLORATION_DIRECTIONS,
  buildExplorationAdoptionOperations,
} from "../application/exploration";
import {
  DEFAULT_STYLE_SLIDER_VALUES,
  captureStyleBaseline,
  computeStyleSliderOperations,
  type StyleSliderBaseline,
  type StyleSliderValues,
} from "../application/style-sliders";
import { ancestors, instanceAncestor, isLocked } from "../domain/tree";
import type { ExplorationDirectionItem } from "./exploration";
import type { PendingAgentProposal } from "./agent/models";
import type { CanvasViewOptions } from "./useViewOptionsMenu";
import type { ShellNotice, StatusSeverity } from "./useToastHost";
import { useEditor } from "./useEditor";
import { saveStateCopy, WELCOME_FRAME_PRESETS } from "./ux-copy";
import {
  acceptedDesignFiles,
  checkDesignFileSize,
} from "../application/design-files";

const UI_THEME_KEY = "forma.ui-theme";

function mimeFromDataUrl(dataUrl: string): string {
  const match = /^data:([^;,]+)[;,]/i.exec(dataUrl);
  return match?.[1]?.toLowerCase() ?? "image/png";
}

export interface AppProps extends EditorFileOptions {
  tabActive?: boolean;
  preloadedFontOwner?: string;
  shellNotice?: string;
  shellNotices?: ShellNotice[];
  onDismissShellNotice?(id: string): void;
  onActiveAppChange?(tabId: string | null): void;
  workspaceTabs?: BridgeTabSummary[];
  activeWorkspaceTabId?: string | null;
  initialPreset?: QuickStartPreset;
  initialViews?: Map<string, Viewport>;
  registerDraft?(session: DraftSession): () => void;
  onTabMetaChange?(meta: {
    title: string;
    dirty: boolean;
    busyReason: "ai" | "mcp" | null;
    nativePath?: string | null;
  }): void;
  onTabViewSnapshot?(snapshot: {
    activePage?: string;
    selectionIds: string[];
    views: Map<string, Viewport>;
  }): void;
  onTabPresetConsumed?(): void;
  onOpenHome?(): void;
  onOpenFileTab?(target: {
    fileKey: string;
    title: string;
    preset?: QuickStartPreset;
  }): void;
  onOpenExampleTab?(target: {
    example: string;
    edition?: string;
    page?: string;
    node?: string;
    title?: string;
  }): void;
  onNewDesignTab?(options?: {
    projectId?: string | null;
    preset?: QuickStartPreset;
  }): void;
  onThemeSync?(theme: "dark" | "light"): void;
}

type FileChooserOrigin = {
  originSession: number;
  originActivationToken: number;
  originDocument: DesignDocument;
  mode: "open" | "replace" | "embedded";
};

function findTopLevelRootIds(
  doc: DesignDocument,
  selectionIds: readonly string[],
): string[] | undefined {
  if (selectionIds.length === 0) return undefined;
  const rootIds = new Set<string>();
  for (const id of selectionIds) {
    const chain = ancestors(doc, id);
    const top = chain.at(-1)?.id ?? id;
    if (doc.nodes.some((n) => n.id === top && n.parentId === null)) {
      rootIds.add(top);
    }
  }
  return rootIds.size > 0 ? [...rootIds] : undefined;
}

export function useApp(options: AppProps) {
  const {
    retainDocumentFonts,
    releaseDocumentFonts,
    loadFonts,
    isExternalDesign,
  } = useEditorPort("assets");
  const preferences = useEditorPort("preferences");
  const { subscribeMinimap, readMinimapPreference, setMinimapPreference } =
    preferences;
  const host = useEditorPort("host");
  const { isDesktopRuntime } = host;
  const memory = useEditorPort("memory");
  const { subscribeProjectMemory, getFileProjectSpace } = memory;
  const { getWorkspaceLibraryRecord } = useEditorPort("libraries");
  const {
    exportRecoveryBackup,
    verifyReplacementAssets,
    createLocalFileWithKey,
    createLocalFile,
    readNativeDocument,
    saveFormaDocument,
    newBlankFile,
    fileUrl,
    downloadFormaFile,
  } = useEditorPort("files");
  const { hasConfiguredAgentHint, fetchAgentStatus } = useEditorPort("agent");
  const {
    downloadReactProject,
    reviewProjectWriteback,
    previewReactProjectUpdate,
    applyReactProjectUpdate,
  } = useEditorPort("delivery");

  const tabActive = options.tabActive !== false;
  const tabActiveRef = useRef(tabActive);
  tabActiveRef.current = tabActive;
  const streamingGenRef = useRef(0);
  const { activeWorkspaceTabId, onActiveAppChange } = options;
  useLayoutEffect(() => {
    if (!tabActive || !activeWorkspaceTabId || !onActiveAppChange) return;
    onActiveAppChange(activeWorkspaceTabId);
    return () => onActiveAppChange(null);
  }, [activeWorkspaceTabId, onActiveAppChange, tabActive]);
  const [devMode, setDevMode] = useState(false);
  const editor = useEditor({ ...options, active: tabActive, devMode });
  const toggleDevModeRef = useRef<() => void>(() => {});
  const documentSessionRef = useRef(editor.documentSession);
  useLayoutEffect(() => {
    documentSessionRef.current = editor.documentSession;
  }, [editor.documentSession]);
  const fontOwnerId = `app-fonts:${useId()}`;
  const leftPanelId = `left-panel-${useId()}`;
  const rightPanelId = `right-panel-${useId()}`;
  const { fonts, libraries } = editor.committed;
  useEffect(() => {
    let current = true;
    const allFonts: NonNullable<typeof fonts> = {};
    for (const library of Object.values(libraries ?? {}))
      Object.assign(allFonts, library.fonts);
    Object.assign(allFonts, fonts);
    void retainDocumentFonts(fontOwnerId, allFonts).catch((error) => {
      if (current)
        editor.setError(error instanceof Error ? error.message : String(error));
    });
    // retainDocumentFonts claims the IDs synchronously, before decoding any faces.
    if (options.preloadedFontOwner)
      releaseDocumentFonts(options.preloadedFontOwner);
    return () => {
      current = false;
    };
  }, [
    fontOwnerId,
    fonts,
    libraries,
    options.preloadedFontOwner,
    editor.setError,
  ]);
  useEffect(() => () => releaseDocumentFonts(fontOwnerId), [fontOwnerId]);
  const appRef = useRef<HTMLDivElement>(null);
  const leftPanelRef = useRef<HTMLElement>(null);
  const rightPanelRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const canvasStageRef = useRef<HTMLDivElement>(null);
  const [uiTheme, setUiTheme] = useState<"dark" | "light">(() => {
    try {
      const saved = preferences.get(UI_THEME_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      /* ignore */
    }
    return "dark";
  });
  useEffect(() => {
    if (!tabActive) return;
    document.documentElement.dataset.theme = uiTheme;
    options.onThemeSync?.(uiTheme);
    try {
      preferences.put(UI_THEME_KEY, uiTheme);
    } catch {
      /* ignore */
    }
  }, [uiTheme, tabActive, options.onThemeSync]);
  useEffect(() => {
    const sync = () => {
      const next =
        document.documentElement.dataset.theme === "light" ? "light" : "dark";
      setUiTheme((prev) => (prev === next ? prev : next));
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  const [tab, setTab] = useState<"layers" | "assets" | "agent">("layers");
  const [libraryManagerOpen, setLibraryManagerOpen] = useState(false);
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 949px)").matches,
  );
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [compactPanel, setCompactPanel] = useState<"left" | "right" | null>(
    null,
  );
  const showLeft = compact ? compactPanel === "left" : leftOpen;
  const showRight = compact ? compactPanel === "right" : rightOpen;
  useEffect(() => {
    const media = matchMedia("(max-width: 949px)");
    const changed = () => setCompact(media.matches);
    return listen(media, "change", changed);
  }, []);
  function togglePanel(side: "left" | "right") {
    if (compact) setCompactPanel((current) => (current === side ? null : side));
    else if (side === "left") setLeftOpen((open) => !open);
    else setRightOpen((open) => !open);
  }
  const previousCompact = useRef<"right" | "left">("left");
  const previousPanels = useRef({ left: true, right: true });
  useEffect(() => {
    if (!tabActive) return;
    function shortcut(event: KeyboardEvent) {
      const action = workspaceShortcut(event, {
        modal: hasActiveModal(document),
        editingText: !!(event.target as Element)?.closest?.(
          'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"]',
        ),
        editingLayer: !!editorRef.current.editing,
      });
      if (!action) return;
      if (action === "focusNext" || action === "focusPrevious") {
        const sections = [
          headerRef.current,
          leftPanelRef.current,
          canvasStageRef.current,
          rightPanelRef.current,
        ].filter((el): el is HTMLElement => !!el?.getClientRects().length);
        if (!sections.length) return;
        const index = sections.findIndex((el) =>
          el.contains(document.activeElement),
        );
        const target =
          sections[
            (index + (action === "focusPrevious" ? -1 : 1) + sections.length) %
              sections.length
          ];
        const control = target.matches("[tabindex]")
          ? target
          : target.querySelector<HTMLElement>(
              "button:not(:disabled),summary,input:not(:disabled)",
            );
        if (control) {
          event.preventDefault();
          control.focus({ preventScroll: true });
        }
        return;
      }
      event.preventDefault();
      switch (action) {
        case "inspector":
          setInspectorTab((t) => (t === "design" ? "prototype" : "design"));
          return;
        case "devMode":
          toggleDevModeRef.current();
          return;
        case "agent":
          if (!editorRef.current.devMode) setInlineAgentOpen((v) => !v);
          return;
        case "batchExport":
          setBatchExportOpen(true);
          return;
        case "outline":
          setOutlineMode((v) => !v);
          return;
        case "pixelGrid":
          setShowPixelGrid((v) => !v);
          return;
        case "layoutGuides":
          setShowLayoutGuides((v) => !v);
          return;
        case "comments":
          setShowComments((v) => !v);
          return;
        case "save":
        case "saveAs":
          void handleSaveNativeRef.current(action === "saveAs");
          return;
        case "assets":
        case "libraries":
        case "layers":
          if (action === "layers") setTab("layers");
          else {
            if (editorRef.current.devMode) return;
            setTab("assets");
            setLibraryManagerOpen(action === "libraries");
          }
          if (compact) setCompactPanel("left");
          else setLeftOpen(true);
          return;
        case "panels":
          break;
      }
      if (compact) {
        if (compactPanel) previousCompact.current = compactPanel;
        setCompactPanel(compactPanel ? null : previousCompact.current);
      } else if (leftOpen || rightOpen) {
        previousPanels.current = { left: leftOpen, right: rightOpen };
        setLeftOpen(false);
        setRightOpen(false);
      } else {
        setLeftOpen(previousPanels.current.left);
        setRightOpen(previousPanels.current.right);
      }
      if (document.activeElement?.closest("aside,.panel-divider"))
        canvasStageRef.current?.focus({ preventScroll: true });
    }
    return listen(window, "keydown", shortcut);
  }, [compact, compactPanel, leftOpen, rightOpen, tabActive]);
  const [designSystemTarget, setDesignSystemTarget] = useState<{
    view: "variables" | "styles";
    styleId?: string;
  } | null>(null);
  const openDesignSystem = (
    view: "variables" | "styles" = "variables",
    styleId?: string,
  ) => setDesignSystemTarget({ view, styleId });
  const [codeOpen, setCodeOpen] = useState(false);
  const showMinimap = useSyncExternalStore(
    subscribeMinimap,
    readMinimapPreference,
  );
  const [showPixelGrid, setShowPixelGrid] = useState(false);
  const [showLayoutGuides, setShowLayoutGuides] = useState(true);
  const [outlineMode, setOutlineMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showComments, setShowComments] = useState(true);
  const [batchExportOpen, setBatchExportOpen] = useState(false);
  const [lintOpen, setLintOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [modelConfigOpen, setModelConfigOpen] = useState(false);
  const [modelConfigInitialTab, setModelConfigInitialTab] = useState<
    "connect" | "profiles" | "images"
  >("connect");
  const openModelConfig = useCallback(() => {
    setModelConfigInitialTab("connect");
    setModelConfigOpen(true);
  }, []);
  useEffect(() => {
    if (!tabActive) return;
    const onOpenImageConfig = () => {
      setModelConfigInitialTab("images");
      setModelConfigOpen(true);
    };
    return host.onOpenImageConfig(onOpenImageConfig);
  }, [tabActive]);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [integrationsMounted, setIntegrationsMounted] = useState(false);
  const [mcpSessionActive, setMcpSessionActive] = useState(false);
  const [bridgeSnapshot, setBridgeSnapshot] =
    useState<ExternalBridgeSnapshot | null>(null);
  const bridgeSnapshotRef = useRef<ExternalBridgeSnapshot | null>(null);
  bridgeSnapshotRef.current = bridgeSnapshot;
  const [inboxOpen, setInboxOpen] = useState(false);
  const taskProposalsRef = useRef(
    new Map<string, PendingIntegrationProposal>(),
  );
  function previewTaskProposal(task: { id: string }) {
    const cached = taskProposalsRef.current.get(task.id);
    if (cached) {
      setPendingProposal(cached);
      setInboxOpen(false);
    }
  }
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const openIntegrations = useCallback(() => {
    setIntegrationsMounted(true);
    setIntegrationsOpen(true);
  }, []);
  const [boundFile, setBoundFile] = useState<{
    filePath: string;
    fileName: string;
  } | null>(null);
  const selectionAnchor = useMemo(createSelectionAnchor, [
    options.fileKey,
    editor.committed.id,
  ]);
  const [inlineAgentOpen, setInlineAgentOpen] = useState(false);
  const canvasDraftReceiver = useRef<
    ((draft: ComposerInput) => boolean) | null
  >(null);
  const registerCanvasDraftReceiver = useCallback(
    (receive: typeof canvasDraftReceiver.current) => {
      canvasDraftReceiver.current = receive;
    },
    [],
  );
  const [canvasEngine, setCanvasEngine] =
    useState<CanvasAgentBarProps["engine"]>();
  const [agentStatus, setAgentStatus] = useState<AgentStatusResponse | null>(
    null,
  );
  const [agentWorkingState, setAgentWorkingState] =
    useState<CanvasWorkingState | null>(null);
  const [localCodex, setLocalCodex] = useState(false);
  const [pendingProposal, setPendingProposal] =
    useState<PendingIntegrationProposal | null>(null);
  const [committingProposal, setCommittingProposal] = useState(false);
  const committingProposalRef = useRef(false);
  const [externalChatRequest, setExternalChatRequest] = useState<
    | (ExternalChatRequest & {
        routingPreference?: RoutingPreference;
        explorationCount?: 1 | 3;
        pinContext?: PinContextPayload;
        targetLibraryId?: string;
        generationMode?: GenerationMode;
        forceGateway?: boolean;
        onDispatched?: () => void;
        onRejected?: (reason: string, message?: string) => void;
      })
    | null
  >(null);
  const [pinToolActive, setPinToolActive] = useState(false);
  const [pins, setPins] = useState<CanvasTouchPin[]>([]);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const pendingPinBatchRef = useRef<{
    requestId: number;
    pins: CanvasTouchPin[];
    activePinId: string | null;
    docId: string;
    pageId: string | undefined;
  } | null>(null);
  const pinErrorActiveRef = useRef(false);
  const [sketchReconstructOpen, setSketchReconstructOpen] = useState(false);
  const [
    sketchReconstructInitialAttachment,
    setSketchReconstructInitialAttachment,
  ] = useState<SketchReconstructAttachment | null>(null);
  const streamingPreviewDocRef = useRef<DesignDocument | null>(null);
  const pendingProposalRef = useRef<PendingIntegrationProposal | null>(null);
  pendingProposalRef.current = pendingProposal;
  const styleSlidersBtnRef = useRef<HTMLButtonElement>(null);
  const [styleSlidersOpen, setStyleSlidersOpen] = useState(false);
  const [styleSliderValues, setStyleSliderValues] = useState<StyleSliderValues>(
    () =>
      editor.committed.designDirection?.styleTokens ?? {
        ...DEFAULT_STYLE_SLIDER_VALUES,
      },
  );
  const styleBaselineRef = useRef<StyleSliderBaseline | null>(null);
  const stylePreviewDocRef = useRef<DesignDocument | null>(null);
  const [explorationItems, setExplorationItems] = useState<
    ExplorationDirectionItem[]
  >([]);
  const [activeExplorationRootId, setActiveExplorationRootId] = useState("");
  const appliedSeqRef = useRef(0);
  const [lastAppliedProposalEvent, setLastAppliedProposalEvent] =
    useState<AppliedProposalEvent | null>(null);
  const [agentCancelToken, setAgentCancelToken] = useState(0);
  const [agentBusyState, setAgentBusyState] = useState<{
    busy: boolean;
    progressText: string;
    progressSource?: LiveTextSource;
    thoughtSource?: LiveTextSource;
    completion?: CanvasAgentBarProps["completion"];
    error: string;
  }>({
    busy: false,
    progressText: "",
    error: "",
  });
  const toggleDevMode = () => {
    if (devMode) {
      setDevMode(false);
      return;
    }
    if (
      agentBusyState.busy ||
      editor.hasActiveAgentTurn() ||
      committingProposal
    ) {
      editor.setError("AI 正在改稿。请先停止或等它完成，再进入开发检查。");
      return;
    }
    if (
      pendingProposal ||
      editor.previewRef.current ||
      editor.editing ||
      editor.cropping
    ) {
      editor.setError("请先结束当前编辑或处理预览，再进入开发检查。");
      return;
    }
    editor.setTool("select");
    editor.setRenaming(null);
    setTab("layers");
    setInlineAgentOpen(false);
    setPinToolActive(false);
    setStyleSlidersOpen(false);
    setDevMode(true);
    if (compact) setCompactPanel("right");
    else setRightOpen(true);
  };
  toggleDevModeRef.current = toggleDevMode;
  const [inlineAgentFocusTick, setInlineAgentFocusTick] = useState(0);
  const openInlineAgent = () => {
    if (compact) setCompactPanel(null);
    setInlineAgentOpen(true);
    setInlineAgentFocusTick((n) => n + 1);
  };
  const chatSeqRef = useRef(0);
  const viewOptions: CanvasViewOptions = useMemo(
    () => ({
      showRulers: editor.rulers,
      showMinimap,
      showPixelGrid,
      showLayoutGuides,
      outlineMode,
      snapEnabled,
      showComments,
    }),
    [
      editor.rulers,
      showMinimap,
      showPixelGrid,
      showLayoutGuides,
      outlineMode,
      snapEnabled,
      showComments,
    ],
  );
  const toggleViewOption = (key: keyof CanvasViewOptions, next: boolean) => {
    switch (key) {
      case "showMinimap":
        setMinimapPreference(next);
        break;
      case "showRulers":
        editor.setRulers((v) => !v);
        break;
      case "showPixelGrid":
        setShowPixelGrid((v) => !v);
        break;
      case "showLayoutGuides":
        setShowLayoutGuides((v) => !v);
        break;
      case "outlineMode":
        setOutlineMode((v) => !v);
        break;
      case "snapEnabled":
        setSnapEnabled((v) => !v);
        break;
      case "showComments":
        setShowComments((v) => !v);
        break;
    }
  };
  const uiHidden = compact ? !compactPanel : !leftOpen && !rightOpen;
  const toggleAllUI = () => {
    if (compact) {
      if (compactPanel) previousCompact.current = compactPanel;
      setCompactPanel(compactPanel ? null : previousCompact.current);
    } else if (leftOpen || rightOpen) {
      previousPanels.current = { left: leftOpen, right: rightOpen };
      setLeftOpen(false);
      setRightOpen(false);
    } else {
      setLeftOpen(previousPanels.current.left);
      setRightOpen(previousPanels.current.right);
    }
  };
  const [writeback, setWriteback] = useState<{
    review: WritebackReview;
    base: DesignDocument;
    activation: number;
  } | null>(null);
  const writebackFile = useRef<HTMLInputElement>(null);
  const writebackOrigin = useRef<{
    base: DesignDocument;
    activation: number;
  } | null>(null);
  useEffect(() => {
    if (!tabActive) setWriteback(null);
  }, [tabActive]);
  const [projectUpdate, setProjectUpdate] = useState<{
    zipBytes: Uint8Array;
    preview: ProjectRevisionPreview;
  } | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"design" | "prototype">(
    "design",
  );
  const [preview, setPreview] = useState<{
    open: boolean;
    startFrameId?: string;
    check?: boolean;
  }>({ open: false });
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const { doc, getLifetimeToken, getDocumentEpoch, setError } = editor;
  // A new kind of selection has different sections. Keep the reading
  // position when editing peers, but never land halfway down another sheet.
  const inspectorKind =
    editor.selected.length > 1
      ? "multiple"
      : editor.selected[0]?.instance
        ? "instance"
        : editor.selected[0]?.type;
  useLayoutEffect(() => {
    if (rightPanelRef.current) rightPanelRef.current.scrollTop = 0;
  }, [doc.id, doc.activePage, inspectorKind, inspectorTab, devMode]);
  const currentDocumentEpoch = editor.getCurrentDocumentEpoch();
  const currentFileKey = options.fileKey ?? "forma.document.v1";
  const comparison = useFlowComparison(
    editor,
    currentFileKey,
    tabActive && !devMode,
  );
  const editingFailedDocument = editor.protectCache;
  const [fileLifetimeInvalid, setFileLifetimeInvalid] = useState(
    editingFailedDocument,
  );
  const [activeProject, setActiveProject] = useState<ProjectSpace | null>();
  const currentScopeId = resolveProjectMemoryScope({
    fileKey: currentFileKey,
    project: activeProject,
  }).scopeProjectId;
  const chatSessionKey = JSON.stringify([
    currentFileKey,
    doc.id,
    currentDocumentEpoch,
    doc.activePage,
    currentScopeId,
  ]);
  const sectionPreviews = useMemo(
    () => new SectionPreviewStore(),
    [chatSessionKey],
  );
  const codexSelection =
    tabActive && editor.selection.length <= 1
      ? (editor.selection[0] ?? null)
      : undefined;
  useLayoutEffect(() => {
    setAgentWorkingState(null);
  }, [chatSessionKey]);
  useLayoutEffect(() => {
    if (
      pendingProposal &&
      pendingProposal.codexSelection !== undefined &&
      (!localCodex || pendingProposal.codexSelection !== codexSelection)
    )
      setPendingProposal(null);
  }, [localCodex, codexSelection, pendingProposal]);
  const proposalContext = useRef({
    codexSelection,
    pendingProposal,
    currentScopeId,
    currentFileKey,
  });
  proposalContext.current = {
    pendingProposal,
    currentScopeId,
    currentFileKey,
    codexSelection,
  };
  const [memoryNotice, setMemoryNotice] = useState("");
  const clearMemoryNotice = useCallback(() => setMemoryNotice(""), []);
  const episodeArchive = useEpisodeArchive(
    currentFileKey,
    doc.id,
    currentScopeId,
    fileLifetimeInvalid,
    clearMemoryNotice,
    currentDocumentEpoch,
  );
  const { beginRead: beginEpisodeRead } = episodeArchive;
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    severity: StatusSeverity;
  } | null>(null);
  const setStatusToast = useCallback(
    (text: string, severity: StatusSeverity = "success") => {
      setStatusNotice({ text, severity });
    },
    [],
  );
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  useEffect(() => {
    setWelcomeDismissed(false);
  }, [doc.id, doc.activePage]);
  const saveCopy = saveStateCopy(editor.saved, isDesktopRuntime());
  const memoryRead = useRef(0);
  useLayoutEffect(() => {
    setFileLifetimeInvalid(editingFailedDocument);
    setActiveProject(undefined);
    setMemoryNotice("");
    setPendingProposal(null);
    setExternalChatRequest(null);
    setLastAppliedProposalEvent(null);
    setPinToolActive(false);
    setPins([]);
    setActivePinId(null);
    pendingPinBatchRef.current = null;
    pinErrorActiveRef.current = false;
    setSketchReconstructOpen(false);
    setSketchReconstructInitialAttachment(null);
    return () => {
      memoryRead.current++;
    };
  }, [doc.id, currentFileKey, currentDocumentEpoch, editingFailedDocument]);
  useEffect(() => {
    setPinToolActive(false);
    setPins([]);
    setActivePinId(null);
    pendingPinBatchRef.current = null;
  }, [doc.id, doc.activePage]);
  useEffect(() => {
    if (!tabActive) {
      setPinToolActive(false);
      setPins([]);
      setActivePinId(null);
      pendingPinBatchRef.current = null;
    }
  }, [tabActive]);
  const clearPinErrorIfActive = useCallback(() => {
    if (pinErrorActiveRef.current) {
      pinErrorActiveRef.current = false;
      editor.setError("");
    }
  }, [editor]);
  const openSketchReconstructModal = useCallback(
    (node?: DesignNode) => {
      const asset = node?.image?.assetId
        ? editor.committed.images?.[node.image.assetId]
        : undefined;
      setSketchReconstructInitialAttachment(
        asset
          ? {
              name: asset.name,
              mimeType: mimeFromDataUrl(asset.data),
              dataUrl: asset.data,
            }
          : null,
      );
      setSketchReconstructOpen(true);
    },
    [editor.committed.images],
  );
  const handleAddPin = useCallback(
    (input: {
      canvasX: number;
      canvasY: number;
      region?: { x: number; y: number; width: number; height: number };
    }) => {
      clearPinErrorIfActive();
      const nextPin = createCanvasTouchPin(editor.committed, pins, input);
      setPins((prev) => [...prev, nextPin]);
      setActivePinId(nextPin.id);
    },
    [clearPinErrorIfActive, editor.committed, pins],
  );
  const handleDropPinAtNode = useCallback(
    (node: DesignNode) => {
      clearPinErrorIfActive();
      const rect = layoutBounds(editor.committed).get(node.id);
      const cx = rect
        ? rect.x + rect.width / 2
        : node.style.x + node.style.width / 2;
      const cy = rect
        ? rect.y + rect.height / 2
        : node.style.y + node.style.height / 2;
      const nextPin = createCanvasTouchPin(editor.committed, pins, {
        canvasX: cx,
        canvasY: cy,
        targetNodeId: node.id,
        targetNodeName: node.name,
      });
      setPins((prev) => [...prev, nextPin]);
      setActivePinId(nextPin.id);
      setPinToolActive(true);
    },
    [clearPinErrorIfActive, editor.committed, pins],
  );
  const handleUpdatePinPrompt = useCallback(
    (pinId: string, prompt: string) => {
      clearPinErrorIfActive();
      setPins((prev) => updateCanvasPinPrompt(prev, pinId, prompt));
    },
    [clearPinErrorIfActive],
  );
  const handleRemovePin = useCallback(
    (pinId: string) => {
      clearPinErrorIfActive();
      setPins((prev) => removeCanvasPin(prev, pinId));
      setActivePinId((cur) => (cur === pinId ? null : cur));
    },
    [clearPinErrorIfActive],
  );
  const handleClearPins = useCallback(() => {
    clearPinErrorIfActive();
    setPins([]);
    setActivePinId(null);
  }, [clearPinErrorIfActive]);
  const handleSubmitPins = useCallback(
    (submittedPins: readonly CanvasTouchPin[]) => {
      if (submittedPins.length === 0) return;
      const validation = validateCanvasPins(editor.committed, submittedPins);
      if (!validation.valid || !validation.built) {
        const msg = validation.error ?? "图钉批改参数无效，请检查后重试";
        pinErrorActiveRef.current = true;
        editor.setError(msg);
        return;
      }
      if (!agentStatus?.configured) {
        const msg = "请先连接并配置 AI 模型后再发起图钉局部批改";
        pinErrorActiveRef.current = true;
        editor.setError(msg);
        setStatusToast(msg, "warning");
        openModelConfig();
        return;
      }
      clearPinErrorIfActive();
      const built = validation.built;
      const regionPin = submittedPins.find((p) => p.region);
      const pinContext: PinContextPayload = {
        pins: submittedPins
          .filter((p) => p.targetNodeId)
          .map((p) => ({
            id: p.id.slice(0, 128),
            x: p.canvasX,
            y: p.canvasY,
            targetNodeId: p.targetNodeId!.slice(0, 128),
            targetName: (p.targetNodeName || "选中区域").slice(0, 200),
            ...(p.prompt.trim() ? { note: p.prompt.trim() } : {}),
          })),
        targetNodeIds: built.targetNodeIds,
        ...(regionPin?.region ? { regionBounds: regionPin.region } : {}),
      };
      if (built.targetNodeIds.length > 1) {
        editor.setSelection(built.targetNodeIds);
      } else if (built.primaryTargetId) {
        editor.setSelection([built.primaryTargetId]);
      }
      setTab("agent");
      if (compact) setCompactPanel("left");
      else setLeftOpen(true);
      chatSeqRef.current += 1;
      const reqId = chatSeqRef.current;
      const snapshotDocId = editor.committed.id;
      const snapshotPageId = editor.committed.activePage;
      pendingPinBatchRef.current = {
        requestId: reqId,
        pins: submittedPins.map((p) => ({ ...p })),
        activePinId,
        docId: snapshotDocId,
        pageId: snapshotPageId,
      };
      setExternalChatRequest({
        id: reqId,
        pageId: editor.committed.activePage,
        scopeProjectId: currentScopeId,
        prompt: built.prompt,
        mentions: [],
        pinContext,
        forceGateway: true,
        onDispatched: () => {
          if (pendingPinBatchRef.current?.requestId !== reqId) return;
          pinErrorActiveRef.current = false;
          setPins([]);
          setActivePinId(null);
          setPinToolActive(false);
        },
        onRejected: (reason, message) => {
          const backup = pendingPinBatchRef.current;
          if (
            backup &&
            backup.requestId === reqId &&
            editor.committed.id === backup.docId &&
            editor.committed.activePage === backup.pageId
          ) {
            setPins(backup.pins);
            setActivePinId(backup.activePinId);
            setPinToolActive(true);
          }
          if (pendingPinBatchRef.current?.requestId === reqId) {
            pendingPinBatchRef.current = null;
          }
          const msg = message || "图钉局部批改请求未能发送，已保留原有图钉标注";
          pinErrorActiveRef.current = true;
          editor.setError(msg);
          if (reason === "not-configured" || reason === "no-vision") {
            openModelConfig();
          }
        },
      });
    },
    [
      activePinId,
      agentStatus?.configured,
      clearPinErrorIfActive,
      compact,
      currentScopeId,
      editor,
      openModelConfig,
      setStatusToast,
    ],
  );
  const handleSubmitSketchReconstruct = useCallback(
    (payload: SketchReconstructSubmitPayload) => {
      if (!agentStatus?.configured) {
        setStatusToast("请先连接并配置 AI 模型后再开始重构", "warning");
        openModelConfig();
        return;
      }
      const targetLibrary = payload.targetLibraryId
        ? editor.committed.libraries?.[payload.targetLibraryId]
        : undefined;
      const { prompt } = buildVisionReconstructPrompt({
        sourceKind: payload.sourceKind,
        targetLibrary,
        document: editor.committed,
        notes: payload.notes,
        strictness: payload.strictness,
      });
      setSketchReconstructOpen(false);
      setSketchReconstructInitialAttachment(null);
      editor.setSelection([]);
      setTab("agent");
      if (compact) setCompactPanel("left");
      else setLeftOpen(true);
      chatSeqRef.current += 1;
      setExternalChatRequest({
        id: chatSeqRef.current,
        pageId: editor.committed.activePage,
        scopeProjectId: currentScopeId,
        prompt,
        mentions: [],
        attachments: [payload.attachment],
        targetLibraryId: payload.targetLibraryId ?? "",
        routingPreference: "flagship",
        generationMode: "html",
        forceGateway: true,
      });
    },
    [
      agentStatus?.configured,
      compact,
      currentScopeId,
      editor,
      openModelConfig,
      setStatusToast,
    ],
  );
  const invalidateFileLifetime = useCallback(
    (
      message = "当前文件已在其他窗口删除或替换，已隔离项目记忆，请重新打开文件",
    ) => {
      memoryRead.current++;
      setFileLifetimeInvalid(true);
      setActiveProject(undefined);
      setPendingProposal(null);
      setLastAppliedProposalEvent(null);
      setExternalChatRequest(null);
      setMemoryNotice(message);
    },
    [],
  );
  const refreshProjectMemory = useCallback(async () => {
    if (editingFailedDocument || fileLifetimeInvalid) return;
    const read = ++memoryRead.current;
    const updateEpisodes = beginEpisodeRead();
    try {
      const [expectedLifetimeToken, expectedDocumentEpoch] = await Promise.all([
        getLifetimeToken(),
        getDocumentEpoch(),
      ]);
      const archive = await readFileProjectEpisodes(
        memory,
        host,
        currentFileKey,
        { expectedLifetimeToken, expectedDocumentEpoch, expectedDocId: doc.id },
        () => read === memoryRead.current,
      );
      if (archive && read === memoryRead.current) {
        setActiveProject(archive.project);
        updateEpisodes(archive.episodes);
      }
    } catch (error) {
      if (read !== memoryRead.current) return;
      if (isFileLifetimeMismatchError(error)) invalidateFileLifetime();
      else setMemoryNotice(projectMemoryReadErrorMessage(error));
    }
  }, [
    currentFileKey,
    doc.id,
    editingFailedDocument,
    fileLifetimeInvalid,
    getLifetimeToken,
    getDocumentEpoch,
    invalidateFileLifetime,
    beginEpisodeRead,
  ]);
  useEffect(() => {
    const refresh = () => void refreshProjectMemory();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const unsubscribe = subscribeProjectMemory(refresh);
    const stopWindowEvents = listenAll((on) => {
      on(window, "focus", refresh);
      on(document, "visibilitychange", refreshWhenVisible);
    });
    refresh();
    return () => {
      memoryRead.current++;
      unsubscribe();
      stopWindowEvents();
    };
  }, [refreshProjectMemory]);
  function resetProjectScope(project: ProjectSpace | null, message: string) {
    setPendingProposal(null);
    setActiveProject(project);
    beginEpisodeRead()([]);
    setStatusToast(
      message,
      message === staleProposalMessage ? "warning" : "info",
    );
    void refreshProjectMemory();
  }
  async function installProjectLibrary(libraryId: string) {
    const start = editor.historyRef.current.present;
    if (ownLibrary(start.libraries, libraryId)) return;
    try {
      const { findBuiltinEntry } = await import("../design-system/catalog");
      const builtin = findBuiltinEntry(libraryId);
      const source =
        builtin?.library ??
        (await getWorkspaceLibraryRecord(libraryId))?.library;
      if (!source)
        throw new Error("本机找不到项目默认组件库，请重新选择或导入组件库");
      if (!builtin) await loadFonts(source.fonts);
      const current = editor.historyRef.current.present;
      if (start.id !== current.id)
        throw new Error("文件已切换，请在当前文件重新载入组件库");
      if (ownLibrary(current.libraries, libraryId)) return;
      const library = parseLibrary(source);
      editor.apply([{ type: "putLibrary", library }]);
      if (!ownLibrary(editor.historyRef.current.present.libraries, libraryId))
        throw new Error("组件库未能成功写入当前文档");
      setStatusToast(`已载入项目组件库「${library.name}」`);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    layers?: string[];
  } | null>(null);
  const projectFile = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [replacement, setReplacement] = useState<ReplacementRequest | null>(
    null,
  );
  const pendingFileChooserRef = useRef<FileChooserOrigin | null>(null);
  const latestInPlaceImportSeqRef = useRef(0);
  useEffect(() => {
    if (!tabActive) setReplacement(null);
  }, [tabActive]);
  useEffect(() => {
    const input = file.current;
    const cancel = () => {
      pendingFileChooserRef.current = null;
    };
    return listen(input, "cancel", cancel);
  }, []);
  const snapshotFileChooser = (
    mode: FileChooserOrigin["mode"],
  ): FileChooserOrigin => ({
    mode,
    originSession: documentSessionRef.current,
    originActivationToken: editor.activationTokenRef.current,
    originDocument: editor.historyRef.current.present,
  });
  function activateFileInput() {
    pendingFileChooserRef.current ??= snapshotFileChooser("open");
  }
  const showFileChooser = (mode: "open" | "replace" = "open") => {
    if (editor.isReplacingFile()) return;
    pendingFileChooserRef.current = snapshotFileChooser(mode);
    if (file.current)
      file.current.accept =
        mode === "replace" ? ".forma,.json" : acceptedDesignFiles;
    file.current?.click();
  };
  const [externalFile, setExternalFile] = useState<File | undefined>(
    options.externalFile,
  );
  const [showImportReport, setShowImportReport] = useState(false);
  const [externalImportProjectId, setExternalImportProjectId] = useState<
    string | null
  >(null);
  const openExternalFile = (next: File, projectId: string | null = null) => {
    setExternalImportProjectId(projectId);
    setShowImportReport(false);
    setExternalFile(next);
  };
  const openIndependentDesign = async (content: DesignDocument) => {
    await verifyReplacementAssets(content);
    await loadFonts(content.fonts);
    if (options.onOpenFileTab) {
      const { key } = await createLocalFileWithKey(content);
      options.onOpenFileTab({ fileKey: key, title: content.name });
    } else {
      host.navigate(await createLocalFile(content));
    }
  };
  const openNativeDroppedFile = async (selected: File) => {
    try {
      checkDesignFileSize(selected.size, false);
      const content = await readNativeDocument(selected);
      await openIndependentDesign(content);
    } catch (error) {
      editor.setError(
        `导入失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  const fileMenu = useRef<HTMLDetailsElement>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const appVersion = host.desktop()?.version || __FORMA_VERSION__;
  const handleSaveNative = useCallback(
    async (saveAs = false) => {
      try {
        const result = await saveFormaDocument(
          editorRef.current.historyRef.current.present,
          {
            fileKey: currentFileKey,
            saveAs,
            appVersion,
          },
        );
        if (result.saved) {
          if (result.filePath) {
            setBoundFile({
              filePath: result.filePath,
              fileName: result.fileName,
            });
          }
          setStatusToast(`已保存设计文件「${result.fileName}」`);
        }
      } catch (error) {
        editorRef.current.setError(
          `保存失败：${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },
    [appVersion, currentFileKey],
  );
  const handleSaveNativeRef = useRef(handleSaveNative);
  handleSaveNativeRef.current = handleSaveNative;
  useEffect(() => {
    const desktop = host.desktop();
    if (!desktop?.getBoundFile) return;
    let active = true;
    void desktop
      .getBoundFile(currentFileKey)
      .then((bound) => {
        if (active) setBoundFile(bound);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentFileKey]);
  useEffect(() => {
    if (agentStatus) return;
    let active = true;
    const controller = new AbortController();
    void (async () => {
      let shouldHydrate = hasConfiguredAgentHint();
      const desktopBridge = host.desktop();
      if (!shouldHydrate && desktopBridge?.hasConfiguredAgent) {
        try {
          shouldHydrate = await desktopBridge.hasConfiguredAgent();
        } catch {
          shouldHydrate = false;
        }
      }
      if (!shouldHydrate || !active) return;
      try {
        const next = await fetchAgentStatus(controller.signal);
        if (active) setAgentStatus(next);
      } catch {
        /* Leave manual workspace unaffected if agent service is unavailable. */
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [agentStatus]);
  const presetConsumedRef = useRef(false);
  useEffect(() => {
    if (presetConsumedRef.current) return;
    const url = host.currentUrl();
    const preset = options.initialPreset ?? url.searchParams.get("preset");
    const openAi =
      options.initialPreset === "ai" || url.searchParams.get("ai") === "1";
    if (!preset && !openAi) return;
    presetConsumedRef.current = true;
    if (editorRef.current.committed.nodes.length === 0) {
      if (preset === "mobile") {
        const { label, w, h } = WELCOME_FRAME_PRESETS.mobile;
        editorRef.current.addPresetFrame(label, w, h);
        setWelcomeDismissed(true);
      } else if (preset === "desktop") {
        const { label, w, h } = WELCOME_FRAME_PRESETS.desktop;
        editorRef.current.addPresetFrame(label, w, h);
        setWelcomeDismissed(true);
      }
    }
    if (openAi) {
      setWelcomeDismissed(true);
      setInlineAgentOpen(true);
      setInlineAgentFocusTick((n) => n + 1);
    }
    options.onTabPresetConsumed?.();
    if (url.searchParams.has("preset") || url.searchParams.has("ai")) {
      url.searchParams.delete("preset");
      url.searchParams.delete("ai");
      host.setRoute(url.pathname + url.search + url.hash, null, true);
    }
  }, [options.initialPreset, options.onTabPresetConsumed]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      const menu = fileMenu.current;
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    return listen(document, "pointerdown", dismiss, true);
  }, []);
  useEffect(() => {
    const desktop = host.desktop();
    if (!desktop || !tabActive) return;
    const isEditable = (el: Element | null) =>
      el instanceof HTMLElement &&
      (el.isContentEditable ||
        el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT");
    const offMenu = desktop.onMenuAction(
      (action) => {
        if (
          (action === "undo" || action === "redo" || action === "selectAll") &&
          isEditable(document.activeElement)
        ) {
          host.executeEdit(action);
          return;
        }
        editorRef.current.perform(action);
      },
      (fileAction) => {
        if (fileAction === "save" || fileAction === "saveAs") {
          void handleSaveNativeRef.current(fileAction === "saveAs");
        }
      },
    );
    return offMenu;
  }, [tabActive]);
  const agentDocument = useMemo(
    () => currentPageOnly(editor.committed),
    [editor.committed],
  );
  const views = useMemo(
    () => options.initialViews ?? new Map<string, Viewport>(),
    [doc.id, options.initialViews],
  );
  const busyReason: "ai" | "mcp" | null = agentBusyState.busy
    ? "ai"
    : mcpSessionActive
      ? "mcp"
      : null;
  const draftSession = useMemo<DraftSession>(
    () => ({
      current: () => editorRef.current.historyRef.current.present,
      unsaved: () => editorRef.current.hasUnsavedChanges(),
      replacing: () => editorRef.current.isReplacingFile(),
      flush: () => editorRef.current.flushSave(),
      release: (doc) => editorRef.current.releaseDraft(doc),
    }),
    [],
  );
  useLayoutEffect(
    () => options.registerDraft?.(draftSession),
    [options.registerDraft, draftSession],
  );
  const tabMetaCbRef = useRef(options.onTabMetaChange);
  tabMetaCbRef.current = options.onTabMetaChange;
  useLayoutEffect(() => {
    tabMetaCbRef.current?.({
      title: doc.name,
      dirty: !editor.saved,
      busyReason,
      nativePath: boundFile?.filePath ?? null,
    });
  }, [doc.name, editor.saved, busyReason, boundFile?.filePath]);
  const snapshotCbRef = useRef(options.onTabViewSnapshot);
  snapshotCbRef.current = options.onTabViewSnapshot;
  const latestSnapshotRef = useRef({
    activePage: doc.activePage,
    selectionIds: editor.selection,
    views,
  });
  latestSnapshotRef.current = {
    activePage: doc.activePage,
    selectionIds: editor.selection,
    views,
  };
  useEffect(() => {
    snapshotCbRef.current?.(latestSnapshotRef.current);
  }, [doc.activePage, editor.selection, views]);
  useEffect(() => {
    return () => {
      snapshotCbRef.current?.(latestSnapshotRef.current);
    };
  }, []);
  indexPublishedScene(doc);
  const openMenu = (x: number, y: number, layers?: string[]) =>
    setMenu({ x, y, layers });
  const runAgent = (
    operations: Operation[],
    baseRevision: number,
    accepting?: typeof editor.committed,
  ) => {
    if (
      editor.apply(operations, baseRevision, {
        allowOverExternalPreview:
          accepting !== undefined && editor.previewRef.current === accepting,
      }) === false
    )
      throw new Error(
        editorRef.current.devMode
          ? "开发检查中不能修改设计，请先按 ⇧D 返回设计。"
          : "请先确认或取消当前预览",
      );
  };
  const aiPreviewState = useMemo(() => {
    if (!pendingProposal) return null;
    if (pendingProposal.transaction.baseRevision !== editor.committed.revision)
      return null;
    try {
      const previewDoc = transact(
        editor.committed,
        pendingProposal.transaction,
      );
      const beforeMap = new Map(editor.committed.nodes.map((n) => [n.id, n]));
      const changedIds = new Set<string>(pendingProposal.createdRootIds);
      for (const n of previewDoc.nodes) {
        const prev = beforeMap.get(n.id);
        if (!prev || JSON.stringify(prev) !== JSON.stringify(n)) {
          changedIds.add(n.id);
        }
      }
      return { previewDoc, changedIds };
    } catch {
      return null;
    }
  }, [pendingProposal, editor.committed]);
  useLayoutEffect(() => {
    if (!aiPreviewState) return;
    const proposal = aiPreviewState.previewDoc;
    editor.setPreview(proposal);
    return () =>
      editor.setPreview((current) => (current === proposal ? null : current));
  }, [aiPreviewState, editor.setPreview]);
  const clearStreamingPreview = useCallback(() => {
    if (streamingPreviewDocRef.current !== null) {
      editor.setLocalPreview(streamingPreviewDocRef.current, null);
      streamingPreviewDocRef.current = null;
    }
  }, [editor.setLocalPreview]);

  const handleStreamingPreview = useCallback(
    (nextDoc: DesignDocument | null) => {
      if (nextDoc === null) {
        clearStreamingPreview();
        return;
      }
      if (!tabActiveRef.current) {
        clearStreamingPreview();
        return;
      }
      const gen = streamingGenRef.current;
      if (
        gen !== streamingGenRef.current ||
        editor.hasExternalPreview ||
        pendingProposalRef.current ||
        (editor.previewRef.current !== null &&
          editor.previewRef.current !== streamingPreviewDocRef.current)
      ) {
        return;
      }
      if (editor.setLocalPreview(streamingPreviewDocRef.current, nextDoc)) {
        streamingPreviewDocRef.current = nextDoc;
      }
    },
    [
      clearStreamingPreview,
      editor.hasExternalPreview,
      editor.previewRef,
      editor.setLocalPreview,
    ],
  );

  const styleTargetRootIds = useMemo(
    () => findTopLevelRootIds(editor.committed, editor.selection),
    [editor.committed, editor.selection],
  );
  const styleTargetLabel = useMemo(() => {
    if (!styleTargetRootIds?.length) return undefined;
    if (styleTargetRootIds.length === 1) {
      return editor.committed.nodes.find((n) => n.id === styleTargetRootIds[0])
        ?.name;
    }
    return `${styleTargetRootIds.length} 个画板`;
  }, [editor.committed.nodes, styleTargetRootIds]);

  const clearStyleSliderPreview = useCallback(() => {
    if (stylePreviewDocRef.current !== null) {
      editor.setLocalPreview(stylePreviewDocRef.current, null);
      stylePreviewDocRef.current = null;
    }
  }, [editor.setLocalPreview]);

  const cancelStyleSliderPreview = useCallback(() => {
    clearStyleSliderPreview();
    styleBaselineRef.current = null;
  }, [clearStyleSliderPreview]);

  const closeStyleSliders = useCallback(() => {
    cancelStyleSliderPreview();
    setStyleSlidersOpen(false);
  }, [cancelStyleSliderPreview]);

  const previewStyleSliders = useCallback(
    (nextValues: StyleSliderValues) => {
      if (editor.hasExternalPreview) return;
      if (
        editor.previewRef.current !== null &&
        editor.previewRef.current !== stylePreviewDocRef.current
      ) {
        return;
      }
      try {
        const baseline =
          styleBaselineRef.current ??
          captureStyleBaseline(editor.committed, styleTargetRootIds);
        styleBaselineRef.current = baseline;
        const ops = computeStyleSliderOperations(baseline, nextValues, {
          forceFontMood:
            nextValues.fontMood !== baseline.initialValues.fontMood,
        });
        if (ops.length === 0) {
          if (
            stylePreviewDocRef.current !== null &&
            editor.setLocalPreview(stylePreviewDocRef.current, null)
          ) {
            stylePreviewDocRef.current = null;
          }
          return;
        }
        const previewDoc = transact(baseline.doc, {
          baseRevision: baseline.doc.revision,
          operations: ops,
        });
        if (editor.setLocalPreview(stylePreviewDocRef.current, previewDoc)) {
          stylePreviewDocRef.current = previewDoc;
        }
      } catch {
        // Ignore transient preview errors cleanly
      }
    },
    [
      editor.committed,
      editor.hasExternalPreview,
      editor.previewRef,
      editor.setLocalPreview,
      styleTargetRootIds,
    ],
  );

  const commitStyleSliders = useCallback(
    (nextValues: StyleSliderValues) => {
      const baseline =
        styleBaselineRef.current ??
        captureStyleBaseline(editor.committed, styleTargetRootIds);
      clearStyleSliderPreview();
      const ops = computeStyleSliderOperations(baseline, nextValues, {
        forceFontMood: nextValues.fontMood !== baseline.initialValues.fontMood,
      });
      const directionOp: Operation = {
        type: "setDesignDirection",
        direction: {
          markdown: editor.committed.designDirection?.markdown ?? "",
          presetId: editor.committed.designDirection?.presetId,
          styleTokens: nextValues,
          updatedAt: new Date().toISOString(),
        },
      };
      editor.attempt(() => editor.apply([...ops, directionOp]));
      setStyleSliderValues(nextValues);
      styleBaselineRef.current = null;
    },
    [clearStyleSliderPreview, editor, styleTargetRootIds],
  );

  const readCommittedStyleSliderValues = useCallback(
    (targetDoc: DesignDocument): StyleSliderValues => {
      const tokens = targetDoc.designDirection?.styleTokens;
      if (tokens) return { ...tokens };
      const families = targetDoc.nodes
        .map((n) => n.style.fontFamily)
        .filter((f): f is string => Boolean(f))
        .join(" ")
        .toLowerCase();
      let baselineMood: StyleSliderValues["fontMood"] = "modern";
      if (/mono|courier|consolas|menlo|jetbrains|fira code/.test(families)) {
        baselineMood = "mono";
      } else if (
        /serif|songti|georgia|playfair|times|garamond|mincho/.test(families)
      ) {
        baselineMood = "editorial";
      } else if (/nunito|fredoka|quicksand|rounded|maru|comic/.test(families)) {
        baselineMood = "playful";
      }
      return { ...DEFAULT_STYLE_SLIDER_VALUES, fontMood: baselineMood };
    },
    [],
  );

  const resetStyleSliders = useCallback(() => {
    const baseline =
      styleBaselineRef.current ??
      captureStyleBaseline(editor.committed, styleTargetRootIds);
    clearStyleSliderPreview();
    styleBaselineRef.current = null;
    const resetValues: StyleSliderValues = { ...DEFAULT_STYLE_SLIDER_VALUES };
    const ops = computeStyleSliderOperations(baseline, resetValues, {
      forceFontMood: true,
    });
    const existingDirection = editor.committed.designDirection;
    const directionOp: Operation = {
      type: "setDesignDirection",
      direction:
        existingDirection?.markdown || existingDirection?.presetId
          ? {
              markdown: existingDirection.markdown ?? "",
              presetId: existingDirection.presetId,
              styleTokens: resetValues,
              updatedAt: new Date().toISOString(),
            }
          : null,
    };
    editor.attempt(() => editor.apply([...ops, directionOp]));
    setStyleSliderValues(resetValues);
  }, [clearStyleSliderPreview, editor, styleTargetRootIds]);

  useEffect(() => {
    if (!styleSlidersOpen) return;
    if (stylePreviewDocRef.current !== null) return;
    setStyleSliderValues(readCommittedStyleSliderValues(editor.committed));
  }, [
    styleSlidersOpen,
    editor.committed.id,
    editor.committed.revision,
    editor.committed.designDirection?.styleTokens,
    readCommittedStyleSliderValues,
  ]);

  useEffect(() => {
    tabActiveRef.current = tabActive;
    if (!tabActive) {
      streamingGenRef.current += 1;
      clearStreamingPreview();
      closeStyleSliders();
    }
  }, [tabActive, clearStreamingPreview, closeStyleSliders]);

  useEffect(() => {
    if (editor.hasExternalPreview && styleSlidersOpen) {
      closeStyleSliders();
    }
  }, [editor.hasExternalPreview, styleSlidersOpen, closeStyleSliders]);

  const survivingExplorationItems = useMemo(() => {
    if (explorationItems.length === 0) return [];
    const liveNodeIds = new Set(editor.committed.nodes.map((n) => n.id));
    return explorationItems.filter((item) => liveNodeIds.has(item.rootId));
  }, [editor.committed.nodes, explorationItems]);

  useLayoutEffect(() => {
    if (explorationItems.length === 0) return;
    if (survivingExplorationItems.length < 2) {
      setExplorationItems([]);
      setActiveExplorationRootId("");
      return;
    }
    if (survivingExplorationItems.length !== explorationItems.length) {
      setExplorationItems(survivingExplorationItems);
    }
    if (
      !survivingExplorationItems.some(
        (item) => item.rootId === activeExplorationRootId,
      )
    ) {
      setActiveExplorationRootId(survivingExplorationItems[0].rootId);
    }
  }, [explorationItems, survivingExplorationItems, activeExplorationRootId]);

  const committedPage = editor.committed.activePage;
  const previousIdentity = useRef({
    file: doc.id,
    page: committedPage,
    scope: currentScopeId,
  });
  useLayoutEffect(() => {
    const previous = previousIdentity.current;
    if (
      previous.file === doc.id &&
      previous.page === committedPage &&
      previous.scope === currentScopeId
    )
      return;
    previousIdentity.current = {
      file: doc.id,
      page: committedPage,
      scope: currentScopeId,
    };
    if (
      previous.scope !== currentScopeId &&
      (pendingProposal || agentBusyState.busy)
    ) {
      setStatusToast(staleProposalMessage, "warning");
    }
    clearStreamingPreview();
    closeStyleSliders();
    setExplorationItems([]);
    setActiveExplorationRootId("");
    if (previous.file === doc.id && previous.page !== committedPage)
      discardPendingProposal();
    else setPendingProposal(null);
    setExternalChatRequest(null);
    setLastAppliedProposalEvent(null);
    setAgentCancelToken((token) => token + 1);
    setActiveCommentId(null);
  }, [doc.id, committedPage, currentScopeId]);

  async function commitAgentProposal(proposal: PendingAgentProposal) {
    if (fileLifetimeInvalid || committingProposalRef.current) return false;
    committingProposalRef.current = true;
    setCommittingProposal(true);
    try {
      let expectedLifetimeToken: string | undefined;
      let expectedDocumentEpoch: number | undefined;
      let liveProject: ProjectSpace | null;
      try {
        [expectedLifetimeToken, expectedDocumentEpoch] = await Promise.all([
          getLifetimeToken(),
          getDocumentEpoch(),
        ]);
        liveProject = await getFileProjectSpace(currentFileKey, {
          requireDurable: host.hasDatabase(),
          expectedLifetimeToken,
          expectedDocumentEpoch,
          expectedDocId: doc.id,
          requireBoundLifetime: host.hasDatabase(),
        });
      } catch (error) {
        if (isFileLifetimeMismatchError(error)) {
          if (
            proposalContext.current.currentFileKey === currentFileKey &&
            editor.historyRef.current.present.id === doc.id
          )
            invalidateFileLifetime();
        } else if (proposalContext.current.pendingProposal === proposal) {
          setPendingProposal(null);
          setError("无法核验当前文件所属项目空间，已丢弃本次结果");
        }
        return false;
      }
      const liveScopeId = resolveProjectMemoryScope({
        fileKey: currentFileKey,
        project: liveProject,
      }).scopeProjectId;
      if (
        proposalContext.current.pendingProposal !== proposal ||
        (proposal.codexSelection !== undefined &&
          proposal.codexSelection !== proposalContext.current.codexSelection)
      )
        return false;
      if (
        liveScopeId !== proposal.scopeProjectId ||
        liveScopeId !== proposalContext.current.currentScopeId
      ) {
        resetProjectScope(liveProject, staleProposalMessage);
        return false;
      }
      const beforeDoc = editor.historyRef.current.present;
      if (
        beforeDoc.id !== doc.id ||
        beforeDoc.activePage !== doc.activePage ||
        proposal.transaction.baseRevision !== beforeDoc.revision
      )
        throw new Error("文件或页面已变更，请重新生成提案");
      clearStreamingPreview();
      runAgent(
        proposal.transaction.operations,
        proposal.transaction.baseRevision,
        aiPreviewState?.previewDoc,
      );
      const afterDoc = editor.historyRef.current.present;
      if (proposal.explorationCount === 3) {
        const rootIds = proposal.createdRootIds.filter((id) =>
          afterDoc.nodes.some((n) => n.id === id && n.parentId === null),
        );
        if (rootIds.length >= 2) {
          const items: ExplorationDirectionItem[] = rootIds.map(
            (rootId, index) => {
              const node = afterDoc.nodes.find((n) => n.id === rootId);
              const spec = EXPLORATION_DIRECTIONS[index];
              return {
                rootId,
                title: node?.name || spec?.title || `方案 ${index + 1}`,
                rationale: spec?.summary ?? "并排对比候选方向",
                presetId: spec?.id,
              };
            },
          );
          setExplorationItems(items);
          setActiveExplorationRootId(items[0].rootId);
        }
      }
      setPendingProposal(null);
      setLastAppliedProposalEvent({
        id: ++appliedSeqRef.current,
        proposal,
        beforeDoc,
        afterDoc,
        scopeProjectId: currentScopeId,
        fileKey: currentFileKey,
        archiveNote: archiveAppliedProposal(
          memory,
          proposal,
          beforeDoc,
          afterDoc,
          currentFileKey,
          expectedLifetimeToken,
          expectedDocumentEpoch,
          episodeArchive.recordReceipt,
        ),
      });
      return true;
    } finally {
      committingProposalRef.current = false;
      setCommittingProposal(false);
    }
  }

  const applyPendingProposal = async () => {
    if (!pendingProposal) return;
    const applied = pendingProposal;
    try {
      if (!(await commitAgentProposal(applied))) return;
      if (applied.proposalId) {
        void bridgeSnapshotRef.current
          ?.ackProposal(applied.proposalId, "applied")
          .catch(() => {});
      }
      if (applied.taskId) {
        taskProposalsRef.current.delete(applied.taskId);
        setStatusToast(
          "已应用外部任务方案，可继续微调并在顶栏「外部 Agent 任务」中确认回传",
        );
      }
      const rootIds = applied.createdRootIds.filter((id) =>
        editor.historyRef.current.present.nodes.some((node) => node.id === id),
      );
      if (rootIds.length) {
        editor.setSelection(rootIds);
        requestAnimationFrame(() => editor.api.current?.fit(rootIds));
      }
    } catch (e) {
      editor.setError(e instanceof Error ? e.message : String(e));
    }
  };
  const discardPendingProposal = () => {
    const discarded = pendingProposal;
    clearStreamingPreview();
    setPendingProposal(null);
    editor.setPreview((current) =>
      current === aiPreviewState?.previewDoc ? null : current,
    );
    if (discarded?.proposalId && !discarded.taskId) {
      void bridgeSnapshotRef.current
        ?.ackProposal(discarded.proposalId, "discarded")
        .catch(() => {});
    }
  };
  const handleExternalPendingProposal = useCallback(
    (proposal: PendingIntegrationProposal) => {
      clearStreamingPreview();
      if (proposal.taskId) {
        taskProposalsRef.current.set(proposal.taskId, proposal);
        setStatusToast(
          "收到外部 Agent 设计任务，可在画布审阅或顶栏任务箱回传",
          "info",
        );
      }
      setPendingProposal(proposal);
    },
    [clearStreamingPreview],
  );
  const handleAutoApplyTransaction = useCallback(
    async (
      tx: Transaction,
      meta: { proposalId?: string; taskId?: string; summary?: string },
    ) => {
      const beforeDoc = editor.historyRef.current.present;
      if (tx.baseRevision !== beforeDoc.revision) {
        throw new Error("画布已发生变更，无法自动应用外部方案");
      }
      clearStreamingPreview();
      runAgent(tx.operations, tx.baseRevision);
      const afterDoc = editor.historyRef.current.present;
      setPendingProposal(null);
      editor.setPreview((current) =>
        current === aiPreviewState?.previewDoc ? null : current,
      );
      if (meta.proposalId) {
        await bridgeSnapshotRef.current
          ?.ackProposal(meta.proposalId, "applied")
          .catch(() => {});
      }
      if (meta.taskId) {
        taskProposalsRef.current.delete(meta.taskId);
        await bridgeSnapshotRef.current?.completeTask(
          meta.taskId,
          "已按受信任会话自动应用并回传",
          afterDoc,
        );
      }
      setStatusToast("已自动应用外部 Agent 方案（可按 ⌘Z 单步撤销）");
    },
    [editor, runAgent],
  );
  const handleCompleteInboxTask = useCallback(
    async (taskId: string) => {
      const snapshot = bridgeSnapshotRef.current;
      if (!snapshot?.connected) throw new Error("外部 Agent 会话已断开");
      if (pendingProposal?.taskId === taskId) {
        const applied = await commitAgentProposal(pendingProposal);
        if (!applied) throw new Error("应用外部任务方案失败");
        if (pendingProposal.proposalId) {
          await snapshot
            .ackProposal(pendingProposal.proposalId, "applied")
            .catch(() => {});
        }
        taskProposalsRef.current.delete(taskId);
      } else {
        const cached = taskProposalsRef.current.get(taskId);
        if (
          cached &&
          cached.transaction.baseRevision ===
            editor.historyRef.current.present.revision
        ) {
          runAgent(
            cached.transaction.operations,
            cached.transaction.baseRevision,
          );
          if (cached.proposalId) {
            await snapshot
              .ackProposal(cached.proposalId, "applied")
              .catch(() => {});
          }
          taskProposalsRef.current.delete(taskId);
        }
      }
      const latestDoc = editor.historyRef.current.present;
      await snapshot.completeTask(taskId, undefined, latestDoc);
      setStatusToast("已将最新画布产物回传给外部 Agent");
    },
    [editor, pendingProposal, runAgent],
  );
  const handleRejectInboxTask = useCallback(
    async (taskId: string, reason?: string) => {
      if (pendingProposal?.taskId === taskId) {
        setPendingProposal(null);
        editor.setPreview((current) =>
          current === aiPreviewState?.previewDoc ? null : current,
        );
      }
      taskProposalsRef.current.delete(taskId);
      await bridgeSnapshotRef.current?.rejectTask(taskId, reason);
      setStatusToast("已拒绝外部 Agent 任务");
    },
    [editor, pendingProposal],
  );
  const pendingInboxCount = countPendingInboxTasks(bridgeSnapshot?.tasks ?? []);
  const showAgentInboxButton =
    Boolean(bridgeSnapshot?.connected) ||
    (bridgeSnapshot?.tasks.length ?? 0) > 0;
  const updateComments = (nextComments: DesignComment[]) => {
    editor.attempt(() =>
      editor.apply([{ type: "setComments", comments: nextComments }]),
    );
  };
  function exportReactProject(scope: "selection" | "file") {
    void downloadReactProject(editor.committed, editor.selection, scope).catch(
      (error) => editor.setError(String(error)),
    );
  }
  const exportFileProject = () => exportReactProject("file");
  const exportSelectionProject = () => exportReactProject("selection");
  const openFullChat = () => {
    setTab("agent");
    if (compact) setCompactPanel("left");
    else setLeftOpen(true);
    setInlineAgentOpen(false);
    requestAnimationFrame(() =>
      leftPanelRef.current
        ?.querySelector<HTMLElement>(
          '.agent-composer textarea:enabled, .agent-composer [aria-label="停止生成"]',
        )
        ?.focus({ preventScroll: true }),
    );
  };
  const exportBackup = recoveryAction(
    () => editor.historyRef.current.present,
    exportRecoveryBackup,
  );
  const reviewWriteback = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selected = event.currentTarget.files?.[0],
      origin = writebackOrigin.current;
    event.currentTarget.value = "";
    if (!selected || !origin) return;
    try {
      const review = await reviewProjectWriteback(origin.base, selected);
      if (editor.activationTokenRef.current !== origin.activation) return;
      if (editor.historyRef.current.present !== origin.base)
        throw Error("设计稿在读取工程期间发生变化，请重新选择工程");
      setWriteback({ ...origin, review });
    } catch (err) {
      if (editor.activationTokenRef.current === origin.activation)
        editor.setError(String(err));
    }
  };
  const inspectProject = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";
    if (selectedFile)
      try {
        const bytes = await host.readBytes(selectedFile);
        const report = await previewReactProjectUpdate(editor.committed, bytes);
        if (!report.conflicts.length) {
          await applyReactProjectUpdate(editor.committed, bytes, {});
        } else {
          setProjectUpdate({ zipBytes: bytes, preview: report });
        }
      } catch (error) {
        editor.setError(String(error));
      }
  };
  const openHome = () => {
    if (options.onOpenHome) options.onOpenHome();
    else host.navigate(homeUrl());
  };
  const createBlankDesign = () => {
    if (options.onNewDesignTab) {
      options.onNewDesignTab({
        projectId: activeProject?.id,
        preset: "blank",
      });
    } else {
      void newBlankFile(activeProject?.id).catch((err) =>
        editor.setError(String(err)),
      );
    }
  };
  const closeFileMenu = () => {
    if (fileMenu.current) fileMenu.current.open = false;
  };
  const focusFileMenu = () =>
    fileMenu.current?.querySelector("summary")?.focus();
  const openRecentDesign = (target: { fileKey: string; title: string }) => {
    closeFileMenu();
    if (options.onOpenFileTab) options.onOpenFileTab(target);
    else host.navigate(fileUrl(target.fileKey));
  };
  const openRecentHome = () => {
    closeFileMenu();
    if (options.onOpenHome) options.onOpenHome();
    else host.navigate(homeUrl());
  };
  const downloadCurrentDesign = () => {
    downloadFormaFile(editor.committed, appVersion);
  };
  const recoverSavedVersion = () => void editor.recoverPrevious();
  const downloadRecoveryData = () => void editor.downloadBackup();
  const renameOnBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    const name = event.target.value.trim();
    if (name && name !== doc.name)
      editor.attempt(() =>
        editor.importDocument({ ...editor.committed, name }),
      );
    else event.target.value = doc.name;
  };
  const openCodePreview = (ev: React.MouseEvent<HTMLButtonElement>) => {
    ev.currentTarget.focus();
    editor.attempt(() => setCodeOpen(true));
  };
  const playPrototype = () =>
    editor.attempt(() => {
      prototypeProgram(linkedPrototypeScene(doc));
      setPreview({ open: true });
    });
  const previewPrototype = (startFrameId: string | undefined) =>
    editor.attempt(() => {
      prototypeProgram(linkedPrototypeScene(doc));
      setPreview({ open: true, startFrameId });
    });
  const applyChanges = (ops: Operation[]) =>
    editor.attempt(() => editor.apply(ops));
  const playFlow = (frameId: string) =>
    editor.attempt(() => {
      prototypeProgram(linkedPrototypeScene(doc));
      setPreview({ open: true, startFrameId: frameId });
    });
  const createWelcomeFrame = (label: string, width: number, height: number) => {
    editor.addPresetFrame(label, width, height);
    setWelcomeDismissed(true);
  };
  const updateDeveloperMetadata = (id: string, patch: Partial<DesignNode>) =>
    editor.attempt(() =>
      editor.apply([{ type: "update", id, patch }], undefined, {
        developerMetadata: true,
      }),
    );
  const openFullCode = () => editor.attempt(() => setCodeOpen(true));
  const setPageColor = (color: string, alpha: number) =>
    editor.updatePageBackground(color, alpha);
  const togglePageColor = () =>
    editor.attempt(() =>
      editor.apply([
        {
          type: "setPageBackground",
          color:
            doc.pageBackground ?? (uiTheme === "dark" ? "#1e1e1e" : "#f5f5f5"),
          opacity: doc.pageBackgroundOpacity ?? 1,
          visible: doc.pageBackgroundVisible === false,
        },
      ]),
    );
  const insertPreset = (item: { label: string; w: number; h: number }) =>
    editor.addPresetFrame(item.label, item.w, item.h);
  const renameCurrent = (name: string) =>
    editor.importDocument({ ...editor.committed, name });
  const revealIssue = (page: string, id: string) => {
    if (page !== editor.committed.activePage && editor.committed.pages)
      editor.switchPage(page);
    editor.setSelection([id]);
    setShowImportReport(false);
    requestAnimationFrame(() => editor.api.current?.fit([id]));
  };
  const checkPrototype = () =>
    editor.attempt(() => {
      prototypeProgram(linkedPrototypeScene(editor.committed));
      comparison.close();
      setPreview({
        open: true,
        check: true,
        startFrameId: comparison.flow?.steps[0].sourceId,
      });
    });
  const applyWriteback = () => {
    if (!writeback) return;

    if (
      editor.historyRef.current.present !== writeback.base ||
      editor.activationTokenRef.current !== writeback.activation ||
      editor.previewRef.current
    ) {
      setWriteback(null);
      editor.setError("设计稿或选项卡已变化，请重新核对工程");
      return;
    }
    editor.attempt(() => {
      editor.importDocument(writeback.review.next);
      setWriteback(null);
    });
  };
  const replaceCurrentDesign = async (copy: DesignDocument) => {
    if (!replacement) return;

    await editor.replaceFromFile(
      replacement.incoming,
      replacement.original,
      copy,
      replacement.stillCurrent,
    );
    setPromoteModalOpen(false);
    editor.setSelection([]);
    setStatusToast(`旧稿已保存在本机文件「${copy.name}」`);
    requestAnimationFrame(() => editor.api.current?.fit());
  };
  const openDesignSelection = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    // Direct file injection by existing embedded callers bypasses the
    // picker entirely. No UI, keyboard or drop handler uses this path.
    const chooser =
      pendingFileChooserRef.current ?? snapshotFileChooser("embedded");
    pendingFileChooserRef.current = null;
    const input = event.currentTarget;
    const selected = input.files?.[0];
    input.value = "";
    if (!selected) return;
    const originIsCurrent = () =>
      editorRef.current.tabActive &&
      editor.activationTokenRef.current === chooser.originActivationToken &&
      documentSessionRef.current === chooser.originSession &&
      // History is published synchronously, even before the session render.
      editorRef.current.committed === editor.historyRef.current.present;
    if (!originIsCurrent() || editor.isReplacingFile()) return;
    const importSeq =
      chooser.mode === "open" ? undefined : ++latestInPlaceImportSeqRef.current;
    const canFinish = () =>
      chooser.mode === "open" ||
      (latestInPlaceImportSeqRef.current === importSeq && originIsCurrent());
    try {
      const external = await isExternalDesign(selected);
      if (!canFinish()) return;
      checkDesignFileSize(selected.size, external);
      if (external) {
        if (chooser.mode === "replace" && /\.forma$/i.test(selected.name))
          throw new Error(
            "无法读取这份 Forma 文件，请检查文件是否完整。原稿未变更。",
          );
        if (chooser.mode === "replace")
          throw new Error(
            "替换仅支持 Forma 文件。请用「打开设计文件」导入其他格式。",
          );
        openExternalFile(selected);
        return;
      }
      const content = await readNativeDocument(selected);
      if (!canFinish()) return;
      if (chooser.mode === "replace") {
        if (chooser.originDocument !== editor.historyRef.current.present)
          throw new Error("当前稿已变更，请重新选择文件。");
        setReplacement({
          original: chooser.originDocument,
          incoming: content,
          filename: selected.name,
          stillCurrent: canFinish,
        });
        return;
      }
      if (chooser.mode === "open") {
        await openIndependentDesign(content);
        return;
      }
      await loadFonts(content.fonts);
      if (!canFinish()) return;
      editor.importDocument(content, { replacedDocument: true });
      setPromoteModalOpen(false);
      editor.setSelection([]);
      requestAnimationFrame(() => editor.api.current?.fit());
    } catch (error) {
      if (!canFinish() || !originIsCurrent()) return;
      editor.setError(
        `导入失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  const desktopClient = !!host.desktop();
  const exploration =
    survivingExplorationItems.length >= 2
      ? {
          directions: survivingExplorationItems,
          activeRootId: survivingExplorationItems.some(
            (item) => item.rootId === activeExplorationRootId,
          )
            ? activeExplorationRootId
            : survivingExplorationItems[0].rootId,
          busy: editor.hasPreview || committingProposal,
          onFocusDirection(rootId: string) {
            setActiveExplorationRootId(rootId);
            editor.setSelection([rootId]);
            requestAnimationFrame(() => editor.api.current?.fit([rootId]));
          },
          onAdopt(chosenRootId: string) {
            if (
              !survivingExplorationItems.some(
                (item) => item.rootId === chosenRootId,
              )
            ) {
              return;
            }
            const ids = survivingExplorationItems.map((item) => item.rootId);
            const ops = buildExplorationAdoptionOperations(
              editor.committed,
              ids,
              chosenRootId,
            );
            if (ops.length > 0) {
              editor.attempt(() => editor.apply(ops));
            }
            setExplorationItems([]);
            setActiveExplorationRootId("");
            editor.setSelection([chosenRootId]);
            requestAnimationFrame(() =>
              editor.api.current?.fit([chosenRootId]),
            );
          },
          onKeepAll() {
            const ids = survivingExplorationItems.map((item) => item.rootId);
            const ops = buildExplorationAdoptionOperations(
              editor.committed,
              ids,
              "all",
            );
            if (ops.length > 0) {
              editor.attempt(() => editor.apply(ops));
            }
            setExplorationItems([]);
            setActiveExplorationRootId("");
          },
          onDiscard() {
            const ids = survivingExplorationItems.map((item) => item.rootId);
            const ops: Operation[] = ids
              .filter(
                (id) =>
                  editor.committed.nodes.some((n) => n.id === id) &&
                  !isLocked(editor.committed, id) &&
                  !instanceAncestor(editor.committed, id),
              )
              .map((id) => ({ type: "remove", id }));
            if (ops.length > 0) {
              editor.attempt(() => editor.apply(ops));
            }
            setExplorationItems([]);
            setActiveExplorationRootId("");
          },
        }
      : null;
  const handleFileMenuKeys = (e: React.KeyboardEvent<HTMLDetailsElement>) => {
    if (e.key === "Escape") {
      e.currentTarget.open = false;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.querySelector("summary")?.focus();
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.open = true;
      const items = Array.from(
        e.currentTarget.querySelectorAll<HTMLElement>(
          "button:not(:disabled),a[href]",
        ),
      );
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? items.length - 1
            : e.key === "ArrowDown"
              ? (i + 1) % items.length
              : (Math.max(i, 0) + items.length - 1) % items.length;
      items[next]?.focus();
    }
  };
  const chooseWritebackSource = () => {
    writebackOrigin.current = {
      base: editor.historyRef.current.present,
      activation: editor.activationTokenRef.current,
    };
    writebackFile.current?.click();
  };
  const openMobileExample = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      options.onOpenExampleTab &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.button === 0
    ) {
      event.preventDefault();
      options.onOpenExampleTab({
        example: "mobile-studio",
        edition: "atlas",
        page: "atlas",
        node: "atlas-tablet-root",
        title: "移动设计研究室",
      });
    }
  };
  const openShowcase = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      options.onOpenExampleTab &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.button === 0
    ) {
      event.preventDefault();
      options.onOpenExampleTab({
        example: "aura-showcase",
        title: "SaaS 工作台样例",
      });
    }
  };
  const toggleStyleSliders = () => {
    if (styleSlidersOpen) {
      closeStyleSliders();
    } else {
      styleBaselineRef.current = null;
      setStyleSliderValues(readCommittedStyleSliderValues(editor.committed));
      setStyleSlidersOpen(true);
    }
  };
  const selectMatching = () => editor.perform("selectMatching");
  const getLatestDocument = () => editor.historyRef.current.present;
  const showExplorations = (ids: string[]) => {
    const liveDoc = editor.historyRef.current.present;
    const rootIds = ids.filter((id) =>
      liveDoc.nodes.some((n) => n.id === id && n.parentId === null),
    );
    if (rootIds.length < 2) return;
    const items: ExplorationDirectionItem[] = rootIds.map((rootId, index) => {
      const node = liveDoc.nodes.find((n) => n.id === rootId);
      const spec = EXPLORATION_DIRECTIONS[index];
      return {
        rootId,
        title: node?.name || spec?.title || `方案 ${index + 1}`,
        rationale: spec?.summary ?? "并排对比候选方向",
        presetId: spec?.id,
      };
    });
    setExplorationItems(items);
    setActiveExplorationRootId(items[0].rootId);
  };
  const followDrawing = () => {
    const follow = editor.api.current?.followDrawing();
    if (!follow) return;
    return (ids: string[], selection?: string[]) => {
      if (follow(ids) && selection) editor.setSelection(selection);
    };
  };
  const focusNodes = (ids: string[]) => {
    editor.setSelection(ids);
    requestAnimationFrame(() => editor.api.current?.fit(ids));
  };
  const focusNode = (id: string) => {
    editor.setSelection([id]);
    requestAnimationFrame(() => editor.api.current?.fit([id]));
  };
  const updateAgentBusyState = (
    busy: boolean,
    progressText: string,
    error: string,
    progressSource: LiveTextSource | undefined,
    thoughtSource: LiveTextSource | undefined,
    completion: { id: string; text: string } | undefined,
  ) =>
    setAgentBusyState({
      busy,
      progressText,
      error,
      progressSource,
      thoughtSource,
      completion,
    });
  const closeInlineAgent = () => {
    setInlineAgentOpen(false);
    requestAnimationFrame(() => {
      const stage = canvasStageRef.current;
      const target =
        stage?.querySelector<HTMLButtonElement>(".canvas-selection-agent") ??
        stage;
      target?.focus({ preventScroll: true });
    });
  };
  const importDocument = editor.importDocument;
  const showCommands = () => editor.setPalette(true);
  const hideCommands = () => editor.setPalette(false);
  const showHelp = () => editor.setHelp(true);
  const hideHelp = () => editor.setHelp(false);
  const undoAgentChange = () => editor.undo();
  const dismissError = () => editor.setError("");
  const reportError = editor.setError;
  const viewportCenter = () => editor.api.current?.center();
  const cancelAgent = () => setAgentCancelToken((n) => n + 1);
  const transferDraft: NonNullable<CanvasAgentBarProps["transferDraft"]> = (
    draft,
  ) =>
    canvasDraftReceiver.current?.({
      ...draft,
      mentions: draft.mentions.map(capturePickerMention),
    }) ?? false;
  const submitCanvasPrompt = (
    input: Parameters<CanvasAgentBarProps["onSendPrompt"]>[0],
  ) => {
    chatSeqRef.current += 1;
    setExternalChatRequest({
      id: chatSeqRef.current,
      pageId: doc.activePage,
      scopeProjectId: currentScopeId,
      prompt: input.prompt,
      mentions: input.mentions.map(capturePickerMention),
      attachments: input.attachments,
      routingPreference: input.routingPreference,
      explorationCount: input.explorationCount,
    });
  };
  const exitScale = () => editor.setTool("select");
  const wrapSelection = () => editor.perform("wrapSection");
  const toggleDevStatus = () => editor.perform("toggleDevStatus");
  const locateFlowIssue = (id: string) => {
    comparison.close();
    editor.setSelection([id]);
    setInspectorTab("prototype");
    requestAnimationFrame(() => editor.api.current?.fit([id]));
  };

  function handleFileNameKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") event.currentTarget.blur();
  }
  return {
    options,
    tabActive,
    devMode,
    editor,
    doc,
    views,
    actions: {
      closeFileMenu,
      closeProfile() {
        setProfileOpen(false);
        focusFileMenu();
      },
      showReleaseNotes() {
        focusFileMenu();
        setReleaseNotesOpen(true);
      },
      startWelcomeChat() {
        setWelcomeDismissed(true);
        openInlineAgent();
      },
      openFromFiles(selected: File, projectId: string | null) {
        setFilesOpen(false);
        openExternalFile(selected, projectId);
      },
      closeImportReport() {
        setExternalFile(undefined);
        setShowImportReport(false);
      },
      closeSketchReconstruction() {
        setSketchReconstructOpen(false);
        setSketchReconstructInitialAttachment(null);
      },
      selectComment(id: string | null) {
        setActiveCommentId(id);
        if (id && !showComments) setShowComments(true);
      },
      closeModelConfig() {
        setModelConfigOpen(false);
        setModelConfigInitialTab("connect");
      },
      resetIntegrations() {
        setIntegrationsOpen(false);
        setIntegrationsMounted(false);
      },

      handleFileNameKey,
      getLifetimeToken: editor.getLifetimeToken,
      getDocumentEpoch: editor.getDocumentEpoch,
      beginAgentTurn: editor.beginAgentTurn,
      applyAgentTurnStep: editor.applyAgentTurnStep,
      finishAgentTurn: editor.finishAgentTurn,
      rollbackAgentTurn: editor.rollbackAgentTurn,
      homeUrl,
      importDocument,
      showCommands,
      hideCommands,
      showHelp,
      hideHelp,
      undoAgentChange,
      dismissError,
      reportError,
      viewportCenter,
      handleFileMenuKeys,
      chooseWritebackSource,
      openMobileKit: options.onOpenExampleTab
        ? () => options.onOpenExampleTab?.({ example: "forma-mobile" })
        : undefined,
      openMobileExample,
      openShowcase,
      toggleStyleSliders,
      selectMatching,
      getLatestDocument,
      showExplorations,
      followDrawing,
      focusNodes,
      focusNode,
      updateAgentBusyState,
      closeInlineAgent,
      submitCanvasPrompt,
      exitScale,
      wrapSelection,
      toggleDevStatus,
      locateFlowIssue,
      setDevMode,
      setUiTheme,
      setTab,
      setLibraryManagerOpen,
      togglePanel,
      setDesignSystemTarget,
      openDesignSystem,
      setCodeOpen,
      setShowComments,
      setBatchExportOpen,
      setLintOpen,
      setCommentsOpen,
      setActiveCommentId,
      setModelConfigOpen,
      setModelConfigInitialTab,
      openModelConfig,
      setIntegrationsOpen,
      setIntegrationsMounted,
      setMcpSessionActive,
      setBridgeSnapshot,
      setInboxOpen,
      setFileMenuOpen,
      openIntegrations,
      setInlineAgentOpen,
      registerCanvasDraftReceiver,
      setCanvasEngine,
      setAgentStatus,
      setAgentWorkingState,
      setLocalCodex,
      setPendingProposal,
      setExternalChatRequest,
      setPinToolActive,
      setActivePinId,
      setSketchReconstructOpen,
      setSketchReconstructInitialAttachment,
      cancelAgent,
      transferDraft,
      toggleDevMode,
      openInlineAgent,
      toggleViewOption,
      toggleAllUI,
      setWriteback,
      setProjectUpdate,
      setInspectorTab,
      setPreview,
      setReleaseNotesOpen,
      setProfileOpen,
      setFilesOpen,
      setMemoryNotice,
      setPromoteModalOpen,
      setStatusNotice,
      setStatusToast,
      setWelcomeDismissed,
      openSketchReconstructModal,
      handleAddPin,
      handleDropPinAtNode,
      handleUpdatePinPrompt,
      handleRemovePin,
      handleClearPins,
      handleSubmitPins,
      handleSubmitSketchReconstruct,
      invalidateFileLifetime,
      refreshProjectMemory,
      resetProjectScope,
      installProjectLibrary,
      setMenu,
      setReplacement,
      activateFileInput,
      previewTaskProposal,
      showFileChooser,
      setExternalFile,
      setShowImportReport,
      openExternalFile,
      openNativeDroppedFile,
      handleSaveNative,
      openMenu,
      handleStreamingPreview,
      cancelStyleSliderPreview,
      closeStyleSliders,
      previewStyleSliders,
      commitStyleSliders,
      resetStyleSliders,
      commitAgentProposal,
      applyPendingProposal,
      discardPendingProposal,
      handleExternalPendingProposal,
      handleAutoApplyTransaction,
      handleCompleteInboxTask,
      handleRejectInboxTask,
      updateComments,
      exportFileProject,
      exportSelectionProject,
      openFullChat,
      exportBackup,
      reviewWriteback,
      inspectProject,
      openHome,
      createBlankDesign,
      openRecentDesign,
      openRecentHome,
      downloadCurrentDesign,
      recoverSavedVersion,
      downloadRecoveryData,
      renameOnBlur,
      openCodePreview,
      playPrototype,
      previewPrototype,
      applyChanges,
      playFlow,
      createWelcomeFrame,
      updateDeveloperMetadata,
      openFullCode,
      setPageColor,
      togglePageColor,
      insertPreset,
      renameCurrent,
      revealIssue,
      checkPrototype,
      applyWriteback,
      replaceCurrentDesign,
      openDesignSelection,
    },
    state: {
      leftPanelId,
      rightPanelId,
      uiTheme,
      tab,
      libraryManagerOpen,
      compact,
      showLeft,
      showRight,
      designSystemTarget,
      codeOpen,
      showComments,
      batchExportOpen,
      lintOpen,
      commentsOpen,
      activeCommentId,
      modelConfigOpen,
      modelConfigInitialTab,
      integrationsOpen,
      integrationsMounted,
      bridgeSnapshot,
      inboxOpen,
      fileMenuOpen,
      boundFile,
      inlineAgentOpen,
      selectionAnchor,
      canvasEngine,
      agentStatus,
      agentWorkingState,
      localCodex,
      pendingProposal,
      committingProposal,
      externalChatRequest,
      pinToolActive,
      pins,
      activePinId,
      sketchReconstructOpen,
      sketchReconstructInitialAttachment,
      styleSlidersOpen,
      styleSliderValues,
      lastAppliedProposalEvent,
      agentCancelToken,
      agentBusyState,
      inlineAgentFocusTick,
      viewOptions,
      uiHidden,
      writeback,
      projectUpdate,
      inspectorTab,
      preview,
      releaseNotesOpen,
      profileOpen,
      filesOpen,
      currentFileKey,
      comparison,
      fileLifetimeInvalid,
      activeProject,
      currentScopeId,
      chatSessionKey,
      sectionPreviews,
      memoryNotice,
      episodeArchive,
      promoteModalOpen,
      statusNotice,
      welcomeDismissed,
      saveCopy,
      menu,
      replacement,
      externalFile,
      showImportReport,
      externalImportProjectId,
      appVersion,
      agentDocument,
      busyReason,
      aiPreviewState,
      styleTargetLabel,
      pendingInboxCount,
      showAgentInboxButton,
      desktopClient,
      exploration,
    },
    refs: {
      headerRef,
      appRef,
      leftPanelRef,
      rightPanelRef,
      canvasStageRef,
      styleSlidersBtnRef,
      stylePreviewDocRef,
      writebackFile,
      projectFile,
      file,
      fileMenu,
    },
  };
}

export type CanvasChatDraftProps = CanvasAgentBarProps & {
  projectEpisodes: NonNullable<CanvasAgentBarProps["projectEpisodes"]>;
};
export function useCanvasChatDraft({
  projectEpisodes,
  onSendPrompt,
  ...props
}: CanvasChatDraftProps) {
  const [offered, setOffered] = useState(projectEpisodes);
  useLayoutEffect(() => {
    if (!props.open) return;
    const live = new Set(projectEpisodes.map((ep) => ep.id));
    setOffered((previous) => {
      const retired = previous.filter((ep) => !live.has(ep.id));
      return retired.length
        ? [...projectEpisodes, ...retired]
        : projectEpisodes;
    });
  }, [projectEpisodes, props.open]);
  const send: CanvasChatDraftProps["onSendPrompt"] = (input) => {
    setOffered(projectEpisodes);
    onSendPrompt(input);
  };
  return { props, offered, send };
}
