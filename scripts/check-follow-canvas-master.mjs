import { mkdtemp } from "node:fs/promises";
import { randomUUID } from "node:crypto";
export default (test) => {
  test("04.17-R05", async (t) => {
    const {
      p,
      load,
      tsImport,
      board,
      node,
      select,
      stage,
      key,
      click,
      button,
      panel,
      input,
      label,
      note,
      finish,
      part,
      gap,
      check,
      native,
      settle,
    } = t;
    const { libraryServer } = await tsImport(
      "../server/library-service.ts",
      import.meta.url,
    );
    const token = randomUUID();
    const directory = await mkdtemp("tmp/ui-238/canvas/lib-");
    const server = libraryServer({
      directory,
      origins: [new URL(p.url()).origin],
      writeToken: token,
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const endpoint = "http://127.0.0.1:" + server.address().port;
    const details = async (pattern) => {
      const el = panel
        .locator("details")
        .filter({ has: p.locator("summary").filter({ hasText: pattern }) })
        .last();
      if (!(await el.evaluate((e) => e.open)))
        await el.locator("summary").click();
    };
    const selected = () =>
      stage.locator(".design-node.selected").getAttribute("data-node-id");
    try {
      await load([
        board(),
        board(
          "master",
          { x: 520, width: 140, height: 44 },
          { name: "通知徽标" },
        ),
        node(
          "caption",
          "text",
          "master",
          { width: 130, height: 32 },
          { name: "徽标文字", text: "就绪" },
        ),
      ]);
      await select("master");
      await stage.focus();
      await key("Meta+Alt+KeyK");
      await details(/^公开组件属性/);
      await label("组件属性类型").selectOption("text");
      await label("属性目标图层").selectOption({ label: "徽标文字" });
      await label("组件属性名称").fill("文案");
      await click("公开属性");
      await details(/^组件变体/);
      for (const [field, value] of [
        ["变体属性名", "State"],
        ["变体当前值", "Normal"],
        ["新增变体值", "Busy"],
      ])
        await label(field).fill(value);
      await click("添加变体");
      const busy = await selected();
      note("busy master", busy);
      const open = async () => {
        await select("A");
        await click("资源");
        await label("搜索组件").fill("通知徽标");
        await click("查看 通知徽标");
      };
      await open();
      await p.getByText("发布组件库", { exact: true }).click();
      await label("组件库发布服务").fill(endpoint);
      await label("组件库发布凭证").fill(token);
      await p.getByRole("button", { name: /发布修订 r/ }).click();
      await label("可分享的订阅地址").waitFor();
      note("published", {
        loopback: (await label("可分享的订阅地址").inputValue()).startsWith(
          endpoint,
        ),
      });
      const insert = async (text) => {
        await click("插入组件");
        const id = await selected();
        await input("实例属性 文案", text);
        return id;
      };
      const old = await insert("旧实例");
      await label("实例 State").selectOption("Busy");
      await click("定位主组件");
      check(await selected(), busy);
      await details(/^组件变体/);
      await click("移出变体集");
      await p
        .getByText(/仍有实例使用此变体/)
        .first()
        .waitFor();
      note("protected", "Busy in use");
      if (!(await t.row(old).count())) await click("图层");
      await select(old);
      await label("实例 State").selectOption("Normal");
      check(await label("实例属性 文案").inputValue(), "旧实例");
      await select(busy);
      await details(/^组件变体/);
      const doc = await native();
      const axes = (d) =>
        Object.values(d.libraries).flatMap((l) =>
          l.components.flatMap((c) =>
            c.variants.map((v) => [v.masterNodeId, v.properties]),
          ),
        );
      await click("移出变体集");
      const after = await native();
      note("axes", { before: axes(doc), after: axes(after) });
      check(
        axes(after).some(([id]) => id === busy),
        false,
      );
      await click("撤销");
      check(axes(await native()), axes(doc));
      await click("重做");
      await open();
      const second = await insert("新实例");
      if (!(await t.row(old).count())) await click("图层");
      for (const [id, text] of [
        [old, "旧实例"],
        [second, "新实例"],
      ]) {
        await select(id);
        check(await label("实例属性 文案").inputValue(), text);
        await click("定位主组件");
        const master = await selected();
        note("locate", { id, text, master });
        check(master, "master");
      }
      await finish(
        "向一次性本机组件库发布 Normal/Busy。Busy 在用时移出被阻止，旧实例切回 Normal 后可移出。撤销恢复原轴，重做后新旧实例定位同一主件，文案覆盖各自保留。",
      );
    } finally {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    }
  });
};
