import { mobileLibrary } from "../../../../../src/design-system/mobile.ts";
import {
  createNode,
  parseDocument,
} from "../../../../../src/domain/document.ts";
import { instantiateComponent } from "../../../../../src/domain/library.ts";
import { transact } from "../../../../../src/domain/commands.ts";

export default function fixture() {
  const frame = createNode("frame");
  frame.id = "controls";
  frame.name = "控件检查";
  Object.assign(frame.style, {
    x: 0,
    y: 0,
    width: 390,
    height: 640,
    fill: "#ffffff",
    layout: "free",
  });
  let doc = parseDocument({
    schemaVersion: 1,
    id: "controls",
    name: "控件检查",
    revision: 0,
    nodes: [frame],
    tokens: {},
  });
  const ids = {},
    list = [
      "button",
      "toggle",
      "checkbox",
      "text-field",
      "slider",
      "stepper",
      "segmented",
      "progress",
    ];
  const library = {
    ...mobileLibrary,
    components: list.map((id) => {
      const c = mobileLibrary.components.find((c) => c.id === id);
      return { ...c, variants: [c.variants[0]] };
    }),
  };
  for (const [index, c] of library.components.entries()) {
    const result = instantiateComponent(
      doc,
      library,
      c.id,
      c.variants[0].id,
      frame.id,
      { x: 32, y: 18 + index * 75 },
    );
    doc = transact(doc, {
      baseRevision: doc.revision,
      operations: result.operations,
    });
    ids[c.id] = result.id;
  }
  return { doc, ids };
}
