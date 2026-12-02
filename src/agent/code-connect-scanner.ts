import {
  generateLibraryPlaybook,
  CUSTOM_NOTES_START,
  CUSTOM_NOTES_END,
} from "./library-intelligence";
import { defaultStyle, type DesignNode } from "../domain/node";
import {
  parseLibrary,
  isSafeIdentifierKey,
  type ComponentLibrary,
  type LibraryComponent,
  type CodeConnectPropSpec,
} from "../domain/library-schema";
import {
  emptyDesignSystem,
  type DesignSystem,
  type DesignVariable,
} from "../domain/design-system-schema";
import { stableHash } from "../domain/stable-hash";

export interface ScannedSourceFile {
  path: string;
  content: string;
}
export interface CodeConnectScanOptions {
  libraryId?: string;
  libraryName?: string;
  importPrefix?: string;
  existingLibrary?: ComponentLibrary;
  pruneMissing?: boolean;
}
export interface CodeConnectScanReport {
  scannedFiles: number;
  componentsExtracted: number;
  variantsExtracted: number;
  tokensExtracted: number;
  storiesMatched: number;
  warnings: string[];
  componentMappings: Array<{
    componentId: string;
    name: string;
    sourcePath: string;
    importPath: string;
    exportName: string;
    variantCount: number;
  }>;
}
type Args = Record<string, string | boolean>;
type Props = Record<string, CodeConnectPropSpec>;

// Keep strings atomic and discard comments. Only literal syntax is interpreted.
function lex(source: string) {
  return (
    source.match(
      /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|[\w$]+(?:\.\d+)?|[^\s]/g,
    ) ?? []
  ).filter((t) => !t.startsWith("//") && !t.startsWith("/*"));
}
function literal(token?: string) {
  if (token && /^['"\x60]/.test(token))
    return token.slice(1, -1).replace(/\\(['"\\])/g, "$1");
}
function scalar(token?: string) {
  return (
    literal(token) ??
    (token === "true" ? true : token === "false" ? false : undefined)
  );
}
function closing(tokens: string[], start: number) {
  const end = ({ "{": "}", "(": ")", "[": "]" } as Record<string, string>)[
    tokens[start]
  ];
  let depth = 1;
  for (let i = start + 1; i < tokens.length; i++) {
    if (tokens[i] === tokens[start]) depth++;
    if (tokens[i] === end && --depth === 0) return i;
  }
  return tokens.length;
}
// Visit immediate object fields, skipping nested expressions.
function fields(tokens: string[], start: number) {
  const result = new Map<string, string[]>();
  if (tokens[start] !== "{") return result;
  let i = start + 1;
  while (i < tokens.length && tokens[i] !== "}") {
    const key = literal(tokens[i]) ?? tokens[i];
    if (tokens[i + 1] !== ":") {
      i++;
      continue;
    }
    const begin = i + 2;
    i = begin;
    while (i < tokens.length && ![",", "}"].includes(tokens[i])) {
      if (["{", "(", "["].includes(tokens[i])) i = closing(tokens, i);
      i++;
    }
    if (isSafeIdentifierKey(key)) result.set(key, tokens.slice(begin, i));
    if (tokens[i] === ",") i++;
  }
  return result;
}
function argsOf(object: string[] = []): Args {
  return Object.fromEntries(
    [...fields(object, 0)].flatMap(([k, v]) => {
      const value = scalar(v[0]);
      return v.length === 1 && value !== undefined ? [[k, value]] : [];
    }),
  );
}
function hex(raw: unknown) {
  if (typeof raw !== "string") return;
  if (/^#[\da-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[\da-f]{3}$/i.test(raw))
    return (
      "#" +
      [...raw.slice(1)]
        .map((x) => x + x)
        .join("")
        .toLowerCase()
    );
}
function pixels(raw: unknown) {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw !== "string") return;
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem)?$/.exec(raw);
  if (match) return Number(match[1]) * (match[2] === "rem" ? 16 : 1);
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function scanTokens(files: ScannedSourceFile[], warnings: string[]) {
  const ds = emptyDesignSystem();
  const collectionId = "code-connect-tokens",
    mode = "default";
  ds.collections[collectionId] = {
    id: collectionId,
    name: "Code Connect",
    defaultModeId: mode,
    modes: [{ id: mode, name: "Default" }],
  };
  ds.activeModes[collectionId] = mode;
  function add(name: string, raw: unknown, declared?: unknown) {
    const color = hex(raw),
      number = declared === "string" ? undefined : pixels(raw);
    const value = color ?? number ?? raw;
    if (
      !name ||
      name.length > 190 ||
      (typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "boolean")
    )
      return;
    const type: DesignVariable["type"] = color
      ? "color"
      : typeof value === "number"
        ? "number"
        : typeof value === "boolean"
          ? "boolean"
          : "string";
    const id = "token-" + stableHash(name);
    ds.variables[id] = {
      id,
      name,
      collectionId,
      type,
      codeSyntax: "var(" + name + ")",
      description: "",
      scopes: [],
      values: { [mode]: value },
    };
  }
  function jsonTokens(value: unknown, keys: string[], inherited?: unknown) {
    if (keys.length > 32) return;
    if (record(value) && !Object.hasOwn(value, "$value")) {
      for (const [k, v] of Object.entries(value))
        if (!k.startsWith("$"))
          jsonTokens(v, [...keys, k], value.$type ?? inherited);
    } else {
      let raw = record(value) ? value.$value : value;
      const type = record(value) ? (value.$type ?? inherited) : inherited;
      if (
        record(raw) &&
        typeof raw.value === "number" &&
        typeof raw.unit === "string"
      )
        raw = String(raw.value) + raw.unit;
      if (record(raw) && typeof raw.hex === "string") raw = raw.hex;
      add("--" + keys.join("-").replace(/^--/, ""), raw, type);
    }
  }
  function configGroup(group: string[], prefix: string, depth = 0) {
    if (depth > 24) return;
    for (const [k, v] of fields(group, 0)) {
      const name = k === "DEFAULT" ? prefix : prefix + "-" + k;
      if (v[0] === "{") configGroup(v, name, depth + 1);
      else if (v.length === 1) add(name, literal(v[0]) ?? v[0]);
    }
  }
  for (const file of files) {
    if (/\.css$/i.test(file.path)) {
      const css = file.content.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const block of css.matchAll(
        /(?::root\b|@theme\b)[^{}]*\{([^{}]*)\}/g,
      ))
        for (const [, name, value] of block[1].matchAll(
          /(--[\w-]+)\s*:\s*([^;}]+)/g,
        ))
          add(name, value.trim());
    } else if (/(?:^|\/)tailwind\.config\./i.test(file.path)) {
      const t = lex(file.content);
      const groups = new Map([
        ["colors", "--color"],
        ["borderRadius", "--radius"],
        ["spacing", "--spacing"],
      ]);
      for (let i = 0; i < t.length; i++) {
        const prefix = groups.get(literal(t[i]) ?? t[i]);
        if (prefix && t[i + 1] === ":" && t[i + 2] === "{")
          configGroup(t.slice(i + 2, closing(t, i + 2) + 1), prefix);
      }
    } else if (/[^/]*tokens[^/]*\.json$/i.test(file.path)) {
      try {
        jsonTokens(JSON.parse(file.content), []);
      } catch {
        warnings.push("Invalid token JSON: " + file.path);
      }
    }
  }
  return ds;
}

interface StoryFile {
  path: string;
  component: string;
  module?: string;
  title?: string;
  defaults: Args;
  stories: Array<{ name: string; args: Args }>;
}
function storyFile(file: ScannedSourceFile): StoryFile {
  const t = lex(file.content);
  const metaIndex = t.findIndex(
    (v, i) => v === "component" && t[i + 1] === ":",
  );
  const generic = t.findIndex(
    (v, i) => v === "Meta" && t[i + 1] === "<" && t[i + 2] === "typeof",
  );
  const component =
    t[metaIndex >= 0 ? metaIndex + 2 : generic >= 0 ? generic + 3 : -1] ??
    file.path.split("/").pop()!.split(".")[0];
  const story: StoryFile = {
    path: file.path,
    component,
    defaults: {},
    stories: [],
  };
  const firstStory = t.findIndex(
    (v, i) => v === "export" && t[i + 1] === "const" && /^[A-Z]/.test(t[i + 2]),
  );
  const meta = t.slice(0, firstStory < 0 ? undefined : firstStory);
  const title = meta.findIndex((v, i) => v === "title" && meta[i + 1] === ":");
  if (title >= 0) story.title = literal(meta[title + 2]);
  const args = meta.findIndex((v, i) => v === "args" && meta[i + 1] === ":");
  if (args >= 0) story.defaults = argsOf(meta.slice(args + 2));
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "import") {
      const from = t.indexOf("from", i + 1);
      const local = t.indexOf(component, i + 1);
      if (from > i && local > i && local < from) {
        story.module = literal(t[from + 1]);
        if (t[local - 1] === "as") story.component = t[local - 2];
        else if (local === i + 1) story.component = "default";
      }
    }
    if (
      t[i] === "export" &&
      t[i + 1] === "const" &&
      /^[A-Z]\w*$/.test(t[i + 2])
    ) {
      const eq = t.indexOf("=", i + 3);
      if (eq < 0 || t[eq + 1] !== "{") continue;
      const obj = fields(t, eq + 1);
      story.stories.push({ name: t[i + 2], args: argsOf(obj.get("args")) });
      i = closing(t, eq + 1);
    }
  }
  return story;
}
function relativeModule(path: string, specifier: string) {
  const parts = path.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts
    .join("/")
    .replace(/\.[jt]sx?$/, "")
    .replace(/\/index$/, "");
}
function readProps(typeTokens: string[], params: string[]): Props {
  const props: Props = Object.create(null);
  for (let i = 0; i < typeTokens.length; i++) {
    const key = typeTokens[i];
    if (!/^[a-zA-Z_$][\w$]*$/.test(key) || !isSafeIdentifierKey(key)) continue;
    let j = i + 1;
    if (typeTokens[j] === "?") j++;
    if (typeTokens[j++] !== ":") continue;
    const values: string[] = [];
    while (literal(typeTokens[j]) !== undefined) {
      values.push(literal(typeTokens[j])!);
      if (typeTokens[++j] !== "|") break;
      j++;
    }
    const type = typeTokens[j] === "React" ? typeTokens[j + 2] : typeTokens[j];
    const kind = values.length
      ? "variant"
      : type === "boolean"
        ? "boolean"
        : type === "string"
          ? "text"
          : ["ReactNode", "ReactElement"].includes(type)
            ? "slot"
            : undefined;
    if (kind)
      props[key] = {
        propName: key,
        kind,
        ...(values.length ? { values: [...new Set(values)] } : {}),
      };
  }
  for (let i = 0; i < params.length; i++) {
    const key = params[i];
    if (
      !["{", ","].includes(params[i - 1]) ||
      !/^[a-zA-Z_$][\w$]*$/.test(key) ||
      !isSafeIdentifierKey(key)
    )
      continue;
    const value = params[i + 1] === "=" ? scalar(params[i + 2]) : undefined;
    const kind =
      typeof value === "boolean"
        ? "boolean"
        : typeof value === "string" || ["label", "title"].includes(key)
          ? "text"
          : ["icon", "children"].includes(key)
            ? "slot"
            : undefined;
    if (!props[key] && kind) props[key] = { propName: key, kind };
    if (props[key] && value !== undefined) props[key].defaultValue = value;
  }
  return props;
}

// Index only literal class tables and cva declarations. A component may share a
// module with other components using the same variant names and different colors.
function classTables(tokens: string[]) {
  const tables = new Map<
    string,
    { base: string; choices: Map<string, string> }
  >();
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== "const" || tokens[i + 2] !== "=") continue;
    const cva = tokens[i + 3] === "cva" && tokens[i + 4] === "(";
    const start = i + (cva ? 4 : 3);
    if (!cva && tokens[start] !== "{") continue;
    const end = closing(tokens, start);
    const choices = new Map<string, string>();
    for (let j = start + 1; j < end; j++) {
      const value = literal(tokens[j + 2]);
      if (tokens[j + 1] === ":" && value !== undefined)
        choices.set(literal(tokens[j]) ?? tokens[j], value);
    }
    tables.set(tokens[i + 1], {
      base: cva ? (literal(tokens[start + 1]) ?? "") : "",
      choices,
    });
  }
  return tables;
}
function visualCues(
  body: string[],
  tables: ReturnType<typeof classTables>,
  args: Args,
) {
  const classes: string[] = [],
    inline: Record<string, string> = Object.create(null);
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "style" && body[i + 1] === "=" && body[i + 2] === "{") {
      for (const [key, value] of fields(body, i + 3))
        if (value.length === 1) inline[key] = literal(value[0]) ?? value[0];
    }
    if (body[i] !== "className" || body[i + 1] !== "=") continue;
    const begin = i + 2,
      end = body[begin] === "{" ? closing(body, begin) : begin;
    for (let j = begin; j <= end && j < body.length; j++) {
      const value = literal(body[j]);
      if (value === undefined) continue;
      // Common JSX conditional: variant === "primary" ? "bg-primary" : "bg-secondary".
      if (body[j + 1] === "?" && body[j - 1] === "=") {
        let k = j - 1;
        while (body[k] === "=") k--;
        const selected = literal(body[args[body[k]] === value ? j + 2 : j + 4]);
        if (selected) classes.push(selected);
        j += 4;
      } else classes.push(value);
    }
  }
  for (const identifier of new Set(body)) {
    const table = tables.get(identifier);
    if (!table) continue;
    classes.push(table.base);
    for (const choice of Object.values(args)) {
      const value = table.choices.get(String(choice));
      if (value) classes.push(value);
    }
  }
  return { classes: classes.join(" ").split(/\s+/), inline };
}

function variantNodes(
  name: string,
  id: string,
  props: Props,
  args: Args,
  cues: ReturnType<typeof visualCues>,
  tokens: Map<string, DesignVariable>,
) {
  const root: DesignNode = {
    id: id + "-root",
    templateKey: "root",
    type: "frame",
    parentId: null,
    name,
    text: "",
    locked: false,
    hidden: false,
    style: {
      ...defaultStyle,
      layout: "row",
      fill: "#ffffff",
      color: "#1e293b",
      padding: 12,
      gap: 8,
      radius: 0,
    },
  };
  const style = root.style;
  type Numeric = "radius" | "padding" | "gap" | "fontSize" | "strokeWidth";
  type Paint = "fill" | "color" | "stroke";
  const bindings: NonNullable<DesignNode["variableBindings"]> = {};
  const declarations = new Map<string, DesignVariable>();
  function resolve(raw: string, prefix: string) {
    const value = raw.replace(/^\[(.*)\]$/, "$1");
    const key =
      /^var\((--[\w-]+)\)$/.exec(value)?.[1] ?? "--" + prefix + "-" + value;
    const variable = tokens.get(key) ?? tokens.get("--" + value);
    return { value: variable?.values.default ?? value, variable };
  }
  function paint(key: Paint, raw: string) {
    const { value, variable } = resolve(raw, "color");
    const palette: Record<string, string> = {
      white: "#ffffff",
      black: "#000000",
      "blue-500": "#3b82f6",
      "red-500": "#ef4444",
      "gray-100": "#f3f4f6",
    };
    const color =
      hex(value) ?? (Object.hasOwn(palette, raw) ? palette[raw] : undefined);
    if (!color) return;
    style[key] = color;
    const match =
      variable ??
      [...tokens.values()].find(
        (v) => v.type === "color" && v.values.default === color,
      );
    delete bindings[key];
    if (match) bindings[key] = match.id;
  }
  let xPad: number | undefined, yPad: number | undefined;
  function dimension(
    key: Numeric | "px" | "py",
    raw: string,
    prefix: string,
    fallback?: number,
  ) {
    const { value, variable } = resolve(raw, prefix);
    const n = variable ? pixels(value) : (fallback ?? pixels(value));
    if (
      n === undefined ||
      n < 0 ||
      n > (key === "strokeWidth" ? 100 : key === "fontSize" ? 500 : 1000) ||
      (key === "fontSize" && !n)
    )
      return;
    if (key === "px") xPad = n;
    else if (key === "py") yPad = n;
    else style[key] = n;
    declarations.delete(key);
    if (variable?.type === "number") declarations.set(key, variable);
    if (key === "padding") {
      xPad = undefined;
      yPad = undefined;
      declarations.delete("px");
      declarations.delete("py");
    }
  }
  const radii: Record<string, number> = {
    none: 0,
    sm: 4,
    md: 6,
    lg: 8,
    xl: 12,
    full: 999,
  };
  const sizes: Record<string, number> = {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
  };
  for (const cls of cues.classes) {
    const [, key, raw = ""] =
      /^(bg|text|rounded|px|py|p|gap|border)(?:-(.*))?$/.exec(cls) ?? [];
    if (cls === "flex-col") style.layout = "column";
    else if (cls === "flex-row") style.layout = "row";
    else if (/^shadow(?:-|$)/.test(cls))
      style.shadows = [
        {
          x: 0,
          y: 2,
          blur: 6,
          spread: 0,
          color: "#000000",
          opacity: 0.15,
          inset: false,
        },
      ];
    else if (key === "bg") paint("fill", raw);
    else if (key === "text") {
      if (Object.hasOwn(sizes, raw))
        dimension("fontSize", raw, "text", sizes[raw]);
      else paint("color", raw);
    } else if (key === "rounded")
      dimension("radius", raw || "md", "radius", radii[raw || "md"]);
    else if (key === "border") {
      style.stroke ??= "#cbd5e1";
      style.strokeWidth ??= 1;
      if (/^\d+$/.test(raw)) dimension("strokeWidth", raw, "border");
      else if (raw) paint("stroke", raw);
    } else if (key === "px" || key === "py" || key === "p" || key === "gap") {
      dimension(
        key === "p" ? "padding" : key,
        raw,
        "spacing",
        /^[.\d]+$/.test(raw) ? Number(raw) * 4 : undefined,
      );
    }
  }
  for (const [key, raw] of Object.entries(cues.inline)) {
    if (key === "color") paint("color", raw);
    if (key === "backgroundColor" || key === "background") paint("fill", raw);
    if (key === "borderColor") paint("stroke", raw);
    if (key === "flexDirection" && (raw === "row" || raw === "column"))
      style.layout = raw;
    if (key === "gap" || key === "padding" || key === "fontSize")
      dimension(key, raw, "spacing");
    if (key === "borderRadius") dimension("radius", raw, "radius");
    if (key === "borderWidth") dimension("strokeWidth", raw, "border");
  }
  const px = xPad ?? style.padding,
    py = yPad ?? style.padding;
  if (xPad !== undefined || yPad !== undefined)
    style.insets = { left: px, right: px, top: py, bottom: py };
  for (const [key, v] of declarations) {
    if (key === "px") {
      bindings["insets.left"] = v.id;
      bindings["insets.right"] = v.id;
    } else if (key === "py") {
      bindings["insets.top"] = v.id;
      bindings["insets.bottom"] = v.id;
    } else Object.assign(bindings, { [key]: v.id });
  }
  if (Object.keys(bindings).length) root.variableBindings = bindings;
  const children: DesignNode[] = [];
  function child(key: string, text: string, slot: boolean) {
    const templateKey = "prop-" + key;
    const node: DesignNode = {
      id: id + "-" + stableHash(key),
      templateKey,
      type: slot ? "frame" : "text",
      parentId: root.id,
      name: key,
      text,
      hidden: false,
      locked: false,
      style: {
        ...defaultStyle,
        width: slot
          ? 20
          : Math.max(24, Math.min(640, text.length * style.fontSize * 0.65)),
        height: Math.ceil(style.fontSize * 1.5),
        padding: 0,
        radius: 0,
        fillOpacity: 0,
        color: style.color,
        fontSize: style.fontSize,
      },
    };
    if (slot) node.nestedSlot = true;
    if (bindings.color && !slot)
      node.variableBindings = { color: bindings.color };
    children.push(node);
  }
  for (const p of Object.values(props)) {
    if (p.kind === "text" || p.kind === "slot") {
      const value = args[p.propName] ?? p.defaultValue;
      child(
        p.propName,
        typeof value === "string"
          ? value
          : p.kind === "text" || p.propName === "children"
            ? name
            : "",
        p.kind === "slot" && p.propName !== "children",
      );
    }
  }
  if (!children.length) child("caption", name, false);
  const horizontal = style.layout === "row";
  const extent = (axis: "width" | "height", stack: boolean) =>
    stack
      ? children.reduce((sum, n) => sum + n.style[axis], 0) +
        (children.length - 1) * style.gap
      : Math.max(...children.map((n) => n.style[axis]));
  style.width = extent("width", horizontal) + px * 2;
  style.height = extent("height", !horizontal) + py * 2;
  let offset = 0;
  for (const node of children) {
    node.style.x = px + (horizontal ? offset : 0);
    node.style.y = py + (horizontal ? 0 : offset);
    offset += (horizontal ? node.style.width : node.style.height) + style.gap;
  }
  return [root, ...children];
}

interface Preset {
  name: string;
  id: string;
  properties: Record<string, string>;
  args: Args;
}
function presets(
  props: Props,
  stories: StoryFile[],
  warnings: string[],
  name: string,
) {
  const defaults = Object.fromEntries(
    Object.values(props).flatMap((p) =>
      p.defaultValue !== undefined ? [[p.propName, p.defaultValue]] : [],
    ),
  );
  const axes = Object.values(props).filter((p) => p.values?.length);
  const result: Preset[] = [];
  const storyCount = stories.reduce((sum, s) => sum + s.stories.length, 0);
  const limit = Math.max(1, 200 - storyCount);
  let truncated = false;
  function expand(index: number, choices: Record<string, string>) {
    if (result.length >= limit) {
      truncated = true;
      return;
    }
    if (index < axes.length) {
      const axis = axes[index];
      const values = [...axis.values!].sort(
        (a, b) =>
          Number(b === axis.defaultValue) - Number(a === axis.defaultValue),
      );
      for (const value of values) {
        expand(index + 1, { ...choices, [axis.propName]: value });
        if (truncated) break;
      }
    } else {
      const args = { ...defaults, ...choices };
      result.push({
        id:
          "variant-" +
          stableHash(JSON.stringify(Object.entries(choices).sort())),
        name: Object.values(choices).join(" / ") || "Default",
        properties: choices,
        args,
      });
    }
  }
  expand(0, {});
  for (const story of stories)
    for (const s of story.stories) {
      if (result.length === 200) {
        truncated = true;
        break;
      }
      const args = { ...result[0].args, ...story.defaults, ...s.args };
      const properties = Object.fromEntries(
        axes.map((p) => [p.propName, String(args[p.propName])]),
      );
      result.push({
        id: "story-" + stableHash(JSON.stringify([story.path, s.name])),
        name: s.name,
        properties: { ...properties, Story: s.name },
        args,
      });
    }
  if (truncated)
    warnings.push(name + ": reached the 200-variant library limit");
  return result;
}

function propDefinitions(tokens: string[]) {
  const types = new Map<string, string[]>();
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== "type" && tokens[i] !== "interface") continue;
    let j = i + 2;
    while (
      j < tokens.length &&
      !["{", ";", "export", "(", ">"].includes(tokens[j])
    )
      j++;
    if (tokens[j] === "{")
      types.set(tokens[i + 1], tokens.slice(j + 1, closing(tokens, j)));
  }
  return types;
}

function mergeSystems(
  existing: DesignSystem,
  scanned: DesignSystem,
): DesignSystem {
  return {
    collections: { ...existing.collections, ...scanned.collections },
    activeModes: { ...existing.activeModes, ...scanned.activeModes },
    variables: { ...existing.variables, ...scanned.variables },
    styles: { ...existing.styles, ...scanned.styles },
  };
}
function normalizedSourcePath(value: string) {
  return value
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== ".")
    .join("/");
}

export function mergeCodeConnectLibrary(
  existing: ComponentLibrary,
  scanned: ComponentLibrary,
  scannedPaths?: ReadonlySet<string>,
): ComponentLibrary {
  const identity = (component: LibraryComponent) =>
    JSON.stringify([
      component.codeConnect &&
        normalizedSourcePath(component.codeConnect.sourcePath),
      component.codeConnect?.exportName,
    ]);
  const ids = new Map(
    existing.components
      .filter((c) => c.codeConnect)
      .map((c) => [identity(c), c.id]),
  );
  return {
    ...existing,
    id: existing.id,
    revision: existing.revision + 1,
    designSystem:
      existing.designSystem && scanned.designSystem
        ? mergeSystems(existing.designSystem, scanned.designSystem)
        : (scanned.designSystem ?? existing.designSystem),
    components: [
      ...existing.components.filter(
        (c) =>
          !c.codeConnect ||
          (scannedPaths &&
            !scannedPaths.has(normalizedSourcePath(c.codeConnect.sourcePath))),
      ),
      ...scanned.components.map((c) => ({
        ...c,
        id: ids.get(identity(c)) ?? c.id,
      })),
    ],
  };
}
export { mergeCodeConnectLibrary as mergeScannedLibrary };

export function scanReactCodebaseToLibrary(
  files: ScannedSourceFile[],
  options: CodeConnectScanOptions = {},
): { library: ComponentLibrary; report: CodeConnectScanReport } {
  const report: CodeConnectScanReport = {
    scannedFiles: files.length,
    componentsExtracted: 0,
    variantsExtracted: 0,
    tokensExtracted: 0,
    storiesMatched: 0,
    warnings: [],
    componentMappings: [],
  };
  const ordered = files
    .map((file) => ({ ...file, path: normalizedSourcePath(file.path) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const ds = scanTokens(ordered, report.warnings);
  const variables = new Map(
    Object.values(ds.variables).map((v) => [v.name, v]),
  );
  report.tokensExtracted = variables.size;
  const stories = ordered
    .filter((f) => /\.stories\.[jt]sx?$/.test(f.path))
    .map(storyFile);
  const modules = new Map(
    ordered
      .filter(
        (f) =>
          /\.[jt]sx?$/.test(f.path) &&
          !/\.(stories|test|spec)\.[jt]sx?$/.test(f.path),
      )
      .map((f) => {
        const tokens = lex(f.content);
        return [f.path, { tokens, types: propDefinitions(tokens) }] as const;
      }),
  );
  const components: LibraryComponent[] = [];
  let nodeCount = 0;
  const syncedAt = new Date().toISOString();
  for (const file of ordered) {
    const mod = modules.get(file.path);
    if (!mod || !/\.[jt]sx$/.test(file.path)) continue;
    const t = mod.tokens;
    const types = new Map(mod.types);
    const tables = classTables(t);
    for (let i = 0; i < t.length; i++)
      if (t[i] === "import") {
        const from = t.indexOf("from", i + 1),
          spec = literal(t[from + 1]);
        if (from < i || !spec?.startsWith(".")) continue;
        const base = relativeModule(file.path, spec);
        const dep = [".ts", ".tsx", "/index.ts", "/index.tsx"]
          .map((ext) => modules.get(base + ext))
          .find(Boolean);
        if (dep)
          for (const [key, value] of dep.types) {
            const at = t.indexOf(key, i + 1);
            if (at > i && at < from)
              types.set(t[at + 1] === "as" ? t[at + 2] : key, value);
          }
      }
    const sourceHash = stableHash(file.content);
    for (let i = 0; i < t.length; i++) {
      if (t[i] !== "export") continue;
      let start = i + 1;
      const isDefault = t[start] === "default";
      if (isDefault) start++;
      if (t[start] === "async") start++;
      if (!["const", "function"].includes(t[start])) continue;
      const name = t[start + 1];
      if (!/^[A-Z][\w$]*$/.test(name)) continue;
      const next = t.indexOf("export", start + 2);
      const body = t.slice(start + 2, next < 0 ? undefined : next);
      const open = body.indexOf("(");
      const arrow = body.findIndex((v, k) => v === "=" && body[k + 1] === ">");
      const bareArrow =
        arrow >= 0 && /^[a-zA-Z_$][\w$]*$/.test(body[arrow - 1]);
      if (
        (open < 0 && !bareArrow) ||
        (t[start] === "const" &&
          arrow < 0 &&
          !body.includes("function") &&
          !body.includes("forwardRef") &&
          !body.includes("memo"))
      )
        continue;
      const params = bareArrow
        ? [body[arrow - 1]]
        : body.slice(open + 1, closing(body, open));
      const destruct = params[0] === "{" ? closing(params, 0) : -1;
      const colon = params.indexOf(":", destruct + 1);
      const annotation = colon < 0 ? undefined : params[colon + 1];
      const declared =
        annotation === "{"
          ? params.slice(colon + 2, closing(params, colon + 1))
          : (types.get(annotation ?? "") ??
            types.get(name + "Props") ??
            (body.includes("FC")
              ? types.get(body[body.indexOf("FC") + 2])
              : undefined) ??
            types.get("Props"));
      const props = readProps(
        declared ?? [],
        destruct >= 0 ? params.slice(0, destruct + 1) : [],
      );
      const matches = stories.filter((s) => {
        if (s.component !== name && !(s.component === "default" && isDefault))
          return false;
        return (
          !s.module?.startsWith(".") ||
          relativeModule(s.path, s.module) ===
            file.path.replace(/\.[jt]sx?$/, "").replace(/\/index$/, "")
        );
      });
      if (Object.keys(props).length > 100)
        throw Error(name + ": too many component properties");
      const choices = presets(props, matches, report.warnings, name);
      nodeCount +=
        choices.length *
        (1 +
          Math.max(
            1,
            Object.values(props).filter(
              (p) => p.kind === "text" || p.kind === "slot",
            ).length,
          ));
      if (nodeCount > 50000)
        throw Error("Code Connect exceeds the 50000-layer library limit");
      report.storiesMatched += choices.filter((v) =>
        v.id.startsWith("story-"),
      ).length;
      const componentId =
        "react-" + stableHash(JSON.stringify([file.path, name]));
      const importPath = options.importPrefix
        ? options.importPrefix.replace(/\/$/, "") +
          "/" +
          file.path.replace(/^(?:\.\/)?src\//, "").replace(/\.[jt]sx?$/, "")
        : "./" + file.path.replace(/^\.\//, "").replace(/\.[jt]sx?$/, "");
      const exportName = isDefault ? "default" : name;
      const usage = Object.values(props)
        .filter((p) => p.propName !== "children")
        .map((p) => p.propName + "={" + p.propName + "}")
        .join(" ");
      const snippetTemplate =
        "import " +
        (isDefault ? name : "{ " + name + " }") +
        " from " +
        JSON.stringify(importPath) +
        ";\n\n<" +
        name +
        (usage ? " " + usage : "") +
        (props.children ? ">{children}</" + name + ">" : " />");
      const component: LibraryComponent = {
        id: componentId,
        name,
        category: matches[0]?.title?.split("/")[0] || "React",
        description: "React component from " + file.path,
        assetTier: "component",
        exposed: Object.values(props)
          .filter((p) => p.kind === "text" || p.kind === "slot")
          .map((p) => ({
            id: "field-" + p.propName,
            name: p.propName,
            target: "prop-" + p.propName,
            kind:
              p.kind === "slot" && p.propName !== "children" ? "swap" : "text",
          })),
        variants: choices.map((v) => ({
          id: v.id,
          name: v.name,
          properties: v.properties,
          nodes: variantNodes(
            name,
            componentId + "-" + v.id,
            props,
            v.args,
            visualCues(body, tables, v.args),
            variables,
          ),
        })),
        codeConnect: {
          framework: "react",
          sourcePath: file.path,
          importPath,
          exportName,
          propsMap: props,
          snippetTemplate,
          sourceHash,
          syncedAt,
          ...(matches[0]?.title ? { storyTitle: matches[0].title } : {}),
          variantBindings: Object.fromEntries(
            choices.map((v) => [v.id, v.args]),
          ),
        },
      };
      components.push(component);
      i = next < 0 ? t.length : next - 1;
    }
  }
  const existing = options.existingLibrary;
  let library: ComponentLibrary = {
    format: "forma/library",
    version: 1,
    id:
      options.libraryId ??
      "react-" +
        stableHash(
          options.libraryName ?? components.map((c) => c.id).join(","),
        ),
    name: options.libraryName ?? "React components",
    revision: 1,
    description: "Components and design tokens extracted from React source.",
    source: { name: "Code Connect", license: "See source repository" },
    designSystem: ds,
    components,
  };
  if (existing)
    library = mergeCodeConnectLibrary(
      existing,
      library,
      options.pruneMissing
        ? undefined
        : new Set(ordered.map((file) => file.path)),
    );
  if (!library.components.length)
    throw Error("No exported React components found");
  // Normalize the older, open-ended notes marker into the playbook's bounded region.
  let guide = existing?.aiGuide;
  const previous = guide?.playbookMarkdown ?? "";
  const marker = "<!-- forma:custom-notes -->";
  const legacy = previous.indexOf(marker);
  if (
    legacy >= 0 &&
    !(
      previous.lastIndexOf(CUSTOM_NOTES_START, legacy) >
      previous.lastIndexOf(CUSTOM_NOTES_END, legacy)
    )
  ) {
    guide = {
      ...guide,
      playbookMarkdown:
        CUSTOM_NOTES_START +
        "\n" +
        previous.slice(legacy) +
        "\n" +
        CUSTOM_NOTES_END,
    };
  }
  library.aiGuide = generateLibraryPlaybook(library, guide).aiGuide;
  library = parseLibrary(library);
  for (const c of library.components)
    if (c.codeConnect) {
      const { sourcePath, importPath, exportName } = c.codeConnect;
      report.componentMappings.push({
        componentId: c.id,
        name: c.name,
        sourcePath,
        importPath,
        exportName,
        variantCount: c.variants.length,
      });
      report.variantsExtracted += c.variants.length;
    }
  report.componentsExtracted = report.componentMappings.length;
  return { library, report };
}
