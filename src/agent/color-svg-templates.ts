import { svgHexColor } from "./icon-library";

const ivory = "#fff8df",
  gold = "#ffcf66",
  coral = "#f45e56",
  ink = "#82384b";
function path(d: string, fill: string) {
  return '<path d="' + d + '" fill="' + fill + '"/>';
}
function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
}
function circle(x: number, y: number, r: number, fill: string) {
  return (
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>'
  );
}
interface Badge {
  name: string;
  match: RegExp;
  primary: string;
  accent: string;
  symbol: string;
}
const categories: Badge[] = [
  {
    name: "subsidy",
    match: /subsidy|补贴|钞票|返现/i,
    primary: "#087763",
    accent: "#57cd91",
    symbol:
      rect(9, 19, 28, 17, 4, "#b9e881") +
      rect(12, 15, 27, 17, 4, ivory) +
      circle(26, 23.5, 6, gold) +
      path("M25 19h2v9h-2z", ink),
  },
  {
    name: "red-packet",
    match: /red[ -]?packet|红包|压岁/i,
    primary: "#b9233d",
    accent: "#ff8050",
    symbol:
      rect(13, 10, 22, 28, 4, coral) +
      path("M13 13q11 17 22 0v-1H13z", gold) +
      circle(24, 23, 4, ivory),
  },
  {
    name: "live",
    match: /\blive(?:stream)?\b|直播/i,
    primary: "#a32883",
    accent: "#fe868c",
    symbol:
      rect(9, 15, 24, 19, 5, ivory) +
      path("M31 21l8-5v17l-8-5z", gold) +
      path("M18 19l8 5-8 5z", coral),
  },
  {
    name: "flash-sale",
    match: /flash|lightning|秒杀|闪电|限时/i,
    primary: "#e34222",
    accent: "#ffc34c",
    symbol:
      path("M24 9h11l-8 12h9L16 40l5-15h-9z", gold) +
      path("M24 9h7L20 23h-8z", ivory),
  },
  {
    name: "group-buy",
    match: /group[ -]?buy|拼团|聚划算|团购/i,
    primary: "#bd3765",
    accent: "#ff925e",
    symbol:
      circle(16, 20, 5, gold) +
      path("M7 34q0-15 10-12 8 0 9 12z", gold) +
      circle(28, 17, 6, ivory) +
      path("M17 35q0-13 11-13t12 13z", ivory),
  },
  {
    name: "fresh-food",
    match: /fresh|fruit|cherr|生鲜|水果|车厘子|樱桃/i,
    primary: "#227c51",
    accent: "#9ad26c",
    symbol:
      path("M15 28q5-6 10-18l3 1q-3 11 3 15l-3 1q-5-6-4-10l-6 12z", "#485837") +
      path("M26 13q4-8 12-5-1 6-12 5z", "#c9ed80") +
      circle(16, 30, 7, "#ff795f") +
      circle(30, 28, 7, "#cc3157") +
      circle(14, 28, 2, ivory) +
      circle(28, 26, 1.6, ivory),
  },
  {
    name: "snacks",
    match: /snack|nuts?|food|坚果|零食|美食|糕点|点心/i,
    primary: "#aa5637",
    accent: "#ffb66b",
    symbol:
      path("M11 28q3-13 16-14 4 13-4 19-8 6-12-5z", gold) +
      path("M14 31l11-15q-1 10-11 15z", "#c38038") +
      path("M24 32q1-11 11-12 5 11-1 15-7 5-10-3z", ivory),
  },
  {
    name: "beauty",
    match: /beauty|cosmetic|skin|美妆|护肤|彩妆/i,
    primary: "#a14477",
    accent: "#f8a5af",
    symbol:
      rect(12, 20, 13, 17, 3, ivory) +
      rect(15, 13, 7, 9, 1, gold) +
      rect(27, 25, 9, 12, 2, "#a84d62") +
      path("M29 25V15l5-4v14z", "#fc747c"),
  },
  {
    name: "apparel",
    match: /apparel|cloth|fashion|服饰|新衣|服装/i,
    primary: "#4e5aaf",
    accent: "#b3a4ff",
    symbol:
      path("M18 12l-9 7 5 7 3-2v12h15V24l3 2 5-7-10-7q-5 7-12 0z", ivory) +
      path("M21 13q3 5 7 0l-1 6h-5z", gold) +
      rect(26, 22, 4, 4, 1, "#a7b9fa"),
  },
  {
    name: "success",
    match: /success|check|成功|对勾|完成/i,
    primary: "#06876f",
    accent: "#80d69d",
    symbol:
      circle(24, 24, 14, "#b2edc8") +
      circle(24, 23, 11, ivory) +
      path("M16 23l5 5 11-12 2 3-13 14-7-8z", "#178e68"),
  },
  {
    name: "coupon",
    match: /coupon|ticket|领券|优惠券/i,
    primary: "#c34135",
    accent: "#ffad68",
    symbol:
      path("M10 15h28v6q-7 3 0 6v6H10v-6q7-3 0-6z", ivory) +
      rect(28, 17, 2, 4, 1, coral) +
      rect(28, 23, 2, 3, 1, coral) +
      rect(28, 28, 2, 3, 1, coral) +
      path("M14 19h10l-2 3h-6zm3 5h5v3h-5z", coral),
  },
  {
    name: "delivery",
    match: /delivery|shipping|包邮|物流|快递/i,
    primary: "#196b9a",
    accent: "#72cbce",
    symbol:
      rect(8, 16, 20, 15, 3, ivory) +
      path("M28 20h7l5 7v4H28z", gold) +
      path("M30 22h4l3 4h-7z", "#36939c") +
      circle(15, 32, 4, "#295268") +
      circle(32, 32, 4, "#295268"),
  },
  {
    name: "vip",
    match: /vip|member|medal|福卡|会员|勋章|奖章/i,
    primary: "#90602d",
    accent: "#e9ba71",
    symbol:
      path("M15 27l-3 12 7-4 3 4 4-13zm12 0 4 12 3-5 5 2-6-12z", coral) +
      circle(24, 21, 12, gold) +
      circle(24, 21, 9, ivory) +
      path("M24 14l2 4 5 1-4 4 1 4-4-2-5 2 1-5-3-3 5-1z", "#bf8439"),
  },
  {
    name: "empty",
    match: /empty|inbox|空状态|暂无|空空/i,
    primary: "#61849a",
    accent: "#bbd5cd",
    symbol:
      path("M9 26l8-12h15l8 12-3 10H12z", ivory) +
      path("M12 25l7-8h11l7 8H27l-3 4-3-4z", "#7ca9b8") +
      circle(32, 10, 2, gold),
  },
  {
    name: "gift",
    match: /gift|present|festival|年货|礼盒|礼物|新春|春节/i,
    primary: "#b93349",
    accent: "#ff9965",
    symbol:
      rect(12, 21, 24, 16, 3, ivory) +
      rect(10, 17, 28, 7, 2, gold) +
      rect(22, 17, 5, 20, 1, coral) +
      path("M24 17q-14-1-9-7 4-4 9 7zm0 0q5-12 10-8 5 6-10 8z", ivory),
  },
];
const category: Badge = {
  name: "category",
  match: /category|分类/i,
  primary: "#346bb1",
  accent: "#7fcbdc",
  symbol:
    rect(11, 11, 11, 11, 3, ivory) +
    circle(31, 16, 6, gold) +
    rect(11, 26, 11, 11, 4, "#9ce8d6") +
    rect(26, 25, 11, 11, 3, ivory),
};

// Forma's HTML compiler stores per-path solid paints. Keep an editable color ramp
// underneath the continuous SVG paint so both consumers retain the badge surface.
function gradientSurface(accent: string, primary: string, id: string) {
  const edges = [2, 5.5, 9, 12.5, 16, 20, 24, 28, 32, 35.5, 39, 42.5, 46];
  const leftEdge = (y: number) => {
    const dy = Math.max(16 - y, y - 32, 0);
    return Number((16 - Math.sqrt(14 * 14 - dy * dy)).toFixed(2));
  };
  const bands = edges.slice(1).map((bottom, i) => {
    const top = edges[i],
      x = leftEdge(top),
      endX = leftEdge(bottom);
    const weight = ((top + bottom) / 2 - 2) / 44;
    const fill =
      "#" +
      [1, 3, 5]
        .map((offset) => {
          const start = parseInt(accent.slice(offset, offset + 2), 16);
          const end = parseInt(primary.slice(offset, offset + 2), 16);
          return Math.round(start + (end - start) * weight)
            .toString(16)
            .padStart(2, "0");
        })
        .join("");
    const edge = top >= 16 && bottom <= 32 ? "L" : "A14 14 0 0 1 ";
    return path(
      `M${x} ${top}H${48 - x}${edge}${48 - endX} ${bottom}H${endX}${edge}${x} ${top}Z`,
      fill,
    );
  });
  return (
    rect(2, 2, 44, 44, 14, primary) +
    bands.join("") +
    rect(2, 2, 44, 44, 14, `url(#${id})`)
  );
}
export function generateColorBadgeSvg(input: {
  query: string;
  primaryColor?: string;
  accentColor?: string;
  size?: number;
}) {
  const badge =
    categories.find((row) => row.match.test(input.query)) ?? category;
  const primary = svgHexColor(input.primaryColor) || badge.primary;
  const accent = svgHexColor(input.accentColor) || badge.accent;
  const size = Math.max(1, Math.min(1024, Math.round(input.size || 48)));
  const id = "badge-" + badge.name + primary.slice(1) + accent.slice(1);
  const surface = gradientSurface(accent, primary, id);
  return {
    name: badge.name,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}">
<defs><linearGradient id="${id}" x2="0%" y2="100%"><stop stop-color="${accent}"/><stop offset="1" stop-color="${primary}"/></linearGradient></defs>
${surface}<path d="M5 21Q5 5 19 5h12q7 0 10 6-17-4-36 10z" fill="#ffffff" opacity=".22"/>${badge.symbol}</svg>`,
  };
}
