import type { DesignDocument, DesignNode } from "../domain/document";
import { isVisible } from "../domain/tree";
import { resolveNode } from "../domain/design-system";
interface ArtboardLabelPointerInput {
  locked: boolean;
  panning: boolean;
  tool: string;
  devMode: boolean;
  interacting: boolean;
  hasMarquee: boolean;
}

export function shouldAllowArtboardLabelPointer({
  tool,
  panning,
  devMode,
  interacting,
  hasMarquee,
}: ArtboardLabelPointerInput): boolean {
  return (
    (tool === "select" || tool === "scale") &&
    !panning &&
    !devMode &&
    !interacting &&
    !hasMarquee
  );
}

export function shouldAllowArtboardLabelDrag(
  input: ArtboardLabelPointerInput,
): boolean {
  return !input.locked && shouldAllowArtboardLabelPointer(input);
}

export function collectArtboardLabelNodes(doc: DesignDocument): DesignNode[] {
  const visibleSections = new Set<string>();
  for (const node of doc.nodes) {
    if (node.type === "section" && isVisible(doc, node.id)) {
      visibleSections.add(node.id);
    }
  }
  return doc.nodes.filter(
    (node) =>
      (node.type === "frame" ||
        node.type === "section" ||
        !!node.componentSet) &&
      (node.parentId === null || visibleSections.has(node.parentId)) &&
      !resolveNode(doc, node).hidden,
  );
}
