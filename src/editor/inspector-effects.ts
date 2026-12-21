import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import {
  changeShadow,
  commonShadowCount,
  effectDestination,
  effectDisabledReason,
  effectKinds,
  effectRows,
  moveShadow,
  putEffect,
  removeEffect,
  setBlur,
  showEffect,
  shadowSlot,
  type EffectKind,
  type EffectRow,
  type Shadow,
} from "../domain/effects";
import {
  glassControls,
  type EffectChange,
  type EffectGesture,
} from "./inspector-glass";
import type { Props as ColorProps } from "./useColorField";

export const effectLabels = {
  dropShadow: "投影",
  innerShadow: "内阴影",
  blur: "图层模糊",
  backdropBlur: "背景模糊",
  liquidGlass: "液态玻璃",
  mixed: "混合阴影",
} as const;

function shared<T>(values: T[]) {
  return values.every((v) => v === values[0]) ? values[0] : undefined;
}

export function effectEditor(
  nodes: DesignNode[],
  doc: DesignDocument,
  disabled: boolean,
  gesture: EffectGesture,
  change: EffectChange,
  getPalette: () => string[],
) {
  const rows = effectRows(nodes, doc);
  const commonShadows = commonShadowCount(nodes);
  const move = (from: number, to: number) => {
    if (
      disabled ||
      from < 0 ||
      to < 0 ||
      from >= commonShadows ||
      to >= commonShadows ||
      from === to
    )
      return;
    change((n) => moveShadow(n, from, to));
  };
  function types(row?: EffectRow) {
    const members = row?.members ?? nodes;
    return effectKinds.map((kind) => {
      const checked = row?.kind === kind;
      const reason =
        row &&
        row.members.length !== nodes.length &&
        !(typeof row.slot === "number" && shadowSlot(kind)) &&
        !checked
          ? "部分图层缺少此效果，请先选中具有相同效果的图层"
          : effectDisabledReason(members, doc, kind, row?.slot);
      return { kind, checked, reason, label: effectLabels[kind] };
    });
  }

  function choose(kind: EffectKind, row?: EffectRow) {
    if (
      disabled ||
      !nodes.length ||
      types(row).find((option) => option.kind === kind)?.reason
    )
      return;
    const dest = effectDestination(nodes, kind, row?.slot);
    if (kind !== row?.kind)
      change((n) => putEffect(n, doc, kind, dest, row?.slot));
    return dest;
  }

  function describe(row: EffectRow) {
    const { kind, slot, members } = row;
    const name = effectLabels[kind];
    const id = typeof slot === "number" ? `阴影 ${slot + 1}` : name;
    const partial = members.length !== nodes.length;
    const reorder = typeof slot === "number" && !partial && commonShadows > 1;
    return {
      ...row,
      id,
      name,
      partial,
      reorder,
      description:
        [
          partial && `仅修改含此效果的 ${members.length} 个图层`,
          row.visible === "mixed" && "部分图层已隐藏此效果",
          reorder && "拖动左侧图标或按 ⌥ ↑ / ↓ 调整阴影顺序",
        ]
          .filter(Boolean)
          .join("。") || undefined,
      toggle: () =>
        change((n) => showEffect(n, doc, slot, row.visible !== true)),
      remove: () => change((n) => removeEffect(n, doc, slot)),
    };
  }
  function settings(row: EffectRow) {
    const { members, slot } = row;
    const included = new Set(members.map((n) => n.id));
    const edit: EffectChange = (get, preview, key) =>
      change((n) => (included.has(n.id) ? get(n) : undefined), preview, key);
    if (slot === "liquidGlass")
      return {
        type: "glass" as const,
        controls: glassControls(members, doc, disabled, gesture, edit),
      };
    const key = "effect-" + slot;
    const cancel = () => gesture.cancel(key);
    function number(
      label: string,
      value: number | undefined,
      apply: (n: DesignNode, v: number) => Partial<NodeStyle> | undefined,
    ) {
      const set = (raw: string, preview = false) => {
        if (raw === "") return cancel();
        const amount = Number(raw);
        if (Number.isFinite(amount))
          edit((n) => apply(n, amount), preview, key);
      };
      return {
        label,
        value,
        numeric: true,
        disabled,
        onPreview: (raw: string) => set(raw, true),
        onCommit: (raw: string) => set(raw),
      };
    }
    if (slot === "blur" || slot === "backdropBlur")
      return {
        type: "blur" as const,
        field: number(
          effectLabels[slot],
          shared(members.map((n) => n.style[slot])),
          (n, v) => setBlur(n, doc, slot, v),
        ),
        property: slot,
      };
    const shadows = members.map((n) => n.style.shadows![slot]);
    const setShadow = (patch: Partial<Shadow>, preview = false) =>
      edit((n) => changeShadow(n, slot, patch), preview, key);
    const prefix = `阴影 ${slot + 1}`;
    const color: ColorProps = {
      label: prefix,
      color: shadows[0].color,
      alpha: shadows[0].opacity,
      disabled,
      palette: getPalette,
      mixedColor: shared(shadows.map((s) => s.color)) === undefined,
      mixedAlpha: shared(shadows.map((s) => s.opacity)) === undefined,
      onCancelPreview: cancel,
      onPreview: (color, opacity, channel) =>
        setShadow(channel === "alpha" ? { opacity } : { color }, true),
      onChange: (color, opacity, channel) =>
        setShadow({
          ...(channel !== "alpha" && { color }),
          ...(channel !== "color" && { opacity }),
        }),
    };
    const fields = (
      [
        ["x", "X"],
        ["y", "Y"],
        ["blur", "模糊"],
        ["spread", "扩散"],
      ] as const
    ).map(([k, label]) => ({
      ...number(
        prefix + " " + label,
        shared(shadows.map((s) => s[k])),
        (n, v) =>
          changeShadow(n, slot, {
            [k]: Math.max(k === "blur" ? 0 : -1000, Math.min(1000, v)),
          }),
      ),
      prefixText: label,
    }));
    return { type: "shadow" as const, fields, color };
  }
  return {
    disabled,
    commonShadows,
    rows: rows.map(describe),
    types,
    choose,
    settings,
    move,
  };
}
export type EffectEditor = ReturnType<typeof effectEditor>;
export type InspectorEffect = EffectEditor["rows"][number];
