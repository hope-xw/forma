import path from "node:path";
import type { GetManualChunk } from "rollup";

type Graph = Parameters<GetManualChunk>[1];

// Rollup can place a helper used both before and after import() inside the
// caller. The lazy module then imports the caller back. Walk the entry points
// breadth first so shared code belongs to the earliest group that needs it.
// Keep unrelated lazy features separate and leave leaf-only sharing to Rollup.
function sharedDependencies(graph: Graph) {
  const roots = new Map<string, number>();
  for (const id of graph.getModuleIds()) {
    if (graph.getModuleInfo(id)?.isEntry) roots.set(id, 0);
  }
  const consumers = new Map<string, string[]>();
  const parents = new Set<string>();
  for (const [entry, depth] of roots) {
    const reachable = new Set([entry]);
    for (const id of reachable) {
      const info = graph.getModuleInfo(id);
      if (!info || info.isExternal) continue;
      const current = consumers.get(id);
      if (current) current.push(entry);
      else consumers.set(id, [entry]);
      for (const dependency of info.importedIds) reachable.add(dependency);
      for (const target of info.dynamicallyImportedIds) {
        parents.add(entry);
        if (!roots.has(target)) roots.set(target, depth + 1);
      }
    }
  }
  const assigned = new Map<string, string>();
  for (const [id, owners] of consumers) {
    if (owners.length < 2) continue;
    const depth = roots.get(owners[0]);
    const earliest = owners.filter((entry) => roots.get(entry) === depth);
    if (!earliest.some((entry) => parents.has(entry))) continue;
    const group = earliest
      .map((entry) => path.parse(entry).name.replace(/[^a-zA-Z0-9-]/g, ""))
      .sort();
    assigned.set(id, "shared-" + group.join("-"));
  }
  return assigned;
}

export function productionChunks(worker = false) {
  // Main, worker and subsequent watch builds have different import graphs.
  const graphs = new WeakMap<Graph, Map<string, string>>();
  const manualChunks: GetManualChunk = (id, graph) => {
    if (id.startsWith("\0commonjs")) return "commonjs";
    if (!worker && id.includes("/node_modules/")) {
      const group =
        /\/node_modules\/(react|react-dom|scheduler|lucide-react|zod|paper|fflate)\//.exec(
          id,
        )?.[1];
      if (group === "react-dom" || group === "scheduler") return "vendor-react";
      if (group === "lucide-react") return "vendor-lucide";
      if (group) return "vendor-" + group;
    }
    let assigned = graphs.get(graph);
    if (!assigned) {
      assigned = sharedDependencies(graph);
      graphs.set(graph, assigned);
    }
    return assigned.get(id);
  };
  return { onlyExplicitManualChunks: true, manualChunks };
}
