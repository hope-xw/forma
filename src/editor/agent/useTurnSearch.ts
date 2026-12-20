import { useEditorPort } from "../useEditorPort";
import type { AgentPort } from "../../application/ports/agent";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

const missingProvider =
  "在模型设置中启用 Tavily、Brave Search 或 Exa 后即可联网参考。";

async function searchAvailable(
  fetchSearchProviders: AgentPort["fetchSearchProviders"],
  signal: AbortSignal,
) {
  const status = await fetchSearchProviders(signal);
  return (
    status.enabled &&
    (status.activeProvider
      ? status.providers[status.activeProvider].configured
      : Object.values(status.providers).some((p) => p.configured))
  );
}

/** Consent belongs to one submission from this composer. Stored messages
 * describe past requests but never grant permission for a new one. */
export function useTurnSearch(
  fileKey: string,
  documentId: string,
  scopeId: string,
  tabActive: boolean,
  localCodex: boolean,
  managed: boolean,
) {
  const preferences = useEditorPort("preferences");
  const { onSearchProvidersChanged, fetchSearchProviders } =
    useEditorPort("agent");

  const [enabled, setEnabled] = useState(false);
  const [note, setNote] = useState("");
  const check = useRef<AbortController | null>(null);
  const reset = useCallback(() => {
    check.current?.abort();
    check.current = null;
    setEnabled(false);
    setNote("");
  }, []);

  useLayoutEffect(() => {
    try {
      preferences.forget("forma.agent.webSearchEnabled");
    } catch {
      // A blocked storage API must not prevent an offline editor from opening.
    }
    const unsubscribe = onSearchProvidersChanged(reset);
    return () => {
      check.current?.abort();
      unsubscribe();
    };
  }, [reset]);

  useLayoutEffect(reset, [
    reset,
    fileKey,
    documentId,
    scopeId,
    tabActive,
    localCodex,
    managed,
  ]);

  async function toggle() {
    reset();
    if (enabled) return;
    const controller = new AbortController();
    check.current = controller;
    if (managed) {
      setEnabled(true);
      return;
    }
    try {
      const available = await searchAvailable(
        fetchSearchProviders,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (available) setEnabled(true);
      else setNote(missingProvider);
    } catch (err) {
      if (!controller.signal.aborted)
        setNote(
          err instanceof TypeError
            ? "无法连接搜索服务，请检查网络或模型设置。"
            : err instanceof Error
              ? err.message
              : missingProvider,
        );
    }
  }

  async function consume(
    fromComposer: boolean,
    nativeCli: boolean,
    signal: AbortSignal,
  ) {
    const granted = enabled && !!check.current;
    reset();
    if (!granted || !fromComposer || localCodex || !tabActive) return false;
    if (nativeCli) return true;
    // A different window may have disabled or removed the configured provider.
    try {
      if (await searchAvailable(fetchSearchProviders, signal)) return true;
    } catch {
      // Continue the design task without granting network access.
    }
    if (!signal.aborted) setNote("搜索服务不可用，本轮未开启联网参考。");
    return false;
  }

  return { enabled, note, reset, toggle, consume };
}
