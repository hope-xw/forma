import {
  useBoardPreview,
  useCanvasSectionPreviews,
  useSectionFrame,
  type BoardPreviewProps,
  type CanvasSectionPreviewsProps,
  type SectionFrameProps,
} from "./useCanvasSectionPreviews";

import { memo } from "react";
import "./section-previews.css";

const SectionFrame = memo(function SectionFrame(props: SectionFrameProps) {
  const { item, rect, frame } = useSectionFrame(props);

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

function BoardPreview(props: BoardPreviewProps) {
  const model = useBoardPreview(props);
  if (!model) return null;
  const { board, doc, items, measure, rect, matrix, positions, origin } = model;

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

export const CanvasSectionPreviews = memo(function CanvasSectionPreviews(
  props: CanvasSectionPreviewsProps,
) {
  const model = useCanvasSectionPreviews(props);
  if (!model) return null;
  const { doc, groups } = model;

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
