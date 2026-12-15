import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const source = resolve("tmp/ui-238/canvas");
const image = async (p, ext, color) => ({
  name: "tile." + ext,
  mimeType: "image/" + ext,
  buffer: Buffer.from(
    ext === "gif"
      ? "R0lGODlhAgABAIAAAAAAAP///ywAAAAAAgABAAACAkQKADs="
      : await p.evaluate(
          ({ color, ext }) => {
            const c = document.createElement("canvas");
            c.width = 96;
            c.height = 48;
            const g = c.getContext("2d");
            g.fillStyle = color;
            g.fillRect(0, 0, 96, 48);
            return c.toDataURL("image/" + ext).split(",")[1];
          },
          { ext, color },
        ),
    "base64",
  ),
});
export default (test) => {
  test("03.07-R04", async ({
    load,
    board,
    preset,
    p,
    stage,
    center,
    layer,
    native,
    check,
    note,
    finish,
    reopen,
    near,
    gap,
    snap,
    settle,
  }) => {
    await load([board("A", { rotation: 30, width: 480, height: 360 })]);
    await preset(100);
    const [cx, cy] = await center(layer("A"));
    const entries = [];
    for (const [i, ext] of ["jpeg", "webp", "gif"].entries()) {
      const { name, mimeType, buffer } = await image(p, ext, "#169643");
      const x = Math.round(cx + (i - 1) * 107),
        y = Math.round(cy);
      await stage.evaluate(
        (el, { name, mimeType, b64, x, y }) => {
          const data = new DataTransfer();
          data.items.add(
            new File(
              [Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))],
              name,
              { type: mimeType },
            ),
          );
          el.dispatchEvent(
            new DragEvent("drop", {
              bubbles: true,
              cancelable: true,
              dataTransfer: data,
              clientX: x,
              clientY: y,
            }),
          );
        },
        { name, mimeType, b64: buffer.toString("base64"), x, y },
      );
      await stage
        .locator('.design-node[data-node-type="rectangle"]')
        .nth(i)
        .waitFor({ state: "attached" });
      const n = (await native()).nodes.at(-1);
      const a = Math.PI / 6,
        dx = x - cx,
        dy = y - cy,
        expected = [
          240 + dx * Math.cos(a) + dy * Math.sin(a),
          180 - dx * Math.sin(a) + dy * Math.cos(a),
        ];
      const actual = [n.style.x, n.style.y];
      note(ext, {
        expected,
        actual,
        parent: n.parentId,
        w: n.style.width,
        h: n.style.height,
      });
      check(n.parentId, "A");
      near(actual[0], expected[0]);
      near(actual[1], expected[1]);
      near(n.style.width / n.style.height, 2, 0.01);
      entries.push([n.id, n.style.x, n.style.y]);
    }
    await reopen();
    const reopened = (await native()).nodes
      .slice(1)
      .map((n) => [n.id, n.style.x, n.style.y]);
    check(reopened, entries);
    await finish(
      "将 JPEG、WebP、GIF 拖到 30° 画板三个点，逆旋转后坐标误差均 ≤1 px，宽高比均 2:1，重开后 ID 与位置一致。",
    );
  });
  test("04.14-R05", async ({
    load,
    p,
    select,
    click,
    panel,
    label,
    input,
    layer,
    native,
    note,
    check,
    finish,
    gap,
    snap,
    settle,
  }) => {
    await load();
    await select("B");
    const insert = async (color) => {
      const [chooser] = await Promise.all([
        p.waitForEvent("filechooser"),
        click("选择图像"),
      ]);
      await chooser.setFiles(await image(p, "png", color));
      await layer("B").locator("img").first().waitFor();
      await settle(200);
    };
    await insert("#dd5566");
    for (const fit of ["contain", "fill", "cover"]) {
      await label("图像适配").selectOption(fit);
      const actual = await layer("B")
        .locator("img")
        .first()
        .evaluate((e) => getComputedStyle(e).objectFit);
      note(fit, actual);
      check(actual, fit);
    }
    await input("水平焦点", 75);
    await panel.getByText("图像调色", { exact: true }).click();
    await input("图像不透明度", 65);
    await panel
      .locator(".image-inspector")
      .getByRole("button", { name: "顺时针旋转 90°" })
      .click();
    const read = async () => (await native()).nodes[1].image;
    const first = await read();
    await label("图像不透明度").scrollIntoViewIfNeeded();
    await snap("04.14-R05-before");
    await insert("#226699");
    const changed = await read();
    if (!(await label("图像不透明度").isVisible()))
      await panel.getByText("图像调色", { exact: true }).click();
    await label("图像不透明度").scrollIntoViewIfNeeded();
    await snap("04.14-R05-after");
    await click("移除图像");
    check(await read(), undefined);
    await click("撤销");
    const restored = await read();
    note("replace", { first, changed, restored });
    check(first.assetId !== changed.assetId, true);
    check(changed, restored);
    check(first.x, 75);
    check(first.opacity, 0.65);
    if (
      changed.x !== first.x ||
      changed.opacity !== first.opacity ||
      changed.rotation !== first.rotation
    )
      return gap(
        "75% 水平焦点、65% 不透明度并旋转 90° 后更换图像，变为焦点 " +
          changed.x +
          "%、不透明度 " +
          (changed.opacity ?? 1) * 100 +
          "%、旋转 " +
          (changed.rotation ?? 0) +
          "°。移除再撤销只恢复换图后的值。",
        "换图丢失焦点与不透明度",
      );
    await finish(
      "三种适配实际 object-fit 正确，水平焦点 75%、不透明度 65%、旋转 90° 在换图、移除再撤销后保留。",
    );
  });
  test("04.13-R06", async ({
    p,
    load,
    board,
    txt,
    select,
    click,
    label,
    layer,
    note,
    check,
    finish,
    reopen,
    part,
    gap,
    snap,
    settle,
  }) => {
    // Prepare independent test resources locally, no distribution of font binaries.
    execFileSync("python3", [
      "-c",
      `
import os,sys
from fontTools.ttLib import TTFont,TTCollection
from fontTools.subset import Subsetter
os.chdir(sys.argv[1])
def sample(name):
 f=TTFont('/System/Library/Fonts/Supplemental/'+name)
 s=Subsetter();s.populate(text="Hello ABCXYZ");s.subset(f)
 return f
sample('STIXGeneral.otf').save('sample.otf')
for ext,names in [('ttc',['Arial.ttf','Arial Bold.ttf']),('otc',['STIXGeneralItalic.otf','STIXGeneralBolIta.otf'])]:
 c=TTCollection();c.fonts=[sample(n) for n in names];c.save('sample.'+ext)
for ext,name in [('woff','Arial Italic.ttf'),('woff2','Arial Bold Italic.ttf')]:
 f=sample(name);f.flavor=ext;f.save('sample.'+ext)
`,
      source,
    ]);
    const formats = ["otf", "ttc", "otc", "woff", "woff2"];
    await load([
      board("A", { height: 500 }),
      ...formats.map((id, i) => txt(id, { y: 25 + i * 85, fontWeight: 550 })),
    ]);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const font = async (id) => {
      await p.evaluate(() => document.fonts.ready);
      const root = await cdp.send("DOM.getDocument");
      const { nodeId } = await cdp.send("DOM.querySelector", {
        nodeId: root.root.nodeId,
        selector: '[data-node-id="' + id + '"]',
      });
      return (await cdp.send("CSS.getPlatformFontsForNode", { nodeId })).fonts;
    };
    const used = [];
    for (const id of formats) {
      await select(id);
      const [picker] = await Promise.all([
        p.waitForEvent("filechooser"),
        click("导入字体"),
      ]);
      await picker.setFiles(source + "/sample." + id);
      if (["ttc", "otc"].includes(id)) {
        const face = label("选择字体集字面");
        await face.waitFor();
        note(id + " options", await face.locator("option").allTextContents());
        await face.selectOption("1");
      }
      await settle(550);
      const name = await label("文件字体").inputValue();
      const fonts = await font(id);
      note(id, { name, fonts });
      used.push([id, name, fonts]);
    }
    await reopen();
    for (const [id, name, fonts] of used) {
      await select(id);
      check(await label("文件字体").inputValue(), name);
      const reopened = await font(id);
      note("reopen " + id, reopened);
      check(reopened, fonts);
    }
    if (
      used.some(
        ([, name, fonts]) =>
          !name || !fonts.length || !fonts.every((f) => f.isCustomFont),
      )
    )
      return part(
        "依次导入 OTF、TTC、OTC、WOFF、WOFF2，集合选第二字面。记录文件字体和重开结果，部分未获得实际字形来源，不能按选择值认定渲染通过。",
      );
    await finish(
      "五种格式导入，TTC、OTC 均选第二个字面。重开后每层的字体 ID 和 Chrome 报告的实际嵌入字体及字形数量逐项一致。",
    );
  });
};
