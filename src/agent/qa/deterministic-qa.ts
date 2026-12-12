import type { DesignDocument, DesignNode } from "../../domain/document";
import { resolveNode } from "../../domain/design-system";
import { layoutBounds, type Rect } from "../../domain/geometry";
import { nodeInteractions } from "../../domain/prototype";
import { hexToRgb } from "../../domain/color";
import { convertColor } from "../../domain/color-profile";
import { compositeSurface } from "../../domain/surface-color";
import { canBleedIntoMask, indexArtwork } from "../../domain/artwork";
import type { DeterministicQaReport, QaIssue } from "./types";

const wide =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}\u3000-\u303f\uff01-\uff60]/u;
export function estimateTextWidthPx(
  text: string,
  fontSize: number,
  fontWeight = 400,
  letterSpacing = 0,
): number {
  let em = 0,
    glyphs = 0;
  for (const char of text) {
    if (/[\p{Mark}\p{Cf}\r\n]/u.test(char)) continue;
    em += wide.test(char)
      ? 1.02
      : /\d/.test(char)
        ? 0.6
        : /\s/.test(char)
          ? 0.32
          : 0.58;
    glyphs++;
  }
  return Math.max(
    0,
    em * fontSize * (fontWeight >= 700 ? 1.06 : 1) +
      Math.max(0, glyphs - 1) * letterSpacing,
  );
}

const isLabel = (node: DesignNode) =>
  node.type === "text" || node.type === "button";
const area = (r: Rect) => r.width * r.height;

function intersection(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
}

// Sweep the clipped rectangles so overlaps count once and whitespace between
// distant layers cannot inflate the amount of content on the board.
function coveredArea(rects: Rect[]) {
  const events = rects
    .flatMap((rect) => [
      { x: rect.x, rect, start: true },
      { x: rect.x + rect.width, rect, start: false },
    ])
    .sort((a, b) => a.x - b.x);
  const active = new Set<Rect>();
  let previousX = 0,
    total = 0;
  for (const { x, rect, start } of events) {
    if (x > previousX && active.size) {
      let bottom = -Infinity,
        height = 0;
      for (const r of [...active].sort((a, b) => a.y - b.y)) {
        const end = r.y + r.height;
        height += Math.max(0, end - Math.max(r.y, bottom));
        bottom = Math.max(bottom, end);
      }
      total += height * (x - previousX);
    }
    if (start) active.add(rect);
    else active.delete(rect);
    previousX = x;
  }
  return total;
}

type AddIssue = (
  node: Pick<DesignNode, "id" | "name">,
  code: QaIssue["code"],
  severity: QaIssue["severity"],
  message: string,
  suggestedFix: string,
) => void;

// The editor's displayed ratio is rounded. Compare luminances at full
// precision so e.g. 4.496:1 cannot pass a 4.5:1 threshold.
function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((byte) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkCopy(
  node: DesignNode,
  box: Rect,
  background: string | undefined,
  profile: DesignDocument["colorProfile"],
  issue: AddIssue,
) {
  const s = node.style;
  const padding =
    node.type === "button"
      ? s.insets
        ? s.insets.left + s.insets.right
        : 16
      : 0;
  const available = Math.max(0, box.width - padding);
  const lineHeight = s.lineHeight ?? s.fontSize * 1.5;
  if (!s.maxLines) {
    const lines = node.text.split(/\r\n?|\n/);
    const widths = lines.map((line) =>
      estimateTextWidthPx(line, s.fontSize, s.fontWeight, s.letterSpacing),
    );
    const width = widths[0];
    const chars = [...node.text];
    if (
      s.widthMode === "fixed" &&
      s.textWrap !== "nowrap" &&
      lines.length === 1 &&
      chars.length <= 28 &&
      chars.filter((ch) => wide.test(ch)).length <= 18 &&
      width > available * 0.98 &&
      width <= available * 1.28 &&
      (box.height >= 1.6 * lineHeight || available - width < 1.5)
    )
      issue(
        node,
        "orphan_wrap_risk",
        "p0",
        `「${node.text}」预计宽 ${width.toFixed(1)}px，可用 ${available.toFixed(1)}px，末尾可能单独换行。`,
        "将短标签宽度设为 Hug 或启用不换行，定宽标签请留出至少 2px。",
      );

    if (
      node.type === "text" &&
      (s.clipContent || (s.heightMode ?? "fixed") === "fixed")
    ) {
      const wraps = s.textWrap !== "nowrap" && s.widthMode !== "hug";
      const rows =
        s.textWrap === "nowrap"
          ? 1
          : widths.reduce(
              (sum, w) =>
                sum +
                (wraps
                  ? Math.max(1, Math.ceil(w / Math.max(1, available)))
                  : 1),
              0,
            );
      const height = rows * lineHeight;
      if (height > box.height + 4)
        issue(
          node,
          "text_overflow_clip",
          "p0",
          `预计 ${rows} 行文字需要 ${Math.ceil(height)}px，图层高度为 ${box.height}px。`,
          "将文本高度设为 Hug、增加高度，或为有意截断的文字设置最大行数。",
        );
    }
  }
  if (node.type === "text" && background) {
    const ink = compositeSurface(
      s.color,
      (s.colorOpacity ?? 1) * (s.opacity ?? 1),
      background,
    );
    const fg = luminance(convertColor(ink, profile ?? "srgb", "srgb"));
    const bg = luminance(convertColor(background, profile ?? "srgb", "srgb"));
    const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    const threshold =
      s.fontSize >= 18 || (s.fontSize >= 14 && (s.fontWeight ?? 400) >= 700)
        ? 3
        : 4.5;
    if (ratio < threshold)
      issue(
        node,
        "low_contrast",
        "p1",
        `文字与底色对比度为 ${Number(ratio.toFixed(3))}:1，低于 ${threshold}:1。`,
        "调整文字或最近容器的底色，使对比度达到阈值。",
      );
  }
}

function backgroundForChildren(
  node: DesignNode,
  inherited: string | undefined,
  doc: DesignDocument,
) {
  const s = node.style;
  if (
    node.image ||
    s.gradient ||
    s.paints?.some((p) => p.visible && p.gradient)
  )
    return undefined;
  if (node.type === "group") return inherited;
  const top = s.paints?.find((p) => p.visible && p.opacity > 0);
  const alpha = (top?.opacity ?? s.fillOpacity ?? 1) * (s.opacity ?? 1);
  if (alpha <= 0) return inherited;
  const fill =
    top?.color ??
    (node.fillToken && doc.tokens[node.fillToken]?.value) ??
    s.fill;
  if (alpha >= 0.95)
    return inherited ? compositeSurface(fill, alpha, inherited) : fill;
  return undefined;
}

const backgroundName =
  /背景|底图|蒙版|遮罩|装饰|background|backdrop|scrim|decoration|(?:^|[\s_-])bg(?:$|[\s_-])/i;
function isDecoration(
  node: DesignNode,
  rect: Rect,
  parent: Rect,
  hasChildren: boolean,
) {
  if (
    isLabel(node) ||
    hasChildren ||
    node.control ||
    nodeInteractions(node).length
  )
    return false;
  if (backgroundName.test(node.name)) return true;
  const shape = ["rectangle", "ellipse", "vector"].includes(node.type);
  if (node.style.absolutePosition && shape && !node.image) return true;
  const surface = node.image || node.style.gradient;
  return (
    !!surface &&
    area(parent) > 0 &&
    area(intersection(rect, parent)) >= area(parent) * 0.85
  );
}

type LayerBox = { node: DesignNode; box: Rect };
function checkOverlaps(items: LayerBox[], issue: AddIssue) {
  // Sweep along the longer spread of origins so ordinary horizontal and
  // vertical lists only compare neighbours with intersecting extents.
  if (items.length < 2) return;
  const xs = items.map((i) => i.box.x),
    ys = items.map((i) => i.box.y);
  const horizontal =
    Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const axis = horizontal ? "x" : "y",
    size = horizontal ? "width" : "height";
  items.sort((a, b) => a.box[axis] - b.box[axis]);
  const furthestEnd: number[] = [];
  for (const [i, item] of items.entries()) {
    furthestEnd.push(
      Math.max(
        furthestEnd[i - 1] ?? -Infinity,
        item.box[axis] + item.box[size],
      ),
    );
    for (let j = i - 1; j >= 0 && furthestEnd[j] > item.box[axis]; j--) {
      const a = items[j],
        overlap = area(intersection(a.box, item.box));
      if (overlap <= 0.25 * Math.min(area(a.box), area(item.box))) continue;
      const [surface, label] = isLabel(item.node) ? [a, item] : [item, a];
      if (
        (surface.node.image || surface.node.style.gradient) &&
        isLabel(label.node) &&
        area(surface.box) > area(label.box) &&
        overlap >= area(label.box) * 0.98
      )
        continue;
      issue(
        item.node,
        "sibling_overlap",
        "p0",
        `与同级图层「${a.node.name}」重叠超过较小图层的 25%。`,
        "移开重叠的内容，或将同级内容放入有间距的自动布局。",
      );
      break;
    }
  }
}

export function runDeterministicArtboardQa(
  doc: DesignDocument,
  artboardId: string,
  options?: {
    placeholderAssetIds?: ReadonlySet<string>;
    layoutWarnings?: string[];
  },
): DeterministicQaReport {
  const pages = [doc.nodes, ...(doc.pages ?? []).map((p) => p.nodes ?? [])];
  const nodes =
    pages.find((page) => page.some((n) => n.id === artboardId)) ?? [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const scene = doc.nodes === nodes ? doc : { ...doc, nodes };
  const board = byId.get(artboardId);
  const metrics = {
    totalNodes: 0,
    textNodes: 0,
    imageNodes: 0,
    uniqueAssets: 0,
    coverageRatio: 0,
    tokenBoundRatio: 0,
  };
  const issues: QaIssue[] = [];
  const issue: AddIssue = (n, code, severity, message, suggestedFix) => {
    issues.push({
      nodeId: n.id,
      nodeName: n.name,
      code,
      severity,
      message,
      suggestedFix,
    });
  };
  const children = new Map<string, DesignNode[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }
  let visibleBoard = board?.type === "frame";
  const ancestors: DesignNode[] = [];
  for (
    let raw = board;
    raw;
    raw = raw.parentId ? byId.get(raw.parentId) : undefined
  ) {
    const n = resolveNode(scene, raw, byId);
    if (n.hidden || n.style.opacity === 0) {
      visibleBoard = false;
      break;
    }
    if (raw !== board) ancestors.push(n);
  }

  if (board && visibleBoard) {
    let foreignTargets: Set<string> | undefined;
    function targetExists(id: string) {
      if (byId.has(id)) return true;
      foreignTargets ??= new Set(
        pages
          .filter((page) => page !== nodes)
          .flatMap((page) => page.map((n) => n.id)),
      );
      return foreignTargets.has(id);
    }
    // Use the editor's flow geometry, but freeze measured intrinsic text sizes.
    // Live canvas font metrics must not change a headless QA verdict.
    const root = resolveNode(scene, board, byId);
    const measured: DesignNode[] = [];
    const visible = new Map<string, DesignNode[]>();
    function collect(node: DesignNode) {
      const s = node.style;
      const style = isLabel(node)
        ? {
            ...s,
            widthMode: s.widthMode === "hug" ? ("fixed" as const) : s.widthMode,
            heightMode:
              s.heightMode === "hug" ? ("fixed" as const) : s.heightMode,
          }
        : s;
      measured.push({
        ...node,
        parentId: node.id === artboardId ? null : node.parentId,
        style,
      });
      const kids = (children.get(node.id) ?? [])
        .map((n) => resolveNode(scene, n, byId))
        .filter((n) => !n.hidden && n.style.opacity !== 0);
      if (kids.length) visible.set(node.id, kids);
      for (const child of kids) collect(child);
    }
    collect(root);
    const artwork = indexArtwork(measured);
    const bounds = layoutBounds({
      ...scene,
      designSystem: undefined,
      nodes: measured,
    });
    const boardBox = bounds.get(root.id)!;
    const assets = new Map<string, { node: DesignNode; product: boolean }[]>();
    const content: Rect[] = [];
    let eligible = 0,
      bound = 0;
    function visit(
      node: DesignNode,
      rect: Rect,
      background: string | undefined,
      clip: Rect,
      decorative: boolean,
      product: boolean,
      avatar: boolean,
    ) {
      const s = node.style;
      const kids = visible.get(node.id) ?? [];
      const isBoard = node.id === artboardId;

      const named =
        node.name +
        " " +
        ((node.image && doc.images?.[node.image.assetId]?.name) || "");
      product ||=
        !isBoard &&
        /商品|产品|主视觉|横幅|主图|product|hero|banner/i.test(named);
      avatar ||= /头像|用户照|avatar|profile[ _-]?(pic|photo|image)/i.test(
        named,
      );
      if (!isBoard) {
        metrics.totalNodes++;
        const hasCopy =
          isLabel(node) && !!node.text.trim() && s.colorOpacity !== 0;
        const hasFill =
          node.type !== "group" &&
          node.type !== "text" &&
          node.type !== "slice" &&
          (((s.fillOpacity ?? 1) > 0 &&
            (!s.gradient ||
              s.gradient.stops.some((stop) => stop.opacity > 0))) ||
            s.paints?.some(
              (p) =>
                p.visible &&
                p.opacity > 0 &&
                (!p.gradient ||
                  p.gradient.stops.some((stop) => stop.opacity > 0)),
            ));
        if (hasCopy) {
          metrics.textNodes++;
          const surface = artwork.backdrop(node, () => bounds);
          checkCopy(
            node,
            rect,
            surface
              ? backgroundForChildren(surface, background, doc)
              : background,
            doc.colorProfile,
            issue,
          );
        }
        const plainBackdrop =
          !isLabel(node) &&
          !node.image &&
          (node.type === "rectangle" || node.type === "frame") &&
          area(intersection(rect, boardBox)) >= area(boardBox) * 0.85;
        if (
          !decorative &&
          !plainBackdrop &&
          (hasCopy ||
            hasFill ||
            node.image ||
            node.vector ||
            (s.strokeWidth &&
              s.strokeVisible !== false &&
              s.strokeOpacity !== 0))
        ) {
          const visible = intersection(rect, clip);
          if (area(visible)) content.push(visible);
        }
        if (hasCopy || hasFill) {
          eligible++;
          if (
            node.fillToken ||
            node.variableBindings?.fill ||
            node.variableBindings?.color ||
            ("colorToken" in node &&
              typeof node.colorToken === "string" &&
              node.colorToken)
          )
            bound++;
        }
      }
      if (node.image) {
        metrics.imageNodes++;
        const id = node.image.assetId,
          uses = assets.get(id) ?? [];
        uses.push({ node, product: product && !avatar });
        assets.set(id, uses);
      }
      if (
        options?.placeholderAssetIds?.has(node.image?.assetId ?? "") ||
        /lorem\s+ipsum|\b(?:TBD|TODO)\b|占位文案|图片加载中/i.test(node.text)
      )
        issue(
          node,
          "unresolved_placeholder",
          "p0",
          "图层仍使用占位资源或占位文案。",
          "替换为与该画板内容相符的图片或正式文案。",
        );

      const rules = nodeInteractions(node);
      const broken = new Set<string>();
      for (const rule of rules)
        for (const action of [
          ...(rule.actions ?? []),
          ...(rule.otherwise ?? []),
        ])
          if (
            (action.kind === "navigate" || action.kind === "overlay") &&
            !targetExists(action.target)
          )
            broken.add(action.target);
      for (const id of broken)
        issue(
          node,
          "broken_prototype_link",
          "p0",
          `原型目标「${id}」不存在。`,
          "将跳转或浮层动作重新连接到文件中已有的画板。",
        );

      const clipping =
        node.type === "frame" &&
        !!s.clipContent &&
        !rules.some((r) => r.scroll);
      const candidates: LayerBox[] = [];
      const nextClip = s.clipContent ? intersection(clip, rect) : clip;
      const nextBg = backgroundForChildren(node, background, doc);
      for (const child of kids) {
        const box = bounds.get(child.id)!;
        const decoration = isDecoration(
          child,
          box,
          rect,
          visible.has(child.id),
        );
        if (!decoration) {
          if (
            clipping &&
            (box.y + box.height > rect.y + rect.height + 6 ||
              box.x + box.width > rect.x + rect.width + 6) &&
            // An empty absolutely positioned div in a masked poster is a
            // paint layer, even when HTML compilation made it a frame.
            !(
              !children.has(child.id) &&
              canBleedIntoMask(child, box) &&
              area(intersection(box, nextClip)) > 0
            )
          )
            issue(
              child,
              "card_bottom_clip",
              "p0",
              `内容超出裁剪容器「${node.name}」的底边或右边超过 6px。`,
              "增加容器尺寸、调整内容位置，或为滚动内容配置滚动方向。",
            );
          if (
            s.layout === "free" &&
            !child.style.absolutePosition &&
            (isLabel(child) ||
              child.type === "frame" ||
              child.type === "rectangle")
          )
            candidates.push({ node: child, box });
        }
        visit(child, box, nextBg, nextClip, decoration, product, avatar);
      }
      checkOverlaps(candidates, issue);
    }
    const backdrop = ancestors
      .reverse()
      .reduce<string | undefined>(
        (bg, n) => backgroundForChildren(n, bg, doc),
        undefined,
      );
    visit(root, boardBox, backdrop, boardBox, false, false, false);
    metrics.coverageRatio = area(boardBox)
      ? coveredArea(content) / area(boardBox)
      : 0;
    metrics.tokenBoundRatio = eligible ? bound / eligible : 0;
    metrics.uniqueAssets = assets.size;
    if (
      metrics.totalNodes > 0 &&
      metrics.coverageRatio < 0.2 &&
      boardBox.width >= 200 &&
      boardBox.height >= 200
    )
      issue(
        board,
        "underfilled_artboard",
        "p0",
        `可见内容仅覆盖画板 ${Math.round(metrics.coverageRatio * 100)}%。`,
        "补齐该屏的主要内容，或缩小画板以贴合实际内容。",
      );
    for (const uses of assets.values()) {
      const count = uses.length;
      if (count >= 3 || (count === 2 && uses.every((use) => use.product)))
        issue(
          uses[0].node,
          "duplicate_asset",
          count >= 3 ? "p0" : "p1",
          `同一图片在本画板使用了 ${count} 次。`,
          "为不同商品或主视觉选择各自对应的图片。",
        );
    }
    if (
      Object.keys(doc.tokens).length >= 3 &&
      eligible >= 6 &&
      metrics.tokenBoundRatio < 0.15
    )
      issue(
        board,
        "low_token_binding",
        "p1",
        `有颜色的 ${eligible} 个图层中仅 ${bound} 个绑定了颜色变量。`,
        "将重复使用的填充色和文字色绑定到现有颜色变量。",
      );
  }
  if (!metrics.totalNodes) {
    issue(
      board ?? { id: artboardId, name: "缺失的画板" },
      "empty_artboard",
      "p0",
      "画板不存在或没有可见内容。",
      "创建画板并添加可见的内容图层。",
    );
  }
  const p0Count = issues.filter((i) => i.severity === "p0").length,
    p1Count = issues.length - p0Count;
  const first = issues.find((i) => i.severity === "p0") ?? issues[0];
  let summary = `${p0Count ? "未通过" : "通过"} L1 检查：${p0Count} 项阻断，${p1Count} 项建议。`;
  if (first) summary += ` 优先检查「${first.nodeName}」：${first.suggestedFix}`;
  if (options?.layoutWarnings?.length)
    summary += " 排版提示：" + options.layoutWarnings.join("；");
  return {
    artboardId,
    artboardName: board?.name ?? artboardId,
    pass: p0Count === 0,
    p0Count,
    p1Count,
    issues,
    metrics,
    summary,
  };
}
