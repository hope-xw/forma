import { useLayoutEffect, useRef, useState } from "react";
import {
  createLibraryChecks,
  type LibraryCheck,
} from "../application/library-checks";
import type { Subscription } from "../application/ports/libraries";
import type { ComponentLibrary } from "../domain/library-schema";
import { useEditorPort } from "./useEditorPort";

export function useLibraryChecks(doc: string) {
  const { subscriptions, fetchLibrary, saveSubscription } =
    useEditorPort("libraries");
  const [links, setLinks] = useState<Subscription[]>(() => subscriptions(doc));
  const [results, setResults] = useState<Record<string, LibraryCheck>>({});
  const active = useRef<ReturnType<typeof createLibraryChecks> | null>(null);
  function publish(id: string, status: LibraryCheck) {
    setResults((old) => ({ ...old, [id]: status }));
  }
  useLayoutEffect(() => {
    const checks = createLibraryChecks(fetchLibrary, publish);
    active.current = checks;
    const saved = subscriptions(doc);
    setLinks(saved);
    setResults({});
    for (const link of saved) void checks.check(link);
    return () => {
      active.current = null;
      checks.dispose();
    };
  }, [doc, fetchLibrary, subscriptions]);
  function remember(library: ComponentLibrary, url: string) {
    const { id, name } = library;
    const saved = saveSubscription(doc, id, { id, name, url });
    active.current?.cancel(id);
    setLinks(saved);
    publish(id, { message: "", library });
  }
  function forget(link: Subscription) {
    const saved = saveSubscription(doc, link.id);
    active.current?.cancel(link.id);
    setLinks(saved);
    setResults((old) => {
      const next = { ...old };
      delete next[link.id];
      return next;
    });
  }
  return {
    links,
    results,
    remember,
    forget,
    check: (link: Subscription) => active.current?.check(link),
    signal: () => active.current?.signal,
  };
}
