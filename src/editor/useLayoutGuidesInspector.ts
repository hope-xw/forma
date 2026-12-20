import type { PaintChannel } from "./color-context";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DesignNode, LayoutGuide } from "../domain/node";

export interface LayoutGuidesInspectorProps {
  node: DesignNode;
  locked: boolean;
  previewBlocked?: boolean;
  onChange(guides: NonNullable<DesignNode["style"]["layoutGuides"]>): void;
}

export const MAX_GUIDES = 16;

function createDefaultGuide(): LayoutGuide {
  return {
    id: crypto.randomUUID(),
    kind: "columns",
    visible: true,
    color: "#F24822",
    opacity: 0.12,
    size: 8,
    count: 12,
    gutter: 16,
    offset: 16,
    alignment: "stretch",
  };
}

export type GuideNumberInputProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled: boolean;
  onCommit(value: number): void;
  "aria-label": string;
};
export function useGuideNumberInput({
  value,
  min,
  max,
  step = 0.01,
  disabled,
  onCommit,
  ...props
}: GuideNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    if (disabled) setDraft(null);
  }, [disabled]);
  function handleGuideKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (
      ev.nativeEvent.isComposing ||
      (ev.key !== "Enter" && ev.key !== "Escape")
    )
      return;
    ev.preventDefault();
    ev.stopPropagation();
    cancelled.current = ev.key === "Escape";
    if (cancelled.current) setDraft(null);
    ev.currentTarget.blur();
  }
  function finishGuide() {
    const raw = draft?.trim();
    setDraft(null);
    if (cancelled.current || disabled || !raw) {
      cancelled.current = false;
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const rounded =
      step === 1 ? Math.round(parsed) : Math.round(parsed * 100) / 100;
    const next = Math.min(max, Math.max(min, rounded));
    if (next !== value) onCommit(next);
  }
  return {
    handleGuideKey,
    finishGuide,
    value,
    min,
    max,
    step,
    disabled,
    props,
    draft,
    setDraft,
  };
}

export function useLayoutGuidesInspector({
  node,
  locked: layerLocked,
  previewBlocked = false,
  onChange,
}: LayoutGuidesInspectorProps) {
  const locked = layerLocked || previewBlocked;
  const guides = node.style.layoutGuides ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const newGuideId = useRef<string | null>(null);
  const expandedCard = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!expandedId || newGuideId.current !== expandedId) return;
    newGuideId.current = null;
    const card = expandedCard.current;
    const count = card?.querySelector<HTMLInputElement>(".fp-guide-grid input");
    count?.focus({ preventScroll: true });
    count?.select();
    card?.scrollIntoView?.({ block: "nearest" });
  }, [expandedId]);

  const canAdd = !locked && guides.length < MAX_GUIDES;

  const updateGuide = (id: string, patch: Partial<LayoutGuide>) => {
    if (locked) return;
    onChange(guides.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const addGuide = () => {
    if (!canAdd) return;
    const next = createDefaultGuide();
    onChange([...guides, next]);
    newGuideId.current = next.id;
    setExpandedId(next.id);
  };

  const removeGuide = (id: string) => {
    if (locked) return;
    onChange(guides.filter((g) => g.id !== id));
    if (expandedId === id) setExpandedId(null);
  };
  return {
    changeKind(id: string, kind: LayoutGuide["kind"]) {
      updateGuide(id, { kind });
    },
    changePaint(
      id: string,
      hex: string,
      opacity: number,
      channel: PaintChannel,
    ) {
      const color = hex.toUpperCase();
      updateGuide(id, {
        ...(channel === "alpha" ? {} : { color }),
        ...(channel === "color" ? {} : { opacity }),
      });
    },

    layerLocked,
    previewBlocked,
    locked,
    guides,
    expandedId,
    setExpandedId,
    expandedCard,
    canAdd,
    updateGuide,
    addGuide,
    removeGuide,
  };
}
