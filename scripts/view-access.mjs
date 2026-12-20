import path from "node:path";
import ts from "typescript";

// Follow member declarations, not receiver names. A value can cross a prop,
// a type alias or a destructuring assignment before the JSX uses it.
export function checkViewAccess(root, sourceFiles) {
  const views = [...sourceFiles].filter((file) =>
    /^src\/(?:editor|runtime)\/.*\.[jt]sx$/.test(file),
  );
  if (
    !views.length ||
    ![...sourceFiles].some((file) =>
      /^src\/(?:editor\/(?:useEditor|useDocument)\.|application\/ports\/)/.test(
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
      strict: true,
      allowJs: true,
      skipLibCheck: true,
    },
  );
  const checker = program.getTypeChecker();
  const violations = [];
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
    function inspect(node, key, type) {
      if (key === undefined) return;
      for (const receiver of type.isUnion() ? type.types : [type]) {
        const property = checker.getPropertyOfType(receiver, key);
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
