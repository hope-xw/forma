import {
  Check,
  Eye,
  EyeOff,
  FlaskConical,
  Lock,
  RefreshCw,
  Trash2,
} from "./icons";
import "./agent-wave-a.css";
import { IMAGE_PROVIDER_PRESETS as providerCatalog } from "../contracts/image-providers";

import {
  useImageProviderConfigTab,
  CUSTOM_MODEL_SENTINEL,
  IMAGE_PROVIDER_PRESETS,
  type ImageProviderConfigTabProps,
} from "./useImageProviderConfigTab";
export {
  IMAGE_PROVIDER_PRESETS,
  type ImageProviderConfigTabProps,
  type ImageProviderId,
  type ImageProviderPreset,
  type MaskedImageProviderProfile,
  type SaveImageProviderInput,
} from "./useImageProviderConfigTab";
export function ImageProviderConfigTab(props: ImageProviderConfigTabProps) {
  const {
    autoReuseChatKey,
    reusableChatImageProviders,
    onReuseChange,
    profiles,
    activeProfileId,
    busy,
    error,
    notice,
    onActivate,
    onTest,
    onDelete,
    onRefresh,
    selectedPreset,
    baseUrl,
    setBaseUrl,
    apiKey,
    setApiKey,
    showKey,
    setShowKey,
    model,
    setModel,
    customModelMode,
    cutoutUrl,
    setCutoutUrl,
    label,
    setLabel,
    isLocalComfy,
    isCustom,
    handleSelectPreset,
    canSubmit,
    handleSubmit,
    chooseModel,
    resetModel,
  } = useImageProviderConfigTab(props);
  return (
    <div className="wave-img-cfg">
      <div className="wave-img-privacy-badge" role="note">
        <Lock size={13} aria-hidden="true" />
        <span>密钥仅存本机 0600 文件，不随设计稿导出</span>
      </div>

      <div className="harness-image-reuse">
        <label>
          <input
            type="checkbox"
            role="switch"
            aria-label="自动复用同厂商对话 API Key"
            data-tip="自动复用对话密钥"
            data-tip-desc="使用同厂商已保存的对话连接生成图片"
            data-tip-side="bottom"
            disabled={busy || autoReuseChatKey === undefined}
            checked={autoReuseChatKey ?? false}
            onChange={(event) => onReuseChange(event.target.checked)}
          />
          自动复用同厂商对话 API Key
        </label>
        {reusableChatImageProviders.map((id) => (
          <span className="harness-reuse-badge" key={id}>
            {providerCatalog[id].name}
          </span>
        ))}
      </div>
      {error && (
        <p className="wave-image-studio-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <div className="wave-image-studio-note is-success" role="status">
          {notice}
        </div>
      )}

      <form className="wave-img-cfg" onSubmit={handleSubmit}>
        <fieldset className="wave-img-step" disabled={busy}>
          <legend>第一步 · 选择生图供应商插件</legend>
          <div className="wave-img-preset-grid">
            {IMAGE_PROVIDER_PRESETS.map((preset) => {
              const selected = preset.id === selectedPreset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-label={`选择生图供应商 ${preset.name}`}
                  aria-pressed={selected}
                  title={preset.description}
                  data-tip={preset.name}
                  data-tip-desc={preset.description}
                  data-tip-side="bottom"
                  className={`wave-img-preset-card ${selected ? "is-selected" : ""}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  <span
                    className="agent-vendor-badge"
                    aria-hidden="true"
                    style={{ background: preset.accent }}
                  >
                    {preset.monogram}
                  </span>
                  <span className="wave-img-preset-text">
                    <span className="wave-img-preset-name">
                      {preset.shortName}
                    </span>
                    <span className="wave-img-preset-sub">{preset.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="wave-img-step" disabled={busy}>
          <legend>第二步 · 配置连接与模型参数</legend>
          <div className="wave-img-form-box">
            <div className="wave-img-form-head">
              <span className="wave-img-form-provider">
                <span
                  className="agent-vendor-badge agent-vendor-badge-sm"
                  aria-hidden="true"
                  style={{ background: selectedPreset.accent }}
                >
                  {selectedPreset.monogram}
                </span>
                <span>{selectedPreset.name}</span>
              </span>
              <span className="wave-img-preset-sub">
                {selectedPreset.description}
              </span>
            </div>

            <div className="wave-img-field-grid">
              <label className="wave-img-field">
                <span>{isCustom ? "生图接口 Base URL" : "Base URL"}</span>
                <input
                  type="url"
                  aria-label="生图服务 Base URL"
                  data-tip="生图服务 Base URL"
                  data-tip-desc="仅允许 https 或本机回环地址（ComfyUI / 自定义网关）"
                  data-tip-side="top"
                  placeholder={
                    selectedPreset.defaultBaseUrl ||
                    "https://gateway.example.com/v1"
                  }
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                />
              </label>

              <label className="wave-img-field">
                <span>连接别名（可选）</span>
                <input
                  type="text"
                  aria-label="生图连接别名"
                  data-tip="连接别名"
                  data-tip-desc="用于区分同一供应商下的多个生图配置"
                  data-tip-side="top"
                  placeholder={selectedPreset.shortName}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
            </div>

            {isLocalComfy ? (
              <div className="wave-img-local-note">
                本机 ComfyUI 无需 API Key，仅限本机回环地址（127.0.0.1 /
                localhost）调用。
              </div>
            ) : (
              <div className="wave-img-field">
                <label htmlFor="wave-img-api-key">
                  API Key{selectedPreset.requiresKey ? "" : "（可选）"}
                </label>
                <div className="wave-img-key-wrap">
                  <input
                    id="wave-img-api-key"
                    aria-label="生图 API Key"
                    data-tip="生图 API Key"
                    data-tip-desc="密钥仅写入本机 0600 配置文件，不会导出到设计稿"
                    data-tip-side="top"
                    type={showKey ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={selectedPreset.keyHint || "输入密钥"}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                  />
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm wave-img-key-eye"
                    aria-label={showKey ? "隐藏生图密钥" : "显示生图密钥"}
                    title={showKey ? "隐藏密钥" : "显示密钥"}
                    data-tip={showKey ? "隐藏密钥" : "显示密钥"}
                    data-tip-desc="切换当前输入框中的密钥明文显示"
                    data-tip-side="top"
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
            )}

            <div className="wave-img-field-grid">
              <div className="wave-img-field">
                <label htmlFor="wave-img-model-select">默认生图模型 ID</label>
                {!customModelMode ? (
                  <select
                    id="wave-img-model-select"
                    aria-label="选择生图模型 ID"
                    data-tip="默认生图模型 ID"
                    data-tip-desc="选择预设模型或切换到自定义输入模型 ID"
                    data-tip-side="top"
                    value={
                      selectedPreset.models.includes(model)
                        ? model
                        : CUSTOM_MODEL_SENTINEL
                    }
                    onChange={(e) => chooseModel(e.target.value)}
                  >
                    {selectedPreset.models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value={CUSTOM_MODEL_SENTINEL}>
                      自定义模型 ID…
                    </option>
                  </select>
                ) : (
                  <div className="wave-image-studio-prompt-row">
                    <input
                      id="wave-img-model-select"
                      type="text"
                      aria-label="输入自定义生图模型 ID"
                      data-tip="自定义生图模型 ID"
                      data-tip-desc="填写网关或工作流对应的模型名称"
                      data-tip-side="top"
                      placeholder="输入模型 ID"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                    />
                    {selectedPreset.models.length > 0 && !isCustom && (
                      <button
                        type="button"
                        className="wave-btn-ghost wave-btn-sm"
                        aria-label="返回预设模型列表"
                        title="返回预设列表"
                        data-tip="返回预设列表"
                        data-tip-desc="从内置推荐模型列表中选择"
                        data-tip-side="top"
                        onClick={resetModel}
                      >
                        预设
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isCustom && (
                <label className="wave-img-field">
                  <span>去背抠图端点 URL（可选）</span>
                  <input
                    type="url"
                    aria-label="自定义去背抠图端点 URL"
                    data-tip="自定义去背抠图端点"
                    data-tip-desc="可选外部抠图 HTTP 接口；留空时使用本机离线前景抠图"
                    data-tip-side="top"
                    placeholder="https://cutout.example.com/remove-bg"
                    value={cutoutUrl}
                    onChange={(e) => setCutoutUrl(e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="wave-img-form-foot">
              <button
                type="submit"
                className="wave-btn-primary"
                disabled={!canSubmit}
                aria-label="保存生图插件配置"
                title="保存并启用生图服务"
                data-tip="保存生图配置"
                data-tip-desc="将配置写入本机 0600 凭据文件并设为可用生图插件"
                data-tip-side="top"
              >
                <Check size={12} />
                保存生图配置
              </button>
            </div>
          </div>
        </fieldset>
      </form>

      <div className="wave-img-profiles-section">
        <div className="wave-img-profiles-head">
          <span>已保存生图连接 · {profiles.length}</span>
          {onRefresh && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              disabled={busy}
              aria-label="刷新已保存生图连接"
              title="刷新列表"
              data-tip="刷新生图连接"
              data-tip-desc="从本机配置重新读取生图插件状态"
              data-tip-side="left"
              onClick={() => onRefresh()}
            >
              <RefreshCw size={12} />
            </button>
          )}
        </div>

        {profiles.length === 0 ? (
          <div className="wave-img-empty">
            尚未配置生图插件；在上方选择供应商后即可保存（仍可使用本机离线去背抠图）。
          </div>
        ) : (
          profiles.map((profile) => {
            const active = profile.id === activeProfileId;
            const preset = IMAGE_PROVIDER_PRESETS.find(
              (p) => p.id === profile.providerId,
            );
            const title = profile.label || profile.providerName;
            return (
              <div
                key={profile.id}
                className={`wave-img-profile-card ${active ? "is-active" : ""}`}
              >
                <div className="wave-img-profile-top">
                  <span className="wave-img-profile-title">
                    <span
                      className="agent-vendor-badge agent-vendor-badge-sm"
                      aria-hidden="true"
                      style={{
                        background:
                          preset?.accent ??
                          "linear-gradient(135deg, #64748b, #475569)",
                      }}
                    >
                      {preset?.monogram ?? "IM"}
                    </span>
                    <span>{title}</span>
                    {active && (
                      <span className="wave-img-profile-active-pill">
                        当前启用
                      </span>
                    )}
                  </span>

                  <div className="wave-img-profile-actions">
                    {!active && (
                      <button
                        type="button"
                        className="wave-btn-secondary wave-btn-sm"
                        disabled={busy}
                        aria-label={`启用生图服务 ${title}`}
                        title="设为当前"
                        data-tip="设为当前生图服务"
                        data-tip-desc="切换画布 AI 生图与换背景使用的默认插件"
                        data-tip-side="top"
                        onClick={() => onActivate(profile.id)}
                      >
                        设为当前
                      </button>
                    )}
                    <button
                      type="button"
                      className="wave-btn-secondary wave-btn-sm"
                      disabled={busy}
                      aria-label={`测试生图连接 ${title}`}
                      title="测试连接"
                      data-tip="测试连接"
                      data-tip-desc="校验生图端点可达性与凭据状态"
                      data-tip-side="top"
                      onClick={() => onTest(profile.id)}
                    >
                      <FlaskConical size={11} />
                      测试
                    </button>
                    <button
                      type="button"
                      className="wave-btn-danger wave-btn-sm"
                      disabled={busy}
                      aria-label={`删除生图连接 ${title}`}
                      title="删除"
                      data-tip="删除连接"
                      data-tip-desc="从本机 0600 配置文件中移除该生图凭据"
                      data-tip-side="top"
                      onClick={() => onDelete(profile.id)}
                    >
                      <Trash2 size={11} />
                      删除
                    </button>
                  </div>
                </div>

                <div className="wave-img-profile-meta">
                  <span>模型: {profile.model}</span>
                  <span>
                    密钥: {profile.maskedKey ? profile.maskedKey : "免密本地"}
                  </span>
                  <span>地址: {profile.baseUrl}</span>
                  {profile.cutoutUrl && <span>抠图: {profile.cutoutUrl}</span>}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
