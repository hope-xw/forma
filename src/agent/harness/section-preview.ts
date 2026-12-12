import { IncrementalDesignStreamParser } from "../streaming-parser";
import type { AdapterToolCall } from "../adapters";
import type { HarnessStreamEvent } from "./types";

type Preview = Extract<HarnessStreamEvent, { type: "section_preview" }>;
type Emit = (event: Preview) => void;
type CanPreview = (artboardId: string, replaceNodeId?: string) => boolean;

function isCompleteObject(raw: string) {
  // A gateway can send a full JSON call as its very first input delta. A final
  // brace can also be part of an unfinished HTML/CSS string, so verify the JSON.
  if (!raw.trimEnd().endsWith("}")) return false;
  try {
    const value: unknown = JSON.parse(raw);
    return !!value && typeof value === "object" && !Array.isArray(value);
  } catch {
    return false;
  }
}

// One UUID per actual input. Do not let model-controlled tool IDs become persistent
// overlay IDs. A preview can never produce a document operation or make progress.
class SectionPreview {
  private parser = new IncrementalDesignStreamParser(true);
  private html = "";
  private shown?: Preview;
  private buffered = "";
  private nextUpdate = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;
  constructor(
    private readonly emit: Emit,
    private readonly allow: CanPreview,
    private readonly board?: string,
  ) {}
  feed(delta: string) {
    if (this.closed || !delta) return;
    this.buffered += delta;
    // First paint is immediate. Coalesce bursts before doing DOM parsing again.
    const delay = this.nextUpdate - performance.now();
    if (delay <= 0) this.flush();
    else this.timer ??= setTimeout(this.flush, delay);
  }
  flush = () => {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.closed || !this.buffered) return;
    const part = this.parser.feedSectionDelta(this.buffered);
    this.buffered = "";
    if (!part) {
      this.close();
      return;
    }
    if (part.html) this.html = part.html;
    const artboardId = this.board ?? part.artboardId;
    const replaceNodeId = this.board ? undefined : part.replaceNodeId;
    if (!artboardId || !this.html) return;
    if (
      this.shown &&
      (this.shown.artboardId !== artboardId ||
        (this.shown.html === this.html &&
          this.shown.css === part.css &&
          this.shown.sectionName === part.sectionName &&
          this.shown.replaceNodeId === replaceNodeId))
    )
      return;
    if (!this.allow(artboardId, replaceNodeId)) {
      this.close();
      return;
    }
    this.shown = {
      type: "section_preview",
      id: this.shown?.id ?? crypto.randomUUID(),
      artboardId,
      replaceNodeId,
      html: this.html,
      css: part.css,
      sectionName: part.sectionName,
    };
    this.emit(this.shown);
    // Limit repeated full sanitization of large layouts, while small runs
    // (in particular the first lines) can refresh every two frames at 60 Hz.
    this.nextUpdate = performance.now() + (this.html.length > 16000 ? 64 : 32);
  };
  complete(raw: string) {
    // Only advance a draft that was already visible. The SDK can reserialize
    // the final call, so don't append a suffix to a potentially different JSON.
    if (!this.closed && this.shown) {
      this.parser = new IncrementalDesignStreamParser(true);
      this.buffered = raw;
      this.html = "";
      this.flush();
    }
    this.seal();
  }
  seal() {
    this.closed = true;
    this.buffered = "";
    clearTimeout(this.timer);
  }
  close() {
    this.seal();
    if (this.shown)
      this.emit({
        type: "section_preview",
        id: this.shown.id,
        artboardId: this.shown.artboardId,
        html: "",
      });
    this.shown = undefined;
  }
}

export class ToolSectionPreviews {
  private calls = new Map<
    string,
    { preview: SectionPreview; length: number }
  >();
  constructor(
    private readonly emit?: Emit,
    private readonly allow?: CanPreview,
  ) {}
  receive = (_index: number, call: AdapterToolCall) => {
    if (
      !this.emit ||
      !this.allow ||
      !call.id ||
      call.name !== "append_html_section"
    )
      return;
    let entry = this.calls.get(call.id);
    if (isCompleteObject(call.arguments)) {
      // Keep an already visible draft until the transaction, without flashing
      // a new overlay for a complete, one-shot tool call.
      entry?.preview.complete(call.arguments);
      return;
    }
    if (!entry) {
      entry = { preview: new SectionPreview(this.emit, this.allow), length: 0 };
      this.calls.set(call.id, entry);
    }
    // All adapter callbacks are cumulative snapshots; the SDK may also send
    // a canonicalized terminal tool-call. Only the unseen suffix belongs here.
    if (call.arguments.length <= entry.length) return;
    entry.preview.feed(call.arguments.slice(entry.length));
    entry.length = call.arguments.length;
  };
  finish(id: string) {
    this.calls.get(id)?.preview.close();
    this.calls.delete(id);
  }
  clear = () => {
    for (const entry of this.calls.values()) entry.preview.close();
    this.calls.clear();
  };
}

// The worker contract is {sections:[{name,html,css?}, ...]}. Split only the
// outer object stream, respecting split string escapes, then share the exact
// same incremental JSON and inert HTML parser as native tool calls.
export class PageSectionPreviews {
  private prefix = "";
  private started = false;
  private inside = false;
  private escaped = false;
  private depth = 0;
  private sections: SectionPreview[] = [];
  private ended = false;
  constructor(
    private readonly artboardId: string,
    private readonly emit?: Emit,
  ) {}
  receive = (delta: string) => {
    if (this.ended || !this.emit) return;
    if (!this.started) {
      this.prefix += delta;
      if (
        isCompleteObject(
          this.prefix.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""),
        )
      ) {
        this.ended = true;
        return;
      }
      const head = /^\s*(?:```(?:json)?\s*)?\{\s*"sections"\s*:\s*\[/i.exec(
        this.prefix,
      );
      if (!head) {
        if (this.prefix.length > 4096) this.ended = true;
        return;
      }
      delta = this.prefix.slice(head[0].length);
      this.prefix = "";
      this.started = true;
    }
    let start = 0;
    for (let i = 0; i < delta.length; i++) {
      const c = delta[i];
      if (this.inside) {
        if (this.escaped) this.escaped = false;
        else if (c === "\\") this.escaped = true;
        else if (c === '"') this.inside = false;
        continue;
      }
      if (c === '"') this.inside = true;
      else if (c === "{") {
        if (this.depth++ === 0) {
          if (this.sections.length >= 8) {
            this.ended = true;
            return;
          }
          this.sections.push(
            new SectionPreview(this.emit, () => true, this.artboardId),
          );
          start = i;
        }
      } else if (c === "}" && this.depth > 0 && --this.depth === 0) {
        const preview = this.sections.at(-1)!;
        preview.feed(delta.slice(start, i + 1));
        preview.flush();
      } else if (c === "]" && this.depth === 0) {
        this.ended = true;
        return;
      }
    }
    if (this.depth) this.sections.at(-1)?.feed(delta.slice(start));
  };
  finish(index: number) {
    this.sections[index]?.close();
  }
  clear = () => {
    this.ended = true;
    for (const section of this.sections) section.close();
  };
}
