import { onDetailsToggle } from "./react-events";
import {
  type SelectionColorsProps,
  useSelectionColors,
} from "./useSelectionColors";
import { MatchColor } from "./icons";
import { displayColor } from "../domain/color-profile";
import { ColorField } from "./ColorField";

export function SelectionColors(props: SelectionColorsProps) {
  const {
    updateSelectedColor,
    selectMatches,
    profile,
    open,
    setOpen,
    activeSlot,
    previewBlocked,
    entries,
  } = useSelectionColors(props);

  return (
    <section>
      <details
        className="advanced-properties"
        open={open}
        onToggle={onDetailsToggle(setOpen)}
      >
        <summary
          title="查看并批量替换选区及子层的颜色（含填充、渐变、描边、矢量和富文本）；跳过锁定图层"
          style={{ display: "flex", alignItems: "center", gap: 6 }}
        >
          <span>选区纯色</span>
          {entries.length > 0 && (
            <span
              style={{
                marginLeft: "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
              }}
            >
              {entries.slice(0, 5).map(([hex]) => (
                <i
                  key={hex}
                  aria-hidden="true"
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 2,
                    border: "1px solid var(--border-strong)",
                    background: displayColor(hex, profile),
                    display: "inline-block",
                  }}
                />
              ))}
              <small style={{ color: "var(--text-muted)", marginLeft: 2 }}>
                {entries.length}
              </small>
            </span>
          )}
        </summary>
        {entries.map(([color, slots]) => {
          const slotKeys = slots.map((slot) =>
            JSON.stringify([
              slot.id,
              slot.kind,
              "index" in slot ? slot.index : null,
              slot.kind === "gradientStop" ? slot.paintIndex : null,
              slot.kind === "gradientStop" && Boolean(slot.stroke),
            ]),
          );
          const rowKey =
            activeSlot.current && slotKeys.includes(activeSlot.current)
              ? activeSlot.current
              : slotKeys[0];
          const varName = slots.find(
            (s) => "variableName" in s && s.variableName,
          );
          const matchingIds = [...new Set(slots.map((s) => s.id))];
          return (
            <div className="selection-color-row" key={rowKey}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <ColorField
                  label={"选区颜色 " + color}
                  color={color}
                  allowAlpha={false}
                  disabled={previewBlocked}
                  onChange={(value) =>
                    updateSelectedColor(rowKey, color, slots, value)
                  }
                />
                {varName &&
                  "variableName" in varName &&
                  varName.variableName && (
                    <small
                      style={{
                        display: "block",
                        fontSize: 10,
                        color: "var(--figma-blue)",
                        marginTop: 2,
                      }}
                    >
                      变量: {varName.variableName}
                    </small>
                  )}
              </div>
              <small title="引用位置数" style={{ color: "var(--text-muted)" }}>
                {slots.length}
              </small>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`选中所有使用颜色 ${color} 的图层`}
                data-tip="选中匹配图层"
                data-tip-desc={`选中此区域内使用 ${color.toUpperCase()} 的 ${matchingIds.length} 个图层`}
                data-tip-side="left"
                onClick={() => selectMatches(matchingIds)}
              >
                <MatchColor size={12} />
              </button>
            </div>
          );
        })}
      </details>
    </section>
  );
}
