import { listen } from "./events";
import { useEditorPort } from "./useEditorPort";
import {
  SessionEndedError,
  type Pair,
  type BridgeCommand,
} from "../application/ports/bridge";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { validateProposal, type Transaction } from "../domain/proposal";
import {
  buildClientConfigSnippet,
  resolveBridgeEndpoints,
  type BridgeApprovalMode,
  type BridgeClientTarget,
  type BridgeConnectedClient,
  type BridgeEndpoints,
  type BridgeInboxTask,
  type BridgeTabSummary,
} from "../application/external-bridge";
import type { DesignDocument } from "../domain/document";

export interface ExternalBridgeSnapshot {
  connected: boolean;
  key: string;
  editor: string;
  endpoints: BridgeEndpoints | null;
  approvalMode: BridgeApprovalMode;
  writeEnabled: boolean;
  connectedClients: BridgeConnectedClient[];
  tasks: BridgeInboxTask[];
  completeTask: (
    taskId: string,
    note?: string,
    documentOverride?: DesignDocument,
  ) => Promise<void>;
  rejectTask: (taskId: string, reason?: string) => Promise<void>;
  ackProposal: (
    proposalId: string,
    status: "applied" | "discarded",
  ) => Promise<void>;
}

export interface ExternalProposalMeta {
  proposalId?: string;
  source?: "mcp" | "a2a";
  taskId?: string;
  summary?: string;
  autoApply?: boolean;
}

export interface SessionProps {
  document: DesignDocument;
  selection: string | null;
  receive: (tx: Transaction, meta?: ExternalProposalMeta) => void;
  onSessionActiveChange?: (active: boolean) => void;
  tabs?: BridgeTabSummary[];
  activeTabId?: string | null;
  onBridgeSnapshotChange?: (snapshot: ExternalBridgeSnapshot) => void;
}

function canvasIdentity({
  document,
  activeTabId,
}: Pick<SessionProps, "document" | "activeTabId">) {
  return JSON.stringify([activeTabId, document.id, document.activePage]);
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

const disconnectedAction = async () => {
  throw new Error("外部 Agent 会话已断开");
};

const disconnected: ExternalBridgeSnapshot = {
  connected: false,
  key: "",
  editor: "",
  endpoints: null,
  approvalMode: "review",
  writeEnabled: true,
  connectedClients: [],
  tasks: [],
  ackProposal: disconnectedAction,
  completeTask: disconnectedAction,
  rejectTask: disconnectedAction,
};

export function useExternalAgentSession({
  document,
  selection,
  receive,
  onSessionActiveChange,
  tabs,
  activeTabId,
  onBridgeSnapshotChange,
}: SessionProps) {
  const bridge = useEditorPort("bridge");
  const [pair, setPair] = useState<Pair | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [invalidProposal, setInvalidProposal] =
    useState<ExternalProposalMeta | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [approvalMode, setApprovalMode] =
    useState<BridgeApprovalMode>("review");
  const [writeEnabled, setWriteEnabled] = useState(true);
  const [connectedClients, setClients] = useState<BridgeConnectedClient[]>([]);
  const [tasks, setTasks] = useState<BridgeInboxTask[]>([]);

  const current = {
    document,
    selection,
    tabs: tabs ?? [],
    activeTabId:
      activeTabId === undefined
        ? (tabs?.find((tab) => tab.active)?.id ?? null)
        : activeTabId,
    approvalMode,
    writeEnabled,
  };
  const workspace = useRef(current);
  workspace.current = current;
  const callbacks = useRef({
    receive,
    onSessionActiveChange,
    onBridgeSnapshotChange,
  });
  callbacks.current = {
    receive,
    onSessionActiveChange,
    onBridgeSnapshotChange,
  };
  const mounted = useRef(false);
  const livePair = useRef<Pair | null>(null);
  const deliveredProposalIdRef = useRef(new Set<string>());
  const refresh = useRef<(() => void) | null>(null);
  const endpoints = useMemo(
    () =>
      pair &&
      resolveBridgeEndpoints({
        ...pair,
        currentOrigin: bridge.origin(),
      }),
    [pair],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      callbacks.current.onSessionActiveChange?.(false);
      callbacks.current.onBridgeSnapshotChange?.(disconnected);
    };
  }, []);

  useEffect(() => {
    callbacks.current.onSessionActiveChange?.(Boolean(pair));
  }, [pair, bridge]);

  useEffect(() => {
    if (!pair) return;
    const controller = new AbortController();
    let polling = false;
    let queued = false;
    let legacyServer = false;
    let serverCanvas = pair.initialCanvas;
    let lastDocument: DesignDocument | undefined;
    let pending: { id: string; canvas: string } | undefined;
    const active = () =>
      !controller.signal.aborted && livePair.current === pair;
    async function sync(session: Pair) {
      if (!active()) return;
      if (polling) {
        queued = true;
        return;
      }
      polling = true;
      const sent = workspace.current;
      try {
        const result = await bridge.sync(
          session,
          {
            ...sent,
            document:
              sent.document === lastDocument ? undefined : sent.document,
          },
          legacyServer,
          controller.signal,
        );
        if (!active()) return;
        if (result.legacy && !legacyServer) {
          legacyServer = true;
          setLegacy(true);
        }
        const data = result.data;
        // A proposal already queued when PUT switches canvases belongs to the
        // previous server snapshot. Node IDs and revisions may match in copies.
        if (data.proposal && pending?.id !== data.proposal.id)
          pending = { id: data.proposal.id, canvas: serverCanvas };
        if (!legacyServer) {
          serverCanvas = canvasIdentity(sent);
          lastDocument = sent.document;
        }
        if (data.connectedClients) {
          const clients = data.connectedClients;
          setClients((prev) =>
            JSON.stringify(prev) === JSON.stringify(clients) ? prev : clients,
          );
        }
        if (data.tasks) {
          const inbox = data.tasks;
          setTasks((prev) =>
            JSON.stringify(prev) === JSON.stringify(inbox) ? prev : inbox,
          );
        }
        const latest = workspace.current;
        if (sent.approvalMode === latest.approvalMode && data.approvalMode)
          setApprovalMode(data.approvalMode);
        if (
          sent.writeEnabled === latest.writeEnabled &&
          data.writeEnabled !== undefined
        )
          setWriteEnabled(data.writeEnabled);
        const proposal = data.proposal;
        if (
          proposal &&
          latest.writeEnabled &&
          data.writeEnabled !== false &&
          pending?.canvas === canvasIdentity(latest) &&
          !deliveredProposalIdRef.current.has(proposal.id)
        ) {
          let tx: Transaction;
          try {
            tx = validateProposal(
              {
                document: latest.document,
                selection: latest.selection,
                prompt: "",
              },
              proposal.transaction,
            );
          } catch (err) {
            if (!legacyServer)
              setInvalidProposal({
                proposalId: proposal.id,
                taskId: proposal.taskId,
              });
            throw err;
          }
          deliveredProposalIdRef.current.add(proposal.id);
          try {
            await callbacks.current.receive(tx, {
              proposalId: proposal.id,
              taskId: proposal.taskId,
              source: proposal.source,
              summary: proposal.summary,
              autoApply: Boolean(proposal.autoApply),
            });
          } catch (err) {
            if (active()) setError(message(err));
          }
        }
        if (active()) {
          setInvalidProposal(null);
          setSyncError("");
        }
      } catch (err) {
        if (!active()) return;
        if (err instanceof SessionEndedError) {
          livePair.current = null;
          setPair(null);
          setError(err.message);
        } else setSyncError(message(err));
      } finally {
        polling = false;
        if (queued && active()) {
          queued = false;
          void sync(session);
        }
      }
    }
    const poll = () => void sync(pair);
    refresh.current = poll;
    poll();
    const interval = setInterval(poll, 1000);
    const leave = () => {
      if (livePair.current !== pair) return;
      livePair.current = null;
      void bridge.close(pair).catch(() => {});
    };
    const pagehide = (event: PageTransitionEvent) => {
      leave();
      if (event.persisted) setPair(null);
    };
    const stopPageHide = listen(window, "pagehide", pagehide);
    return () => {
      controller.abort();
      clearInterval(interval);
      refresh.current = null;
      stopPageHide();
      leave();
    };
  }, [pair, bridge]);

  // Parents can recreate the tab array when a new inbox snapshot arrives.
  const tabVersion = JSON.stringify(tabs);
  useEffect(() => {
    if (!livePair.current) return;
    const timer = setTimeout(() => refresh.current?.(), 250);
    return () => clearTimeout(timer);
  }, [
    document,
    selection,
    tabVersion,
    activeTabId,
    approvalMode,
    writeEnabled,
  ]);

  const actions = useMemo(() => {
    async function send(command: BridgeCommand) {
      if (!mounted.current || !pair || livePair.current !== pair)
        throw new Error("外部 Agent 会话已断开");
      await bridge.send(pair, command);
      if (livePair.current === pair) refresh.current?.();
    }
    return {
      ackProposal: (proposalId: string, status: "applied" | "discarded") =>
        send({ kind: "ack", proposalId, status }),
      completeTask: (
        taskId: string,
        note?: string,
        documentOverride?: DesignDocument,
      ) =>
        send({
          kind: "complete",
          taskId,
          note,
          document: documentOverride ?? workspace.current.document,
        }),
      rejectTask: (taskId: string, reason?: string) =>
        send({ kind: "reject", taskId, reason }),
    };
  }, [bridge, pair]);
  useEffect(() => {
    callbacks.current.onBridgeSnapshotChange?.(
      pair
        ? {
            connected: true,
            key: pair.key,
            editor: pair.editor,
            endpoints,
            approvalMode,
            writeEnabled,
            connectedClients,
            tasks,
            ...actions,
          }
        : disconnected,
    );
  }, [
    pair,
    endpoints,
    approvalMode,
    writeEnabled,
    connectedClients,
    tasks,
    actions,
  ]);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const initial = workspace.current;
      const session: Pair = {
        ...(await bridge.connect(initial)),
        initialCanvas: canvasIdentity(initial),
      };
      if (!mounted.current) {
        await bridge.close(session);
        return;
      }
      deliveredProposalIdRef.current.clear();
      setInvalidProposal(null);
      setLegacy(false);
      setSyncError("");
      setClients([]);
      setTasks([]);
      setApprovalMode(session.approvalMode ?? "review");
      setWriteEnabled(session.writeEnabled ?? true);
      livePair.current = session;
      setPair(session);
    } catch (err) {
      if (mounted.current) setError(message(err));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function disconnect(session: Pair) {
    setBusy(true);
    try {
      await bridge.close(session);
      if (livePair.current === session) {
        livePair.current = null;
        setPair(null);
        setError("");
      }
    } catch (err) {
      if (mounted.current) setError(message(err));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  const policyGroup = useId();
  const rejectInvalidProposal = async () => {
    if (!invalidProposal) return;
    try {
      if (invalidProposal.taskId)
        await actions.rejectTask(
          invalidProposal.taskId,
          "提案与当前画布不兼容",
        );
      else if (invalidProposal.proposalId)
        await actions.ackProposal(invalidProposal.proposalId, "discarded");
    } catch (err) {
      setError(message(err));
    }
  };
  return {
    pair,
    busy,
    error,
    rejectInvalidProposal,
    syncError,
    invalidProposal,
    legacy,
    approvalMode,
    setApprovalMode,
    writeEnabled,
    setWriteEnabled,
    connectedClients,
    endpoints,
    connect,
    disconnect,
    policyGroup,
  };
}

export type ClientConfigurationProps = {
  endpoints: BridgeEndpoints;
  pair: Pair;
  legacy: boolean;
};
export function useClientConfiguration({
  endpoints,
  pair,
  legacy,
}: ClientConfigurationProps) {
  const host = useEditorPort("host");

  const [target, setTarget] = useState<BridgeClientTarget>("claude-code");
  const [feedback, setFeedback] = useState("");
  const id = useId();
  const snippet = buildClientConfigSnippet(target, endpoints, pair.key);
  async function copy(value: string, success: string) {
    try {
      await host.writeClipboard(value);
      setFeedback(success);
    } catch {
      setFeedback("请选择文本，使用系统复制快捷键。");
    }
  }
  function handleClientKey(
    index: number,
    ev: React.KeyboardEvent<HTMLButtonElement>,
  ) {
    const next = {
      ArrowLeft: (index + clientOrder.length - 1) % clientOrder.length,
      ArrowRight: (index + 1) % clientOrder.length,
      Home: 0,
      End: clientOrder.length - 1,
    }[ev.key];
    if (next === undefined) return;
    ev.preventDefault();
    setTarget(clientOrder[next]);
    setFeedback("");
    ev.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
  }
  return {
    selectClient(client: typeof target) {
      setTarget(client);
      setFeedback("");
    },

    handleClientKey,
    pair,
    legacy,
    target,
    setTarget,
    feedback,
    setFeedback,
    id,
    snippet,
    copy,
  };
}

export const clientOrder: BridgeClientTarget[] = [
  "claude-code",
  "cursor",
  "codex",
  "a2a",
];
