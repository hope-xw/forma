import { cornerBacking } from "../domain/stroke";
import { useTileDisplay, type Props } from "./useBoardLodTile";
import { memo } from "react";
import {
  branchHasLayoutGuides,
  isBoardLodRenderable,
} from "../application/board-lod";
import { resolveNode } from "../domain/design-system";
import { CanvasNode } from "./CanvasNode";

const inactiveSelection: string[] = [];
export const BoardLodTile = memo(function BoardLodTile(props: Props) {
  const { document: doc, node, bounds, showLayoutGuides = true } = props;
  if (resolveNode(doc, node).hidden) return null;
  if (
    !isBoardLodRenderable(doc, node.id, bounds) ||
    (showLayoutGuides && branchHasLayoutGuides(doc, node.id))
  ) {
    return (
      <CanvasNode
        document={doc}
        node={node}
        selection={inactiveSelection}
        editing={null}
        showLayoutGuides={showLayoutGuides}
      />
    );
  }
  return <TileDisplay {...props} />;
});

function TileDisplay(props: Props) {
  const { doc, node, rect, canvasRef, s, placeholder } = useTileDisplay(props);

  return (
    <div
      data-node-id={node.id}
      data-node-type={node.type}
      data-lod="cached"
      className="design-node board-lod-tile"
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        ...cornerBacking(s, rect.width, rect.height, 1, !!s.clipContent),
        background: placeholder.current,
        overflow: s.clipContent ? "hidden" : "visible",
        contain: s.clipContent ? undefined : "layout style",
        pointerEvents: "auto",
        transform:
          s.rotation || s.flipX || s.flipY
            ? `rotate(${s.rotation ?? 0}deg) scale(${s.flipX ? -1 : 1}, ${s.flipY ? -1 : 1})`
            : undefined,
      }}
    >
      <canvas
        key={doc.colorProfile ?? "srgb"}
        ref={canvasRef}
        className="board-lod-canvas"
        aria-hidden="true"
        width={0}
        height={0}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
