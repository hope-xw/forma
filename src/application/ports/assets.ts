import type {
  DesignDocument,
  DesignNode,
  ImportReport,
} from "../../domain/document";
import type { FontAsset } from "../../domain/fonts";
import type { ImageAsset } from "../../domain/images";
import type { Operation } from "../../domain/commands";
import type { ComponentLibrary } from "../../domain/library-schema";
import type { ImportSummary } from "../import-summary";
export type ExtractionResult =
  | { stage: string }
  | { error: string }
  | {
      library: ComponentLibrary;
      format: "Figma" | "Sketch";
      componentCount: number;
      variantCount: number;
      issueCount: number;
    };

export type DesignImportResult =
  | { stage: string }
  | { error: string }
  | { key: string; url: string }
  | { report: ImportReport; summary: ImportSummary };
export interface ImportJob {
  cancel(): void;
}
export interface DesignImportJob extends ImportJob {
  save(): void;
}
export interface FontFaceChoice {
  family: string;
  weight: number;
  italic: boolean;
  faceIndex: number;
}
export interface SvgPreview {
  readonly url: string;
  release(): void;
}
export interface AssetPort {
  ensurePngDataUrl(image: string): Promise<string>;
  createSvgPreview(svg: string): SvgPreview;
  paintArrival(elements: Element[], signal?: AbortSignal): void;
  readCanvasAsset(
    file: File,
  ): Promise<{ node: DesignNode; resources: Operation[] }>;
  importSvg(source: string, name: string): DesignNode;
  outlineTextNode(
    doc: DesignDocument,
    nodeId: string,
  ): Promise<{ operations: Operation[]; nodeId: string }>;
  loadFonts(fonts?: Record<string, FontAsset>, owner?: string): Promise<void>;
  retainDocumentFonts(
    owner: string,
    fonts?: Record<string, FontAsset>,
  ): Promise<void>;
  releaseDocumentFonts(owner: string): void;
  readFont(
    file: File,
    options?: {
      faceIndex?: number;
      chooseFace?: (faces: FontFaceChoice[]) => Promise<number>;
      weight?: number;
      italic?: boolean;
    },
    pending?: { owner: string; signal: AbortSignal },
  ): Promise<{ id: string; asset: FontAsset }>;
  readImage(file: File): Promise<{ id: string; image: ImageAsset }>;
  isExternalDesign(file: File): Promise<boolean>;
  importDesign(
    file: File,
    result: (data: DesignImportResult) => void,
    failed: () => void,
  ): DesignImportJob;
  extractLibrary(
    file: File,
    result: (data: ExtractionResult) => void,
    failed: (reason: string) => void,
  ): ImportJob;
}
