import assert from "node:assert/strict";
import test from "node:test";
import {
  matchesConfirmedDraft,
  verifyCompiledDraft,
} from "../src/agent/harness/confirmed-draft";
import type { DesignTaskPlan } from "../src/agent/harness/types";
import { createNode } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";

const plan: DesignTaskPlan = {
  summary: "Pages",
  updatedAt: new Date().toISOString(),
  flows: [],
  screens: ["home", "details"].map((key) => ({
    key,
    title: key,
    width: 360,
    height: 400,
    role: "primary",
    sectionsBuilt: 0,
    repairRounds: 0,
    status: "pending",
  })),
};
const boards = plan.screens.map((s) => ({
  name: s.title,
  refId: s.key,
  width: s.width,
  height: s.height,
  role: s.role,
  html: "<h1>Details</h1>",
}));
const draft = { ...boards[0], artboards: boards };
test("whole draft can proceed only for an exact untouched scope without required flows", () => {
  assert.ok(matchesConfirmedDraft(plan, draft));
  assert.ok(
    !matchesConfirmedDraft(
      { ...plan, flows: [{ from: "home", to: "details", trigger: "click" }] },
      draft,
    ),
  );
  for (const patch of [
    { artboardId: "existing" },
    { status: "qa_failed" as const },
    { visualReview: "failed" as const },
  ]) {
    assert.ok(
      !matchesConfirmedDraft(
        { ...plan, screens: plan.screens.map((s) => ({ ...s, ...patch })) },
        draft,
      ),
    );
  }
  for (const bad of [
    [boards[0]],
    [boards[0], boards[0]],
    [{ ...boards[0], height: 800 }, boards[1]],
    [{ ...boards[0], refId: "incorrect" }, boards[1]],
  ]) {
    assert.ok(!matchesConfirmedDraft(plan, { ...draft, artboards: bad }));
  }
});
test("browser verifies actual compiled roots and retains failed QA without suggesting visual review passed", () => {
  const nodes = boards.map((b) => {
    const n = createNode("frame");
    n.name = b.name;
    n.style.width = b.width;
    n.style.height = b.height;
    return n;
  });
  const doc = { ...createStarter(), nodes };
  const ids = nodes.map((n) => n.id);
  assert.throws(() => verifyCompiledDraft(plan, draft, doc, [ids[0], ids[0]]));
  assert.throws(() => verifyCompiledDraft(plan, draft, doc, [ids[1], ids[0]]));
  const result = verifyCompiledDraft(plan, draft, doc, ids);
  assert.equal(result.reports.length, 2);
  assert.deepEqual(
    result.plan.screens.map((x) => [x.status, x.qaPass, x.visualReview]),
    [
      ["qa_failed", false, "skipped"],
      ["qa_failed", false, "skipped"],
    ],
  );
  assert.deepEqual(
    result.plan.screens.map((x) => x.artboardId),
    ids,
  );
});
