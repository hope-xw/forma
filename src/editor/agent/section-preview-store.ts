import { listen } from "../events";
import type { DesignDocument } from "../../domain/document";
import { z } from "zod";
import type { HarnessStreamEvent } from "../../contracts/agent-session";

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
  private pending?: {
    file: string;
    revision: number;
    ids: Set<string>;
    signal: AbortSignal;
  };

  // Consume receipts once, after React has mounted the corresponding real
  // layers. Undo/redo, edits and subsequent turns must not replay this effect.
  takeCommitted(doc: DesignDocument) {
    const receipt = this.pending;
    if (!receipt || doc.revision < receipt.revision) return;
    this.pending = undefined;
    if (doc.id !== receipt.file || receipt.signal.aborted) return;
    return receipt;
  }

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
    this.pending = undefined;
    const previews = new Map<string, SectionPreview>();
    const retired = new Set<string>();
    const close = () => {
      if (this.active !== close) return;
      stopAbort();
      this.active = undefined;
      if (signal.aborted) this.pending = undefined;
      previews.clear();
      retired.clear();
      this.publish(empty);
    };
    this.active = close;
    const stopAbort = listen(signal, "abort", close, { once: true });
    if (signal.aborted) close();
    return {
      close,
      committed: (
        doc: DesignDocument,
        ids: readonly string[],
        artboardId?: string,
      ) => {
        if (this.active !== close || !ids.length) return;
        // A live HTML preview has already introduced this section. The native
        // handoff must stay fully visible instead of fading the same work twice.
        if (
          artboardId &&
          this.items.some((row) => row.artboardId === artboardId)
        )
          return;
        const pending = (this.pending ??= {
          file: doc.id,
          revision: doc.revision,
          ids: new Set<string>(),
          signal,
        });
        pending.revision = doc.revision;
        for (const id of ids) pending.ids.add(id);
      },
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
