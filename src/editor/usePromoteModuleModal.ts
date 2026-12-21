import { useEditorPort } from "./useEditorPort";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { ProjectSpace } from "../domain/project-memory";
import { BUILTIN_LIBRARY_IDS } from "../design-system/catalog";
import {
  NEW_PROJECT_LIBRARY_TARGET,
  projectDerivedLibraryId,
  promoteSelectionToLibrary,
  suggestPromotionDefaults,
  type PromoteSelectionDefaults,
  type PromoteSelectionResult,
} from "../domain/library-promotion";
import { transact } from "../domain/commands";
import type { AssetTier, ComponentLibrary } from "../domain/library-schema";
import {
  WorkspaceLibraryConflictError,
  type WorkspaceLibraryRecord,
  type WorkspaceScopeFence,
} from "../application/ports/libraries";
import {
  FileLifetimeMismatchError,
  isFileLifetimeMismatchError,
} from "../application/ports/memory";
import type { EditorController } from "./useEditor";
import { useModalDialog } from "./useModalDialog";

const reopenPromotionMessage =
  "所属项目空间或源文件状态已变更，请重新打开沉淀弹窗";

export interface PromoteModuleModalProps {
  editor: EditorController;
  fileKey?: string;
  fileLifetimeInvalid?: boolean;
  getFileLifetimeToken?: () => Promise<string | undefined> | string | undefined;
  onFileLifetimeInvalidated?(message?: string): void;
  activeProject?: ProjectSpace | null;
  preferredLibraryId?: string;
  onSuccess?(message: string): void;
  close(): void;
}

export function usePromoteModuleModal({
  editor,
  fileKey: effectiveFileKey = "forma.document.v1",
  fileLifetimeInvalid = false,
  getFileLifetimeToken = editor.getLifetimeToken,
  onFileLifetimeInvalidated,
  activeProject,
  preferredLibraryId,
  onSuccess,
  close,
}: PromoteModuleModalProps) {
  const { withFileProjectScopeLock, getFileProjectSpace, updateProjectSpace } =
    useEditorPort("memory");
  const {
    readWorkspaceScopeFence,
    listWorkspaceLibraries,
    getWorkspaceLibraryRecord,
    saveWorkspaceLibraryIfUnchanged,
    hasAppliedCatalogCommit,
    acknowledgeCatalogCommit,
  } = useEditorPort("libraries");

  // Keep the intended selection stable, including after replacing it with an instance.
  const [source] = useState(() => ({
    doc: editor.committed,
    nodeId: editor.selected[0]?.id,
    projectId: activeProject?.id,
    projectName: activeProject?.name,
    preferredLibraryId,
    lifetimeToken: editor.getCurrentLifetimeToken?.(),
    documentEpoch: editor.getCurrentDocumentEpoch?.(),
    getLifetimeToken: getFileLifetimeToken,
    getDocumentEpoch: editor.getDocumentEpoch,
  }));
  const [setup, setSetup] = useState<{
    expectedLifetimeToken?: string;
    expectedDocumentEpoch?: number;
    defaults: PromoteSelectionDefaults;
    libraries: ComponentLibrary[];
  } | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const openingFenceRef = useRef<WorkspaceScopeFence | null>(null);
  const pendingAttemptRef = useRef<{
    signature: string;
    commitId: string;
    prepared: ReturnType<typeof promoteSelectionToLibrary>;
    document: typeof source.doc;
    baseline: Pick<WorkspaceLibraryRecord, "revision" | "savedAt"> | null;
    openingFence: WorkspaceScopeFence;
  } | null>(null);
  const sessionActive = useRef(false);
  useLayoutEffect(() => {
    sessionActive.current = !fileLifetimeInvalid;
    return () => {
      sessionActive.current = false;
    };
  }, [fileLifetimeInvalid]);
  const [committed, setCommitted] = useState<PromoteSelectionResult | null>(
    null,
  );
  const [workspaceOnly, setWorkspaceOnly] = useState(false);
  const [error, setError] = useState("");
  const dismiss = () => {
    if (!submitting.current) close();
  };
  const ref = useModalDialog(true, dismiss);
  const derivedId = source.projectId
    ? projectDerivedLibraryId(source.projectId)
    : undefined;

  async function withVerifiedProjectScope<T>(
    session: Pick<
      WorkspaceScopeFence,
      "expectedLifetimeToken" | "expectedDocumentEpoch"
    >,
    task: (expectedFence: WorkspaceScopeFence) => Promise<T>,
  ) {
    return withFileProjectScopeLock(
      effectiveFileKey,
      async () => {
        const { expectedLifetimeToken, expectedDocumentEpoch } = session;
        const verifySource = () =>
          getFileProjectSpace(effectiveFileKey, {
            requireDurable: true,
            expectedLifetimeToken,
            expectedDocumentEpoch,
            requireBoundLifetime: true,
            expectedDocId: source.doc.id,
          });
        try {
          const expectedFence = await readWorkspaceScopeFence(
            effectiveFileKey,
            source.projectId ?? null,
            source.doc.id,
            expectedDocumentEpoch,
          );
          const liveProject = await verifySource();
          if (liveProject?.id !== source.projectId) {
            if (openingFenceRef.current)
              throw new FileLifetimeMismatchError(reopenPromotionMessage);
            throw new Error("所属项目空间已变更，请重新确认目标组件库后再沉淀");
          }
          return await task({
            ...expectedFence,
            expectedLifetimeToken,
            expectedDocumentEpoch,
          });
        } catch (error) {
          // The catalog uses the same error for a replaced and an unreadable
          // source. Let the durable identity check distinguish them.
          if (
            error instanceof Error &&
            error.message === "所属项目空间或源文件状态已变更，请刷新后重试"
          )
            await verifySource();
          throw error;
        }
      },
      source.projectId ? { projectId: source.projectId } : undefined,
    );
  }

  function reportError(err: unknown) {
    if (isFileLifetimeMismatchError(err)) {
      const message =
        err instanceof Error
          ? err.message
          : "当前文件已在其他窗口删除或替换，请重新打开文件";
      setError(message);
      onFileLifetimeInvalidated?.(message);
    } else setError(err instanceof Error ? err.message : String(err));
  }

  useEffect(() => {
    openingFenceRef.current = null;
    setSetup(null);
    if (fileLifetimeInvalid) return;
    let active = true;
    async function initialize() {
      if (!source.nodeId) throw new Error("请先单选要沉淀的图层");
      // Resolve any pending document save before taking the lock that save uses.
      const [expectedLifetimeToken, expectedDocumentEpoch] = await Promise.all([
        source.lifetimeToken ?? source.getLifetimeToken?.(),
        source.documentEpoch ?? source.getDocumentEpoch?.(),
      ]);
      const session = { expectedLifetimeToken, expectedDocumentEpoch };
      if (!active) return;
      const records = await withVerifiedProjectScope(session, async (fence) => {
        const records = await listWorkspaceLibraries();
        if (active) openingFenceRef.current = fence;
        return records;
      });
      const workspaceLibraries = records.map((record) => record.library);
      if (!active) return;
      const defaults = suggestPromotionDefaults(source.doc, source.nodeId, {
        projectId: source.projectId,
        projectName: source.projectName,
        preferredLibraryId: source.preferredLibraryId,
        workspaceLibraries,
      });
      const libraries = new Map(
        [...workspaceLibraries, ...Object.values(source.doc.libraries ?? {})]
          .filter((lib) => !BUILTIN_LIBRARY_IDS.has(lib.id))
          .map((lib) => [lib.id, lib]),
      );
      setTarget(defaults.suggestedLibraryId);
      setSetup({ ...session, defaults, libraries: [...libraries.values()] });
    }
    void initialize().catch((err) => {
      if (active) reportError(err);
    });
    return () => {
      active = false;
      openingFenceRef.current = null;
    };
  }, [source, fileLifetimeInvalid, effectiveFileKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !setup ||
      !source.nodeId ||
      fileLifetimeInvalid ||
      submitting.current ||
      workspaceOnly
    )
      return;
    const nodeId = source.nodeId;
    const fields = new FormData(event.currentTarget);
    const setAsProjectDefault = fields.has("setDefault");
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    setError("");
    submitting.current = true;
    setBusy(true);
    try {
      const openingFence = openingFenceRef.current;
      if (!openingFence) throw new Error("请等待组件库校验完成后再沉淀");
      const persist = async () => {
        const doc = editor.historyRef.current.present;
        if (
          doc.id !== source.doc.id ||
          doc.activePage !== source.doc.activePage
        )
          throw new Error("文件或页面已切换，请重新选择图层");
        const componentName = value("componentName");
        if (!componentName) throw new Error("请输入组件名称");
        if (target === NEW_PROJECT_LIBRARY_TARGET && !value("newLibraryName"))
          throw new Error("请输入新组件库名称");
        const tags = [
          ...new Set(
            value("tagsText")
              .split(/[,，、\s]+/u)
              .filter(Boolean),
          ),
        ];
        if (tags.length > 16 || tags.some((tag) => tag.length > 40))
          throw new Error("最多可填写 16 个检索标签，每个标签最多 40 个字符");
        const options = {
          projectId: source.projectId,
          projectName: source.projectName,
          targetLibraryId: target,
          componentName,
          newLibraryName: value("newLibraryName"),
          assetTier: value("assetTier") as AssetTier,
          category: value("category"),
          whenToUse: value("whenToUse"),
          tags,
          refreshPlaybook: fields.has("refreshPlaybook"),
          replaceSelectionWithInstance: fields.has(
            "replaceSelectionWithInstance",
          ),
        };
        const formSignature = JSON.stringify([
          target,
          componentName,
          options.newLibraryName,
          options.assetTier,
          options.category,
          options.whenToUse,
          tags,
          options.refreshPlaybook,
          options.replaceSelectionWithInstance,
          setAsProjectDefault,
        ]);
        if (pendingAttemptRef.current?.signature !== formSignature)
          pendingAttemptRef.current = null;
        const destination =
          target === NEW_PROJECT_LIBRARY_TARGET ? derivedId : target;
        let record =
          !pendingAttemptRef.current && destination
            ? await getWorkspaceLibraryRecord(destination)
            : null;
        for (let conflicts = 0; ; conflicts++) {
          if (
            !sessionActive.current ||
            editor.historyRef.current.present !== doc
          )
            throw new Error("文件已变更，请重新确认选区后重试");
          if (!pendingAttemptRef.current) {
            const prepared = promoteSelectionToLibrary(doc, nodeId, {
              ...options,
              existingWorkspaceLibrary: record?.library,
            });
            transact(doc, {
              baseRevision: doc.revision,
              operations: prepared.operations,
            });
            pendingAttemptRef.current = {
              signature: formSignature,
              commitId: "cat-" + crypto.randomUUID(),
              prepared,
              document: doc,
              baseline: record
                ? { revision: record.revision, savedAt: record.savedAt }
                : null,
              openingFence,
            };
          }
          const attempt = pendingAttemptRef.current;
          const result = attempt.prepared;
          try {
            await saveWorkspaceLibraryIfUnchanged(
              result.library,
              "packaged",
              attempt.baseline,
              {
                expectedFence: attempt.openingFence,
                commitId: attempt.commitId,
              },
            );
          } catch (err) {
            if (err instanceof WorkspaceLibraryConflictError) {
              if (!(await hasAppliedCatalogCommit(attempt.commitId))) {
                pendingAttemptRef.current = null;
                if (conflicts > 0)
                  throw new Error("其他文件正在更新此组件库，请重试");
                record = err.current;
                continue;
              }
            } else {
              // Preserve the attempt on an uncertain storage or commit failure.
              if (
                err instanceof Error &&
                (err.message === "工作区组件库已删除，请刷新后重试" ||
                  err.message ===
                    "所属项目空间或源文件状态已变更，请刷新后重试")
              )
                pendingAttemptRef.current = null;
              if (
                err instanceof Error &&
                err.message ===
                  "所属项目空间已变更，请重新确认目标组件库后再沉淀"
              )
                throw new FileLifetimeMismatchError(reopenPromotionMessage);
              throw err;
            }
          }
          // Persistence succeeded. Never append this module a second time on retry.
          pendingAttemptRef.current = null;
          void acknowledgeCatalogCommit(attempt.commitId).catch(() => {});
          setWorkspaceOnly(true);
          try {
            if (
              !sessionActive.current ||
              editor.historyRef.current.present !== attempt.document
            )
              throw new Error("当前文件已变更，请关闭弹窗并从组件库载入模块。");
            editor.apply(result.operations, attempt.document.revision);
          } catch (error) {
            throw new Error(
              `模块已保存到工作区，写入当前文件失败：${error instanceof Error ? error.message : String(error)}`,
            );
          }
          setCommitted(result);
          setWorkspaceOnly(false);
          if (result.replacedNodeId)
            editor.setSelection([result.replacedNodeId]);
          return result;
        }
      };
      const result = await withVerifiedProjectScope(
        setup,
        async (currentFence) => {
          if (!sessionActive.current) return;
          if (
            currentFence.fileEpoch !== openingFence.fileEpoch ||
            currentFence.projectEpoch !== openingFence.projectEpoch ||
            currentFence.projectId !== openingFence.projectId
          )
            throw new FileLifetimeMismatchError(reopenPromotionMessage);
          const result = committed ?? (await persist());
          if (sessionActive.current && source.projectId && setAsProjectDefault)
            await updateProjectSpace(
              source.projectId,
              { defaultLibraryId: result.library.id },
              { expectedAssignedFileKey: effectiveFileKey },
            );
          return result;
        },
      );
      if (!sessionActive.current || !result) return;
      const component = result.library.components.find(
        (item) => item.id === result.componentId,
      )!;
      onSuccess?.(
        `已将「${component.name}」沉淀至「${result.library.name}」（r${result.library.revision}）${result.playbookRefreshed ? "，AI 说明书已更新" : ""}`,
      );
      close();
    } catch (err) {
      if (isFileLifetimeMismatchError(err)) pendingAttemptRef.current = null;
      if (sessionActive.current) reportError(err);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function clearPendingAttempt() {
    pendingAttemptRef.current = null;
  }
  return {
    clearPendingAttempt,
    fileLifetimeInvalid,
    activeProject,
    source,
    setup,
    target,
    setTarget,
    busy,
    committed,
    workspaceOnly,
    error,
    dismiss,
    ref,
    derivedId,
    submit,
  };
}
