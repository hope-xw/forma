import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createNode, parseDocument } from "../src/domain/document";
import { importImageBytes } from "../src/infrastructure/design-import/image";
import { importFontBytes } from "../src/infrastructure/font-import";
import {
  prepareDeletion,
  restoredFileName,
  trashPrefix,
} from "../src/infrastructure/local-trash";
import { readNativeDocument } from "../src/infrastructure/native-document";
import { BrowserDocumentRepository } from "../src/infrastructure/storage";

const expected = {
  name: "设计稿",
  updatedAt: 12,
  generation: 9,
  project: { id: "p", name: "产品" },
};
const draft = parseDocument({
  schemaVersion: 1,
  id: "doc",
  name: expected.name,
  revision: 4,
  nodes: [createNode("frame")],
  tokens: {},
});

test("可恢复文件独立保存当前和上一版、字体及引用图片", async () => {
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+C9asAAAAASUVORK5CYII=",
    "base64",
  );
  const { id, image } = await importImageBytes(bytes, "封面像素");
  const bitmap = createNode("rectangle");
  bitmap.image = { assetId: id, fit: "fill", x: 0.5, y: 0.5, zoom: 1 };
  const font = await importFontBytes(
    readFileSync(
      new URL("./fixtures/forma-geometry-test.ttf", import.meta.url),
    ),
    "示例.ttf",
  );
  const previous = parseDocument({
    ...draft,
    revision: 3,
    images: { [id]: image },
    nodes: [bitmap],
  });
  const current = parseDocument({
    ...previous,
    revision: 4,
    fonts: { [font.id]: font.asset },
  });
  const saved = await prepareDeletion(current, previous, {
    ...expected,
    active: current,
  });
  assert.deepEqual(
    await readNativeDocument(new Blob([saved.versions.current])),
    current,
  );
  assert.deepEqual(
    await readNativeDocument(new Blob([saved.versions.previous!])),
    previous,
  );
  assert.equal(
    saved.info.bytes,
    saved.versions.current.byteLength + saved.versions.previous!.byteLength,
  );
  assert.deepEqual(saved.info.project, expected.project);
  const corrupt = {
    ...previous,
    images: { [id]: { ...image, data: image.data.slice(0, -5) } },
  };
  await assert.rejects(prepareDeletion(current, corrupt, expected));
});
test("改名、未保存、上版损坏时不能移除，内部键不可当设计文件使用", async () => {
  await assert.rejects(
    prepareDeletion({ ...draft, name: "已改名" }, undefined, expected),
    /文件名/,
  );
  await assert.rejects(
    prepareDeletion(draft, undefined, {
      ...expected,
      active: { ...draft, revision: 8 },
    }),
    /尚未保存|还没有保存/,
  );
  await assert.rejects(prepareDeletion(draft, { broken: true }, expected));
  assert.throws(
    () => new BrowserDocumentRepository(trashPrefix + "index"),
    /保留/,
  );
  assert.throws(
    () => new BrowserDocumentRepository(trashPrefix + crypto.randomUUID()),
    /保留/,
  );
});
test("同名恢复时保留原件，避免截断字符", () => {
  assert.equal(restoredFileName("设计稿", new Set()), "设计稿");
  assert.equal(
    restoredFileName("设计稿", new Set(["设计稿", "设计稿（恢复）"])),
    "设计稿（恢复 2）",
  );
  const longName = "测".repeat(115) + "🏞️结尾";
  const result = restoredFileName(longName, new Set([longName]));
  assert.ok(result.length <= 120);
  assert.equal(result, "测".repeat(115) + "（恢复）");
});
