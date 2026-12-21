import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePluginFile } from "../src/application/plugin-records";
import { editActions } from "../src/editor/actions";
import {
  commandSections,
  editorCatalog,
  searchCommands,
} from "../src/editor/command-catalog";

test("the shared menu covers every existing edit action, with one display shortcut per action", () => {
  assert.deepEqual(
    commandSections,
    "Forma 文件 编辑 视图 插入 图层 排列 资源 原型 交付 插件 窗口 帮助".split(
      " ",
    ),
  );
  const byId = new Map(editorCatalog.map((c) => [c.id, c]));
  assert.equal(byId.size, editorCatalog.length);
  for (const a of editActions) {
    const command = byId.get(a.id);
    assert.ok(command, a.id);
    assert.equal(
      command.shortcut?.replaceAll(" ", ""),
      a.shortcut?.replaceAll(" ", ""),
      a.id,
    );
  }
  for (const [key, id] of [
    ["⇧S", "sectionTool"],
    ["⇧D", "inspect"],
    ["⌘G", "group"],
    ["⌃G", "guides"],
    ["⌘K", "search"],
  ]) {
    assert.deepEqual(
      editorCatalog.filter((c) => c.shortcut === key).map((c) => c.id),
      [id],
    );
  }
});
test("mirrors retain both menu paths and search never double counts a command", () => {
  const ids = (term: string, section = "") =>
    searchCommands(editorCatalog, term, section, []).map((c) => c.id);
  for (const section of ["文件", "交付"]) {
    assert.ok(ids("", section).includes("project.scene"));
  }
  assert.ok(ids("", "视图").includes("assets"));
  assert.ok(ids("", "资源").includes("assets"));
  assert.deepEqual(ids("React").sort(), [
    "code",
    "project.all",
    "project.scene",
    "update",
    "writeback",
  ]);
  assert.equal(ids("回写", "资源")[0], "writeback");
  assert.ok(ids("组件库").includes("libraries"));
  assert.ok(ids("插件").includes("plugin.manage"));
  assert.ok(ids("qzzzz").length === 0);
  assert.equal(searchCommands(editorCatalog, "", "", ["group"])[0].id, "group");
});
test("the documented local plugin is installable and uses only per-command grants", () => {
  const input = readFileSync(
    new URL(
      "../docs/initiatives/2026-12-21-menu-plugins/field-review.json",
      import.meta.url,
    ),
  );
  const record = parsePluginFile(input);
  assert.equal(record.builtin, false);
  assert.deepEqual(
    record.manifest.commands.map((c) => c.requires),
    [
      ["selection.size.read"],
      ["selection.name.read", "selection.name.propose"],
    ],
  );
});
