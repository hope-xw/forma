import type { DesignNode } from "../domain/document";
import { switchInstance, detachInstance } from "../domain/library";
import type { EditorController } from "./useEditor";

export type InstanceInspectorProps = { editor: EditorController };
export function useInstanceInspector({ editor: e }: InstanceInspectorProps) {
  const goToMaster = (masterRef: string | null) => {
    if (!masterRef) return;
    if (e.committed.nodes.some((n) => n.id === masterRef)) {
      e.setSelection([masterRef]);
      requestAnimationFrame(() => e.api.current?.fit([masterRef]));
      return;
    }
    const targetPage = e.committed.pages?.find((p) =>
      p.nodes?.some((n) => n.id === masterRef),
    );
    if (targetPage) {
      e.switchPage(targetPage.id);
      e.setSelection([masterRef]);
      requestAnimationFrame(() => e.api.current?.fit([masterRef]));
    }
  };

  const selectInstance = (id: string) => e.setSelection([id]);
  const arrangeSet = (firstMasterId: string) =>
    e.attempt(() =>
      e.apply([{ type: "arrangeComponentSet", id: firstMasterId }]),
    );
  const resetVariantOverrides = (node: DesignNode) =>
    e.attempt(() =>
      e.apply(
        switchInstance(e.committed, node.id, node.instance!.variantId, true),
      ),
    );
  const detachSelectedInstance = (node: DesignNode) =>
    e.attempt(() => e.apply(detachInstance(e.committed, node.id)));
  return {
    e,
    selectInstance,
    goToMaster,
    arrangeSet,
    resetVariantOverrides,
    detachSelectedInstance,
  };
}
