import { build } from "esbuild";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { runtimeModules } from "../src/compiler/runtime-sources.ts";
// The exported React files run in a separate tab with this checkout's React installation, without a registry install.
async function play(t, id) {
  const { p, zip, note } = t;
  const entries = await zip();
  const dir = await mkdtemp(resolve("tmp/ui-238/canvas/export-" + id + "-"));
  for (const name of runtimeModules) {
    if (!entries[name]?.length) throw Error("Missing runtime module " + name);
  }
  for (const [name, body] of Object.entries(entries)) {
    if (
      (!/^src\/[a-zA-Z0-9.\-_/]+\.(ts|tsx|css|json)$/.test(name) &&
        !runtimeModules.includes(name)) ||
      name.includes("..")
    )
      continue;
    const path = resolve(dir, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }
  const result = await build({
    entryPoints: [dir + "/src/main.tsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    outdir: dir + "/out",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const files = new Map(
    result.outputFiles.map((f) => [f.path.split("/").pop(), f.contents]),
  );
  const tab = await p.context().newPage();
  const errors = [];
  tab.on("pageerror", (err) => errors.push(err.message));
  await tab.setContent(
    '<!doctype html><html><body style="margin:0"><div id="root"></div></body></html>',
  );
  await tab.addStyleTag({
    content: Buffer.from(files.get("main.css")).toString(),
  });
  await tab.addScriptTag({
    content: Buffer.from(files.get("main.js")).toString(),
  });
  note("React bundle", {
    id,
    errors,
    codeSha256: createHash("sha256").update(files.get("main.js")).digest("hex"),
  });
  await tab.locator("[data-design-id]").first().waitFor({ timeout: 4000 });
  return tab;
}
export default (test) => {
  test("03.08-R03", async ({
    p,
    load,
    board,
    rect,
    select,
    stage,
    key,
    note,
    layer,
    row,
    click,
    panel,
    label,
    native,
    box,
    check,
    near,
    finish,
    gap,
    settle,
    snap,
  }) => {
    await load([
      board(),
      rect(),
      board("F", { x: 500 }),
      board("Other", { x: 950 }),
    ]);
    await select("A");
    await select("F", "Meta");
    const rects = async () =>
      Promise.all(["A", "F", "B"].map((id) => box(layer(id))));
    const a = await rects();
    await stage.focus();
    await key("Shift+s");
    await settle();
    const count = await stage.locator("[data-node-type=section]").count();
    note("shiftS", {
      count,
      selection: await stage.locator(".design-node.selected").count(),
    });
    if (count === 0) {
      await snap("03.08-R03-tool");
      await key("v");
      await select("A");
      await select("F", "Meta");
      await row("A").click({ button: "right" });
      await snap("03.08-R03-menu");
      await p.getByText("包裹为画布分区", { exact: true }).click();
    }
    const b = await rects();
    const nodes = (await native()).nodes;
    const sec = nodes.find((n) => n.type === "section");
    note("section", { a, b, sec });
    check(sec.parentId, null);
    for (const id of ["A", "F"])
      check(nodes.find((n) => n.id === id).parentId, sec.id);
    for (let i = 0; i < a.length; i++) {
      near(a[i].x, b[i].x);
      near(a[i].y, b[i].y);
    }
    await select(sec.id);
    await panel.getByText("更多属性", { exact: true }).click();
    const field = label("父容器");
    const options = await field.evaluate((e) =>
      Array.from(e.options).map((o) => o.value),
    );
    note("options", options);
    if (options.includes("Other")) {
      await field.selectOption("Other");
      check((await native()).nodes.find((n) => n.id === sec.id).parentId, null);
    }
    if (!count)
      return gap(
        "两块根画板右键包裹后父级和位置正确。快捷键帮助和菜单标注的 ⇧S 仅切换分区工具，未包裹所选画板。",
        "分区包裹快捷键与帮助不一致",
      );
    await finish(
      "两块根画板 ⇧S 包裹后父级指向同一根分区，子图形与画板位置误差均 ≤1 px，尝试改父层未能嵌入普通画板。",
    );
  });
  for (const [id, type] of [
    ["03.08-R04", "section"],
    ["03.10-R03", "slice"],
  ])
    test(id, async (t) => {
      const {
        load,
        board,
        txt,
        node,
        select,
        click,
        check,
        p,
        finish,
        note,
        preview,
        gap,
      } = t;
      const helper = node(
        "Helper",
        type,
        null,
        { width: 500, height: 400 },
        { name: "HELPER_HIDDEN" },
      );
      const frame = board(
        "A",
        { x: 20, y: 40 },
        { parentId: type === "section" ? "Helper" : null },
      );
      await load([helper, frame, txt("T", {}, "UNIQUE123")]);
      await select("A");
      const inspect = async (root, scope) => {
        await root.locator('[data-design-id="T"]').waitFor();
        const obs = await root.evaluate(() => {
          const text = document.querySelector(
            '[data-design-id="T"]',
          ).textContent;
          const host = document.querySelector(
            '[data-design-id="A"]',
          ).parentElement;
          return {
            text,
            content: document.querySelectorAll('[data-design-id="T"]').length,
            helper: document.querySelectorAll(
              '[data-design-id="Helper"],[data-design-id] .slice-badge-pill,[data-design-id] .section-title-pill',
            ).length,
            title: host.innerText.includes("HELPER_HIDDEN"),
          };
        });
        note(scope, obs);
        check(obs, { text: "UNIQUE123", content: 1, helper: 0, title: false });
      };
      await click("预览");
      await inspect(p, "preview");
      await click("关闭预览");
      await inspect(await play(t, id), "React");
      await finish(
        "预览和实际运行的导出 React 均只渲染一份 UNIQUE123，均无辅助节点、标题或徽标。",
      );
    });
  test("04.03-R06", async (t) => {
    const {
      p,
      load,
      board,
      node,
      select,
      label,
      click,
      preview,
      check,
      note,
      finish,
      settle,
    } = t;
    await load([board(), node("Child", "frame", "A")]);
    await select("Child");
    const responsive = label("跟随视口宽度");
    check(await responsive.count(), 0);
    await select("A");
    await responsive.check();
    await click("切换图层锁定");
    check(await responsive.isDisabled(), true);
    await click("切换图层锁定");
    await click("预览");
    const widths = [375, 768];
    for (const w of widths) {
      await label("预览视口宽度").selectOption(String(w));
      await settle(130);
      const actual = await preview("A").evaluate((e) => e.offsetWidth);
      note("preview", { w, actual });
      check(actual, w);
    }
    await click("关闭预览");
    const tab = await play(t, "fluid");
    for (const w of widths) {
      await tab.setViewportSize({ width: w, height: 900 });
      await tab.waitForTimeout(130);
      const actual = await tab
        .locator("[data-design-id=A]")
        .evaluate((e) => e.offsetWidth);
      note("React", { w, actual });
      check(actual, w);
    }
    await finish(
      "嵌套画板没有跟随视口开关，根级可开启，锁定后禁用。预览及运行的 React 按 375、768 像素视口同步变宽。",
    );
  });
  test("04.20-R02", async (t) => {
    const {
      p,
      load,
      select,
      layer,
      input,
      label,
      click,
      key,
      stage,
      check,
      note,
      finish,
      preview,
      native,
      settle,
    } = t;
    await load();
    await select("A");
    const guides = layer("A").locator(".layout-guides-overlay");
    await click("添加布局参考网格");
    await input("槽宽", 9);
    await input("网格边距", 12);
    await input("参考网格 1 色值", "#226688");
    await input("参考网格 1 不透明度", 35);
    await label("参考网格对齐方式").selectOption("center");
    const guidesData = (await native()).nodes[0].style.layoutGuides;
    note("guide", guidesData);
    const g = guidesData[0];
    check(
      [g.gutter, g.offset, g.color, g.opacity, g.alignment],
      [9, 12, "#226688", 0.35, "center"],
    );
    await click("隐藏参考网格");
    check(await guides.isVisible(), false);
    await click("显示参考网格");
    await guides.waitFor();
    await stage.focus();
    await key("Control+g");
    await guides.waitFor({ state: "hidden" });
    await key("Control+g");
    await guides.waitFor();
    const measure = async (root) => {
      const data = await root
        .locator("[data-design-id=B]")
        .evaluate((e) => [
          e.offsetLeft,
          e.offsetTop,
          e.offsetWidth,
          e.offsetHeight,
          e
            .closest("[data-design-id=A]")
            .querySelectorAll(".layout-guides-overlay").length,
        ]);
      note("geometry", data);
      check(data, [30, 40, 80, 64, 0]);
    };
    await click("预览");
    await measure(p);
    await click("关闭预览");
    await measure(await play(t, "guides"));
    await finish(
      "改槽宽 9、边距 12、色值、透明度 35 与居中对齐后，单条显隐和全局显隐均生效。预览、运行的导出工程无参考层，B 尺寸位置均为 30/40/80/64。",
    );
  });
  test("04.12-R04", async (t) => {
    const {
      load,
      panel,
      select,
      click,
      input,
      p,
      layer,
      css,
      check,
      note,
      finish,
      preview,
    } = t;
    await load();
    await select("B");
    for (const i of [1, 2]) {
      await click("添加投影");
      const row = panel.locator(".effect-detail").nth(i - 1);
      if (!(await row.evaluate((el) => el.open)))
        await row.locator("summary").click();
      if (i === 2) await row.getByLabel("内阴影").check();
      for (const [k, v] of [
        ["Y", i + 4],
        ["模糊", i + 9],
        ["扩散", i + 1],
        ["HEX", i === 1 ? "223344" : "557788"],
      ])
        await input("阴影 " + i + " " + k, v);
    }
    await panel
      .locator("summary")
      .filter({ hasText: /^模糊$/ })
      .click();
    await input("背景模糊", 6);
    const read = (el) => css(el, "boxShadow", "backdropFilter");
    const before = await read(layer("B"));
    note("effects", before);
    await click("隐藏阴影 1");
    await click("切换背景模糊可见性");
    const hidden = await read(layer("B"));
    note("hidden", hidden);
    check(hidden[0].includes("inset"), true);
    check(hidden[1], "none");
    await click("显示阴影 1");
    await click("切换背景模糊可见性");
    check(await read(layer("B")), before);
    await click("预览");
    const live = await read(preview("B"));
    note("preview", live);
    await click("关闭预览");
    const react = await read(
      (await play(t, "effects")).locator("[data-design-id=B]"),
    );
    note("react", react);
    check(live, before);
    check(react, before);
    check(before[1], "blur(6px)");
    check(
      before[0].includes("5px 10px 2px") && before[0].includes("6px 11px 3px"),
      true,
    );
    await finish(
      "两层阴影分别改颜色与 Y/模糊/扩散 5/10/2、6/11/3。隐藏投影和背景模糊后只剩内阴影，重显后预览和运行的 React 与画布相同。",
    );
  });
  test("04.07-R03", async (t) => {
    const {
      load,
      board,
      rect,
      click,
      input,
      select,
      label,
      css,
      layer,
      key,
      note,
      check,
      finish,
      native,
    } = t;
    await load([board("A", { radius: 40 }), rect()]);
    await select("A");
    await click("添加投影");
    const read = (el) =>
      css(
        el,
        "opacity",
        "backgroundColor",
        "boxShadow",
        "clipPath",
        "borderRadius",
        "maskImage",
        "cornerShape",
        "borderShape",
      );
    await input("不透明度", 70);
    const first = await read(layer("A"));
    await input("填充不透明度", 45);
    const second = await read(layer("A"));
    note("alpha", { first, second });
    check(first[0], "0.7");
    check(second[0], first[0]);
    check(first[2] === second[2] && first[2] !== "none", true);
    check(second[1].includes("0.45"), true);
    check((await css(layer("B"), "opacity"))[0], "1");
    await click("自定义圆角");
    const slider = label("圆角平滑");
    // A separate face clips only the background. The outer layer still
    // owns opacity and overflow, including shadows and protruding children.
    const surface = (el) =>
      el.evaluate((root) => {
        const face = root.querySelector(":scope > [data-corner-face]") || root;
        const css = getComputedStyle(face);
        return {
          clip: css.clipPath,
          color: css.backgroundColor,
          radius: css.borderRadius,
        };
      });
    await slider.press("Home");
    check(await slider.inputValue(), "0");
    const zero = await surface(layer("A"));
    await slider.press("End");
    check(await slider.inputValue(), "100");
    const after = await read(layer("A"));
    const fullySmooth = await surface(layer("A"));
    note("smooth", after);
    const exported = (await play(t, "smooth")).locator("[data-design-id=A]");
    const react = await read(exported);
    note("React", react);
    check(react, after);
    check(await surface(exported), fullySmooth);
    check(fullySmooth.color, second[1]);
    check(fullySmooth.clip !== "none" && fullySmooth.clip !== zero.clip, true);
    await finish(
      "图层透明度 70% 作用于父层（含阴影和子层），填充 45% 只改背景。平滑由 0 到 100 后轮廓发生变化，React 实际渲染与画布一致。",
    );
  });
};
