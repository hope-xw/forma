import { usePanelIntent } from "./usePanelIntent";
import { listenAll } from "./events";
import { usePointerSession } from "./usePointerSession";
import { useEditorPort } from "./useEditorPort";
import { useEffect, useState } from "react";
import type { EditorController } from "./useEditor";
import {
  addPage,
  openPage,
  pageList,
  removePage,
  duplicatePage,
  reorderPage,
} from "../domain/pages";

export type PagesPanelProps = { editor: EditorController };
export function usePagesPanel({ editor }: PagesPanelProps) {
  const { readExample } = useEditorPort("files");

  const doc = editor.committed,
    pages = pageList(doc),
    active = doc.activePage ?? pages[0].id;
  const [renaming, rename] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [loading, load] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  usePanelIntent(["pageRename"], () => {
    setCollapsed(false);
    rename(active);
  });
  const trackPointer = usePointerSession(
    editor.tabActive,
    editor.documentSession,
  );
  const [listHeight, setListHeight] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    pos: "before" | "after";
  } | null>(null);
  const [pageMenu, setPageMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!pageMenu) return;
    const close = () => setPageMenu(null);
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setPageMenu(null);
    };
    return listenAll((on) => {
      on(window, "pointerdown", close);
      on(window, "keydown", key);
    });
  }, [pageMenu]);

  async function openExamples() {
    const revision = doc.revision;
    load(true);
    try {
      const example = await readExample("mobile-studio");
      if (editor.historyRef.current.present.revision !== revision)
        throw new Error("文件已变化，请重新打开样例");
      editor.importDocument(example, { replacedDocument: true });
      editor.setSelection([]);
    } catch (error) {
      editor.setError(String(error));
    } finally {
      load(false);
    }
  }

  function duplicateTargetPage(pageId: string) {
    editor.attempt(() => {
      const base = pageId === active ? doc : openPage(doc, pageId);
      editor.importDocument(duplicatePage(base));
      editor.setSelection([]);
    });
  }

  function deleteTargetPage(pageId: string) {
    if (pages.length <= 1) return;
    editor.attempt(() => {
      if (pageId === active) {
        editor.importDocument(removePage(doc));
        editor.setSelection([]);
      } else {
        editor.importDocument({
          ...doc,
          activePage: active,
          pages: pages.filter((p) => p.id !== pageId),
        });
      }
    });
  }

  function startResize(ev: React.PointerEvent<HTMLDivElement>) {
    ev.preventDefault();
    const section = ev.currentTarget
      .previousElementSibling as HTMLElement | null;
    const startH = listHeight ?? section?.getBoundingClientRect().height ?? 120;
    const startY = ev.clientY;
    const onMove = (moveEv: PointerEvent) => {
      const next = Math.max(
        56,
        Math.min(360, startH + moveEv.clientY - startY),
      );
      setListHeight(next);
    };
    trackPointer(ev, onMove);
  }

  const activePageName = pages.find((p) => p.id === active)?.name ?? "页面 1";
  const createPage = () => {
    setCollapsed(false);
    editor.attempt(() =>
      editor.importDocument(addPage(doc, "页面 " + (pages.length + 1))),
    );
  };
  const movePage = (
    page: (typeof pages)[number],
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    const source = event.dataTransfer.getData("application/x-forma-page");
    setDropTarget(null);
    if (source && source !== page.id)
      editor.attempt(() =>
        editor.importDocument(
          reorderPage(
            doc,
            source,
            page.id,
            event.clientY <
              event.currentTarget.getBoundingClientRect().top +
                event.currentTarget.offsetHeight / 2
              ? "before"
              : "after",
          ),
        ),
      );
  };
  const renamePage = (
    page: (typeof pages)[number],
    event: React.FocusEvent<HTMLInputElement>,
  ) => {
    const name = event.currentTarget.value.trim();
    rename(null);
    if (name && name !== page.name)
      editor.attempt(() =>
        editor.importDocument({
          ...doc,
          activePage: active,
          pages: pages.map((item) =>
            item.id === page.id ? { ...item, name } : item,
          ),
        }),
      );
  };
  const activatePage = (isCurrent: boolean, page: (typeof pages)[number]) => {
    if (!isCurrent) {
      editor.setSelection([]);
      editor.switchPage(page.id);
    }
  };
  const dragOverPage = (
    page: (typeof pages)[number],
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    if (!event.dataTransfer.types.includes("application/x-forma-page")) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const pos = event.clientY - rect.top < rect.height / 2 ? "before" : "after";
    setDropTarget({ id: page.id, pos });
  };
  const openPageMenu = (
    page: (typeof pages)[number],
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    if (editor.devMode) return;
    setPageMenu({
      id: page.id,
      x: Math.min(event.clientX, window.innerWidth - 180),
      y: Math.min(event.clientY, window.innerHeight - 120),
    });
  };
  const handlePageRenameKeys = (
    page: (typeof pages)[number],
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    event.stopPropagation();
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = page.name;
      event.currentTarget.blur();
    }
  };

  function beginPageDrag(
    page: (typeof pages)[number],
    event: React.DragEvent<HTMLDivElement>,
  ) {
    event.dataTransfer.setData("application/x-forma-page", page.id);
    event.dataTransfer.effectAllowed = "move";
  }
  return {
    startRename(pageId: string) {
      if (!editor.devMode) rename(pageId);
    },
    choosePageCommand(command: (id: string) => void) {
      if (!pageMenu) return;
      const id = pageMenu.id;
      setPageMenu(null);
      command(id);
    },

    beginPageDrag,
    dragOverPage,
    openPageMenu,
    handlePageRenameKeys,
    editor,
    pages,
    active,
    renaming,
    rename,
    hovered,
    setHovered,
    loading,
    collapsed,
    setCollapsed,
    listHeight,
    dropTarget,
    setDropTarget,
    pageMenu,
    setPageMenu,
    openExamples,
    duplicateTargetPage,
    deleteTargetPage,
    startResize,
    activePageName,
    createPage,
    movePage,
    renamePage,
    activatePage,
  };
}
