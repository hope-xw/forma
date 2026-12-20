import { preventDefault, stopPropagation } from "./react-events";
import { type InlineTextProps, useInlineText } from "./useInlineText";
import { typeSettings } from "../domain/font-settings";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Check,
  RemoveFormatting,
  CaseSensitive,
} from "./icons";
import { createPortal } from "react-dom";

export { InlineTextContext } from "./useInlineText";

export function InlineText(props: InlineTextProps) {
  const {
    beginComposition,
    endComposition,
    pasteText,
    handleTextKeys,
    handleFamilyKey,
    handleSettingsKey,
    handleLetterSpacingKey,
    handleSizeKey,
    resetFormat,
    node,
    e,
    toolbarHost,
    input,
    toolbar,
    selected,
    typeOptions,
    setTypeOptions,
    activeMarks,
    remember,
    sync,
    format,
    toggle,
    finish,
    blur,
    s,
    applyFamily,
    applyTypeSetting,
    clearValidation,
    applyLetterSpacing,
    applyFontSize,
  } = useInlineText(props);

  return (
    <>
      <span
        role="textbox"
        aria-multiline="true"
        aria-label="画布文本编辑"
        contentEditable
        suppressContentEditableWarning
        ref={input}
        className="inline-text-editor"
        style={
          node.style.leadingTrim === "cap"
            ? {
                display: "block",
                textBoxTrim: "trim-both",
                textBoxEdge: "cap alphabetic",
              }
            : undefined
        }
        onPointerDown={stopPropagation}
        onDoubleClick={stopPropagation}
        onInput={sync}
        onCompositionStart={beginComposition}
        onCompositionEnd={endComposition}
        onPaste={pasteText}
        onDrop={preventDefault}
        onBlur={blur}
        onKeyDown={handleTextKeys}
      />
      {toolbarHost &&
        createPortal(
          <div
            ref={toolbar}
            className="vector-tools text-tools"
            onPointerDownCapture={remember}
            onPointerDown={stopPropagation}
            onBlur={blur}
          >
            {(
              [
                [Bold, "局部加粗", "bold", "⌘B", activeMarks.bold],
                [Italic, "局部斜体", "italic", "⌘I", activeMarks.italic],
                [
                  Underline,
                  "局部下划线",
                  "underline",
                  "⌘U",
                  activeMarks.underline,
                ],
                [
                  Strikethrough,
                  "局部删除线",
                  "line-through",
                  "⇧⌘X",
                  activeMarks.strike,
                ],
              ] as const
            ).map(([Icon, label, kind, kbd, pressed]) => (
              <button
                key={kind}
                className="icon-btn icon-btn-sm"
                title={label}
                aria-label={label}
                aria-pressed={pressed}
                data-tip={label}
                data-tip-kbd={kbd || undefined}
                data-tip-desc={!selected ? "请先拖选一段文字" : undefined}
                data-tip-side="bottom"
                disabled={!selected}
                onMouseDown={preventDefault}
                onClick={() => toggle(kind)}
              >
                <Icon size={14} />
              </button>
            ))}
            <button
              className="icon-btn icon-btn-sm"
              title="选区字体设置"
              aria-label="选区字体设置"
              data-tip="选区字体设置"
              aria-expanded={typeOptions}
              aria-pressed={typeOptions}
              disabled={!selected}
              onMouseDown={preventDefault}
              onClick={() => setTypeOptions((v) => !v)}
            >
              <CaseSensitive size={16} />
            </button>
            {typeOptions && (
              <div className="inline-type-options">
                <label>
                  字体
                  <input
                    aria-label="选区字体族"
                    maxLength={200}
                    list="inline-font-families"
                    placeholder={s.fontFamily ?? "system-ui"}
                    onBlur={(ev) => applyFamily(ev.currentTarget.value)}
                    onKeyDown={handleFamilyKey}
                  />
                </label>
                {typeSettings.map(({ key, label, example }) => (
                  <label key={key}>
                    {label}
                    <input
                      aria-label={"选区" + label}
                      placeholder={example}
                      onBlur={(ev) => applyTypeSetting(key, example, ev)}
                      onKeyDown={(ev) => handleSettingsKey(key, example, ev)}
                      onInput={clearValidation}
                    />
                  </label>
                ))}
                <label>
                  字距
                  <input
                    aria-label="选区字距"
                    type="number"
                    step="0.1"
                    min="-100"
                    max="500"
                    onBlur={applyLetterSpacing}
                    onKeyDown={handleLetterSpacingKey}
                  />
                </label>
                <datalist id="inline-font-families">
                  {[
                    ...Object.values(e.doc.fonts ?? {}).map((f) => f.name),
                    "system-ui",
                    "sans-serif",
                    "serif",
                    "monospace",
                  ].map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
                <label>
                  字重
                  <select
                    aria-label="选区字重"
                    defaultValue=""
                    onChange={(ev) =>
                      format({ fontWeight: Number(ev.target.value) })
                    }
                  >
                    <option value="" disabled>
                      选择字重
                    </option>
                    {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <input
              aria-label="选区字号"
              title="选区字号"
              type="number"
              min="1"
              max="500"
              disabled={!selected}
              placeholder={String(s.fontSize)}
              onBlur={applyFontSize}
              onKeyDown={handleSizeKey}
            />
            <input
              type="color"
              aria-label="选区文字颜色"
              title="选区文字颜色"
              defaultValue={s.color}
              disabled={!selected}
              onChange={(ev) => format({ color: ev.target.value })}
            />
            <button
              className="icon-btn icon-btn-sm"
              title="清除局部格式"
              aria-label="清除局部格式"
              data-tip="清除局部格式"
              disabled={!selected}
              onMouseDown={preventDefault}
              onClick={resetFormat}
            >
              <RemoveFormatting size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="提交文字"
              aria-label="提交文字"
              data-tip="提交文字"
              data-tip-kbd="Esc / ⌘↵"
              onMouseDown={preventDefault}
              onClick={() => finish()}
            >
              <Check size={14} />
            </button>
          </div>,
          toolbarHost,
        )}
    </>
  );
}
