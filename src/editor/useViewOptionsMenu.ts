import { listenAll } from "./events";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export interface CanvasViewOptions {
  showMinimap?: boolean;
  showRulers: boolean;
  showPixelGrid: boolean;
  showLayoutGuides: boolean;
  outlineMode: boolean;
  snapEnabled: boolean;
  showComments: boolean;
}

export interface ViewOptionsMenuProps {
  zoom: number;
  options: CanvasViewOptions;
  onZoomChange(z: number): void;
  onFit(): void;
  onFitSelection(): void;
  onToggleOption(key: keyof CanvasViewOptions): void;
  onToggleUI(): void;
  uiHidden: boolean;
}

export function useViewOptionsMenu({
  zoom,
  options,
  onZoomChange,
  onFit,
  onFitSelection,
  onToggleOption,
  onToggleUI,
  uiHidden,
}: ViewOptionsMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    return listenAll((on) => {
      on(document, "pointerdown", onPointerDown, true);
      on(document, "keydown", onKeyDown, true);
    });
  }, [open]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not(:disabled), button[role="menuitemcheckbox"]:not(:disabled)',
      ) ?? [],
    );
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1 + items.length) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(current - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const pct = Math.round(zoom * 100);
  return {
    chooseZoom(preset: number) {
      onZoomChange(preset);
      setOpen(false);
    },
    fitPage() {
      onFit();
      setOpen(false);
    },
    fitSelection() {
      onFitSelection();
      setOpen(false);
    },
    togglePanels() {
      onToggleUI();
      setOpen(false);
    },

    zoom,
    options,
    onZoomChange,
    onFit,
    onFitSelection,
    onToggleOption,
    onToggleUI,
    uiHidden,
    open,
    setOpen,
    rootRef,
    triggerRef,
    menuRef,
    handleMenuKeyDown,
    pct,
  };
}
