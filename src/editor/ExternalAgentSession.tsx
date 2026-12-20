import { selectInput } from "./react-events";
import {
  clientOrder,
  useClientConfiguration,
  useExternalAgentSession,
  type ClientConfigurationProps,
  type SessionProps,
} from "./useExternalAgentSession";
import { Cable, Copy, Unplug } from "./icons";
import type { BridgeClientTarget } from "../application/external-bridge";
export { type ExternalBridgeSnapshot } from "./useExternalAgentSession";

export { type ExternalProposalMeta } from "./useExternalAgentSession";

const clientTargets = {
  "claude-code": "Claude Code",
  cursor: "Cursor",
  codex: "Codex",
  a2a: "A2A",
} satisfies Record<BridgeClientTarget, string>;

export function ExternalAgentSession(props: SessionProps) {
  const {
    pair,
    busy,
    error,
    rejectInvalidProposal,
    syncError,
    invalidProposal,
    legacy,
    approvalMode,
    setApprovalMode,
    writeEnabled,
    setWriteEnabled,
    connectedClients,
    endpoints,
    connect,
    disconnect,
    policyGroup,
  } = useExternalAgentSession(props);

  return (
    <div className="bridge-session">
      {pair && endpoints ? (
        <>
          <div className="bridge-row bridge-status">
            <div>
              <strong className="bridge-live">
                <i aria-hidden="true" />
                {legacy
                  ? "已连接旧版 stdio 服务"
                  : "本机服务已开启 · 跨标签自动同步"}
              </strong>
              <div className="bridge-clients">
                {connectedClients.length
                  ? connectedClients.map((client) => (
                      <span key={client.id}>
                        {client.name} · {client.protocol}
                      </span>
                    ))
                  : "等待外部客户端接入"}
              </div>
            </div>
            <button
              type="button"
              className="agent-btn-secondary"
              aria-label="关闭会话"
              data-tip="断开连接"
              disabled={busy}
              onClick={() => void disconnect(pair)}
            >
              <Unplug size={14} />
              断开连接
            </button>
          </div>
          {!legacy && (
            <section className="bridge-section">
              <div className="bridge-row">
                <h3>画布权限</h3>
                <label className="bridge-write">
                  <input
                    type="checkbox"
                    checked={writeEnabled}
                    onChange={(ev) => setWriteEnabled(ev.target.checked)}
                  />
                  允许写入画布
                </label>
              </div>
              {writeEnabled ? (
                <fieldset className="bridge-policy">
                  <legend>写入审批</legend>
                  <label>
                    <input
                      type="radio"
                      name={policyGroup}
                      value="review"
                      checked={approvalMode === "review"}
                      onChange={() => setApprovalMode("review")}
                    />
                    画布提案待我确认（推荐）
                  </label>
                  <label>
                    <input
                      type="radio"
                      name={policyGroup}
                      value="auto-apply"
                      checked={approvalMode === "auto-apply"}
                      onChange={() => setApprovalMode("auto-apply")}
                    />
                    信任自动落画布（支持 ⌘Z 撤销）
                  </label>
                </fieldset>
              ) : (
                <p>仅只读，可检查画布、获取预览和导出代码。</p>
              )}
            </section>
          )}
          <ClientConfiguration
            endpoints={endpoints}
            pair={pair}
            legacy={legacy}
          />
        </>
      ) : (
        <section className="bridge-hero">
          <h3>连接本机画布</h3>
          <p>
            通过 MCP HTTP 读取当前设计，或通过 A2A
            委派任务。点击连接即可开启本机服务。
          </p>
          <button
            type="button"
            className="agent-btn-primary"
            aria-label="连接外部 Agent"
            data-tip="连接外部 Agent"
            disabled={busy}
            onClick={() => void connect()}
          >
            <Cable size={14} />
            连接外部 Agent
          </button>
        </section>
      )}
      {(error || (pair && syncError)) && (
        <p className="agent-config-error" role="alert">
          {error || syncError}
        </p>
      )}
      {pair && invalidProposal?.proposalId && (
        <button
          type="button"
          className="agent-btn-secondary"
          onClick={rejectInvalidProposal}
        >
          拒绝失效提案
        </button>
      )}
    </div>
  );
}

function ClientConfiguration(props: ClientConfigurationProps) {
  const {
    selectClient,
    handleClientKey,
    pair,
    legacy,
    target,
    feedback,
    id,
    snippet,
    copy,
  } = useClientConfiguration(props);

  return (
    <>
      {!legacy && (
        <section className="bridge-section">
          <div className="bridge-row">
            <h3>客户端配置</h3>
            <button
              type="button"
              className="agent-btn-secondary"
              aria-label="复制配置"
              data-tip="复制配置"
              onClick={() => void copy(snippet.code, "已复制配置")}
            >
              <Copy size={13} />
              复制配置
            </button>
          </div>
          <div
            className="bridge-config-tabs"
            role="tablist"
            aria-label="客户端配置"
          >
            {clientOrder.map((client, index) => (
              <button
                key={client}
                type="button"
                role="tab"
                id={`${id}-${client}`}
                aria-selected={target === client}
                aria-controls={id}
                tabIndex={target === client ? 0 : -1}
                onClick={() => selectClient(client)}
                onKeyDown={(ev) => handleClientKey(index, ev)}
              >
                {clientTargets[client]}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={id} aria-labelledby={`${id}-${target}`}>
            <p>{snippet.description}</p>
            <pre className="bridge-code" tabIndex={0}>
              <code>{snippet.code}</code>
            </pre>
          </div>
        </section>
      )}
      <section className="bridge-section">
        <div className="bridge-row bridge-key-row">
          <label htmlFor={id + "-key"}>
            stdio 会话密钥 <code>FORMA_SESSION</code>
          </label>
          <input
            id={id + "-key"}
            aria-label="MCP 会话密钥"
            readOnly
            value={pair.key}
            onFocus={selectInput}
          />
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="复制会话密钥"
            data-tip="复制会话密钥"
            onClick={() => void copy(pair.key, "已复制会话密钥")}
          >
            <Copy size={14} />
          </button>
        </div>
        {feedback && (
          <span className="bridge-feedback" role="status">
            {feedback}
          </span>
        )}
      </section>
    </>
  );
}
