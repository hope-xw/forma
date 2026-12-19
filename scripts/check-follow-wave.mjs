// Reuse the existing UI scenario and its loopback responses. Use a dedicated preview with empty profile and library directories.
import { launchQaBrowser } from "./qa-browser.mjs";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
const root = path.resolve(process.env.QA_OUT || "tmp/ui-238/wave");
const url = process.env.FORMA_URL || "http://127.0.0.1:5205/";
await mkdir(root, { recursive: true });
process.env.FORMA_REPO_ROOT = root;
const browser = await launchQaBrowser("chromium");
const original = await readFile(
  new URL("check-agent-wave-ab.browser.js", import.meta.url),
  "utf8",
);
try {
  for (const branch of process.argv.length > 2
    ? process.argv.slice(2)
    : ["image", "session", "history", "all", "discard", "adopt", "mapping"]) {
    const launcher = await browser.newPage();
    await launcher.goto(url);
    const result = { branch, observations: {} };
    const note = async (name, data) => {
      console.log(branch, name, JSON.stringify(data).slice(0, 210));
      result.observations[name] = data;
      await writeFile(
        path.join(root, branch + ".json"),
        JSON.stringify(result, null, 2) + "\n",
      );
    };
    const snap = async (page, name = branch) =>
      page.screenshot({ path: path.join(root, name + ".png"), scale: "css" });
    const read = async (page, btn, project = false) => {
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 16000 }),
        btn.click(),
      ]);
      const z = unzipSync(await readFile(await d.path()));
      return project ? z : JSON.parse(strFromU8(z["document.json"]));
    };
    const doc = async (page) =>
      read(
        page,
        page
          .getByRole("button", { name: "设计文件", exact: true })
          .filter({ visible: true })
          .last(),
      );
    const count = (d) => d.nodes.filter((x) => !x.parentId).map((x) => x.name);
    const inject = (where, fn, exit = false) => {
      assert.ok(src.includes(where), where);
      src = src.replace(
        where,
        () => `await (${fn.toString()})();${exit ? "return;" : ""}\n${where}`,
      );
    };
    let src = original.trim().replace(/;$/, "");
    if (branch === "image") {
      inject(
        'await studioSection.getByRole("button", { name: "去背抠图" })',
        async () => {
          await note("before", await imageSample(page));
        },
      );
      inject("metrics.offlineCutoutVerified", async () => {
        await delay(150);
        await note("cutout", await imageSample(page));
      });
      inject("await imgPrompt.fill", async () => {
        const ratio = studioSection.getByLabel("生图纵横比");
        for (const r of ["9:16", "4:3", "1:1", "16:9"]) {
          await ratio.selectOption(r);
          assert.equal(await ratio.inputValue(), r);
        }
        await note("ratios", await ratio.locator("option").allInnerTexts());
      });
      inject(
        "metrics.imageGeneratedVerified",
        async () => {
          await delay(180);
          await note("generated", await imageSample(page));
          await imgPrompt.fill("换浅色背景");
          await button("换背景").click();
          await delay(850);
          await note("replace", [
            state.imageGenCalls,
            state.imageEditCalls,
            await imageSample(page),
            await studioSection.innerText(),
          ]);
          await snap(page);
          await canvas.focus();
          await page.keyboard.press("Meta+z");
          await delay(250);
          await note("undo1", await imageSample(page));
          await page.keyboard.press("Meta+z");
          await delay(200);
          await note("undo2", await imageSample(page));
          await page
            .getByTitle(/^已保存到(此浏览器|本机)$/)
            .waitFor({ state: "attached" });
          const d = await doc(page);
          const id =
            d.nodes.find((n) => n.image || n.style.image || n.style.imageFill)
              ?.id || d.nodes.at(-1).id;
          await page.reload();
          await page.locator(".editor-canvas").waitFor();
          await delay(550);
          await page
            .locator('[data-node-id="' + id + '"]')
            .first()
            .click();
          await delay(280);
          await note("reopened", await imageSample(page));
          await page.getByLabel("文件菜单", { exact: true }).last().click();
          const z = await read(
            page,
            button("导出整个文件为 React 项目…"),
            true,
          );
          await note(
            "assets",
            Object.entries(z)
              .filter(
                ([k, v]) =>
                  /png|webp|jpeg/i.test(k) ||
                  Buffer.from(v).includes("data:image/"),
              )
              .map(([k, v]) => [k, v.length]),
          );
        },
        true,
      );
      // A distinct response makes undo observable.
      src = src.replace(
        /(state.imageEditCalls\+\+;[\s\S]{1,150}?)generatedImagePng/,
        "$1(await fs.readFile(cutoutPngPath))",
      );
    } else if (branch === "session") {
      inject(
        "// Open Visual Style Sliders",
        async () => {
          await exploreBar
            .getByRole("button", { name: "采用选中方案" })
            .click();
          await delay(300);
          await page
            .getByRole("textbox", { name: "设计需求", exact: true })
            .fill("生成可点击多屏应用：列表屏到详情屏交互流");
          await button("生成设计").click();
          await delay(2300);

          const rows = async () =>
            page.locator(".harness-session-row").allInnerTexts();
          const before = await doc(page);
          await button("切换对话会话").click();
          const compact = button("整理并压缩当前对话上下文");
          await note("compressEnabled", await compact.isEnabled());
          if (await compact.isEnabled()) {
            await compact.click();
            await delay(550);
            await button("切换对话会话").click();
          }
          await note("before", await rows());
          await button("新建对话").click();
          await delay(200);
          await button("切换对话会话").click();
          await note("new", await rows());
          await page
            .locator('.harness-session-row button[aria-current="false"]')
            .first()
            .click();
          await delay(180);
          await button("切换对话会话").click();
          await note("restored", await rows());
          await snap(page);
          await page
            .locator(
              '.harness-session-row:has([aria-current="false"]) button[aria-label^="删除对话"]',
            )
            .first()
            .click();
          await delay(220);
          await note("deleted", await rows());
          await page.keyboard.press("Escape");
          if (!(await page.locator(".harness-session-row").first().isVisible()))
            await button("切换对话会话").click();
          await page
            .locator('.harness-session-row button[aria-label^="删除对话"]')
            .first()
            .click();
          await delay(280);
          const after = await doc(page);
          await note("cleared", [
            after.id === before.id,
            before.nodes.length,
            after.nodes.length,
            JSON.stringify(before.nodes) === JSON.stringify(after.nodes),
            await page.getByRole("group", { name: "本轮交付物" }).count(),
          ]);
        },
        true,
      );
    } else if (branch === "mapping") {
      src = src.replace(
        "// Open Sketch Reconstruct Modal",
        "let prev=await doc(page); // Open Sketch Reconstruct Modal",
      );
      const left = src.indexOf(
        'await sketchDialog.getByRole("radio", { name: "严格映射组件实例" })',
      );
      const right = src.indexOf("// Inspect reconstructed", left);
      assert.ok(left > 0 && right > left);
      const block = async () => {
        for (const source of ["竞品截图高保真重构", "白板/草图语义成稿"]) {
          for (const policy of [
            "严格映射组件实例",
            "组件库与原生自定义模块混排",
          ]) {
            if (!(await sketchDialog.isVisible())) {
              await button("截图或草图逆向重构").click();
              await sketchDialog.waitFor();
              await sketchDialog
                .locator('input[type="file"][accept*="image/png"]')
                .setInputFiles(sketchPngPath);
              await sketchDialog
                .getByLabel("优先映射至指定组件库")
                .selectOption(acmeOptVal);
            }
            await sketchDialog
              .getByRole("radio", { name: source, exact: true })
              .click();
            await sketchDialog
              .getByRole("radio", { name: policy, exact: true })
              .click();
            await sketchDialog
              .getByLabel("重构补充说明")
              .fill("请使用 @acme/ui 的 Badge 与 ActionCard，保留标题和间距。");
            const before = prev;
            const heading = canvas.getByText("截图逆向重构面板", {
              exact: true,
            });
            const n = await heading.count();
            await sketchDialog
              .getByRole("button", { name: "开始重构到画布" })
              .click();
            await sketchDialog.waitFor({ state: "hidden" });
            await heading.nth(n).waitFor({ timeout: 22000 });
            await delay(650);
            const after = await doc(page);
            prev = after;
            const extra = after.nodes.filter(
              (x) => !before.nodes.find((y) => y.id === x.id),
            );
            const layers = extra.map((x) => [
              x.name,
              x.type,
              extra.findIndex((y) => y.id === x.parentId),
              x.style.x,
              x.style.y,
              x.style.gap,
              x.text,
              x.instance ?? x.componentInstance ?? x.libraryId ?? null,
            ]);
            await note(source + " " + policy, [
              acmeOptVal,
              state.chatCalls.some((x) => x.hasImagePart),
              layers,
            ]);
            await snap(
              page,
              "mapping-" + Object.keys(result.observations).length,
            );
          }
        }
      };
      src =
        src.slice(0, left) +
        "await (" +
        block.toString() +
        ")();return;" +
        src.slice(right);
    } else if (branch === "history") {
      inject(
        "// STEP 6:",
        async () => {
          const fileBtn = page
            .getByRole("button", { name: "下载可编辑设计稿" })
            .last();
          await note(
            "card",
            await page
              .getByRole("group", { name: "本轮交付物" })
              .allInnerTexts(),
          );
          const original = (await fileBtn.isVisible())
            ? await read(page, fileBtn)
            : null;
          const node = canvas
            .locator(".design-node[data-node-type=button]", {
              hasText: "查看详情",
            })
            .last();
          await node.dblclick();
          await delay(250);
          await note(
            "editing",
            await page.evaluate(() => [
              document.activeElement.tagName,
              document.activeElement.isContentEditable,
            ]),
          );
          await page.keyboard.press("Meta+a");
          await page.keyboard.insertText("手改购买按钮");
          await page.keyboard.press("Escape");
          await delay(300);
          const current = await doc(page);
          await note(
            "manual",
            current.nodes
              .filter((n) => n.text.includes("手改"))
              .map((n) => n.text),
          );
          await note(
            "undoControl",
            await page
              .locator('[aria-label*="撤回"],[data-tip*="撤回"]')
              .evaluateAll((els) =>
                els.map((e) => [
                  e.innerText,
                  e.disabled,
                  e.getAttribute("data-tip-desc"),
                ]),
              ),
          );
          if (original) {
            const old = await read(page, fileBtn);
            await note("frozen", [
              JSON.stringify(old.nodes) === JSON.stringify(original.nodes),
              old.nodes.filter((n) => n.text === "查看详情").length,
            ]);
          }
          await snap(page);
        },
        true,
      );
    } else {
      src = src.replace(
        "const toggle3Dir =",
        "const initialDoc=await doc(page); const toggle3Dir =",
      );
      inject(
        "// Open Visual Style Sliders",
        async () => {
          const label = {
            all: "全部保留方案",
            discard: "取消探索方案",
            adopt: "采用选中方案",
          }[branch];
          await exploreBar.getByRole("button", { name: label }).click();
          await exploreBar.waitFor({ state: "hidden" });
          await delay(250);
          const after = await doc(page);
          const originalIntact = initialDoc.nodes.every(
            (n) =>
              JSON.stringify(n) ===
              JSON.stringify(after.nodes.find((m) => m.id === n.id)),
          );
          await note("roots", [
            count(initialDoc),
            count(after),
            originalIntact,
          ]);
          await note(
            "selection",
            await page
              .locator(
                ".design-node.selected, .design-node.is-selected, [data-layer-id].selected, [data-layer-id][aria-selected=true]",
              )
              .evaluateAll((els) => els.map((e) => e.innerText.slice(0, 50))),
          );
          await snap(page);
          if (branch !== "discard") {
            await canvas.focus();
            await page.keyboard.press("Meta+z");
            await delay(230);
            const undo = await doc(page);
            await note("undo", [
              count(undo),
              JSON.stringify(initialDoc.nodes) === JSON.stringify(undo.nodes),
              await exploreBar.isVisible(),
            ]);
            await snap(page, branch + "-undo");
            await button("撤销").click();
            await delay(300);
            const second = await doc(page);
            await note("undo2", [
              count(second),
              JSON.stringify(initialDoc.nodes) === JSON.stringify(second.nodes),
            ]);
          }
        },
        true,
      );
    }
    async function imageSample(page) {
      const img = page.locator(".image-inspector .image-meta img").first();
      if (!(await img.isVisible())) return null;
      return img.evaluate(async (el) => {
        await el.decode();
        const c = document.createElement("canvas");
        c.width = el.naturalWidth;
        c.height = el.naturalHeight;
        const ctx = c.getContext("2d");
        ctx.drawImage(el, 0, 0);
        return [
          c.width,
          c.height,
          ...[
            [0, 0],
            [c.width / 2, c.height / 2],
          ].map((p) => Array.from(ctx.getImageData(...p, 1, 1).data)),
        ];
      });
    }
    try {
      const run = eval("(" + src + ")");
      await run(launcher);
      await note("finished", true);
    } catch (e) {
      console.error(branch, e.stack?.slice(0, 850));
      process.exitCode = 1;
    } finally {
      await launcher.close();
    }
  }
} finally {
  await browser.close();
}
