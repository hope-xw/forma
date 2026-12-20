import { parseLibrary, type ComponentLibrary } from "../domain/library-schema";
import { loadFonts } from "./font-import";
import { download } from "./storage";
export async function readLibraryFile(file: File) {
  if (file.size > 15_000_000) throw Error("组件库超过 15 MB，请拆分导入");
  const library = parseLibrary(JSON.parse(await file.text()));
  await loadFonts(library.fonts);
  return library;
}

export function downloadLibrary(lib: ComponentLibrary, name = lib.name) {
  const slug = name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-|-$/g, "");
  download(
    `${slug || lib.id}.forma-library.json`,
    JSON.stringify(lib, null, 2),
  );
}
