import { createElement, type ReactNode } from "react";
import type { EditorPorts } from "../../src/application/ports/editor";
import { EditorPortsContext } from "../../src/editor/useEditorPort";
import { browserPorts } from "../../src/infrastructure/browser-ports";

// Tests choose the host explicitly. Overrides are scoped to this React root.
export function editorRoot(
  children: ReactNode,
  overrides?: Partial<EditorPorts>,
) {
  const value = overrides ? { ...browserPorts, ...overrides } : browserPorts;
  return createElement(EditorPortsContext.Provider, { value }, children);
}
