import { listenAll } from "./events";
import { useEditorPort } from "./useEditorPort";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export interface RecentFilesSubmenuProps {
  currentFileKey?: string;
  menuOpen: boolean;
  onOpenFile(file: { fileKey: string; title: string }): void;
  onOpenHome(): void;
}

export function useRecentFilesMenu({
  currentFileKey,
  onOpenFile,
  onOpenHome,
}: Omit<RecentFilesSubmenuProps, "menuOpen">) {
  const { cachedRecentFiles, recentFiles } = useEditorPort("files");
  const { listProjectSpaces, listFileProjectAssignments } =
    useEditorPort("memory");

  const [files, setFiles] = useState(cachedRecentFiles);
  const [projectNames, setProjectNames] = useState(new Map<string, string>());
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const clicked = useRef(false);
  const enterMenu = useRef(false);
  const menuId = useId();

  useEffect(() => {
    let active = true;
    void recentFiles().then(
      (result) => {
        if (active) setFiles(result);
      },
      () => {
        /* Keep the cached catalog when storage is unavailable. */
      },
    );
    void Promise.all([listProjectSpaces(), listFileProjectAssignments()]).then(
      ([spaces, assignments]) => {
        if (!active) return;
        const names = new Map(spaces.map(({ id, name }) => [id, name]));
        const byFile = new Map<string, string>();
        for (const [fileKey, projectId] of Object.entries(assignments)) {
          const name = names.get(projectId);
          if (name) byFile.set(fileKey, name);
        }
        setProjectNames(byFile);
      },
      () => {
        /* Project labels are optional when the store is unavailable. */
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // The parent dropdown scrolls. A fixed flyout can extend beyond its edge.
  useLayoutEffect(() => {
    const button = trigger.current;
    const panel = menu.current;
    if (!expanded || !button || !panel) return;
    function position() {
      if (!panel || !button) return;
      const rect = button.getBoundingClientRect();
      const fitsBeside = rect.right + 300 <= window.innerWidth - 4;
      panel.style.position = fitsBeside ? "fixed" : "static";
      panel.style.width = fitsBeside ? "300px" : "100%";
      panel.style.left = rect.right - 1 + "px";
      panel.style.top =
        Math.max(
          4,
          Math.min(rect.top, window.innerHeight - panel.offsetHeight - 4),
        ) + "px";
    }
    position();
    if (enterMenu.current) {
      enterMenu.current = false;
      panel.querySelector("button")?.focus();
    }
    return listenAll((on) => {
      on(window, "resize", position);
      on(window, "scroll", position, true);
    });
  }, [expanded, files]);

  function collapse() {
    clicked.current = false;
    enterMenu.current = false;
    setExpanded(false);
  }
  const handleRecentKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      if (menu.current) menu.current.querySelector("button")?.focus();
      else {
        enterMenu.current = true;
        setExpanded(true);
      }
    } else if (
      expanded &&
      (event.key === "ArrowLeft" || event.key === "Escape")
    ) {
      event.preventDefault();
      event.stopPropagation();
      trigger.current?.focus();
      collapse();
    } else if (
      menu.current?.contains(event.target as Node) &&
      ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)
    ) {
      event.preventDefault();
      event.stopPropagation();
      const items = Array.from(menu.current.querySelectorAll("button"));
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : (i + (event.key === "ArrowUp" ? -1 : 1) + items.length) %
              items.length;
      items[next]?.focus();
    }
  };

  function toggleRecentMenu(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (clicked.current) collapse();
    else {
      clicked.current = true;
      setExpanded(true);
    }
  }
  return {
    toggleRecentMenu,
    handleRecentKeys,
    currentFileKey,
    onOpenFile,
    onOpenHome,
    files,
    projectNames,
    expanded,
    setExpanded,
    trigger,
    menu,
    menuId,
    collapse,
    leaveMenu(event: React.MouseEvent) {
      if (!event.currentTarget.contains(document.activeElement)) collapse();
    },
  };
}
