import { randomUUID } from "node:crypto";
// Only send generated transactions to the isolated local Forma session opened by this case.
async function connect(t) {
  const { p, button, click, key, note, check, settle } = t;
  const origin = new URL(p.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    throw Error("Use an isolated loopback QA endpoint");
  const dialog = p.getByRole("dialog", { name: "外部工具集成", exact: true });
  async function settings() {
    await p.getByLabel("文件菜单", { exact: true }).last().click();
    await click("外部工具集成（MCP）…");
    await dialog.waitFor();
  }
  await settings();
  await click("连接外部 Agent");
  const token = await dialog.getByLabel("MCP 会话密钥").inputValue();
  check(token.length > 0, true);
  await key("Escape");
  await dialog.waitFor({ state: "hidden" });
  await settle(700);
  async function rpc(path, method, params = {}) {
    const res = await fetch(origin + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "X-Forma-Client": "Canvas audit",
        "X-A2A-Client": "Canvas audit",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Math.floor(Math.random() * 1e6),
        method,
        params,
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { http: res.status };
    const raw = await res.text();
    const msg = JSON.parse(
      raw.startsWith("data:") || raw.includes("\ndata:")
        ? raw
            .split("\n")
            .filter((l) => l.startsWith("data:"))
            .at(-1)
            .slice(5)
        : raw,
    );
    if (msg.error) return { error: msg.error.message };
    return msg.result;
  }
  const tool = async (name, args = {}) => {
    const r = await rpc("/mcp", "tools/call", { name, arguments: args });
    return r.content
      ? r.isError
        ? { error: r.content[0].text }
        : JSON.parse(r.content[0].text)
      : r;
  };
  const read = () => tool("read_design");
  const first = await read();
  note("connected", {
    rev: first.revision,
    error: first.error,
    http: first.http,
  });
  check(Number.isInteger(first.revision), true);
  const proposal = (name, rev = first.revision) => ({
    baseRevision: rev,
    operations: [
      {
        type: "update",
        id: "B",
        patch: { name },
        ...(name === "unapproved" ? { style: { fill: "#fe0099" } } : {}),
      },
    ],
  });
  const send = async (name) => {
    const r = await rpc("/api/a2a", "message/send", {
      message: {
        messageId: randomUUID(),
        role: "user",
        parts: [
          { kind: "text", text: "在测试稿修改 B 为 " + name },
          {
            kind: "data",
            data: { skill: "refine_artboard", transaction: proposal(name) },
          },
        ],
      },
    });
    note("send", {
      name,
      state: r.status?.state,
      error: r.error,
      http: r.http,
    });
    return r;
  };
  const close = async () => {
    await settings();
    await click("关闭会话");
    await button("连接外部 Agent").waitFor();
    await key("Escape");
    await settle(300);
  };
  const inbox = p.getByRole("dialog", { name: "外部 Agent 任务收件箱" });
  const inboxBtn = button("外部 Agent 任务");
  const open = async () => {
    if (!(await inbox.isVisible())) await inboxBtn.click();
    await inbox.waitFor();
  };
  const accept = p
    .getByRole("button", { name: /采纳到画布|应用到画布/ })
    .first();
  return {
    rpc,
    read,
    first,
    send,
    tool,
    close,
    dialog,
    proposal,
    inbox,
    inboxBtn,
    open,
    accept,
  };
}
async function swap(t) {
  const { click, p, settle } = t;
  await click("新建设计标签页");
  const tabs = p.locator(".workspace-tabbar [role=tab]");
  await tabs.filter({ hasText: "无标题设计" }).first().waitFor();
  await tabs.filter({ hasText: "follow-1" }).first().click();
  await settle(400);
}
export default (test) => {
  test("04.21-R04 04.26-R04", async (t) => {
    const {
      p,
      load,
      select,
      click,
      button,
      check,
      input,
      native,
      label,
      note,
      done,
      settle,
      panel,
      key,
      stage,
      layer,
    } = t;
    await load();
    await select("B");
    await input("导出后缀", "-before");
    const originalPNG = await t.download("导出所选图层");
    const before = await native();
    await click("编辑填充颜色");
    const pop = p.locator(".color-popover:visible");
    await pop.waitFor();
    await swap(t);
    const gone = !(await pop.count());
    await key("Tab");
    const focus = await p.evaluate(() => ({
      visible:
        !!document.activeElement?.getClientRects().length &&
        document.activeElement !== document.body,
      role:
        document.activeElement?.getAttribute("aria-label") ||
        document.activeElement?.outerHTML.slice(0, 90),
    }));
    note("tab switch", { gone, focus });
    await select("B");
    const c = await connect(t);
    await c.send("unapproved");
    await c.accept.waitFor({ timeout: 10000 });
    await settle(180);
    const states = {};
    for (const name of ["宽度", "X", "填充 HEX", "导出后缀", "导出格式"]) {
      const el = panel.getByLabel(name, { exact: true });
      states[name] = (await el.count()) ? await el.isDisabled() : "hidden";
    }
    for (const name of ["添加导出配置", "导出所选图层"]) {
      const el = panel.getByRole("button", { name, exact: true });
      states[name] = (await el.count()) ? await el.isDisabled() : "hidden";
    }
    note("disabled", states);
    const save = button("设计文件");
    const blocked = await save.isDisabled();
    if (!blocked) {
      const current = await native();
      note("before vs during", {
        before: before.nodes[1],
        current: current.nodes[1],
      });
      check(current.nodes, before.nodes);
    }
    const artifact =
      states["导出所选图层"] === false
        ? await t.download("导出所选图层")
        : null;
    const matches =
      !artifact ||
      (artifact.name === originalPNG.name &&
        artifact.bytes.equals(originalPNG.bytes));
    note("static file", {
      original: originalPNG.name,
      actual: artifact?.name,
      sameBytes: artifact?.bytes.equals(originalPNG.bytes),
      preview: await t.css(layer("B"), "backgroundColor"),
    });
    const exportsOk =
      matches &&
      ["导出后缀", "导出格式", "添加导出配置"].every((k) => states[k] === true);
    await done(
      "04.21-R04",
      exportsOk ? "通过" : "未满足",
      "外部改名和改色待审，导出配置" +
        (["导出后缀", "导出格式", "添加导出配置"].every(
          (k) => states[k] === true,
        )
          ? "禁用。"
          : "仍可编辑。") +
        (blocked ? "设计文件下载禁用。" : "下载 .forma 全部节点未改。") +
        (artifact
          ? "静态导出从 " +
            originalPNG.name +
            " 变为 " +
            artifact.name +
            "，PNG 字节" +
            (artifact.bytes.equals(originalPNG.bytes) ? "相同。" : "不同。")
          : "图层导出禁用。"),
      exportsOk ? undefined : "外部提案未采纳就改了导出文件名",
      true,
    );
    const editorOk = ["宽度", "X", "填充 HEX"].every((k) => states[k] === true);
    const valid = gone && focus.visible && editorOk;
    await done(
      "04.26-R04",
      valid ? "通过" : "未满足",
      "开色板切新标签再返回，弹层" +
        (gone ? "已关闭" : "仍残留") +
        "，Tab " +
        (focus.visible ? "落到可见控件" : "未回到可见控件") +
        "，外部提案待采纳时宽度、X 和填充" +
        (editorOk ? "均禁用。" : "未全部禁用。"),
      valid ? undefined : "换标签焦点或外部提案写入保护失效",
      true,
    );
  });
  test("08.09-R03", async (t) => {
    const {
      p,
      load,
      click,
      button,
      check,
      native,
      note,
      finish,
      gap,
      part,
      settle,
      key,
      size,
      snap,
    } = t;
    await load();
    const before = await native();
    const c = await connect(t);
    await c.open();
    await c.inbox.getByText("暂无外部任务").waitFor();
    await click("连接设置");
    await c.dialog.waitFor();
    await key("Escape");
    await settle();
    if (await c.inbox.isVisible()) await click("关闭任务收件箱");
    const tasks = [];
    for (let i = 0; i < 5; i++) {
      const r = await c.send("Task" + i);
      if (r.status?.state !== "input-required") break;
      tasks.push(r);
      await c.accept.waitFor();
      if (i < 4) {
        await c.accept.click();
        await c.accept.waitFor({ state: "hidden" });
        await settle(580);
        c.first.revision = (await c.read()).revision;
      }
    }
    const baseline = await native();
    note("manual accepts", baseline.nodes[1].name);
    await size(1024, 480);
    await settle(450);
    await c.open();
    const reject = c.inbox.getByRole("button", { name: "拒绝", exact: true });
    await reject.first().waitFor();
    const body = c.inbox.locator(".bridge-inbox-body");
    await body.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    await settle(200);
    const bounds = await body.evaluate((e) => [
      e.clientHeight,
      e.scrollHeight,
      e.scrollTop,
    ]);
    const last = reject.last();
    await last.scrollIntoViewIfNeeded();
    const hit = await last.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return e.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    });
    note("last", { bounds, hit, count: await reject.count() });
    await snap("08.09-R03-scroll");
    if (!hit)
      return gap(
        "1024×480 下任务数 " +
          tasks.length +
          "，列表滚到底仍不能命中末条拒绝按钮。",
        "外部收件箱末项不可达",
      );
    await last.click();
    await settle(650);
    if (await reject.count()) {
      await reject.first().click();
      await settle(650);
    }
    const polled = [];
    for (const task of tasks)
      polled.push(
        (await c.rpc("/api/a2a", "tasks/get", { id: task.id })).status?.state,
      );
    note("polled", polled);
    if (await c.inbox.isVisible()) await click("关闭任务收件箱");
    await size(1460, 960);
    await settle();
    check((await native()).nodes, baseline.nodes);
    await c.close();
    const visible = await c.inboxBtn.isVisible();
    note("after disconnect", { visible });
    if (visible) {
      await c.open();
      await click("连接设置");
      await c.dialog.waitFor();
    } else {
      await p.getByLabel("文件菜单", { exact: true }).last().click();
      await click("外部工具集成（MCP）…");
      await button("连接外部 Agent").waitFor();
    }
    if (
      tasks.length !== 5 ||
      bounds[1] <= bounds[0] ||
      bounds[2] === 0 ||
      polled[0] !== "rejected" ||
      polled.at(-1) !== "rejected"
    )
      return part(
        "空收件箱和断开后均有连接入口。短窗中尝试拒绝末条，下载后未写入，提交 " +
          tasks.length +
          " 条，状态 " +
          polled.join("/") +
          "，尚未覆盖完整五任务长列表核对。",
      );
    await finish(
      "空收件箱及断开后均可进连接设置。1024×480 下 " +
        tasks.length +
        " 条待办（前 4 条已采纳未回传），滚动 " +
        bounds[2] +
        " px 后可拒绝末项和最新待采纳提案，服务端记录拒绝，下载内容未改。",
    );
  });
  test("08.02-R06", async (t) => {
    const {
      p,
      load,
      select,
      click,
      check,
      native,
      note,
      finish,
      gap,
      part,
      settle,
      key,
      input,
      stage,
      row,
      button,
    } = t;
    await load();
    await select("B");
    const c = await connect(t);
    await c.send("stale");
    await c.accept.waitFor({ timeout: 10000 });
    const before = c.first.revision;
    await swap(t);
    const here = await c.accept.isVisible();
    const after = await c.read();
    note("tabs", { before, here, after: after.revision });
    check(before, after.revision);
    if (here) {
      const cancel = p
        .getByRole("button", { name: /丢弃|放弃|取消预览/ })
        .first();
      await cancel.click();
      await settle(250);
    }
    await select("B");
    await input("名称", "Manual");
    await settle(600);
    const changed = await c.read();
    note("manual revision", changed.revision);
    check(changed.revision > before, true);
    const stale = await c.tool("propose_design", c.proposal("stale", before));
    note("outdated", {
      error: stale.error,
      status: stale.status,
      accepted: stale.accepted,
    });
    await settle(400);
    check((await native()).nodes[1].name, "Manual");
    await c.close();
    const read = await c.read(),
      write = await c.tool(
        "propose_design",
        c.proposal("after", changed.revision),
      );
    note("old client", {
      read: read.http || read.error,
      write: write.http || write.error,
    });
    const blocked = [read, write].every(
      (r) => [401, 403, 404, 410].includes(r.http) || !!r.error,
    );
    if (!blocked)
      return gap("断开后原会话仍可进行读写。", "断开后旧连接仍能访问稿件");
    if (!stale.error)
      return part(
        "审阅切标签后修订保持，手改后旧提案没有改写下载内容；关闭连接后旧客户端读写均受阻。未拿到旧修订拒绝回执。",
      );
    await finish(
      "审阅切到另一稿后返回，修订仍为 " +
        before +
        "。手改为 r" +
        changed.revision +
        " 后旧提案被拒，下载保留 Manual；关闭会话后旧客户端读写分别返回 " +
        read.http +
        "/" +
        write.http +
        "。",
    );
  });
};
