import {
  useAutoLayoutHandles,
  type AutoLayoutHandlesProps,
  handleId,
  screenRect,
  isHorizontal,
} from "./useAutoLayoutHandles";
import { Fragment } from "react";
import type { PaddingSide } from "../application/canvas-handles";
export { type AutoLayoutHandlesProps } from "./useAutoLayoutHandles";

const sideNames: Record<PaddingSide, string> = {
  top: "上",
  right: "右",
  bottom: "下",
  left: "左",
};

export function AutoLayoutHandles(props: AutoLayoutHandlesProps) {
  const model = useAutoLayoutHandles(props);
  if (!model) return null;
  const { zoom, active, handleEvents, hits, held, activeId, handles, missing } =
    model;

  return (
    <>
      {handles.map((spec) => {
        const id = handleId(spec);
        const padding = "side" in spec;
        const kind = padding ? "padding" : "gap";
        const horizontal = isHorizontal(spec);
        const lit = padding
          ? (active?.affectedSides?.includes(spec.side) ?? activeId === id)
          : spec !== missing && activeId?.startsWith("gap-");
        const label = padding ? sideNames[spec.side] + "内边距" : "子项间距";
        const band = screenRect(spec.bandRect, zoom);
        // The coloured band shows the actual dimension, even at zero. The independent
        // hit area stays reachable inside the selection, clear of the outer resize edge.
        const hit = hits.get(id);
        // Keep a captured target mounted through reflow, even when its grip no longer fits.
        if (!hit && (!held || handleId(held) !== id)) return null;
        const point = hit
          ? { x: hit.left + hit.width / 2, y: hit.top + hit.height / 2 }
          : { x: spec.handlePoint.x * zoom, y: spec.handlePoint.y * zoom };
        return (
          <Fragment key={id}>
            <span
              aria-hidden="true"
              className={
                "autolayout-" + kind + "-band" + (lit ? " is-active" : "")
              }
              style={band}
            />
            <button
              type="button"
              className={`autolayout-${kind}-zone autolayout-${kind}-handle${lit ? " is-active" : ""}`}
              data-testid={"autolayout-" + id}
              aria-label={
                padding
                  ? `画布${label}手柄`
                  : `画布子项间距手柄 ${spec.index + 1}`
              }
              title={label}
              data-tip={label}
              data-tip-side="bottom"
              data-tip-desc={
                padding
                  ? "向内拖动增加内边距，⌥ 对称，⌥⇧ 四边同步"
                  : "沿布局方向拖动，所有子项间距同步调整"
              }
              data-tip-kbd="⇧ 4px"
              style={{
                ...(hit ?? { width: 0, height: 0 }),
                opacity: hit ? undefined : 0,
                pointerEvents: hit ? undefined : "none",
                cursor: horizontal ? "ns-resize" : "ew-resize",
              }}
              {...handleEvents(spec)}
            >
              <span
                className={
                  "autolayout-handle-bar " +
                  (horizontal ? "horizontal" : "vertical")
                }
                aria-hidden="true"
              />
            </button>
            {held && activeId === id && (
              <span
                className="autolayout-spacing-badge"
                data-testid="autolayout-spacing-badge"
                style={{ left: point.x + 10, top: point.y + 10 }}
              >
                {active?.label}
              </span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
