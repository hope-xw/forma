import type {
  AssetPort,
  DesignImportResult,
  ExtractionResult,
} from "../application/ports/assets";

// The same worker owns its draft until explicit save, cancellation or failure.
// Clear callbacks as well as terminating so a queued reply cannot update a new dialog.
function start<T>(
  worker: Worker,
  file: File,
  receive: (data: T) => void,
  fail: (message: string) => void,
) {
  let active = true;
  function cancel() {
    if (!active) return;
    active = false;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }
  worker.onmessage = ({ data }: MessageEvent<T>) => {
    if (active) receive(data);
  };
  function stopWithError(message: string) {
    if (!active) return;
    cancel();
    fail(message);
  }
  worker.onerror = (event) => stopWithError(event.message);
  worker.onmessageerror = () => stopWithError("读取器返回的内容无法解析。");
  try {
    worker.postMessage(file);
  } catch (error) {
    cancel();
    throw error;
  }
  return {
    cancel,
    save() {
      if (!active) return;
      try {
        worker.postMessage("save");
      } catch (error) {
        stopWithError(error instanceof Error ? error.message : String(error));
      }
    },
  };
}
export const importDesign: AssetPort["importDesign"] = (file, receive, fail) =>
  start<DesignImportResult>(
    new Worker(new URL("./design-import/worker.ts", import.meta.url), {
      type: "module",
    }),
    file,
    receive,
    fail,
  );
export const extractLibrary: AssetPort["extractLibrary"] = (
  file,
  receive,
  fail,
) =>
  start<ExtractionResult>(
    new Worker(
      new URL("./design-import/library-extract-worker.ts", import.meta.url),
      { type: "module" },
    ),
    file,
    receive,
    fail,
  );
