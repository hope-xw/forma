# 工程设计

- **最近更新日期**：2026-12-19
- **状态**：已实施并验收（Web 实测范围）
- **关联源码**：src/design-system/mobile*.ts、src/design-system/catalog.ts、src/editor/AssetsPanel.tsx

MobileDefinition → MobileBuilder → bindMobileVariant → parseLibrary。新页面通过 createMobileTemplate 生成原生文档事务，复用组件实例与文本覆盖，保持既有文档协议与组件 ID。设备标识只用于资源发现。检查各主题的模板尺寸、节点边界、实例引用、文档体积与输出，浏览器核对短窗口检索和画布渲染。

## 组件与页面契约

- mobile-detail.ts 统一文字行盒、矢量、圆形徽标和玻璃材质。插画按真实宽高生成坐标，分层保留山体、湖面与波光。所有增量 ID 以 ios- 或 ipad- 开头，变体键保持英文，编辑器显示中文名称。87 个文本字段通过 exposed 指向 templateKey，条件字段仅在对应变体存在时显示。
- 共用 Mobile Appearance 增加 secondaryLabel、onAccent、indigo、orange、teal、island 六个角色。旧组件不改定义，沿用 r2 的增量合并约定，避免旧文件只显示已安装的少量组件。页面仅安装用到的定义。变量冲突时，画板独用的颜色从合并后的同一集合中查找。
- 全部 20 套画板通过 MobilePage.assemble 共用 assembleKitTemplate，预先创建画板与嵌套容器。组件坐标相对所属容器计算，操作合并为一次事务。已验证且与当前文档所持库为同一对象的引用可复用，其余输入仍经 parseLibrary 及安装冲突判定。编辑、分离和撤销沿用既有保护。
- 资源卡片使用 IntersectionObserver，距离列表可见范围 120px 内才渲染原生图层，离开后卸载。页面预览区高 174px。平台信息由模板 device 提供，旧接口的 platform 保持 ios。
- 缩略图与放大预览共用临时渲染结果，最多缓存 12 份独立图层、变量与图片。预览对话框通过 ResizeObserver 适应窗口，焦点管理复用 useModalDialog。提交时从当前文档重新生成事务，避免粘贴临时文档的 UUID 或变量。
- 变量匹配优先使用组件库定义中的稳定标识。文档里重命名 CSS 变量后插入其他页面，保留用户现有名称和颜色值。对新导入时发生冲突的集合，仅在重映射后的集合中找画板专用变量。
- scripts/build-mobile-gallery.ts 和 scripts/mobile-gallery-sheets.ts 从当前库生成 7 个模板设计页、1 个颜色字体设计页和 9 个组件设计页。构建后按 .forma 文件解码验证全部实例与双主题覆盖。

## 独立样例

工作台与资源面板通过 onOpenExampleTab 打开 `?example=forma-mobile`。WorkspaceShell 首先读取 `forma.example.forma-mobile.v1` 的本地快照。仅在无本地副本且读取没有报错时，请求 `public/examples/Forma-Mobile.forma`，按二进制交给 readNativeDocument。另两套 JSON 样例继续走 parseDocument。打开已有样例、切回标签、最近打开与页面刷新复用该存储键。

在仓库根目录运行 `node --import tsx scripts/build-mobile-gallery.ts public/examples` 可从当前库重新生成样例。重新生成会分配新的图层 ID，提交前核对 `tests/mobile-design-system.test.ts` 中的快照一致性测试，并从工作台复测首次打开与本地修改重开。已编辑的本地副本不会被新打包的示例覆盖。

原生样例按模板 ID 和明暗外观索引生成的画板。只有 `scripts/mobile-gallery-flows.ts` 在独立样例内设置 8 个起点和 16 个操作。跳转、返回、底部浮层与关闭均使用已有原型协议。资源面板单独插入时没有跨文档依赖。

旧版音乐卡片用正弦函数生成声波，跨引擎序列化时存在末位舍入差异。同修订库优先精确比较，失败后只允许内部透明度的差值不超过 `Number.EPSILON`，且排除 0 和 1 端点。其余字段仍需完全匹配，合并时保留原定义。用旧版移动设计研究室累计插入 40 张画板，保存重开后只保留一份移动库。工作台每个标签复用初始载入请求，开发模式重复挂载不会重复解析大型原生文件。

## 安全与验证

无网络资产、脚本嵌入或第三方字体。文件通过 encodeFormaPackage 打包并用 decodeFormaPackage 重开。测试入口为 tests/mobile-design-system.test.ts、scripts/check-mobile-variants.mjs、scripts/check-mobile-pages.browser.js、scripts/check-mobile-sample.browser.js、scripts/verify-exports.mjs。
