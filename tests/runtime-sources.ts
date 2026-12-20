import { readFileSync } from "node:fs";
import { readReactSources } from "../server/react-sources";

export const readRuntime = (filename: string) =>
  readFileSync(new URL("../src/runtime/" + filename, import.meta.url), "utf8");

export const runtimeSources = readReactSources().runtime;
