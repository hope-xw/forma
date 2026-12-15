import test from "node:test";
import assert from "node:assert/strict";
import { createNode, parseDocument } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import { importImageBytes } from "../src/infrastructure/design-import/image";
import {
  replacementCopy,
  ensureReplacementCurrent,
  verifyReplacementAssets,
} from "../src/infrastructure/replacement-backup";

test("replacement copies preserve inactive pages, references, IDs and the complete original", () => {
  const doc = parseDocument({
    ...createStarter(),
    name: "春日手机稿",
    activePage: "one",
    nodes: [createNode("frame")],
    pages: [
      { id: "one", name: "主稿" },
      { id: "two", name: "副页", nodes: [createNode("text")] },
    ],
  });
  const before = structuredClone(doc);
  const copy = replacementCopy(doc);
  assert.match(copy.name, /^替换前 · 春日手机稿 · /);
  assert.deepEqual({ ...parseDocument(copy), name: doc.name }, before);
  assert.deepEqual(doc, before);
});
test("backup names fit the document limit even at a surrogate boundary", () => {
  for (const prefix of ["", "A"]) {
    const doc = { ...createStarter(), name: prefix + "🌸".repeat(99) };
    const copy = parseDocument(replacementCopy(doc));
    assert.ok(copy.name.length <= 200);
    assert.equal(copy.name, Buffer.from(copy.name).toString("utf8"));
  }
});
test("reject changed image payloads and dimensions before any file is staged", async () => {
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAA0AAAAHCAIAAABcElBNAAAAFUlEQVR4nGP0MFRkIAIwEaNoGKkDALAjAKhevskuAAAAAElFTkSuQmCC",
    "base64",
  );
  const { id, image } = await importImageBytes(bytes, "叶");
  const doc = { ...createStarter(), nodes: [], images: { [id]: image } };
  await verifyReplacementAssets(doc);
  await assert.rejects(
    verifyReplacementAssets({
      ...doc,
      images: { [id]: { ...image, width: image.width + 1 } },
    }),
    /像素尺寸/,
  );
  bytes[44] ^= 1;
  const data = "data:image/png;base64," + bytes.toString("base64");
  await assert.rejects(
    verifyReplacementAssets({ ...doc, images: { [id]: { ...image, data } } }),
    /标识不一致/,
  );
});
test("a replacement must be current at both ends of the transaction", () => {
  let current = true;
  const backup = { document: createStarter(), stillCurrent: () => current };
  ensureReplacementCurrent(backup);
  current = false;
  assert.throws(() => ensureReplacementCurrent(backup), /当前稿已变更/);
});
