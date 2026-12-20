import { createContext, useContext } from "react";
import type { EditorPorts } from "../application/ports/editor";

// Keep the renderer importable in isolation. Never silently install browser
// services when a host forgets a provider or a test supplies a different one.
export const EditorPortsContext = createContext<EditorPorts | null>(null);
export function useEditorPort<K extends keyof EditorPorts>(
  key: K,
): EditorPorts[K] {
  const ports = useContext(EditorPortsContext);
  if (!ports) throw new Error("Missing editor host for " + key);
  return ports[key];
}
