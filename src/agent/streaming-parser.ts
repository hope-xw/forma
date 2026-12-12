import { DOMParser } from "@xmldom/xmldom";
import type { HtmlDesignDraftProposal } from "./forma-tools";
import type { HtmlArtboardSpec } from "./html-to-forma";

export interface PartialDesignSnapshot {
  sequence: number;
  kind: "artboard" | "html-chunk" | "blueprint-edits";
  boardIndex?: number;
  boardName?: string;
  directionTitle?: string;
  partialDraft?: HtmlDesignDraftProposal;
  partialEdits?: unknown[];
}

const blockTag = /^(section|header|nav|main|article|footer|div)$/;
const voidTag =
  /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;

// Full proposals need a block boundary. Ephemeral section previews can also
// show a text run inside a complete opening tag. Never slice in markup.
class HtmlBoundaries {
  constructor(private readonly earlyBlocks = false) {}
  private cursor = 0;
  private stack: string[] = [];
  end = 0;
  closing = "";
  private mark(end: number) {
    if (end <= this.end) return;
    this.end = end;
    this.closing = this.stack
      .map((n) => "</" + n + ">")
      .reverse()
      .join("");
  }
  scan(html: string) {
    const tag =
      /<!doctype\s+html\s*>|<!--[\s\S]*?-->|<\/?([a-z][\w:-]*)\b(?:[^>"'<]|"[^"]*"|'[^']*')*>/iy;
    while (this.cursor < html.length) {
      const start = html.indexOf("<", this.cursor);
      const textEnd = start < 0 ? html.length : start;
      if (
        this.earlyBlocks &&
        this.cursor < textEnd &&
        this.stack.length &&
        this.stack.every((n) =>
          /^(?:html|body|div|section|header|nav|main|article|footer|aside|figure|figcaption|h[1-6]|p|span|strong|em|small|b|i|ul|ol|li|dl|dt|dd|button|label|a|table|thead|tbody|tr|td|th|form)$/.test(
            n,
          ),
        )
      ) {
        // An entity or escaped surrogate pair may span multiple input chunks.
        const run = html.slice(this.end, textEnd);
        const tail =
          /(?:&(?:#(?:x[\da-f]*|\d*)?|[a-z]\w*)?|[\ud800-\udbff])$/i.exec(run);
        const end = textEnd - (tail?.[0].length ?? 0);
        if (end > this.cursor && html.slice(this.cursor, end).trim())
          this.mark(end);
      }
      if (start < 0) {
        this.cursor = html.length;
        break;
      }
      this.cursor = start;
      tag.lastIndex = start;
      const match = tag.exec(html);
      if (!match) break;
      this.cursor = tag.lastIndex;
      const name = match[1]?.toLowerCase();
      if (!name) continue;
      if (match[0].startsWith("</")) {
        if (this.stack.at(-1) !== name) continue;
        this.stack.pop();
        if (
          (blockTag.test(name) &&
            this.stack.filter((n) => n !== "html" && n !== "body").length <=
              1) ||
          (this.earlyBlocks &&
            /^(?:section|header|nav|main|article|footer|div|aside|figure|h[1-6]|p|button|li|tr|ul|ol|span|a|label|strong|figcaption)$/i.test(
              name,
            ))
        ) {
          this.mark(this.cursor);
        }
      } else if (!voidTag.test(name) && !match[0].endsWith("/>")) {
        if (this.earlyBlocks && this.stack.length >= 128)
          throw Error("区块预览嵌套过深");
        this.stack.push(name);
      }
    }
  }
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
// Preview markup is inert, including resource URLs. Final drafts go through
// Forma's full asset resolution and proposal validation independently.
function previewCss(css: string) {
  return /[\\<>@]|\/\*|url\s*\(|(?:image(?:-set)?|cross-fade|src|expression)\s*\(/i.test(
    css,
  )
    ? ""
    : css;
}
function previewMarkup(html: string) {
  const dom = new DOMParser({ errorHandler: () => {} }).parseFromString(
    "<div>" + html + "</div>",
    "text/html",
  );
  const safeTags =
    /^(div|section|header|nav|main|article|footer|aside|figure|figcaption|h[1-6]|p|span|strong|em|small|b|i|ul|ol|li|dl|dt|dd|button|label|a|table|thead|tbody|tr|td|th|form|br|hr|img|input)$/;
  function render(node: Node): string {
    if (node.nodeType === 3) return escapeHtml(node.nodeValue ?? "");
    if (!("tagName" in node)) return "";
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === "html" || tag === "body" || tag === "head")
      return Array.from(el.childNodes, render).join("");
    if (tag === "style")
      return "<style>" + previewCss(el.textContent ?? "") + "</style>";
    if (!safeTags.test(tag)) return "";
    const attrs = Array.from(el.attributes)
      .flatMap((a) => {
        if (!/^(class|id|title|alt|style|data-[\w-]+)$/i.test(a.name))
          return [];
        const value =
          a.name.toLowerCase() === "style" ? previewCss(a.value) : a.value;
        return [` ${a.name}="${escapeHtml(value)}"`];
      })
      .join("");
    return (
      `<${tag}${attrs}>` +
      (voidTag.test(tag)
        ? ""
        : Array.from(el.childNodes, render).join("") + `</${tag}>`)
    );
  }
  return render(dom.documentElement);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function board(
  fields: Record<string, unknown>,
  html: string,
): HtmlArtboardSpec {
  const size = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
  const role = fields.role;
  return {
    name: typeof fields.name === "string" ? fields.name : "Artboard",
    width: size(fields.width, 390),
    height: size(fields.height, 844),
    html: previewMarkup(html),
    css: previewCss(typeof fields.css === "string" ? fields.css : ""),
    ...(typeof fields.refId === "string" && { refId: fields.refId }),
    ...(typeof fields.parentRef === "string" && {
      parentRef: fields.parentRef,
    }),
    ...((role === "primary" ||
      role === "detail" ||
      role === "overlay" ||
      role === "exception") && { role }),
  };
}

export class IncrementalDesignStreamParser {
  private sequence = 0;
  private raw = "";
  private cursor = 0;
  private stack: string[] = [];
  private stringStart = -1;
  private escaped = false;
  private key = "";
  private expectingKey = false;
  private scalarStart = -1;
  private itemStart = -1;
  private items: unknown[] = [];
  private boards: HtmlArtboardSpec[] = [];
  private fields: Record<string, unknown> = Object.create(null);
  private html = "";
  private htmlCursor = -1;
  private boundaries: HtmlBoundaries;
  constructor(private readonly sectionMode = false) {
    this.boundaries = new HtmlBoundaries(sectionMode);
  }
  // Isolated tool inputs use the same incremental string decoder, tag boundaries and
  // network-free sanitizer. Only closed scalar values can select a preview target.
  feedSectionDelta(delta: string) {
    if (
      !this.sectionMode ||
      this.invalid ||
      this.raw.length + delta.length > 640000
    ) {
      this.invalid = true;
      return;
    }
    this.raw += delta;
    const snapshot = this.scan(true);
    if (this.invalid) return;
    const field = (key: string) =>
      typeof this.fields[key] === "string" ? this.fields[key] : undefined;
    return {
      artboardId: field("artboardId"),
      sectionName: field("sectionName") ?? field("name"),
      replaceNodeId: field("replaceNodeId"),
      css: previewCss(field("css") ?? ""),
      html:
        snapshot?.kind === "html-chunk"
          ? snapshot.partialDraft?.html
          : undefined,
    };
  }
  private emittedHtml = 0;
  private invalid = false;

  // Adapters provide the accumulated arguments for a single indexed call.
  feedToolDelta(
    toolName: string,
    rawArgs: string,
  ): PartialDesignSnapshot | null {
    if (!["propose_html_design", "propose_design_changes"].includes(toolName))
      return null;
    this.raw = rawArgs.startsWith(this.raw) ? rawArgs : this.raw + rawArgs;
    return this.scan(toolName === "propose_html_design");
  }
  // Text callbacks supply the actual fragment, including repeated fragments.
  feedTextDelta(rawText: string): PartialDesignSnapshot | null {
    this.raw += rawText;
    return this.scan(false);
  }

  private decodeHtml(end: number) {
    if (this.htmlCursor < 0 || end <= this.htmlCursor) return;
    // Keep an unfinished escape for the next chunk, including split Unicode.
    const part = this.raw.slice(this.htmlCursor, end);
    const complete =
      /^(?:[^"\\\x00-\x1f]+|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*/.exec(
        part,
      )?.[0] ?? "";
    const tail = part.slice(complete.length);
    if (tail && !/^\\(?:u[\da-fA-F]{0,3})?$/.test(tail)) {
      this.invalid = true;
      return;
    }
    if (complete) {
      this.html += JSON.parse('"' + complete + '"');
      this.htmlCursor += complete.length;
    }
  }

  private scan(htmlTool: boolean): PartialDesignSnapshot | null {
    if (this.invalid) return null;
    let snapshot: Omit<PartialDesignSnapshot, "sequence"> | undefined;
    try {
      for (; this.cursor < this.raw.length; this.cursor++) {
        const i = this.cursor,
          c = this.raw[i],
          depth = this.stack.length;
        if (this.stringStart >= 0) {
          if (this.escaped) this.escaped = false;
          else if (c === "\\") this.escaped = true;
          else if (c === '"') {
            if (depth === 1) {
              if (this.expectingKey) {
                this.key = JSON.parse(this.raw.slice(this.stringStart, i + 1));
                this.expectingKey = false;
              } else if (this.htmlCursor >= 0) {
                this.decodeHtml(i);
                this.htmlCursor = -1;
              } else if (
                ["css", "name", "directionTitle"].includes(this.key) ||
                (this.sectionMode &&
                  ["artboardId", "sectionName", "replaceNodeId"].includes(
                    this.key,
                  ))
              ) {
                this.fields[this.key] = JSON.parse(
                  this.raw.slice(this.stringStart, i + 1),
                );
              }
            }
            this.stringStart = -1;
          }
          continue;
        }
        if (!depth && c !== "{") continue;
        if (depth === 1 && this.scalarStart >= 0 && /[,}\s]/.test(c)) {
          this.fields[this.key] = Number(this.raw.slice(this.scalarStart, i));
          this.scalarStart = -1;
        }
        if (c === '"') {
          this.stringStart = i;
          if (depth === 1 && !this.expectingKey && this.key === "html")
            this.htmlCursor = i + 1;
        } else if (c === "{" || c === "[") {
          if (!depth) this.expectingKey = true;
          if (
            depth === 2 &&
            this.stack[1] === "[" &&
            c === "{" &&
            ["artboards", "edits"].includes(this.key)
          )
            this.itemStart = i;
          this.stack.push(c);
        } else if (c === "}" || c === "]") {
          if (this.stack.pop() !== (c === "}" ? "{" : "[")) {
            this.invalid = true;
            break;
          }
          if (depth === 3 && this.itemStart >= 0) {
            const item: unknown = JSON.parse(
              this.raw.slice(this.itemStart, i + 1),
            );
            this.itemStart = -1;
            if (!isObject(item)) continue;
            if (
              htmlTool &&
              this.key === "artboards" &&
              typeof item.html === "string"
            ) {
              const b = board(item, item.html);
              this.boards.push(b);
              snapshot = {
                kind: "artboard",
                boardIndex: this.boards.length - 1,
                boardName: b.name,
                partialDraft: {
                  ...this.boards[0],
                  reply: "",
                  summary: "",
                  artboards: [...this.boards],
                },
              };
            } else if (!htmlTool) {
              this.items.push(item);
              snapshot = {
                kind: "blueprint-edits",
                partialEdits: [...this.items],
              };
            }
          }
        } else if (depth === 1 && c === ",") this.expectingKey = true;
        else if (
          depth === 1 &&
          this.scalarStart < 0 &&
          ["width", "height"].includes(this.key) &&
          /[\d-]/.test(c)
        )
          this.scalarStart = i;
      }
      this.decodeHtml(this.raw.length);
      if (this.sectionMode && this.html.length > 60000) {
        this.invalid = true;
        return null;
      }
      if (
        !this.invalid &&
        !this.boards.length &&
        this.html.length - this.emittedHtml >= (this.sectionMode ? 1 : 120)
      ) {
        this.boundaries.scan(this.html);
        const { end, closing } = this.boundaries;
        if (end - this.emittedHtml >= (this.sectionMode ? 1 : 120)) {
          this.emittedHtml = end;
          const b = board(this.fields, this.html.slice(0, end) + closing);
          snapshot = {
            kind: "html-chunk",
            boardName: b.name,
            partialDraft: { ...b, reply: "", summary: "" },
          };
        }
      }
      if (snapshot && !this.invalid)
        return {
          ...snapshot,
          sequence: ++this.sequence,
          ...(typeof this.fields.directionTitle === "string" && {
            directionTitle: this.fields.directionTitle,
          }),
        };
    } catch {
      this.invalid = true;
    }
    return null;
  }
}
