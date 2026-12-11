import assert from "node:assert/strict";
import test from "node:test";
import { HarnessBridgeHub } from "../server/agent-bridge";
test("page cancel requires the exact run token and respects sealed writes, caller cancellation and cleanup", () => {
  const hub = new HarnessBridgeHub(),
    a = hub.registerRun("a"),
    b = hub.registerRun("b");
  const parent = new AbortController();
  const one = a.dispatcher.openPageDraftAttempt!("detail", parent.signal),
    two = b.dispatcher.openPageDraftAttempt!("detail", parent.signal),
    three = a.dispatcher.openPageDraftAttempt!("payment", parent.signal);
  assert.equal(hub.cancelPageDraft(b.bridgeToken, "a", "detail").ok, false);
  assert.ok(!one.signal.aborted && !two.signal.aborted);
  assert.ok(hub.cancelPageDraft(a.bridgeToken, "a", "detail").ok);
  assert.throws(() => one.seal(), /主任务/);
  assert.ok(!two.signal.aborted && !three.signal.aborted);
  three.seal();
  assert.equal(hub.cancelPageDraft(a.bridgeToken, "a", "payment").ok, false);
  assert.ok(!three.signal.aborted);
  a.cleanup();
  assert.ok(!two.signal.aborted);
  b.cleanup();
  assert.ok(two.signal.aborted);
  assert.throws(() =>
    b.dispatcher.openPageDraftAttempt!("detail", parent.signal),
  );
  const reused = hub.registerRun("a");
  const four = reused.dispatcher.openPageDraftAttempt!("detail", parent.signal);
  assert.equal(hub.cancelPageDraft(a.bridgeToken, "a", "detail").ok, false);
  parent.abort();
  assert.ok(four.signal.aborted);
  four.close();
  reused.cleanup();
});
