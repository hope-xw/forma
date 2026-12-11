import { z } from "zod";
import type { HarnessStreamEvent } from "../../agent/harness/types";

export type SectionPreview = Extract<
  HarnessStreamEvent,
  { type: "section_preview" }
>;
const empty: readonly SectionPreview[] = [];
// Sanitizing and closing open tags can expand the model’s 60k input.
const key = z.string().min(1).max(256);
const payload = z.object({
  type: z.literal("section_preview"),
  id: key,
  artboardId: key,
  replaceNodeId: key.optional(),
  sectionName: z.string().max(512).optional(),
  html: z.string().max(240_000),
  css: z.string().max(40_000).optional(),
});

// Kept outside the editor and chat state. Only the overlay subscribes to
// draft text, so a chunk never rebuilds the document or the layer tree.
export class SectionPreviewStore {
  private readonly listeners = new Set<() => void>();
  private active?: () => void;
  private items = empty;

  snapshot = () => this.items;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(items: readonly SectionPreview[]) {
    if (!items.length && !this.items.length) return;
    this.items = items;
    this.listeners.forEach((notify) => notify());
  }

  open(signal: AbortSignal) {
    this.active?.();
    const previews = new Map<string, SectionPreview>();
    const retired = new Set<string>();
    const close = () => {
      if (this.active !== close) return;
      signal.removeEventListener("abort", close);
      this.active = undefined;
      previews.clear();
      retired.clear();
      this.publish(empty);
    };
    this.active = close;
    if (signal.aborted) close();
    else signal.addEventListener("abort", close, { once: true });
    return {
      close,
      update: (incoming: SectionPreview) => {
        if (this.active !== close) return;
        const parsed = payload.safeParse(incoming);
        if (!parsed.success) return;
        const item = parsed.data;
        const prior = previews.get(item.id);
        if (
          retired.has(item.id) ||
          (prior && prior.artboardId !== item.artboardId)
        )
          return;
        if (!item.html) {
          retired.add(item.id);
          if (!previews.delete(item.id)) return;
        } else {
          if (
            prior &&
            prior.html === item.html &&
            prior.css === item.css &&
            prior.replaceNodeId === item.replaceNodeId
          )
            return;
          previews.set(item.id, item);
        }
        this.publish([...previews.values()]);
      },
    };
  }
}
