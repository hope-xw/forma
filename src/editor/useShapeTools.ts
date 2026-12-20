import { listen } from "./events";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { ShapeTool } from "../domain/shape-tools";
import type { Tool } from "./useEditor";

export type ExtendedTool =
  Tool | "section" | "slice" | "scale" | "pencil" | "comment";

export interface ToolGroupItem<T extends ExtendedTool> {
  id: T;
  label: string;
  ariaLabel: string;
  tip: string;
  key: string;
  desc: string;
  icon: ComponentType<{ size?: number }>;
}

export type ShapeToolsProps = {
  tool: ExtendedTool;
  choose: (id: ShapeTool) => void;
};
export function useShapeTools(
  { tool, choose }: ShapeToolsProps,
  shapes: Record<ShapeTool, unknown>,
) {
  const [last, setLast] = useState<ShapeTool>("rectangle");
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null),
    toggle = useRef<HTMLButtonElement>(null);
  const active = Object.hasOwn(shapes, tool);
  const current = active ? (tool as ShapeTool) : last;
  useEffect(() => {
    if (active) setLast(tool as ShapeTool);
  }, [active, tool]);
  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (!group.current?.contains(ev.target as Node)) setOpen(false);
    };
    const stopOutsideClick = listen(document, "pointerdown", outside);
    group.current
      ?.querySelector<HTMLButtonElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      )
      ?.focus();
    return stopOutsideClick;
  }, [open]);
  const select = (id: ShapeTool) => {
    setOpen(false);
    setLast(id);
    choose(id);
  };
  const handleShapeToggle = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
    }
  };
  const handleShapeKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      setOpen(false);
      toggle.current?.focus();
      return;
    }
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      items[
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? items.length - 1
            : (i + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length
      ].focus();
    }
  };

  return {
    handleShapeToggle,
    handleShapeKeys,
    active,
    choose,
    open,
    setOpen,
    group,
    toggle,
    current,
    select,
  };
}

export type ToolGroupPickerProps<T extends ExtendedTool> = {
  tool: ExtendedTool;
  choose: (id: T) => void;
  items: readonly ToolGroupItem<T>[];
  defaultTool: T;
  menuLabel: string;
  disclosureTip: string;
  disclosureDesc: string;
};
export function useToolGroupPicker<T extends ExtendedTool>({
  tool,
  choose,
  items,
  defaultTool,
  menuLabel,
  disclosureTip,
  disclosureDesc,
}: ToolGroupPickerProps<T>) {
  const [last, setLast] = useState<T>(defaultTool);
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const activeItem = items.find((item) => item.id === tool);
  const active = Boolean(activeItem);
  const current =
    activeItem ?? items.find((item) => item.id === last) ?? items[0];

  useEffect(() => {
    if (activeItem) setLast(activeItem.id);
  }, [activeItem]);

  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (!group.current?.contains(ev.target as Node)) setOpen(false);
    };
    const stopOutsideClick = listen(document, "pointerdown", outside);
    group.current
      ?.querySelector<HTMLButtonElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      )
      ?.focus();
    return stopOutsideClick;
  }, [open]);

  const select = (id: T) => {
    setOpen(false);
    setLast(id);
    choose(id);
  };
  const handleToolToggle = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
    }
  };
  const handleToolKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      setOpen(false);
      toggle.current?.focus();
      return;
    }
    const btns = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      btns[
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? btns.length - 1
            : (i + (e.key === "ArrowUp" ? -1 : 1) + btns.length) % btns.length
      ]?.focus();
    }
  };

  return {
    handleToolToggle,
    handleToolKeys,
    choose,
    items,
    menuLabel,
    disclosureTip,
    disclosureDesc,
    open,
    setOpen,
    group,
    toggle,
    active,
    current,
    select,
  };
}
