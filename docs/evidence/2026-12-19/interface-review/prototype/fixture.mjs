const layer = (id, parentId, x, y, width, height, opacity = 1, name = id) => ({
  id,
  parentId,
  name,
  type: !parentId ? "frame" : id === "Next" ? "button" : "rectangle",
  style: {
    x,
    y,
    width,
    height,
    opacity,
    layout: "free",
    gap: 0,
    padding: 0,
    radius: 0,
    fill: parentId ? "#165ac8" : "#ffffff",
    color: "#ffffff",
    fontSize: 16,
  },
  hidden: false,
  locked: false,
  text: id === "Next" ? "Next" : "",
});
const ref = (variantId) => ({
  libraryId: "controls",
  componentId: "Chip",
  variantId,
});
const variants = ["Idle", "Blue", "Green"].map((id, index) => {
  const node = layer("root", null, 0, 0, 88, 36);
  node.templateKey = "root";
  node.style.fill = ["#aaaaaa", "#165ac8", "#22bb66"][index];
  return { id, name: id, properties: { State: id }, nodes: [node] };
});
const chip = {
  ...variants[0].nodes[0],
  id: "ChipInstance",
  name: "ChipInstance",
  parentId: "Home",
  instance: ref("Idle"),
  style: { ...variants[0].nodes[0].style, x: 176, y: 164 },
  interaction: {
    variantChange: { trigger: "hover", from: ref("Idle"), to: ref("Blue") },
  },
};
const doc = {
  libraries: {
    controls: {
      format: "forma/library",
      version: 1,
      id: "controls",
      name: "Controls",
      description: "",
      revision: 1,
      source: { name: "Test", license: "Test" },
      components: [
        {
          id: "Chip",
          name: "Chip",
          category: "Controls",
          description: "",
          variants,
        },
      ],
    },
  },
  schemaVersion: 1,
  id: "ui-transitions",
  name: "转场验收",
  revision: 0,
  tokens: {},
  nodes: [
    { ...layer("Home", null, 0, 0, 320, 240), interaction: { flow: "Demo" } },
    chip,
    layer("Origin", "Home", 20, 20, 40, 20, 0.4, "Card"),
    {
      ...layer("Next", "Home", 20, 170, 100, 40),
      interaction: { actions: [{ kind: "navigate", target: "Detail" }] },
    },
    layer("Detail", null, 400, 0, 320, 240),
    layer("Destination", "Detail", 140, 80, 80, 60, 1, "Card"),
    layer("New", "Detail", 20, 140, 40, 20),
  ],
};
// 仅使用仓库转场用例的图层与组件样本，加上离线练习数据。
doc.id = "prototype-review";
doc.name = "购物流程演练";
const vars = {};
for (const [id, name, value] of [
  ["ready", "状态/已登录", true],
  ["stock", "状态/有货", false],
  ["count", "数量/库存", 3],
  ["price", "数量/单价", 10.5],
  ["tag", "文案/标题", "收货地址"],
  ["email", "文案/邮箱", "test"],
  ["blue", "颜色/品牌色", "#2277ff"],
  ["red", "颜色/警示色", "#ee4444"],
]) {
  vars[id] = {
    id,
    name,
    type: id === "blue" || id === "red" ? "color" : typeof value,
    collectionId: "local",
    values: { default: value },
  };
}
doc.designSystem = {
  collections: {
    local: {
      id: "local",
      name: "结算",
      defaultModeId: "default",
      modes: [{ id: "default", name: "默认" }],
    },
  },
  variables: vars,
  activeModes: {},
  styles: {},
};
Object.assign(doc.nodes[0].style, { x: 80, y: 80, width: 393, height: 852 });
doc.nodes[0].name = "iPhone 16";
doc.nodes[0].interaction = { requiresOnline: true };
doc.nodes.find((n) => n.id === "Detail").style.x = 600;
doc.nodes.find((n) => n.id === "Detail").interaction = { flow: "商品详情" };
doc.nodes.find((n) => n.id === "Next").interaction = {};
const row = (id, y, rest = {}) => ({
  ...layer(id, "Home", 15, y, 124, 30),
  ...rest,
});
doc.nodes.push(
  row("Input", 245, {
    control: { kind: "textfield", value: "", label: "输入框" },
  }),
  row("Switch", 315, {
    control: { kind: "switch", value: false, label: "开关" },
  }),
  row("Progress", 355, {
    control: { kind: "progress", value: 0.5, label: "进度" },
  }),
  row("Quantity", 400, {
    control: { kind: "stepper", value: 3, label: "件数" },
  }),
  row("Hidden", 460, { hidden: true }),
  row("Locked", 510, {
    locked: true,
    interaction: {
      requiresOnline: true,
      actions: [{ kind: "navigate", target: "Detail" }],
    },
  }),
  row("Limit", 550, {
    interaction: {
      actions: Array.from({ length: 63 }, () => ({ kind: "reset" })),
    },
  }),
  row("Dangling", 610, {
    interaction: { actions: [{ kind: "navigate", target: "Missing" }] },
  }),
  row("Guard", 660, {
    interaction: {
      requiresOnline: true,
      actions: [{ kind: "navigate", target: "Detail" }],
      otherwise: [{ kind: "overlay", target: "Sheet", position: "center" }],
    },
  }),
  row("Variables", 705),
  row("Actions", 750),
  {
    ...layer("Sheet", null, 1040, 0, 320, 240),
    interaction: { flow: "确认浮层" },
  },
);
doc.activePage = "current";
doc.pages = [
  { id: "current", name: "页面一" },
  {
    id: "second",
    name: "第二页",
    nodes: [
      {
        ...layer("Receipt", null, 20, 20, 320, 640),
        interaction: { flow: "完成订单" },
      },
    ],
  },
];
export default doc;
