/// <reference types="vite/client" />

declare const __FORMA_VERSION__: string;
type FormaBoundFile = import("./application/ports/desktop").BoundFile;
type DesktopFileAction =
  import("./application/ports/desktop").DesktopFileAction;
type DesktopOpenFileInfo =
  import("./application/ports/desktop").DesktopOpenFileInfo;

interface SystemFontRequest {
  fontFamily: string;
  fontWeight: number;
  fontStyle: "normal" | "italic";
  text: string;
  maxFaces?: number;
  declaredOnly?: boolean;
  excludeFaces?: string[];
}
interface SystemFontFace {
  family: string;
  faceIndex: number;
  format: "ttf" | "otf" | "ttc" | "otc";
  data: Uint8Array | string;
}
declare module "*/system-fonts.mjs" {
  export function parseFontFamilies(
    css: string,
  ): { css: string; name: string; quoted: boolean }[];
  export function resolveSystemFonts(
    req: SystemFontRequest,
  ): Promise<ResolvedSystemFontFace[]>;
  export function listSystemFontFamilies(): Promise<string[]>;
}
declare module "wawoff2/decompress.js" {
  export default function decompress(bytes: Uint8Array): Promise<Uint8Array>;
}
interface ResolvedSystemFontFace extends SystemFontFace {
  faceId: string;
  familyRank: number;
  declaredMatch: boolean;
  faceIndex: 0;
  format: "ttf" | "otf";
  data: string;
}
type SystemFontFailure = { ok: false; code?: string; error: string };
type DesktopSystemFontResult = ResolvedSystemFontFace[] | SystemFontFailure;

type FormaDesktopBridge =
  import("./application/ports/desktop").DesktopCommands & {
    resolveSystemFonts(
      req: SystemFontRequest,
    ): Promise<DesktopSystemFontResult>;
    agentConfigured: boolean;
    saveNativeFile(options: {
      bytes: Uint8Array;
      suggestedName: string;
      fileKey?: string;
      saveAs?: boolean;
    }): Promise<
      ({ saved: true } & FormaBoundFile) | { saved: false; canceled: true }
    >;
    localLibraryAddress(): Promise<string>;
    openInNewWindow(query: string): Promise<void>;
    readPendingChunk(): Promise<Uint8Array<ArrayBuffer>>;
    consumePendingFile(): Promise<
      (DesktopOpenFileInfo & { size: number }) | null
    >;
  };

interface Window {
  formaDesktop?: FormaDesktopBridge;
  queryLocalFonts?(): Promise<
    {
      family: string;
      fullName: string;
      postscriptName: string;
      style: string;
      blob(): Promise<Blob>;
    }[]
  >;
}
