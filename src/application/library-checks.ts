import type { LibraryPort, Subscription } from "./ports/libraries";
import type { ComponentLibrary } from "../domain/library-schema";

export type LibraryCheck = { message: string; library?: ComponentLibrary };

// Each mounted document owns its checks. A late response must never replace a
// newer subscription, even if an adapter completes after cancellation.
export function createLibraryChecks(
  fetchLibrary: LibraryPort["fetchLibrary"],
  publish: (id: string, status: LibraryCheck) => void,
) {
  const pending = new Map<string, AbortController>();
  const lifetime = new AbortController();
  function cancel(id: string) {
    const check = pending.get(id);
    pending.delete(id);
    check?.abort();
  }
  async function check(link: Subscription) {
    if (lifetime.signal.aborted) return;
    cancel(link.id);
    const job = new AbortController();
    pending.set(link.id, job);
    publish(link.id, { message: "检查中…" });
    try {
      const library = await fetchLibrary(link.url, job.signal);
      if (library.id !== link.id) throw Error("此地址已改为另一组件库");
      if (!job.signal.aborted) publish(link.id, { message: "", library });
    } catch (error) {
      if (!job.signal.aborted)
        publish(link.id, {
          message:
            "检查失败 · " +
            (error instanceof Error ? error.message : String(error)),
        });
    } finally {
      if (pending.get(link.id) === job) pending.delete(link.id);
    }
  }
  function dispose() {
    lifetime.abort();
    for (const id of pending.keys()) cancel(id);
  }
  return { signal: lifetime.signal, check, cancel, dispose };
}
