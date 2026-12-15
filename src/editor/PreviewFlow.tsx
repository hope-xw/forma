import { useEffect, useRef, useState } from "react";
import { Circle, Play, ShieldCheck } from "lucide-react";
import type { DesignDocument } from "../domain/document";
import {
  createProtectedFlow,
  flowPageId,
  type FlowHop,
  type FlowStep,
  type ProtectedFlow,
} from "../domain/protected-flow";
import { useModalDialog } from "./useModalDialog";
import "./preview-flow.css";

export interface PreviewFlowControl {
  flow: ProtectedFlow | null;
  protect(flow: ProtectedFlow): void;
  checked(result: { passed: boolean; completed: number; error?: string }): void;
  startCheck?: boolean;
}

type Session = {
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

function ReviewSteps({
  session,
  finish,
  cancel,
  resume,
}: {
  session: Session;
  finish(name: string): void;
  cancel(): void;
  resume(): void;
}) {
  const ref = useModalDialog(true, resume);
  const { steps, baseline } = session;
  const [name, setName] = useState(() =>
    (
      baseline?.name ?? steps[0].sourceName + " → " + steps.at(-1)!.targetName
    ).slice(0, 100),
  );
  return (
    <div className="modal-backdrop flow-review-shade">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="确认保护流程"
        tabIndex={-1}
        className="flow-review"
      >
        <h2>{baseline ? "更新保护流程" : "保护这条流程"}</h2>
        <label>
          流程名称
          <input
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p>依次点击以下控件，每一步都必须到达指定画板。</p>
        <ol>
          {steps.map((step, i) => (
            <li key={i}>
              <span>{i + 1}</span>
              <div>
                <strong>
                  {step.sourceName} → {step.targetName}
                </strong>
                <small>点击「{step.label}」</small>
              </div>
            </li>
          ))}
        </ol>
        {baseline && (
          <p className="flow-warning">
            确认后将替换原流程「{baseline.name}」，并清除上次复跑结果。
          </p>
        )}
        {session.error && (
          <p className="flow-warning" role="alert">
            {session.error}
          </p>
        )}
        <div className="flow-actions">
          <button type="button" onClick={resume}>
            继续记录
          </button>
          <button type="button" onClick={cancel}>
            取消
          </button>
          <button
            type="button"
            className="primary"
            disabled={!name.trim()}
            onClick={() => finish(name.trim())}
          >
            {baseline ? "更新保护流程" : "确认保护"}
          </button>
        </div>
      </div>
    </div>
  );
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
  const toolbar = !session && (
    <div className="flow-actions flow-toolbar">
      {interactive && (
        <button type="button" onClick={() => start("record")}>
          <Circle size={11} />
          记录步骤
        </button>
      )}
      {flow && (
        <button type="button" onClick={() => start("check")}>
          <Play size={12} />
          复跑流程
        </button>
      )}
    </div>
  );
  const status = session ? (
    <div className="flow-session" inert={session.mode === "review"}>
      <div className="flow-progress" role="status">
        {recording || session.mode === "review" ? (
          <>
            <strong>记录中 · {session.steps.length} 步</strong>
            {session.error ? (
              <span className="flow-warning">{session.error}</span>
            ) : (
              <span>
                {previous
                  ? previous.sourceName + " → " + previous.targetName
                  : "请点击画板中的跳转按钮"}
              </span>
            )}
          </>
        ) : (
          <>
            <strong>
              复跑中 · {session.steps.length} / {session.baseline?.steps.length}
            </strong>
            <span>
              下一步，前往「
              {session.baseline?.steps[session.steps.length]?.targetName}」
            </span>
          </>
        )}
      </div>
      <div className="flow-actions">
        {recording && (
          <>
            <button
              type="button"
              disabled={!previous && !session.error}
              onClick={() => {
                const steps = session.error
                  ? session.steps
                  : session.steps.slice(0, -1);
                show(steps.at(-1)?.targetId ?? session.start);
                change({ ...session, error: undefined, steps });
              }}
            >
              {session.error ? "返回上一步" : "删末步"}
            </button>
            <button
              type="button"
              onClick={() => {
                show(session.start);
                change({
                  ...session,
                  document: doc,
                  baseline: flow,
                  steps: [],
                  error: undefined,
                });
              }}
            >
              重新记录
            </button>
          </>
        )}
        <button type="button" onClick={cancel}>
          取消
        </button>
        {recording && (
          <button
            type="button"
            className="primary"
            disabled={!previous || !!session.error}
            onClick={() => change({ ...session, mode: "review" })}
          >
            <ShieldCheck size={14} />
            保护这条流程
          </button>
        )}
      </div>
    </div>
  ) : null;
  const review = session?.mode === "review" && (
    <ReviewSteps
      session={session}
      finish={finish}
      cancel={cancel}
      resume={() => change({ ...session, mode: "record" })}
    />
  );
  return {
    toolbar,
    status,
    review,
    locked: !!session,
    notice,
    clearNotice: () => setNotice(""),
    observe: session && session.mode !== "review" ? observe : undefined,
  };
}
