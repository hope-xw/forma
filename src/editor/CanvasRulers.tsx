import { stopPropagation } from "./react-events";
import { useCanvasRulers, strip, type Props } from "./useCanvasRulers";
import type { Guide } from "../domain/document";

function rulerPosition(axis: Guide["axis"], value: number) {
  return `calc(var(--ruler-${axis}) + ${value} * var(--ruler-unit))`;
}

export function CanvasRulers(props: Props) {
  const {
    moveGuide,
    cancelGuide,
    handleGuideKeys,
    selection,
    surface,
    horizontalTicks,
    verticalTicks,
    size,
    moving,
    start,
    cancel,
    end,
    visible,
  } = useCanvasRulers(props);

  return (
    <div
      className="canvas-rulers"
      ref={surface}
      tabIndex={-1}
      onPointerMove={moveGuide}
      onPointerUp={end}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={cancelGuide}
    >
      {visible.map((g) => (
        <button
          type="button"
          className={"ruler-guide guide-" + g.axis}
          key={g.id}
          data-guide-id={g.id}
          data-guide-value={g.value}
          aria-label={(g.axis === "x" ? "垂直" : "水平") + "辅助线 " + g.value}
          title={g.value + " px"}
          style={
            g.axis === "x"
              ? { left: rulerPosition("x", g.value) }
              : { top: rulerPosition("y", g.value) }
          }
          onPointerDown={(ev) => start(ev, g.axis, g)}
          onDoubleClick={stopPropagation}
          onKeyDown={(ev) => handleGuideKeys(g, ev)}
        />
      ))}
      {(["x", "y"] as const).map((axis) => {
        const horizontal = axis === "x";
        return (
          <svg
            key={axis}
            className={"ruler-strip strip-" + axis}
            aria-label={horizontal ? "水平标尺" : "垂直标尺"}
            width={horizontal ? "100%" : strip}
            height={horizontal ? strip : "100%"}
            onPointerDown={(ev) => start(ev, horizontal ? "y" : "x")}
          >
            {selection && (
              <rect
                className="ruler-selection"
                pointerEvents="none"
                style={{
                  x: horizontal ? rulerPosition("x", selection.x) : 0,
                  y: horizontal ? 0 : rulerPosition("y", selection.y),
                  width: horizontal
                    ? `calc(${selection.width} * var(--ruler-unit))`
                    : strip,
                  height: horizontal
                    ? strip
                    : `calc(${selection.height} * var(--ruler-unit))`,
                }}
                fill="var(--forma-selection)"
                opacity={0.28}
              />
            )}
            <g
              ref={horizontal ? horizontalTicks : verticalTicks}
              transform={horizontal ? undefined : "translate(20 0) rotate(90)"}
            >
              <path />
            </g>
          </svg>
        );
      })}
      <span className="ruler-origin" aria-hidden="true" />
      {moving && (
        <output
          className="guide-position"
          style={
            moving.axis === "x"
              ? {
                  top: 24,
                  left: `clamp(24px, ${rulerPosition("x", moving.value)} + 5px, ${size.width - 56}px)`,
                }
              : {
                  left: 24,
                  top: `clamp(24px, ${rulerPosition("y", moving.value)} + 5px, ${size.height - 22}px)`,
                }
          }
        >
          {moving.value} px
        </output>
      )}
    </div>
  );
}
