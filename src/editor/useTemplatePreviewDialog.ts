import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createBuiltinTemplate,
  type Appearance,
} from "../design-system/catalog";
import type { KitTemplateMeta } from "../design-system/kit-builder";
import { transact } from "../domain/commands";
import { createStarter } from "../domain/seed";
import { useModalDialog } from "./useModalDialog";

function renderTemplate(id: string, appearance: Appearance) {
  const empty = { ...createStarter(), nodes: [] };
  const { operations } = createBuiltinTemplate(empty, id, appearance, {
    x: 0,
    y: 0,
  });
  const { nodes, images, designSystem } = transact(empty, {
    baseRevision: empty.revision,
    operations,
  });
  return {
    variant: { id, name: id, properties: {}, nodes },
    designSystem,
    images,
  };
}

// Only retain preview layers. Never install this temporary document in the
// user's file — insertion must resolve their local libraries and variables.
const cache = new Map<string, ReturnType<typeof renderTemplate>>();
export function templatePreview(id: string, appearance: Appearance) {
  const key = appearance + "/" + id;
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    const preview = renderTemplate(id, appearance);
    if (cache.size >= 12) cache.delete(cache.keys().next().value!);
    cache.set(key, preview);
    return preview;
  } catch {
    return null;
  }
}

export type TemplatePreviewDialogProps = {
  templates: readonly KitTemplateMeta[];
  initialIndex: number;
  initialAppearance: Appearance;
  close: () => void;
  insert: (id: string, appearance: Appearance) => void;
};
export function useTemplatePreviewDialog({
  templates,
  initialIndex,
  initialAppearance,
  close,
  insert,
}: TemplatePreviewDialogProps) {
  const [index, setIndex] = useState(initialIndex);
  const [appearance, setAppearance] = useState(initialAppearance);
  const [actual, setActual] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const modal = useModalDialog(true, close);
  const stage = useRef<HTMLDivElement>(null);
  const t = templates[index];
  const preview = useMemo(
    () => templatePreview(t.id, appearance),
    [t.id, appearance],
  );
  const step = (delta: number) =>
    setIndex((i) => (i + templates.length + delta) % templates.length);
  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () =>
      setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    stage.current!.scrollTo(0, 0);
  }, [t.id, actual]);
  const scale = actual
    ? 1
    : Math.min(
        1,
        Math.max(1, size.width - 40) / t.width,
        Math.max(1, size.height - 40) / t.height,
      );

  function onKeyDown(ev: React.KeyboardEvent<HTMLDivElement>) {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      ev.preventDefault();
      ev.stopPropagation();
      step(ev.key === "ArrowLeft" ? -1 : 1);
    }
  }
  return {
    t,
    close,
    preview,
    stage,
    index,
    modal,
    appearance,
    actual,
    scale,
    step,
    setAppearance,
    onKeyDown,
    toggleScale: () => setActual((v) => !v),
    insertPage: () => insert(t.id, appearance),
  };
}
