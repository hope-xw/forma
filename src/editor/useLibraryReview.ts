import type { DesignDocument, DesignNode } from "../domain/document";
import { referencedComponents } from "../domain/component-slots";
import { useMemo, useState } from "react";
import type { ComponentLibrary } from "../domain/library-schema";

import { installLibrary } from "../domain/library";
import { transact, type Operation } from "../domain/commands";
import {
  changedComponents,
  definitionConflicts,
  sameDefinition,
  type ReviewOptions,
} from "../domain/library-review";
import { useModalDialog } from "./useModalDialog";
import type { EditorController } from "./useEditor";

export type LibraryReviewProps = {
  editor: EditorController;
  base: DesignDocument;
  incoming: ComponentLibrary;
  close: () => void;
};
export function useLibraryReview({
  editor: e,
  base,
  incoming,
  close,
}: LibraryReviewProps) {
  const ref = useModalDialog(true, close);
  const old = base.libraries![incoming.id];
  const changes = useMemo(
    () => changedComponents(old, incoming),
    [old, incoming],
  );
  const conflicts = useMemo(
    () => definitionConflicts(base, old, incoming),
    [base, old, incoming],
  );
  const [selected, setSelected] = useState(() => changes.map((c) => c.id));
  const [decisions, setDecisions] = useState<
    NonNullable<ReviewOptions["decisions"]>
  >({});
  const operation = useMemo(
    () =>
      ({
        type: "updateLibrary",
        library: incoming,
        expectedRevision: old.revision,
        componentIds: selected,
        decisions,
      }) satisfies Operation,
    [incoming, old.revision, selected, decisions],
  );
  const issue = useMemo(() => {
    try {
      transact(base, { baseRevision: base.revision, operations: [operation] });
      return "";
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }, [base, operation]);
  const activePageId = base.activePage ?? base.pages?.[0]?.id ?? "first";
  const affected = [
    ...base.nodes.map((node) => ({ node, pageId: activePageId })),
    ...(base.pages ?? []).flatMap((p) =>
      (p.nodes ?? []).map((node) => ({ node, pageId: p.id })),
    ),
  ].filter(
    ({ node: n }) =>
      n.instance &&
      referencedComponents(n.instance).some(
        (ref) =>
          ref.libraryId === old.id &&
          (selected.includes(ref.componentId) ||
            !sameDefinition(old.designSystem, incoming.designSystem)),
      ),
  );
  function resolveAllConflicts(choice: "local" | "incoming") {
    const next: NonNullable<ReviewOptions["decisions"]> = { ...decisions };
    for (const c of conflicts) next[c.key] = choice;
    setDecisions(next);
  }
  const locateInstance = (pageId: string, n: Pick<DesignNode, "id">) => {
    if (pageId !== activePageId) e.switchPage(pageId);
    e.setSelection([n.id]);
    requestAnimationFrame(() => e.api.current?.fit([n.id]));
    close();
  };
  const replaceLibrary = () =>
    e.attempt(() => {
      e.apply(
        [
          {
            type: "putLibrary",
            library: installLibrary(base, incoming),
          },
        ],
        base.revision,
      );
      close();
    });
  const acceptChanges = () =>
    e.attempt(() => {
      e.apply([operation], base.revision);
      close();
    });
  return {
    base,
    incoming,
    close,
    ref,
    old,
    changes,
    conflicts,
    selected,
    selectChange(id: string, checked: boolean) {
      setSelected(
        checked ? [...selected, id] : selected.filter((item) => item !== id),
      );
    },
    decisions,
    chooseResolution(key: string, decision: string) {
      if (decision === "local" || decision === "incoming")
        setDecisions({ ...decisions, [key]: decision });
    },
    issue,
    affected,
    resolveAllConflicts,
    locateInstance,
    replaceLibrary,
    acceptChanges,
  };
}
