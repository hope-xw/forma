// This is an import inventory, not evidence for deleting unreachable files.
import { analyzeDependencies } from "./dependency-graph.mjs";
const { report } = analyzeDependencies(process.cwd(), {
  tools: !process.argv.includes("--product"),
  tests: process.argv.includes("--tests"),
});
console.log(JSON.stringify(report, null, 2));
