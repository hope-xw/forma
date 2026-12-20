import { type AgentActivityProps, useAgentActivity } from "./useAgentActivity";
import "../agent-activity.css";

/** Mounted for the duration of one busy turn, below the text it describes. */
export function AgentActivity(props: AgentActivityProps) {
  const { tool, elapsedSec, phase, label } = useAgentActivity(props);

  return (
    <div
      className="agent-activity"
      data-agent-activity={tool ? "working" : phase}
    >
      <span className="agent-activity-pulse" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span role="status" aria-atomic="true" title={label}>
        {label}
      </span>
      {elapsedSec !== undefined && elapsedSec >= 3 && (
        <small aria-hidden="true">{elapsedSec} 秒</small>
      )}
    </div>
  );
}
