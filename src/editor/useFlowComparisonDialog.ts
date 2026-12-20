import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DesignDocument } from "../domain/document";
import { layoutBounds } from "../domain/geometry";
import { runtimeNodes, documentRuntimeStyle } from "../compiler/runtime";
import { useModalDialog } from "./useModalDialog";
import type { FlowComparison } from "./useFlowComparison";

export type BoardProps = {
  doc: DesignDocument;
  id?: string;
  highlight?: string;
};
export function useBoard({ doc, id, highlight }: BoardProps) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const frame = useMemo(() => {
    if (!id) return;
    const size = layoutBounds(doc).get(id);
    if (!size?.width || !size.height) return;
    const [node] = runtimeNodes(doc, [id]);
    if (node)
      return {
        node,
        width: size.width,
        height: size.height,
        style: documentRuntimeStyle(doc, true),
      };
  }, [doc, id]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !frame) return;
    const observe = new ResizeObserver(([entry]) =>
      setScale(
        Math.min(
          entry.contentRect.width / frame.width,
          entry.contentRect.height / frame.height,
          1,
        ),
      ),
    );
    observe.observe(el);
    const target = highlight
      ? el.querySelector<HTMLElement>(
          '[data-design-id="' + CSS.escape(highlight) + '"]',
        )
      : null;
    target?.setAttribute("data-fd-pin", "true");
    return () => {
      observe.disconnect();
      target?.removeAttribute("data-fd-pin");
    };
  }, [frame, highlight]);
  return { doc, box, scale, frame };
}

export type FlowComparisonDialogProps = {
  comparison: FlowComparison;
  doc: DesignDocument;
  locate: (id: string) => void;
  check: () => void;
};
export function useFlowComparisonDialog({
  comparison: c,
  doc,
  locate,
  check,
}: FlowComparisonDialogProps) {
  const ref = useModalDialog(true, c.close);
  const input = useRef<HTMLInputElement>(null);
  const first = c.changes.findIndex(
    (item) => item.changedTarget || item.blocked,
  );
  const [step, pick] = useState(
    first < 0
      ? Math.max(
          0,
          c.changes.findIndex((item) => item.changedText),
        )
      : first,
  );
  const [before, toggle] = useState(false);
  const [side, choose] = useState("actual");
  const [remove, confirm] = useState(false);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const work = async (fn: () => void | Promise<void>) => {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  };
  const flow = c.flow;
  const row = c.changes[step];
  const stale = c.opened !== doc;
  const msg = stale ? "设计稿已变化，请关闭后重新核对。" : error || c.problem;
  return {
    chooseStep(i: number) {
      pick(i);
      toggle(false);
      fail("");
    },
    nextStep() {
      pick(step + 1);
      toggle(false);
    },

    c,
    doc,
    locate,
    check,
    ref,
    input,
    step,
    pick,
    before,
    toggle,
    side,
    choose,
    remove,
    confirm,
    fail,
    busy,
    work,
    flow,
    row,
    stale,
    msg,
  };
}
