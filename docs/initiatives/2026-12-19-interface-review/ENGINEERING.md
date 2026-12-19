# 采样与复验

- **最近更新日期** 2026-12-19
- **状态**：已实施并验收
- **关联源码** `src/editor/`、`src/domain/`、`src/runtime/`、`src/compiler/runtime.ts`、`scripts/check-inspector-matrix.mjs`

截图、交互、源码引用三类证据分别编号。原 0.31.0 截图用于复看，0.31.1 使用隔离浏览器从工作台及练习稿进入，对实际控件发出点击、输入、键盘或指针操作。识别重复控件，保留出现位置，触发失败、不可操作、外部依赖单列。原尺寸原稿和方案演示分开标记。

## 安全与降级

只用临时本地文件和测试文档，不接入真实网关，不上传文件，不交易或发布。无外部凭据时记录可到达的空状态和边界。设计样稿与实装分离，不修改用户文档。

## 复验

[离线评审页](../../evidence/2026-12-19/interface-review/index.html)使用相对路径，可从文件管理器直接打开。已有数据保存在 `data.js`，无需启动服务。源数据是本轮静态索引、JSON 记录与相邻的历史实拍。页面不发请求，不加载用户设计文件。重新采集产品操作才需要本机 0.31.1 的生产预览。在仓库根目录运行。

```sh
node node_modules/.bin/vite preview --host 127.0.0.1 --port 5327 --strictPort
```

另开终端按需复验。各组会更新证据文件，完整运行前请保留基线。布局组默认把诊断和截图写到 output，复查后再同步入档。不要将不同版本的观察直接混合。

```sh
D=docs/evidence/2026-12-19/interface-review
node "$D/walk.mjs"
node "$D/exercise.mjs" --fresh
node "$D/geometry/replay.mjs"
node "$D/special/run.mjs"
node "$D/gestures/run.mjs"
node "$D/paint/check.mjs"
node "$D/prototype/run.mjs"
node "$D/icons/extract.mjs"
node "$D/icons/catalog.mjs"
node "$D/icons/studies.mjs"
node "$D/context.mjs"
node "$D/build.mjs"
node "$D/verify.mjs" chromium webkit firefox
```

- `walk.json` 记录 52 组选区、折叠项、一次典型编辑及恢复、两页签出现的入口与禁用标记。`exercise.json` 的键为页签、类型和名称，记录实际样本、前后读数、弹窗及下载等事件。去掉 `--fresh` 会从已成功的条目继续。文字和动态颜色均会影响键，不用于计算产品功能总数。
- 5 组 `cases.json` 按分组、入口、操作、观察、状态及可选截图对应。生成器核验选区次序、操作关联、样稿对照与引用图片。通过、问题、禁用、部分、未测由具体操作决定。部分记录含针对基线的人工判读，新版本复验要对照图片与读数重新判断。
- 图标按[用途清单](../../evidence/2026-12-19/interface-review/icons/README.md)查看。现有图标保留原名称，样稿按操作意图命名。页面中 12、16、20、24 px 的切换用于查找易混和过细的轮廓。尺寸不代表四套光学修正版已交付。
- [样稿验证报告](../../evidence/2026-12-19/interface-review/verification.json)与[产品观察](../../evidence/2026-12-19/interface-review/README.md)分开。验证脚本中的计数是当前评审批次的预期值。

## 后续工程顺序建议

1. 先把误改样本作为失败用例。检查 `useEditor.ts`、`Canvas.tsx`、`VectorEditor.tsx` 和 `ImageCropOverlay.tsx` 的对象、焦点、指针与撤销归属。切层须清理旧编辑态。拖动预览只在松手提交，聚焦别处不得二次提交。
2. 折叠状态与文档值分开。数字输入区分草稿、设定值和受限后的实际值。原型新增时先组装合法动作再提交。变量被规则引用时先显示影响，覆盖撤销、重做、保存、重开与预览。
3. 控件分组调整前核对 `src/domain/` 已有字段，尤其是原生控件默认值、范围与步长。需要新增字段时再同步校验、旧文档迁移、预览与 React 导出。样稿没有定义新的数据契约。
4. 视觉方案确定后按角色映射图标。替换保留原 `aria-label`、`data-tip`、键盘行为和全局 TooltipHost。先在画板、组件、条件和多选里复核，再扩展工具栏、工作台和辅助入口。真实编辑器须在宽 256 与 292 px、明暗、短窗、长名称、多页和复杂文档逐组复验。现有规范仍有效。

## 实施分工

复用上一阶段隔离练习稿，保留历史证据只读。先落地选择对象、拖动单次提交、四边收起与变量删除保护。图标层将通用操作统一到共享渲染器，按角色绘制布局、变量、矢量和状态，保留品牌母版。控件及弹层在实际设计文件与短窗口实测。分组证据落到 docs/evidence/2026-12-19/interface-delivery/。

## 已实施的工程边界

- `src/editor/icons.tsx` 提供 React 组件。通用命令沿用 Lucide 路径，Forma 专用路径区分读数、属性与操作。共用图层映射在 `layer-icon.ts`。描边位置和路径端点、连接预览直接绘制当前线型，约束图有六个独立响应区。品牌资源和可插入画布的图形另行管理。
- `Inspector` 按选区维护四边展开态。指针、键盘和焦点退出走同一提交或放弃逻辑。受限后的几何结果与输入值分别保留。统一混合模式字典和中文多值提示。锚定浮层在空间足够时贴靠右栏外缘。
- `PrototypeComposer` 维护未提交动作。设计系统删除操作检查跨页引用，`prototype-machine` 只执行当前到期组。控件仍使用原文档字段。`runtimeControl` 比对源变体，仅在运行时派生初始值和选项覆盖标志。
- 浏览器验收从隔离的工作区与临时文档启动。图标来源、观察方法和复跑入口见[交付说明](../../evidence/2026-12-19/interface-delivery/README.md)。按控件类型去重和按功能专项验证两种口径有重叠，不能相加。
