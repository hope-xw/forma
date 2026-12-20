import { whenFocusLeaves } from "./react-events";
import {
  type ShapeToolsProps,
  useShapeTools,
  type ToolGroupPickerProps,
  useToolGroupPicker,
  type ExtendedTool,
  type ToolGroupItem,
} from "./useShapeTools";
import {
  Square,
  Circle,
  Slash,
  Pentagon,
  Star,
  ChevronUp,
  Check,
  Frame,
  LayoutPanelTop,
  Scissors,
  PenTool,
  Pencil,
  MousePointer2,
  Scaling,
  Hand,
} from "./icons";
import type { ShapeTool } from "../domain/shape-tools";
export { type ExtendedTool } from "./useShapeTools";

const shapes = {
  rectangle: {
    label: "矩形",
    key: "R",
    desc: "拖拽绘制矩形，按住 Shift 绘制正方形",
    icon: Square,
  },
  ellipse: {
    label: "椭圆",
    key: "O",
    desc: "拖拽绘制椭圆，按住 Shift 绘制正圆",
    icon: Circle,
  },
  line: {
    label: "直线",
    key: "L",
    desc: "拖拽绘制直线，按住 Shift 吸附 45° 角度",
    icon: Slash,
  },
  polygon: {
    label: "多边形",
    key: "",
    desc: "拖拽绘制正多边形，可在右侧调整边数",
    icon: Pentagon,
  },
  star: {
    label: "星形",
    key: "",
    desc: "拖拽绘制星形，可在右侧调整尖角数与内半径",
    icon: Star,
  },
};
export function ShapeTools(props: ShapeToolsProps) {
  const {
    handleShapeToggle,
    handleShapeKeys,
    active,
    choose,
    open,
    setOpen,
    group,
    toggle,
    current,
    select,
  } = useShapeTools(props, shapes);

  const { icon: Icon, label, key, desc } = shapes[current];
  return (
    <div
      className="shape-tools"
      ref={group}
      onBlur={whenFocusLeaves(() => setOpen(false))}
    >
      <button
        aria-label={("绘制" + label + " " + key).trim()}
        title={("绘制" + label + " " + key).trim()}
        data-tip={`绘制${label}`}
        data-tip-kbd={key || undefined}
        data-tip-desc={desc}
        data-tip-side="top"
        aria-pressed={active}
        className={`tool-btn ${active ? "selected-tool" : ""}`}
        onClick={() => choose(current)}
      >
        <Icon size={18} />
      </button>
      <button
        ref={toggle}
        className="shape-disclosure"
        aria-label="形状工具"
        title="形状工具"
        data-tip="切换更多形状"
        data-tip-desc="选择矩形、椭圆、直线、多边形或星形绘图工具"
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleShapeToggle}
      >
        <ChevronUp size={11} />
      </button>
      {open && (
        <div
          className="shape-menu"
          role="menu"
          aria-label="形状工具"
          onKeyDown={handleShapeKeys}
        >
          {(Object.keys(shapes) as ShapeTool[]).map((id) => {
            const { icon: Glyph, label, key } = shapes[id];
            return (
              <button
                role="menuitemradio"
                key={id}
                aria-checked={current === id}
                onClick={() => select(id)}
              >
                <span
                  aria-hidden="true"
                  style={{ display: "inline-grid", placeItems: "center" }}
                >
                  {current === id ? <Check size={12} /> : null}
                </span>
                <Glyph size={14} />
                <span>{label}</span>
                {key ? <kbd>{key}</kbd> : <span />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ToolGroupPicker<T extends ExtendedTool>(
  props: ToolGroupPickerProps<T>,
) {
  const {
    handleToolToggle,
    handleToolKeys,
    choose,
    items,
    menuLabel,
    disclosureTip,
    disclosureDesc,
    open,
    setOpen,
    group,
    toggle,
    active,
    current,
    select,
  } = useToolGroupPicker(props);

  const Icon = current.icon;
  return (
    <div
      className="shape-tools"
      ref={group}
      onBlur={whenFocusLeaves(() => setOpen(false))}
    >
      <button
        aria-label={current.ariaLabel}
        title={current.ariaLabel}
        data-tip={current.tip}
        data-tip-kbd={current.key || undefined}
        data-tip-desc={current.desc}
        data-tip-side="top"
        aria-pressed={active}
        className={`tool-btn ${active ? "selected-tool" : ""}`}
        onClick={() => choose(current.id)}
      >
        <Icon size={18} />
      </button>
      <button
        ref={toggle}
        className="shape-disclosure"
        aria-label={menuLabel}
        title={menuLabel}
        data-tip={disclosureTip}
        data-tip-desc={disclosureDesc}
        data-tip-side="top"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleToolToggle}
      >
        <ChevronUp size={11} />
      </button>
      {open && (
        <div
          className="shape-menu"
          role="menu"
          aria-label={menuLabel}
          onKeyDown={handleToolKeys}
        >
          {items.map((item) => {
            const Glyph = item.icon;
            return (
              <button
                role="menuitemradio"
                key={item.id}
                aria-checked={current.id === item.id}
                onClick={() => select(item.id)}
              >
                <span
                  aria-hidden="true"
                  style={{ display: "inline-grid", placeItems: "center" }}
                >
                  {current.id === item.id ? <Check size={12} /> : null}
                </span>
                <Glyph size={14} />
                <span>{item.label}</span>
                {item.key ? <kbd>{item.key}</kbd> : <span />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const MOVE_TOOLS: readonly ToolGroupItem<"select" | "scale" | "hand">[] = [
  {
    id: "select",
    label: "选择",
    ariaLabel: "选择 V",
    tip: "选择与移动",
    key: "V",
    desc: "选取、框选、移动与缩放图层（⌘ 点击穿透子层，⌥ 拖动复制）",
    icon: MousePointer2,
  },
  {
    id: "scale",
    label: "比例缩放",
    ariaLabel: "比例缩放 K",
    tip: "等比缩放工具",
    key: "K",
    desc: "按比例统一缩放几何尺寸、字号、圆角、描边与间距",
    icon: Scaling,
  },
  {
    id: "hand",
    label: "抓手",
    ariaLabel: "平移 H / 空格",
    tip: "抓手平移画布",
    key: "H",
    desc: "拖动画布视口平移（也可随时按住空格键拖动）",
    icon: Hand,
  },
];

const FRAME_TOOLS: readonly ToolGroupItem<"frame" | "section" | "slice">[] = [
  {
    id: "frame",
    label: "画板",
    ariaLabel: "绘制画板 F",
    tip: "画板工具",
    key: "F",
    desc: "拖拽绘制画板容器，或在右侧直接选择常用设备预设",
    icon: Frame,
  },
  {
    id: "section",
    label: "分区",
    ariaLabel: "绘制分区 ⇧S",
    tip: "画布分区工具",
    key: "⇧S",
    desc: "在画布顶层创建分组分区以组织多个画板与交付状态",
    icon: LayoutPanelTop,
  },
  {
    id: "slice",
    label: "切片",
    ariaLabel: "绘制切片 S",
    tip: "导出切片工具",
    key: "S",
    desc: "绘制可复用的静态资产导出裁切区域",
    icon: Scissors,
  },
];

const PEN_TOOLS: readonly ToolGroupItem<"pen" | "pencil">[] = [
  {
    id: "pen",
    label: "钢笔",
    ariaLabel: "钢笔 P",
    tip: "钢笔矢量工具",
    key: "P",
    desc: "点击或拖拽绘制贝塞尔矢量路径，Enter 完成编辑",
    icon: PenTool,
  },
  {
    id: "pencil",
    label: "铅笔",
    ariaLabel: "铅笔 ⇧P",
    tip: "铅笔自由绘制",
    key: "⇧P",
    desc: "在画布上自由手绘平滑矢量路径",
    icon: Pencil,
  },
];

export function MoveToolGroup({
  tool,
  choose,
}: {
  tool: ExtendedTool;
  choose: (id: "select" | "scale" | "hand") => void;
}) {
  return (
    <ToolGroupPicker
      tool={tool}
      choose={choose}
      items={MOVE_TOOLS}
      defaultTool="select"
      menuLabel="移动与缩放工具"
      disclosureTip="切换移动、缩放与抓手工具"
      disclosureDesc="选择 (V)、等比缩放 (K) 或抓手平移 (H)"
    />
  );
}

export function FrameToolGroup({
  tool,
  choose,
}: {
  tool: ExtendedTool;
  choose: (id: "frame" | "section" | "slice") => void;
}) {
  return (
    <ToolGroupPicker
      tool={tool}
      choose={choose}
      items={FRAME_TOOLS}
      defaultTool="frame"
      menuLabel="画板与分区工具"
      disclosureTip="切换画板、分区与切片工具"
      disclosureDesc="画板 (F)、画布分区 (⇧S) 或导出切片 (S)"
    />
  );
}

export function PenToolGroup({
  tool,
  choose,
}: {
  tool: ExtendedTool;
  choose: (id: "pen" | "pencil") => void;
}) {
  return (
    <ToolGroupPicker
      tool={tool}
      choose={choose}
      items={PEN_TOOLS}
      defaultTool="pen"
      menuLabel="矢量绘图工具"
      disclosureTip="切换钢笔与铅笔工具"
      disclosureDesc="钢笔贝塞尔路径 (P) 或铅笔手绘路径 (⇧P)"
    />
  );
}
