import type {
  IconResolver,
  HtmlDesignDraft,
  HtmlToFormaResult,
} from "../../contracts/design-input";
import type { DesignDocument } from "../../domain/document";
import type {
  CompileHtmlSectionBridgePayload,
  CompileHtmlSectionBridgeResult,
} from "../../contracts/agent-session";
type SandboxOptions = {
  baseDocument: DesignDocument;
  iconResolver?: IconResolver;
  selectionParentId?: string | null;
  viewportCenter?: {
    x: number;
    y: number;
  };
  activeLibraryId?: string;
  snapLibraryTokens?: boolean;
  artboardRefMap?: Record<string, string>;
};
export interface SandboxPort {
  compileHtmlDraftInBrowser(
    draft: HtmlDesignDraft,
    options: SandboxOptions,
  ): Promise<HtmlToFormaResult>;
  createSectionPreviewRenderer(
    frame: HTMLIFrameElement,
  ): (
    html: string,
    css: string | undefined,
    width: number,
    base: DesignDocument,
  ) => number;
  compileHtmlSectionInBrowser(
    payload: CompileHtmlSectionBridgePayload,
    options: Pick<SandboxOptions, "baseDocument" | "iconResolver">,
  ): Promise<CompileHtmlSectionBridgeResult>;
  captureFormaArtboardPng(
    doc: DesignDocument,
    rootId: string,
    scale?: number,
  ): Promise<string>;
}
