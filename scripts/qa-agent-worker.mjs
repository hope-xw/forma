import { once } from "node:events";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";

// The mock provider runs on the browser runner's event loop. Keep the editor
// service on its own loop, just like the real dev server, so aborts can drain
// while the provider is waiting for the rest of a streamed response.
if (!isMainThread) {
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
}

export async function isolatedAgentHost(frontend) {
  const worker = new Worker(new URL(import.meta.url), { workerData: frontend });
  const done = new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error("QA host stopped: " + code)),
    );
  });
  const url = await Promise.race([
    once(worker, "message").then(([value]) => value),
    done.then(() => {
      throw Error("QA host closed before startup");
    }),
  ]);
  return {
    url,
    close: () => {
      worker.postMessage("close");
      return done;
    },
  };
}
