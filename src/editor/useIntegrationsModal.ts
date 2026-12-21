import { useEditorPort } from "./useEditorPort";
import { useState } from "react";
import { validateProposal, type Transaction } from "../domain/proposal";
import { extractCreatedRootIds } from "../application/agent-session";
import type { BridgeTabSummary } from "../application/external-bridge";
import type { DesignDocument } from "../domain/document";
import type { PendingAgentProposal } from "./agent/models";
import type {
  ExternalBridgeSnapshot,
  ExternalProposalMeta,
} from "./useExternalAgentSession";
import { useModalDialog } from "./useModalDialog";

export type PendingIntegrationProposal = PendingAgentProposal & {
  proposalId?: string;
  taskId?: string;
  bridgeSource?: ExternalProposalMeta["source"];
};

export interface IntegrationsModalProps {
  open: boolean;
  onClose(): void;
  document: DesignDocument;
  selection: string | null;
  scopeProjectId: string;
  fileKey?: string;
  onPendingProposalChange(proposal: PendingIntegrationProposal): void;
  onSessionActiveChange?(active: boolean): void;
  tabs?: BridgeTabSummary[];
  activeTabId?: string | null;
  onAutoApplyTransaction?: (
    tx: Transaction,
    meta: { proposalId?: string; taskId?: string; summary?: string },
  ) => Promise<void> | void;
  onBridgeSnapshotChange?: (snapshot: ExternalBridgeSnapshot) => void;
}

export function useIntegrationsModal({
  open,
  onClose,
  document,
  selection,
  scopeProjectId,
  fileKey,
  onPendingProposalChange,
  onSessionActiveChange,
  tabs,
  activeTabId,
  onAutoApplyTransaction,
  onBridgeSnapshotChange,
}: IntegrationsModalProps) {
  const dialog = useModalDialog(open, onClose);

  function preview(
    transaction: Transaction,
    source: "external" | "manual",
    meta?: ExternalProposalMeta,
  ) {
    const label =
      source === "external" ? "来自外部工具的设计方案" : "导入的设计方案";
    onPendingProposalChange({
      transaction,
      source,
      scopeProjectId,
      reply: "",
      summary:
        meta?.summary ?? `${label}（${transaction.operations.length} 项改动）`,
      createdRootIds: extractCreatedRootIds(transaction),
      proposalId: meta?.proposalId,
      taskId: meta?.taskId,
      bridgeSource: meta?.source,
    });
  }
  return {
    receiveProposal(tx: Transaction, meta?: ExternalProposalMeta) {
      if (meta?.autoApply && onAutoApplyTransaction)
        return onAutoApplyTransaction(tx, meta);
      preview(tx, "external", meta);
    },
    importProposal(tx: Transaction) {
      preview(tx, "manual");
      onClose();
    },

    open,
    onClose,
    document,
    selection,
    scopeProjectId,
    fileKey,
    onSessionActiveChange,
    tabs,
    activeTabId,
    onAutoApplyTransaction,
    onBridgeSnapshotChange,
    dialog,
    preview,
  };
}

export type ManualImportProps = {
  document: DesignDocument;
  selection: string | null;
  onImport: (transaction: Transaction) => void;
};
export function useManualImport({
  document,
  selection,
  onImport,
}: ManualImportProps) {
  const { download } = useEditorPort("files");

  const [manualInput, setManualInput] = useState("");
  const [error, setError] = useState("");

  function importTransaction() {
    try {
      const tx = validateProposal(
        { prompt: "", document, selection },
        JSON.parse(manualInput),
      );
      onImport(tx);
      setManualInput("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }
  const downloadContext = () =>
    download(
      "agent-context.json",
      JSON.stringify({ document, selection }, null, 2),
    );
  return {
    editProposal(value: string) {
      setManualInput(value);
      setError("");
    },

    document,
    manualInput,
    setManualInput,
    error,
    setError,
    importTransaction,
    downloadContext,
  };
}
