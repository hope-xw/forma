import { resolveNode } from "../domain/design-system";
import { cornerBacking } from "../domain/stroke";
import { onBackdrop } from "./react-events";
import { type PreviewDialogProps, usePreviewDialog } from "./usePreviewDialog";
import { previewFlowViews } from "./PreviewFlow";
import { X, RotateCcw, ChevronLeft, ChevronRight } from "./icons";
import { documentRuntimeStyle } from "../compiler/runtime";
import { PrototypePlayer } from "../runtime/PrototypePlayer";
import { DesignNodeView, ImageResources } from "../runtime/FormaRuntime";

export function PreviewDialog(props: PreviewDialogProps) {
  const { nodes, actions, state, refs } = usePreviewDialog(props);

  const flowViews = previewFlowViews(state.flow);
  const { boards, currentIdx, document, width, height, scale } = state;
  const shown =
    boards[currentIdx] && resolveNode(document, boards[currentIdx]).style;
  // Match the white backing plate to clipped artboards at the preview zoom.
  const plainFrame =
    shown?.clipContent && (shown.radius || shown.corners)
      ? cornerBacking(shown, width, height, scale)
      : undefined;
  // A clip on the theater itself would cut off its shadow and prevent a
  // prototype overlay from reaching beyond a corner. Clip only the paper.
  const paper = plainFrame?.clipPath;
  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop(actions.close)}>
      <div
        className="preview-dialog theater-dialog"
        ref={refs.modal}
        aria-modal="true"
        tabIndex={-1}
        role="dialog"
        aria-label="交互预览"
      >
        <div className="panel-heading preview-header">
          {state.program ? (
            <select
              aria-label="预览流程"
              disabled={state.flow.locked}
              value={state.start}
              onChange={(event) => actions.show(event.target.value)}
            >
              {!state.program.flows.some((f) => f.id === state.start) && (
                <option value={state.start}>{state.activeBoard?.name}</option>
              )}
              {state.program.flows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : (
            <strong>{state.activeBoard?.name ?? "设计"} · 交互预览</strong>
          )}
          {state.boards.length > 1 && (
            <div
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="上一画面"
                disabled={state.flow.locked}
                data-tip="上一画面"
                data-tip-kbd="←"
                onClick={() => actions.step(-1)}
              >
                <ChevronLeft size={14} />
              </button>
              <small
                style={{
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {(state.currentIdx < 0 ? 0 : state.currentIdx) + 1} /{" "}
                {state.boards.length}
              </small>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="下一画面"
                disabled={state.flow.locked}
                data-tip="下一画面"
                data-tip-kbd="→"
                onClick={() => actions.step(1)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
          {flowViews.toolbar}
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <select
              aria-label="设备外框"
              title="设备外框"
              value={state.bezel}
              onChange={(ev) =>
                actions.setBezel(
                  ev.target.value as
                    "none" | "iphone16" | "ipad-pro" | "browser",
                )
              }
            >
              <option value="none">无边框</option>
              <option value="iphone16">iPhone 16</option>
              <option value="ipad-pro">iPad Pro</option>
              <option value="browser">浏览器窗口</option>
            </select>
            <select
              aria-label="缩放模式"
              title="缩放模式"
              value={state.zoomMode}
              onChange={(ev) =>
                actions.setZoomMode(ev.target.value as "fit" | "100" | "fill")
              }
            >
              <option value="fit">适应屏幕 (Fit)</option>
              <option value="100">实际尺寸 (100%)</option>
              <option value="fill">适应宽度 (Fit width)</option>
            </select>
            {nodes.some((n) => n.style.width === "100%") && (
              <select
                aria-label="预览视口宽度"
                title="预览视口宽度"
                value={state.previewWidth ?? ""}
                onChange={(ev) =>
                  actions.setPreviewWidth(Number(ev.target.value) || undefined)
                }
              >
                <option value="">
                  {state.activeBoard?.style.viewportContainer
                    ? "跟随窗口"
                    : "设计宽度"}
                </option>
                {[375, 390, 768, 1024, 1440].map((w) => (
                  <option key={w} value={w}>
                    {w} px
                  </option>
                ))}
              </select>
            )}
            <button
              className="icon-btn icon-btn-sm"
              title="重置预览"
              aria-label="重置预览"
              disabled={state.flow.locked}
              data-tip="重置原型状态"
              data-tip-kbd="R"
              data-tip-desc="恢复初始页面、变量与交互控件状态"
              data-tip-side="bottom"
              onClick={() => actions.show(state.start)}
            >
              <RotateCcw size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="关闭预览"
              data-tip="关闭预览"
              data-tip-kbd="Esc"
              data-tip-side="bottom"
              onClick={actions.close}
            >
              <X size={18} />
            </button>
          </div>
        </div>
        {flowViews.status}
        <ImageResources.Provider value={state.document.images ?? {}}>
          <div ref={refs.stage} tabIndex={-1} className="runtime-stage">
            <div
              ref={refs.device}
              className="theater-frame-wrap"
              data-device-bezel={state.bezel}
              style={
                state.bezel === "iphone16"
                  ? {
                      padding: "16px 12px 14px",
                      borderRadius: 46,
                      background:
                        "linear-gradient(145deg, #2b2d34 0%, #15161a 100%)",
                      border: "3px solid #454854",
                      boxShadow:
                        "0 24px 64px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(255,255,255,0.12)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                    }
                  : state.bezel === "ipad-pro"
                    ? {
                        padding: "18px 18px",
                        borderRadius: 28,
                        background:
                          "linear-gradient(145deg, #272930 0%, #141519 100%)",
                        border: "2px solid #444752",
                        boxShadow:
                          "0 24px 64px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.1)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                      }
                    : state.bezel === "browser"
                      ? {
                          borderRadius: 12,
                          background: "#1f2026",
                          border: "1px solid #383a46",
                          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
                          overflow: "hidden",
                          display: "flex",
                          flexDirection: "column",
                        }
                      : paper && shown
                        ? {
                            ...cornerBacking(
                              shown,
                              width,
                              height,
                              scale,
                              false,
                            ),
                            position: "relative",
                            isolation: "isolate",
                            background: "transparent",
                          }
                        : plainFrame
              }
            >
              {state.bezel === "none" && paper && (
                <span
                  data-frame-backing=""
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    zIndex: -1,
                    background: "#fff",
                    clipPath: paper,
                  }}
                />
              )}
              {state.bezel === "iphone16" && (
                <div
                  aria-hidden="true"
                  style={{
                    width: 96,
                    height: 22,
                    borderRadius: 14,
                    background: "#090a0d",
                    marginBottom: 8,
                    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
                  }}
                />
              )}
              {state.bezel === "ipad-pro" && (
                <div
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#0c0d11",
                    border: "1px solid #3a3d47",
                    marginBottom: 8,
                  }}
                />
              )}
              {state.bezel === "browser" && (
                <div
                  aria-hidden="true"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    height: 32,
                    contain: "inline-size",
                    overflow: "hidden",
                    padding: "0 12px",
                    background: "#262830",
                    borderBottom: "1px solid #353742",
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: "#ff5f57",
                    }}
                  />
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: "#febc2e",
                    }}
                  />
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: "#28c840",
                    }}
                  />
                  <span
                    style={{
                      marginLeft: 10,
                      flex: 1,
                      height: 20,
                      lineHeight: "20px",
                      padding: "0 10px",
                      borderRadius: 6,
                      background: "#181920",
                      color: "#9aa0b4",
                      fontSize: 11,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    https://forma.preview/{state.activeBoard?.name ?? "screen"}
                  </span>
                </div>
              )}
              <div
                ref={refs.display}
                style={
                  state.bezel === "iphone16"
                    ? { borderRadius: 34, overflow: "hidden" }
                    : state.bezel === "ipad-pro"
                      ? { borderRadius: 16, overflow: "hidden" }
                      : undefined
                }
              >
                {state.program ? (
                  <PrototypePlayer
                    key={state.start + ":" + state.revision}
                    onScreenChange={actions.setScreen}
                    onNavigation={state.flow.observe}
                    nodes={nodes}
                    program={state.program}
                    start={state.start}
                    previewWidth={state.responsiveWidth}
                    onAction={actions.recordAction}
                    fit={{
                      width: state.stageW,
                      height: state.stageH,
                      mode: state.zoomMode,
                    }}
                    style={documentRuntimeStyle(state.document, true)}
                  />
                ) : (
                  <div
                    style={{
                      width: state.width * state.scale,
                      height: state.height * state.scale,
                    }}
                  >
                    <div
                      key={state.revision}
                      style={{
                        ...documentRuntimeStyle(state.document),
                        minWidth: state.width,
                        minHeight: state.height,
                        width: state.width,
                        height: state.height,
                        transform: `scale(${state.scale})`,
                        willChange: state.scale === 1 ? "transform" : undefined,
                        transformOrigin: "top left",
                        position: "relative",
                      }}
                    >
                      {nodes.map((node) => (
                        <DesignNodeView
                          key={node.id}
                          node={{
                            ...node,
                            style: { ...node.style, left: 0, top: 0 },
                          }}
                          onAction={(id, value) =>
                            actions.setLastAction(
                              `${state.document.nodes.find((n) => n.id === id)?.name ?? id} → ${String(value)}`,
                            )
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {state.bezel === "iphone16" && (
                <div
                  aria-hidden="true"
                  style={{
                    width: 116,
                    height: 4,
                    borderRadius: 3,
                    background: "rgba(255,255,255,0.4)",
                    marginTop: 8,
                  }}
                />
              )}
            </div>
          </div>
        </ImageResources.Provider>
        <footer aria-live="polite" className="theater-status">
          {state.flow.locked ? "" : state.flow.notice || state.lastAction}
        </footer>
        {flowViews.review}
      </div>
    </div>
  );
}
