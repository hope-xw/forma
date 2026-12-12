// Each request owns its streams. Only the two text surfaces subscribe to deltas.
// The session always retains the complete, unpaced response for history and Stop.
export class LiveTextSource {
  private listeners = new Set<(rewind: boolean) => void>();
  text = "";
  revealed = 0;
  publish(text: string, rewind = false) {
    this.text = text;
    if (rewind) this.revealed = text.length;
    this.listeners.forEach((listener) => listener(rewind));
  }
  // The final answer may contain only the last step. Never replay a visible
  // prefix when switching surfaces, or dim unrelated text rewritten by a tool.
  unpainted(reply: string) {
    if (this.text.endsWith(reply))
      return Math.min(reply.length, this.text.length - this.revealed);
    if (reply.startsWith(this.text)) return reply.length - this.revealed;
    return 0;
  }
  subscribe(listener: (rewind: boolean) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

const grapheme = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const MAX_CATCHUP_MS = 220;

// The API may split a surrogate pair across events. Hold the dangling code unit
// and any incomplete ZWJ sequence until a subsequent chunk or the final answer.
function validEnd(text: string) {
  const last = text.charCodeAt(text.length - 1);
  let end = text.length - Number(last >= 0xd800 && last <= 0xdbff);
  if (text[end - 1] === "\u200d")
    end = grapheme.segment(text).containing(end - 1)?.index ?? end;
  return end;
}

export function excerpt(text: string, end: number, limit: number) {
  const start = Math.max(0, end - limit);
  const cut = start ? grapheme.segment(text).containing(start)?.index : 0;
  return text
    .slice(cut ?? 0, end)
    .replace(/\s+/g, " ")
    .trim();
}

// One clock per visible surface. Do not restart the deadline on every packet:
// even a sustained burst is caught up within one bounded interval.
export class RevealCursor {
  offset = 0;
  private deadline = 0;
  private last = 0;

  next(text: string, now: number, instant = false) {
    const end = validEnd(text);
    if (this.offset > end) this.offset = end;
    const count = end - this.offset;
    if (!count || instant) {
      this.offset = end;
      this.deadline = 0;
      return false;
    }
    const pending = text.slice(this.offset, end);
    if (!this.deadline) {
      this.last = now;
      this.deadline = now + Math.min(MAX_CATCHUP_MS, count * 22);
    }
    const remaining = this.deadline - this.last;
    const fraction = remaining > 0 ? (now - this.last) / remaining : 1;
    const take = Math.max(1, Math.floor(fraction * count));
    const cluster =
      take < count ? grapheme.segment(pending).containing(take - 1) : undefined;
    this.offset += cluster ? cluster.index + cluster.segment.length : count;
    this.last = now;
    if (this.offset === end) this.deadline = 0;
    return this.offset < end;
  }
}
