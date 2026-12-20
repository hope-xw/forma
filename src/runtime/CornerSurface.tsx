import type { ReactNode } from "react";
import type { splitCornerSurface } from "./corner-surface";
export * from "./corner-surface";

// CSS variables can be calc() expressions. Let the layout engine resolve
// them in the layer's own scope. The zero-sized wrapper cannot affect flow
// or scrolling. ResizeObserver subscribes only to responsive surfaces.
export function cornerProbes(sizes?: (number | string)[]) {
  if (!sizes) return null;
  return (
    <span
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: 0,
        height: 0,
        overflow: "hidden",
        visibility: "hidden",
        pointerEvents: "none",
      }}
    >
      {sizes.map((width, i) => (
        <span
          data-corner-measure=""
          key={i}
          style={{ position: "absolute", width, height: 1 }}
        />
      ))}
    </span>
  );
}

export function paintCorners(
  surface: ReturnType<typeof splitCornerSurface>,
  backdrop: ReactNode,
  content: ReactNode,
) {
  if (!surface)
    return (
      <>
        {backdrop}
        {content}
      </>
    );
  const { face, stroke, wrap, outside, inside } = surface;
  const inner = inside && (
    <span data-corner-shadow="inset" aria-hidden="true" style={inside} />
  );
  return (
    <>
      {outside && (
        <span data-corner-shadow="outer" aria-hidden="true" style={outside} />
      )}
      {wrap ? (
        <div data-corner-face="" style={face}>
          {backdrop}
          {inner}
          {content}
        </div>
      ) : (
        <span data-corner-face="" aria-hidden="true" style={face}>
          {backdrop}
          {inner}
        </span>
      )}
      {stroke && (
        <span data-corner-stroke="" aria-hidden="true" style={stroke} />
      )}
      {!wrap && content}
    </>
  );
}
