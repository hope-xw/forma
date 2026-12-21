import { useLayoutEffect, useRef } from "react";
import type { Operation } from "../domain/transaction-schema";
import type { DesignDocument } from "../domain/document";
import { previewGeometry } from "../application/geometry-preview";
import type { EditorController } from "./useEditor";

export function usePropertyGesture(editor: EditorController, scope: string) {
  const ownedPreviewRef = useRef<{ key: string; doc: DesignDocument } | null>(
    null,
  );
  const { setLocalPreview, committed, historyRef, apply } = editor;
  function cancel(key: string) {
    const owned = ownedPreviewRef.current;
    if (owned?.key !== key) return;
    setLocalPreview(owned.doc, null);
    ownedPreviewRef.current = null;
  }
  useLayoutEffect(
    () => () => {
      const owned = ownedPreviewRef.current;
      if (owned) setLocalPreview(owned.doc, null);
      ownedPreviewRef.current = null;
    },
    [scope, setLocalPreview],
  );
  function change(key: string, ops: Operation[], preview = false) {
    if (historyRef.current.present !== committed) return;
    const owned = ownedPreviewRef.current;
    if (
      (owned && owned.key !== key) ||
      editor.isExternalPreviewRef.current ||
      editor.previewRef.current !== (owned?.doc ?? null)
    )
      return;
    if (preview && ops.length) {
      const next = previewGeometry(committed, ops);
      if (setLocalPreview(owned?.doc ?? null, next))
        ownedPreviewRef.current = { key, doc: next };
    } else {
      cancel(key);
      if (!preview && ops.length) apply(ops, committed.revision);
    }
  }
  useLayoutEffect(() => {
    if (editor.hasExternalPreview) ownedPreviewRef.current = null;
  }, [editor.hasExternalPreview]);
  const owns = (key: string) =>
    ownedPreviewRef.current?.key === key &&
    ownedPreviewRef.current.doc === editor.previewRef.current &&
    !editor.isExternalPreviewRef.current;
  return { cancel, change, owns };
}
