import { onBackdrop } from "./react-events";
import {
  type ConnectProviderProps,
  useConnectProvider,
  type ProfileCardProps,
  useProfileCard,
  type SearchConfigTabProps,
  useSearchConfigTab,
  useModelDialog,
  type ModelConfigModalProps,
} from "./useModelConfigModal";
import {
  Check,
  ChevronRight,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  X,
} from "./icons";
import { applyCapabilityOverrides } from "../application/model-capabilities";
import { ImageProviderConfigTab } from "./ImageProviderConfigTab";
import {
  formatCapabilitySourceLabel,
  formatContextWindow,
  formatProtocolLabel,
  formatStructuredOutputLabel,
  providerBadgeStyle,
} from "./agent/presentation";
import type {
  DiscoveredModel,
  ModelCapabilities,
  ModelCapabilityOverrides,
  RoutingPreference,
} from "../application/ports/agent";
import "./agent-ui.css";
export { type ModelConfigModalProps } from "./useModelConfigModal";

function ProviderBadge({ id }: { id: string }) {
  const { accent, monogram } = providerBadgeStyle(id);
  return (
    <span
      className="agent-vendor-badge"
      aria-hidden="true"
      style={{ background: accent }}
    >
      {monogram}
    </span>
  );
}

const sourceDescriptions = {
  "provider-api": "供应商的模型列表返回了能力信息",
  "builtin-catalog": "根据 Forma 内置模型目录识别",
  "user-override": "此模型使用了你保存或选定的能力设置",
  heuristic: "模型缺少完整声明，按模型家族估算",
};

export function CapabilityPills({
  capabilities: c,
  compact = false,
}: {
  capabilities: ModelCapabilities;
  compact?: boolean;
}) {
  const vision = c.supportsVision
    ? compact
      ? "视觉"
      : "视觉识图"
    : c.visionKnown === false
      ? "视觉未声明"
      : "仅文本";
  const source = c.capabilitySource ?? "heuristic";
  return (
    <div className="agent-cap-pills" aria-label="模型能力">
      <span
        className={"agent-cap-pill " + (c.supportsVision ? "is-purple" : "")}
      >
        {vision}
      </span>
      {c.supportsTools !== false && (
        <span className="agent-cap-pill is-blue">
          {compact ? "工具" : "工具调用"}
        </span>
      )}
      {c.isReasoning && (
        <span className="agent-cap-pill is-purple">
          {compact ? "推理" : "深度推理"}
        </span>
      )}
      {!compact && c.supportsStreaming && (
        <span className="agent-cap-pill">流式生成</span>
      )}
      {(!compact || c.structuredOutput !== "prompt_json") && (
        <span className="agent-cap-pill">
          {compact
            ? "结构化"
            : "结构化输出 · " + formatStructuredOutputLabel(c.structuredOutput)}
        </span>
      )}
      <span className="agent-cap-pill">
        上下文 {c.contextKnown === false ? "~" : ""}
        {formatContextWindow(c.maxContextTokens)}
      </span>
      <span
        className="agent-cap-pill agent-cap-source"
        title={sourceDescriptions[source]}
        data-tip={formatCapabilitySourceLabel(source)}
        data-tip-desc={sourceDescriptions[source]}
        data-tip-side="top"
      >
        {formatCapabilitySourceLabel(source)}
      </span>
    </div>
  );
}

function CapabilityFields({
  capabilities,
  overrides,
  onChange,
}: {
  capabilities: ModelCapabilities;
  overrides: ModelCapabilityOverrides;
  onChange(next: ModelCapabilityOverrides): void;
}) {
  const context = overrides.maxContextTokens ?? capabilities.maxContextTokens;
  const windows = Array.from(
    new Set([32000, 64000, 128000, 256000, 1000000, context]),
  ).sort((a, b) => a - b);
  return (
    <div className="agent-cap-fields">
      {(
        [
          ["supportsVision", "支持视觉识图"],
          ["supportsTools", "支持工具调用"],
          ["isReasoning", "深度推理"],
        ] as const
      ).map(([field, label]) => (
        <label key={field}>
          <input
            type="checkbox"
            checked={
              overrides[field] ??
              (field === "supportsTools"
                ? capabilities.supportsTools !== false
                : capabilities[field])
            }
            onChange={(e) =>
              onChange({ ...overrides, [field]: e.target.checked })
            }
          />
          {label}
        </label>
      ))}
      <label>
        上下文窗口
        <select
          aria-label="上下文窗口"
          value={context}
          onChange={(e) =>
            onChange({ ...overrides, maxContextTokens: Number(e.target.value) })
          }
        >
          {windows.map((tokens) => (
            <option key={tokens} value={tokens}>
              {formatContextWindow(tokens)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function ModelOptions({
  models,
  selected,
}: {
  models: DiscoveredModel[];
  selected: string;
}) {
  return (
    <>
      {!models.some((model) => model.id === selected) && (
        <option value={selected}>{selected}</option>
      )}
      {models.map((model) => (
        <option key={model.id} value={model.id}>
          {model.label || model.id}
          {model.recommended ? "（推荐）" : ""}
        </option>
      ))}
    </>
  );
}

function ConnectProvider(props: ConnectProviderProps) {
  const { state, actions, refs } = useConnectProvider(props);
  const { conflict, result } = state;

  const urlField = (
    <label className="agent-field-label">
      {state.custom ? "自定义 Base URL" : "自定义 Base URL（可选）"}
      <input
        aria-label="自定义 Base URL"
        type="url"
        placeholder={
          state.provider?.defaultBaseUrl || "https://gateway.example.com/v1"
        }
        value={state.baseUrl}
        onChange={(event) => actions.editAddress(event.target.value)}
      />
    </label>
  );

  return (
    <>
      <div className="agent-config-body">
        <fieldset className="agent-step" disabled={state.busy}>
          <legend>第一步 · 选择模型供应商</legend>
          <div className="agent-provider-grid">
            {state.providers.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-label={p.name}
                aria-pressed={state.selectedId === p.id}
                title={p.description}
                data-tip={p.name}
                data-tip-desc={p.description}
                data-tip-side="bottom"
                className={
                  "agent-provider-card" +
                  (state.selectedId === p.id ? " is-selected" : "")
                }
                onClick={() => actions.choose(p.id)}
              >
                <ProviderBadge id={p.id} />
                <span className="agent-provider-card-name">{p.shortName}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {state.provider ? (
          <fieldset
            key={state.selectedId}
            className="agent-step agent-credentials"
            disabled={state.busy}
          >
            <legend>第二步 · 填写连接凭证</legend>
            <div className="agent-key-box">
              <div className="agent-section-label">
                <span className="agent-provider-heading">
                  <ProviderBadge id={state.selectedId} />
                  {state.provider.name}
                </span>
                {state.provider.docsUrl && (
                  <a
                    className="agent-docs-link"
                    href={state.provider.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {state.selectedId === "ollama" ? "Ollama 官网" : "获取密钥"}
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>
              {state.selectedId === "ollama" ? (
                <span>Ollama 本地模型无需 API Key</span>
              ) : (
                <>
                  <label className="agent-field-label" htmlFor="agent-api-key">
                    API Key{state.custom && "（可选）"}
                  </label>
                  <div className="agent-key-input-wrap">
                    <input
                      id="agent-api-key"
                      aria-label="API Key"
                      type={state.showKey ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={state.provider.keyHint}
                      value={state.key}
                      onChange={(event) => actions.editKey(event.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm agent-key-eye-btn"
                      aria-label={state.showKey ? "隐藏密钥" : "显示密钥"}
                      title={state.showKey ? "隐藏密钥" : "显示密钥"}
                      data-tip={state.showKey ? "隐藏密钥" : "显示密钥"}
                      data-tip-side="top"
                      onClick={() => actions.setShowKey(!state.showKey)}
                    >
                      {state.showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  {conflict && (
                    <div role="status" className="agent-key-conflict">
                      <span>该密钥前缀通常用于 {conflict.name}</span>
                      <button
                        type="button"
                        onClick={() => actions.choose(conflict.id, true)}
                      >
                        切换到 {conflict.shortName}
                      </button>
                    </div>
                  )}
                  <span className="agent-trust-note">
                    <Lock size={11} />
                    密钥仅保存在本机模型配置中
                  </span>
                </>
              )}
              {state.custom && urlField}
            </div>
            <details className="agent-advanced-details">
              <summary>
                <ChevronRight size={13} />
                高级选项
              </summary>
              <div className="agent-advanced-grid">
                {!state.custom && urlField}
                <label className="agent-field-label">
                  自定义模型 ID（可选）
                  <input
                    placeholder="模型名或接入点 ID"
                    maxLength={200}
                    value={state.preferred}
                    onChange={(event) =>
                      actions.editPreference(event.target.value)
                    }
                  />
                </label>
                <label className="agent-field-label">
                  连接备注名称（可选）
                  <input
                    aria-label="连接备注名称"
                    maxLength={120}
                    value={state.label}
                    onChange={(e) => actions.setLabel(e.target.value)}
                  />
                </label>
              </div>
            </details>
          </fieldset>
        ) : (
          <p className="agent-empty-hint">请先在上方选择你的模型供应商</p>
        )}
        {result && (
          <div className="agent-detect-card" ref={refs.resultRef}>
            <div className="agent-detect-head">
              <strong>第三步 · 确认模型与能力</strong>
              <span className="agent-cap-pill is-green">
                已连接 · {formatProtocolLabel(result.protocol)}
              </span>
            </div>
            <div className="agent-detect-meta">
              <code>{result.baseUrl}</code>
              {result.probeNote}
            </div>
            <fieldset className="agent-step" disabled={state.busy}>
              <label className="agent-checkbox">
                <input
                  type="checkbox"
                  checked={state.manual}
                  onChange={(event) =>
                    actions.changeManualModel(event.target.checked)
                  }
                />
                手动输入模型 ID
              </label>
              {state.manual ? (
                <label className="agent-field-label">
                  模型 ID
                  <input
                    value={state.model}
                    maxLength={200}
                    onChange={(e) => actions.changeModel(e.target.value)}
                  />
                </label>
              ) : (
                <label className="agent-detect-model-row">
                  选用模型
                  <select
                    aria-label="选用模型"
                    value={state.model}
                    onChange={(e) => actions.changeModel(e.target.value)}
                  >
                    <ModelOptions
                      models={result.models}
                      selected={result.selectedModel}
                    />
                  </select>
                </label>
              )}
              {state.caps && (
                <>
                  <CapabilityPills
                    capabilities={applyCapabilityOverrides(
                      state.caps,
                      state.overrides,
                    )}
                  />
                  <details className="agent-advanced-details">
                    <summary>
                      <ChevronRight size={13} />
                      微调模型能力（高级）
                    </summary>
                    <CapabilityFields
                      capabilities={state.caps}
                      overrides={state.overrides}
                      onChange={actions.setOverrides}
                    />
                    {Object.keys(state.overrides).length > 0 && (
                      <button
                        type="button"
                        onClick={() => actions.setOverrides({})}
                      >
                        恢复自动检测
                      </button>
                    )}
                  </details>
                </>
              )}
            </fieldset>
          </div>
        )}
      </div>
      <div className="agent-config-footer agent-connect-footer">
        {result && (
          <button
            type="button"
            className="agent-btn-secondary"
            disabled={state.busy}
            onClick={actions.detect}
          >
            重新检测
          </button>
        )}
        <button
          type="button"
          className="agent-btn-primary"
          disabled={
            state.busy || !state.valid || (!!result && !state.model.trim())
          }
          onClick={result ? actions.save : actions.detect}
        >
          {state.busy
            ? result
              ? "正在保存…"
              : "正在连接…"
            : result
              ? "保存并启用"
              : "连接并获取模型"}
        </button>
      </div>
    </>
  );
}

function ProfileCard(props: ProfileCardProps) {
  const {
    profile,
    active,
    busy,
    providerId,
    selectedModel,
    capabilities,
    editable,
    overrides,
    patch,
    refreshProfile,
    removeProfile,
  } = useProfileCard(props);

  return (
    <fieldset
      disabled={busy}
      className={"agent-profile-card" + (active ? " is-active" : "")}
    >
      <div className="agent-profile-top">
        <ProviderBadge id={providerId} />
        <div className="agent-profile-name-col">
          <div className="agent-profile-title-line">
            <strong>{profile.label || profile.providerName}</strong>
            {active && (
              <span className="agent-cap-pill is-green">
                <Check size={10} />
                当前使用
              </span>
            )}
            <span className="agent-cap-pill">
              {editable
                ? formatProtocolLabel(profile.protocol)
                : "环境变量 · 只读"}
            </span>
          </div>
          <div className="agent-profile-sub">
            <code>{profile.maskedKey}</code>
            <span>{profile.baseUrl}</span>
          </div>
        </div>
      </div>
      <div className="agent-profile-controls">
        <select
          aria-label={
            "切换 " + (profile.label || profile.providerName) + " 的模型"
          }
          disabled={!editable}
          value={selectedModel}
          onChange={(e) => patch({ selectedModel: e.target.value })}
        >
          <ModelOptions models={profile.models} selected={selectedModel} />
        </select>
        {!active && (
          <button
            type="button"
            className="agent-btn-secondary"
            onClick={() => patch({ activate: true })}
          >
            设为当前
          </button>
        )}
        {editable && (
          <>
            <button
              type="button"
              className="agent-btn-secondary"
              aria-label="刷新模型"
              title="刷新模型"
              data-tip="刷新模型"
              data-tip-desc="重新获取模型列表，保留已保存的能力覆写"
              data-tip-side="top"
              onClick={refreshProfile}
            >
              <RefreshCw size={12} />
              刷新模型
            </button>
            <button
              type="button"
              className="agent-btn-danger"
              aria-label={"删除连接 " + (profile.label || profile.providerName)}
              onClick={removeProfile}
            >
              删除
            </button>
          </>
        )}
      </div>
      <CapabilityPills capabilities={capabilities} />
      {editable && (
        <div
          aria-label="模型分级路由"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "flex-end",
            paddingTop: 6,
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 3,
              flex: "1 1 130px",
              minWidth: 0,
              fontSize: 10.5,
              color: "var(--text-secondary)",
            }}
          >
            <span>模型分级路由</span>
            <select
              aria-label={
                "模型分级路由 " + (profile.label || profile.providerName)
              }
              data-tip="模型分级路由"
              data-tip-desc="按任务复杂度自动选择极速或旗舰模型，或固定路由偏好"
              data-tip-side="top"
              value={profile.routingPreference ?? "auto"}
              style={{ height: 26, fontSize: 11, width: "100%" }}
              onChange={(e) =>
                patch({
                  routingPreference: e.target.value as RoutingPreference,
                })
              }
            >
              <option value="auto">智能分级（推荐）</option>
              <option value="fast">优先极速模型</option>
              <option value="flagship">优先旗舰模型</option>
            </select>
          </label>
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 3,
              flex: "1 1 120px",
              minWidth: 0,
              fontSize: 10.5,
              color: "var(--text-secondary)",
            }}
          >
            <span>极速模型</span>
            <select
              aria-label={"极速模型 " + (profile.label || profile.providerName)}
              data-tip="极速模型"
              data-tip-desc="轻量改字、调色等快速任务优先使用的模型"
              data-tip-side="top"
              value={profile.fastModel ?? ""}
              style={{ height: 26, fontSize: 11, width: "100%" }}
              onChange={(e) => patch({ fastModel: e.target.value || null })}
            >
              <option value="">自动选择</option>
              {profile.fastModel &&
                !profile.models.some((m) => m.id === profile.fastModel) && (
                  <option value={profile.fastModel}>{profile.fastModel}</option>
                )}
              {profile.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label || m.id}
                </option>
              ))}
            </select>
          </label>
          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 3,
              flex: "1 1 120px",
              minWidth: 0,
              fontSize: 10.5,
              color: "var(--text-secondary)",
            }}
          >
            <span>旗舰模型</span>
            <select
              aria-label={"旗舰模型 " + (profile.label || profile.providerName)}
              data-tip="旗舰模型"
              data-tip-desc="整屏生成与复杂设计推理优先使用的旗舰模型"
              data-tip-side="top"
              value={profile.flagshipModel ?? ""}
              style={{ height: 26, fontSize: 11, width: "100%" }}
              onChange={(e) => patch({ flagshipModel: e.target.value || null })}
            >
              <option value="">自动选择</option>
              {profile.flagshipModel &&
                !profile.models.some((m) => m.id === profile.flagshipModel) && (
                  <option value={profile.flagshipModel}>
                    {profile.flagshipModel}
                  </option>
                )}
              {profile.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label || m.id}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {editable && (
        <details className="agent-advanced-details">
          <summary>
            <ChevronRight size={13} />
            调整能力
          </summary>
          <CapabilityFields
            capabilities={capabilities}
            overrides={overrides}
            onChange={(next) =>
              patch({ selectedModel, capabilityOverrides: next }, next)
            }
          />
          <button
            type="button"
            className="agent-reset-caps"
            disabled={!Object.keys(overrides).length}
            onClick={() =>
              patch({ selectedModel, capabilityOverrides: null }, {})
            }
          >
            恢复自动检测
          </button>
        </details>
      )}
    </fieldset>
  );
}

function SearchConfigTab(props: SearchConfigTabProps) {
  const {
    selectPreset,
    busy,
    status,
    clis,
    id,
    key,
    setKey,
    loadError,
    current,
    change,
    clearSearchProvider,
    refreshManagedClients,
  } = useSearchConfigTab(props);

  return (
    <div className="agent-config-body harness-config">
      {loadError && <p role="alert">{loadError}</p>}
      <fieldset className="agent-step" disabled={busy || !status}>
        <legend>联网参考</legend>
        <p>
          默认关闭。允许服务后，仅开启「联网参考」的对话会发送搜索词或读取参考网页。
        </p>
        <label>
          <input
            type="checkbox"
            role="switch"
            checked={status?.enabled ?? false}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
          允许使用搜索服务
        </label>
        <label>
          搜索供应商
          <select
            aria-label="搜索供应商"
            value={id}
            onChange={(event) => selectPreset(event.target.value)}
          >
            {status?.presets.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
                {p.id === status.activeProvider ? " · 当前" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          API Key
          <input
            type="password"
            autoComplete="off"
            aria-label="搜索 API Key"
            value={key}
            placeholder={current?.maskedKey || "输入 API Key"}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>
        <div className="harness-config-actions">
          <button
            type="button"
            className="agent-btn-primary"
            disabled={!key.trim()}
            onClick={() =>
              change({
                activeProvider: id,
                provider: { id, apiKey: key.trim() },
              })
            }
          >
            保存并使用
          </button>
          <button
            type="button"
            className="agent-btn-secondary"
            disabled={!current?.configured || id === status?.activeProvider}
            onClick={() => change({ activeProvider: id })}
          >
            设为当前
          </button>
          <button
            type="button"
            className="agent-btn-secondary"
            disabled={!current?.configured}
            onClick={clearSearchProvider}
          >
            删除密钥
          </button>
        </div>
      </fieldset>
      <section aria-label="本机 CLI 代理探测状态">
        <div className="agent-section-label">
          <span>本机 CLI 代理探测状态</span>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="刷新本机 CLI"
            data-tip="刷新本机 CLI"
            data-tip-desc="重新检查本机可执行文件"
            data-tip-side="left"
            disabled={busy}
            onClick={refreshManagedClients}
          >
            <RefreshCw size={13} />
          </button>
        </div>
        <ul>
          {clis?.map((cli) => (
            <li key={cli.id}>
              <span>{cli.id === "dsh" ? "DeepSeek dsh" : cli.name}</span>
              <small>{cli.installed ? "已安装" : "未安装"}</small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function ModelConfigModal({ open, ...props }: ModelConfigModalProps) {
  return open ? <ModelDialog {...props} /> : null;
}

function ModelDialog(props: Omit<ModelConfigModalProps, "open">) {
  const {
    showTab,
    chooseProvider,
    savedProvider,
    updatedProvider,
    status,
    onClose,
    dialog,
    tab,
    setTab,
    providers,
    selectedId,
    imgStatus,
    busy,
    error,
    notice,
    run,
    profiles,
    refreshConfiguration,
    changeReuse,
    saveImageProfile,
    activateImageProfile,
    testImageProfile,
    removeImageProfile,
    refreshImageProfiles,
  } = useModelDialog(props);

  return (
    <div className="agent-config-backdrop" onMouseDown={onBackdrop(onClose)}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-config-title"
        tabIndex={-1}
        className="agent-config-modal"
      >
        <div className="agent-config-head">
          <div className="agent-config-title-wrap">
            <span className="agent-config-icon-ring">
              <Cpu size={15} />
            </span>
            <h2 id="model-config-title">配置 AI 模型服务</h2>
          </div>
          <div
            className="agent-config-tabs"
            role="tablist"
            aria-label="模型配置视图"
          >
            {(["connect", "profiles", "images", "search"] as const).map((t) => {
              const label =
                t === "connect"
                  ? "连接供应商"
                  : t === "profiles"
                    ? "已保存连接"
                    : t === "images"
                      ? "图像生成"
                      : "联网与本机代理";
              const tipDesc =
                t === "connect"
                  ? "连接新的文本与视觉大模型供应商"
                  : t === "profiles"
                    ? "管理已保存连接、默认模型与分级路由"
                    : t === "images"
                      ? "配置 BYOK 云端生图插件与本机 ComfyUI 服务"
                      : "管理联网参考密钥并查看本机 CLI";
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  aria-label={label}
                  data-tip={label}
                  data-tip-desc={tipDesc}
                  data-tip-side="bottom"
                  disabled={busy}
                  className={tab === t ? "active" : ""}
                  onClick={() => showTab(t)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭模型配置"
            title="关闭模型配置"
            data-tip="关闭模型配置"
            data-tip-side="bottom"
            data-tip-kbd="Esc"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>
        {tab !== "images" && error && (
          <p className="agent-config-error agent-dialog-feedback" role="alert">
            {error}
          </p>
        )}
        {tab !== "images" && notice && (
          <p className="agent-dialog-feedback" role="status">
            {notice}
          </p>
        )}
        {tab === "connect" ? (
          <ConnectProvider
            providers={providers}
            selectedId={selectedId}
            select={chooseProvider}
            busy={busy}
            run={run}
            saved={savedProvider}
          />
        ) : tab === "profiles" ? (
          <div className="agent-config-body">
            <div className="agent-section-label">
              <span>本机模型连接 · {profiles.length}</span>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                disabled={busy}
                aria-label="刷新模型连接状态"
                title="刷新模型连接状态"
                data-tip="刷新连接列表"
                data-tip-side="left"
                onClick={refreshConfiguration}
              >
                <RefreshCw size={13} />
              </button>
            </div>
            {!profiles.length && (
              <div className="agent-profiles-empty">
                尚未保存任何模型连接
                <button
                  className="agent-btn-secondary"
                  type="button"
                  onClick={() => setTab("connect")}
                >
                  连接供应商
                </button>
              </div>
            )}
            {profiles.map((profile) => (
              <ProfileCard
                key={profile.id}
                profile={profile}
                active={status?.activeProfileId === profile.id}
                busy={busy}
                run={run}
                updated={updatedProvider}
              />
            ))}
          </div>
        ) : tab === "search" ? (
          <SearchConfigTab busy={busy} run={run} />
        ) : (
          <div className="agent-config-body">
            <ImageProviderConfigTab
              autoReuseChatKey={imgStatus?.autoReuseChatKey}
              reusableChatImageProviders={
                imgStatus?.reusableChatImageProviders ?? []
              }
              onReuseChange={changeReuse}
              profiles={imgStatus?.profiles ?? []}
              activeProfileId={imgStatus?.activeProfileId ?? null}
              busy={busy}
              error={error || undefined}
              notice={notice || undefined}
              onSave={saveImageProfile}
              onActivate={activateImageProfile}
              onTest={testImageProfile}
              onDelete={removeImageProfile}
              onRefresh={refreshImageProfiles}
            />
          </div>
        )}
      </div>
    </div>
  );
}
