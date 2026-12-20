import assert from "node:assert/strict";
import test from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement } from "react";
import { createRoot } from "./support/editor-client";
import { createNode, type DesignDocument } from "../src/domain/document";
import { useEditor, type EditorController } from "../src/editor/useEditor";
import { editActions, isEditActionEnabled } from "../src/editor/actions";

test("Dev Mode rejects mutations, stale callbacks and history changes while allowing inspection and explicit handoff metadata", async (t) => {
  const dom = new DOMParser().parseFromString("<html/>", "text/html");
  const host = dom.createElement("div");
  host.addEventListener = () => {};
  dom.addEventListener = () => {};
  const globals = {
    window: Object.assign(new EventTarget(), {
      document: dom,
      HTMLIFrameElement: class {},
    }),
    document: dom,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const original = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const key of Object.keys(globals)) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const a = createNode("frame"),
    b = createNode("frame");
  const initialDocument: DesignDocument = {
    schemaVersion: 1,
    id: "file",
    name: "doc",
    revision: 1,
    tokens: {},
    nodes: [a],
    activePage: "a",
    pages: [
      { id: "a", name: "a" },
      { id: "b", name: "b", nodes: [b] },
    ],
  };
  const writes: DesignDocument[] = [];
  const repository = {
    load: async () => null,
    save: async (d: DesignDocument) => {
      writes.push(d);
    },
    recovery: async () => initialDocument,
    backup: async () => null,
  };
  let editor!: EditorController;
  function Hook({ devMode }: { devMode: boolean }) {
    editor = useEditor({
      initialDocument,
      initialSelection: [a.id],
      repository,
      devMode,
    });
    return null;
  }
  const root = createRoot(host as unknown as Element);
  const toggle = (devMode: boolean) =>
    act(() => root.render(createElement(Hook, { devMode })));
  try {
    await toggle(false);
    await act(() => editor.update({ name: "改稿" }));
    const earlier = editor;
    const initial = editor.historyRef.current;
    assert.equal(writes.length, 1);
    await toggle(true);
    const allowed = editActions
      .filter(({ id }) => isEditActionEnabled(id, editor.actionEligibility))
      .map(({ id }) => id);
    assert.ok(
      allowed.includes("copy") &&
        allowed.includes("fit") &&
        allowed.includes("toggleDevStatus"),
    );
    for (const id of allowed)
      assert.ok(
        [
          "copy",
          "copyStyle",
          "selectAll",
          "selectMatching",
          "fit",
          "fitSelection",
          "zoom100",
          "rulers",
          "toggleDevStatus",
        ].includes(id),
        id,
      );
    await act(async () => {
      editor.perform("delete");
      editor.perform("duplicate");
      editor.perform("undo");
      editor.redo();
      editor.update({}, { x: 123 });
      editor.importDocument(initialDocument);
      await editor.recoverPrevious();
      assert.equal(editor.beginAgentTurn("bad"), false);
      assert.equal(
        editor.applyAgentTurnStep([{ type: "remove", id: a.id }]),
        null,
      );
      assert.equal(earlier.apply([{ type: "remove", id: a.id }]), false);
      assert.equal(
        editor.apply(
          [
            {
              type: "update",
              id: a.id,
              patch: { devStatus: "ready", hidden: true },
            },
          ],
          undefined,
          { developerMetadata: true },
        ),
        false,
      );
      editor.switchPage("b");
    });
    assert.equal(editor.committed.activePage, "b");
    assert.equal(editor.historyRef.current, initial);
    assert.equal(writes.length, 1);
    await act(() => editor.setSelection([b.id]));
    await act(() => editor.perform("toggleDevStatus"));
    assert.equal(editor.committed.nodes[0].devStatus, "ready");
    await act(() => {
      editor.apply(
        [
          {
            type: "update",
            id: b.id,
            patch: {
              annotations: [{ id: "note", category: "dev", text: "检查" }],
            },
          },
        ],
        undefined,
        { developerMetadata: true },
      );
    });
    assert.equal(editor.committed.nodes[0].annotations?.[0]?.text, "检查");
    assert.equal(writes.length, 3);
    const final = editor.historyRef.current;
    await toggle(false);
    assert.equal(earlier.apply([{ type: "remove", id: a.id }]), false);
    assert.equal(editor.historyRef.current, final);
    await act(() => editor.undo());
    assert.equal(editor.committed.nodes[0].annotations, undefined);
  } finally {
    await act(() => root.unmount());
  }
});
