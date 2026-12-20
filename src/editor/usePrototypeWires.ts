import { listen } from "./events";
import { useState, useRef, useEffect, useId, type PointerEvent } from "react";
import type { EditorController } from "./useEditor";
import {
  contains,
  screenToWorld,
  type Point,
  type Rect,
  type Viewport,
} from "../domain/geometry";

import {
  transform,
  inverse,
  visualBounds,
  type Matrix,
} from "../domain/transforms";
import type { Interaction } from "../domain/prototype";

export type Link = {
  branch: "actions" | "otherwise";
  index: number;
  target: string;
};

export type PrototypeWiresProps = {
  editor: EditorController;
  viewport: Viewport;
  bounds: Map<string, Rect>;
  matrices: Map<string, Matrix>;
  onPlayFlow?: (frameId: string) => void;
};
export function usePrototypeWires({
  editor: e,
  viewport,
  bounds,
  matrices,
  onPlayFlow,
}: PrototypeWiresProps) {
  const node = e.selected.length === 1 ? e.selected[0] : undefined;
  const surface = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{
    source: string;
    revision: number;
    link: Link | null;
    origin: Point;
    point: Point;
    target?: string;
  } | null>(null);
  const [picker, setPicker] = useState<{ link: Link | null } | null>(null);
  const arrow = useId();
  const mutedArrow = useId();
  useEffect(() => {
    setDrag(null);
    setPicker(null);
  }, [node?.id]);
  useEffect(() => {
    const stop = () => {
      setDrag(null);
      setPicker(null);
    };
    return listen(window, "blur", stop);
  }, []);

  const project = (p: Point) => ({
    x: viewport.x + p.x * viewport.zoom,
    y: viewport.y + p.y * viewport.zoom,
  });
  const rect = (id: string) => {
    const b = bounds.get(id);
    if (!b) return null;
    return visualBounds(b, matrices.get(id)!);
  };
  const boards = e.doc.nodes.filter(
    (n) => !n.parentId && n.type === "frame" && !n.hidden,
  );
  const flowBoards = boards.filter((b) => !!b.interaction?.flow);

  function routeWire(srcBox: Rect, dstBox: Rect, offsetY = 0) {
    const srcCenter = {
      x: srcBox.x + srcBox.width / 2,
      y: srcBox.y + srcBox.height / 2,
    };
    const dstCenter = {
      x: dstBox.x + dstBox.width / 2,
      y: dstBox.y + dstBox.height / 2,
    };
    const goesLeft = dstCenter.x + dstBox.width * 0.25 < srcBox.x;
    const fromWorld = goesLeft
      ? { x: srcBox.x, y: srcCenter.y }
      : { x: srcBox.x + srcBox.width, y: srcCenter.y };
    const toWorld = goesLeft
      ? { x: dstBox.x + dstBox.width, y: dstCenter.y }
      : { x: dstBox.x, y: dstCenter.y };
    const s = project(fromWorld);
    const t = project(toWorld);
    t.y += offsetY;
    const dir = goesLeft ? -1 : 1;
    const curve = Math.max(36, Math.min(160, Math.abs(t.x - s.x) / 2));
    return {
      start: s,
      end: t,
      d: `M${s.x} ${s.y} C${s.x + dir * curve} ${s.y} ${t.x - dir * curve} ${t.y} ${t.x} ${t.y}`,
    };
  }

  // Ambient page wires for non-selected layers so designers see the full flow map
  const ambientWires: {
    key: string;
    source: string;
    d: string;
    dashed: boolean;
  }[] = [];
  for (const n of e.doc.nodes) {
    if (n.id === node?.id || !n.interaction || n.hidden) continue;
    const srcBox = rect(n.id);
    if (!srcBox) continue;
    for (const branch of ["actions", "otherwise"] as const) {
      n.interaction[branch]?.forEach((a, idx) => {
        if (a.kind !== "navigate" && a.kind !== "overlay") return;
        const dstBox = rect(a.target);
        if (!dstBox) return;
        const routed = routeWire(srcBox, dstBox);
        ambientWires.push({
          key: `${n.id}-${branch}-${idx}`,
          source: n.id,
          d: routed.d,
          dashed: branch === "otherwise",
        });
      });
    }
  }

  const source = node;
  const box = source ? rect(source.id) : null;
  const start = box
    ? project({ x: box.x + box.width, y: box.y + box.height / 2 })
    : { x: 0, y: 0 };

  const links: Link[] = [];
  if (source) {
    for (const branch of ["actions", "otherwise"] as const)
      source.interaction?.[branch]?.forEach((a, index) => {
        if (a.kind === "navigate" || a.kind === "overlay")
          links.push({ branch, index, target: a.target });
      });
  }

  function commit(link: Link | null, target: string, revision: number) {
    if (!source) return;
    const rule: Interaction = { ...source.interaction };
    if (link) {
      const actions = rule[link.branch]?.slice();
      const existing = actions?.[link.index];
      if (
        !actions ||
        !existing ||
        (existing.kind !== "navigate" && existing.kind !== "overlay") ||
        existing.target !== link.target ||
        existing.target === target
      )
        return;
      actions[link.index] = { ...existing, target };
      rule[link.branch] = actions;
    } else
      rule.actions = [...(rule.actions ?? []), { kind: "navigate", target }];
    e.attempt(() =>
      e.apply(
        [{ type: "update", id: source.id, patch: { interaction: rule } }],
        revision,
      ),
    );
  }

  function disconnect(link: Link, revision: number) {
    if (!source) return;
    const rule: Interaction = { ...source.interaction };
    const actions = rule[link.branch]?.slice();
    if (!actions || !actions[link.index]) return;
    actions.splice(link.index, 1);
    rule[link.branch] = actions;
    e.attempt(() =>
      e.apply(
        [{ type: "update", id: source.id, patch: { interaction: rule } }],
        revision,
      ),
    );
  }

  function pointer(ev: PointerEvent<HTMLButtonElement>) {
    const b = surface.current!.getBoundingClientRect(),
      point = { x: ev.clientX - b.left, y: ev.clientY - b.top };
    const world = screenToWorld(point, viewport);
    const target = boards
      .slice()
      .reverse()
      .find((n) =>
        contains(
          bounds.get(n.id)!,
          transform(inverse(matrices.get(n.id)!), world),
        ),
      )?.id;
    return { point, target };
  }

  const endpoint = (link: Link) => {
    const dstBox = rect(link.target);
    if (!box || !dstBox) return { x: 0, y: 0, d: "" };
    const matching = links.filter((l) => l.target === link.target);
    const offsetY = (matching.indexOf(link) - (matching.length - 1) / 2) * 12;
    const routed = routeWire(box, dstBox, offsetY);
    return { x: routed.end.x, y: routed.end.y, d: routed.d };
  };

  const dragPath = (end: Point) => {
    const curve = Math.max(36, Math.min(160, Math.abs(end.x - start.x) / 2));
    return `M${start.x} ${start.y} C${start.x + curve} ${start.y} ${end.x - curve} ${end.y} ${end.x} ${end.y}`;
  };

  const local = links.filter((l) => bounds.has(l.target));
  const highlight = drag?.target ? rect(drag.target) : null;
  const startLink = (
    link: Link | null,
    ev: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!source || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.currentTarget.focus({ preventScroll: true });
    ev.currentTarget.setPointerCapture(ev.pointerId);
    setDrag({
      source: source.id,
      link,
      revision: e.committed.revision,
      origin: pointer(ev).point,
      ...pointer(ev),
    });
  };
  const moveLink = (ev: React.PointerEvent<HTMLButtonElement>) => {
    if (drag) {
      ev.stopPropagation();
      setDrag({ ...drag, ...pointer(ev) });
    }
  };
  const finishLink = (ev: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    ev.stopPropagation();
    const { target, point } = pointer(ev);
    if (drag.source === source?.id) {
      if (Math.hypot(point.x - drag.origin.x, point.y - drag.origin.y) < 3)
        setPicker({ link: drag.link });
      else if (target) commit(drag.link, target, drag.revision);
      else if (drag.link) disconnect(drag.link, drag.revision);
    }
    setDrag(null);
  };
  const handleLinkKeys = (
    link: Link | null,
    ev: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      setDrag(null);
      setPicker(null);
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && link) {
      ev.preventDefault();
      ev.stopPropagation();
      disconnect(link, e.committed.revision);
    }
  };
  const selectWire = (
    wire: (typeof ambientWires)[number],
    event: React.MouseEvent<SVGPathElement>,
  ) => {
    event.stopPropagation();
    e.setSelection([wire.source]);
  };
  const runFlow = (
    board: (typeof flowBoards)[number],
    ev: React.MouseEvent<HTMLButtonElement>,
  ) => {
    ev.stopPropagation();
    if (onPlayFlow) onPlayFlow(board.id);
    else e.setSelection([board.id]);
  };
  const cancelPicker = (event: React.KeyboardEvent<HTMLSelectElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      setPicker(null);
    }
  };
  const chooseTarget = (ev: React.ChangeEvent<HTMLSelectElement>) => {
    if (!picker) return;
    if (picker.link && ev.currentTarget.selectedOptions[0]?.dataset.disconnect)
      disconnect(picker.link, e.committed.revision);
    else if (ev.target.value)
      commit(picker.link, ev.target.value, e.committed.revision);
    setPicker(null);
  };

  return {
    startLink,
    moveLink,
    finishLink,
    handleLinkKeys,
    selectWire,
    activateWire(event: React.MouseEvent, link: Link | null) {
      event.stopPropagation();
      if (event.detail === 0) setPicker({ link });
    },
    runFlow,
    cancelPicker,
    chooseTarget,
    e,
    viewport,
    surface,
    drag,
    setDrag,
    picker,
    setPicker,
    arrow,
    mutedArrow,
    project,
    rect,
    boards,
    flowBoards,
    ambientWires,
    source,
    box,
    start,
    endpoint,
    dragPath,
    local,
    highlight,
  };
}
