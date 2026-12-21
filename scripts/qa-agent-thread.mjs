import { once } from "node:events";
import { parentPort, workerData } from "node:worker_threads";
// The mock provider runs on the browser runner's event loop. Keep the editor
// service on its own loop, just like the real dev server, so aborts can drain
// while the provider is waiting for the rest of a streamed response.

const { tsImport } = await import("tsx/esm/api");
const { startQaAgentHost } = await tsImport(
  "./qa-agent-host.ts",
  import.meta.url,
);
const host = await startQaAgentHost(workerData);
try {
  parentPort.postMessage(host.url);
  await once(parentPort, "message");
} finally {
  await host.close();
  parentPort.close();
}
