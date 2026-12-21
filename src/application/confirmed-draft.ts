import type { DesignDocument } from "../domain/document";
import type { HtmlDesignDraft } from "../contracts/design-input";
import { runDeterministicArtboardQa } from "./design-qa";
import type { DesignTaskPlan } from "../contracts/agent-session";

// A prepared whole-draft proposal has no native node IDs until the browser
// compiles it. Only an untouched, matching plan with no required wires can
// hand off to the browser's real-node verification.
export function matchesConfirmedDraft(
  plan: DesignTaskPlan | undefined,
  draft: HtmlDesignDraft | undefined,
) {
  if (!plan || !draft || !plan.screens.length || plan.flows.length)
    return false;
  const boards = draft.artboards ?? [draft];
  return (
    boards.length === plan.screens.length &&
    plan.screens.every(
      (s) =>
        !s.artboardId &&
        s.status === "pending" &&
        !s.sectionsBuilt &&
        s.qaPass !== false &&
        s.visualReview !== "failed" &&
        boards.filter((b) => {
          const ref = "refId" in b ? b.refId : undefined;
          const role = "role" in b ? b.role : undefined;
          return (
            (!ref || ref === s.key) &&
            b.name === s.title &&
            b.width === s.width &&
            b.height === s.height &&
            (role ?? "primary") === s.role
          );
        }).length === 1,
    )
  );
}

export function verifyCompiledDraft(
  plan: DesignTaskPlan,
  draft: HtmlDesignDraft,
  doc: DesignDocument,
  rootIds: string[],
) {
  const boards = draft.artboards ?? [draft];
  const created = rootIds.map((id) =>
    doc.nodes.find(
      (n) => n.id === id && n.parentId === null && n.type === "frame",
    ),
  );
  if (
    !matchesConfirmedDraft(plan, draft) ||
    new Set(rootIds).size !== boards.length ||
    created.length !== boards.length ||
    created.some((n) => !n)
  )
    throw Error("编译出的画板与确认范围不一致。");
  const reports = rootIds.map((id) => runDeterministicArtboardQa(doc, id));
  const screens = plan.screens.map((s) => {
    const i = boards.findIndex(
      (b) =>
        b.name === s.title &&
        (!("refId" in b) || !b.refId || b.refId === s.key),
    );
    const board = created[i];
    if (
      !board ||
      board.name !== s.title ||
      board.style.width !== s.width ||
      board.style.height !== s.height
    )
      throw Error("编译出的画板与确认范围不一致：" + s.title);
    const qa = reports[i];
    return {
      ...s,
      artboardId: board.id,
      status: qa.pass ? ("done" as const) : ("qa_failed" as const),
      sectionsBuilt: doc.nodes.filter(
        (n) => n.parentId === board.id && !n.hidden && n.style.opacity !== 0,
      ).length,
      qaPass: qa.pass,
      visualReview: "skipped" as const,
    };
  });
  return {
    plan: { ...plan, screens, updatedAt: new Date().toISOString() },
    reports,
  };
}
