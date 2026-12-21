import type { ManagedCliId, ManagedCliParsedEvent } from "./managed-cli-events";

type Row = Record<string, unknown>;
const obj = (v: unknown): Row =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {};
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The same item may be repeated as deltas, a committed block, and a final snapshot.
 * Scope all tracking to this one process and keep disjoint, identical messages. */
export function managedTextStream(
  cli: ManagedCliId,
  fallback: (line: string) => ManagedCliParsedEvent[],
  onLegacyAnswer?: (complete: boolean) => void,
) {
  const seen = new Map<string, string>();
  const publicParts = new Set<string>();
  let message = "",
    counter = 0;
  function piece(
    id: string,
    value: unknown,
    snapshot = false,
  ): ManagedCliParsedEvent[] {
    const prior = seen.get(id) ?? "",
      next = str(value);
    if (!next || (snapshot && !next.startsWith(prior))) return [];
    const part = snapshot ? next.slice(prior.length) : next;
    seen.set(id, prior + part);
    return part ? [{ kind: "text_delta", text: part }] : [];
  }
  return (line: string): ManagedCliParsedEvent[] => {
    let row: Row;
    try {
      row = obj(JSON.parse(line));
    } catch {
      return [];
    }
    if (cli === "claude" || cli === "dsh") {
      if (row.parent_tool_use_id) return [];
      if (row.type === "stream_event") {
        const ev = obj(row.event),
          d = obj(ev.delta),
          block = obj(ev.content_block);
        if (ev.type === "message_start")
          message = str(obj(ev.message).id) || "msg:" + ++counter;
        if (!message) message = "msg:" + ++counter;
        const id = message + "#" + String(ev.index ?? 0);
        if (ev.type === "content_block_start" && block.type === "text")
          return piece(id, block.text);
        if (
          ev.type === "content_block_start" &&
          block.type === "tool_use" &&
          block.id &&
          block.name
        )
          return [
            {
              kind: "tool_start",
              callId: str(block.id),
              name: str(block.name),
            },
          ];
        if (ev.type === "content_block_delta" && d.type === "text_delta")
          return piece(id, d.text);
        // Never surface partial JSON, signatures, or uncommitted reasoning.
        return [];
      }
      if (row.type === "assistant") {
        const envelope = obj(row.message),
          parts = envelope.content;
        if (!Array.isArray(parts)) return [];
        const key = str(envelope.id) || message;
        if (!key) return fallback(line);
        return parts.flatMap((value, i) => {
          const block = obj(value);
          if (block.type !== "text")
            return fallback(
              JSON.stringify({
                ...row,
                message: { ...envelope, content: [block] },
              }),
            );
          let id = key + "#" + i;
          // Claude can commit a single block even if it was the nth streamed block.
          if (parts.length === 1) {
            const matching = [...seen.keys()]
              .reverse()
              .find(
                (k) =>
                  k.startsWith(key + "#") &&
                  str(block.text).startsWith(seen.get(k)!),
              );
            if (matching) id = matching;
          }
          return piece(id, block.text, true);
        });
      }
    }
    if (cli === "opencode") {
      const p = obj(row.properties),
        part = obj(row.part);
      if (row.type === "message.part.updated") {
        const part = obj(p.part);
        if (part.type === "text" && part.id && !part.synthetic && !part.ignored)
          publicParts.add(str(part.id));
        return [];
      }
      if (
        row.type === "message.part.delta" &&
        p.field === "text" &&
        publicParts.has(str(p.partID))
      ) {
        return piece(str(p.partID), p.delta);
      }
      if (row.type === "text" && part.id)
        return piece(str(part.id), part.text, true);
    }
    if (cli === "codex") {
      const item = obj(row.item);
      // Older wrappers may end cleanly after item.completed, with no turn
      // envelope. An updated item alone is never a completed answer.
      if (item.type === "agent_message")
        onLegacyAnswer?.(row.type === "item.completed" && !!str(item.text));
      if (
        item.type === "agent_message" &&
        item.id &&
        ["item.updated", "item.completed"].includes(str(row.type))
      ) {
        return piece(str(item.id), item.text, true);
      }
    }
    return fallback(line);
  };
}

// Hold only a possible prefix of this run's secret. A CLI may split one bearer
// across arbitrarily many public-text events, even in the middle of a word.
export function safeCliText(
  token: string,
  emit: (ev: ManagedCliParsedEvent) => void,
) {
  const held = { text_delta: "", thought_delta: "" };
  function push(event: ManagedCliParsedEvent) {
    if (event.kind !== "text_delta" && event.kind !== "thought_delta") {
      if (event.kind === "done") flush();
      emit(event);
      return;
    }
    const kind = event.kind;
    let text = (held[kind] + event.text).replaceAll(token, "[redacted]");
    let count = Math.min(token.length - 1, text.length);
    while (count > 0 && !text.endsWith(token.slice(0, count))) count--;
    held[kind] = count ? text.slice(-count) : "";
    if (count) text = text.slice(0, -count);
    if (text) emit({ kind, text });
  }
  function flush() {
    for (const kind of ["text_delta", "thought_delta"] as const) {
      if (held[kind]) emit({ kind, text: held[kind] });
      held[kind] = "";
    }
  }
  return { push, flush };
}
