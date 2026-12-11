import type { ImageAsset } from "../../domain/images";

export type QaIssueSeverity = "p0" | "p1";

export type QaIssueCode =
  | "empty_artboard"
  | "underfilled_artboard"
  | "orphan_wrap_risk"
  | "text_overflow_clip"
  | "sibling_overlap"
  | "card_bottom_clip"
  | "duplicate_asset"
  | "unresolved_placeholder"
  | "low_contrast"
  | "broken_prototype_link"
  | "low_token_binding";

export interface QaIssue {
  severity: QaIssueSeverity;
  code: QaIssueCode;
  nodeId: string;
  nodeName: string;
  message: string;
  suggestedFix: string;
}

export interface DeterministicQaReport {
  artboardId: string;
  artboardName: string;
  pass: boolean;
  p0Count: number;
  p1Count: number;
  issues: QaIssue[];
  metrics: {
    totalNodes: number;
    textNodes: number;
    imageNodes: number;
    uniqueAssets: number;
    coverageRatio: number;
    tokenBoundRatio: number;
  };
  summary: string;
}

export type CriticRepairAction =
  "replace_section" | "regenerate_asset" | "mutate_node" | "rebuild_artboard";

export interface VisualCriticDefect {
  severity: QaIssueSeverity;
  category:
    | "visual_copy_alignment"
    | "typography_wrap"
    | "hierarchy_whitespace"
    | "domain_authenticity"
    | "flow_completeness";
  sectionName: string;
  nodeId?: string;
  description: string;
  action: CriticRepairAction;
  fixInstruction: string;
}

export interface VisualCriticScores {
  visualCopyAlignment: number;
  typographyCleanliness: number;
  hierarchyWhitespace: number;
  domainAuthenticity: number;
  flowCompleteness: number;
}

interface VisualCriticResult {
  artboardId: string;
  artboardName: string;
  round: number;
  overallScore: number;
  scores: VisualCriticScores;
  summary: string;
  defects: VisualCriticDefect[];
  modelUsed?: string;
}
export type VisualCriticReport = VisualCriticResult &
  (
    | { status: "passed"; pass: true; skippedReason?: never }
    | { status: "failed"; pass: false; skippedReason?: never }
    | { status: "skipped"; pass: false; skippedReason: string }
  );

export type IconStyleKind = "outline" | "duotone" | "color-badge";

export interface IconResolveRequest {
  query: string;
  style?: IconStyleKind;
  pack?: string;
  color?: string;
  accentColor?: string;
  size?: number;
  count?: number;
}

export interface ResolvedIconItem {
  id: string;
  name: string;
  source: "iconify" | "recraft-svg" | "color-template" | "lucide-local";
  svg: string;
}

export interface IconResolveResult {
  items: ResolvedIconItem[];
  source: ResolvedIconItem["source"];
  warning?: string;
}

export type VisualAssetSlotRole =
  "hero_banner" | "product_photo" | "illustration" | "avatar" | "photo";

export interface VisualAssetResolveRequest {
  slotRole: VisualAssetSlotRole;
  subject: string;
  stylePrompt?: string;
  aspectRatio?: "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | "3:2";
  preferAigc?: boolean;
  excludeAssetIds?: string[];
}

export interface VisualAssetResolveResult {
  kind: "bitmap" | "svg" | "placeholder";
  source:
    "aigc-bitmap" | "recraft-svg" | "color-template" | "stock" | "placeholder";
  assetId?: string;
  asset?: ImageAsset;
  svg?: string;
  url?: string;
  relevanceScore?: number;
  placeholder?: boolean;
  note?: string;
}

export interface WebSearchItem {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
}

export interface WebSearchResponse {
  query: string;
  provider: string;
  results: WebSearchItem[];
  note?: string;
}

export interface FetchReferenceResponse {
  url: string;
  title: string;
  excerpt: string;
  colors?: string[];
  truncated?: boolean;
}

export type IconResolverFn = (
  request: IconResolveRequest,
  signal: AbortSignal,
) => Promise<IconResolveResult>;

export type VisualAssetResolverFn = (
  request: VisualAssetResolveRequest,
  signal: AbortSignal,
) => Promise<VisualAssetResolveResult>;

export type WebSearchFn = (
  query: string,
  options: { maxResults?: number; signal: AbortSignal },
) => Promise<WebSearchResponse>;

export type FetchReferenceFn = (
  url: string,
  signal: AbortSignal,
) => Promise<FetchReferenceResponse>;
