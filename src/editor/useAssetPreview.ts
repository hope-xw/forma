import { useRef, useState } from "react";
import { supportsLiquidGlass } from "../domain/liquid-glass";
import type { ComponentVariant } from "../domain/library-schema";
export function hasGlass(variant: ComponentVariant) {
  // Component snapshots from the earlier mobile library only carry the blur.
  const legacy = variant.nodes.some(
    (n) => n.id === "root" && n.variableModes?.["mobile-appearance"],
  );
  return variant.nodes.some(
    (n) =>
      (n.style.liquidGlass?.visible ??
        (legacy && !n.style.suppressLegacyGlass && n.style.backdropBlur)) &&
      supportsLiquidGlass(n),
  );
}

export function useGlassStage(compare: (active: boolean) => void) {
  const [pattern, setPattern] = useState("surf");
  const [offset, setOffset] = useState(0);
  const anchor = useRef({ clientX: 0, offset: 0 });
  const move = (x: number) =>
    setOffset(Math.max(-100, Math.min(100, Math.round(x))));
  const draggable = pattern !== "plain";
  const backgroundEvents: React.HTMLAttributes<HTMLDivElement> = {
    onPointerDown(e) {
      if (!draggable || e.button !== 0 || !e.isPrimary) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      anchor.current = { clientX: e.clientX, offset };
    },
    onPointerMove(e) {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const start = anchor.current;
      move(
        start.offset +
          ((e.clientX - start.clientX) * 400) / e.currentTarget.clientWidth,
      );
    },
    onDoubleClick: () => move(0),
    onKeyDown(e) {
      const steps: Record<string, number> = {
        ArrowLeft: offset - 10,
        ArrowDown: offset - 10,
        ArrowUp: offset + 10,
        ArrowRight: offset + 10,
        Home: -100,
        End: 100,
      };
      if (!Object.hasOwn(steps, e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      move(steps[e.key]);
    },
  };
  const compareEvents: React.HTMLAttributes<HTMLButtonElement> = {
    onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return;
      // In WebKit the mouse default would blur a keyboard-focused button
      // during the same press and end the comparison before pointerup.
      e.preventDefault();
      e.currentTarget.focus({ preventScroll: true });
      e.currentTarget.setPointerCapture(e.pointerId);
      compare(true);
    },
    onPointerUp: () => compare(false),
    onLostPointerCapture: () => compare(false),
    onPointerCancel: () => compare(false),
    onKeyDown(e) {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      compare(true);
    },
    onKeyUp(e) {
      if (e.key === " " || e.key === "Enter") compare(false);
    },
    onBlur: () => compare(false),
  };

  const selectPattern = (id: string) => {
    setPattern(id);
    move(0);
  };
  return {
    pattern,
    offset,
    draggable,
    backgroundEvents,
    compareEvents,
    selectPattern,
  };
}
