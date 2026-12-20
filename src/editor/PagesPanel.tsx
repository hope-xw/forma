import {
  selectInput,
  stopAndRun,
  stopPropagation,
  whenDragLeaves,
} from "./react-events";
import { type PagesPanelProps, usePagesPanel } from "./usePagesPanel";
import { SourceName } from "./SourceName";
import {
  Plus,
  File,
  Pencil,
  Trash2,
  PanelsTopLeft,
  Copy,
  ChevronDown,
  ChevronRight,
} from "./icons";
import { memo } from "react";
export const PagesPanel = memo(
  function PagesPanelView(props: PagesPanelProps) {
    const {
      startRename,
      choosePageCommand,
      beginPageDrag,
      dragOverPage,
      openPageMenu,
      handlePageRenameKeys,
      editor,
      pages,
      active,
      renaming,
      rename,
      hovered,
      setHovered,
      loading,
      collapsed,
      setCollapsed,
      listHeight,
      dropTarget,
      setDropTarget,
      pageMenu,
      openExamples,
      duplicateTargetPage,
      deleteTargetPage,
      startResize,
      activePageName,
      createPage,
      movePage,
      renamePage,
      activatePage,
    } = usePagesPanel(props);

    return (
      <section className="file-pages" aria-label="页面列表">
        <div className="layers-heading">
          <button
            type="button"
            className="pages-toggle-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "展开页面列表" : "收起页面列表"}
            data-tip={collapsed ? "展开页面列表" : "收起页面列表"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            <span>{collapsed ? activePageName : "页面"}</span>
            {!collapsed && pages.length > 1 && (
              <small style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                {pages.length}
              </small>
            )}
          </button>
          <div>
            <button
              className="icon-btn icon-btn-sm"
              title="打开移动设计样例（可撤销）"
              aria-label="打开移动设计样例"
              data-tip="载入移动设计样例"
              data-tip-desc="打开包含 iPad、iPhone 与野径图志的 4 页综合样例（可撤销）"
              data-tip-side="bottom"
              disabled={editor.devMode || loading}
              onClick={openExamples}
            >
              <PanelsTopLeft size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              disabled={editor.devMode}
              title="新建页面"
              aria-label="新建页面"
              data-tip="新建页面"
              data-tip-desc="在当前文档中新增一个空白页面"
              data-tip-side="bottom"
              onClick={createPage}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
        {!collapsed && (
          <>
            <div
              className="pages-scroll"
              style={
                listHeight
                  ? { maxHeight: listHeight, height: listHeight }
                  : undefined
              }
              onDragLeave={whenDragLeaves(() => setDropTarget(null))}
            >
              {pages.map((page) => {
                const isCurrent = active === page.id;
                const dropCls =
                  dropTarget?.id === page.id
                    ? `page-drop-${dropTarget.pos}`
                    : "";
                return (
                  <div
                    key={page.id}
                    draggable={!editor.devMode && !renaming}
                    onMouseEnter={() => setHovered(page.id)}
                    onMouseLeave={() =>
                      setHovered((cur) => (cur === page.id ? null : cur))
                    }
                    onDragStart={(event) => beginPageDrag(page, event)}
                    onDragOver={(event) => dragOverPage(page, event)}
                    onDragEnd={() => setDropTarget(null)}
                    onDrop={(event) => movePage(page, event)}
                    onContextMenu={(event) => openPageMenu(page, event)}
                    className={`file-page ${isCurrent ? "current active" : ""} ${dropCls}`}
                  >
                    <File size={13} />
                    {renaming === page.id ? (
                      <input
                        aria-label="页面名称"
                        autoFocus
                        style={{
                          fontFamily:
                            "system-ui, var(--source-name-families, sans-serif), sans-serif",
                        }}
                        defaultValue={page.name}
                        maxLength={120}
                        onFocus={selectInput}
                        onBlur={(event) => renamePage(page, event)}
                        onKeyDown={(event) => handlePageRenameKeys(page, event)}
                      />
                    ) : (
                      <button
                        className="page-name"
                        aria-current={isCurrent ? "page" : undefined}
                        onDoubleClick={() => startRename(page.id)}
                        onClick={() => activatePage(isCurrent, page)}
                      >
                        <SourceName name={page.name} />
                      </button>
                    )}
                    {!editor.devMode &&
                      renaming !== page.id &&
                      (isCurrent || hovered === page.id) && (
                        <span
                          className="page-actions"
                          style={{
                            display: "inline-flex",
                            gap: 2,
                            opacity: 1,
                            pointerEvents: "auto",
                          }}
                        >
                          <button
                            className="page-action"
                            title="复制页面"
                            aria-label="复制页面"
                            data-tip="复制页面"
                            data-tip-desc="独立复制此页全部图层、辅助线与内部原型连线"
                            data-tip-side="top"
                            onClick={stopAndRun(() =>
                              duplicateTargetPage(page.id),
                            )}
                          >
                            <Copy size={12} />
                          </button>
                          <button
                            className="page-action"
                            title="重命名页面"
                            aria-label="重命名页面"
                            data-tip="重命名页面"
                            data-tip-desc="编辑页名（也可直接双击页面名称）"
                            data-tip-side="top"
                            onClick={stopAndRun(() => rename(page.id))}
                          >
                            <Pencil size={12} />
                          </button>
                          {pages.length > 1 && (
                            <button
                              className="page-action"
                              title="删除此页（可撤销）"
                              aria-label="删除此页（可撤销）"
                              data-tip="删除页面"
                              data-tip-desc="移除此页面，支持撤销恢复"
                              data-tip-side="top"
                              onClick={stopAndRun(() =>
                                deleteTargetPage(page.id),
                              )}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </span>
                      )}
                  </div>
                );
              })}
            </div>
            <div
              className="pages-resizer"
              role="separator"
              aria-orientation="horizontal"
              aria-label="调整页面区域高度"
              onPointerDown={startResize}
            />
          </>
        )}
        {!editor.devMode && pageMenu && (
          <div
            className="action-menu compact-context"
            role="menu"
            aria-label="页面操作"
            style={{
              position: "fixed",
              left: pageMenu.x,
              top: pageMenu.y,
              width: 168,
              zIndex: 85,
            }}
            onPointerDown={stopPropagation}
          >
            <button role="menuitem" onClick={() => choosePageCommand(rename)}>
              <span>重命名页面</span>
            </button>
            <button
              role="menuitem"
              onClick={() => choosePageCommand(duplicateTargetPage)}
            >
              <span>复制页面</span>
            </button>
            <hr />
            <button
              role="menuitem"
              disabled={pages.length <= 1}
              onClick={() => choosePageCommand(deleteTargetPage)}
            >
              <span>删除此页</span>
            </button>
          </div>
        )}
      </section>
    );
  },
  (prev, next) =>
    prev.editor.committed === next.editor.committed &&
    prev.editor.devMode === next.editor.devMode,
);
