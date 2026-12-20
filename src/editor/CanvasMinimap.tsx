import { consumeEvent, stopPropagation } from "./react-events";
import {
  useExpandedMinimap,
  type CanvasMinimapProps,
} from "./useCanvasMinimap";
import { Maximize, X } from "./icons";
export { type CanvasMinimapProps } from "./useCanvasMinimap";

export { minimapViewBox } from "./useCanvasMinimap";

export { minimapGrabOffset, panMinimapWithKey } from "./useCanvasMinimap";
export function CanvasMinimap(props: CanvasMinimapProps) {
  return props.expanded ? <ExpandedMinimap {...props} /> : null;
}

function ExpandedMinimap(props: CanvasMinimapProps) {
  const {
    handleMinimapKeys,
    beginNavigation,
    dragNavigation,
    onToggleExpanded,
    onFitAll,
    boardCount,
    canvasRef,
    end,
  } = useExpandedMinimap(props);

  return (
    <div
      className="canvas-minimap"
      data-testid="canvas-minimap"
      role="group"
      aria-label="小地图"
      onPointerDown={stopPropagation}
      onPointerMove={stopPropagation}
      onPointerUp={stopPropagation}
      onPointerCancel={stopPropagation}
      onClick={stopPropagation}
      onDoubleClick={stopPropagation}
      onContextMenu={consumeEvent}
    >
      <div className="canvas-minimap-header">
        <strong>小地图</strong>
        <span className="canvas-minimap-count">{boardCount} 画板</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="适应全部"
          data-tip="适应全部"
          data-tip-kbd="⇧1"
          onClick={onFitAll}
        >
          <Maximize size={12} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="收起小地图"
          data-tip="收起小地图"
          data-tip-kbd="⇧M"
          onClick={onToggleExpanded}
        >
          <X size={13} />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="当前页画布缩略图，可使用方向键平移画布或按 0 适应全部"
        role="application"
        tabIndex={0}
        onKeyDown={handleMinimapKeys}
        onPointerDown={beginNavigation}
        onPointerMove={dragNavigation}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onDoubleClick={onFitAll}
      />
    </div>
  );
}
