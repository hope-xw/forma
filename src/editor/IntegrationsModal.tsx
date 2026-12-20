import { onBackdrop } from "./react-events";
import {
  useIntegrationsModal,
  type ManualImportProps,
  useManualImport,
  type IntegrationsModalProps,
} from "./useIntegrationsModal";
import { Cable, Download, X } from "./icons";

import { ExternalAgentSession } from "./ExternalAgentSession";
import "./agent-ui.css";
import "./external-bridge.css";
export { type PendingIntegrationProposal } from "./useIntegrationsModal";

export { type IntegrationsModalProps } from "./useIntegrationsModal";

export function IntegrationsModal(props: IntegrationsModalProps) {
  const {
    receiveProposal,
    importProposal,
    open,
    onClose,
    document,
    selection,
    scopeProjectId,
    fileKey,
    onSessionActiveChange,
    tabs,
    activeTabId,
    onBridgeSnapshotChange,
    dialog,
  } = useIntegrationsModal(props);

  return (
    <div
      className="agent-config-backdrop agent-integrations-backdrop"
      hidden={!open}
      onMouseDown={onBackdrop(onClose)}
    >
      <div
        className="agent-config-modal agent-integrations-modal bridge-modal"
        ref={dialog}
        role="dialog"
        aria-modal={open || undefined}
        aria-label="外部工具集成"
        tabIndex={-1}
      >
        <header className="agent-config-head">
          <div className="agent-config-title-wrap">
            <span className="agent-config-icon-ring">
              <Cable size={15} />
            </span>
            <h2>外部工具集成（MCP &amp; A2A）</h2>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭外部工具集成"
            data-tip="关闭"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </header>
        <div className="agent-config-body">
          <ExternalAgentSession
            document={document}
            selection={selection}
            tabs={tabs}
            activeTabId={activeTabId}
            receive={receiveProposal}
            onSessionActiveChange={onSessionActiveChange}
            onBridgeSnapshotChange={onBridgeSnapshotChange}
          />
          <ManualImport
            key={JSON.stringify([
              fileKey,
              document.id,
              document.activePage,
              scopeProjectId,
            ])}
            document={document}
            selection={selection}
            onImport={importProposal}
          />
        </div>
      </div>
    </div>
  );
}

function ManualImport(props: ManualImportProps) {
  const {
    editProposal,
    document,
    manualInput,
    error,
    importTransaction,
    downloadContext,
  } = useManualImport(props);

  return (
    <details className="agent-external-details">
      <summary>手动事务导入与上下文导出（高级）</summary>
      <div className="agent-external-body">
        <button
          type="button"
          className="agent-btn-secondary"
          aria-label="导出画布上下文 JSON"
          data-tip="导出画布上下文 JSON"
          onClick={downloadContext}
        >
          <Download size={13} />
          导出画布上下文 JSON
        </button>
        <label>
          事务 JSON
          <textarea
            aria-label="Agent 事务 JSON"
            value={manualInput}
            onChange={(event) => editProposal(event.target.value)}
            placeholder={`粘贴设计变更 JSON（当前修订 ${document.revision}）`}
          />
        </label>
        {error && (
          <p role="alert" className="agent-config-error">
            {error}
          </p>
        )}
        <button
          type="button"
          className="agent-btn-primary"
          disabled={!manualInput.trim()}
          onClick={importTransaction}
        >
          校验并预览
        </button>
      </div>
    </details>
  );
}
