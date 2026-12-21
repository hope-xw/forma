import { listen } from "./events";
import { useEditorPort } from "./useEditorPort";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { commitEditorOperations } from "../application/geometry-preview";
import {
  applyAgentTurnStep as applyTurnStep,
  beginAgentTurn as beginTurn,
  finishAgentTurn as finishTurn,
  rollbackAgentTurn as rollbackTurn,
  type AgentTurnCheckpoint,
} from "../application/agent-turn-history";
import { commit, travel, type History } from "../application/history";
import type { Operation } from "../domain/commands";
import { parseDocument, type DesignDocument } from "../domain/document";
import { createStarter } from "../domain/seed";
import { openPage } from "../domain/pages";
import { FileLifetimeMismatchError } from "../application/ports/memory";
import type { DocumentRepository } from "../application/ports/files";

export interface EditorFileOptions {
  active?: boolean;
  devMode?: boolean;
  externalFile?: File;
  repository?: DocumentRepository;
  fileKey?: string;
  initialSaved?: boolean;
  initialSelection?: string[];
  initialDocument?: DesignDocument;
  loadError?: string;
}
export function useDocument({
  devMode = false,
  repository: suppliedRepository,
  initialDocument,
  initialSaved = true,
  loadError = "",
}: EditorFileOptions = {}) {
  const { download } = useEditorPort("files");

  const { repository: makeRepository } = useEditorPort("files");
  const repository = useMemo(
    () => suppliedRepository ?? makeRepository(),
    [suppliedRepository, makeRepository],
  );
  const [initial] = useState(() => ({
    document: initialDocument ?? createStarter(),
    error: loadError,
  }));
  const [history, setHistory] = useState<History>({
    present: initial.document,
    past: [],
    future: [],
  });
  // A callback obtained before entering inspection must not write even after leaving it.
  const mode = useMemo(() => ({ devMode }), [devMode]);
  const liveMode = useRef(mode);
  const replacingFile = useRef(false);
  useLayoutEffect(() => {
    liveMode.current = mode;
  }, [mode]);
  const canDesign = useCallback(
    () => !mode.devMode && liveMode.current === mode && !replacingFile.current,
    [mode],
  );
  const [inspectionPage, setInspectionPage] = useState<string>();
  useLayoutEffect(() => {
    if (!devMode) setInspectionPage(undefined);
  }, [devMode]);
  // Navigating for inspection is transient. Do not dirty the file or change undo/redo.
  const displayed = useMemo(
    () =>
      devMode && inspectionPage
        ? openPage(history.present, inspectionPage)
        : history.present,
    [devMode, inspectionPage, history.present],
  );
  const historyRef = useRef(history);
  const activeAgentTurnRef = useRef<AgentTurnCheckpoint | null>(null);
  // A bridge callback from a page that has since been closed must not edit a
  // newer turn, even if the designer navigated back to the same page ID.
  const agentPageEpochRef = useRef(0);
  const agentPageEpoch = agentPageEpochRef.current;
  useEffect(
    () => () => {
      activeAgentTurnRef.current = null;
    },
    [],
  );
  const [documentSession, setDocumentSession] = useState(1);
  const documentSessionRef = useRef(documentSession);
  const branchIdsRef = useRef(new WeakMap<DesignDocument, number>());
  if (!branchIdsRef.current.has(initial.document))
    branchIdsRef.current.set(initial.document, 0);
  const nextBranchIdRef = useRef(1);
  const lastSavedBranchRef = useRef(0);
  const branchOf = useCallback(
    (doc: DesignDocument) => branchIdsRef.current.get(doc) ?? 0,
    [],
  );
  const [error, setError] = useState(initial.error);
  const [savedDocument, setSavedDocument] = useState<DesignDocument | null>(
    initialSaved ? (initialDocument ?? null) : null,
  );
  const savedDocumentRef = useRef<DesignDocument | null>(savedDocument);
  const [protectCache, setProtectCache] = useState(!!initial.error);
  const protectCacheRef = useRef(protectCache);
  const recoveryInProgress = useRef(false);
  const recoveryPromiseRef = useRef<Promise<DesignDocument | null> | null>(
    null,
  );
  const [preview, publishPreview] = useState<DesignDocument | null>(null);
  const previewRef = useRef<DesignDocument | null>(null);
  const isExternalPreviewRef = useRef(false);
  const [hasExternalPreview, setHasExternalPreview] = useState(false);
  const publish = useCallback(
    (next: DesignDocument | null, external: boolean) => {
      previewRef.current = next;
      isExternalPreviewRef.current = external && next !== null;
      setHasExternalPreview(isExternalPreviewRef.current);
      publishPreview(next);
    },
    [],
  );
  const setPreview = useCallback<typeof publishPreview>(
    (update) => {
      const current = previewRef.current;
      const next = typeof update === "function" ? update(current) : update;
      if (typeof update === "function" && next === current) return;
      if (next && !canDesign()) return;
      publish(next, true);
    },
    [publish, canDesign],
  );
  const setLocalPreview = useCallback(
    (owned: DesignDocument | null, next: DesignDocument | null) => {
      if (
        (next && !canDesign()) ||
        isExternalPreviewRef.current ||
        previewRef.current !== owned
      )
        return false;
      publish(next, false);
      return true;
    },
    [publish, canDesign],
  );
  const pending = useRef<{
    doc: DesignDocument;
    promise: Promise<void>;
  } | null>(null);
  // Autosaves queued behind an import share its marker until one write succeeds.
  const pendingReplacementDocRef = useRef<{ document: DesignDocument | null }>({
    document: null,
  });
  const saveLatest = useCallback(
    (doc: DesignDocument) => {
      if (pending.current?.doc === doc) return pending.current.promise;
      const replacement = pendingReplacementDocRef.current;
      const write = async () => {
        // A failed import save leaves the replacement flag on its next autosave.
        if (replacement.document) {
          await repository.save(doc, { replacedDocument: true });
          replacement.document = null;
        } else await repository.save(doc);
        lastSavedBranchRef.current = branchOf(doc);
        savedDocumentRef.current = doc;
        setSavedDocument(doc);
      };
      const previous = pending.current?.promise;
      const recovery = recoveryPromiseRef.current;
      const queued =
        previous || recovery
          ? Promise.allSettled([previous, recovery]).then(write)
          : write();
      const promise = queued.catch((error) => {
        if (pending.current?.promise === promise) pending.current = null;
        throw error;
      });
      pending.current = { doc, promise };
      return promise;
    },
    [repository, branchOf],
  );
  const hasUncommittedReplacementBoundary = useCallback(
    () =>
      branchOf(historyRef.current.present) !== lastSavedBranchRef.current ||
      pendingReplacementDocRef.current.document !== null,
    [branchOf],
  );
  const getLifetimeToken = useCallback(async () => {
    const active = pending.current;
    if (active) {
      try {
        await active.promise;
      } catch {
        /* Keep the session's last valid token if the save failed. */
      }
    }
    return repository.getLifetimeToken?.();
  }, [repository]);
  const getDocumentEpoch = useCallback(async () => {
    const active = pending.current;
    if (active) {
      try {
        await active.promise;
      } catch {
        /* A failed ordinary edit can still use its branch's saved epoch. */
      }
    }
    if (hasUncommittedReplacementBoundary())
      throw new FileLifetimeMismatchError(
        "当前文件已在其他标签页更新，请重新打开文件",
      );
    return repository.getDocumentEpoch?.();
  }, [repository, hasUncommittedReplacementBoundary]);
  const released = useRef<DesignDocument | null>(null);
  const hasUnsavedChanges = useCallback(() => {
    if (protectCacheRef.current)
      return historyRef.current.present !== initial.document;
    return (
      historyRef.current.present !== savedDocumentRef.current ||
      (!!pending.current && pending.current.doc !== historyRef.current.present)
    );
  }, [initial.document]);
  const saved = !protectCache && savedDocument === history.present;
  useEffect(() => {
    if (protectCache || saved) return;
    let active = true;
    const doc = history.present;
    const delay =
      doc.nodes.length > 2000 ? 300 : doc.nodes.length > 500 ? 100 : 0;
    const run = () => {
      if (!active || historyRef.current.present !== doc) return;
      saveLatest(doc).catch((err) => {
        if (active && historyRef.current.present === doc)
          setError(
            err instanceof Error ? err.message : "保存失败，请下载当前设计",
          );
      });
    };
    const timer = delay ? window.setTimeout(run, delay) : undefined;
    if (!delay) run();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [history.present, protectCache, saved, saveLatest]);
  useEffect(() => {
    return () => {
      if (
        !protectCacheRef.current &&
        released.current !== historyRef.current.present &&
        historyRef.current.present !== savedDocumentRef.current
      ) {
        void saveLatest(historyRef.current.present).catch(() => {});
      }
    };
  }, [saveLatest]);
  const flushSave = useCallback(async () => {
    if (protectCacheRef.current) return;
    if (hasUnsavedChanges()) {
      await saveLatest(historyRef.current.present);
    } else if (pending.current) {
      await pending.current.promise;
    }
  }, [saveLatest, hasUnsavedChanges]);
  useEffect(() => {
    if (saved || protectCache) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    return listen(window, "beforeunload", guard);
  }, [saved, protectCache]);
  // Update the ref synchronously: rapid keyboard/pointer events must never commit against stale React state.
  const replaceHistory = useCallback(
    (next: History, replacedDocument = false) => {
      if (
        replacedDocument ||
        next.present.activePage !== historyRef.current.present.activePage
      ) {
        activeAgentTurnRef.current = null;
        agentPageEpochRef.current++;
      }
      if (replacedDocument) setDocumentSession(++documentSessionRef.current);
      historyRef.current = next;
      setHistory(next);
      publish(null, false);
    },
    [publish],
  );
  // Close the turn before recording a separate edit or crossing a page boundary.
  const takeFinishedHistory = useCallback(() => {
    const turn = activeAgentTurnRef.current;
    activeAgentTurnRef.current = null;
    return turn ? finishTurn(historyRef.current, turn) : historyRef.current;
  }, []);
  const beginAgentTurn = useCallback(
    (turnId: string) => {
      if (
        !canDesign() ||
        isExternalPreviewRef.current ||
        agentPageEpoch !== agentPageEpochRef.current
      )
        return false;
      if (activeAgentTurnRef.current?.turnId === turnId) return true;
      if (activeAgentTurnRef.current) replaceHistory(takeFinishedHistory());
      activeAgentTurnRef.current = beginTurn(historyRef.current, turnId);
      return true;
    },
    [agentPageEpoch, canDesign, replaceHistory, takeFinishedHistory],
  );
  const applyAgentTurnStep = useCallback(
    (operations: Operation[]): DesignDocument | null => {
      const turn = activeAgentTurnRef.current;
      const current = historyRef.current;
      if (!canDesign()) return null;
      if (!turn || !operations.length) return current.present;
      if (
        isExternalPreviewRef.current ||
        agentPageEpoch !== agentPageEpochRef.current
      )
        return null;
      const step = applyTurnStep(current, turn, operations);
      branchIdsRef.current.set(step.document, branchOf(current.present));
      activeAgentTurnRef.current = step.checkpoint;
      replaceHistory(step.history);
      return step.document;
    },
    [agentPageEpoch, canDesign, branchOf, replaceHistory],
  );
  const finishAgentTurn = useCallback(() => {
    if (
      canDesign() &&
      activeAgentTurnRef.current &&
      agentPageEpoch === agentPageEpochRef.current
    ) {
      historyRef.current = takeFinishedHistory();
      setHistory(historyRef.current);
    }
    return historyRef.current.present;
  }, [agentPageEpoch, canDesign, takeFinishedHistory]);
  const rollbackAgentTurn = useCallback((): DesignDocument | null => {
    const turn = activeAgentTurnRef.current;
    if (!canDesign() || !turn || agentPageEpoch !== agentPageEpochRef.current)
      return null;
    const restored = rollbackTurn(historyRef.current, turn);
    activeAgentTurnRef.current = null;
    branchIdsRef.current.set(restored.present, branchOf(turn.baseDoc));
    replaceHistory(restored);
    return restored.present;
  }, [agentPageEpoch, canDesign, branchOf, replaceHistory]);
  const apply = useCallback(
    (
      operations: Operation[],
      baseRevision?: number,
      options?: {
        allowOverExternalPreview?: boolean;
        developerMetadata?: boolean;
        validateResult?: (
          before: DesignDocument,
          after: DesignDocument,
        ) => void;
      },
    ): false | void => {
      if (
        mode !== liveMode.current ||
        replacingFile.current ||
        !operations.length ||
        documentSession !== documentSessionRef.current ||
        (isExternalPreviewRef.current && !options?.allowOverExternalPreview)
      )
        return false;
      const current = historyRef.current;
      if (
        mode.devMode &&
        (!options?.developerMetadata ||
          !operations.every(
            (op) =>
              op.type === "update" &&
              !op.style &&
              Object.keys(op.patch).length > 0 &&
              Object.keys(op.patch).every(
                (key) => key === "devStatus" || key === "annotations",
              ),
          ))
      ) {
        setError("开发检查中仅可更新交付状态和标注。按 ⇧D 返回设计。");
        return false;
      }
      const target =
        mode.devMode && inspectionPage
          ? openPage(current.present, inspectionPage)
          : current.present;
      const next = commitEditorOperations(
        target,
        operations,
        baseRevision ?? current.present.revision,
      );
      options?.validateResult?.(target, next);
      branchIdsRef.current.set(next, branchOf(current.present));
      replaceHistory(commit(takeFinishedHistory(), next));
      setError("");
    },
    [
      mode,
      inspectionPage,
      branchOf,
      documentSession,
      replaceHistory,
      takeFinishedHistory,
    ],
  );
  const attempt = useCallback((work: () => void) => {
    try {
      work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  const saveReplacement = useCallback(
    (doc: DesignDocument) => {
      pendingReplacementDocRef.current = { document: doc };
      void saveLatest(doc).catch((err) => {
        if (historyRef.current.present === doc)
          setError(err instanceof Error ? err.message : String(err));
      });
    },
    [saveLatest],
  );
  const travelHistory = useCallback(
    (direction: "undo" | "redo") => {
      const current = historyRef.current;
      if (!canDesign() || isExternalPreviewRef.current) return;
      if (direction === "undo" && activeAgentTurnRef.current) {
        rollbackAgentTurn();
        return;
      }
      const traveled = travel(current, direction);
      if (traveled.present === current.present) return;
      activeAgentTurnRef.current = null;
      // travel clones the history target to give it a new revision.
      const target = (direction === "undo" ? current.past : current.future).at(
        -1,
      )!;
      const branch = branchOf(target);
      const replacedDocument = branch !== branchOf(current.present);
      branchIdsRef.current.set(traveled.present, branch);
      replaceHistory(traveled, replacedDocument);
      if (replacedDocument && !protectCache) saveReplacement(traveled.present);
    },
    [
      canDesign,
      branchOf,
      protectCache,
      replaceHistory,
      rollbackAgentTurn,
      saveReplacement,
    ],
  );
  const undo = useCallback(() => travelHistory("undo"), [travelHistory]);
  const redo = useCallback(() => travelHistory("redo"), [travelHistory]);
  const importDocument = useCallback(
    (input: unknown, options?: { replacedDocument?: boolean }) => {
      if (!canDesign() || isExternalPreviewRef.current) return;
      const document = parseDocument(input);
      const current = historyRef.current;
      const next = { ...document, revision: current.present.revision + 1 };
      const replacedDocument =
        options?.replacedDocument || next.id !== current.present.id;
      branchIdsRef.current.set(
        next,
        replacedDocument
          ? nextBranchIdRef.current++
          : branchOf(current.present),
      );
      if (replacedDocument && protectCacheRef.current) {
        protectCacheRef.current = false;
        setProtectCache(false);
        replaceHistory({ present: next, past: [], future: [] }, true);
      } else {
        replaceHistory(commit(takeFinishedHistory(), next), replacedDocument);
      }
      setError("");
      if (replacedDocument) {
        // Queue every explicit replacement, even if React batches another edit
        // or a second import before the autosave effect runs.
        saveReplacement(next);
      }
    },
    [canDesign, branchOf, replaceHistory, saveReplacement, takeFinishedHistory],
  );
  // A file replacement publishes history only after BOTH documents commit.
  // Until then, all edit sources (including async tool replies) see the old file.
  const replaceFromFile = useCallback(
    async (
      incoming: DesignDocument,
      original: DesignDocument,
      backup: DesignDocument,
      stillCurrent: () => boolean,
    ) => {
      const current = historyRef.current;
      if (!canDesign() || current.present !== original || !stillCurrent())
        throw new Error("当前稿已变更，请重新选择文件。");
      if (
        protectCacheRef.current ||
        recoveryInProgress.current ||
        previewRef.current ||
        activeAgentTurnRef.current
      )
        throw new Error("请先完成恢复、预览或生成，再替换当前设计。");
      if (savedDocumentRef.current !== original)
        throw new Error("当前稿尚未保存。请先保存或另存副本，再替换。");
      const next = { ...incoming, revision: original.revision + 1 };
      replacingFile.current = true;
      try {
        const promise = repository.save(next, {
          replacedDocument: true,
          backup: {
            document: backup,
            stillCurrent: () =>
              current === historyRef.current &&
              mode === liveMode.current &&
              stillCurrent(),
          },
        });
        pending.current = { doc: next, promise };
        await promise;
        const branch = nextBranchIdRef.current++;
        branchIdsRef.current.set(next, branch);
        lastSavedBranchRef.current = branch;
        savedDocumentRef.current = next;
        setSavedDocument(next);
        replaceHistory(commit(current, next), true);
        setError("");
      } finally {
        if (pending.current?.doc === next) pending.current = null;
        replacingFile.current = false;
      }
    },
    [canDesign, mode, repository, replaceHistory],
  );
  return {
    devMode,
    hasActiveAgentTurn: () => !!activeAgentTurnRef.current,
    doc: preview ?? displayed,
    documentSession,
    committed: displayed,
    historyRef,
    getLifetimeToken,
    getDocumentEpoch,
    getCurrentDocumentEpoch: () =>
      hasUncommittedReplacementBoundary()
        ? undefined
        : repository.getDocumentEpoch?.(),
    getCurrentLifetimeToken: () => repository.getLifetimeToken?.(),
    protectCache,
    preview,
    previewRef,
    isExternalPreviewRef,
    hasExternalPreview,
    setLocalPreview,
    setPreview,
    apply,
    beginAgentTurn,
    applyAgentTurnStep,
    finishAgentTurn,
    rollbackAgentTurn,
    attempt,
    undo,
    redo,
    importDocument,
    replaceFromFile,
    isReplacingFile: () => replacingFile.current,
    async recoverPrevious() {
      if (!canDesign() || recoveryInProgress.current) return;
      let recoverySession = documentSessionRef.current;
      recoveryInProgress.current = true;
      try {
        // Only the read owns this barrier. Its continuation may itself enqueue a save.
        const read = () => repository.recovery();
        const previousWrite = pending.current?.promise;
        const reading = previousWrite ? previousWrite.then(read, read) : read();
        recoveryPromiseRef.current = reading;
        const previous = await reading;
        if (
          !canDesign() ||
          documentSessionRef.current !== recoverySession ||
          isExternalPreviewRef.current
        )
          return;
        if (!previous) throw new Error("本机没有更早的保存版本");
        if (protectCacheRef.current) {
          // The failed-load placeholder does not belong in the restored history.
          branchIdsRef.current.set(previous, nextBranchIdRef.current++);
          replaceHistory({ present: previous, past: [], future: [] }, true);
          recoverySession = documentSessionRef.current;
          pendingReplacementDocRef.current = { document: previous };
          await saveLatest(previous);
          if (documentSessionRef.current !== recoverySession) return;
          protectCacheRef.current = false;
          setProtectCache(false);
          setError("");
        } else {
          importDocument(previous, { replacedDocument: true });
        }
      } catch (err) {
        if (documentSessionRef.current === recoverySession)
          setError(err instanceof Error ? err.message : String(err));
      } finally {
        recoveryInProgress.current = false;
        recoveryPromiseRef.current = null;
        const latest = historyRef.current.present;
        if (!protectCacheRef.current && savedDocumentRef.current !== latest) {
          try {
            await saveLatest(latest);
          } catch (err) {
            if (historyRef.current.present === latest)
              setError(err instanceof Error ? err.message : String(err));
          }
        }
      }
    },
    async downloadBackup() {
      try {
        const backup = await repository.backup();
        if (!backup) throw new Error("本机还没有存储备份");
        download(
          "forma-storage-backup.json",
          typeof backup === "string" || backup instanceof Blob
            ? backup
            : JSON.stringify(backup),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    switchPage(id: string) {
      if (mode !== liveMode.current || replacingFile.current) return;
      if (mode.devMode) {
        if (historyRef.current.present.pages?.some((page) => page.id === id))
          setInspectionPage(id);
        return;
      }
      const current = historyRef.current;
      // Navigation leaves the preview behind and carries only committed layers.
      const page = openPage(current.present, id);
      if (page !== current.present) {
        const next = { ...page, revision: current.present.revision + 1 };
        branchIdsRef.current.set(next, branchOf(current.present));
        replaceHistory({ ...takeFinishedHistory(), present: next });
      }
    },
    error,
    setError,
    saved,
    flushSave,
    hasUnsavedChanges,
    releaseDraft: (doc: DesignDocument) => {
      released.current = doc;
    },
    canUndo:
      !devMode &&
      (history.past.length > 0 || !!activeAgentTurnRef.current?.stepCount),
    canRedo: !devMode && history.future.length > 0,
  };
}
export type DocumentController = ReturnType<typeof useDocument>;
