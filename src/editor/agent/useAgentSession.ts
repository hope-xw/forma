import { usePanelIntent } from "../usePanelIntent";
import { rankProjectEpisodes } from "../../domain/episode-recall";
import { useCanvasScopeReady } from "./useCanvasScopeReady";
import { useEditorPort } from "../useEditorPort";

import { useTurnSearch } from "./useTurnSearch";
import { agentTargets, assertAgentWrite } from "../../domain/edit-scope";
import {
  matchesConfirmedDraft,
  verifyCompiledDraft,
} from "../../application/confirmed-draft";
import { reloadPolicy, matchesReloadDelivery } from "./reload-delivery";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { DesignDocument } from "../../domain/document";
import {
  transact,
  transactionSchema,
  type Operation,
} from "../../domain/commands";
import { extractDesignDirectionFromDocument } from "../../domain/design-direction";
import { linkedPrototypeScene, nodeInteractions } from "../../domain/prototype";
import { prototypeProgram } from "../../compiler/runtime";
import {
  episodeLimitReached,
  episodeMentionLimitNote,
  MAX_EPISODE_MENTIONS,
  type CanvasEngineOptions,
  type DesignDirectionDraft,
  type MentionPopoverProps,
  type PendingAgentProposal,
} from "./models";

import { LiveTextSource } from "./live-text";
import type { SectionPreviewStore } from "./section-preview-store";
import type {
  CanvasWorkingState,
  DeliveryFileKind,
  DesignTaskPlan,
  HarnessBridgeRequest,
  HarnessBridgeSubmission,
  HarnessChatResult,
  HarnessEngineMode,
  HarnessStreamEvent,
  HarnessTimelineItem,
  ManagedCliId,
  PersistedAgentSession,
} from "../../contracts/agent-session";
import {
  captureManualEditBaseline,
  captureNodeDigest,
  computeManualEditDiff,
  manualEditBaseline,
  protectManualEdits,
} from "../../application/agent-turn-history";

import { compactConversationIfNeeded } from "../../application/agent-conversation";
import { requestedDeliveryFiles } from "../../application/delivery-files";
import type { EditorPorts } from "../../application/ports/editor";

import { incompleteTurnSummary, buildResumePrompt } from "./incomplete-turn";
import {
  codexEditPrompts,
  contextualStarters,
  mentionIdentity,
  type AppliedProposalEvent,
  type ComposerInput,
  type ComposerMention,
  type ExternalChatRequest,
  type SessionIdentity,
  type SessionMessage,
} from "./agent-copy";
import { buildManualEpisodeFromSelection } from "../../compiler/episode-archive";
import {
  resolveProjectMemoryScope,
  type DesignEpisode,
  type ProjectSpace,
} from "../../domain/project-memory";
import { episodeIdentityKey } from "../../domain/episode-identity";
import {
  FileLifetimeMismatchError,
  isFileLifetimeMismatchError,
  isProjectMemoryUnavailableError,
} from "../../application/ports/memory";
import {
  validateProposal,
  type GenerationContext,
  type Transaction,
} from "../../domain/proposal";

import type {
  AgentAttachment,
  AgentChatResult,
  AgentHistoryTurn,
  AgentMention,
  AgentStatusResponse,
  CompileDiagnostic,
  DetectedManagedCliPublic,
  GenerationMode,
  HtmlDesignDraftProposal,
  PinContextPayload,
  RoutingPreference,
  ScopeProposal,
  SkillSummary,
} from "../../application/ports/agent";
import { formatContextWindow } from "./presentation";

import {
  archiveAppliedProposal,
  type EpisodeDrawerProps,
  lifetimeMismatchMessage,
  projectMemoryReadErrorMessage,
  projectMemoryUnavailableNotice,
  readFileProjectEpisodes,
  useEpisodeArchive,
} from "./useEpisodeArchive";

import {
  applyScopeChoiceToMessages,
  buildEpisodeMeta,
  buildInvalidatedLibraryScopeMessages,
  buildInvalidatedSelectionScopeMessages,
  captureExternalMentions,
  capturePickerMention,
  chatGeneration,
  composeConfirmedScope,
  extractCreatedRootIds,
  findInstalledLibrary,
  hasAgentSelection,
  scopeProblem,
  scopeVerificationFailed,
  staleEpisodeMention,
  staleProposalMessage,
} from "../../application/agent-session";

interface StoredSession extends PersistedAgentSession {
  compactedThroughId?: string;
  scopeProjectId?: string;
}

function chatHistory(messages: SessionMessage[]): AgentHistoryTurn[] {
  return messages.map((m) => ({
    role: m.role,
    text: [m.text, m.summary, m.rolledBack && "此轮画布改动已撤回"]
      .filter(Boolean)
      .join("\n")
      .slice(0, 16000),
  }));
}

function contextTurns(session: StoredSession) {
  const cut = session.turns.findIndex(
    (t) => t.id === session.compactedThroughId,
  );
  return session.turns.slice(cut + 1);
}

export interface AgentPanelProps {
  localCodex?: boolean;
  tabActive?: boolean;
  codexTabActive?: boolean;
  onLocalCodexChange?(active: boolean): void;
  document: DesignDocument;
  activePageId?: string;
  fileKey?: string;
  getFileLifetimeToken?: () => Promise<string | undefined> | string | undefined;
  getFileDocumentEpoch?: () => Promise<number | undefined> | number | undefined;
  fileLifetimeInvalid?: boolean;
  onFileLifetimeInvalidated?(): void;
  activeProject?: ProjectSpace | null;
  onProjectScopeChanged?(project: ProjectSpace | null, message: string): void;
  projectEpisodes?: DesignEpisode[];
  episodeArchive?: ReturnType<typeof useEpisodeArchive>;
  onRefreshEpisodes?(): void;
  onOpenFileBrowser?(): void;
  onOpenPromoteModule?(): void;
  onOpenSketchReconstruct?(): void;
  appVersion?: string;
  onOpenPrototypePreview?(startFrameId?: string): void;
  canPromoteSelection?: boolean;
  onInstallProjectLibrary?(libraryId: string): Promise<void> | void;
  selection: string | null;
  selectionIds?: string[];
  selectionCount: number;
  getLatestDocument?(): DesignDocument;
  onBeginAgentTurn?(turnId: string): boolean;
  onApplyAgentTurnStep?(ops: Operation[]): DesignDocument | null;
  onFinishAgentTurn?(): DesignDocument | void;
  onRollbackAgentTurn?(): DesignDocument | null;
  sectionPreviews?: SectionPreviewStore;
  onWorkingStateChange?(state: CanvasWorkingState | null): void;
  onExplorationReady?(ids: string[]): void;
  apply?(transaction: Transaction): DesignDocument | void;
  onApplyOperations?(ops: Operation[]): DesignDocument | void;
  onStreamingPreview?(doc: DesignDocument | null): void;
  followDrawing?(): ((ids: string[], selection?: string[]) => void) | undefined;
  onFocusNodes?(ids: string[]): void;
  onCommitProposal?(
    proposal: PendingAgentProposal,
  ): Promise<boolean | void> | void;
  lastAppliedProposalEvent?: AppliedProposalEvent | null;
  onExternalChatConsumed?(id: number): void;
  focusNode?(id: string): void;
  status?: AgentStatusResponse | null;
  onStatusChange?(status: AgentStatusResponse): void;
  onOpenConfig?(): void;
  pendingProposal?: PendingAgentProposal | null;
  applyingProposal?: boolean;
  onPendingProposalChange?(proposal: PendingAgentProposal | null): void;
  viewportCenter?: { x: number; y: number };
  externalChatRequest?:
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
    | null;
  cancelToken?: number;
  registerCanvasDraftReceiver?(
    receive: ((draft: ComposerInput) => boolean) | null,
  ): void;
  inlineAgentOpen?: boolean;
  onCanvasScopeReady?(): void;
  onCanvasEngineChange?(options: CanvasEngineOptions): void;
  onBusyChange?(
    busy: boolean,
    progressText: string,
    error: string,
    progressSource?: LiveTextSource,
    thoughtSource?: LiveTextSource,
    completion?: { id: string; text: string },
  ): void;
  onUndoLastApply?(): void;
}

async function compileDraftProposal(
  loadSandbox: EditorPorts["sandbox"],
  draft: HtmlDesignDraftProposal,
  context: GenerationContext,
  viewportCenter: AgentPanelProps["viewportCenter"],
  scopeProjectId: string,
  targetLibraryId?: string,
): Promise<PendingAgentProposal & { diagnostics: CompileDiagnostic[] }> {
  const { iconToInlineSvg } = await import("../../domain/icon-library");
  const { compileHtmlDraftInBrowser } = await loadSandbox();
  const activeLibraryId = draft.targetLibraryId ?? targetLibraryId;
  const compiled = await compileHtmlDraftInBrowser(draft, {
    baseDocument: context.document,
    iconResolver: iconToInlineSvg,
    selectionParentId: null,
    viewportCenter,
    activeLibraryId,
    snapLibraryTokens:
      draft.snapLibraryTokens ??
      Boolean(activeLibraryId || context.document.designSystem),
  });
  return {
    transaction: validateProposal(context, compiled.transaction),
    diagnostics: compiled.warnings.map((message) => ({
      severity: "warning",
      code: "html-compile-warning",
      message,
    })),
    createdRootIds: compiled.createdRootIds,
    stats: {
      created: compiled.stats.created,
      updated: 0,
      removed: 0,
      componentsInserted: compiled.stats.componentsInserted,
      tokensBound: compiled.stats.tokensBound,
    },
    reply: draft.reply,
    summary: draft.summary,
    source: "chat",
    scopeProjectId,
  };
}

// App remounts the panel when switching pages. Keep explicit choices for the open session.
const manualLibraryByFile = new Map<string, string>();

export function useAgentSession({
  document,
  activePageId = document.activePage,
  fileKey,
  getFileLifetimeToken,
  getFileDocumentEpoch,
  fileLifetimeInvalid = false,
  localCodex = false,
  tabActive = true,
  codexTabActive = true,
  onLocalCodexChange,
  onFileLifetimeInvalidated,
  activeProject: suppliedProject,
  onProjectScopeChanged,
  projectEpisodes,
  episodeArchive,
  onRefreshEpisodes,
  onOpenFileBrowser,
  onOpenPromoteModule,
  onOpenSketchReconstruct,
  onOpenPrototypePreview,
  appVersion,
  canPromoteSelection,
  onInstallProjectLibrary,
  selection,
  selectionCount,
  selectionIds,
  apply,
  getLatestDocument,
  onBeginAgentTurn,
  onApplyAgentTurnStep,
  onFinishAgentTurn,
  onRollbackAgentTurn,
  sectionPreviews,
  onWorkingStateChange,
  onExplorationReady,
  onApplyOperations,
  onFocusNodes,
  followDrawing,
  onCommitProposal,
  applyingProposal = false,
  lastAppliedProposalEvent,
  onExternalChatConsumed,
  focusNode,
  status,
  onStatusChange,
  onOpenConfig,
  pendingProposal,
  onPendingProposalChange,
  viewportCenter,
  externalChatRequest,
  cancelToken,
  onBusyChange,
  registerCanvasDraftReceiver,
  onCanvasScopeReady,
  inlineAgentOpen = false,
  onCanvasEngineChange,
  onUndoLastApply,
}: AgentPanelProps) {
  const {
    hasConfiguredAgentHint,
    fetchManagedCliStatus,
    fetchSkills,
    fetchAgentStatus,
    updateProviderProfile,
    submitHarnessBridgeResult,
    cancelDraftRequest,
    streamAgentChat,
    streamHarnessChat,
    readImageFileAsAttachment,
  } = useEditorPort("agent");
  const host = useEditorPort("host");
  const {
    readPreference,
    writePreference,
    armReloadDelivery,
    readReloadDelivery,
    consumeReloadDelivery,
  } = useEditorPort("preferences");
  const memory = useEditorPort("memory");
  const {
    getFileProjectSpace,
    subscribeProjectMemory,
    listScopeEpisodes,
    saveDesignEpisodeWithReceipt,
  } = memory;
  const { prepareTurnDelivery } = useEditorPort("delivery");
  const {
    createEmptyAgentSession,
    listFileAgentSessions,
    saveAgentSession,
    deleteAgentSession,
  } = useEditorPort("sessions");
  const loadSandbox = useEditorPort("sandbox");

  const notifyCanvasScope = useCanvasScopeReady(
    fileKey,
    document.id,
    tabActive && inlineAgentOpen && !fileLifetimeInvalid,
    onCanvasScopeReady,
  );
  const hasSelection = hasAgentSelection(selection, selectionCount);
  const [prompt, setPrompt] = useState("");
  const [mentions, setMentions] = useState<ComposerMention[]>([]);
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);

  const [localStatus, setLocalStatus] = useState<AgentStatusResponse | null>(
    null,
  );
  const [connectionState, setConnectionState] = useState<
    "idle" | "checking" | "unavailable"
  >(() =>
    !status && (hasConfiguredAgentHint() || host.desktop()?.hasConfiguredAgent)
      ? "checking"
      : "idle",
  );
  const [engineMode, setEngineMode] = useState<HarnessEngineMode>(() =>
    readPreference("engineMode") === "managed-cli" ? "managed-cli" : "builtin",
  );
  const [parallelPages, setParallelPages] = useState(
    () => readPreference("parallelPages") === "true",
  );
  const [parallelPageLimit, setParallelPageLimit] = useState<2 | 3 | 4>(() => {
    const limit = Number(readPreference("parallelPageLimit"));
    if (limit === 2 || limit === 3 || limit === 4) return limit;
    return readPreference("parallelPages") === "true" ? 2 : 3;
  });
  const [requestCap, setRequestCap] = useState(() => {
    const n = Number(readPreference("requestCap"));
    return Number.isSafeInteger(n) && n >= 1 && n <= 100000 ? String(n) : "";
  });
  const stopDraftRef = useRef<((taskId: string) => Promise<void>) | null>(null);
  const [activePageTasks, setActivePageTasks] = useState<
    CanvasWorkingState["tasks"]
  >([]);
  const [managedCli, setManagedCli] = useState<ManagedCliId>(() => {
    const id = readPreference("managedCli");
    return id === "claude" || id === "opencode" || id === "dsh" ? id : "codex";
  });
  const [engineOpen, setEngineOpen] = useState(false);
  const [detectedClis, setDetectedClis] = useState<
    DetectedManagedCliPublic[] | null
  >(null);
  const [cliError, setCliError] = useState("");
  useEffect(() => {
    if (!engineOpen) return;
    const controller = new AbortController();
    setCliError("");
    setDetectedClis(null);
    void fetchManagedCliStatus(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setDetectedClis(next.clis);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setCliError(err.message);
      });
    return () => controller.abort();
  }, [engineOpen]);
  function chooseEngine(cli?: ManagedCliId) {
    const mode = cli ? "managed-cli" : "builtin";
    setEngineMode(mode);
    writePreference("engineMode", mode);
    if (cli) {
      setManagedCli(cli);
      writePreference("managedCli", cli);
    }
    setEngineOpen(false);
  }
  const [localConfigOpen, setLocalConfigOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [skills, setSkills] = useState<SkillSummary[] | null>(null);
  const [activeSkills, setActiveSkills] = useState<string[]>([]);
  const [skillError, setSkillError] = useState("");
  const [switchingModel, setSwitchingModel] = useState(false);
  const [routingPreference, setRoutingPreference] = useState<
    "" | RoutingPreference
  >("");
  const [explorationCount, setExplorationCount] = useState<1 | 3>(1);
  const effectiveExplorationCount: 1 | 3 =
    localCodex || hasSelection ? 1 : explorationCount;
  const canvasEngine = useMemo<CanvasEngineOptions>(
    () => ({
      managedCli: engineMode === "managed-cli" ? managedCli : undefined,
      explorationCount,
      setExplorationCount,
      parallelPages,
      parallelPageLimit,
      toggleParallelPages() {
        setParallelPages(!parallelPages);
        writePreference("parallelPages", String(!parallelPages));
        writePreference("parallelPageLimit", String(parallelPageLimit));
      },
    }),
    [
      engineMode,
      managedCli,
      explorationCount,
      parallelPages,
      parallelPageLimit,
    ],
  );
  useLayoutEffect(() => {
    onCanvasEngineChange?.(canvasEngine);
  }, [onCanvasEngineChange, canvasEngine]);
  const [lastRouteInfo, setLastRouteInfo] = useState<
    AgentChatResult["routeInfo"] | null
  >(null);
  const generationMode: GenerationMode = "auto";

  const effectiveFileKey = fileKey ?? "forma.document.v1";
  const [localArchive, setLocalArchive] = useState<{
    fileKey: string;
    documentId: string;
    project: ProjectSpace | null;
  } | null>(null);
  const fileArchive =
    localArchive?.fileKey === effectiveFileKey &&
    localArchive.documentId === document.id
      ? localArchive
      : null;
  const activeProject =
    !episodeArchive && projectEpisodes === undefined && fileArchive
      ? fileArchive.project
      : suppliedProject;

  // Only the repository that loaded this document can bind its session.
  const resolveSessionIdentity =
    useCallback(async (): Promise<SessionIdentity> => {
      const [expectedLifetimeToken, expectedDocumentEpoch] = await Promise.all([
        getFileLifetimeToken?.(),
        getFileDocumentEpoch?.(),
      ]);
      return { expectedLifetimeToken, expectedDocumentEpoch };
    }, [getFileLifetimeToken, getFileDocumentEpoch]);

  const [localLifetimeInvalid, setLocalLifetimeInvalid] = useState(false);
  useLayoutEffect(() => {
    setLocalLifetimeInvalid(false);
  }, [effectiveFileKey, document.id]);
  const lifetimeInvalid = fileLifetimeInvalid || localLifetimeInvalid;

  async function readDurableSessionProject(identity: SessionIdentity) {
    if (lifetimeInvalid)
      throw new FileLifetimeMismatchError(lifetimeMismatchMessage);
    return getFileProjectSpace(effectiveFileKey, {
      requireDurable: host.hasDatabase(),
      ...identity,
      expectedDocId: document.id,
      requireBoundLifetime: host.hasDatabase(),
    });
  }

  const projectDefaultId = activeProject?.defaultLibraryId;
  const installedDefaultId =
    findInstalledLibrary(document.libraries, projectDefaultId)?.id ?? "";
  const [targetLibraryId, setTargetLibraryId] = useState(
    () => manualLibraryByFile.get(effectiveFileKey) ?? installedDefaultId,
  );
  const targetLibrary = findInstalledLibrary(
    document.libraries,
    targetLibraryId,
  );
  const selectedLibraryId = targetLibrary?.id ?? "";
  const autoAppliedProjectLibRef = useRef<{
    fileKey: string;
    defaultId: string;
  } | null>(null);

  useLayoutEffect(() => {
    const previous = autoAppliedProjectLibRef.current;
    if (
      previous?.fileKey === effectiveFileKey &&
      previous.defaultId === installedDefaultId &&
      (!targetLibraryId || targetLibrary)
    )
      return;
    autoAppliedProjectLibRef.current = {
      fileKey: effectiveFileKey,
      defaultId: installedDefaultId,
    };
    const preferredId =
      manualLibraryByFile.get(effectiveFileKey) ?? installedDefaultId;
    const next =
      findInstalledLibrary(document.libraries, preferredId)?.id ?? "";
    if (next !== targetLibraryId) changeTargetLibrary(next);
  }, [
    effectiveFileKey,
    installedDefaultId,
    targetLibraryId,
    targetLibrary,
    document.libraries,
  ]);

  const memoryScope = resolveProjectMemoryScope({
    fileKey: effectiveFileKey,
    project: activeProject,
    libraryId: selectedLibraryId || undefined,
  });
  const [memoryDrawerOpen, setMemoryDrawerOpen] = useState(false);
  const [archiveRefresh, setArchiveRefresh] = useState(0);
  const [installingLibrary, setInstallingLibrary] = useState(false);
  const [episodeSavedNote, setEpisodeSavedNote] = useState("");
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const scopeId = memoryScope.scopeProjectId;
  const turnSearch = useTurnSearch(
    effectiveFileKey,
    document.id,
    scopeId,
    tabActive,
    localCodex,
    engineMode === "managed-cli",
  );

  useLayoutEffect(() => {
    setMentions([]);
  }, [effectiveFileKey, document.id, scopeId]);

  const localEpisodes = useEpisodeArchive(
    effectiveFileKey,
    document.id,
    scopeId,
    lifetimeInvalid,
  );
  const { episodes, pickerEpisodes, recordReceipt, beginRead } =
    episodeArchive ?? localEpisodes;

  useLayoutEffect(() => {
    if (!episodeArchive && projectEpisodes) beginRead()(projectEpisodes);
  }, [episodeArchive, projectEpisodes, beginRead]);

  useEffect(() => {
    if (episodeArchive || projectEpisodes !== undefined || lifetimeInvalid)
      return;
    let version = 0;
    async function refresh() {
      const request = ++version;
      const updateEpisodes = beginRead();
      try {
        const archive = await readFileProjectEpisodes(
          memory,
          host,
          effectiveFileKey,
          {
            ...(await resolveSessionIdentity()),
            expectedDocId: document.id,
          },
          () => version === request,
        );
        if (version === request && archive) {
          const previous = latestRef.current.activeProject;
          if (previous !== undefined && previous?.id !== archive.project?.id)
            clearChatContext(staleProposalMessage);
          setLocalArchive({
            fileKey: effectiveFileKey,
            documentId: document.id,
            project: archive.project,
          });
          updateEpisodes(archive.episodes);
          setError((message) =>
            message === projectMemoryUnavailableNotice ? "" : message,
          );
        }
      } catch (err) {
        if (version !== request) return;
        if (isFileLifetimeMismatchError(err)) invalidateFileLifetime();
        else setError(projectMemoryReadErrorMessage(err));
      }
    }
    const unsubscribe = subscribeProjectMemory(refresh);
    refresh();
    return () => {
      version++;
      unsubscribe();
    };
  }, [
    projectEpisodes,
    episodeArchive,
    beginRead,
    effectiveFileKey,
    document.id,
    archiveRefresh,
    lifetimeInvalid,
    resolveSessionIdentity,
  ]);

  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const latestAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && !m.discarded);

  function changeTargetLibrary(id: string) {
    setTargetLibraryId(id);
    const name =
      findInstalledLibrary(document.libraries, id)?.name ?? "自动匹配";
    setMessages((previous) =>
      buildInvalidatedLibraryScopeMessages(previous, id, name),
    );
  }

  useLayoutEffect(() => {
    if (hasSelection) setMessages(buildInvalidatedSelectionScopeMessages);
  }, [hasSelection, messages]);

  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);
  const [liveDesignPlan, setLiveDesignPlan] = useState<DesignTaskPlan | null>(
    null,
  );
  const [liveTimeline, setLiveTimeline] = useState<HarnessTimelineItem[]>([]);
  const [liveStatus, setLiveStatus] = useState("");
  const [thoughtSource, setThoughtSource] = useState<LiveTextSource>();
  const [replySource, setReplySource] = useState<LiveTextSource>();
  const [finalTail, setFinalTail] = useState<{
    id: string;
    unseen: number;
    at: number;
  }>();
  const [elapsedSec, setElapsedSec] = useState(0);
  const expectedLiveRevisionRef = useRef(document.revision);
  const stopHarness = useRef<((message: string) => void) | null>(null);
  const [sessions, setSessions] = useState<PersistedAgentSession[]>([]);
  const activeSession = useRef<StoredSession | null>(null);
  const reloadConsumed = useRef(false);
  const loadingSessions = useRef<Promise<void> | null>(null);
  const [compacting, setCompacting] = useState(false);
  const compactLock = useRef(false);
  const [undoableTurn, setUndoableTurn] = useState<string | null>(null);
  const rollbackLedger = useRef<PersistedAgentSession["nodeLedger"]>([]);
  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    setElapsedSec(0);
    const timer = setInterval(
      () => setElapsedSec(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [busy]);
  const [error, setError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [localProposal, setLocalProposal] =
    useState<PendingAgentProposal | null>(null);
  const [activeProposalMsgId, setActiveProposalMsgId] = useState<string | null>(
    null,
  );
  const [appliedRevision, setAppliedRevision] = useState<number | null>(null);

  const abort = useRef<AbortController | null>(null);

  const statusRequest = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastExternalId = useRef<number | null>(null);
  const lastCancelToken = useRef<number>(cancelToken ?? 0);
  const prevProposalRef = useRef<PendingAgentProposal | null>(null);
  const lastAppliedProposalRef = useRef<PendingAgentProposal | null>(null);

  const effectiveStatus =
    onStatusChange && status !== undefined ? status : (status ?? localStatus);
  const activeProfile = effectiveStatus?.activeProfile ?? null;
  const connectedProfileId = effectiveStatus?.configured
    ? activeProfile?.id
    : undefined;
  const skillRequest = useRef<AbortController | null>(null);

  function updateSkills(list: SkillSummary[]) {
    setSkillError("");
    const enabled = list.filter((skill) => skill.enabled);
    setSkills(enabled);
    setActiveSkills((previous) =>
      previous.filter((id) => enabled.some((skill) => skill.id === id)),
    );
  }

  useEffect(() => {
    if (!connectedProfileId) {
      setActiveSkills([]);
      setSkills(null);
      setSkillError("");
      return;
    }
    const controller = new AbortController();
    skillRequest.current = controller;
    setSkillError("");
    void fetchSkills(controller.signal)
      .then(({ skills: list }) => {
        if (!controller.signal.aborted) updateSkills(list);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setSkillError(err.message);
      });
    return () => controller.abort();
  }, [connectedProfileId]);

  // Auto-grow composer cleanly between 38px and 120px
  useEffect(() => {
    const el = composerRef.current;
    if (!el || typeof el.scrollHeight !== "number") return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 38), 120)}px`;
  }, [prompt]);

  const connection: "idle" | "checking" | "ready" | "unavailable" =
    localCodex || engineMode === "managed-cli"
      ? "ready"
      : connectionState === "checking"
        ? "checking"
        : effectiveStatus?.configured
          ? "ready"
          : connectionState === "unavailable"
            ? "unavailable"
            : "idle";

  const activeProposal =
    pendingProposal !== undefined ? pendingProposal : localProposal;

  const checkRunRevision = useRef<(() => boolean) | null>(null);
  useLayoutEffect(() => {
    checkRunRevision.current?.();
  }, [
    document.id,
    document.revision,
    scopeId,
    selection,
    selectionCount,
    tabActive,
    codexTabActive,
    localCodex,
  ]);

  const selectedNode = useMemo(
    () => (selection ? document.nodes.find((n) => n.id === selection) : null),
    [document.nodes, selection],
  );

  // Keep latest values in refs for async chat invocations triggered externally
  const latestRef = useRef({
    tabActive,
    codexTabActive,
    localCodex,
    document,
    activeProject,
    activeProposal,
    selection,
    selectionIds,
    selectionCount,
    hasSelection,
    scopeProjectId: scopeId,
    viewportCenter,
    effectiveStatus,
    messages,
  });
  latestRef.current = {
    tabActive,
    codexTabActive,
    localCodex,
    document,
    activeProject,
    activeProposal,
    selection,
    selectionIds,
    selectionCount,
    hasSelection,
    scopeProjectId: scopeId,
    viewportCenter,
    effectiveStatus,
    messages,
  };

  const panelMounted = useRef(false);
  useLayoutEffect(() => {
    panelMounted.current = true;
    return () => {
      panelMounted.current = false;
      abort.current?.abort();
      stopHarness.current?.("已停止生成");
      abort.current = null;
      statusRequest.current?.abort();
    };
  }, []);

  const saveDesignDirection = useCallback(
    (draft: DesignDirectionDraft) => {
      const currentDoc = latestRef.current.document;
      const op: Operation = {
        type: "setDesignDirection",
        direction: {
          markdown: draft.markdown,
          presetId: draft.presetId,
          styleTokens: currentDoc.designDirection?.styleTokens,
          updatedAt: draft.updatedAt ?? new Date().toISOString(),
        },
      };
      if (onApplyOperations) {
        onApplyOperations([op]);
      } else if (apply) {
        apply({
          baseRevision: currentDoc.revision,
          operations: [op],
        });
      }
    },
    [apply, onApplyOperations],
  );

  const extractDesignDirection = useCallback((): DesignDirectionDraft => {
    const extracted = extractDesignDirectionFromDocument(
      latestRef.current.document,
    );
    return {
      markdown: extracted.markdown,
      presetId: extracted.presetId,
      updatedAt: extracted.updatedAt,
    };
  }, []);

  // Keep the visible answer mounted while a tool runs. A completed step
  // must never be presented as the task that is currently running.
  const progressSource = busy && inlineAgentOpen ? replySource : undefined;
  const canvasThought = busy && inlineAgentOpen ? thoughtSource : undefined;
  const latestProgressText = busy
    ? liveTimeline.find((item) => item.status === "running")?.title ||
      liveStatus
    : "";
  const lastMessage = messages.at(-1);
  const completedReply =
    !busy &&
    !activeProposal &&
    !error &&
    lastMessage?.role === "assistant" &&
    !lastMessage.discarded &&
    !lastMessage.rolledBack
      ? lastMessage
      : undefined;
  const replyId = completedReply?.id;
  const replySummary = completedReply?.text || completedReply?.summary;
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;

  useEffect(() => {
    onBusyChangeRef.current?.(
      busy,
      latestProgressText,
      error,
      progressSource,
      canvasThought,
      replyId && replySummary ? { id: replyId, text: replySummary } : undefined,
    );
  }, [
    busy,
    latestProgressText,
    error,
    progressSource,
    canvasThought,
    replyId,
    replySummary,
  ]);

  function markApplied(
    proposal: PendingAgentProposal,
    revision: number,
    archiveNote: Promise<string>,
  ) {
    lastAppliedProposalRef.current = proposal;
    setAppliedRevision(revision);
    setError("");
    setEpisodeSavedNote("");
    void archiveNote.then((note) => {
      if (lastAppliedProposalRef.current === proposal)
        setEpisodeSavedNote(note);
    });
  }

  async function attachAcceptedDelivery(
    messageId: string,
    afterDoc: DesignDocument,
  ) {
    const message = latestRef.current.messages.find((m) => m.id === messageId);
    if (
      !message?.requestedFiles?.length ||
      message.directApplied ||
      message.delivery ||
      incompleteTurnSummary(message)
    )
      return;
    const delivery = await prepareTurnDelivery({
      doc: afterDoc,
      kinds: message.requestedFiles,
      plan: message.designPlan,
      rootIds: message.createdRootIds,
      selection: latestRef.current.selection,
      appVersion,
    });
    if (!panelMounted.current) return;
    setMessages((turns) =>
      turns.map((m) =>
        m.id === messageId && !m.rolledBack && !m.discarded
          ? { ...m, applied: true, delivery }
          : m,
      ),
    );
    const session = activeSession.current;
    if (session?.turns.some((m) => m.id === messageId)) {
      persistSession({
        ...session,
        turns: session.turns.map((m) =>
          m.id === messageId ? { ...m, applied: true, delivery } : m,
        ),
      });
    }
  }

  useEffect(() => {
    const previous = prevProposalRef.current;
    prevProposalRef.current = activeProposal;
    if (!previous || activeProposal) return;
    const event = lastAppliedProposalEvent;
    const accepted =
      event?.proposal === previous &&
      event.scopeProjectId === scopeId &&
      event.fileKey === effectiveFileKey;
    if (accepted) {
      markApplied(previous, event.afterDoc.revision, event.archiveNote);
      if (activeProposalMsgId)
        void attachAcceptedDelivery(activeProposalMsgId, event.afterDoc);
    }
    if (activeProposalMsgId) {
      setMessages((messages) =>
        messages.map((m) =>
          m.id === activeProposalMsgId && !m.applied
            ? accepted
              ? { ...m, applied: true }
              : { ...m, discarded: true }
            : m,
        ),
      );
      setActiveProposalMsgId(null);
    }
  }, [
    activeProposal,
    activeProposalMsgId,
    lastAppliedProposalEvent,
    scopeId,
    effectiveFileKey,
  ]);

  function updateStatus(next: AgentStatusResponse) {
    setLocalStatus(next);
    setConnectionState("idle");
    onStatusChange?.(next);
  }

  function updatePendingProposal(
    next: PendingAgentProposal | null,
    msgId: string | null = null,
  ) {
    if (next) {
      lastAppliedProposalRef.current = null;
      setEpisodeSavedNote("");
    }
    if (activeProposalMsgId && activeProposalMsgId !== msgId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === activeProposalMsgId && !m.applied
            ? { ...m, discarded: true }
            : m,
        ),
      );
    }
    setLocalProposal(next);
    setActiveProposalMsgId(msgId);
    onPendingProposalChange?.(next);
  }

  function openModelConfig() {
    turnSearch.reset();
    if (onOpenConfig) {
      onOpenConfig();
    } else {
      setLocalConfigOpen(true);
    }
  }

  async function connect(request = new AbortController()) {
    statusRequest.current?.abort();
    statusRequest.current = request;
    setConnectionState("checking");
    setError("");
    setStatusNote("");
    try {
      const next = await fetchAgentStatus(request.signal);
      if (request.signal.aborted) return;
      updateStatus(next);
      if (!next.configured) {
        setStatusNote("本地服务已就绪，请选择模型供应商并填入密钥");
      }
    } catch {
      if (!request.signal.aborted) {
        setConnectionState("unavailable");
      }
    } finally {
      if (statusRequest.current === request) statusRequest.current = null;
    }
  }

  const hydrate = useEffectEvent((request: AbortController) => {
    if (!statusRequest.current || statusRequest.current.signal.aborted)
      void connect(request);
  });
  useEffect(() => {
    const hinted = hasConfiguredAgentHint();
    const desktop = host.desktop();
    if (effectiveStatus || (!hinted && !desktop?.hasConfiguredAgent)) {
      setConnectionState("idle");
      return;
    }
    setConnectionState("checking");
    const request = new AbortController();
    async function restore() {
      let configured = false;
      try {
        configured = await (hinted || desktop?.hasConfiguredAgent?.() || false);
      } catch {
        // The optional desktop preflight can be unavailable during shutdown.
      }
      if (request.signal.aborted) return;
      if (configured) hydrate(request);
      else if (!statusRequest.current) setConnectionState("idle");
    }
    void restore();
    return () => request.abort();
  }, [effectiveStatus, effectiveFileKey, document.id]);

  async function handleModelSwitch(nextModel: string) {
    if (!activeProfile || nextModel === activeProfile.selectedModel) return;
    setSwitchingModel(true);
    setError("");
    try {
      const res = await updateProviderProfile(activeProfile.id, {
        selectedModel: nextModel,
      });
      updateStatus(res.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "切换模型失败");
    } finally {
      setSwitchingModel(false);
    }
  }

  function cancelChat(reportCancellation = false) {
    const controller = abort.current;
    if (!controller) return;
    controller.abort();
    stopDraftRef.current = null;
    if (stopHarness.current) {
      stopHarness.current("已停止生成");
    } else if (reportCancellation) {
      setError("已取消生成，当前画布未做改动");
    }
    abort.current = null;
    checkRunRevision.current = null;
    setBusy(false);
  }

  function activateSession(session: StoredSession) {
    turnSearch.reset();
    activeSession.current = session;
    setMessages(session.turns);
    setUndoableTurn(null);
    setAppliedRevision(null);
    setEpisodeSavedNote("");
    setLastRouteInfo(null);
    setError("");
  }

  function freshSession() {
    const doc = latestRef.current.document;
    return {
      ...createEmptyAgentSession({
        fileKey: effectiveFileKey,
        documentId: doc.id,
        revision: doc.revision,
      }),
      scopeProjectId: scopeId,
    };
  }

  useLayoutEffect(() => {
    let current = true;
    activeSession.current = null;
    setMessages([]);
    setSessions([]);
    setUndoableTurn(null);
    setAppliedRevision(null);
    setLastRouteInfo(null);
    if (lifetimeInvalid) return;
    loadingSessions.current = listFileAgentSessions(effectiveFileKey)
      .then((rows) => {
        if (!current) return;
        const matching = rows.filter(
          (s: StoredSession) =>
            s.documentId === document.id &&
            (!s.scopeProjectId || s.scopeProjectId === scopeId),
        );
        const session = matching[0] ?? freshSession();
        activeSession.current = session;
        setSessions(matching.length ? matching : [session]);
        if (!localCodex) setMessages(session.turns);
      })
      .catch((e: unknown) => {
        if (!current) return;
        const session = freshSession();
        activeSession.current = session;
        setSessions([session]);
        setError("无法读取对话历史：" + String(e));
      });
    return () => {
      current = false;
      cancelChat();
    };
  }, [effectiveFileKey, document.id, localCodex, scopeId, lifetimeInvalid]);

  function persistSession(next: StoredSession) {
    if (panelMounted.current && activeSession.current?.id === next.id) {
      activeSession.current = next;
      setSessions((previous) =>
        [next, ...previous.filter((s) => s.id !== next.id)].slice(0, 20),
      );
    }
    void saveAgentSession(next).catch((e: unknown) => {
      if (panelMounted.current && activeSession.current?.id === next.id)
        setError("无法保存对话：" + String(e));
    });
  }

  function selectSession(id: string) {
    const session = sessions.find((s) => s.id === id);
    if (!session || abort.current || compactLock.current) return;
    activateSession(session);
    if (activeProposal?.source === "chat") updatePendingProposal(null);
  }

  function startNewSession() {
    if (abort.current || compactLock.current) return;
    const next = freshSession();
    activateSession(next);
    persistSession(next);
    if (activeProposal?.source === "chat") updatePendingProposal(null);
  }

  async function deleteSession(id: string) {
    if (abort.current || compactLock.current) return;
    const previous = activeSession.current;
    compactLock.current = true;
    setCompacting(true);
    try {
      await deleteAgentSession(id);
    } catch (e) {
      if (previous === activeSession.current)
        setError("无法删除对话：" + String(e));
      return;
    } finally {
      compactLock.current = false;
      setCompacting(false);
    }
    if (!panelMounted.current || previous !== activeSession.current) return;
    const remaining = sessions.filter((s) => s.id !== id);
    if (activeSession.current?.id === id) {
      activateSession(remaining[0] ?? freshSession());
      if (activeProposal?.source === "chat") updatePendingProposal(null);
    }
    setSessions(
      remaining.length
        ? remaining
        : activeSession.current
          ? [activeSession.current]
          : [],
    );
  }

  async function compactSession() {
    const session = activeSession.current;
    if (!session || abort.current || compactLock.current) return;
    compactLock.current = true;
    setCompacting(true);
    try {
      const turns = contextTurns(session);
      const compacted = await compactConversationIfNeeded({
        messages: chatHistory(turns),
        existingSummary: session.sessionSummary,
        nodeLedger: session.nodeLedger,
        maxContextTokens: activeProfile?.capabilities.maxContextTokens ?? 32000,
        maxOutputTokens: activeProfile?.capabilities.maxOutputTokens ?? 4096,
        force: true,
      });
      if (!compacted.compacted || activeSession.current !== session) return;
      const last = session.turns.at(-1);
      const note: HarnessTimelineItem = {
        id: crypto.randomUUID(),
        step: 0,
        kind: "compaction",
        title: "已整理上下文",
        detail: `已将 ${compacted.removedTurns} 条历史消息整理为摘要`,
        status: "ok",
      };
      const updated = session.turns.map((t) =>
        t === last ? { ...t, timeline: [...(t.timeline ?? []), note] } : t,
      );
      persistSession({
        ...session,
        updatedAt: new Date().toISOString(),
        turns: updated,
        sessionSummary: compacted.summary,
        compactedThroughId: turns[compacted.removedTurns - 1]?.id,
      });
      setMessages(updated);
    } catch (e) {
      setError("整理上下文失败：" + String(e));
    } finally {
      compactLock.current = false;
      setCompacting(false);
    }
  }

  function clearChatContext(message: string) {
    cancelChat();
    updatePendingProposal(null);
    setMessages([]);
    setMentions([]);
    setAttachments([]);
    setAppliedRevision(null);
    setLastRouteInfo(null);
    lastAppliedProposalRef.current = null;
    setEpisodeSavedNote("");
    setError(message);
  }

  function resetChatScope(project: ProjectSpace | null, message: string) {
    clearChatContext(message);
    if (!episodeArchive && projectEpisodes === undefined) {
      setLocalArchive({
        fileKey: effectiveFileKey,
        documentId: document.id,
        project,
      });
      beginRead()([]);
      setArchiveRefresh((value) => value + 1);
    }
    onProjectScopeChanged?.(project, message);
  }

  function invalidateFileLifetime() {
    if (!panelMounted.current) return;
    cancelChat();
    setLocalLifetimeInvalid(true);
    onFileLifetimeInvalidated?.();
  }

  useLayoutEffect(() => {
    if (lifetimeInvalid) {
      setLocalArchive(null);
      clearChatContext(lifetimeMismatchMessage);
    }
  }, [lifetimeInvalid]);

  function rejectScopeRead(error: unknown) {
    if (isFileLifetimeMismatchError(error)) invalidateFileLifetime();
    else clearChatContext(scopeVerificationFailed);
  }

  async function runChat(inputReq: {
    resumeDesignPlan?: DesignTaskPlan;
    restoredTurn?: { userId: string; assistantId: string; createdAt: string };
    requestedFiles?: DeliveryFileKind[];
    prompt: string;
    mentions: ComposerMention[];
    attachments?: AgentAttachment[];
    clearComposer?: boolean;
    fromCanvas?: boolean;
    confirmedScope?: ScopeProposal;
    scopeMessageId?: string;
    sourceSkills?: string[];
    routingPreference?: RoutingPreference;
    explorationCount?: 1 | 3;
    pinContext?: PinContextPayload;
    targetLibraryId?: string;
    generationMode?: GenerationMode;
    forceGateway?: boolean;
    onDispatched?: () => void;
    onRejected?: (reason: string, message?: string) => void;
  }) {
    let rejectedNotified = false;
    const notifyRejected = (reason: string, message?: string) => {
      if (rejectedNotified) return;
      rejectedNotified = true;
      inputReq.onRejected?.(reason, message);
    };

    const trimmed = inputReq.prompt.trim();
    if (!trimmed) {
      notifyRejected("empty-prompt", "请输入修改指令");
      return;
    }
    if (lifetimeInvalid) {
      clearChatContext(lifetimeMismatchMessage);
      notifyRejected("lifetime-invalid", lifetimeMismatchMessage);
      return;
    }
    const {
      document: renderedDocument,
      selection: currentSelection,
      selectionIds: currentIds,
      selectionCount: currentCount,
      hasSelection: currentHasSelection,
      viewportCenter: center,
      effectiveStatus: currentStatus,
      messages: currentMessages,
    } = latestRef.current;

    const resumeMultiScreen =
      (inputReq.resumeDesignPlan?.screens.length ?? 0) > 1;
    const sel = resumeMultiScreen ? null : currentSelection;
    const count = resumeMultiScreen ? 0 : currentCount;
    const selected = !resumeMultiScreen && currentHasSelection;
    const doc = getLatestDocument?.() ?? renderedDocument;
    const forceGateway = Boolean(
      inputReq.forceGateway ||
      inputReq.attachments?.length ||
      inputReq.pinContext,
    );
    const effectiveLocalCodex = localCodex && !forceGateway;

    if (
      effectiveLocalCodex &&
      (count > 1 || !codexTabActive || (count === 1 && !sel))
    ) {
      const msg = "请单选图层进行改稿，或清空选区生成流程";
      setError(msg);
      notifyRejected("codex-selection", msg);
      return;
    }

    if (!effectiveLocalCodex && forceGateway) {
      if (!currentStatus?.configured) {
        const msg = inputReq.attachments?.length
          ? "截图/草图重构与图片附件需要连接云端模型网关，请先配置可用的多模态模型"
          : "当前功能需要连接云端模型网关，请先配置可用的 AI 模型";
        setError(msg);
        openModelConfig();
        notifyRejected("not-configured", msg);
        return;
      }
      if (
        inputReq.attachments?.length &&
        !currentStatus.activeProfile?.capabilities.supportsVision
      ) {
        const msg =
          "当前激活的网关模型不支持视觉识图（Vision），请在模型设置中切换支持识图的模型";
        setError(msg);
        openModelConfig();
        notifyRejected("no-vision", msg);
        return;
      }
    }

    const editScope = {
      selection: sel,
      selectionCount: count,
      selectionIds: resumeMultiScreen
        ? []
        : [...(currentIds ?? (sel ? [sel] : []))],
      ...(inputReq.pinContext && {
        pinContext: structuredClone(inputReq.pinContext),
      }),
    };
    try {
      agentTargets(editScope, doc);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "请重新选择图层";
      setError(msg);
      notifyRejected("selection", msg);
      return;
    }
    if (abort.current || compactLock.current) {
      notifyRejected("busy", "请等待当前对话完成");
      return;
    }
    const controller = new AbortController();
    abort.current = controller;

    const baseRevision = doc.revision;
    const baseScopeId = memoryScope.scopeProjectId;
    const userMsgId =
      inputReq.restoredTurn?.userId ??
      `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assistantMsgId =
      inputReq.restoredTurn?.assistantId ?? `a-${userMsgId}`;
    let completed = false;
    const wireMentions: AgentMention[] = [];
    const explicitEpisodeIds: string[] = [];

    function checkProject(project: ProjectSpace | null) {
      const scope = resolveProjectMemoryScope({
        fileKey: effectiveFileKey,
        project,
      }).scopeProjectId;
      if (scope !== baseScopeId || scope !== latestRef.current.scopeProjectId) {
        const msg =
          "此文件所属项目空间已在其他标签页切换，已重置会话上下文，请重新发送";
        resetChatScope(project, msg);
        return null;
      }
      return scope;
    }

    let liveEpisodes: DesignEpisode[];
    let sessionIdentity: SessionIdentity;
    let webSearchEnabled: boolean;
    setBusy(true);
    stopDraftRef.current = null;
    setActivePageTasks([]);
    setLiveDesignPlan(inputReq.resumeDesignPlan ?? null);
    setLiveTimeline([]);
    setReplySource(undefined);
    setFinalTail(undefined);
    setThoughtSource(undefined);
    setLiveStatus("");
    setElapsedSec(0);
    try {
      webSearchEnabled = await turnSearch.consume(
        inputReq.clearComposer === true,
        !forceGateway && engineMode === "managed-cli",
        controller.signal,
      );
      await loadingSessions.current;
      if (controller.signal.aborted) return;
      sessionIdentity = await resolveSessionIdentity();
      const liveProject = await readDurableSessionProject(sessionIdentity);
      if (controller.signal.aborted) return;
      const liveScopeId = checkProject(liveProject);
      if (!liveScopeId) {
        notifyRejected("scope-changed");
        return;
      }
      const updateEpisodes = beginRead();
      liveEpisodes = effectiveLocalCodex
        ? []
        : await listScopeEpisodes(liveScopeId, {
            requireDurable: host.hasDatabase(),
          });
      if (controller.signal.aborted) return;
      // Listing and scope verification use separate transactions.
      const verified = await readDurableSessionProject(sessionIdentity);
      if (controller.signal.aborted) return;
      if (!checkProject(verified)) {
        notifyRejected("scope-changed");
        return;
      }
      updateEpisodes(liveEpisodes);
      for (const mention of inputReq.mentions) {
        let { id } = mention;
        if (mention.kind === "episode") {
          const matches = liveEpisodes.filter(
            (ep) => episodeIdentityKey(ep) === mention.identityKey,
          );
          if (matches.length !== 1) {
            cancelChat();
            setError(staleEpisodeMention);
            onRefreshEpisodes?.();
            notifyRejected("stale-episode", staleEpisodeMention);
            return;
          }
          id = matches[0].id;
          explicitEpisodeIds.push(id);
        }
        wireMentions.push({ kind: mention.kind, id, label: mention.label });
      }
      if (
        latestRef.current.document.id !== doc.id ||
        (getLatestDocument?.() ?? latestRef.current.document).revision !==
          baseRevision
      ) {
        const msg = "生成期间文档已修改，已丢弃过期提案，可重新确认或发送";
        cancelChat();
        setError(msg);
        notifyRejected("stale-revision", msg);
        return;
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (isProjectMemoryUnavailableError(error)) {
        const msg = "无法核验当前项目历史档案，请稍后重试";
        cancelChat();
        setError(msg);
        notifyRejected("memory-unavailable", msg);
      } else {
        rejectScopeRead(error);
        notifyRejected("scope-read-error");
      }
      return;
    }

    if (explicitEpisodeIds.length > MAX_EPISODE_MENTIONS) {
      cancelChat();
      setError(episodeMentionLimitNote);
      notifyRejected("episode-limit", episodeMentionLimitNote);
      return;
    }

    const roundSkills = effectiveLocalCodex
      ? []
      : (inputReq.sourceSkills ?? activeSkills);
    const generation = chatGeneration(
      selected,
      inputReq.generationMode ?? generationMode,
      inputReq.confirmedScope,
    );
    const libraryId = effectiveLocalCodex
      ? undefined
      : generation.confirmedScope
        ? generation.confirmedScope.targetLibraryId
        : inputReq.targetLibraryId !== undefined
          ? inputReq.targetLibraryId || undefined
          : selectedLibraryId || undefined;
    const profile = effectiveLocalCodex ? null : currentStatus?.activeProfile;
    const session = activeSession.current;
    const { priorDigest, carried } = manualEditBaseline(
      session,
      doc,
      sessionIdentity,
    );
    const protectedEdits = effectiveLocalCodex
      ? []
      : protectManualEdits(priorDigest, doc, carried);
    const context = {
      prompt: trimmed,
      document: doc,
      ...editScope,
      ...(protectedEdits.length && { protectedEdits }),
    };
    const roundRouting: RoutingPreference | undefined = inputReq.fromCanvas
      ? inputReq.routingPreference || undefined
      : inputReq.routingPreference || routingPreference || undefined;
    const requestedExplore = inputReq.explorationCount ?? explorationCount;
    const roundExplorationCount: 1 | 3 =
      effectiveLocalCodex || selected ? 1 : requestedExplore === 3 ? 3 : 1;
    setActiveSkills([]);
    setLastRouteInfo(null);
    const userMsg: SessionMessage = {
      createdAt: inputReq.restoredTurn?.createdAt ?? new Date().toISOString(),
      id: userMsgId,
      role: "user",
      webSearchRequested: effectiveLocalCodex ? undefined : webSearchEnabled,
      text: trimmed,
      mentions: inputReq.mentions.length ? inputReq.mentions : undefined,
      attachments:
        profile?.capabilities.supportsVision && inputReq.attachments?.length
          ? inputReq.attachments
          : undefined,
    };

    const displayed = latestRef.current.messages;
    const priorCandidates = effectiveLocalCodex
      ? currentMessages
      : !localCodex &&
          displayed.length &&
          displayed.at(-1)?.id === session?.turns.at(-1)?.id
        ? displayed
        : (session?.turns ?? []);
    const keepPriorTurn = (m: { id: string }) =>
      !inputReq.restoredTurn || (m.id !== userMsgId && m.id !== assistantMsgId);
    const priorMessages = priorCandidates.filter(keepPriorTurn);
    const historyTurns = session
      ? contextTurns(session).filter(keepPriorTurn)
      : priorMessages;

    setMessages([
      ...priorMessages.map((m) =>
        generation.confirmedScope && m.id === inputReq.scopeMessageId
          ? { ...m, scopeConfirmed: true, scopeAttemptId: userMsgId }
          : m,
      ),
      userMsg,
    ]);
    setError("");
    setStatusNote("");
    if (effectiveLocalCodex) {
      setAppliedRevision(null);
      setUndoableTurn(null);
    }
    updatePendingProposal(null);
    if (inputReq.clearComposer) {
      setPrompt("");
      setMentions([]);
      setAttachments([]);
      setMentionOpen(false);
    }

    function restoreScope() {
      if (inputReq.scopeMessageId)
        setMessages((previous) =>
          previous.map((m) =>
            m.scopeAttemptId === userMsgId
              ? {
                  ...m,
                  scopeConfirmed: false,
                  scopeAttemptId: undefined,
                  scopeRetryInput: {
                    prompt: trimmed,
                    mentions: inputReq.mentions,
                    attachments: userMsg.attachments,
                  },
                }
              : m,
          ),
        );
    }

    let liveDoc = doc;
    let lastRendered = latestRef.current.document;
    expectedLiveRevisionRef.current = baseRevision;
    let applyingStep = false;
    let checkpoint = false;
    let focused = false;
    const follow = followDrawing?.();
    const draftBoards = new Set<string>();
    let followFrame: number | undefined;
    let firstSelection: string[] | undefined;
    function frameDrawing(ids: string[]) {
      if (!follow || !ids.length) return;
      if (followFrame !== undefined) cancelAnimationFrame(followFrame);
      followFrame = requestAnimationFrame(() => {
        followFrame = undefined;
        if (!controller.signal.aborted) follow(ids, firstSelection);
        firstSelection = undefined;
      });
    }
    let wrote = false;
    const response = new LiveTextSource();
    const reasoning = new LiveTextSource();
    let thought = "";
    let turnPlan = inputReq.resumeDesignPlan;
    let replyText = "";
    let replyStep: number | undefined;
    let replyStepStart = 0;
    let bridgeToken = "";
    let summary = session?.sessionSummary;
    let compactedThroughId = session?.compactedThroughId;
    const activated = new Set<string>();
    const timeline: HarnessTimelineItem[] = [];
    const createdOperations: Extract<Operation, { type: "create" }>[] = [];
    const rootIds = new Set<string>();
    const sectionIds = new Set<string>();
    const bridgeRunId = crypto.randomUUID();
    const previewTurn = sectionPreviews?.open(controller.signal);
    let checkpointRevision = -1;
    const initialBlankBoard =
      !!sel &&
      doc.nodes.some(
        (n) => n.id === sel && n.type === "frame" && n.parentId === null,
      ) &&
      !doc.nodes.some((n) => n.parentId === sel);
    const disarmReload =
      !effectiveLocalCodex &&
      engineMode === "builtin" &&
      session &&
      profile &&
      // A finite quota cannot be re-issued after a reload without a server usage receipt.
      !requestCap &&
      !inputReq.attachments?.length &&
      !inputReq.mentions.length &&
      !inputReq.pinContext &&
      roundExplorationCount === 1
        ? armReloadDelivery(() => {
            if (
              controller.signal.aborted ||
              !turnPlan ||
              turnPlan.screens.length < 2 ||
              (count !== 0 &&
                !(
                  count === 1 &&
                  initialBlankBoard &&
                  turnPlan.screens.some((s) => s.artboardId === sel)
                )) ||
              !isCurrent() ||
              !sessionIdentity.expectedLifetimeToken ||
              sessionIdentity.expectedDocumentEpoch === undefined ||
              liveDoc.revision !== checkpointRevision
            )
              return null;
            return {
              fileKey: effectiveFileKey,
              documentId: doc.id,
              sessionId: session.id,
              turnId: assistantMsgId,
              scopeId: baseScopeId,
              planVersion: turnPlan.updatedAt,
              revision: checkpointRevision,
              policy: reloadPolicy(
                profile,
                webSearchEnabled,
                parallelPages,
                parallelPageLimit,
              ),
              lifetime: sessionIdentity.expectedLifetimeToken,
              epoch: sessionIdentity.expectedDocumentEpoch,
              library: libraryId ?? "",
              skills: roundSkills,
              routing: roundRouting,
              generationMode: inputReq.generationMode ?? generationMode,
            };
          })
        : undefined;

    function isCurrent() {
      if (abort.current !== controller || controller.signal.aborted)
        return false;
      const current = getLatestDocument?.() ?? latestRef.current.document;
      const waitingForRender =
        !getLatestDocument && current === lastRendered && wrote;
      const sameRevision =
        applyingStep ||
        current.revision === expectedLiveRevisionRef.current ||
        waitingForRender;
      if (
        (effectiveLocalCodex || latestRef.current.tabActive) &&
        current.id === doc.id &&
        current.activePage === doc.activePage &&
        sameRevision &&
        latestRef.current.scopeProjectId === baseScopeId &&
        (!effectiveLocalCodex ||
          (latestRef.current.localCodex &&
            latestRef.current.codexTabActive &&
            latestRef.current.selection === sel &&
            latestRef.current.selectionCount === count))
      ) {
        lastRendered = current;
        return true;
      }
      const reason =
        latestRef.current.scopeProjectId !== baseScopeId
          ? staleProposalMessage
          : effectiveLocalCodex
            ? "选区、文件或版本已改变，已停止本次 Codex 改稿"
            : "画布已发生其他改动，已停止生成";
      stopHarness.current?.(reason);
      cancelChat();
      restoreScope();
      setError(reason);
      return false;
    }

    async function isCurrentDurable(): Promise<boolean> {
      if (!isCurrent()) return false;
      let liveProject: ProjectSpace | null;
      try {
        liveProject = await readDurableSessionProject(sessionIdentity);
      } catch (error) {
        if (!controller.signal.aborted) rejectScopeRead(error);
        return false;
      }
      if (!isCurrent()) return false;
      const liveScopeId = resolveProjectMemoryScope({
        fileKey: effectiveFileKey,
        project: liveProject,
      }).scopeProjectId;
      if (liveScopeId !== baseScopeId) {
        resetChatScope(liveProject, staleProposalMessage);
        return false;
      }
      return true;
    }

    checkRunRevision.current = isCurrent;
    function recordStep(item: HarnessTimelineItem) {
      const i = timeline.findIndex((s) => s.id === item.id);
      if (i >= 0) timeline[i] = { ...timeline[i], ...item };
      else timeline.push(item);
      setLiveTimeline([...timeline]);
    }

    function focusOnce(ids?: string[]) {
      if (!focused && ids?.length) {
        focused = true;
        if (follow) {
          firstSelection = ids;
          frameDrawing(ids);
        } else onFocusNodes?.(ids);
      }
    }

    function applyStep(ops: Operation[], preferTransaction = false) {
      if (!isCurrent()) throw new Error("当前绘制已停止");
      if (!ops.length) return;
      const tx = { baseRevision: liveDoc.revision, operations: ops };
      if (count || protectedEdits.length)
        assertAgentWrite(
          context,
          doc,
          transact(liveDoc, tx),
          (turnPlan?.screens.length ?? 0) > 1,
        );
      applyingStep = true;
      try {
        let after: DesignDocument | null | void;
        if (onApplyAgentTurnStep) after = onApplyAgentTurnStep(ops);
        else if (preferTransaction && apply)
          after = apply(transactionSchema.parse(tx));
        else if (onApplyOperations) after = onApplyOperations(ops);
        else if (apply) after = apply(transactionSchema.parse(tx));
        else throw new Error("当前画布无法写入图层");
        if (after === null) throw new Error("画布未接受此次绘制");
        liveDoc = after ?? getLatestDocument?.() ?? transact(liveDoc, tx);
        expectedLiveRevisionRef.current = liveDoc.revision;
        wrote = true;
        for (const op of ops) {
          if (op.type === "create" && op.node.parentId === null) {
            rootIds.add(op.node.id);
            createdOperations.push(op);
          }
        }
      } finally {
        applyingStep = false;
      }
    }

    async function dispatchBridge(req: HarnessBridgeRequest) {
      const submission: HarnessBridgeSubmission = {
        runId: req.runId,
        callId: req.callId,
        ok: false,
      };
      try {
        if (req.runId !== bridgeRunId || !bridgeToken)
          throw new Error("画布工具会话无效");
        const sandbox = await loadSandbox();
        if (!isCurrent()) return;
        const current = getLatestDocument?.() ?? liveDoc;
        if (req.kind === "compile_html_section") {
          const { iconToInlineSvg } = await import("../../domain/icon-library");
          const res = await sandbox.compileHtmlSectionInBrowser(req.payload, {
            baseDocument: current,
            iconResolver: iconToInlineSvg,
          });
          if (!isCurrent()) return;
          if (liveDoc.revision !== current.revision)
            throw new Error("区块编译期间画布已更新，请重新测量");
          sectionIds.add(res.sectionNodeId);
          submission.data = res;
        } else {
          const node = current.nodes.find(
            (n) => n.id === req.payload.artboardId,
          );
          if (!node) throw new Error("目标画板不存在");
          const dataUrl = await sandbox.captureFormaArtboardPng(
            current,
            node.id,
            req.payload.scale ?? 1,
          );
          submission.data = {
            artboardId: node.id,
            name: node.name,
            width: node.style.width,
            height: node.style.height,
            dataUrl,
          };
        }
        submission.ok = true;
      } catch (e) {
        submission.error = (e instanceof Error ? e.message : String(e)).slice(
          0,
          2000,
        );
      }
      if (!isCurrent()) return;
      await submitHarnessBridgeResult(
        submission,
        bridgeToken,
        controller.signal,
      );
    }

    function onEvent(ev: HarnessStreamEvent) {
      if (!isCurrent()) return;
      switch (ev.type) {
        case "warning":
          recordStep({
            id: "warning-" + timeline.length,
            step: timeline.at(-1)?.step ?? 0,
            kind: "warning",
            title: ev.title ?? "本轮设计尚未完成",
            detail: ev.message,
            status: "warning",
          });
          break;
        case "plan_updated":
          turnPlan = ev.plan;
          checkpointRevision = liveDoc.revision;
          setLiveDesignPlan(ev.plan);
          // Save a resumable assistant turn during generation. Its stable id lets
          // the final answer replace this checkpoint after success or cancellation.
          if (session) {
            const now = new Date().toISOString();
            persistSession({
              ...session,
              scopeProjectId: baseScopeId,
              updatedAt: now,
              title: session.turns.length
                ? session.title
                : trimmed.slice(0, 48),
              lastRevision: liveDoc.revision,
              turns: [...priorMessages, userMsg]
                .map((m) => ({ ...m, createdAt: m.createdAt ?? now }))
                .concat([
                  {
                    role: "assistant",
                    id: assistantMsgId,
                    createdAt: now,
                    sourcePrompt: trimmed,
                    text: "已保存任务进度。如生成已中断，可从当前画布继续。",
                    designPlan: ev.plan,
                    requestedFiles: requestedDeliveryFiles(
                      trimmed,
                      inputReq.requestedFiles ?? ev.plan.deliverables,
                    ),
                    stoppedReason: "aborted",
                    directApplied: wrote,
                  },
                ]),
            });
          }
          break;
        case "qa_result":
          recordStep({
            id: "qa-" + timeline.length,
            step: timeline.at(-1)?.step ?? 0,
            kind: "qa",
            title:
              ev.tier +
              (ev.tier === "L1" ? " 画板检查" : " 视觉评审") +
              " · " +
              ev.artboardName,
            detail: [
              ev.round && "第 " + ev.round + " 轮",
              ev.skippedReason
                ? "视觉未复核"
                : "P0 " + ev.p0Count + " · P1 " + ev.p1Count,
              ev.summary,
            ]
              .filter(Boolean)
              .join(" · "),
            score: ev.score,
            qaSkipped:
              ev.tier === "L2" &&
              (Boolean(ev.skippedReason) ||
                (ev.pass && ev.score === undefined)),
            status:
              ev.pass && (ev.tier === "L1" || ev.score !== undefined)
                ? "ok"
                : "warning",
            artboardId: ev.artboardId,
          });
          break;
        case "web_search_result":
          recordStep({
            id: "search-" + timeline.length,
            step: timeline.at(-1)?.step ?? 0,
            kind: "search",
            title: "联网参考 · " + ev.query,
            detail: [
              ev.provider + " · " + ev.count + " 条结果",
              ...ev.topTitles,
            ].join(" · "),
            status: "ok",
          });
          break;
        case "harness_init":
          setLiveStatus("");
          bridgeToken = ev.bridgeToken;
          stopDraftRef.current = async (taskId) => {
            if (!isCurrent() || ev.runId !== bridgeRunId)
              throw Error("本次设计已结束");
            await cancelDraftRequest(
              bridgeRunId,
              bridgeToken,
              taskId,
              controller.signal,
            );
          };
          setLastRouteInfo(ev.routeInfo);
          break;
        case "thought_delta":
          if (ev.delta) setLiveStatus("");
          if (!thought && ev.delta) setThoughtSource(reasoning);
          thought += ev.delta;
          reasoning.publish(thought);
          break;
        case "text_delta":
          if (ev.discardStep) {
            if (ev.step !== replyStep) break;
            replyText = replyText.slice(0, replyStepStart);
            replyStep = undefined;
          } else {
            if (!ev.delta) break;
            setLiveStatus("");
            if (replyStep !== ev.step) {
              replyStepStart = replyText.length;
              if (replyText) replyText += "\n\n";
              replyStep = ev.step;
            }
            replyText += ev.delta;
          }
          if (!response.text && replyText) setReplySource(response);
          else if (!replyText) setReplySource(undefined);
          response.publish(replyText, ev.discardStep);
          break;
        case "tool_start":
          setLiveStatus("");
          recordStep({
            id: ev.callId,
            step: ev.step,
            kind: "tool",
            toolName: ev.name,
            title: ev.label,
            detail: ev.targetSummary,
            status: "running",
          });
          break;
        case "tool_result":
          setLiveStatus("");
          recordStep({
            id: ev.callId,
            step: ev.step,
            kind: "tool",
            toolName: ev.name,
            title: ev.label,
            detail: [...new Set([ev.summary, ev.error].filter(Boolean))].join(
              "\n",
            ),
            status: ev.status,
            durationMs: ev.durationMs,
          });
          break;
        case "section_preview":
          previewTurn?.update(ev);
          break;
        case "working_state":
          setLiveStatus(
            ev.state.currentLabel.startsWith("正在")
              ? ev.state.currentLabel
              : "",
          );
          setActivePageTasks(ev.state.tasks ?? []);
          onWorkingStateChange?.(ev.state);
          if (ev.state.tasks?.length) {
            const previous = draftBoards.size;
            for (const task of ev.state.tasks) draftBoards.add(task.artboardId);
            if (draftBoards.size >= 2 && draftBoards.size > previous)
              frameDrawing([...new Set([...rootIds, ...draftBoards])]);
          }
          break;
        case "canvas_op":
          applyStep(ev.operations);
          if (ev.createdNodeIds?.length)
            previewTurn?.committed(
              liveDoc,
              ev.createdNodeIds,
              ev.workingArtboardId,
            );
          ev.focusNodeIds?.forEach((id) => rootIds.add(id));
          focusOnce(ev.focusNodeIds);
          recordStep({
            id: ev.opId,
            step: ev.step,
            kind: "canvas",
            title: ev.sectionLabel || "更新画布",
            status: "ok",
            createdNodeIds: ev.createdNodeIds,
            artboardId: ev.workingArtboardId,
          });
          break;
        case "skill_activated":
          activated.add(ev.skillName);
          recordStep({
            id: "skill-" + timeline.length,
            step: timeline.at(-1)?.step ?? 0,
            kind: "skill",
            title: ev.skillName,
            detail: ev.reason,
            status: "ok",
          });
          break;
        case "compaction":
          summary = ev.summary;
          recordStep({
            id: "compact-" + timeline.length,
            step: timeline.at(-1)?.step ?? 0,
            kind: "compaction",
            title: "整理上下文",
            detail: ev.summary,
            status: "ok",
          });
          break;
        case "bridge_request":
          void dispatchBridge(ev.request).catch((e) => {
            if (!isCurrent()) return;
            stopHarness.current?.("画布回传失败：" + String(e));
            cancelChat();
            setError("画布回传失败：" + String(e));
          });
          break;
      }
    }

    function finishCheckpoint() {
      previewTurn?.close();
      if (checkpoint) {
        checkpoint = false;
        const finished = onFinishAgentTurn?.();
        if (
          finished?.revision === expectedLiveRevisionRef.current &&
          finished.id === liveDoc.id
        )
          liveDoc = finished;
      }
      setActivePageTasks([]);
      onWorkingStateChange?.(null);
    }

    function archiveTurn(
      message: SessionMessage,
      ledger = session?.nodeLedger ?? [],
    ) {
      if (!session) return;
      const now = new Date().toISOString();
      const turns = [
        ...priorMessages.map((m) =>
          generation.confirmedScope && m.id === inputReq.scopeMessageId
            ? { ...m, scopeConfirmed: completed }
            : m,
        ),
        userMsg,
        message,
      ].map((m) => ({ ...m, createdAt: m.createdAt ?? now }));
      persistSession({
        ...session,
        scopeProjectId: baseScopeId,
        title: session.turns.length ? session.title : trimmed.slice(0, 48),
        updatedAt: now,
        lastRevision: liveDoc.revision,
        ...captureManualEditBaseline(
          session,
          liveDoc,
          sessionIdentity,
          protectedEdits,
        ),
        nodeLedger: ledger,
        sessionSummary: summary,
        compactedThroughId,
        turns,
      });
      if (message.directApplied && panelMounted.current) {
        rollbackLedger.current = session.nodeLedger;
        setUndoableTurn(assistantMsgId);
        setAppliedRevision(liveDoc.revision);
      }
    }

    function stopTurn(reason: string) {
      stopHarness.current = null;
      finishCheckpoint();
      const message: SessionMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: [
          replyText,
          reason + (wrote ? "，已保留已完成内容（可点击撤回本轮或 ⌘Z）" : ""),
        ]
          .filter(Boolean)
          .join("\n"),
        sourcePrompt: trimmed,
        designPlan: turnPlan,
        requestedFiles: requestedDeliveryFiles(
          trimmed,
          inputReq.requestedFiles ?? turnPlan?.deliverables,
        ),
        stoppedReason: "aborted",
        directApplied: wrote,
        thoughtText: thought,
        timeline: timeline.map((t) =>
          t.status === "running"
            ? {
                ...t,
                status: "warning",
                detail: [t.detail, "已中止"].filter(Boolean).join(" · "),
              }
            : t,
        ),
        activatedSkills: [...activated],
        createdRootIds: [...rootIds],
      };
      if (panelMounted.current) setMessages((prev) => [...prev, message]);
      const ledger = new Map(
        (session?.nodeLedger ?? []).map((entry) => [entry.nodeId, entry]),
      );
      for (const id of [...rootIds, ...sectionIds]) {
        const node = liveDoc.nodes.find((n) => n.id === id);
        if (node)
          ledger.set(id, {
            nodeId: id,
            name: node.name,
            kind: sectionIds.has(id) ? "section" : "artboard",
            parentId: node.parentId,
            width: node.style.width,
            height: node.style.height,
            turnIndex:
              (session?.turns.filter((t) => t.role === "user").length ?? 0) + 1,
            updatedAt: new Date().toISOString(),
          });
      }
      archiveTurn(message, [...ledger.values()]);
    }

    try {
      const recalledEpisodes = rankProjectEpisodes({
        episodes: liveEpisodes,
        prompt: trimmed,
        currentFileKey: effectiveFileKey,
        targetLibraryId: libraryId,
        explicitEpisodeIds,
        limit: 5,
      });
      const recalledEpisodeIds = recalledEpisodes.map((ep) => ep.id);
      if (!isCurrent()) {
        if (!controller.signal.aborted) {
          notifyRejected("stale", "生成期间文档已修改，已丢弃过期提案");
        }
        return;
      }
      inputReq.onDispatched?.();
      let harnessResult: HarnessChatResult | undefined;
      let result: AgentChatResult;
      if (effectiveLocalCodex) {
        result = await streamAgentChat(
          { ...context, executor: "local-codex", selectionCount: count },
          (ev) => {
            // Local Codex sends sequential progress notices without matching
            // tool_result events. A new phase or reply supersedes the old one.
            if (isCurrent()) setLiveStatus(ev.message);
          },
          controller.signal,
          undefined,
          (ev) => {
            if (ev.type === "text_delta") onEvent(ev);
          },
        );
      } else {
        if (!session) throw new Error("对话尚未载入");
        if (onBeginAgentTurn && !onBeginAgentTurn(assistantMsgId))
          throw new Error("当前画布无法开始绘制");
        checkpoint = true;
        stopHarness.current = stopTurn;
        // The HTTP contract accepts 40 messages. Summarize the older prefix before sending.
        let history = chatHistory(historyTurns);
        if (history.length > 40) {
          const compacted = await compactConversationIfNeeded({
            messages: history,
            existingSummary: summary,
            nodeLedger: session.nodeLedger,
            maxContextTokens: profile?.capabilities.maxContextTokens ?? 32000,
            maxOutputTokens: profile?.capabilities.maxOutputTokens ?? 4096,
            force: true,
          });
          if (!isCurrent()) return;
          summary = compacted.summary;
          compactedThroughId = historyTurns[compacted.removedTurns - 1]?.id;
          history = history.slice(compacted.removedTurns);
          recordStep({
            id: "history-compaction",
            kind: "compaction",
            step: 0,
            status: "ok",
            title: "整理上下文",
            detail: summary,
          });
        }
        harnessResult = await streamHarnessChat(
          {
            ...context,
            selectionCount: count,
            targetLibraryId: libraryId,
            ...generation,
            memoryScope: {
              projectId: scopeId,
              projectName: activeProject?.name,
              fileKey: effectiveFileKey,
              libraryId,
              userId: memoryScope.userId,
            },
            recalledEpisodes: recalledEpisodes.length
              ? recalledEpisodes
              : undefined,
            profileId: profile?.id,
            model: profile?.selectedModel,
            history,
            mentions: wireMentions.length ? wireMentions : undefined,
            attachments: userMsg.attachments,
            viewportCenter: center,
            activeSkills: roundSkills.length ? roundSkills : undefined,
            ...(roundRouting ? { routingPreference: roundRouting } : {}),
            explorationCount: roundExplorationCount,
            ...((forceGateway ||
              engineMode === "builtin" ||
              managedCli === "codex") && {
              parallelPages: parallelPages && roundExplorationCount === 1,
              parallelPageLimit,
            }),
            ...((forceGateway || engineMode === "builtin") && {
              maxModelRequests: Number(requestCap) || undefined,
            }),
            designDirection: doc.designDirection,

            harnessMode: true,
            resumeDesignPlan: inputReq.resumeDesignPlan,
            engineMode: forceGateway ? "builtin" : engineMode,
            managedCli,
            webSearchEnabled,
            supportsClientBridge: true,
            bridgeRunId,
            sessionId: session.id,
            sessionSummary: summary,
            nodeLedger: session.nodeLedger,
            manualEditDiff: computeManualEditDiff(priorDigest, doc),
            pinnedSkillIds: roundSkills,
          },
          { onEvent },
          controller.signal,
        );
        result = harnessResult;
      }
      if (!(await isCurrentDurable())) return;
      if (result.routeInfo) setLastRouteInfo(result.routeInfo);
      const draftLibraryId =
        result.htmlDraft?.targetLibraryId ??
        result.targetLibraryId ??
        libraryId;

      const episodeContext = {
        prompt: trimmed,
        mode: result.mode,
        confirmedScope: generation.confirmedScope,
        targetLibraryId: draftLibraryId,
        recalledEpisodeIds,
      };

      let proposal: PendingAgentProposal | undefined;
      const diagnostics = [...(result.diagnostics ?? [])];
      if (!harnessResult?.directApplied && result.transaction) {
        const tx = validateProposal(context, result.transaction);
        proposal = {
          transaction: tx,
          ...(effectiveLocalCodex && { codexSelection: sel }),
          summary: result.summary || `${tx.operations.length} 项改动`,
          reply: result.reply,
          createdRootIds: result.createdRootIds?.length
            ? result.createdRootIds
            : extractCreatedRootIds(tx),
          stats: result.stats,
          scopeProjectId: baseScopeId,
          source: "chat",
          ...(roundExplorationCount === 3 &&
            !effectiveLocalCodex && { explorationCount: 3 }),
        };
      } else if (!harnessResult?.directApplied && result.htmlDraft) {
        const compiled = await compileDraftProposal(
          loadSandbox,
          result.htmlDraft,
          context,
          center,
          baseScopeId,
          draftLibraryId,
        );
        if (!(await isCurrentDurable())) return;
        proposal = {
          ...compiled,
          ...(roundExplorationCount === 3 &&
            !effectiveLocalCodex && { explorationCount: 3 }),
        };
        diagnostics.push(...compiled.diagnostics);
      }
      const canWrite = Boolean(
        onApplyAgentTurnStep || onApplyOperations || apply,
      );
      if (harnessResult?.directApplied && !proposal) {
        proposal = {
          source: "chat",
          scopeProjectId: baseScopeId,
          transaction: { baseRevision, operations: createdOperations },
          summary: result.summary,
          reply: result.reply,
          stats: result.stats,
          createdRootIds: result.createdRootIds ?? [...rootIds],
        };
      } else if (proposal && harnessResult && canWrite) {
        applyStep(proposal.transaction.operations, true);
        focusOnce(proposal.createdRootIds);
      }
      if (
        harnessResult?.stoppedReason === "completed" &&
        !harnessResult.directApplied &&
        result.htmlDraft &&
        proposal &&
        generation.confirmedScope &&
        harnessResult.designPlan &&
        matchesConfirmedDraft(harnessResult.designPlan, result.htmlDraft)
      ) {
        const checked = verifyCompiledDraft(
          harnessResult.designPlan,
          result.htmlDraft,
          wrote ? liveDoc : transact(context.document, proposal.transaction),
          proposal.createdRootIds ?? [],
        );
        harnessResult.designPlan = checked.plan;
        harnessResult.qaReports = {
          l1: [...(harnessResult.qaReports?.l1 ?? []), ...checked.reports],
          l2: harnessResult.qaReports?.l2 ?? [],
        };
      }
      const directApplied = Boolean(
        harnessResult && (wrote || harnessResult.directApplied),
      );
      if (harnessResult) finishCheckpoint();
      if (proposal)
        proposal.episodeMeta = buildEpisodeMeta(
          episodeContext,
          proposal,
          result.htmlDraft,
        );

      const referencedIds = result.recalledEpisodeIds ?? recalledEpisodeIds;
      const finalSteps = [...timeline];
      // Server-authored warnings (including loop stops) may arrive only with the result.
      const matched = new Set<number>();
      for (const item of harnessResult?.timeline ?? []) {
        const index = timeline.findIndex(
          (t, i) =>
            !matched.has(i) &&
            (t.id === item.id ||
              (item.toolName &&
                item.toolName === t.toolName &&
                t.step === item.step) ||
              (item.kind === t.kind &&
                item.detail === t.detail &&
                item.title === t.title)),
        );
        if (index < 0) finalSteps.push(item);
        else {
          matched.add(index);
          const live = timeline[index];
          finalSteps[index] = {
            ...item,
            ...live,
            kind: item.kind,
            status: item.status,
            detail:
              live.status === "running"
                ? (item.detail ?? live.detail)
                : (live.detail ?? item.detail),
          };
        }
      }
      const assistantMsg: SessionMessage = {
        directApplied,
        timeline: harnessResult ? finalSteps : undefined,
        designPlan: harnessResult?.designPlan ?? turnPlan,
        stoppedReason: harnessResult?.stoppedReason,
        qaReports: harnessResult?.qaReports,
        modelRequests: harnessResult?.modelRequests,
        thoughtText: thought || undefined,
        createdRootIds:
          proposal?.createdRootIds ?? harnessResult?.createdRootIds,
        createdAt: new Date().toISOString(),
        id: assistantMsgId,
        role: "assistant",
        text:
          result.reply ||
          replyText ||
          proposal?.reply ||
          result.summary ||
          (directApplied
            ? "已写入画布"
            : proposal
              ? `已为你准备好设计预览（${proposal.transaction.operations.length} 项改动），满意后可应用到画布。`
              : "已完成分析。"),
        summary: proposal?.summary ?? result.summary,
        mode: result.mode,
        ...(result.mode === "clarify" &&
          result.scopeProposal && {
            scopeProposal: {
              ...result.scopeProposal,
              targetLibraryId:
                draftLibraryId ?? result.scopeProposal.targetLibraryId,
            },
            sourcePrompt: trimmed,
            sourceMessageId: userMsgId,
            sourceSkills: roundSkills,
          }),
        toolTrace: result.toolTrace,
        activatedSkills: [
          ...new Set([...(result.activatedSkills ?? []), ...activated]),
        ],
        diagnostics: [...diagnostics],
        critiqueNotes: result.critiqueNotes,
        stats: proposal?.stats ?? result.stats,
        modelUsed: result.modelUsed,
        providerName: result.providerName,
        recalledEpisodes: recalledEpisodes.filter((ep) =>
          referencedIds.includes(ep.id),
        ),
        recalledEpisodeIds: referencedIds,
        proposalId: proposal ? assistantMsgId : undefined,
      };
      const requested = requestedDeliveryFiles(trimmed, [
        ...(inputReq.requestedFiles ?? []),
        ...(assistantMsg.designPlan?.deliverables ?? []),
      ]);
      if (requested.length) assistantMsg.requestedFiles = requested;
      if (
        requested.length &&
        directApplied &&
        assistantMsg.stoppedReason === "completed" &&
        !incompleteTurnSummary(assistantMsg)
      ) {
        setLiveStatus("正在打包交付文件");
        assistantMsg.delivery = await prepareTurnDelivery({
          doc: liveDoc,
          kinds: requested,
          plan: assistantMsg.designPlan,
          rootIds: assistantMsg.createdRootIds,
          selection: sel,
          appVersion,
        });
        if (!isCurrent()) return;
        setLiveStatus("");
      }
      const unseen = response.unpainted(assistantMsg.text);
      if (unseen && (result.reply || replyText))
        setFinalTail({ id: assistantMsg.id, unseen, at: performance.now() });
      setMessages((prev) => [...prev, assistantMsg]);
      if (
        inputReq.fromCanvas &&
        (assistantMsg.scopeProposal ||
          (effectiveLocalCodex && !proposal && assistantMsg.mode === "clarify"))
      )
        notifyCanvasScope();

      completed = true;
      if (harnessResult) {
        stopHarness.current = null;
        summary = harnessResult.sessionSummary ?? summary;
        archiveTurn(
          assistantMsg,
          harnessResult.nodeLedger ?? session?.nodeLedger,
        );
      }
      if (proposal && directApplied) {
        if (roundExplorationCount === 3 && proposal.createdRootIds.length >= 2)
          onExplorationReady?.(proposal.createdRootIds);
        markApplied(
          proposal,
          liveDoc.revision,
          archiveAppliedProposal(
            memory,
            proposal,
            doc,
            liveDoc,
            effectiveFileKey,
            sessionIdentity.expectedLifetimeToken,
            sessionIdentity.expectedDocumentEpoch,
            recordReceipt,
          ),
        );
      } else if (proposal) {
        updatePendingProposal(proposal, assistantMsgId);
      }
    } catch (err) {
      if (!isCurrent()) return;
      const message = err instanceof Error ? err.message : "生成失败";
      stopHarness.current?.(message);
      controller.abort();
      setError(message);
      notifyRejected("stream-error", message);
    } finally {
      previewTurn?.close();
      disarmReload?.();
      if (abort.current === controller) {
        stopHarness.current = null;
        stopDraftRef.current = null;
        if (checkpoint) finishCheckpoint();
        if (!completed) restoreScope();
        checkRunRevision.current = null;
        setBusy(false);
        abort.current = null;
      }
    }
  }

  const latestTurn = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && !m.rolledBack && !m.discarded);
  const incompleteSummary = busy ? null : incompleteTurnSummary(latestTurn);
  const recoveryPolicy =
    !localCodex && engineMode === "builtin" && !requestCap
      ? reloadPolicy(activeProfile, false, parallelPages, parallelPageLimit)
      : "";
  const liveRecoveryPolicy = useRef(recoveryPolicy);
  liveRecoveryPolicy.current = recoveryPolicy;
  const onRestoredFile = useEffectEvent(async () => {
    const marker = readReloadDelivery(),
      session = activeSession.current,
      turn = latestTurn;
    if (
      !marker ||
      reloadConsumed.current ||
      !tabActive ||
      busy ||
      !activeProfile ||
      !session ||
      !turn ||
      marker.fileKey !== effectiveFileKey ||
      marker.sessionId !== session.id ||
      marker.turnId !== turn.id
    )
      return;
    reloadConsumed.current = true;
    consumeReloadDelivery();
    const original =
      session.turns[session.turns.findIndex((m) => m.id === turn.id) - 1];
    const doc = getLatestDocument?.() ?? document;
    if (
      original?.role !== "user" ||
      `a-${original.id}` !== turn.id ||
      original.text !== turn.sourcePrompt ||
      !matchesReloadDelivery(marker, doc, session, turn, turn.designPlan) ||
      marker.scopeId !== scopeId ||
      liveRecoveryPolicy.current !== marker.policy
    )
      return;
    try {
      const identity = await resolveSessionIdentity();
      if (
        liveRecoveryPolicy.current !== marker.policy ||
        identity.expectedLifetimeToken !== marker.lifetime ||
        identity.expectedDocumentEpoch !== marker.epoch ||
        activeSession.current?.id !== session.id ||
        !latestRef.current.tabActive ||
        !panelMounted.current ||
        latestRef.current.document.id !== doc.id ||
        (getLatestDocument?.() ?? latestRef.current.document).revision !==
          doc.revision ||
        abort.current
      )
        return;
      void runChat({
        prompt: turn.sourcePrompt!,
        restoredTurn: {
          userId: original.id,
          assistantId: turn.id,
          createdAt: original.createdAt,
        },
        generationMode: marker.generationMode,
        mentions: [],
        resumeDesignPlan: turn.designPlan,
        requestedFiles: turn.requestedFiles,
        targetLibraryId: marker.library,
        sourceSkills: marker.skills,
        routingPreference: marker.routing,
        explorationCount: 1,
      });
    } catch {
      /* Leave the saved partial result and explicit resume action in place. */
    }
  });
  useEffect(() => {
    void onRestoredFile();
  }, [sessions, latestTurn?.id, activeProfile, tabActive, busy, scopeId]);
  function resumeRemainingScreens() {
    if (!incompleteSummary || busy) return;
    void runChat({
      prompt: [
        latestTurn?.sourcePrompt,
        buildResumePrompt(incompleteSummary.remainingScreenTitles),
      ]
        .filter(Boolean)
        .join("\n\n"),
      mentions: [],
      resumeDesignPlan: latestTurn?.designPlan,
      requestedFiles: latestTurn?.requestedFiles,
      explorationCount: 1,
    });
  }

  const localContextBlocked =
    localCodex && Boolean(attachments.length || mentions.length);
  function submitComposer(
    card = latestAssistant,
    canvasInput?: ComposerInput & {
      routingPreference?: RoutingPreference;
      explorationCount?: 1 | 3;
      pinContext?: PinContextPayload;
      targetLibraryId?: string;
      generationMode?: GenerationMode;
      forceGateway?: boolean;
      onDispatched?: () => void;
      onRejected?: (reason: string, message?: string) => void;
    },
    retry = false,
  ) {
    // A source switch must never redirect a draft to the gateway or silently drop references.
    if (!canvasInput && !retry && localContextBlocked) return;
    let input: ComposerInput = retry
      ? { prompt: "", mentions: [], attachments: [] }
      : { prompt, mentions, attachments };
    if (canvasInput) {
      const captured = captureExternalMentions(canvasInput.mentions, episodes);
      if (!captured) {
        setError(staleEpisodeMention);
        canvasInput.onRejected?.("stale-episode", staleEpisodeMention);
        return;
      }
      input = { ...canvasInput, mentions: captured };
    }
    const forceGateway = Boolean(
      canvasInput?.forceGateway ||
      input.attachments?.length ||
      canvasInput?.pinContext,
    );
    const effectiveLocalCodex = localCodex && !forceGateway;
    const origin = {
      clearComposer: !canvasInput && !retry,
      fromCanvas: !!canvasInput,
      routingPreference: canvasInput?.routingPreference,
      explorationCount: canvasInput?.explorationCount,
      pinContext: canvasInput?.pinContext,
      targetLibraryId: canvasInput?.targetLibraryId,
      generationMode: canvasInput?.generationMode,
      forceGateway,
      onDispatched: canvasInput?.onDispatched,
      onRejected: canvasInput?.onRejected,
    };
    if (effectiveLocalCodex) input = { prompt: input.prompt, mentions: [] };
    const scope = effectiveLocalCodex ? undefined : card?.scopeProposal;
    const supplement = input.prompt.trim();
    if (
      effectiveLocalCodex ||
      !card ||
      !scope ||
      card.scopeConfirmed ||
      Boolean(canvasInput?.pinContext) ||
      Boolean(canvasInput?.forceGateway) ||
      Boolean(input.attachments?.length) ||
      canvasInput?.targetLibraryId !== undefined ||
      Boolean(canvasInput?.generationMode) ||
      scopeProblem(
        card,
        selection,
        generationMode,
        document.libraries,
        selectionCount,
      )
    ) {
      if (supplement) void runChat({ ...input, ...origin });
      else canvasInput?.onRejected?.("empty-prompt", "请输入修改指令");
      return;
    }
    const original = messages.find((m) => m.id === card.sourceMessageId);
    void runChat({
      ...origin,
      ...composeConfirmedScope(scope, card, input, original),
      scopeMessageId: card.id,
      sourceSkills: [
        ...new Set([...(card.sourceSkills ?? []), ...activeSkills]),
      ],
    });
  }

  // Trigger chat when CanvasAgentBar dispatches a request via App.tsx
  const submitRef = useRef(submitComposer);
  submitRef.current = submitComposer;

  useEffect(() => {
    if (
      externalChatRequest &&
      externalChatRequest.id !== lastExternalId.current
    ) {
      lastExternalId.current = externalChatRequest.id;
      onExternalChatConsumed?.(externalChatRequest.id);
      if (
        externalChatRequest.pageId === activePageId &&
        externalChatRequest.scopeProjectId === scopeId
      )
        submitRef.current(undefined, externalChatRequest);
      else
        externalChatRequest.onRejected?.(
          "scope-mismatch",
          "当前页面或项目上下文已切换，请重新提交",
        );
    }
  }, [externalChatRequest, onExternalChatConsumed, activePageId, scopeId]);

  // Cancel active stream when App.tsx increments cancelToken
  useEffect(() => {
    if (cancelToken !== undefined && cancelToken !== lastCancelToken.current) {
      lastCancelToken.current = cancelToken;
      cancelChat(true);
    }
  }, [cancelToken]);

  async function handleApplyProposal() {
    if (
      lifetimeInvalid ||
      !activeProposal ||
      applyingProposal ||
      committingRef.current
    )
      return;
    try {
      if (onCommitProposal) {
        await onCommitProposal(activeProposal);
        return;
      }
      if (!apply) throw new Error("当前编辑器无法提交提案");
      committingRef.current = true;
      setCommitting(true);
      let liveProject: ProjectSpace | null;
      let sessionIdentity: SessionIdentity;
      try {
        sessionIdentity = await resolveSessionIdentity();
        liveProject = await readDurableSessionProject(sessionIdentity);
      } catch (error) {
        if (panelMounted.current) rejectScopeRead(error);
        return;
      }
      if (latestRef.current.activeProposal !== activeProposal) return;
      const liveScopeId = resolveProjectMemoryScope({
        fileKey: effectiveFileKey,
        project: liveProject,
      }).scopeProjectId;
      if (
        liveScopeId !== activeProposal.scopeProjectId ||
        liveScopeId !== latestRef.current.scopeProjectId
      ) {
        resetChatScope(liveProject, staleProposalMessage);
        return;
      }
      if (
        latestRef.current.document.revision !==
        activeProposal.transaction.baseRevision
      )
        throw new Error("画布已有变动，请重新生成");
      const afterDoc = apply(activeProposal.transaction);
      if (afterDoc) {
        if (activeProposalMsgId)
          void attachAcceptedDelivery(activeProposalMsgId, afterDoc);
        if (activeProposal.createdRootIds.length > 0) {
          onFocusNodes?.(activeProposal.createdRootIds);
        }
        markApplied(
          activeProposal,
          afterDoc.revision,
          archiveAppliedProposal(
            memory,
            activeProposal,
            document,
            afterDoc,
            effectiveFileKey,
            sessionIdentity.expectedLifetimeToken,
            sessionIdentity.expectedDocumentEpoch,
            recordReceipt,
          ),
        );
      } else {
        setAppliedRevision(activeProposal.transaction.baseRevision + 1);
      }
      if (activeProposalMsgId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === activeProposalMsgId ? { ...m, applied: true } : m,
          ),
        );
      }
      updatePendingProposal(null);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!onCommitProposal) {
        committingRef.current = false;
        setCommitting(false);
      }
    }
  }

  function handleDiscardProposal() {
    updatePendingProposal(null);
  }

  // Proposals from the independent integrations dialog replace the current chat preview.
  const receiveExternalProposal = useEffectEvent(() => {
    cancelChat();
    setAppliedRevision(null);
    setError("");
    if (activeProposalMsgId) {
      setMessages((previous) =>
        previous.map((message) =>
          message.id === activeProposalMsgId
            ? { ...message, discarded: true }
            : message,
        ),
      );
      setActiveProposalMsgId(null);
    }
  });
  useLayoutEffect(() => {
    if (
      pendingProposal?.source === "external" ||
      pendingProposal?.source === "manual"
    )
      receiveExternalProposal();
  }, [pendingProposal]);

  function addMention(item: ComposerMention) {
    if (mentions.some((m) => mentionIdentity(m) === mentionIdentity(item)))
      return true;
    if (item.kind === "episode" && episodeLimitReached(mentions)) {
      setError(episodeMentionLimitNote);
      return false;
    }
    setMentions((previous) => [...previous, item]);
    return true;
  }

  async function handleAddImages(files: FileList | null) {
    if (!files || !files.length) return;
    setError("");
    const added: AgentAttachment[] = [];
    for (const file of Array.from(files).slice(0, 3 - attachments.length)) {
      try {
        added.push(await readImageFileAsAttachment(file));
      } catch (err) {
        setError(err instanceof Error ? err.message : "读取参考图失败");
      }
    }
    if (added.length) {
      setAttachments((prev) => [...prev, ...added].slice(0, 3));
    }
  }

  const supportsVision = Boolean(activeProfile?.capabilities.supportsVision);
  // A canvas draft is handed over only after the receiving editor has
  // accepted it. Never overwrite a prompt, reference or an in-flight request.
  useLayoutEffect(() => {
    if (!registerCanvasDraftReceiver) return;
    registerCanvasDraftReceiver((draft) => {
      if (
        busy ||
        prompt ||
        mentions.length ||
        attachments.length ||
        activeProposal ||
        (localCodex && (draft.mentions.length || draft.attachments?.length))
      )
        return false;
      setPrompt(draft.prompt);
      setMentions(draft.mentions);
      setAttachments(draft.attachments ?? []);
      if (draft.routingPreference)
        setRoutingPreference(draft.routingPreference);
      setMentionOpen(false);
      requestAnimationFrame(() =>
        composerRef.current?.focus({ preventScroll: true }),
      );
      return true;
    });
    return () => registerCanvasDraftReceiver(null);
  }, [
    registerCanvasDraftReceiver,
    busy,
    localCodex,
    prompt,
    mentions,
    attachments,
    activeProposal,
  ]);
  const quickPrompts = useMemo(
    () =>
      localCodex
        ? codexEditPrompts(selectedNode, selectionCount)
        : contextualStarters(selectedNode, document, selectionCount),
    [localCodex, selectedNode, document, selectionCount],
  );
  const activeModels =
    activeProfile && activeProfile.models.length > 0
      ? activeProfile.models
      : activeProfile
        ? [
            {
              id: activeProfile.selectedModel,
              label: activeProfile.selectedModel,
              capabilities: activeProfile.capabilities,
            },
          ]
        : [];
  const showProjectContextStrip =
    Boolean(activeProject) ||
    activeProject === undefined ||
    Boolean(projectDefaultId && !installedDefaultId && onInstallProjectLibrary);

  const activeModelSummary =
    !localCodex && engineMode === "managed-cli"
      ? "本机 CLI · " + managedCli
      : activeProfile
        ? [
            activeProfile.providerName,
            activeProfile.selectedModel,
            activeProfile.capabilities.supportsVision ? "支持识图" : "仅文本",
            `上下文 ${formatContextWindow(activeProfile.capabilities.maxContextTokens)}`,
          ].join(" · ")
        : "";

  const isEmptyConversation = messages.length === 0 && !activeProposal && !busy;

  const drawer: EpisodeDrawerProps = {
    episodes,
    activeProject,
    fileKey: effectiveFileKey,
    expectedDocId: document.id,
    scopeProjectId: scopeId,
    resolveSessionIdentity,
    fileLifetimeInvalid: lifetimeInvalid,
    onOpenFileBrowser,
    onMutationError: async (error) => {
      if (!panelMounted.current) return;
      if (isFileLifetimeMismatchError(error)) {
        invalidateFileLifetime();
        return;
      }
      if (onRefreshEpisodes) {
        await onRefreshEpisodes();
        return;
      }
      const updateEpisodes = beginRead();
      try {
        const archive = await readFileProjectEpisodes(
          memory,
          host,
          effectiveFileKey,
          {
            ...(await resolveSessionIdentity()),
            expectedDocId: document.id,
          },
          () =>
            panelMounted.current &&
            latestRef.current.document.id === document.id &&
            latestRef.current.scopeProjectId === scopeId,
        );
        if (!archive) return;
        if (archive.scopeProjectId !== scopeId)
          resetChatScope(archive.project, staleProposalMessage);
        else updateEpisodes(archive.episodes);
      } catch (readError) {
        if (panelMounted.current) rejectScopeRead(readError);
        throw readError;
      }
    },
    onArchive: async () => {
      if (activeProject === undefined)
        throw new Error("尚未核验文件所属项目空间，请刷新后再归档");
      const identity = await resolveSessionIdentity();
      const {
        expectedLifetimeToken: sourceLifetimeToken,
        expectedDocumentEpoch: sourceDocumentEpoch,
      } = identity;
      if (sourceLifetimeToken === undefined && host.hasDatabase())
        await getFileProjectSpace(effectiveFileKey, {
          ...identity,
          expectedDocId: document.id,
          requireBoundLifetime: true,
        });
      const episode = buildManualEpisodeFromSelection({
        document,
        selectionIds: selectionIds ?? (selection ? [selection] : []),
        scopeProjectId: scopeId,
        sourceFileKey: effectiveFileKey,
        sourceLifetimeToken,
        sourceDocumentEpoch,
        libraryId: selectedLibraryId || undefined,
      });
      const receipt = await saveDesignEpisodeWithReceipt(episode);
      recordReceipt(receipt, sourceLifetimeToken);
      return receipt;
    },
    onReference: (ep) => {
      const added = addMention({
        kind: "episode",
        id: ep.id,
        label: ep.title,
        identityKey: episodeIdentityKey(ep),
      });
      if (added) composerRef.current?.focus();
      return added;
    },
    onClose: () => {
      setMemoryDrawerOpen(false);
      drawerToggleRef.current?.focus();
    },
  };

  function chooseLibrary(id: string) {
    manualLibraryByFile.set(effectiveFileKey, id);
    changeTargetLibrary(id);
  }

  const picker: MentionPopoverProps | null = mentionOpen
    ? {
        document,
        episodes: pickerEpisodes,
        attached: mentions.map((m) =>
          m.identityKey !== undefined ? { ...m, id: m.identityKey } : m,
        ),
        placement: "top",
        onSelect: (item) => {
          if (!addMention(capturePickerMention(item))) return;
          setMentionOpen(false);
          composerRef.current?.focus();
        },
        onClose: () => {
          setMentionOpen(false);
          composerRef.current?.focus();
        },
      }
    : null;

  const canRollback = Boolean(
    undoableTurn &&
    !busy &&
    !activeProposal &&
    appliedRevision === document.revision &&
    (onUndoLastApply || onRollbackAgentTurn),
  );
  function rollbackLatest() {
    const session = activeSession.current;
    if (
      !canRollback ||
      !session ||
      (getLatestDocument?.() ?? latestRef.current.document).revision !==
        appliedRevision
    )
      return;
    const restored = onRollbackAgentTurn?.();
    if (!restored) {
      if (!onUndoLastApply) return;
      onUndoLastApply();
    }
    const after = restored ?? getLatestDocument?.();
    const turns = session.turns.map((t) =>
      t.id === undoableTurn ? { ...t, rolledBack: true } : t,
    );
    persistSession({
      ...session,
      turns,
      nodeLedger: rollbackLedger.current,
      lastNodeDigest: after ? captureNodeDigest(after) : undefined,
      lastDigestPageId: after?.activePage,
      lastRevision: after?.revision ?? session.lastRevision,
      updatedAt: new Date().toISOString(),
    });
    setMessages(turns);
    setUndoableTurn(null);
    setAppliedRevision(null);
  }

  const showApplied =
    !busy && appliedRevision === document.revision && !activeProposal;
  function messageProps(msg: SessionMessage) {
    return {
      msg,
      tail: !msg.rolledBack && finalTail?.id === msg.id ? finalTail : undefined,
      canLocateDelivery:
        !busy &&
        !lifetimeInvalid &&
        !!msg.delivery?.startId &&
        document.nodes.some((n) => n.id === msg.delivery?.startId),
      onPreviewDelivery: onOpenPrototypePreview,
      isLatestAssistant: msg === latestAssistant,
      canRollbackTurn:
        !showApplied &&
        !incompleteSummary &&
        canRollback &&
        msg.id === undoableTurn,
      onRollbackTurn: rollbackLatest,
      onFocusNode:
        focusNode ??
        (onFocusNodes ? (id: string) => onFocusNodes([id]) : undefined),
      scopeDisabled: localCodex || busy || connection !== "ready",
      invalidatedReason: scopeProblem(
        msg,
        selection,
        generationMode,
        document.libraries,
        selectionCount,
      ),
      onScopeChoice: (index: number, choice: string) =>
        setMessages((previous) =>
          applyScopeChoiceToMessages(previous, msg.id, index, choice),
        ),
      onScopeConfirm: () =>
        submitComposer(msg, undefined, !!msg.scopeRetryInput),
    };
  }

  const installDefaultLibrary =
    projectDefaultId && !installedDefaultId && onInstallProjectLibrary
      ? async () => {
          setInstallingLibrary(true);
          try {
            await onInstallProjectLibrary(projectDefaultId);
          } catch (err) {
            setError(err instanceof Error ? err.message : "载入项目默认库失败");
          } finally {
            setInstallingLibrary(false);
          }
        }
      : undefined;

  function onComposerKeyDown(ev: KeyboardEvent<HTMLTextAreaElement>) {
    if (ev.nativeEvent.isComposing || ev.keyCode === 229) return;
    if (ev.key === "@" && !localCodex && !busy && !ev.metaKey && !ev.ctrlKey) {
      const prefix = ev.currentTarget.value.slice(
        0,
        ev.currentTarget.selectionStart,
      );
      if (!prefix || /\s$/u.test(prefix)) {
        ev.preventDefault();
        setMentionOpen(true);
        return;
      }
    }
    const isSubmitKey =
      (ev.key === "Enter" && !ev.shiftKey) ||
      ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter");
    if (
      isSubmitKey &&
      prompt.trim() &&
      connection === "ready" &&
      !localContextBlocked &&
      (!localCodex || selectionCount <= 1) &&
      !busy &&
      !lifetimeInvalid
    ) {
      ev.preventDefault();
      submitComposer();
    }
  }
  const canPlayPrototype = useMemo(() => {
    const hasInteractiveRule = document.nodes.some(
      (n) =>
        n.type !== "slice" &&
        n.type !== "section" &&
        nodeInteractions(n).some(
          (rule) =>
            Boolean(rule.flow) ||
            Boolean(rule.scroll) ||
            Boolean(rule.actions?.length) ||
            Boolean(rule.otherwise?.length),
        ),
    );
    if (!hasInteractiveRule) return false;
    try {
      const program = prototypeProgram(linkedPrototypeScene(document));
      return Boolean(program && program.flows.length > 0);
    } catch {
      return false;
    }
  }, [document]);

  usePanelIntent(["memory", "skills"], (id) => {
    if (id === "memory") {
      setMentionOpen(false);
      setMemoryDrawerOpen(true);
    } else {
      skillRequest.current?.abort();
      setSkillsOpen(true);
    }
  });
  return {
    header: {
      sessionSwitcher: localCodex
        ? null
        : {
            sessions,
            activeSessionId: activeSession.current?.id ?? "",
            busy: busy || !activeSession.current || compacting,
            compacting,
            canCompact: Boolean(
              activeSession.current &&
              contextTurns(activeSession.current).length > 4,
            ),
            onSelectSession: selectSession,
            onNewSession() {
              startNewSession();
              composerRef.current?.focus({ preventScroll: true });
            },
            onDeleteSession: deleteSession,
            onCompactContext: compactSession,
          },

      episodes,
      memoryScope,
      drawerToggleRef,
      memoryDrawerOpen,
      activeModelSummary,
      openModelConfig,
      openSkillsManager() {
        skillRequest.current?.abort();
        setSkillsOpen(true);
      },
      hasMessages: messages.length > 0,
      busy,
      toggleMemory() {
        setMentionOpen(false);
        setMemoryDrawerOpen((open) => !open);
      },
      clearHistory() {
        setMessages([]);
        setAppliedRevision(null);
        setLastRouteInfo(null);
        setError("");
      },
      showProjectContextStrip,
      onOpenFileBrowser,
      activeProject,
      installDefaultLibrary,
      installingLibrary,
      lifetimeInvalid,
    },
    direction: {
      visible: !localCodex,
      value: document.designDirection
        ? {
            markdown: document.designDirection.markdown,
            presetId: document.designDirection.presetId,
            updatedAt: document.designDirection.updatedAt,
          }
        : null,
      disabled: busy || lifetimeInvalid,
      busy,
      onSave: saveDesignDirection,
      onExtractFromDocument: extractDesignDirection,
    },
    drawer: memoryDrawerOpen ? drawer : null,
    conversation: {
      sessionId: activeSession.current?.id,
      activePageTasks: busy ? activePageTasks : [],
      async onStopPageDraft(taskId: string) {
        if (!stopDraftRef.current) throw Error("本次设计已结束");
        await stopDraftRef.current(taskId);
      },
      designPlan: (busy ? liveDesignPlan : latestTurn?.designPlan) ?? null,
      incompleteTurn: incompleteSummary,
      incompleteWrote: latestTurn?.directApplied,
      requestLimitReached: latestTurn?.stoppedReason === "request_limit",
      canUndoIncomplete: canRollback && latestTurn?.id === undoableTurn,
      onResumeIncomplete: resumeRemainingScreens,
      localCodex,
      isEmptyConversation,
      selectionCount,
      hasSelection,
      connection,
      statusNote,
      lastRouteInfo,
      openModelConfig,
      connect,
      quickPrompts,
      choosePrompt(chip: string) {
        setPrompt((previous) =>
          previous.trim() ? previous.trimEnd() + "\n" + chip : chip,
        );
        composerRef.current?.focus();
      },
      messages,
      messageProps,
      busy,
      liveTimeline,
      liveStatus: latestProgressText,
      thoughtSource,
      replySource,
      get liveText() {
        return replySource?.text ?? "";
      },
      get liveThoughtText() {
        return thoughtSource?.text ?? "";
      },

      elapsedSec,
      onFocusNode:
        focusNode ??
        (onFocusNodes ? (id: string) => onFocusNodes([id]) : undefined),
      preview: activeProposal
        ? {
            proposal: activeProposal,
            document,
            applying: applyingProposal || committing,
            focusNode,
            onApply: handleApplyProposal,
            onDiscard: handleDiscardProposal,
          }
        : null,
      showApplied,
      episodeSavedNote,
      canPlayPrototype,
      onOpenPrototypePreview,
      onPromote: canPromoteSelection ? onOpenPromoteModule : undefined,
      onUndo: undoableTurn
        ? canRollback
          ? rollbackLatest
          : undefined
        : onUndoLastApply
          ? () => {
              onUndoLastApply();
              setAppliedRevision(null);
            }
          : undefined,
      error,
    },
    composer: {
      switchToParallelCodex:
        localCodex && onLocalCodexChange && !activeProposal
          ? () => {
              chooseEngine("codex");
              setExplorationCount(1);
              if (!parallelPages) canvasEngine.toggleParallelPages();
              onLocalCodexChange(false);
            }
          : undefined,
      parallelPages,
      parallelPageLimit,
      updateParallelPageLimit(raw: string) {
        const n = Number(raw);
        if (n !== 2 && n !== 3 && n !== 4) return;
        setParallelPageLimit(n);
        writePreference("parallelPageLimit", raw);
      },
      canvasEngine,
      toggleParallelPages: canvasEngine.toggleParallelPages,
      requestCap,
      updateRequestCap(raw: string) {
        if (raw !== "" && !/^[1-9]\d{0,4}$|^100000$/.test(raw)) return;
        setRequestCap(raw);
        writePreference("requestCap", raw);
      },
      engineMode,
      managedCli,
      engineOpen,
      setEngineOpen,
      chooseEngine,
      detectedClis,
      cliError,
      webSearchEnabled: turnSearch.enabled,
      toggleWebSearch: turnSearch.toggle,
      searchNote: turnSearch.note,
      openModelConfig,
      localCodex,
      onLocalCodexChange,
      selectionCount,
      singleSelection: !!selection && selectionCount === 1,
      selectionLabel:
        selectionCount > 1 ? `已选 ${selectionCount} 层` : selectedNode?.name,
      locateSelection:
        selection && focusNode ? () => focusNode(selection) : undefined,
      picker,
      libraries: Object.values(document.libraries ?? {}),
      selectedLibraryId,
      chooseLibrary,
      mentions,
      attachments,
      activeSkills,
      localContextBlocked,
      hasContext: Boolean(
        mentions.length ||
        attachments.length ||
        (!localCodex && connectedProfileId && activeSkills.length),
      ),
      skills: connectedProfileId ? skills : null,
      skillError,
      pinSkill(id: string) {
        if (!skills?.some((s) => s.id === id)) return;
        setActiveSkills((prev) =>
          prev.includes(id) || prev.length >= 16 ? prev : [...prev, id],
        );
        setMentionOpen(false);
        composerRef.current?.focus();
      },
      toggleSkill(id: string) {
        setActiveSkills((previous) =>
          previous.includes(id)
            ? previous.filter((active) => active !== id)
            : [...previous, id],
        );
      },
      composerRef,
      hasSelection,
      prompt,
      busy,
      setPrompt,
      onComposerKeyDown,
      routingPreference,
      setRoutingPreference,
      explorationCount,
      effectiveExplorationCount,
      setExplorationCount,
      mentionOpen,
      setMentionOpen,
      toggleMentions() {
        setMentionOpen((v) => !v);
      },
      connection,
      supportsVision,
      onOpenSketchReconstruct,
      fileInputRef,
      handleAddImages,
      activeProfile,
      activeModelSummary,
      switchingModel,
      handleModelSwitch,
      activeModels,
      cancelChat,
      lifetimeInvalid,
      submit: () => submitComposer(),
      removeMention: (mention: ComposerMention) =>
        setMentions((prev) => prev.filter((item) => item !== mention)),
      removeAttachment: (index: number) =>
        setAttachments((prev) => prev.filter((_, i) => i !== index)),
    },
    skillsModal: skillsOpen
      ? { onClose: () => setSkillsOpen(false), onListChange: updateSkills }
      : null,
    modelConfig: onOpenConfig
      ? null
      : {
          open: localConfigOpen,
          onClose: () => setLocalConfigOpen(false),
          status: effectiveStatus,
          onStatusChange: updateStatus,
        },
  };
}
