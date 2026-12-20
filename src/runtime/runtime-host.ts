import { createContext, useContext, useSyncExternalStore } from "react";

/** An embed can provide its own navigation, network status and font notifications. */
export interface RuntimeHost {
  subscribeRoute(onChange: () => void): () => void;
  route(): string;
  watchFonts(measure: () => void): () => void;
  online(): boolean;
  openLink(url: string): void;
  reducedMotion(): boolean;
}

export const browserRuntimeHost: RuntimeHost = {
  subscribeRoute(onChange) {
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  },
  route: () => location.hash.slice(1),
  watchFonts(measure) {
    const fonts = document.fonts;
    let active = true;
    const refresh = () => {
      if (active) measure();
    };
    void fonts.ready.then(refresh);
    fonts.addEventListener("loadingdone", refresh);
    return () => {
      active = false;
      fonts.removeEventListener("loadingdone", refresh);
    };
  },
  online: () => navigator.onLine !== false,
  openLink(url) {
    if (/^https?:\/\//i.test(url))
      window.open(url, "_blank", "noopener,noreferrer");
  },
  reducedMotion: () =>
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
};
export const RuntimeHostContext =
  createContext<RuntimeHost>(browserRuntimeHost);
export function useRuntimeRoute() {
  const host = useContext(RuntimeHostContext);
  return useSyncExternalStore(host.subscribeRoute, host.route, () => "");
}

// Geometry and pointer controllers release only their own subscriptions.
export function listenRuntime<K extends keyof HTMLElementEventMap>(
  target: Element,
  type: K,
  callback: (event: HTMLElementEventMap[K]) => void,
  capture?: boolean,
): () => void;
export function listenRuntime(
  target: MediaQueryList,
  type: "change",
  callback: (event: MediaQueryListEvent) => void,
): () => void;
export function listenRuntime(
  target: EventTarget,
  type: string,
  callback: (event: never) => void,
  capture = false,
) {
  const listener = callback as EventListener;
  target.addEventListener(type, listener, capture);
  return () => target.removeEventListener(type, listener, capture);
}
