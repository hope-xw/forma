# Safari 上的移动玻璃

- **最近更新日期** 2026-12-20
- **状态**：已实施并验收（Web 实测范围）
- **关联源码** `src/runtime/LiquidGlass.tsx`、`src/runtime/glass-artwork.ts`、`src/compiler/liquid-glass*.ts`、`src/design-system/mobile*.ts`

设计师反馈 Safari 上的玻璃边缘比中心更亮，与 iOS 原生效果差异明显。WebKit 复现时还发现，调节折射没有改变背景图案。上一版专门使用 Chromium 的 SVG 背景滤镜，其他内核没有实现沿法线的背景位移。在中心追加一层底色会在均匀背景上产生亮度断层。

## 期望体验

- 以锁屏实时活动、通知、发现页标签栏、iPad 工具盘与程序坞为主要入口。由明暗及纯色背景检验通透性。镜面高光应有方向、范围有限，背景弯折不能影响前景字形。
- 在 WebKit 的画布、预览、可交互 HTML 和导出 React 工程实测。拖动壁纸或条纹时，材质必须响应背景变化。滑动调节折射，开、关和重开后读数一致。移动端手势和辅助功能设置应得到尊重。
- 比较旧版和本次实现的同一场景，记录实测设备、内核和限制。目标是尽量贴近 iOS 原生视觉，Web 设计稿和 WebKitGTK 测试均不等同于 iPhone 或 iPad 真机。
