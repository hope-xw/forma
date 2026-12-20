import {
  CheckCircle2,
  Eraser,
  ImagePlus,
  LoaderCircle,
  Replace,
  Settings2,
  Sparkles,
} from "./icons";
import "./agent-wave-a.css";

import {
  useImageStudioSection,
  IMAGE_STUDIO_ASPECT_RATIOS,
  type ImageStudioSectionProps,
  type ImageStudioAspectRatio,
} from "./useImageStudioSection";
export type { ImageStudioAction } from "./agent/models";
export {
  IMAGE_STUDIO_ASPECT_RATIOS,
  type ImageStudioSectionProps,
  type ImageStudioAspectRatio,
} from "./useImageStudioSection";
export function ImageStudioSection(props: ImageStudioSectionProps) {
  const {
    hasImage,
    disabled,
    configured,
    busy,
    activeAction,
    error,
    lastNote,
    onOpenConfig,
    prompt,
    aspectRatio,
    setAspectRatio,
    localHint,
    promptInputRef,
    controlsLocked,
    generateDisabled,
    replaceBgDisabled,
    removeBgDisabled,
    handleGenerate,
    handleReplaceBg,
    handleRemoveBg,
    handlePromptKey,
    editPrompt,
  } = useImageStudioSection(props);
  return (
    <section className="wave-image-studio" aria-label="AI 图像工作室">
      <div className="wave-image-studio-head">
        <span className="wave-image-studio-title">
          <Sparkles size={12} aria-hidden="true" />
          <span>AI 图像工作台</span>
        </span>
        <button
          type="button"
          className={
            configured
              ? "icon-btn icon-btn-sm"
              : "wave-btn-secondary wave-btn-sm"
          }
          disabled={disabled}
          aria-label="配置生图服务"
          title="生图插件设置"
          data-tip="配置生图服务"
          data-tip-desc="管理 OpenAI / FLUX / 豆包 / 硅基流动 / 本机 ComfyUI 插件"
          data-tip-side="left"
          onClick={onOpenConfig}
        >
          <Settings2 size={12} />
          {!configured && "配置生图服务"}
        </button>
      </div>

      {!configured && (
        <div className="wave-image-studio-banner" role="status">
          去背可离线使用，生图和换背景需先配置。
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
              : "描述图像或新背景"
          }
          value={prompt}
          onChange={editPrompt}
          onKeyDown={handlePromptKey}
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
            <LoaderCircle size={11} className="agent-spin" />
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
            <LoaderCircle size={11} className="agent-spin" />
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
            <LoaderCircle size={11} className="agent-spin" />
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
