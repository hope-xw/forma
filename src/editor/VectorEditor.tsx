import { stopPropagation } from "./react-events";
import { useVectorEditor, type Props } from "./useVectorEditor";
import { displayColor } from "../domain/color-profile";
import {
  Check,
  LinkEndpoints,
  SmoothAnchor,
  BranchPath,
  Minus,
  Plus,
  Spline,
} from "./icons";
import {
  hasHandle,
  pathData,
  type EditablePath,
  type SegmentHit,
} from "../domain/vector-path";

export { normalizeMarqueeRect } from "./useVectorEditor";

export { resolveAnchorClickSelection } from "./useVectorEditor";

export function segmentPreviewPathData(
  paths: EditablePath[],
  { p, c, index }: Pick<SegmentHit, "p" | "c" | "index">,
) {
  const contour = paths[p]?.contours[c];
  if (!contour || contour.anchors.length < 2) return "";
  const a = contour.anchors[index];
  const b =
    contour.anchors[index + 1] ?? (contour.closed && contour.anchors[0]);
  return a && b ? pathData([{ closed: false, anchors: [a, b] }]) : "";
}

export function VectorEditor(props: Props) {
  const model = useVectorEditor(props);
  if (!model) return null;
  const { e, node, refs, state, actions } = model;
  const { a, primarySelected } = state;

  return (
    <>
      <svg
        ref={refs.root}
        className="vector-surface"
        aria-label={node ? "矢量编辑" : "钢笔绘制"}
        onPointerLeave={actions.leaveVector}
        onPointerDown={actions.down}
        onPointerMove={actions.move}
        onPointerUp={actions.end}
        onPointerCancel={actions.cancelPointer}
        onLostPointerCapture={actions.lostPointer}
        onDoubleClick={actions.finishOnDoubleClick}
      >
        <g
          ref={refs.group}
          visibility={state.matrixReady ? undefined : "hidden"}
          transform={`matrix(${state.matrix.a} ${state.matrix.b} ${state.matrix.c} ${state.matrix.d} ${state.matrix.e} ${state.matrix.f})`}
        >
          {!node &&
            state.cursor &&
            state.paths[0].contours[0].anchors.length > 0 && (
              <path
                aria-hidden="true"
                className="pen-guide"
                pointerEvents="none"
                fill="none"
                stroke="var(--forma-selection)"
                strokeWidth={state.unit}
                d={pathData([
                  {
                    closed: false,
                    anchors: [
                      state.paths[0].contours[0].anchors.at(-1)!,
                      state.cursor,
                    ],
                  },
                ])}
              />
            )}
          {state.paths.map((p, j) => (
            <path
              key={j}
              d={pathData(p.contours)}
              fill={
                p.fill
                  ? displayColor(
                      p.fillColor ?? node?.style.color ?? "#161616",
                      e.doc.colorProfile,
                    )
                  : "none"
              }
              fillRule={p.fillRule}
              stroke={
                p.strokeWidth
                  ? displayColor(
                      p.strokeColor ?? node?.style.color ?? "#161616",
                      e.doc.colorProfile,
                    )
                  : "none"
              }
              strokeWidth={p.strokeWidth}
              strokeLinejoin={p.lineJoin ?? "round"}
              opacity={p.opacity}
              fillOpacity={p.fillOpacity}
              strokeOpacity={p.strokeOpacity}
              strokeLinecap={p.lineCap ?? "round"}
            />
          ))}
          {(state.effectiveBend || state.bending) && state.hoveredSegment && (
            <path
              className={
                state.bending
                  ? "vector-bend-segment is-bending"
                  : "vector-bend-segment"
              }
              data-testid="vector-bend-preview"
              d={segmentPreviewPathData(state.paths, state.hoveredSegment)}
              strokeWidth={3 * state.unit}
              style={{ strokeOpacity: 1 }}
            />
          )}
          {state.paths.map((p, j) =>
            p.contours.map((c, k) =>
              c.anchors.map((v, i) => {
                const active = actions.isAnchorSelected({ p: j, c: k, a: i });
                return (
                  <circle
                    key={i}
                    className={
                      active && state.selected.length > 1
                        ? "vector-anchor is-multi-selected"
                        : "vector-anchor"
                    }
                    data-selected={active || undefined}
                    data-path={j}
                    data-contour={k}
                    data-anchor={i}
                    aria-label={"锚点 " + (i + 1)}
                    cx={v.x}
                    cy={v.y}
                    r={4 * state.unit}
                    fill={active ? "var(--forma-selection)" : "white"}
                    stroke="var(--forma-selection)"
                    strokeWidth={1.3 * state.unit}
                  />
                );
              }),
            ),
          )}
          {a &&
            primarySelected &&
            (["incoming", "outgoing"] as const).map(
              (key) =>
                hasHandle(a, a[key]) && (
                  <g key={key}>
                    <line
                      pointerEvents="none"
                      x1={a.x}
                      y1={a.y}
                      x2={a[key].x}
                      y2={a[key].y}
                      stroke="var(--forma-selection)"
                      strokeWidth={state.unit}
                    />
                    <rect
                      data-path={primarySelected.p}
                      data-contour={primarySelected.c}
                      data-anchor={primarySelected.a}
                      data-handle={key}
                      x={a[key].x - 3 * state.unit}
                      y={a[key].y - 3 * state.unit}
                      width={6 * state.unit}
                      height={6 * state.unit}
                      transform={`rotate(45 ${a[key].x} ${a[key].y})`}
                      fill="white"
                      stroke="var(--forma-selection)"
                      strokeWidth={state.unit}
                    />
                  </g>
                ),
            )}
        </g>
        {state.marquee && (
          <rect
            className="vector-marquee-rect"
            data-testid="vector-marquee"
            {...state.marquee}
          />
        )}
      </svg>
      <div className="vector-tools" onPointerDown={stopPropagation}>
        {node && (
          <>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="弯曲工具"
              data-tip="弯曲工具"
              data-tip-desc="拖动曲线段直接拉弯，点击锚点切换平滑或尖角（按住 ⌥ 临时启用）"
              aria-pressed={state.bendMode}
              onClick={actions.toggleBend}
            >
              <Spline size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="从锚点连接分支"
              aria-label="从锚点连接分支"
              aria-pressed={state.branching}
              disabled={state.selected.length !== 1}
              data-tip="从锚点连接分支"
              data-tip-desc="点击空白处延伸，或点击同一区域的不相邻锚点分区"
              onClick={actions.toggleBranching}
            >
              <BranchPath size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="插入中点"
              aria-label="插入中点"
              data-tip="插入中点"
              disabled={state.selected.length !== 1}
              onClick={() => actions.changePoint("split")}
            >
              <Plus size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="删除锚点"
              aria-label="删除锚点"
              data-tip="删除锚点"
              disabled={!state.selected.length}
              onClick={() => actions.changePoint("remove")}
            >
              <Minus size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="平滑 / 尖角"
              aria-label="平滑 / 尖角"
              data-tip="平滑 / 尖角"
              disabled={!state.selected.length}
              onClick={() => actions.changePoint("smooth")}
            >
              <SmoothAnchor size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="闭合 / 断开"
              aria-label="闭合 / 断开"
              data-tip="闭合 / 断开"
              disabled={!state.selected.length}
              onClick={() => actions.changePoint("close")}
            >
              <LinkEndpoints size={14} />
            </button>
            {state.selected.length > 1 && (
              <small
                className="fp-count-pill"
                style={{ alignSelf: "center", whiteSpace: "nowrap" }}
              >
                已选 {state.selected.length} 点
              </small>
            )}
          </>
        )}
        <button
          className="icon-btn icon-btn-sm"
          title="完成路径 Enter"
          aria-label="完成路径"
          data-tip="完成路径编辑"
          data-tip-kbd="Enter"
          data-tip-side="bottom"
          onClick={actions.finishOpenPath}
        >
          <Check size={15} />
        </button>
      </div>
    </>
  );
}
