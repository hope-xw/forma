import { useLayoutEffect, useState } from "react";
import { replyPhase, type LiveTextSource } from "./live-text";

const labels = {
  waiting: "等待回复",
  thinking: "正在思考",
  streaming: "正在回复",
  paused: "等待后续内容",
};

export type AgentActivityProps = {
  source?: LiveTextSource;
  thoughtSource?: LiveTextSource;
  tool?: string;
  elapsedSec?: number;
};
export function useAgentActivity({
  source,
  thoughtSource,
  tool,
  elapsedSec,
}: AgentActivityProps) {
  const [phase, setPhase] = useState(
    () => replyPhase(source, thoughtSource).phase,
  );
  useLayoutEffect(() => {
    // A running tool has its own authoritative label. Re-read timestamps on
    // exit, including for a reply that arrived while the tool was active.
    if (tool) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: keyof typeof labels | undefined;
    function update() {
      const next = replyPhase(source, thoughtSource);
      if (last !== next.phase) {
        last = next.phase;
        setPhase(next.phase);
      }
      // One pending wake-up, even when hundreds of deltas arrive together.
      if (timer === undefined && next.remaining) {
        timer = setTimeout(() => {
          timer = undefined;
          update();
        }, Math.ceil(next.remaining));
      }
    }
    const unsubscribe = source?.subscribe(update);
    const stopThought = thoughtSource?.subscribe(update);
    update();
    return () => {
      unsubscribe?.();
      stopThought?.();
      clearTimeout(timer);
    };
  }, [source, thoughtSource, tool]);

  const label = tool || labels[phase];
  return { tool, elapsedSec, phase, label };
}
