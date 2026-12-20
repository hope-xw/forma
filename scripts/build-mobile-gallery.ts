import { gallerySheets } from "./mobile-gallery-sheets";
import { wireMobileExamples } from "./mobile-gallery-flows";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createMobileTemplate,
  mobileTemplates,
} from "../src/design-system/mobile-templates";
import { mobileLibrary } from "../src/design-system/mobile";
import { transact } from "../src/domain/commands";
import { parseDocument, type DesignNode } from "../src/domain/document";
import { validateInstanceStructure } from "../src/domain/library";
import { createStarter } from "../src/domain/seed";
import {
  decodeFormaPackage,
  encodeFormaPackage,
} from "../src/infrastructure/forma-package";

const groups = [
  [
    "iOS · 账户与引导",
    "ios-welcome",
    "ios-login",
    "ios-subscription",
    "ios-lock",
  ],
  ["iOS · 通信与内容", "ios-inbox", "ios-messages", "explore", "settings"],
  [
    "iOS · 日程与健康",
    "ios-calendar",
    "ios-event",
    "ios-reminders",
    "ios-health",
  ],
  ["iPadOS · 邮件与文件", "ipad-mail", "ipad-files"],
  ["iPadOS · 笔记与手记", "ipad-notes", "ipad-journal"],
  ["iPadOS · 日历与设置", "ipad-calendar", "ipad-settings"],
  ["iPadOS · 工作空间", "tablet", "music"],
  ["液态玻璃 · 主屏与月历", "ios-home", "ios-month", "ipad-home"],
];
assert.deepEqual(
  groups.flatMap((g) => g.slice(1)).sort(),
  mobileTemplates.map((t) => t.id).sort(),
);
const boardsByTemplate = new Map<string, DesignNode[]>();
const pages = groups.map(([title, ...ids], i) => {
  const nodes: DesignNode[] = [];
  let x = 0;
  const rowHeight =
    Math.max(
      ...mobileTemplates.filter((t) => ids.includes(t.id)).map((t) => t.height),
    ) + 112;
  for (const id of ids) {
    const template = mobileTemplates.find((t) => t.id === id)!;
    for (const appearance of ["Light", "Dark"] as const) {
      const doc = { ...createStarter(), nodes: [] };
      const { operations } = createMobileTemplate(doc, id, appearance, {
        x,
        y: appearance === "Light" ? 0 : rowHeight,
      });
      const board = transact(doc, { baseRevision: doc.revision, operations });
      const layers = structuredClone(board.nodes);
      boardsByTemplate.set(id + "/" + appearance, layers);
      nodes.push(...layers);
    }
    x += template.width + 80;
  }
  return { id: "gallery-" + i, name: "0" + (i + 1) + "  " + title, nodes };
});
wireMobileExamples(boardsByTemplate);
const sheets = gallerySheets(pages.length + 1);
pages.push(...sheets);
const document = parseDocument({
  ...createStarter(),
  tokens: {},
  name: "Forma Mobile · iOS 与 iPadOS",
  nodes: pages[0].nodes,
  activePage: pages[0].id,
  pages: pages.map((p, i) => (i ? p : { id: p.id, name: p.name })),
  libraries: { [mobileLibrary.id]: mobileLibrary },
  designSystem: mobileLibrary.designSystem,
});
const dir = process.argv[2] ?? "output/playwright";
mkdirSync(dir, { recursive: true });
const target = join(dir, "Forma-Mobile.forma");
writeFileSync(
  target,
  encodeFormaPackage(document, {
    appVersion: JSON.parse(readFileSync("package.json", "utf8")).version,
  }),
);
const reopened = await decodeFormaPackage(readFileSync(target));
let boards = 0,
  instances = 0,
  layers = 0;
for (const page of reopened.pages!) {
  const nodes = page.nodes ?? reopened.nodes;
  layers += nodes.length;
  for (const n of nodes) {
    if (n.parentId === null) boards++;
    if (n.instance) {
      validateInstanceStructure({ ...reopened, nodes }, n);
      instances++;
    }
  }
}
assert.equal(boards, (mobileTemplates.length + sheets.length) * 2);
const specimens = reopened
  .pages!.filter((p) => p.id.startsWith("guide-"))
  .flatMap((p) => p.nodes ?? [])
  .filter((n) => n.instance);
assert.equal(specimens.length, mobileLibrary.components.length * 2);
assert.equal(
  new Set(specimens.map((n) => n.instance!.componentId)).size,
  mobileLibrary.components.length,
);
console.log({
  target,
  boards,
  templateBoards: mobileTemplates.length * 2,
  guideBoards: sheets.length * 2,
  specimens: specimens.length,
  instances,
  layers,
  pages: reopened.pages!.length,
});
