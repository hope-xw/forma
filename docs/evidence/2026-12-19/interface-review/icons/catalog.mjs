import { readFileSync as read, writeFileSync as write } from "node:fs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("./", import.meta.url));
const lucide = JSON.parse(read(dir + "lucide.json"));

// ID 显式绑定中文名，新增 Lucide 导入时需复核含义，不能按字母排序挤占相邻条目。
const labels = {
  AlertCircle: "异常提示",
  AlertTriangle: "警告",
  AlignCenter: "文本水平居中",
  AlignCenterHorizontal: "垂直居中",
  AlignCenterVertical: "水平居中",
  AlignEndHorizontal: "对齐底边",
  AlignEndVertical: "对齐右边",
  AlignHorizontalSpaceAround: "水平分布或自动间距",
  AlignJustify: "文本两端对齐",
  AlignLeft: "文本左对齐",
  AlignRight: "文本右对齐",
  AlignStartHorizontal: "对齐顶边",
  AlignStartVertical: "对齐左边",
  AlignVerticalJustifyCenter: "文本垂直居中",
  AlignVerticalJustifyEnd: "文本靠下",
  AlignVerticalJustifyStart: "文本靠上",
  AlignVerticalSpaceAround: "垂直分布或自动间距",
  AppWindow: "设计文件",
  Archive: "打包主组件",
  ArrowDown: "垂直布局或下移",
  ArrowLeft: "返回",
  ArrowRight: "水平布局或下一步",
  ArrowUp: "发送或上移",
  ArrowUpRight: "导出、创建或定位主组件",
  AtSign: "引用设计资源",
  Baseline: "字体前缀（仅登记）",
  BetweenHorizontalStart: "内边距前缀（仅登记）",
  Blend: "蒙版或透明度",
  Bold: "粗体或字重",
  BookOpen: "设计技能",
  Bot: "智能助手",
  Box: "引用图层",
  Cable: "连接外部助手",
  CaseSensitive: "字号或字体设置",
  Check: "确认",
  CheckCircle2: "已完成",
  ChevronDown: "展开",
  ChevronLeft: "上一画面",
  ChevronRight: "展开或进入下一级",
  ChevronUp: "收起",
  ChevronsDownUp: "折叠图层",
  Circle: "椭圆或记录步骤",
  Clock3: "最近",
  Code2: "代码、开发模式或待开发",
  Columns3: "分列、列轨道或方案对照",
  Combine: "布尔组",
  Compass: "非文件标签页",
  Component: "主组件",
  Copy: "复制",
  CopyCheck: "匹配图层",
  CornerUpLeft: "路径闭合或断开",
  Cpu: "模型引擎",
  Crop: "裁切",
  Crosshair: "绝对定位或选取同色",
  Diamond: "组件实例",
  Download: "下载",
  Droplets: "图层模糊",
  Ellipsis: "请求停止中",
  Eraser: "去背抠图",
  ExternalLink: "外部链接",
  Eye: "可见或显示内容",
  EyeOff: "隐藏状态或隐藏内容",
  File: "文件",
  FileCode2: "代码文件",
  FileDiff: "文件差异",
  FileInput: "导入 JSON 组件库",
  FilePlus2: "新建文件",
  FileText: "文件标签或打印纸张",
  Files: "所有文件",
  FlaskConical: "连接测试",
  FlipHorizontal2: "水平翻转",
  FlipVertical2: "垂直翻转",
  Folder: "项目文件夹",
  FolderArchive: "批量导出",
  FolderOpen: "打开文件、目录或未归类草稿",
  FolderPlus: "新建项目",
  FolderSearch: "扫描目录",
  FolderSync: "替换设计或更新工程",
  Frame: "画板",
  GitBranch: "分支连接",
  GitCommitHorizontal: "平滑与尖角",
  GitCompareArrows: "改版对照",
  Globe: "联网",
  Grid2X2: "网格、拼合或整理",
  Grid3X3: "方形参考网格",
  Group: "编组",
  Hand: "抓手",
  HardDriveDownload: "下载存储备份",
  HelpCircle: "帮助",
  History: "历史",
  Home: "返回工作台",
  House: "工作台标签",
  Image: "图片图层或导出预览",
  ImagePlus: "置入图像",
  Inbox: "收件箱",
  Info: "信息",
  Italic: "斜体",
  Layers: "图层、样式或背景模糊",
  Layers2: "外部工具集成",
  LayoutGrid: "样式、变体集或网格视图",
  LayoutPanelTop: "分区",
  Library: "资源库",
  Link2: "已锁定宽高比",
  List: "列表",
  ListFilter: "操作菜单或图层筛选",
  Loader2: "加载",
  LoaderCircle: "处理中",
  LocateFixed: "定位画板",
  Lock: "锁定或凭据保护",
  Magnet: "吸附",
  Map: "小地图",
  MapPin: "图钉",
  Maximize: "适应全部内容",
  Maximize2: "比例缩放",
  Menu: "菜单",
  MessageSquare: "评论或评审",
  MessageSquarePlus: "保存开发标注",
  MessagesSquare: "切换会话",
  Minimize2: "压缩对话上下文",
  Minus: "移除或缩小",
  Monitor: "桌面",
  Moon: "切换至深色",
  MoreHorizontal: "更多文字样式",
  MousePointer2: "选择",
  MousePointerClick: "按钮",
  Move: "自由定位",
  MoveHorizontal: "字间距",
  MoveVertical: "行高",
  Network: "多助手并行绘制",
  Package: "组件库或批量导出",
  PackageCheck: "安装组件库",
  PackagePlus: "添加到组件库",
  Paintbrush: "颜色样式",
  Palette: "调色板",
  PanelLeft: "左侧栏",
  PanelRight: "右侧栏",
  PanelsTopLeft: "移动设计样例",
  PenTool: "钢笔",
  Pencil: "铅笔或编辑",
  Pentagon: "多边形",
  Pin: "置顶",
  PinOff: "取消置顶",
  Pipette: "吸管",
  Play: "预览、复跑或定位流程",
  Plus: "新增",
  Presentation: "演示文稿预设",
  Radius: "圆角",
  Redo2: "重做",
  RefreshCw: "刷新",
  RemoveFormatting: "清除格式",
  Replace: "换背景",
  RotateCcw: "重置、重新打开或重试",
  RotateCw: "旋转角度或顺时针旋转",
  Rows3: "垂直布局或行参考网格",
  Rss: "订阅组件库",
  Ruler: "标尺与辅助线",
  Save: "保存",
  Scaling: "比例缩放工具",
  Scan: "独立圆角、内边距或描边",
  ScanLine: "描边宽度或扫描",
  Scissors: "切片",
  Search: "搜索",
  Send: "发送",
  Settings2: "设置",
  Shapes: "形状或转轮廓",
  Share2: "社交媒体预设",
  ShieldCheck: "设计规范检查",
  Slash: "直线",
  SlidersHorizontal: "视觉风格调节",
  Smartphone: "手机",
  Space: "图层间距",
  Sparkles: "智能辅助",
  Spline: "弯曲",
  Square: "矩形、按钮图层或停止",
  SquareDashed: "空白画布",
  Star: "星形",
  Strikethrough: "删除线",
  Sun: "切换至浅色",
  Tablet: "平板预设",
  Trash2: "删除",
  Type: "文字",
  Underline: "下划线",
  Undo2: "撤销",
  Unlink: "分离实例、移出变体或解绑",
  Unlink2: "未锁定宽高比",
  Unlock: "解锁",
  Unplug: "断开会话",
  Upload: "上传",
  Variable: "变量",
  Wand2: "自动修复",
  Watch: "手表预设",
  WrapText: "自动换行",
  Wrench: "工具调用",
  X: "关闭、取消或移除",
  Zap: "模型路由",
};
const names = Object.keys(lucide.icons);
if (
  names.length !== Object.keys(labels).length ||
  names.some((n) => !Object.hasOwn(labels, n))
)
  throw Error("Lucide 图标集合变动，请按名称复核中文标签");
const per = {
  Scan: "同一枚四角框同时指向独立圆角、内边距与四边描边。按对象分为四角节点、内外框和四段边。",
  Grid2X2:
    "四格保留给布局。拼合改为单个合并轮廓，智能整理使用成行对齐的小矩形。",
  LayoutGrid: "资源视图可保留。属性区样式库改为错位色卡，与网格区分。",
  Blend: "透明度使用半实心圆，蒙版使用被裁切的两个不同轮廓。",
  Crosshair: "绝对定位用脱离流的小方块与锚点。批量选中同色用两个匹配色块。",
  ScanLine: "扫描保留扫描线，描边宽度改为两端平行线与垂直尺寸。",
  Play: "播放三角保留给预览与复跑。流程起点列表点击后定位画板，建议改用定位标志。",
  Variable:
    "用六边形和中心点表示变量，绑定后显示名称。避开括号里的叉和引用图层的立方体。",
  Radius: "当前圆周与指针像计时器。改用直角到圆角的切线，圆心留一个点。",
  RotateCw: "只在执行旋转的按钮上保留弧形箭头。数值左侧使用夹角和刻度。",
  Shapes: "保留形状库。文字转轮廓与描边轮廓化使用路径锚点轮廓。",
  GitBranch: "把开发分支替换成带端点的路径分岔，明确表示从锚点连线。",
  GitCommitHorizontal: "使用贝塞尔节点和两侧控制柄，显示平滑与尖角的几何结果。",
  CornerUpLeft: "现图接近撤销。闭合和断开显示路径首尾两点的吸附关系。",
  Droplets: "水滴容易被理解成水彩或透明度。换成前景边缘虚化，保留文字提示。",
  Square: "矩形工具用空心方框，停止用实心小方块，避免同形同重。",
  Sparkles:
    "辅助入口常态为中性色单星，不重复铺紫底。生成时保留动态进度与停止。",
  ArrowUpRight: "外链配边框。定位主组件用菱形加短引线，导出改用出框箭头。",
  ArrowRight: "布局模式改用横排的两个对象，导航箭头仍用于方向。",
  ArrowDown: "垂直布局用上下两个矩形表达。向下箭头用于顺序移动。",
  ArrowUp: "发送保持上箭头并限定在输入框尾部。上移列表项使用短折角。",
  Space: "空格键的底横容易被当成负号，改用两对象之间的尺寸线。",
  MoveHorizontal: "字间距用一对不同宽度的字母和下方间隙，区分移动。",
  MoveVertical: "行高用两行基线和垂直刻度，区分移动。",
  AlignHorizontalSpaceAround:
    "图层分布保留三对象，自动间距使用两端基线与中间空隙。",
  AlignVerticalSpaceAround:
    "图层分布保留三对象，自动间距使用上下基线与中间空隙。",
  X: "关闭和清空保留叉号。移除附件时提示具体对象。删除原型交互沿用垃圾桶，移除动作沿用减号。",
  Unlink:
    "分离实例用两枚分开的菱形，解绑变量和样式保留断链，移出变体集用单个菱形与向外箭头。",
  Image: "预览导出结果使用眼睛或小型预览窗，图片轮廓只代表素材。",
  RotateCcw:
    "重置只覆盖当前分组，提示明确列出受影响的值。撤销使用另一枚折返箭头。",
  Code2: "开发状态采用小型代码括号与状态点，避免与打开代码预览混同。",
};
const dup = {
  Home: "House",
  Loader2: "LoaderCircle",
  MoreHorizontal: "Ellipsis",
};

const list = [];
const lines = new Map();
function sourceLine(file, line) {
  if (!lines.has(file)) lines.set(file, read(file, "utf8").split("\n"));
  const text = lines.get(file)[line - 1];
  if (!text?.trim()) throw Error("引用失效 " + file + ":" + line);
  return text;
}
// 表项记录定义处，同一枚图标有多处渲染时标注各处声明尺寸。
// 这些是 JSX 参数，不代表最终 CSS 渲染尺寸。
const inactive = new Map([
  [57, "列数由「列数」文字代替（Inspector.tsx:2262）"],
  [58, "行间距由「行距」文字代替（Inspector.tsx:2181）"],
  [59, "最小列宽由文字代替（Inspector.tsx:2303）"],
  [63, "内边距由文字代替（Inspector.tsx:2212）"],
  [
    66,
    "字体字段只传入标签（Inspector.tsx:2547），fontFamily 仅传给变量绑定控件。",
  ],
]);
const tableSizes = {
  "agent/AgentTimeline": (n) => (n < 80 ? 13 : 11),
  "agent/PageTaskControls": 11,
  App: 15,
  AssetsPanel: 13,
  CanvasWelcomeOverlay: 18,
  InlineText: 14,
  Inspector: (n) => (n < 1500 ? 15 : 13),
  LayersPanel: 13,
  "property-icons": 13,
  ShapeTools: "18 / 14",
  ToastHost: 15,
  "ux-copy": 12,
  WorkspaceHome: (n) => (n < 120 ? 17 : n < 150 ? 32 : 16),
  WorkspaceTabBar: (n, k) => (k === "House" ? 16 : 14),
};
const meanings = {
  "agent/AgentTimeline": {
    30: "质量检查",
    31: "联网搜索",
    32: "调用工具",
    33: "操作画布",
    34: "调用技能",
    35: "压缩上下文",
    36: "警告",
    37: "思考",
    84: "执行中",
    86: "执行成功",
    87: "执行未成功",
  },
  "agent/PageTaskControls": {
    42: "正在停止并行起稿",
    44: "重试停止",
    46: "已停止",
    47: "停止并行起稿",
  },
  "property-icons": {
    56: "旋转角度",
    60: "不透明度",
    61: "圆角",
    62: "图层间距（未换行）",
    64: "字号",
    65: "字重",
    67: "字间距",
    68: "行高",
    69: "描边粗细",
    70: "图层模糊",
    71: "背景模糊",
  },
  CanvasWelcomeOverlay: {
    25: "移动端画板",
    31: "桌面端画板",
    37: "用 Forma AI 起稿",
    43: "导入设计文件",
  },
  LayersPanel: {
    190: "网格画板",
    193: "自动换行画板",
    194: "水平排列画板",
    196: "垂直排列画板",
    197: "自由定位画板",
    199: "组件变体集",
    201: "主组件",
    203: "组件实例",
    205: "蒙版组",
    207: "布尔组",
    209: "图片矩形",
    212: "编组",
    213: "分区",
    214: "切片",
    215: "文字",
    216: "椭圆",
    217: "矩形",
    218: "按钮图层",
    221: "星形",
    223: "多边形",
    224: "矢量路径",
  },
  Inspector: {
    1178: "切换待开发状态",
    1192: "已隐藏，点击显示",
    1194: "可见，点击隐藏",
    1208: "已锁定，点击解锁",
    1210: "已解锁，点击锁定",
    1230: "分区",
    1263: "切片",
    1317: "用作矢量或位图蒙版",
    1704: "自由定位",
    1705: "水平排列",
    1706: "垂直排列",
    1707: "网格布局",
    2174: "垂直排列时两端对齐",
    2176: "水平排列时两端对齐",
    2542: "更多文字样式",
    2614: "文字左对齐",
    2615: "文字居中",
    2616: "文字右对齐",
    2617: "文字两端对齐",
    2804: "文字顶部对齐",
    2805: "文字垂直居中",
    2806: "文字底部对齐",
    3124: "显示描边",
    3126: "隐藏描边",
    3239: "添加描边或描边层",
    3490: "显示阴影",
    3492: "隐藏阴影",
    3534: "删除阴影",
    3643: "显示图层模糊",
    3645: "隐藏图层模糊",
    3677: "显示背景模糊",
    3679: "隐藏背景模糊",
  },
  InlineText: {
    361: "局部加粗",
    362: "局部斜体",
    364: "局部下划线",
    371: "局部删除线",
  },
  ToastHost: { 49: "错误提示", 50: "警告提示", 51: "信息提示", 52: "成功提示" },
  WorkspaceHome: {
    113: "最近打开",
    114: "全部文件",
    115: "未归类草稿",
    123: "新建移动端画板",
    129: "新建桌面端画板",
    135: "用 AI 起稿",
    141: "空白画布",
    661: "最近删除",
    721: "AI 模型配置",
    731: "外部工具集成 (MCP)",
    790: "导入设计文件",
    896: "打开起稿入口",
    910: "搜索设计文件",
    939: "网格视图",
    940: "列表视图",
    972: "没有匹配的设计文件",
    974: "文件列表为空",
  },
  "ux-copy": {
    45: "手机预设",
    58: "平板预设",
    69: "桌面端预设",
    81: "演示文稿预设",
    91: "智能手表预设",
    101: "打印纸张预设",
    111: "社交媒体预设",
  },
  App: {
    2488: "打开设计文件",
    2495: "替换当前设计",
    2514: "查看导入报告",
    2519: "浏览本机文件",
    2523: "保存设计文件",
    2533: "另存为 .forma",
    2543: "保存本地副本",
    2548: "颜色配置",
    2575: "导出整个文件为 React 项目",
    2588: "从 React 工程回写设计稿",
    2592: "更新已有 React 工程",
    2596: "批量导出切片与资源",
    2668: "恢复上次保存版本",
    2672: "下载存储备份",
    2801: "变量与样式",
    2944: "搜索与执行操作",
    2961: "保存或下载设计文件",
    2977: "代码",
    3012: "预览",
    3027: "导出独立 React 工程",
    3100: "操作菜单",
    3111: "变量",
    3495: "开发模式",
    3667: "页面背景隐藏，点击显示",
    3669: "页面背景可见，点击隐藏",
    3735: "变量与样式",
    3819: "文字样式",
    3821: "网格样式",
    3823: "描边或效果等样式",
    3902: "批量导出切图与切片",
  },
  DesignSystemDialog: {
    489: "变量集合",
    534: "颜色样式",
    536: "文字样式",
    538: "网格样式",
    540: "描边或效果样式",
    580: "搜索变量或样式",
    602: "创建变量",
    623: "新建样式",
    710: "添加模式",
    951: "创建集合",
  },
  LibraryManagerModal: { 810: "导入 JSON 组件库", 881: "打包当前文档主组件" },
  DevModePanel: {
    372: "完整 React 代码",
    380: "导出 React 工程",
    450: "标记为待开发",
    453: "标记为已完成",
    883: "完整 React 代码",
    891: "导出 React 工程",
    1059: "保存开发标注",
  },
  ScalePanel: { 183: "比例缩放工具" },
  PrototypeInspector: {
    275: "定位所选流程起点",
    450: "删除附加交互",
    480: "添加交互",
    653: "添加动作或备用动作",
    698: "上移动作",
    707: "下移动作",
    719: "删除动作",
    833: "定位目标画板",
  },
  PreviewFlow: { 235: "记录步骤", 241: "复跑流程" },
  CanvasAgentBar: {
    172: "引用组件",
    175: "引用变量",
    177: "引用样式",
    179: "引用图层",
    182: "引用历史需求",
  },
  LayoutGuidesInspector: {
    145: "方形参考网格",
    146: "行参考网格",
    147: "列参考网格",
    297: "收起网格参数",
    299: "展开网格参数",
    369: "移除参考网格",
  },
  TokenBinding: {
    91: "绑定变量",
    110: "解除变量绑定",
    124: "搜索变量",
    175: "变量选项",
    283: "应用或新建样式",
    310: "从当前选区创建样式",
    378: "样式选项",
    446: "解除样式绑定",
  },
  LayoutBreakpoints: { 75: "移除断点", 157: "恢复继承填充", 168: "添加断点" },
  GridTracks: { 116: "网格轨道", 137: "新增网格轨道", 196: "删除网格轨道" },
  PaintStack: {
    85: "添加填充或描边层",
    125: "上移填充或描边层",
    135: "下移填充或描边层",
    146: "切换填充或描边可见性",
    156: "移除填充或描边层",
  },
  ShapeTools: { 134: "展开形状工具", 180: "当前形状" },
  "agent/ChatMessageItem": { 359: "设计预览已就绪", 427: "应用到画布" },
  DesignImportDialog: {
    370: "转换检查完成",
    459: "搜索问题",
    507: "收起问题分类",
    509: "展开问题分类",
  },
  FlowComparisonDialog: { 386: "只恢复跳转", 398: "下一步", 410: "操作结果" },
  FileBrowser: {
    474: "新建项目空间",
    950: "在此项目中新建",
    958: "搜索本机文件",
  },
  WorkspaceHomeShell: { 103: "新建设计并进入画布" },
  AssetsPanel: { 853: "插入组件", 867: "导出此组件库" },
  ExportPanel: { 434: "移除导出配置", 685: "批量导出 ZIP" },
  CodeAndUpdateModals: { 214: "下载源码文件" },
  CommentsOverlay: { 423: "搜索画布评论" },
  DesignLintPanel: { 218: "检查通过", 289: "一键修复" },
};
function reference(r) {
  const { file, line, kind, name, local } = r;
  const key = file.replace(/^src\/editor\//, "").replace(/\.tsx?$/, "");
  if (!sourceLine(file, line).includes(local))
    throw Error("重新提取 Lucide 引用 " + file + ":" + line);
  const table = kind === "表项";
  if (key === "property-icons" && inactive.has(line)) {
    return {
      file,
      line,
      size: "",
      stroke: "",
      text: "仅登记，当前未显示。" + inactive.get(line),
      kind,
    };
  }
  const sz = tableSizes[key];
  const size = table
    ? String(typeof sz === "function" ? sz(line, name) : sz)
    : r.sz;
  const stroke = table
    ? key === "property-icons"
      ? "1.6"
      : key === "WorkspaceHome" && size === "32"
        ? "1.5"
        : "2"
    : r.sw;
  if (!size || size === "undefined")
    throw Error("核验动态组件尺寸 " + file + ":" + line);
  let text = meanings[key]?.[line];
  if (key === "Inspector" && line === 1657)
    text =
      name === "Link2" ? "已锁定宽高比，点击解除" : "未锁定宽高比，点击锁定";
  if (key === "LayoutGuidesInspector" && line === 356)
    text = name === "Eye" ? "隐藏参考网格" : "显示参考网格";
  if (!text && table) {
    if (key === "Inspector" && line === 3497)
      text = name === "ChevronUp" ? "上移阴影" : "下移阴影";
    else if (key === "WorkspaceTabBar")
      text = {
        Compass: "其他标签",
        FileText: "设计文件标签",
        House: "工作台标签",
      }[name];
    else if (key === "ShapeTools")
      text =
        sourceLine(file, line - (line < 100 ? 3 : 5)).match(
          /label: "([^"]+)"/,
        )?.[1] + "（工具栏 18，菜单 14）";
    else
      text = r.code.match(/"([^"]*[\u4e00-\u9fff][^"]*)"/)?.[1] || labels[name];
  }
  // 祖先对话框的 aria-label 容易把关闭、保存等操作误记为同一个窗口名。
  // 固定文案优先。动态表达式改用用途说明，保留原文件和行号供定位。
  if (!text) {
    const tip = r.tip.trim();
    const useful =
      /[\u4e00-\u9fff]/.test(tip) &&
      !/[{}[\]?$=+`"'()]/.test(tip) &&
      ![
        "工作台与设计文件",
        "工作台导航",
        "设计文件导入报告",
        "AI 对话记录",
        "属性面板加载异常",
        "AI 预览操作栏",
        "画布 AI 快捷对话栏",
        "设计预览待确认",
        "变量与样式",
        "批量导出素材",
        "本机文件",
        "设计文件",
        "文字垂直对齐",
        "缩放与视图选项",
      ].includes(tip);
    text = useful ? tip : labels[name];
  }
  return { file, line, size, stroke, text, kind };
}
for (const name of names) {
  const orig = lucide.icons[name],
    d = dup[name];
  const refs = orig.refs.map(reference);
  const dormant = refs.every((r) => r.text.startsWith("仅登记"));
  const policy = dormant
    ? "仅登记"
    : d
      ? "合并"
      : per[name]
        ? "区分语义"
        : "保留";
  const note = dormant
    ? "只在字段图标表中登记，当前使用文字前缀。无需为此条单独绘制资产。"
    : d
      ? "与 " + d + " 的路径完全一致。入口使用一个基准名称。"
      : per[name] || "保留轮廓和含义，按所在控件统一尺寸、线宽与悬停反馈。";
  list.push({
    name,
    zh: labels[name],
    svg: orig.svg,
    source: "Lucide",
    policy,
    note,
    refs,
  });
}
const loc = (s) =>
  s.split(" ").map((a) => {
    let [x, n] = a.split(":");
    return {
      file: x.includes(".") ? "src/editor/" + x : "src/editor/" + x + ".tsx",
      line: +n,
    };
  });
const svg = (box, body) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
  box +
  " " +
  box +
  '" width="16" height="16" fill="none" stroke="currentColor">' +
  body +
  "</svg>";
const add = (name, zh, svg, source, policy, note, refs) =>
  list.push({
    name,
    zh,
    svg,
    source,
    policy,
    note,
    refs: typeof refs === "string" ? loc(refs) : refs,
  });
const a = "M2 2h9v4H6v5H2Z",
  b = "M11 6h4v9H6v-4h5Z",
  c = "M6 6h5v5H6Z";
for (let [i, v] of [a + b + c, a, c, a + b].entries())
  add(
    "Boolean/" + ["union", "subtract", "intersect", "exclude"][i],
    ["联集", "减去顶层", "交集", "排除重叠"][i],
    svg(
      17,
      '<path d="M2 2h9v9H2ZM6 6h9v9H6Z" stroke-width=".8" opacity=".5"/><path fill="currentColor" stroke="none" d="' +
        v +
        '"/>',
    ),
    "内联 SVG",
    "保留",
    "保留面型结果与轮廓参照，重叠区最小净宽 3 px。",
    "property-icons:26 Inspector:1374",
  );
for (const [i, v] of ["inside", "center", "outside"].entries())
  add(
    "Stroke/" + v,
    ["内描边", "居中描边", "外描边"][i],
    svg(
      18,
      '<rect x="4.5" y="4.5" width="9" height="9" stroke-dasharray="1 1"/><rect x="' +
        (6 - i * 1.5) +
        '" y="' +
        (6 - i * 1.5) +
        '" width="' +
        (6 + i * 3) +
        '" height="' +
        (6 + i * 3) +
        '" stroke-width="2"/>',
    ),
    "内联 SVG",
    "微调",
    "三态保留同一尺寸基框。去掉密集虚线，用细参照线和粗边区分位置。",
    "Inspector:3367",
  );
for (const [i, v] of [
  "butt",
  "round",
  "square",
  "miter",
  "round",
  "bevel",
].entries())
  add(
    (i < 3 ? "Cap/" : "Join/") + v,
    ["平端", "圆端", "方端", "尖角连接", "圆角连接", "斜角连接"][i],
    svg(
      18,
      i < 3
        ? '<path d="M3 9H12" stroke-width="5" stroke-linecap="' +
            v +
            '"/><path d="M12 2v14" stroke-width=".7" opacity=".45"/>'
        : '<path d="M3 14l6-10 6 10" stroke-width="3" stroke-linejoin="' +
            v +
            '"/>',
    ),
    "内联 SVG",
    "微调",
    "保留几何预览。端点线宽和连接线宽统一到 3 px，选中状态用底色表达。",
    i < 3
      ? "VectorInspector:226 VectorInspector:235"
      : "VectorInspector:226 VectorInspector:252",
  );

const css = read("src/editor/ui3-theme.css", "utf8").split("\n");
const usesChevron = loc(
  "ui3-theme.css:394 ui3-theme.css:2802 inspector-controls.css:114 inspector-controls.css:209 inspector-details.css:250 agent-wave-a.css:581 agent-wave-a.css:1188 agent-ui.css:451 workspace-home.css:45",
);
for (const [theme, zh] of [
  ["light", "浅色"],
  ["dark", "深色"],
]) {
  const start = css.findIndex((s) =>
    s.includes('[data-theme="' + theme + '"]'),
  );
  const row = css.findIndex(
    (s, i) => i > start && s.includes("--select-chevron:"),
  );
  if (
    start < 0 ||
    row < 0 ||
    css.slice(start, row).some((s) => s.trim() === "}")
  )
    throw Error("找不到主题下拉图标 " + theme);
  const markup = decodeURIComponent(css[row].match(/svg\+xml,(.*)"\)/)[1]);
  add(
    "Chevron/" + theme,
    zh + "下拉与折叠",
    markup,
    "CSS SVG",
    "合并",
    "下拉与右栏折叠项已共用此图形。收起状态旋转 −90°，展开状态指向下方。",
    [...loc("ui3-theme.css:" + (row + 1)), ...usesChevron],
  );
}
for (let [file, label] of [
  ["home-light", "工作台浅色"],
  ["home-dark", "工作台深色"],
  ["editor-light", "文件菜单浅色"],
  ["editor-dark", "文件菜单深色"],
  ["light-20", "小尺寸浅色"],
  ["dark-20", "小尺寸深色"],
  ["favicon", "浏览器站标"],
]) {
  let src =
    file === "favicon"
      ? "public/favicon.svg"
      : "src/editor/brand/" + file + ".svg";
  add(
    "Brand/" + file,
    label,
    read(src, "utf8"),
    "品牌",
    "保留",
    "使用已发布的品牌母版。业务图标借用曲直相切和两点关系，避免照搬标志。",
    [
      { file: src, line: 1 },
      file === "favicon"
        ? { file: "index.html", line: 1 }
        : {
            file: "src/editor/FormaLogo.tsx",
            line: [2, 3, 6, 7, 10, 11][
              [
                "home-light",
                "home-dark",
                "editor-light",
                "editor-dark",
                "light-20",
                "dark-20",
              ].indexOf(file)
            ],
          },
    ],
  );
}
for (const [char, label, where] of [
  [
    "×",
    "关闭、移除或倍率",
    "TokenBinding:139 DesignSystemDialog:661 DesignSystemDialog:778 CanvasWelcomeOverlay:71 ImageInspector:516 ScalePanel:241",
  ],
  [
    "+",
    "新增",
    "TokenBinding:460 App:3764 GradientEditor:342 FileBrowser:1020 WorkspaceHome:783",
  ],
  ["−", "删除色标", "GradientEditor:322"],
  ["◇", "默认模式", "DesignSystemDialog:757"],
  ["◉", "颜色变量", "DesignSystemDialog:799"],
  ["◑", "布尔变量", "DesignSystemDialog:803"],
  ["#", "数字变量", "DesignSystemDialog:801"],
  ["T", "文本变量", "DesignSystemDialog:804"],
  [
    "↗",
    "别名或跳转",
    "DesignSystemDialog:832 DesignSystemDialog:920 App:2638 App:2661 WorkspaceHome:746 CanvasWelcomeOverlay:93 CanvasWelcomeOverlay:100",
  ],
  ["○", "待开始", "agent/DesignPlanBar:7"],
  ["●", "绘制中", "agent/DesignPlanBar:8"],
  ["!", "返工或复核", "agent/DesignPlanBar:9 agent/DesignPlanBar:11"],
  ["✓", "达标或完成", "agent/DesignPlanBar:10 ColorField:777 ColorField:793"],
  ["✕", "未达标", "ColorField:777 ColorField:793"],
  ["★", "推荐", "AgentPanel:1106 ModelConfigModal:221"],
  ["›", "展开", "design-system.css:219"],
  ...["A", "AA", "aa", "Aa"].map((s, i) => [
    s,
    ["原始大小写", "全大写", "全小写", "首字母大写"][i],
    "Inspector:" + [2726, 2721, 2723, 2725][i],
  ]),
  ...["X", "Y", "W", "H"].map((s, i) => [
    s,
    [
      "横坐标、水平焦点或阴影偏移",
      "纵坐标、垂直焦点或阴影偏移",
      "宽度",
      "高度",
    ][i],
    "property-icons:" +
      (50 + i) +
      (i < 2
        ? " ImageInspector:516 DesignSystemDialog:1316 Inspector:" + (3540 + i)
        : ""),
  ]),
]) {
  const fixed = "XYWH#T".includes(char) || /^[aA]+$/.test(char);
  add(
    "Text/" + char,
    label,
    "<span>" + char + "</span>",
    "字符",
    fixed ? "保留" : "统一图形",
    char === "×"
      ? "关闭或移除用明确的操作图形。图像裁切和等比缩放保留倍率符号。"
      : fixed
        ? "保留常用字母与数字的等高基线，禁止加品牌装饰。"
        : "用有一致光学尺寸的图形替代独立字符，按钮保留可访问名称。",
    where,
  );
}

add(
  "Text/@",
  "引用前缀",
  "<span>@</span>",
  "字符",
  "保留",
  "在引用标签中保留 @，区别于打开引用面板的 AtSign 按钮。",
  "AgentPanel:798 CanvasAgentBar:794 agent/ChatMessageItem:546",
);

// 交互图和 CSS 状态使用示意图，均可追到原控件。静态样稿不模拟动画或悬停。
const active = "#0d99ff";
const dot = (x, y, r, fill = "currentColor") =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  fill +
  '" stroke="none"/>';
const shape = (x, y, w, h, rx, fill) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="' +
  rx +
  '" fill="' +
  fill +
  '" stroke="none"/>';
const pins =
  '<rect x="1" y="1" width="46" height="46" rx="4" opacity=".4"/><rect x="16" y="16" width="16" height="16" rx="2" opacity=".55"/><path d="M4 24H14 M24 4V14" stroke="' +
  active +
  '" stroke-width="2.5"/><path d="M34 24H44 M20 24H28 M24 34V44 M24 20V28" opacity=".5" stroke-width="1.5"/>';
add(
  "Diagram/constraints",
  "水平与垂直约束",
  svg(48, pins),
  "交互 SVG 示意",
  "区分语义",
  "48 × 48 约束图含 6 个热区，此处展示左上固定。居中和按比例缩放共用中心线，建议用不同标志表达。",
  "Inspector:1920 Inspector:1956 Inspector:1968 Inspector:1980 Inspector:1992 Inspector:2004 Inspector:2016",
);
add(
  "Diagram/wireArrow",
  "原型连线方向",
  svg(
    20,
    '<g stroke="' +
      active +
      '"><path d="M1 5H13" stroke-width="2"/><path d="M1 15H13" opacity=".35" stroke-width="1.5"/></g><g fill="' +
      active +
      '" stroke="none"><path d="M11 1L19 5L11 9Z"/><path d="M11 11L19 15L11 19Z" opacity=".4"/></g>',
  ),
  "交互 SVG 示意",
  "保留",
  "两种连线箭头使用同一路径。选中图层为实色，其他连线箭头为 40% 不透明度。图中上下并排便于对照。",
  "PrototypeWires:289 PrototypeWires:298 PrototypeWires:309 PrototypeWires:321 PrototypeWires:332",
);
function illustration(id, label, box, body, note, refs) {
  add(
    "CSS/" + id,
    label,
    svg(box, body),
    "CSS 示意",
    "微调",
    "按源码重绘的静态示意。" + note,
    refs,
  );
}
const nine = (fn) =>
  Array.from({ length: 9 }, (_, i) =>
    fn(i % 3, Math.floor(i / 3), i === 4),
  ).join("");
illustration(
  "flow",
  "容器内对齐",
  66,
  nine((x, y, selected) =>
    selected
      ? shape(29, 30.5, 8, 5, 2, active)
      : dot(13 + x * 20, 16 + y * 17, 1.5),
  ),
  "九个对齐点。激活项由 3 px 点变成 8 × 5 px 矩形，表达对象靠边或居中。",
  "Inspector:2092 Inspector:2121 design-system.css:1244 design-system.css:1259 design-system.css:1264 ui3-theme.css:1545",
);
illustration(
  "scale",
  "缩放基准点",
  66,
  nine((x, y, selected) =>
    selected
      ? shape(24, 24, 18, 18, 3, "#0d99ff26") + dot(33, 33, 3, active)
      : dot(13 + x * 20, 13 + y * 20, 2),
  ),
  "九个锚点，直径 4 px。当前基准为 6 px 圆点与浅色底。和布局对齐共用间距，保留基准点的圆形。",
  "ScalePanel:287 ScalePanel:304 figma-panels.css:482 figma-panels.css:502 figma-panels.css:521",
);
for (const [key, zh, ink, refs] of [
  [
    "checked",
    "复选已选",
    '<path d="M3.6 7.3L6.4 10.1L11.4 5.1" stroke="#fff" stroke-width="1.7"/>',
    "ui3-theme.css:470 inspector-controls.css:167 Inspector:1810 Inspector:1832 Inspector:3595",
  ],
  [
    "mixed",
    "复选混合",
    shape(3.5, 6.15, 7, 1.7, 0.8, "#fff"),
    "ui3-theme.css:486 inspector-controls.css:171 Inspector:1813 Inspector:1835 Inspector:3598",
  ],
])
  illustration(
    key,
    zh,
    14,
    shape(0, 0, 14, 14, 4, active) + ink,
    "用勾和短横区分已选与混合。选框边缘、符号大小和中心位置应一致。",
    refs,
  );
illustration(
  "configured",
  "AI 已配置",
  16,
  dot(8, 8, 2.5, "#14ae5c"),
  "右栏 5 px 绿点表示配置和活动配置项存在，不能据此判断联网或请求成功。",
  "Inspector:1138 App:3571 App:3602 ui3-theme.css:2761",
);
illustration(
  "connection",
  "助手及外部连接状态",
  24,
  dot(4, 12, 3.5, "#14ae5c") +
    dot(12, 12, 3.5, active) +
    dot(20, 12, 3.5, "#f24822"),
  "按连接状态显示绿色、蓝色、红色或灰色圆点，配合文字标记。图中并列展示三个状态。",
  "AgentPanel:400 AgentPanel:572 AgentPanel:1083 CanvasAgentBar:754 WorkspaceHome:723 AgentInboxPopover:63 ExternalAgentSession:538 agent-ui.css:113 agent-ui.css:122 agent-ui.css:127 agent-ui.css:132 workspace-home.css:207 external-bridge.css:65 external-bridge.css:225",
);
illustration(
  "tabState",
  "文件未保存与忙碌",
  16,
  dot(4, 8, 2.5) + dot(12, 8, 2.5, "#874fff"),
  "未保存显示 5 px 实点，忙碌为紫色呼吸点。静态状态也应可辨。",
  "WorkspaceTabBar:296 WorkspaceTabBar:300 workspace-tabs.css:120 workspace-tabs.css:127",
);
illustration(
  "working",
  "画布绘制中",
  16,
  Array.from({ length: 6 }, (_, i) =>
    dot(3 + (i % 3) * 5, 5.5 + Math.floor(i / 3) * 5, 1.5),
  ).join(""),
  "三列两行的 6 个点依次闪动。保留任务名称，减少动效时也能读出当前阶段。",
  "CanvasWorkingHud:61 agent-harness.css:481 agent-harness.css:487",
);
illustration(
  "import",
  "打开与导入中",
  16,
  '<circle cx="8" cy="8" r="6" opacity=".25" stroke-width="2"/><path d="M3.76 3.76 A6 6 0 0 1 12.24 3.76" stroke="' +
    active +
    '" stroke-width="2"/>',
  "加载圆环的上边为强调色。建议和其他加载控件统一尺寸与动画速度。",
  "design-import.css:88 DesignImportDialog:348 DesignImportDialog:354 WorkspaceShell:302 WorkspaceShell:323 WorkspaceShell:827",
);
if (new Set(list.map((x) => x.name)).size !== list.length)
  throw Error("图标键重复");
for (const item of list) {
  if (!item.refs.length) throw Error("缺少来源 " + item.name);
  for (const { file, line } of item.refs) sourceLine(file, line);
}
write(dir + "catalog.json", JSON.stringify(list, null, 2) + "\n");
console.log(
  list.length,
  list.reduce((a, x) => ((a[x.source] = (a[x.source] || 0) + 1), a), {}),
);
