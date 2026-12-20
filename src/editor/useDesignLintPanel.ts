import { useMemo, useState } from "react";
import type { DesignDocument } from "../domain/document";
import type { Operation } from "../domain/commands";
import { checkDesigns, type LintIssueKind } from "../domain/design-lint";
import { useModalDialog } from "./useModalDialog";

export interface DesignLintPanelProps {
  open: boolean;
  document: DesignDocument;
  selectedIds: string[];
  onClose(): void;
  onFocusNode(id: string): void;
  onApplyOperations(ops: Operation[]): void;
}

export type CategoryFilter = "all" | LintIssueKind;

export function useDesignLintPanel({
  open,
  document,
  selectedIds,
  onClose,
  onFocusNode,
  onApplyOperations,
}: DesignLintPanelProps) {
  const [scope, setScope] = useState<"page" | "selection">("page");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const dialogRef = useModalDialog(open, onClose, false);

  const effectiveScopeIds =
    scope === "selection" && selectedIds.length > 0 ? selectedIds : undefined;

  const allIssues = useMemo(
    () => (open ? checkDesigns(document, effectiveScopeIds) : []),
    [open, document, effectiveScopeIds],
  );

  const countsByKind = useMemo(() => {
    const map: Record<CategoryFilter, number> = {
      all: allIssues.length,
      "unbound-color": 0,
      "unbound-typography": 0,
      "low-contrast": 0,
      "generic-name": 0,
    };
    for (const issue of allIssues) map[issue.kind]++;
    return map;
  }, [allIssues]);

  const visibleIssues = useMemo(
    () =>
      category === "all"
        ? allIssues
        : allIssues.filter((issue) => issue.kind === category),
    [allIssues, category],
  );

  const fixableOps = useMemo(() => {
    const ops: Operation[] = [];
    for (const issue of visibleIssues) {
      if (issue.fixOperations?.length) ops.push(...issue.fixOperations);
    }
    return ops;
  }, [visibleIssues]);

  const fixableCount = useMemo(
    () => visibleIssues.filter((i) => Boolean(i.fixOperations?.length)).length,
    [visibleIssues],
  );

  const fixVisible = () => {
    if (fixableOps.length) onApplyOperations(fixableOps);
  };
  const fixIssue = (issue: (typeof visibleIssues)[number]) => {
    if (issue.fixOperations?.length) onApplyOperations(issue.fixOperations);
  };
  if (!open) return null;
  return {
    selectedIds,
    onClose,
    onFocusNode,
    scope,
    setScope,
    category,
    setCategory,
    dialogRef,
    allIssues,
    countsByKind,
    visibleIssues,
    fixableOps,
    fixableCount,
    fixVisible,
    fixIssue,
  };
}
