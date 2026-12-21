# 从 TSX 文件查模块

最近更新日期 2026-12-21 · 状态 草案 · 关联源码 [src/](../../../src/) · [返回总索引](README.md)

逐个查找 src 下的 124 个 TSX 文件。仅收录模块正文中的精确源码链接。同一文件可以服务多个模块，公共组件、应用入口和兼容转出也列入，不能据文件数推断功能数。

验收方式　在项目根目录运行 `python3 scripts/check-ui-coverage.py` 校验三份反查表。更新分册与映射后加 `--write` 重建。验收状态以链接中的逐项记录为准。

## src（1 个）

| 源文件 | 关联模块 |
| --- | --- |
| [main.tsx](../../../src/main.tsx) | [01.07 工作台与快速开始](01-WORKSPACE.md#m-01-07) |

## src/editor（106 个）

| 源文件 | 关联模块 |
| --- | --- |
| [ActionMenu.tsx](../../../src/editor/ActionMenu.tsx) | [01.03 操作搜索](01-FILES-AND-COMMANDS.md#m-01-03) · [01.04 快捷键帮助](01-FILES-AND-COMMANDS.md#m-01-04) |
| [AgentInboxPopover.tsx](../../../src/editor/AgentInboxPopover.tsx) | [08.09 外部任务收件箱与回传](08-ASSISTANT.md#m-08-09) |
| [AgentPanel.tsx](../../../src/editor/AgentPanel.tsx) | [08.01](08-ASSISTANT.md#m-08-01) · [08.08](08-ASSISTANT.md#m-08-08) · [08.10](08-CREATION.md#m-08-10) · [08.17](08-CREATION.md#m-08-17) · [08.19](08-GENERATION.md#m-08-19) · [08.21](08-GENERATION.md#m-08-21) |
| [App.tsx](../../../src/editor/App.tsx) | [01.01](01-FILES-AND-COMMANDS.md#m-01-01) · [01.04](01-FILES-AND-COMMANDS.md#m-01-04) · [01.10](01-DOCUMENTS.md#m-01-10) · [03.01](03-TOOLS.md#m-03-01) · [03.07](03-TOOLS.md#m-03-07) · [03.19](03-NAVIGATION.md#m-03-19) · [04.01](04-LAYOUT.md#m-04-01) · [06.04](06-PROTOTYPE.md#m-06-04) · [07.02](07-DELIVERY.md#m-07-02) |
| [ArtboardLabel.tsx](../../../src/editor/ArtboardLabel.tsx) | [03.08 画布分区（Section）](03-NAVIGATION.md#m-03-08) · [03.13 画板与分区标题](03-NAVIGATION.md#m-03-13) |
| [AssetPreview.tsx](../../../src/editor/AssetPreview.tsx) | [02.03 资源浏览与组件详情](02-ASSETS.md#m-02-03) |
| [AssetsPanel.tsx](../../../src/editor/AssetsPanel.tsx) | [02.03](02-ASSETS.md#m-02-03) · [02.04](02-ASSETS.md#m-02-04) · [02.09](02-ASSETS.md#m-02-09) · [02.10](02-ASSETS.md#m-02-10) · [02.13](02-REUSE.md#m-02-13) · [05.05](05-EXCHANGE.md#m-05-05) |
| [AutoLayoutHandles.tsx](../../../src/editor/AutoLayoutHandles.tsx) | [03.17 圆角与布局间距手柄](03-SELECTION.md#m-03-17) · [04.04 自动布局与换行](04-LAYOUT.md#m-04-04) |
| [BoardLodTile.tsx](../../../src/editor/BoardLodTile.tsx) | [03.18 多画板缩略与继续编辑](03-NAVIGATION.md#m-03-18) |
| [Canvas.tsx](../../../src/editor/Canvas.tsx) | [03.01](03-TOOLS.md#m-03-01) · [03.02](03-TOOLS.md#m-03-02) · [03.03](03-TOOLS.md#m-03-03) · [03.07](03-TOOLS.md#m-03-07) · [03.08](03-NAVIGATION.md#m-03-08) · [03.09](03-NAVIGATION.md#m-03-09) · [03.10](03-NAVIGATION.md#m-03-10) · [03.11](03-NAVIGATION.md#m-03-11) · [03.13](03-NAVIGATION.md#m-03-13) · [03.14](03-SELECTION.md#m-03-14) · [03.16](03-SELECTION.md#m-03-16) · [03.18](03-NAVIGATION.md#m-03-18) · [04.02](04-LAYOUT.md#m-04-02) · [06.04](06-PROTOTYPE.md#m-06-04) |
| [CanvasAgentBar.tsx](../../../src/editor/CanvasAgentBar.tsx) | [08.01](08-ASSISTANT.md#m-08-01) · [08.02](08-ASSISTANT.md#m-08-02) · [08.04](08-ASSISTANT.md#m-08-04) |
| [CanvasMinimap.tsx](../../../src/editor/CanvasMinimap.tsx) | [03.12 画布小地图](03-NAVIGATION.md#m-03-12) |
| [CanvasNode.tsx](../../../src/editor/CanvasNode.tsx) | [03.05](03-TOOLS.md#m-03-05) · [04.16](04-CONTENT.md#m-04-16) · [04.20](04-DELIVERY.md#m-04-20) · [04.25](04-PAINT.md#m-04-25) |
| [CanvasOverlayHud.tsx](../../../src/editor/CanvasOverlayHud.tsx) | [03.16 吸附、测距与选框变换](03-SELECTION.md#m-03-16) · [03.18 多画板缩略与继续编辑](03-NAVIGATION.md#m-03-18) |
| [CanvasPinOverlay.tsx](../../../src/editor/CanvasPinOverlay.tsx) | [08.16 Touch Edit 图钉与局改范围](08-CREATION.md#m-08-16) |
| [CanvasRulers.tsx](../../../src/editor/CanvasRulers.tsx) | [03.02 标尺与辅助线](03-TOOLS.md#m-03-02) |
| [CanvasSectionPreviews.tsx](../../../src/editor/CanvasSectionPreviews.tsx) | [08.18 公开回复、画布预览与写入](08-GENERATION.md#m-08-18) |
| [CanvasWelcomeOverlay.tsx](../../../src/editor/CanvasWelcomeOverlay.tsx) | [01.07](01-WORKSPACE.md#m-01-07) · [02.15](02-LAYERS.md#m-02-15) · [03.19](03-NAVIGATION.md#m-03-19) · [08.04](08-ASSISTANT.md#m-08-04) |
| [CanvasWorkingHud.tsx](../../../src/editor/CanvasWorkingHud.tsx) | [08.18 公开回复、画布预览与写入](08-GENERATION.md#m-08-18) |
| [CodeAndUpdateModals.tsx](../../../src/editor/CodeAndUpdateModals.tsx) | [07.01 代码预览与源码下载](07-DELIVERY.md#m-07-01) · [07.03 已有业务工程更新与冲突](07-DELIVERY.md#m-07-03) |
| [CodeConnectModal.tsx](../../../src/editor/CodeConnectModal.tsx) | [07.07 Code Connect 代码同步与检视](07-DELIVERY.md#m-07-07) |
| [CodexSourcePicker.tsx](../../../src/editor/CodexSourcePicker.tsx) | [08.08 本机 Codex 提案与引擎切换](08-ASSISTANT.md#m-08-08) |
| [ColorField.tsx](../../../src/editor/ColorField.tsx) | [04.09 颜色选择器](04-PAINT.md#m-04-09) · [04.26 右栏弹层、滚动与焦点](04-COMPONENTS.md#m-04-26) |
| [ColorProfileDialog.tsx](../../../src/editor/ColorProfileDialog.tsx) | [01.06 文件颜色配置](01-FILES-AND-COMMANDS.md#m-01-06) |
| [CommentsOverlay.tsx](../../../src/editor/CommentsOverlay.tsx) | [06.04 画布评审评论（Comments）](06-PROTOTYPE.md#m-06-04) |
| [ComponentProperties.tsx](../../../src/editor/ComponentProperties.tsx) | [04.17](04-COMPONENTS.md#m-04-17) · [04.18](04-COMPONENTS.md#m-04-18) · [04.26](04-COMPONENTS.md#m-04-26) |
| [ContextMenu.tsx](../../../src/editor/ContextMenu.tsx) | [01.05 图层和画布右键菜单](01-FILES-AND-COMMANDS.md#m-01-05) · [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| [ControlInspector.tsx](../../../src/editor/ControlInspector.tsx) | [04.27 表单控件可访问名称](04-COMPONENTS.md#m-04-27) |
| [CornerCurvePicker.tsx](../../../src/editor/CornerCurvePicker.tsx) | [04.07 外观、透明度与独立圆角](04-PAINT.md#m-04-07) |
| [CornerRadiusHandles.tsx](../../../src/editor/CornerRadiusHandles.tsx) | [03.17 圆角与布局间距手柄](03-SELECTION.md#m-03-17) |
| [DesignDirectionCard.tsx](../../../src/editor/DesignDirectionCard.tsx) | [08.11 DESIGN.md 美术指导](08-CREATION.md#m-08-11) |
| [DesignImportDialog.tsx](../../../src/editor/DesignImportDialog.tsx) | [01.11 Sketch / Figma 导入预检与诊断](01-DOCUMENTS.md#m-01-11) |
| [DesignLintPanel.tsx](../../../src/editor/DesignLintPanel.tsx) | [04.22 设计规范校验（Check Designs）](04-DELIVERY.md#m-04-22) |
| [DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) | [05.01](05-SYSTEM.md#m-05-01) · [05.03](05-SYSTEM.md#m-05-03) · [05.04](05-SYSTEM.md#m-05-04) · [05.06](05-EXCHANGE.md#m-05-06) · [05.07](05-EXCHANGE.md#m-05-07) · [05.08](05-EXCHANGE.md#m-05-08) |
| [DevModePanel.tsx](../../../src/editor/DevModePanel.tsx) | [07.04 开发检查模式（Dev Mode）](07-DELIVERY.md#m-07-04) · [07.07 Code Connect 代码同步与检视](07-DELIVERY.md#m-07-07) |
| [EffectInspector.tsx](../../../src/editor/EffectInspector.tsx) | [04.12 效果列表](04-PAINT.md#m-04-12) |
| [ErrorBoundary.tsx](../../../src/editor/ErrorBoundary.tsx) | [01.17 异常面板与恢复备份](01-FEEDBACK.md#m-01-17) |
| [ExplorationBar.tsx](../../../src/editor/ExplorationBar.tsx) | [08.12 三方案并排探索](08-CREATION.md#m-08-12) |
| [ExportPanel.tsx](../../../src/editor/ExportPanel.tsx) | [03.10 导出切片（Slice）与批量导出](03-NAVIGATION.md#m-03-10) · [04.21 导出设置面板（Layer Export）](04-DELIVERY.md#m-04-21) |
| [ExternalAgentSession.tsx](../../../src/editor/ExternalAgentSession.tsx) | [08.02 外部会话与提案审阅](08-ASSISTANT.md#m-08-02) |
| [FileBrowser.tsx](../../../src/editor/FileBrowser.tsx) | [01.02 本机文件浏览器](01-FILES-AND-COMMANDS.md#m-01-02) · [01.08 项目空间与文件归属](01-WORKSPACE.md#m-01-08) |
| [FileTrash.tsx](../../../src/editor/FileTrash.tsx) | [01.02 本机文件浏览器](01-FILES-AND-COMMANDS.md#m-01-02) |
| [FlowComparisonDialog.tsx](../../../src/editor/FlowComparisonDialog.tsx) | [06.03 预览播放器与跨页浮层](06-PROTOTYPE.md#m-06-03) |
| [FontAssets.tsx](../../../src/editor/FontAssets.tsx) | [04.13 文字属性、高级字体与文件字体](04-CONTENT.md#m-04-13) |
| [FormaLogo.tsx](../../../src/editor/FormaLogo.tsx) | [01.01 文件菜单与自动保存](01-FILES-AND-COMMANDS.md#m-01-01) |
| [FramePresets.tsx](../../../src/editor/FramePresets.tsx) | [04.01 空选区与画板预设](04-LAYOUT.md#m-04-01) |
| [GradientEditor.tsx](../../../src/editor/GradientEditor.tsx) | [04.08 填充堆栈与渐变](04-PAINT.md#m-04-08) · [05.02 绑定与主题模式](05-SYSTEM.md#m-05-02) |
| [GridHandles.tsx](../../../src/editor/GridHandles.tsx) | [04.05 网格轨道与指定单元格](04-LAYOUT.md#m-04-05) |
| [GridTracks.tsx](../../../src/editor/GridTracks.tsx) | [04.05 网格轨道与指定单元格](04-LAYOUT.md#m-04-05) |
| [ImageCropOverlay.tsx](../../../src/editor/ImageCropOverlay.tsx) | [04.14 图像与裁切](04-CONTENT.md#m-04-14) |
| [ImageInspector.tsx](../../../src/editor/ImageInspector.tsx) | [04.14 图像与裁切](04-CONTENT.md#m-04-14) |
| [ImageProviderConfigTab.tsx](../../../src/editor/ImageProviderConfigTab.tsx) | [08.14 生图服务与 AI 图像工作室](08-CREATION.md#m-08-14) |
| [ImageStudioSection.tsx](../../../src/editor/ImageStudioSection.tsx) | [08.14 生图服务与 AI 图像工作室](08-CREATION.md#m-08-14) |
| [InlineText.tsx](../../../src/editor/InlineText.tsx) | [03.05 文字就地编辑与浮动格式栏](03-TOOLS.md#m-03-05) · [04.13 文字属性、高级字体与文件字体](04-CONTENT.md#m-04-13) |
| [Inspector.tsx](../../../src/editor/Inspector.tsx) | [03.06](03-TOOLS.md#m-03-06) · [04.01](04-LAYOUT.md#m-04-01) · [04.02](04-LAYOUT.md#m-04-02) · [04.03](04-LAYOUT.md#m-04-03) · [04.04](04-LAYOUT.md#m-04-04) · [04.05](04-LAYOUT.md#m-04-05) · [04.06](04-LAYOUT.md#m-04-06) · [04.07](04-PAINT.md#m-04-07) · [04.11](04-PAINT.md#m-04-11) · [04.12](04-PAINT.md#m-04-12) · [04.13](04-CONTENT.md#m-04-13) · [04.15](04-CONTENT.md#m-04-15) · [04.16](04-CONTENT.md#m-04-16) · [04.17](04-COMPONENTS.md#m-04-17) · [04.19](04-COMPONENTS.md#m-04-19) · [04.21](04-DELIVERY.md#m-04-21) · [04.23](04-LAYOUT.md#m-04-23) · [04.24](04-CONTENT.md#m-04-24) · [04.25](04-PAINT.md#m-04-25) · [04.26](04-COMPONENTS.md#m-04-26) · [04.27](04-COMPONENTS.md#m-04-27) · [05.02](05-SYSTEM.md#m-05-02) |
| [InspectorField.tsx](../../../src/editor/InspectorField.tsx) | [04.12 效果列表](04-PAINT.md#m-04-12) |
| [InstanceInspector.tsx](../../../src/editor/InstanceInspector.tsx) | [04.18 公开属性、实例覆盖与嵌套替换](04-COMPONENTS.md#m-04-18) |
| [IntegrationsModal.tsx](../../../src/editor/IntegrationsModal.tsx) | [08.02 外部会话与提案审阅](08-ASSISTANT.md#m-08-02) |
| [LayersPanel.tsx](../../../src/editor/LayersPanel.tsx) | [02.02 图层树与搜索](02-LAYERS.md#m-02-02) · [02.08 图层移动、匹配与编辑保护](02-LAYERS.md#m-02-08) |
| [LayoutBreakpoints.tsx](../../../src/editor/LayoutBreakpoints.tsx) | [04.06 容器断点](04-LAYOUT.md#m-04-06) |
| [LayoutGuidesInspector.tsx](../../../src/editor/LayoutGuidesInspector.tsx) | [04.20 布局参考网格（Layout Guides）](04-DELIVERY.md#m-04-20) |
| [LeaveDraftDialog.tsx](../../../src/editor/LeaveDraftDialog.tsx) | [01.09 多文件标签与最近打开](01-WORKSPACE.md#m-01-09) |
| [LibraryDiff.tsx](../../../src/editor/LibraryDiff.tsx) | [02.07 修订比较与冲突审阅](02-LIBRARIES.md#m-02-07) |
| [LibraryManagerModal.tsx](../../../src/editor/LibraryManagerModal.tsx) | [02.06](02-LIBRARIES.md#m-02-06) · [02.10](02-ASSETS.md#m-02-10) · [02.11](02-LIBRARIES.md#m-02-11) · [02.12](02-LIBRARIES.md#m-02-12) · [02.13](02-REUSE.md#m-02-13) · [07.07](07-DELIVERY.md#m-07-07) |
| [LibraryReview.tsx](../../../src/editor/LibraryReview.tsx) | [02.07 修订比较与冲突审阅](02-LIBRARIES.md#m-02-07) |
| [LibrarySubscriptions.tsx](../../../src/editor/LibrarySubscriptions.tsx) | [02.06 在线订阅与离线使用](02-LIBRARIES.md#m-02-06) |
| [MasterVariants.tsx](../../../src/editor/MasterVariants.tsx) | [04.17 主组件、变体与画布组件集](04-COMPONENTS.md#m-04-17) |
| [ModelConfigModal.tsx](../../../src/editor/ModelConfigModal.tsx) | [08.03 模型供应商与自动适配配置](08-ASSISTANT.md#m-08-03) · [08.17 联网参考与素材落地](08-CREATION.md#m-08-17) |
| [PagesPanel.tsx](../../../src/editor/PagesPanel.tsx) | [02.01 页面列表](02-LAYERS.md#m-02-01) · [02.15 内置样例和指定页定位](02-LAYERS.md#m-02-15) |
| [PaintStack.tsx](../../../src/editor/PaintStack.tsx) | [04.08 填充堆栈与渐变](04-PAINT.md#m-04-08) · [04.11 描边](04-PAINT.md#m-04-11) |
| [PanelDivider.tsx](../../../src/editor/PanelDivider.tsx) | [03.01 画布视口与侧栏](03-TOOLS.md#m-03-01) |
| [PluginDialog.tsx](../../../src/editor/PluginDialog.tsx) | [01.03 操作搜索](01-FILES-AND-COMMANDS.md#m-01-03) |
| [PreviewDialog.tsx](../../../src/editor/PreviewDialog.tsx) | [06.03 预览播放器与跨页浮层](06-PROTOTYPE.md#m-06-03) |
| [PreviewFlow.tsx](../../../src/editor/PreviewFlow.tsx) | [06.03 预览播放器与跨页浮层](06-PROTOTYPE.md#m-06-03) |
| [ProjectWritebackDialog.tsx](../../../src/editor/ProjectWritebackDialog.tsx) | [07.05 React 工程回写设计稿](07-DELIVERY.md#m-07-05) |
| [PromoteModuleModal.tsx](../../../src/editor/PromoteModuleModal.tsx) | [02.14 沉淀选区到组件库](02-REUSE.md#m-02-14) |
| [PrototypeComposer.tsx](../../../src/editor/PrototypeComposer.tsx) | [06.02 交互、条件与多动作](06-PROTOTYPE.md#m-06-02) |
| [PrototypeInspector.tsx](../../../src/editor/PrototypeInspector.tsx) | [06.01](06-PROTOTYPE.md#m-06-01) · [06.02](06-PROTOTYPE.md#m-06-02) · [06.05](06-PROTOTYPE.md#m-06-05) · [06.06](06-PROTOTYPE.md#m-06-06) |
| [PrototypeWires.tsx](../../../src/editor/PrototypeWires.tsx) | [06.01 原型起点与画布连线](06-PROTOTYPE.md#m-06-01) |
| [PublishLibrary.tsx](../../../src/editor/PublishLibrary.tsx) | [02.05 组件库发布](02-LIBRARIES.md#m-02-05) |
| [RecentFilesSubmenu.tsx](../../../src/editor/RecentFilesSubmenu.tsx) | [01.09 多文件标签与最近打开](01-WORKSPACE.md#m-01-09) |
| [ReleaseNotesDialog.tsx](../../../src/editor/ReleaseNotesDialog.tsx) | [01.14 版本日志](01-DOCUMENTS.md#m-01-14) |
| [ReplaceDesignDialog.tsx](../../../src/editor/ReplaceDesignDialog.tsx) | [01.10 设计源文件的保存、打开与替换](01-DOCUMENTS.md#m-01-10) |
| [ScalePanel.tsx](../../../src/editor/ScalePanel.tsx) | [03.09 比例缩放（Scale）与铅笔（Pencil）](03-NAVIGATION.md#m-03-09) |
| [SelectionColors.tsx](../../../src/editor/SelectionColors.tsx) | [04.10 选区纯色汇总](04-PAINT.md#m-04-10) |
| [ShapeTools.tsx](../../../src/editor/ShapeTools.tsx) | [03.03 绘制工具栏与形状菜单](03-TOOLS.md#m-03-03) · [03.09 比例缩放（Scale）与铅笔（Pencil）](03-NAVIGATION.md#m-03-09) |
| [SizeLimits.tsx](../../../src/editor/SizeLimits.tsx) | [04.03 尺寸、约束和上下限](04-LAYOUT.md#m-04-03) |
| [SketchReconstructModal.tsx](../../../src/editor/SketchReconstructModal.tsx) | [08.15 截图与草图重构](08-CREATION.md#m-08-15) |
| [SkillsModal.tsx](../../../src/editor/SkillsModal.tsx) | [08.05 设计技能与本轮点名](08-ASSISTANT.md#m-08-05) |
| [SmartHandles.tsx](../../../src/editor/SmartHandles.tsx) | [03.06 多选整理与间距把手](03-TOOLS.md#m-03-06) |
| [SourceName.tsx](../../../src/editor/SourceName.tsx) | [01.11 Sketch / Figma 导入预检与诊断](01-DOCUMENTS.md#m-01-11) |
| [StyleSlidersPopover.tsx](../../../src/editor/StyleSlidersPopover.tsx) | [08.13 动态视觉风格](08-CREATION.md#m-08-13) |
| [TemplatePreviewDialog.tsx](../../../src/editor/TemplatePreviewDialog.tsx) | [02.10 官方体系与页面模板](02-ASSETS.md#m-02-10) |
| [ToastHost.tsx](../../../src/editor/ToastHost.tsx) | [01.16 浮层、对话框与消息](01-FEEDBACK.md#m-01-16) · [04.26 右栏弹层、滚动与焦点](04-COMPONENTS.md#m-04-26) |
| [TokenBinding.tsx](../../../src/editor/TokenBinding.tsx) | [04.19](04-COMPONENTS.md#m-04-19) · [04.26](04-COMPONENTS.md#m-04-26) · [05.02](05-SYSTEM.md#m-05-02) · [05.03](05-SYSTEM.md#m-05-03) · [05.04](05-SYSTEM.md#m-05-04) |
| [TooltipHost.tsx](../../../src/editor/TooltipHost.tsx) | [01.15 主题与悬停提示](01-FEEDBACK.md#m-01-15) |
| [VectorEditor.tsx](../../../src/editor/VectorEditor.tsx) | [03.04 钢笔、锚点与分支](03-TOOLS.md#m-03-04) · [03.20 多锚点框选与弯曲工具](03-SELECTION.md#m-03-20) |
| [VectorInspector.tsx](../../../src/editor/VectorInspector.tsx) | [03.04](03-TOOLS.md#m-03-04) · [04.15](04-CONTENT.md#m-04-15) · [04.24](04-CONTENT.md#m-04-24) |
| [ViewOptionsMenu.tsx](../../../src/editor/ViewOptionsMenu.tsx) | [03.11 视图与观察偏好菜单](03-NAVIGATION.md#m-03-11) |
| [WorkspaceHome.tsx](../../../src/editor/WorkspaceHome.tsx) | [01.07 工作台与快速开始](01-WORKSPACE.md#m-01-07) · [01.15 主题与悬停提示](01-FEEDBACK.md#m-01-15) |
| [WorkspaceHomeShell.tsx](../../../src/editor/WorkspaceHomeShell.tsx) | [01.07 工作台与快速开始](01-WORKSPACE.md#m-01-07) |
| [WorkspaceShell.tsx](../../../src/editor/WorkspaceShell.tsx) | [01.09](01-WORKSPACE.md#m-01-09) · [01.17](01-FEEDBACK.md#m-01-17) · [02.15](02-LAYERS.md#m-02-15) |
| [WorkspaceTabBar.tsx](../../../src/editor/WorkspaceTabBar.tsx) | [01.09 多文件标签与最近打开](01-WORKSPACE.md#m-01-09) |
| [icons.tsx](../../../src/editor/icons.tsx) | [01.15 主题与悬停提示](01-FEEDBACK.md#m-01-15) |
| [layer-icon.tsx](../../../src/editor/layer-icon.tsx) | [02.02 图层树与搜索](02-LAYERS.md#m-02-02) |
| [property-icons.tsx](../../../src/editor/property-icons.tsx) | [04.15 矢量、布尔与分区填色](04-CONTENT.md#m-04-15) |

## src/editor/agent（12 个）

| 源文件 | 关联模块 |
| --- | --- |
| [AgentActivity.tsx](../../../src/editor/agent/AgentActivity.tsx) | [08.22 生成过程与质量反馈](08-GENERATION.md#m-08-22) |
| [AgentTimeline.tsx](../../../src/editor/agent/AgentTimeline.tsx) | [08.22 生成过程与质量反馈](08-GENERATION.md#m-08-22) |
| [AssistantReply.tsx](../../../src/editor/agent/AssistantReply.tsx) | [08.01 设计助手与多轮对话](08-ASSISTANT.md#m-08-01) |
| [ChatMessageItem.tsx](../../../src/editor/agent/ChatMessageItem.tsx) | [08.10](08-CREATION.md#m-08-10) · [08.21](08-GENERATION.md#m-08-21) · [08.22](08-GENERATION.md#m-08-22) |
| [ComposerSettingsPopover.tsx](../../../src/editor/agent/ComposerSettingsPopover.tsx)（历史兼容转出，现为 IntegrationsModal） | [08.02 外部会话与提案审阅](08-ASSISTANT.md#m-08-02) |
| [DeliveryFilesCard.tsx](../../../src/editor/agent/DeliveryFilesCard.tsx) | [08.23 交付物下载与版本快照](08-GENERATION.md#m-08-23) |
| [DesignPlanBar.tsx](../../../src/editor/agent/DesignPlanBar.tsx) | [08.19 多页计划与流程连通](08-GENERATION.md#m-08-19) |
| [EpisodeDrawer.tsx](../../../src/editor/agent/EpisodeDrawer.tsx) | [08.07 项目历史需求档案](08-ASSISTANT.md#m-08-07) |
| [LiveText.tsx](../../../src/editor/agent/LiveText.tsx) | [08.18 公开回复、画布预览与写入](08-GENERATION.md#m-08-18) |
| [PageTaskControls.tsx](../../../src/editor/agent/PageTaskControls.tsx) | [08.20 多 Agent 起稿、定位与停止](08-GENERATION.md#m-08-20) |
| [ParallelPagesButton.tsx](../../../src/editor/agent/ParallelPagesButton.tsx) | [08.20 多 Agent 起稿、定位与停止](08-GENERATION.md#m-08-20) |
| [SessionSwitcher.tsx](../../../src/editor/agent/SessionSwitcher.tsx) | [08.06 会话切换与手工改稿保护](08-ASSISTANT.md#m-08-06) |

## src/runtime（5 个）

| 源文件 | 关联模块 |
| --- | --- |
| [CornerSurface.tsx](../../../src/runtime/CornerSurface.tsx) | [04.07 外观、透明度与独立圆角](04-PAINT.md#m-04-07) |
| [FileRouter.tsx](../../../src/runtime/FileRouter.tsx) | [07.02 设计文件与 React 工程导出](07-DELIVERY.md#m-07-02) |
| [FormaRuntime.tsx](../../../src/runtime/FormaRuntime.tsx) | [04.27](04-COMPONENTS.md#m-04-27) · [06.05](06-PROTOTYPE.md#m-06-05) · [06.06](06-PROTOTYPE.md#m-06-06) |
| [LiquidGlass.tsx](../../../src/runtime/LiquidGlass.tsx) | [04.12 效果列表](04-PAINT.md#m-04-12) |
| [PrototypePlayer.tsx](../../../src/runtime/PrototypePlayer.tsx) | [06.03](06-PROTOTYPE.md#m-06-03) · [06.05](06-PROTOTYPE.md#m-06-05) · [06.06](06-PROTOTYPE.md#m-06-06) |
