import { once } from "node:events";
import { Worker } from "node:worker_threads";
export async function isolatedAgentHost(frontend) {
  const worker = new Worker(new URL("./qa-agent-thread.mjs", import.meta.url), {
    workerData: frontend,
  });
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
