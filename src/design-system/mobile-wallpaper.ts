import type { MobileDrawing } from "./mobile-layout";
import { mediaGradient } from "./mobile-media";

// Original, individually editable Bézier folds. The arcs pass beneath the
// lock widgets and floating dock so the lens has actual colour boundaries to
// sample. Both artboard orientations use the same normalized drawing.
export function tidalWallpaper(b: MobileDrawing) {
  const { width, height } = b.root.style;
  const night = b.appearance === "Dark";
  const art = b.add(
    "frame",
    "tide",
    "root",
    {
      width,
      height,
      clipContent: true,
      gradient: mediaGradient(
        night
          ? ["#07142f", "#153a7f", "#42277e", "#1a133e"]
          : ["#6dbdf8", "#d0f5fc", "#bcb1f8", "#ffbe96"],
        160,
      ),
    },
    "壁纸 · 潮汐",
  );
  const band = (
    id: string,
    name: string,
    d: string,
    angle: number,
    day: string[],
    dark: string[],
    opacity = 1,
    blur = 0,
  ) => {
    const path = b.add(
      "vector",
      "tide-" + id,
      art.id,
      {
        width,
        height,
        gradient: mediaGradient(night ? dark : day, angle),
        opacity,
        ...(blur ? { blur } : {}),
      },
      name,
    );
    path.vector = {
      width: 390,
      height: 844,
      stretch: true,
      fillFromStyle: true,
      paths: [{ d, fill: true, strokeWidth: 0 }],
    };
  };
  const radiance = (
    name: string,
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: string,
    energy: number,
  ) => {
    const a = 0.5 / rx,
      d = 0.5 / ry;
    b.add(
      "rectangle",
      "tide-glow-" + name,
      art.id,
      {
        width,
        height,
        gradient: {
          type: "radial",
          angle: 0,
          paintTransform: { a, b: 0, c: 0, d, e: 0.5 - a * x, f: 0.5 - d * y },
          stops: [
            { color, opacity: energy, offset: 0 },
            { color, opacity: 0.47 * energy, offset: 0.52 },
            { color, opacity: 0, offset: 1 },
          ],
        },
      },
      name,
    );
  };
  band(
    "sky",
    "天光",
    "M0 0 H390 V53 C342 232 28 172 0 347 Z",
    161,
    ["#60c7fe", "#2175e3", "#245bea", "#4598ff"],
    ["#050729", "#39218a", "#3f257e", "#8a427e"],
  );
  radiance("海蓝", 0.83, 0.12, 0.53, 0.22, night ? "#204dfe" : "#42eaff", 0.88);
  radiance("日出", 0.05, 0.01, 0.42, 0.21, night ? "#732fc0" : "#b6edff", 0.86);
  band(
    "light",
    "晨曦",
    "M390 0 C387 218 78 118 0 358 L0 392 C46 210 390 251 390 52 Z",
    129,
    ["#7df6ff", "#67b8fb", "#ddffff", "#ff7990"],
    ["#0e1c78", "#405adb", "#d673b0", "#ac36c1"],
    0.87,
    8,
  );
  band(
    "crest",
    "天际线",
    "M390 24 C355 238 90 136 0 322 L0 349 C69 135 344 274 390 26 Z",
    86,
    ["#3d5dff", "#5ed6ff", "#dbffff", "#3ca0fc"],
    ["#28184f", "#9063f8", "#ffc3cb", "#1a7ce2"],
    0.79,
  );
  band(
    "depth",
    "远潮",
    "M0 293 C78 164 262 378 390 100 V503 C182 536 152 364 0 474 Z",
    160,
    ["#239df3", "#89c5fe", "#c2ffff", "#72e3ed", "#1882f7"],
    ["#283f9d", "#062669", "#3c6db3", "#942bc9", "#4d26a0"],
  );
  radiance(
    "内湾",
    -0.01,
    0.36,
    0.74,
    0.112,
    night ? "#013def" : "#c8fbff",
    0.8,
  );
  radiance("波影", 0.78, 0.39, 0.6, 0.11, night ? "#010d35" : "#305be1", 0.68);
  band(
    "breaker",
    "主浪",
    "M0 536 C94 275 262 560 390 194 V844 H0 Z",
    155,
    ["#baf2ff", "#23ddff", "#2777ee", "#2634c5", "#624ee3"],
    ["#052037", "#29aaf3", "#0839af", "#14095f", "#150c43"],
  );
  band(
    "edge",
    "浪尖",
    "M0 531 C94 269 262 557 390 191 V210 C272 601 74 269 0 556 Z",
    108,
    ["#3381fd", "#ccfaff", "#ffffff", "#94efff"],
    ["#3030f6", "#76f9ff", "#b39eff", "#489ae3"],
    0.9,
  );
  band(
    "flare",
    "折光",
    "M0 550 C92 287 315 603 390 179 V269 C302 555 100 350 0 574 Z",
    113,
    ["#00236a", "#1578fd", "#86f4f4", "#006aed"],
    ["#031558", "#2375b4", "#12dfcf", "#1b42bb"],
    0.8,
    9,
  );
  radiance(
    "水光",
    0.95,
    0.359,
    0.31,
    0.165,
    night ? "#00edfe" : "#79ffec",
    0.85,
  );
  band(
    "twist",
    "回流",
    "M0 534 C158 757 240 334 390 455 V844 H0 Z",
    137,
    ["#362b99", "#414bd8", "#e380c6", "#ffe4db", "#ff8c64"],
    ["#181257", "#332b96", "#732b98", "#a44299", "#330b54"],
  );
  radiance("微光", 0.24, 0.67, 0.4, 0.13, night ? "#2022ae" : "#ffe1e6", 0.66);
  band(
    "silk",
    "霞光",
    "M0 551 C144 731 248 357 390 472 V588 C236 386 121 820 0 635 Z",
    122,
    ["#3f43f2", "#bcaeff", "#ffa399", "#ffeaca", "#ff9b56"],
    ["#291176", "#9a4cdc", "#c548de", "#f2965b", "#7e27aa"],
    1,
    2,
  );
  band(
    "near",
    "近潮",
    "M0 658 C123 773 277 401 390 544 V844 H0 Z",
    161,
    ["#ffe2be", "#fff9f3", "#f59ab6", "#8b99ff", "#74ccff"],
    ["#ec9a6a", "#cf5c98", "#622fb4", "#2636a8", "#0c102b"],
  );
  radiance("落日", 0.9, 0.64, 0.43, 0.175, night ? "#fd5f69" : "#ffeeae", 0.81);
  band(
    "shore",
    "岸线",
    "M0 815 C91 666 342 806 390 508 V844 H0 Z",
    132,
    ["#f8f1ff", "#6de7ff", "#2589f3", "#3148d2"],
    ["#4635aa", "#1069e6", "#262588", "#100d48"],
  );
  radiance(
    "浅滩",
    0.15,
    0.98,
    0.68,
    0.145,
    night ? "#1220cc" : "#3df5ef",
    0.88,
  );
  radiance("岸影", 1, 0.98, 0.7, 0.15, night ? "#0b061e" : "#4539c6", 0.85);
}
