import { projectSources, sourcePath } from "../src/compiler/runtime-sources.ts";
import { readFileSync } from "node:fs";

export function readReactSources() {
  return projectSources((name) =>
    readFileSync(new URL("../" + sourcePath(name), import.meta.url), "utf8"),
  );
}

// The desktop service has no source checkout. Its build embeds the exact same files.
declare const __FORMA_REACT_SOURCES__: ReturnType<typeof readReactSources>;
let cached: ReturnType<typeof readReactSources> | undefined;
export function reactSources() {
  return (cached ??=
    typeof __FORMA_REACT_SOURCES__ === "undefined"
      ? readReactSources()
      : __FORMA_REACT_SOURCES__);
}
