// Run from a checkout. Set FORMA_PREVIOUS_TREE to a clean older checkout
// (e.g. the extracted src/ of a release) to exercise backwards compatibility.
// Browser traffic, including all JS chunks, is served by the local route.
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { launchQaBrowser } from "./qa-browser.mjs";

const previous = path.resolve(process.env.FORMA_PREVIOUS_TREE || ".");
const files = new Map();
const origin = "https://forma-idb.invalid/";
async function prepare(label, dir) {
  const outdir = path.resolve(label);
  const result = await build({
    stdin: {
      loader: "ts",
      resolveDir: dir,
      contents: `
      import {createStarter} from "./src/domain/seed";
      const load={
        files:()=>import("./src/infrastructure/storage"),
        memory:()=>import("./src/infrastructure/project-memory-store"),
        catalog:()=>import("./src/infrastructure/library-catalog-store"),
      };
      Object.assign(globalThis,{loadStore:async key=>{globalThis[key]=await load[key]()},createStarter});
    `,
    },
    format: "esm",
    platform: "browser",
    external: ["path", "fs"],
    target: "es2022",
    bundle: true,
    splitting: true,
    outdir,
    write: false,
    nodePaths: [path.resolve("node_modules")],
    define: {
      "process.env.NODE_ENV": '"production"',
      "import.meta.env.DEV": "false",
    },
  });
  for (const f of result.outputFiles)
    files.set(
      "/" + label + "/" + path.relative(outdir, f.path),
      Buffer.from(f.contents),
    );
  return JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"))
    .version;
}
const from = await prepare("previous", previous);
const to = await prepare("current", process.cwd());
const orders = [
  ["files", "memory", "catalog"],
  ["files", "catalog", "memory"],
  ["memory", "files", "catalog"],
  ["memory", "catalog", "files"],
  ["catalog", "files", "memory"],
  ["catalog", "memory", "files"],
];
for (const engine of ["chromium", "webkit", "firefox"]) {
  const browser = await launchQaBrowser(engine);
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const errors = [];
    context.setDefaultTimeout(12000);
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin + "/" !== origin) return route.abort();
      if (url.pathname === "/")
        return route.fulfill({
          contentType: "text/html",
          body: "<title>Forma IDB test</title>",
        });
      const contents = files.get(url.pathname);
      if (!contents) return route.abort();
      return route.fulfill({ contentType: "text/javascript", body: contents });
    });
    const deadline = async (name, task) => {
      let timer;
      try {
        return await Promise.race([
          task,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(Error(engine + " timed out in " + name)),
              20000,
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    };
    const open = async (label, order, firstRead) => {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(origin);
      await page.evaluate(() => {
        const open = IDBFactory.prototype.open;
        window.dbOpens = [];
        IDBFactory.prototype.open = function (...args) {
          dbOpens.push(args[0]);
          return open.apply(this, args);
        };
      });
      await deadline(
        "entry " + label,
        page.addScriptTag({
          type: "module",
          url: origin + label + "/stdin.js",
        }),
      );
      await page.waitForFunction(() => typeof window.loadStore === "function");
      for (const name of order) {
        await deadline(
          "import " + name,
          page.evaluate((name) => loadStore(name), name),
        );
        if (name === order[0] && firstRead) {
          assert.deepEqual(
            await page.evaluate(() => dbOpens),
            [],
            "imports must not open databases",
          );
          const result = await deadline(
            "first read " + name,
            page.evaluate(
              async ({ name, key, project, id }) => {
                if (name === "memory")
                  return (
                    (
                      await memory.getFileProjectSpace(key, {
                        requireDurable: true,
                      })
                    )?.id === project
                  );
                if (name === "catalog")
                  return (
                    (await catalog.readWorkspaceScopeFence(key, project, id, 1))
                      .fileKey === key
                  );
                return (await files.readLocalDocument(key))?.id === id;
              },
              { name, ...firstRead },
            ),
          );
          assert.equal(result, true, "read using only " + name);
        }
      }
      return page;
    };
    const writer = await open("previous", orders[0]);
    const seed = await deadline(
      "seed",
      writer.evaluate(async () => {
        const input = createStarter();
        input.name = "雾岭 · 旧稿";
        const { key } = await files.createLocalFileWithKey(input);
        window.record = new files.BrowserDocumentRepository(key);
        const doc = (window.snapshot = await record.load());
        const token = record.getLifetimeToken();
        const project = await memory.createProjectSpace(
          { name: "跨版本存储" },
          { requireDurable: true },
        );
        await memory.assignFileToProject(key, project.id, {
          expectedLifetimeToken: token,
          requireDurable: true,
        });
        const now = new Date().toISOString();
        const receipt = await memory.saveDesignEpisodeWithReceipt({
          id: "stored-episode",
          title: "旧稿档案",
          sourceFileKey: key,
          sourceFileName: doc.name,
          sourceDocId: doc.id,
          sourceLifetimeToken: token,
          sourceDocumentEpoch: record.getDocumentEpoch(),
          scopeProjectId: "proj:" + project.id,
          userId: "local-default",
          createdAt: now,
          updatedAt: now,
          mode: "generate",
          prompt: "test",
          summary: "",
          screens: [],
          componentsUsed: [],
          customModules: [],
          decisions: [],
          tags: [],
        });
        const library = {
          id: "arch-library",
          name: "跨版本组件",
          description: "",
          format: "forma/library",
          version: 1,
          revision: 1,
          source: { name: "local fixture", license: "test" },
          components: [
            {
              id: "box",
              name: "Box",
              category: "test",
              description: "",
              variants: [
                {
                  id: "default",
                  name: "Default",
                  properties: {},
                  nodes: [{ ...doc.nodes[0], templateKey: "root" }],
                },
              ],
            },
          ],
        };
        const fence = await catalog.readWorkspaceScopeFence(
          key,
          project.id,
          doc.id,
          record.getDocumentEpoch(),
        );
        const saved = await catalog.saveWorkspaceLibraryIfUnchanged(
          library,
          "json",
          null,
          { expectedFence: fence, commitId: crypto.randomUUID() },
        );
        return {
          key,
          id: doc.id,
          project: project.id,
          token,
          library: saved.id,
          durable: receipt.durable,
          fence,
        };
      }),
    );
    assert.ok(seed.durable && seed.token && seed.library);
    let modern;
    for (const order of orders) {
      const tab = await open("current", order, seed);
      const data = await deadline(
        "read back",
        tab.evaluate(async ({ key, project, library }) => {
          const catalogRecord =
            await catalog.getWorkspaceLibraryRecord(library);
          const list = await memory.listScopeEpisodes("proj:" + project, {
            requireDurable: true,
          });
          const record = (window.record = new files.BrowserDocumentRepository(
            key,
          ));
          const doc = (window.snapshot = await record.load());
          return [
            doc.name,
            record.getLifetimeToken(),
            list[0]?.title,
            catalogRecord?.revision,
            (await memory.getFileProjectSpace(key))?.id,
          ];
        }, seed),
      );
      assert.deepEqual(data, [
        "雾岭 · 旧稿",
        seed.token,
        "旧稿档案",
        1,
        seed.project,
      ]);
      if (!modern) modern = tab;
      else await tab.close();
    }
    const written = await deadline(
      "edit",
      modern.evaluate(async () => {
        const next = structuredClone(snapshot);
        next.name = "雾岭 · 新版编辑";
        next.nodes[0].style.radius = 31;
        next.revision++;
        await record.save(next);
        const before = await record.recovery();
        return [before?.name, record.getLifetimeToken()];
      }),
    );
    assert.deepEqual(written, ["雾岭 · 旧稿", seed.token]);
    const sendStale = () =>
      writer.evaluate(async () => {
        try {
          await record.save({ ...snapshot, name: "旧窗口尝试覆盖" });
          return "";
        } catch (error) {
          return error.message;
        }
      });
    const stale = await deadline("stale save", sendStale());
    assert.match(stale, /另一个标签页|删除|替换|已变更/);
    const readOld = await deadline(
      "older reader",
      writer.evaluate(async ({ key }) => {
        const doc = await files.readLocalDocument(key);
        return [doc.name, doc.nodes[0].style.radius];
      }, seed),
    );
    assert.deepEqual(readOld, ["雾岭 · 新版编辑", 31]);
    const restored = await deadline(
      "trash and restore",
      modern.evaluate(async ({ key, project, library, fence }) => {
        const file = (await files.recentFiles()).find(
          (entry) => entry.key === key,
        );
        await files.recycleLocalFile({ file, projectId: project });
        await files.flushPendingFileMemoryCleanups();
        const originalGone =
          !(await files.readLocalDocument(key)) &&
          !(await memory.getFileProjectSpace(key));
        const stored = await catalog.getWorkspaceLibraryRecord(library);
        let refused = false;
        try {
          await catalog.saveWorkspaceLibraryIfUnchanged(
            { ...stored.library, revision: 2 },
            "json",
            stored,
            { expectedFence: fence, commitId: crypto.randomUUID() },
          );
        } catch {
          refused = true;
        }
        const [trash] = await files.listDeletedFiles();
        const copy = await files.restoreDeletedFile(trash.id);
        const opened = new files.BrowserDocumentRepository(copy.key);
        const doc = await opened.load();
        const prev = await opened.recovery();
        return {
          key: copy.key,
          token: opened.getLifetimeToken(),
          radius: doc.nodes[0].style.radius,
          prev: prev?.name,
          project: (await memory.getFileProjectSpace(copy.key))?.id,
          trashCount: (await files.listDeletedFiles()).length,
          originalGone,
          refused,
          libraryRevision: (await catalog.getWorkspaceLibraryRecord(library))
            .revision,
        };
      }, seed),
    );
    assert.notEqual(restored.key, seed.key);
    assert.ok(restored.token && restored.token !== seed.token);
    assert.equal(restored.project, seed.project);
    assert.equal(restored.radius, 31);
    assert.equal(restored.prev, "雾岭 · 旧稿");
    assert.ok(restored.originalGone && restored.refused);
    assert.equal(restored.libraryRevision, 1);
    assert.equal(restored.trashCount, 0);
    assert.ok(await deadline("old tab after delete", sendStale()));
    const final = await deadline(
      "purge",
      modern.evaluate(
        async ({ seed, restored }) => {
          const file = (await files.recentFiles()).find(
            (entry) => entry.key === restored.key,
          );
          await files.recycleLocalFile({ file, projectId: seed.project });
          const [deleted] = await files.listDeletedFiles();
          await files.permanentlyDeleteFile(deleted.id);
          return [
            (await files.recentFiles()).length,
            (await files.listDeletedFiles()).length,
            (
              await memory.listScopeEpisodes("proj:" + seed.project, {
                requireDurable: true,
              })
            ).length,
          ];
        },
        { seed, restored },
      ),
    );
    assert.deepEqual(final, [0, 0, 1]);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        from,
        to,
        engine,
        version: browser.version(),
        orders: orders.length,
        firstRead: true,
        oldProjectArchive: true,
        staleWriteRefused: true,
        oldVersionReadsNew: true,
        restoredPrevious: true,
        newLifetime: true,
        stalePublishRefused: true,
        purged: true,
        errors,
      }),
    );
  } finally {
    await browser.close();
  }
}
