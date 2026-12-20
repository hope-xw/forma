import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAnchoredPopover } from "./useAnchoredPopover";
import { useModalDialog } from "./useModalDialog";

import type { EditorController } from "./useEditor";
import { localMasters } from "../domain/component-masters";
import { isLocked, subtreeIds } from "../domain/tree";
import { findLayer } from "../domain/scene-index";
import { instanceSource } from "../domain/library";
import type { Operation } from "../domain/commands";
import type { ExposedProperty } from "../domain/library-schema";
import type { DesignNode } from "../domain/node";

type Source = NonNullable<ReturnType<typeof instanceSource>>;

export type InstanceSelection = { root: DesignNode; source: Source };

export function sameValue<T>(values: T[]) {
  return values.every((v) => v === values[0]) ? values[0] : undefined;
}

export const componentKey = (id: string, component: string) =>
  JSON.stringify([id, component]);

export type MasterPropertiesProps = {
  editor: EditorController;
  id: string;
};
export function useMasterProperties({ editor: e, id }: MasterPropertiesProps) {
  const m = localMasters(e.doc).find((m) => m.nodeId === id);
  const [target, setTarget] = useState(""),
    [kind, setKind] = useState<ExposedProperty["kind"] | "inherited">("text"),
    [name, setName] = useState("");
  if (!m) return null;
  const properties = m.component.exposed ?? [];
  const template = m.variant.nodes;
  const byId = new Map(template.map((n) => [n.id, n]));
  const inherited = template.flatMap((slot) => {
    const live = findLayer(e.doc, slot.id);
    if (!live?.instance) return [];
    const fields = instanceSource(e.doc, live)?.component.exposed ?? [];
    if (!fields.length) return [];
    const children = new Map(
      [...subtreeIds(e.doc, [live.id])].map((id) => [
        findLayer(e.doc, id)?.templateKey,
        id,
      ]),
    );
    return fields.flatMap((field) => {
      const layer = byId.get(children.get(field.target) ?? "");
      if (!layer?.templateKey) return [];
      return [
        {
          id: JSON.stringify([slot.id, field.id]),
          label: slot.name + " / " + field.name,
          suggested: field.name,
          kind: field.kind,
          target: layer.templateKey,
        },
      ];
    });
  });
  const available =
    kind === "inherited"
      ? inherited
      : template
          .filter((n) =>
            kind === "swap"
              ? n.nestedSlot
              : kind === "visible" || n.type === "text" || n.type === "button",
          )
          .map((n) => ({
            id: n.templateKey!,
            label: n.name,
            suggested: "",
            kind,
            target: n.templateKey!,
          }));
  const selected = available.find((n) => n.id === target) ?? available[0];
  const propertyName = name.trim() || selected?.suggested || "";
  const duplicate =
    !!propertyName &&
    properties.some(
      (p) => p.name === propertyName || p.previousNames?.includes(propertyName),
    );
  const commit = (next: ExposedProperty[]) =>
    e.attempt(() =>
      e.apply([
        {
          type: "setComponentProperties",
          id,
          libraryId: m.library.id,
          componentId: m.component.id,
          properties: next,
        },
      ]),
    );
  const renameProperty = (
    p: ExposedProperty,
    ev: React.FocusEvent<HTMLInputElement>,
  ) => {
    const value = ev.currentTarget.value.trim();
    ev.currentTarget.value = p.name;
    if (value && value !== p.name)
      commit(
        properties.map((other) =>
          other.id === p.id ? { ...other, name: value } : other,
        ),
      );
  };
  const handlePropertyKeys = (
    p: ExposedProperty,
    ev: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape") ev.currentTarget.value = p.name;
    if (ev.key === "Enter" || ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      ev.currentTarget.blur();
    }
  };
  const deleteProperty = (p: ExposedProperty) =>
    commit(properties.filter((s) => s.id !== p.id));
  const exposeProperty = () => {
    commit([
      ...properties,
      {
        id: crypto.randomUUID(),
        name: propertyName,
        kind: selected.kind,
        target: selected.target,
      },
    ]);
    setName("");
  };

  return {
    renameProperty,
    handlePropertyKeys,
    deleteProperty,
    exposeProperty,
    e,
    id,
    m,
    setTarget,
    kind,
    setKind,
    name,
    setName,
    properties,
    template,
    inherited,
    available,
    selected,
    propertyName,
    duplicate,
  };
}

export type InstancePropertiesProps = {
  editor: EditorController;
  selection: InstanceSelection[];
};
export function useInstanceProperties({
  editor: e,
  selection,
}: InstancePropertiesProps) {
  const libs = Object.values(e.doc.libraries ?? {});
  const selectionKey = JSON.stringify(selection.map(({ root }) => root.id));
  const locked =
    Boolean(e.previewRef?.current && e.doc !== e.committed) ||
    selection.some(({ root }) => isLocked(e.doc, root.id));
  const commit = (ops: Operation[]) => {
    if (ops.length && !e.previewRef?.current) e.attempt(() => e.apply(ops));
  };
  const selectedComponentKeys = new Set(
    selection.map(({ source }) =>
      componentKey(source.library.id, source.component.id),
    ),
  );
  const groups = libs.map((library) => ({
    library,
    components: library.components.filter((component) => {
      const key = componentKey(library.id, component.id);
      if (
        component.category === "Figma 插槽内容" &&
        !selectedComponentKeys.has(key)
      )
        return false;
      const template = component.variants[0].nodes.find((n) => !n.parentId);
      return selection.every(
        ({ root }) =>
          template?.type === root.type &&
          template.templateKey === root.templateKey,
      );
    }),
  }));
  const choices = groups.flatMap(({ library, components }) =>
    components.map((component) => ({ library, component })),
  );
  const componentValue = sameValue(
    selection.map(({ source }) =>
      componentKey(source.library.id, source.component.id),
    ),
  );
  const swapComponent = (nextKey: string) => {
    const item = choices.find(
      ({ library, component }) =>
        componentKey(library.id, component.id) === nextKey,
    );
    if (!item) return;
    commit(
      selection
        .filter(
          ({ source }) =>
            source.library.id !== item.library.id ||
            source.component.id !== item.component.id,
        )
        .map(({ root }) => ({
          type: "swapInstance",
          id: root.id,
          libraryId: item.library.id,
          componentId: item.component.id,
          variantId: item.component.variants[0].id,
        })),
    );
  };
  const targets = selection.map(({ root, source }) => {
    const layers = new Map<string, DesignNode>();
    if (source.component.exposed?.length) {
      for (const id of subtreeIds(e.doc, [root.id])) {
        const n = findLayer(e.doc, id);
        if (n?.templateKey) layers.set(n.templateKey, n);
      }
    }
    return { root, source, layers };
  });
  const swapSlot = (
    bound: readonly { root: DesignNode; prop: ExposedProperty }[],
    selected: readonly string[],
    choice: string,
  ) => {
    const pick: [string, string, string] | undefined = choice
      ? JSON.parse(choice)
      : undefined;
    commit(
      bound.flatMap(({ root, prop }, i) =>
        selected[i] === choice
          ? []
          : [
              {
                type: "setInstanceSlot",
                id: root.id,
                property: prop.id,
                value: pick && {
                  libraryId: pick[0],
                  componentId: pick[1],
                  variantId: pick[2],
                },
              },
            ],
      ),
    );
  };

  const setInstanceVisibility = (
    bound: { layer: DesignNode }[],
    ev: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const hidden = !ev.target.checked;
    commit(
      bound
        .filter(({ layer }) => layer.hidden !== hidden)
        .map(({ layer }) => ({
          type: "update",
          id: layer.id,
          patch: { hidden },
        })),
    );
  };
  const changeInstanceText = (
    bound: { layer: DesignNode }[],
    ev: React.FocusEvent<HTMLInputElement>,
  ) => {
    if (!ev.currentTarget.dataset.edited) return;
    delete ev.currentTarget.dataset.edited;
    const text = ev.currentTarget.value;
    commit(
      bound
        .filter(({ layer }) => layer.text !== text)
        .map(({ layer }) => ({
          type: "update",
          id: layer.id,
          patch: { text },
        })),
    );
  };
  const handleInstanceTextKeys = (
    value: string | undefined,
    ev: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape") {
      delete ev.currentTarget.dataset.edited;
      ev.currentTarget.value = value ?? "";
    }
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      ev.currentTarget.blur();
    }
  };

  return {
    swapSlot,
    setInstanceVisibility,
    markInstanceText(ev: React.ChangeEvent<HTMLInputElement>) {
      ev.currentTarget.dataset.edited = "true";
    },
    changeInstanceText,
    handleInstanceTextKeys,
    e,
    selection,
    libs,
    selectionKey,
    locked,
    groups,
    choices,
    componentValue,
    swapComponent,
    targets,
  };
}

export type VariantPropertiesProps = {
  editor: EditorController;
  selection: InstanceSelection[];
  locked: boolean;
};
export function useVariantProperties({
  editor: e,
  selection,
  locked,
}: VariantPropertiesProps) {
  const first = selection[0].source;
  const selectAlternative = (
    alternatives: Map<string, string>[],
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const pick = ev.target.value;
    const ops: Operation[] = [];
    selection.forEach(({ root }, i) => {
      const id = alternatives[i].get(pick);
      if (id && id !== root.instance?.variantId)
        ops.push({
          type: "switchInstance",
          id: root.id,
          variantId: id,
        });
    });
    if (ops.length) e.attempt(() => e.apply(ops));
  };
  return { selection, locked, first, selectAlternative };
}

export interface SlotOption {
  key: string;
  label: string;
  group: string;
  validate?(): void;
}

export type SlotSwapPickerProps = {
  ariaLabel: string;
  disabled: boolean;
  value: string | undefined;
  options: SlotOption[];
  onSelect(choice: string): void;
  allowReset?: boolean;
};
export function useSlotSwapPicker({
  ariaLabel,
  disabled,
  value,
  options,
  onSelect,
  allowReset = true,
}: SlotSwapPickerProps) {
  const [requestedOpen, setOpen] = useState(false);
  const open = requestedOpen && !disabled;
  const [query, setQuery] = useState("");
  const [blocked, setBlocked] = useState<{ key: string; reason: string }>();
  // A full plan can traverse the whole instance. Check only the hovered or
  // focused item, then validate again before committing the replacement.
  const check = (option: SlotOption) => {
    try {
      option.validate?.();
      setBlocked(undefined);
      return true;
    } catch (error) {
      setBlocked({
        key: option.key,
        reason: error instanceof Error ? error.message : "无法替换此实例",
      });
      return false;
    }
  };
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useModalDialog(open, () => setOpen(false));
  useAnchoredPopover({
    open,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: "left",
    onClose: () => setOpen(false),
  });
  useLayoutEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const currentLabel =
    value === undefined
      ? "多值"
      : value === ""
        ? "主组件默认"
        : (options.find((o) => o.key === value)?.label ?? "自定义插槽内容");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? options.filter(
          (o) =>
            o.label.toLowerCase().includes(q) ||
            o.group.toLowerCase().includes(q),
        )
      : options;
    return { items: list.slice(0, 60), total: list.length };
  }, [options, query]);
  return {
    togglePicker() {
      setQuery("");
      setBlocked(undefined);
      setOpen((v) => !v);
    },
    changeQuery(value: string) {
      setQuery(value);
      setBlocked(undefined);
    },
    clearSlot() {
      onSelect("");
      setOpen(false);
    },
    chooseSlot(opt: SlotOption) {
      if (!check(opt)) return;
      onSelect(opt.key);
      setOpen(false);
    },

    ariaLabel,
    disabled,
    value,
    options,
    onSelect,
    allowReset,
    setOpen,
    open,
    query,
    setQuery,
    blocked,
    setBlocked,
    check,
    trigger,
    popup,
    currentLabel,
    filtered,
  };
}
