import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import {
  canvasShortcut,
  isLayoutGuidesKey,
  workspaceShortcut,
  type EditorKey,
} from "../src/application/editor-shortcuts";
import { bindCanvasInput, type CanvasInput } from "../src/editor/canvas-input";

const plain: EditorKey = {
  key: "",
  code: "",
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
  isComposing: false,
  repeat: false,
  defaultPrevented: false,
};
const focus = { modal: false, editingText: false, editingLayer: false };
const canvas = { ...focus, spaceOwned: false, menu: false };
test("workspace shortcuts have a single owner and respect the active field", () => {
  const cases: [Partial<EditorKey>, string][] = [
    [{ key: "F6" }, "focusNext"],
    [{ key: "F6", shiftKey: true }, "focusPrevious"],
    [{ code: "KeyE", shiftKey: true }, "inspector"],
    [{ code: "KeyE", shiftKey: true, metaKey: true }, "batchExport"],
    [{ code: "KeyD", shiftKey: true }, "devMode"],
    [{ code: "KeyO", shiftKey: true }, "outline"],
    [{ code: "KeyY", metaKey: true }, "outline"],
    [{ code: "KeyC", shiftKey: true }, "comments"],
    [{ code: "Quote", metaKey: true }, "pixelGrid"],
    [{ code: "KeyG", ctrlKey: true }, "layoutGuides"],
    [{ key: "Enter", metaKey: true }, "agent"],
    [{ code: "KeyS", ctrlKey: true }, "save"],
    [{ code: "KeyS", metaKey: true, shiftKey: true }, "saveAs"],
    [{ code: "Digit1", altKey: true }, "layers"],
    [{ code: "Digit2", altKey: true }, "assets"],
    [{ code: "Digit3", altKey: true }, "libraries"],
    [{ code: "Backslash", ctrlKey: true }, "panels"],
  ];
  for (const [input, expected] of cases) {
    const key = { ...plain, ...input };
    assert.equal(workspaceShortcut(key, focus), expected);
    assert.equal(
      workspaceShortcut({ ...key, isComposing: true }, focus),
      undefined,
    );
    assert.equal(
      workspaceShortcut({ ...key, defaultPrevented: true }, focus),
      undefined,
    );
    assert.equal(workspaceShortcut(key, { ...focus, modal: true }), undefined);
    if (key.key !== "F6")
      assert.equal(
        workspaceShortcut({ ...key, repeat: true }, focus),
        undefined,
      );
    if (key.key !== "F6" && key.code !== "Backslash")
      assert.equal(
        workspaceShortcut(key, { ...focus, editingText: true }),
        undefined,
      );
  }
  assert.equal(
    workspaceShortcut(
      { ...plain, key: "Enter", ctrlKey: true },
      { ...focus, editingLayer: true },
    ),
    undefined,
  );
  assert.equal(
    isLayoutGuidesKey({ ...plain, code: "KeyG", ctrlKey: true }),
    true,
  );
  for (const modifiers of [
    { metaKey: true },
    { ctrlKey: true, altKey: true },
    { ctrlKey: true, shiftKey: true },
  ])
    assert.equal(
      isLayoutGuidesKey({ ...plain, code: "KeyG", ...modifiers }),
      false,
    );
});

test("menus, text composition and native controls retain their canvas keys", () => {
  const shiftM = { ...plain, code: "KeyM", shiftKey: true };
  const space = { ...plain, code: "Space" };
  assert.equal(canvasShortcut(shiftM, canvas), "minimap");
  assert.equal(canvasShortcut({ ...shiftM, repeat: true }, canvas), undefined);
  assert.equal(canvasShortcut(shiftM, { ...canvas, menu: true }), undefined);
  assert.equal(canvasShortcut(space, canvas), "pan");
  assert.equal(
    canvasShortcut(space, { ...canvas, spaceOwned: true }),
    undefined,
  );
  assert.equal(canvasShortcut({ ...plain, key: "Escape" }, canvas), "escape");
  for (const key of [shiftM, space]) {
    assert.equal(
      canvasShortcut({ ...key, isComposing: true }, canvas),
      undefined,
    );
    assert.equal(
      canvasShortcut({ ...key, defaultPrevented: true }, canvas),
      undefined,
    );
    assert.equal(
      canvasShortcut(key, { ...canvas, editingText: true }),
      undefined,
    );
    assert.equal(canvasShortcut(key, { ...canvas, modal: true }), undefined);
  }
});

test("wheel anchors, handle locks and keyboard listeners are scoped to a single mounted surface", () => {
  const host = new EventTarget();
  let locked = false,
    editing = false;
  const element = Object.assign(new EventTarget(), {
    ownerDocument: { querySelector: () => null },
    closest: () => editing,
    getBoundingClientRect: () => ({ left: 30, top: 15 }),
  });
  const inputs: CanvasInput[] = [];
  const stop = bindCanvasInput(
    element as unknown as HTMLElement,
    host as Window,
    () => locked,
    (event) => inputs.push(event),
  );
  const wheel = () =>
    Object.assign(new Event("wheel", { cancelable: true }), {
      clientX: 105,
      clientY: 220,
      deltaX: 1,
      deltaY: 2,
      deltaMode: 0,
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
    });
  assert.equal(element.dispatchEvent(wheel()), false);
  locked = true;
  assert.equal(element.dispatchEvent(wheel()), false);
  locked = false;
  editing = true;
  assert.equal(element.dispatchEvent(wheel()), true);
  assert.deepEqual(inputs, [
    {
      kind: "wheel",
      input: {
        anchor: { x: 75, y: 205 },
        deltaX: 1,
        deltaY: 2,
        deltaMode: 0,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
      },
    },
  ]);
  host.dispatchEvent(new Event("blur"));
  assert.deepEqual(inputs.at(-1), { kind: "reset" });
  stop();
  stop();
  for (const evt of ["keydown", "keyup", "blur"])
    assert.equal(getEventListeners(host, evt).length, 0);
  assert.equal(getEventListeners(element, "wheel").length, 0);
  assert.equal(element.dispatchEvent(wheel()), true);
});
