import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement, StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createSignal } from "../src/application/signal";
import { listen, listenAll, observePointer } from "../src/editor/events";
import { usePointerSession } from "../src/editor/usePointerSession";
import { useSvgPreview } from "../src/editor/useSvgPreview";
import { useEditorPort } from "../src/editor/useEditorPort";
import { browserPorts } from "../src/infrastructure/browser-ports";

test("roots with identical callbacks keep independent capture registrations", () => {
  const host = new EventTarget();
  const target = host as Window;
  let count = 0;
  const options = { capture: true, passive: true };
  const act = () => {
    count++;
  };
  const first = listen(target, "keydown", act, options);
  const second = listen(target, "keydown", act, true);
  options.capture = false;
  host.dispatchEvent(new Event("keydown"));
  assert.equal(count, 2);
  first();
  first();
  host.dispatchEvent(new Event("keydown"));
  assert.equal(count, 3);
  second();
  assert.equal(getEventListeners(host, "keydown").length, 0);
});

test("partly installed listeners roll back even if mounting a later handler fails", () => {
  const host = new EventTarget();
  const target = host as Window;
  const reject = new EventTarget();
  reject.addEventListener = () => {
    throw Error("host rejected event");
  };
  assert.throws(
    () =>
      listenAll((on) => {
        on(target, "keydown", () => {});
        on(reject as Window, "keyup", () => {});
      }),
    /rejected/,
  );
  assert.equal(getEventListeners(host, "keydown").length, 0);
});

function pointer(type: string, pointerId: number) {
  return Object.assign(new Event(type), { pointerId });
}
function countPointerListeners(host: EventTarget) {
  return ["pointermove", "pointerup", "pointercancel", "blur"].map(
    (type) => getEventListeners(host, type).length,
  );
}
test("each window drag ignores a second pointer and detaches on up, cancellation, blur or an explicit stop", () => {
  for (const end of ["pointerup", "pointercancel", "blur", "dispose"]) {
    const host = new EventTarget();
    const steps: number[] = [];
    const stop = observePointer(host as Window, 11, (event) =>
      steps.push(event.pointerId),
    );
    host.dispatchEvent(pointer("pointermove", 12));
    host.dispatchEvent(pointer("pointerup", 12));
    host.dispatchEvent(pointer("pointermove", 11));
    assert.deepEqual(steps, [11]);
    assert.deepEqual(countPointerListeners(host), [1, 1, 1, 1]);
    if (end === "dispose") stop();
    else host.dispatchEvent(pointer(end, 11));
    assert.deepEqual(countPointerListeners(host), [0, 0, 0, 0]);
    host.dispatchEvent(pointer("pointermove", 11));
    assert.deepEqual(steps, [11]);
    stop();
  }
});

test("signal unsubscription during dispatch is immediate and new listeners wait until the next emission", () => {
  const signal = createSignal<number>();
  const calls: string[] = [];
  const first = signal.subscribe((value) => {
    calls.push("first" + value);
    second();
    signal.subscribe((next) => calls.push("late" + next));
  });
  const second = signal.subscribe((value) => calls.push("second" + value));
  signal.emit(1);
  first();
  first();
  signal.emit(2);
  assert.deepEqual(calls, ["first1", "late2"]);
});

test("a renderer without a provider cannot silently reach the real host", () => {
  function Consumer() {
    useEditorPort("files");
    return null;
  }
  assert.throws(
    () => renderToStaticMarkup(createElement(Consumer)),
    /Missing editor host for files/,
  );
});

test("Strict Mode, changing tabs and replacing documents release root-owned subscriptions and SVG handles", async (t) => {
  const document = new DOMParser().parseFromString("<html/>", "text/html");
  const create = document.createElement.bind(document);
  t.mock.method(document, "createElement", (tag: string) =>
    Object.assign(create(tag), { style: {} }),
  );
  const window = Object.assign(new EventTarget(), {
    document,
    HTMLIFrameElement: class {},
  });
  const makeHost = () => {
    const host = document.createElement("div");
    host.addEventListener = () => {};
    return host;
  };
  document.addEventListener = () => {};
  const globals = { document, window, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const { createRoot } = await import("./support/editor-client");
  const open = new Set<string>();
  function app(name: string) {
    let start!: ReturnType<typeof usePointerSession>;
    let lastUrl: string | null = null;
    let seq = 0;
    const assets = {
      ...browserPorts.assets,
      createSvgPreview(svg: string) {
        const url = name + "-" + svg + "-" + ++seq;
        open.add(url);
        return {
          url,
          release() {
            assert.equal(open.delete(url), true);
          },
        };
      },
    };
    const root = createRoot(makeHost(), undefined, { assets });
    function Probe({
      active,
      session,
      svg,
    }: {
      active: boolean;
      session: number;
      svg: string;
    }) {
      start = usePointerSession(active, session);
      lastUrl = useSvgPreview(svg);
      return null;
    }
    const event = {
      pointerId: 1,
      button: 0,
      currentTarget: { ownerDocument: { defaultView: window } },
    };
    return {
      drag: () =>
        start(event as unknown as Parameters<typeof start>[0], () => {}),
      render: (active: boolean, session: number, svg: string) =>
        act(async () =>
          root.render(
            createElement(
              StrictMode,
              null,
              createElement(Probe, { active, session, svg }),
            ),
          ),
        ),
      url: () => lastUrl,
      unmount: () => act(async () => root.unmount()),
    };
  }
  const a = app("first"),
    b = app("second");
  await a.render(true, 1, "draft");
  await b.render(true, 1, "draft");
  assert.deepEqual(open, new Set([a.url(), b.url()]));
  assert.match(a.url()!, /^first-draft/);
  const previousB = b.url();
  a.drag();
  b.drag();
  assert.deepEqual(countPointerListeners(window), [2, 2, 2, 2]);
  await a.render(false, 1, "saved");
  a.drag();
  assert.deepEqual(countPointerListeners(window), [1, 1, 1, 1]);
  assert.match(a.url()!, /^first-saved/);
  assert.equal(b.url(), previousB);
  await b.render(true, 2, "draft");
  assert.deepEqual(countPointerListeners(window), [0, 0, 0, 0]);
  assert.deepEqual(open, new Set([a.url(), b.url()]));
  b.drag();
  await b.unmount();
  assert.deepEqual(countPointerListeners(window), [0, 0, 0, 0]);
  assert.deepEqual(open, new Set([a.url()]));
  await a.unmount();
  assert.equal(open.size, 0);
});
