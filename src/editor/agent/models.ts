import type {
  AgentMention,
  PendingAgentProposal as ClientProposal,
} from "../../application/ports/agent";
import type { ManagedCliId } from "../../contracts/agent-session";
import type { DesignDocument } from "../../domain/document";
import type { DesignEpisode } from "../../domain/project-memory";

export type PendingAgentProposal = ClientProposal & {
  scopeProjectId: string;
  explorationCount?: 1 | 3;
};
export const MAX_EPISODE_MENTIONS = 8;
export const episodeMentionLimitNote = "单轮最多引用 8 条历史需求";

export function episodeLimitReached(mentions: AgentMention[]) {
  return (
    mentions.filter((mention) => mention.kind === "episode").length >=
    MAX_EPISODE_MENTIONS
  );
}

export interface DesignDirectionDraft {
  markdown: string;
  presetId?: string;
  updatedAt?: string;
}

export interface CanvasEngineOptions {
  managedCli?: ManagedCliId;
  explorationCount: 1 | 3;
  setExplorationCount(count: 1 | 3): void;
  parallelPages: boolean;
  parallelPageLimit: 2 | 3 | 4;
  toggleParallelPages(): void;
}

export interface MentionPopoverProps {
  document: DesignDocument;
  episodes?: DesignEpisode[];
  attached: AgentMention[];
  initialQuery?: string;
  placement?: "top" | "inline";
  onSelect(item: AgentMention): void;
  onClose(): void;
}

export interface CodexSourceProps {
  localCodex?: boolean;
  onLocalCodexChange?(active: boolean): void;
}

export type ImageStudioAction = "generate" | "replace_bg" | "remove_bg";
