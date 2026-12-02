import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Check, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useAnchoredPopover } from "./useAnchoredPopover";
import "./agent-wave-a.css";

export type FontMood = "modern" | "editorial" | "mono" | "playful";

export interface StyleSliderValues {
  density: number;
  radiusScale: number;
  saturation: number;
  primaryHueShift: number;
  fontMood: FontMood;
}

export const DEFAULT_STYLE_SLIDER_VALUES: StyleSliderValues = {
  density: 1,
  radiusScale: 1,
  saturation: 1,
  primaryHueShift: 0,
  fontMood: "modern",
};

export interface StyleSlidersPopoverProps {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  values: StyleSliderValues;
  preferredSide?: "left" | "bottom";
  disabled?: boolean;
  targetLabel?: string;
  onPreview?: (nextValues: StyleSliderValues) => void;
  onCancelPreview?: () => void;
  onCommit: (nextValues: StyleSliderValues) => void;
  onReset: () => void;
  onClose: () => void;
}

interface SliderFieldConfig {
  key: "density" | "radiusScale" | "saturation" | "primaryHueShift";
  label: string;
  min: number;
  max: number;
  step: number;
  tip: string;
  desc: string;
  format: (value: number) => string;
}

const SLIDER_FIELDS: readonly SliderFieldConfig[] = [
  {
    key: "density",
    label: "留白密度",
    min: 0.6,
    max: 1.5,
    step: 0.05,
    tip: "留白密度",
    desc: "等比缩放非锁定容器的内边距与子项间距（0.6×–1.5×）",
    format: (v) => `${v.toFixed(2)}×`,
  },
  {
    key: "radiusScale",
    label: "圆角曲率",
    min: 0,
    max: 2.0,
    step: 0.05,
    tip: "圆角曲率",
    desc: "统一放大或收紧画板内容器与卡片圆角（0–2.0×）",
    format: (v) => `${v.toFixed(2)}×`,
  },
  {
    key: "saturation",
    label: "色彩饱和度",
    min: 0.3,
    max: 1.4,
    step: 0.05,
    tip: "色彩饱和度",
    desc: "实时调节色板与非实例填充色彩鲜艳度（0.3×–1.4×）",
    format: (v) => `${v.toFixed(2)}×`,
  },
  {
    key: "primaryHueShift",
    label: "主色倾向",
    min: -180,
    max: 180,
    step: 5,
    tip: "主色倾向",
    desc: "围绕色相环旋转主强调色与关联色板（-180° 至 +180°）",
    format: (v) => `${v > 0 ? "+" : ""}${Math.round(v)}°`,
  },
];

export const FONT_MOOD_OPTIONS: readonly {
  id: FontMood;
  label: string;
  desc: string;
}[] = [
  {
    id: "modern",
    label: "现代无衬线",
    desc: "清晰利落的 Inter / PingFang SC 几何无衬线气质",
  },
  {
    id: "editorial",
    label: "衬线精排",
    desc: "适合杂志、刊物与品牌叙事的衬线排版气质",
  },
  {
    id: "mono",
    label: "等宽工程",
    desc: "强调数据精度与技术感的等宽工程字体气质",
  },
  {
    id: "playful",
    label: "圆润展示",
    desc: "更具亲和力与消费级活力的圆润展示字体气质",
  },
];

function sameSliderValues(a: StyleSliderValues, b: StyleSliderValues): boolean {
  return (
    a.density === b.density &&
    a.radiusScale === b.radiusScale &&
    a.saturation === b.saturation &&
    a.primaryHueShift === b.primaryHueShift &&
    a.fontMood === b.fontMood
  );
}

/** Anchored floating popover for real-time visual style sliders and font mood switching. */
export function StyleSlidersPopover({
  open,
  triggerRef,
  values,
  preferredSide = "left",
  disabled = false,
  targetLabel,
  onPreview,
  onCancelPreview,
  onCommit,
  onReset,
  onClose,
}: StyleSlidersPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState<StyleSliderValues>(values);
  const draftRef = useRef<StyleSliderValues>(values);
  const draggingRef = useRef(false);
  const dirtySinceDownRef = useRef(false);

  useLayoutEffect(() => {
    if (!open) {
      draggingRef.current = false;
      dirtySinceDownRef.current = false;
    }
    if (!draggingRef.current) {
      setDraft(values);
      draftRef.current = values;
    }
  }, [values, open]);

  useEffect(() => {
    if (!open) return;
    popoverRef.current?.focus({ preventScroll: true });
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [open, onClose]);

  const { onDragPointerDown } = useAnchoredPopover({
    open,
    triggerRef,
    popoverRef,
    preferredSide,
    gap: 8,
    padding: 12,
    draggable: true,
    onClose,
  });

  if (!open) return null;

  const commitIfDirty = () => {
    if (dirtySinceDownRef.current) {
      dirtySinceDownRef.current = false;
      onCommit(draftRef.current);
    }
  };

  const handleSliderPointerDown = () => {
    if (disabled) return;
    draggingRef.current = true;
    dirtySinceDownRef.current = false;
  };

  const handleSliderChange = (
    key: SliderFieldConfig["key"],
    rawValue: string,
  ) => {
    if (disabled) return;
    const numeric = Number(rawValue);
    if (!Number.isFinite(numeric)) return;
    const next: StyleSliderValues = { ...draftRef.current, [key]: numeric };
    draftRef.current = next;
    setDraft(next);
    dirtySinceDownRef.current = true;
    onPreview?.(next);
  };

  const handleSliderPointerEnd = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    commitIfDirty();
  };

  const handleSliderPointerCancel = () => {
    if (!draggingRef.current && !dirtySinceDownRef.current) return;
    draggingRef.current = false;
    dirtySinceDownRef.current = false;
    draftRef.current = values;
    setDraft(values);
    onCancelPreview?.();
  };

  const handleSliderKeyUp = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "Home" ||
      e.key === "End" ||
      e.key === "PageUp" ||
      e.key === "PageDown"
    ) {
      commitIfDirty();
    }
  };

  const handleMoodSelect = (mood: FontMood) => {
    if (disabled) return;
    const next: StyleSliderValues = { ...draftRef.current, fontMood: mood };
    draftRef.current = next;
    setDraft(next);
    dirtySinceDownRef.current = false;
    onPreview?.(next);
    onCommit(next);
  };

  const handleReset = () => {
    if (disabled) return;
    draggingRef.current = false;
    dirtySinceDownRef.current = false;
    setDraft(DEFAULT_STYLE_SLIDER_VALUES);
    draftRef.current = DEFAULT_STYLE_SLIDER_VALUES;
    onReset();
    popoverRef.current?.focus({ preventScroll: true });
  };

  const isDefault = sameSliderValues(draft, DEFAULT_STYLE_SLIDER_VALUES);

  const popoverNode = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="动态视觉风格滑块"
      aria-modal="false"
      tabIndex={-1}
      className="wave-style-popover"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className="wave-style-popover-head"
        onPointerDown={onDragPointerDown}
      >
        <div className="wave-style-popover-title">
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>风格调参</span>
          {targetLabel && (
            <span className="wave-style-target-pill" title={targetLabel}>
              {targetLabel}
            </span>
          )}
        </div>
        <div className="wave-style-popover-head-actions">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={disabled || isDefault}
            aria-label="重置风格滑块"
            title="重置默认风格"
            data-tip="重置默认风格"
            data-tip-desc="恢复 1.0× 留白密度、圆角、饱和度与现代无衬线字体"
            data-tip-side="top"
            onClick={handleReset}
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭风格滑块面板"
            title="关闭"
            data-tip="关闭"
            data-tip-kbd="Esc"
            data-tip-desc="收起视觉风格滑块浮层"
            data-tip-side="top"
            onClick={onClose}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="wave-style-popover-body">
        {SLIDER_FIELDS.map((field) => {
          const val = draft[field.key];
          return (
            <div key={field.key} className="wave-slider-row">
              <div className="wave-slider-label-row">
                <label
                  className="wave-slider-label"
                  htmlFor={`wave-slider-${field.key}`}
                >
                  {field.label}
                </label>
                <span className="wave-slider-value">{field.format(val)}</span>
              </div>
              <input
                id={`wave-slider-${field.key}`}
                type="range"
                className="wave-slider-range"
                min={field.min}
                max={field.max}
                step={field.step}
                value={val}
                disabled={disabled}
                aria-label={field.label}
                data-tip={field.tip}
                data-tip-desc={field.desc}
                data-tip-side="left"
                onPointerDown={handleSliderPointerDown}
                onChange={(e) => handleSliderChange(field.key, e.target.value)}
                onPointerUp={handleSliderPointerEnd}
                onPointerCancel={handleSliderPointerCancel}
                onKeyUp={handleSliderKeyUp}
                onBlur={handleSliderPointerEnd}
              />
            </div>
          );
        })}

        <div className="wave-mood-section">
          <div className="wave-slider-label-row">
            <span className="wave-slider-label">排版风格</span>
            <span className="wave-slider-value">
              {FONT_MOOD_OPTIONS.find((m) => m.id === draft.fontMood)?.label}
            </span>
          </div>
          <div
            className="wave-mood-group"
            role="radiogroup"
            aria-label="排版风格"
          >
            {FONT_MOOD_OPTIONS.map((mood) => {
              const active = draft.fontMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`排版风格：${mood.label}`}
                  title={mood.desc}
                  data-tip={mood.label}
                  data-tip-desc={mood.desc}
                  data-tip-side="top"
                  disabled={disabled}
                  className={`wave-mood-pill ${active ? "is-active" : ""}`}
                  onClick={() => handleMoodSelect(mood.id)}
                >
                  {mood.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="wave-style-popover-foot">
        <span className="wave-style-foot-hint">松手自动单步撤销提交</span>
        <button
          type="button"
          className="wave-btn-primary is-purple wave-btn-sm"
          disabled={disabled}
          aria-label="应用当前视觉风格"
          title="应用并提交风格变更"
          data-tip="应用到画布"
          data-tip-desc="将当前滑块参数原子提交为一步历史记录"
          data-tip-side="top"
          onClick={() => {
            draggingRef.current = false;
            dirtySinceDownRef.current = false;
            onCommit(draftRef.current);
          }}
        >
          <Check size={12} />
          应用
        </button>
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(popoverNode, document.body)
    : popoverNode;
}
