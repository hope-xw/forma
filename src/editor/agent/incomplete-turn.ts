import type { PersistedAgentTurn } from "../../contracts/agent-session";

type TurnOutcome = Pick<
  PersistedAgentTurn,
  "designPlan" | "stoppedReason" | "rolledBack"
>;

export function incompleteTurnSummary(turn?: TurnOutcome) {
  if (!turn || turn.rolledBack) return null;
  const screens = turn.designPlan?.screens ?? [];
  const remainingScreenTitles = screens
    .filter((s) => s.status !== "done" || s.qaPass === false)
    .map((s) => s.title);
  if (
    !remainingScreenTitles.length &&
    !(
      turn.stoppedReason &&
      [
        "step_budget",
        "idle_timeout",
        "doom_loop",
        "aborted",
        "request_limit",
      ].includes(turn.stoppedReason)
    )
  )
    return null;
  return {
    completedScreens: screens.length - remainingScreenTitles.length,
    totalScreens: screens.length,
    remainingScreenTitles,
  };
}

export function buildResumePrompt(remainingScreenTitles: string[]) {
  return remainingScreenTitles.length
    ? "请接着刚才的多页计划，继续完成剩余未画完的画板（" +
        remainingScreenTitles.join("、") +
        "），保留画布上已完成的内容不要重画，完成后对每页调用 finish_artboard 质检并连好原型。"
    : "请继续完成刚才未结束的设计任务，补齐剩余区块并调用 finish_artboard 完成质检。";
}
