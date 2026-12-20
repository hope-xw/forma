import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import type { DesignDocument } from "../domain/document";
import type { Operation } from "../domain/commands";
import { layoutBounds, union } from "../domain/geometry";
import { instanceAncestor, isLocked, selectionRoots } from "../domain/tree";
import { planScaleSelection, type ScaleAnchor } from "../domain/scale-tool";
import { commitEditorOperations } from "../application/geometry-preview";

export interface ScalePanelProps {
  document: DesignDocument;
  selectedIds: string[];
  previewBlocked?: boolean;
  onApplyOperations(ops: Operation[]): void;
  onExitScale(): void;
}

export const MIN_FACTOR = 0.01;

export const MAX_FACTOR = 100;

function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded);
}

function selectionBox(document: DesignDocument, ids: string[]) {
  const bounds = layoutBounds(document);
  return union(ids.flatMap((id) => bounds.get(id) ?? []));
}

export function useScalePanel({
  document,
  selectedIds,
  previewBlocked = false,
  onApplyOperations,
  onExitScale,
}: ScalePanelProps) {
  type ScaleField = "factor" | "width" | "height";
  const [draft, setDraft] = useState<{
    field: ScaleField;
    raw: string;
    error?: string;
  }>({
    field: "factor",
    raw: "1",
  });
  const [anchor, setAnchor] = useState<ScaleAnchor>("tl");

  const { baseBox, scalableIds, lockedOnly } = useMemo(() => {
    const roots = selectionRoots(document, selectedIds);
    const editable = roots.filter(
      (n) => !isLocked(document, n.id) && !instanceAncestor(document, n.id),
    );
    const scalableIds = editable.map((n) => n.id);
    return {
      baseBox: selectionBox(
        document,
        editable.length ? scalableIds : roots.map((n) => n.id),
      ),
      scalableIds,
      lockedOnly: roots.length > 0 && editable.length === 0,
    };
  }, [document, selectedIds]);

  const baseW = baseBox?.width ?? 0;
  const baseH = baseBox?.height ?? 0;
  const selectionKey = selectedIds.join(",");
  const resetDraft = (error?: string) =>
    setDraft({ field: "factor", raw: "1", error });
  useEffect(() => resetDraft(), [selectionKey, baseW, baseH]);

  // Single-layer geometry is stored at two decimals in the domain's 1–10000 px range.
  const single = scalableIds.length === 1;
  const dimension = (base: number, factor: number) => {
    if (factor === 1) return fmt(base);
    const value = base * factor;
    return fmt(
      single && draft.field !== "factor"
        ? Math.max(1, Math.min(10000, value))
        : value,
    );
  };
  const minDimension = (base: number) =>
    Math.max(single ? 1 : 0, base * MIN_FACTOR);
  const maxDimension = (base: number) =>
    Math.min(single ? 10000 : Infinity, base * MAX_FACTOR);
  const parsed = Number(draft.raw);
  const base = draft.field === "width" ? baseW : baseH;
  const factor = draft.field === "factor" ? parsed : parsed / base;
  const validFactor =
    Number.isFinite(factor) && factor >= MIN_FACTOR && factor <= MAX_FACTOR;
  const validDrafts =
    validFactor &&
    (draft.field === "factor" ||
      (parsed >= minDimension(base) &&
        parsed <= maxDimension(base) &&
        parsed === Number(dimension(base, factor))));
  const draftError =
    draft.error ??
    (validDrafts
      ? undefined
      : draft.field === "factor"
        ? `倍率须在 ${MIN_FACTOR}–${MAX_FACTOR} 倍之间`
        : `目标${draft.field === "width" ? "宽度" : "高度"}须在 ${minDimension(base)}–${maxDimension(base)} px 范围内，最多两位小数`);
  const factorDraft =
    draft.field === "factor"
      ? draft.raw
      : Number.isFinite(factor) && factor > 0
        ? String(factor)
        : "";
  const derivedDimension = (field: "width" | "height", size: number) =>
    draft.field === field
      ? draft.raw
      : validFactor
        ? dimension(size, factor)
        : "";
  const widthDraft = derivedDimension("width", baseW);
  const heightDraft = derivedDimension("height", baseH);
  const canApply =
    !previewBlocked &&
    validDrafts &&
    Boolean(baseBox) &&
    scalableIds.length > 0 &&
    Math.abs(factor - 1) >= 1e-4;

  const applyScale = () => {
    if (!canApply) return;
    let ops: Operation[];
    try {
      ops = planScaleSelection(document, selectedIds, factor, anchor);
      if (!ops.length) return;
      const result = commitEditorOperations(document, ops, document.revision);
      const box = selectionBox(result, scalableIds);
      if (
        !box ||
        Number(fmt(box.width)) !== Number(widthDraft) ||
        Number(fmt(box.height)) !== Number(heightDraft)
      ) {
        resetDraft(
          "当前布局或图层尺寸限制无法达到目标尺寸" +
            (box ? `，实际可得 ${fmt(box.width)} × ${fmt(box.height)} px` : ""),
        );
        return;
      }
    } catch (error) {
      resetDraft(error instanceof Error ? error.message : "无法应用此目标尺寸");
      return;
    }
    onApplyOperations(ops);
    resetDraft();
  };

  const finishKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") resetDraft();
      else if (!validDrafts) resetDraft(draftError);
      else applyScale();
    }
  };
  const restoreInvalid = () => {
    if (!validDrafts) resetDraft(draftError);
  };
  return {
    previewBlocked,
    onExitScale,
    draft,
    setDraft,
    anchor,
    setAnchor,
    baseBox,
    lockedOnly,
    baseW,
    baseH,
    minDimension,
    maxDimension,
    factor,
    validDrafts,
    draftError,
    factorDraft,
    widthDraft,
    heightDraft,
    canApply,
    applyScale,
    finishKey,
    restoreInvalid,
  };
}
