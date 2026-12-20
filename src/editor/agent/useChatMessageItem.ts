import { listenAll } from "../events";
import { useEditorPort } from "../useEditorPort";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MAX_CATCHUP_MS, RevealCursor } from "./live-text";
import type { SessionMessage } from "./agent-copy";

export interface FinalTail {
  at: number;
  unseen: number;
}

export type CommittedReplyProps = {
  text: string;
  tail?: FinalTail;
};
export function useCommittedReply({ text, tail }: CommittedReplyProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!tail || !element || !window.CSS?.highlights || !window.Highlight)
      return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const value = element.textContent ?? "";
    const cursor = new RevealCursor();
    cursor.offset = Math.max(0, value.length - tail.unseen);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    let start = 0;
    const rest = document.createRange();
    rest.selectNodeContents(element);
    const name = "forma-agent-tail";
    const highlight = CSS.highlights.get(name) ?? new Highlight();
    let frame = 0;
    function finish() {
      cancelAnimationFrame(frame);
      highlight.delete(rest);
      if (!highlight.size && CSS.highlights.get(name) === highlight)
        CSS.highlights.delete(name);
      stopMotionEvents();
    }
    const deadline = tail.at + MAX_CATCHUP_MS;
    function paint() {
      const now = performance.now();
      if (
        motion.matches ||
        document.hidden ||
        now >= deadline ||
        !cursor.next(value, now)
      ) {
        finish();
        return;
      }
      while (node && start + node.length <= cursor.offset) {
        start += node.length;
        node = walker.nextNode() as Text | null;
      }
      if (!node) return finish();
      rest.setStart(node, cursor.offset - start);
      frame = requestAnimationFrame(paint);
    }
    highlight.add(rest);
    CSS.highlights.set(name, highlight);
    const stopMotionEvents = listenAll((on) => {
      on(motion, "change", finish);
      on(document, "visibilitychange", finish);
    });
    paint();
    return finish;
  }, [tail, text]);
  return { text, tail, ref };
}

export type CopyMessageProps = { msg: SessionMessage };
export function useCopyMessage({ msg }: CopyMessageProps) {
  const host = useEditorPort("host");

  const [result, setResult] = useState<"ready" | "done" | "failed">("ready");
  useEffect(() => {
    if (result === "ready") return;
    const timer = setTimeout(() => setResult("ready"), 2200);
    return () => clearTimeout(timer);
  }, [result]);
  if (!msg.text) return null;
  const label = msg.role === "user" ? "复制需求" : "复制回复";
  const status =
    result === "done"
      ? "已复制"
      : result === "failed"
        ? "复制失败，请手动选择文字"
        : "";
  const copyReply = async () => {
    try {
      await host.writeClipboard(msg.text);
      setResult("done");
    } catch {
      setResult("failed");
    }
  };
  return { msg, result, label, status, copyReply };
}
