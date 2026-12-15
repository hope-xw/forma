// Merge the saved, independently reproducible receipts. No inference for a missing receipt.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const D = "docs/evidence/2026-12-14/ui-audit/recheck/delivery";
const read = (f) => JSON.parse(readFileSync(D + "/" + f + ".json"));
const base = Object.keys(read("../baseline")).filter((k) =>
    /^0[67]\.|^08\.(16-R04|17-R03|19-R0[45]|20-R0[45]|21-R0[45]|22-R0[34])$/.test(
      k,
    ),
  ),
  out = {};
for (const id of base)
  if (existsSync(D + "/" + id + ".json")) out[id] = read(id).result;
const proof = "scripts/check-follow-delivery-existing.mjs ";
const engines = ["chromium", "webkit", "firefox"];
for (const e of engines) {
  const m = read(e + "/motion");
  assert.equal(m.samples.length, 11);
  for (const s of m.samples) {
    assert.equal(s.reverseState, s.to);
    assert.equal(s.back.at(-1).active, 0);
    assert.notEqual(s.back.at(-1).state, s.to);
    assert.ok(s.back.some((f) => Math.abs(f.duration - 124.04) < 0.1));
    assert.ok(
      s.back.some(
        (f) => f.fill !== s.frames.at(-1).fill && f.fill !== s.back.at(-1).fill,
      ),
    );
  }
}
out["06.05-R03"] = {
  state: "通过",
  proof: proof + "motion · chromium / webkit / firefox 下的 motion.json",
  result:
    "导入并核对 SDS 原稿 SHA-256，隔离渲染 11 个源实例。Chrome、WebKit、Firefox 各 11 组正反向均采到 124.04 ms 弹簧与中间色，反向回互补状态，部分起始悬停态回常态。",
};
const scroll = read("mobile-editor");
assert.deepEqual(
  Object.values(scroll).map((x) => Math.round(x.y)),
  [120, 0, 120, 55, 0],
);
out["06.06-R05"] = {
  state: "通过",
  proof: proof + "mobile · mobile-editor.json",
  result:
    "Aura 副本实际尺寸预览，mkt-mobile 纵滚 120，跳到 ws-desktop 为 0，返回 120，继续滚至 55，重启回到 0。",
};
const emu = read("mobile-emulation");
assert.equal(emu.physicalDevices, 0);
out["06.06-R07"] = {
  state: "待验",
  proof: proof + "mobile · mobile-emulation.json / devices.json",
  result:
    "xctrace 与 adb 未列出在线的 iPhone 和 Android 真机。5 个工程构建后分别用 Chromium（" +
    emu.profiles.chromium.profile +
    "）与 WebKit（" +
    emu.profiles.webkit.profile +
    "）仿真通过。实体机横竖屏、浏览器返回、软键盘、右缘输入和提交仍需实测。",
};
const agent = read("agent-font");
assert.equal(agent.delivery.writeback, false);
assert.equal(agent.png, 1);
assert.deepEqual(agent.actual.fonts, ["loaded"]);
assert.equal(read("agent-projects").results.length, 5);
out["07.02-R07"] = {
  state: "通过",
  proof: proof + "external · agent-font.json / agent-projects.json",
  result:
    "调用外部代码导出接口，独立构建 5 个工程及深色选区样本。选区归零、背景 RGB 32/39/52，自定义字库 loaded，随包 PNG 可解码；无工程清单且 writeback=false，回写需另取界面工程。",
};
const evidence =
  "scripts/check-follow-delivery-agents.mjs · agent-parallel.log / agent-quality.log";
const contracts = ["parallel", "quality", "budget"].map((key) =>
  readFileSync(D + "/agent-" + key + ".log", "utf8"),
);
for (const report of contracts) assert.match(report, /fail 0/);
for (const [key, result] of Object.entries({
  "08.19-R04":
    "执行计划工具删页与改错连线均遭拒。三页成环后，移空已绑定画板、改错实际跳转都阻断完成，逐一修复才放行。另验先建详情再建首页，预览程序首流程为主画板。",
  "08.19-R05":
    "并行调度合同分别核对 2、3、4 页环路按钮的实际目标 ID，唯一可见可用按钮自动连线；重复、已有动作、分支、跳页与分离环均不新增自动连接。",
  "08.22-R04":
    "重新运行报名原稿的交付校验。四页连线与常规检查均通过时，联系人已提供脱敏号码而确认页写未提供，门禁拒绝并返回两个图层 ID，提示不含号码，原稿不变；手动同步已有脱敏值后放行。",
}))
  out[key] = { state: "通过", proof: evidence, result };
for (const key of ["08.20-R04", "08.20-R05", "08.21-R04", "08.22-R03"])
  if (out[key]) out[key].proof += " · " + evidence;
console.log(
  Object.keys(out).length,
  base.filter((k) => !out[k]),
);
writeFileSync(
  D + "/results.json",
  JSON.stringify(
    Object.fromEntries(base.filter((k) => out[k]).map((k) => [k, out[k]])),
    null,
    2,
  ) + "\n",
);
