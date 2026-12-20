import { listen } from "./events";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { useAnchoredPopover } from "./useAnchoredPopover";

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

export interface SliderFieldConfig {
  key: "density" | "radiusScale" | "saturation" | "primaryHueShift";
  label: string;
  min: number;
  max: number;
  step: number;
  tip: string;
  desc: string;
  format: (value: number) => string;
}

function sameSliderValues(a: StyleSliderValues, b: StyleSliderValues): boolean {
  return (
    a.density === b.density &&
    a.radiusScale === b.radiusScale &&
    a.saturation === b.saturation &&
    a.primaryHueShift === b.primaryHueShift &&
    a.fontMood === b.fontMood
  );
}

export function useStyleSlidersPopover({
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
    return listen(window, "keydown", onWindowKeyDown);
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
  function handleSliderKeys(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    }
  }
  function commitSliders() {
    draggingRef.current = false;
    dirtySinceDownRef.current = false;
    onCommit(draftRef.current);
  }
  return {
    handleSliderKeys,
    commitSliders,
    disabled,
    targetLabel,
    onClose,
    popoverRef,
    draft,
    onDragPointerDown,
    handleSliderPointerDown,
    handleSliderChange,
    handleSliderPointerEnd,
    handleSliderPointerCancel,
    handleSliderKeyUp,
    handleMoodSelect,
    handleReset,
    isDefault,
  };
}
