import { mobileGlassPreset } from "../domain/liquid-glass";
import { tabletHomeDefinitions } from "./mobile-tablet-home";
import { homeDefinitions } from "./mobile-home";
import { screenDefinitions } from "./mobile-screen";
import { accountDefinitions } from "./mobile-account";
import { lockDefinitions } from "./mobile-lock";
import { tabletSettingsDefinitions } from "./mobile-tablet-settings";
import { calendarDefinitions } from "./mobile-calendar";
import { communicationDefinitions } from "./mobile-communication";
import { organizerDefinitions } from "./mobile-organizer";
import { tabletDefinitions } from "./mobile-tablet";
import { mobileAppearanceSystem, bindMobileVariant } from "./mobile-appearance";
import { mediaDefinitions } from "./mobile-media";
import { parseLibrary, type ComponentLibrary } from "../domain/library-schema";
import { controlDefinitions, type VariantProps } from "./mobile-controls";
import { surfaceDefinitions } from "./mobile-surfaces";
import { mobileThemes, type Appearance } from "./mobile-foundations";
export const MOBILE_LIBRARY_ID = "forma-mobile-v1";
function combinations(axes: Record<string, readonly string[]>): VariantProps[] {
  return Object.entries(axes).reduce<VariantProps[]>(
    (all, [key, values]) =>
      all.flatMap((p) => values.map((value) => ({ ...p, [key]: value }))),
    [{}],
  );
}
const definitions = [
  ...controlDefinitions,
  ...surfaceDefinitions,
  ...mediaDefinitions,
  ...communicationDefinitions,
  ...organizerDefinitions,
  ...tabletDefinitions,
  ...calendarDefinitions,
  ...accountDefinitions,
  ...lockDefinitions,
  ...tabletSettingsDefinitions,
  ...screenDefinitions,
  ...homeDefinitions,
  ...tabletHomeDefinitions,
];
// Only publish stable text targets. Live text fields own their value in the runtime.
const editable: Record<string, Record<string, string>> = {
  "ios-screen-status": { time: "时间", network: "移动网络", level: "电量" },
  "ios-month-header": { month: "月份", year: "年份" },
  "ios-date-button": { weekday: "星期", date: "日期" },
  "ios-app-icon": { weekday: "星期", day: "日期" },
  "ios-app-badge": { count: "未读数" },
  "ios-home-search": { hint: "提示文字" },
  "ipad-agenda-widget": {
    month: "月份",
    day: "日期",
    "title-0": "第一项",
    "time-0": "第一项时间",
    "title-1": "第二项",
    "time-1": "第二项时间",
    "title-2": "第三项",
    "time-2": "第三项时间",
    empty: "空闲标题",
    hint: "空闲说明",
  },
  "ios-primary-action": { root: "按钮文字" },
  "ios-feature": { title: "标题", detail: "说明" },
  "ios-permission": {
    title: "标题",
    description: "说明",
    deny: "取消按钮",
    allow: "确认按钮",
  },
  "ios-plan": { period: "方案", description: "说明", price: "价格" },
  "ios-banner": { title: "提示", action: "操作" },
  "ios-live": {
    title: "应用",
    status: "进度",
    destination: "目的地",
    eta: "预计到达",
  },
  "ios-lock-widget": { title: "标题", detail: "说明" },
  "ios-lock-notice": { title: "标题", time: "时间", message: "通知内容" },
  "ipad-setting": { title: "设置项" },
  "ios-large-title": { title: "标题" },
  "ios-mail-row": {
    sender: "发件人",
    subject: "主题",
    preview: "摘要",
    time: "时间",
  },
  "ios-mail-tools": { sync: "同步状态" },
  "ios-contact-header": { name: "联系人", avatar: "头像文字", count: "未读数" },
  "ios-message": { body: "消息", line: "第二行" },
  "ios-swipe-actions": { title: "联系人", detail: "摘要" },
  "ios-agenda": { title: "日程", place: "地点", start: "开始", end: "结束" },
  "ios-sheet-title": { title: "标题", cancel: "取消按钮", save: "确认按钮" },
  "ios-date-row": { label: "标题", date: "日期", time: "时间" },
  "ios-option-row": { title: "选项", value: "内容" },
  "ios-reminder": { title: "事项", detail: "时间与清单" },
  "ios-smart-list": { title: "列表", count: "数量" },
  "ios-metric": { title: "指标", number: "数值", unit: "单位", time: "时间" },
  "ios-trend": { title: "指标", average: "平均值" },
  "ipad-status": { time: "日期与时间", charge: "电量" },
  "ipad-sidebar": {
    title: "标题",
    account: "账户名",
    "account-detail": "账户说明",
    avatar: "头像文字",
  },
  "ipad-toolbar": { title: "标题", "search-text": "搜索提示" },
  "ipad-path": { parent: "上级目录", folder: "文件夹" },
  "ipad-file": { title: "文件名", caption: "文件信息" },
  "ipad-inspector": {
    filename: "文件名",
    summary: "文件信息",
    "tag-text": "标签",
    "value-3": "位置",
  },
  "ipad-sender": {
    sender: "发件人",
    avatar: "头像文字",
    recipient: "收件人",
    date: "时间",
    cc: "抄送",
  },
  "ipad-attachment": { title: "附件名", size: "文件信息" },
  "ipad-note": {
    title: "标题",
    time: "时间",
    excerpt: "摘要",
    location: "文件夹",
  },
  "ipad-event": { title: "日程", time: "时间", place: "地点" },
};
export const mobileLibrary: ComponentLibrary = parseLibrary({
  format: "forma/library",
  version: 1,
  id: MOBILE_LIBRARY_ID,
  name: "Forma Mobile",
  revision: 2,
  designSystem: mobileAppearanceSystem(),
  description:
    "自研移动端与平板 UI 组件。以常见移动交互模式组织；非 Apple 官方套件，不包含 Apple 字体、图标或原始组件。",
  source: {
    name: "Forma 原生设计系统",
    license:
      "项目自研组件；与项目代码一同使用，不包含 Apple Design Resources。",
  },
  components: definitions.map((d) => ({
    id: d.id,
    name: d.name,
    category: d.category,
    description: d.description,
    ...(editable[d.id] && {
      exposed: Object.entries(editable[d.id]).map(([target, name]) => ({
        id: target,
        kind: "text",
        target,
        name,
      })),
    }),
    variants: (["Light", "Dark"] as Appearance[]).flatMap((appearance) =>
      combinations(d.axes ?? {}).map((p) => {
        const properties = { Appearance: appearance, ...p },
          b = d.build(appearance, p);
        for (const n of b.nodes) {
          const material = mobileGlassPreset(n.style);
          if (material && !n.style.liquidGlass) n.style.liquidGlass = material;
        }
        bindMobileVariant(b.nodes, appearance);
        return {
          id: Object.values(properties).join("-"),
          name: Object.values(properties).join(" / "),
          properties,
          nodes: b.nodes,
        };
      }),
    ),
  })),
});
export const mobileTokens = Object.fromEntries(
  Object.entries(mobileThemes).flatMap(([mode, values]) =>
    Object.entries(values).map(([name, value]) => [
      `mobile-${mode.toLowerCase()}-${name}`,
      { name: `Mobile/${mode}/${name}`, value },
    ]),
  ),
);
export function mobileComponentLibrary(id: string): ComponentLibrary {
  return {
    ...mobileLibrary,
    components: mobileLibrary.components.filter((c) => c.id === id),
  };
}
