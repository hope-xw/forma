import {
  useWorkspaceTabBar,
  type WorkspaceTabBarProps,
} from "./useWorkspaceTabBar";
import { Compass, FileText, House, Plus, X } from "./icons";
import { HOME_TAB_ID } from "../application/workspace-tabs";
import "./workspace-tabs.css";
export { type WorkspaceTabBarProps } from "./useWorkspaceTabBar";

export function WorkspaceTabBar(inputProps: WorkspaceTabBarProps) {
  const {
    closeOnMiddleClick,
    enterTabBar,
    dragOverBar,
    leaveTabBar,
    dragOverTab,
    endTabDrag,
    dropWorkspaceFiles,
    handleTabKeys,
    dropTab,
    beginTabDrag,
    openTabMenu,
    handleMenuKeys,
    props,
    tabs,
    activeTabId,
    activeButton,
    fileHover,
    menu,
    runMenuItem,
    menuRef,
    menuTab,
  } = useWorkspaceTabBar(inputProps);

  function menuItem(label: string, action: () => void, disabled = false) {
    return (
      <button
        type="button"
        role="menuitem"
        disabled={disabled}
        onClick={() => runMenuItem(action)}
      >
        {label}
      </button>
    );
  }

  return (
    <div
      className={[
        "workspace-tabbar",
        props.isMacDesktop && "is-mac-desktop",
        fileHover && "is-file-over",
      ]
        .filter(Boolean)
        .join(" ")}
      role="navigation"
      aria-label="设计文件标签栏"
      onDragEnter={enterTabBar}
      onDragOver={dragOverBar}
      onDragLeave={leaveTabBar}
      onDrop={dropWorkspaceFiles}
    >
      <div
        className="wtb-list"
        role="tablist"
        aria-label="工作台与设计文件"
        onKeyDown={handleTabKeys}
      >
        {tabs.map((tab) => {
          const home = tab.id === HOME_TAB_ID;
          const active = tab.id === activeTabId;
          const Icon = home ? House : tab.kind === "file" ? FileText : Compass;
          const busyLabel =
            tab.busyReason === "ai"
              ? "AI 生成中"
              : tab.busyReason === "mcp"
                ? "MCP 已连接"
                : undefined;
          return (
            <div
              className={home ? "wtb-item wtb-home" : "wtb-item"}
              data-active={active}
              key={tab.id}
              onAuxClick={(event) => closeOnMiddleClick(home, tab.id, event)}
              onDragOver={(event) => dragOverTab(home, event)}
              onDrop={(event) => dropTab(home, tab, event)}
            >
              <button
                type="button"
                className="wtb-tab"
                role="tab"
                ref={active ? activeButton : undefined}
                aria-label={home ? "返回工作台" : tab.title}
                aria-selected={active}
                aria-haspopup="menu"
                tabIndex={active ? 0 : -1}
                aria-description={
                  [tab.dirty && "未保存", busyLabel]
                    .filter(Boolean)
                    .join("，") || undefined
                }
                data-tab-id={tab.id}
                data-file-key={tab.fileKey}
                data-tip={home ? "工作台首页" : tab.title}
                data-tip-kbd={home ? "⌘1" : undefined}
                data-tip-side="bottom"
                draggable={!home}
                onDragStart={(event) => beginTabDrag(home, tab, event)}
                onDragEnd={endTabDrag}
                onClick={() => props.onSelectTab(tab.id)}
                onContextMenu={(event) => openTabMenu(tab, event)}
              >
                <Icon size={home ? 16 : 14} aria-hidden="true" />
                {!home && <span className="wtb-title">{tab.title}</span>}
                {tab.dirty && (
                  <span className="wtb-dirty-dot" aria-label="未保存" />
                )}
                {busyLabel && (
                  <span
                    className="wtb-busy-dot"
                    aria-label={busyLabel}
                    title={busyLabel}
                  />
                )}
              </button>
              {!home && (
                <button
                  type="button"
                  className="wtb-close"
                  aria-label={`关闭标签页 ${tab.title}`}
                  tabIndex={active ? 0 : -1}
                  data-tip="关闭标签页"
                  data-tip-kbd={active ? "⌘W" : undefined}
                  data-tip-side="bottom"
                  onClick={() => props.onCloseTab(tab.id)}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="wtb-new-btn"
        aria-label="新建设计标签页"
        data-tip="新建设计标签页"
        data-tip-kbd="⌘T"
        data-tip-side="bottom"
        onClick={() => props.onNewTab()}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
      {menu && menuTab && (
        <div
          className="wtb-menu"
          ref={menuRef}
          role="menu"
          aria-label="标签页操作"
          onKeyDown={handleMenuKeys}
        >
          {menuItem(
            "关闭标签页",
            () => props.onCloseTab(menuTab.id),
            menuTab.id === HOME_TAB_ID,
          )}
          {menuItem(
            "关闭其他标签页",
            () => props.onCloseOthers(menuTab.id),
            !tabs.some(
              (tab) => tab.id !== HOME_TAB_ID && tab.id !== menuTab.id,
            ),
          )}
          {menuItem(
            "关闭右侧标签页",
            () => props.onCloseToRight(menuTab.id),
            menuTab.id === tabs.at(-1)?.id,
          )}
          {menuItem(
            "重新打开已关闭标签页",
            props.onReopenClosed,
            !props.canReopenClosed,
          )}
          {props.onOpenInNewWindow &&
            menuItem("在新窗口中打开", () =>
              props.onOpenInNewWindow?.(menuTab),
            )}
        </div>
      )}
    </div>
  );
}
