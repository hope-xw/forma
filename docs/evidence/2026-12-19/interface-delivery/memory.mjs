import { observeUiIcons } from "../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url));
const b = await launchQaBrowser("chromium");
const p = await b.newPage({
  viewport: { width: 1380, height: 768 },
  colorScheme: "light",
});
const save = await observeUiIcons(p.context(), "agent-memory");
const cases = [];
const button = (name, scope = p) =>
  scope.getByRole("button", { name, exact: true }).first();
async function click(name, scope) {
  await button(name, scope).click();
  await p.waitForTimeout(185);
  cases.push(name);
}
p.setDefaultTimeout(5500);
try {
  await p.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5340/")
      .href,
  );
  await p
    .locator('[data-testid="design-file-input"]')
    .setInputFiles(dir + "../inspector/inspector.forma.json");
  await p.locator("[data-layer-id=frame] .layer-main").first().click();
  await click("AI 设计助手");
  await click("历史需求档案");
  const drawer = p.getByRole("region", { name: "项目历史需求档案" });
  await click("归档当前画板", drawer);
  await drawer.getByText(/已归档/).waitFor();
  await click("置顶", drawer);
  assert.equal(
    await button("取消置顶", drawer).getAttribute("aria-pressed"),
    "true",
  );
  await drawer.screenshot({ path: dir + "archive.png" });
  await click("取消置顶", drawer);
  assert.equal(
    await button("置顶", drawer).getAttribute("aria-pressed"),
    "false",
  );
  const search = drawer.getByLabel("搜索历史需求档案");
  await search.fill("没有这条记录");
  await drawer.getByText(/没有匹配/).waitFor();
  await search.fill("");
  await button("置顶", drawer).waitFor();
  await click("关闭设计记忆");
  await click("引用组件、变量、样式、画板或历史需求");
  const picker = p.getByRole("dialog", { name: "引用设计元素" });
  const tabs = picker.getByRole("tab");
  for (const tab of await tabs.all()) {
    await tab.click();
    await p.waitForTimeout(160);
    const text = await tab.innerText();
    cases.push([text, await picker.getByRole("option").count()]);
    if (text.includes("画板"))
      await picker.screenshot({ path: dir + "mentions.png" });
  }
  await picker.getByRole("tab", { name: "历史需求" }).click();
  await picker.getByRole("option").first().click();
  const remove = p.getByRole("button", { name: /^移除引用 / }).first();
  cases.push(await remove.getAttribute("aria-label"));
  await remove.click();
  assert.equal(await remove.count(), 0);
  writeFileSync(dir + "memory.json", JSON.stringify(cases, null, 2) + "\n");
  console.log(cases);
} catch (err) {
  console.log(cases);
  console.log(
    await p
      .locator("body")
      .innerText()
      .then((s) => s.slice(-340)),
  );
  throw err;
} finally {
  await b.close();
  save();
}
