import { type SizeLimitsProps, useSizeLimits } from "./useSizeLimits";
import { DraftNumberInput } from "./GridTracks";
import { propertyLabels } from "../domain/design-properties";
import { TokenBinding } from "./TokenBinding";
export function SizeLimits(props: SizeLimitsProps) {
  const {
    validateLimit,
    editor,
    nodes,
    disabled,
    summary,
    clearLimit,
    setLimit,
  } = useSizeLimits(props);

  return (
    <details className="size-limits advanced-properties">
      <summary>
        尺寸范围{summary.length > 0 && " · " + summary.join(" / ")}
      </summary>
      <div className="property-grid">
        {(["minWidth", "maxWidth", "minHeight", "maxHeight"] as const).map(
          (key) => {
            const value = nodes[0].style[key],
              mixed = nodes.some((n) => n.style[key] !== value);
            return (
              <label
                className="property-field"
                key={key}
                title={propertyLabels[key]}
              >
                <span>{propertyLabels[key]}</span>
                <DraftNumberInput
                  aria-label={propertyLabels[key]}
                  feedback="tooltip"
                  validate={(next) => validateLimit(key, next)}
                  min={1}
                  max={10000}
                  key={nodes.map((n) => n.id + "=" + n.style[key]).join(",")}
                  placeholder={mixed ? "多值" : "—"}
                  disabled={disabled}
                  value={mixed ? undefined : value}
                  onClear={() => clearLimit(mixed, value, key)}
                  onCommit={(next) => setLimit(key, next)}
                />
                <TokenBinding
                  editor={editor}
                  property={key}
                  disabled={disabled}
                />
              </label>
            );
          },
        )}
      </div>
    </details>
  );
}
