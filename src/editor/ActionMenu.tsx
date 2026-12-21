import { onBackdrop } from "./react-events";
import {
  useCommandPalette,
  useShortcutHelp,
  type CommandPaletteProps,
} from "./useActionMenu";

import { Fragment } from "react";
import { Search, X } from "./icons";

export function CommandPalette(props: CommandPaletteProps) {
  const {
    sections,
    section,
    chooseSection,
    handlePaletteKeys,
    handleSearchKeys,
    close,
    query,
    setQuery,
    activeIndex,
    setActiveIndex,
    ref,
    inputRef,
    category,
    items,
    disabled,
    run,
  } = useCommandPalette(props);

  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(close)}>
      <div
        ref={ref}
        tabIndex={-1}
        onKeyDown={handlePaletteKeys}
        aria-modal="true"
        role="dialog"
        aria-label="搜索操作"
        className="action-menu command-palette"
      >
        <div className="palette-search-wrap">
          <Search size={14} style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-autocomplete="list"
            aria-label="搜索命令"
            aria-activedescendant={
              activeIndex >= 0 && items[activeIndex]
                ? `cmd-${items[activeIndex].id}`
                : undefined
            }
            value={query}
            placeholder={
              props.flowPicker ? "查找流程起点…" : "搜索命令、面板或插件…"
            }
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeys}
          />
          {query && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label="清空搜索"
              data-tip="清空搜索"
              onClick={() => setQuery("")}
            >
              <X size={12} />
            </button>
          )}
        </div>
        <div className="command-browser">
          {props.commands && !props.flowPicker && (
            <nav aria-label="命令分类" className="command-sections">
              {["", ...sections].map((tab) => (
                <button
                  type="button"
                  key={tab}
                  aria-pressed={(query.trim() ? "" : section) === tab}
                  onClick={() => chooseSection(tab)}
                >
                  {tab || "全部"}
                </button>
              ))}
            </nav>
          )}
          <div
            id="command-results"
            className="menu-items"
            role="listbox"
            aria-label="操作结果"
          >
            {!items.length && (
              <p className="compact-empty" role="status">
                无匹配操作
              </p>
            )}
            {items.map((item, idx) => {
              const isDisabled = disabled(item);
              const highlighted = idx === activeIndex && !isDisabled;
              return (
                <Fragment key={item.id}>
                  {(!idx || category(items[idx - 1]) !== category(item)) && (
                    <div role="presentation" className="command-category">
                      {category(item)}
                    </div>
                  )}
                  <button
                    id={`cmd-${item.id}`}
                    role="option"
                    aria-selected={highlighted}
                    tabIndex={-1}
                    className={highlighted ? "is-highlighted" : ""}
                    disabled={isDisabled}
                    onMouseEnter={
                      isDisabled ? undefined : () => setActiveIndex(idx)
                    }
                    onClick={() => run(item.id)}
                  >
                    <span className="command-label">
                      {item.checked ? "✓ " : ""}
                      {item.label}
                    </span>
                    {item.disabledReason ? (
                      <small>{item.disabledReason}</small>
                    ) : (
                      item.shortcut && <kbd>{item.shortcut}</kbd>
                    )}
                  </button>
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const shortcutGroups: Record<string, [string, string][]> = {
  画布与视图: [
    ["切换工具栏、图层、画布和属性栏", "F6 / ⇧ F6"],
    ["显隐界面侧栏", "⌘ \\"],
    ["平移画布", "空格 + 拖动 / H"],
    ["鼠标位置缩放", "⌘ + 滚轮"],
    ["放大 / 缩小画布", "+ / -"],
    ["缩放至 100%", "⌘ 0 / ⇧ 0"],
    ["缩放至全部内容", "⇧ 1"],
    ["缩放至选区", "⇧ 2"],
    ["显示或隐藏标尺", "⇧ R"],
    ["显示或隐藏布局参考网格", "⌃ G"],
    ["切换像素网格", "⌘ '"],
    ["切换轮廓线框视图", "⌘ Y / ⇧ O"],
    ["显示或隐藏画布评论", "⇧ C"],
    ["切换设计 / 原型面板", "⇧ E"],
    ["切换开发检查模式 (Dev Mode)", "⇧ D"],
    ["画布内联 AI 对话", "⌘ ↵"],
    ["批量导出资源与切片", "⇧ ⌘ E"],
    ["切换图层 / 资源面板", "⌥ 1 / ⌥ 2"],
    ["搜索命令", "⌘ K"],
  ],
  工具与绘制: [
    ["选择与移动工具", "V"],
    ["比例缩放工具", "K"],
    ["抓手平移工具", "H"],
    ["画板 / 分区 / 切片工具", "F / ⇧ S / S"],
    ["矩形 / 椭圆 / 直线", "R / O / L"],
    ["钢笔 / 铅笔工具", "P / ⇧ P"],
    ["文本工具", "T"],
    ["评论图钉工具", "C"],
    ["插入画板 / 文本", "F → Enter / T → Enter"],
    ["等比 / 中心调整", "⇧ / ⌥ + 把手"],
  ],
  编辑与选择: [
    ["撤销 / 重做", "⌘ Z / ⇧ ⌘ Z"],
    ["剪切 / 复制 / 粘贴 / 原位粘贴", "⌘ X / ⌘ C / ⌘ V / ⇧ ⌘ V"],
    ["创建副本 / 拖动副本", "⌘ D / ⌥ + 拖动"],
    ["删除", "⌫"],
    ["穿透选择子层", "⌘ + 点击"],
    ["选择匹配图层", "⌥ ⌘ A"],
    ["增减选区", "⇧ + 点击"],
    ["进入子层 / 编辑文本", "Enter / 双击"],
    ["返回父层", "⇧ Enter / Esc"],
    ["相邻图层", "Tab / ⇧ Tab"],
    ["移动图层 1px / 10px", "方向键 / ⇧ + 方向键"],
    ["水平 / 垂直翻转", "⇧ H / ⇧ V"],
    ["重命名图层", "⌘ R"],
    ["锁定 / 隐藏图层", "⇧ ⌘ L / ⇧ ⌘ H"],
    ["复制 / 粘贴样式", "⌥ ⌘ C / ⌥ ⌘ V"],
  ],
  布局与组件: [
    ["编组 / 取消编组", "⌘ G / ⇧ ⌘ G"],
    ["包裹为画板", "⌥ ⌘ G"],
    ["添加自动布局", "⇧ A"],
    ["创建主组件", "⌥ ⌘ K"],
    ["分离组件实例", "⌥ ⌘ B"],
    ["用作蒙版", "⌃ ⌘ M"],
    ["拼合布尔图形", "⌘ E"],
    ["置于顶层 / 底层", "⌘ ] / ⌘ ["],
    ["上移 / 下移一层", "] / ["],
  ],
};

export function ShortcutHelp({ close }: { close(): void }) {
  const { ref, tab, setTab, handleHelpKey } = useShortcutHelp(close);
  const categories = ["全部", ...Object.keys(shortcutGroups)];
  const rows =
    tab === "全部"
      ? Object.values(shortcutGroups).flat()
      : (shortcutGroups[tab] ?? []);

  return (
    <div
      ref={ref}
      className="shortcut-drawer"
      aria-modal="false"
      role="dialog"
      aria-label="快捷键"
      tabIndex={-1}
      onKeyDown={handleHelpKey}
    >
      <div className="shortcut-drawer-head">
        <strong style={{ fontSize: 12 }}>常用快捷键</strong>
        <div className="shortcut-drawer-tabs">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              className={tab === name ? "active" : ""}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 10,
            color: "var(--text-muted)",
          }}
        >
          macOS 使用 ⌘，Windows / Linux 使用 Ctrl
        </span>
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="关闭快捷键帮助"
          data-tip="关闭"
          data-tip-kbd="Esc"
          onClick={close}
        >
          <X size={15} />
        </button>
      </div>
      <div className="shortcut-drawer-grid">
        {rows.map(([label, key]) => (
          <div className="shortcut-drawer-row" key={label}>
            <span>{label}</span>
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
    </div>
  );
}
