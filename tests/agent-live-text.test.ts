import { test } from "node:test";
import assert from "node:assert/strict";
import {
  excerpt,
  LiveTextSource,
  MAX_CATCHUP_MS,
  replyPhase,
  REPLY_PAUSE_MS,
  RevealCursor,
} from "../src/editor/agent/live-text";
import { SectionPreviewStore } from "../src/editor/agent/section-preview-store";
import { createStarter } from "../src/domain/seed";

test("activity follows real deltas across a pause, surface switch, resumption and rewind", (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const reply = new LiveTextSource();
  const thought = new LiveTextSource();
  const state = () => replyPhase(reply, thought);
  assert.equal(state().phase, "waiting");
  thought.publish("布局");
  assert.equal(state().phase, "thinking");
  now = REPLY_PAUSE_MS;
  assert.equal(state().phase, "waiting");
  reply.publish("标题");
  assert.equal(state().phase, "streaming");
  now += REPLY_PAUSE_MS - 1;
  reply.publish("标题");
  assert.deepEqual(state(), { phase: "streaming", remaining: 1 });
  now++;
  assert.deepEqual(state(), { phase: "paused", remaining: 0 });
  now += 20_000;
  assert.equal(replyPhase(reply).phase, "paused");
  assert.equal(reply.text, "标题");
  reply.publish("标题和正文");
  assert.equal(state().phase, "streaming");
  now++;
  thought.publish("布局细节");
  assert.equal(state().phase, "thinking");
  now++;
  reply.publish("标题和正文。");
  assert.equal(state().phase, "streaming");
  now += REPLY_PAUSE_MS;
  reply.publish("标题", true);
  assert.equal(state().phase, "paused");
  reply.publish("", true);
  assert.equal(state().phase, "waiting");
});

test("a single real delta paints the first full grapheme immediately then progresses at frame rate", () => {
  const text = "山茶🍃 👨‍👩‍👧‍👦 茶事 e\u0301 𠮷 🇨🇳 🧑🏽‍🎨";
  const offsets = new Set(
    Array.from(
      new Intl.Segmenter().segment(text),
      (part) => part.index + part.segment.length,
    ),
  );
  const cursor = new RevealCursor();
  assert.equal(cursor.next(text, 0), true);
  assert.equal(cursor.offset, 1);
  for (let ms = 16; ms < MAX_CATCHUP_MS; ms += 16) {
    const previous = cursor.offset;
    const pending = cursor.next(text, ms);
    assert.ok(offsets.has(cursor.offset));
    assert.ok(cursor.offset > previous);
    assert.equal(pending, cursor.offset < text.length);
    if (!pending) break;
  }
  assert.equal(cursor.next(text, MAX_CATCHUP_MS), false);
  assert.equal(cursor.offset, text.length);
});

test("trailing surrogates and unfinished ZWJ sequences are held until they form a cluster", () => {
  const cursor = new RevealCursor();
  for (const partial of ["甲\ud83d", "甲👨‍", "甲👨‍\ud83d"]) {
    assert.equal(cursor.next(partial, 0, true), false);
    assert.equal(cursor.offset, 1);
  }
  const full = "甲👨‍👩‍👧‍👦乙";
  cursor.next(full, 16);
  assert.equal(full.slice(0, cursor.offset), "甲👨‍👩‍👧‍👦");
  assert.equal(excerpt(full, full.length, 3), "👨‍👩‍👧‍👦乙");
});

test("continuous deltas cannot keep resetting catch-up, the terminal payload never waits", () => {
  const cursor = new RevealCursor();
  let text = "消息".repeat(48);
  for (let ms = 0; ms < MAX_CATCHUP_MS; ms += 8) {
    text += "下一条".repeat(50);
    cursor.next(text, ms);
    assert.ok(cursor.offset > 0 && cursor.offset <= text.length);
  }
  assert.equal(cursor.next(text, MAX_CATCHUP_MS), false);
  assert.equal(cursor.offset, text.length);
  const long = text.repeat(10);
  assert.equal(cursor.next(long, MAX_CATCHUP_MS + 1, true), false);
  assert.equal(cursor.offset, long.length);
  assert.equal(cursor.next("已回退", MAX_CATCHUP_MS + 2, true), false);
  assert.equal(cursor.offset, 3);
});

test("reply rewinds are immediate and unsubscribing isolates a switched turn", () => {
  const source = new LiveTextSource();
  const received: string[] = [];
  const stop = source.subscribe((rewind) =>
    received.push(String(rewind) + ":" + source.text),
  );
  source.publish("第一步");
  source.publish("第一步\n\n待撤回");
  source.publish("第一步", true);
  stop();
  source.publish("旧会话");
  assert.deepEqual(received, [
    "false:第一步",
    "false:第一步\n\n待撤回",
    "true:第一步",
  ]);
});

test("the terminal handoff only advances unread text from the matching assistant step", () => {
  const source = new LiveTextSource();
  const completed = "我先看一下。\n\n";
  const answer = "更新完成。可以预览页面了。";
  source.publish(completed + answer);
  source.revealed = completed.length + 5;
  assert.equal(source.unpainted(answer), answer.length - 5);
  assert.equal(source.unpainted(source.text), answer.length - 5);
  assert.equal(source.unpainted(source.text + "🍃"), answer.length - 5 + 2);
  assert.equal(source.unpainted("修订后的说明"), 0);
  source.publish(completed.trimEnd(), true);
  assert.equal(source.revealed, source.text.length);
  assert.equal(source.unpainted(source.text), 0);
  assert.equal(new LiveTextSource().unpainted(answer), answer.length);
});

test("native arrivals are consumed only on the right revision, once, and never replay a preview or abort", () => {
  const store = new SectionPreviewStore();
  const signal = new AbortController();
  const turn = store.open(signal.signal);
  const file = createStarter(),
    next = { ...file, revision: file.revision + 1 };
  turn.committed(next, ["native"]);
  assert.equal(store.takeCommitted(file), undefined);
  assert.deepEqual([...store.takeCommitted(next)!.ids], ["native"]);
  assert.equal(store.takeCommitted(next), undefined);
  turn.update({
    type: "section_preview",
    id: "p",
    artboardId: "board",
    html: "开头",
  });
  turn.committed(next, ["has-preview"], "board");
  assert.equal(store.takeCommitted(next), undefined);
  turn.committed(next, ["cancel"]);
  signal.abort();
  assert.equal(store.takeCommitted(next), undefined);
  turn.committed(next, ["late"]);
  assert.equal(store.takeCommitted(next), undefined);
});
