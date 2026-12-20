import {
  defaultStyle,
  type DesignNode,
  type NodeStyle,
} from "../domain/document";
export type Appearance = "Light" | "Dark";
export const baseThemes = {
  Light: {
    canvas: "#f3f5f9",
    surface: "#ffffff",
    secondary: "#e9edf4",
    text: "#192234",
    muted: "#778195",
    border: "#dce2ec",
    accent: "#246bfd",
    tint: "#e6eeff",
    danger: "#df354d",
    success: "#25a975",
  },
  Dark: {
    canvas: "#11151d",
    surface: "#202734",
    secondary: "#303a4c",
    text: "#f5f7fc",
    muted: "#a0acc0",
    border: "#394459",
    accent: "#77a3ff",
    tint: "#253d66",
    danger: "#ff7588",
    success: "#52d6a2",
  },
} as const;
// The native starter palette is also used outside Forma Mobile. Keep its
// primitive and semantic collections stable when adding mobile-only roles.
export const mobileThemes = {
  Light: {
    ...baseThemes.Light,
    paper: "#fefefe",
    ink: "#070709",
    chrome: "#f6f6f7",
    whiteInk: "#fffefe",
    badge: "#ff383c",
    indigo: "#5856d6",
    orange: "#bd5700",
    teal: "#007f85",
    secondaryLabel: "#626979",
    island: "#060608",
    onAccent: "#fefeff",
    glassAccent: "#154cc8",
    glassTeal: "#004950",
    glassMuted: "#213248",
    glassSecondaryLabel: "#3a485f",
  },
  Dark: {
    ...baseThemes.Dark,
    paper: "#09090b",
    ink: "#fafafa",
    chrome: "#28282b",
    whiteInk: "#fffefe",
    badge: "#ff4245",
    indigo: "#aaa5ff",
    orange: "#ffad59",
    teal: "#64d7de",
    secondaryLabel: "#b6bfce",
    island: "#060608",
    onAccent: "#091629",
    glassAccent: "#a2c7ff",
    glassTeal: "#90f6f2",
    glassMuted: "#dce5f3",
    glassSecondaryLabel: "#d4dcea",
  },
} as const;
export type MobileTheme = (typeof mobileThemes)[Appearance];
export const mobileTypography = [
  { name: "Display", size: 34, lineHeight: 41, weight: 700 },
  { name: "Title", size: 28, lineHeight: 35, weight: 700 },
  { name: "Heading", size: 22, lineHeight: 28, weight: 600 },
  { name: "Body", size: 17, lineHeight: 24, weight: 400 },
  { name: "Label", size: 15, lineHeight: 20, weight: 600 },
  { name: "Footnote", size: 13, lineHeight: 18, weight: 400 },
  { name: "Caption", size: 11, lineHeight: 16, weight: 500 },
] as const;
export const mobileIcons = {
  compose:
    "M12 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V12 M9 12L19 2L22 5L12 15L8 16Z M16 5L19 8",
  trash: "M3 6H21 M9 5V3H15V5 M6 7L7 21H17L18 7 M10 10V17 M14 10V17",
  archive: "M3 4H21V8H3Z M5 8V20H19V8 M10 12H14",
  reply: "M10 5L2 12L10 19V15Q18 14 22 20Q22 9 10 9Z",
  attachment:
    "M8 12L15 5Q19 1 22 5Q24 8 20 12L11 21Q6 24 3 20Q0 16 4 12L14 2 M17 8L9 16Q6 19 5 16Q5 15 7 13L9 11",
  flag: "M5 22V3Q10 1 14 4Q17 6 21 4V15Q18 17 14 15Q10 12 5 14",
  video: "M3 6H15V18H3Z M15 10L22 6V18L15 14",
  mic: "M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11Z M5 11A7 7 0 0 0 19 11 M12 18V22",
  up: "M12 20V4 M5 11L12 4L19 11",
  down: "M5 9L12 16L19 9",
  sidebar: "M2 4H22V20H2Z M9 4V20 M5 8H6 M5 12H6",
  document: "M5 2H14L20 8V22H5Z M14 2V8H20 M9 12H16 M9 16H14",
  photo: "M2 4H22V20H2Z M3 18L9 12L13 16L17 11L22 17 M16 8H17",
  pin: "M12 22Q4 14 4 10A8 8 0 0 1 20 10Q20 14 12 22Z M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10",
  star: "M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z",
  wifi: "M2 8Q12 0 22 8 M5 12Q12 6 19 12 M8 16Q12 12 16 16 M12 19V20",
  activity: "M2 12H7L10 4L14 20L17 12H22",
  moon: "M10 3A9 9 0 1 0 21 14A9 9 0 0 1 10 3Z",
  tag: "M3 3H12L22 13L13 22L3 12Z M8 8H9",
  lock: "M5 10H19V21H5Z M8 10V6A4 4 0 1 1 16 6V10 M12 14V17",
  play: "M7 3 L21 12 L7 21 Z",
  pause: "M8 4 V20 M16 4 V20",
  previous: "M5 4 V20 M20 4 L7 12 L20 20 Z",
  next: "M19 4 V20 M4 4 L17 12 L4 20 Z",
  radio:
    "M5 6 C-1 12 5 18 5 18 M19 6 C25 12 19 18 19 18 M8 9 C5 12 8 15 8 15 M16 9 C19 12 16 15 16 15 M12 11 V13",
  clock: "M21 12 A9 9 0 1 1 3 12 A9 9 0 1 1 21 12 M12 6 V12 L16 15",
  download: "M12 3 V16 M7 11 L12 16 L17 11 M4 17 V21 H20 V17",
  headphones:
    "M3 14 V11 A9 9 0 0 1 21 11 V14 M3 12 H7 V21 H3 Z M17 12 H21 V21 H17 Z",
  sparkles:
    "M12 2 L15 9 L22 12 L15 15 L12 22 L9 15 L2 12 L9 9 Z M20 2 V6 M18 4 H22",
  shuffle:
    "M3 6 H7 L17 18 H21 M17 14 L21 18 L17 22 M3 18 H7 L17 6 H21 M17 2 L21 6 L17 10",
  repeat: "M3 8 V5 H20 M17 2 L20 5 L17 8 M21 16 V19 H4 M7 16 L4 19 L7 22",
  monitor: "M2 3 H22 V17 H2 Z M12 17 V21 M7 21 H17",
  volume:
    "M3 9 H7 L12 4 V20 L7 15 H3 Z M16 8 C20 12 16 16 16 16 M19 4 C25 12 19 20 19 20",
  list: "M8 5 H21 M8 12 H21 M8 19 H21 M3 5 H4 M3 12 H4 M3 19 H4",
  expand: "M8 3 H3 V8 M16 3 H21 V8 M21 16 V21 H16 M3 16 V21 H8",

  back: "M15 5 L8 12 L15 19",
  forward: "M9 5 L16 12 L9 19",
  close: "M6 6 L18 18 M18 6 L6 18",
  plus: "M12 5 V19 M5 12 H19",
  minus: "M5 12 H19",
  check: "M5 12 L10 17 L20 6",
  search: "M16 16 L21 21 M18 10 A8 8 0 1 1 2 10 A8 8 0 1 1 18 10",
  home: "M3 11 L12 3 L21 11 M5 9 V21 H10 V15 H14 V21 H19 V9",
  grid: "M3 3 H9 V9 H3 Z M15 3 H21 V9 H15 Z M3 15 H9 V21 H3 Z M15 15 H21 V21 H15 Z",
  person:
    "M16 7 A4 4 0 1 1 8 7 A4 4 0 1 1 16 7 M4 21 V19 C4 12 20 12 20 19 V21",
  bell: "M5 17 H19 L17 14 V9 C17 2 7 2 7 9 V14 Z M10 21 H14",
  mail: "M3 5 H21 V19 H3 Z M3 5 L12 13 L21 5",
  heart: "M12 21 L3 12 C-3 3 8 0 12 7 C16 0 27 3 21 12 Z",
  share: "M12 15 V2 M7 7 L12 2 L17 7 M5 11 V21 H19 V11",
  folder: "M3 7 V4 H10 L13 7 H21 V21 H3 Z",
  settings: "M4 6 H20 M4 12 H20 M4 18 H20 M8 3 V9 M16 9 V15 M10 15 V21",
  calendar: "M3 5 H21 V21 H3 Z M7 2 V8 M17 2 V8 M3 10 H21",
  cloud: "M5 19 C-2 18 0 9 6 10 C6 0 20 1 19 11 C26 12 23 20 18 19 Z",
  sun: "M16 12 A4 4 0 1 1 8 12 A4 4 0 1 1 16 12 M12 1 V4 M12 20 V23 M1 12 H4 M20 12 H23 M4 4 L6 6 M18 18 L20 20 M20 4 L18 6 M6 18 L4 20",
  shield:
    "M12 2 L21 6 V12 C21 18 12 22 12 22 C12 22 3 18 3 12 V6 Z M7 12 L11 16 L17 9",
  more: "M4 12 H5 M11 12 H12 M18 12 H19",
} as const;

/** Original vector paths and geometry; no SF Symbols, Apple images or bundled fonts. */
export class MobileBuilder {
  readonly nodes: DesignNode[] = [];
  readonly theme: MobileTheme;
  constructor(
    readonly appearance: Appearance,
    readonly name: string,
    width: number,
    height: number,
  ) {
    this.theme = mobileThemes[appearance];
    this.add(
      "frame",
      "root",
      null,
      { width, height, fill: this.theme.surface, radius: 18, padding: 0 },
      name,
    );
  }
  get root() {
    return this.nodes[0];
  }
  add(
    type: DesignNode["type"],
    key: string,
    parentId: string | null,
    style: Partial<NodeStyle>,
    name = key,
    text = "",
  ) {
    const node: DesignNode = {
      id: key,
      templateKey: key,
      parentId,
      type,
      name,
      text,
      hidden: false,
      locked: false,
      style: {
        ...defaultStyle,
        padding: 0,
        radius: 0,
        fontSize: 17,
        fontFamily: "system-ui, sans-serif",
        lineHeight: 24,
        color: this.theme.text,
        fill: this.theme.surface,
        ...style,
      },
    };
    this.nodes.push(node);
    return node;
  }
  box(
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Partial<NodeStyle> = {},
    parent = "root",
  ) {
    return this.add("rectangle", key, parent, {
      x,
      y,
      width,
      height,
      ...style,
    });
  }
  text(
    key: string,
    text: string,
    x: number,
    y: number,
    width: number,
    size = 17,
    style: Partial<NodeStyle> = {},
    parent = "root",
  ) {
    return this.add(
      "text",
      key,
      parent,
      {
        x,
        y,
        width,
        height: Math.ceil(size * 1.5),
        fontSize: size,
        lineHeight: Math.ceil(size * 1.5),
        ...style,
      },
      text.slice(0, 30) || key,
      text,
    );
  }
  icon(
    key: string,
    icon: keyof typeof mobileIcons,
    x: number,
    y: number,
    size = 24,
    color: string = this.theme.text,
    parent = "root",
  ) {
    const node = this.add("vector", key, parent, {
      x,
      y,
      width: size,
      height: size,
      color,
    });
    node.vector = {
      width: 24,
      height: 24,
      paths: [{ d: mobileIcons[icon], fill: false, strokeWidth: 1.8 }],
    };
    return node;
  }
  separator(y: number, inset = 16, width = this.root.style.width - inset * 2) {
    return this.box(`separator-${y}`, inset, y, width, 1, {
      fill: this.theme.border,
    });
  }
  glass() {
    Object.assign(this.root.style, {
      fillOpacity: 0.84,
      backdropBlur: 24,
      stroke: this.theme.border,
      strokeWidth: 1,
      shadows: [
        {
          x: 0,
          y: 8,
          blur: 32,
          spread: -8,
          color: "#102040",
          opacity: this.appearance === "Light" ? 0.18 : 0.4,
          inset: false,
        },
      ],
    });
  }
  control(
    kind: NonNullable<DesignNode["control"]>["kind"],
    value: boolean | number | string,
    disabled = false,
    options?: string[],
  ) {
    this.root.control = {
      kind,
      value,
      label: this.name,
      palette: {
        accent: kind === "switch" ? this.theme.success : this.theme.accent,
        track: kind === "checkbox" ? this.theme.surface : this.theme.secondary,
        surface: this.theme.surface,
        border: this.theme.border,
      },
      disabled,
      ...(options ? { options } : {}),
    };
  }
}
