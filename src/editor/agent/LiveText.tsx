import { useLayoutEffect, useRef } from "react";
import { excerpt, RevealCursor, type LiveTextSource } from "./live-text";

/** Append inert text nodes while streaming. Formatting runs once on the final message. */
export function LiveText({
  source,
  limit,
}: {
  source: LiveTextSource;
  limit?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cursor = new RevealCursor();
    cursor.offset = source.revealed;
    const text = host.ownerDocument.createTextNode(
      limit
        ? excerpt(source.text, cursor.offset, limit)
        : source.text.slice(0, cursor.offset),
    );
    host.replaceChildren(text);
    let frame: number | undefined;
    function paint(instant = false) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      const before = cursor.offset;
      const more = cursor.next(
        source.text,
        performance.now(),
        instant || motion.matches || document.hidden,
      );
      if (limit) text.data = excerpt(source.text, cursor.offset, limit);
      else if (cursor.offset < before)
        text.deleteData(cursor.offset, before - cursor.offset);
      else if (cursor.offset > before)
        text.appendData(source.text.slice(before, cursor.offset));
      source.revealed = Math.max(source.revealed, cursor.offset);
      if (more) frame = requestAnimationFrame(() => paint());
    }
    function sync() {
      if (motion.matches || document.hidden) paint(true);
    }
    const unsubscribe = source.subscribe((rewind) => {
      if (rewind || motion.matches || document.hidden) paint(true);
      else if (frame === undefined)
        frame = requestAnimationFrame(() => paint());
    });
    paint();
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      unsubscribe();
      if (frame !== undefined) cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, [source, limit]);
  return <span ref={ref} />;
}
