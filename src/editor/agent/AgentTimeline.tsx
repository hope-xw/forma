import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Layers,
  LayoutGrid,
  LoaderCircle,
  Minimize2,
  Wrench,
  ShieldCheck,
  Globe,
} from "../icons";
import type { HarnessTimelineItem } from "../../agent/harness/types";

import type { LiveTextSource } from "./live-text";
import { LiveText } from "./LiveText";

export interface AgentTimelineProps {
  busy: boolean;
  statusText?: string;
  thoughtText: string;
  thoughtSource?: LiveTextSource;
  items: HarnessTimelineItem[];
  compactionNote?: string;
  elapsedSec?: number;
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

export function AgentTimeline({
  busy,
  thoughtText,
  thoughtSource,
  statusText,
  items,
  compactionNote,
  elapsedSec = 0,
  onFocusNode,
}: AgentTimelineProps) {
  return (
    <div className="harness-timeline">
      {thoughtText && (
        <details
          className="harness-thought-drawer"
          open={busy && items.length === 0}
        >
          <summary>
            {busy && items.length === 0 ? "正在思考…" : "查看思考过程"}
          </summary>
          <pre>
            {thoughtSource ? <LiveText source={thoughtSource} /> : thoughtText}
          </pre>
        </details>
      )}
      {busy && !thoughtText && !items.length && (
        <div role="status" className="harness-step">
          <LoaderCircle size={13} className="agent-spin" />
          {statusText || "正在连接设计 Agent…"} <small>{elapsedSec}s</small>
        </div>
      )}
      {items.length > 0 && (
        <ol>
          {items.map((item) => {
            const Icon = icons[item.kind];
            const target = item.artboardId || item.createdNodeIds?.[0];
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
                  {item.detail && <p>{item.detail}</p>}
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
                  {item.durationMs !== undefined && (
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
    </div>
  );
}
