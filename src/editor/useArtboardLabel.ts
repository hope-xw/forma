import {
  useRef,
  useEffect,
  type PointerEvent as ReactPointerEvent,
} from "react";

export const roleNames = {
  frame: "画板",
  section: "分区",
  "component-set": "组件集",
  component: "主组件",
  instance: "组件实例",
};

export interface ArtboardLabelProps {
  labelRole?: keyof typeof roleNames;
  devStatus?: "ready" | "completed";
  maxWidth?: number;
  nodeId: string;
  name: string;
  width: number;
  height: number;
  left: number;
  top: number;
  selected: boolean;
  locked: boolean;
  interactive: boolean;
  renaming: boolean;
  onSelect?(nodeId: string, add: boolean): void;
  onBeginDrag(event: ReactPointerEvent<HTMLElement>, nodeId: string): void;
  onHoverChange?(nodeId: string | null): void;
  onStartRename(nodeId: string): void;
  onCommitRename(nodeId: string, nextName: string): void;
  onCancelRename(): void;
}

export function useArtboardLabelEditor({
  nodeId,
  name,
  locked,
  onCommitRename,
  onCancelRename,
}: ArtboardLabelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const pendingBlurCommitRef = useRef(false);
  const doneRef = useRef(false);

  function finish(value?: string) {
    if (doneRef.current) return;
    doneRef.current = true;
    pendingBlurCommitRef.current = false;
    const nextName = value?.trim();
    if (!locked && nextName && nextName !== name)
      onCommitRename(nodeId, nextName);
    else onCancelRename();
  }
  useEffect(() => {
    const input = inputRef.current;
    input?.focus({ preventScroll: true });
    input?.select();
    return () => {
      if (composingRef.current) doneRef.current = true;
    };
  }, []);

  return {
    ref: inputRef,
    onCompositionStart: () => {
      composingRef.current = true;
    },
    onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement>) => {
      composingRef.current = false;
      if (pendingBlurCommitRef.current) finish(event.currentTarget.value);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      event.stopPropagation();
      if (
        composingRef.current ||
        event.nativeEvent.isComposing ||
        event.keyCode === 229
      )
        return;
      if (event.key === "Escape") {
        event.preventDefault();
        finish();
      } else if (event.key === "Enter") {
        event.preventDefault();
        finish(event.currentTarget.value);
      }
    },
    onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
      if (!composingRef.current) return finish(event.currentTarget.value);
      pendingBlurCommitRef.current = true;
    },
  };
}
export function artboardLabelEvents({
  interactive,
  locked,
  onStartRename,
  onSelect,
  nodeId,
  onBeginDrag,
  onHoverChange,
}: ArtboardLabelProps) {
  return {
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (!interactive || locked) return;
      if (!["Enter", " ", "F2"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "F2") onStartRename(nodeId);
      else onSelect?.(nodeId, event.shiftKey);
    },
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0 || !interactive) return;
      event.stopPropagation();
      if (!locked) onBeginDrag(event, nodeId);
    },
    onDoubleClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive || locked) return;
      event.stopPropagation();
      event.preventDefault();
      onStartRename(nodeId);
    },
    onPointerEnter: () => {
      if (interactive) onHoverChange?.(nodeId);
    },
    onPointerLeave: () => {
      if (interactive) onHoverChange?.(null);
    },
  };
}
