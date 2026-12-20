import { MobilePage } from "./mobile-page";
import { drawExplore, phonePages } from "./mobile-phone-pages";
import { drawWorkspace, tabletPages } from "./mobile-tablet-pages";
import { createMediaTemplate } from "./mobile-media-template";
import type { DesignDocument } from "../domain/document";
import type { Appearance } from "./mobile-foundations";
import type { Point } from "../domain/geometry";
// Show both device families above the fold in the combined collection.
const layouts = phonePages.flatMap((page, index) =>
  tabletPages[index] ? [page, tabletPages[index]] : [page],
);
layouts.push(...tabletPages.slice(phonePages.length));
export const mobileTemplates = [
  ...layouts.map(({ id, name, description, width, height, device }) => ({
    id,
    name,
    description,
    width,
    height,
    device,
  })),
  {
    id: "music",
    device: "iPadOS",
    name: "平板 · 声场音乐工作台",
    description: "复杂页面 · 分层封面、液态玻璃播放器、曲目与组件",
    width: 1440,
    height: 1024,
  },
  {
    id: "settings",
    device: "iOS",
    name: "手机 · 设置",
    description: "分组列表、账号与系统开关",
    width: 390,
    height: 844,
  },
  {
    id: "explore",
    device: "iOS",
    name: "手机 · 内容发现",
    description: "搜索、山湖插画、收藏按钮与液态玻璃标签栏",
    width: 390,
    height: 844,
  },
  {
    id: "tablet",
    device: "iPadOS",
    name: "平板 · 工作空间",
    description: "液态玻璃 · 浮动窗口、侧栏、画笔工具盘和程序坞",
    width: 1194,
    height: 834,
  },
] as const;
export function createMobileTemplate(
  doc: DesignDocument,
  id: string,
  appearance: Appearance,
  position: Point,
) {
  if (id === "music") return createMediaTemplate(doc, appearance, position);
  const template = mobileTemplates.find((t) => t.id === id);
  if (!template) throw new Error("模板不存在");
  const page = new MobilePage(
    appearance,
    template.name + " · " + appearance,
    template.width,
    template.height,
  );
  Object.assign(page.root.style, {
    fill: page.theme.canvas,
    radius: 28,
    clipContent: true,
  });
  const layout = layouts.find((item) => item.id === id);
  if (layout) {
    layout.draw(page);
    return page.assemble(doc, position);
  }
  const label = (
    key: string,
    text: string,
    x: number,
    y: number,
    width: number,
    size: number,
  ) => {
    page.text(key, text, x, y, width, size, {
      fontWeight: 600,
      color: page.theme.muted,
    });
  };
  if (id === "tablet") {
    drawWorkspace(page);
  } else if (id === "explore") {
    drawExplore(page);
  } else {
    page.place("status-bar", 0, 0);
    page.place(
      "navigation",
      0,
      52,
      { Title: "Large", Material: "Solid" },
      { title: "设置" },
    );
    page.place(
      "list-row",
      20,
      190,
      { Accessory: "Subtitle" },
      { title: "林小满", subtitle: "个人账号与同步" },
    );
    label("section", "偏好设置", 36, 298, 318, 13);
    ["通知与提醒", "隐私与安全", "显示与外观"].forEach((title, i) =>
      page.place(
        "list-row",
        20,
        336 + i * 60,
        { Accessory: "Chevron" },
        { title },
      ),
    );
    label("section-2", "同步", 36, 548, 318, 13);
    page.place(
      "list-row",
      20,
      586,
      { Accessory: "Chevron" },
      { title: "自动同步" },
    );
    page.place("toggle", 296, 600, { Value: "On" });
    page.place(
      "list-row",
      20,
      646,
      { Accessory: "Subtitle" },
      { title: "存储空间", subtitle: "已使用 2.4 GB / 10 GB" },
    );
    page.place("home-indicator", 0, 810);
  }
  return page.assemble(doc, position);
}
