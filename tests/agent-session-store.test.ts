import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import {
  clearInMemoryAgentSessionsForTest,
  createEmptyAgentSession,
  deleteAgentSession,
  getAgentSession,
  listFileAgentSessions,
  saveAgentSession,
} from "../src/infrastructure/agent-session-store";

beforeEach(clearInMemoryAgentSessionsForTest);

function session(fileKey = "file-a", title?: string) {
  return createEmptyAgentSession({
    fileKey,
    documentId: "design",
    revision: 12,
    title,
  });
}

test("session CRUD keeps file histories isolated and round trips the conversation", async () => {
  const a = session("file-a", "首页改稿"),
    b = session("file-b");
  assert.notEqual(a.id, b.id);
  assert.equal(a.lastRevision, 12);
  assert.equal(a.title, "首页改稿");
  assert.ok(b.title);
  assert.deepEqual(a.turns, []);
  assert.deepEqual(a.nodeLedger, []);
  assert.equal(await getAgentSession(a.id), null);
  await Promise.all([saveAgentSession(a), saveAgentSession(b)]);
  const saved = await saveAgentSession({
    ...a,
    lastRevision: 14,
    sessionSummary: "已添加页首",
    turns: [
      { id: "turn", role: "assistant", text: "完成", createdAt: a.createdAt },
    ],
  });
  assert.deepEqual(await listFileAgentSessions("file-a"), [saved]);
  assert.deepEqual(await listFileAgentSessions("file-b"), [b]);
  assert.deepEqual(await getAgentSession(a.id), saved);
  saved.turns[0].text = "未保存";
  const read = (await getAgentSession(a.id))!;
  assert.equal(read.turns[0].text, "完成");
  read.turns.length = 0;
  assert.equal((await listFileAgentSessions("file-a"))[0].turns.length, 1);
  await deleteAgentSession(a.id);
  await deleteAgentSession(a.id);
  assert.equal(await getAgentSession(a.id), null);
  assert.deepEqual(await listFileAgentSessions("file-a"), []);
  assert.deepEqual(await getAgentSession(b.id), b);
});

test("concurrent out-of-order saves keep the twenty most recently updated sessions per file", async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({
    ...session(),
    updatedAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
  }));
  const other = await saveAgentSession(session("file-b"));
  await Promise.all([...rows].reverse().map((row) => saveAgentSession(row)));
  assert.deepEqual(
    (await listFileAgentSessions("file-a")).map((s) => s.id),
    rows
      .slice(5)
      .reverse()
      .map((s) => s.id),
  );
  for (const row of rows.slice(0, 5))
    assert.equal(await getAgentSession(row.id), null);
  assert.deepEqual(await listFileAgentSessions("file-b"), [other]);
  const updated = await saveAgentSession({
    ...rows[5],
    updatedAt: "2026-02-01T00:00:00.000Z",
  });
  assert.deepEqual((await listFileAgentSessions("file-a"))[0], updated);
});

test("saving keeps the latest 80 turns and caps thought text without mutating the supplied session", async () => {
  const input = session();
  const thoughtText = "思".repeat(4500);
  input.turns = Array.from({ length: 85 }, (_, i) => ({
    id: String(i),
    role: "assistant",
    text: "正文" + i,
    createdAt: input.createdAt,
    ...(i % 2 === 0 && { thoughtText }),
  }));
  const saved = await saveAgentSession(input);
  assert.deepEqual(
    saved.turns.map((t) => t.id),
    input.turns.slice(5).map((t) => t.id),
  );
  assert.equal(saved.turns[0].thoughtText, undefined);
  assert.equal(saved.turns.at(-1)?.thoughtText, thoughtText.slice(0, 4000));
  assert.equal(input.turns.at(-1)?.thoughtText, thoughtText);
  assert.equal(input.turns.length, 85);
  assert.deepEqual(await getAgentSession(input.id), saved);
  clearInMemoryAgentSessionsForTest();
  assert.equal(await getAgentSession(input.id), null);
});
