import { parseDocument, type DesignDocument } from "../domain/document";

import { createStarter } from "../domain/seed";
import {
  readNativeDocument,
  nativeDocumentBlob,
  encodeFormaPackage,
  formaFilename,
  formaPackageBlob,
} from "./native-document";
import { assignFileToProject } from "./project-memory-store";
import { createLocalFileWithKey, deleteLocalFile, download } from "./storage";
import type { ColorProfile } from "../domain/color-profile";
const preferenceKey = "forma.preferred-color-profile";
export function setPreferredProfile(profile: ColorProfile) {
  localStorage.setItem(preferenceKey, profile);
}
export function preferredProfile(): ColorProfile {
  try {
    return localStorage.getItem(preferenceKey) === "display-p3"
      ? "display-p3"
      : "srgb";
  } catch {
    return "srgb";
  }
}

export { findInstalledLibrary as ownLibrary } from "../domain/library-lookup";

export async function createBrowserFile(
  doc: DesignDocument,
  projectId?: string | null,
) {
  const { key, url } = await createLocalFileWithKey(doc);
  if (projectId) {
    try {
      await assignFileToProject(key, projectId, {
        migrateDraftEpisodes: false,
        requireDurable: true,
      });
    } catch (error) {
      try {
        await deleteLocalFile(key);
      } catch (cleanupError) {
        throw new Error(
          `归入项目失败（${error instanceof Error ? error.message : String(error)}），也未能确认已移除新文件「${doc.name}」：${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`,
        );
      }
      throw error;
    }
  }
  return url;
}

import {
  editorFileUrl,
  type OpenFileTab,
  type QuickStartPreset,
} from "../application/ports/files";

export {
  editorFileUrl,
  homeUrl,
  type QuickStartPreset,
} from "../application/ports/files";
export async function createDocumentTab(
  open: OpenFileTab,
  doc: DesignDocument,
  projectId?: string | null,
  preset?: QuickStartPreset,
) {
  const url = await createBrowserFile(doc, projectId);
  const fileKey = new URLSearchParams(url).get("file");
  if (!fileKey) throw new Error("缺少本机文件标识");
  open({ fileKey, title: doc.name, ...(preset && { preset }) });
}

export function createDesignTab(
  open: OpenFileTab,
  preset: QuickStartPreset,
  projectId?: string | null,
) {
  const doc = createStarter();
  doc.name = "无标题设计";
  doc.colorProfile = preferredProfile();
  doc.nodes = [];
  doc.revision = 0;
  return createDocumentTab(open, doc, projectId, preset);
}

export async function newDesignFile(options?: {
  projectId?: string | null;
  preset?: QuickStartPreset;
  name?: string;
}): Promise<void> {
  const doc = createStarter();
  doc.colorProfile = preferredProfile();
  doc.name = options?.name ?? "无标题设计";
  doc.nodes = [];
  doc.revision = 0;
  const url = await createBrowserFile(doc, options?.projectId);
  location.assign(editorFileUrl(url, options?.preset));
}

export async function newBlankFile(projectId?: string | null) {
  await newDesignFile({ projectId, preset: "blank" });
}

export function downloadFormaFile(doc: DesignDocument, appVersion?: string) {
  const filename = formaFilename(doc.name);
  download(filename, formaPackageBlob(doc, { appVersion }));
  return filename;
}

export async function saveFormaDocument(
  doc: DesignDocument,
  options?: { fileKey?: string; saveAs?: boolean; appVersion?: string },
): Promise<
  | { saved: true; fileName: string; filePath?: string }
  | { saved: false; canceled: true }
> {
  const suggestedName = formaFilename(doc.name);
  const desktop =
    typeof window !== "undefined" ? window.formaDesktop : undefined;
  if (desktop?.saveNativeFile) {
    const bytes = encodeFormaPackage(doc, { appVersion: options?.appVersion });
    return desktop.saveNativeFile({
      bytes,
      suggestedName,
      fileKey: options?.fileKey,
      saveAs: options?.saveAs,
    });
  }
  download(
    suggestedName,
    formaPackageBlob(doc, { appVersion: options?.appVersion }),
  );
  return { saved: true, fileName: suggestedName };
}

export async function readExample(
  example: "aura-showcase" | "mobile-studio" | "forma-mobile",
): Promise<DesignDocument> {
  const native = example === "forma-mobile";
  const filename = native ? "Forma-Mobile.forma" : example + ".forma.json";
  const response = await fetch(
    (import.meta.env?.BASE_URL ?? "/") + "examples/" + filename,
  );
  if (!response.ok) throw Error("未能加载设计样例");
  return native
    ? readNativeDocument(await response.blob())
    : parseDocument(await response.json());
}

export function exportRecoveryBackup(document: DesignDocument) {
  const slug = document.name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-|-$/g, "");
  const backupBase = slug || "forma-recovery";
  try {
    download(
      formaFilename(backupBase),
      formaPackageBlob(document, { includePreview: false }),
    );
  } catch {
    download(`${backupBase}.forma.json`, nativeDocumentBlob(document));
  }
}
