import { useState } from "react";
import { Circle, Play, ShieldCheck } from "./icons";
import { useModalDialog } from "./useModalDialog";
import "./preview-flow.css";

import type { usePreviewFlow, Session } from "./usePreviewFlow";
export type { PreviewFlowControl } from "./usePreviewFlow";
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

export function previewFlowViews(state: ReturnType<typeof usePreviewFlow>) {
  if (!state.controls) return {};
  const {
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
    review: reviewSession,
    resume,
  } = state.controls;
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
              onClick={removeLastStep}
            >
              {session.error ? "返回上一步" : "删末步"}
            </button>
            <button type="button" onClick={restart}>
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
            onClick={reviewSession}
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
      resume={resume}
    />
  );
  return { toolbar, status, review };
}
