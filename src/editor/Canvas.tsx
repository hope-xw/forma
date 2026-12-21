import { cornerBacking } from "../domain/stroke";
import { openPicker, stopPropagation, whenDragLeaves } from "./react-events";
import { useCanvas, type Props, rootIdOf, summaryFill } from "./useCanvas";
import "./canvas-feel.css";
import { CanvasOverlayHud } from "./CanvasOverlayHud";
import { CanvasMinimap } from "./CanvasMinimap";
import { CanvasPinOverlay } from "./CanvasPinOverlay";
import { CanvasSectionPreviews } from "./CanvasSectionPreviews";
import { CanvasWorkingHud } from "./CanvasWorkingHud";
import { ExplorationBar } from "./ExplorationBar";
import { CornerRadiusHandles } from "./CornerRadiusHandles";
import { AutoLayoutHandles } from "./AutoLayoutHandles";
import { ImageCropOverlay } from "./ImageCropOverlay";
import { resolveNode } from "../domain/design-system";
import { GridHandles } from "./GridHandles";
import { PrototypeWires } from "./PrototypeWires";
import { SmartHandles } from "./SmartHandles";
import {
  ShapeTools,
  MoveToolGroup,
  FrameToolGroup,
  PenToolGroup,
} from "./ShapeTools";
import { ViewOptionsMenu } from "./ViewOptionsMenu";
import { CommentsCanvasLayer } from "./CommentsOverlay";
import { CanvasRulers } from "./CanvasRulers";
import { InlineTextContext } from "./InlineText";
import { instanceAncestor, isLocked } from "../domain/tree";
import type { CSSProperties } from "react";
import {
  ImagePlus,
  Ruler,
  Maximize,
  Map as MapIcon,
  Plus,
  Minus,
  Type,
  Undo2,
  Redo2,
  MessageSquare,
  Sparkles,
  MapPin,
  Code2,
  Magnet,
} from "./icons";

import type { Handle } from "../domain/geometry";
import { ArtboardLabel } from "./ArtboardLabel";
import { BoardLodTile } from "./BoardLodTile";
import {
  isBoardLodRenderable,
  branchHasLayoutGuides,
  hasMoreDescendantsThan,
  LOD_MIN_BOARD_NODES,
  resolveBoardLodMode,
} from "../application/board-lod";
import { CanvasNode } from "./CanvasNode";
import { VectorEditor } from "./VectorEditor";
import { visualBounds, identity } from "../domain/transforms";

const handles: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function Canvas(props: Props) {
  const { active, devMode, e, actions, state, refs } = useCanvas(props);

  return (
    <main className="workspace">
      <div className="canvas-top">
        <span className="canvas-page-crumb" title={state.pageName}>
          {devMode ? "开发" : "设计"}
          <span className="subtle">/</span>
          <span className="canvas-page-name">{state.pageName}</span>
          {devMode && (
            <span
              style={{
                marginLeft: 8,
                padding: "1px 6px",
                borderRadius: 4,
                fontSize: 10,
                fontWeight: 600,
                background: "rgba(20, 174, 92, 0.16)",
                color: "var(--forma-success)",
                border: "1px solid rgba(20, 174, 92, 0.35)",
              }}
            >
              DEV MODE
            </span>
          )}
        </span>
        <div>
          <button
            className="icon-btn"
            title="撤销"
            aria-label="撤销"
            data-tip="撤销"
            data-tip-kbd="⌘Z"
            data-tip-desc="撤销上一步文档修改并恢复选区"
            data-tip-side="bottom"
            disabled={!e.canUndo}
            onClick={actions.undoFromToolbar}
          >
            <Undo2 size={15} />
          </button>
          <button
            className="icon-btn"
            title="重做"
            aria-label="重做"
            data-tip="重做"
            data-tip-kbd="⇧⌘Z"
            data-tip-desc="重做已撤销的操作"
            data-tip-side="bottom"
            disabled={!e.canRedo}
            onClick={actions.redoFromToolbar}
          >
            <Redo2 size={15} />
          </button>
          <span className="toolbar-sep" aria-hidden="true" />
          <button
            className={`icon-btn ${state.effectiveViewOptions.showRulers ? "active" : ""}`}
            title="标尺与辅助线 ⇧R"
            aria-label="标尺与辅助线"
            aria-pressed={state.effectiveViewOptions.showRulers}
            data-tip="标尺与辅助线"
            data-tip-kbd="⇧R"
            data-tip-desc="显示像素标尺，可从标尺边缘拖出吸附辅助线"
            data-tip-side="bottom"
            onClick={() => actions.handleToggleViewOption("showRulers")}
          >
            <Ruler size={15} />
          </button>
          <button
            type="button"
            className={`icon-btn icon-btn-sm canvas-quiet-toggle ${state.effectiveViewOptions.snapEnabled ? "is-enabled" : ""}`}
            title={
              state.effectiveViewOptions.snapEnabled
                ? "智能吸附对齐：已开启"
                : "智能吸附对齐：已关闭"
            }
            aria-label="智能吸附对齐"
            aria-pressed={state.effectiveViewOptions.snapEnabled}
            data-tip={
              state.effectiveViewOptions.snapEnabled
                ? "智能吸附对齐（已开启）"
                : "智能吸附对齐（已关闭）"
            }
            data-tip-desc="拖拽时自动对齐相邻边界、中心线与辅助线（按住 ⌘ 临时关闭）"
            data-tip-side="bottom"
            onClick={() => actions.handleToggleViewOption("snapEnabled")}
          >
            <Magnet size={14} />
          </button>
          <span className="toolbar-sep" aria-hidden="true" />
          <button
            className="icon-btn icon-btn-sm"
            title="缩小"
            aria-label="缩小"
            data-tip="缩小画布"
            data-tip-kbd="-"
            data-tip-side="bottom"
            onClick={() => actions.stepZoom(-1)}
          >
            <Minus size={14} />
          </button>
          <button
            ref={refs.zoomReadoutRef}
            className="zoom-readout"
            title="缩放至 100%"
            data-tip="重置缩放至 100%"
            data-tip-kbd="⌘0"
            data-tip-desc="点击恢复 1:1 实际像素视图"
            data-tip-side="bottom"
            onClick={actions.zoomActualSize}
          />
          <ViewOptionsMenu
            zoom={state.viewport.zoom}
            options={state.effectiveViewOptions}
            onZoomChange={(z) => actions.setZoomExact(z)}
            onFit={() => actions.fit()}
            onFitSelection={actions.fitSelection}
            onToggleOption={actions.handleToggleViewOption}
            onToggleUI={() => actions.onToggleUI?.()}
            uiHidden={state.uiHidden}
          />
          <button
            className="icon-btn icon-btn-sm"
            title="放大"
            aria-label="放大"
            data-tip="放大画布"
            data-tip-kbd="+"
            data-tip-side="bottom"
            onClick={() => actions.stepZoom(1)}
          >
            <Plus size={14} />
          </button>
          <button
            className="icon-btn"
            title="适应全部内容 Shift+1"
            aria-label="适应全部内容"
            data-tip="适应全部内容"
            data-tip-kbd="⇧1"
            data-tip-desc="居中展示当前页面全部画板（适应选区：⇧2）"
            data-tip-side="bottom"
            onClick={() => actions.fit()}
          >
            <Maximize size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="画布小地图"
            aria-pressed={state.minimapExpanded}
            data-tip="画布小地图"
            data-tip-kbd="⇧M"
            data-tip-desc="在右下角显示百屏缩略导航图，支持点击与拖拽快速定位"
            data-tip-side="bottom"
            onClick={() => actions.handleToggleViewOption("showMinimap")}
          >
            <MapIcon size={15} />
          </button>
        </div>
      </div>
      <div
        ref={refs.surface}
        className={`canvas editor-canvas canvas-stage ${state.interacting ? "is-interacting" : ""} ${state.fileDragActive ? "file-drop-active" : ""} ${state.effectiveViewOptions.outlineMode ? "is-outline-mode" : ""} ${devMode ? "is-dev-mode" : ""} ${state.space || state.currentTool === "hand" ? "panning-tool" : state.currentTool !== "select" && state.currentTool !== "scale" ? "drawing-tool" : ""}`}
        tabIndex={0}
        aria-label="设计画布"
        data-render-count={refs.renderCount.current}
        onDragOver={actions.dragOverCanvas}
        onDragLeave={whenDragLeaves(() => actions.setFileDragActive(false))}
        onDrop={actions.dropOnCanvas}
        onPointerDownCapture={actions.preparePointerDown}
        onContextMenuCapture={actions.flushForEditing}
        onPointerDown={actions.down}
        onPointerMove={actions.move}
        onPointerLeave={actions.clearHover}
        onPointerUp={(event) => actions.end(event)}
        onPointerCancel={(event) => actions.end(event, true)}
        onLostPointerCapture={actions.lostSurfaceCapture}
        onDoubleClick={actions.doubleClickCanvas}
        onContextMenu={actions.openContextMenu}
        style={state.pageBgStyle}
      >
        <div
          ref={refs.worldRef}
          className="canvas-world"
          data-forma-viewport=""
          style={state.tokenVars as CSSProperties}
        >
          <InlineTextContext.Provider value={e.editing ? e : null}>
            {state.rootNodes.map((node) => {
              const rect = state.bounds.get(node.id);
              if (
                state.visibleRootIds &&
                rect &&
                !state.pinnedRoots?.has(node.id) &&
                !state.visibleRootIds.has(node.id)
              ) {
                const resolved = resolveNode(e.doc, node);
                if (resolved.hidden) return null;
                return (
                  <div
                    key={node.id}
                    data-node-id={node.id}
                    data-node-type={node.type}
                    className="design-node"
                    style={{
                      position: "absolute",
                      left: rect.x,
                      top: rect.y,
                      width: rect.width,
                      height: rect.height,
                      background: summaryFill(e.doc, resolved),
                      ...cornerBacking(resolved.style, rect.width, rect.height),
                      pointerEvents: "none",
                    }}
                  />
                );
              }
              const tileCandidate =
                state.isLodActive &&
                node.type === "frame" &&
                hasMoreDescendantsThan(e.doc, node.id, LOD_MIN_BOARD_NODES);
              const lodMode = resolveBoardLodMode({
                lodActive: state.isLodActive,
                node,
                descendantCount: tileCandidate ? LOD_MIN_BOARD_NODES + 1 : 0,
                isSelectedBranch: state.selectedRootIds.has(node.id),
                isHovered: state.hoveredRootId === node.id,
                isEditingBranch: state.editingRootId === node.id,
                isDragging: state.draggingRootIds.has(node.id),
                isAiPreview: state.aiPreviewRootIds.has(node.id),
                outlineMode: state.effectiveViewOptions.outlineMode,
                showLayoutGuides: state.effectiveViewOptions.showLayoutGuides,
                renderable:
                  tileCandidate &&
                  isBoardLodRenderable(e.doc, node.id, state.bounds),
                hasLayoutGuides:
                  tileCandidate &&
                  state.effectiveViewOptions.showLayoutGuides &&
                  branchHasLayoutGuides(e.doc, node.id),
              });
              if (lodMode === "cached" && rect)
                return (
                  <BoardLodTile
                    key={node.id}
                    document={e.doc}
                    node={node}
                    rect={rect}
                    bounds={state.bounds}
                    showLayoutGuides={
                      state.effectiveViewOptions.showLayoutGuides
                    }
                    zoom={state.viewport.zoom}
                  />
                );
              return (
                <CanvasNode
                  key={node.id}
                  node={node}
                  document={e.doc}
                  selection={e.selection}
                  editing={e.editing}
                  showLayoutGuides={state.effectiveViewOptions.showLayoutGuides}
                  outlineMode={state.effectiveViewOptions.outlineMode}
                  aiPreviewNodeIds={state.aiPreviewNodeIds}
                />
              );
            })}
          </InlineTextContext.Provider>
          {state.sectionPreviews && (
            <CanvasSectionPreviews
              store={state.sectionPreviews}
              doc={e.doc}
              worldRef={refs.worldRef}
            />
          )}
        </div>
        <CanvasOverlayHud
          camera={state.camera}
          surfaceSize={state.surfaceSize}
          showPixelGrid={state.effectiveViewOptions.showPixelGrid}
          guides={state.guides}
          measure={
            (state.alt || devMode) &&
            state.measure &&
            state.hoverWorldRect &&
            state.selectedWorldRect
              ? {
                  selectionBox: state.selectedWorldRect,
                  hoverRect: state.hoverWorldRect,
                  ...state.measure,
                }
              : null
          }
        />
        <div className="canvas-live-overlays" ref={refs.overlaysRef}>
          {state.pencilStroke && state.pencilStroke.length > 1 && (
            <svg
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
                overflow: "visible",
              }}
            >
              <polyline
                fill="none"
                stroke="var(--forma-selection)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={state.pencilStroke
                  .map(
                    (p) =>
                      `${state.viewport.x + p.x * state.viewport.zoom},${state.viewport.y + p.y * state.viewport.zoom}`,
                  )
                  .join(" ")}
              />
            </svg>
          )}
          {state.hoveredLabel &&
            state.hoverRect &&
            state.artboardLabelsInteractive &&
            !e.selection.includes(state.hoveredLabel.id) && (
              <div
                aria-hidden="true"
                className={`artboard-hover-outline ${actions.componentLabelRole(state.hoveredLabel) ? "is-component" : ""}`}
                style={actions.oriented(
                  state.hoverRect,
                  state.matrices.get(state.hoveredLabel.id) ?? identity,
                )}
              />
            )}
          {state.labelNodes.map((node) => {
            const rect = state.bounds.get(node.id);
            if (!rect) return null;
            const rootId = node.parentId
              ? rootIdOf(e.doc, node.parentId)
              : node.id;
            if (
              state.visibleRootIds &&
              !state.pinnedRoots?.has(rootId) &&
              !state.visibleRootIds.has(rootId)
            )
              return null;
            const visual = visualBounds(
              rect,
              state.matrices.get(node.id) ?? identity,
            );
            const selected = e.selection.includes(node.id);
            const renaming = state.canvasRenamingId === node.id;
            const screenW = visual.width * state.viewport.zoom;
            const screenH = visual.height * state.viewport.zoom;
            if (
              node.type !== "section" &&
              !selected &&
              state.hoveredLabelId !== node.id &&
              !renaming &&
              Math.min(screenW, screenH) < 32
            )
              return null;
            return (
              <ArtboardLabel
                labelRole={
                  node.type === "section"
                    ? "section"
                    : (actions.componentLabelRole(node) ?? "frame")
                }
                devStatus={
                  node.devStatus === "none" ? undefined : node.devStatus
                }
                maxWidth={
                  node.type === "section"
                    ? undefined
                    : Math.max(44, Math.min(240, Math.floor(screenW)))
                }
                key={node.id}
                nodeId={node.id}
                name={node.name}
                width={rect.width}
                height={rect.height}
                left={state.viewport.x + visual.x * state.viewport.zoom}
                top={state.viewport.y + visual.y * state.viewport.zoom - 8}
                selected={selected}
                locked={isLocked(e.committed, node.id)}
                interactive={state.artboardLabelsInteractive}
                renaming={renaming}
                onSelect={actions.selectLayer}
                onBeginDrag={(event, id) =>
                  actions.beginNodeDrag(event, id, { directId: true })
                }
                onHoverChange={actions.setHoveredLabelId}
                onStartRename={actions.startLabelRename}
                onCommitRename={actions.commitLabelRename}
                onCancelRename={() => actions.setCanvasRenamingId(null)}
              />
            );
          })}
          {state.dropCell && (
            <div
              aria-hidden="true"
              className="grid-drop-preview"
              style={actions.oriented(
                state.dropCell.rect,
                state.dropCell.matrix,
              )}
            >
              <span>
                {state.dropCell.cell.row} × {state.dropCell.cell.column}
              </span>
            </div>
          )}
          {state.selectionBox && state.hasSelectionOverlay && (
            <div
              className="selection-overlay"
              data-selection-kind={
                state.isComponentSelection ? "component" : undefined
              }
              style={actions.oriented(state.selectionBox, state.selectedMatrix)}
              data-testid="selection-box"
            >
              {state.selectedNode &&
                e.tool === "select" &&
                !state.prototypeMode &&
                state.selectedNode.style.layout === "grid" &&
                !state.selectedNode.style.minColumnWidth &&
                !state.roots[0].instance &&
                !instanceAncestor(e.doc, state.roots[0].id) &&
                !isLocked(e.doc, state.roots[0].id) && (
                  <GridHandles
                    key={state.roots[0].id}
                    editor={e}
                    node={state.selectedNode}
                    boxes={state.bounds}
                    matrix={state.selectedMatrix}
                    zoom={state.viewport.zoom}
                  />
                )}
              {state.roots.length === 1 &&
                state.selectedNode &&
                active &&
                !state.hasExternalPreview &&
                state.currentTool === "select" &&
                !state.prototypeMode &&
                !devMode &&
                !state.interacting &&
                !state.box &&
                !state.space && (
                  <>
                    <CornerRadiusHandles
                      onDragActiveChange={actions.onHandleDragActiveChange}
                      editor={e}
                      node={state.selectedNode}
                      box={state.selectionBox}
                      matrix={state.selectedMatrix}
                      zoom={state.viewport.zoom}
                    />
                    <AutoLayoutHandles
                      onDragActiveChange={actions.onHandleDragActiveChange}
                      editor={e}
                      node={state.selectedNode}
                      box={state.selectionBox}
                      bounds={state.bounds}
                      matrix={state.selectedMatrix}
                      zoom={state.viewport.zoom}
                    />
                  </>
                )}
              <span className="dimension-label">
                {Math.round(state.selectionBox.width)} ×{" "}
                {Math.round(state.selectionBox.height)}
              </span>
              {state.roots.length === 1 &&
                !state.hasExternalPreview &&
                !devMode &&
                !isLocked(e.doc, state.roots[0].id) &&
                !instanceAncestor(e.doc, state.roots[0].id) && (
                  <button
                    className="rotation-handle"
                    aria-label="旋转选区"
                    title="旋转 · Shift 15°"
                    onPointerDown={actions.beginRotate}
                  />
                )}
              {!state.hasExternalPreview &&
                !devMode &&
                !state.groupResizeBlocked &&
                !state.roots.some(
                  (n) => isLocked(e.doc, n.id) || instanceAncestor(e.doc, n.id),
                ) &&
                handles.map((handle) => (
                  <button
                    key={handle}
                    className={`resize-handle handle-${handle}`}
                    aria-label={`调整尺寸 ${handle}`}
                    onPointerDown={(event) =>
                      actions.beginResize(event, handle)
                    }
                  />
                ))}
            </div>
          )}
          {state.agentAction && (
            <button
              type="button"
              className="canvas-selection-agent"
              style={state.agentAction}
              aria-label="用 AI 优化选区"
              data-tip="用 AI 优化选区"
              data-tip-desc="带上当前选区，描述想调整的细节"
              data-tip-kbd="⌘↵"
              data-tip-side="bottom"
              onPointerDown={stopPropagation}
              onDoubleClick={stopPropagation}
              onCopy={stopPropagation}
              onCut={stopPropagation}
              onPaste={stopPropagation}
              onKeyDown={actions.handleSelectionActionKeys}
              onClick={actions.startSelectionEdit}
            >
              <Sparkles size={14} aria-hidden="true" />
              AI 改稿
            </button>
          )}
          {state.prototypeMode &&
            !devMode &&
            !e.editing &&
            state.currentTool === "select" && (
              <PrototypeWires
                editor={e}
                viewport={state.viewport}
                bounds={state.bounds}
                matrices={state.matrices}
                onPlayFlow={actions.onPlayFlow}
              />
            )}
          {e.smartGrid &&
            !state.prototypeMode &&
            !devMode &&
            !e.editing &&
            state.currentTool === "select" && (
              <SmartHandles
                active={active}
                editor={e}
                grid={e.smartGrid}
                viewport={state.viewport}
                matrix={
                  state.matrices.get(e.smartGrid.parent ?? "") ?? identity
                }
              />
            )}
          {state.box &&
            (state.drawing ? (
              <div
                style={{
                  ...actions.scaled(state.box),
                  position: "absolute",
                  pointerEvents: "none",
                }}
              >
                <svg
                  aria-hidden="true"
                  className="shape-preview"
                  style={{ width: "100%", height: "100%", position: "static" }}
                  viewBox={`0 0 ${state.drawing.width} ${state.drawing.height}`}
                  preserveAspectRatio="none"
                >
                  <path
                    d={state.drawing.paths[0].d}
                    fill={
                      state.drawing.paths[0].fill
                        ? "color-mix(in srgb, var(--forma-selection) 14%, transparent)"
                        : "none"
                    }
                    stroke="var(--forma-selection)"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {state.box.width > 4 && state.box.height > 4 && (
                  <span className="dimension-label">
                    {Math.round(state.box.width)} ×{" "}
                    {Math.round(state.box.height)}
                  </span>
                )}
              </div>
            ) : (
              <div
                className="marquee"
                style={{
                  ...actions.scaled(state.box),
                  ...(state.drawKind === "ellipse"
                    ? { borderRadius: "50%" }
                    : {}),
                  ...(state.drawKind === "slice"
                    ? {
                        borderStyle: "dashed",
                        borderColor: "var(--forma-selection)",
                        background:
                          "color-mix(in srgb, var(--forma-selection) 6%, transparent)",
                      }
                    : {}),
                  ...(state.drawKind === "section"
                    ? {
                        borderRadius: 8,
                        borderColor: "#525866",
                        background: "var(--forma-tint)",
                      }
                    : {}),
                }}
              >
                {state.drawKind &&
                  state.box.width > 4 &&
                  state.box.height > 4 && (
                    <span className="dimension-label">
                      {Math.round(state.box.width)} ×{" "}
                      {Math.round(state.box.height)}
                    </span>
                  )}
              </div>
            ))}
          {state.ghost && (
            <div className="drag-ghost" style={actions.scaled(state.ghost)}>
              拖入容器 / 调整顺序
            </div>
          )}
          {state.guides.map((guide) => (
            <span
              key={guide.axis}
              className={`snap-guide guide-${guide.axis}`}
              data-value={guide.value}
              hidden
            />
          ))}
          {(state.alt || devMode) &&
            state.measure &&
            state.hoverWorldRect &&
            state.selectedWorldRect && (
              <>
                {state.measure.inside ? (
                  <>
                    {state.measure.left > 0 && (
                      <div
                        className="measure-line measure-line-x"
                        style={{
                          left:
                            state.viewport.x +
                            state.hoverWorldRect.x * state.viewport.zoom,
                          top:
                            state.viewport.y +
                            (state.selectedWorldRect.y +
                              state.selectedWorldRect.height / 2) *
                              state.viewport.zoom,
                          width: state.measure.left * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.left)}</span>
                      </div>
                    )}
                    {state.measure.right > 0 && (
                      <div
                        className="measure-line measure-line-x"
                        style={{
                          left:
                            state.viewport.x +
                            (state.selectedWorldRect.x +
                              state.selectedWorldRect.width) *
                              state.viewport.zoom,
                          top:
                            state.viewport.y +
                            (state.selectedWorldRect.y +
                              state.selectedWorldRect.height / 2) *
                              state.viewport.zoom,
                          width: state.measure.right * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.right)}</span>
                      </div>
                    )}
                    {state.measure.top > 0 && (
                      <div
                        className="measure-line measure-line-y"
                        style={{
                          left:
                            state.viewport.x +
                            (state.selectedWorldRect.x +
                              state.selectedWorldRect.width / 2) *
                              state.viewport.zoom,
                          top:
                            state.viewport.y +
                            state.hoverWorldRect.y * state.viewport.zoom,
                          height: state.measure.top * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.top)}</span>
                      </div>
                    )}
                    {state.measure.bottom > 0 && (
                      <div
                        className="measure-line measure-line-y"
                        style={{
                          left:
                            state.viewport.x +
                            (state.selectedWorldRect.x +
                              state.selectedWorldRect.width / 2) *
                              state.viewport.zoom,
                          top:
                            state.viewport.y +
                            (state.selectedWorldRect.y +
                              state.selectedWorldRect.height) *
                              state.viewport.zoom,
                          height: state.measure.bottom * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.bottom)}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {state.measure.dx > 0 && (
                      <div
                        className="measure-line measure-line-x"
                        style={{
                          left:
                            state.viewport.x +
                            Math.min(
                              state.selectedWorldRect.x +
                                state.selectedWorldRect.width,
                              state.hoverWorldRect.x +
                                state.hoverWorldRect.width,
                            ) *
                              state.viewport.zoom,
                          top:
                            state.viewport.y +
                            (state.selectedWorldRect.y +
                              state.selectedWorldRect.height / 2) *
                              state.viewport.zoom,
                          width: state.measure.dx * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.dx)}</span>
                      </div>
                    )}
                    {state.measure.dy > 0 && (
                      <div
                        className="measure-line measure-line-y"
                        style={{
                          left:
                            state.viewport.x +
                            (state.selectedWorldRect.x +
                              state.selectedWorldRect.width / 2) *
                              state.viewport.zoom,
                          top:
                            state.viewport.y +
                            Math.min(
                              state.selectedWorldRect.y +
                                state.selectedWorldRect.height,
                              state.hoverWorldRect.y +
                                state.hoverWorldRect.height,
                            ) *
                              state.viewport.zoom,
                          height: state.measure.dy * state.viewport.zoom,
                        }}
                      >
                        <span>{Math.round(state.measure.dy)}</span>
                      </div>
                    )}
                    <div
                      className="measurement"
                      style={{
                        left:
                          state.viewport.x +
                          state.hoverWorldRect.x * state.viewport.zoom,
                        top:
                          state.viewport.y +
                          state.hoverWorldRect.y * state.viewport.zoom -
                          26,
                      }}
                    >
                      水平 {Math.round(state.measure.dx)} · 垂直{" "}
                      {Math.round(state.measure.dy)} px
                    </div>
                  </>
                )}
              </>
            )}
          {(e.tool === "pen" ||
            e.doc.nodes.some(
              (n) => n.id === e.editing && n.type === "vector",
            )) && (
            <div className="canvas-vector-editor" ref={refs.vectorEditorRef}>
              <VectorEditor
                worldContainer={refs.worldRef.current}
                key={e.editing ?? "pen"}
                panning={state.space}
                editor={e}
                node={e.doc.nodes.find(
                  (n) => n.id === e.editing && n.type === "vector",
                )}
                box={state.bounds.get(e.editing ?? "")}
                viewport={state.viewport}
                parentAt={actions.vectorParentAt}
                close={actions.leaveVectorEdit}
              />
            </div>
          )}
          {state.cropNode?.image && state.bounds.has(state.cropNode.id) && (
            <ImageCropOverlay
              key={state.cropNode.id}
              editor={e}
              node={resolveNode(e.committed, state.cropNode)}
              box={state.bounds.get(state.cropNode.id)!}
              matrix={state.matrices.get(state.cropNode.id)!}
              zoom={state.viewport.zoom}
              style={actions.oriented(
                state.bounds.get(state.cropNode.id)!,
                state.matrices.get(state.cropNode.id)!,
              )}
            />
          )}
          {state.effectiveViewOptions.showComments &&
            state.effectiveComments.length > 0 && (
              <CommentsCanvasLayer
                comments={state.effectiveComments}
                viewport={state.viewport}
                activeCommentId={state.effectiveActiveCommentId}
                onSelectComment={actions.handleSelectComment}
                onUpdateComments={actions.handleUpdateComments}
              />
            )}
        </div>
        {state.fileDragActive && (
          <div className="canvas-drop-hint" aria-hidden="true">
            释放以导入 Sketch、Figma、Forma 设计文件或图片 / SVG
          </div>
        )}
        <CanvasWorkingHud
          sectionPreviews={state.sectionPreviews}
          workingState={state.agentWorkingState ?? null}
          document={e.doc}
          viewport={state.viewport}
          onStop={actions.onCancelAgent}
        />
        {!devMode &&
          (state.pinToolActive || (state.pins && state.pins.length > 0)) &&
          actions.onAddPin &&
          actions.onSelectPin &&
          actions.onUpdatePinPrompt &&
          actions.onRemovePin &&
          actions.onSubmitPins &&
          actions.onClearPins && (
            <CanvasPinOverlay
              pins={state.pins ?? []}
              activePinId={state.activePinId ?? null}
              toolActive={Boolean(state.pinToolActive)}
              busy={Boolean(state.pinBusy)}
              canvasToScreen={(cx, cy) => ({
                x: cx * state.viewport.zoom + state.viewport.x,
                y: cy * state.viewport.zoom + state.viewport.y,
              })}
              screenToCanvas={actions.screenToCanvas}
              onAddPin={actions.onAddPin}
              onSelectPin={actions.onSelectPin}
              onUpdatePinPrompt={actions.onUpdatePinPrompt}
              onRemovePin={actions.onRemovePin}
              onSubmitPins={actions.onSubmitPins}
              onClearPins={actions.onClearPins}
              onExitPinMode={actions.exitPinMode}
            />
          )}
        {state.effectiveViewOptions.showRulers && (
          <CanvasRulers
            camera={state.camera}
            selection={state.selectedWorldRect ?? undefined}
            viewport={state.viewport}
            guides={e.committed.guides ?? []}
            change={actions.changeGuides}
          />
        )}
        <CanvasMinimap
          camera={state.camera}
          viewport={state.viewport}
          surfaceSize={state.surfaceSize}
          items={state.minimapItems}
          expanded={state.minimapExpanded}
          onNavigate={(next) => actions.setView(next, true)}
          onToggleExpanded={() => actions.handleToggleViewOption("showMinimap")}
          onFitAll={() => actions.fit()}
        />
      </div>
      <input
        hidden
        type="file"
        accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp,image/gif"
        multiple
        data-insert-image=""
        ref={refs.assetFile}
        onChange={actions.importChosenAssets}
      />
      {state.exploration && state.exploration.directions.length > 0 && (
        <ExplorationBar {...state.exploration} />
      )}
      <div className="toolbar" role="toolbar" aria-label="画布绘图工具栏">
        <MoveToolGroup
          tool={state.currentTool}
          choose={actions.chooseToolbarTool}
        />
        <span className="toolbar-sep" aria-hidden="true" />
        {!devMode && (
          <>
            <FrameToolGroup
              tool={state.currentTool}
              choose={actions.chooseToolbarTool}
            />
            <ShapeTools
              tool={state.currentTool}
              choose={actions.chooseToolbarTool}
            />
            <PenToolGroup
              tool={state.currentTool}
              choose={actions.chooseToolbarTool}
            />
            <button
              title="绘制文本 T"
              data-tip="文本工具"
              data-tip-kbd="T"
              data-tip-desc="点击画布直接输入自适应文本，或拖拽创建固定宽文本框"
              data-tip-side="top"
              className={`tool-btn ${state.currentTool === "text" ? "selected-tool" : ""}`}
              aria-label="绘制文本 T"
              aria-pressed={state.currentTool === "text"}
              onClick={() => actions.selectTool("text")}
            >
              <Type size={18} />
            </button>
            <button
              title="画布评论 C"
              data-tip="画布评论"
              data-tip-kbd="C"
              data-tip-desc="点击画布任意位置添加评审批注与讨论串"
              data-tip-side="top"
              className={`tool-btn ${state.currentTool === "comment" ? "selected-tool" : ""}`}
              aria-label="评论工具 C"
              aria-pressed={state.currentTool === "comment"}
              onClick={() => actions.selectTool("comment")}
            >
              <MessageSquare size={17} />
            </button>
            <span className="toolbar-sep" aria-hidden="true" />
            <button
              className="tool-btn"
              aria-label="置入图像或 SVG"
              title="置入图像或 SVG"
              data-tip="置入图像或 SVG"
              data-tip-desc="导入 PNG / JPG / WebP / GIF 位图或可编辑 SVG 矢量图形"
              data-tip-side="top"
              onClick={openPicker(refs.assetFile)}
            >
              <ImagePlus size={18} />
            </button>
            <button
              type="button"
              className="tool-btn"
              aria-label="AI 画布对话"
              aria-expanded={Boolean(state.inlineAgentOpen)}
              title="AI 画布对话 ⌘↵"
              data-tip="AI 画布对话"
              data-tip-kbd="⌘↵"
              data-tip-desc="在画布中直接用自然语言生成页面、组件或调整布局"
              data-tip-side="top"
              onClick={() => actions.onOpenInlineAgent?.()}
            >
              <Sparkles size={17} />
            </button>
            <button
              type="button"
              className={`tool-btn ${state.pinToolActive ? "selected-tool" : ""}`}
              aria-label="Touch Edit 图钉局改"
              aria-pressed={Boolean(state.pinToolActive)}
              title="图钉局部批改 (Touch Edit)"
              data-tip="图钉局部批改 (Touch Edit)"
              data-tip-desc="点击画布或拖出框选区域，定位任意图层直接向 AI 发起定点修改"
              data-tip-side="top"
              onClick={() => actions.onTogglePinTool?.()}
            >
              <MapPin size={17} />
            </button>
            <span className="toolbar-sep" aria-hidden="true" />
          </>
        )}
        <button
          type="button"
          className={`tool-btn ${devMode ? "selected-tool" : ""}`}
          aria-label="切换开发模式"
          title="开发模式 ⇧D"
          aria-pressed={devMode}
          data-tip="开发模式 (Dev Mode)"
          data-tip-kbd="⇧D"
          data-tip-desc="进入只读开发检查模式，悬停测量红线间距并查看代码与 Token"
          data-tip-side="top"
          onClick={() => actions.onToggleDevMode?.()}
          style={
            devMode
              ? {
                  background: "rgba(20, 174, 92, 0.18)",
                  color: "var(--forma-success)",
                }
              : undefined
          }
        >
          <Code2 size={17} />
        </button>
      </div>
      <div className="canvas-caption"></div>
    </main>
  );
}
