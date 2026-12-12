import {
  memo,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { DesignDocument, DesignNode } from "../domain/document";
import { layoutBounds, type Rect } from "../domain/geometry";
import { sceneTransforms, transform } from "../domain/transforms";
import type {
  SectionPreview,
  SectionPreviewStore,
} from "./agent/section-preview-store";
import { sectionPreviewPositions } from "./agent/section-preview-layout";
import { paintArrival } from "./agent/stream-paint";
import "./section-previews.css";

type Renderer = ReturnType<
  typeof import("./html-forma-sandbox").createSectionPreviewRenderer
>;

const SectionFrame = memo(function SectionFrame({
  item,
  rect,
  doc,
  measure,
}: {
  item: SectionPreview;
  rect: Rect;
  doc: DesignDocument;
  measure: (id: string, height: number) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const render = useRef<Renderer | null>(null);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    let live = true;
    // The compiler and heavy HTML conversion utilities stay off the editor
    // startup path. A late chunk/module must never resurrect a removed frame.
    async function paint(target: HTMLIFrameElement) {
      if (!render.current) {
        const { createSectionPreviewRenderer } =
          await import("./html-forma-sandbox");
        if (!live || !target.isConnected) return;
        render.current = createSectionPreviewRenderer(target);
      }
      if (!live || !target.isConnected) return;
      measure(item.id, render.current(item.html, item.css, rect.width, doc));
    }
    void paint(element).catch(() => {
      // An incomplete chunk can be malformed. Leave the final, validated
      // compile in charge of reporting design errors.
      // Keep the last harmless frame in place until valid markup arrives.
    });
    return () => {
      live = false;
    };
  }, [item, doc, rect.width, measure]);
  return (
    <iframe
      ref={frame}
      aria-hidden="true"
      title="生成中的区块"
      tabIndex={-1}
      sandbox="allow-same-origin"
      data-section-preview-artboard={item.artboardId}
      data-section-preview-id={item.id}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
      }}
    />
  );
});

function BoardPreview({
  board,
  doc,
  items,
}: {
  board: DesignNode;
  doc: DesignDocument;
  items: SectionPreview[];
}) {
  const [heights, setHeights] = useState(() => new Map<string, number>());
  const measure = useCallback((id: string, height: number) => {
    setHeights((previous) =>
      previous.get(id) === height
        ? previous
        : new Map(previous).set(id, height),
    );
  }, []);
  const bounds = layoutBounds(doc);
  const rect = bounds.get(board.id);
  const matrix = sceneTransforms(doc, bounds).get(board.id);
  // Text-only updates reuse geometry. Recompute for changed order, targets or measured heights.
  const membership = JSON.stringify(
    items.map(({ id, replaceNodeId }) => ({ id, replaceNodeId })),
  );
  const positions = useMemo(
    () => sectionPreviewPositions(doc, board, items, heights),
    [doc, board, membership, heights],
  );
  if (!rect || !matrix) return null;
  const origin = transform(matrix, rect);
  return (
    <div
      className="canvas-section-previews"
      aria-hidden="true"
      inert
      style={{
        left: origin.x,
        top: origin.y,
        width: rect.width,
        height: rect.height,
        borderRadius: board.style.radius,
        transform: `matrix(${matrix.a},${matrix.b},${matrix.c},${matrix.d},0,0)`,
      }}
    >
      {items.map((item) => {
        const position = positions.get(item.id);
        return (
          position && (
            <SectionFrame
              key={item.id}
              item={item}
              rect={position}
              doc={doc}
              measure={measure}
            />
          )
        );
      })}
    </div>
  );
}

export const CanvasSectionPreviews = memo(function CanvasSectionPreviews({
  store,
  doc,
  worldRef,
}: {
  store: SectionPreviewStore;
  doc: DesignDocument;
  worldRef?: RefObject<HTMLElement | null>;
}) {
  useLayoutEffect(() => {
    const world = worldRef?.current;
    if (!world) return;
    const receipt = store.takeCommitted(doc);
    if (!receipt) return;
    const roots = new Set(
      doc.nodes
        .filter(
          (node) =>
            receipt.ids.has(node.id) &&
            (!node.parentId || !receipt.ids.has(node.parentId)),
        )
        .map((node) => node.id),
    );
    const elements: Element[] = [];
    for (const element of world.querySelectorAll<HTMLElement>(
      ".design-node[data-node-id]",
    )) {
      if (roots.has(element.dataset.nodeId!)) elements.push(element);
      if (elements.length === roots.size || elements.length >= 36) break;
    }
    paintArrival(elements, receipt.signal);
  }, [store, doc, worldRef]);
  const rows = useSyncExternalStore(
    store.subscribe,
    store.snapshot,
    store.snapshot,
  );
  if (!rows.length) return null;
  const groups = new Map<string, SectionPreview[]>();
  for (const row of rows) {
    const group = groups.get(row.artboardId) ?? [];
    group.push(row);
    groups.set(row.artboardId, group);
  }
  return (
    <>
      {[...groups].map(([id, items]) => {
        const board = doc.nodes.find(
          (n) =>
            n.id === id &&
            n.type === "frame" &&
            !n.hidden &&
            n.style.opacity !== 0,
        );
        return (
          board && (
            <BoardPreview key={id} board={board} doc={doc} items={items} />
          )
        );
      })}
    </>
  );
});
