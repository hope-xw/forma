import assert from "node:assert/strict";
const multi = {
  empty: [],
  mixed: ["rectangle", "text"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
};
export default async function matrix(
  { p, panel, b, f, pick, sel, edit, snap, save, doc },
  rows,
  report,
) {
  const press = async (n) => {
    const el = typeof n === "string" ? b(n, panel) : n;
    assert.ok(await el.isEnabled());
    await el.press("Enter");
  };
  const changed = new Map();
  const limit = Number(process.env.SAMPLE || rows.length),
    offset = Number(process.env.OFFSET || 0);
  const cases = rows.slice(offset, offset + limit);
  for (const [id, label] of cases) {
    const expected = multi[id] ?? [id];
    for (const [i, target] of expected.entries()) await pick(target, i > 0);
    const selected = await p
      .locator(".layer-row.active")
      .evaluateAll((els) => els.map((e) => e.dataset.layerId));
    assert.deepEqual(selected.sort(), expected.slice().sort(), id);
    if (expected.length !== 1) {
      assert.equal(await panel.locator(".prototype-panel fieldset").count(), 0);
      report(id, label, await panel.locator(".prototype-empty").innerText());
      continue;
    }
    const data = doc.nodes.find((n) => n.id === id),
      before = data.interaction ?? {};
    const input = data.control;
    const n = doc.nodes.indexOf(data);
    const base = panel.locator(".prototype-rule").first();
    if (data.locked) {
      for (const field of ["条件变量", "需要联网", "触发方式"])
        assert.ok(await f(field).isDisabled());
      for (const ctl of ["添加交互", "添加动作", "管理原型变量"])
        assert.ok(await b(ctl).isDisabled());
      await press("交互");
      await press("交互");
      report(id, label, "检查三字段及三按钮禁用，可折叠");
      continue;
    }
    const obs = {};
    assert.equal(await panel.locator(".prototype-composer").count(), 0);
    if (await f("流程名称").count()) {
      await edit("流程名称", "撤回", "Escape");
      assert.equal(await f("流程名称").inputValue(), "");
      await edit("流程名称", "演示" + n);
      obs.flow = await f("流程名称").inputValue();
      assert.equal(obs.flow, "演示" + n);
    }
    if (await f("溢出滚动").count()) {
      for (const opt of ["vertical", "horizontal", "both", ""])
        await sel("溢出滚动", opt);
      obs.scroll = ["vertical", "horizontal", "both", ""];
    }
    const triggers =
      input?.kind === "progress"
        ? ["delay", "hover"]
        : ["delay", "hover", "click"];
    for (const trig of triggers) {
      await sel("触发方式", trig);
      if (trig === "delay") {
        await edit("延迟毫秒", 1000 + n);
        assert.equal(await f("延迟毫秒").inputValue(), String(1000 + n));
      }
    }
    obs.triggers = triggers;
    await sel("条件变量", "qty");
    await sel("比较方式", "greater");
    await edit(f("值", base.locator(".prototype-test")), n);
    if (!(await f("需要联网").isChecked())) await f("需要联网").check();
    assert.ok(await base.getByText(/需联网且满足变量条件/).isVisible());
    obs.test = { qty: n, operator: "greater", requiresOnline: true };
    const initLength = before.actions?.length ?? 0;
    const maker = async (key, action) => {
      const group = base.locator('[data-branch="' + key + '"]'),
        count = await group.locator(".prototype-action").count();
      await press(group.locator(".prototype-add-action"));
      await sel("新动作类型", action.kind);
      const dest = action.target ?? action.variable ?? action.url;
      if (dest) {
        assert.ok(await b("确认添加").isDisabled());
        if (action.kind === "openLink") await edit("新动作链接", dest, null);
        else await sel("新动作目标", dest);
      }
      if ("value" in action) await edit("新动作值", action.value);
      await press("确认添加");
      const t = group.locator(".prototype-action").nth(count);
      assert.equal(await f("动作类型", t).inputValue(), action.kind);
      if (dest)
        assert.equal(
          await f(
            action.url ? "链接地址" : action.variable ? "目标变量" : "动作目标",
            t,
          ).inputValue(),
          dest,
        );
      if ("value" in action)
        assert.equal(await f("值", t).inputValue(), String(action.value));
      return t;
    };
    const inputVar =
      !input || input.kind === "button" || typeof input.value === "boolean"
        ? "stock"
        : typeof input.value === "string"
          ? "note"
          : "qty";
    const ref = id === "column" ? "row" : "column";
    const primary = [
      { kind: "navigate", target: ref },
      { kind: "overlay", target: "grid", position: "center" },
      { kind: "scrollTo", target: id === "text" ? "rectangle" : "text" },
      { kind: "control", target: "control-stepper", value: n },
      { kind: "input", variable: inputVar },
      { kind: "toggle", variable: "ready" },
    ];
    const other = [
      { kind: "set", variable: "note", value: "回退-" + id },
      { kind: "openLink", url: "https://example.invalid/" + id },
      { kind: "close" },
      { kind: "back" },
      { kind: "reset" },
    ];
    for (const a of primary) await maker("actions", a);
    for (const a of other) await maker("otherwise", a);
    const group = base.locator('[data-branch="actions"]');
    const last = group.locator(".prototype-action").last();
    await press(b("上移动作", last));
    assert.equal(await f("动作类型", last).inputValue(), "input");
    await press(
      b("下移动作", group.locator(".prototype-action").nth(initLength + 4)),
    );
    assert.equal(await f("动作类型", last).inputValue(), "toggle");
    await press(group.locator(".prototype-disclosure"));
    assert.equal(await group.locator(".prototype-action").count(), 0);
    await press(group.locator(".prototype-disclosure"));
    obs.order = ["toggle ↑", "toggle ↓", "折叠", "展开"];
    await f("需要联网").uncheck();
    await f("条件变量").selectOption("");
    await b("取消").press("Escape");
    assert.equal(await f("条件变量").inputValue(), "qty");
    await f("需要联网").check();
    obs.cancel = "删除备用分支前 Esc 保留";
    const extraN = (data.interactions?.length ?? 0) + 2;
    await press("添加交互");
    await sel("新交互触发方式", "delay");
    await edit("新交互延迟毫秒", 900 + n);
    await sel("新动作类型", "navigate");
    await sel("新动作目标", ref);
    await sel("新动作目标", "guides");
    await press("确认添加");
    assert.equal(
      await f("交互 " + extraN + " 动作目标").inputValue(),
      "guides",
    );
    obs.extra = { trigger: "delay", delayMs: 900 + n, target: "guides" };
    await press("添加交互 " + extraN + " 动作");
    await sel("新动作类型", "openLink");
    await edit("新动作链接", "https://example.invalid/cancel", "Escape");
    assert.equal(await f("交互 " + extraN + " 动作类型").count(), 1);
    assert.ok(
      await panel.evaluate((el) => el.scrollWidth <= el.clientWidth),
      id + " overflow",
    );
    obs.main = primary;
    obs.otherwise = other;
    changed.set(id, { n, primary, other, obs });
    report(
      id,
      label,
      obs,
      ["control-slider", "instance-normal"].includes(id)
        ? await snap("matrix-" + id)
        : undefined,
    );
  }
  const result = await save();
  for (const [id, { n, primary, other, obs }] of changed) {
    const node = result.nodes.find((n) => n.id === id),
      r = node.interaction;
    assert.deepEqual(r.actions.slice(-6), primary, id + " 主动作");
    assert.deepEqual(r.otherwise.slice(-5), other, id + " 备用动作");
    assert.deepEqual(
      r.condition,
      { variable: "qty", operator: "greater", value: n },
      id + " 条件",
    );
    assert.equal(r.delayMs, 1000 + n, id + " 延迟");
    assert.equal(r.requiresOnline, true, id + " 联网");
    const extras = doc.nodes.find((n) => n.id === id).interactions ?? [];
    assert.deepEqual(node.interactions.slice(0, -1), extras, id + " 原有交互");
    assert.equal(
      node.interactions.at(-1).delayMs,
      obs.extra.delayMs,
      id + " 新增延迟",
    );
    assert.equal(
      node.interactions.at(-1).actions[0].target,
      "guides",
      id + " 新增目标",
    );
    if (obs.flow) assert.equal(r.flow, obs.flow);
  }
  report(
    "saved",
    "下载 .forma 并按图层 ID 读回两分支、条件、延迟、目标与起点",
    { matched: changed.size },
  );
}
