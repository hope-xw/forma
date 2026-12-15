import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertAgentWrite } from "../src/agent/edit-scope";
import type { PersistedAgentSession } from "../src/agent/harness/types";
import {
  captureManualEditBaseline,
  manualEditBaseline,
  protectManualEdits,
} from "../src/application/agent-turn-history";
import { transact } from "../src/domain/commands";
import {
  createNode,
  parseDocument,
  type DesignDocument,
} from "../src/domain/document";
import { openPage } from "../src/domain/pages";
import { createEmptyAgentSession } from "../src/infrastructure/agent-session-store";

const identity = {
  expectedDocumentEpoch: 1,
  expectedLifetimeToken: "same-file",
};
const original = parseDocument({
  schemaVersion: 1,
  id: "D",
  name: "RV-06",
  revision: 1,
  tokens: {},
  activePage: "A",
  pages: [
    { id: "A", name: "A" },
    {
      id: "B",
      name: "B",
      nodes: [{ ...createNode("text"), id: "b", text: "B" }],
    },
  ],
  nodes: [
    { ...createNode("frame"), id: "a", name: "画板" },
    { ...createNode("text", "a"), id: "at", name: "标题", text: "自动生成" },
  ],
});

function edit(doc: DesignDocument, id: string, text: string) {
  return transact(doc, {
    baseRevision: doc.revision,
    operations: [{ type: "update", id, patch: { text } }],
  });
}

function guards(session: PersistedAgentSession, doc: DesignDocument) {
  const { priorDigest, carried } = manualEditBaseline(session, doc, identity);
  return protectManualEdits(priorDigest, doc, carried);
}

// Use the same checkpoint code as useAgentSession, without writing IndexedDB.
function finishTurn(
  session: PersistedAgentSession,
  doc: DesignDocument,
  protectedEdits: ReturnType<typeof guards>,
): PersistedAgentSession {
  return {
    ...session,
    lastRevision: doc.revision,
    ...captureManualEditBaseline(session, doc, identity, protectedEdits),
  };
}

function probe(
  scenario: string,
  session: PersistedAgentSession,
  doc: DesignDocument,
  selection: "a" | "at",
) {
  const protectedEdits = guards(session, doc);
  const proposal = edit(doc, "at", "新提案");
  assert.equal(doc.activePage, "A");
  assert.equal(doc.nodes.find((n) => n.id === "at")?.text, "手动改字");
  assert.equal(proposal.nodes.find((n) => n.id === "at")?.text, "新提案");
  let rejection: string | null = null;
  try {
    assertAgentWrite(
      { selection, selectionCount: 1, protectedEdits },
      doc,
      proposal,
    );
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !error.message.startsWith("已保留手动修改")
    )
      throw error;
    rejection = error.message;
  }
  const expected = selection === "a" ? "block" : "allow";
  const actual = rejection ? "block" : "allow";
  return {
    scenario,
    lastDigestPageId: session.lastDigestPageId,
    selection,
    protectedEdits,
    expected,
    actual,
    rejection,
    pass: actual === expected,
  };
}

const sessionA = finishTurn(
  createEmptyAgentSession({
    fileKey: "draft",
    documentId: original.id,
    revision: original.revision,
  }),
  original,
  [],
);
const manual = edit(original, "at", "手动改字");
const pageB = openPage(manual, "B");
const guardsB = guards(sessionA, pageB);
const revisedB = edit(pageB, "b", "B 页新提案");
assertAgentWrite(
  { selection: "b", selectionCount: 1, protectedEdits: guardsB },
  pageB,
  revisedB,
);
const sessionB = finishTurn(sessionA, revisedB, guardsB);
const cases = [
  probe("samePage", sessionA, manual, "a"),
  probe("switchOnly", sessionA, openPage(pageB, "A"), "a"),
  probe("turnOnB", sessionB, openPage(revisedB, "A"), "a"),
  probe("directTarget", sessionA, manual, "at"),
];
const pass = cases.every((c) => c.pass);
const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
console.log(
  JSON.stringify(
    {
      id: "RV-06",
      version,
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      scope: "pure-functions, simulated session digest, no UI or model",
      pass,
      cases,
    },
    null,
    2,
  ),
);
if (!pass && !process.argv.includes("--record")) process.exitCode = 1;
