import { useState } from "react";
import type { LayoutRule } from "../domain/layout-breakpoints";
export type LayoutBreakpointsProps = {
  rules?: LayoutRule[];
  activeMaxWidth?: number;
  grid: boolean;
  appearanceOnly?: boolean;
  baseFill?: string;
  disabled?: boolean;
  previewBlocked?: boolean;
  commit: (rules: LayoutRule[] | undefined) => void;
};
export function useLayoutBreakpoints({
  rules = [],
  activeMaxWidth,
  grid,
  appearanceOnly = false,
  baseFill = "#ffffff",
  disabled: locked = false,
  previewBlocked = false,
  commit: write,
}: LayoutBreakpointsProps) {
  const disabled = locked || previewBlocked;
  const commit = (next: LayoutRule[] | undefined) => {
    if (!disabled) write(next);
  };
  const [open, setOpen] = useState(false);
  const used = new Set(rules.map((r) => r.maxWidth));
  const add = () => {
    let max =
      [768, 480, 1024, 1280, 1440, 640, 360, 1920].find((n) => !used.has(n)) ??
      1;
    while (used.has(max)) max++;
    commit([
      ...rules,
      { maxWidth: max, ...(grid && !appearanceOnly ? { columns: 1 } : {}) },
    ]);
    setOpen(true);
  };

  function remove(i: number) {
    commit(rules.length > 1 ? rules.filter((_, j) => j !== i) : undefined);
  }
  function validate(i: number, key: keyof LayoutRule, n: number) {
    return key === "maxWidth" &&
      rules.some((b, j) => j !== i && b.maxWidth === n)
      ? `已存在 ${n} px 断点`
      : undefined;
  }
  function setField(
    i: number,
    key: Exclude<keyof LayoutRule, "fill">,
    n?: number,
  ) {
    const value = key === "opacity" && n !== undefined ? n / 100 : n;
    commit(
      rules.map((rule, j) => (j === i ? { ...rule, [key]: value } : rule)),
    );
  }
  function setFill(i: number, fill?: string) {
    commit(rules.map((b, j) => (i === j ? { ...b, fill } : b)));
  }

  return {
    rules,
    activeMaxWidth,
    grid,
    appearanceOnly,
    baseFill,
    disabled,
    open,
    setOpen,
    add,
    remove,
    validate,
    setField,
    setFill,
  };
}
