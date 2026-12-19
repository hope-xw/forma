import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { tsImport } from "tsx/esm/api";
const L = await tsImport(
  "../../../../../src/editor/icons.tsx",
  import.meta.url,
);
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./", import.meta.url));
const all = fs
  .readdirSync("src", { recursive: true })
  .map((f) => "src/" + f)
  .filter((f) => /\.tsx?$/.test(f));
const paths = all.filter((f) =>
  /from "(?:\.\.?\/)+icons"/.test(fs.readFileSync(f, "utf8")),
);
const opts = {
  target: ts.ScriptTarget.Latest,
  jsx: ts.JsxEmit.ReactJSX,
  module: ts.ModuleKind.ESNext,
  skipLibCheck: true,
  noResolve: true,
  types: [],
  noLib: true,
};
const program = ts.createProgram(paths, opts),
  checker = program.getTypeChecker();
const uses = [],
  imports = [],
  missing = [];
for (const file of paths.sort()) {
  const f = program.getSourceFile(file);
  const sym = new Map();
  for (let n of f.statements)
    if (
      ts.isImportDeclaration(n) &&
      n.moduleSpecifier.text.endsWith("/icons")
    ) {
      for (const ele of n.importClause.namedBindings.elements) {
        const name = (ele.propertyName || ele.name).text;
        if (
          ele.isTypeOnly ||
          n.importClause.isTypeOnly ||
          !L[name] ||
          !L[name].render
        )
          continue;
        let def = {
          name,
          file,
          local: ele.name.text,
          line: f.getLineAndCharacterOfPosition(ele.getStart()).line + 1,
        };
        imports.push(def);
        sym.set(checker.getSymbolAtLocation(ele.name), def);
      }
    }
  const visit = (n) => {
    if (
      ts.isImportDeclaration(n) ||
      ts.isTypeNode(n) ||
      ts.isJsxClosingElement(n)
    )
      return;
    if (ts.isIdentifier(n)) {
      const bind = checker.getSymbolAtLocation(n);
      const item =
        sym.get(bind) ||
        (ts.isShorthandPropertyAssignment(n.parent) &&
          sym.get(checker.getShorthandAssignmentValueSymbol(n.parent)));
      if (item) {
        let line = f.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        let cur = n.parent,
          tag = "",
          sz = "",
          sw = "",
          at = "",
          tip = "",
          kind = "表项",
          fn = "";
        const attr = (t, key) =>
          t.attributes.properties
            .find((a) => a.name?.getText() === key)
            ?.initializer?.getText()
            .replace(/^["'{]|["'}]$/g, "") || "";
        for (; cur; cur = cur.parent) {
          if (ts.isJsxSelfClosingElement(cur) || ts.isJsxElement(cur)) {
            let t = cur.openingElement || cur;
            if (!tag) {
              tag = t.tagName.getText();
              if (tag === item.local) {
                const request = attr(t, "size");
                sz =
                  request && !Number.isFinite(+request)
                    ? request
                    : String(L.iconSize(request ? Number(request) : undefined));
                sw = attr(t, "strokeWidth") || "自适应";
                kind = "直接";
              }
            }
            if (!tip)
              tip =
                attr(t, "aria-label") ||
                attr(t, "data-tip") ||
                attr(t, "title");
            if (t.tagName.getText() === "button" && tip) break;
          }
          if (ts.isFunctionDeclaration(cur)) {
            fn = cur.name?.text;
            break;
          }
        }
        let code = f.text.split("\n")[line - 1].trim();
        uses.push({
          ...item,
          line,
          kind,
          sz,
          sw,
          tip: tip.replace(/\s+/g, " ").slice(0, 95),
          code: code.slice(0, 115),
          fn,
        });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(f);
}
const result = Object.fromEntries(
  [...new Set(imports.map((x) => x.name))].sort().map((name) => {
    let references = uses.filter((x) => x.name === name);
    if (!references.length) missing.push(name);
    return [
      name,
      {
        name,
        svg: render(h(L[name], { size: 16 })),
        small: render(h(L[name], { size: 12 })),
        refs: references,
      },
    ];
  }),
);
const unused = Object.keys(L).filter(
  (n) =>
    L[n]?.render && !Object.values(result).some(({ name }) => L[name] === L[n]),
);
console.log("unused", unused.join(" "));
const data = {
  source: all.length,
  files: paths.length,
  imports: imports.length,
  occurrences: uses.length,
  missing,
  icons: result,
};
fs.writeFileSync(root + "registry.json", JSON.stringify(data, null, 2) + "\n");
console.log(
  all.length,
  paths.length,
  imports.length,
  uses.length,
  Object.keys(result).length,
  missing,
);
console.log(Object.keys(result).join(" "));
console.log(
  "no bindings",
  imports
    .filter((e) => !uses.find((u) => u.file === e.file && u.local === e.local))
    .map((x) => [x.file, x.name]),
);
console.log(
  "sizes",
  Object.fromEntries(
    ["sz", "sw"].map((k) => [
      k,
      Object.fromEntries(
        [...new Set(uses.map((u) => u[k]))].map((s) => [
          s,
          uses.filter((u) => u[k] === s).length,
        ]),
      ),
    ]),
  ),
);
