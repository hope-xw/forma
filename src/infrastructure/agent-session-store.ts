import type { PersistedAgentSession } from "../contracts/agent-session";
import { query, transactionDone } from "./indexed-db";

const perFileLimit = 20;
const sessions = new Map<string, PersistedAgentSession>();
let connection: Promise<IDBDatabase | null> | undefined;

async function openDatabase() {
  try {
    if (typeof indexedDB === "undefined") return null;
    const request = indexedDB.open("forma-agent-sessions-v1", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("sessions", {
        keyPath: "id",
      });
      store.createIndex("by_fileKey", "fileKey");
    };
    const db = await query(request);
    db.onclose = () => {
      connection = undefined;
    };
    db.onversionchange = () => {
      db.close();
      connection = undefined;
    };
    return db;
  } catch (error) {
    if (
      error instanceof DOMException &&
      ["SecurityError", "InvalidStateError"].includes(error.name)
    )
      return null;
    throw error;
  }
}

async function withStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>,
  fallback: () => T,
): Promise<T> {
  if (!("indexedDB" in globalThis)) return fallback();
  const db = await (connection ??= openDatabase().catch((error: unknown) => {
    connection = undefined;
    throw error;
  }));
  if (!db) return fallback();
  const tx = db.transaction("sessions", mode);
  const [result] = await Promise.all([
    work(tx.objectStore("sessions")),
    transactionDone(tx),
  ]);
  return result;
}

function newestFirst(a: PersistedAgentSession, b: PersistedAgentSession) {
  return (
    b.updatedAt.localeCompare(a.updatedAt) ||
    b.createdAt.localeCompare(a.createdAt)
  );
}

function fileSessions(fileKey: string) {
  return [...sessions.values()].filter((s) => s.fileKey === fileKey);
}

export function createEmptyAgentSession(input: {
  fileKey: string;
  documentId: string;
  revision: number;
  title?: string;
}): PersistedAgentSession {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    fileKey: input.fileKey,
    documentId: input.documentId,
    title: input.title?.trim() || "新对话",
    createdAt: now,
    updatedAt: now,
    lastRevision: input.revision,
    nodeLedger: [],
    turns: [],
  };
}

function storedFileSessions(store: IDBObjectStore, fileKey: string) {
  return query<PersistedAgentSession[]>(
    store.index("by_fileKey").getAll(fileKey),
  );
}

export async function listFileAgentSessions(
  fileKey: string,
): Promise<PersistedAgentSession[]> {
  const rows = await withStore(
    "readonly",
    (store) => storedFileSessions(store, fileKey),
    () => structuredClone(fileSessions(fileKey)),
  );
  return rows.sort(newestFirst).slice(0, perFileLimit);
}

export function getAgentSession(
  sessionId: string,
): Promise<PersistedAgentSession | null> {
  return withStore(
    "readonly",
    async (store) =>
      (await query<PersistedAgentSession | undefined>(store.get(sessionId))) ??
      null,
    () => structuredClone(sessions.get(sessionId) ?? null),
  );
}

export async function saveAgentSession(
  session: PersistedAgentSession,
): Promise<PersistedAgentSession> {
  const record = structuredClone({
    ...session,
    turns: session.turns
      .slice(-80)
      .map((turn) =>
        turn.thoughtText && turn.thoughtText.length > 4000
          ? { ...turn, thoughtText: turn.thoughtText.slice(0, 4000) }
          : turn,
      ),
  });
  function expiredSessions(rows: PersistedAgentSession[]) {
    const previous = rows.find((row) => row.id === record.id);
    if (previous) {
      const incomingIds = new Set(record.turns.map((turn) => turn.id));
      const missing = previous.turns.filter(
        (turn) => !incomingIds.has(turn.id),
      );
      if (missing.length) {
        record.turns = [...missing, ...record.turns]
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .slice(-80);
      }
      if (record.updatedAt <= previous.updatedAt) {
        const now = new Date().toISOString();
        record.updatedAt = now > previous.updatedAt ? now : previous.updatedAt;
      }
    }
    return [record, ...rows.filter((row) => row.id !== record.id)]
      .sort(newestFirst)
      .slice(perFileLimit);
  }
  return withStore(
    "readwrite",
    async (store) => {
      // Read, write and prune in one transaction, including across browser tabs.
      const expired = expiredSessions(
        await storedFileSessions(store, record.fileKey),
      );
      store.put(record);
      for (const row of expired) store.delete(row.id);
      return record;
    },
    () => {
      const expired = expiredSessions(fileSessions(record.fileKey));
      sessions.set(record.id, structuredClone(record));
      for (const row of expired) sessions.delete(row.id);
      return record;
    },
  );
}

export async function deleteAgentSession(sessionId: string): Promise<void> {
  await withStore(
    "readwrite",
    (store) => query(store.delete(sessionId)),
    () => {
      sessions.delete(sessionId);
    },
  );
}

export function clearInMemoryAgentSessionsForTest(): void {
  sessions.clear();
}
