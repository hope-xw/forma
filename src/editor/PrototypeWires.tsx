import { stopAndRun, stopPropagation } from "./react-events";
import {
  type PrototypeWiresProps,
  usePrototypeWires,
  type Link,
} from "./usePrototypeWires";
import { Play, Plus } from "./icons";
import type { Point } from "../domain/geometry";
import { isLocked } from "../domain/tree";

const WIRE_BLUE = "var(--forma-selection)";

export function PrototypeWires(props: PrototypeWiresProps) {
  const {
    startLink,
    moveLink,
    finishLink,
    handleLinkKeys,
    selectWire,
    activateWire,
    runFlow,
    cancelPicker,
    chooseTarget,
    e,
    viewport,
    surface,
    drag,
    setDrag,
    picker,
    setPicker,
    arrow,
    mutedArrow,
    project,
    rect,
    boards,
    flowBoards,
    ambientWires,
    source,
    box,
    start,
    endpoint,
    dragPath,
    local,
    highlight,
  } = usePrototypeWires(props);

  function handle(key: string, label: string, p: Point, link: Link | null) {
    if (!source) return null;
    return (
      <button
        key={key}
        type="button"
        className={"wire-handle" + (link ? " wire-target" : " wire-source")}
        data-tip={link ? "单击选择目标，拖至空白断开" : label}
        title={link ? `${label}（拖至空白画布可断开）` : label}
        aria-label={label}
        disabled={isLocked(e.doc, source.id)}
        style={{ left: p.x, top: p.y }}
        onPointerDown={(ev) => startLink(link, ev)}
        onPointerMove={moveLink}
        onPointerUp={finishLink}
        onPointerCancel={() => setDrag(null)}
        onLostPointerCapture={() => setDrag(null)}
        onKeyDown={(ev) => handleLinkKeys(link, ev)}
        onClick={(event) => activateWire(event, link)}
      >
        {!link && <Plus size={11} />}
      </button>
    );
  }
  return (
    <div ref={surface} className="wire-layer">
      <svg aria-hidden="true">
        <defs>
          <marker
            id={arrow}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0 0L8 4L0 8Z" fill={WIRE_BLUE} />
          </marker>
          <marker
            id={mutedArrow}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0 0L8 4L0 8Z" fill={WIRE_BLUE} fillOpacity="0.4" />
          </marker>
        </defs>
        {ambientWires.map((w) => (
          <path
            key={w.key}
            d={w.d}
            fill="none"
            stroke={WIRE_BLUE}
            strokeOpacity={0.35}
            strokeWidth={1.5}
            strokeDasharray={w.dashed ? "4 3" : undefined}
            markerEnd={`url(#${mutedArrow})`}
          />
        ))}
        {local.map((l) => (
          <path
            key={l.branch + l.index}
            d={endpoint(l).d}
            fill="none"
            stroke={WIRE_BLUE}
            strokeWidth={2}
            strokeDasharray={l.branch === "otherwise" ? "4 3" : undefined}
            markerEnd={`url(#${arrow})`}
          />
        ))}
        {ambientWires.map((wire) => (
          <path
            key={"hit-" + wire.key}
            className="wire-hit"
            d={wire.d}
            onPointerDown={stopPropagation}
            onClick={(event) => selectWire(wire, event)}
          />
        ))}
        {source &&
          !isLocked(e.doc, source.id) &&
          local.map((link) => (
            <path
              key={"hit-" + link.branch + link.index}
              className="wire-hit wire-hit-selected"
              d={endpoint(link).d}
              onPointerDown={stopPropagation}
              onClick={stopAndRun(() => setPicker({ link }))}
            />
          ))}
        {drag && (
          <path
            d={dragPath(drag.point)}
            fill="none"
            stroke={WIRE_BLUE}
            strokeWidth={2}
            strokeDasharray="5 3"
          />
        )}
        {highlight && (
          <rect
            x={project(highlight).x}
            y={project(highlight).y}
            width={highlight.width * viewport.zoom}
            height={highlight.height * viewport.zoom}
            stroke={WIRE_BLUE}
            strokeWidth={2}
            fill="color-mix(in srgb, var(--forma-selection) 6%, transparent)"
          />
        )}
      </svg>
      {flowBoards.map((board) => {
        const b = rect(board.id);
        if (!b) return null;
        const pos = project({ x: b.x, y: b.y });
        return (
          <button
            key={`flow-${board.id}`}
            type="button"
            className="flow-canvas-badge"
            style={{ left: pos.x, top: pos.y - 24 }}
            aria-label={`播放流程 ${board.interaction!.flow}`}
            data-tip={`从「${board.interaction!.flow}」开始预览`}
            onPointerDown={stopPropagation}
            onClick={(ev) => runFlow(board, ev)}
          >
            <Play size={10} fill="currentColor" />
            <span>{board.interaction!.flow}</span>
          </button>
        );
      })}
      {source &&
        box &&
        local.map((l) => {
          const ep = endpoint(l);
          return handle(
            l.branch + l.index,
            "调整连接至 " + e.doc.nodes.find((n) => n.id === l.target)!.name,
            { x: ep.x, y: ep.y },
            l,
          );
        })}
      {source &&
        box &&
        handle("new", "新建原型连接", { x: start.x + 9, y: start.y }, null)}
      {source && box && picker && (
        <select
          autoFocus
          className="wire-picker"
          style={{
            left: Math.max(
              4,
              Math.min(
                start.x + 14,
                (surface.current?.clientWidth ?? 200) - 180,
              ),
            ),
            top: Math.max(
              4,
              Math.min(
                start.y + 12,
                (surface.current?.clientHeight ?? 40) - 36,
              ),
            ),
          }}
          aria-label="连接目标画板"
          defaultValue={picker.link?.target ?? ""}
          onKeyDown={cancelPicker}
          onBlur={() => setPicker(null)}
          onPointerDown={stopPropagation}
          onChange={chooseTarget}
        >
          {!picker.link && (
            <option value="" disabled>
              选择画板
            </option>
          )}
          {picker.link && (
            <option data-disconnect="true" value="">
              断开连接
            </option>
          )}
          {boards.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
