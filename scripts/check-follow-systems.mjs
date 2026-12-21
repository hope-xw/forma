import { launchQaBrowser } from "./qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
import path from "node:path";
const url = process.env.FORMA_URL || "http://127.0.0.1:5204/";
const out = process.env.QA_OUT || "tmp/ui-238/ds/";
await mkdir(out, { recursive: true });
const browser = await launchQaBrowser("chromium");
const run = async (name, check) => {
  if (process.argv[2] && !process.argv.slice(2).includes(name)) return;
  const page = await browser.newPage({
    viewport: { width: 1460, height: 960 },
  });
  const record = { name, browser: browser.version(), steps: {} };
  const log = (key, value) => {
    record.steps[key] = value;
    console.log(name, key, JSON.stringify(value).slice(0, 320));
  };
  page.setDefaultTimeout(2800);
  const b = (name, place = page) =>
    place
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .first();
  const label = (name) =>
    page.getByLabel(name, { exact: true }).filter({ visible: true }).first();
  const click = (name, place) => b(name, place).click();
  const field = async (name, value) => {
    const el = label(name);
    await el.fill(String(value));
    await el.press("Enter");
  };
  const ds = page.locator(".ds-dialog");
  const open = async () => {
    if (!(await ds.isVisible())) await click("变量与样式");
    await ds.waitFor();
  };
  const close = async () => {
    if (await ds.isVisible()) await click("关闭变量与样式");
  };
  const col = async (name) =>
    ds.locator(".collection-item").filter({ hasText: name }).first().click();
  const download = async (name) => {
    const [d] = await Promise.all([page.waitForEvent("download"), click(name)]);
    return readFile(await d.path());
  };
  const system = async () => JSON.parse(await download("导出设计系统")).system;
  const doc = async () => {
    const { tsImport } = await import("tsx/esm/api");
    const { readNativeDocument } = await tsImport(
      "../src/infrastructure/native-document.ts",
      import.meta.url,
    );
    return readNativeDocument(new Blob([await download("设计文件")]));
  };
  const snapshot = async (suffix = name) =>
    page.screenshot({ path: path.join(out, suffix + ".png") });
  const saved = () =>
    page.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor({ state: "attached" });
  const layer = (id) =>
    page.locator('.editor-canvas [data-node-id="' + id + '"]').first();
  const select = async (id, multi = false) =>
    page
      .locator('[data-layer-id="' + id + '"] .layer-main')
      .click(multi ? { modifiers: ["Meta"] } : {});
  const read = async (id, property) =>
    layer(id).evaluate((el, k) => getComputedStyle(el)[k], property);
  const root = (id, x = 0, extra = {}) => ({
    id,
    name: id,
    type: "frame",
    parentId: null,
    hidden: false,
    locked: false,
    text: "",
    style: {
      x,
      y: 0,
      width: 310,
      height: 340,
      layout: "free",
      fill: "#8899AA",
      color: "#222222",
      radius: 0,
      padding: 0,
      gap: 0,
      fontSize: 16,
      ...extra,
    },
  });
  const collection = (id) => ({
    id,
    name: id,
    defaultModeId: "a",
    modes: [
      { id: "a", name: "Day" },
      { id: "b", name: "Night" },
    ],
  });
  const variable = (id, type, a, b, collectionId = "Palette") => ({
    id,
    name: id,
    type,
    collectionId,
    values: { a, b },
  });
  const ink = variable("Ink", "color", "#2255AA", "#DD4400");
  const token = variable("Brand", "color", "#2255AA", "#DD4400", "BrandColors");
  const sz = variable("Size", "number", 20, 30, "Density");
  const base = {
    collections: Object.fromEntries(
      ["Palette", "BrandColors", "Density"].map((id) => [id, collection(id)]),
    ),
    variables: { Ink: ink, Brand: token, Size: sz },
    activeModes: {},
    styles: {},
  };
  const load = async (nodes = [root("Card")], d = base) => {
    const data = {
      schemaVersion: 1,
      id: "qa-systems-" + name,
      name: "界面专项 " + name,
      revision: 0,
      tokens: {},
      designSystem: d,
      nodes,
    };
    await page.getByTestId("design-file-input").setInputFiles({
      name: name + ".forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await layer(nodes[0].id).waitFor();
    await saved();
  };
  const ui = {
    b,
    click,
    label,
    field,
    open,
    close,
    col,
    ds,
    download,
    doc,
    system,
    snapshot,
    saved,
    layer,
    select,
    read,
    root,
    collection,
    variable,
    base,
    load,
    log,
    page,
  };
  try {
    await page.goto(url + "?editor=1");
    await page.locator(".editor-canvas").waitFor({ timeout: 20000 });
    await check(ui);
    record.completed = true;
  } catch (e) {
    record.error = e.stack.split("\n").slice(0, 7).join("\n");
    console.log(name, record.error);
    console.log((await page.locator("body").innerText()).slice(-500));
    await snapshot(name + "-probe");
    process.exitCode = 1;
  } finally {
    await writeFile(
      path.join(out, name + ".json"),
      JSON.stringify(record, null, 2) + "\n",
    );
    await page.close();
  }
};
try {
  await run(
    "table",
    async ({ load, open, ds, base, variable, log, page, b, snapshot }) => {
      for (let i = 1; i <= 30; i++)
        base.variables["Row" + i] = variable("Row" + i, "number", i, i + 1);
      await load();
      await page.setViewportSize({ width: 721, height: 480 });
      await open();
      const knob = await ds.locator(".ds-header strong").boundingBox();
      await page.mouse.move(knob.x + 3, knob.y + 5);
      await page.mouse.down();
      const edges = [];
      for (const [x, y] of [
        [-200, -200],
        [1200, 850],
      ]) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(60);
        edges.push(await ds.boundingBox());
      }
      await page.mouse.up();
      log("edges", edges);
      await ds.locator('input[aria-label^="变量名称"]').first().focus();
      let n = 0;
      while (
        n++ < 230 &&
        !(await page.evaluate(() =>
          document.activeElement?.getAttribute("aria-label")?.includes("Row30"),
        ))
      )
        await page.keyboard.press("Tab");
      log("last", [
        n,
        await page.evaluate(() =>
          document.activeElement?.getAttribute("aria-label"),
        ),
      ]);
      await snapshot();
      await page.keyboard.press("Escape");
      log("escape", !(await ds.isVisible()));
    },
  );
  await run(
    "types",
    async ({
      load,
      open,
      log,
      click,
      field,
      label,
      ds,
      system,
      col,
      snapshot,
    }) => {
      await load();
      await open();
      const values = {
        color: ["A057BB", "44AACC"],
        number: [44, 9],
        string: ["Open", "Close"],
        boolean: ["false", "true"],
      };
      for (const [type, pair] of Object.entries(values)) {
        await label("新变量类型").selectOption(type);
        await click("创建变量");
        const name = Object.values((await system()).variables).find((v) =>
          v.name.includes("/New"),
        ).name;
        await field("变量名称 " + name, "Spec-" + type);
        for (let i = 0; i < 2; i++) {
          const key = "Spec-" + type + " " + (i ? "Night" : "Day");
          if (type === "boolean") await label(key).selectOption(pair[i]);
          else await field(key + (type === "color" ? " HEX" : ""), pair[i]);
        }
        await label("搜索变量或样式").fill("Spec-" + type);
        assert.equal(
          await ds.locator('input[aria-label^="变量名称"]').count(),
          1,
        );
        await label("搜索变量或样式").fill("");
      }
      await col("Density");
      log(
        "other",
        (await ds.locator('input[aria-label^="变量名称"]').allTextContents())
          .length,
      );
      await col("Palette");
      const data = await system();
      log(
        "values",
        Object.fromEntries(
          Object.values(data.variables)
            .filter((v) => v.name.startsWith("Spec-"))
            .map((v) => [v.name, v.values]),
        ),
      );
      await snapshot();
    },
  );
  await run(
    "modes",
    async ({ load, open, log, click, field, b, system, snapshot }) => {
      await load();
      await open();
      await click("添加模式");
      await field("模式名称 Mode 3", "Contrast");
      const c = await system();
      const id = c.collections.Palette.modes.at(-1).id;
      log("clone", [
        c.variables.Ink.values[id],
        c.variables.Ink.values.a,
        await b("删除模式 Day").isDisabled(),
      ]);
      await click("设为默认 Contrast");
      await click("删除模式 Day");
      log("removed", (await system()).collections.Palette);
      await click("撤销设计系统修改");
      const d = await system();
      log("restored", [
        d.collections.Palette.modes.map((m) => m.name),
        d.variables.Ink.values.a,
      ]);
      await snapshot();
    },
  );
  await run(
    "deletion",
    async ({
      load,
      root,
      open,
      close,
      select,
      click,
      log,
      system,
      ds,
      snapshot,
    }) => {
      await load([{ ...root("Card"), variableBindings: { fill: "Ink" } }]);
      await select("Card");
      await open();
      const before = await system();
      for (const name of ["删除变量 Ink", "删除集合"]) {
        await click(name);
        await snapshot(name.endsWith("Ink") ? "in-use" : "collection-in-use");
        log(name, [
          await ds.getByRole("alert").innerText(),
          JSON.stringify(await system()) === JSON.stringify(before),
        ]);
        await click("清除设计系统错误");
      }
      await close();
      await click("解除变量 fill");
      await open();
      await click("删除变量 Ink");
      log("unboundDelete", !(await system()).variables.Ink);
      await click("撤销设计系统修改");
      assert.deepEqual(await system(), before);
      await click("删除集合");
      log("collectionDelete", !(await system()).collections.Palette);
      await click("撤销设计系统修改");
      assert.deepEqual(await system(), before);
      log("undo", true);
      await snapshot();
    },
  );
  await run(
    "merge",
    async ({ base, root, load, read, open, ds, system, log, snapshot }) => {
      base.variables.Brand.values = {
        a: { alias: "Ink" },
        b: { alias: "Ink" },
      };
      base.styles.Paint = {
        id: "Paint",
        kind: "paint",
        name: "First",
        properties: { fill: "#000000" },
        bindings: { fill: "Brand" },
      };
      await load([{ ...root("Card"), styleBindings: { paint: "Paint" } }]);
      const before = await read("Card", "backgroundColor");
      await open();
      const other = structuredClone(base);
      other.variables.Ink.values.a = "#EEF144";
      other.styles.Paint.name = "Other";
      other.collections.Palette.name = "Other";
      await ds.locator("input[type=file]").setInputFiles({
        name: "other.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            format: "forma/design-system",
            version: 1,
            system: other,
          }),
        ),
      });
      await ds.page().waitForTimeout(200);
      const a = await system();
      log(
        "counts",
        [a.collections, a.variables, a.styles].map(
          (v) => Object.keys(v).length,
        ),
      );
      const style = Object.values(a.styles).find((v) => v.name === "Other");
      const alias = a.variables[style.bindings.fill];
      const val = a.variables[alias.values.a.alias];
      log("chain", [
        val.values.a,
        a.collections[val.collectionId].name,
        before,
        await read("Card", "backgroundColor"),
      ]);
      await snapshot();
    },
  );
  await run(
    "sds",
    async ({ page, saved, log, doc, click, open, ds, snapshot }) => {
      page.setDefaultTimeout(90000);
      const file = path.join(
        process.env.FORMA_IMPORT_FIXTURES || "",
        "figma-simple-design-system.fig",
      );
      await page.getByTestId("design-file-input").setInputFiles(file);
      await click("导入为新文件");
      await page.waitForURL((u) => u.searchParams.has("file"));
      await saved();
      const d = await doc();
      log("import", [d.importReport?.sha256, d.pages?.length]);
      const all = d.pages.flatMap((p) => p.nodes || d.nodes);
      const archived = Object.values(d.designSystem.styles).filter(
        (s) => s.sourceArchived,
      );
      const referenced = all.filter((n) =>
        archived.some((s) =>
          Object.values(n.styleBindings || {}).includes(s.id),
        ),
      );
      const drag = all.find((n) => n.id === "fig-565-15434");
      log("archived", [
        archived.length,
        referenced.length,
        referenced[0]?.styleBindings,
      ]);
      log("icon", [drag.id, drag.variableBindings, drag.style.color]);
      await writeFile(
        path.join(out, "sds-probe.tmp"),
        JSON.stringify({ drag, reference: referenced[0], d: d.designSystem }),
      );
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await page.locator(".editor-canvas").focus();
      await page.keyboard.press("Escape");
      page.setDefaultTimeout(6000);
      await page.getByText("已归档源样式", { exact: true }).click();
      await snapshot();
      await open();
      await click("样式", ds);
      log("manager", await ds.getByText(/源稿已归档/).count());
      await snapshot("manager");
    },
  );
  await run(
    "mixed",
    async ({
      base,
      load,
      root,
      select,
      b,
      click,
      doc,
      read,
      log,
      snapshot,
    }) => {
      base.variables.Brand.values.a = "#BB6644";
      await load([
        { ...root("Card"), variableBindings: { fill: "Ink" } },
        { ...root("Next", 360), variableBindings: { fill: "Brand" } },
      ]);
      const values = async () => [
        await read("Card", "backgroundColor"),
        await read("Next", "backgroundColor"),
        (await doc()).nodes.map((n) => n.variableBindings?.fill),
      ];
      await select("Card");
      await select("Next", true);
      log("before", [await b("绑定变量 fill").innerText(), await values()]);
      await snapshot();
      await click("解除变量 fill");
      log("after", await values());
      await click("撤销");
      log("undo", await values());
    },
  );
  await run(
    "gradient",
    async ({ load, select, label, field, log, doc, snapshot, click }) => {
      await load();
      await select("Card");
      await label("填充类型").selectOption("linear");
      await label("色标 1 颜色变量").selectOption("Ink");
      await label("色标 2 颜色变量").selectOption("Brand");
      await field("色标 1不透明度", "57");
      const values = async () => (await doc()).nodes[0].style.gradient?.stops;
      log("alpha", await values());
      await click("填充 线性渐变");
      await field("色标 1 HEX", "ACADEF");
      log("hex", await values());
      await snapshot();
    },
  );
  await run(
    "inherit",
    async ({
      base,
      load,
      root,
      page,
      select,
      label,
      log,
      read,
      snapshot,
      doc,
    }) => {
      const board = root("Card", 0, { layout: "column", gap: 8 });
      const child = {
        ...root("Child", 5, {
          width: 160,
          height: 90,
          layout: "column",
          gap: 8,
        }),
        parentId: "Card",
        variableBindings: { gap: "Size", fill: "Ink" },
      };
      await load([board, child]);
      await page.locator(".editor-canvas").focus();
      await page.keyboard.press("Escape");
      const mode = (k, v) => label("模式 " + k).selectOption(v);
      await mode("Palette", "b");
      await select("Child");
      await mode("Palette", "a");
      const metrics = async () => [
        await read("Child", "backgroundColor"),
        await read("Child", "rowGap"),
        (await doc()).nodes[1].variableModes,
      ];
      log("override", await metrics());
      await select("Card");
      await mode("Density", "b");
      log("density", await metrics());
      await select("Child");
      await mode("Palette", "");
      log("inherited", await metrics());
      await snapshot();
    },
  );
  await run(
    "textstyle",
    async ({
      base,
      load,
      root,
      open,
      close,
      select,
      click,
      b,
      label,
      field,
      log,
      read,
      snapshot,
      doc,
      ds,
      page,
    }) => {
      const title = {
        ...root("Title", 0, { width: 160, height: 90 }),
        type: "text",
        text: "样式示例",
        parentId: "Card",
      };
      await load([root("Card"), title]);
      await select("Title");
      await open();
      await click("样式", ds);
      await label("新建样式类型").selectOption("text");
      await click("新建样式");
      await field("样式名称", "Label/Heading");
      await label("样式变量 fontSize").selectOption("Size");
      await click("应用样式");
      const values = async () => [
        await read("Title", "fontSize"),
        (await doc()).nodes[1].styleBindings,
        (await doc()).nodes[1].styleOverrides,
      ];
      log("applied", await values());
      await click("变量", ds);
      await ds
        .locator(".collection-item")
        .filter({ hasText: "Density" })
        .click();
      await field("Size Day", 26);
      log("update", await values());
      await close();
      await field("字号", 31);
      log("override", await values());
      await click("解除文字样式");
      log("detach", await values());
      await snapshot();
    },
  );
  await run(
    "styledelete",
    async ({
      base,
      load,
      root,
      open,
      select,
      click,
      label,
      field,
      log,
      read,
      snapshot,
      doc,
      ds,
      page,
      system,
      close,
    }) => {
      base.styles.paint = {
        id: "paint",
        name: "Library/Accent",
        kind: "paint",
        properties: { fill: "#880000" },
      };
      await load([root("Card")]);
      await select("Card");
      await open();
      await click("样式", ds);
      await label("搜索变量或样式").fill("Library/");
      await ds.getByText("Library/Accent", { exact: true }).click();
      await click("从选区更新样式");
      log("updated", (await system()).styles.paint.properties.fill);
      await click("应用样式");
      await click("删除样式");
      log("blocked", [
        await ds.getByRole("alert").innerText(),
        !!(await system()).styles.paint,
      ]);
      await snapshot();
      await close();
      await click("解除颜色样式");
      await open();
      await click("样式", ds);
      await ds.getByText("Library/Accent", { exact: true }).click();
      await click("删除样式");
      log("deleted", !(await system()).styles.paint);
      await click("撤销设计系统修改");
      log("restored", (await system()).styles.paint.properties.fill);
    },
  );
  async function project(bytes, name, check) {
    const { execFileSync } = await import("node:child_process");
    const { preview } = await import("vite");
    const dir = path.resolve(out, name);
    await mkdir(dir, { recursive: true });
    for (const [key, val] of Object.entries(unzipSync(bytes))) {
      const f = path.resolve(dir, key);
      assert.ok(f.startsWith(dir + path.sep));
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, val);
    }
    for (const args of [
      ["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts"],
      ["run", "build"],
    ])
      execFileSync("npm", args, { cwd: dir, stdio: "pipe", timeout: 90000 });
    const server = await preview({
      root: dir,
      configFile: false,
      logLevel: "silent",
      preview: { host: "127.0.0.1", port: 0 },
    });
    const p = await browser.newPage();
    try {
      await p.goto("http://127.0.0.1:" + server.httpServer.address().port);
      p.setDefaultTimeout(6000);
      await check(p);
    } finally {
      await p.close();
      await server.close();
    }
  }
  await run(
    "bindings",
    async ({
      base,
      root,
      load,
      variable,
      log,
      open,
      close,
      field,
      read,
      page,
      click,
      saved,
      download,
      select,
      label,
      snapshot,
      doc,
    }) => {
      const board = {
        ...root("Card", 0, {
          layout: "row",
          wrap: true,
          insets: { top: 1, bottom: 1, left: 1, right: 1 },
          corners: { tl: 0, tr: 0, bl: 0, br: 0 },
        }),
        variableBindings: {
          gap: "Size",
          rowGap: "Rows",
          "insets.left": "Size",
          "corners.tr": "Size",
        },
      };
      let n = {
        ...root("Child", 0, { width: 136, height: 66, lineHeight: 22 }),
        type: "text",
        text: "old",
        parentId: "Card",
        variableBindings: { lineHeight: "Rows", text: "Word", color: "Brand" },
        variableModes: { Palette: "a" },
      };
      const flag = {
        ...root("Flag", 4, { width: 160, height: 60 }),
        parentId: "Card",
        type: "rectangle",
        variableBindings: { visible: "Shown" },
      };
      base.variables.Rows = variable("Rows", "number", 20, 46, "Density");
      base.variables.Word = variable(
        "Word",
        "string",
        "First",
        "Second",
        "Density",
      );
      base.variables.Shown = variable(
        "Shown",
        "boolean",
        true,
        false,
        "Density",
      );
      base.variables.Brand.values = {
        a: { alias: "Ink" },
        b: { alias: "Ink" },
      };
      base.activeModes.Palette = "b";
      for (const v of Object.values(base.variables))
        v.codeSyntax = "--ui-" + v.id.toLowerCase();
      await load([board, n, flag]);
      const metrics = async (p, marker) =>
        p.evaluate((marker) => {
          const read = (id) =>
            document.querySelector("[" + marker + '="' + id + '"]');
          const a = getComputedStyle(read("Card"));
          const b = getComputedStyle(read("Child"));
          return [
            a.columnGap,
            a.rowGap,
            a.paddingLeft,
            a.borderTopRightRadius,
            b.lineHeight,
            read("Child").innerText,
            b.color,
            !!read("Flag") && getComputedStyle(read("Flag")).display !== "none",
          ];
        }, marker);
      const inspect = async (key) => {
        const expect = await metrics(page, "data-node-id");
        log(key + "Canvas", expect);
        await click("预览");
        await page.locator('[data-design-id="Child"]').first().waitFor();
        log(key + "Preview", await metrics(page, "data-design-id"));
        await click("关闭预览");
        const zip = await download("导出 React 项目");
        const files = unzipSync(zip);
        const css = strFromU8(files["src/tokens.css"]);
        log(
          key + "Css",
          css
            .split("\n")
            .filter((l) => l.includes("--ui-"))
            .slice(0, 20),
        );
        await project(zip, key, async (p) => {
          const child = p.locator('[data-design-id="Child"]');
          await child.first().waitFor();
          log(key + "Project", await metrics(p, "data-design-id"));
          log(
            key + "Style",
            await p
              .locator('[data-design-id="Card"]')
              .first()
              .evaluate((e) => [
                e.style.columnGap,
                e.style.rowGap,
                e.style.gap,
              ]),
          );
          await p.addStyleTag({
            content:
              '[data-design-id="Child"]{--ui-ink:#11aa66!important;--ui-word:Injected!important;--ui-shown:0!important}',
          });
          log(key + "Edited", await metrics(p, "data-design-id"));
        });
      };
      await inspect("initial");
      await select("Card");
      await label("模式 Density").selectOption("b");
      await saved();
      log("beforeReload", await metrics(page, "data-node-id"));
      await page.reload();
      await page.locator("[data-node-id=Child]").waitFor({ timeout: 15000 });
      await snapshot();
      await inspect("reopened");
      log(
        "savedBindings",
        (await doc()).nodes.map((n) => n.variableBindings),
      );
    },
  );
  await run(
    "archived",
    async ({ load, root, select, log, doc, click, label, page, snapshot }) => {
      const { reference, d } = JSON.parse(
        await readFile(path.join(out, "sds-probe.tmp")),
      );
      const ref = {
        ...reference,
        parentId: "Card",
        locked: false,
        hidden: false,
        style: { ...reference.style, x: 10, y: 10, width: 180, height: 70 },
      };
      delete ref.templateKey;
      delete ref.instance;
      const other = {
        ...root("Other", 0, { width: 140, height: 40, y: 160 }),
        parentId: "Card",
        type: "text",
        text: "新图层",
      };
      await load([root("Card"), ref, other], d);
      await select(ref.id);
      log(
        "original",
        await label("文字样式").locator("option:checked").innerText(),
      );
      await select("Other");
      await click("应用或新建文字样式");
      const pop = page.locator(".binding-popover");
      log("available", [
        (await pop.innerText()).includes("源稿已归档"),
        await pop.locator("button").count(),
      ]);
      await snapshot();
      log("saved", (await doc()).nodes[1].styleBindings);
    },
  );
  await run(
    "strokeicon",
    async ({
      root,
      load,
      open,
      close,
      page,
      doc,
      snapshot,
      log,
      click,
      label,
      saved,
      field,
      col,
      ds,
      download,
    }) => {
      const { drag, d } = JSON.parse(
        await readFile(path.join(out, "sds-probe.tmp")),
      );
      const ink = d.variables[drag.variableBindings.color];
      const c = d.collections[ink.collectionId];
      const v = d.variables[ink.values[c.defaultModeId].alias];
      const vc = d.collections[v.collectionId];
      const mode = vc.modes.find((m) => m.id === vc.defaultModeId);
      log("source", [drag.id, ink.name, v.name, mode.name, v.values[mode.id]]);
      const icon = {
        ...drag,
        parentId: "Card",
        locked: false,
        hidden: false,
        style: { ...drag.style, x: 70, y: 70 },
      };
      await load([root("Card"), icon], d);
      const paint = async (p, key) =>
        p
          .locator("[" + key + '="' + icon.id + '"]')
          .first()
          .evaluate((el) => [
            getComputedStyle(el).color,
            ...Array.from(el.querySelectorAll("path"), (p) => [
              getComputedStyle(p).fill,
              getComputedStyle(p).stroke,
            ]),
          ]);
      log("before", await paint(page, "data-node-id"));
      await open();
      await col(vc.name);
      await label("搜索变量或样式").fill(v.name);
      await field(v.name + " " + mode.name + " HEX", "23A477");
      await close();
      await saved();
      log("changed", await paint(page, "data-node-id"));
      await page.reload();
      await page
        .locator('[data-node-id="' + icon.id + '"]')
        .first()
        .waitFor({ timeout: 15000 });
      log("reopened", await paint(page, "data-node-id"));
      await click("预览");
      log("preview", await paint(page, "data-design-id"));
      await snapshot();
      await click("关闭预览");
      await project(await download("导出 React 项目"), "icon", async (p) =>
        log("project", await paint(p, "data-design-id")),
      );
    },
  );
} finally {
  await browser.close();
}
