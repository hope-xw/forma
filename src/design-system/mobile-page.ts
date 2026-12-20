import type { DesignDocument } from "../domain/document";
import type { Point } from "../domain/geometry";
import { assembleKitTemplate, type KitPlacement } from "./kit-builder";
import { mobileLibrary } from "./mobile";
import { bindMobileVariant } from "./mobile-appearance";
import { DetailBuilder } from "./mobile-detail";

export class MobilePage extends DetailBuilder {
  placements: KitPlacement[] = [];
  place(
    component: string,
    x: number,
    y: number,
    props?: KitPlacement["props"],
    text?: KitPlacement["text"],
    parent?: string,
  ) {
    this.placements.push({ component, x, y, props, text, parent });
  }
  assemble(doc: DesignDocument, position: Point) {
    bindMobileVariant(this.nodes, this.appearance);
    const used = new Set(this.placements.map((p) => p.component));
    return assembleKitTemplate(
      doc,
      used.size
        ? {
            ...mobileLibrary,
            components: mobileLibrary.components.filter((c) => used.has(c.id)),
          }
        : mobileLibrary,
      this,
      position,
      this.placements,
    );
  }
  inbox(x: number, y: number, tablet = false) {
    const mails = [
      [
        "林小满",
        "周末的湖畔拍摄计划",
        "第一站在北岸集合，路线图在附件里。",
        "09:38",
        "Unread",
      ],
      [
        "设计小组",
        "十二月作品集",
        "本周入选的六组作品已经整理好了。",
        "08:50",
        "Flagged",
      ],
      [
        "陈又青",
        "工作坊报名确认",
        "活动将于本周六上午十点开始。",
        "昨天",
        "Read",
      ],
      [
        "山野通讯",
        "冬日漫步指南",
        "在落日之前，沿着山脊走一段路。",
        "周一",
        "Unread",
      ],
      [
        "周刊编辑部",
        "第 42 期 · 城市的边缘",
        "这一次，我们走访了三座沿江小镇。",
        "周日",
        "Read",
      ],
      ["方程", "展览邀请函", "下周见，一起看看新展。", "周六", "Read"],
    ];
    mails
      .slice(0, tablet ? 6 : 5)
      .forEach(([sender, subject, preview, time, state], i) => {
        this.place(
          "ios-mail-row",
          x,
          y + 100 * i,
          { State: tablet && !i ? "Selected" : state },
          { sender, subject, preview, time },
        );
      });
  }
}

export type MobileLayout = {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  device: "iOS" | "iPadOS";
  draw: (page: MobilePage) => void;
};
