import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState } from "react";
import { editActions, isEditActionEnabled } from "./actions";
import { actionMap, searchCommands, type Command } from "./command-catalog";
import type { EditorController } from "./useEditor";
import { useModalDialog } from "./useModalDialog";

export type CommandPaletteProps = {
  editor: EditorController;
  commands?: readonly Command[];
  initialSection?: string;
  flowPicker?: boolean;
  onRun?(id: string): void;
  close(): void;
};
export function useCommandPalette({
  editor: e,
  close,
  commands,
  initialSection,
  flowPicker,
  onRun,
}: CommandPaletteProps) {
  const preferences = useEditorPort("preferences");

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const ref = useModalDialog(true, close);
  const inputRef = useRef<HTMLInputElement>(null);

  const [section, setSection] = useState(initialSection ?? "");
  const [recent] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(
        preferences.get("forma.recent-actions") || "[]",
      );
      return Array.isArray(saved)
        ? saved.filter((s): s is string => typeof s === "string").slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const catalog: readonly Command[] =
    commands ??
    editActions.map((a) => ({
      ...a,
      path: a.category,
      disabledReason: isEditActionEnabled(a.id, e.actionEligibility)
        ? undefined
        : "当前不可用",
    }));
  const sections = [...new Set(catalog.map((c) => c.category))];
  const items = searchCommands(catalog, query, section, recent);
  const category = (c: Command) =>
    !query.trim() && !section && recent.includes(c.id) ? "最近使用" : c.path;
  const disabled = (c: Command) => !!c.disabledReason;
  function chooseSection(value: string) {
    setSection(value);
    setQuery("");
    inputRef.current?.focus();
  }

  const enabledIndices = items
    .map((item, idx) => (!disabled(item) ? idx : -1))
    .filter((idx) => idx >= 0);

  useEffect(() => {
    const first = items[0];
    const exactDisabled =
      first &&
      disabled(first) &&
      [first.id, first.label].some(
        (name) => name.toLowerCase() === query.trim().toLowerCase(),
      );
    setActiveIndex(exactDisabled ? -1 : (enabledIndices[0] ?? -1));
    const list = ref.current?.querySelector('[role="listbox"]');
    if (list) list.scrollTop = 0;
  }, [query, section]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const run = (id: string) => {
    if (!items.some((item) => item.id === id && !disabled(item))) return;
    try {
      if (!flowPicker && !id.startsWith("plugin."))
        preferences.put(
          "forma.recent-actions",
          JSON.stringify(
            [id, ...recent.filter((entry) => entry !== id)].slice(0, 5),
          ),
        );
    } catch {
      /* Storage is optional. */
    }
    close();
    if (onRun) onRun(id);
    else {
      const action = actionMap.get(id);
      if (action) e.perform(action.id);
    }
  };

  const stepActive = (delta: 1 | -1) => {
    if (!enabledIndices.length) return;
    const curPos = enabledIndices.indexOf(activeIndex);
    const nextPos =
      curPos < 0
        ? delta > 0
          ? 0
          : enabledIndices.length - 1
        : (curPos + delta + enabledIndices.length) % enabledIndices.length;
    const next = enabledIndices[nextPos];
    setActiveIndex(next);
    ref.current
      ?.querySelector("#cmd-" + CSS.escape(items[next].id))
      ?.scrollIntoView({ block: "nearest" });
  };
  const handlePaletteKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      (event.key.toLowerCase() === "k" || event.key === "/")
    ) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      stepActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      stepActive(-1);
    }
  };
  const handleSearchKeys = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    event.preventDefault();
    const chosen =
      activeIndex >= 0 && items[activeIndex] && !disabled(items[activeIndex])
        ? items[activeIndex]
        : undefined;
    if (chosen) run(chosen.id);
  };

  return {
    sections,
    section,
    chooseSection,
    handlePaletteKeys,
    handleSearchKeys,
    close,
    query,
    setQuery,
    activeIndex,
    setActiveIndex,
    ref,
    inputRef,
    category,
    items,
    disabled,
    run,
  };
}

export function useShortcutHelp(close: () => void) {
  const ref = useModalDialog(true, close, false);
  const [tab, setTab] = useState<string>("全部");

  function handleHelpKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "?" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      close();
    }
  }
  return { ref, tab, setTab, handleHelpKey };
}
