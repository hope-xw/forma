import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { decodeFormaPackage } from "../src/infrastructure/forma-package";
import { parseDocument } from "../src/domain/document";
import { DesignPlanManager } from "../src/agent/harness/design-plan";
import { confirmationReminder } from "../src/agent/qa/confirmation-fields";

async function sample() {
  const doc = parseDocument(
    await decodeFormaPackage(
      await readFile(
        "docs/evidence/2026-12-12/streaming-and-parallel/trial/samples/d90d9fdd.forma",
      ),
    ),
  );
  const frames = doc.nodes.filter((n) => !n.parentId);
  const roots = frames.map((f) => f.id);
  const plan = new DesignPlanManager();
  const buttons = doc.nodes.filter((n) => n.type === "button");
  plan.setPlan({
    summary: "报名",
    screens: frames.map((f) => ({
      key: f.id,
      title: f.name,
      width: 390,
      height: 844,
      role: "detail",
    })),
    flows: frames.map((f, i) => ({
      from: f.id,
      to: roots[(i + 1) % 4],
      trigger: "click",
      sourceLabel: buttons[i].text,
    })),
  });
  frames.forEach((f, i) => {
    plan.bindArtboard(f.id, f.id);
    plan.recordQaOutcome(f.id, { pass: true });
    buttons[i].interaction = {
      actions: [{ kind: "navigate", target: roots[(i + 1) % 4] }],
    };
  });
  const field = (value: string) =>
    doc.nodes.find((n) => n.type === "text" && n.text === value)!;
  const source = field("138 **** 2046"),
    target = field("未提供");
  return {
    doc,
    plan,
    roots,
    field,
    source,
    target,
    check: () => plan.evaluateCompletionGate(doc, roots, new Set()),
  };
}

test("a linked, QA-passed form cannot claim a known masked contact was never provided", async () => {
  const s = await sample();
  const before = structuredClone(s.doc);
  const review = s.check();
  assert.deepEqual(review.missingFlows, []);
  assert.deepEqual(review.unfinishedScreens, []);
  assert.equal(review.allowStop, false);
  assert.ok(review.reminderMessage?.includes(s.target.id));
  assert.ok(review.reminderMessage?.includes(s.source.id));
  assert.doesNotMatch(review.reminderMessage!, /138|2046|林乔/);
  assert.deepEqual(s.doc, before);
  s.target.text = s.source.text;
  assert.equal(s.check().allowStop, true);
});

test("confirmation review skips unrelated, protected and ambiguous fields and never requests raw personal data", async () => {
  for (const mode of [
    "different",
    "not linked",
    "multiple",
    "locked",
    "hidden",
    "plain",
    "private",
    "not generated",
    "different screen",
    "absent",
  ]) {
    const s = await sample();
    switch (mode) {
      case "different":
        s.field("林乔").text = "吴洁";
        break;
      case "not linked":
        s.plan.plan!.flows = [];
        break;
      case "multiple":
        s.doc.nodes.push(
          ...s.doc.nodes
            .filter((n) => n.parentId === s.source.parentId)
            .map((n) => ({ ...n, id: crypto.randomUUID() })),
        );
        break;
      case "hidden":
        s.doc.nodes.find((n) => n.id === s.source.parentId)!.hidden = true;
        break;
      case "locked":
        s.target.locked = true;
        break;
      case "plain":
        s.source.text = "138 1234 0000";
        break;
      case "private":
        s.target.text = "已隐藏";
        break;
      case "not generated":
        s.roots.splice(1, 1);
        break;
      case "different screen":
        s.plan.plan!.screens[2].title = "备用联系人";
        break;
      case "absent":
        s.source.text = "未填写";
        break;
    }
    assert.equal(
      confirmationReminder(s.doc, s.plan.plan, s.roots),
      undefined,
      mode,
    );
  }
});
