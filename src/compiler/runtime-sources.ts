// Public ZIP paths double as the manifest used by the web, desktop and MCP exports.
// The geometry kernels are standalone and have no application dependencies.
const previousRuntime = [
  "src/FormaRuntime.tsx",
  "src/LiquidGlass.tsx",
  "src/CornerSurface.tsx",
  "domain/smooth-corners.ts",
  "domain/stroke-geometry.ts",
  "src/glass-artwork.ts",
] as const;
export const runtimeModules = [
  ...previousRuntime,
  "src/runtime-model.ts",
  "src/runtime-controls.ts",
  "src/runtime-host.ts",
  "src/runtime-layout.ts",
  "src/corner-surface.ts",
  "src/glass-lens.ts",
  "src/useLiquidGlass.ts",
] as const;
export const playerModules = [
  "src/PrototypePlayer.tsx",
  "src/usePrototypePlayer.ts",
  "src/prototype-machine.ts",
] as const;
type RuntimeModule = (typeof runtimeModules)[number];
type PlayerModule = (typeof playerModules)[number];
type Sources<Module extends string> = Record<Module, string>;
type EmbeddedRuntime = Sources<RuntimeModule>;

/** 0.35 source maps and single-file custom renderers remain valid inputs. */
export type RuntimeSources =
  string | Sources<(typeof previousRuntime)[number]> | EmbeddedRuntime;
export function runtimeFiles(source: RuntimeSources) {
  if (typeof source === "string") return { "src/FormaRuntime.tsx": source };
  const supplied: Partial<EmbeddedRuntime> = source;
  return Object.fromEntries(
    runtimeModules.flatMap((name) => {
      const body = supplied[name];
      return typeof body === "string" ? [[name, body]] : [];
    }),
  );
}
type ProjectModule = RuntimeModule | PlayerModule;
export function sourcePath(name: ProjectModule) {
  return name.startsWith("domain/")
    ? "src/" + name
    : name.replace(/^src\//, "src/runtime/");
}
export function projectSources(read: (name: ProjectModule) => string) {
  const runtime = {} as EmbeddedRuntime;
  for (const name of runtimeModules) runtime[name] = read(name);
  const player = Object.fromEntries(
    playerModules.map((name) => [name, read(name)]),
  );
  return { runtime, player };
}
