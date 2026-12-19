# Forma 0.32.0 · 属性编辑与界面图标

最近更新 2026-12-19 · 已实施并验收 · 关联源码 [属性面板](../../../../src/editor/Inspector.tsx)、[原型动作](../../../../src/editor/PrototypeComposer.tsx)、[图标](../../../../src/editor/icons.tsx)、[控件](../../../../src/editor/ControlInspector.tsx)。

**下载后用浏览器打开 [交互验收页](index.html)**，无需服务器。选区页对照设计与原型，右上切换明暗和宽度。设计栏默认显示[104 张展开长图](expanded/report.json)，可点标题旁的文字切回原始视口。长图沿用同一宽度，扩大浏览器高度直到所有内容可见。点击图标可查源文件、行号、可见场景与点击记录。操作页可以按选区查共用控件，第一列标注实际操作的选区。迁移页保留 [0.31.1 评审](../interface-review/README.md) 的 253 个原始标识。

## 优先验证的设计稿保护

| 从设计师入口开始                                       | 复测结果与原始记录                                                                                                                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 编辑矢量路径，换选其他层，再按方向键                   | 旧锚点退出。裁切中撤销后方向键仍调焦点。[裁切与矢量的 68 条记录](gestures/README.md) · [平滑和尖角连续切换、断开和闭合、局部格式](additional/README.md)                                      |
| 展开四边、分别设置、收起再展开，尝试非法值，取消或撤销 | 每边数值保留。检查比例、网格限制、导出等 8 组操作，Chrome、Firefox、WebKit 各执行一次。[几何与布局](geometry/README.md) · [10 种数值前缀横拖、回读和撤销](scrub.json)                        |
| 跨页引用变量，创建后取消动作，组合多个延迟             | 阻止破坏跨页引用。取消未提交动作不会写稿。延迟动作各自在到期时执行。[原型与变量 32 条观察](prototype/README.md) · [设计系统和变量作用域](design-system/README.md)                            |
| 选中八类原生控件，编辑、撤销重做、预览，保存重开后导出 | 在导出工程中再检查初始值与交互，保留源图层。[控件实测及边界](controls/README.md)                                                                                                             |
| 从外观、填充、描边、效果打开二级面板                   | [外观及画笔 105 条](paint/cases.json)，104 条通过，系统取色器只验证启动和取消。[文字、图像、路径、布局、组件等 351 条](special/README.md)，333 条通过，17 条禁用符合预期，1 条云端生图未测。 |

## 实操范围

在 macOS 27.3 arm64 的隔离浏览器里使用练习文件。0.31.1 开发构建逐项修复，0.32.0 候选生产构建用 Chrome 159.0.8154.110 从图层树再走一遍。脚本使用 Playwright 实际点击、键盘输入、拖动、读回控件和文档，结合截图复查。使用本地合成稿，无需操作用户的工作文件。

- [52 个选区](walk.json)各有一项独立操作和本次可展开区域。设计与原型各检查浅色 292 px、深色 256 px，共 [208 个视图](matrix/report.json)。同一选区下的弹窗、滚动和交互另有专项，静态图仅代表截图时的状态。
- 两个页签共记录 5,039 个控件位置，其中 304 个当时不可操作。其余按页签、控件类型和可访问名称去重，[394 项](exercise.json)均在一个可用选区内操作。包括点击、改值、选择、展开与键盘操作。读数未变时还需看弹窗或事件。控件存在点击记录并不保证其业务流程每个分支均走完。专项与这组有重叠，不能相加。
- [工作台与编辑器 10 组 82 条](workspace/README.md) · [导航及状态](navigation/README.md) · [代码同步、评论、开发标注、设置](secondary/README.md) · [归档和引用](memory.json) · [对话、样式、宽高比、执行状态](commands.json)。状态条的 5 种任务状态使用真实组件和本地模拟数据。外部导航和插件测试在本地拦截。未向他人发送消息，未调用真实模型或云端生图，未验证实体手机。
- [常规浏览器、导出及补测清单](release/regression.json)列出运行对象和轮次。[发布、重建与公开下载](release/README.md)记录最终验收。安装包结果见[只读挂载验收](../desktop-0.32.0.json)。

## 图标统计方法

[源码清单](icons/registry.json)遍历 src 下 355 份 TS/TSX，82 份文件使用图标，613 条导入绑定、738 处可定位的引用。229 个共用图形含 62 个 Forma 专用图形和 167 个统一尺寸、笔重的通用轮廓。另查 [9 个根据线型绘制的示意](icons/inline.json)。品牌母版、画布内容、约束热点、CSS 状态与文字标识按用途保留，见 [253 项迁移对照](icons/migration.json)。

[可见与点击记录](icons/events.json)按图形名合并，来自[浏览器观察器](../../../../scripts/observe-ui-icons.mjs)。238 种图形均实际显示，215 种记录到所在控件的可信点击，10 种完成横拖及撤销，13 种用于展示。按图形统计不能推算 738 处源码引用都分别触发过。观察器仅在设置 FORMA_ICON_AUDIT 时启用。

## 复验方法

在仓库根目录启动 `npm run dev`，将下面地址改为实际端口。脚本使用独立上下文，会更新本目录同名证据。保留现有事件记录时，最后一步先取消环境变量。需要重新汇总时，先分别完成各专项和常规浏览器流程，再在设置了 AUDIT_DIRS 的环境中运行 build.mjs。

```sh
export FORMA_URL=http://127.0.0.1:5173/
d=docs/evidence/2026-12-19/interface-delivery
export FORMA_ICON_AUDIT="$PWD/output/interface-observed"
OUTPUT_DIR="$d/matrix" node scripts/check-inspector-matrix.mjs --screenshots
node "$d/walk.mjs"
node "$d/expanded.mjs"
JOBS=3 node "$d/exercise.mjs" --fresh
node "$d/scrub.mjs"
node "$d/icons/extract.mjs"
node "$d/icons/inline.mjs"
unset AUDIT_DIRS
node "$d/build.mjs"
```
