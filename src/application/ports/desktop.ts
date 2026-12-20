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

export interface DesktopCommands {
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
