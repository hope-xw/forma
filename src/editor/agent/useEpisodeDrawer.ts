import { episodeMentionLimitNote } from "./models";
import { useEditorPort } from "../useEditorPort";
import { useEffect, useMemo, useRef, useState } from "react";
import { type DesignEpisode } from "../../domain/project-memory";
import { episodeIdentityKey } from "../../domain/episode-identity";
import {
  FileLifetimeMismatchError,
  isFileLifetimeMismatchError,
} from "../../application/ports/memory";
import {
  lifetimeMismatchMessage,
  sessionArchiveNote,
  type EpisodeDrawerProps,
} from "./useEpisodeArchive";

export function useEpisodeDrawer({
  episodes,
  activeProject,
  fileKey,
  expectedDocId,
  scopeProjectId,
  resolveSessionIdentity,
  fileLifetimeInvalid,
  onMutationError,
  onArchive,
  onReference,
  onOpenFileBrowser,
  onClose,
}: EpisodeDrawerProps) {
  const host = useEditorPort("host");
  const { updateDesignEpisode, deleteDesignEpisode } = useEditorPort("memory");

  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  async function mutationGuard(ep: DesignEpisode) {
    if (fileLifetimeInvalid)
      throw new FileLifetimeMismatchError(lifetimeMismatchMessage);
    return {
      expectedScopeId: scopeProjectId,
      sourceFileKey: fileKey,
      expectedDocId,
      expectedSnapshotKey: ep.snapshotKey,
      expectedIdentityKey: episodeIdentityKey(ep),
      ...(await resolveSessionIdentity()),
      requireBoundLifetime: host.hasDatabase(),
    };
  }

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter((ep) =>
      [
        ep.title,
        ep.summary,
        ep.prompt,
        ...ep.decisions.map((d) => d.question + " " + d.choice),
        ep.sourceFileName,
        ep.libraryName ?? "",
        ...ep.tags,
        ...ep.customModules,
        ...ep.componentsUsed.map((c) => c.componentName),
        ...ep.screens.map((s) => s.name),
      ].some((value) => value.toLowerCase().includes(q)),
    );
  }, [episodes, query]);

  async function refreshAfterError(error: unknown) {
    const message = isFileLifetimeMismatchError(error)
      ? lifetimeMismatchMessage
      : error instanceof Error
        ? error.message
        : "无法更新历史设计记录";
    setNote(message);
    try {
      await onMutationError(error);
    } catch (refreshError) {
      setNote(
        `${message}；刷新列表失败：${refreshError instanceof Error ? refreshError.message : String(refreshError)}`,
      );
    }
  }

  async function archive() {
    setSaving(true);
    try {
      const { episode: saved, durable } = await onArchive();
      setNote(
        durable ? `已归档「${saved.title}」到当前设计记忆` : sessionArchiveNote,
      );
    } catch (err) {
      await refreshAfterError(err);
    } finally {
      setSaving(false);
    }
  }

  const scopeTitle =
    activeProject === undefined
      ? "正在确认所属项目…"
      : activeProject
        ? `项目记忆 · ${activeProject.name}`
        : "当前文件记忆";
  const togglePinned = async (ep: DesignEpisode) => {
    try {
      if (
        !(await updateDesignEpisode(
          ep.id,
          { pinned: !ep.pinned },
          await mutationGuard(ep),
        ))
      )
        throw new Error("此记录已移除");
      setNote("");
    } catch (err) {
      await refreshAfterError(err);
    }
  };
  const deleteEpisode = async (ep: DesignEpisode) => {
    try {
      if (!(await deleteDesignEpisode(ep.id, await mutationGuard(ep))))
        throw new Error("此记录已移除");
      setNote(`已删除「${ep.title}」`);
      searchRef.current?.focus();
    } catch (err) {
      await refreshAfterError(err);
    }
  };
  const handleDrawerKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    ev.stopPropagation();
    if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      onClose();
    }
  };

  return {
    handleDrawerKeys,
    episodes,
    fileKey,
    fileLifetimeInvalid,
    referenceEpisode(ep: DesignEpisode) {
      setNote(
        onReference(ep) ? `已引用「${ep.title}」` : episodeMentionLimitNote,
      );
    },
    onOpenFileBrowser,
    onClose,
    query,
    setQuery,
    note,
    setNote,
    saving,
    searchRef,
    filtered,
    archive,
    scopeTitle,
    togglePinned,
    deleteEpisode,
  };
}
