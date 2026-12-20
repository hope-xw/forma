import { openPicker, takeFile } from "./react-events";
import {
  type BoardProps,
  useBoard,
  type FlowComparisonDialogProps,
  useFlowComparisonDialog,
} from "./useFlowComparisonDialog";
import {
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  MapPin,
  RotateCcw,
  X,
} from "./icons";
import { DesignNodeView, ImageResources } from "../runtime/FormaRuntime";
import "./flow-comparison.css";

function Board(props: BoardProps) {
  const { doc, box, scale, frame } = useBoard(props);

  return (
    <div className="fd-board" ref={box} inert>
      {frame ? (
        <ImageResources.Provider value={doc.images ?? {}}>
          <div
            style={{ width: frame.width * scale, height: frame.height * scale }}
          >
            <div
              style={{
                ...frame.style,
                width: frame.width,
                height: frame.height,
                minWidth: frame.width,
                minHeight: frame.height,
                position: "relative",
                transform: "scale(" + scale + ")",
                transformOrigin: "top left",
                overflow: "hidden",
                boxShadow: "0 4px 32px #13233b20",
              }}
            >
              <DesignNodeView
                node={{
                  ...frame.node,
                  style: { ...frame.node.style, left: 0, top: 0 },
                }}
              />
            </div>
          </div>
        </ImageResources.Provider>
      ) : (
        <span>画板不可用</span>
      )}
    </div>
  );
}

function verdict(
  result: { passed: boolean; completed: number; error?: string } | undefined,
  old: boolean,
  total: number,
  empty: string,
) {
  return result
    ? (result.passed ? "通过" : "失败") +
        " · " +
        result.completed +
        "/" +
        total +
        (result.error ? " · " + result.error : "")
    : old
      ? "上次结果已过期"
      : empty;
}

export default function FlowComparisonDialog(props: FlowComparisonDialogProps) {
  const {
    chooseStep,
    nextStep,
    c,
    doc,
    locate,
    check,
    ref,
    input,
    step,
    before,
    toggle,
    side,
    choose,
    remove,
    confirm,
    busy,
    work,
    flow,
    row,
    stale,
    msg,
  } = useFlowComparisonDialog(props);

  const reset = (
    <button
      type="button"
      className="fd-remove"
      onClick={() => (remove ? void work(c.reset) : confirm(true))}
    >
      {remove ? "确认移除本机记录" : "移除保护"}
    </button>
  );
  if (!flow || !row)
    return (
      <div className="modal-backdrop">
        <div
          ref={ref}
          className="fd-problem"
          role="dialog"
          aria-modal="true"
          aria-label="改版对照"
        >
          <p role="alert">{msg || "保护流程已变更，请重新打开。"}</p>
          <button onClick={c.close}>关闭</button>
          {c.problem && reset}
        </div>
      </div>
    );
  const { step: s, actual, changedText, changedTarget, blocked } = row;
  const label = actual?.label || s.label;
  const jump = actual?.targetName ?? "去向未知";
  const title = blocked
    ? "这一步需要核对"
    : changedTarget
      ? "跳过了「" + s.targetName + "」"
      : changedText
        ? "文案有变，去向一致"
        : "跳转与保护流程一致";
  const canLocate = doc.nodes.some((n) => n.id === s.nodeId);
  return (
    <div className="modal-backdrop fd-overlay">
      <div
        ref={ref}
        className="fd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="改版对照"
      >
        <div className="fd-top">
          <GitCompareArrows size={18} />
          <strong>改版对照</strong>
          <span>{flow.name}</span>
          <small>
            保护时 v{flow.revision}　→　当前 v{doc.revision}
          </small>
          <button
            aria-label="关闭改版对照"
            data-tip="关闭改版对照"
            data-tip-side="bottom"
            onClick={c.close}
          >
            <X size={16} />
          </button>
        </div>
        <div className="fd-body">
          <div className="fd-path">
            <h3>保护的步骤 · {flow.steps.length}</h3>
            <div className="fd-route">
              {c.changes.map(
                (
                  {
                    step: item,
                    changedText: text,
                    changedTarget: target,
                    blocked: reason,
                  },
                  i,
                ) => (
                  <button
                    key={i}
                    aria-pressed={step === i}
                    onClick={() => chooseStep(i)}
                  >
                    <b>{i + 1}</b>
                    <span>
                      {item.label}
                      <small data-warn={!!reason || target}>
                        {reason
                          ? "待核对"
                          : target
                            ? "去向变化"
                            : text
                              ? "文案变化"
                              : "一致"}{" "}
                        · {item.targetName}
                      </small>
                    </span>
                  </button>
                ),
              )}
            </div>
            <div className="fd-checks">
              <h3>当前修订 · v{doc.revision}</h3>
              <strong>稿件预览</strong>
              <span>
                {verdict(c.preview, c.oldPreview, flow.steps.length, "未复跑")}
              </span>
              <button disabled={stale || busy} onClick={check}>
                复跑稿件预览
              </button>
              <strong>React 工程</strong>
              <span>
                {verdict(
                  c.delivery?.result,
                  c.oldDelivery,
                  flow.steps.length,
                  "工程未运行",
                )}
              </span>
              <button
                onClick={() => void work(c.download)}
                disabled={busy || stale}
              >
                导出工程与检查文件
              </button>
              {c.delivery && (
                <>
                  <small>
                    解压后按 FORMA-CHECK.md 运行，导入本次生成的
                    forma.receipt.json。仅核对内容，回执来源需自行确认。关闭文件或刷新后需重新导出。
                  </small>
                  <input
                    ref={input}
                    hidden
                    type="file"
                    accept=".json"
                    aria-label="选择工程回执"
                    onChange={takeFile((file) => work(() => c.receive(file)))}
                  />
                  <button onClick={openPicker(input)} disabled={busy || stale}>
                    导入工程回执
                  </button>
                </>
              )}
            </div>
            {reset}
            {remove && <button onClick={() => confirm(false)}>取消移除</button>}
          </div>
          <div className="fd-detail">
            <div className="fd-heading">
              <div aria-live="polite">
                <h2>{title}</h2>
                <span>
                  {s.sourceName} ·{" "}
                  {changedText
                    ? "「" + s.label + "」改为「" + label + "」"
                    : "点击「" + label + "」"}
                </span>
              </div>
              <button aria-pressed={before} onClick={() => toggle(!before)}>
                {before ? "查看点击后" : "查看点击前"}
              </button>
            </div>
            {blocked && <div className="fd-warning">{blocked}</div>}
            {before ? (
              <Board doc={doc} id={s.sourceId} highlight={s.nodeId} />
            ) : (
              <>
                <div className="fd-switch">
                  {["expected", "actual"].map((id, i) => (
                    <button
                      key={id}
                      aria-pressed={side === id}
                      onClick={() => choose(id)}
                    >
                      {i ? "当前" : "预期"}
                    </button>
                  ))}
                </div>
                <div className="fd-pair" data-side={side}>
                  <div>
                    <strong>预期 · {s.targetName}</strong>
                    <Board doc={doc} id={s.targetId} />
                  </div>
                  <div>
                    <strong data-warn={changedTarget}>当前 · {jump}</strong>
                    <Board doc={doc} id={actual?.targetId} />
                  </div>
                </div>
              </>
            )}
            <div className="fd-note">
              {before
                ? "当前稿的触发图层"
                : "两侧均使用当前画板，按保护时和现在的跳转分别显示。"}
            </div>
            <div className="fd-actions">
              <button
                disabled={!canLocate || stale}
                onClick={() => locate(s.nodeId)}
              >
                <MapPin size={14} />
                定位图层
              </button>
              <button onClick={c.close}>
                {changedText || changedTarget ? "保持改动" : "关闭"}
              </button>
              {changedTarget ? (
                <button
                  className="fd-primary"
                  disabled={!!blocked || stale || busy}
                  onClick={() => void work(() => c.restore(step))}
                >
                  <RotateCcw size={14} />
                  只恢复跳转
                </button>
              ) : step + 1 < c.changes.length ? (
                <button className="fd-primary" onClick={nextStep}>
                  下一步
                  <ArrowRight size={14} />
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {msg ? (
          <div role="alert" className="fd-warning">
            {msg}
          </div>
        ) : c.notice ? (
          <div role="status" className="fd-success">
            <CheckCircle2 size={14} />
            {c.notice}
          </div>
        ) : null}
      </div>
    </div>
  );
}
