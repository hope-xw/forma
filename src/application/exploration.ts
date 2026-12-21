import type { Operation } from "../domain/commands";
import type { DesignDocument, DesignNode } from "../domain/document";
import { instanceAncestor, isLocked } from "../domain/tree";

export interface ExplorationDirectionSpec {
  id: "editorial-minimal" | "dense-functional" | "expressive-brand";
  refId: "explore-a" | "explore-b" | "explore-c";
  label: string;
  title: string;
  summary: string;
  visualGuidelines: string;
}

export const EXPLORATION_DIRECTIONS: readonly ExplorationDirectionSpec[] = [
  {
    id: "editorial-minimal",
    refId: "explore-a",
    label: "方案 A",
    title: "极简留白 · Editorial",
    summary: "克制色调、充沛呼吸感留白、衬线标题与高对比排版秩序",
    visualGuidelines:
      "Warm or crisp neutral surface (#FAF7F2 or #FFFFFF), subtle hairline borders, generous outer padding (24-32px) and section spacing, serif or refined display headline paired with clean sans body, restrained single accent CTA.",
  },
  {
    id: "dense-functional",
    refId: "explore-b",
    label: "方案 B",
    title: "高密专业 · Functional Pro",
    summary: "高信息密度工具栅格、卡片分层、紧凑交互控件与高效扫描路径",
    visualGuidelines:
      "Crisp SaaS surface hierarchy (#F8FAFC -> #FFFFFF cards, 1px #E2E8F0 borders), compact spacing (12-16px padding, 8-12px gaps), tabular metrics, status pills, structured multi-column cards and clear action hierarchy.",
  },
  {
    id: "expressive-brand",
    refId: "explore-c",
    label: "方案 C",
    title: "品牌张力 · Expressive Visual",
    summary: "强视觉主色与渐变氛围、沉浸卡片层次与鲜明品牌记忆点",
    visualGuidelines:
      "Bold hero treatment or dark/brand-tinted canvas, rich multi-stop gradients or glassmorphic surface layering, rounded pill controls (16-24px card radius), expressive typography contrast and vibrant primary accent.",
  },
];

export const DEFAULT_EXPLORATION_GAP = 96;

/**
 * Build system prompt instructions for 3-direction parallel artboard exploration.
 */
export function buildExplorationSystemDirective(
  prompt: string,
  targetLibraryName?: string,
): string {
  const directionLines = EXPLORATION_DIRECTIONS.map(
    (dir) =>
      `- ${dir.label} (refId: "${dir.refId}", role: "primary"): **${dir.title}** — ${dir.summary}. Style: ${dir.visualGuidelines}`,
  );

  return [
    "## Multi-Direction Exploration Mode (3 Parallel Artboards)",
    `The designer requested 3 distinct visual & layout directions for: "${prompt.slice(0, 240)}"`,
    "You MUST output exactly 3 top-level artboards in `artboards[]` (side-by-side comparison, NO overlay/exception sub-screens unless strictly requested):",
    ...directionLines,
    'Every exploration artboard MUST set `role: "primary"` and its exact `refId` ("explore-a", "explore-b", "explore-c"), with clear artboard names prefixed by "方案 A · ", "方案 B · ", "方案 C · ".',
    "Ensure genuine differentiation across all 3 directions: vary surface palette, typography hierarchy, spacing density, corner radius, and card/section composition while fulfilling the same functional requirements.",
    targetLibraryName
      ? `Target component library "${targetLibraryName}" is active: reuse its protected components in all 3 directions while expressing distinct layout rhythm, surface contrast, and hierarchy.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Lay out candidate exploration artboards horizontally with consistent spacing,
 * starting to the right of any existing unrelated root artboards.
 */
export function layoutExplorationArtboards(
  doc: DesignDocument,
  boards: DesignNode[],
  gap = DEFAULT_EXPLORATION_GAP,
): DesignNode[] {
  if (boards.length === 0) return [];
  const boardIds = new Set(boards.map((b) => b.id));
  const unrelatedRoots = doc.nodes.filter(
    (n) => n.parentId === null && !boardIds.has(n.id),
  );

  let cursorX = 80;
  let anchorY = 80;
  if (unrelatedRoots.length > 0) {
    cursorX =
      Math.round(
        Math.max(...unrelatedRoots.map((r) => r.style.x + r.style.width)),
      ) + gap;
    anchorY = Math.round(Math.min(...unrelatedRoots.map((r) => r.style.y)));
  }

  return boards.map((board) => {
    const positioned: DesignNode = {
      ...board,
      style: {
        ...board.style,
        x: cursorX,
        y: anchorY,
      },
    };
    cursorX += Math.round(board.style.width) + gap;
    return positioned;
  });
}

/**
 * Build an atomic Operation list to either adopt one exploration artboard
 * (removing all unselected candidates) or keep all candidates arranged side-by-side.
 */
export function buildExplorationAdoptionOperations(
  doc: DesignDocument,
  candidateRootIds: string[],
  chosenRootId: string | "all",
  gap = DEFAULT_EXPLORATION_GAP,
): Operation[] {
  const existingCandidates = candidateRootIds
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is DesignNode => Boolean(n));

  if (existingCandidates.length === 0) return [];

  if (chosenRootId === "all") {
    const anchorX = Math.round(existingCandidates[0].style.x);
    const anchorY = Math.round(existingCandidates[0].style.y);
    let cursorX = anchorX;
    const ops: Operation[] = [];
    for (const board of existingCandidates) {
      if (!isLocked(doc, board.id) && !instanceAncestor(doc, board.id)) {
        ops.push({
          type: "update",
          id: board.id,
          patch: {},
          style: { x: cursorX, y: anchorY },
        });
      }
      cursorX += Math.round(board.style.width) + gap;
    }
    return ops;
  }

  const chosen = existingCandidates.find((b) => b.id === chosenRootId);
  if (!chosen) return [];

  const anchorX = Math.round(existingCandidates[0].style.x);
  const anchorY = Math.round(existingCandidates[0].style.y);
  const ops: Operation[] = [];

  for (const board of existingCandidates) {
    if (board.id === chosenRootId) continue;
    if (!isLocked(doc, board.id) && !instanceAncestor(doc, board.id)) {
      ops.push({ type: "remove", id: board.id });
    }
  }

  if (
    chosen.id !== existingCandidates[0].id &&
    !isLocked(doc, chosen.id) &&
    !instanceAncestor(doc, chosen.id)
  ) {
    ops.push({
      type: "update",
      id: chosen.id,
      patch: {},
      style: { x: anchorX, y: anchorY },
    });
  }

  return ops;
}
