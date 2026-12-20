import assert from "node:assert/strict";
import type { DesignNode } from "../src/domain/document";
import type { PrototypeAction } from "../src/domain/prototype";

// Only the complete example contains these links. An individual template or
// component must remain portable, with no references to a different document.
export function wireMobileExamples(boards: Map<string, DesignNode[]>) {
  function screen(id: string, mode: string, flow?: string) {
    const layers = boards.get(id + "/" + mode);
    assert.ok(layers, id);
    const root = layers.find((node) => !node.parentId)!;
    if (flow)
      root.interaction = {
        flow: flow + (mode === "Light" ? " · 浅色" : " · 深色"),
      };
    function find(component?: string, key?: string, variant?: string) {
      const instance = component
        ? layers!.find(
            (n) =>
              n.instance?.componentId === component &&
              (!variant || n.instance.variantId === variant),
          )
        : root;
      assert.ok(instance, id + "/" + component);
      if (!key) return instance;
      const part = layers!.find(
        (n) =>
          n.parentId === instance.id &&
          (component ? n.templateKey : n.name) === key,
      );
      assert.ok(part, id + "/" + key);
      return part;
    }
    return { id: root.id, find };
  }

  function wire(node: DesignNode, label: string, action: PrototypeAction) {
    node.name = label;
    if (node.control?.kind === "button") node.control.label = label;
    node.interaction = { actions: [action] };
  }

  for (const mode of ["Light", "Dark"]) {
    const welcome = screen("ios-welcome", mode, "引导与登录");
    const login = screen("ios-login", mode);
    wire(welcome.find("ios-primary-action"), "开始记录", {
      kind: "navigate",
      target: login.id,
      transition: { type: "push", direction: "left", duration: 260 },
    });
    wire(login.find(undefined, "back-0"), "返回引导", { kind: "back" });

    const lock = screen("ios-lock", mode, "锁屏通知与会话");
    const conversation = screen("ios-messages", mode);
    wire(lock.find("ios-lock-notice"), "打开林小满的消息", {
      kind: "navigate",
      target: conversation.id,
      transition: { type: "dissolve", duration: 180 },
    });
    wire(conversation.find("ios-contact-header", "back-0"), "返回锁屏", {
      kind: "back",
    });

    const calendar = screen("ios-calendar", mode, "新建日程");
    const event = screen("ios-event", mode);
    wire(calendar.find("ios-large-title", "action-1"), "新建日程", {
      kind: "overlay",
      position: "bottom",
      target: event.id,
      transition: { type: "move-in", direction: "bottom", duration: 260 },
    });
    wire(event.find("ios-sheet-title", "cancel"), "取消", { kind: "close" });
    wire(event.find("ios-sheet-title", "save"), "添加", { kind: "close" });

    const home = screen("ios-home", mode, "主屏与月历");
    const month = screen("ios-month", mode);
    wire(home.find("ios-app-icon", undefined, mode + "-Calendar"), "打开月历", {
      kind: "navigate",
      target: month.id,
      transition: { type: "dissolve", duration: 180 },
    });
    wire(month.find("ios-month-header", "back"), "返回主屏", { kind: "back" });
    wire(month.find("ios-round-action"), "从月历添加日程", {
      kind: "overlay",
      position: "bottom",
      target: event.id,
      transition: { type: "move-in", direction: "bottom", duration: 260 },
    });

    const settings = screen("ipad-settings", mode, "切换平板外观");
    const other = mode === "Light" ? "Dark" : "Light";
    wire(
      settings.find(
        "ipad-appearance",
        undefined,
        mode + "-" + other + "-Default",
      ),
      other === "Light" ? "切换为浅色" : "切换为深色",
      {
        kind: "navigate",
        target: screen("ipad-settings", other).id,
        transition: { type: "dissolve", duration: 200 },
      },
    );
  }
}
