import { useEffect, useId, useRef, useState } from "react";
import type { EditorController } from "./useEditor";
import type { DesignNode } from "../domain/document";
import { instanceAncestor } from "../domain/tree";

export type Control = NonNullable<DesignNode["control"]>;

export type Props = {
  editor: EditorController;
  nodes: readonly DesignNode[];
  disabled: boolean;
};

export const names = {
  value: "初始值",
  min: "最小值",
  max: "最大值",
  step: "步长",
};

export type NumericKey = keyof typeof names;

type Update = (transform: (control: Control) => Control) => void;

export function shared<T>(controls: Control[], read: (control: Control) => T) {
  const first = read(controls[0]);
  return controls.every((c) => read(c) === first) ? first : undefined;
}

export function useControlInspector({ editor: e, nodes, disabled }: Props) {
  const controls = nodes.map((n) => n.control!);
  const kind = shared(controls, (c) => c.kind);
  const protectedChild = nodes.some((n) => instanceAncestor(e.committed, n.id));
  const readOnly = disabled || e.devMode || e.hasPreview || !e.tabActive;
  const update: Update = (transform) => {
    if (
      readOnly ||
      e.previewRef.current ||
      e.historyRef.current.present !== e.committed
    )
      return;
    const operations = nodes.flatMap((node, i) => {
      const control = transform(controls[i]);
      return JSON.stringify(control) === JSON.stringify(controls[i])
        ? []
        : [{ type: "update" as const, id: node.id, patch: { control } }];
    });
    if (operations.length) e.attempt(() => e.apply(operations));
  };
  const numeric =
    kind === "slider" || kind === "stepper" || kind === "progress";
  const toggle = controls.every(
    (c) => c.kind === "switch" || c.kind === "checkbox",
  );
  const fields: NumericKey[] =
    kind === "progress"
      ? ["value", "min", "max"]
      : ["value", "step", "min", "max"];
  const setLabel = (label: string) => update((c) => ({ ...c, label }));
  const setValue = (value: boolean | string) =>
    update((c) => ({ ...c, value }));
  const setDisabled = (disabled: boolean) =>
    update((c) => ({ ...c, disabled }));
  const setNumber = (key: NumericKey, raw: string) =>
    update((c) => ({ ...c, [key]: Number(raw) }));
  return {
    nodes,
    controls,
    kind,
    protectedChild,
    readOnly,
    segments: { controls, update },
    setLabel,
    setValue,
    setDisabled,
    setNumber,
    numeric,
    toggle,
    fields,
  };
}

export type TextEntryProps = {
  label: string;
  value: string | undefined;
  commit: (raw: string) => void;
  validate: (raw: string) => string | undefined;
  numeric?: boolean;
  step?: number;
};
export function useTextEntry({
  label,
  value,
  commit,
  validate,
  numeric = false,
  step,
}: TextEntryProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const errorId = useId();
  const cancel = useRef(false);
  useEffect(() => {
    setDraft(null);
    setError(undefined);
  }, [value]);
  function changeDraft(ev: React.ChangeEvent<HTMLInputElement>) {
    setDraft(ev.currentTarget.value);
    setError(undefined);
  }
  function handleDraftKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") cancel.current = true;
      else if (draft !== null) {
        const message = validate(draft);
        if (message) {
          setError(message);
          return;
        }
      }
      ev.currentTarget.blur();
    } else if (numeric && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      const n = Number(draft ?? value);
      if (!Number.isFinite(n)) return;
      const next =
        n +
        (ev.key === "ArrowUp" ? 1 : -1) *
          (step ?? 1) *
          (ev.shiftKey ? 10 : ev.altKey && step === undefined ? 0.1 : 1);
      setDraft(String(Number(next.toPrecision(14))));
      setError(undefined);
    }
  }
  function finishDraft(ev: React.FocusEvent<HTMLInputElement>) {
    const raw = ev.currentTarget.value;
    const skip = cancel.current;
    cancel.current = false;
    if (!skip && raw !== value && (draft !== null || raw !== "")) {
      const message = validate(raw);
      if (message) {
        setError(message);
        return;
      }
      commit(raw);
    }
    setError(undefined);
    setDraft(null);
  }
  return {
    changeDraft,
    handleDraftKey,
    finishDraft,
    label,
    value,
    numeric,
    draft,
    error,
    errorId,
  };
}

export function segmentIndex(c: Control) {
  const options = c.options ?? [];
  const label = typeof c.value === "string" ? options.indexOf(c.value) : -1;
  const index = label >= 0 ? label : Number(c.value);
  return Number.isInteger(index) && index >= 0 && index < options.length
    ? index
    : -1;
}

export function withSegments(
  c: Control,
  options: string[],
  index: number,
): Control {
  const value = typeof c.value === "string" ? options[index] : index;
  return { ...c, options, value };
}

export type SegmentsProps = {
  controls: Control[];
  update: Update;
};
export function useSegments({ controls, update }: SegmentsProps) {
  const options = controls[0].options ?? [];
  const active = shared(controls, segmentIndex);
  const list = useRef<HTMLDetailsElement>(null);
  const move = (index: number, dir: number) => {
    const next = options.slice();
    const target = index + dir;
    [next[index], next[target]] = [next[target], next[index]];
    update((c) => {
      const selected = segmentIndex(c);
      return withSegments(
        c,
        next,
        selected === index
          ? target
          : selected === target
            ? index
            : Math.max(0, selected),
      );
    });
  };
  const add = () => {
    let n = options.length + 1;
    while (options.includes("选项 " + n)) n++;
    const next = [...options, "选项 " + n];
    update((c) => withSegments(c, next, Math.max(0, segmentIndex(c))));
    requestAnimationFrame(() => {
      const field = list.current?.querySelectorAll("input")[next.length - 1];
      field?.focus();
      field?.select();
      field?.scrollIntoView({ block: "nearest" });
    });
  };
  function chooseSegment(event: React.ChangeEvent<HTMLSelectElement>) {
    const index = Number(event.currentTarget.value);
    if (!options[index]) return;
    update((c) => withSegments(c, options, index));
  }
  function removeSegment(index: number) {
    if (options.length < 2 || controls.some((c) => segmentIndex(c) === index))
      return;
    const next = options.filter((_, j) => j !== index);
    update((c) => {
      const old = segmentIndex(c);
      return withSegments(c, next, old > index ? old - 1 : Math.max(0, old));
    });
  }
  function validateSegment(index: number, value: string) {
    const name = value.trim();
    if (!name) return "请输入选项名称";
    if (name.length > 200) return "选项名称最多 200 个字符";
    if (options.some((option, j) => index !== j && option === name))
      return "选项名称已使用";
  }
  function renameSegment(index: number, value: string) {
    if (validateSegment(index, value)) return;
    const next = options.slice();
    next[index] = value.trim();
    update((c) => withSegments(c, next, Math.max(0, segmentIndex(c))));
  }
  return {
    controls,
    options,
    active,
    list,
    move,
    add,
    chooseSegment,
    removeSegment,
    renameSegment,
    validateSegment,
  };
}

export function rangeError(controls: Control[], key: NumericKey, raw: string) {
  const n = Number(raw);
  if (
    !raw.trim() ||
    !Number.isFinite(n) ||
    !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(raw.trim())
  )
    return "请输入有效数字";
  for (const c of controls) {
    const min = key === "min" ? n : (c.min ?? 0),
      max = key === "max" ? n : (c.max ?? 100),
      step = key === "step" ? n : (c.step ?? 1),
      value = key === "value" ? n : Number(c.value);
    if (min >= max) return "最大值须大于最小值";
    if (value < min || value > max)
      return key === "value"
        ? "请输入 " + min + " 到 " + max + " 之间的值"
        : "范围须包含当前值 " + value;
    if (c.kind === "progress") continue;
    if (step <= 0) return "步长须大于 0";
    const steps = (value - min) / step;
    if (c.kind === "slider" && Math.abs(steps - Math.round(steps)) > 1e-8)
      return "初始值须从最小值按步长递增";
  }
}
