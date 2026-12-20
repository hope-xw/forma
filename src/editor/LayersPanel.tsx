import { cancelAndRun, selectInput, whenDragLeaves } from "./react-events";
import { type LayersPanelProps, useLayersPanel } from "./useLayersPanel";
import { layerIcon } from "./layer-icon";
import { SourceName } from "./SourceName";
import { memo } from "react";
import {
  Plus,
  ChevronsDownUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Search,
  Unlock,
  CopyCheck,
  DevReady,
  CheckCircle2,
  ListFilter,
  X,
} from "./icons";
import type { DesignNode } from "../domain/document";
import { instanceAncestor, isLocked } from "../domain/tree";
import { childrenOf } from "../domain/scene-index";
export const LayersPanel = memo(
  function LayersPanelView(props: LayersPanelProps) {
    const { e, actions, state, refs } = useLayersPanel(props);

    function row(node: DesignNode, depth: number): React.ReactNode {
      const children = childrenOf(e.committed, node.id);
      const protectedChild = instanceAncestor(e.committed, node.id);
      const isMaster = state.masters.has(node.id);
      const isSet = !!node.componentSet;
      const Icon = layerIcon(node, isMaster);
      const stateTooltip = isSet
        ? "组件变体集"
        : isMaster
          ? "主组件 · 编辑会同步到文件中的实例"
          : node.instance
            ? "组件实例 · 结构受保护，分离后可修改结构"
            : protectedChild
              ? `属于组件 ${protectedChild.name}，可覆盖文字与外观`
              : undefined;
      return (
        <div
          key={node.id}
          role="treeitem"
          aria-level={depth + 1}
          aria-selected={e.selection.includes(node.id)}
          aria-expanded={children.length ? !actions.closed(node) : undefined}
        >
          <div
            data-instance-state={
              isSet
                ? "component-set"
                : isMaster
                  ? "master-component"
                  : node.instance
                    ? "protected-instance"
                    : protectedChild
                      ? "instance-child"
                      : undefined
            }
            data-layer-id={node.id}
            className={`layer-row ${e.selection.includes(node.id) ? "active" : ""} ${node.parentId === null && node.type === "frame" ? "is-root-frame" : ""} ${node.hidden ? "hidden-layer" : ""} ${state.over?.id === node.id ? `drop-${state.over.zone}` : ""}`}
            style={{ paddingLeft: 6 + depth * 14 }}
            draggable={
              !e.devMode &&
              !isLocked(e.committed, node.id) &&
              !protectedChild &&
              e.renaming !== node.id
            }
            onDragStart={(event) => actions.startLayerDrag(node, event)}
            onDragOver={(event) => actions.dragOverLayer(node, event)}
            onDragEnd={actions.endLayerDrag}
            onDrop={(event) => actions.dropLayer(node, event)}
            onContextMenu={(event) => actions.openLayerMenu(node, event)}
          >
            <button
              className="tree-toggle"
              aria-label={`${actions.closed(node) ? "展开" : "折叠"} ${node.name}`}
              data-tip={
                children.length
                  ? actions.closed(node)
                    ? "展开子层"
                    : "折叠子层"
                  : undefined
              }
              disabled={!children.length}
              onClick={() => actions.toggle(node.id)}
            >
              {children.length ? (
                actions.closed(node) ? (
                  <ChevronRight size={12} />
                ) : (
                  <ChevronDown size={12} />
                )
              ) : null}
            </button>
            <button
              className="layer-main"
              title={stateTooltip}
              aria-label={`选择图层 ${node.name}`}
              onClick={(event) => actions.clickLayer(node.id, event)}
              onDoubleClick={() => actions.beginRename(node.id)}
            >
              <Icon size={13} />
              {e.renaming !== node.id && (
                <span className="truncate">
                  <SourceName name={node.name} />
                </span>
              )}
            </button>
            {e.renaming === node.id && (
              <input
                autoFocus
                aria-label="重命名图层"
                className="layer-rename"
                style={{
                  fontFamily:
                    "system-ui, var(--source-name-families, sans-serif), sans-serif",
                }}
                defaultValue={node.name}
                onFocus={selectInput}
                onBlur={(event) => actions.commitLayerTitle(node, event)}
                onKeyDown={(event) => actions.handleRenameKeys(node, event)}
              />
            )}
            {(node.devStatus === "ready" || node.devStatus === "completed") && (
              <span
                className="layer-dev-badge"
                title={
                  node.devStatus === "completed"
                    ? "已完成开发"
                    : "待开发 (Ready for dev)"
                }
                aria-label={
                  node.devStatus === "completed" ? "已完成开发" : "待开发"
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  fontSize: 9,
                  fontWeight: 600,
                  lineHeight: 1,
                  padding: "2px 4px",
                  borderRadius: 3,
                  flexShrink: 0,
                  background:
                    node.devStatus === "completed"
                      ? "rgba(20, 174, 92, 0.2)"
                      : "rgba(20, 174, 92, 0.12)",
                  color: "var(--forma-success)",
                  border: "1px solid rgba(20, 174, 92, 0.3)",
                }}
              >
                {node.devStatus === "completed" ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <DevReady size={12} />
                )}
                DEV
              </span>
            )}
            <button
              disabled={e.devMode}
              className={`layer-control ${node.locked ? "persistent" : ""}`}
              title={node.locked ? "解锁图层" : "锁定图层"}
              aria-label={node.locked ? "解锁图层" : "锁定图层"}
              data-tip={node.locked ? "解锁图层" : "锁定图层"}
              data-tip-kbd="⇧⌘L"
              data-tip-side="right"
              onClick={() => actions.toggleLayerLock(node)}
            >
              {node.locked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <button
              disabled={e.devMode}
              className={`layer-control ${node.hidden ? "persistent" : ""}`}
              title={node.hidden ? "显示图层" : "隐藏图层"}
              aria-label={node.hidden ? "显示图层" : "隐藏图层"}
              data-tip={node.hidden ? "显示图层" : "隐藏图层"}
              data-tip-kbd="⇧⌘H"
              data-tip-side="right"
              onClick={() => actions.toggleLayerVisibility(node)}
            >
              {node.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </div>
        </div>
      );
    }

    return (
      <>
        <div className="layers-heading">
          <span>图层</span>
          <div className="layer-heading-actions">
            <button
              className="icon-btn icon-btn-sm"
              title="选择匹配图层 ⌥⌘A"
              aria-label="选择匹配图层"
              data-tip="选择匹配图层"
              data-tip-kbd="⌥⌘A"
              data-tip-desc="在同级画板和分区中选取同名同类型图层"
              data-tip-side="right"
              disabled={!e.selection.length}
              onClick={actions.selectSimilarLayers}
            >
              <CopyCheck size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="折叠图层"
              data-tip="折叠图层"
              data-tip-desc="保留选区的上级路径，收起其他分支"
              data-tip-side="right"
              disabled={
                !!state.query ||
                !state.rows.some(
                  ({ node }) =>
                    childrenOf(e.committed, node.id).length &&
                    !actions.closed(node),
                )
              }
              onClick={actions.collapseLayers}
            >
              <ChevronsDownUp size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="添加画板"
              aria-label="添加画板"
              data-tip="添加新画板"
              data-tip-desc="在画布插入一个默认尺寸画板容器"
              data-tip-side="right"
              onClick={actions.addFrame}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
        <label className="search">
          <Search size={13} />
          <input
            aria-label="搜索图层"
            placeholder="搜索图层…"
            value={state.query}
            onChange={(event) => actions.setQuery(event.target.value)}
          />
          {state.query && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              style={{ width: 18, height: 18 }}
              aria-label="清空图层搜索"
              data-tip="清空图层搜索"
              onClick={() => actions.setQuery("")}
            >
              <X size={11} />
            </button>
          )}
          <button
            type="button"
            className={`icon-btn icon-btn-sm ${state.filtersOpen || state.kindFilter !== "all" ? "active" : ""}`}
            style={{ width: 18, height: 18 }}
            aria-label="筛选图层类型"
            aria-expanded={state.filtersOpen || state.kindFilter !== "all"}
            title="按类型筛选图层"
            data-tip="按图层类型筛选"
            data-tip-side="top"
            onClick={cancelAndRun(() => actions.setFiltersOpen((v) => !v))}
          >
            <ListFilter size={11} />
          </button>
        </label>
        {(state.filtersOpen ||
          state.kindFilter !== "all" ||
          state.query.trim().length > 0) && (
          <div
            className="layer-filter-pills"
            role="group"
            aria-label="按类型筛选图层"
          >
            {(
              [
                ["all", "全部"],
                ["frame", "画板"],
                ["text", "文本"],
                ["component", "组件"],
                ["vector", "矢量"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={state.kindFilter === id ? "active" : ""}
                aria-pressed={state.kindFilter === id}
                onClick={() => actions.setKindFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div
          className="layer-list"
          ref={refs.tree}
          role="tree"
          aria-label="图层"
          aria-multiselectable="true"
          tabIndex={0}
          onDragLeave={whenDragLeaves(() => actions.setOver(null))}
          onKeyDown={actions.handleTreeKeys}
          onScroll={actions.scrollLayers}
        >
          {state.virtual && (
            <div
              aria-hidden="true"
              style={{ height: state.start * state.rowHeight }}
            />
          )}
          {state.rows
            .slice(state.start, state.end)
            .map((r) => row(r.node, r.depth))}
          {state.virtual && (
            <div
              aria-hidden="true"
              style={{
                height: (state.rows.length - state.end) * state.rowHeight,
              }}
            />
          )}
        </div>
        {state.draggingLayers && (
          <div
            className="layer-root-drop"
            title="拖放到页面根层"
            onDragOver={actions.dragOverLayers}
            onDrop={actions.dropAtRoot}
          >
            拖放到此处移至页面根层
          </div>
        )}
      </>
    );
  },
  (prev, next) =>
    prev.editor.committed === next.editor.committed &&
    prev.editor.devMode === next.editor.devMode &&
    prev.editor.selection === next.editor.selection &&
    prev.editor.renaming === next.editor.renaming &&
    prev.onSelectMatching === next.onSelectMatching,
);
