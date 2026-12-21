import {
  isProjectMemoryUnavailableError,
  type EpisodeSaveReceipt,
  type MemoryPort,
} from "../../application/ports/memory";
import type { HostPort } from "../../application/ports/host";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { DesignDocument } from "../../domain/document";
import { buildEpisodeFromAppliedProposal } from "../../compiler/episode-archive";
import {
  resolveProjectMemoryScope,
  type DesignEpisode,
  type ProjectSpace,
} from "../../domain/project-memory";
import { episodeIdentityKey } from "../../domain/episode-identity";

import type { PendingAgentProposal } from "./models";
import type { SessionIdentity } from "./agent-copy";

export const lifetimeMismatchMessage =
  "当前文件已在其他窗口删除或替换，请重新打开文件";
export const sessionArchiveNote =
  "本地持久存储暂不可用，本次记录仅暂存于当前会话";
export const projectMemoryUnavailableNotice =
  "本地设计记忆存储暂不可用，请在存储恢复后刷新。";

export function projectMemoryReadErrorMessage(error: unknown): string {
  if (
    isProjectMemoryUnavailableError(error) ||
    (error instanceof DOMException && error.name === "SecurityError")
  )
    return projectMemoryUnavailableNotice;
  return `读取设计记忆失败：${error instanceof Error ? error.message : String(error)}`;
}

export async function archiveAppliedProposal(
  memory: Pick<MemoryPort, "saveDesignEpisodeWithReceipt">,
  proposal: PendingAgentProposal,
  beforeDoc: DesignDocument,
  afterDoc: DesignDocument,
  fileKey: string,
  sourceLifetimeToken?: string,
  sourceDocumentEpoch?: number,
  onReceipt?: (receipt: EpisodeSaveReceipt, lifetimeToken?: string) => void,
): Promise<string> {
  if (proposal.source !== "chat") return "";
  const meta = proposal.episodeMeta;
  try {
    const episode = buildEpisodeFromAppliedProposal({
      beforeDoc,
      afterDoc,
      createdRootIds: proposal.createdRootIds,
      prompt: meta?.prompt || proposal.summary || "Forma AI 设计生成",
      summary: proposal.summary,
      mode: meta?.mode,
      scopeProjectId: proposal.scopeProjectId,
      sourceFileKey: fileKey,
      sourceLifetimeToken,
      sourceDocumentEpoch,
      libraryId: meta?.targetLibraryId,
      decisions: meta?.decisions,
      customModules: meta?.customModules,
      screenRoles: meta?.screenRoles,
    });
    const receipt = await memory.saveDesignEpisodeWithReceipt(episode);
    onReceipt?.(receipt, sourceLifetimeToken);
    return receipt.durable
      ? "已应用并存入设计记忆"
      : `已应用，${sessionArchiveNote}`;
  } catch (error) {
    return `已应用，记录保存失败：${error instanceof Error ? error.message : String(error)}`;
  }
}

const emptyEpisodes: DesignEpisode[] = [];

// App owns this list across page changes. A standalone panel owns its own list.
export function useEpisodeArchive(
  fileKey: string,
  documentId: string,
  scopeId: string,
  lifetimeInvalid: boolean,
  onVerifiedRead?: () => void,
  documentEpoch?: number,
) {
  const [fetchedEpisodes, setFetchedEpisodes] = useState(emptyEpisodes);
  const [sessionArchivedEpisodes, setSessionArchivedEpisodes] = useState<
    {
      episode: DesignEpisode;
      fileKey: string;
      scopeId: string;
      sequence: number;
    }[]
  >([]);
  const session = useMemo(
    () => ({ active: false, reads: 0, lastAppliedRead: 0, receipts: 0 }),
    [fileKey, documentId, scopeId, lifetimeInvalid, documentEpoch],
  );
  useLayoutEffect(() => {
    session.active = !lifetimeInvalid;
    setSessionArchivedEpisodes([]);
    return () => {
      session.active = false;
    };
  }, [session, lifetimeInvalid]);
  useLayoutEffect(() => {
    setFetchedEpisodes(emptyEpisodes);
  }, [fileKey, documentId, lifetimeInvalid, documentEpoch]);

  const recordReceipt = useCallback(
    (receipt: EpisodeSaveReceipt, lifetimeToken?: string) => {
      const { episode } = receipt;
      if (
        receipt.durable ||
        !session.active ||
        episode.sourceFileKey !== fileKey ||
        episode.sourceDocId !== documentId ||
        episode.scopeProjectId !== scopeId ||
        episode.sourceLifetimeToken !== lifetimeToken
      )
        return;
      const row = {
        episode,
        fileKey,
        scopeId,
        sequence: ++session.receipts,
      };
      setSessionArchivedEpisodes((previous) => [
        row,
        ...previous.filter(
          (other) =>
            episodeIdentityKey(episode) !== episodeIdentityKey(other.episode),
        ),
      ]);
    },
    [session, fileKey, documentId, scopeId],
  );

  const beginRead = useCallback(() => {
    const request = ++session.reads;
    const acknowledgedBeforeRead = session.receipts;
    return (rows: DesignEpisode[]) => {
      if (!session.active || request < session.lastAppliedRead) return;
      session.lastAppliedRead = request;
      setFetchedEpisodes(rows);
      // A slow refresh cannot discard a receipt acknowledged after it started.
      setSessionArchivedEpisodes((previous) =>
        previous.filter((row) => row.sequence > acknowledgedBeforeRead),
      );
      onVerifiedRead?.();
    };
  }, [session, onVerifiedRead]);

  const episodes = useMemo(() => {
    if (lifetimeInvalid) return emptyEpisodes;
    const fetched = new Map<string, DesignEpisode | null>();
    for (const ep of fetchedEpisodes) {
      if (ep.scopeProjectId !== scopeId) continue;
      const key = episodeIdentityKey(ep);
      // Neither row is a safe drawer or picker target when its key is ambiguous.
      fetched.set(key, fetched.has(key) ? null : ep);
    }
    const pending = sessionArchivedEpisodes
      .filter(
        (row) =>
          row.fileKey === fileKey &&
          row.scopeId === scopeId &&
          row.episode.sourceDocId === documentId &&
          !fetched.has(episodeIdentityKey(row.episode)),
      )
      .map((row) => row.episode);
    return [
      ...pending,
      ...Array.from(fetched.values()).filter((ep) => ep !== null),
    ];
  }, [
    fetchedEpisodes,
    sessionArchivedEpisodes,
    fileKey,
    documentId,
    scopeId,
    lifetimeInvalid,
  ]);

  return useMemo(
    () => ({
      episodes,
      pickerEpisodes: episodes.map((ep) => ({
        ...ep,
        id: episodeIdentityKey(ep),
      })),
      recordReceipt,
      beginRead,
    }),
    [episodes, recordReceipt, beginRead],
  );
}

export async function readFileProjectEpisodes(
  memory: Pick<MemoryPort, "getFileProjectSpace" | "listScopeEpisodes">,
  host: Pick<HostPort, "hasDatabase">,
  fileKey: string,
  identity: SessionIdentity & { expectedDocId: string },
  isCurrent: () => boolean,
) {
  if (!isCurrent()) return;
  const options = {
    requireDurable: host.hasDatabase(),
    ...identity,
    requireBoundLifetime: host.hasDatabase(),
  };
  let project = await memory.getFileProjectSpace(fileKey, options);
  while (isCurrent()) {
    const { scopeProjectId } = resolveProjectMemoryScope({ fileKey, project });
    const episodes = await memory.listScopeEpisodes(scopeProjectId, {
      requireDurable: options.requireDurable,
    });
    if (!isCurrent()) return;
    // Listing archives and reading the assignment use separate transactions.
    const verified = await memory.getFileProjectSpace(fileKey, options);
    if (!isCurrent()) return;
    if (verified?.id === project?.id)
      return { project: verified, scopeProjectId, episodes };
    project = verified;
  }
}

export interface EpisodeDrawerProps {
  episodes: DesignEpisode[];
  activeProject?: ProjectSpace | null;
  fileKey: string;
  expectedDocId: string;
  scopeProjectId: string;
  resolveSessionIdentity(): Promise<SessionIdentity>;
  fileLifetimeInvalid: boolean;
  onMutationError(error: unknown): Promise<void>;
  onArchive(): Promise<EpisodeSaveReceipt>;
  onReference(ep: DesignEpisode): boolean;
  onOpenFileBrowser?(): void;
  onClose(): void;
}
