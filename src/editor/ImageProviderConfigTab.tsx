import { useState, type FormEvent } from "react";
import {
  Check,
  Eye,
  EyeOff,
  FlaskConical,
  Lock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import "./agent-wave-a.css";

import {
  IMAGE_PROVIDER_PRESETS as providerCatalog,
  type ImageProviderId,
} from "../agent/image-providers";
export type { ImageProviderId } from "../agent/image-providers";

export interface ImageProviderPreset {
  id: ImageProviderId;
  name: string;
  shortName: string;
  monogram: string;
  accent: string;
  description: string;
  defaultBaseUrl: string;
  requiresKey: boolean;
  keyHint?: string;
  defaultModel: string;
  models: readonly string[];
  supportsCutoutUrl?: boolean;
}

export const IMAGE_PROVIDER_PRESETS: readonly ImageProviderPreset[] = [
  {
    id: "openai-image",
    name: "OpenAI Images",
    shortName: "GPT-Image",
    monogram: "OA",
    accent: "linear-gradient(135deg, #10a37f, #0d7a5f)",
    description: "GPT-Image-1 / DALL·E 3 高保真生图与局部编辑",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresKey: true,
    keyHint: "sk-...",
    defaultModel: "gpt-image-1",
    models: ["gpt-image-1", "dall-e-3"],
  },
  {
    id: "bfl-flux",
    name: "Black Forest Labs",
    shortName: "FLUX",
    monogram: "FL",
    accent: "linear-gradient(135deg, #2b2d42, #11131d)",
    description: "FLUX Pro 1.1 / Dev / Schnell 摄影级光影与材质生图",
    defaultBaseUrl: "https://api.bfl.ml/v1",
    requiresKey: true,
    keyHint: "bfl-...",
    defaultModel: "flux-pro-1.1",
    models: ["flux-pro-1.1", "flux-dev", "flux-schnell"],
  },
  {
    id: "volc-doubao",
    name: "火山方舟 · 豆包生图",
    shortName: "豆包 Seedream",
    monogram: "DB",
    accent: "linear-gradient(135deg, #2b6ef2, #6f4cff)",
    description: "Seedream 中文语义与电商海报生图能力",
    defaultBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    requiresKey: true,
    keyHint: "ark-...",
    defaultModel: "doubao-seedream-3-0-t2i",
    models: ["doubao-seedream-3-0-t2i", "doubao-seedream-4-0"],
  },
  {
    id: "siliconflow-image",
    name: "硅基流动",
    shortName: "SiliconFlow",
    monogram: "SF",
    accent: "linear-gradient(135deg, #6d28d9, #4f46e5)",
    description: "聚合 Kolors / FLUX / Qwen-Image 开放图像模型",
    defaultBaseUrl: "https://api.siliconflow.cn/v1",
    requiresKey: true,
    keyHint: "sk-...",
    defaultModel: "Kwai-Kolors/Kolors",
    models: [
      "Kwai-Kolors/Kolors",
      "black-forest-labs/FLUX.1-schnell",
      "Qwen/Qwen-Image",
    ],
  },
  ...(
    [
      ["gemini-image", "Gemini", "G", "生成人物、产品和场景位图", "#4266ae"],
      ["dashscope-wanx", "通义万相", "万", "中文提示词与电商商品图", "#6b49bb"],
      [
        "recraft-vector",
        "原生 SVG",
        "R",
        "生成可缩放的矢量插画与图标",
        "#455b41",
      ],
    ] as const
  ).map(([id, shortName, monogram, description, accent]) => {
    const preset = providerCatalog[id];
    return {
      id,
      shortName,
      monogram,
      description,
      accent,
      name: preset.name,
      models: preset.models,
      requiresKey: preset.requiresKey,
      defaultModel: preset.models[0],
      defaultBaseUrl: preset.baseUrl,
    };
  }),
  {
    id: "comfyui-local",
    name: "本机 ComfyUI",
    shortName: "ComfyUI",
    monogram: "CF",
    accent: "linear-gradient(135deg, #14ae5c, #0d7a40)",
    description: "连接本机回环工作流接口，免 API Key 运行本地权重",
    defaultBaseUrl: "http://127.0.0.1:8188",
    requiresKey: false,
    defaultModel: "flux1-dev.safetensors",
    models: ["flux1-dev.safetensors", "sd_xl_base_1.0.safetensors"],
  },
  {
    id: "custom-image",
    name: "自定义生图 / 抠图",
    shortName: "自定义端点",
    monogram: "CU",
    accent: "linear-gradient(135deg, #64748b, #475569)",
    description: "兼容 OpenAI Images / 自定义换背景与去背抠图 HTTP 接口",
    defaultBaseUrl: "",
    requiresKey: false,
    keyHint: "可选 Bearer Token",
    defaultModel: "custom-image-v1",
    models: ["custom-image-v1"],
    supportsCutoutUrl: true,
  },
];

export interface MaskedImageProviderProfile {
  id: string;
  providerId: ImageProviderId | string;
  providerName: string;
  label?: string;
  maskedKey: string;
  baseUrl: string;
  model: string;
  cutoutUrl?: string;
  updatedAt?: string;
}

export interface SaveImageProviderInput {
  providerId: ImageProviderId;
  label?: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  cutoutUrl?: string;
}

export interface ImageProviderConfigTabProps {
  autoReuseChatKey?: boolean;
  reusableChatImageProviders: ImageProviderId[];
  onReuseChange(enabled: boolean): void;
  profiles: MaskedImageProviderProfile[];
  activeProfileId: string | null;
  busy?: boolean;
  error?: string;
  notice?: string;
  onSave(input: SaveImageProviderInput): void | Promise<void>;
  onActivate(profileId: string): void | Promise<void>;
  onTest(profileId: string): void | Promise<void>;
  onDelete(profileId: string): void | Promise<void>;
  onRefresh?(): void | Promise<void>;
}

const CUSTOM_MODEL_SENTINEL = "__custom__";

/** UI3 BYOK image provider configuration panel matching ModelConfigModal. */
export function ImageProviderConfigTab({
  autoReuseChatKey,
  reusableChatImageProviders,
  onReuseChange,
  profiles,
  activeProfileId,
  busy = false,
  error,
  notice,
  onSave,
  onActivate,
  onTest,
  onDelete,
  onRefresh,
}: ImageProviderConfigTabProps) {
  const [selectedId, setSelectedId] = useState<ImageProviderId>("openai-image");
  const selectedPreset =
    IMAGE_PROVIDER_PRESETS.find((p) => p.id === selectedId) ??
    IMAGE_PROVIDER_PRESETS[0];

  const [baseUrl, setBaseUrl] = useState(selectedPreset.defaultBaseUrl);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(selectedPreset.defaultModel);
  const [customModelMode, setCustomModelMode] = useState(
    selectedPreset.id === "custom-image",
  );
  const [cutoutUrl, setCutoutUrl] = useState("");
  const [label, setLabel] = useState("");

  const isLocalComfy = selectedPreset.id === "comfyui-local";
  const isCustom = selectedPreset.id === "custom-image";

  const handleSelectPreset = (preset: ImageProviderPreset) => {
    setSelectedId(preset.id);
    setBaseUrl(preset.defaultBaseUrl);
    setApiKey("");
    setShowKey(false);
    setModel(preset.defaultModel);
    setCustomModelMode(preset.id === "custom-image");
    setCutoutUrl("");
    setLabel("");
  };

  const canSubmit =
    !busy &&
    Boolean(baseUrl.trim()) &&
    Boolean(model.trim()) &&
    (!selectedPreset.requiresKey || Boolean(apiKey.trim()));

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSave({
      providerId: selectedPreset.id,
      label: label.trim() || undefined,
      baseUrl: baseUrl.trim(),
      apiKey: isLocalComfy ? undefined : apiKey.trim() || undefined,
      model: model.trim(),
      cutoutUrl: isCustom && cutoutUrl.trim() ? cutoutUrl.trim() : undefined,
    });
  };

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
                    onChange={(e) => {
                      if (e.target.value === CUSTOM_MODEL_SENTINEL) {
                        setCustomModelMode(true);
                      } else {
                        setModel(e.target.value);
                      }
                    }}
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
                        onClick={() => {
                          setCustomModelMode(false);
                          setModel(selectedPreset.defaultModel);
                        }}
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
