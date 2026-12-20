import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState } from "react";
import type { ComponentLibrary } from "../domain/library-schema";
import type { Subscription } from "../application/ports/libraries";
import { useModalDialog } from "./useModalDialog";
import type { EditorController } from "./useEditor";

type Status = { message: string; library?: ComponentLibrary };

export type LibrarySubscriptionsProps = {
  editor: EditorController;
  review: (lib: ComponentLibrary) => void;
};
export function useLibrarySubscriptions({
  editor: e,
  review,
}: LibrarySubscriptionsProps) {
  const { subscriptions, fetchLibrary, saveSubscription } =
    useEditorPort("libraries");
  const { loadFonts } = useEditorPort("assets");

  const doc = e.doc.id;
  const [links, setLinks] = useState(() => subscriptions(doc));
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [message, setMessage] = useState(""),
    [address, setAddress] = useState(""),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false);
  const modal = useModalDialog(open, () => setOpen(false));
  const life = useRef(new AbortController());
  const current = e.historyRef;
  async function check(link: Subscription, signal: AbortSignal) {
    try {
      setStatus((s) => ({ ...s, [link.id]: { message: "检查中…" } }));
      const library = await fetchLibrary(link.url, signal);
      if (library.id !== link.id) throw Error("此地址已改为另一组件库");
      if (!signal.aborted)
        setStatus((s) => ({ ...s, [link.id]: { message: "", library } }));
    } catch (err) {
      if (!signal.aborted)
        setStatus((s) => ({
          ...s,
          [link.id]: {
            message:
              "检查失败 · " +
              (err instanceof Error ? err.message : String(err)),
          },
        }));
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    life.current = controller;
    const saved = subscriptions(doc);
    setLinks(saved);
    setStatus({});
    setMessage("");
    setBusy(false);
    setOpen(false);
    for (const link of saved) void check(link, controller.signal);
    return () => controller.abort();
  }, [doc]);
  async function subscribeLibrary() {
    setBusy(true);
    setMessage("");
    const signal = life.current.signal;
    try {
      const url = new URL(address.trim()).href;
      const lib = await fetchLibrary(url, signal);
      await loadFonts(lib.fonts);
      if (signal.aborted || current.current.present.id !== doc) return;
      const old = current.current.present.libraries?.[lib.id];
      if (!old) e.apply([{ type: "putLibrary", library: lib }]);
      const link = { id: lib.id, url, name: lib.name };
      setLinks(saveSubscription(doc, lib.id, link));
      setStatus((s) => ({ ...s, [lib.id]: { library: lib, message: "" } }));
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
    try {
      await loadFonts(lib.fonts);
      if (life.current.signal.aborted || current.current.present.id !== doc)
        return;
      setOpen(false);
      review(lib);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  };
  const unsubscribe = (link: Subscription) => {
    setLinks(saveSubscription(doc, link.id));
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
    life,
    check,
    subscribeLibrary,
    pending,
    installSubscription,
    unsubscribe,
  };
}
