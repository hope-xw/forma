export interface BoundFile {
  filePath: string;
  fileName: string;
}

export type DesktopFileAction =
  "save" | "saveAs" | "newTab" | "closeTab" | "reopenTab";
export interface DesktopOpenFileInfo {
  name: string;
  nativePath?: string | null;
}

export interface DesktopMenuEntry {
  id: string;
  enabled: boolean;
  checked?: boolean;
  label?: string;
}

export interface DesktopMenuSnapshot {
  session: string;
  version: number;
  activation: number;
  home: boolean;
  blocked: boolean;
  entries: DesktopMenuEntry[];
}

export interface DesktopMenuRequest {
  session: string;
  version: number;
  id: string;
  request: number;
}

export interface DesktopCommands {
  publishMenu?(snapshot: DesktopMenuSnapshot): Promise<void>;
  onMenuRequest?(listener: (request: DesktopMenuRequest) => void): () => void;
  version: string;
  platform: string;
  hasConfiguredAgent(): Promise<boolean>;
  bindPendingFile(fileKey: string): Promise<BoundFile | null>;
  getBoundFile(fileKey?: string): Promise<BoundFile | null>;
  closeCurrentWindow(): Promise<void>;
  onOpenFileInTab(listener: (info: DesktopOpenFileInfo) => void): () => void;
  onMenuAction(
    listener: (
      action:
        | "undo"
        | "redo"
        | "selectAll"
        | "zoom100"
        | "fit"
        | "fitSelection"
        | "rulers",
    ) => void,
    fileActionListener?: (action: DesktopFileAction) => void,
  ): () => void;
}

export interface DesktopPort extends DesktopCommands {
  nextFile(): Promise<(DesktopOpenFileInfo & { read(): Promise<File> }) | null>;
}
