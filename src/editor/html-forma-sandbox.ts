import {
  measureViewportVariants,
  materializeGeneratedContent,
  localizeInlineBitmaps,
} from "./html-draft-layout";
import {
  compileRenderedDomToForma,
  computeMatrixArtboardPlacements,
  mergeHtmlArtboardResults,
  resolveHtmlComponentSlot,
  type HtmlArtboardSpec,
  hydrateIconsInDom,
  sanitizeDesignHtml,
  type HtmlDesignDraft,
  type HtmlToFormaResult,
} from "../agent/html-to-forma";
import type { DesignDocument } from "../domain/document";
import type {
  CompileHtmlSectionBridgePayload,
  CompileHtmlSectionBridgeResult,
} from "../agent/harness/types";
import { commitEditorOperations } from "../application/geometry-preview";
import { layoutBounds } from "../domain/geometry";
import { subtreeIds } from "../domain/tree";
import { maxLayerDimension } from "../domain/document-limits";
import { paintArrival } from "./agent/stream-paint";
import { exportNodeAsRaster } from "../infrastructure/static-export";

const spacing = [
  0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 20, 24, 32,
];
const utilities = [
  '*,::before,::after{box-sizing:border-box;animation:none!important;transition:none!important} html,body{margin:0;padding:0} body{font:16px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;font-synthesis:none;color:#111827} :where(h1,h2,h3,h4,h5,h6,p,figure,ul,ol){margin:0} :where(button,input){font:inherit;color:inherit;padding:0;border:0;background:transparent} img,svg{vertical-align:middle}',
  ".whitespace-nowrap{white-space:nowrap}.whitespace-pre-wrap{white-space:pre-wrap}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.shrink{flex-shrink:1}.leading-none{line-height:1}.leading-tight{line-height:1.25}.leading-snug{line-height:1.375}.leading-normal{line-height:1.5}",
  ...[1, 2, 3].map(
    (n) =>
      `.line-clamp-${n}{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;-webkit-line-clamp:${n}}`,
  ),
  ".flex{display:flex}.inline-flex{display:inline-flex}.flex-row{flex-direction:row}.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}.flex-1{flex:1 1 0%}.grow{flex-grow:1}.shrink-0{flex-shrink:0}.grid{display:grid}.block{display:block}.hidden{display:none}",
  ".items-start{align-items:flex-start}.items-center{align-items:center}.items-end{align-items:flex-end}.items-stretch{align-items:stretch}.justify-start{justify-content:flex-start}.justify-center{justify-content:center}.justify-end{justify-content:flex-end}.justify-between{justify-content:space-between}.place-items-center{place-items:center}",
  ".relative{position:relative}.absolute{position:absolute}.fixed{position:fixed}.inset-0{inset:0}.overflow-hidden{overflow:hidden}.w-full{width:100%}.h-full{height:100%}.min-w-0{min-width:0}.object-cover{object-fit:cover}.object-contain{object-fit:contain}",
  ".rounded{border-radius:4px}.rounded-sm{border-radius:2px}.rounded-md{border-radius:6px}.rounded-lg{border-radius:8px}.rounded-xl{border-radius:12px}.rounded-2xl{border-radius:16px}.rounded-3xl{border-radius:24px}.rounded-full{border-radius:9999px}",
  ".backdrop-blur-sm{backdrop-filter:blur(4px)}.backdrop-blur{backdrop-filter:blur(8px)}.backdrop-blur-md{backdrop-filter:blur(12px)}.backdrop-blur-lg{backdrop-filter:blur(16px)}.backdrop-blur-xl{backdrop-filter:blur(24px)}",
  ".font-medium{font-weight:500}.font-semibold{font-weight:600}.font-bold{font-weight:700}.text-center{text-align:center}.text-white{color:white}.bg-white{background:white}.bg-black{background:black}",
  ...Array.from(
    { length: 12 },
    (_, i) =>
      `.grid-cols-${i + 1}{grid-template-columns:repeat(${i + 1},minmax(0,1fr))}`,
  ),
  ...spacing.map((n) => {
    const v = n * 4 + "px",
      k = String(n).replace(".", "\\.");
    return `.gap-${k}{gap:${v}}.gap-x-${k}{column-gap:${v}}.gap-y-${k}{row-gap:${v}}.p-${k}{padding:${v}}.px-${k}{padding-left:${v};padding-right:${v}}.py-${k}{padding-top:${v};padding-bottom:${v}}`;
  }),
].join("\n");

function dimension(value: number) {
  if (!Number.isFinite(value)) throw Error("画板尺寸必须是有限数值");
  return Math.min(maxLayerDimension, Math.max(0, value));
}

async function waitForAssets(
  doc: Document,
  root: HTMLElement,
  timeoutMs = 4000,
) {
  // Start layout before reading fonts.ready so newly used faces participate.
  root.getBoundingClientRect();
  const pending: Promise<unknown>[] = [];
  if (doc.fonts) pending.push(doc.fonts.ready);
  for (const img of root.querySelectorAll("img")) {
    img.loading = "eager";
    if (typeof img.decode === "function") pending.push(img.decode());
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(pending),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const hydratedDocuments = new WeakSet<Document>();
export function hydrateComponentPlaceholdersInDom(
  rootEl: Element,
  baseDocument: DesignDocument,
  fallbackLibraryId?: string,
) {
  const selector = "[data-forma-component]";
  const doc = rootEl.ownerDocument;
  let count = 0;
  for (const el of [
    ...(rootEl.matches(selector) ? [rootEl] : []),
    ...rootEl.querySelectorAll(selector),
  ]) {
    const slot = resolveHtmlComponentSlot(baseDocument, el, fallbackLibraryId);
    const source = slot?.variant.nodes.find((n) => n.parentId === null);
    if (!source) continue;
    if (!hydratedDocuments.has(doc)) {
      // Defaults have lower cascade priority than author CSS, including class-based dimensions.
      const defaults = doc.createElement("style");
      defaults.textContent =
        "@layer forma-slot-defaults { :where([data-forma-component]) { width:var(--forma-slot-width,auto);height:var(--forma-slot-height,auto) } }";
      doc.head.prepend(defaults);
      hydratedDocuments.add(doc);
    }
    const style = (el as HTMLElement).style;
    const view = doc.defaultView!;
    const grow = Number(view.getComputedStyle(el).flexGrow) > 0;
    style.boxSizing = "border-box";
    style.setProperty(
      "--forma-slot-width",
      grow ? "auto" : source.style.width + "px",
    );
    // This is the preferred height. Flex can distribute space on top of it,
    // and an author height (including a smaller one) always wins the cascade.
    style.setProperty("--forma-slot-height", source.style.height + "px");
    count++;
  }
  return count;
}

type SandboxOptions = {
  baseDocument: DesignDocument;
  iconResolver?: Parameters<typeof hydrateIconsInDom>[1];
  selectionParentId?: string | null;
  viewportCenter?: { x: number; y: number };
  activeLibraryId?: string;
  snapLibraryTokens?: boolean;
  artboardRefMap?: Record<string, string>;
};

export async function compileHtmlDraftInBrowser(
  draft: HtmlDesignDraft,
  options: SandboxOptions,
): Promise<HtmlToFormaResult> {
  const settings = {
    ...options,
    activeLibraryId: draft.targetLibraryId ?? options.activeLibraryId,
    snapLibraryTokens: draft.snapLibraryTokens ?? options.snapLibraryTokens,
  };
  if (!draft.artboards?.length)
    return compileBoard(draft, draft.images, settings);
  const boards = draft.artboards.map((b) => ({
    ...b,
    width: dimension(b.width),
    height: dimension(b.height),
  }));
  const placements = computeMatrixArtboardPlacements(
    options.baseDocument,
    boards,
    options.viewportCenter,
  );
  const workingDoc = {
    ...options.baseDocument,
    libraries: { ...options.baseDocument.libraries },
    images: { ...options.baseDocument.images },
  };
  const results: HtmlToFormaResult[] = [];
  for (const [i, board] of boards.entries()) {
    const result = await compileBoard(
      { ...board, placement: placements[i] },
      draft.images,
      { ...settings, baseDocument: workingDoc },
    );
    results.push(result);
    // Carry only shared resources across sandboxes. The single transaction allocates board-local IDs at merge.
    for (const op of result.transaction.operations) {
      if (op.type === "putImage") workingDoc.images[op.id] = op.image;
      else if (op.type === "setDesignSystem")
        workingDoc.designSystem = op.system;
      else if (op.type === "putLibrary")
        workingDoc.libraries[op.library.id] = op.library;
    }
  }
  return mergeHtmlArtboardResults(options.baseDocument, results);
}

function openLayoutSandbox(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument;
  if (!doc) throw Error("无法创建 HTML 排版沙盒");
  // Only this constant scaffold goes through the document parser. Draft
  // CSS is assigned as text and HTML is confined to the artboard fragment.
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'"></head><body></body></html>`,
  );
  doc.close();
  return doc;
}

// Input is cumulative, already sanitized and detached. Reuse the common tree
// so completed sections, loaded images and their animations stay in place.
function patchPreview(root: Element, content: DocumentFragment) {
  const additions: Element[] = [];
  const work: [ParentNode, ParentNode][] = [[root, content]];
  while (work.length) {
    const [parent, source] = work.pop()!;
    let previous = parent.firstChild;
    for (const next of Array.from(source.childNodes)) {
      const current = previous;
      previous = current?.nextSibling ?? null;
      if (current?.isEqualNode(next)) continue;
      if (current?.nodeType === 3 && next.nodeType === 3) {
        const text = current as Text;
        const value = (next as Text).data;
        if (value.startsWith(text.data))
          text.appendData(value.slice(text.length));
        else text.data = value;
        continue;
      }
      if (current?.nodeType === 1 && next.nodeType === 1) {
        const old = current as Element;
        const fresh = next as Element;
        if (
          old.localName === fresh.localName &&
          old.namespaceURI === fresh.namespaceURI
        ) {
          for (const attr of Array.from(old.attributes)) {
            if (!fresh.hasAttributeNS(attr.namespaceURI, attr.localName))
              old.removeAttributeNode(attr);
          }
          for (const attr of fresh.attributes) {
            if (
              old.getAttributeNS(attr.namespaceURI, attr.localName) !==
              attr.value
            )
              old.setAttributeNodeNS(attr.cloneNode() as Attr);
          }
          work.push([old, fresh]);
          continue;
        }
      }
      if (current) current.replaceWith(next);
      else parent.appendChild(next);
      if (next.nodeType === 1) additions.push(next as Element);
    }
    while (previous) {
      const stale = previous;
      previous = stale.nextSibling;
      stale.remove();
    }
  }
  return additions;
}

// The stream keeps a single isolated document per preview. The HTML received
// so far may be incomplete. Parse it in an inert template before attaching it.
export function createSectionPreviewRenderer(frame: HTMLIFrameElement) {
  if (frame.getAttribute("sandbox") !== "allow-same-origin")
    throw Error("预览沙盒未隔离");
  const doc = openLayoutSandbox(frame);
  doc.documentElement.style.setProperty("overflow", "hidden", "important");
  const style = doc.createElement("style");
  doc.head.appendChild(style);
  const root = doc.createElement("div");
  root.id = "forma-html-root";
  root.inert = true;
  doc.body.appendChild(root);
  let lastWidth = 0;
  let lastCss: string | undefined;
  return (
    html: string,
    css: string | undefined,
    width: number,
    base: DesignDocument,
  ) => {
    const clean = sanitizeDesignHtml(html, css);
    const template = doc.createElement("template");
    template.innerHTML = clean.html;
    // Do not resolve network media, start audio/video, move focus or expose
    // navigable links. The iframe CSP also blocks all external requests.
    for (const element of template.content.querySelectorAll("*")) {
      for (const attr of Array.from(element.attributes)) {
        const name = attr.localName.toLowerCase();
        if (
          name === "src" &&
          element.localName === "img" &&
          /^data:image\//i.test(attr.value)
        )
          continue;
        if (name === "href" && attr.value.startsWith("#")) continue;
        if (
          /^(autofocus|autoplay|target|download|tabindex|contenteditable|href|src|poster|background|action|formaction)$/.test(
            name,
          )
        )
          element.removeAttributeNode(attr);
      }
    }
    if (width !== lastWidth) {
      root.style.cssText =
        "position:relative;display:flow-root;height:auto;min-height:1px;width:" +
        dimension(width) +
        "px";
      lastWidth = width;
    }
    if (lastCss !== clean.css) {
      style.textContent = utilities + "\n" + clean.css;
      lastCss = clean.css;
    }
    for (const img of template.content.querySelectorAll<HTMLImageElement>(
      "img[data-forma-asset-id]",
    )) {
      const asset = base.images?.[img.getAttribute("data-forma-asset-id")!];
      if (asset && /^data:image\//i.test(asset.data)) img.src = asset.data;
    }
    paintArrival(patchPreview(root, template.content));
    return sectionHeight(root);
  };
}

async function compileBoard(
  draft: Omit<HtmlArtboardSpec, "height"> & { height: number | "auto" },
  images: HtmlDesignDraft["images"],
  options: SandboxOptions,
): Promise<HtmlToFormaResult> {
  const clean = sanitizeDesignHtml(draft.html, draft.css);
  const width = dimension(draft.width);
  const height = draft.height === "auto" ? undefined : dimension(draft.height);
  const heightCss =
    height === undefined ? "height:auto;min-height:1px" : `height:${height}px`;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-200000px;top:0;width:${width}px;${heightCss};border:0;opacity:0;pointer-events:none`;
  document.body.appendChild(frame);
  try {
    const doc = openLayoutSandbox(frame);
    const style = doc.createElement("style");
    style.textContent = utilities + "\n" + clean.css;
    doc.head.appendChild(style);
    const root = doc.createElement("div");
    root.id = "forma-html-root";
    root.style.cssText = `position:relative;width:${width}px;${heightCss}`;
    if (height === undefined) root.style.display = "flow-root";
    root.innerHTML = clean.html;
    doc.body.appendChild(root);
    for (const img of root.querySelectorAll("img[data-forma-asset-id]")) {
      const id = img.getAttribute("data-forma-asset-id")!;
      const asset = options.baseDocument.images?.[id] ?? images?.[id];
      if (asset) (img as HTMLImageElement).src = asset.data;
    }
    if (options.iconResolver) hydrateIconsInDom(root, options.iconResolver);
    hydrateComponentPlaceholdersInDom(
      root,
      options.baseDocument,
      options.activeLibraryId,
    );
    const viewportRanges =
      height === undefined
        ? undefined
        : measureViewportVariants(frame, root, clean.css);
    materializeGeneratedContent(root, clean.css);
    await waitForAssets(doc, root, height === undefined ? 1500 : 4000);
    const localized = await localizeInlineBitmaps(root, {
      ...options.baseDocument.images,
      ...images,
    });
    return compileRenderedDomToForma(root, {
      baseDocument: options.baseDocument,
      selectionParentId: options.selectionParentId,
      name: draft.name,
      width,
      height: height ?? sectionHeight(root),
      placement: draft.placement,
      images: localized,
      viewportRanges,
      activeLibraryId: options.activeLibraryId,
      snapLibraryTokens: options.snapLibraryTokens,
      artboardRefMap: options.artboardRefMap,
    });
  } finally {
    frame.remove();
  }
}

function sectionHeight(root: HTMLElement) {
  const box = root.getBoundingClientRect();
  let height = Math.max(root.scrollHeight, box.height, 24);
  for (const child of root.children)
    height = Math.max(height, child.getBoundingClientRect().bottom - box.top);
  return dimension(Math.ceil(height));
}

function childrenBottom(
  doc: DesignDocument,
  artboardId: string,
  skipId?: string,
) {
  const bounds = layoutBounds(doc);
  const origin = bounds.get(artboardId)!;
  let bottom = 0;
  for (const node of doc.nodes) {
    if (node.parentId !== artboardId || node.id === skipId) continue;
    const box = bounds.get(node.id)!;
    bottom = Math.max(bottom, box.y - origin.y + box.height);
  }
  return bottom;
}

function materializeSectionSlots(
  doc: DesignDocument,
  compiled: HtmlToFormaResult,
) {
  const ops = compiled.transaction.operations;
  if (!ops.some((op) => op.type === "setInstanceSlot")) return;

  // Slot swaps can allocate IDs for new descendants at execution time. Send
  // the resolved instance and overrides so both bridge peers get the same IDs.
  const materialized = commitEditorOperations(doc, ops, doc.revision);
  const ids = subtreeIds(materialized, compiled.createdRootIds);
  const nodes = materialized.nodes.filter((n) => ids.has(n.id));
  const concrete: typeof ops = ops.filter(
    (op) =>
      op.type === "setDesignSystem" ||
      op.type === "putLibrary" ||
      op.type === "putToken",
  );
  for (const [id, image] of Object.entries(materialized.images ?? {}))
    if (!Object.hasOwn(doc.images ?? {}, id))
      concrete.push({ type: "putImage", id, image });
  for (const node of nodes)
    concrete.push({
      type: "create",
      node: node.locked ? { ...node, locked: false } : node,
    });
  // Lock only after insertion, from leaves up, as in instantiateComponent.
  for (const node of nodes.filter((n) => n.locked).reverse())
    concrete.push({ type: "update", id: node.id, patch: { locked: true } });
  compiled.transaction.operations = concrete;
}

export async function compileHtmlSectionInBrowser(
  payload: CompileHtmlSectionBridgePayload,
  options: Pick<SandboxOptions, "baseDocument" | "iconResolver">,
): Promise<CompileHtmlSectionBridgeResult> {
  const doc = options.baseDocument;
  const artboard = doc.nodes.find((n) => n.id === payload.artboardId);
  if (!artboard) throw Error("目标画板不存在：" + payload.artboardId);
  const artboardWidth = artboard.style.width || 390;
  const artboardHeight = artboard.style.height || 844;
  const free = artboard.style.layout === "free";
  const replaced = payload.replaceNodeId
    ? doc.nodes.find(
        (n) => n.id === payload.replaceNodeId && n.parentId === artboard.id,
      )
    : undefined;
  const placementX = free && replaced ? replaced.style.x : 0;
  const placementY = free
    ? replaced
      ? replaced.style.y
      : childrenBottom(doc, artboard.id, payload.replaceNodeId)
    : 0;
  const compiled = await compileBoard(
    {
      html: payload.html,
      css: payload.css,
      width: artboardWidth,
      height: "auto",
      name: payload.sectionName,
      placement: { x: placementX, y: placementY },
    },
    payload.images,
    {
      ...options,
      selectionParentId: artboard.id,
      activeLibraryId: payload.targetLibraryId,
      snapLibraryTokens:
        payload.snapLibraryTokens ??
        Boolean(payload.targetLibraryId || doc.designSystem),
      artboardRefMap: payload.artboardRefMap,
    },
  );
  const sectionNodeId = compiled.createdRootIds[0];
  materializeSectionSlots(doc, compiled);
  const operations = compiled.transaction.operations;
  const section = operations.find(
    (op) => op.type === "create" && op.node.id === sectionNodeId,
  );
  if (section?.type !== "create" || section.node.parentId !== artboard.id)
    throw Error("区块未生成在目标画板内");
  if (artboard.style.layout === "column") section.node.style.widthMode = "fill";

  if (payload.replaceNodeId) {
    const siblings = doc.nodes.filter((n) => n.parentId === artboard.id);
    const index = siblings.findIndex((n) => n.id === payload.replaceNodeId);
    if (index !== -1) {
      operations.unshift({ type: "remove", id: payload.replaceNodeId });
      if (index < siblings.length - 1)
        operations.push({ type: "reorder", id: sectionNodeId, index });
    }
  }
  const measuredHeight = section.node.style.height;
  // Auto-layout and free-layout replacements both measure against the resulting artboard children.
  const usedHeight = childrenBottom(
    commitEditorOperations(doc, operations, doc.revision),
    artboard.id,
  );
  const remainingHeight = artboardHeight - usedHeight;
  const layoutWarnings = [...compiled.warnings];
  if (remainingHeight < -2)
    layoutWarnings.push(`内容超出画板 ${-remainingHeight}px`);
  return {
    sectionNodeId,
    createdNodeIds: operations.flatMap((op) =>
      op.type === "create" ? [op.node.id] : [],
    ),
    nodeCount: compiled.stats.created,
    measuredWidth: artboardWidth,
    measuredHeight,
    artboardWidth,
    artboardHeight,
    usedHeight,
    remainingHeight,
    componentsInserted: compiled.stats.componentsInserted,
    tokensBound: compiled.stats.tokensBound,
    layoutWarnings,
    appliedOperations: operations,
  };
}

export async function captureFormaArtboardPng(
  doc: DesignDocument,
  rootId: string,
  scale = 1,
): Promise<string> {
  if (!Number.isFinite(scale) || scale <= 0)
    throw Error("PNG 导出倍率必须大于零");
  const blob = await exportNodeAsRaster(doc, rootId, { format: "png", scale });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? Error("无法读取画板 PNG"));
    reader.readAsDataURL(blob);
  });
}
