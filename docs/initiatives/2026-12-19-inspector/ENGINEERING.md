# 实施与验证

- **最近更新日期**　2026-12-19
- **状态**：已实施并验收（右栏专项，版本交付单列）
- **关联源码**　`src/editor/`、`scripts/check-*.browser.js`

画布或图层选区 → Inspector / PrototypeInspector → 既有事务 → 画布反馈。沿用 CSS 分层和主题变量，限制在右栏。复选框、数值输入、选择框分别核对尺寸、标签与键盘事件；按钮保留可访问名称和全局提示。保持稳定 ID、Token 和历史粒度，禁止为视觉对齐丢弃功能。

从节点类型声明和各 Inspector 分支构建用例，记录默认与窄栏、短窗口、明暗主题、设计和原型页，复核二级操作与禁用态。运行现有单测、格式、构建、浏览器回归及发布判定。

## 回归入口

- `npm run test:browser -- inspector-controls` 从工作台新建移动端设计，用实际按钮编辑 iPhone 16，验证无效算式、等比撤销、Alt / Shift、旋转与不透明度、颜色、后缀、原型备用动作删除保护和重开，最后在示例标题上验证文字取消与撤销。
- `FORMA_URL=http://127.0.0.1:5173/ BROWSER_ENGINE=chromium node scripts/check-inspector-matrix.mjs --screenshots` 通过文件输入导入由 schema 验证的 47 个节点。按图层 ID 选取，验证标题、页签、水平越界、文本区宽度、选择箭头及勾选框。环境变量 `OUTPUT_DIR` 可指定独立目录。另两引擎使用 `firefox` / `webkit`。
- 所有修改限编辑器与验证。原型仍由 interaction / interactions 表达，判断条件和执行顺序沿用预览与 React 共用的运行时。以旧稿和长标题、已绑定值、内部实例、深色 256 px 各状态检查兼容。
