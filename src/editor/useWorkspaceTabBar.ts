import { listen, listenAll } from "./events";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  QuickStartPreset,
  WorkspaceTab,
} from "../application/workspace-tabs";

export interface WorkspaceTabBarProps {
  tabs: WorkspaceTab[];
  activeTabId: string;
  canReopenClosed: boolean;
  isMacDesktop?: boolean;
  onSelectTab(tabId: string): void;
  onCloseTab(tabId: string): void;
  onNewTab(preset?: QuickStartPreset): void;
  onReopenClosed(): void;
  onCloseOthers(tabId: string): void;
  onCloseToRight(tabId: string): void;
  onReorderTab(fromId: string, toId: string): void;
  onOpenInNewWindow?(tab: WorkspaceTab): void;
  onDropFiles?(files: FileList): void;
}

interface MenuAnchor {
  tabId: string;
  trigger: HTMLButtonElement;
  x: number;
  y: number;
}

function navigateItems(
  event: React.KeyboardEvent,
  items: HTMLButtonElement[],
  horizontal: boolean,
) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !items.length
  )
    return;
  const index = items.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  let next: number;
  switch (event.key) {
    case "Home":
      next = 0;
      break;
    case "End":
      next = items.length - 1;
      break;
    case horizontal ? "ArrowRight" : "ArrowDown":
      next = (index + 1) % items.length;
      break;
    case horizontal ? "ArrowLeft" : "ArrowUp":
      next = (index - 1 + items.length) % items.length;
      break;
    default:
      return;
  }
  event.preventDefault();
  event.stopPropagation();
  items[next].focus();
  return items[next];
}

export function useWorkspaceTabBar(props: WorkspaceTabBarProps) {
  const { tabs, activeTabId, onDropFiles } = props;
  const activeButton = useRef<HTMLButtonElement>(null);
  const draggedId = useRef<string | null>(null);
  const fileDragDepth = useRef(0);
  const [fileHover, setFileHover] = useState(false);
  const [menu, setMenu] = useState<MenuAnchor | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTab = tabs.find((tab) => tab.id === menu?.tabId);

  useLayoutEffect(() => {
    activeButton.current?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
  }, [activeTabId]);

  useLayoutEffect(() => {
    const surface = menuRef.current;
    if (!surface || !menu) return;
    const place = () => {
      const { width, height } = surface.getBoundingClientRect();
      surface.style.left =
        Math.max(4, Math.min(menu.x, window.innerWidth - width - 4)) + "px";
      surface.style.top =
        Math.max(4, Math.min(menu.y, window.innerHeight - height - 4)) + "px";
    };
    place();
    surface
      .querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
    return listen(window, "resize", place);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    if (!menuTab) {
      setMenu(null);
      return;
    }
    function outside(event: Event) {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(null);
      menu?.trigger.focus();
    }
    return listenAll((on) => {
      on(document, "pointerdown", outside, true);
      on(document, "click", outside, true);
      on(document, "focusin", outside);
      on(document, "keydown", escape, true);
    });
  }, [menu, menuTab]);

  function resetFileDrag() {
    fileDragDepth.current = 0;
    setFileHover(false);
  }
  const dropWorkspaceFiles = (event: React.DragEvent<HTMLDivElement>) => {
    resetFileDrag();
    if (!onDropFiles || !event.dataTransfer.files.length) return;
    event.preventDefault();
    event.stopPropagation();
    onDropFiles(event.dataTransfer.files);
  };
  const handleTabKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    const next = navigateItems(event, buttons, true);
    if (next?.dataset.tabId) props.onSelectTab(next.dataset.tabId);
  };
  const dropTab = (
    home: boolean,
    tab: WorkspaceTab,
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    const from = draggedId.current;
    if (home || !from || event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    draggedId.current = null;
    if (from !== tab.id) props.onReorderTab(from, tab.id);
  };
  const beginTabDrag = (
    home: boolean,
    tab: WorkspaceTab,
    event: React.DragEvent<HTMLButtonElement>,
  ) => {
    if (home) {
      event.preventDefault();
      return;
    }
    draggedId.current = tab.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-forma-tab", tab.id);
  };
  const openTabMenu = (
    tab: WorkspaceTab,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const atPointer = event.clientX !== 0 || event.clientY !== 0;
    setMenu({
      tabId: tab.id,
      trigger,
      x: atPointer ? event.clientX : rect.left,
      y: atPointer ? event.clientY : rect.bottom,
    });
  };
  const handleMenuKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    navigateItems(
      event,
      Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled)",
        ),
      ),
      false,
    );
  };

  function enterTabBar(event: React.DragEvent<HTMLDivElement>) {
    if (!onDropFiles || !event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    fileDragDepth.current++;
    setFileHover(true);
  }
  function dragOverBar(event: React.DragEvent<HTMLDivElement>) {
    if (onDropFiles && event.dataTransfer.types.includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }
  function leaveTabBar() {
    fileDragDepth.current = Math.max(0, fileDragDepth.current - 1);
    if (!fileDragDepth.current) setFileHover(false);
  }
  function dragOverTab(home: boolean, event: React.DragEvent<HTMLDivElement>) {
    if (!home && draggedId.current) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    }
  }
  function endTabDrag() {
    draggedId.current = null;
  }
  function closeOnMiddleClick(
    home: boolean,
    id: string,
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    if (!home && event.button === 1) {
      event.preventDefault();
      props.onCloseTab(id);
    }
  }
  return {
    closeOnMiddleClick,
    enterTabBar,
    dragOverBar,
    leaveTabBar,
    dragOverTab,
    endTabDrag,
    dropWorkspaceFiles,
    handleTabKeys,
    dropTab,
    beginTabDrag,
    openTabMenu,
    handleMenuKeys,
    props,
    tabs,
    activeTabId,
    activeButton,
    fileHover,
    menu,
    runMenuItem(action: () => void) {
      setMenu(null);
      menu?.trigger.focus();
      action();
    },
    menuRef,
    menuTab,
  };
}
