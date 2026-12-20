import { createLibraryChecks } from "../src/application/library-checks";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { getEventListeners } from "node:events";
import { ZodError } from "zod";
import { maxNativeBytes } from "../src/application/design-files";
import { SessionEndedError, type Pair } from "../src/application/ports/bridge";
import {
  browserHost,
  readPendingDesktopFile,
} from "../src/infrastructure/browser-host";
import {
  importDesign,
  extractLibrary,
} from "../src/infrastructure/import-jobs";
import { externalSession } from "../src/infrastructure/external-session";
import {
  lastPublishAddress,
  publishLibrary,
} from "../src/infrastructure/publish-library";
import { mobileLibrary } from "../src/design-system/mobile";
import { browserRuntimeHost } from "../src/runtime/runtime-host";

function substitute(t: TestContext, name: string, value: unknown) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, name, prior);
    else Reflect.deleteProperty(globalThis, name);
  });
}

function workers(t: TestContext) {
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onmessageerror: (() => void) | null = null;
    onerror: ((event: { message: string }) => void) | null = null;
    posted: unknown[] = [];
    stops = 0;
    static reject = false;
    constructor() {
      instances.push(this);
    }
    postMessage(value: unknown) {
      if (FakeWorker.reject) throw Error("port closed");
      this.posted.push(value);
    }
    terminate() {
      this.stops++;
    }
  }
  const instances: FakeWorker[] = [];
  substitute(t, "Worker", FakeWorker);
  return { instances, FakeWorker };
}
test("cancelled import jobs ignore late events and never save another draft", (t) => {
  const { instances } = workers(t);
  const results: unknown[] = [];
  const file = new File(["input"], "sample.fig");
  const a = importDesign(
    file,
    (data) => results.push(data),
    () => assert.fail(),
  );
  const b = importDesign(
    file,
    (data) => results.push(data),
    () => assert.fail(),
  );
  const [first, second] = instances;
  const queued = first.onmessage!;
  const error = first.onerror!;
  queued({ data: { stage: "reading" } });
  a.cancel();
  a.cancel();
  a.save();
  queued({ data: { url: "stale" } });
  error({ message: "old error" });
  b.save();
  second.onmessage!({ data: { url: "saved" } });
  assert.equal(first.onmessage, null);
  assert.equal(first.onerror, null);
  assert.equal(first.onmessageerror, null);
  assert.equal(first.stops, 1);
  assert.deepEqual(first.posted, [file]);
  assert.deepEqual(second.posted, [file, "save"]);
  assert.equal(second.stops, 0);
  assert.deepEqual(results, [{ stage: "reading" }, { url: "saved" }]);
  b.cancel();
});

test("transfer, save, worker and decode failures release the worker exactly once", (t) => {
  const { instances, FakeWorker } = workers(t);
  const file = new File(["input"], "sample.sketch");
  const errors: string[] = [];
  FakeWorker.reject = true;
  assert.throws(
    () =>
      importDesign(
        file,
        () => assert.fail(),
        () => assert.fail(),
      ),
    /port closed/,
  );
  FakeWorker.reject = false;
  const job = importDesign(
    file,
    () => assert.fail(),
    () => errors.push("save"),
  );
  FakeWorker.reject = true;
  job.save();
  job.save();
  job.cancel();
  FakeWorker.reject = false;
  extractLibrary(
    file,
    () => assert.fail(),
    (message) => errors.push(message),
  );
  instances[2].onerror!({ message: "read" });
  extractLibrary(
    file,
    () => assert.fail(),
    (message) => errors.push(message),
  );
  instances[3].onmessageerror!();
  assert.deepEqual(errors, ["save", "read", "读取器返回的内容无法解析。"]);
  assert.deepEqual(
    instances.map((item) => item.stops),
    [1, 1, 1, 1],
  );
});

test("desktop file handles preserve FIFO names and bytes, rejecting invalid chunk sizes", async (t) => {
  const queue = [
    { name: "a.forma", size: 4, nativePath: "/tmp/a.forma" },
    { name: "b.fig", size: 1 },
  ];
  const chunks = ["ab", "cd", "e"];
  const bridge = {
    consumePendingFile: async () => queue.shift() ?? null,
    readPendingChunk: async () =>
      new TextEncoder().encode(chunks.shift() ?? ""),
  };
  substitute(t, "window", { formaDesktop: bridge });
  const desktop = browserHost.desktop()!;
  const first = await desktop.nextFile();
  assert.equal(first?.nativePath, "/tmp/a.forma");
  const a = await first!.read();
  assert.equal(a.name, "a.forma");
  assert.equal(await a.text(), "abcd");
  const b = await (await desktop.nextFile())!.read();
  assert.equal(b.name, "b.fig");
  assert.equal(await b.text(), "e");
  assert.equal(await desktop.nextFile(), null);
  const read = (size: number) =>
    readPendingDesktopFile(bridge, { name: "sample.fig", size });
  assert.equal((await read(0)).size, 0);
  await assert.rejects(read(1), /长度/);
  chunks.push("too large");
  for (const size of [-1, NaN, Infinity, 1.1])
    await assert.rejects(read(size), /长度/);
  await assert.rejects(read(maxNativeBytes + 1), /512 MiB/);
  assert.equal(chunks.length, 1);
  await assert.rejects(read(1), /长度/);
});

const pair: Pair = {
  editor: "local-editor",
  key: "in-memory",
  initialCanvas: "board",
  approvalMode: "review",
};
const changes = {
  selection: null,
  tabs: [],
  activeTabId: null,
  approvalMode: "review",
  writeEnabled: true,
} as const;
function requests(t: TestContext) {
  const queue: Response[] = [];
  const calls: { url: string; opts: RequestInit }[] = [];
  substitute(t, "fetch", async (url: string, opts: RequestInit) => {
    calls.push({ url, opts });
    const next = queue.shift();
    assert.ok(next, "unexpected network operation " + url);
    return next;
  });
  return { queue, calls };
}
test("external bridge uses scoped credentials, preserving the abort signal for the legacy fallback", async (t) => {
  const { queue, calls } = requests(t);
  queue.push(
    Response.json({ error: "会话操作无效" }, { status: 400 }),
    Response.json({ proposal: null }),
  );
  const { signal } = new AbortController();
  const result = await externalSession.sync(
    pair,
    { ...changes, tabs: [] },
    false,
    signal,
  );
  assert.deepEqual(result, { legacy: true, data: { proposal: null } });
  assert.deepEqual(
    calls.map((call) => call.url),
    ["/api/agent/sessions/sync", "/api/agent/sessions/proposal"],
  );
  for (const call of calls) {
    const headers = new Headers(call.opts.headers);
    assert.equal(headers.get("Authorization"), "Bearer " + pair.key);
    assert.equal(headers.get("X-Forma-Editor"), pair.editor);
    assert.equal(call.opts.signal, signal);
  }
  queue.push(Response.json({ error: "会话已结束" }, { status: 401 }));
  await assert.rejects(
    externalSession.sync(pair, { ...changes, tabs: [] }, true, signal),
    SessionEndedError,
  );
  queue.push(Response.json({ proposal: { id: "" } }));
  await assert.rejects(
    externalSession.sync(pair, { ...changes, tabs: [] }, false, signal),
    ZodError,
  );
  queue.push(Response.json({ error: "参数无效" }, { status: 400 }));
  await assert.rejects(
    externalSession.sync(pair, { ...changes, tabs: [] }, false, signal),
    /参数无效/,
  );
  assert.equal(calls.length, 5);
});
test("a cancelled sync never reopens the legacy channel", async (t) => {
  const { queue, calls } = requests(t);
  const controller = new AbortController();
  queue.push(Response.json({ error: "会话操作无效" }, { status: 400 }));
  const promise = externalSession.sync(
    pair,
    { ...changes, tabs: [] },
    false,
    controller.signal,
  );
  controller.abort();
  await assert.rejects(promise);
  assert.equal(calls.length, 1);
});

test("publishing a library uses a conditional write and never stores a rejected credential URL", async (t) => {
  const { queue, calls } = requests(t);
  const storage = new Map<string, string>();
  substitute(t, "location", {
    hostname: "localhost",
    origin: "http://localhost",
  });
  substitute(t, "localStorage", {
    setItem: (key: string, value: string) => storage.set(key, value),
    getItem: (key: string) => storage.get(key),
  });
  const library = { ...mobileLibrary, revision: 2 };
  const base = "https://example.invalid/teams/blue";
  await assert.rejects(
    publishLibrary(library, "https://alice:example@example.invalid", ""),
    /HTTP/,
  );
  await assert.rejects(
    publishLibrary(library, "http://example.invalid", "test"),
    /HTTPS/,
  );
  assert.equal(lastPublishAddress(), "");
  assert.equal(calls.length, 0);
  queue.push(
    Response.json({ ...library, revision: 1 }, { headers: { ETag: '"v1"' } }),
    new Response(null, { status: 204 }),
  );
  assert.deepEqual(await publishLibrary(library, base, "test"), {
    url: base + "/libraries/" + encodeURIComponent(library.id),
    unchanged: false,
  });
  assert.equal(lastPublishAddress(), base);
  assert.equal(calls[0].opts.method, "GET");
  assert.equal(new Headers(calls[0].opts.headers).get("Authorization"), null);
  const put = calls[1].opts;
  assert.equal(put.method, "PUT");
  assert.equal(new Headers(put.headers).get("If-Match"), '"v1"');
  assert.equal(new Headers(put.headers).get("Authorization"), "Bearer test");
  assert.equal(put.redirect, "error");
  assert.equal(put.credentials, "omit");
  queue.push(Response.json(library));
  assert.equal((await publishLibrary(library, base, "")).unchanged, true);
  queue.push(Response.json({ ...library, revision: 3 }));
  await assert.rejects(publishLibrary(library, base, ""), /更高修订/);
  queue.push(Response.json({ ...library, revision: 1 }));
  await assert.rejects(publishLibrary(library, base, ""), /ETag/);
  assert.equal(calls.length, 5);
});

test("unmounted runtime ignores pending font readiness and route changes", async (t) => {
  let resolve!: () => void;
  const ready = new Promise<void>((done) => {
    resolve = done;
  });
  const fonts = Object.assign(new EventTarget(), { ready });
  const win = new EventTarget();
  substitute(t, "document", { fonts });
  substitute(t, "window", win);
  let changes = 0;
  const notify = () => changes++;
  const stopFonts = browserRuntimeHost.watchFonts(notify);
  const stopRoute = browserRuntimeHost.subscribeRoute(notify);
  fonts.dispatchEvent(new Event("loadingdone"));
  win.dispatchEvent(new Event("hashchange"));
  assert.equal(changes, 2);
  stopFonts();
  stopRoute();
  resolve();
  await ready;
  fonts.dispatchEvent(new Event("loadingdone"));
  win.dispatchEvent(new Event("hashchange"));
  assert.equal(changes, 2);
  assert.equal(getEventListeners(fonts, "loadingdone").length, 0);
  assert.equal(getEventListeners(win, "hashchange").length, 0);
});

test("checking twice, removing a subscription or changing documents rejects late library results", async () => {
  const link = {
    id: mobileLibrary.id,
    name: mobileLibrary.name,
    url: "https://example.invalid/library",
  };
  const pending: Array<{
    signal: AbortSignal;
    resolve: (result: typeof mobileLibrary) => void;
    reject: (reason: Error) => void;
  }> = [];
  const seen: Array<string | number> = [];
  const checks = createLibraryChecks(
    (_, signal) =>
      new Promise((resolve, reject) =>
        pending.push({ signal, resolve, reject }),
      ),
    (id, result) => {
      assert.equal(id, link.id);
      seen.push(result.library?.revision ?? result.message);
    },
  );
  const first = checks.check(link);
  const second = checks.check(link);
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(pending[1].signal.aborted, false);
  pending[1].resolve({ ...mobileLibrary, revision: 3 });
  await second;
  pending[0].resolve({ ...mobileLibrary, revision: 2 });
  await first;
  assert.deepEqual(seen, ["检查中…", "检查中…", 3]);

  const removed = checks.check(link);
  checks.cancel(link.id);
  assert.equal(pending[2].signal.aborted, true);
  pending[2].reject(new Error("late failure"));
  await removed;
  assert.deepEqual(seen.slice(3), ["检查中…"]);
  const wrong = checks.check(link);
  pending[3].resolve({ ...mobileLibrary, id: "another-library" });
  await wrong;
  assert.equal(seen.at(-1), "检查失败 · 此地址已改为另一组件库");
  const closed = checks.check(link);
  checks.dispose();
  checks.dispose();
  assert.equal(pending[4].signal.aborted, true);
  assert.equal(checks.signal.aborted, true);
  pending[4].resolve({ ...mobileLibrary, revision: 5 });
  await closed;
  await checks.check(link);
  assert.equal(pending.length, 5);
  assert.deepEqual(seen.slice(6), ["检查中…"]);
});
