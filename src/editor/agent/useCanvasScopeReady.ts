import { useLayoutEffect, useMemo } from "react";

// A delayed model reply can arrive after the panel has been hidden, replaced
// or unmounted. Bind the callback to a single file and document lifetime.
export function useCanvasScopeReady(
  fileKey: string | undefined,
  documentId: string,
  active: boolean,
  open: (() => void) | undefined,
) {
  const owner = useMemo(
    () => ({ open: undefined as (() => void) | undefined }),
    [fileKey, documentId],
  );
  useLayoutEffect(() => {
    owner.open = active ? open : undefined;
    return () => {
      owner.open = undefined;
    };
  }, [owner, active, open]);
  return () => owner.open?.();
}
