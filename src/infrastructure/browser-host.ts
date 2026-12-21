import { checkDesignFileSize } from "../application/design-files";
import type { DesktopPort } from "../application/ports/desktop";
import type { HostPort } from "../application/ports/host";
import { clipboardRequest } from "./clipboard";
export function isDesktopRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as Window & { formaDesktop?: unknown }).formaDesktop)
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = window.document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      window.document.body.appendChild(ta);
      ta.select();
      try {
        return window.document.execCommand("copy");
      } finally {
        ta.remove();
      }
    } catch {
      return false;
    }
  }
}

function eyedropper() {
  if (typeof window === "undefined") return;
  return (
    window as Window & {
      EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
    }
  ).EyeDropper;
}
const imageConfigRequest = "forma:open-image-config";
export async function readPendingDesktopFile(
  bridge: Pick<FormaDesktopBridge, "readPendingChunk">,
  pending: { name: string; size: number },
) {
  if (!Number.isSafeInteger(pending.size) || pending.size < 0)
    throw Error("文件长度不符");
  checkDesignFileSize(pending.size, false);
  const parts: Blob[] = [];
  let received = 0;
  while (received < pending.size) {
    const chunk = await bridge.readPendingChunk();
    if (!chunk.length || received + chunk.length > pending.size)
      throw Error("文件长度不符");
    parts.push(new Blob([chunk]));
    received += chunk.length;
  }
  return new File(parts, pending.name);
}

function desktop(): DesktopPort | undefined {
  const bridge =
    typeof window === "undefined" ? undefined : window.formaDesktop;
  if (!bridge) return;
  const {
    version,
    platform,
    hasConfiguredAgent,
    bindPendingFile,
    getBoundFile,
    closeCurrentWindow,
    onOpenFileInTab,
    onMenuAction,
    publishMenu,
    onMenuRequest,
  } = bridge;
  return {
    version,
    platform,
    hasConfiguredAgent,
    bindPendingFile,
    getBoundFile,
    closeCurrentWindow,
    onOpenFileInTab,
    onMenuAction,
    publishMenu,
    onMenuRequest,
    async nextFile() {
      const pending = await bridge.consumePendingFile();
      return (
        pending && {
          name: pending.name,
          nativePath: pending.nativePath,
          read: () => readPendingDesktopFile(bridge, pending),
        }
      );
    },
  };
}
export const browserHost: HostPort = {
  desktop,
  isDesktopRuntime,
  usesAppleShortcuts: () =>
    typeof window !== "undefined" &&
    (window.formaDesktop
      ? window.formaDesktop.platform === "darwin"
      : /Mac|iPhone|iPad|iPod/.test(window.navigator?.platform ?? "")),
  canSampleColor: () => !!eyedropper(),
  async sampleScreenColor() {
    const Picker = eyedropper();
    if (!Picker) return;
    return (await new Picker().open()).sRGBHex;
  },
  hasDatabase: () => typeof indexedDB !== "undefined",
  currentUrl: () => new URL(location.href),
  navigate(url, replace = false) {
    if (replace) location.replace(url);
    else location.assign(url);
  },
  setRoute(url, tabId, replace) {
    const state = tabId === null ? null : { tabId };
    if (replace) history.replaceState(state, "", url);
    else history.pushState(state, "", url);
  },
  openWindow(query) {
    if (window.formaDesktop?.openInNewWindow) {
      void window.formaDesktop.openInNewWindow(query === "./" ? "" : query);
    } else window.open(query, "_blank", "noopener,noreferrer");
  },
  copyText,
  async writeClipboard(text) {
    await clipboardRequest(navigator.clipboard.writeText(text));
  },
  async readClipboard() {
    return clipboardRequest(navigator.clipboard.readText());
  },
  executeEdit(action) {
    document.execCommand(action);
  },
  readImageUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(Error("图片读取失败，请重新选择文件。"));
      };
      reader.onerror = () => reject(Error("图片读取失败，请检查文件权限。"));
      reader.readAsDataURL(file);
    });
  },
  readText: (file) => file.text(),
  readBytes: async (file) => new Uint8Array(await file.arrayBuffer()),
  // Keep the public host event for integrations outside React.
  openImageConfigModal() {
    window.dispatchEvent(new CustomEvent(imageConfigRequest));
  },
  onOpenImageConfig(action) {
    window.addEventListener(imageConfigRequest, action);
    return () => window.removeEventListener(imageConfigRequest, action);
  },
};
