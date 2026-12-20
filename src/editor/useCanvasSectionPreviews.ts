import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import type { DesignDocument, DesignNode } from "../domain/document";
import { layoutBounds, type Rect } from "../domain/geometry";
import { sceneTransforms, transform } from "../domain/transforms";
import { sectionPreviewPositions } from "./agent/section-preview-layout";
import { useEditorPort } from "./useEditorPort";

import type {
  SectionPreview,
  SectionPreviewStore,
} from "./agent/section-preview-store";
import type { SandboxPort } from "../application/ports/sandbox";

type Renderer = ReturnType<SandboxPort["createSectionPreviewRenderer"]>;

export type SectionFrameProps = {
  item: SectionPreview;
  rect: Rect;
  doc: DesignDocument;
  measure: (id: string, height: number) => void;
};
export function useSectionFrame({
  item,
  rect,
  doc,
  measure,
}: SectionFrameProps) {
  const loadSandbox = useEditorPort("sandbox");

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
        const { createSectionPreviewRenderer } = await loadSandbox();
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
  return { item, rect, frame };
}

export type CanvasSectionPreviewsProps = {
  store: SectionPreviewStore;
  doc: DesignDocument;
  worldRef?: RefObject<HTMLElement | null>;
};
export function useCanvasSectionPreviews({
  store,
  doc,
  worldRef,
}: CanvasSectionPreviewsProps) {
  const { paintArrival } = useEditorPort("assets");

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
  return { doc, groups };
}

export type BoardPreviewProps = {
  board: DesignNode;
  doc: DesignDocument;
  items: SectionPreview[];
};
export function useBoardPreview({ board, doc, items }: BoardPreviewProps) {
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
  return { board, doc, items, measure, rect, matrix, positions, origin };
}
