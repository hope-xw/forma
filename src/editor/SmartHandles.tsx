import { stopPropagation } from "./react-events";
import { type SmartHandlesProps, useSmartHandles } from "./useSmartHandles";
import { transform } from "../domain/transforms";
export function SmartHandles(props: SmartHandlesProps) {
  const model = useSmartHandles(props);
  if (!model) return null;
  const {
    grid,
    viewport,
    matrix,
    places,
    begin,
    move,
    end,
    cancelPointer,
    startSpacingDrag,
  } = model;

  function handle(
    type: "item" | "gapX" | "gapY",
    index: number,
    x: number,
    y: number,
    label: string,
  ) {
    const p = transform(matrix, { x, y });
    return (
      <button
        key={type + index}
        className={"smart-handle smart-" + type}
        aria-label={label}
        title={label}
        style={{
          left: viewport.x + p.x * viewport.zoom,
          top: viewport.y + p.y * viewport.zoom,
        }}
        onPointerDown={(ev) => begin(ev, type, index)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
        onDoubleClick={stopPropagation}
        onKeyDown={(ev) => startSpacingDrag(type, index, ev)}
      />
    );
  }

  return (
    <>
      {places.map((p, i) =>
        handle(
          "item",
          i,
          p.x + p.box.width / 2,
          p.y + p.box.height / 2,
          "重排 " + p.node.name,
        ),
      )}
      {grid.columns > 1 &&
        handle(
          "gapX",
          0,
          (places[0].x + places[0].box.width + places[1].x) / 2,
          places[0].y + places[0].box.height / 2,
          "拖动水平间距",
        )}
      {places.length > grid.columns &&
        handle(
          "gapY",
          0,
          places[0].x + places[0].box.width / 2,
          (places[0].y + places[0].box.height + places[grid.columns].y) / 2,
          "拖动垂直间距",
        )}
    </>
  );
}
