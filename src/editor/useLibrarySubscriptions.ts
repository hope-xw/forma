import { useLibraryChecks } from "./useLibraryChecks";
import { useEditorPort } from "./useEditorPort";
import { useEffect, useState } from "react";
import type { ComponentLibrary } from "../domain/library-schema";
import type { Subscription } from "../application/ports/libraries";
import { useModalDialog } from "./useModalDialog";
import type { EditorController } from "./useEditor";

export type LibrarySubscriptionsProps = {
  editor: EditorController;
  review: (lib: ComponentLibrary) => void;
};
export function useLibrarySubscriptions({
  editor: e,
  review,
}: LibrarySubscriptionsProps) {
  const { fetchLibrary } = useEditorPort("libraries");
  const { loadFonts } = useEditorPort("assets");

  const doc = e.doc.id;
  const {
    links,
    results: status,
    check,
    signal: currentSignal,
    remember,
    forget,
  } = useLibraryChecks(doc);
  const [message, setMessage] = useState(""),
    [address, setAddress] = useState(""),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false);
  const modal = useModalDialog(open, () => setOpen(false));
  const current = e.historyRef;
  useEffect(() => {
    setMessage("");
    setAddress("");
    setBusy(false);
    setOpen(false);
  }, [doc]);
  async function subscribeLibrary() {
    const signal = currentSignal();
    if (!signal || signal.aborted) return;
    setBusy(true);
    setMessage("");
    try {
      const url = new URL(address.trim()).href;
      const lib = await fetchLibrary(url, signal);
      if (signal.aborted) return;
      await loadFonts(lib.fonts);
      if (signal.aborted || current.current.present.id !== doc) return;
      const old = current.current.present.libraries?.[lib.id];
      if (!old) e.apply([{ type: "putLibrary", library: lib }]);
      remember(lib, url);
      setAddress("");
    } catch (err) {
      if (!signal.aborted)
        setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  const pending = links.filter(
    (l) =>
      (status[l.id]?.library?.revision ?? -1) >
      (e.doc.libraries?.[l.id]?.revision ?? -1),
  );
  const installSubscription = async (lib: ComponentLibrary) => {
    const signal = currentSignal();
    if (!signal || signal.aborted) return;
    try {
      await loadFonts(lib.fonts);
      if (signal.aborted || current.current.present.id !== doc) return;
      setOpen(false);
      review(lib);
    } catch (err) {
      if (!signal.aborted)
        setMessage(err instanceof Error ? err.message : String(err));
    }
  };
  const unsubscribe = (link: Subscription) => {
    try {
      forget(link);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };
  return {
    e,
    links,
    status,
    message,
    address,
    setAddress,
    busy,
    open,
    setOpen,
    modal,
    check,
    subscribeLibrary,
    pending,
    installSubscription,
    unsubscribe,
  };
}
