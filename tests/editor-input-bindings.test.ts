import assert from "node:assert/strict";
import test from "node:test";
import type { ChangeEvent, DragEvent, FocusEvent, SyntheticEvent } from "react";
import {
  consumeEvent,
  cancelAndRun,
  stopAndRun,
  whenFocusLeaves,
  whenDragLeaves,
  onBackdrop,
  takeFiles,
  takeFile,
  mixedCheckbox,
  openPicker,
} from "../src/editor/react-events";
import {
  composerDock,
  createSelectionAnchor,
  type SelectionAnchor,
} from "../src/editor/selection-anchor";

test("dock placement follows a fitted board and leaves small selections uncovered", () => {
  assert.equal(composerDock(undefined, 136), undefined);
  assert.equal(
    composerDock({ top: -100, bottom: -5, height: 372 }, 136),
    undefined,
  );
  assert.equal(
    composerDock({ top: 400, bottom: 450, height: 372 }, 136),
    undefined,
  );
  assert.equal(
    composerDock({ top: 60, bottom: 312, height: 372 }, 136),
    "bottom",
  );
  assert.equal(
    composerDock({ top: 220, bottom: 244, height: 372 }, 136),
    "top",
  );
  assert.equal(
    composerDock({ top: 28, bottom: 62, height: 372 }, 136),
    "bottom",
  );
  assert.equal(
    composerDock({ top: 230, bottom: 250, height: 470 }, 140),
    "bottom",
  );
  assert.equal(
    composerDock({ top: 230, bottom: 250, height: 470 }, 170),
    "top",
  );
});

test("a composer opened after zoom sees only its document and can be unmounted independently", () => {
  const first = createSelectionAnchor(),
    second = createSelectionAnchor();
  const a = { top: 30, bottom: 42, height: 300 },
    b = { top: 220, bottom: 240, height: 300 };
  first.publish(a);
  second.publish(b);
  const seen: (SelectionAnchor | undefined)[] = [];
  const release = first.watch((value) => seen.push(value));
  second.publish();
  first.publish({ ...a });
  first.publish(b);
  first.publish();
  first.publish();
  release();
  first.publish(a);
  assert.deepEqual(seen, [a, b, undefined]);
});

test("propagation and browser defaults remain independent of the bound command", () => {
  const calls: string[] = [];
  const event = {
    preventDefault: () => calls.push("prevent"),
    stopPropagation: () => calls.push("stop"),
  } as unknown as SyntheticEvent;
  consumeEvent(event);
  cancelAndRun(() => calls.push("submit"))(event);
  stopAndRun(() => calls.push("select"))(event);
  assert.deepEqual(calls, [
    "prevent",
    "stop",
    "prevent",
    "submit",
    "stop",
    "select",
  ]);
});

test("dismissal distinguishes backdrop, nested controls, trigger, blur to window and drag exit", () => {
  let closed = 0;
  const close = () => {
    closed++;
  };
  const nested = {},
    outside = {},
    trigger = {} as Element;
  const panel = { contains: (value: unknown) => value === nested };
  const backdrop = (target: object) =>
    ({ currentTarget: panel, target }) as unknown as SyntheticEvent;
  onBackdrop(close)(backdrop(nested));
  onBackdrop(close, true)(backdrop(panel));
  onBackdrop(close)(backdrop(panel));
  assert.equal(closed, 1);
  const blur = (relatedTarget: unknown) =>
    ({ currentTarget: panel, relatedTarget }) as unknown as FocusEvent;
  const leave = whenFocusLeaves(close, { trigger: { current: trigger } });
  for (const to of [null, trigger, nested]) leave(blur(to));
  assert.equal(closed, 1);
  leave(blur(outside));
  whenFocusLeaves(close, { closeOnNull: true })(blur(null));
  assert.equal(closed, 3);
  const exit = whenDragLeaves(close);
  exit(blur(nested) as unknown as DragEvent);
  assert.equal(closed, 3);
  exit(blur(null) as unknown as DragEvent);
  assert.equal(closed, 4);
});

test("selection is copied before reset, including a failed import and selecting the same file twice", () => {
  const file = new File(["design"], "board.forma");
  const input = {
    files: [file],
    value: "board.forma",
    indeterminate: false,
    clicks: 0,
    click() {
      this.clicks++;
    },
  };
  const event = {
    currentTarget: input,
  } as unknown as ChangeEvent<HTMLInputElement>;
  const received: File[] = [];
  const receive = takeFile((entry) => received.push(entry));
  for (let i = 0; i < 2; i++) {
    input.value = file.name;
    openPicker({ current: event.currentTarget })();
    receive(event);
    assert.equal(input.value, "");
  }
  input.value = file.name;
  assert.throws(
    () =>
      takeFiles(() => {
        throw Error("rejected");
      })(event),
    /rejected/,
  );
  assert.equal(input.value, "");
  input.files = [];
  receive(event);
  assert.deepEqual(received, [file, file]);
  assert.equal(input.clicks, 2);
  mixedCheckbox(true)(event.currentTarget);
  assert.equal(input.indeterminate, true);
  mixedCheckbox(false)(event.currentTarget);
  assert.equal(input.indeterminate, false);
});
