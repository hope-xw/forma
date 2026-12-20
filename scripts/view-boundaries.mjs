import path from "node:path";
import ts from "typescript";

// These are capabilities, independent of the module name chosen for an adapter.
// Normal JSX event props, reading layout and changing local display state are allowed.
const directServices = new Set([
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "Worker",
  "SharedWorker",
  "FileReader",
  "FileReaderSync",
  "BroadcastChannel",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "caches",
  "showOpenFilePicker",
  "showSaveFilePicker",
  "showDirectoryPicker",
  "EyeDropper",
  "queryLocalFonts",
  "formaDesktop",
]);
const browserServices = new Set([
  ...directServices,
  "location",
  "open",
  "postMessage",
  "sendBeacon",
  "clipboard",
  "serviceWorker",
  "createObjectURL",
  "revokeObjectURL",
  "execCommand",
  "cookie",
  "pushState",
  "replaceState",
]);
const scheduleMethods = new Set([
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "requestIdleCallback",
  "setInterval",
  "clearInterval",
  "setTimeout",
  "clearTimeout",
  "queueMicrotask",
]);
const eventActions = new Set([
  "preventDefault",
  "stopPropagation",
  "stopImmediatePropagation",
  "setPointerCapture",
  "releasePointerCapture",
  "focus",
  "blur",
  "click",
  "setCustomValidity",
  "randomUUID",
]);
const eventMethods = new Set([
  "addEventListener",
  "removeEventListener",
  "dispatchEvent",
]);
const viewHooks = new Set([
  "useEditorPort",
  "EditorPortsContext",
  "useSyncExternalStore",
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
]);
const viewWrites = new Set([
  "transact",
  "applyOperations",
  "commitEditorOperations",
  "applyTransaction",
  "setLocalPreview",
  "setSelection",
  "perform",
  "switchPage",
  "importDocument",
  "replaceFromFile",
  "importAssets",
  "undo",
  "redo",
  "update",
  "attempt",
  "mutate",
  "apply",
  "commit",
]);
const scopedLayers = new Set([
  "editor",
  "runtime",
  "application",
  "domain",
  "compiler",
  "design-system",
]);
const roots = new Set([
  "window",
  "globalThis",
  "self",
  "navigator",
  "URL",
  "document",
  "location",
  "history",
]);
const isView = (file) => /\.[jt]sx$/i.test(file);
const sourceSuffix = /\.[cm]?[jt]sx?$/;
const elementKey = (node) =>
  ts.isPropertyAccessExpression(node)
    ? node.name.text
    : ts.isElementAccessExpression(node)
      ? literal(node.argumentExpression)
      : undefined;

function unbox(node) {
  while (
    node &&
    (ts.isNonNullExpression(node) ||
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isTypeAssertionExpression(node) ||
      ts.isSatisfiesExpression(node))
  )
    node = node.expression;
  return node;
}
function literal(node) {
  node = unbox(node);
  if (!node) return;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = literal(node.left),
      right = literal(node.right);
    if (left !== undefined && right !== undefined) return left + right;
  }
}

// Read operation discriminants from the canonical schemas, so new operations
// inherit the same restriction without duplicating the protocol here.
export function operationNames(root) {
  const names = new Set([
    "update",
    "create",
    "remove",
    "setDesignSystem",
    "setInstanceSlot",
  ]);
  const file = path.join(root, "src/domain/commands.ts");
  const source = ts.sys.readFile(file);
  if (!source) return names;
  const parsed = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(parsed) === "type") {
      const init = node.initializer;
      if (
        ts.isCallExpression(init) &&
        elementKey(init.expression) === "literal"
      ) {
        const key = literal(init.arguments[0]);
        if (key) names.add(key);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  return names;
}

// These two pure kernels also ship verbatim with standalone projects.
// The bundle audit checks their transitive imports against this same boundary.
export function isStandaloneRendererFile(file) {
  return (
    file.startsWith("src/runtime/") ||
    /^src\/domain\/(?:smooth-corners|stroke-geometry)(?:\.ts)?$/.test(file)
  );
}

export function viewImportViolation(file, layer, target, kind, sources) {
  if (!target || !scopedLayers.has(layer)) return;
  const stem = target.replace(sourceSuffix, "");
  if (/^src\/main$/.test(stem)) return "cannot depend on the composition root";
  if (layer === "runtime" && !isStandaloneRendererFile(target))
    return "standalone runtime cannot import project services or editor code";
  if (!isView(file)) {
    const pointsToView =
      isView(target) ||
      [stem, stem + "/index"].some(
        (name) =>
          !sources.has(name + ".ts") &&
          !sources.has(name + ".js") &&
          (sources.has(name + ".tsx") || sources.has(name + ".jsx")),
      );
    if (pointsToView && /^src\/(editor|runtime)\//.test(target))
      return "a controller cannot depend on a view, including its types";
    return;
  }
  if (
    stem === "src/editor/useEditorPort" ||
    stem === "src/editor/events" ||
    (kind !== "type" &&
      (/^src\/application\/ports(?:\/|$)/.test(stem) ||
        /^src\/(?:domain\/commands|application\/history)$/.test(stem)))
  )
    return "a view must delegate service access and document writes to a controller";
}

export function checkViewBoundaries({
  parsed,
  file,
  layer,
  report,
  operations,
  importSpecifier,
  checkPath,
}) {
  if (!scopedLayers.has(layer)) return;
  const isEditor = layer === "editor";
  const isolated = isEditor || layer === "runtime";
  const view = isolated && isView(file);
  const eventHost =
    file === "src/editor/events.ts" || file === "src/runtime/runtime-host.ts";
  const runtimeHost = file === "src/runtime/runtime-host.ts";
  const aliases = new Map();
  const emitted = new Set();
  function flag(node, rule, detail) {
    const pos = node.getStart(parsed);
    const id = pos + "-" + rule;
    if (!emitted.has(id)) {
      emitted.add(id);
      report(pos, rule, detail);
    }
  }
  function rootOf(node) {
    node = unbox(node);
    if (!node) return;
    if (ts.isIdentifier(node))
      return (
        aliases.get(node.text) ?? (roots.has(node.text) ? node.text : undefined)
      );
    if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      const base = rootOf(node.expression);
      const key = elementKey(node);
      if (base && roots.has(key)) return key;
    }
  }
  function checkService(node, base, key) {
    if (!key || !base) return;
    if (
      (browserServices.has(key) && !(runtimeHost && key === "open")) ||
      (base === "navigator" && key === "onLine" && !runtimeHost) ||
      (base === "location" && !runtimeHost)
    )
      flag(
        node,
        "host-api",
        "move browser capability " + base + "." + key + " into a host adapter",
      );
  }
  function member(node, base, key) {
    if (!key) return;
    checkService(node, rootOf(base), key);
    if (
      isolated &&
      rootOf(base) === "document" &&
      /^(?:querySelector(?:All)?|getElementById|getElementsBy(?:ClassName|Name|TagName))$/.test(
        key,
      )
    )
      flag(
        node,
        "dom-owner",
        "use the current surface or dialog ref instead of a document-wide lookup",
      );
    if (eventMethods.has(key) && isolated && !eventHost)
      flag(node, "event-owner", "use a scoped event adapter for " + key);
    if (
      isolated &&
      !eventHost &&
      rootOf(base) &&
      /^on[a-z]/.test(key) &&
      ts.isBinaryExpression(node.parent) &&
      node.parent.left === node
    )
      flag(
        node,
        "event-owner",
        "global event handlers belong to a scoped adapter",
      );
    if (!view) return;
    if (
      eventActions.has(key) &&
      ts.isCallExpression(node.parent) &&
      node.parent.expression === node
    )
      flag(
        node,
        "view-handler",
        "move " + key + " into an input binding or controller",
      );
    if (scheduleMethods.has(key) && rootOf(base))
      flag(node, "view-subscription", "schedule work in the controller");
    const hookAction =
      ts.isBindingElement(node) &&
      ts.isCallExpression(base) &&
      /^use[A-Z]/.test(base.expression.getText(parsed));
    if ((key === "subscribe" && !hookAction) || viewHooks.has(key))
      flag(node, "view-subscription", "subscriptions belong to a controller");
    const owner = unbox(base);
    const receiver = owner?.getText(parsed);
    if (
      viewWrites.has(key) &&
      (/^(?:e|editor|controller|history|documentController|.*\.editor)$/.test(
        receiver,
      ) ||
        [
          "mutate",
          "transact",
          "applyOperations",
          "commitEditorOperations",
          "applyTransaction",
        ].includes(key) ||
        (key === "apply" &&
          receiver !== "layout" &&
          ts.isCallExpression(node.parent)) ||
        (key === "commit" && ts.isCallExpression(node.parent)))
    )
      flag(node, "view-write", "delegate " + key + " to a controller");
  }
  function visit(node) {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node)
    ) {
      if (view && ts.isImportDeclaration(node)) {
        const clause = node.importClause?.namedBindings;
        if (clause && ts.isNamedImports(clause))
          for (const binding of clause.elements) {
            const key = (binding.propertyName ?? binding.name).text;
            if (
              viewHooks.has(key) &&
              !binding.isTypeOnly &&
              !node.importClause.isTypeOnly
            )
              flag(
                binding,
                "view-subscription",
                key + " belongs to a controller",
              );
          }
      }
      return;
    }
    if (ts.isTypeNode(node)) return;
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const root = rootOf(node.initializer);
      if (ts.isIdentifier(node.name) && root) aliases.set(node.name.text, root);
      if (ts.isObjectBindingPattern(node.name))
        for (const item of node.name.elements) {
          const name = item.propertyName ?? item.name;
          const key = ts.isIdentifier(name)
            ? name.text
            : ts.isComputedPropertyName(name)
              ? literal(name.expression)
              : literal(name);
          member(item, node.initializer, key);
          if (root && roots.has(key) && ts.isIdentifier(item.name))
            aliases.set(item.name.text, key);
        }
    }
    if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      member(node, node.expression, elementKey(node));
      // Only visit the receiver and computed keys. Names such as props.open
      // and labels in a JSX template are not references to global capabilities.
      visit(node.expression);
      if (ts.isElementAccessExpression(node)) visit(node.argumentExpression);
      return;
    }
    if (ts.isIdentifier(node)) {
      const parent = node.parent;
      if (parent.name === node && !ts.isShorthandPropertyAssignment(parent))
        return;
      if (directServices.has(node.text))
        flag(node, "host-api", "move " + node.text + " into a host adapter");
      if (isolated && !eventHost && eventMethods.has(node.text))
        flag(
          node,
          "event-owner",
          "use a scoped event adapter for " + node.text,
        );
      if (view && viewHooks.has(node.text))
        flag(node, "view-subscription", "use a controller for " + node.text);
    }
    if (isolated && (ts.isCallExpression(node) || ts.isNewExpression(node))) {
      const spec = importSpecifier(node);
      const url =
        ts.isNewExpression(node) &&
        node.expression.getText(parsed) === "URL" &&
        node.arguments?.[1]?.getText(parsed) === "import.meta.url";
      const value = url ? node.arguments[0] : spec;
      if (value && (url || !ts.isStringLiteralLike(value))) {
        const resolved = literal(value);
        if (resolved === undefined)
          flag(
            value,
            "dynamic-path",
            "a local module path must be statically verifiable",
          );
        else
          checkPath({
            specifier: resolved,
            kind: "dynamic",
            position: value.getStart(parsed),
          });
      }
      const name = node.expression.getText(parsed);
      if (name === "import.meta.glob")
        flag(node, "dynamic-path", "declare module dependencies explicitly");
      if (
        view &&
        [
          "transact",
          "commitEditorOperations",
          "applyOperations",
          "applyTransaction",
        ].includes(name)
      )
        flag(node, "view-write", "delegate document changes to a controller");
      if (
        view &&
        [
          "ResizeObserver",
          "MutationObserver",
          "IntersectionObserver",
          "AbortController",
        ].includes(name)
      )
        flag(node, "view-subscription", "controller must own " + name);
    }
    if (view) {
      if (
        ts.isJsxAttribute(node) &&
        /^on[A-Z]/.test(node.name.getText(parsed)) &&
        node.initializer &&
        ts.isJsxExpression(node.initializer)
      ) {
        // An input wrapper, conditional, or HOC must not hide an inline
        // controller. Reading the event's currentTarget is a normal binding.
        const inspectBinding = (value) => {
          if (
            ts.isFunctionExpression(value) ||
            (ts.isArrowFunction(value) && ts.isBlock(value.body)) ||
            ts.isCommaListExpression(value) ||
            (ts.isBinaryExpression(value) &&
              value.operatorToken.kind === ts.SyntaxKind.CommaToken) ||
            ((ts.isPropertyAccessExpression(value) ||
              ts.isElementAccessExpression(value)) &&
              elementKey(value) === "current")
          )
            return true;
          return ts.forEachChild(value, inspectBinding);
        };
        const callback = node.initializer.expression;
        if (callback && inspectBinding(callback))
          flag(
            callback,
            "view-handler",
            "bind one intent and keep gesture state and lifetime refs in its controller",
          );
      }
      const write =
        ts.isBinaryExpression(node) &&
        ts.isAssignmentOperator(node.operatorToken.kind)
          ? node.left
          : (ts.isPrefixUnaryExpression(node) ||
                ts.isPostfixUnaryExpression(node)) &&
              (node.operator === ts.SyntaxKind.PlusPlusToken ||
                node.operator === ts.SyntaxKind.MinusMinusToken)
            ? node.operand
            : undefined;
      if (write && elementKey(unbox(write)) === "current")
        flag(node, "view-write", "mutable refs belong to the controller");
      if (
        ts.isIdentifier(node) &&
        node.parent.name !== node &&
        scheduleMethods.has(node.text)
      )
        flag(node, "view-subscription", "schedule work in the controller");
      if (ts.isAwaitExpression(node))
        flag(node, "view-async", "delegate asynchronous work to a controller");
      if (
        ts.isPropertyAssignment(node) &&
        (ts.isIdentifier(node.name) ? node.name.text : literal(node.name)) ===
          "type"
      ) {
        const type = literal(node.initializer);
        if (operations.has(type))
          flag(
            node,
            "view-write",
            "move the " + type + " operation to an application action",
          );
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
}
