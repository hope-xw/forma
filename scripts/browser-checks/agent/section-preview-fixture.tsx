import { createRoot } from "react-dom/client";
import { createNode } from "../../../src/domain/document";
import { createStarter } from "../../../src/domain/seed";
import { SectionPreviewStore } from "../../../src/editor/agent/section-preview-store";
import { CanvasSectionPreviews } from "../../../src/editor/CanvasSectionPreviews";
const doc = createStarter();
doc.nodes = [];
for (const [i, id] of ["left", "right"].entries()) {
  const board = createNode("frame");
  board.id = id;
  Object.assign(board.style, {
    x: 40 + 430 * i,
    y: 35,
    width: 390,
    height: 480,
    layout: "free",
  });
  const child = createNode("frame", id);
  Object.assign(child.style, { width: 390, height: 62, x: 0, y: 0 });
  doc.nodes.push(board, child);
}
for (let i = 0; i < 2000; i++) doc.nodes.push(createNode("frame"));
const baseline = JSON.stringify(doc);
const store = new SectionPreviewStore(),
  ctrl = new AbortController(),
  turn = store.open(ctrl.signal);
createRoot(document.getElementById("world")!).render(
  <CanvasSectionPreviews doc={doc} store={store} />,
);
Object.assign(window, {
  fixture: {
    send: (id: string, board: string, html: string) =>
      turn.update({ type: "section_preview", id, artboardId: board, html }),
    stop: () => ctrl.abort(),
    unchanged: () => JSON.stringify(doc) === baseline,
  },
});
