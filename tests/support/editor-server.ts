import { renderToStaticMarkup as render } from "react-dom/server";
import { editorRoot } from "./editor-root";

export function renderToStaticMarkup(
  children: Parameters<typeof render>[0],
  options?: Parameters<typeof render>[1],
) {
  return render(editorRoot(children), options);
}
