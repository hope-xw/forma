import { Check, Layers, X } from "lucide-react";
import "./agent-wave-a.css";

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

const DIRECTION_SLOT_LABELS = ["方案 A", "方案 B", "方案 C"] as const;

/** Floating canvas HUD bar for switching and adopting 3-direction AI design explorations. */
export function ExplorationBar({
  directions,
  activeRootId,
  busy = false,
  onFocusDirection,
  onAdopt,
  onKeepAll,
  onDiscard,
}: ExplorationBarProps) {
  if (directions.length === 0) return null;

  const activeDirection =
    directions.find((d) => d.rootId === activeRootId) ?? directions[0];

  return (
    <div
      className="wave-exploration-bar"
      role="region"
      aria-label="多方案并排探索控制条"
    >
      <div
        className="wave-exploration-tabs"
        role="tablist"
        aria-label="设计探索方向切换"
      >
        {directions.map((dir, index) => {
          const slotLabel = DIRECTION_SLOT_LABELS[index] ?? `方案 ${index + 1}`;
          const active = dir.rootId === activeDirection.rootId;
          return (
            <button
              key={dir.rootId}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`${slotLabel}：${dir.title}`}
              title={`${slotLabel} · ${dir.title} — ${dir.rationale}`}
              data-tip={`${slotLabel} · ${dir.title}`}
              data-tip-desc={dir.rationale}
              data-tip-side="top"
              disabled={busy}
              className={`wave-exploration-tab ${active ? "is-active" : ""}`}
              onClick={() => onFocusDirection(dir.rootId)}
            >
              <span className="wave-exploration-tab-head">
                <span className="wave-exploration-badge">{slotLabel}</span>
                <span className="wave-exploration-tab-title">{dir.title}</span>
              </span>
              <span className="wave-exploration-tab-rationale">
                {dir.rationale}
              </span>
            </button>
          );
        })}
      </div>

      <span className="wave-exploration-sep" aria-hidden="true" />

      <div className="wave-exploration-actions">
        <button
          type="button"
          className="wave-btn-primary is-purple wave-btn-sm"
          disabled={busy || !activeDirection}
          aria-label="采用选中方案"
          title="采用选中方案并清理其余候选"
          data-tip="采用选中方案"
          data-tip-desc={`保留「${activeDirection.title}」并移除其余候选画板（可单步撤销）`}
          data-tip-side="top"
          onClick={() => onAdopt(activeDirection.rootId)}
        >
          <Check size={12} />
          采用选中方案
        </button>

        <button
          type="button"
          className="wave-btn-secondary wave-btn-sm"
          disabled={busy}
          aria-label="全部保留方案"
          title="将全部方案并排保留到画布"
          data-tip="全部保留"
          data-tip-desc="将全部候选方向画板按 96px 间距并排提交到当前页面"
          data-tip-side="top"
          onClick={onKeepAll}
        >
          <Layers size={12} />
          全部保留
        </button>

        <button
          type="button"
          className="wave-btn-ghost wave-btn-sm"
          disabled={busy}
          aria-label="取消探索方案"
          title="取消并丢弃候选方案"
          data-tip="取消方案"
          data-tip-kbd="Esc"
          data-tip-desc="退出探索预览，不向画布写入任何候选画板"
          data-tip-side="top"
          onClick={onDiscard}
        >
          <X size={12} />
          取消方案
        </button>
      </div>
    </div>
  );
}
