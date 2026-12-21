import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers,
  LayoutGrid,
  LoaderCircle,
  Minimize2,
  Wrench,
  ShieldCheck,
  Globe,
} from "../icons";
import type { HarnessTimelineItem } from "../../contracts/agent-session";

import type { LiveTextSource } from "./live-text";
import { LiveText } from "./LiveText";

export interface AgentTimelineProps {
  busy: boolean;
  thoughtText: string;
  thoughtSource?: LiveTextSource;
  items: HarnessTimelineItem[];
  compactionNote?: string;
  onFocusNode?(nodeId: string): void;
}

const icons = {
  qa: ShieldCheck,
  search: Globe,
  tool: Wrench,
  canvas: Layers,
  skill: BookOpen,
  compaction: Minimize2,
  warning: AlertTriangle,
  thought: LayoutGrid,
};
const statusLabels = {
  running: "进行中",
  ok: "完成",
  warning: "提醒",
  error: "失败",
};

// The final server receipt can also include the contents of the drawer.
export function visibleSteps(
  steps: HarnessTimelineItem[],
  thoughtText?: string,
) {
  return thoughtText ? steps.filter((item) => item.kind !== "thought") : steps;
}

export function AgentTimeline({
  busy,
  thoughtText,
  thoughtSource,
  items: steps,
  compactionNote,
  onFocusNode,
}: AgentTimelineProps) {
  const items = visibleSteps(steps, thoughtText);
  if (!items.length && !thoughtText && !compactionNote) return null;
  const content = (
    <>
      {thoughtText && (
        <details className="harness-thought-drawer">
          <summary>
            <ChevronRight size={12} />
            查看思考过程
          </summary>
          <pre>
            {thoughtSource ? <LiveText source={thoughtSource} /> : thoughtText}
          </pre>
        </details>
      )}
      {items.length > 0 && (
        <ol>
          {items.map((item) => {
            const Icon = icons[item.kind];
            const target = item.artboardId || item.createdNodeIds?.[0];
            const prefix = item.title + " · ";
            const detail = item.detail?.startsWith(prefix)
              ? item.detail.slice(prefix.length)
              : item.detail;
            const StateIcon =
              item.status === "running"
                ? LoaderCircle
                : item.status === "ok"
                  ? CheckCircle2
                  : AlertTriangle;
            return (
              <li
                key={item.id}
                className="harness-step"
                data-status={item.status}
                data-kind={item.kind}
              >
                <Icon size={13} aria-hidden="true" />
                <div>
                  <strong
                    title={item.toolName}
                    className={
                      item.kind === "skill" ? "harness-skill-pill" : undefined
                    }
                  >
                    {item.title}
                  </strong>
                  {detail && detail !== item.title && <p>{detail}</p>}
                  {target && onFocusNode && (
                    <button type="button" onClick={() => onFocusNode(target)}>
                      定位图层
                    </button>
                  )}
                </div>
                <span className="harness-step-status">
                  <StateIcon
                    size={11}
                    className={
                      item.status === "running" ? "agent-spin" : undefined
                    }
                  />
                  {item.kind === "qa"
                    ? [
                        item.score !== undefined &&
                          item.score.toFixed(1) + "分",
                        item.qaSkipped
                          ? "已跳过"
                          : item.status === "ok"
                            ? "通过"
                            : "需修复",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : statusLabels[item.status]}
                  {item.durationMs !== undefined && item.durationMs > 0 && (
                    <small>
                      {item.durationMs < 1000
                        ? Math.round(item.durationMs) + "ms"
                        : (item.durationMs / 1000).toFixed(1) + "s"}
                    </small>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {compactionNote &&
        !items.some(
          (item) =>
            item.kind === "compaction" && item.detail === compactionNote,
        ) && <p>{compactionNote}</p>}
    </>
  );
  // Completed replies already own a disclosure that also contains skills
  // and diagnostics. Only the live thread needs its own disclosure.
  if (!busy || !items.length)
    return <div className="harness-timeline">{content}</div>;
  const warnings = items.filter(
    (item) => item.status === "warning" || item.status === "error",
  ).length;
  return (
    <div className="harness-timeline">
      <details className="harness-history">
        <summary>
          <ChevronRight size={12} />
          生成过程 · {items.length} 步
          {warnings > 0 && (
            <span className="harness-history-notice">{warnings} 条提醒</span>
          )}
        </summary>
        <div className="harness-history-body">{content}</div>
      </details>
    </div>
  );
}
