import { useEffect, useRef, useState } from "react";
import type { DesignDocument } from "../domain/document";
import {
  createProtectedFlow,
  flowPageId,
  type FlowHop,
  type FlowStep,
  type ProtectedFlow,
} from "../domain/protected-flow";

export interface PreviewFlowControl {
  flow: ProtectedFlow | null;
  protect(flow: ProtectedFlow): void;
  checked(result: { passed: boolean; completed: number; error?: string }): void;
  startCheck?: boolean;
}

export type Session = {
  mode: "record" | "review" | "check";
  document: DesignDocument;
  start: string;
  steps: FlowStep[];
  baseline: ProtectedFlow | null;
  error?: string;
};

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "无法确认这一步，请重新记录。";
}

export function usePreviewFlow(
  control: PreviewFlowControl | undefined,
  doc: DesignDocument,
  screen: string,
  show: (id: string) => void,
  interactive: boolean,
) {
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState("");
  const flow = control?.flow ?? null;
  const requested = useRef(false);
  const active = useRef<Session | null>(null);
  const change = (next: Session | null) => {
    active.current = next;
    setSession(next);
  };
  function start(mode: "record" | "check") {
    const first = mode === "check" ? flow?.steps[0]?.sourceId : screen;
    setNotice("");
    if (
      !interactive ||
      !first ||
      !doc.nodes.some(
        (n) => n.id === first && n.type === "frame" && !n.hidden,
      ) ||
      (mode === "check" &&
        (flow?.documentId !== doc.id || flow.pageId !== flowPageId(doc)))
    ) {
      const error = "找不到同页可用的起始画板，请先检查原型连线。";
      setNotice(error);
      if (mode === "check")
        control?.checked({ passed: false, completed: 0, error });
      return;
    }
    show(first);
    change({ mode, document: doc, start: first, steps: [], baseline: flow });
  }
  useEffect(() => {
    if (!control && active.current) change(null);
    if (control?.startCheck && !requested.current) {
      requested.current = true;
      start("check");
    }
  }, [Boolean(control), control?.startCheck]);
  const cancel = () => {
    change(null);
    setNotice("");
  };
  function validate(run: Session) {
    if (run.document !== doc || run.baseline?.id !== flow?.id)
      throw new Error("稿件或保护流程已更改，请重新开始。");
  }
  function observe(hop: FlowHop | null) {
    const run = active.current;
    if (!run || run.mode === "review" || run.error) return;
    const completed = run.steps.length;
    try {
      validate(run);
      if (!hop) throw new Error("未识别到普通跳转。仅支持同页单击跳转。");
      if (hop.sourceId !== (run.steps.at(-1)?.targetId ?? run.start))
        throw new Error("画板不连续，请从上一步重新操作。");
      const expected = run.baseline?.steps[completed];
      if (run.mode === "check") {
        if (
          !expected ||
          expected.sourceId !== hop.sourceId ||
          expected.nodeId !== hop.nodeId
        )
          throw new Error("点击的控件与保护流程不符。");
        if (expected.targetId !== hop.targetId) {
          const target = doc.nodes.find((n) => n.id === hop.targetId);
          throw new Error(
            "应到「" +
              expected.targetName +
              "」，实际到「" +
              (target?.name ?? "其他页面") +
              "」。",
          );
        }
      }
      // Validate the actual clicked node against this page, not the linked
      // scene (which may also contain screens from other pages).
      const { steps } = createProtectedFlow(doc, "预览", [...run.steps, hop]);
      if (run.mode === "check" && steps.length === run.baseline?.steps.length) {
        change(null);
        setNotice("复跑通过 · " + steps.length + " 步均已到达");
        control?.checked({ passed: true, completed: steps.length });
      } else change({ ...run, steps });
    } catch (e) {
      const error = message(e);
      if (run.mode === "check") {
        change(null);
        setNotice("复跑失败 · 第 " + (completed + 1) + " 步　" + error);
        control?.checked({ passed: false, completed, error });
      } else change({ ...run, error });
    }
  }
  function finish(name: string) {
    const run = active.current;
    if (!control || run?.mode !== "review") return;
    try {
      validate(run);
      const next = createProtectedFlow(doc, name, run.steps);
      control.protect(next);
      change(null);
      setNotice("已保护「" + next.name + "」 · " + next.steps.length + " 步");
    } catch (err) {
      change({ ...run, error: message(err) });
    }
  }
  if (!control || (!interactive && !flow)) return { locked: false };
  const recording = session?.mode === "record";
  const previous = session?.steps.at(-1);

  const removeLastStep = () => {
    if (!session) return;
    const steps = session.error ? session.steps : session.steps.slice(0, -1);
    show(steps.at(-1)?.targetId ?? session.start);
    change({ ...session, error: undefined, steps });
  };
  const restart = () => {
    if (!session) return;
    show(session.start);
    change({
      ...session,
      document: doc,
      baseline: flow,
      steps: [],
      error: undefined,
    });
  };
  const review = () => session && change({ ...session, mode: "review" });
  const resume = () => session && change({ ...session, mode: "record" });
  return {
    controls: {
      session,
      recording,
      previous,
      interactive,
      flow,
      start,
      cancel,
      finish,
      restart,
      removeLastStep,
      review,
      resume,
    },
    locked: !!session,
    notice,
    clearNotice: () => setNotice(""),
    observe: session && session.mode !== "review" ? observe : undefined,
  };
}
