import assert from "node:assert/strict";
import test from "node:test";
import { query, transactionDone } from "../src/infrastructure/indexed-db";
import * as storageParts from "../src/infrastructure/storage-parts";

test("storage-parts still exports the shared IndexedDB helpers", () => {
  assert.equal(storageParts.query, query);
  assert.equal(storageParts.transactionDone, transactionDone);
});

test("a request settles before its transaction commits", async () => {
  const row = { id: "a" };
  const request = { result: row } as IDBRequest<typeof row>;
  const tx = {} as IDBTransaction;
  let committed = false;
  const done = transactionDone(tx).then(() => {
    committed = true;
  });
  const result = query(request);
  request.onsuccess!(new Event("success"));
  assert.equal(await result, row);
  assert.equal(committed, false);
  tx.oncomplete!(new Event("complete"));
  await done;
  assert.equal(committed, true);
});

test("requests and aborted transactions preserve their native errors", async () => {
  const error = new DOMException("full", "QuotaExceededError");
  const request = { error } as IDBRequest<undefined>;
  const result = query(request);
  request.onerror!(new Event("error"));
  await assert.rejects(result, (reason) => reason === error);

  const tx = { error } as IDBTransaction;
  const done = transactionDone(tx, "项目记忆事务已取消");
  tx.onabort!(new Event("abort"));
  await assert.rejects(done, (reason) => reason === error);
});

test("manual aborts retain the caller's message or the storage default", async () => {
  for (const message of [
    undefined,
    "项目记忆锁事务已取消",
    "项目记忆事务已取消",
  ]) {
    const tx = { error: null } as IDBTransaction;
    const done = transactionDone(tx, message);
    tx.onabort!(new Event("abort"));
    await assert.rejects(done, { message: message ?? "写入中断" });
  }
});
