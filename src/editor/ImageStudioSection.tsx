import { useRef, useState } from "react";
import {
  CheckCircle2,
  Eraser,
  ImagePlus,
  Loader2,
  Replace,
  Settings2,
  Sparkles,
} from "lucide-react";
import "./agent-wave-a.css";

export type ImageStudioAction = "generate" | "replace_bg" | "remove_bg";
export type ImageStudioAspectRatio = "1:1" | "16:9" | "9:16" | "4:3";

export const IMAGE_STUDIO_ASPECT_RATIOS: readonly ImageStudioAspectRatio[] = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
];

export interface ImageStudioSectionProps {
  hasImage: boolean;
  disabled?: boolean;
  configured: boolean;
  busy: boolean;
  activeAction?: ImageStudioAction | null;
  error?: string;
  lastNote?: string;
  onGenerate(prompt: string, aspectRatio: string): void;
  onReplaceBg(prompt: string): void;
  onRemoveBg(): void;
  onOpenConfig(): void;
}

/** Compact UI3 AI image generation, background replacement, and cutout controls. */
export function ImageStudioSection({
  hasImage,
  disabled = false,
  configured,
  busy,
  activeAction = null,
  error,
  lastNote,
  onGenerate,
  onReplaceBg,
  onRemoveBg,
  onOpenConfig,
}: ImageStudioSectionProps) {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<ImageStudioAspectRatio>("1:1");
  const [localHint, setLocalHint] = useState("");
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const controlsLocked = disabled || busy;
  const generateDisabled = controlsLocked || !configured;
  const replaceBgDisabled = controlsLocked || !hasImage || !configured;
  const removeBgDisabled = controlsLocked || !hasImage;

  const handleGenerate = () => {
    if (generateDisabled) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setLocalHint("请先输入生图描述词，再点击「AI 生图」");
      promptInputRef.current?.focus();
      return;
    }
    setLocalHint("");
    onGenerate(trimmed, aspectRatio);
  };

  const handleReplaceBg = () => {
    if (replaceBgDisabled) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setLocalHint("请输入期望的新背景描述，再点击「换背景」");
      promptInputRef.current?.focus();
      return;
    }
    setLocalHint("");
    onReplaceBg(trimmed);
  };

  const handleRemoveBg = () => {
    if (removeBgDisabled) return;
    setLocalHint("");
    onRemoveBg();
  };

  return (
    <section className="wave-image-studio" aria-label="AI 图像工作室">
      <div className="wave-image-studio-head">
        <span className="wave-image-studio-title">
          <Sparkles size={12} aria-hidden="true" />
          <span>AI 图像工作台</span>
        </span>
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          disabled={disabled}
          aria-label="配置生图服务"
          title="生图插件设置"
          data-tip="配置生图服务"
          data-tip-desc="管理 OpenAI / FLUX / 豆包 / 硅基流动 / 本机 ComfyUI 插件"
          data-tip-side="left"
          onClick={onOpenConfig}
        >
          <Settings2 size={12} />
        </button>
      </div>

      {!configured && (
        <div className="wave-image-studio-banner" role="status">
          <span>
            未配置云端生图插件；「去背抠图」支持本机离线前景抠图，生图与换背景请先配置服务。
          </span>
          <button
            type="button"
            className="wave-btn-primary wave-btn-sm"
            disabled={disabled}
            aria-label="前往配置生图服务"
            title="配置生图服务"
            data-tip="配置生图服务"
            data-tip-desc="连接 BYOK 云端生图密钥或本机 ComfyUI 地址"
            data-tip-side="left"
            onClick={onOpenConfig}
          >
            配置生图服务
          </button>
        </div>
      )}

      <div className="wave-image-studio-prompt-row">
        <input
          ref={promptInputRef}
          type="text"
          className="wave-image-studio-prompt"
          disabled={controlsLocked}
          aria-label="AI 生图或换背景提示词"
          data-tip="图像描述提示词"
          data-tip-desc="输入画面主体、光影质感或替换后的新背景描述"
          data-tip-side="left"
          placeholder={
            configured
              ? "输入生图内容或目标背景，如：极简柔光大理石展台"
              : "配置生图服务后可输入生图 / 换背景提示词"
          }
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (localHint) setLocalHint("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleGenerate();
            }
          }}
        />
        <select
          className="wave-image-studio-ratio"
          disabled={controlsLocked}
          aria-label="生图纵横比"
          title="生图纵横比"
          data-tip="生图纵横比"
          data-tip-desc="选择 AI 生成图像的画幅比例"
          data-tip-side="left"
          value={aspectRatio}
          onChange={(e) =>
            setAspectRatio(e.target.value as ImageStudioAspectRatio)
          }
        >
          {IMAGE_STUDIO_ASPECT_RATIOS.map((ratio) => (
            <option key={ratio} value={ratio}>
              {ratio}
            </option>
          ))}
        </select>
      </div>

      <div
        className="wave-image-studio-actions"
        role="group"
        aria-label="AI 图像操作"
      >
        <button
          type="button"
          className="wave-btn-primary is-purple wave-btn-sm"
          disabled={generateDisabled}
          aria-label="AI 生图"
          title={configured ? "AI 生图" : "需先配置生图服务"}
          data-tip="AI 生图"
          data-tip-desc={
            configured
              ? "根据提示词生成位图并写入当前图层"
              : "请先点击「配置生图服务」绑定插件"
          }
          data-tip-side="top"
          onClick={handleGenerate}
        >
          {busy && activeAction === "generate" ? (
            <Loader2 size={11} className="agent-spin" />
          ) : (
            <ImagePlus size={11} />
          )}
          AI 生图
        </button>

        <button
          type="button"
          className="wave-btn-secondary wave-btn-sm"
          disabled={replaceBgDisabled}
          aria-label="换背景"
          title={
            !hasImage
              ? "请先为图层置入图像"
              : !configured
                ? "需先配置生图服务"
                : "替换图像背景"
          }
          data-tip="换背景"
          data-tip-desc={
            !hasImage
              ? "当前图层尚无位图，请先置入或生成图像"
              : configured
                ? "保留主体并按提示词重绘图像背景"
                : "请先配置生图服务以启用云端换背景"
          }
          data-tip-side="top"
          onClick={handleReplaceBg}
        >
          {busy && activeAction === "replace_bg" ? (
            <Loader2 size={11} className="agent-spin" />
          ) : (
            <Replace size={11} />
          )}
          换背景
        </button>

        <button
          type="button"
          className="wave-btn-secondary wave-btn-sm"
          disabled={removeBgDisabled}
          aria-label="去背抠图"
          title={
            hasImage
              ? "去除背景（支持本机离线与插件抠图）"
              : "请先为图层置入图像"
          }
          data-tip="去背抠图"
          data-tip-desc={
            hasImage
              ? "优先调用远程抠图插件，未配置时自动使用本机离线前景抠图"
              : "当前图层尚无位图，请先置入或生成图像"
          }
          data-tip-side="top"
          onClick={handleRemoveBg}
        >
          {busy && activeAction === "remove_bg" ? (
            <Loader2 size={11} className="agent-spin" />
          ) : (
            <Eraser size={11} />
          )}
          去背抠图
        </button>
      </div>

      {localHint && (
        <div className="wave-image-studio-note" role="status">
          {localHint}
        </div>
      )}

      {lastNote && !error && (
        <div className="wave-image-studio-note is-success" role="status">
          <CheckCircle2 size={11} aria-hidden="true" />
          <span>{lastNote}</span>
        </div>
      )}

      {error && (
        <p className="wave-image-studio-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
