import type { WritebackReview } from "../application/ports/delivery";
import { strFromU8 } from "fflate";
import { z } from "zod";
import { readSourceProject } from "./project-revision";
import { readNativeDocument } from "./native-document";
import { assetHash } from "../domain/asset-bytes";
import { pageList, openPage } from "../domain/pages";
import { transact, type Operation } from "../domain/commands";
import {
  parseDocument,
  type DesignDocument,
  type DesignNode,
} from "../domain/document";
import {
  nodeInteractions,
  linkedPrototypeScene,
  interactionSchema,
} from "../domain/prototype";
import { changeProfile, convertColor } from "../domain/color-profile";
import {
  exportInteractiveReact,
  projectEntryFiles,
  runtimeNodes,
} from "../compiler/runtime";
import { wireProjectActions } from "../compiler/file-project";
import { exportTokenFiles, cssVariableName } from "../compiler/design-tokens";
import { mapStyle, type Change } from "./project-writeback-style";
import { parseCssColor } from "../compiler/html-to-forma";
import { instanceOwner } from "../domain/tree";
import {
  designSystemSchema,
  variableValueSchema,
} from "../domain/design-system-schema";
export { type WritebackReview } from "../application/ports/delivery";

type Row = Record<string, unknown>;
const object = (o: unknown): Row =>
  typeof o === "object" && o !== null && !Array.isArray(o) ? (o as Row) : {};
const equal = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const x = a as Row,
    y = b as Row,
    keys = Object.keys(x).filter((k) => x[k] !== undefined);
  return (
    keys.length === Object.keys(y).filter((k) => y[k] !== undefined).length &&
    keys.every((k) => Object.hasOwn(y, k) && equal(x[k], y[k]))
  );
};
function scene(doc: DesignDocument) {
  const nodes = new Map<string, DesignNode>(),
    pages = new Map<string, string>();
  for (const page of pageList(doc))
    for (const node of openPage(doc, page.id).nodes) {
      nodes.set(node.id, node);
      pages.set(node.id, page.id);
    }
  return { nodes, pages };
}
/** Read the generated JSON initializer without evaluating the surrounding TSX. */
function declaration(source: string, name: "nodes" | "program") {
  const marker = (
    name === "nodes"
      ? /\bconst\s+nodes\s*:\s*RuntimeNode\[\]\s*=\s*/
      : /\bconst\s+program\s*:\s*Program\s*=\s*/
  ).exec(source);
  if (!marker) return;
  const start = marker.index + marker[0].length;
  if (!["[", "{"].includes(source[start])) return;
  let depth = 0,
    quoted = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      if (--depth === 0)
        return {
          value: JSON.parse(source.slice(start, i + 1)) as unknown,
          start,
          end: i + 1,
        };
    } else if (!depth && !/\s/.test(c)) break;
  }
  throw Error("无法解析 " + name + " 的静态声明");
}
function skeleton(source: string) {
  for (const name of ["program", "nodes"] as const) {
    const d = declaration(source, name);
    if (d) source = source.slice(0, d.start) + "{}" + source.slice(d.end);
  }
  return source;
}
type Sources = ReturnType<typeof readSourceProject>;
function cssRules(css: string) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return Array.from(sheet.cssRules);
}
function declarations(style: CSSStyleDeclaration) {
  return Object.fromEntries(
    Array.from(style).map((k) => [k, style.getPropertyValue(k).trim()]),
  );
}
function readCss(
  css: string,
  baseline: string,
  source: string,
  doc: DesignDocument,
  nodes: Map<string, DesignNode>,
  edits: Change[],
  warnings: Set<string>,
  inline: (id: string) => Row,
) {
  const rules = cssRules(css),
    old = cssRules(baseline);
  function visit(list: CSSRule[], previous: CSSRule[], width?: number) {
    for (const [i, rule] of list.entries()) {
      const prior = previous[i];
      if (prior?.cssText === rule.cssText) continue;
      if (rule instanceof CSSMediaRule) {
        const m = /^\(max-width:\s*(\d+)px\)$/.exec(rule.conditionText);
        if (m) {
          visit(
            Array.from(rule.cssRules),
            prior instanceof CSSMediaRule &&
              prior.conditionText === rule.conditionText
              ? Array.from(prior.cssRules)
              : [],
            Number(m[1]),
          );
          continue;
        }
      }
      if (!(rule instanceof CSSStyleRule)) {
        warnings.add(source + " · " + rule.cssText.slice(0, 100));
        continue;
      }
      const original =
        prior instanceof CSSStyleRule &&
        rule.selectorText === prior.selectorText
          ? declarations(prior.style)
          : {};
      const settings = declarations(rule.style);
      if (Object.keys(original).some((k) => !Object.hasOwn(settings, k)))
        warnings.add(source + " · 移除 CSS 声明 " + rule.selectorText);
      for (const [prop, value] of Object.entries(settings)) {
        if (original[prop] === value) continue;
        if (prop.startsWith("--") && doc.designSystem) {
          const sys = doc.designSystem,
            id = Object.keys(sys.variables).find(
              (id) => cssVariableName(sys, id) === prop,
            );
          if (id) {
            const variable = sys.variables[id],
              col = sys.collections[variable.collectionId],
              attr =
                "data-collection-" +
                Array.from(col.id, (c) => c.codePointAt(0)!.toString(16)).join(
                  "-",
                );
            const mode =
              rule.selectorText === ":root"
                ? (sys.activeModes[col.id] ?? col.defaultModeId)
                : col.modes.find(
                    (m) =>
                      rule.selectorText === "[" + attr + '="' + m.id + '"]',
                  )?.id;
            if (mode && !width) {
              let parsed: unknown = value;
              const alias = /^var\((--[\w-]+)\)$/.exec(value);
              if (alias) {
                const target = Object.keys(sys.variables).find(
                  (key) => cssVariableName(sys, key) === alias[1],
                );
                parsed = target ? { alias: target } : undefined;
              } else if (variable.type === "color")
                parsed = parseCssColor(value)?.hex;
              else if (variable.type === "number") parsed = Number(value);
              else if (variable.type === "boolean")
                parsed =
                  value === "true"
                    ? true
                    : value === "false"
                      ? false
                      : undefined;
              if (parsed !== undefined) {
                edits.push({
                  id,
                  group: "variable",
                  key: mode,
                  value: parsed,
                  source,
                });
                continue;
              }
            }
          }
        }
        for (const selector of rule.selectorText.split(/\s*,\s*/)) {
          const m = /^\[data-(design-id|component)=["']([^"']+)["']\]$/.exec(
            selector,
          );
          const targets = m
            ? m[1] === "design-id"
              ? [nodes.get(m[2])].filter((n): n is DesignNode => !!n)
              : Array.from(nodes.values()).filter((n) => n.name === m[2])
            : [];
          if (!targets.length) {
            warnings.add(source + " · " + selector + " · " + prop);
            continue;
          }
          for (const node of targets) {
            const style = inline(node.id),
              camel = prop.replace(/-([a-z])/g, (_, c: string) =>
                c.toUpperCase(),
              );
            const priorValue =
              style[camel] ??
              (prop === "background-color" ? style.background : undefined);
            if (
              priorValue !== undefined &&
              !rule.style.getPropertyPriority(prop)
            ) {
              warnings.add(
                source +
                  " · " +
                  node.name +
                  " · " +
                  prop +
                  " 被工程的内联样式覆盖",
              );
              continue;
            }
            const mapped: Change[] = [];
            mapStyle(
              { doc, node, source, edits: mapped, warnings },
              prop,
              value,
              priorValue,
            );
            if (width === undefined) edits.push(...mapped);
            else {
              for (const edit of mapped) {
                if (edit.key === "fillToken" && !node.fillToken) continue;
                if (
                  edit.key === "gradient" &&
                  !edit.value &&
                  !node.style.gradient
                )
                  continue;
                if (edit.key === "fillOpacity" && edit.value === 1) continue;
                if (
                  edit.group !== "style" ||
                  ![
                    "columns",
                    "gap",
                    "rowGap",
                    "padding",
                    "radius",
                    "opacity",
                    "fill",
                  ].includes(edit.key)
                ) {
                  warnings.add(source + " · 断点 " + prop);
                  continue;
                }
                // Native container breakpoints are expressed in design coordinates.
                if (!node.style.viewportWidth) {
                  warnings.add(
                    source +
                      " · " +
                      node.name +
                      " · 视口规则需要跟随视口的画板",
                  );
                  continue;
                }
                const prior = edits.find(
                  (e) => e.id === node.id && e.key === "layoutBreakpoints",
                );
                const ranges = structuredClone(
                  (prior?.value ??
                    node.style.layoutBreakpoints ??
                    []) as NonNullable<
                    DesignNode["style"]["layoutBreakpoints"]
                  >,
                );
                const r = ranges.find((r) => r.maxWidth === width) ?? {
                  maxWidth: width,
                };
                Object.assign(r, { [edit.key]: edit.value });
                if (!ranges.includes(r)) ranges.push(r);
                if (prior) prior.value = ranges;
                else
                  edits.push({
                    ...edit,
                    key: "layoutBreakpoints",
                    value: ranges,
                  });
              }
            }
          }
        }
      }
    }
    if (previous.length > list.length)
      warnings.add(source + " · 删除 CSS 规则");
  }
  visit(rules, old);
}
const runtimeNode = z
  .object({
    id: z.string(),
    children: z.array(z.unknown()),
    style: z.record(z.string(), z.unknown()),
  })
  .passthrough();
function pageChanges(
  before: unknown,
  after: unknown,
  source: string,
  base: DesignDocument,
  owners: ReturnType<typeof scene>,
  edits: Change[],
  warnings: Set<string>,
) {
  const flatten = (input: unknown) => {
    const out = new Map<
      string,
      { row: ReturnType<typeof runtimeNode.parse>; parent: string | null }
    >();
    function walk(list: unknown, parent: string | null, depth: number) {
      if (!Array.isArray(list) || depth > 256) throw Error("页面图层结构无效");
      for (const item of list) {
        const row = runtimeNode.parse(item);
        if (out.has(row.id)) throw Error("页面存在重复 ID " + row.id);
        out.set(row.id, { row, parent });
        walk(row.children, row.id, depth + 1);
      }
    }
    walk(input, null, 0);
    return out;
  };
  const old = flatten(before),
    next = flatten(after);
  // Linked prototype scenes can include roots from several design pages.
  const roots = (tree: typeof next, page: string) =>
    Array.from(tree.values())
      .filter(
        ({ row, parent }) =>
          parent === null && owners.pages.get(row.id) === page,
      )
      .map(({ row }) => row.id);
  for (const page of new Set(owners.pages.values())) {
    const a = roots(old, page),
      b = roots(next, page);
    if (equal(a, b) || !a.length) continue;
    const native = Array.from(owners.nodes.values())
      .filter((n) => !n.parentId && owners.pages.get(n.id) === page)
      .map((n) => n.id);
    if (
      equal(a, native) &&
      a.length === b.length &&
      a.every((id) => b.includes(id))
    )
      edits.push({ id: a[0], group: "order", key: "roots", value: b, source });
    else warnings.add(source + " · 画板集合或顺序 " + page);
  }
  for (const [id, { row, parent }] of next) {
    const last = old.get(id),
      node = owners.nodes.get(id);
    if (!last || !node || parent !== last.parent) {
      warnings.add(source + " · 新增或重挂图层 " + id);
      continue;
    }
    const add = (group: Change["group"], key: string, value: unknown) =>
      edits.push({ id, group, key, value, source });
    const prev = last.row;
    for (const key of new Set([...Object.keys(prev), ...Object.keys(row)])) {
      if (key === "children" || equal(row[key], prev[key])) continue;
      if (key === "style") {
        for (const prop of new Set([
          ...Object.keys(row.style),
          ...Object.keys(prev.style),
        ]))
          if (!equal(row.style[prop], prev.style[prop]))
            mapStyle(
              { doc: base, node, source, edits, warnings },
              prop,
              row.style[prop],
              prev.style[prop],
            );
      } else if (["name", "text", "vector", "control"].includes(key))
        add("node", key, row[key]);
      else if (key === "gridBreakpoint")
        add("style", "layoutBreakpoints", object(row[key]).rules);
      else if (key === "bindings") {
        for (const prop of ["text", "visible"])
          if (object(prev[key])[prop] !== object(row[key])[prop])
            add("binding", prop, object(row[key])[prop]);
      } else warnings.add(source + " · " + node.name + " · " + key);
    }
    const ids = (children: unknown[]) =>
      children.map((c) => String(object(c).id));
    const a = ids(prev.children),
      b = ids(row.children);
    if (!equal(a, b)) {
      if (
        a.length === b.length &&
        a.every((id) => b.includes(id)) &&
        [...owners.nodes.values()].filter((n) => n.parentId === id).length ===
          a.length
      )
        add("order", "children", b);
      else warnings.add(source + " · " + node.name + " · 子层集合有变化");
    }
  }
  for (const id of old.keys())
    if (!next.has(id)) warnings.add(source + " · 移除图层 " + id);
}
function readProgram(
  before: unknown,
  after: unknown,
  source: string,
  owners: ReturnType<typeof scene>,
  edits: Change[],
  warnings: Set<string>,
) {
  const a = object(before),
    b = object(after);
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
    if (!["rules", "multiRules"].includes(key) && !equal(a[key], b[key]))
      warnings.add(source + " · program." + key);
  const ids = new Set([
    ...Object.keys(object(a.rules)),
    ...Object.keys(object(b.rules)),
    ...Object.keys(object(a.multiRules)),
    ...Object.keys(object(b.multiRules)),
  ]);
  for (const id of ids) {
    const get = (p: Row) =>
      object(p.multiRules)[id] ??
      (object(p.rules)[id] ? [object(p.rules)[id]] : []);
    const prev = get(a),
      updated = get(b);
    if (equal(prev, updated)) continue;
    const node = owners.nodes.get(id);
    if (!node || !Array.isArray(updated)) {
      warnings.add(source + " · 无法定位交互 " + id);
      continue;
    }
    const parsed = z.array(interactionSchema).safeParse(updated);
    if (
      !parsed.success ||
      !equal(parsed.data, updated) ||
      parsed.data.some(
        (r) =>
          r.flow !== undefined ||
          r.scroll !== undefined ||
          r.variantChange !== undefined,
      )
    ) {
      warnings.add(source + " · " + node.name + " · 不支持的交互字段");
      continue;
    }
    // The generated program only contains executable rules. Keep each
    // editor-only rule in its original position, including a flow or scroll
    // setting on a rule that also carries actions.
    const original = nodeInteractions(node);
    const rules: typeof original = [];
    let cursor = 0;
    for (const rule of original) {
      if (!rule.actions?.length && !rule.otherwise?.length) {
        rules.push(rule);
        continue;
      }
      const metadata = {
        ...(rule.flow && { flow: rule.flow }),
        ...(rule.scroll && { scroll: rule.scroll }),
        ...(rule.variantChange && { variantChange: rule.variantChange }),
      };
      const incoming = parsed.data[cursor++];
      if (incoming || rule.flow || rule.scroll || rule.variantChange)
        rules.push({ ...metadata, ...incoming });
    }
    rules.push(...parsed.data.slice(cursor));
    edits.push(
      { id, group: "node", key: "interaction", value: rules[0], source },
      {
        id,
        group: "node",
        key: "interactions",
        value: rules.length > 1 ? rules.slice(1) : undefined,
        source,
      },
    );
  }
}

const ruleConflict = Symbol("rule conflict");
/** Three-way merge a rule without replacing unrelated edits made in Forma. */
function mergeRule(base: unknown, live: unknown, incoming: unknown): unknown {
  if (equal(base, incoming) || equal(live, incoming)) return live;
  if (equal(base, live)) return incoming;
  if (Array.isArray(base) && Array.isArray(live) && Array.isArray(incoming)) {
    if (base.length !== live.length || base.length !== incoming.length)
      return ruleConflict;
    const next = base.map((item, i) => mergeRule(item, live[i], incoming[i]));
    return next.includes(ruleConflict) ? ruleConflict : next;
  }
  if (
    !base ||
    !live ||
    !incoming ||
    typeof base !== "object" ||
    typeof live !== "object" ||
    typeof incoming !== "object" ||
    Array.isArray(base) ||
    Array.isArray(live) ||
    Array.isArray(incoming)
  )
    return ruleConflict;
  const a = object(base),
    b = object(live),
    c = object(incoming);
  if (a.kind !== b.kind || a.kind !== c.kind) return ruleConflict;
  const next: Row = {};
  for (const key of new Set([
    ...Object.keys(a),
    ...Object.keys(b),
    ...Object.keys(c),
  ])) {
    const value = mergeRule(a[key], b[key], c[key]);
    if (value === ruleConflict) return ruleConflict;
    if (value !== undefined) next[key] = value;
  }
  return next;
}
async function projectChanges(zip: Sources, base: DesignDocument) {
  const { files, manifest } = zip,
    edits: Change[] = [],
    warnings = new Set<string>();
  const owners = scene(base),
    changed = new Set<string>();
  for (const [name, hash] of Object.entries(manifest.generated)) {
    if (!files[name] || (await assetHash(files[name])) !== hash)
      changed.add(name);
  }
  const text = (p: string) => {
    if (!files[p]) throw Error("工程缺少 " + p);
    return strFromU8(files[p]);
  };
  for (const [index, page] of pageList(base).entries()) {
    const prefix =
      manifest.scope === "file" ? "Page" + (index + 1) : "DesignPage";
    const module = "src/" + prefix + ".tsx",
      json = "src/" + prefix + ".nodes.json";
    if (!changed.has(module) && !changed.has(json)) continue;
    const doc =
      manifest.scope === "file"
        ? linkedPrototypeScene(openPage(base, page.id))
        : base;
    const bundle: Record<string, string> = {};
    const original = wireProjectActions(
      exportInteractiveReact(doc, manifest.scope === "file", true, {
        module: prefix,
        files: bundle,
      }),
    );
    if (changed.delete(module)) {
      if (
        !files[module] ||
        (await assetHash(new TextEncoder().encode(original))) !==
          manifest.generated[module]
      ) {
        warnings.add(module + " · 原导出器版本或页面基线不同，无法安全合并");
      } else {
        const incoming = text(module);
        if (skeleton(original) !== skeleton(incoming))
          warnings.add(module + " · JSX 或运行逻辑有改动");
        const a = declaration(original, "nodes"),
          b = declaration(incoming, "nodes");
        if (!!a !== !!b) warnings.add(module + " · nodes 的静态声明有变化");
        if (a && b && !equal(a.value, b.value))
          pageChanges(a.value, b.value, module, base, owners, edits, warnings);
        const old = declaration(original, "program"),
          next = declaration(incoming, "program");
        if (!!old !== !!next)
          warnings.add(module + " · program 的静态声明有变化");
        if (old && next && !equal(old.value, next.value))
          readProgram(old.value, next.value, module, owners, edits, warnings);
      }
    }
    if (changed.delete(json)) {
      if (
        !files[json] ||
        !bundle[json] ||
        (await assetHash(new TextEncoder().encode(bundle[json]))) !==
          manifest.generated[json]
      ) {
        warnings.add(json + " · 原导出器版本或页面基线不同，无法安全合并");
        continue;
      }
      pageChanges(
        JSON.parse(bundle[json]),
        JSON.parse(text(json)),
        json,
        base,
        owners,
        edits,
        warnings,
      );
    }
  }
  if (changed.delete("design-system.json")) {
    const sys = designSystemSchema.parse(
      JSON.parse(text("design-system.json")).system,
    );
    const original = base.designSystem;
    for (const [id, v] of Object.entries(sys.variables)) {
      const old = original?.variables[id];
      if (!old || !equal({ ...old, values: null }, { ...v, values: null })) {
        warnings.add("design-system.json · 变量定义 " + id);
        continue;
      }
      for (const [mode, value] of Object.entries(v.values))
        if (!equal(old.values[mode], value))
          edits.push({
            id,
            group: "variable",
            key: mode,
            value,
            source: "design-system.json",
          });
    }
    if (
      !original ||
      !equal({ ...original, variables: 0 }, { ...sys, variables: 0 }) ||
      !equal(
        Object.keys(original.variables).sort(),
        Object.keys(sys.variables).sort(),
      )
    )
      warnings.add("design-system.json · 变量库结构或样式定义");
  }
  const inlineStyles = new Map<string, Row>(),
    loadedPages = new Set<string>();
  const inline = (id: string) => {
    const page = owners.pages.get(id);
    if (page && !loadedPages.has(page)) {
      const collect = (rows: ReturnType<typeof runtimeNodes>) => {
        for (const row of rows) {
          inlineStyles.set(row.id, object(row.style));
          collect(row.children);
        }
      };
      collect(runtimeNodes(openPage(base, page), undefined, true));
      loadedPages.add(page);
    }
    return inlineStyles.get(id) ?? {};
  };
  const tokens = "src/tokens.css";
  if (changed.delete(tokens))
    readCss(
      text(tokens),
      exportTokenFiles(base)[tokens] ?? "",
      tokens,
      base,
      owners.nodes,
      edits,
      warnings,
      inline,
    );
  const indexHtml = text("index.html");
  // Inert template contents do not fetch subresources or run project scripts.
  const tpl =
    indexHtml === projectEntryFiles["index.html"]
      ? undefined
      : document.createElement("template");
  if (tpl) tpl.innerHTML = indexHtml;
  const stylesheets = new Set<string>();
  const resolvePath = (owner: string, ref: string) => {
    if (/^(?:[a-z]+:|\/\/)/i.test(ref)) return;
    const url = new URL(ref, "https://forma.invalid/" + owner);
    return decodeURIComponent(url.pathname.slice(1));
  };
  const imports = (owner: string) => {
    for (const m of text(owner).matchAll(
      /(?:^|\n)\s*import\s*["']([^"']+\.css)["']/g,
    )) {
      const file = resolvePath(owner, m[1]);
      if (file) stylesheets.add(file);
    }
  };
  if (files["src/main.tsx"]) imports("src/main.tsx");
  for (const name of Object.keys(files))
    if (/^src\/(?:Page\d+|DesignPage)\.tsx$/.test(name)) imports(name);
  for (const el of tpl?.content.querySelectorAll(
    'link[rel~="stylesheet"][href]',
  ) ?? []) {
    const file = resolvePath("index.html", el.getAttribute("href")!);
    if (file) stylesheets.add(file);
    else warnings.add("index.html · 外部样式表");
  }
  for (const name of stylesheets)
    if (name !== tokens && files[name])
      readCss(
        text(name),
        "",
        name,
        base,
        owners.nodes,
        edits,
        warnings,
        inline,
      );
  for (const el of tpl?.content.querySelectorAll("style") ?? [])
    readCss(
      el.textContent ?? "",
      "",
      "index.html",
      base,
      owners.nodes,
      edits,
      warnings,
      inline,
    );
  const stripCss = (s: string) =>
    s.replace(/(?:^|\n)\s*import\s*["'][^"']+\.css["'];?/g, "").trim();
  for (const entry of ["src/main.tsx", "src/business.ts"] as const) {
    if (
      !files[entry] ||
      stripCss(text(entry)) !== stripCss(projectEntryFiles[entry])
    )
      warnings.add(entry + " · 自定义入口或业务逻辑");
  }
  const htmlStructure = (html: string) =>
    html
      .replace(
        /<style\b[^>]*>[\s\S]*?<\/style>|<link\b[^>]*\bstylesheet\b[^>]*>/gi,
        "",
      )
      .trim();
  if (
    htmlStructure(indexHtml) !== htmlStructure(projectEntryFiles["index.html"])
  )
    warnings.add("index.html · 页面结构或脚本有改动");
  for (const file of Object.keys(files))
    if (
      /\.(js|jsx|mjs|ts|tsx|css|html)$/.test(file) &&
      !Object.hasOwn(manifest.generated, file) &&
      !Object.hasOwn(projectEntryFiles, file) &&
      !stylesheets.has(file)
    )
      warnings.add(file + " · 自定义源码");
  for (const name of changed) warnings.add(name + " · 生成文件存在其他修改");
  return { edits, warnings };
}
export async function reviewProjectWriteback(
  current: DesignDocument,
  bytes: Uint8Array,
): Promise<WritebackReview> {
  const zip = readSourceProject(bytes);
  if (zip.manifest.documentId !== current.id)
    throw Error("工程来自另一份设计文件");
  const snapshot = zip.files["design.forma.json"];
  if (
    !snapshot ||
    (await assetHash(snapshot)) !== zip.manifest.generated["design.forma.json"]
  )
    throw Error("原始设计基线缺失或已被修改，请使用导出时附带的原稿");
  const base = await readNativeDocument(new Blob([new Uint8Array(snapshot)]));
  if (base.id !== current.id) throw Error("随附设计文件与当前文件不匹配");
  const compiled = base.exportColorProfile
    ? changeProfile(base, base.exportColorProfile, "export")
    : base;
  const { edits, warnings } = await projectChanges(zip, compiled);
  if (
    (base.colorProfile ?? "srgb") !== (current.colorProfile ?? "srgb") &&
    edits.length
  )
    return {
      changes: [],
      warnings: [...warnings],
      conflicts: ["原稿的颜色配置在导出后已变化"],
      next: current,
    };
  for (const edit of edits) {
    const scalar =
      typeof edit.value === "string" && /^#[a-f0-9]{6,8}$/i.test(edit.value);
    if (
      scalar &&
      ((edit.group === "style" &&
        ["fill", "color", "stroke"].includes(edit.key)) ||
        (edit.group === "variable" &&
          base.designSystem?.variables[edit.id]?.type === "color"))
    ) {
      const source =
        edit.source === "design-system.json"
          ? (compiled.colorProfile ?? "srgb")
          : "srgb";
      edit.value = convertColor(
        edit.value as string,
        source,
        base.colorProfile ?? "srgb",
      );
    }
  }
  const old = scene(base),
    live = scene(current),
    grouped = new Map<string, Operation[]>(),
    changes: string[] = [],
    conflicts: string[] = [];
  let system = current.designSystem;
  const unique = new Map<string, Change>();
  for (const edit of edits) {
    const key = JSON.stringify([edit.id, edit.group, edit.key]),
      prior = unique.get(key);
    if (
      prior &&
      (!equal(prior.value, edit.value) ||
        prior.multiplier !== edit.multiplier) &&
      prior.source !== edit.source
    ) {
      conflicts.push(
        prior.source + " / " + edit.source + " · " + edit.id + " · " + edit.key,
      );
    }
    unique.set(key, edit);
  }
  for (const edit of unique.values()) {
    const { group, key, id, source, multiplier } = edit,
      original = old.nodes.get(id),
      node = live.nodes.get(id);
    let value = edit.value;
    let detail = "";
    if (multiplier !== undefined && original && node) {
      const sizeEdit = unique.get(JSON.stringify([id, "style", "fontSize"]));
      const size = sizeEdit?.value ?? original.style.fontSize;
      if (
        typeof size !== "number" ||
        node.styleBindings?.text ||
        original.styleBindings?.text ||
        node.variableBindings?.fontSize ||
        original.variableBindings?.fontSize ||
        node.textRuns?.length ||
        unique.has(JSON.stringify([id, "binding", "fontSize"])) ||
        size * multiplier < 1 ||
        size * multiplier > 1000
      ) {
        warnings.add(
          source +
            " · " +
            node.name +
            " · 行高倍数 " +
            multiplier +
            " 无法按固定字号换算到 1–1000 px，请手动设置",
        );
        continue;
      }
      if (
        node.style.fontSize !== original.style.fontSize &&
        node.style.fontSize !== size
      ) {
        conflicts.push(
          source + " · " + node.name + " · 字号已变化，请核对行高倍数",
        );
        continue;
      }
      value = Number((size * multiplier).toFixed(8));
      detail =
        " px（" +
        size +
        " px × " +
        multiplier +
        "，固定行高，后续不随字号变化）";
    }
    const describe = (v: unknown) =>
      typeof v === "string" ? v : (JSON.stringify(v) ?? "默认");
    const description = () =>
      source +
      " · " +
      (node?.name ?? id) +
      " · " +
      key +
      " → " +
      describe(value) +
      detail;
    if (group === "variable") {
      const label = description();
      const previous = base.designSystem?.variables[id],
        v = system?.variables[id];
      if (!system || !v || !previous) {
        conflicts.push(label);
        continue;
      }
      if (equal(v.values[key], value)) continue;
      if (!equal(v.values[key], previous.values[key])) {
        conflicts.push(label);
        continue;
      }
      system = {
        ...system,
        variables: {
          ...system.variables,
          [id]: {
            ...v,
            values: { ...v.values, [key]: variableValueSchema.parse(value) },
          },
        },
      };
      changes.push(label);
      continue;
    }
    if (
      !original ||
      !node ||
      node.parentId !== original.parentId ||
      (zip.manifest.scope === "file" &&
        live.pages.get(id) !== old.pages.get(id))
    ) {
      conflicts.push(description());
      continue;
    }
    const page = live.pages.get(id)!;
    const read = (n: DesignNode, all: Map<string, DesignNode>) =>
      group === "order"
        ? Array.from(all.values())
            .filter((c) =>
              key === "roots"
                ? !c.parentId &&
                  (all === old.nodes ? old : live).pages.get(c.id) ===
                    (all === old.nodes ? old : live).pages.get(id)
                : c.parentId === id,
            )
            .map((c) => c.id)
        : group === "style"
          ? object(n.style)[key]
          : group === "binding"
            ? object(n.variableBindings)[key]
            : object(n)[key];
    const previous = read(original, old.nodes),
      now = read(node, live.nodes);
    const rule =
      group === "node" && (key === "interaction" || key === "interactions");
    if (rule) {
      const merged = mergeRule(previous, now, value);
      if (merged === ruleConflict) {
        conflicts.push(description());
        continue;
      }
      value = merged;
    }
    const label = description();
    if (group === "binding" && unique.has(JSON.stringify([id, "style", key]))) {
      conflicts.push(label + " · 变量绑定与固定值冲突");
      continue;
    }
    if (
      key === "fill" &&
      (group === "binding" || group === "style") &&
      (!equal(node.style.paints, original.style.paints) ||
        node.style.fillBlendMode !== original.style.fillBlendMode ||
        node.styleBindings?.paint !== original.styleBindings?.paint)
    ) {
      conflicts.push(label + " · 填充样式已变化");
      continue;
    }
    const boundKey =
      group === "style"
        ? key
        : group === "node" && key === "text"
          ? "text"
          : group === "node" && key === "hidden"
            ? "visible"
            : undefined;
    const binding = boundKey
      ? object(node.variableBindings)[boundKey]
      : undefined;
    if (equal(now, value) && !binding) continue;
    if (
      (!rule && !equal(now, previous)) ||
      (boundKey && !equal(binding, object(original.variableBindings)[boundKey]))
    ) {
      conflicts.push(label);
      continue;
    }
    const ops = grouped.get(page) ?? [];
    grouped.set(page, ops);
    if (group === "order") {
      const list = [...(now as string[])];
      for (const [i, child] of (value as string[]).entries())
        if (list[i] !== child) {
          ops.push({ type: "reorder", id: child, index: i });
          list.splice(list.indexOf(child), 1);
          list.splice(i, 0, child);
        }
    } else if (group === "binding") {
      ops.push({
        type: "bindVariable",
        id,
        property: key as keyof NonNullable<DesignNode["variableBindings"]>,
        variableId: value as string | undefined,
      });
    } else {
      const patch = group === "node" ? { [key]: value } : {};
      const owner = instanceOwner(openPage(current, page), id);
      if (owner) {
        const override = group === "style" ? "style." + key : key;
        patch.instanceOverrides = [
          ...new Set([
            ...(node.instanceOverrides ?? []),
            ...ops.flatMap((o) =>
              o.type === "update" && o.id === id
                ? (o.patch.instanceOverrides ?? [])
                : [],
            ),
            override,
          ]),
        ];
      }
      ops.push({
        type: "update",
        id,
        patch,
        ...(group === "style" ? { style: { [key]: value } } : {}),
      });
    }
    changes.push(label);
  }
  let next = current;
  if (!conflicts.length) {
    if (system !== current.designSystem && system)
      next = transact(next, {
        baseRevision: next.revision,
        operations: [{ type: "setDesignSystem", system }],
      });
    for (const [page, operations] of grouped) {
      if (!operations.length) continue;
      next = openPage(next, page);
      try {
        next = transact(next, { baseRevision: next.revision, operations });
      } catch (error) {
        conflicts.push(
          (pageList(current).find((p) => p.id === page)?.name ?? page) +
            " · " +
            (error instanceof Error ? error.message : String(error)),
        );
        next = current;
        break;
      }
    }
    if (next !== current)
      next = parseDocument(
        openPage(next, current.activePage ?? pageList(current)[0].id),
      );
  }
  return { changes, warnings: [...warnings], conflicts, next };
}
