import { openPicker } from "./react-events";
import { fieldKey, commitImageNumber } from "./field-events";
import {
  type ImageFillTriggerProps,
  useImageFillTrigger,
  type ImageInspectorProps,
  useImageInspector,
} from "./useImageInspector";
import {
  ChevronRight,
  Crop,
  ImagePlus,
  RotateCcw,
  TurnClockwise,
  Trash2,
} from "./icons";

import { ImageStudioSection } from "./ImageStudioSection";

export function ImageFillTrigger(props: ImageFillTriggerProps) {
  const { chooseImage, input, locked, hasImage } = useImageFillTrigger(props);

  return (
    <>
      <button
        type="button"
        className={`icon-btn icon-btn-sm ${hasImage ? "active" : ""}`}
        disabled={locked}
        title={hasImage ? "更换图像填充" : "添加图像填充"}
        aria-label="选择图像"
        data-tip={hasImage ? "更换图像填充" : "添加图像填充"}
        data-tip-desc="上传 PNG / JPG / WebP / GIF 作为图层图像填充"
        data-tip-side="left"
        onClick={openPicker(input)}
      >
        <ImagePlus size={13} />
      </button>
      <input
        ref={input}
        type="file"
        disabled={locked}
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={chooseImage}
      />
    </>
  );
}

export function ImageInspector(props: ImageInspectorProps) {
  const model = useImageInspector(props);
  if (!model) return null;
  const {
    beginCropMode,
    rotateImage,
    resetImageAdjustments,
    e,
    node,
    hideWhenEmpty,
    configureImages,
    chooseImage,
    input,
    advancedOpen,
    setAdvancedOpen,
    configured,
    studioBusy,
    activeAction,
    studioFeedback,
    fill,
    asset,
    hasImage,
    adjustmentGesture,
    disabled,
    update,
    showStudio,
    adjustImage,
    generateImage,
    replaceBackground,
    removeBackground,
  } = model;

  return (
    <fieldset className="image-inspector">
      <div className="section-title">
        图像填充
        <div>
          {!hideWhenEmpty && (
            <button
              disabled={disabled}
              title="选择图像"
              aria-label="选择图像"
              data-tip="选择图像"
              onClick={openPicker(input)}
            >
              <ImagePlus size={14} />
            </button>
          )}
          {fill && fill.fit !== "tile" && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              disabled={disabled}
              aria-label="在画布裁切"
              data-tip="在画布裁切"
              data-tip-desc="拖动图像调整焦点，拖手柄缩放，按住 ⌥ 从中心缩放，Enter 完成"
              aria-pressed={e.cropping === node.id}
              onClick={beginCropMode}
            >
              <Crop size={14} />
            </button>
          )}
          {fill && (
            <button
              disabled={disabled}
              title="移除图像"
              aria-label="移除图像"
              data-tip="移除图像"
              onClick={() => update({ image: undefined })}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
      {!hideWhenEmpty && (
        <input
          ref={input}
          disabled={disabled}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={chooseImage}
        />
      )}
      {fill && asset && (
        <>
          <div className="image-meta">
            <img src={asset.data} alt="" />
            <span
              data-tip={asset.name}
              data-tip-desc={asset.width + " × " + asset.height + " px"}
              data-tip-side="left"
            >
              {asset.name}
            </span>
            <select
              disabled={disabled}
              aria-label="图像适配"
              value={fill.fit}
              onChange={(ev) =>
                update({
                  image: { ...fill, fit: ev.target.value as typeof fill.fit },
                })
              }
            >
              <option value="cover">填充</option>
              <option value="contain">适应</option>
              <option value="fill">拉伸</option>
              <option value="tile">平铺</option>
            </select>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              title="图像顺时针旋转 90°"
              disabled={disabled}
              aria-label="图像顺时针旋转 90°"
              data-tip="图像顺时针旋转 90°"
              data-tip-desc="将图像填充顺时针旋转 90°"
              data-tip-side="left"
              onClick={rotateImage}
            >
              <TurnClockwise size={12} />
              {((Math.round(fill.rotation ?? 0) % 360) + 360) % 360}°
            </button>
          </div>
          <div className="image-crop">
            {(
              ["x", "y", fill.fit === "tile" ? "tileScale" : "zoom"] as const
            ).map((k, i) => {
              const scale = i === 2;
              return (
                <ImageNumber
                  disabled={disabled}
                  key={k}
                  suffix={scale ? undefined : "%"}
                  label={
                    [
                      "水平焦点",
                      "垂直焦点",
                      fill.fit === "tile" ? "图块倍率" : "裁切倍率",
                    ][i]
                  }
                  prefix={["X", "Y", "×"][i]}
                  value={fill[k] ?? 1}
                  min={scale ? (k === "tileScale" ? 0.1 : 1) : 0}
                  max={scale ? 8 : 100}
                  step={0.1}
                  commit={(n) => update({ image: { ...fill, [k]: n } })}
                />
              );
            })}
          </div>
          <details className="advanced-properties image-adjustments">
            <summary>图像调色</summary>
            <div className="image-adjustment-fields">
              <ImageNumber
                disabled={disabled}
                label="图像不透明度"
                prefix="不透明度"
                value={Math.round((fill.opacity ?? 1) * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                commit={(value) =>
                  update({
                    image: {
                      ...fill,
                      opacity: value === 100 ? undefined : value / 100,
                    },
                  })
                }
              />
              {(["brightness", "contrast", "saturation"] as const).map(
                (key, i) => (
                  <ImageNumber
                    disabled={disabled}
                    key={key}
                    label={["亮度", "对比度", "饱和度"][i]}
                    prefix={["亮度", "对比度", "饱和度"][i]}
                    value={Math.round((fill[key] ?? 1) * 100)}
                    min={0}
                    max={200}
                    step={1}
                    suffix="%"
                    commit={(n) =>
                      update({
                        image: {
                          ...fill,
                          [key]: n === 100 ? undefined : n / 100,
                        },
                      })
                    }
                  />
                ),
              )}
            </div>
            <div className="image-adjustment-actions">
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((v) => !v)}
              >
                <ChevronRight size={12} />
                <span>高级调色</span>
              </button>
              <button
                className="icon-btn icon-btn-sm"
                title="重置图像调色"
                aria-label="重置图像调色"
                data-tip="重置图像调色"
                data-tip-desc="恢复默认亮度、对比度、饱和度、高级调色，保留图像方向与不透明度"
                disabled={
                  disabled ||
                  ([fill.brightness, fill.contrast, fill.saturation].every(
                    (v) => (v ?? 1) === 1,
                  ) &&
                    [
                      fill.exposure,
                      fill.temperature,
                      fill.tint,
                      fill.highlights,
                      fill.shadows,
                    ].every((v) => !v))
                }
                onClick={resetImageAdjustments}
              >
                <RotateCcw size={13} />
              </button>
            </div>
            {advancedOpen && (
              <div className="image-adjustment-sliders">
                {(
                  [
                    ["exposure", "曝光"],
                    ["temperature", "色温"],
                    ["tint", "色调"],
                    ["highlights", "高光"],
                    ["shadows", "阴影"],
                  ] as const
                ).map(([key, label]) => {
                  const pct = Math.round((fill[key] ?? 0) * 100);
                  return (
                    <label key={key}>
                      <span>{label}</span>
                      <input
                        disabled={disabled}
                        type="range"
                        aria-label={label}
                        min={-100}
                        max={100}
                        step={1}
                        value={pct}
                        {...adjustmentGesture.events}
                        onChange={(ev) => adjustImage(key, ev)}
                      />
                      <span>{pct > 0 ? `+${pct}%` : `${pct}%`}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </details>
        </>
      )}
      {showStudio && (
        <ImageStudioSection
          key={node.id}
          hasImage={hasImage}
          disabled={disabled}
          configured={configured}
          busy={studioBusy}
          activeAction={activeAction}
          error={studioFeedback?.error}
          lastNote={studioFeedback?.note}
          onGenerate={generateImage}
          onReplaceBg={replaceBackground}
          onRemoveBg={removeBackground}
          onOpenConfig={configureImages}
        />
      )}
    </fieldset>
  );
}

function ImageNumber({
  disabled,
  label,
  prefix,
  value,
  min,
  max,
  step,
  suffix,
  commit,
}: {
  label: string;
  disabled: boolean;
  prefix: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  commit: (value: number) => void;
}) {
  return (
    <label className="property-field" data-tip={label}>
      <span>{prefix}</span>
      <input
        type="number"
        aria-label={label}
        disabled={disabled}
        key={value}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        onBlur={commitImageNumber(value, commit)}
        onKeyDown={fieldKey(value)}
      />
      {suffix && <small>{suffix}</small>}
    </label>
  );
}
