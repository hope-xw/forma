export const ids = ["child", "mask-source", "masked", "multi-master"];
export default async function ({
  id,
  doc,
  targets,
  page,
  app,
  panel,
  f,
  b,
  val,
  click,
  pick,
  enter,
  save,
  note,
  shot,
  wait,
  selected,
}) {
  const canvas = app.locator(".canvas-stage");
  const parent = doc.nodes.find((n) => n.id === targets[0]).parentId;
  const children = doc.nodes
    .filter((n) => n.parentId === parent)
    .map((n) => n.id);
  const inspected = [parent, ...children];
  const descendants = doc.nodes
    .filter((n) => targets.includes(n.parentId))
    .map((n) => n.id);
  const project = (data) => {
    const nodes = new Map(data.nodes.map((n) => [n.id, n]));
    return Object.fromEntries(
      data.nodes.map((n) => {
        let x = n.style.x,
          y = n.style.y;
        for (let a = nodes.get(n.parentId); a; a = nodes.get(a.parentId)) {
          x += a.style.x;
          y += a.style.y;
        }
        return [
          n.id,
          {
            x: n.style.x,
            y: n.style.y,
            width: n.style.width,
            height: n.style.height,
            worldX: x,
            worldY: y,
          },
        ];
      }),
    );
  };
  const subset = (records) =>
    Object.fromEntries(inspected.map((k) => [k, records[k]]));
  const readCanvas = async () =>
    canvas.evaluate((stage, ids) => {
      const world = stage.querySelector(".canvas-world");
      const zoom = Number(stage.dataset.zoom);
      const origin = world.getBoundingClientRect();
      const round = (n) => Math.round(n * 1000) / 1000;
      const measure = (node) => {
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return {
          sx: round(box.x),
          sy: round(box.y),
          x: round((box.x - origin.x) / zoom),
          y: round((box.y - origin.y) / zoom),
          width: round(box.width / zoom),
          height: round(box.height / zoom),
        };
      };
      return {
        zoom,
        selection: measure(stage.querySelector("[data-testid=selection-box]")),
        layers: Object.fromEntries(
          ids.map((k) => [
            k,
            measure(world.querySelector('[data-node-id="' + k + '"]')),
          ]),
        ),
      };
    }, inspected);
  const capture = async (field) => {
    await wait(150);
    const text = await val(field);
    const screen = await readCanvas();
    const saved = await save();
    const records = project(saved);
    return { text, screen, records };
  };
  const view = (r) => ({
    input: r.text,
    canvas: r.screen,
    file: subset(r.records),
  });
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const field of id === "child"
    ? ["X", "Y"]
    : id === "multi-master"
      ? ["Y"]
      : ["X"]) {
    await pick(id);
    await canvas.focus();
    await page.keyboard.press("Shift+2");
    await wait(460);
    const axis = field.toLowerCase(),
      world = "world" + field;
    const before = await capture(field);
    const expected = 24 - Number(before.text);
    await f(field).hover();
    await wait(430);
    const hint = await f(field).evaluate(
      (input) => input.closest(".property-field").dataset.tipDesc,
    );
    const tooltip = await page.locator("#forma-global-tooltip").allInnerTexts();
    const shotBefore =
      id === "child" && field === "X"
        ? await shot("coordinates-X-before", canvas)
        : undefined;
    const input = () => f(field);
    const commit = async () => {
      await input().click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText("24");
      await page.keyboard.press("Enter");
      await wait(140);
    };
    await commit();
    const after = await capture(field);
    const shotAfter = shotBefore
      ? await shot("coordinates-X-after", canvas)
      : undefined;
    const moved = targets.map(
      (k) => after.records[k][world] - before.records[k][world],
    );
    const canvasDelta = Number(
      (after.screen.selection[axis] - before.screen.selection[axis]).toFixed(3),
    );
    const parentDelta =
      after.records[parent][axis] - before.records[parent][axis];
    const changed = doc.nodes
      .filter(
        (n) =>
          !inspected.includes(n.id) &&
          !equal(before.records[n.id], after.records[n.id]),
      )
      .map((n) => ({
        id: n.id,
        before: before.records[n.id],
        after: after.records[n.id],
      }));
    const descendantsTracked = descendants.every(
      (k) =>
        before.records[k].x === after.records[k].x &&
        before.records[k].y === after.records[k].y &&
        after.records[k][world] - before.records[k][world] === expected,
    );
    const otherMoves = doc.nodes
      .filter(
        (n) =>
          n.type !== "group" &&
          !targets.includes(n.id) &&
          !descendants.includes(n.id) &&
          ["worldX", "worldY"].some(
            (k) => before.records[n.id][k] !== after.records[n.id][k],
          ),
      )
      .map((n) => n.id);
    const siblingMoves = children.filter(
      (k) =>
        !targets.includes(k) &&
        after.records[k][world] !== before.records[k][world],
    );
    note(
      "坐标 " + field,
      "Ctrl/Cmd+A，键入 24，Enter 后回读设计文件及画布选框",
      {
        before: view(before),
        after: view(after),
        expected,
        moved,
        parentDelta,
        canvasDelta,
        siblingMoves,
        otherMoves,
        changed,
        hint,
        tooltip,
        shotBefore,
        descendants,
        descendantsTracked,
      },
      descendantsTracked &&
        moved.every((d) => d === expected) &&
        Math.abs(canvasDelta - expected) < 0.05 &&
        !otherMoves.length &&
        !siblingMoves.length &&
        parentDelta === expected &&
        after.text === before.text,
      shotAfter,
    );
    await commit();
    const repeat = await capture(field);
    const repeated = targets.map(
      (k) => repeat.records[k][world] - after.records[k][world],
    );
    const delta = Number(
      (repeat.screen.selection[axis] - after.screen.selection[axis]).toFixed(3),
    );
    note(
      "坐标 " + field,
      "再次输入同一数值 24，观察父组原点归位后是否再次发生位移",
      { input: repeat.text, record: subset(repeat.records), repeated, delta },
      repeated.every((d) => d === expected) &&
        Math.abs(delta - expected) < 0.05,
    );
    await click("撤销");
    const once = await capture(field);
    await click("撤销");
    const twice = await capture(field);
    note(
      "坐标 " + field,
      "逐次撤销并各自保存，核对全部图层的位置和尺寸",
      {
        once: subset(once.records),
        twice: subset(twice.records),
        matchesFirst: equal(once.records, after.records),
        matchesOriginal: equal(twice.records, before.records),
      },
      equal(once.records, after.records) &&
        equal(twice.records, before.records),
    );
  }
}
