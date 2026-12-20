import {
  type VectorInspectorProps,
  useVectorInspector,
} from "./useVectorInspector";
import { DraftNumberInput } from "./GridTracks";
import { isEditActionEnabled } from "./actions";
import { PenTool, Shapes } from "./icons";
import { ColorField } from "./ColorField";
export function VectorInspector(props: VectorInspectorProps) {
  const {
    togglePathEdit,
    node,
    e,
    setIndex,
    vector,
    i,
    path,
    straightLine,
    disabled,
    change,
    outlineStroke,
    changeRadial,
  } = useVectorInspector(props);

  return (
    <section>
      <div className="section-title">
        矢量路径
        <div className="section-actions">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="轮廓化描边"
            title="轮廓化描边 ⇧⌘O"
            data-tip="轮廓化描边"
            data-tip-kbd="⇧⌘O"
            data-tip-desc="将描边转为闭合填充的可编辑矢量轮廓"
            data-tip-side="left"
            disabled={
              disabled ||
              !isEditActionEnabled("outlineStroke", e.actionEligibility)
            }
            onClick={outlineStroke}
          >
            <Shapes size={14} />
          </button>
          <button
            className="icon-btn icon-btn-sm"
            aria-label="编辑锚点"
            aria-pressed={e.editing === node.id}
            data-tip={e.editing === node.id ? "完成路径" : "编辑矢量锚点"}
            data-tip-kbd={e.editing === node.id ? undefined : "Enter"}
            data-tip-desc={
              e.editing === node.id
                ? undefined
                : "进入路径节点与贝塞尔手柄编辑模式"
            }
            data-tip-side="left"
            disabled={disabled}
            onClick={togglePathEdit}
          >
            <PenTool size={14} />
          </button>
        </div>
      </div>
      <fieldset className="vector-properties" disabled={disabled}>
        {vector.radial &&
          (
            [
              "points",
              ...(vector.radial.kind === "star" ? ["innerRatio"] : []),
            ] as const
          ).map((key) => {
            const radial = vector.radial!;
            const isRatio = key === "innerRatio";
            const value =
              isRatio && radial.kind === "star"
                ? Math.round(radial.innerRatio * 100)
                : radial.points;
            const label = isRatio
              ? "内半径 %"
              : radial.kind === "star"
                ? "尖角数"
                : "边数";
            return (
              <label key={key}>
                {label}
                <DraftNumberInput
                  aria-label={label}
                  feedback="inline"
                  key={node.id + ":" + key + ":" + value}
                  disabled={disabled}
                  min={isRatio ? 1 : 3}
                  max={isRatio ? 99 : 64}
                  step={1}
                  value={value}
                  onCommit={(next) => changeRadial(isRatio, radial, next)}
                />
              </label>
            );
          })}
        {vector.paths.length > 1 && (
          <select
            aria-label="路径"
            value={i}
            onChange={(ev) => setIndex(Number(ev.target.value))}
          >
            {vector.paths.map((_, j) => (
              <option key={j} value={j}>
                路径 {j + 1}
              </option>
            ))}
          </select>
        )}
        <label
          className="vector-fill-toggle"
          data-tip={straightLine ? "填充路径" : undefined}
          data-tip-desc={
            straightLine
              ? "直线没有填充面积，弯曲路径或增加锚点后可见"
              : undefined
          }
        >
          <input
            type="checkbox"
            checked={path.fill}
            onChange={(ev) => change({ fill: ev.target.checked })}
          />
          填充路径
        </label>
        {path.fill && (
          <ColorField
            disabled={disabled}
            label="路径填充"
            color={path.fillColor ?? node.style.color}
            alpha={path.fillOpacity ?? 1}
            onChange={(fillColor, fillOpacity) =>
              change({ fillColor, fillOpacity })
            }
          />
        )}
        {path.fill && (
          <label>
            填充规则
            <select
              aria-label="填充规则"
              value={path.fillRule ?? "nonzero"}
              onChange={(ev) =>
                change({ fillRule: ev.target.value as typeof path.fillRule })
              }
            >
              <option value="nonzero">非零</option>
              <option value="evenodd">奇偶</option>
            </select>
          </label>
        )}
        <label>
          描边宽度
          <DraftNumberInput
            aria-label="路径描边宽度"
            key={node.id + ":" + i + ":" + path.strokeWidth}
            min={0}
            max={100}
            value={path.strokeWidth}
            disabled={disabled}
            onCommit={(strokeWidth) => change({ strokeWidth })}
          />
        </label>
        {!path.strokeWidth && (!path.fill || straightLine) && (
          <small className="vector-visibility-note" role="status">
            {straightLine
              ? "直线没有填充面积，请增大描边宽度。"
              : "路径暂不可见，请添加填充或描边。"}
          </small>
        )}
        {!!path.strokeWidth && (
          <ColorField
            disabled={disabled}
            label="路径描边"
            color={path.strokeColor ?? node.style.color}
            alpha={path.strokeOpacity ?? 1}
            onChange={(strokeColor, strokeOpacity) =>
              change({ strokeColor, strokeOpacity })
            }
          />
        )}
        {!!path.strokeWidth && (
          <div className="path-ends">
            {(["lineCap", "lineJoin"] as const).map((key) => (
              <div
                key={key}
                role="group"
                aria-label={key === "lineCap" ? "描边端点" : "描边连接"}
              >
                {(key === "lineCap"
                  ? (["butt", "round", "square"] as const)
                  : (["miter", "round", "bevel"] as const)
                ).map((value, index) => {
                  const label = (
                    key === "lineCap"
                      ? ["平端", "圆端", "方端"]
                      : ["尖角连接", "圆角连接", "斜角连接"]
                  )[index];
                  return (
                    <button
                      aria-label={label}
                      data-tip={label}
                      title={label}
                      key={value}
                      aria-pressed={(path[key] ?? "round") === value}
                      onClick={() => change({ [key]: value })}
                    >
                      <svg
                        data-ui-icon={`${key}-${value}`}
                        width="16"
                        height="16"
                        viewBox="0 0 18 18"
                        aria-hidden="true"
                      >
                        {key === "lineCap" ? (
                          <>
                            <path
                              d="M3 9H12"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.6"
                              strokeLinecap={
                                value as "butt" | "round" | "square"
                              }
                            />
                            <path
                              d="M12 2v14"
                              stroke="currentColor"
                              strokeWidth="1"
                              opacity=".45"
                            />
                          </>
                        ) : (
                          <path
                            d="M3 14l6-10 6 10"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3.6"
                            strokeLinejoin={
                              value as "bevel" | "round" | "miter"
                            }
                          />
                        )}
                      </svg>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </fieldset>
    </section>
  );
}
