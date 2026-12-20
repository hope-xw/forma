import {
  useAxis,
  useFontAssets,
  type AxisProps,
  type FontAssetsProps,
} from "./useFontAssets";

import { fontTagNames, settingsMap } from "../domain/font-settings";
import { Upload } from "./icons";

function Axis(props: AxisProps) {
  const {
    beginAxisDrag,
    previewAxis,
    endAxisDrag,
    loseAxisCapture,
    handleAxisSliderKey,
    finishAxisKey,
    blurAxisSlider,
    finishAxisInput,
    handleAxisInputKey,
    axis,
    value,
    mixed,
    disabled,
    draft,
    val,
    discard,
  } = useAxis(props);

  return (
    <label className="font-axis">
      <span title={axis.tag}>{fontTagNames[axis.tag] ?? axis.tag}</span>
      <input
        aria-label={axis.tag + " 滑块"}
        type="range"
        disabled={disabled}
        min={axis.min}
        max={axis.max}
        step="any"
        value={val}
        aria-valuetext={draft === null && mixed ? "多值" : String(val)}
        onPointerDown={beginAxisDrag}
        onChange={previewAxis}
        onPointerUp={endAxisDrag}
        onPointerCancel={discard}
        onLostPointerCapture={loseAxisCapture}
        onKeyDown={handleAxisSliderKey}
        onKeyUp={finishAxisKey}
        onBlur={blurAxisSlider}
      />
      <input
        type="number"
        disabled={disabled}
        aria-label={axis.tag + " 轴值"}
        key={String(mixed) + ":" + value}
        min={axis.min}
        max={axis.max}
        step="any"
        placeholder={mixed ? "多值" : undefined}
        defaultValue={mixed ? "" : value}
        onBlur={finishAxisInput}
        onKeyDown={handleAxisInputKey}
      />
    </label>
  );
}
export function FontAssets(props: FontAssetsProps) {
  const {
    openFontPicker,
    e,
    nodes,
    input,
    choices,
    chooseFont,
    selectionKey,
    locked,
    sharedFamily,
    family,
    asset,
    changeFontFamily,
    importFont,
    changeFontAxis,
    changeFontFeature,
  } = useFontAssets(props);

  return (
    <>
      <div className="font-resource">
        <select
          aria-label="文件字体"
          disabled={locked}
          value={!sharedFamily ? "mixed" : (family ?? "")}
          onChange={changeFontFamily}
        >
          <option value="mixed" hidden>
            多值
          </option>
          <option value="">系统字体</option>
          {family && !asset && (
            <option value={family} title={family}>
              自定义字体
            </option>
          )}
          {Object.entries(e.doc.fonts ?? {}).map(([id, f]) => (
            <option key={id} value={id}>
              {f.name}
            </option>
          ))}
        </select>
        <button
          className="icon-btn icon-btn-sm"
          disabled={locked || !!choices}
          aria-label="导入字体"
          data-tip="导入字体"
          data-tip-desc="导入 TTF、OTF、TTC、WOFF 或 WOFF2 字体，嵌入设计文件与 React 导出工程"
          data-tip-side="left"
          onClick={openFontPicker}
        >
          <Upload size={14} />
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".ttf,.otf,.ttc,.otc,.woff,.woff2"
          onChange={importFont}
        />
      </div>
      {choices && (
        <label className="mode-row">
          <span>字体集字面</span>
          <select
            aria-label="选择字体集字面"
            value=""
            onChange={(event) => chooseFont(event.currentTarget.value)}
          >
            <option value="" disabled>
              选择字面…
            </option>
            {choices.map((face) => (
              <option key={face.faceIndex} value={face.faceIndex}>
                {face.family} · {face.weight}
                {face.italic ? " 斜体" : ""} · #{face.faceIndex + 1}
              </option>
            ))}
            <option value="cancel">取消导入</option>
          </select>
        </label>
      )}
      {asset && asset.axes.length > 0 && (
        <details className="advanced-properties">
          <summary>字体轴 · {asset.axes.length}</summary>
          {asset.axes.map((a) => {
            const first =
              settingsMap(nodes[0].style.fontVariationSettings).get(a.tag) ??
              a.default;
            return (
              <Axis
                key={selectionKey + a.tag}
                axis={a}
                disabled={locked}
                value={first}
                mixed={nodes.some(
                  (n) =>
                    (settingsMap(n.style.fontVariationSettings).get(a.tag) ??
                      a.default) !== first,
                )}
                commit={(v) => changeFontAxis(a, v)}
              />
            );
          })}
        </details>
      )}
      {asset && !!asset.features?.length && (
        <details className="advanced-properties">
          <summary>OpenType 字形 · {asset.features.length}</summary>
          {asset.features.map((tag) => {
            const vals = nodes.map((n) =>
              settingsMap(n.style.fontFeatureSettings).get(tag),
            );
            const shared = vals.every((v) => v === vals[0]);
            return (
              <label className="mode-row" key={tag}>
                <span title={tag}>{fontTagNames[tag] ?? tag}</span>
                <select
                  aria-label={"字体特性 " + tag}
                  disabled={locked}
                  value={shared ? String(vals[0] ?? "default") : "mixed"}
                  onChange={(ev) => changeFontFeature(tag, ev)}
                >
                  <option value="mixed" hidden>
                    多值
                  </option>
                  <option value="default">字体默认</option>
                  <option value="1">启用</option>
                  <option value="0">关闭</option>
                  {shared && vals[0] !== undefined && vals[0] > 1 && (
                    <option value={vals[0]}>{vals[0]}</option>
                  )}
                </select>
              </label>
            );
          })}
        </details>
      )}
    </>
  );
}
