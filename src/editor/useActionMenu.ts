import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState } from "react";
import { editActions, isEditActionEnabled, type ActionId } from "./actions";
import type { EditorController } from "./useEditor";
import { useModalDialog } from "./useModalDialog";

export type CommandPaletteProps = {
  editor: EditorController;
  close(): void;
};
export function useCommandPalette({ editor: e, close }: CommandPaletteProps) {
  const preferences = useEditorPort("preferences");

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const ref = useModalDialog(true, close);
  const inputRef = useRef<HTMLInputElement>(null);

  const [recent] = useState<ActionId[]>(() => {
    try {
      const stored: unknown = JSON.parse(
        preferences.get("forma.recent-actions") || "[]",
      );
      return Array.isArray(stored)
        ? stored
            .filter((id) => editActions.some((action) => action.id === id))
            .slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const term = query.trim().toLowerCase();
  const matches = (text: string) => {
    if (text.includes(term)) return true;
    if (term.length < 2) return false;
    let offset = 0;
    for (const char of text)
      if (char === term[offset] && ++offset === term.length) return true;
    return false;
  };
  const category = (action: (typeof editActions)[number]) =>
    !term && recent.includes(action.id) ? "最近使用" : action.category;
  const groups = [
    "最近使用",
    "编辑",
    "组织与组件",
    "排列与对齐",
    "矢量与路径",
    "视图",
  ];
  const items = editActions
    .filter(
      (a) =>
        !term ||
        [a.label, ...a.keywords.split(" "), a.shortcut || ""].some((s) =>
          matches(s.toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        groups.indexOf(category(a)) - groups.indexOf(category(b)) ||
        (category(a) === "最近使用"
          ? recent.indexOf(a.id) - recent.indexOf(b.id)
          : 0),
    );

  const enabledIds = new Set(
    items
      .filter((item) => isEditActionEnabled(item.id, e.actionEligibility))
      .map((item) => item.id),
  );
  const disabled = (item: (typeof editActions)[number]) =>
    !enabledIds.has(item.id);

  const enabledIndices = items
    .map((item, idx) => (!disabled(item) ? idx : -1))
    .filter((idx) => idx >= 0);

  useEffect(() => {
    setActiveIndex(enabledIndices[0] ?? -1);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const run = (id: ActionId) => {
    try {
      preferences.put(
        "forma.recent-actions",
        JSON.stringify(
          [id, ...recent.filter((entry) => entry !== id)].slice(0, 5),
        ),
      );
    } catch {
      /* Storage is optional. */
    }
    e.perform(id);
    close();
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
      ?.querySelector("#cmd-" + items[next].id)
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
        : items.find((item) => !disabled(item));
    if (chosen) run(chosen.id);
  };

  return {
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
