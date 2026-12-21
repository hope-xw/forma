import { usePanelIntent } from "./usePanelIntent";
import {
  cornerCurve,
  cornerRadii,
  customSmoothing,
  supportsCornerCurve,
  type CornerCurve,
} from "../domain/smooth-corners";
import { glassControls } from "./inspector-glass";
import { listenAll } from "./events";
import {
  fillProperty,
  numberEdit,
  paintEdit,
  contrastBackground,
  type PaintProperty,
} from "../application/inspector-edits";
import { validFontSettings } from "../domain/font-settings";
import { useRangeGesture } from "./useRangeGesture";
import { localMasters } from "../domain/component-masters";
import {
  getAlignEligibility,
  isEditActionEnabled,
  type ActionId,
} from "./actions";
import { maxLayerDimension } from "../domain/document-limits";
import { saveRules } from "../domain/layout-breakpoints";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { findLayer, childrenOf } from "../domain/scene-index";
import {
  flow,
  flowGap,
  gridSettings,
  sizingMode,
  modeKey,
  type Axis,
  type SizeMode,
} from "../domain/sizing";
import { arrangeGrid } from "../domain/smart-selection";
import { layoutBounds } from "../domain/geometry";
import { selectedGroups } from "../domain/group-resize";
import type { Operation } from "../domain/commands";
import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import {
  instanceAncestor,
  isLocked,
  instanceOwner,
  instanceGeometryKeys,
  subtreeIds,
} from "../domain/tree";
import { useAnchoredPopover } from "./useAnchoredPopover";
import { resolveNode } from "../domain/design-system";
import { useGestureEditor, type EditorController } from "./useEditor";
import type { PaintChannel } from "./color-context";
import type { BooleanOperation } from "../domain/boolean-shapes";
import { previewGeometry } from "../application/geometry-preview";

function evalMath(raw: string): number | null {
  const s = raw.trim();
  if (!s || s.length > 256) return null;
  const simple = Number(s);
  if (Number.isFinite(simple)) return simple;
  if (!/^[\d.\s+\-*/()]+$/.test(s)) return null;
  let i = 0;
  const skip = () => {
    while (i < s.length && s[i] === " ") i++;
  };
  const parseExpr = (): number => {
    let val = parseTerm();
    for (;;) {
      skip();
      if (s[i] === "+") {
        i++;
        val += parseTerm();
      } else if (s[i] === "-") {
        i++;
        val -= parseTerm();
      } else break;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    for (;;) {
      skip();
      if (s[i] === "*") {
        i++;
        val *= parseFactor();
      } else if (s[i] === "/") {
        i++;
        const rhs = parseFactor();
        val = rhs === 0 ? NaN : val / rhs;
      } else break;
    }
    return val;
  };
  const parseFactor = (): number => {
    skip();
    if (s[i] === "+") {
      i++;
      return parseFactor();
    }
    if (s[i] === "-") {
      i++;
      return -parseFactor();
    }
    if (s[i] === "(") {
      i++;
      const val = parseExpr();
      skip();
      if (s[i] !== ")") return NaN;
      i++;
      return val;
    }
    const start = i;
    while (i < s.length && ((s[i] >= "0" && s[i] <= "9") || s[i] === ".")) i++;
    if (i === start) return NaN;
    return Number(s.slice(start, i));
  };
  const result = parseExpr();
  skip();
  return i === s.length && Number.isFinite(result) ? result : null;
}

export function radiusCorners(style: NodeStyle) {
  const r = style.radius;
  return style.corners ?? { tl: r, tr: r, br: r, bl: r };
}

export interface InspectorProps {
  tabActive?: boolean;
  canvasBackground?: string;
  editor: EditorController;
  tool?: string;
  onExitScale?(): void;
  onOpenBatchExport?(): void;
  onOpenDesignLint?(): void;
  onOpenInlineAgent?(): void;
  agentConfigured?: boolean;
  onApplyOperations?(ops: Operation[]): void;
}

export function paddingSides(style: NodeStyle) {
  const p = style.padding;
  return style.insets ?? { top: p, right: p, bottom: p, left: p };
}

export function usePropertyGesture(editor: EditorController, scope: string) {
  const ownedPreviewRef = useRef<{ key: string; doc: DesignDocument } | null>(
    null,
  );
  const { setLocalPreview, committed, historyRef, apply } = editor;
  function cancel(key: string) {
    const owned = ownedPreviewRef.current;
    if (owned?.key !== key) return;
    setLocalPreview(owned.doc, null);
    ownedPreviewRef.current = null;
  }
  useLayoutEffect(
    () => () => {
      const owned = ownedPreviewRef.current;
      if (owned) setLocalPreview(owned.doc, null);
      ownedPreviewRef.current = null;
    },
    [scope, setLocalPreview],
  );
  function change(key: string, ops: Operation[], preview = false) {
    if (historyRef.current.present !== committed) return;
    const owned = ownedPreviewRef.current;
    if (
      (owned && owned.key !== key) ||
      editor.isExternalPreviewRef.current ||
      editor.previewRef.current !== (owned?.doc ?? null)
    )
      return;
    if (preview && ops.length) {
      const next = previewGeometry(committed, ops);
      if (setLocalPreview(owned?.doc ?? null, next))
        ownedPreviewRef.current = { key, doc: next };
    } else {
      cancel(key);
      if (!preview && ops.length) apply(ops, committed.revision);
    }
  }
  useLayoutEffect(() => {
    if (editor.hasExternalPreview) ownedPreviewRef.current = null;
  }, [editor.hasExternalPreview]);
  const owns = (key: string) =>
    ownedPreviewRef.current?.key === key &&
    ownedPreviewRef.current.doc === editor.previewRef.current &&
    !editor.isExternalPreviewRef.current;
  return { cancel, change, owns };
}

export type FieldProps = {
  property?: keyof NodeStyle;
  label: string;
  prefixText?: string;
  suffix?: string;
  value: string | number | undefined;
  onCommit(value: string): void;
  onPreview?(value: string): void;
  validate?(value: string): string | undefined;
  disabled?: boolean;
  percent?: boolean;
  numeric?: boolean;
  disabledHint?: string;
  hint?: string;
  constrained?: boolean;
  list?: string;
  multilineExample?: string;
  children?: React.ReactNode;
};
export function useField({
  property,
  label,
  prefixText,
  suffix,
  value,
  onCommit,
  onPreview,
  validate,
  disabled = false,
  percent = false,
  numeric: isNumeric = false,
  disabledHint,
  hint,
  constrained,
  list,
  multilineExample,
  children,
}: FieldProps) {
  const displayValue =
    value === undefined
      ? ""
      : String(
          percent && typeof value === "number"
            ? Math.round(value * 10000) / 100
            : typeof value === "number"
              ? Math.round(value * 100) / 100
              : value,
        );
  // A released preview can have the same value as the committed document.
  // Drop the local override instead of restoring the pointerdown snapshot.
  const [override, setDraft] = useState<string | null>(null);
  const draft = override ?? displayValue;
  const cancelledRef = useRef(false);
  const [invalid, setInvalid] = useState<string>();
  useLayoutEffect(() => {
    setDraft(null);
    setInvalid(undefined);
  }, [displayValue, disabled]);
  const parseDraft = (raw: string) => {
    const unit = percent ? "%" : suffix;
    const text = raw.trim();
    return evalMath(
      unit && text.endsWith(unit) ? text.slice(0, -unit.length) : text,
    );
  };
  const canScrub = isNumeric && !disabled && typeof value === "number";
  const validationMessage = (raw: string) =>
    isNumeric && raw.trim() && parseDraft(raw) === null
      ? "请输入数字或四则运算，按 Esc 恢复"
      : validate?.(raw);
  const stopScrub = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useLayoutEffect(() => () => stopScrub.current?.(), [disabled]);
  const scrub = (ev: React.PointerEvent) => {
    if (
      ev.button !== 0 ||
      stopScrub.current ||
      !isNumeric ||
      disabled ||
      typeof value !== "number"
    )
      return;
    ev.preventDefault();
    dragged.current = false;
    const startX = ev.clientX;
    const base = percent ? Math.round(value * 10000) / 100 : value;
    const target = ev.currentTarget as HTMLElement;
    target.setPointerCapture(ev.pointerId);
    let last = base;
    const onMove = (moveEv: PointerEvent) => {
      if (moveEv.pointerId !== ev.pointerId) return;
      const dx = moveEv.clientX - startX;
      const step = moveEv.shiftKey ? 10 : moveEv.altKey ? 0.1 : 1;
      const rawNext =
        Math.round((base + Math.round(dx / 2) * step) * 100) / 100;
      const next = percent ? Math.max(0, Math.min(100, rawNext)) : rawNext;
      if (next !== last) {
        dragged.current = true;
        last = next;
        setDraft(String(next));
        onPreview?.(percent ? String(next / 100) : String(next));
      }
    };
    const detach = () => {
      stopScrub.current = null;
      stopTargetEvents();
    };
    const cancel = () => {
      detach();
      setDraft(null);
      onPreview?.("");
      if (target.hasPointerCapture?.(ev.pointerId))
        target.releasePointerCapture(ev.pointerId);
    };
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      dragged.current = true;
      cancel();
    };
    stopScrub.current = cancel;
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== ev.pointerId) return;
      detach();
      setDraft(null);
      if (event.type === "pointerup" && last !== base)
        onCommit(
          percent
            ? String(Math.max(0, Math.min(100, last)) / 100)
            : String(last),
        );
      else onPreview?.("");
    };
    const stopTargetEvents = listenAll((on) => {
      on(target, "pointermove", onMove);
      on(target, "pointerup", onUp);
      on(target, "pointercancel", onUp);
      on(target, "lostpointercapture", onUp);
      on(window, "keydown", cancelOnEscape, true);
      on(window, "blur", cancel);
    });
  };
  const finishFieldEdit = (
    event:
      | React.FocusEvent<HTMLInputElement>
      | React.FocusEvent<HTMLTextAreaElement, Element>,
  ) => {
    const input = event.currentTarget.value;
    const error =
      !cancelledRef.current && !disabled && validationMessage(input);
    if (error) {
      setInvalid(error);
      return;
    }
    setInvalid(undefined);
    setDraft(null);
    if (disabled || cancelledRef.current) return;
    if (
      (input !== "" || !isNumeric) &&
      (input !== displayValue || (constrained && override !== null))
    ) {
      if (isNumeric) {
        const computed = parseDraft(input);
        if (computed === null) return;
        const clamped = percent
          ? Math.max(0, Math.min(100, computed))
          : computed;
        onCommit(percent ? String(clamped / 100) : String(clamped));
      } else {
        onCommit(input);
      }
    }
  };
  const handleFieldKeys = (
    e:
      | React.KeyboardEvent<HTMLInputElement>
      | React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (isNumeric && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      if (draft.trim() === "") return;
      const cur = parseDraft(draft);
      if (cur === null || !Number.isFinite(cur)) return;
      const delta =
        (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      const next = Math.round((cur + delta) * 100) / 100;
      const clamped = percent ? Math.max(0, Math.min(100, next)) : next;
      setDraft(null);
      onCommit(percent ? String(clamped / 100) : String(clamped));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const error = validationMessage(draft);
      if (error) {
        setInvalid(error);
        e.currentTarget.select();
        return;
      }
      e.currentTarget.blur();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDraft(null);
      setInvalid(undefined);
      cancelledRef.current = true;
      e.currentTarget.blur();
    }
  };

  function focusField(
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    cancelledRef.current = false;
    e.currentTarget.select();
  }
  return {
    focusField,
    finishFieldEdit,
    handleFieldKeys,
    property,
    label,
    prefixText,
    suffix,
    value,
    disabled,
    percent,
    isNumeric,
    disabledHint,
    hint,
    constrained,
    list,
    multilineExample,
    children,
    draft,
    invalid,
    canScrub,
    suppressDragClick(event: React.MouseEvent) {
      if (dragged.current) event.preventDefault();
    },
    changeDraft(value: string) {
      setInvalid(undefined);
      setDraft(value);
    },
    fillExample(event: React.MouseEvent<HTMLButtonElement>) {
      if (!multilineExample) return;
      const area = event.currentTarget.parentElement?.querySelector("textarea");
      setDraft(multilineExample);
      setInvalid(undefined);
      area?.focus();
    },
    scrub,
  };
}

export function useInspectorPanel({
  tabActive = true,
  canvasBackground = "#ffffff",
  editor,
  tool,
  onExitScale,
  onOpenBatchExport,
  onOpenInlineAgent,
  agentConfigured = false,
  onApplyOperations,
}: InspectorProps) {
  const scope = JSON.stringify([
    editor.doc.id,
    editor.doc.activePage,
    editor.selection,
  ]);
  const e = useGestureEditor(editor, scope);
  const gesture = usePropertyGesture(editor, scope);
  const previewBlocked = editor.hasExternalPreview;
  const smoothingPending = useRef<Operation[] | null>(null);
  useLayoutEffect(() => {
    smoothingPending.current = null;
  }, [scope, previewBlocked]);
  const [ratio, setRatio] = useState(false);
  // Expansion is local UI state. Only an explicit value edit changes the document.
  const [insetsOpen, setInsetsOpen] = useState<boolean>();
  const [cornersOpen, setCornersOpen] = useState<boolean>();
  const [strokesOpen, setStrokesOpen] = useState<boolean>();
  const [moreOpen, setMoreOpen] = useState(false);
  const [blurOpen, setBlurOpen] = useState(false);
  const [typeDetailsOpen, setTypeDetailsOpen] = useState(false);
  const [aiStudioNodeId, setAiStudioNodeId] = useState<string | null>(null);
  usePanelIntent(["studio"], () =>
    setAiStudioNodeId(e.selected[0]?.id ?? null),
  );
  const typeBtnRef = useRef<HTMLButtonElement>(null);
  const activeTool = tool ?? e.tool;
  const nodes = e.selected.map((n) => resolveNode(e.doc, n)),
    node = nodes[0];
  const aiStudioOpen = Boolean(node && aiStudioNodeId === node.id);
  const anyLocked = previewBlocked || nodes.some((n) => isLocked(e.doc, n.id));
  useLayoutEffect(() => {
    setRatio(false);
    setInsetsOpen(undefined);
    setCornersOpen(undefined);
    setStrokesOpen(undefined);
    setTypeDetailsOpen(false);
  }, [scope]);
  const typeOpen = typeDetailsOpen && tabActive && !anyLocked;
  const closeTypeDetails = () => setTypeDetailsOpen(false);
  const typePopoverRef = useRef<HTMLDivElement>(null);
  // A queued field commit can still hold a handler from the active render.
  const canEditTypeDetails = () =>
    tabActive &&
    typePopoverRef.current?.isConnected &&
    typeBtnRef.current?.getClientRects().length;
  useAnchoredPopover({
    open: typeOpen,
    triggerRef: typeBtnRef,
    popoverRef: typePopoverRef,
    preferredSide: "left",
    onClose: closeTypeDetails,
  });
  useLayoutEffect(() => {
    if (anyLocked || !tabActive) setTypeDetailsOpen(false);
  }, [anyLocked, tabActive]);
  useLayoutEffect(() => {
    if (node && (node.style.blur || node.style.backdropBlur)) setBlurOpen(true);
  }, [node?.id, node?.style.blur, node?.style.backdropBlur]);
  const bounds = useMemo(() => layoutBounds(e.doc), [e.doc]);
  const getPalette = useCallback(() => {
    const colors = new Set<string>();
    for (const n of e.committed.nodes) {
      const resolved = resolveNode(e.committed, n);
      colors.add(resolved.style.fill);
      colors.add(resolved.style.color);
      if (resolved.style.stroke) colors.add(resolved.style.stroke);
      for (const p of [
        ...(resolved.style.paints ?? []),
        ...(resolved.style.strokePaints ?? []),
      ]) {
        if (p.visible) colors.add(p.color);
      }
      for (const stop of resolved.style.gradient?.stops ?? []) {
        colors.add(stop.color);
      }
      for (const sh of resolved.style.shadows ?? []) {
        if (sh.visible !== false) colors.add(sh.color);
      }
      if (colors.size >= 24) break;
    }
    return [...colors];
  }, [e.committed]);
  const parentOf = (n: DesignNode) => {
    const parent = findLayer(e.doc, n.parentId);
    return parent && resolveNode(e.doc, parent);
  };
  const groupTargets = useMemo(
    () => selectedGroups(e.committed, e.selection),
    [e.committed, e.selection],
  );
  const sizingDisabled =
    anyLocked || nodes.some((n) => instanceAncestor(e.doc, n.id));
  function setSizing(modes: Partial<Record<Axis, SizeMode>>) {
    if (sizingDisabled) return;
    e.attempt(() =>
      e.apply(
        nodes.map((n) => {
          const style: Partial<NodeStyle> = {};
          for (const axis of ["width", "height"] as const) {
            const mode = modes[axis];
            if (!mode) continue;
            style[modeKey(axis)] = mode;
            if (mode === "hug")
              style[axis === "width" ? "constraintX" : "constraintY"] = "start";
            if (mode === "fixed")
              style[axis] = Math.min(
                maxLayerDimension,
                Math.max(0, bounds.get(n.id)![axis]),
              );
          }
          return { type: "update", id: n.id, patch: {}, style };
        }),
      ),
    );
  }
  const common = <T>(get: (n: DesignNode) => T): T | undefined =>
    nodes.every((n) => get(n) === get(node)) ? get(node) : undefined;
  const supportsCurves = nodes.every(supportsCornerCurve);
  const curve = common((n) => cornerCurve(n.style));
  const smoothing = common((n) => customSmoothing(n.style));
  const smoothingText =
    smoothing === undefined ? "多值" : Math.round(smoothing * 100) + "%";
  function finishSmoothing() {
    const ops = smoothingPending.current;
    smoothingPending.current = null;
    if (ops && gesture.owns("cornerSmoothing"))
      e.attempt(() => gesture.change("cornerSmoothing", ops));
  }
  const smoothingGesture = useRangeGesture(finishSmoothing, () => {
    smoothingPending.current = null;
    gesture.cancel("cornerSmoothing");
  });
  const layoutDisabled =
    anyLocked || nodes.some((n) => !!instanceOwner(e.doc, n.id));
  const hasInsets = nodes.some((n) => !!n.style.insets);
  const allInsets = nodes.every((n) => !!n.style.insets);
  const showInsets = insetsOpen ?? hasInsets;
  const showCorners =
    nodes.length === 1 && (cornersOpen ?? !!node.style.corners);
  const showStrokes =
    nodes.length === 1 && (strokesOpen ?? !!node.style.strokeSides);
  const hasRowGap = nodes.every(
    (n) =>
      n.style.layout === "grid" || (n.style.layout === "row" && n.style.wrap),
  );
  const gridParents = nodes.map(parentOf);
  const inGrid = gridParents.every((p) => p?.style.layout === "grid");
  const fixedGrid =
    inGrid && gridParents.every((p) => !p?.style.minColumnWidth);
  const gridParent =
    fixedGrid && nodes.length === 1 ? gridParents[0] : undefined;
  const gridCount = gridParent
    ? gridSettings(gridParent, bounds.get(gridParent.id)?.width).count
    : 0;
  const actualSpan = gridCount
    ? Math.min(gridCount, node.style.columnSpan ?? 1)
    : 0;
  const actualColumn =
    gridCount && node.style.gridCell
      ? Math.min(node.style.gridCell.column, gridCount - actualSpan + 1)
      : undefined;
  const limitedGrid =
    !!gridCount &&
    (actualSpan !== (node.style.columnSpan ?? 1) ||
      actualColumn !== node.style.gridCell?.column);
  const gridSummary = limitedGrid
    ? `当前 ${gridCount} 列，${actualColumn ? `从第 ${actualColumn} 列起` : ""}跨 ${actualSpan} 列`
    : undefined;
  const distributed = nodes.every(
    (n) =>
      n.style.justifyContent === "space-between" &&
      ["row", "column"].includes(n.style.layout),
  );
  const maskInBooleanGroup =
    nodes.length > 1 &&
    !!gridParents[0]?.booleanOperation &&
    nodes.every((n) => n.parentId === gridParents[0]?.id);
  const hasAutoLayoutParent = nodes.every((n) => {
    const p = parentOf(n);
    return (
      p?.type === "frame" &&
      (p.style.layout === "row" || p.style.layout === "column")
    );
  });
  const showSizing = nodes.some(
    (n) =>
      n.type === "text" ||
      flow(n) ||
      flow(parentOf(n)) ||
      (n.style.widthMode ?? "fixed") !== "fixed" ||
      (n.style.heightMode ?? "fixed") !== "fixed",
  );
  const inFlow = nodes.some((n) => {
    const p = parentOf(n);
    return (
      p?.type === "frame" &&
      p.style.layout !== "free" &&
      !n.style.absolutePosition
    );
  });
  const maskImageSource =
    nodes.length > 1 &&
    e.doc.nodes.find((n) => e.selection.includes(n.id))?.image;
  const allowed = (id: ActionId) =>
    isEditActionEnabled(id, e.actionEligibility);
  const { canAlign, canDistribute, reason } = getAlignEligibility(
    e.doc,
    e.selection,
    e.hasPreview,
  );
  const distributionReason = reason === "needMore" ? "needThree" : reason;
  const distributionDescription =
    distributionReason === "needThree"
      ? "请同时选中至少 3 个图层，父层与子层同时选中时只计父层。"
      : undefined;
  const protectedGeometry = (key: string) =>
    anyLocked ||
    (inFlow && (key === "x" || key === "y")) ||
    (nodes.some((n) => instanceAncestor(e.doc, n.id)) &&
      instanceGeometryKeys.has(key)) ||
    (nodes.some((n) => n.instance) &&
      [
        "layout",
        "gap",
        "rowGap",
        "columns",
        "gridTracks",
        "layoutBreakpoints",
        "gridRowHeight",
        "gridBreakpoint",
        "narrowColumns",
        "narrowGap",
        "minColumnWidth",
        "padding",
      ].includes(key));
  const geometryHint = (key: keyof NodeStyle) => {
    if (key === "columnSpan") return gridSummary;
    if (
      (key === "x" || key === "y") &&
      nodes.some((n) => parentOf(n)?.type === "group")
    )
      return "坐标相对组内原点。移动最外侧的图层时，编组边界会跟随图层更新。";
    if (key === "gap" || key === "rowGap") {
      if (
        nodes.some(
          (n) =>
            (key === "gap" || n.style.rowGap === undefined) &&
            flowGap(n.style) !== n.style.gap,
        )
      )
        return "换行或网格布局的最小间距为 0。恢复单行排列后保留原负间距。";
      if (key === "gap" && distributed) {
        const hint = "两端对齐时设置最小间距";
        if (nodes.length !== 1 || node.style.wrap) return hint;
        const [a, b] = childrenOf(e.doc, node.id)
          .filter(
            (n) => !n.style.absolutePosition && !resolveNode(e.doc, n).hidden,
          )
          .slice(0, 2)
          .map((n) => bounds.get(n.id));
        if (!a || !b) return hint;
        const horizontal = node.style.layout === "row";
        const left = node.style.layoutReverse ? b : a;
        const right = node.style.layoutReverse ? a : b;
        const gap = horizontal
          ? right.x - left.x - left.width
          : right.y - left.y - left.height;
        return `${hint}，当前 ${Math.round(gap * 100) / 100} px`;
      }
    }
    if (
      nodes.length === 1 &&
      (key === "width" || key === "height") &&
      sizingMode(node, parentOf(node), key) === "fixed"
    ) {
      const s = node.style,
        raw = s[key],
        result = bounds.get(node.id)?.[key];
      const min = key === "width" ? s.minWidth : s.minHeight;
      const max = key === "width" ? s.maxWidth : s.maxHeight;
      if (min !== undefined && raw < min && result === min)
        return `设定 ${raw} px，最小 ${min} px`;
      if (max !== undefined && raw > max && result === max)
        return `设定 ${raw} px，最大 ${max} px`;
    }
    return undefined;
  };
  const updateEachStyle = (
    change: (n: DesignNode) => Partial<NodeStyle> | undefined,
    preview = false,
    gestureKey = "style",
  ) =>
    e.attempt(() => {
      const ops = nodes.flatMap((n) => {
        const style = change(n);
        return style
          ? [{ type: "update" as const, id: n.id, patch: {}, style }]
          : [];
      });
      if (!ops.length) return;
      gesture.change(gestureKey, ops, preview);
    });
  type Shadow = NonNullable<NodeStyle["shadows"]>[number];
  const sharedShadowCount = Math.min(
    ...nodes.map((n) => n.style.shadows?.length ?? 0),
  );
  const moveShadow = (index: number, target: number) =>
    updateEachStyle((n) => {
      const shadows = [...(n.style.shadows ?? [])];
      if (!shadows[index] || !shadows[target]) return;
      [shadows[index], shadows[target]] = [shadows[target], shadows[index]];
      return { shadows };
    });
  const changeShadow = (
    index: number,
    patch: Partial<Shadow>,
    preview = false,
  ) =>
    updateEachStyle(
      (n) => ({
        shadows: n.style.shadows?.map((s, i) =>
          i === index ? { ...s, ...patch } : s,
        ),
      }),
      preview,
      "shadow-" + index,
    );
  const blocked = useMemo(() => {
    if (!moreOpen) return new Set<string>();
    const ids = subtreeIds(e.doc, e.selection);
    // Moving a container also moves the instances inside it. Their own
    // masters and descendants cannot be new parents.
    const variants = new Set<string>();
    for (const id of ids) {
      const ref = findLayer(e.doc, id)?.instance;
      if (ref)
        variants.add(
          JSON.stringify([ref.libraryId, ref.componentId, ref.variantId]),
        );
    }
    if (variants.size) {
      const masters = localMasters(e.doc).filter(
        ({ library, component, variant }) =>
          variants.has(JSON.stringify([library.id, component.id, variant.id])),
      );
      for (const id of subtreeIds(
        e.doc,
        masters.map((m) => m.nodeId),
      ))
        ids.add(id);
    }
    return ids;
  }, [e.doc, e.selection, moreOpen]);
  const text = nodes.every((n) => n.type === "text" || n.type === "button");
  const colorProperty = common(fillProperty);
  const hasObjectActions =
    maskInBooleanGroup ||
    allowed("mask") ||
    (nodes.length === 1 && !!node.maskSourceId) ||
    allowed("union") ||
    (nodes.length === 1 &&
      (!!node.booleanOperation ||
        parentOf(node)?.booleanOperation === "compound"));
  const supportsDevStatus = nodes.some(
    (n) =>
      n.type === "frame" ||
      n.type === "section" ||
      !!n.instance ||
      !!n.componentSet,
  );
  const allDevReady =
    nodes.length > 0 &&
    nodes.every((n) => n.devStatus === "ready" || n.devStatus === "completed");
  const currentParent = common((n) => n.parentId ?? "") ?? "__mixed__";
  const parentHint = nodes.some((n) => instanceAncestor(e.doc, n.id))
    ? "实例内部图层不能更换父容器"
    : nodes.some((n) => parentOf(n)?.componentSet)
      ? "请先从主组件面板移出变体"
      : undefined;
  const isSingleSlice = nodes.length === 1 && node.type === "slice";
  const isSingleSection = nodes.length === 1 && node.type === "section";
  const sectionChildCount = isSingleSection
    ? childrenOf(e.doc, node.id).length
    : 0;
  const applyScaleOps = (ops: Operation[]) => {
    if (e.isExternalPreviewRef.current) return;
    if (onApplyOperations) onApplyOperations(ops);
    else e.attempt(() => e.apply(ops));
  };
  function numberField(key: keyof NodeStyle) {
    const { dimension, overrides, operations } = numberEdit(
      {
        doc: e.doc,
        committed: e.committed,
        nodes,
        ratio,
        bounds,
        groupTargets,
      },
      key,
    );
    return {
      dimension,
      overrides,
      onPreview(value: string) {
        if (!value) gesture.cancel(key);
        else if (Number.isFinite(Number(value)))
          e.attempt(() => gesture.change(key, operations(Number(value)), true));
      },
      onCommit(value: string) {
        if (Number.isFinite(Number(value)))
          e.attempt(() => gesture.change(key, operations(Number(value))));
      },
    };
  }
  function colorField(property: PaintProperty) {
    const { currentColor, currentAlpha, keyFor, operations } = paintEdit(
      e.doc,
      e.committed,
      e.selection,
      property,
    );
    function change(
      color: string,
      alpha: number,
      channel: PaintChannel,
      preview = false,
    ) {
      e.attempt(() =>
        gesture.change(property, operations(color, alpha, channel), preview),
      );
    }
    return {
      binding: common(keyFor),
      color: currentColor(node),
      alpha: currentAlpha(node),
      mixedColor: common(currentColor) === undefined,
      mixedAlpha: common(currentAlpha) === undefined,
      contrastAgainst:
        keyFor(node) === "color"
          ? contrastBackground(e.doc, node, canvasBackground)
          : undefined,
      onCancelPreview: () => gesture.cancel(property),
      onPreview: (color: string, alpha: number, channel: PaintChannel) =>
        change(color, alpha, channel, true),
      onChange: change,
    };
  }
  const renameLayer = (name: string) => {
    if (nodes.length === 1 && name.trim()) e.update({ name: name.trim() });
  };
  const toggleDevReady = () =>
    e.update({ devStatus: allDevReady ? "none" : "ready" });
  const hideSelection = () => e.perform("hide");
  const lockSelection = () => e.perform("lock");
  const setExportSettings = (
    exportSettings: NonNullable<DesignNode["exportSettings"]>,
  ) =>
    e.update({
      exportSettings: exportSettings.length ? exportSettings : undefined,
    });
  const deleteSelection = () => e.perform("delete");
  const createMask = () => e.perform("mask");
  const changeMaskType = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update({
      maskType: ev.target.value as DesignNode["maskType"],
    });
  const releaseMask = () => e.perform("releaseMask");
  const changeBooleanOperation = (mode: BooleanOperation) => e.perform(mode);
  const changeOperand = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update({
      operandOperation:
        ev.target.value === "compound"
          ? undefined
          : (ev.target.value as BooleanOperation),
    });
  const setBooleanMode = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update({
      booleanOperation: ev.target.value as BooleanOperation | "compound",
    });
  const flattenBoolean = () =>
    e.attempt(() => e.apply([{ type: "flattenBoolean", id: node.id }]));
  const distributeHorizontally = () => e.align("horizontal");
  const distributeVertically = () => e.align("vertical");
  const tidySelection = () => e.perform("tidy");
  const setGap = (axis: "gapX" | "gapY", raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    const ops = arrangeGrid({ ...e.smartGrid!, [axis]: val });
    if (ops.length) e.attempt(() => e.apply(ops));
  };
  const toggleAbsolutePosition = () =>
    e.update(
      {},
      {
        absolutePosition: !nodes.every((n) => !!n.style.absolutePosition),
      },
    );
  const flipAxis = (i: number) => e.flipSelection(i ? "y" : "x");
  const setLayout = (layout: "free" | "row" | "column" | "grid") =>
    e.update({}, { layout });
  const changeGridCellMode = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update(
      {},
      {
        gridCell:
          ev.target.value === "explicit" ? { row: 1, column: 1 } : undefined,
      },
    );
  const setGridLine = (key: "row" | "column", v: string) =>
    e.attempt(() =>
      e.apply(
        nodes.map((n) => ({
          type: "update",
          id: n.id,
          patch: {},
          style: {
            gridCell: {
              ...n.style.gridCell!,
              [key]: Math.min(
                key === "row" ? 1024 : 64,
                Math.max(1, Math.round(Number(v))),
              ),
            },
          },
        })),
      ),
    );
  const toggleGridSpan = () =>
    e.update(
      {},
      {
        ...(node.style.columnSpan !== undefined
          ? { columnSpan: actualSpan }
          : {}),
        ...(actualColumn && node.style.gridCell
          ? {
              gridCell: {
                ...node.style.gridCell,
                column: actualColumn,
              },
            }
          : {}),
      },
    );
  const setClipContent = (ev: React.ChangeEvent<HTMLInputElement>) =>
    e.update({}, { clipContent: ev.target.checked });
  const setViewportWidth = (ev: React.ChangeEvent<HTMLInputElement>) =>
    e.update({}, { viewportWidth: ev.target.checked });
  const pinConstraint = (
    locked: boolean,
    cx: NodeStyle["constraintX"],
    cy: NodeStyle["constraintY"],
    axis: "constraintX" | "constraintY",
    target: "start" | "end" | "center",
    shift: boolean,
  ) => {
    if (locked) return;
    const cur = axis === "constraintX" ? cx : cy;
    let next: "start" | "center" | "end" | "stretch" = target;
    if (shift && target !== "center") {
      if (
        (cur === "start" && target === "end") ||
        (cur === "end" && target === "start")
      )
        next = "stretch";
      else if (cur === "stretch") next = target === "start" ? "end" : "start";
    }
    e.update(
      {},
      {
        [axis]: next,
        ...(next === "stretch"
          ? {
              [axis === "constraintY" ? "heightMode" : "widthMode"]: "fixed",
            }
          : {}),
      },
    );
  };
  const changeConstraint = (
    key: "constraintX" | "constraintY",
    i: number,
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) =>
    e.update(
      {},
      {
        [key]: ev.target.value,
        ...(["stretch", "scale"].includes(ev.target.value)
          ? { [i ? "heightMode" : "widthMode"]: "fixed" }
          : {}),
      },
    );
  const alignContent = (
    alignX: "start" | "end" | "center",
    alignY: "start" | "end" | "center",
  ) => e.update({}, { alignX, alignY });
  const toggleSpaceBetween = () =>
    e.update(
      {},
      {
        justifyContent: nodes.every(
          (n) => n.style.justifyContent === "space-between",
        )
          ? "pack"
          : "space-between",
      },
    );
  const toggleWrap = () =>
    e.update({}, { wrap: !nodes.every((n) => n.style.wrap) });
  const changeGridStyle = (s: Partial<NodeStyle>) => e.update({}, s);
  const changeGridRowHeight = (event: React.ChangeEvent<HTMLSelectElement>) =>
    e.update(
      {},
      {
        gridRowHeight: event.target.value === "fixed" ? 48 : undefined,
      },
    );
  const saveResponsiveRules = (rules: Parameters<typeof saveRules>[0]) =>
    e.update({}, saveRules(rules));
  const changeBlendMode = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update({}, { blendMode: ev.target.value as NodeStyle["blendMode"] });
  const setRadiusCorner = (key: "tl" | "tr" | "br" | "bl", v: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return;
    e.update(
      {},
      {
        corners: {
          ...radiusCorners(node.style),
          [key]: Math.min(10000, n),
        },
      },
    );
  };
  const outlineText = () => e.perform("outlineText");
  const setFontFamily = (fontFamily: string) => {
    const matchedFontId = Object.entries(e.doc.fonts ?? {}).find(
      ([, f]) => f.name === fontFamily,
    )?.[0];
    e.update({}, { fontFamily: matchedFontId ?? fontFamily });
  };
  const alignText = (align: "right" | "left" | "center" | "justify") =>
    e.update({}, { textAlign: align });
  const toggleItalic = () =>
    e.update(
      {},
      {
        fontStyle: nodes.every((n) => n.style.fontStyle === "italic")
          ? "normal"
          : "italic",
      },
    );
  const toggleUnderline = () =>
    e.update(
      {},
      {
        textDecoration: nodes.every(
          (n) => n.style.textDecoration === "underline",
        )
          ? "none"
          : "underline",
      },
    );
  const toggleStrike = () =>
    e.update(
      {},
      {
        textDecoration: nodes.every(
          (n) => n.style.textDecoration === "line-through",
        )
          ? "none"
          : "line-through",
      },
    );
  const cycleTextCase = () => {
    const cycle = ["none", "uppercase", "lowercase", "capitalize"] as const;
    const cur = node.style.textTransform ?? "none";
    const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
    e.update({}, { textTransform: next });
  };
  const setTextCase = (
    val: "none" | "uppercase" | "lowercase" | "capitalize",
  ) => canEditTypeDetails() && e.update({}, { textTransform: val });
  const setVerticalAlignment = (val: "top" | "bottom" | "middle") =>
    canEditTypeDetails() && e.update({}, { verticalAlign: val });
  const changeParagraphSpacing = (v: string) => {
    if (!canEditTypeDetails()) return;
    const n = Math.round(Number(v));
    e.update(
      {},
      {
        maxLines: Number.isFinite(n) && n >= 1 ? Math.min(100, n) : undefined,
      },
    );
  };
  const setFontSettings = (
    key: "fontVariationSettings" | "fontFeatureSettings",
    v: string,
  ) => e.update({}, { [key]: v.trim() || undefined });
  const setTextContent = (text: string) => e.update({ text });
  const cancelTint = () => gesture.cancel("tint");
  const cancelPaint = () => gesture.cancel("paints");
  const outlineStroke = () => e.perform("outlineStroke");
  const toggleStroke = () =>
    e.update(
      {},
      {
        strokeVisible: nodes.every((n) => n.style.strokeVisible === false),
      },
    );
  const clearStroke = () =>
    e.update(
      {},
      {
        strokeWidth: 0,
        strokePaints: undefined,
        strokeSides: undefined,
        strokeVisible: undefined,
      },
    );
  const cancelStroke = () => gesture.cancel("strokePaints");
  const setStrokeStyle = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update(
      {},
      {
        strokeStyle: ev.target.value as NodeStyle["strokeStyle"],
      },
    );
  const setEdgeWidth = (
    edge: "top" | "right" | "bottom" | "left",
    v: string,
  ) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return;
    e.update(
      {},
      {
        strokeSides: {
          ...node.style.strokeSides,
          [edge]: Math.min(100, n),
        },
      },
    );
  };
  const setDash = (val: string) =>
    e.update({}, { strokeDash: val.trim() || undefined });
  const alignStroke = (place: "center" | "inside" | "outside") =>
    e.update({}, { strokeAlign: place });
  const cancelShadow = (index: number) => gesture.cancel("shadow-" + index);
  const toggleBlur = () =>
    e.update(
      {},
      {
        blurVisible: nodes.every((n) => n.style.blurVisible === false),
      },
    );
  const toggleBackdropBlur = () =>
    e.update(
      {},
      {
        backdropBlurVisible: nodes.every(
          (n) => n.style.backdropBlurVisible === false,
        ),
      },
    );
  const setLayoutGuides = (
    layoutGuides: NonNullable<NodeStyle["layoutGuides"]>,
  ) =>
    e.update(
      {},
      {
        layoutGuides: layoutGuides.length ? layoutGuides : undefined,
      },
    );
  const reparentLayers = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.reparent(e.selection, ev.target.value || null);
  const restoreUniformStyle = (
    overrides: "insets" | "corners" | "strokeSides",
  ) =>
    updateEachStyle((n) =>
      n.style[overrides] ? { [overrides]: undefined } : undefined,
    );
  const exitScaleMode = () =>
    onExitScale ? onExitScale() : e.setTool("select");
  const rotateQuarterTurn = () =>
    updateEachStyle((n) => ({
      rotation: (((n.style.rotation ?? 0) + 90 + 180) % 360) - 180,
    }));
  const validateGridPosition = (key: "row" | "column", raw: string) => {
    if (!raw.trim()) return;
    const value = evalMath(raw);
    const max = key === "row" ? 1024 : 64;
    return value !== null &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= max
      ? undefined
      : `请输入 1–${max} 的整数`;
  };
  const setPaddingSide = (
    edge: "top" | "right" | "bottom" | "left",
    value: string,
  ) => {
    const next = Number(value);
    if (!Number.isFinite(next) || next < 0) return;
    updateEachStyle((n) => ({
      insets: {
        ...paddingSides(n.style),
        [edge]: Math.min(1000, next),
      },
    }));
  };
  const previewSmoothing = (ev: React.ChangeEvent<HTMLInputElement>) => {
    if (smoothingGesture.cancelled()) return;
    const cornerSmoothing = Number(ev.target.value) / 100;
    const ops = nodes.map((n) => ({
      type: "update" as const,
      id: n.id,
      patch: {},
      style: { cornerCurve: "custom" as const, cornerSmoothing },
    }));
    smoothingPending.current = ops;
    gesture.change("cornerSmoothing", ops, true);
  };
  const handleTypographyKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === "Escape" &&
      !event.nativeEvent.isComposing &&
      event.nativeEvent.keyCode !== 229 &&
      !event.defaultPrevented
    ) {
      event.preventDefault();
      event.stopPropagation();
      closeTypeDetails();
    }
  };
  const validateFontSettings = (
    key: "fontVariationSettings" | "fontFeatureSettings",
    example: '"wght" 650, "wdth" 90' | '"liga" 1, "tnum" 1',
    raw: string,
  ) => {
    const value = raw.trim();
    if (value.length > 512) return "最多输入 512 个字符";
    if (value && !validFontSettings(value, key === "fontVariationSettings"))
      return `请输入不重复的四位标签和数值，例如 ${example}`;
  };
  const clearTint = () => updateEachStyle(() => ({ tint: undefined }));
  const previewTint = (color: string, opacity: number) =>
    updateEachStyle(() => ({ tint: { color, opacity } }), true, "tint");
  const changeTint = (color: string, opacity: number) => {
    updateEachStyle(() => ({ tint: { color, opacity } }), false, "tint");
  };
  const setPaints = (
    paints: NonNullable<NodeStyle["paints"]>,
    preview: boolean | undefined,
  ) => updateEachStyle(() => ({ paints }), preview, "paints");
  const toggleStrokeWidth = () =>
    updateEachStyle((n) => {
      if (!n.style.strokeWidth)
        return {
          stroke: n.style.stroke ?? "#b8bec9",
          strokeWidth: 1,
          strokeVisible: true,
        };
      if (nodes.length !== 1) return;
      const strokes = n.style.strokePaints ?? [
        {
          id: crypto.randomUUID(),
          color: n.style.stroke ?? "#000000",
          opacity: n.style.strokeOpacity ?? 1,
          visible: true,
          blendMode: n.style.strokeBlendMode,
          colorVariableId: n.variableBindings?.stroke,
          opacityVariableId: n.variableBindings?.strokeOpacity,
        },
      ];
      if (strokes.length >= 16) return;
      return {
        strokePaints: [
          {
            id: crypto.randomUUID(),
            color: "#000000",
            opacity: 0.16,
            visible: true,
          },
          ...strokes,
        ],
      };
    });
  const setStrokePaints = (
    strokePaints: NonNullable<NodeStyle["strokePaints"]>,
    preview: boolean | undefined,
  ) =>
    updateEachStyle(
      () =>
        strokePaints.length
          ? { strokePaints }
          : {
              strokePaints: undefined,
              strokeWidth: 0,
              strokeSides: undefined,
            },
      preview,
      "strokePaints",
    );
  const addShadow = () =>
    updateEachStyle((n) => ({
      shadows: [
        ...(n.style.shadows ?? []),
        {
          x: 0,
          y: 4,
          blur: 12,
          spread: 0,
          color: "#000000",
          opacity: 0.16,
          visible: true,
          inset: false,
        },
      ],
    }));
  const deleteShadow = (
    index: number,
    ev: React.MouseEvent<HTMLButtonElement>,
  ) => {
    ev.preventDefault();
    updateEachStyle((n) => ({
      shadows: n.style.shadows!.filter((_, i) => i !== index),
    }));
  };

  return {
    tabActive,
    e,
    nodes,
    node,
    state: {
      agentConfigured,
      scope,
      previewBlocked,
      ratio,
      moreOpen,
      blurOpen,
      typeDetailsOpen,
      activeTool,
      aiStudioOpen,
      anyLocked,
      typeOpen,
      bounds,
      groupTargets,
      sizingDisabled,
      curve,
      supportsCurves,
      emptyCorners:
        supportsCurves &&
        nodes.every((n) => !cornerRadii(n.style).some(Boolean)),
      glass: glassControls(nodes, e.doc, anyLocked, gesture, updateEachStyle),
      smoothing,
      smoothingText,
      smoothingGesture,
      layoutDisabled,
      hasInsets,
      allInsets,
      showInsets,
      showCorners,
      showStrokes,
      hasRowGap,
      inGrid,
      fixedGrid,
      gridSummary,
      distributed,
      maskInBooleanGroup,
      hasAutoLayoutParent,
      showSizing,
      inFlow,
      maskImageSource,
      canAlign,
      canDistribute,
      reason,
      distributionReason,
      distributionDescription,
      sharedShadowCount,
      blocked,
      text,
      colorProperty,
      hasObjectActions,
      supportsDevStatus,
      allDevReady,
      currentParent,
      parentHint,
      isSingleSlice,
      isSingleSection,
      sectionChildCount,
    },
    actions: {
      editShadowValue(
        index: number,
        key: "x" | "y" | "blur" | "spread",
        v: string,
      ) {
        const n = Number(v);
        if (!Number.isFinite(n)) return;
        changeShadow(index, { [key]: key === "blur" ? Math.max(0, n) : n });
      },

      alignLayers: e.align,
      numberField,
      colorField,
      restoreUniformStyle,
      exitScaleMode,
      rotateQuarterTurn,
      validateGridPosition,
      setPaddingSide,
      changeCornerCurve: (cornerCurve: CornerCurve) =>
        e.update({}, { cornerCurve }),
      previewSmoothing,
      handleTypographyKeys,
      validateFontSettings,
      clearTint,
      previewTint,
      changeTint,
      setPaints,
      toggleStrokeWidth,
      setStrokePaints,
      addShadow,
      deleteShadow,
      onOpenBatchExport,
      onOpenInlineAgent,
      setRatio,
      setInsetsOpen,
      setCornersOpen,
      setStrokesOpen,
      setMoreOpen,
      setBlurOpen,
      setTypeDetailsOpen,
      setAiStudioNodeId,
      closeTypeDetails,
      canEditTypeDetails,
      getPalette,
      parentOf,
      setSizing,
      common,
      allowed,
      protectedGeometry,
      geometryHint,
      moveShadow,
      changeShadow,
      applyScaleOps,
      renameLayer,
      toggleDevReady,
      hideSelection,
      lockSelection,
      setExportSettings,
      deleteSelection,
      createMask,
      changeMaskType,
      releaseMask,
      changeBooleanOperation,
      changeOperand,
      setBooleanMode,
      flattenBoolean,
      distributeHorizontally,
      distributeVertically,
      tidySelection,
      setGap,
      toggleAbsolutePosition,
      flipAxis,
      setLayout,
      changeGridCellMode,
      setGridLine,
      toggleGridSpan,
      setClipContent,
      setViewportWidth,
      pinConstraint,
      changeConstraint,
      alignContent,
      toggleSpaceBetween,
      toggleWrap,
      changeGridStyle,
      changeGridRowHeight,
      saveResponsiveRules,
      changeBlendMode,
      setRadiusCorner,
      outlineText,
      setFontFamily,
      alignText,
      toggleItalic,
      toggleUnderline,
      toggleStrike,
      cycleTextCase,
      setTextCase,
      setVerticalAlignment,
      changeParagraphSpacing,
      setFontSettings,
      setTextContent,
      cancelTint,
      cancelPaint,
      outlineStroke,
      toggleStroke,
      clearStroke,
      cancelStroke,
      setStrokeStyle,
      setEdgeWidth,
      setDash,
      alignStroke,
      cancelShadow,
      toggleBlur,
      toggleBackdropBlur,
      setLayoutGuides,
      reparentLayers,
    },
    refs: { typeBtnRef, typePopoverRef },
  };
}

export type TextContentProps = {
  disabled: boolean;
  value: string | undefined;
  commit(value: string): void;
};
export function useTextContent({ disabled, value, commit }: TextContentProps) {
  const [draft, setDraft] = useState(value ?? "");
  const dirty = useRef(false);
  useLayoutEffect(() => {
    setDraft(value ?? "");
    dirty.current = false;
  }, [value]);
  function changeText(e: React.ChangeEvent<HTMLTextAreaElement>) {
    dirty.current = true;
    setDraft(e.target.value);
  }
  function handleTextKey(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
      return;
    if (event.key === "Escape") {
      dirty.current = false;
      setDraft(value ?? "");
    } else if (!(event.key === "Enter" && (event.metaKey || event.ctrlKey)))
      return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.blur();
  }
  function finishText() {
    if (!disabled && dirty.current && draft !== value) commit(draft);
    dirty.current = false;
  }
  return { changeText, handleTextKey, finishText, disabled, value, draft };
}
