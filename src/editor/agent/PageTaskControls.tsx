import {
  type StopDraftButtonProps,
  useStopDraftButton,
} from "./usePageTaskControls";
import { Check, Ellipsis, RotateCcw, Square } from "../icons";

export function StopDraftButton(props: StopDraftButtonProps) {
  const { state, stopDraft, label } = useStopDraftButton(props);

  const Icon =
    state === "pending"
      ? Ellipsis
      : state === "failed"
        ? RotateCcw
        : state === "stopped"
          ? Check
          : Square;
  return (
    <button
      className="agent-page-draft-stop"
      type="button"
      disabled={state === "pending" || state === "stopped"}
      aria-label={label}
      data-tip={label}
      data-tip-side="bottom"
      aria-busy={state === "pending"}
      data-state={state}
      data-tip-desc="保留现有画布，由主任务补齐。其他页会继续，已发生的用量仍计入本次。"
      onClick={stopDraft}
    >
      <Icon
        aria-hidden="true"
        size={11}
        fill={state === "idle" ? "currentColor" : "none"}
      />
    </button>
  );
}
