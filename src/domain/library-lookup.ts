import type { DesignDocument } from "./document";

export function findInstalledLibrary(
  libraries: DesignDocument["libraries"],
  id?: string | null,
) {
  return id && libraries && Object.hasOwn(libraries, id)
    ? libraries[id]
    : undefined;
}
