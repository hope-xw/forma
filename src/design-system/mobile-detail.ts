import type { MobileDefinition, VariantProps } from "./mobile-controls";
import {
  MobileBuilder,
  type mobileIcons,
  type MobileTheme,
} from "./mobile-foundations";
import { mediaGradient } from "./mobile-media";

export type SymbolName = keyof typeof mobileIcons;
export type Tint = keyof MobileTheme;

/** Coordinates are in points. Text is positioned by its line box centre. */
export class DetailBuilder extends MobileBuilder {
  label(
    key: string,
    text: string,
    x: number,
    cy: number,
    width: number,
    size = 15,
    weight = 400,
    role: Tint = "text",
    align: "left" | "center" | "right" = "left",
  ) {
    const lineHeight = Math.ceil(size * 1.32);
    return this.text(
      key,
      text,
      x,
      cy - Math.floor(lineHeight / 2),
      width,
      size,
      {
        lineHeight,
        height: lineHeight,
        fontWeight: weight,
        color: this.theme[role],
        textAlign: align,
      },
    );
  }
  disc(key: string, x: number, y: number, size: number, role: Tint) {
    return this.box(key, x, y, size, size, {
      fill: this.theme[role],
      radius: size / 2,
    });
  }
  avatar(
    key: string,
    name: string,
    x: number,
    y: number,
    size: number,
    role: Tint = "indigo",
  ) {
    this.disc(key + "-bg", x, y, size, role).style.gradient = mediaGradient(
      role === "indigo"
        ? ["#9699fb", "#5351c6"]
        : role === "teal"
          ? ["#54cbbd", "#007675"]
          : ["#72baff", "#2561de"],
      155,
    );
    const initial = this.label(
      key,
      name,
      x,
      y + size / 2,
      size,
      Math.round(size * 0.42),
      600,
      "text",
      "center",
    );
    initial.style.color = "#ffffff";
  }
  tools(
    key: string,
    icons: SymbolName[],
    x: number,
    cy: number,
    step = 44,
    role: Tint = "accent",
  ) {
    icons.forEach((icon, i) =>
      this.icon(
        key + "-" + i,
        icon,
        x + i * step - 11,
        cy - 11,
        22,
        this.theme[role],
      ),
    );
  }
  panel(
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    radius = 16,
    role: Tint = "surface",
  ) {
    const n = this.add("frame", key, "root", {
      x,
      y,
      width,
      height,
      radius,
      fill: this.theme[role],
    });
    return n;
  }
}

export function component(
  id: string,
  name: string,
  category: string,
  description: string,
  width: number,
  height: number,
  axes: NonNullable<MobileDefinition["axes"]>,
  draw: (b: DetailBuilder, p: VariantProps, t: MobileTheme) => void,
): MobileDefinition {
  return {
    id,
    name,
    category,
    description,
    axes,
    build(appearance, p) {
      const b = new DetailBuilder(
        appearance,
        name.split(" ")[0],
        width,
        height,
      );
      b.root.style.radius = 0;
      draw(b, p, b.theme);
      return b;
    },
  };
}

export function landscape(
  b: DetailBuilder,
  key: string,
  x: number,
  y: number,
  width: number,
  height: number,
  night = false,
  parent = "root",
) {
  const art = b.add(
    "frame",
    key,
    parent,
    {
      x,
      y,
      width,
      height,
      radius: 12,
      clipContent: true,
      gradient: mediaGradient(
        night
          ? ["#222654", "#845ca2", "#ef958e"]
          : ["#7ac9eb", "#f9d9be", "#ffac72"],
        165,
      ),
    },
    "山湖插画",
  );
  const sun = Math.round(height * 0.36);
  b.box(
    key + "-sun",
    Math.round(width * 0.64),
    Math.round(height * 0.18),
    sun,
    sun,
    { fill: "#fff3cc", radius: sun / 2 },
    art.id,
  );
  // SVG preserves its viewBox aspect ratio. Author in proportional coordinates
  // then project onto the actual attachment, including wide reading panes.
  const point = (u: number, v: number) =>
    Math.round((width * u) / 100) + " " + Math.round((height * v) / 100);
  const layers = [
    [
      "远山",
      night ? "#755588" : "#80a4b2",
      `M${point(0, 44)} L${point(13, 54)} L${point(31, 27)} L${point(44, 46)} L${point(49, 42)} L${point(61, 57)} L${point(81, 39)} L${point(100, 52)} V${height} H0 Z`,
    ],
    [
      "雪峰",
      "#ffe7d1",
      `M${point(24, 38)} L${point(31, 27)} L${point(38, 37)} L${point(32, 33)} L${point(30, 36)} L${point(29, 34)} Z`,
    ],
    [
      "山脊",
      night ? "#45356a" : "#427d94",
      `M${point(0, 35)} L${point(12, 42)} L${point(29, 60)} L${point(36, 56)} L${point(49, 66)} L${point(78, 51)} L${point(86, 54)} L${point(100, 39)} V${height} H0 Z`,
    ],
    [
      "湖面",
      night ? "#ad7298" : "#88bdc9",
      `M${point(0, 66)} H${width} V${height} H0 Z`,
    ],
    [
      "波光",
      "#ffebc4",
      `M${point(64, 69)} H${Math.round(width * 0.79)} L${point(73, 71)}Z M${point(59, 75)} L${point(82, 74)} L${point(70, 77)}Z M${point(65, 81)} L${point(76, 81)} L${point(70, 83)}Z`,
    ],
    [
      "近岸",
      night ? "#282349" : "#1d4e65",
      `M${point(0, 50)} L${point(17, 66)} L${point(40, 73)} L${point(56, 75)} L${point(0, 79)} Z M${point(100, 61)} L${point(85, 68)} L${point(76, 70)} L${point(100, 72)}Z M${point(0, 83)} Q${point(46, 107)} ${point(100, 77)} V${height} H0 Z`,
    ],
  ];
  layers.forEach(([name, color, d], i) => {
    const layer = b.add(
      "vector",
      key + "-ridge-" + i,
      art.id,
      { x: 0, y: 0, width, height, color },
      name,
    );
    layer.vector = {
      width,
      height,
      paths: [{ d, fill: true, strokeWidth: 0 }],
    };
  });
  return art;
}
