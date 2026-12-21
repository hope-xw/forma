import { visibleBaseFill } from "../domain/symbol-background";
import { useContext, useMemo, useRef, useState } from "react";
import { resolveNode } from "../domain/design-system";
import { FileColorContext } from "./color-context";
import { subtreeIds, isLocked, isVisible } from "../domain/tree";
import type { EditorController } from "./useEditor";
import type { Operation } from "../domain/commands";

type Slot =
  | { id: string; kind: "fill" | "stroke" | "color"; variableName?: string }
  | { id: string; kind: "tint" }
  | { id: string; kind: "paint" | "strokePaint"; index: number }
  | {
      id: string;
      kind: "gradientStop";
      index: number;
      paintIndex?: number;
      stroke?: boolean;
    }
  | { id: string; kind: "vectorFill" | "vectorStroke"; index: number }
  | { id: string; kind: "shadow" | "textRun"; index: number };

export type SelectionColorsProps = { editor: EditorController };
export function useSelectionColors({ editor }: SelectionColorsProps) {
  const profile = useContext(FileColorContext);
  const [open, setOpen] = useState(false);
  const activeSlot = useRef<string | null>(null);
  const previewBlocked = Boolean(
    editor.previewRef?.current && editor.doc !== editor.committed,
  );
  const palette = useMemo(() => {
    const result = new Map<string, Slot[]>();
    if (!open) return result;
    const included = subtreeIds(editor.doc, editor.selection);
    const sys = editor.doc.designSystem;
    for (const layer of editor.doc.nodes) {
      if (!included.has(layer.id) || isLocked(editor.doc, layer.id)) continue;
      const n = visibleBaseFill(resolveNode(editor.doc, layer)),
        s = n.style;
      const add = (color: string | undefined, slot: Slot) => {
        if (!color) return;
        const id = color.toLowerCase();
        const items = result.get(id) ?? [];
        items.push(slot);
        result.set(id, items);
      };
      if (s.tint && s.tint.opacity > 0 && isVisible(editor.doc, layer.id))
        add(s.tint.color, { id: n.id, kind: "tint" });
      const styleVectorFill =
        n.vector?.fillFromStyle &&
        n.vector.paths.some(
          (p) =>
            p.fill && !p.fillColor && p.opacity !== 0 && p.fillOpacity !== 0,
        );
      const paintsSurface = !n.vector?.fillFromStyle || styleVectorFill;
      if (
        (styleVectorFill || !["group", "text", "vector"].includes(n.type)) &&
        !s.gradient &&
        s.fillOpacity !== 0
      ) {
        const varId = layer.variableBindings?.fill;
        add(
          n.fillToken
            ? (editor.doc.tokens[n.fillToken]?.value ?? s.fill)
            : s.fill,
          {
            id: n.id,
            kind: "fill",
            variableName: varId ? sys?.variables[varId]?.name : undefined,
          },
        );
      }
      if (paintsSurface && s.gradient && s.fillOpacity !== 0) {
        s.gradient.stops.forEach((stop, index) =>
          add(stop.color, { id: n.id, kind: "gradientStop", index }),
        );
      }
      s.shadows?.forEach((shadow, index) => {
        if (shadow.visible !== false)
          add(shadow.color, { id: n.id, kind: "shadow", index });
      });
      for (const kind of ["paints", "strokePaints"] as const) {
        if (kind === "paints" && !paintsSurface) continue;
        if (kind === "strokePaints" && s.strokeVisible === false) continue;
        s[kind]?.forEach((paint, index) => {
          if (!paint.visible || paint.opacity === 0) return;
          if (paint.gradient)
            paint.gradient.stops.forEach((stop, stopIndex) =>
              add(stop.color, {
                id: n.id,
                kind: "gradientStop",
                index: stopIndex,
                paintIndex: index,
                stroke: kind === "strokePaints",
              }),
            );
          else
            add(paint.color, {
              id: n.id,
              kind: kind === "strokePaints" ? "strokePaint" : "paint",
              index,
            });
        });
      }
      if (n.type === "vector" && n.vector) {
        let usesLayerColor = false;
        n.vector.paths.forEach((p, index) => {
          if (p.opacity === 0) return;
          if (p.fill && p.fillOpacity !== 0) {
            if (p.fillColor)
              add(p.fillColor, { id: n.id, kind: "vectorFill", index });
            else if (!n.vector!.fillFromStyle) usesLayerColor = true;
          }
          if (p.strokeWidth && p.strokeOpacity !== 0) {
            if (p.strokeColor)
              add(p.strokeColor, { id: n.id, kind: "vectorStroke", index });
            else usesLayerColor = true;
          }
        });
        if (usesLayerColor) {
          const varId = layer.variableBindings?.color;
          add(s.color, {
            id: n.id,
            kind: "color",
            variableName: varId ? sys?.variables[varId]?.name : undefined,
          });
        }
      } else if (n.type === "text" || n.text) {
        const varId = layer.variableBindings?.color;
        add(s.color, {
          id: n.id,
          kind: "color",
          variableName: varId ? sys?.variables[varId]?.name : undefined,
        });
      }
      if (n.textRuns?.length) {
        n.textRuns.forEach((run, index) => {
          if (run.style.color)
            add(run.style.color, { id: n.id, kind: "textRun", index });
        });
      }
      if (
        !s.strokePaints?.length &&
        (s.strokeWidth || Object.values(s.strokeSides ?? {}).some(Boolean)) &&
        s.strokeVisible !== false &&
        s.strokeOpacity !== 0
      ) {
        const varId = layer.variableBindings?.stroke;
        add(s.stroke ?? s.color, {
          id: n.id,
          kind: "stroke",
          variableName: varId ? sys?.variables[varId]?.name : undefined,
        });
      }
    }
    return result;
  }, [editor.doc, editor.selection, open]);

  const entries = [...palette.entries()];

  function replaceColor(oldColor: string, nextColor: string, slots: Slot[]) {
    if (
      previewBlocked ||
      editor.previewRef?.current ||
      nextColor.toLowerCase() === oldColor
    )
      return;
    const updates = new Map<string, Extract<Operation, { type: "update" }>>();
    const byId = new Map(editor.doc.nodes.map((n) => [n.id, n]));
    for (const slot of slots) {
      const layer = byId.get(slot.id);
      if (!layer) continue;
      const op = updates.get(slot.id) ?? {
        type: "update" as const,
        id: slot.id,
        patch: {},
        style: {},
      };
      if (
        slot.kind === "fill" ||
        slot.kind === "stroke" ||
        slot.kind === "color"
      ) {
        op.style = { ...op.style, [slot.kind]: nextColor };
        if (slot.kind === "fill")
          op.patch = { ...op.patch, fillToken: undefined };
      } else if (slot.kind === "tint") {
        const tint = resolveNode(editor.doc, layer).style.tint;
        if (tint)
          op.style = { ...op.style, tint: { ...tint, color: nextColor } };
      } else if (slot.kind === "paint" || slot.kind === "strokePaint") {
        const stack = slot.kind === "strokePaint" ? "strokePaints" : "paints";
        const paints = [
          ...(op.style?.[stack] ??
            resolveNode(editor.doc, layer).style[stack] ??
            []),
        ];
        if (paints[slot.index]) {
          paints[slot.index] = {
            ...paints[slot.index],
            color: nextColor,
            colorVariableId: undefined,
          };
          op.style = { ...op.style, [stack]: paints };
        }
      } else if (slot.kind === "gradientStop") {
        const style = resolveNode(editor.doc, layer).style;
        const stack = slot.stroke ? "strokePaints" : "paints";
        const paints = op.style?.[stack] ?? style[stack];
        const grad =
          slot.paintIndex === undefined
            ? (op.style?.gradient ?? style.gradient)
            : paints?.[slot.paintIndex].gradient;
        if (!grad) continue;
        const gradient = {
          ...grad,
          stops: grad.stops.map((stop, i) =>
            i === slot.index
              ? { ...stop, color: nextColor, variableId: undefined }
              : stop,
          ),
        };
        if (slot.paintIndex === undefined) op.style = { ...op.style, gradient };
        else
          op.style = {
            ...op.style,
            [stack]: paints?.map((paint, i) =>
              i === slot.paintIndex ? { ...paint, gradient } : paint,
            ),
          };
      } else if (
        (slot.kind === "vectorFill" || slot.kind === "vectorStroke") &&
        layer.vector
      ) {
        const vec = op.patch.vector ?? layer.vector;
        const paths = vec.paths.map((p, idx) =>
          idx === slot.index
            ? {
                ...p,
                [slot.kind === "vectorFill" ? "fillColor" : "strokeColor"]:
                  nextColor,
              }
            : p,
        );
        op.patch = { ...op.patch, vector: { ...vec, paths } };
      } else if (slot.kind === "shadow") {
        const shadows =
          op.style?.shadows ?? resolveNode(editor.doc, layer).style.shadows;
        op.style = {
          ...op.style,
          shadows: shadows?.map((shadow, i) =>
            i === slot.index ? { ...shadow, color: nextColor } : shadow,
          ),
        };
      } else if (slot.kind === "textRun" && layer.textRuns) {
        const runs = (op.patch.textRuns ?? layer.textRuns).map((r, idx) =>
          idx === slot.index
            ? { ...r, style: { ...r.style, color: nextColor } }
            : r,
        );
        op.patch = { ...op.patch, textRuns: runs };
      }
      updates.set(slot.id, op);
    }
    editor.attempt(() => editor.apply([...updates.values()]));
  }
  const selectMatches = (ids: string[]) => editor.setSelection(ids);
  function updateSelectedColor(
    rowKey: string,
    color: string,
    slots: Slot[],
    value: string,
  ) {
    activeSlot.current = rowKey;
    replaceColor(color, value, slots);
  }
  return {
    updateSelectedColor,
    selectMatches,
    profile,
    open,
    setOpen,
    activeSlot,
    previewBlocked,
    entries,
  };
}
