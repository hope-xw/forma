import {
  ancestors,
  instanceOwner,
  isContainer,
  subtreeIds,
} from "../domain/tree";
import { findMatchingLayers } from "../domain/section";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DesignNode } from "../domain/document";

import type { EditorController } from "./useEditor";
import { localMasters } from "../domain/component-masters";
import {
  childrenOf,
  findLayer,
  indexPublishedScene,
} from "../domain/scene-index";

export type LayersPanelProps = {
  editor: EditorController;
  contextMenu(x: number, y: number): void;
  onSelectMatching?(): void;
};
export function useLayersPanel({
  editor: e,
  contextMenu,
  onSelectMatching,
}: LayersPanelProps) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<
    "all" | "frame" | "text" | "component" | "vector"
  >("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draggingLayers, setDraggingLayers] = useState(false);
  const masters = useMemo(
    () => new Set(localMasters(e.committed).map((m) => m.nodeId)),
    [e.committed],
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () =>
      new Set(
        e.committed.nodes.length > 150
          ? e.committed.nodes
              .filter((node) => !node.parentId)
              .map((node) => node.id)
          : [],
      ),
  );
  const [openInstances, setOpenInstances] = useState<Set<string>>(new Set());
  const closed = (node: DesignNode) =>
    node.instance ? !openInstances.has(node.id) : collapsed.has(node.id);
  indexPublishedScene(e.committed);
  useEffect(() => {
    if (!e.selection.length) return;
    const parents = e.selection.flatMap((id) => ancestors(e.committed, id));
    if (!parents.length) return;
    const instanceParents = parents.filter((n) => n.instance).map((n) => n.id);
    if (instanceParents.length) {
      setOpenInstances((current) => {
        if (instanceParents.every((id) => current.has(id))) return current;
        return new Set([...current, ...instanceParents]);
      });
    }
    const parentIds = new Set(parents.map((n) => n.id));
    setCollapsed((current) => {
      let changed = false;
      for (const id of parentIds) {
        if (current.has(id)) {
          changed = true;
          break;
        }
      }
      if (!changed) return current;
      const next = new Set(current);
      for (const id of parentIds) next.delete(id);
      return next;
    });
  }, [e.selection, e.committed]);
  const [over, setOver] = useState<{
    id: string;
    zone: "before" | "inside" | "after";
  } | null>(null);
  const rangeAnchor = useRef<string | null>(null);
  useEffect(() => {
    if (e.selection.length === 1) rangeAnchor.current = e.selection[0];
    else if (!e.selection.length) rangeAnchor.current = null;
  }, [e.selection]);
  function isVisualStack(parent: string | null) {
    if (parent === null) return true;
    const node = findLayer(e.committed, parent);
    return !node || node.type === "group" || node.style.layout === "free";
  }
  function selectLayer(id: string, shift: boolean, toggle: boolean) {
    if (shift && rangeAnchor.current) {
      const visible = rows.map((r) => r.node.id);
      const start = visible.indexOf(rangeAnchor.current),
        end = visible.indexOf(id);
      if (start >= 0 && end >= 0) {
        const slice = visible.slice(
          Math.min(start, end),
          Math.max(start, end) + 1,
        );
        e.setSelection(start > end ? slice.reverse() : slice);
        return;
      }
    }
    rangeAnchor.current = id;
    e.select(id, toggle);
  }
  function collapseLayers() {
    const path = new Set(
      e.selection.flatMap((id) => ancestors(e.committed, id).map((n) => n.id)),
    );
    setCollapsed(
      new Set(
        e.committed.nodes
          .filter((n) => isContainer(n) && !path.has(n.id))
          .map((n) => n.id),
      ),
    );
    setOpenInstances(
      new Set([...path].filter((id) => findLayer(e.committed, id)?.instance)),
    );
  }
  function toggle(id: string) {
    const setter = findLayer(e.committed, id)?.instance
      ? setOpenInstances
      : setCollapsed;
    setter((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const filtering = !!query || kindFilter !== "all";
  const matching = useMemo(() => {
    const result = new Set<string>();
    if (filtering) {
      const term = query.toLowerCase();
      for (const node of e.committed.nodes) {
        const matchesKind =
          kindFilter === "all" ||
          (kindFilter === "frame" && node.type === "frame") ||
          (kindFilter === "text" &&
            (node.type === "text" || node.type === "button")) ||
          (kindFilter === "component" &&
            (masters.has(node.id) || !!node.instance || !!node.componentSet)) ||
          (kindFilter === "vector" &&
            (node.type === "vector" || !!node.booleanOperation));
        if (matchesKind && (!term || node.name.toLowerCase().includes(term))) {
          result.add(node.id);
          for (const parent of ancestors(e.committed, node.id))
            result.add(parent.id);
        }
      }
    }
    return result;
  }, [e.committed, query, kindFilter, filtering, masters]);
  const rows = useMemo(() => {
    const flat: { node: DesignNode; depth: number }[] = [];
    function visit(parent: string | null, depth: number) {
      const kids = childrenOf(e.committed, parent);
      const ordered = isVisualStack(parent) ? [...kids].reverse() : kids;
      for (const node of ordered) {
        if (filtering && !matching.has(node.id)) continue;
        flat.push({ node, depth });
        if (filtering || !closed(node)) visit(node.id, depth + 1);
      }
    }
    visit(null, 0);
    return flat;
  }, [e.committed, matching, filtering, collapsed, openInstances]);
  const tree = useRef<HTMLDivElement>(null);
  const [windowSize, setWindowSize] = useState(600),
    [scroll, setScroll] = useState(0);
  const rowHeight = 26,
    virtual = rows.length > 300;
  const start = virtual
    ? Math.max(
        0,
        Math.min(rows.length - 1, Math.floor(scroll / rowHeight) - 10),
      )
    : 0;
  const end = virtual
    ? Math.min(rows.length, start + Math.ceil(windowSize / rowHeight) + 22)
    : rows.length;
  useLayoutEffect(() => {
    const el = tree.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWindowSize(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const selectedId = e.selection.at(-1);
  const selectedIndex = rows.findIndex((r) => r.node.id === selectedId);
  useLayoutEffect(() => {
    const el = tree.current;
    if (!el || selectedIndex < 0) return;
    const top = selectedIndex * rowHeight,
      bottom = top + rowHeight;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight)
      el.scrollTop = bottom - el.clientHeight;
    setScroll(el.scrollTop);
  }, [selectedId, selectedIndex]);
  const dropLayer = (
    node: DesignNode,
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const target = over;
    setOver(null);
    setDraggingLayers(false);
    if (!target) return;
    e.attempt(() => {
      const ids: unknown = JSON.parse(
        event.dataTransfer.getData("application/x-forma-layers"),
      );
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string"))
        throw new Error("拖动数据无效");
      if (subtreeIds(e.committed, ids).has(node.id))
        throw new Error("不能移入自身或子层");
      const parent = target.zone === "inside" ? node.id : node.parentId;
      const reversed = isVisualStack(parent);
      const siblings = e.committed.nodes.filter(
        (n) => n.parentId === parent && !ids.includes(n.id),
      );
      const pos = siblings.findIndex((n) => n.id === node.id);
      const index =
        target.zone === "inside"
          ? undefined
          : reversed
            ? pos + (target.zone === "before" ? 1 : 0)
            : pos + (target.zone === "after" ? 1 : 0);
      e.reparent(ids, parent, index);
    });
  };
  const commitLayerTitle = (
    node: DesignNode,
    event: React.FocusEvent<HTMLInputElement>,
  ) => {
    const name = event.target.value.trim();
    if (name && name !== node.name)
      e.attempt(() =>
        e.apply([{ type: "update", id: node.id, patch: { name } }]),
      );
    e.setRenaming(null);
  };
  const toggleLayerLock = (node: DesignNode) =>
    e.attempt(() =>
      e.apply([
        {
          type: "update",
          id: node.id,
          patch: { locked: !node.locked },
        },
      ]),
    );
  const toggleLayerVisibility = (node: DesignNode) =>
    e.attempt(() =>
      e.apply([
        {
          type: "update",
          id: node.id,
          patch: { hidden: !node.hidden },
        },
      ]),
    );
  const addFrame = () => e.add("frame");
  const dropAtRoot = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(null);
    setDraggingLayers(false);
    e.attempt(() => {
      const ids: unknown = JSON.parse(
        event.dataTransfer.getData("application/x-forma-layers"),
      );
      if (Array.isArray(ids) && ids.every((id) => typeof id === "string"))
        e.reparent(ids, null);
    });
  };
  const startLayerDrag = (
    node: DesignNode,
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    const ids = e.selection.includes(node.id) ? e.selection : [node.id];
    e.setSelection(ids);
    setDraggingLayers(true);
    event.dataTransfer.setData(
      "application/x-forma-layers",
      JSON.stringify(ids),
    );
    event.dataTransfer.effectAllowed = "move";
  };
  const dragOverLayer = (
    node: DesignNode,
    event: React.DragEvent<HTMLDivElement>,
  ) => {
    if (!event.dataTransfer.types.includes("application/x-forma-layers"))
      return;
    if (instanceOwner(e.committed, node.id) && !node.instance) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const y = (event.clientY - rect.top) / rect.height;
    setOver({
      id: node.id,
      zone:
        y < 0.25
          ? "before"
          : y > 0.75
            ? "after"
            : isContainer(node) && !node.instance
              ? "inside"
              : "after",
    });
    event.dataTransfer.dropEffect = "move";
  };
  const openLayerMenu = (
    node: DesignNode,
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    if (!e.selection.includes(node.id)) e.setSelection([node.id]);
    contextMenu(event.clientX, event.clientY);
  };
  const handleRenameKeys = (
    node: DesignNode,
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    event.stopPropagation();
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = node.name;
      event.currentTarget.blur();
    }
  };
  const selectSimilarLayers = () => {
    if (onSelectMatching) onSelectMatching();
    else {
      const ids = findMatchingLayers(e.committed, e.selection);
      if (ids.length) e.setSelection(ids);
    }
  };
  const handleTreeKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.renaming) return;
    if (!rows.length) return;
    const currentId = e.selection.at(-1);
    const idx = currentId ? rows.findIndex((r) => r.node.id === currentId) : -1;
    const moveTo = (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(rows.length - 1, nextIdx));
      const target = rows[clamped];
      if (!target) return;
      selectLayer(target.node.id, event.shiftKey, false);
      requestAnimationFrame(() => {
        tree.current
          ?.querySelector<HTMLButtonElement>(
            `[data-layer-id="${target.node.id}"] .layer-main`,
          )
          ?.focus();
      });
    };
    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      moveTo(idx < 0 ? 0 : idx + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      moveTo(idx < 0 ? rows.length - 1 : idx - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      moveTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      moveTo(rows.length - 1);
    } else if (event.key === "ArrowRight" && idx >= 0) {
      const cur = rows[idx].node;
      const kids = childrenOf(e.committed, cur.id);
      if (kids.length) {
        event.preventDefault();
        event.stopPropagation();
        if (closed(cur)) toggle(cur.id);
        else moveTo(idx + 1);
      }
    } else if (event.key === "ArrowLeft" && idx >= 0) {
      const cur = rows[idx].node;
      const kids = childrenOf(e.committed, cur.id);
      event.preventDefault();
      event.stopPropagation();
      if (kids.length && !closed(cur)) toggle(cur.id);
      else if (cur.parentId) {
        const pIdx = rows.findIndex((r) => r.node.id === cur.parentId);
        if (pIdx >= 0) moveTo(pIdx);
      }
    } else if (event.key === "Escape" && e.selection.length) {
      event.preventDefault();
      event.stopPropagation();
      e.setSelection([]);
    }
  };

  const beginRename = (id: string) => {
    if (!e.devMode) e.setRenaming(id);
  };
  function dragOverLayers(event: React.DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.types.includes("application/x-forma-layers"))
      event.preventDefault();
  }
  function clickLayer(id: string, event: React.MouseEvent<HTMLButtonElement>) {
    selectLayer(id, event.shiftKey, event.metaKey || event.ctrlKey);
  }
  return {
    e,
    actions: {
      scrollLayers(event: React.UIEvent<HTMLElement>) {
        setScroll(event.currentTarget.scrollTop);
      },

      endLayerDrag() {
        setOver(null);
        setDraggingLayers(false);
      },

      clickLayer,
      dragOverLayers,
      beginRename,
      startLayerDrag,
      dragOverLayer,
      openLayerMenu,
      handleRenameKeys,
      selectSimilarLayers,
      handleTreeKeys,
      setQuery,
      setKindFilter,
      setFiltersOpen,
      setDraggingLayers,
      closed,
      setOver,
      selectLayer,
      collapseLayers,
      toggle,
      setScroll,
      dropLayer,
      commitLayerTitle,
      toggleLayerLock,
      toggleLayerVisibility,
      addFrame,
      dropAtRoot,
    },
    state: {
      query,
      kindFilter,
      filtersOpen,
      draggingLayers,
      masters,
      over,
      rows,
      rowHeight,
      virtual,
      start,
      end,
    },
    refs: { tree },
  };
}
