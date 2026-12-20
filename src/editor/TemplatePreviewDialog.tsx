import { ChevronLeft, ChevronRight, Plus, X } from "./icons";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createBuiltinTemplate,
  type Appearance,
} from "../design-system/catalog";
import type { KitTemplateMeta } from "../design-system/kit-builder";
import { transact } from "../domain/commands";
import { createStarter } from "../domain/seed";
import { AssetPreview } from "./AssetPreview";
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

export function TemplatePreviewDialog({
  templates,
  initialIndex,
  initialAppearance,
  close,
  insert,
}: {
  templates: readonly KitTemplateMeta[];
  initialIndex: number;
  initialAppearance: Appearance;
  close: () => void;
  insert: (id: string, appearance: Appearance) => void;
}) {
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
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) close();
      }}
    >
      <div
        className="template-dialog"
        ref={modal}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="页面预览"
        onKeyDown={(ev) => {
          if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
            ev.preventDefault();
            ev.stopPropagation();
            step(ev.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className="template-preview-bar">
          <div className="template-preview-title" aria-live="polite">
            <strong>{t.name}</strong>
            <span>
              {t.device && t.device + " · "}
              {t.width} × {t.height}
            </span>
          </div>
          {templates.length > 1 && (
            <div className="template-preview-nav">
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="上一套页面"
                data-tip="上一套页面"
                data-tip-kbd="←"
                onClick={() => step(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {index + 1} / {templates.length}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="下一套页面"
                data-tip="下一套页面"
                data-tip-kbd="→"
                onClick={() => step(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <div
            className="template-preview-switch"
            role="group"
            aria-label="预览外观"
          >
            {(["Light", "Dark"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={appearance === mode}
                onClick={() => setAppearance(mode)}
              >
                {mode === "Light" ? "浅色" : "深色"}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭页面预览"
            data-tip="关闭预览"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        <div
          ref={stage}
          className="template-preview-canvas"
          data-appearance={appearance}
        >
          {preview ? <AssetPreview {...preview} scale={scale} /> : "预览不可用"}
        </div>
        <div className="template-preview-bar">
          <span className="template-preview-description">{t.description}</span>
          <button
            type="button"
            className="template-preview-zoom"
            onClick={() => setActual((v) => !v)}
          >
            {actual ? "适应窗口" : "原始尺寸"}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!preview}
            onClick={() => insert(t.id, appearance)}
          >
            <Plus size={14} />
            插入页面
          </button>
        </div>
      </div>
    </div>
  );
}
