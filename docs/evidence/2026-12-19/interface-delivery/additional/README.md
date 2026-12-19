# 补充图标入口与平滑切换回归

最近更新 2026-12-19 · 已实施并验收 · 关联源码 `src/domain/vector-path.ts`、`src/editor/VectorEditor.tsx`、`src/editor/InlineText.tsx`、`src/editor/ImageStudioSection.tsx`

使用 macOS 27.3、Chrome 159.0.8154.110 无头模式，深色 1440 × 900，按设备像素比 1 截取整窗。先使用本地 5346 静态候选复现，再用 5340 开发构建复验。三组独立上下文均从[临时样本](../../interface-review/special/special.forma.json)取出单一待测图层和画板，进入图层树后按 Shift+2 聚焦。四枚图标均被真实点击，检查的入口与结果见 [cases.json](cases.json)。

| 入口 | 操作与实测 |
| --- | --- |
| 平滑 / 尖角 · SmoothAnchor | 原先同点三次切换后，两个控制柄均为 0，[仍是尖角](before-repeat.png)。修复后重复点击首条路径第二个锚点的工具。[第一次](SmoothAnchor.png)出现曲线和双手柄，[第二次](sharp.png)恢复尖角，[第三次](repeat.png)再现曲线，两侧手柄各约 15.72 个路径单位。单次撤销恢复尖角和零个可拖动手柄，重做恢复相同路径和手柄长度。 |
| 闭合 / 断开 · LinkEndpoints | 当前锚点仍选中，点击[断开路径](LinkEndpoints.png)，SVG 路径末尾的 Z 消失，再次点击恢复闭合。 |
| 清除局部格式 · RemoveFormatting | 双击[含两段样式的文字](rich-before.png)，全选、清除、提交。价格的局部颜色和粗体移除，[完整文案保留](RemoveFormatting.png)。撤销后断言两段内容、字重与颜色均恢复原值。 |
| 换背景 · Replace | 仅在隔离浏览器上下文设置本地已配置提示位。实际点击[换背景](Replace.png)后，空白输入触发提示，焦点回到描述框。仅检查本地校验。点击时无网络请求，未配置密钥或调用模型。 |

[修复前记录](before-cases.json)保留了原故障。SVG 三次曲线只有一端有手柄时，另一端控制点会与锚点重合。编辑器现按控制点是否实际偏离锚点判断手柄，保留原有 SVG 路径序列化规则。三份矢量测试共 121 项通过，含 3 项新增回归。

在仓库根目录运行以下命令。浏览器脚本只允许本机目标端口上的静态 GET 请求，拦截所有 `/api/` 和外部请求。采集文件为 `output/ui-delivery/trace/additional-*.json`。

```sh
node_modules/.bin/tsx --test tests/vector-smooth-toggle.test.ts tests/vector-editor-phase2.test.ts tests/vector-advanced-phase2.test.ts
FORMA_URL=http://127.0.0.1:5340 FORMA_ICON_AUDIT="$PWD/output/ui-delivery/trace" node docs/evidence/2026-12-19/interface-delivery/additional/run.mjs
```
