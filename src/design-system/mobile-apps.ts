import type { DesignNode } from "../domain/document";
import type { DetailBuilder, SymbolName } from "./mobile-detail";
import { mediaGradient } from "./mobile-media";

type Path = NonNullable<DesignNode["vector"]>["paths"][number];
const solid = (d: string, fillColor?: string): Path => ({
  d,
  fill: true,
  strokeWidth: 0,
  ...(fillColor && { fillColor }),
});
const stroke = (
  d: string,
  strokeWidth: number,
  strokeColor?: string,
): Path => ({
  d,
  fill: false,
  strokeWidth,
  lineCap: "round",
  lineJoin: "round",
  ...(strokeColor && { strokeColor }),
});
const square = {
  radius: 14,
  cornerCurve: "continuous" as const,
  // Older Forma readers use the original smoothing fallback.
  cornerSmoothing: 0.68,
  cornerSmoothingModel: "figma" as const,
  clipContent: true,
};

export const applications = [
  "Calendar",
  "Mixer",
  "Video",
  "Photo",
  "Send",
  "Weather",
  "Notes",
  "Routes",
  "Phone",
  "Compass",
  "Message",
  "Music",
] as const;

// Tiles share the same canvas, both as independent apps and inside a dock.
// Keep the artwork as native paths so designers can change individual colours.
export function appIcon(
  b: DetailBuilder,
  key: string,
  x: number,
  y: number,
  app: string,
) {
  const white = b.theme.whiteInk;
  const tile =
    key === "root"
      ? b.root
      : b.add("frame", key, "root", { x, y, width: 61, height: 61 }, app);
  const ground = (...colors: string[]) =>
    Object.assign(tile.style, {
      ...square,
      fill: white,
      gradient: mediaGradient(colors, 170),
    });
  const vector = (id: string, paths: Path[]) => {
    const n = b.add(
      "vector",
      key + "-" + id,
      tile.id,
      { width: 61, height: 61, color: white },
      id,
    );
    n.vector = { width: 60, height: 60, paths };
  };
  ground("#ffffff", "#f6f7fa");
  switch (app) {
    case "Calendar":
      b.text(
        "weekday",
        "FRI",
        1,
        6,
        59,
        11,
        {
          color: b.theme.badge,
          fontWeight: 650,
          textAlign: "center",
          height: 14,
          lineHeight: 14,
        },
        tile.id,
      );
      b.text(
        "day",
        "8",
        1,
        17,
        59,
        35,
        {
          color: b.theme.island,
          letterSpacing: -1,
          fontWeight: 450,
          textAlign: "center",
          height: 44,
          lineHeight: 39,
        },
        tile.id,
      );
      break;
    case "Mixer":
      ground("#373940", "#14161c");
      vector("levels", [
        stroke(
          "M11 28H14 M46 28H49 M18 20V37 M42 20V37 M24 14V43 M36 14V43 M30 21V36",
          3.8,
          "#d5dbe8",
        ),
        stroke("M24 49H25 M30 49H31 M36 49H37", 1.7, "#77e9b5"),
      ]);
      break;
    case "Video":
      vector("film", [
        solid(
          "M14 14Q30 10 46 14Q55 15 54 30Q55 45 46 46Q30 50 14 46Q5 45 6 30Q5 15 14 14Z",
          "#fa1d46",
        ),
        solid("M25 22Q25 20 27 21L40 29Q42 30 40 31L27 39Q25 40 25 38Z"),
        stroke("M14 19H18 M42 41H46", 1.8, "#ff809e"),
      ]);
      break;
    case "Photo":
      vector(
        "petals",
        [
          "#ff4161",
          "#ff9723",
          "#ffce26",
          "#83d34e",
          "#03cbaf",
          "#1ba2ff",
          "#6653de",
          "#dc55ca",
        ].map((color, i) => {
          const a = (i * Math.PI) / 4;
          const u = 30 + Math.sin(a) * 14,
            v = 30 - Math.cos(a) * 14;
          return {
            ...solid(
              "M" +
                (u - 8.5) +
                " " +
                v +
                "a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0",
              color,
            ),
            opacity: 0.88,
          };
        }),
      );
      break;
    case "Send":
      ground("#259aff", "#0156ed");
      vector("kite", [
        solid("M8 16L52 11L35 50L27 34L48 14L23 30Z"),
        solid("M22 32L25 46L30 41L26 33Z", "#9bdaff"),
      ]);
      break;
    case "Weather":
      ground("#257aff", "#66c9fa");
      vector("sky", [
        solid("M14 23A10 10 0 1 1 34 23A10 10 0 1 1 14 23", "#ffd72e"),
        solid("M16 45C2 44 6 28 18 29C20 13 43 14 43 30C56 28 57 45 46 45Z"),
      ]);
      break;
    case "Notes":
      ground("#0189ff", "#0850c4");
      vector("pages", [
        stroke("M14 13H35L44 22V47H14Z M34 14V23H43 M21 29H37 M21 36H32", 3.6),
      ]);
      break;
    case "Routes":
      ground("#ff1642", "#cd0034");
      vector("route", [stroke("M15 16H43L15 44H43L34 35", 4.8)]);
      break;
    case "Phone":
      ground("#63ef73", "#00bf44");
      vector("receiver", [
        solid(
          "M12 12Q16 8 20 12L26 21Q27 23 25 25L22 28Q29 38 34 38L37 34Q39 32 42 34L50 40Q53 44 47 49C36 57 3 25 12 12Z",
        ),
      ]);
      break;
    case "Compass":
      vector("compass", [
        solid("M7 30A23 23 0 1 1 53 30A23 23 0 1 1 7 30", "#168dff"),
        stroke(
          Array.from({ length: 32 }, (_, i) => {
            const a = (i * Math.PI) / 16,
              r = i % 4 ? 18 : 16;
            const point = (s: number) =>
              (30 + Math.cos(a) * s).toFixed(2) +
              " " +
              (30 + Math.sin(a) * s).toFixed(2);
            return "M" + point(r) + "L" + point(20.5);
          }).join(" "),
          1,
        ),
        solid("M46 13L33 33L14 47L27 27Z"),
        solid("M46 13L33 33L27 27Z", "#ff384b"),
        solid("M28 30A2 2 0 1 0 32 30A2 2 0 1 0 28 30", "#20375a"),
      ]);
      break;
    case "Message":
      ground("#00e386", "#00ae4c");
      vector("chat", [
        solid(
          "M30 10C58 10 59 43 32 43Q28 43 25 42L12 48L15 38C1 28 8 10 30 10Z",
        ),
        stroke("M20 27H20.5 M30 27H30.5 M40 27H40.5", 4.6, "#00b954"),
      ]);
      break;
    case "Music":
      vector("melody", [
        solid(
          "M22 15L47 9V38C47 48 31 50 32 41Q32 36 43 35V20L26 24V43C26 52 10 54 11 45Q11 40 22 39Z",
          "#101014",
        ),
      ]);
      break;
  }
}

const hues = [
  "#008cff",
  "#ff7225",
  "#fffefe",
  "#1dc17e",
  "#fc3954",
  "#6649ed",
  "#242537",
  "#1dbed6",
  "#f4c10a",
];
const lights = [
  "#4dbdff",
  "#ffa42c",
  "#ffffff",
  "#61e683",
  "#fc8397",
  "#9271fc",
  "#575864",
  "#22dee9",
  "#ffdf39",
];
const symbols: SymbolName[] = [
  "document",
  "cloud",
  "sun",
  "activity",
  "calendar",
  "headphones",
  "person",
  "play",
  "pin",
  "heart",
  "mail",
  "photo",
  "moon",
  "star",
  "video",
  "folder",
  "shield",
  "sparkles",
  "settings",
  "clock",
  "grid",
  "radio",
  "compose",
  "tag",
];

export function miniApps(b: DetailBuilder, seed: number, count: number) {
  for (let i = 0; i < count; i++) {
    const index = i * 7 + seed * 3 + Math.floor(i / 3) * seed;
    const hue = (index + Math.floor((seed + i) / 3)) % hues.length;
    const color = hues[hue];
    const x = 11 + ((14 * i) % 42),
      y = 11 + 14 * Math.floor(i / 3),
      name = "app-" + i;
    const tile = b.add(
      "frame",
      name,
      "root",
      {
        x,
        y,
        width: 11,
        height: 11,
        radius: 2.8,
        fill: color,
        gradient: mediaGradient([lights[hue], color], 165),
      },
      "小图标 " + (i + 1),
    );
    const symbol = symbols[(index + seed) % symbols.length];
    const glyph = b.icon(
      name + "-mark",
      symbol,
      1.45,
      1.45,
      8.1,
      color === hues[2] ? hues[(i + seed) % 2] : b.theme.whiteInk,
      tile.id,
    );
    glyph.vector!.paths[0].strokeWidth = 2.6;
    glyph.vector!.paths[0].fill = [
      "moon",
      "heart",
      "pin",
      "star",
      "play",
      "cloud",
    ].includes(symbol);
  }
}
