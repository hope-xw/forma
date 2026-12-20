import { radialVector } from "../domain/shape-tools";
import { useMemo, useState } from "react";
import { isStraightSegment } from "../domain/vector-path";
import type { DesignNode } from "../domain/document";
import type { EditorController } from "./useEditor";
import { instanceOwner, isLocked } from "../domain/tree";

export type VectorInspectorProps = {
  node: DesignNode;
  editor: EditorController;
};
export function useVectorInspector({ node, editor: e }: VectorInspectorProps) {
  const [index, setIndex] = useState(0),
    vector = node.vector!;
  const i = Math.min(index, vector.paths.length - 1),
    path = vector.paths[i];
  const straightLine = useMemo(() => isStraightSegment(path.d), [path.d]);
  const previewBlocked = Boolean(
    e.previewRef?.current && e.doc !== e.committed,
  );
  const disabled =
    previewBlocked ||
    !!instanceOwner(e.doc, node.id) ||
    isLocked(e.doc, node.id);
  function change(patch: Partial<typeof path>) {
    if (disabled || e.previewRef?.current) return;
    e.update({
      vector: {
        ...vector,
        paths: vector.paths.map((p, j) => (i === j ? { ...p, ...patch } : p)),
      },
    });
  }
  const outlineStroke = () => e.perform("outlineStroke");
  const changeRadial = (
    isRatio: boolean,
    radial: Parameters<typeof radialVector>[0],
    next: number,
  ) => {
    if (disabled || e.previewRef?.current) return;
    const data =
      isRatio && radial.kind === "star"
        ? { ...radial, innerRatio: next / 100 }
        : { ...radial, points: next };
    e.update({
      vector: radialVector(data, vector.width, vector.height, vector),
    });
  };
  const togglePathEdit = () => {
    e.setTool("select");
    e.setEditing(e.editing === node.id ? null : node.id);
  };

  return {
    togglePathEdit,
    node,
    e,
    setIndex,
    vector,
    i,
    path,
    straightLine,
    disabled,
    change,
    outlineStroke,
    changeRadial,
  };
}
