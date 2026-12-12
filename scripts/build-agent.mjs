import { build } from "esbuild";
import { readReactSources } from "../server/react-sources.ts";

await build({
  entryPoints: ["server/agent-service.ts"],
  platform: "node",
  bundle: true,
  format: "esm",
  external: ["jsdom", "jsdom/*", "canvas", "source-map-support"],
  banner: {
    js: "import { createRequire as __formaCreateRequire } from 'node:module'; const require = __formaCreateRequire(import.meta.url);",
  },
  define: { __FORMA_REACT_SOURCES__: JSON.stringify(readReactSources()) },
  outfile: "out-electron/agent-service.mjs",
});
