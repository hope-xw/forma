import { stopPropagation } from "./react-events";
import {
  useViewOptionsMenu,
  type CanvasViewOptions,
  type ViewOptionsMenuProps,
} from "./useViewOptionsMenu";
import { MIN_ZOOM, MAX_ZOOM } from "../domain/geometry";
import { clampZoom } from "../application/canvas-camera";
import { Check, ChevronDown, Eye, EyeOff } from "./icons";
import "./figma-panels.css";
export { type CanvasViewOptions } from "./useViewOptionsMenu";

export { type ViewOptionsMenuProps } from "./useViewOptionsMenu";

const ZOOM_PRESETS = [0.25, 0.5, 1, 2] as const;

const VIEW_TOGGLES: {
  key: keyof CanvasViewOptions;
  label: string;
  kbd?: string;
}[] = [
  { key: "showMinimap", label: "画布小地图", kbd: "⇧M" },
  { key: "showRulers", label: "标尺与辅助线", kbd: "⇧R" },
  { key: "showLayoutGuides", label: "布局参考网格", kbd: "⌃G" },
  { key: "showPixelGrid", label: "像素网格", kbd: "⌘'" },
  { key: "outlineMode", label: "轮廓线框视图", kbd: "⌘Y" },
  { key: "snapEnabled", label: "智能吸附对齐" },
  { key: "showComments", label: "显示画布评论", kbd: "⇧C" },
];

export function ViewOptionsMenu(props: ViewOptionsMenuProps) {
  const {
    chooseZoom,
    fitPage,
    fitSelection,
    togglePanels,
    zoom,
    options,
    onToggleOption,
    uiHidden,
    open,
    setOpen,
    rootRef,
    triggerRef,
    menuRef,
    handleMenuKeyDown,
    pct,
  } = useViewOptionsMenu(props);

  return (
    <div
      ref={rootRef}
      className="fp-view-menu-wrap"
      onPointerDown={stopPropagation}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`fp-view-trigger icon-btn icon-btn-sm ${open ? "is-open" : ""}`}
        aria-label="缩放与视图选项"
        aria-haspopup="menu"
        aria-expanded={open}
        title={`缩放与视图选项 (${pct}%)`}
        data-tip="缩放与视图选项"
        data-tip-desc="调整画布缩放倍率，切换标尺、网格、像素网格、线框视图与评论"
        data-tip-side="bottom"
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown size={13} className="fp-view-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          className="fp-view-menu action-menu compact-context"
          role="menu"
          aria-label="缩放与视图选项"
          onKeyDown={handleMenuKeyDown}
        >
          <div className="fp-view-presets" role="group" aria-label="快捷缩放">
            {ZOOM_PRESETS.map((preset) => {
              const label = `${Math.round(preset * 100)}%`;
              const active = Math.abs(zoom - preset) < 0.015;
              return (
                <button
                  key={preset}
                  type="button"
                  role="menuitem"
                  className={`fp-view-preset-btn ${active ? "is-active" : ""}`}
                  aria-label={`缩放至 ${label}`}
                  onClick={() => chooseZoom(preset)}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="menuitem"
            className="fp-menu-item"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => chooseZoom(clampZoom(zoom * 1.25))}
          >
            <span className="fp-menu-check" aria-hidden="true" />
            <span className="fp-menu-label">放大画布</span>
            <kbd>+</kbd>
          </button>

          <button
            type="button"
            role="menuitem"
            className="fp-menu-item"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => chooseZoom(clampZoom(zoom / 1.25))}
          >
            <span className="fp-menu-check" aria-hidden="true" />
            <span className="fp-menu-label">缩小画布</span>
            <kbd>-</kbd>
          </button>

          <button
            type="button"
            role="menuitem"
            className="fp-menu-item"
            onClick={() => chooseZoom(1)}
          >
            <span className="fp-menu-check" aria-hidden="true" />
            <span className="fp-menu-label">实际大小 (100%)</span>
            <kbd>⌘0</kbd>
          </button>

          <button
            type="button"
            role="menuitem"
            className="fp-menu-item"
            onClick={fitPage}
          >
            <span className="fp-menu-check" aria-hidden="true" />
            <span className="fp-menu-label">适应全部画板</span>
            <kbd>⇧1</kbd>
          </button>

          <button
            type="button"
            role="menuitem"
            className="fp-menu-item"
            onClick={fitSelection}
          >
            <span className="fp-menu-check" aria-hidden="true" />
            <span className="fp-menu-label">适应选区</span>
            <kbd>⇧2</kbd>
          </button>

          <hr className="fp-menu-sep" />

          {VIEW_TOGGLES.map((item) => {
            const checked = options[item.key];
            const label = item.kbd ? `${item.label} (${item.kbd})` : item.label;
            return (
              <button
                key={item.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                aria-label={label}
                title={label}
                data-tip={item.label}
                data-tip-kbd={item.kbd}
                className={`fp-menu-item ${checked ? "is-checked" : ""}`}
                onClick={() => onToggleOption(item.key)}
              >
                <span className="fp-menu-check" aria-hidden="true">
                  {checked && <Check size={12} strokeWidth={2.4} />}
                </span>
                <span className="fp-menu-label">{item.label}</span>
                {item.kbd && <kbd>{item.kbd}</kbd>}
              </button>
            );
          })}

          <hr className="fp-menu-sep" />

          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={uiHidden}
            className={`fp-menu-item ${uiHidden ? "is-checked" : ""}`}
            onClick={togglePanels}
          >
            <span className="fp-menu-check" aria-hidden="true">
              {uiHidden ? <Eye size={12} /> : <EyeOff size={12} />}
            </span>
            <span className="fp-menu-label">
              {uiHidden ? "显示界面" : "隐藏界面"}
            </span>
            <kbd>⌘\</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
