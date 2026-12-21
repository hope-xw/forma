import type { CanvasWorkingState } from "../../contracts/agent-session";

export type PageTask = NonNullable<CanvasWorkingState["tasks"]>[number];
export const pageTaskPhase: Record<PageTask["phase"], string> = {
  preparing: "正在起稿",
  applying: "写入画布",
  checking: "正在检查",
};
