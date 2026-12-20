import { createRoot as mount, type Root } from "react-dom/client";
import { editorRoot } from "./editor-root";
import type { EditorPorts } from "../../src/application/ports/editor";

export function createRoot(
  host: Parameters<typeof mount>[0],
  options?: Parameters<typeof mount>[1],
  overrides?: Partial<EditorPorts>,
): Root {
  const root = mount(host, options);
  return {
    render(children) {
      root.render(editorRoot(children, overrides));
    },
    unmount() {
      root.unmount();
    },
  };
}
