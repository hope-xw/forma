import { whenFocusLeaves } from "./react-events";
import {
  useRecentFilesMenu,
  type RecentFilesSubmenuProps,
} from "./useRecentFilesSubmenu";
import { ChevronRight, Clock3 } from "./icons";
export { type RecentFilesSubmenuProps } from "./useRecentFilesSubmenu";

export function RecentFilesSubmenu({
  menuOpen,
  ...props
}: RecentFilesSubmenuProps) {
  return menuOpen ? <RecentFilesMenu {...props} /> : null;
}

function RecentFilesMenu(props: Omit<RecentFilesSubmenuProps, "menuOpen">) {
  const {
    toggleRecentMenu,
    handleRecentKeys,
    currentFileKey,
    onOpenFile,
    onOpenHome,
    files,
    projectNames,
    expanded,
    setExpanded,
    trigger,
    menu,
    menuId,
    collapse,
    leaveMenu,
  } = useRecentFilesMenu(props);

  return (
    <div
      className="file-menu-submenu"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={leaveMenu}
      onFocus={() => setExpanded(true)}
      onBlur={whenFocusLeaves(collapse, { closeOnNull: true })}
      onKeyDown={handleRecentKeys}
    >
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={expanded ? menuId : undefined}
        onClick={toggleRecentMenu}
      >
        <Clock3 size={13} />
        最近打开
        <ChevronRight size={13} style={{ marginLeft: "auto" }} />
      </button>
      {expanded && (
        <div
          id={menuId}
          ref={menu}
          role="menu"
          aria-label="最近打开"
          style={{
            position: "fixed",
            zIndex: 1,
            width: "min(300px, calc(100vw - 8px))",
            maxHeight: "min(360px, 65dvh)",
            overflowY: "auto",
            overscrollBehavior: "contain",
            padding: 5,
            background: "var(--bg-menu)",
            border: "1px solid rgba(255,255,255,.12)",
            borderRadius: 8,
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {[...files]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, 10)
            .map((file) => (
              <button
                key={file.key}
                type="button"
                role="menuitem"
                aria-current={file.key === currentFileKey || undefined}
                onClick={() =>
                  onOpenFile({ fileKey: file.key, title: file.name })
                }
              >
                <span className="truncate">{file.name}</span>
                {file.key === currentFileKey && (
                  <small
                    style={{
                      padding: "0 4px",
                      borderRadius: 4,
                      background: "rgba(255,255,255,.16)",
                    }}
                  >
                    当前
                  </small>
                )}
                <small
                  className="truncate"
                  style={{ marginLeft: "auto", maxWidth: "26%", opacity: 0.72 }}
                >
                  {projectNames.get(file.key) ?? "草稿"}
                </small>
                {file.updatedAt > 0 && (
                  <time
                    style={{ opacity: 0.72, fontSize: 10 }}
                    dateTime={new Date(file.updatedAt).toISOString()}
                  >
                    {new Date(file.updatedAt).toLocaleDateString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                    })}
                  </time>
                )}
              </button>
            ))}
          {!files.length && (
            <div style={{ padding: 8, fontSize: 11, opacity: 0.72 }}>
              暂无最近打开的设计文件
            </div>
          )}
          <hr role="separator" />
          <button type="button" role="menuitem" onClick={onOpenHome}>
            在工作台查看全部…
          </button>
        </div>
      )}
    </div>
  );
}
