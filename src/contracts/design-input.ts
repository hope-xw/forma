import type { DesignDocument, NodeStyle } from "../domain/document";
import type { Point } from "../domain/geometry";
import type { ImageAsset } from "../domain/images";
import type { ComponentLibrary } from "../domain/library-schema";
import type { Transaction } from "../domain/proposal";
export type ArtboardRole = "primary" | "overlay" | "exception" | "detail";
export type HtmlArtboardSpec = {
  refId?: string;
  role?: ArtboardRole;
  parentRef?: string;
  name: string;
  width: number;
  height: number;
  html: string;
  css?: string;
  placement?: Point;
};
export type HtmlDesignDraft = Omit<
  HtmlArtboardSpec,
  "refId" | "role" | "parentRef"
> & {
  images?: Record<string, ImageAsset>;
  artboards?: HtmlArtboardSpec[];
  targetLibraryId?: string;
  snapLibraryTokens?: boolean;
};
export type HtmlToFormaOptions = {
  /** Matrix callers verify shared bindings after merging all boards. */
  deferInteractiveVerification?: boolean;
  /** Known artboard refId -> nodeId mapping for progressive section compilation. */
  artboardRefMap?: Record<string, string>;
  refId?: string;
  role?: ArtboardRole;
  viewportRanges?: Map<Element, NonNullable<NodeStyle["viewportRanges"]>>;
  baseDocument: DesignDocument;
  name?: string;
  width?: number;
  height?: number;
  placement?: Point;
  images?: Record<string, ImageAsset>;
  selectionParentId?: string | null;
  maxNodes?: number;
  activeLibraryId?: string;
  snapLibraryTokens?: boolean;
};
export type HtmlToFormaResult = {
  artboardRefMap?: Record<string, string>;
  primaryRootId?: string;
  transaction: Transaction;
  createdRootIds: string[];
  stats: {
    created: number;
    imagesLocalized: number;
    vectorsConverted: number;
    autoLayoutFrames: number;
    componentsInserted: number;
    tokensBound: number;
  };
  warnings: string[];
};

export type IconResolver = (
  name: string,
  opts?: { color?: string; strokeWidth?: number; size?: number },
) => string | null;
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
