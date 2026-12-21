import { usePanelIntent } from "./usePanelIntent";
import { usePointerSession } from "./usePointerSession";
import type { PaintChannel } from "./color-context";
import type { NodeStyle } from "../domain/document";
import { effectEditor } from "./inspector-effects";
import { usePropertyGesture } from "./usePropertyGesture";
import { defaultStyle } from "../domain/node";
import {
  propertyLabels,
  styleGroups,
  type VariableProperty,
} from "../domain/design-properties";
export const colorAlpha = {
  fill: "fillOpacity",
  stroke: "strokeOpacity",
  color: "colorOpacity",
} as const;
export const textStyleInputs = new Set([
  "fontFamily",
  "textAlign",
  "gridTracks",
  "gridRowTracks",
  "fontVariationSettings",
  "fontFeatureSettings",
  "strokeDash",
]);

import { nativeDesignSystem } from "../design-system/tokens";
import {
  bindingValueSchema,
  mergeDesignSystem,
  parseDesignSystem,
  resolveVariable,
  resolveNode,
} from "../domain/design-system";
import { saveRules } from "../domain/layout-breakpoints";

import { useEditorPort } from "./useEditorPort";
import { ZodError } from "zod";
import { useMemo, useRef, useState } from "react";
import type { EditorController } from "./useEditor";
import { useModalDialog } from "./useModalDialog";
import {
  emptyDesignSystem,
  type DesignSystem,
  type DesignVariable,
  type VariableValue,
} from "../domain/design-system-schema";

import {
  captureStyle,
  applyReusableStyle,
  migrateLegacyTokens,
} from "../domain/design-system-actions";

export const names = {
  color: "颜色",
  number: "数值",
  string: "字符串",
  boolean: "布尔",
};

export type DesignSystemDialogProps = {
  editor: EditorController;
  initialView?: "variables" | "styles";
  initialStyleId?: string;
  close(): void;
};
export function useDesignSystemDialog({
  editor: e,
  initialView = "variables",
  initialStyleId = "",
  close,
}: DesignSystemDialogProps) {
  const trackPointer = usePointerSession(e.tabActive, e.documentSession);
  const { download } = useEditorPort("files");
  const host = useEditorPort("host");

  const modal = useModalDialog(true, close, false),
    file = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"variables" | "styles">(initialView),
    [collectionId, setCollectionId] = useState(""),
    [groupFilter, setGroupFilter] = useState(""),
    [selected, setSelected] = useState(initialStyleId),
    [query, setQuery] = useState(""),
    [type, setType] = useState<DesignVariable["type"]>("color"),
    [newStyleKind, setNewStyleKind] =
      useState<keyof typeof styleGroups>("paint"),
    [dragOffset, setDragOffset] = useState({ x: 0, y: 0 }),
    [error, setError] = useState("");
  usePanelIntent(["importTokens"], () =>
    modal.current
      ?.querySelector<HTMLButtonElement>('[aria-label="导入设计系统"]')
      ?.focus(),
  );
  const system = e.doc.designSystem ?? emptyDesignSystem(),
    collections = Object.values(system.collections),
    collection = system.collections[collectionId] ?? collections[0];
  const act = (work: () => void) => {
    try {
      work();
      setError("");
    } catch (err) {
      if (err instanceof ZodError) {
        const issue = err.issues[0];
        const detail =
          issue?.code === "too_big"
            ? "不能超过 " + issue.maximum
            : issue?.code === "too_small"
              ? "不能小于 " + issue.minimum
              : "请检查格式和作用域";
        setError("输入与属性要求不符，" + detail + "。未保存此次修改。");
      } else setError(err instanceof Error ? err.message : "操作失败");
    }
  };
  const mutate = (work: (system: DesignSystem) => void) =>
    act(() => {
      const next = structuredClone(system);
      work(next);
      e.apply([{ type: "setDesignSystem", system: next }]);
    });
  const collectionVariables = useMemo(
    () =>
      Object.values(system.variables).filter(
        (v) => v.collectionId === collection?.id,
      ),
    [system.variables, collection?.id],
  );
  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of collectionVariables) {
      const slash = v.name.indexOf("/");
      if (slash > 0) {
        const prefix = v.name.slice(0, slash);
        counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
      }
    }
    return [...counts.entries()];
  }, [collectionVariables]);
  const variables = collectionVariables.filter(
    (v) =>
      (!groupFilter || v.name.startsWith(groupFilter + "/")) &&
      v.name.toLowerCase().includes(query.toLowerCase()),
  );
  const startHeaderDrag = (ev: React.PointerEvent<HTMLDivElement>) => {
    if ((ev.target as HTMLElement).closest("button,input,select")) return;
    ev.preventDefault();
    const box = modal.current!.getBoundingClientRect();
    const startX = ev.clientX,
      startY = ev.clientY,
      baseX = box.left + (box.width - window.innerWidth) / 2,
      baseY = box.top + (box.height - window.innerHeight) / 2;
    const onMove = (moveEv: PointerEvent) => {
      setDragOffset({
        x: baseX + moveEv.clientX - startX,
        y: baseY + moveEv.clientY - startY,
      });
    };
    trackPointer(ev, onMove);
  };
  const addStyle = () => {
    const id = crypto.randomUUID();
    const existingCount = Object.values(system.styles).filter(
      (s) => s.kind === newStyleKind,
    ).length;
    const labelMap = {
      paint: "颜色样式",
      stroke: "描边样式",
      text: "文字样式",
      effect: "效果样式",
      grid: "网格样式",
    } as const;
    const styleName = `${labelMap[newStyleKind]} ${existingCount + 1}`;
    mutate((s) => {
      if (e.selected.length === 1) {
        const captured = captureStyle(
          e.doc,
          e.selected[0],
          newStyleKind,
          styleName,
        );
        s.styles[id] = { ...captured, id };
      } else {
        const defaults = {
          stroke: { stroke: "#0d99ff", strokeOpacity: 1, strokeWidth: 1 },
          paint: { fill: "#0d99ff", fillOpacity: 1 },
          text: {
            fontFamily: "Inter, -apple-system, sans-serif",
            fontSize: 16,
            fontWeight: 500,
            lineHeight: 24,
            letterSpacing: 0,
          },
          effect: {},
          grid: { columns: 4, gap: 16, rowGap: 16 },
        }[newStyleKind];
        s.styles[id] = {
          id,
          name: styleName,
          kind: newStyleKind,
          description: "",
          properties: defaults,
          bindings: {},
        };
      }
    });
    setSelected(id);
  };
  const variable = system.variables[selected],
    styles = Object.values(system.styles).filter((s) =>
      s.name.toLowerCase().includes(query.toLowerCase()),
    ),
    style = system.styles[selected];
  const updateValue = (v: DesignVariable, mode: string, value: VariableValue) =>
    mutate((s) => {
      s.variables[v.id].values[mode] = value;
    });
  const addCollection = () => {
    const id = crypto.randomUUID(),
      mode = crypto.randomUUID();
    mutate((s) => {
      s.collections[id] = {
        id,
        name: `Collection ${collections.length + 1}`,
        defaultModeId: mode,
        modes: [{ id: mode, name: "Default" }],
      };
    });
    setCollectionId(id);
    setSelected("");
  };
  const addVariable = () => {
    if (!collection) return;
    const id = crypto.randomUUID();
    let i = 1;
    while (
      Object.values(system.variables).some(
        (v) =>
          v.collectionId === collection.id &&
          v.name === `${names[type]}/New ${i}`,
      )
    )
      i++;
    mutate((s) => {
      s.variables[id] = {
        id,
        collectionId: collection.id,
        name: `${names[type]}/New ${i}`,
        type,
        description: "",
        codeSyntax: "",
        scopes: [],
        values: Object.fromEntries(
          collection.modes.map((m) => [
            m.id,
            type === "color"
              ? "#635bff"
              : type === "number"
                ? 16
                : type === "boolean"
                  ? true
                  : "Text",
          ]),
        ),
      };
    });
    setSelected(id);
  };
  const downloadDesignSystem = () =>
    download(
      "forma-design-system.json",
      JSON.stringify(
        { format: "forma/design-system", version: 1, system },
        null,
        2,
      ),
    );
  const migrateTokens = () => act(() => e.apply(migrateLegacyTokens(e.doc)));
  const applyStyle = () =>
    act(() => e.apply(e.selected.map((n) => applyReusableStyle(n, style))));
  const importDesignSystem = async (
    ev: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const input = ev.currentTarget,
      selected = input.files?.[0];
    if (!selected) return;
    try {
      if (selected.size > 10_000_000) throw new Error("设计系统文件超过 10 MB");
      const data = JSON.parse(await host.readText(selected));
      act(() => {
        if (data.format !== "forma/design-system" || data.version !== 1)
          throw new Error("设计系统文件格式不支持");
        const imported = parseDesignSystem(data.system),
          merged = mergeDesignSystem(system, imported);
        e.apply([{ type: "setDesignSystem", system: merged.system }]);
      });
    } catch {
      setError("无法读取设计系统文件");
    } finally {
      input.value = "";
    }
  };
  const handleDialogKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      (ev.target as Element)?.closest?.("input,textarea,select") ||
      !(ev.metaKey || ev.ctrlKey)
    )
      return;
    const k = ev.key.toLowerCase();
    if (k === "z") {
      ev.preventDefault();
      if (ev.shiftKey) e.redo();
      else e.undo();
    } else if (k === "y") {
      ev.preventDefault();
      e.redo();
    }
  };
  const mergeBuiltinSystem = () =>
    mutate((next) => {
      const native = nativeDesignSystem();
      for (const kind of ["collections", "variables", "styles"] as const)
        for (const [id, value] of Object.entries(native[kind]))
          if (!next[kind][id]) Object.assign(next[kind], { [id]: value });
    });
  const recaptureStyle = () =>
    mutate((s) => {
      if (style && e.selected[0]) {
        const captured = captureStyle(
          e.doc,
          e.selected[0],
          style.kind,
          style.name,
        );
        s.styles[style.id] = {
          ...captured,
          id: style.id,
          description: style.description,
          sourceArchived: style.sourceArchived,
        };
      }
    });
  const renameCollection = (name: string) =>
    mutate((s) => {
      s.collections[collection.id].name = name;
    });
  const removeCollection = () =>
    mutate((s) => {
      delete s.collections[collection.id];
      delete s.activeModes[collection.id];
      for (const v of Object.values(s.variables))
        if (v.collectionId === collection.id) delete s.variables[v.id];
    });
  const addMode = () => {
    const id = crypto.randomUUID();
    mutate((s) => {
      const c = s.collections[collection.id];
      c.modes.push({
        id,
        name: `Mode ${c.modes.length + 1}`,
      });
      for (const v of Object.values(s.variables))
        if (v.collectionId === c.id)
          v.values[id] = structuredClone(v.values[c.defaultModeId]);
    });
  };
  const renameMode = (m: { id: string; name: string }, name: string) =>
    mutate((s) => {
      s.collections[collection.id].modes.find((x) => x.id === m.id)!.name =
        name;
    });
  const setDefaultMode = (m: { id: string; name: string }) =>
    mutate((s) => {
      s.collections[collection.id].defaultModeId = m.id;
    });
  const removeMode = (m: { id: string; name: string }) =>
    mutate((s) => {
      s.collections[collection.id].modes = s.collections[
        collection.id
      ].modes.filter((x) => x.id !== m.id);
      if (s.activeModes[collection.id] === m.id)
        delete s.activeModes[collection.id];
      for (const v of Object.values(s.variables))
        if (v.collectionId === collection.id) delete v.values[m.id];
    });
  const renameVariable = (v: DesignVariable, name: string) =>
    mutate((s) => {
      s.variables[v.id].name = name;
    });
  const setAlias = (
    v: DesignVariable,
    m: { id: string; name: string },
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) =>
    updateValue(
      v,
      m.id,
      ev.target.value
        ? { alias: ev.target.value }
        : resolveVariable(system, v.id, {
            ...system.activeModes,
            [collection.id]: m.id,
          }),
    );
  const removeVariable = (v: DesignVariable) =>
    mutate((s) => {
      delete s.variables[v.id];
    });
  const renameStyle = (name: string) =>
    mutate((s) => {
      s.styles[style.id].name = name;
    });
  const removeStyle = () =>
    mutate((s) => {
      delete s.styles[style.id];
    });
  const setSideWidth = (
    side: "top" | "right" | "bottom" | "left",
    raw: string,
  ) =>
    mutate((s) => {
      const properties = s.styles[style.id].properties;
      const sides = {
        ...properties.strokeSides,
      };
      if (raw.trim()) sides[side] = Number(raw);
      else delete sides[side];
      properties.strokeSides = Object.keys(sides).length ? sides : undefined;
    });
  const saveBreakpoints = (rules: Parameters<typeof saveRules>[0]) =>
    mutate((s) => {
      Object.assign(s.styles[style.id].properties, saveRules(rules));
    });
  const changeStyleColor = (
    key: "fill" | "color" | "stroke",
    fill: string,
    alpha: number,
    channel: PaintChannel,
  ) =>
    mutate((s) => {
      const def = s.styles[style.id];
      if (channel !== "alpha") {
        def.properties[key] = fill;
        delete def.bindings[key];
      }
      if (channel !== "color") {
        const opacityKey = colorAlpha[key];
        def.properties[opacityKey] = alpha;
        delete def.bindings[opacityKey];
      }
    });
  const toggleStyleStroke = (ev: React.ChangeEvent<HTMLInputElement>) =>
    mutate((s) => {
      s.styles[style.id].properties.strokeVisible = ev.target.checked;
    });
  const chooseStyleOption = (
    key: keyof NodeStyle,
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) =>
    mutate((s) => {
      Object.assign(s.styles[style.id].properties, {
        [key]: ev.target.value || undefined,
      });
    });
  const commitStyleProperty = (key: keyof NodeStyle, text: string) =>
    mutate((s) => {
      delete s.styles[style.id].bindings[key as keyof typeof style.bindings];
      Object.assign(s.styles[style.id].properties, {
        [key]: textStyleInputs.has(key)
          ? text.trim() || undefined
          : text.trim()
            ? Number(text)
            : undefined,
      });
    });
  const bindStyleVariable = (
    key: keyof NodeStyle,
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) =>
    mutate((s) => {
      if (ev.target.value)
        Object.assign(s.styles[style.id].bindings, {
          [key]: ev.target.value,
        });
      else
        delete s.styles[style.id].bindings[key as keyof typeof style.bindings];
    });
  const changeGradient = (gradient: NodeStyle["gradient"]) =>
    mutate((s) => {
      s.styles[style.id].properties.gradient = gradient;
    });
  const changePaints = (paints: NonNullable<NodeStyle["paints"]>) =>
    mutate((s) => {
      s.styles[style.id].properties.paints = paints;
    });
  const changeStrokePaints = (
    strokePaints: NonNullable<NodeStyle["strokePaints"]>,
  ) =>
    mutate((s) => {
      const properties = s.styles[style.id].properties;
      const base = properties.stroke;
      properties.strokePaints =
        !properties.strokePaints?.length && base && strokePaints.length
          ? [
              ...strokePaints,
              {
                id: crypto.randomUUID(),
                color: base,
                opacity: properties.strokeOpacity ?? 1,
                visible: true,
                blendMode: properties.strokeBlendMode,
              },
            ]
          : strokePaints;
    });
  const gesture = usePropertyGesture(
    e,
    JSON.stringify([e.doc.id, view, selected]),
  );
  // Resolve the style on its own neutral swatch. Editing a style must not read
  // overrides from, or write the resulting parameters into, the selected node.
  const swatch =
    style?.kind === "effect"
      ? resolveNode(e.doc, {
          id: style.id,
          name: style.name,
          type: "rectangle",
          parentId: null,
          locked: false,
          hidden: false,
          text: "",
          style: { ...defaultStyle },
          styleBindings: { effect: style.id },
        })
      : undefined;
  const effects = swatch
    ? effectEditor(
        [swatch],
        e.doc,
        Boolean(e.hasExternalPreview),
        gesture,
        (patch, preview, key = "style-effects") =>
          act(() => {
            const delta = patch(swatch);
            if (!delta) return;
            const next = structuredClone(system);
            const item = next.styles[style.id];
            Object.assign(item.properties, delta);
            for (const property of Object.keys(delta))
              delete item.bindings[property as keyof typeof item.bindings];
            gesture.change(
              key,
              [{ type: "setDesignSystem", system: next }],
              preview,
            );
          }),
        () => [],
      )
    : undefined;
  const describeStyle = (description: string) =>
    mutate((s) => {
      s.styles[style.id].description = description;
    });
  const describeVariable = (description: string) =>
    mutate((s) => {
      s.variables[variable.id].description = description;
    });
  const setCodeSyntax = (codeSyntax: string) =>
    mutate((s) => {
      s.variables[variable.id].codeSyntax = codeSyntax;
    });
  const setPlatformSyntax = (
    platform: "web" | "react" | "ios" | "android",
    ev: React.FocusEvent<HTMLInputElement>,
  ) => {
    const nextVal = ev.target.value.trim();
    const prevVal = variable.platformCodeSyntax?.[platform] ?? "";
    if (nextVal === prevVal) return;
    mutate((s) => {
      const target = s.variables[variable.id];
      const nextSyntax = {
        ...(target.platformCodeSyntax ?? {}),
      };
      if (nextVal) nextSyntax[platform] = nextVal;
      else delete nextSyntax[platform];
      target.platformCodeSyntax = Object.keys(nextSyntax).length
        ? nextSyntax
        : undefined;
    });
  };
  const handleSyntaxKeys = (
    platform: "web" | "react" | "ios" | "android",
    ev: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (ev.key === "Enter") ev.currentTarget.blur();
    if (ev.key === "Escape") {
      ev.currentTarget.value = variable.platformCodeSyntax?.[platform] ?? "";
      ev.currentTarget.blur();
    }
  };
  const clearScopes = () =>
    mutate((s) => {
      s.variables[variable.id].scopes = [];
    });
  const changeScope = (
    scope: VariableProperty,
    ev: React.ChangeEvent<HTMLInputElement>,
  ) =>
    mutate((s) => {
      if (ev.target.checked && variable.type === "number") {
        const field = bindingValueSchema(scope);
        const bad = Object.values(variable.values).find(
          (value) =>
            typeof value === "number" &&
            field &&
            !field.safeParse(value).success,
        );
        if (bad !== undefined) {
          const range =
            scope === "fontWeight"
              ? "100 到 900 的整数"
              : scope.toLowerCase().endsWith("opacity")
                ? "0 到 1 之间的数值"
                : "符合属性范围的数值";
          throw new Error(
            `「${variable.name}」含有值 ${bad}，${propertyLabels[scope]}需要 ${range}。`,
          );
        }
      }
      s.variables[variable.id].scopes = ev.target.checked
        ? [...variable.scopes, scope]
        : variable.scopes.filter((x) => x !== scope);
    });

  return {
    e,
    view,
    actions: {
      showSection(section: "variables" | "styles") {
        setView(section);
        setSelected("");
      },
      selectCollection(id: string) {
        setCollectionId(id);
        setGroupFilter("");
        setSelected("");
      },

      undo: e.undo,
      redo: e.redo,
      handleDialogKeys,
      mergeBuiltinSystem,
      recaptureStyle,
      renameCollection,
      removeCollection,
      addMode,
      renameMode,
      setDefaultMode,
      removeMode,
      renameVariable,
      setAlias,
      removeVariable,
      renameStyle,
      removeStyle,
      setSideWidth,
      saveBreakpoints,
      changeStyleColor,
      toggleStyleStroke,
      chooseStyleOption,
      commitStyleProperty,
      bindStyleVariable,
      changeGradient,
      changePaints,
      changeStrokePaints,

      describeStyle,
      describeVariable,
      setCodeSyntax,
      setPlatformSyntax,
      handleSyntaxKeys,
      clearScopes,
      changeScope,
      close,
      setView,
      setCollectionId,
      setGroupFilter,
      setSelected,
      setQuery,
      setType,
      setNewStyleKind,
      setError,
      startHeaderDrag,
      addStyle,
      updateValue,
      addCollection,
      addVariable,
      downloadDesignSystem,
      migrateTokens,
      applyStyle,
      importDesignSystem,
    },
    refs: { modal, file },
    state: {
      groupFilter,
      selected,
      query,
      type,
      newStyleKind,
      dragOffset,
      error,
      system,
      collections,
      collection,
      collectionVariables,
      groups,
      variables,
      variable,
      styles,
      style,
      effects,
    },
  };
}
