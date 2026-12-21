import { useField, type FieldProps } from "./useInspectorField";
import { PropertyGlyph } from "./property-icons";

export function Field(props: FieldProps) {
  const {
    focusField,
    finishFieldEdit,
    handleFieldKeys,
    property,
    label,
    prefixText,
    suffix,
    value,
    disabled,
    percent,
    isNumeric,
    disabledHint,
    hint,
    constrained,
    list,
    multilineExample,
    children,
    draft,
    dirty,
    invalid,
    canScrub,
    suppressDragClick,
    changeDraft,
    fillExample,
    scrub,
  } = useField(props);

  const Entry = multilineExample ? "textarea" : "input";
  return (
    <label
      className="property-field"
      title={label}
      data-tip={label}
      style={
        constrained && !invalid && !disabled
          ? { borderColor: "var(--figma-blue)" }
          : undefined
      }
      data-tip-desc={
        invalid
          ? invalid
          : disabled
            ? disabledHint
            : (hint ??
              (isNumeric
                ? (value === undefined
                    ? "所选图层的值不同，输入后统一修改。"
                    : canScrub
                      ? "左右拖动图标，"
                      : "") + "↑↓ 调整，Shift ×10，⌥ ×0.1，支持四则运算"
                : undefined))
      }
      data-tip-side="top"
    >
      <span
        className={`field-prefix ${canScrub ? "scrubbable" : ""}`}
        onPointerDown={scrub}
        onClick={suppressDragClick}
      >
        {prefixText ? (
          <span aria-hidden>{prefixText}</span>
        ) : (
          <PropertyGlyph property={property} label={label} />
        )}
      </span>
      <Entry
        data-escape-local={dirty ? "" : undefined}
        aria-label={label}
        disabled={disabled}
        rows={multilineExample ? 2 : undefined}
        list={list}
        aria-invalid={invalid ? true : undefined}
        aria-description={invalid ? invalid : disabled ? disabledHint : hint}
        value={draft}
        placeholder={value === undefined ? "多值" : (multilineExample ?? "")}
        onFocus={focusField}
        onChange={(e) => changeDraft(e.target.value)}
        onBlur={finishFieldEdit}
        onKeyDown={handleFieldKeys}
      />
      {multilineExample && !disabled && !draft && (
        <button
          type="button"
          className="font-example"
          aria-label={`填入${label}示例`}
          onClick={fillExample}
        >
          填入示例
        </button>
      )}
      {multilineExample && invalid && (
        <small className="component-field-error" role="alert">
          {invalid}
        </small>
      )}
      {percent && <small>%</small>}
      {!percent && suffix && <small>{suffix}</small>}
      {children}
    </label>
  );
}
