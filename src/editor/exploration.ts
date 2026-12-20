export interface ExplorationDirectionItem {
  rootId: string;
  title: string;
  rationale: string;
  presetId?: string;
}

export interface ExplorationBarProps {
  directions: readonly ExplorationDirectionItem[];
  activeRootId: string;
  busy?: boolean;
  onFocusDirection(rootId: string): void;
  onAdopt(activeRootId: string): void;
  onKeepAll(): void;
  onDiscard(): void;
}
