import { savedTheme } from "./theme";
import { createSignal } from "../application/signal";
import { WORKSPACE_TABS_STORAGE_KEY } from "../application/workspace-tabs";
import {
  recentLimit,
  reloadDeliverySchema,
  type PreferencesPort,
  type ReloadDelivery,
} from "../application/ports/host";

const key = "forma.agent.reload-delivery.v1";
// sessionStorage belongs to this browser tab. Consume immediately on module load so another
// file, a later navigation or a copied tab cannot start a forgotten checkpoint later.
function takeReload() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw) window.sessionStorage.removeItem(key);
    if (
      !raw ||
      !(
        performance.getEntriesByType("navigation")[0] instanceof
        PerformanceNavigationTiming
      ) ||
      (
        performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming
      ).type !== "reload"
    )
      return null;
    const value = reloadDeliverySchema.safeParse(JSON.parse(raw));
    return value.success ? value.data : null;
  } catch {
    return null;
  }
}
let initialReloadDelivery = takeReload();
export function readReloadDelivery() {
  return initialReloadDelivery;
}
export function consumeReloadDelivery() {
  initialReloadDelivery = null;
}
export function armReloadDelivery(snapshot: () => ReloadDelivery | null) {
  const onHide = (event: PageTransitionEvent) => {
    if (event.persisted) return;
    try {
      const value = snapshot();
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Session/history remains manually recoverable if storage is unavailable. */
    }
  };
  window.addEventListener("pagehide", onHide);
  return () => window.removeEventListener("pagehide", onHide);
}
const recentKey = "forma.workspace.recent-opens";
function recentOpens(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    if (Array.isArray(value))
      return value
        .filter((key): key is string => typeof key === "string")
        .slice(0, recentLimit);
  } catch {
    /* History is optional in restricted storage contexts. */
  }
  return [];
}
function rememberOpen(key: string) {
  const next = [key, ...recentOpens().filter((id) => id !== key)].slice(
    0,
    recentLimit,
  );
  try {
    localStorage.setItem(recentKey, JSON.stringify(next));
  } catch {
    /* Opening is still available. */
  }
}
function returningFromEditor(): string | undefined {
  if (!document.referrer) return;
  const previous = new URL(document.referrer);
  if (
    previous.protocol !== location.protocol ||
    previous.host !== location.host ||
    previous.pathname !== location.pathname
  )
    return;
  const file = previous.searchParams.get("file");
  if (file) return file;
  if (previous.searchParams.get("editor") === "1") return "forma.document.v1";
  const example = previous.searchParams.get("example");
  if (example === "forma-mobile") return "forma.example.forma-mobile.v1";
  if (example === "aura-showcase") return "forma.example.aura-showcase.v1";
  if (example === "mobile-studio") {
    const edition = previous.searchParams.get("edition");
    return (
      "forma.example.mobile-studio." +
      (edition === "atlas" || edition === "flows" ? edition : "v1")
    );
  }
}
function readPersistedTabs(): string | null {
  try {
    return localStorage.getItem(WORKSPACE_TABS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readPreference(key: string) {
  try {
    return localStorage.getItem("forma.agent." + key);
  } catch {
    return null;
  }
}
function writePreference(key: string, value: string) {
  try {
    localStorage.setItem("forma.agent." + key, value);
  } catch {
    /* Session settings remain available in memory. */
  }
}
const MINIMAP_KEY = "forma.ui-minimap";
let unsavedMinimap: boolean | undefined;
const minimapChanges = createSignal<void>();
function readMinimapPreference() {
  if (unsavedMinimap !== undefined) return unsavedMinimap;
  try {
    const stored = localStorage.getItem(MINIMAP_KEY);
    if (stored !== null) return stored === "true";
  } catch {
    /* Storage may be unavailable in private sessions. */
  }
  return undefined;
}
function subscribeMinimap(listener: () => void) {
  const unsubscribe = minimapChanges.subscribe(listener);
  window.addEventListener("storage", listener);
  return () => {
    unsubscribe();
    window.removeEventListener("storage", listener);
  };
}
function setMinimapPreference(expanded: boolean) {
  try {
    localStorage.setItem(MINIMAP_KEY, String(expanded));
    unsavedMinimap = undefined;
  } catch {
    unsavedMinimap = expanded;
  }
  minimapChanges.emit();
}

export const preferences: PreferencesPort = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  put(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Keep the in-memory preference. */
    }
  },
  forget(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* Disabled storage has no active preference. */
    }
  },
  savedTheme,
  readPersistedTabs,
  recentOpens,
  rememberOpen,
  returningFromEditor,
  readMinimapPreference,
  setMinimapPreference,
  subscribeMinimap,
  readPreference,
  writePreference,
  readReloadDelivery,
  consumeReloadDelivery,
  armReloadDelivery,
};
