import svgpath from "svgpath";
import type { MobileDrawing } from "./mobile-layout";
import { mediaGradient } from "./mobile-media";
import type { NodeStyle } from "../domain/document";

type Gradient = NonNullable<NodeStyle["gradient"]>;

// The same continuous seam crosses the search control and the dock. There
// is no baked-in distortion. Moving either control changes the sampled arc.
export function skyWallpaper(b: MobileDrawing) {
  const { width, height } = b.root.style;
  const dark = b.appearance === "Dark";
  const pick = (day: string, night: string) => (dark ? night : day);
  const radial = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    colors: string[],
    fade = false,
  ): Gradient => {
    const a = 0.5 / rx,
      d = 0.5 / ry;
    return {
      type: "radial",
      angle: 0,
      paintTransform: { a, b: 0, c: 0, d, e: 0.5 - a * x, f: 0.5 - d * y },
      stops: colors.map((color, i) => ({
        color,
        offset: i / (colors.length - 1),
        opacity: fade ? 1 - i / (colors.length - 1) : 1,
      })),
    };
  };
  const art = b.add(
    "frame",
    "sky",
    "root",
    {
      width,
      height,
      clipContent: true,
      gradient: mediaGradient(
        dark
          ? ["#161834", "#161835", "#283556", "#235479"]
          : ["#cfc9be", "#e2ded6", "#e6e4de", "#afeaff"],
        168,
      ),
    },
    "壁纸 · 天青",
  );
  // Keep the artwork editable while fitting each field to its visible
  // region. The lens can then skip entire layers outside the sampling area.
  // Express the gradient in the original wallpaper's coordinates.
  const layer = (
    key: string,
    name: string,
    gradient: Gradient,
    path?: string,
    opacity = 1,
    blur = 0,
    region: readonly [number, number, number, number] = [0, 0, 393, 852],
  ) => {
    const [left, top, right, bottom] = region;
    const x = Math.max(0, Math.floor((width * left) / 393));
    const y = Math.max(0, Math.floor((height * top) / 852));
    const w = Math.min(width, Math.ceil((width * right) / 393)) - x;
    const h = Math.min(height, Math.ceil((height * bottom) / 852)) - y;
    const m = gradient.paintTransform;
    if (m)
      gradient.paintTransform = {
        ...m,
        a: (m.a * w) / width,
        d: (m.d * h) / height,
        e: m.e + (m.a * x) / width,
        f: m.f + (m.d * y) / height,
      };
    else {
      const radians = (gradient.angle * Math.PI) / 180;
      const dx = Math.sin(radians),
        dy = -Math.cos(radians);
      const length = Math.abs(dx) * width + Math.abs(dy) * height;
      gradient.linearProjection = {
        x: (dx * w) / length,
        y: (dy * h) / length,
        offset: 0.5 + ((x - width / 2) * dx + (y - height / 2) * dy) / length,
      };
    }
    const n = b.add(
      path ? "vector" : "rectangle",
      "sky-" + key,
      art.id,
      {
        x,
        y,
        width: w,
        height: h,
        gradient,
        opacity,
        ...(blur ? { blur } : {}),
      },
      name,
    );
    if (path)
      n.vector = {
        width: w,
        height: h,
        stretch: true,
        fillFromStyle: true,
        paths: [
          {
            d: svgpath(path)
              .scale(width / 393, height / 852)
              .translate(-x, -y)
              .round(4)
              .toString(),
            fill: true,
            strokeWidth: 0,
          },
        ],
      };
  };
  const glow = (
    key: string,
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: string,
    power = 1,
  ) =>
    layer(
      key,
      key,
      radial(x, y, rx, ry, [color, color], true),
      undefined,
      power,
      0,
      [(x - rx) * 393, (y - ry) * 852, (x + rx) * 393, (y + ry) * 852],
    );
  glow("晨曦", 0.018, 0.178, 0.5, 0.255, pick("#f4f2ef", "#504387"));
  glow("倒影", 0.95, 0.67, 0.41, 0.21, pick("#fafaff", "#332479"));
  const sky = "M178 0C141 57 123 118 134 203C153 348 254 430 393 445";
  layer(
    "horizon",
    "蓝色天幕",
    radial(
      0.28,
      0.253,
      0.742,
      0.29,
      dark
        ? ["#6958ad", "#363aaa", "#1a2b7c", "#060b2c"]
        : ["#e0ebff", "#a4b6ff", "#576edb", "#182464"],
    ),
    sky + "V0Z",
    1,
    0,
    [122, 0, 393, 446],
  );
  layer(
    "night",
    "靛青",
    mediaGradient(
      dark
        ? ["#0c112e", "#040617", "#1937a9", "#303cba"]
        : ["#030b29", "#000927", "#2463ee", "#5479fa"],
      178,
    ),
    "M284 0C334 69 373 222 369 324Q368 395 337 435L393 445V0Z",
    1,
    0,
    [283, 0, 393, 446],
  );
  layer(
    "ice",
    "冰线",
    mediaGradient(
      dark
        ? ["#5548bd", "#687efd", "#c8ddff"]
        : ["#7895ee", "#f7feff", "#8591f0"],
      135,
    ),
    sky + "L393 441C254 429 156 345 137 202C126 119 144 55 181 0Z",
    0.72,
    0,
    [122, 0, 393, 446],
  );
  layer(
    "reflection",
    "天幕折光",
    radial(
      0.37,
      0.21,
      0.52,
      0.33,
      dark ? ["#94b3ff", "#365da9"] : ["#d9ecff", "#6471c8"],
      true,
    ),
    sky + "V0Z",
    0.28,
    0,
    [122, 0, 393, 446],
  );
  glow("蓝光", 0.99, 0.412, 0.44, 0.21, pick("#587bff", "#2d3eee"), 0.88);
  glow("天际雾", 0.89, 0.521, 0.54, 0.085, pick("#e7e6df", "#24316f"), 1);
  glow("海天交界", 0.72, 0.522, 0.48, 0.038, pick("#dfded8", "#24316f"), 0.68);
  const sea = "M0 301C166 346 272 454 304 574Q332 686 313 852H0Z";
  layer(
    "water",
    "海面",
    mediaGradient(
      dark
        ? ["#153c67", "#315b99", "#126985", "#073657"]
        : ["#a6e6d6", "#cae3d8", "#96ddda", "#04748e"],
      177,
    ),
    sea,
    1,
    0,
    [0, 300, 332, 852],
  );
  glow("浅滩", 0.245, 0.55, 0.495, 0.299, pick("#ecf9f1", "#2a87a4"), 0.5);
  layer(
    "shore",
    "浅岸",
    mediaGradient(
      dark
        ? ["#13436a", "#7cc5fc", "#82dbff"]
        : ["#b9e7d8", "#eff9f4", "#beffff"],
      120,
    ),
    "M0 301C166 346 272 454 304 574L301 577C267 456 164 350 0 306Z",
    0.7,
    0,
    [0, 300, 305, 578],
  );
  layer(
    "depth",
    "海湾",
    radial(
      0.18,
      0.41,
      0.713,
      0.598,
      dark
        ? ["#4578a2", "#1d607a", "#19588c", "#143273", "#040c30"]
        : ["#c0e4dc", "#c4e8df", "#96dcd9", "#70c6ca", "#146f81"],
    ),
    sea,
    0.69,
    0,
    [0, 300, 332, 852],
  );
  glow("晨雾", 0.45, 0.61, 0.5, 0.22, pick("#dcebe9", "#2875af"), 0.54);
  const seam = "M0 805C152 761 282 613 352 433";
  layer(
    "fold",
    "海浪",
    radial(
      0.474,
      0.667,
      0.391,
      0.364,
      dark
        ? ["#309ca1", "#055178", "#0f395c", "#08152b"]
        : ["#a6ece4", "#91ded5", "#40b1bf", "#004361"],
    ),
    seam + "Q302 549 314 861H0Z",
    0.84,
    4,
    [0, 419, 366, 852],
  );
  glow("海沫", 0.795, 0.78, 0.092, 0.308, pick("#ebffff", "#2f9fe7"), 0.31);
  glow("浪尖", 0.925, 0.659, 0.149, 0.235, pick("#f9faff", "#3355a9"), 0.43);
  glow("深海", 0.042, 0.999, 0.38, 0.19, pick("#003f5c", "#030b20"), 0.68);
  layer(
    "seam",
    "折光线",
    mediaGradient(
      dark
        ? ["#5eb4ff", "#69ffff", "#3749dd", "#0f1e86"]
        : ["#faffff", "#ecfdff", "#5bceff", "#012a53"],
      210,
    ),
    seam + "C283 615 151 763.5 0 807.2Z",
    0.96,
    0,
    [0, 432, 353, 809],
  );
}
