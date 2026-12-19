import { assert, run, file, folder } from "./harness.mjs";
import { editImageAsset } from "../../../../../server/image-pipeline.ts";
import { resolve } from "node:path";
await run(
  async ({
    p,
    R,
    D,
    app,
    select,
    selected,
    key,
    fld,
    btn,
    edit,
    open,
    shot,
    tick,
    errors,
    undo,
    version,
  }) => {
    const checks = [],
      report = {
        version,
        url: p.url(),
        viewport: p.viewportSize(),
        width: (await R.boundingBox()).width,
        errors,
        checks,
      };
    const save = async (action, result) => {
      checks.push({ action, result });
      console.log(action, JSON.stringify(result));
      await file("image", report);
    };
    const click = (n, s = R) => btn(n, s).click(),
      value = async (n) => fld(n).inputValue(),
      set = async (n, v) => {
        await edit(fld(n), v);
        assert.equal(await value(n), String(v), n);
      };
    p.setDefaultTimeout(3800);
    const studio = fld("AI 图像工作室");
    let count = 0,
      engine;
    await p.route(
      new URL("/api/agent/images/edit", p.url()).href,
      async (route) => {
        const payload = route.request().postDataJSON();
        assert.equal(payload.mode, "remove_bg");
        const result = await editImageAsset(payload, {
          profile: null,
          fetchImpl: () => assert.fail("No remote provider"),
        });
        count++;
        engine = result.engine;
        await route.fulfill({ json: result });
      },
    );
    await select("image");
    await tick();
    const image = R.locator(".image-meta"),
      title = image.locator("span"),
      img = image.locator("img");
    const fit = fld("图像适配");
    await save("图像填充", {
      initial: await title.innerText(),
      entries: await R.locator(
        ".image-inspector button,.image-inspector input,.image-inspector select",
      ).evaluateAll((es) =>
        es.map((e) => [
          e.getAttribute("aria-label") || e.textContent,
          e.disabled,
        ]),
      ),
    });
    const choose = async (name, kind) => {
      const buffer = Buffer.from(
        await p.evaluate((kind) => {
          const canvas = document.createElement("canvas");
          canvas.width = 240;
          canvas.height = 120;
          const c = canvas.getContext("2d");
          c.fillStyle = "#ffffff";
          c.fillRect(0, 0, 240, 120);
          c.fillStyle = kind === 0 ? "#3988be" : "#e4712b";
          c.fillRect(55, 16, 126, 86);
          c.fillStyle = "#193737";
          c.fillRect(85, 32, 61, 51);
          return canvas.toDataURL("image/png").split(",")[1];
        }, kind),
        "base64",
      );
      const event = p.waitForEvent("filechooser");
      await click("选择图像");
      await (await event).setFiles({ name, mimeType: "image/png", buffer });
      await R.getByText(name, { exact: true }).first().waitFor();
      assert.equal(await title.innerText(), name);
    };
    await choose("blue-panel.png", 0);
    await choose("orange-panel.png", 1);
    await undo();
    assert.equal(await title.innerText(), "blue-panel.png");
    await click("重做", app);
    assert.equal(await title.innerText(), "orange-panel.png");
    await save(
      "更换本地素材",
      "选择蓝色图，再换橙色图。撤销回到蓝色，重做回到橙色",
    );
    for (const mode of ["contain", "fill", "tile", "cover"]) {
      await fit.selectOption(mode);
      assert.equal(await fit.inputValue(), mode);
      if (mode === "tile") {
        await set("图块倍率", 0.5);
        assert.equal(await btn("在画布裁切").count(), 0);
      }
    }
    await set("水平焦点", 32);
    await set("垂直焦点", 61);
    await set("裁切倍率", 1.6);
    await edit(fld("裁切倍率"), 9);
    assert.equal(await value("裁切倍率"), "1.6");
    await edit(fld("水平焦点"), 19, "Escape");
    assert.equal(await value("水平焦点"), "32");
    await save(
      "适配和边界",
      "适应、拉伸、平铺 0.5 倍、填充，焦点 32% / 61%，裁切倍率 1.6，输入 9 回退，Esc 保留 32%",
    );
    const spin = "图像顺时针旋转 90°";
    const angle = async () => (await btn(spin).innerText()).trim();
    const angles = [];
    for (const i of [90, 180, 270, 0, 90]) {
      await click(spin);
      angles.push(await angle());
      assert.equal(await angle(), i + "°");
    }
    await save("顺时针旋转", angles);
    await open(R.locator(".image-adjustments"));
    await click("高级调色");
    const neutral = btn("重置图像调色");
    assert.ok(await neutral.isDisabled());
    const basic = ["图像不透明度", "亮度", "对比度", "饱和度"],
      advanced = ["曝光", "色温", "色调", "高光", "阴影"];
    const state = async () =>
      Object.fromEntries(
        await Promise.all(
          [...basic, ...advanced].map(async (n) => [n, await value(n)]),
        ),
      );
    for (const [i, n] of basic.entries()) await set(n, [68, 115, 130, 85][i]);
    for (const [i, n] of advanced.entries()) {
      await fld(n).press(i % 2 ? "ArrowLeft" : "ArrowRight");
      assert.equal(await value(n), i % 2 ? "-1" : "1", n);
    }
    await fld("色调").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot("image-tone");
    const adjusted = await state();
    await neutral.click();
    const reset = await state();
    assert.equal(await angle(), "90°");
    assert.equal(reset.图像不透明度, "68");
    for (const n of basic.slice(1)) assert.equal(reset[n], "100");
    for (const n of advanced) assert.equal(reset[n], "0");
    await undo();
    assert.deepEqual(await state(), adjusted);
    await save("调色和重置", {
      adjusted,
      reset,
      rotation: await angle(),
      undo: true,
    });
    const dragTone = async (name, cancel) => {
      const slider = fld(name);
      await slider.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await tick();
      const r = await slider.boundingBox();
      await p.mouse.move(r.x + r.width * 0.5, r.y + r.height / 2);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * 0.72, r.y + r.height / 2, {
        steps: 6,
      });
      const draft = await value(name);
      if (cancel) {
        await key("Escape");
        await p.mouse.move(r.x + r.width * 0.23, r.y + r.height / 2, {
          steps: 7,
        });
      }
      const beforeRelease = await value(name);
      await p.mouse.up();
      await tick();
      return { draft, beforeRelease, final: await value(name) };
    };
    const adjustments = [];
    for (const name of advanced) {
      const cancelled = await dragTone(name, true);
      assert.notEqual(cancelled.draft, adjusted[name]);
      assert.equal(
        cancelled.final,
        adjusted[name],
        name + " Esc 后继续移动不能写入",
      );
      const committed = await dragTone(name, false);
      assert.equal(committed.draft, committed.final);
      await undo();
      assert.equal(await value(name), adjusted[name]);
      adjustments.push({ name, cancelled, committed, undo: await value(name) });
    }
    await save("高级调色滑块 Esc 后继续拖动、松手及重新提交撤销", adjustments);
    await click("重置图像调色");
    await set("图像不透明度", 100);
    await click("高级调色");
    await R.locator(".image-adjustments summary").click();
    await p.route(
      new URL("/api/agent/image-providers", p.url()).href,
      (route) =>
        route.request().method() === "GET"
          ? route.fulfill({
              json: { profiles: [], configured: false, activeProfile: null },
            })
          : route.abort(),
    );
    await click("配置生图服务");
    await D.waitFor();
    await D.getByText(/尚未配置生图插件/).waitFor();
    const config = "打开未配置服务对话框，Esc 返回，不保存";
    await key("Escape");
    await D.waitFor({ state: "hidden" });
    assert.deepEqual(await selected(), ["image"]);
    const ratios = fld("生图纵横比"),
      opts = await ratios
        .locator("option")
        .evaluateAll((es) => es.map((e) => e.value));
    for (const r of opts) {
      await ratios.selectOption(r);
      assert.equal(await ratios.inputValue(), r);
    }
    await edit(fld("AI 生图或换背景提示词"), "本地临时测试");
    assert.ok(await btn("AI 生图").isDisabled());
    assert.ok(await btn("换背景").isDisabled());
    assert.ok(await btn("去背抠图").isEnabled());
    assert.ok((await studio.innerText()).includes("去背可离线使用"));
    await save("未配置服务", {
      config,
      opts,
      disabled: ["AI 生图", "换背景"],
      active: "去背抠图",
    });
    const readAlpha = async () =>
      img.evaluate(async (e) => {
        await e.decode();
        const c = document.createElement("canvas");
        c.width = e.naturalWidth;
        c.height = e.naturalHeight;
        const ctx = c.getContext("2d");
        ctx.drawImage(e, 0, 0);
        return [
          ctx.getImageData(1, 1, 1, 1).data[3],
          ctx.getImageData(120, 60, 1, 1).data[3],
        ];
      });
    const original = await readAlpha();
    assert.deepEqual(original, [255, 255]);
    await click("去背抠图");
    await R.getByText(/已使用本地前景边缘抠图/).waitFor();
    assert.equal(engine, "local-alpha-matting");
    assert.equal(count, 1);
    const alpha = await readAlpha();
    assert.equal(alpha[0], 0);
    assert.ok(alpha[1] > 200);
    await btn("去背抠图").evaluate((el) =>
      el.scrollIntoView({ block: "center" }),
    );
    await shot("image-offline");
    const noteStyle = () =>
      studio.locator(".is-success span").evaluate((el) => {
        let layer = el;
        while (
          layer &&
          getComputedStyle(layer).backgroundColor === "rgba(0, 0, 0, 0)"
        )
          layer = layer.parentElement;
        const bg = getComputedStyle(layer).backgroundColor,
          fg = getComputedStyle(el).color;
        const luminance = (rgb) =>
          rgb
            .match(/\d+/g)
            .slice(0, 3)
            .map((n) => Number(n) / 255)
            .map((v) =>
              v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
            )
            .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const a = luminance(bg),
          b = luminance(fg);
        return {
          bg,
          fg,
          font: getComputedStyle(el).fontSize,
          contrast: Number(
            ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2),
          ),
        };
      });
    const dark = await noteStyle();
    await click("切换浅色主题", app);
    await tick();
    await shot("image-offline-light");
    const light = await noteStyle();
    await click("切换深色主题", app);
    await tick();
    await save("去背提示文字对比度", { light, dark });
    await undo();
    assert.deepEqual(await readAlpha(), original);
    assert.equal(await studio.locator(".is-success").count(), 0);
    await save("离线抠图", {
      transport:
        "拦截 /api/agent/images/edit，调用项目 editImageAsset，profile=null，禁用网络",
      engine,
      alphaSamples: "边角与中心",
      original,
      alpha,
      undo: true,
      successCleared: true,
    });
    await click("移除图像");
    assert.equal(await image.count(), 0);
    await click("AI 生图到当前图层");
    assert.ok(await btn("去背抠图").isDisabled());
    await click("AI 生图到当前图层");
    await undo();
    assert.equal(await title.innerText(), "orange-panel.png");
    await save("移除图像", "无图片时工作台的去背不可用，撤销恢复橙色图片");
    await choose("blue-panel.png", 0);
    await select("image");
    await set("X", 200);
    await set("Y", 560);
    await key("Shift+2");
    await tick();
    const overlay = fld("画布裁切", app);
    const crop = async () => {
      await click("在画布裁切");
      await overlay.waitFor();
      await tick();
    };
    const xy = async () => [
      await value("水平焦点"),
      await value("垂直焦点"),
      await value("裁切倍率"),
    ];
    await set("裁切倍率", 1.5);
    await crop();
    const handles = await overlay
      .locator("[data-crop-handle]")
      .evaluateAll((es) => es.map((e) => e.dataset.cropHandle));
    assert.equal(handles.length, 8);
    const start = await xy();
    await btn("在画布裁切").evaluate((el) =>
      el.scrollIntoView({ block: "center" }),
    );
    await tick();
    await p.screenshot({ path: resolve(folder, "image-crop.png") });
    const dragCrop = async (handle, center = false, cancel = false) => {
      const target =
        handle === "pan"
          ? overlay
          : overlay.locator('[data-crop-handle="' + handle + '"]');
      const r = await target.boundingBox(),
        b = await overlay.boundingBox(),
        cx = r.x + r.width / 2,
        cy = r.y + r.height / 2;
      const dx =
        handle === "pan"
          ? b.width / 10
          : handle.includes("e")
            ? b.width / 8
            : handle.includes("w")
              ? -b.width / 8
              : 0;
      const dy =
        handle === "pan"
          ? b.height / 10
          : handle.includes("s")
            ? b.height / 8
            : handle.includes("n")
              ? -b.height / 8
              : 0;
      await p.mouse.move(cx, cy);
      if (center) await p.keyboard.down("Alt");
      await p.mouse.down();
      await p.mouse.move(cx + dx, cy + dy, { steps: 7 });
      const draft = await xy();
      assert.notDeepEqual(draft, start, handle);
      if (cancel) {
        await key("Escape");
        await p.mouse.move(cx + dx * 1.5, cy + dy * 1.5, { steps: 4 });
      }
      await p.mouse.up();
      if (center) await p.keyboard.up("Alt");
      if (!cancel) await key("Enter");
      assert.equal(await overlay.count(), 0);
      const after = await xy();
      assert.deepEqual(after, cancel ? start : draft);
      if (!cancel) {
        await undo();
        assert.deepEqual(await xy(), start);
      }
      assert.deepEqual(await selected(), ["image"]);
      await save("裁切 " + handle, {
        center,
        cancel,
        start,
        draft,
        after,
        restored: await xy(),
      });
    };
    await dragCrop("pan", false, true);
    for (const h of ["pan", ...handles]) {
      await crop();
      await dragCrop(h);
    }
    await crop();
    await dragCrop("se", true);
    await crop();
    await dragCrop("nw", false, true);
    await crop();
    await key("Shift+ArrowRight");
    await key("ArrowUp");
    await key("=");
    await key("Enter");
    const stepped = await xy();
    assert.deepEqual(stepped, ["60", "49", "1.6"]);
    for (let i = 0; i < 3; i++) await undo();
    assert.deepEqual(await xy(), start);
    await crop();
    await overlay.dblclick();
    assert.equal(await overlay.count(), 0);
    await save("键盘与双击完成", { stepped, restored: await xy() });
    assert.equal(await studio.locator(".is-success").count(), 0);
  },
  1240,
  616,
);
