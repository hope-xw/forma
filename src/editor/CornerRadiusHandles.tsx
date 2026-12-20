import {
  useCornerRadiusHandles,
  type CornerRadiusHandlesProps,
} from "./useCornerRadiusHandles";
import { Fragment } from "react";
import type { CornerKey } from "../application/canvas-handles";
export { type CornerRadiusHandlesProps } from "./useCornerRadiusHandles";

export { arrowIncrement } from "./useCornerRadiusHandles";

export { useCanvasHandleDrag } from "./useCornerRadiusHandles";

const cornerNames: Record<CornerKey, string> = {
  tl: "左上",
  tr: "右上",
  br: "右下",
  bl: "左下",
};
const cornerHint = "⌥ 单角 · ⇧ 4px";

export function CornerRadiusHandles(props: CornerRadiusHandlesProps) {
  const model = useCornerRadiusHandles(props);
  if (!model) return null;
  const { zoom, handles, activeHandle, handleEvents } = model;

  return (
    <>
      {handles.map((spec) => {
        const { corner, localPoint } = spec;

        const name = cornerNames[corner];
        const label = name + "圆角";
        const active = activeHandle?.target.corner === corner;
        return (
          <Fragment key={corner}>
            <button
              type="button"
              className={"corner-radius-handle" + (active ? " is-active" : "")}
              data-testid={"corner-handle-" + corner}
              aria-label={`画布${label}手柄`}
              title={label}
              data-tip={label}
              data-tip-desc="拖动调整四角，方向键微调，Esc 取消"
              data-tip-kbd={cornerHint}
              data-tip-side="bottom"
              style={{ left: localPoint.x * zoom, top: localPoint.y * zoom }}
              {...handleEvents(spec, name)}
            />
            {active && (
              <span
                className="corner-radius-badge"
                data-testid="corner-radius-badge"
                title={cornerHint}
                aria-label={activeHandle?.label + " · " + cornerHint}
                style={{
                  left: localPoint.x * zoom + 10,
                  top: localPoint.y * zoom + 10,
                }}
              >
                {activeHandle?.label}
              </span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
