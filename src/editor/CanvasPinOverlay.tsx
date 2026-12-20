import { stopAndRun, stopPropagation } from "./react-events";
import {
  useCanvasPinOverlay,
  type CanvasPinOverlayProps,
} from "./useCanvasPinOverlay";
import { AlertTriangle, MapPin, Send, Sparkles, Trash2, X } from "./icons";
import {
  MAX_PINS_PER_BATCH,
  MAX_PIN_PROMPT_CHARS,
} from "../application/canvas-pins";
import "./agent-wave-b.css";
export { type CanvasPinOverlayProps } from "./useCanvasPinOverlay";

export function CanvasPinOverlay(props: CanvasPinOverlayProps) {
  const model = useCanvasPinOverlay(props);
  if (!model) return null;
  const {
    pins,
    activePinId,
    toolActive,
    busy,
    error,
    canvasToScreen,
    onSelectPin,
    onUpdatePinPrompt,
    onRemovePin,
    onSubmitPins,
    onClearPins,
    onExitPinMode,
    overlayRef,
    textareaRef,
    activePin,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    stopBubbleKeyDown,
    draftRect,
    activeScreen,
  } = model;

  return (
    <div
      ref={overlayRef}
      className={`wave-pin-overlay${toolActive ? "" : " is-passive"}`}
      data-testid="canvas-pin-overlay"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      {/* Floating Summary Pill */}
      {(pins.length > 0 || toolActive) && (
        <div
          className="wave-pin-summary-pill"
          onPointerDown={stopPropagation}
          onClick={stopPropagation}
        >
          <span className="wave-pin-summary-label">
            <MapPin size={13} aria-hidden="true" />
            {pins.length > 0
              ? `已钉 ${pins.length} 个局部批改点`
              : "点击画布添加图钉，或拖拽框选局部区域"}
            {pins.length >= MAX_PINS_PER_BATCH && (
              <span
                className="wave-pin-batch-warning"
                role="status"
                style={{
                  color:
                    pins.length > MAX_PINS_PER_BATCH
                      ? "var(--figma-danger, #f24822)"
                      : "var(--figma-purple)",
                  fontWeight: 600,
                }}
              >
                {pins.length > MAX_PINS_PER_BATCH
                  ? `（超出单批上限 ${pins.length}/${MAX_PINS_PER_BATCH}）`
                  : `（已达单批上限 ${MAX_PINS_PER_BATCH}）`}
              </span>
            )}
          </span>
          <div className="wave-pin-summary-actions">
            {pins.length > 0 && (
              <>
                <button
                  type="button"
                  className="wave-b-btn-primary is-purple wave-b-btn-sm"
                  disabled={busy}
                  aria-label="统一发起AI修改"
                  title="统一发起AI修改"
                  data-tip="统一发起AI修改"
                  data-tip-desc="将画布上的全部图钉坐标、命中图层和修改说明合并发送给 AI 局部重构"
                  data-tip-side="bottom"
                  onClick={() => onSubmitPins(pins)}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  统一发起AI修改
                </button>
                <button
                  type="button"
                  className="wave-b-btn-ghost wave-b-btn-sm"
                  disabled={busy}
                  aria-label="清空全部图钉"
                  title="清空"
                  data-tip="清空图钉"
                  data-tip-desc="移除画布上已添加的所有局部批改图钉"
                  data-tip-side="bottom"
                  onClick={onClearPins}
                >
                  清空
                </button>
              </>
            )}
            {toolActive && (
              <button
                type="button"
                className="wave-b-btn-secondary wave-b-btn-sm"
                aria-label="退出图钉模式"
                title="退出图钉模式"
                data-tip="退出图钉模式"
                data-tip-desc="结束放置局部批改图钉并恢复常规选择工具（Esc）"
                data-tip-side="bottom"
                onClick={onExitPinMode}
              >
                退出图钉模式
              </button>
            )}
          </div>
        </div>
      )}

      {/* Optional Inline Error Banner */}
      {error && (
        <div
          className="wave-alert-banner is-error"
          role="alert"
          onPointerDown={stopPropagation}
          onClick={stopPropagation}
          style={{
            position: "absolute",
            top: 52,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 19,
            pointerEvents: "auto",
            maxWidth: "min(520px, calc(100vw - 24px))",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="wave-alert-banner-text">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Drag Draft Region Box */}
      {draftRect && (
        <div
          className="wave-pin-region-draft"
          style={{
            left: `${draftRect.left}px`,
            top: `${draftRect.top}px`,
            width: `${draftRect.width}px`,
            height: `${draftRect.height}px`,
          }}
        />
      )}

      {/* Existing Pin Region Boxes & Marker Bubbles */}
      {pins.map((pin) => {
        const pt = canvasToScreen(pin.canvasX, pin.canvasY);
        const isActive = pin.id === activePinId;
        const regionBox = pin.region
          ? (() => {
              const p1 = canvasToScreen(pin.region.x, pin.region.y);
              const p2 = canvasToScreen(
                pin.region.x + pin.region.width,
                pin.region.y + pin.region.height,
              );
              return {
                left: Math.min(p1.x, p2.x),
                top: Math.min(p1.y, p2.y),
                width: Math.abs(p2.x - p1.x),
                height: Math.abs(p2.y - p1.y),
              };
            })()
          : null;

        const targetLabel = pin.targetNodeName
          ? `图钉 #${pin.index}：${pin.targetNodeName}`
          : `图钉 #${pin.index}`;

        return (
          <div key={pin.id}>
            {regionBox && (
              <div
                className={`wave-pin-region${isActive ? " is-active" : ""}`}
                style={{
                  left: `${regionBox.left}px`,
                  top: `${regionBox.top}px`,
                  width: `${regionBox.width}px`,
                  height: `${regionBox.height}px`,
                }}
              />
            )}
            <button
              type="button"
              className={`wave-pin-marker${isActive ? " is-active" : ""}${pin.prompt.trim() ? " has-prompt" : ""}`}
              style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
              aria-label={targetLabel}
              aria-pressed={isActive}
              title={targetLabel}
              data-tip={targetLabel}
              data-tip-desc={
                pin.prompt.trim() || "点击编辑此位置的局部修改指令"
              }
              data-tip-side="top"
              onPointerDown={stopPropagation}
              onClick={stopAndRun(() => onSelectPin(isActive ? null : pin.id))}
            >
              #{pin.index}
            </button>
          </div>
        );
      })}

      {/* Active Pin Inline Refinement Popover */}
      {activePin && activeScreen && (
        <div
          className="wave-pin-popover"
          role="dialog"
          aria-label={`编辑图钉 #${activePin.index} 批改意见`}
          style={{
            left: `${Math.max(12, activeScreen.x + 14)}px`,
            top: `${Math.max(54, activeScreen.y - 14)}px`,
          }}
          onPointerDown={stopPropagation}
          onClick={stopPropagation}
          onKeyDown={stopBubbleKeyDown}
          onKeyUp={stopPropagation}
        >
          <div className="wave-pin-popover-head">
            <div className="wave-pin-popover-badge">
              <span className="wave-pin-popover-num">#{activePin.index}</span>
              <span className="wave-pin-popover-target">
                #{activePin.index} · {activePin.targetNodeName || "画布区域"}
              </span>
            </div>
            <div className="wave-pin-popover-head-actions">
              <button
                type="button"
                className="wave-icon-btn"
                disabled={busy}
                aria-label="删除图钉"
                title="删除"
                data-tip="删除图钉"
                data-tip-desc="移除当前局部批改图钉"
                data-tip-side="top"
                onClick={() => onRemovePin(activePin.id)}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="wave-icon-btn"
                aria-label="收起图钉气泡"
                title="收起"
                data-tip="收起气泡"
                data-tip-desc="关闭当前批改气泡并保留图钉（Esc）"
                data-tip-side="top"
                onClick={() => onSelectPin(null)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            className="wave-pin-textarea"
            value={activePin.prompt}
            maxLength={MAX_PIN_PROMPT_CHARS}
            disabled={busy}
            placeholder="告诉 AI 如何修改这一处，如：把主按钮改成高对比圆角胶囊"
            aria-label={`图钉 #${activePin.index} 修改要求`}
            onChange={(ev) => onUpdatePinPrompt(activePin.id, ev.target.value)}
            onKeyDown={stopBubbleKeyDown}
            onKeyUp={stopPropagation}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              fontSize: 10,
              color:
                activePin.prompt.trim().length > MAX_PIN_PROMPT_CHARS
                  ? "var(--figma-danger, #f24822)"
                  : "var(--text-muted)",
            }}
          >
            {activePin.prompt.length}/{MAX_PIN_PROMPT_CHARS}
          </div>

          <div className="wave-pin-popover-foot">
            <button
              type="button"
              className="wave-b-btn-ghost wave-b-btn-sm"
              aria-label="退出图钉模式"
              title="退出图钉模式"
              data-tip="退出图钉模式"
              data-tip-desc="退出图钉模式并恢复常规画布操作"
              data-tip-side="bottom"
              onClick={onExitPinMode}
            >
              退出图钉模式
            </button>
            <button
              type="button"
              className="wave-b-btn-primary is-purple wave-b-btn-sm"
              disabled={busy}
              aria-label="发起局改"
              title="发起局改"
              data-tip="发起局改"
              data-tip-desc="提交当前图钉及全部批改点，由 AI 生成定点修改提案"
              data-tip-side="bottom"
              onClick={() => onSubmitPins(pins)}
            >
              <Send size={12} aria-hidden="true" />
              发起局改
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
