import path from "node:path";
import ts from "typescript";
import { projectOptions, sourceLayer } from "./dependency-graph.mjs";
import { viewImportViolation } from "./view-boundaries.mjs";

// Follow member declarations, not receiver names. A value can cross a prop,
// a type alias or a destructuring assignment before the JSX uses it.
export function checkViewAccess(root, sourceFiles, existing = []) {
  const views = [...sourceFiles].filter((file) =>
    /^src\/(?:editor|runtime)\/.*\.[jt]sx$/.test(file),
  );
  if (
    !views.length ||
    ![...sourceFiles].some((file) =>
      /^src\/(?:editor\/(?:useEditor|useDocument|useEditorPort|events)\.|application\/(?:ports\/|history\.)|domain\/commands\.)/.test(
        file,
      ),
    )
  )
    return [];
  const program = ts.createProgram(
    views.map((file) => path.resolve(root, file)),
    {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      ...projectOptions(root),
      strict: true,
      allowJs: true,
      skipLibCheck: true,
    },
  );
  const checker = program.getTypeChecker();
  const violations = [];
  const reported = new Set(
    existing
      .filter((v) => v.rule === "view-import" || v.rule === "view-proxy")
      .map((v) => v.file + ":" + v.line),
  );
  const inputFields = new Set([
    "key",
    "code",
    "keyCode",
    "isComposing",
    "nativeEvent",
    "dataTransfer",
    "pointerId",
    "relatedTarget",
    "pointerType",
    "clientX",
    "clientY",
    "deltaX",
    "deltaY",
    "button",
    "ctrlKey",
    "altKey",
    "metaKey",
    "shiftKey",
  ]);
  const relative = (file) =>
    path.relative(root, file).split(path.sep).join("/");
  // An intermediary can import a capability and export it under a new name,
  // without an `export ... from` edge. Follow plain references, but stop at a
  // real controller function that owns the action.
  function proxySource(symbol, file, kind, seen = new Set()) {
    if (!symbol || seen.has(symbol)) return;
    seen.add(symbol);
    if (symbol.flags & ts.SymbolFlags.Alias)
      return proxySource(checker.getAliasedSymbol(symbol), file, kind, seen);
    for (const declaration of symbol.declarations ?? []) {
      const from = relative(declaration.getSourceFile().fileName);
      if (!sourceFiles.has(from)) continue;
      if (viewImportViolation(file, sourceLayer(file), from, kind, sourceFiles))
        return from;
      const value = ts.isVariableDeclaration(declaration)
        ? declaration.initializer
        : ts.isExportAssignment(declaration)
          ? declaration.expression
          : undefined;
      if (
        value &&
        (ts.isIdentifier(value) ||
          ts.isPropertyAccessExpression(value) ||
          ts.isElementAccessExpression(value))
      ) {
        const hidden = proxySource(
          checker.getSymbolAtLocation(value),
          file,
          kind,
          seen,
        );
        if (hidden) return hidden;
      }
    }
  }
  function owner(symbol) {
    for (const declaration of symbol?.declarations ?? []) {
      const from = relative(declaration.getSourceFile().fileName);
      if (/^src\/editor\/(?:useEditor|useDocument)\.[mc]?[jt]s$/.test(from))
        return from;
      if (
        from.startsWith("src/application/ports/") &&
        ts.isInterfaceDeclaration(declaration.parent) &&
        /(?:Port|Commands)$/.test(declaration.parent.name.text)
      )
        return from;
    }
  }
  for (const file of views) {
    const view = program.getSourceFile(path.resolve(root, file));
    function inspectProxy(node, symbol, typeOnly = false) {
      if (!symbol) return;
      const line =
        view.getLineAndCharacterOfPosition(node.getStart(view)).line + 1;
      const id = file + ":" + line;
      if (reported.has(id)) return;
      const from = proxySource(symbol, file, typeOnly ? "type" : "static");
      if (!from) return;
      reported.add(id);
      violations.push({
        file,
        line,
        rule: "view-proxy",
        message:
          "bind " +
          symbol.name +
          " through a controller instead of forwarding " +
          from,
      });
    }
    function inspect(node, key, type) {
      if (key === undefined) return;
      for (const receiver of type.isUnion() ? type.types : [type]) {
        const property = checker.getPropertyOfType(receiver, key);
        if (property?.flags & ts.SymbolFlags.Alias)
          inspectProxy(node, property);
        if (
          inputFields.has(key) &&
          property?.declarations?.some(
            (decl) =>
              ts.isInterfaceDeclaration(decl.parent) &&
              /Event$/.test(decl.parent.name.text),
          )
        ) {
          const { line } = view.getLineAndCharacterOfPosition(
            node.getStart(view),
          );
          violations.push({
            file,
            line: line + 1,
            rule: "view-input",
            message: "route event." + key + " through a controller",
          });
          return;
        }
        const from = owner(property);
        if (!from) continue;
        const value = checker.getTypeOfSymbolAtLocation(property, node);
        if (!checker.getNonNullableType(value).getCallSignatures().length)
          continue;
        const { line } = view.getLineAndCharacterOfPosition(
          node.getStart(view),
        );
        violations.push({
          file,
          line: line + 1,
          rule: "view-access",
          message:
            "bind " +
            key +
            " through a view action instead of reading it from " +
            from,
        });
        return;
      }
    }
    function visit(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isImportDeclaration(node) && node.importClause) {
        const { name, namedBindings, isTypeOnly } = node.importClause;
        if (name)
          inspectProxy(
            node.moduleSpecifier,
            checker.getSymbolAtLocation(name),
            isTypeOnly,
          );
        if (namedBindings && ts.isNamedImports(namedBindings))
          for (const item of namedBindings.elements)
            inspectProxy(
              node.moduleSpecifier,
              checker.getSymbolAtLocation(item.name),
              isTypeOnly || item.isTypeOnly,
            );
      }
      if (
        ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)
      ) {
        const key = node.name ?? node.argumentExpression;
        const name = ts.isPropertyAccessExpression(node)
          ? key.text
          : checker.getTypeAtLocation(key).value;
        if (typeof name === "string")
          inspect(node, name, checker.getTypeAtLocation(node.expression));
      }
      if (
        ts.isBindingElement(node) &&
        ts.isObjectBindingPattern(node.parent) &&
        !node.dotDotDotToken
      ) {
        const key = node.propertyName ?? node.name;
        const name = ts.isComputedPropertyName(key)
          ? checker.getTypeAtLocation(key.expression).value
          : key.text;
        const source = node.parent.parent;
        const receiver =
          ts.isVariableDeclaration(source) && source.initializer
            ? source.initializer
            : node.parent;
        if (typeof name === "string")
          inspect(node, name, checker.getTypeAtLocation(receiver));
      }
      ts.forEachChild(node, visit);
    }
    visit(view);
  }
  return violations;
}
