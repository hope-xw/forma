import test from "node:test";
import assert from "node:assert/strict";
import {
  assertPluginUpgrade,
  builtinPlugin,
  parsePluginFile,
  pluginFileByteLimit,
  pluginPrefixReason,
  restorePluginRecords,
} from "../src/application/plugins";

const bytes = (s: string) => new TextEncoder().encode(s);
const load = (value: unknown) => parsePluginFile(bytes(JSON.stringify(value)));
const sample = {
  ...builtinPlugin.manifest,
  id: "example.field-review",
  author: "示例团队",
};
const [size, prefix] = sample.commands;

test("plugin imports enforce actual UTF-8 bytes, JSON members and API namespace", () => {
  const source = JSON.stringify(sample);
  const padding = pluginFileByteLimit - bytes(source).length;
  assert.deepEqual(
    parsePluginFile(bytes(source + " ".repeat(padding))).manifest,
    sample,
  );
  assert.throws(
    () => parsePluginFile(bytes(source + " ".repeat(padding + 1))),
    /64 KiB/,
  );
  assert.throws(() => parsePluginFile(new Uint8Array([0xc0, 0xaf])), /UTF-8/);
  for (const value of [
    "",
    "{}",
    "[]",
    source.slice(0, -1),
    source.replace('"api":', '"\\u0061pi":0,"api":'),
    source.replace('"width":', '"width":42,"width":'),
    source.replace('"label":', '"__proto__":{},"label":'),
  ])
    assert.throws(() => parsePluginFile(bytes(value)));
  for (const change of [
    { api: 2 },
    { url: "https://example.org/" },
    { author: "" },
    { author: "<script>" },
    { name: "隐藏\u202E" },
    { id: "forma" },
    { id: "forma.team" },
    { id: "team.constructor" },
    { id: "plugin:edit" },
    { id: "a".repeat(49) },
    { version: "01.0.0" },
    { version: "1.0" },
    { version: "1.0.0-alpha" },
  ])
    assert.throws(() => load({ ...sample, ...change }));
  assert.equal(
    load({ ...sample, name: '示例 { "id": "x" }' }).manifest.id,
    sample.id,
  );
});

test("each plugin command requires exactly its own permissions and a bounded rule", () => {
  const many = Array.from({ length: 16 }, (_, i) => ({
    ...size,
    id: "tool-" + i,
  }));
  assert.equal(
    load({ ...sample, commands: many }).manifest.commands.length,
    16,
  );
  for (const commands of [
    [],
    [size, size],
    [...many, prefix],
    [{ ...size, id: "__proto__" }],
    [{ ...size, source: "fetch()" }],
    [{ ...size, requires: [] }],
    [{ ...size, requires: prefix.requires }],
    [{ ...size, requires: [...size.requires, "network"] }],
    [size, { ...prefix, requires: ["selection.name.propose"] }],
    [{ ...prefix, requires: ["selection.name.read", "selection.name.read"] }],
    [{ ...size, rule: { ...size.rule, width: 0 } }],
    [{ ...size, rule: { ...size.rule, height: 4097 } }],
    [{ ...size, rule: { ...size.rule, width: 5.25 } }],
    [{ ...size, rule: { ...size.rule, pattern: ".*" } }],
    [{ ...prefix, rule: { ...prefix.rule, script: "alert(1)" } }],
  ])
    assert.throws(() => load({ ...sample, commands }));
  const reversed = { ...prefix, requires: [...prefix.requires].reverse() };
  assert.deepEqual(
    load({ ...sample, commands: [reversed] }).manifest.commands,
    [reversed],
  );
});

test("prefix validation treats input and defaults alike, counting UTF-16 units", () => {
  assert.equal(pluginPrefixReason("🗺".repeat(8)), undefined);
  for (const value of [
    "",
    "  ",
    "\u200b",
    "🗺".repeat(8) + "X",
    "../",
    "icons\\",
    "x\n",
    "x\u0000",
    "x\u202e",
    "x\u2066",
    "\ud800",
    "<b>",
  ]) {
    assert.ok(pluginPrefixReason(value));
    assert.throws(() =>
      load({
        ...sample,
        commands: [
          { ...prefix, rule: { ...prefix.rule, defaultPrefix: value } },
        ],
      }),
    );
  }
});

test("upgrades require a higher numeric version, guard installed identity and preserve disabled records", () => {
  const v9 = load({ ...sample, version: "1.9.0" }),
    v10 = load({ ...sample, version: "1.10.0" });
  const changed = load({ ...sample, version: "1.9.0", author: "替换" });
  assert.notEqual(v9.digest, changed.digest);
  assertPluginUpgrade(undefined, v9);
  assertPluginUpgrade(v9, v10);
  for (const other of [
    v9,
    changed,
    load(sample),
    builtinPlugin,
    load({ ...sample, id: "else", version: "2.0.0" }),
  ])
    assert.throws(() => assertPluginUpgrade(v9, other));
  const disabled = [builtinPlugin, v9].map((record) => ({
    ...record,
    enabled: false,
  }));
  assert.deepEqual(
    restorePluginRecords(JSON.parse(JSON.stringify(disabled))),
    disabled,
  );
  assert.deepEqual(restorePluginRecords([]), [builtinPlugin]);
  for (const invalid of [
    null,
    [v9, v10],
    [{ ...v9, manifest: changed.manifest }],
    [{ ...v9, builtin: true }],
    [{ ...builtinPlugin, builtin: false }],
    [{ ...builtinPlugin, manifest: sample }],
    [{ ...v9, enabled: 1 }],
  ])
    assert.throws(() => restorePluginRecords(invalid));
});
