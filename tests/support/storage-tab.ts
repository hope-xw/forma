import { registerHooks } from "node:module";

type StorageModules = {
  storage: typeof import("../../src/infrastructure/storage");
  "library-catalog-store": typeof import("../../src/infrastructure/library-catalog-store");
  "project-memory-store": typeof import("../../src/infrastructure/project-memory-store");
};

// Tabs share IndexedDB, not module instances. Give every local dependency of
// this entry the same fresh module namespace, including queues and connections.
export async function storageTab<T extends keyof StorageModules>(
  entry: T,
): Promise<StorageModules[T]> {
  const root = new URL("../../src/infrastructure/", import.meta.url).href;
  const tab = crypto.randomUUID();
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const result = next(specifier, context);
      if (
        !context.parentURL?.startsWith(root) ||
        !result.url.startsWith(root) ||
        new URL(context.parentURL).searchParams.get("tab") !== tab
      )
        return result;
      const target = new URL(result.url);
      target.searchParams.set("tab", tab);
      return { ...result, url: target.href };
    },
  });
  try {
    return await import(root + entry + ".ts?tab=" + tab);
  } finally {
    hooks.deregister();
  }
}
