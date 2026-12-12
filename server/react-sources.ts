import { readFileSync } from "node:fs";

export function readReactSources() {
  const source = (name: string) =>
    readFileSync(new URL("../src/runtime/" + name, import.meta.url), "utf8");
  return {
    runtime: source("FormaRuntime.tsx"),
    player: {
      "src/PrototypePlayer.tsx": source("PrototypePlayer.tsx"),
      "src/prototype-machine.ts": source("prototype-machine.ts"),
    },
  };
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
