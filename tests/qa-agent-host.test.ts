import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import test from "node:test";
import { startQaAgentHost } from "../scripts/qa-agent-host";

test("Agent browser checks use the requested UI without sharing profiles or skill writes", async (t) => {
  const requests: string[] = [];
  const app = createServer((req, res) => {
    requests.push(req.method + " " + req.url);
    if (req.url === "/admin") {
      res.writeHead(302, { location: "/api/agent/status" }).end();
      return;
    }
    if (req.url?.startsWith("/api/")) {
      res.end(JSON.stringify({ configured: true }));
      return;
    }
    res.end("selected frontend");
  });
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(() => {
    app.close();
    app.closeAllConnections();
  });
  const addr = app.address();
  assert.ok(addr && typeof addr !== "string");
  const source =
    "http://127.0.0.1:" + addr.port + "/editor/?editor=1#selection";
  const first = await startQaAgentHost(source);
  t.after(first.close);
  const second = await startQaAgentHost(source);
  t.after(second.close);
  const a = new URL(first.url),
    b = new URL(second.url);
  assert.equal(a.pathname + a.search + a.hash, "/editor/?editor=1#selection");
  assert.notEqual(a.origin, b.origin);
  assert.notEqual(first.root, second.root);
  assert.equal(await (await fetch(a)).text(), "selected frontend");
  for (const url of [a, b]) {
    const status = await fetch(url.origin + "/api/agent/status");
    assert.equal(status.status, 200);
    assert.equal((await status.json()).configured, false);
  }
  async function skills(url: URL) {
    const response = await fetch(url.origin + "/api/agent/skills");
    assert.equal(response.status, 200);
    return (await response.json()).skills as { id: string; enabled: boolean }[];
  }
  const skill = (await skills(a)).find((s) => s.enabled);
  assert.ok(skill);
  const result = await fetch(
    a.origin + "/api/agent/skills/" + encodeURIComponent(skill.id),
    {
      method: "PATCH",
      headers: { Origin: a.origin, "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    },
  );
  assert.equal(result.status, 200);
  assert.equal(
    (await skills(a)).find((s) => s.id === skill.id)?.enabled,
    false,
  );
  assert.equal((await skills(b)).find((s) => s.id === skill.id)?.enabled, true);
  const state = JSON.parse(
    await readFile(join(first.root, "config/agent-skills.json"), "utf8"),
  );
  assert.deepEqual(state.disabledIds, [skill.id]);
  assert.equal(
    (await fetch(a.origin + "/bad-target", { method: "POST" })).status,
    405,
  );
  assert.equal((await fetch(a.origin + "/admin")).status, 502);
  assert.deepEqual(requests, ["GET /editor/?editor=1", "GET /admin"]);
  await first.close();
  assert.equal(existsSync(first.root), false);
  assert.ok((await skills(b)).length);
  await second.close();
  assert.equal(existsSync(second.root), false);
});
test("Agent browser checks reject remote and credentialed frontends before starting a service", async () => {
  for (const source of [
    "http://example.invalid/",
    "file:///index.html",
    "http://name:pass@localhost:5173/",
  ]) {
    await assert.rejects(startQaAgentHost(source), /local HTTP/);
  }
});
