import { createContext, useContext, useLayoutEffect, useState } from "react";

type Intent = { id: string; consume(): void };
export const PanelIntentContext = createContext<Intent | null>(null);

// Scoped to one mounted app. A lazy panel consumes its request only once.
export function usePanelIntents(scope: object) {
  const [pending, setPending] = useState<{
    scope: object;
    intent: Intent;
  } | null>(null);
  const request = (id: string) => {
    const intent: Intent = {
      id,
      consume: () => setPending((old) => (old?.intent === intent ? null : old)),
    };
    setPending({ scope, intent });
  };
  return { request, pending: pending?.scope === scope ? pending.intent : null };
}
export function usePanelIntent(
  ids: readonly string[],
  run: (id: string) => void,
) {
  const intent = useContext(PanelIntentContext);
  useLayoutEffect(() => {
    if (intent && ids.includes(intent.id)) {
      intent.consume();
      run(intent.id);
    }
  }, [intent]);
}
