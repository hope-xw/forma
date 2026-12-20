import { useLayoutEffect, useRef, useState } from "react";
import type { EditorController } from "./useEditor";
import type {
  LibraryComponent,
  ComponentVariant,
} from "../domain/library-schema";
import { localMasters } from "../domain/component-masters";
import { ancestors, instanceOwner, isLocked } from "../domain/tree";

export type MasterVariantsProps = {
  editor: EditorController;
  component: LibraryComponent;
  variant: ComponentVariant;
  id: string;
};
export function useMasterVariants({
  editor: e,
  component,
  variant,
  id,
}: MasterVariantsProps) {
  const axes = Object.keys(variant.properties);
  const [selected, setSelected] = useState<string | null>(axes[0] ?? null);
  const [name, setName] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [next, setNext] = useState("");
  // Undo/redo can replace a renamed property while this editor stays mounted.
  // null means an explicit request to add a new property, not a missing key.
  const index = useRef(0);
  const axis =
    selected === null
      ? null
      : axes.includes(selected)
        ? selected
        : (axes[index.current] ?? axes[0] ?? null);
  useLayoutEffect(() => {
    if (axis) index.current = axes.indexOf(axis);
    if (axis !== selected) {
      setSelected(axis);
      setName(null);
      setCurrent(null);
      setNext("");
    }
  }, [axis, selected, variant.properties]);
  const label = (name ?? axis ?? (axes.length ? "" : "状态")).trim();
  const currentValue = current ?? (axis ? variant.properties[axis] : "默认");
  const choose = (axis: string | null) => {
    setSelected(axis);
    setCurrent(null);
    setName(null);
    setNext("");
  };
  const changed =
    !!axis &&
    (label !== axis || currentValue.trim() !== variant.properties[axis]);
  const arrangeVariants = () =>
    e.attempt(() => e.apply([{ type: "arrangeComponentSet", id }]));
  const unlinkVariant = () =>
    e.attempt(() => e.apply([{ type: "unlinkComponentVariant", id }]));
  const editVariant = () =>
    e.attempt(() => {
      if (!axis) return;

      e.apply([
        {
          type: "editVariantProperty",
          id,
          axis,
          newAxis: label,
          value: currentValue.trim(),
        },
      ]);
      choose(label);
    });
  const duplicateVariant = () =>
    e.attempt(() => {
      const newId = crypto.randomUUID();
      e.apply([
        {
          type: "addComponentVariant",
          id,
          newId,
          variantId: crypto.randomUUID(),
          axis: label,
          value: next.trim(),
          defaultValue: currentValue.trim(),
        },
      ]);
      e.setSelection([newId]);
      requestAnimationFrame(() => e.api.current?.fit([newId]));
    });
  function handleAxisKey(ev: React.KeyboardEvent<HTMLFieldSetElement>) {
    if (
      ev.key !== "Escape" ||
      ev.nativeEvent.isComposing ||
      !(ev.target instanceof HTMLInputElement)
    )
      return;
    ev.preventDefault();
    ev.stopPropagation();
    choose(axis ?? axes[0] ?? null);
  }
  return {
    handleAxisKey,
    e,
    component,
    variant,
    id,
    axes,
    name,
    setName,
    setCurrent,
    next,
    setNext,
    axis,
    label,
    currentValue,
    choose,
    changed,
    arrangeVariants,
    unlinkVariant,
    editVariant,
    duplicateVariant,
  };
}

export type CombineVariantsProps = { editor: EditorController };
export function useCombineVariants({ editor: e }: CombineVariantsProps) {
  const nodes = e.selected;
  const prefix = nodes[0]?.name.split("/")[0].trim();
  const sharedPrefix =
    prefix && nodes.every((n) => n.name.split("/")[0].trim() === prefix)
      ? prefix
      : "";
  const [name, setName] = useState(sharedPrefix),
    [axis, setAxis] = useState("状态"),
    [values, setValues] = useState<Record<string, string>>({});
  if (
    nodes.length < 2 ||
    nodes.length > 200 ||
    nodes.some(
      (n) =>
        n.componentSet ||
        n.type !== nodes[0].type ||
        instanceOwner(e.doc, n.id) ||
        isLocked(e.doc, n.id),
    )
  )
    return null;
  const selected = new Set(e.selection);
  if (nodes.some((n) => ancestors(e.doc, n.id).some((p) => selected.has(p.id))))
    return null;
  const counts = new Map<string, number>();
  for (const n of nodes) counts.set(n.name, (counts.get(n.name) ?? 0) + 1);
  const labels = new Map(
    nodes.map((n, i) => [
      n.id,
      (counts.get(n.name) ?? 0) > 1 ? n.name + " · " + (i + 1) : n.name,
    ]),
  );
  const value = (n: (typeof nodes)[number]) =>
    Object.hasOwn(values, n.id)
      ? values[n.id]
      : sharedPrefix && n.name.includes("/")
        ? n.name.split("/").slice(1).join(" / ").trim()
        : labels.get(n.id)!;
  const copies = localMasters(e.doc).some((m) => selected.has(m.nodeId));
  const seen = new Set<string>();
  const duplicateValues = new Set<string>();
  for (const node of nodes) {
    const label = value(node).trim();
    if (label && seen.has(label)) duplicateValues.add(label);
    seen.add(label);
  }
  const ready =
    name.trim() && axis.trim() && !seen.has("") && !duplicateValues.size;
  const combineVariants = () =>
    e.attempt(() => {
      const libraryId = crypto.randomUUID();
      e.apply([
        {
          type: "createVariantSet",
          canvas: true,
          libraryId,
          name: name.trim(),
          axis: axis.trim(),
          members: nodes.map((n) => ({
            id: n.id,
            value: value(n).trim(),
            variantId: crypto.randomUUID(),
          })),
        },
      ]);
      const root =
        e.historyRef.current.present.libraries?.[libraryId]?.components[0]
          .master?.nodeId;
      if (root) {
        e.setSelection([root]);
        requestAnimationFrame(() => e.api.current?.fit([root]));
      }
    });
  return {
    nodes,
    name,
    setName,
    axis,
    setAxis,
    values,
    setValues,
    labels,
    value,
    copies,
    duplicateValues,
    ready,
    combineVariants,
  };
}
