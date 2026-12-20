// A hidden file may remain mounted for background work. Its dialogs cannot
// trap focus or suppress another file's keys.
function activeModals(owner: Document) {
  return Array.from(owner.querySelectorAll('[aria-modal="true"]')).filter(
    (dialog) => !dialog.closest("[hidden], [inert]"),
  );
}

export function hasActiveModal(owner: Document, ignorePickers = false) {
  return activeModals(owner).some(
    (dialog) =>
      !ignorePickers ||
      !(dialog.matches(".color-popover") || dialog.matches(".binding-popover")),
  );
}

export function topActiveModal(owner: Document) {
  return activeModals(owner).at(-1);
}
