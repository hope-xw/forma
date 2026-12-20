import { listen } from "./events";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { CanvasTouchPin } from "../application/canvas-pins";

export interface CanvasPinOverlayProps {
  pins: readonly CanvasTouchPin[];
  activePinId: string | null;
  toolActive: boolean;
  busy?: boolean;
  error?: string;
  canvasToScreen: (cx: number, cy: number) => { x: number; y: number };
  screenToCanvas: (sx: number, sy: number) => { x: number; y: number };
  onAddPin: (input: {
    canvasX: number;
    canvasY: number;
    region?: { x: number; y: number; width: number; height: number };
  }) => void;
  onSelectPin: (pinId: string | null) => void;
  onUpdatePinPrompt: (pinId: string, prompt: string) => void;
  onRemovePin: (pinId: string) => void;
  onSubmitPins: (pins: readonly CanvasTouchPin[]) => void;
  onClearPins: () => void;
  onExitPinMode: () => void;
}

interface DragDraft {
  pointerId: number;
  startSx: number;
  startSy: number;
  currentSx: number;
  currentSy: number;
}

const DRAG_REGION_THRESHOLD_PX = 12;

export function useCanvasPinOverlay({
  pins,
  activePinId,
  toolActive,
  busy = false,
  error,
  canvasToScreen,
  screenToCanvas,
  onAddPin,
  onSelectPin,
  onUpdatePinPrompt,
  onRemovePin,
  onSubmitPins,
  onClearPins,
  onExitPinMode,
}: CanvasPinOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [drag, setDrag] = useState<DragDraft | null>(null);

  const activePin = activePinId
    ? (pins.find((pin) => pin.id === activePinId) ?? null)
    : null;

  useEffect(() => {
    if (activePin && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [activePin?.id]);

  useEffect(() => {
    if (!toolActive && !activePinId) return;
    const onWindowKeyDown = (ev: KeyboardEvent) => {
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      if (activePinId) {
        onSelectPin(null);
      } else if (toolActive) {
        onExitPinMode();
      }
    };
    return listen(window, "keydown", onWindowKeyDown);
  }, [toolActive, activePinId, onSelectPin, onExitPinMode]);

  if (!toolActive && pins.length === 0) return null;

  const localScreenPoint = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left ?? 0),
      y: clientY - (rect?.top ?? 0),
    };
  };

  const handlePointerDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (!toolActive || busy || ev.button !== 0) return;
    if (ev.target !== ev.currentTarget) return;
    ev.stopPropagation();
    const pt = localScreenPoint(ev.clientX, ev.clientY);
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    setDrag({
      pointerId: ev.pointerId,
      startSx: pt.x,
      startSy: pt.y,
      currentSx: pt.x,
      currentSy: pt.y,
    });
  };

  const handlePointerMove = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const pt = localScreenPoint(ev.clientX, ev.clientY);
    setDrag((prev) =>
      prev && prev.pointerId === ev.pointerId
        ? { ...prev, currentSx: pt.x, currentSy: pt.y }
        : prev,
    );
  };

  const handlePointerUp = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const pt = localScreenPoint(ev.clientX, ev.clientY);
    const dx = pt.x - drag.startSx;
    const dy = pt.y - drag.startSy;
    const dist = Math.hypot(dx, dy);
    const startCanvas = screenToCanvas(drag.startSx, drag.startSy);
    setDrag(null);
    ev.currentTarget.releasePointerCapture?.(ev.pointerId);

    if (dist >= DRAG_REGION_THRESHOLD_PX) {
      const endCanvas = screenToCanvas(pt.x, pt.y);
      const x = Math.min(startCanvas.x, endCanvas.x);
      const y = Math.min(startCanvas.y, endCanvas.y);
      const width = Math.abs(endCanvas.x - startCanvas.x);
      const height = Math.abs(endCanvas.y - startCanvas.y);
      onAddPin({
        canvasX: x + width / 2,
        canvasY: y + height / 2,
        region: { x, y, width, height },
      });
    } else {
      onAddPin({
        canvasX: startCanvas.x,
        canvasY: startCanvas.y,
      });
    }
  };

  const handlePointerCancel = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (drag && ev.pointerId === drag.pointerId) {
      setDrag(null);
    }
  };

  const stopBubbleKeyDown = (ev: ReactKeyboardEvent<HTMLElement>) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      onSelectPin(null);
      return;
    }
    ev.stopPropagation();
  };

  const draftRect =
    drag &&
    Math.hypot(drag.currentSx - drag.startSx, drag.currentSy - drag.startSy) >=
      DRAG_REGION_THRESHOLD_PX
      ? {
          left: Math.min(drag.startSx, drag.currentSx),
          top: Math.min(drag.startSy, drag.currentSy),
          width: Math.abs(drag.currentSx - drag.startSx),
          height: Math.abs(drag.currentSy - drag.startSy),
        }
      : null;

  const activeScreen = activePin
    ? canvasToScreen(activePin.canvasX, activePin.canvasY)
    : null;
  return {
    pins,
    activePinId,
    toolActive,
    busy,
    error,
    canvasToScreen,
    onSelectPin,
    onUpdatePinPrompt,
    onRemovePin,
    onSubmitPins,
    onClearPins,
    onExitPinMode,
    overlayRef,
    textareaRef,
    activePin,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    stopBubbleKeyDown,
    draftRect,
    activeScreen,
  };
}
