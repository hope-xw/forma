// Logical keys and focus ownership are sufficient to resolve shortcuts. The
// browser adapter decides how the DOM target maps to these focus categories.
export interface EditorKey {
  key: string;
  code: string;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  isComposing: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
}

function shiftOnly(input: EditorKey) {
  return input.shiftKey && !input.altKey && !input.metaKey && !input.ctrlKey;
}

export function isLayoutGuidesKey(key: EditorKey) {
  return (
    key.ctrlKey &&
    !key.metaKey &&
    !key.altKey &&
    !key.shiftKey &&
    key.code === "KeyG"
  );
}

export function workspaceShortcut(
  key: EditorKey,
  focus: {
    modal: boolean;
    editingText: boolean;
    editingLayer: boolean;
  },
) {
  if (focus.modal || key.isComposing || key.defaultPrevented) return;
  const command = key.metaKey || key.ctrlKey;
  if (key.key === "F6" && !command && !key.altKey)
    return key.shiftKey ? "focusPrevious" : "focusNext";
  if (key.repeat) return;
  if (command && !key.altKey && key.code === "Backslash") return "panels";
  if (focus.editingText) return;
  if (shiftOnly(key)) {
    switch (key.code) {
      case "KeyE":
        return "inspector";
      case "KeyD":
        return "devMode";
      case "KeyO":
        return "outline";
      case "KeyC":
        return "comments";
    }
  }
  if (command && !key.altKey) {
    if (key.code === "KeyS") return key.shiftKey ? "saveAs" : "save";
    if (key.shiftKey) return key.code === "KeyE" ? "batchExport" : undefined;
    if (key.key === "Enter" && !focus.editingLayer) return "agent";
    if (key.code === "Quote") return "pixelGrid";
    if (key.metaKey && !key.ctrlKey && key.code === "KeyY") return "outline";
    if (isLayoutGuidesKey(key)) return "layoutGuides";
  }
  if (key.altKey && !command && !key.shiftKey) {
    switch (key.code) {
      case "Digit1":
        return "layers";
      case "Digit2":
        return "assets";
      case "Digit3":
        return "libraries";
    }
  }
}

export function canvasShortcut(
  key: EditorKey,
  focus: {
    modal: boolean;
    menu: boolean;
    editingText: boolean;
    spaceOwned: boolean;
  },
) {
  if (focus.modal || key.isComposing || key.defaultPrevented) return;
  if (
    key.code === "KeyM" &&
    shiftOnly(key) &&
    !key.repeat &&
    !focus.editingText &&
    !focus.menu
  )
    return "minimap";
  if (key.code === "Space" && !focus.spaceOwned && !focus.editingText)
    return "pan";
  if (key.key === "Escape") return "escape";
}
