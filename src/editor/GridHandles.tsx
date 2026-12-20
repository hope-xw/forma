import { stopPropagation } from "./react-events";
import {
  type GridHandlesProps,
  useGridHandles,
  type Axis,
} from "./useGridHandles";

export function GridHandles(props: GridHandlesProps) {
  const {
    startTrackResize,
    zoom,
    gesture,
    cancel,
    grid,
    box,
    inset,
    narrow,
    move,
    rowGap,
    finishGridDrag,
    startGridDrag,
  } = useGridHandles(props);

  let y = 0;
  const handle = (axis: Axis, index: number, end: number, size: number) => {
    const col = axis === "column";
    const label = "拖动调整第 " + (index + 1) + (col ? " 列宽" : " 行高");
    return (
      <button
        key={axis + index}
        className={"grid-track-handle " + axis}
        style={
          col
            ? { left: (inset.left + end) * zoom, top: 9 }
            : { top: (inset.top + end) * zoom, left: 9 }
        }
        aria-label={label}
        data-tip={label}
        data-tip-desc={
          Math.round(size) + " px · 拖动后固定尺寸，方向键微调，Esc 取消"
        }
        onPointerDown={(ev) => startTrackResize(axis, index, size, ev)}
        onDoubleClick={stopPropagation}
        onPointerMove={move}
        onPointerUp={finishGridDrag}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onKeyDown={(ev) => startGridDrag(col, axis, index, size, ev)}
      >
        {gesture.current?.axis === axis && gesture.current.index === index && (
          <span>{Math.round(size)} px</span>
        )}
      </button>
    );
  };

  return (
    <>
      {!narrow &&
        grid.starts
          .slice(1, -1)
          .map((end, i) =>
            handle(
              "column",
              i,
              end - grid.gap,
              end - grid.starts[i] - grid.gap,
            ),
          )}
      {grid.heights.slice(0, 64).map((h, i) => {
        y += h + rowGap;
        return y - rowGap < box.height - inset.top - 1
          ? handle("row", i, y - rowGap, h)
          : null;
      })}
    </>
  );
}
