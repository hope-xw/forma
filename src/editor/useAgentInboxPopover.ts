import { useEffect, useRef, useState } from "react";
import { listen } from "./events";

import type { BridgeInboxTask } from "../application/external-bridge";
import { useModalDialog } from "./useModalDialog";

export interface AgentInboxPopoverProps {
  open: boolean;
  onClose(): void;
  connected: boolean;
  tasks: BridgeInboxTask[];
  onOpenIntegrations(): void;
  onPreviewTaskProposal?: (task: BridgeInboxTask) => void;
  onCompleteTask: (taskId: string) => Promise<void>;
  onRejectTask: (taskId: string, reason?: string) => Promise<void>;
}

export function useAgentInboxPopover({
  open,
  onClose,
  connected,
  tasks,
  onOpenIntegrations,
  onPreviewTaskProposal,
  onCompleteTask,
  onRejectTask,
}: AgentInboxPopoverProps) {
  const dialog = useModalDialog(open, onClose, false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const outside = (ev: PointerEvent) => {
      if (
        ev.target instanceof Node &&
        !dialog.current?.contains(ev.target) &&
        !(
          ev.target instanceof Element &&
          ev.target.closest('[aria-expanded="true"][aria-haspopup="dialog"]')
        )
      )
        close.current();
    };
    return listen(document, "pointerdown", outside);
  }, [open, dialog]);
  if (!open) return null;
  return {
    onClose,
    connected,
    tasks,
    openIntegrations() {
      onClose();
      onOpenIntegrations();
    },
    onPreviewTaskProposal,
    onCompleteTask,
    onRejectTask,
    dialog,
  };
}

export type InboxTaskCardProps = Pick<
  AgentInboxPopoverProps,
  "connected" | "onPreviewTaskProposal" | "onCompleteTask" | "onRejectTask"
> & { task: BridgeInboxTask };
export function useInboxTaskCard({
  task,
  connected,
  onPreviewTaskProposal,
  onCompleteTask,
  onRejectTask,
}: InboxTaskCardProps) {
  const [busy, setBusy] = useState<"complete" | "reject" | null>(null);
  const [error, setError] = useState("");
  const time = Date.parse(task.updatedAt);
  const card = useRef<HTMLElement>(null);

  async function respond(action: "complete" | "reject") {
    if (busy || !connected) return;
    // The action button disappears when the response is acknowledged. Keep
    // keyboard focus in this popover so Escape still closes it.
    card.current?.focus({ preventScroll: true });
    setBusy(action);
    setError("");
    try {
      if (action === "complete") await onCompleteTask(task.id);
      else await onRejectTask(task.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }
  return {
    task,
    connected,
    onPreviewTaskProposal,
    busy,
    error,
    time,
    card,
    respond,
  };
}
