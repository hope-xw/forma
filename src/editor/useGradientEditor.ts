import { previewGeometry } from "../application/geometry-preview";
import { useRef, useLayoutEffect } from "react";
import type { DesignDocument, NodeStyle } from "../domain/document";
import { resolveNode } from "../domain/design-system";
import { isLocked } from "../domain/tree";
import type { EditorController } from "./useEditor";
import type { Operation } from "../domain/commands";

/** A gesture can replace or release only the exact preview document it published. */
export function useInspectorPreview(e: EditorController, scope: string) {
  const owned = useRef<DesignDocument | null>(null);
  const { setPreview, previewRef } = e;
  function cancel() {
    if (owned.current && owned.current === previewRef?.current)
      setPreview(null);
    owned.current = null;
  }
  useLayoutEffect(() => cancel, [scope, setPreview, previewRef]);
  const foreign = () =>
    Boolean(previewRef?.current && previewRef.current !== owned.current);
  const blocked =
    Boolean(e.previewRef?.current && e.doc !== e.committed) && foreign();
  function apply(operations: Operation[], preview = false) {
    if (
      foreign() ||
      (e.historyRef && e.historyRef.current.present !== e.committed)
    )
      return;
    if (preview) {
      const next = previewGeometry(e.committed, operations);
      owned.current = next;
      setPreview(next);
    } else {
      if (owned.current && owned.current !== previewRef?.current) {
        owned.current = null;
        return;
      }
      cancel();
      e.apply(operations);
    }
  }
  return {
    blocked,
    apply,
    cancel,
    owns: () => !!owned.current && owned.current === previewRef?.current,
  };
}

export type Gradient = NodeStyle["gradient"];

export type Edit = (value: Gradient, color: string) => Gradient;

export type GradientEditorProps = {
  editor: EditorController;
  placement?: "inline" | "header" | "body";
  onSelectKind?(kind: string): void;
};
export function useGradientEditor({
  editor: e,
  placement = "inline",
}: GradientEditorProps) {
  const scope = JSON.stringify([e.doc.id, e.selection]);
  const preview = useInspectorPreview(e, scope);
  const nodes = e.selected.map((n) => resolveNode(e.doc, n));
  if (
    !nodes.length ||
    nodes.some(
      (n) =>
        !n.vector?.fillFromStyle &&
        ["text", "vector", "group", "slice"].includes(n.type),
    )
  )
    return null;
  const locked = nodes.some((n) => isLocked(e.doc, n.id));
  const applyGradient = (change: Edit, previewing: boolean | undefined) =>
    e.attempt(() => {
      if (locked) return;
      const operations = nodes.map((n) => ({
        type: "update" as const,
        id: n.id,
        patch: {},
        style: { gradient: change(n.style.gradient, n.style.fill) },
      }));
      preview.apply(operations, previewing);
    });
  return { e, placement, scope, preview, nodes, locked, applyGradient };
}
import type { DesignSystem } from "../domain/design-system-schema";
import type { PaintChannel } from "./color-context";
type GradientKind = NonNullable<Gradient>["type"];

export type GradientControlsProps = {
  gradient: NodeStyle["gradient"];
  system?: DesignSystem;
  property?: "fill" | "stroke";
  disabled?: boolean;
  placement?: "inline" | "header" | "body";
  onSelectKind?(kind: string): void;
  update?(value: Gradient, preview?: boolean): void;
  apply?(change: Edit, preview?: boolean): void;
  cancelPreview?(): void;
  selection?: Gradient[];
  color: string;
};
export function useGradientControls({
  gradient,
  system,
  property = "fill",
  disabled = false,
  placement = "inline",
  update,
  onSelectKind,
  apply,
  cancelPreview,
  selection,
  color,
}: GradientControlsProps) {
  const edit = (change: Edit, preview = false) =>
    !disabled &&
    (apply
      ? apply(change, preview)
      : update!(change(gradient, color), preview));
  const all = selection ?? [gradient];
  const common = <T>(get: (g: Gradient) => T) =>
    all.every((g) => get(g) === get(gradient)) ? get(gradient) : undefined;
  const kind = common((g) => g?.type ?? "solid");
  const sharedStops = Math.min(...all.map((g) => g?.stops.length ?? 0));
  type Stop = NonNullable<Gradient>["stops"][number];
  const editStop = (index: number, patch: Partial<Stop>, preview = false) =>
    edit(
      (g) =>
        g && {
          ...g,
          stops: g.stops.map((s, i) => (i === index ? { ...s, ...patch } : s)),
        },
      preview,
    );

  function selectGradient(value: string) {
    if (disabled || !value) return;
    edit((g, baseColor) =>
      value === "solid"
        ? undefined
        : {
            type: value as GradientKind,
            angle: g?.angle ?? 135,
            stops: g?.stops ?? [
              { offset: 0, color: baseColor, opacity: 1 },
              { offset: 1, color: "#9383ff", opacity: 1 },
            ],
          },
    );
    onSelectKind?.(value);
  }
  function setAngle(angle: number) {
    edit(
      (g) =>
        g && {
          ...g,
          angle,
          linearProjection: undefined,
          paintTransform: undefined,
        },
    );
  }
  function setStopColor(
    index: number,
    color: string,
    opacity: number,
    channel: PaintChannel,
  ) {
    editStop(index, {
      ...(channel !== "alpha" && { color, variableId: undefined }),
      ...(channel !== "color" && { opacity }),
    });
  }
  function previewStop(
    index: number,
    color: string,
    opacity: number,
    channel: PaintChannel,
  ) {
    editStop(
      index,
      channel === "alpha" ? { opacity } : { color, variableId: undefined },
      true,
    );
  }
  function setStopVariable(index: number, value: string) {
    editStop(index, { variableId: value || undefined });
  }
  function setOffset(index: number, value: number) {
    editStop(index, { offset: value / 100 });
  }
  function removeStop(index: number) {
    edit((g) => g && { ...g, stops: g.stops.filter((_, i) => i !== index) });
  }
  function addStop() {
    edit(
      (g, baseColor) =>
        g && {
          ...g,
          stops: [...g.stops, { offset: 0.5, color: baseColor, opacity: 1 }],
        },
    );
  }

  return {
    gradient,
    system,
    disabled,
    placement,
    cancelPreview,
    all,
    common,
    kind,
    sharedStops,
    selectGradient,
    setAngle,
    setStopColor,
    setStopVariable,
    setOffset,
    removeStop,
    addStop,
    previewStop,
    property,
  };
}
