import { useEditorPort } from "./useEditorPort";
import { FileColorContext, type PaintChannel } from "./color-context";
import { convertColor } from "../domain/color-profile";

import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  hexToHsv,
  hsvToHex,
  hexToRgb,
  hexToHsl,
  parseColorInput,
  type HSV,
} from "../domain/color";
import {
  PopoverDocumentSessionContext,
  PopoverSurfaceContext,
  useAnchoredPopover,
} from "./useAnchoredPopover";
import { useModalDialog } from "./useModalDialog";

export interface Props {
  onCancelPreview?(): void;
  label: string;
  inlineLabels?: { hex: string; alpha: string };
  prefixHex?: boolean;
  color: string;
  alpha?: number;
  allowAlpha?: boolean;
  mixedColor?: boolean;
  mixedAlpha?: boolean;
  contrastAgainst?: string;
  onChange(color: string, alpha: number, channel: PaintChannel): void;
  onPreview?(color: string, alpha: number, channel: PaintChannel): void;
  palette?: string[] | (() => string[]);
  disabled?: boolean;
  previewDisabled?: boolean;
}

export function useColorField({
  label,
  inlineLabels,
  prefixHex = false,
  color,
  alpha = 1,
  allowAlpha = true,
  mixedColor = false,
  mixedAlpha = false,
  contrastAgainst,
  onChange,
  onPreview,
  onCancelPreview,
  palette = [],
  disabled: controlDisabled,
  previewDisabled = false,
}: Props) {
  const disabled = Boolean(controlDisabled || previewDisabled);
  const profile = useContext(FileColorContext);
  const [fallbackBg, setFallbackBg] = useState<"#ffffff" | "#1e1e1e">(() =>
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark"
      ? "#1e1e1e"
      : "#ffffff",
  );
  const effectiveContrastBg =
    contrastAgainst && /^#[0-9a-f]{6}$/i.test(contrastAgainst)
      ? contrastAgainst
      : fallbackBg;
  const formatHex = (hex: string) => hex.slice(prefixHex ? 0 : 1).toUpperCase();
  const displayHex = mixedColor ? "" : formatHex(color);
  const [inline, setInline] = useState(displayHex);
  const [badHex, setBadHex] = useState(false);
  const hexHint = allowAlpha
    ? "输入十六进制色值，如 2277CC 或 2277CC80，按 Esc 恢复"
    : "输入十六进制色值，如 2277CC，按 Esc 恢复";
  const [alphaDraft, setAlphaDraft] = useState(
    mixedAlpha ? "" : String(Math.round(alpha * 100)),
  );
  const [session, setSession] = useState<number | null>(null),
    [draft, setDraft] = useState(color),
    [opacity, setOpacity] = useState(alpha),
    [hsv, setHsv] = useState(() => hexToHsv(color)),
    [model, setModel] = useState<"HEX" | "RGB" | "HSL" | "HSB" | "CSS">("HEX"),
    [input, setInput] = useState(color),
    [invalid, setInvalid] = useState(false);
  const surfaceActive = useContext(PopoverSurfaceContext);
  const surfaceActiveRef = useRef(surfaceActive);
  const docSession = useContext(PopoverDocumentSessionContext);
  const docSessionRef = useRef(docSession);
  const blockedRef = useRef(disabled);
  const open =
    session !== null &&
    surfaceActive &&
    !disabled &&
    docSessionRef.current === docSession;
  const openRef = useRef(false);
  const pickerSessionRef = useRef(0);
  useLayoutEffect(() => {
    const documentChanged = docSessionRef.current !== docSession;
    docSessionRef.current = docSession;
    openRef.current = open;
    surfaceActiveRef.current = surfaceActive;
    if (documentChanged || (!open && session !== null)) {
      pickerSessionRef.current++;
      if (documentChanged) releaseSlider();
      setSession(null);
    }
    return () => {
      openRef.current = false;
    };
  }, [open, surfaceActive, session, docSession]);
  const closePicker = () => {
    pickerSessionRef.current++;
    openRef.current = false;
    setSession(null);
  };
  const modal = useModalDialog(open, closePicker, true, {
    restoreFocus: false,
  });
  const currentField = () =>
    docSession === docSessionRef.current &&
    surfaceActiveRef.current &&
    !blockedRef.current;
  const currentPicker = () =>
    currentField() &&
    openRef.current &&
    session === pickerSessionRef.current &&
    Boolean(modal.current?.isConnected);
  function inPicker<E>(handler: (event: E) => void) {
    return (event: E) => {
      if (currentPicker()) handler(event);
    };
  }
  const button = useRef<HTMLButtonElement>(null);
  const { onDragPointerDown } = useAnchoredPopover({
    open,
    triggerRef: button,
    popoverRef: modal,
    preferredSide: "left",
    draggable: true,
    onClose: closePicker,
  });
  const sliderDragging = useRef<{
    pointerId: number;
    target: HTMLElement;
    channel: "color" | "alpha";
    color: string;
    alpha: number;
    hsv: HSV;
  } | null>(null);
  const releaseSlider = () => {
    const drag = sliderDragging.current;
    sliderDragging.current = null;
    if (drag?.target.hasPointerCapture(drag.pointerId))
      drag.target.releasePointerCapture(drag.pointerId);
    return drag;
  };
  const cancelRef = useRef(onCancelPreview);
  useLayoutEffect(() => {
    cancelRef.current = onCancelPreview;
    blockedRef.current = disabled;
    if (disabled) releaseSlider();
  }, [disabled, onCancelPreview]);
  const cancelSlider = () => {
    if (releaseSlider() && !blockedRef.current) cancelRef.current?.();
  };
  useEffect(() => {
    if (open) return cancelSlider;
  }, [open]);
  const latest = useRef({ color: draft, alpha: opacity });
  latest.current = { color: draft, alpha: opacity };
  useLayoutEffect(() => {
    setInline(displayHex);
    setBadHex(false);
    setDraft(color);
    setOpacity(alpha);
    setAlphaDraft(mixedAlpha ? "" : String(Math.round(alpha * 100)));
    setHsv(hexToHsv(color));
  }, [color, alpha, displayHex, mixedAlpha, open, docSession]);
  const displayValue = mixedColor
    ? ""
    : model === "HEX"
      ? draft.slice(1).toUpperCase()
      : model === "RGB"
        ? hexToRgb(draft).join(", ")
        : model === "HSL"
          ? hexToHsl(draft).join(", ")
          : model === "HSB"
            ? `${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%`
            : opacity < 1
              ? `rgba(${hexToRgb(draft).join(", ")}, ${Math.round(opacity * 100) / 100})`
              : `rgb(${hexToRgb(draft).join(", ")})`;
  useLayoutEffect(() => {
    setInput(displayValue);
    setInvalid(false);
  }, [displayValue, model, open]);
  const change = (
    hex: string,
    a = opacity,
    commit = true,
    channel: PaintChannel = "color",
  ) => {
    if (!currentField()) return;
    setDraft(hex);
    setOpacity(a);
    setAlphaDraft(String(Math.round(a * 100)));
    latest.current = { color: hex, alpha: a };
    if (commit) onChange(hex, a, channel);
    else onPreview?.(hex, a, channel);
  };
  const beginSlider = (
    ev: PointerEvent<HTMLElement>,
    channel: "color" | "alpha",
  ) => {
    if (sliderDragging.current || blockedRef.current) return false;
    sliderDragging.current = {
      pointerId: ev.pointerId,
      target: ev.currentTarget,
      channel,
      color: draft,
      alpha: opacity,
      hsv,
    };
    ev.currentTarget.setPointerCapture(ev.pointerId);
    return true;
  };
  const isDragging = (ev: PointerEvent<HTMLElement>) =>
    sliderDragging.current?.target === ev.currentTarget &&
    sliderDragging.current.pointerId === ev.pointerId;
  const finishSlider = (ev: PointerEvent<HTMLElement>) => {
    if (!isDragging(ev)) return;
    const drag = releaseSlider()!;
    if (!blockedRef.current)
      onChange(latest.current.color, latest.current.alpha, drag.channel);
  };
  const interruptSlider = (ev: PointerEvent<HTMLElement>) => {
    if (!isDragging(ev)) return;
    const drag = sliderDragging.current!;
    cancelSlider();
    setDraft(drag.color);
    setOpacity(drag.alpha);
    setAlphaDraft(mixedAlpha ? "" : String(Math.round(drag.alpha * 100)));
    setHsv(drag.hsv);
  };
  const sliderEndEvents = {
    onPointerUp: inPicker(finishSlider),
    onPointerCancel: inPicker(interruptSlider),
    onLostPointerCapture: inPicker(interruptSlider),
  };
  const storedOpacity = mixedAlpha ? "" : String(Math.round(alpha * 100));
  const commitOpacity = (ev: FocusEvent<HTMLInputElement>) => {
    if (!currentField()) return;
    const raw = ev.currentTarget.value.trim();
    const percent = Number(raw);
    if (
      raw &&
      Number.isInteger(percent) &&
      percent >= 0 &&
      percent <= 100 &&
      !disabled
    ) {
      if (String(percent) !== storedOpacity)
        change(open ? draft : color, percent / 100, true, "alpha");
      ev.currentTarget.value = String(percent);
      setAlphaDraft(String(percent));
    } else {
      ev.currentTarget.value = storedOpacity;
      setAlphaDraft(storedOpacity);
    }
  };
  const opacityKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (
      ev.nativeEvent.isComposing ||
      (ev.key !== "Enter" && ev.key !== "Escape")
    )
      return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.key === "Escape") {
      ev.currentTarget.value = storedOpacity;
      setAlphaDraft(storedOpacity);
    }
    ev.currentTarget.blur();
  };
  const fromHsv = (next: HSV, commit = false) => {
    setHsv(next);
    change(hsvToHex(next), opacity, commit);
  };
  const commitHexAlpha = (value: string) => {
    const match =
      allowAlpha && value.trim().match(/^#?([0-9a-f]{6})([0-9a-f]{2})$/i);
    if (!match) return false;
    const hex = "#" + match[1].toLowerCase();
    setHsv(hexToHsv(hex));
    setInline(formatHex(hex));
    change(hex, parseInt(match[2], 16) / 255, true, "both");
    setInvalid(false);
    return true;
  };
  const commitInput = () => {
    if (input === displayValue) return;
    if ((model === "CSS" || model === "HEX") && commitHexAlpha(input)) return;
    let hex: string | null = null;
    if (model === "HSB") {
      const m = input
        .trim()
        .match(
          /^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%?\s*,\s*(\d+(?:\.\d+)?)%?$/,
        );
      if (m) {
        const h = ((Number(m[1]) % 360) + 360) % 360;
        const s = Math.max(0, Math.min(100, Number(m[2]))) / 100;
        const v = Math.max(0, Math.min(100, Number(m[3]))) / 100;
        hex = hsvToHex({ h, s, v });
      }
    } else if (model === "CSS") {
      const rgbaMatch = input
        .trim()
        .match(
          /^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)(?:\s*[,/]\s*((?:\d+(?:\.\d+)?|\.\d+)%?))?\s*\)$/i,
        );
      if (rgbaMatch) {
        hex = parseColorInput(
          `${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}`,
          "RGB",
        );
        if (hex && rgbaMatch[4]) {
          const rawA = rgbaMatch[4].endsWith("%")
            ? Number(rgbaMatch[4].slice(0, -1)) / 100
            : Number(rgbaMatch[4]);
          if (!Number.isFinite(rawA) || (!allowAlpha && rawA !== 1)) {
            hex = null;
          } else if (allowAlpha) {
            const clampedA = Math.max(0, Math.min(1, rawA));
            setHsv(hexToHsv(hex));
            change(hex, clampedA, true, "both");
            setInvalid(false);
            return;
          }
        }
      } else {
        hex = parseColorInput(input, "HEX");
      }
    } else if (model === "HEX") {
      hex = parseColorInput(input, model);
    } else {
      const raw = input
        .trim()
        .replace(model === "RGB" ? /^rgb\((.*)\)$/i : /^hsl\((.*)\)$/i, "$1")
        .trim();
      const channels = raw.split(/\s*,\s*|\s+/);
      if (
        channels.length === 3 &&
        channels.every((value, index) =>
          (index && model === "HSL"
            ? /^(?:\d+(?:\.\d+)?|\.\d+)%?$/
            : /^(?:\d+(?:\.\d+)?|\.\d+)$/
          ).test(value),
        )
      ) {
        hex = parseColorInput(raw, model);
      }
    }
    setInvalid(!hex);
    if (hex) {
      setHsv(hexToHsv(hex));
      change(hex);
    }
  };
  const { canSampleColor, sampleScreenColor } = useEditorPort("host");
  const canSample = canSampleColor();
  const sample = async () => {
    if (!canSample || !currentPicker()) return;
    try {
      const result = await sampleScreenColor();
      if (!result || !currentPicker()) return;
      const hex = convertColor(result, "srgb", profile);
      setHsv(hexToHsv(hex));
      change(hex);
    } catch {
      /* User cancelled the native picker. */
    }
  };
  const pickerLabel =
    label.endsWith("色") || label.startsWith("选区颜色 ")
      ? `编辑${label}`
      : `编辑${label}颜色`;
  const colorHint = invalid
    ? "格式无效，示例 " +
      {
        HEX: "2277CC",
        RGB: "34, 119, 204",
        HSL: "210, 71%, 47%",
        HSB: "210, 83%, 80%",
        CSS: "rgb(34, 119, 204)",
      }[model]
    : undefined;
  const commitHexDraft = (e: React.FocusEvent<HTMLInputElement>) => {
    if (!currentField()) return;
    setBadHex(false);
    const value = e.currentTarget.value;
    if (value === displayHex || commitHexAlpha(value)) return;
    const hex = parseColorInput(value, "HEX");
    if (hex) {
      onChange(hex, alpha, "color");
      setInline(formatHex(hex));
    } else setInline(displayHex);
  };
  const handleHexKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      const value = e.currentTarget.value.trim();
      if (
        value !== displayHex &&
        !parseColorInput(value, "HEX") &&
        !(allowAlpha && /^#?[a-f\d]{8}$/i.test(value))
      ) {
        setBadHex(true);
        return;
      }
      e.currentTarget.blur();
    }
    if (e.key === "Escape") {
      e.stopPropagation();
      setBadHex(false);
      e.currentTarget.value = displayHex;
      setInline(displayHex);
      e.currentTarget.blur();
    }
  };

  function setSpectrumPosition(event: PointerEvent<HTMLDivElement>) {
    const r = event.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    fromHsv({
      ...hsv,
      s: Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)),
      v: Math.max(0, Math.min(1, 1 - (event.clientY - r.top) / r.height)),
    });
  }
  function beginSpectrum(event: PointerEvent<HTMLDivElement>) {
    if (beginSlider(event, "color")) setSpectrumPosition(event);
  }
  function dragSpectrum(event: PointerEvent<HTMLDivElement>) {
    if (isDragging(event)) setSpectrumPosition(event);
  }
  function handleSpectrumKey(event: KeyboardEvent<HTMLDivElement>) {
    const dx =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const dy = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.01;
    fromHsv(
      {
        ...hsv,
        s: Math.max(0, Math.min(1, hsv.s + dx * step)),
        v: Math.max(0, Math.min(1, hsv.v + dy * step)),
      },
      true,
    );
  }
  function handlePickerFieldKey(event: KeyboardEvent<HTMLInputElement>) {
    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    commitInput();
  }
  function togglePicker() {
    if (open) closePicker();
    else if (currentField()) setSession(++pickerSessionRef.current);
  }
  return {
    state: {
      label,
      inlineLabels,
      color,
      alpha,
      allowAlpha,
      mixedColor,
      mixedAlpha,
      contrastAgainst,
      palette,
      disabled,
      profile,
      effectiveContrastBg,
      displayHex,
      inline,
      badHex,
      hexHint,
      alphaDraft,
      draft,
      opacity,
      hsv,
      model,
      input,
      invalid,
      open,
      sliderEndEvents,
      canSample,
      pickerLabel,
      colorHint,
    },
    actions: {
      editHex(value: string) {
        setInline(value);
        setBadHex(false);
      },

      beginSpectrum,
      dragSpectrum,
      handleSpectrumKey,
      handlePickerFieldKey,
      togglePicker,
      commitHexDraft,
      handleHexKeys,
      setFallbackBg,
      setInline,
      setBadHex,
      setAlphaDraft,
      hueEvents: {
        ...sliderEndEvents,
        onPointerDown: inPicker((ev: PointerEvent<HTMLInputElement>) =>
          beginSlider(ev, "color"),
        ),
        onChange: inPicker((ev: ChangeEvent<HTMLInputElement>) =>
          fromHsv(
            { ...hsv, h: Number(ev.target.value) },
            sliderDragging.current?.target !== ev.currentTarget,
          ),
        ),
      },
      alphaEvents: {
        ...sliderEndEvents,
        onPointerDown: inPicker((ev: PointerEvent<HTMLInputElement>) =>
          beginSlider(ev, "alpha"),
        ),
        onChange: inPicker((ev: ChangeEvent<HTMLInputElement>) =>
          change(
            draft,
            Number(ev.target.value) / 100,
            sliderDragging.current?.target !== ev.currentTarget,
            "alpha",
          ),
        ),
      },
      selectModel: inPicker((ev: ChangeEvent<HTMLSelectElement>) => {
        setModel(ev.target.value as typeof model);
        setInvalid(false);
      }),
      editInput: inPicker((ev: ChangeEvent<HTMLInputElement>) => {
        setInvalid(false);
        setInput(ev.target.value);
      }),
      chooseSwatch: (hex: string) =>
        inPicker(() => {
          setHsv(hexToHsv(hex));
          change(hex);
        }),
      closePicker,
      inPicker,
      onDragPointerDown,
      commitOpacity,
      opacityKeyDown,
      commitInput,
      sample,
    },
    refs: { modal, button },
  };
}
