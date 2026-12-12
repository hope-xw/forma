import { Network } from "lucide-react";
import type { ManagedCliId } from "../../agent/harness/types";

export interface CanvasEngineOptions {
  managedCli?: ManagedCliId;
  explorationCount: 1 | 3;
  setExplorationCount(count: 1 | 3): void;
  parallelPages: boolean;
  parallelPageLimit: 2 | 3 | 4;
  toggleParallelPages(): void;
}

export function ParallelPagesButton({
  options,
  busy,
  exploring,
  inPanel = false,
}: {
  options: CanvasEngineOptions;
  busy: boolean;
  exploring: boolean;
  inPanel?: boolean;
}) {
  if (options.managedCli && options.managedCli !== "codex") return null;
  const active = options.parallelPages && !exploring;
  return (
    <button
      type="button"
      className={`${inPanel ? "agent-composer-chip " : ""}wave-composer-pill-btn${active ? " is-active" : ""}`}
      aria-label="多 Agent 并行绘制"
      data-tip="多 Agent 并行绘制"
      data-tip-desc={
        exploring
          ? "多方向探索期间暂停分工"
          : `首屏通过检查后，最多同时绘制 ${options.parallelPageLimit} 页。可能增加用量，可在设计引擎里调整上限。`
      }
      data-tip-side="top"
      aria-pressed={active}
      disabled={busy || exploring}
      onClick={options.toggleParallelPages}
    >
      <Network size={12} aria-hidden="true" />多 Agent
      {active ? " ×" + options.parallelPageLimit : ""}
    </button>
  );
}
