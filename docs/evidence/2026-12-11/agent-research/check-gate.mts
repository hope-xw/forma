// Run from the project root with node --import tsx <this file>.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { parseDocument } from "../../../../src/domain/document";
import { DesignPlanManager } from "../../../../src/agent/harness/design-plan";

const zip =
  "docs/evidence/2026-12-02/live-3screen-acceptance/taobao-new-year-3screen-react.zip";
const doc = parseDocument(
  JSON.parse(
    execFileSync("unzip", ["-p", zip, "design.forma.json"], {
      encoding: "utf8",
    }),
  ),
);
const titles = ["年货节主会场", "年货商品详情", "支付成功"];
const screens = titles.map((title, i) => {
  const n = doc.nodes.find((n) => n.parentId === null && n.name === title)!;
  return {
    key: "s" + i,
    title,
    width: n.style.width,
    height: n.style.height,
    role: "primary" as const,
    artboardId: n.id,
    sectionsBuilt: 1,
    repairRounds: 0,
    status: "done" as const,
    qaPass: true,
  };
});
const flows = screens.map((s, i) => ({
  from: s.key,
  to: screens[(i + 1) % 3].key,
  trigger: "点击",
}));
const manager = new DesignPlanManager();
manager.restorePlan(
  { summary: "三页与三条连接", screens, flows, updatedAt: "2026-12-11" },
  doc,
);
const gate = () => manager.evaluateCompletionGate(doc, [], new Set()).allowStop;
const withLink = doc.nodes.filter((n) =>
  n.interaction?.actions?.some((a) => a.kind === "navigate"),
);
assert.equal(withLink.length, 3);
const observed = [{ links: 3, allowStop: gate() }];
for (const n of withLink.slice(1)) delete n.interaction;
observed.push({ links: 1, allowStop: gate() });
delete withLink[0].interaction;
observed.push({ links: 0, allowStop: gate() });
assert.deepEqual(
  observed.map((o) => o.allowStop),
  [true, false, false],
);
console.log(JSON.stringify({ plannedLinks: 3, observed }, null, 2));
