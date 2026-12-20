import type { DeliveryPort } from "../application/ports/delivery";
import { exportNodeAsRaster, exportNodeToSvg } from "./static-export";
import { exportTargetZip } from "./batch-export";
import { loadProtectedFlow, saveProtectedFlow } from "./protected-flow-store";
import { prepareTurnDelivery } from "./delivery-files";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement("a");
  a.href = url;
  a.download = filename;
  try {
    a.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const delivery: DeliveryPort = {
  loadProtectedFlow,
  saveProtectedFlow,
  prepareTurnDelivery,
  async downloadAsset(doc, nodeId, { format, scale }, filename) {
    const blob =
      format === "svg"
        ? new Blob([exportNodeToSvg(doc, nodeId, scale)], {
            type: "image/svg+xml;charset=utf-8",
          })
        : await exportNodeAsRaster(doc, nodeId, { format, scale });
    triggerDownload(blob, filename);
  },
  async downloadAssets(doc, targets, filename) {
    const bytes = await exportTargetZip(doc, targets);
    triggerDownload(
      new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
      filename,
    );
  },
  onProtectedFlowChanged(listener) {
    const reload = (event: StorageEvent) => {
      if (
        event.storageArea === localStorage &&
        (!event.key || event.key.startsWith("forma.protected-flow."))
      )
        listener();
    };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  },
  async parseFlowReceipt(raw, expected) {
    const { parseFlowReceipt } = await import("./flow-check");
    return parseFlowReceipt(raw, expected);
  },
  async reviewProjectWriteback(doc, file) {
    const { maxProjectZipBytes } = await import("./project-revision");
    if (file.size > maxProjectZipBytes) throw Error("源码 ZIP 超过 512 MiB");
    const { reviewProjectWriteback } = await import("./project-writeback");
    return reviewProjectWriteback(
      doc,
      new Uint8Array(await file.arrayBuffer()),
    );
  },
  async applyReactProjectUpdate(...args) {
    return (await import("./export-project")).applyReactProjectUpdate(...args);
  },
  async previewReactProjectUpdate(...args) {
    return (await import("./export-project")).previewReactProjectUpdate(
      ...args,
    );
  },
  async downloadReactProject(...args) {
    return (await import("./export-project")).downloadReactProject(...args);
  },
};
