// Attach additional designer actions to the project's loopback browser fixtures.
import { launchQaBrowser } from "./qa-browser.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
const out = path.resolve(process.env.QA_OUT || "tmp/ui-238/agent");
await mkdir(out, { recursive: true });
const url = process.env.FORMA_URL || "http://127.0.0.1:5206/";
const browser = await launchQaBrowser("chromium");
process.env.FORMA_REPO_ROOT = process.cwd();
process.chdir(out);
try {
  for (const mode of process.argv[2]
    ? process.argv.slice(2)
    : ["snapshot", "mentions", "stream"]) {
    const page = await browser.newPage({
      viewport: { width: 1460, height: 960 },
    });
    await page.goto(mode === "snapshot" ? url : url + "?editor=1");
    page.setDefaultTimeout(10000);
    const r = { name: mode, steps: {} };
    const log = async (k, v) => {
      r.steps[k] = v;
      console.log(mode, k, JSON.stringify(v).slice(0, 250));
      await writeFile(mode + ".json", JSON.stringify(r, null, 2) + "\n");
    };
    const shot = async (id = mode) => page.screenshot({ path: id + ".png" });
    const file =
      mode === "snapshot"
        ? "incomplete"
        : mode === "stream"
          ? "live-stream"
          : "canvas-chat";
    let script = (
      await readFile(
        new URL("check-agent-" + file + ".browser.js", import.meta.url),
        "utf8",
      )
    )
      .trim()
      .replace(/;$/, "");
    function insert(needle, fn) {
      assert.ok(script.includes(needle));
      script = script.replace(
        needle,
        () => `await (${fn.toString()})();return;\n${needle}`,
      );
    }
    if (mode === "snapshot") {
      insert(
        'await page\n          .locator(".agent-undo-bar.harness-direct-bar:visible")',
        async () => {
          const getFile = async (button) => {
            const [d] = await Promise.all([
              page.waitForEvent("download"),
              button.click(),
            ]);
            return fs.readFile(await d.path());
          };
          const key = (buf) => createHash("sha256").update(buf).digest("hex");
          const documentOf = (buf) =>
            JSON.parse(strFromU8(unzipSync(buf)["document.json"]));
          const design = bundle.getByRole("button", {
              name: "下载可编辑设计稿",
            }),
            zip = bundle.getByRole("button", { name: "下载 React 工程" });
          const first = await getFile(design);
          const react = await getFile(zip);
          const initial = documentOf(first);
          await log("before", [
            key(first),
            key(react),
            initial.nodes.length,
            await bundle.innerText(),
          ]);
          const locate = bundle.getByRole("button", { name: "定位当前画板" });
          if (await locate.isVisible()) await locate.click();
          await page.locator(".editor-canvas").focus();
          await page.keyboard.press("Meta+a");
          await page.keyboard.press("Backspace");
          await page.waitForTimeout(320);
          const now = documentOf(await getFile(btn("设计文件")));
          await log("after", [
            key(await getFile(design)),
            key(await getFile(zip)),
            now.nodes.length,
            await bundle.innerText(),
          ]);
          await shot("snapshot");
          await log(
            "rollback",
            await page
              .locator('[data-tip*="撤回"], [aria-label*="撤回"]')
              .evaluateAll((els) =>
                els.map((e) => [
                  e.innerText,
                  e.disabled,
                  e.getAttribute("data-tip-desc"),
                ]),
              ),
          );
        },
      );
    } else if (mode === "stream") {
      script = script
        .replace(
          'const intro = "先排好春茶标题，再加入茶品和价格。";',
          'const intro = "春茶标题、茶品和价格。".repeat(46);',
        )
        .replace(
          '    "intro",\n    "header",',
          '    "pause", "resume", "intro",\n    "header",',
        )
        .replace(
          "send({ content: intro });",
          `send({content:intro});await wait("pause");send({content:"第二段新消息。".repeat(20)});await wait("resume");send({content:"最后到达的文字。".repeat(20)});`,
        );
      insert("for (const name of phases)", async () => {
        const scroll = page.locator(".agent-workspace-scroll:visible").first();
        const move = async (px) => {
          const data = await scroll.evaluate((el, by) => {
            if (by !== null)
              el.scrollTop = el.scrollHeight - el.clientHeight - by;
            return [
              el.scrollTop,
              el.scrollHeight - el.scrollTop - el.clientHeight,
              el.clientHeight,
              el.scrollHeight,
            ];
          }, px);
          await page.waitForTimeout(180);
          return data;
        };
        const read = async (name, token) => {
          await arrived(name);
          await live
            .filter({ hasText: token })
            .last()
            .waitFor({ timeout: 9000 });
          await page.waitForTimeout(350);
        };
        await read("pause", intro);
        await log("fullLength", intro.length);
        await log("start", await move(null));
        await log("pause", await move(33));
        holds.pause.next.resolve();
        await read("resume", "第二段新消息。".repeat(20));
        await log("held", await move(null));
        await shot("scroll-paused");
        await log("return", await move(0));
        holds.resume.next.resolve();
        await read("intro", "最后到达的文字。".repeat(20));
        await log("resumed", await move(null));
        await shot("stream");
        await btn("停止生成").click();
        releaseAll();
        await btn("停止生成").waitFor({ state: "hidden" });
        await page.waitForTimeout(400);
        reset();
        await canvas.focus();
        await page.keyboard.press(
          process.platform === "darwin" ? "Meta+Enter" : "Control+Enter",
        );
        const bar = page.getByRole("region", { name: "画布 AI 快捷对话栏" });
        await bar
          .getByLabel("画布 AI 指令")
          .fill("设计一页春季茶单，包含茶品和价格");
        await bar.getByRole("button", { name: "发送 AI 指令" }).click();
        await arrived("pause");
        await page.waitForTimeout(1600);
        const info = bar.locator(".canvas-agent-progress > span").first();
        await log(
          "clamp",
          await info.evaluate((el) => [
            el.textContent,
            el.textContent.length,
            getComputedStyle(el).webkitLineClamp,
            el.getBoundingClientRect().height,
            getComputedStyle(el).lineHeight,
          ]),
        );
        await shot("summary");
        await bar.getByRole("button", { name: "停止生成" }).click();
        releaseAll();
      });
    } else {
      insert("controls.projectFixture = {", async () => {
        const remove = page.locator('.agent-composer [aria-label^="移除引用"]');
        await log("history", await remove.count());
        await page
          .getByRole("textbox", { name: "设计需求", exact: true })
          .fill("保留草稿");
        for (const kind of ["组件", "变量", "样式", "画板"]) {
          await button("引用组件、变量、样式、画板或历史需求").click();
          await picker.getByRole("tab", { name: kind, exact: true }).click();
          await combo.fill("");
          await page.waitForTimeout(120);
          const opt = picker.getByRole("option").first();
          if (await opt.count()) {
            const name = (await opt.innerText()).split("\n")[0].trim();
            await combo.fill(name);
            await page.waitForTimeout(160);
            await log(kind, [name, await picker.getByRole("option").count()]);
            if (await opt.count()) await opt.click();
            else await page.keyboard.press("Escape");
          } else {
            await log(kind, await picker.innerText());
            await page.keyboard.press("Escape");
          }
        }
        await log(
          "all",
          await remove.evaluateAll((list) => list.map((x) => x.ariaLabel)),
        );
        await remove.first().click();
        await button("图层").click();
        await button("AI 设计助手").click();
        await log("return", [
          await remove.count(),
          await page
            .getByLabel("设计需求", { exact: true })
            .first()
            .inputValue(),
        ]);
        await shot("mentions");
        await drawerToggle.click();
        await drawer.waitFor();
        await memorySearch.fill(campaign.title);
        const target = drawer
          .getByRole("article", { name: campaign.title, exact: true })
          .first();
        await target.getByRole("button", { name: "删除档案" }).click();
        await page.waitForTimeout(250);
        await log("deleted", [
          await target.count(),
          (await readMemory("episodes")).some((ep) => ep.id === campaign.id),
        ]);
      });
    }
    try {
      await eval("(" + script + ")")(
        page,
        mode === "snapshot"
          ? { delivery: true, scenarios: ["light"] }
          : mode === "stream"
            ? { scenarios: ["dark"] }
            : undefined,
      );
      r.completed = true;
      await log("finished", true);
    } catch (e) {
      console.error(mode, e.stack.slice(0, 620));
      await shot(mode + "-probe");
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
