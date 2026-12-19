# 位置、布局和导出复验

2026-12-19 · Forma 0.31.1 开发工作区 · macOS · 127.0.0.1:5342

Chrome、Firefox、WebKit 各执行 8 组，共 24 组通过。每一组重新打开隔离页面，导入同一份脚本内生成的练习稿。常规窗口为 1400 × 980，深色窄栏为 1180 × 548、属性栏 256 px。每组结束检查页面异常与属性栏横向溢出。按操作归组，数量不等于独立控件数。

[Chrome 原始记录](chromium/results.json) · [Firefox 原始记录](firefox/results.json) · [WebKit 原始记录](webkit/results.json) · [可复验脚本](replay.mjs)

| 入口                                                                                                    | 实际操作与结果                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [矩形位置](chromium/drag-blur.png)                                                                      | 先将 Y 由 20 改到 30，再将 X 前缀右拖 30 px。预览、松手、点击 Y 后，输入框均显示 35 / 30，画布定位也是 35 / 30。第一次撤销回到 20 / 30，第二次回到 20 / 20。拖动中按 Esc，仍选中这个矩形。 |
| [圆角](chromium/sides-圆角.png)、[边描边](chromium/sides-粗细.png)、[内边距](chromium/sides-内边距.png) | 折叠显示「多值」，再次展开保持四个独立值。输入统一值 8 后撤销，圆角仍为 1、2、3、4，描边为 3、4、5、6，内边距为 10、14、18、22。                                                           |
| [换行](chromium/flow-wrap.png)及[两端对齐](chromium/flow-space.png)                                     | 水平间距 −8，开启换行后两项实距、行距和列距均为 0。关闭换行恢复 −8。两端对齐设最小间距 24，实际为 312 px，提示读数与画布一致。                                                             |
| [尺寸与断点](chromium/limits-duplicate.png)                                                             | 宽度设 200、最大宽度设 140 时，宽度提示包含两个值，清空上限后回到 200。拒绝冲突的下限、0、10001，保留草稿，Esc 放弃。第二个断点重复填写 768 时原位提示并保留原规则，当前断点仍是 480。     |
| [网格子层](chromium/grid-span.png)及[轨道](chromium/grid-auto.png)                                      | 两列网格写入起始列 10、跨列数 20，提示实际为第 1 列起跨 2 列。采用当前值后一次撤销恢复 10、20。轨道改为适应内容后隐藏无效尺寸框。                                                          |
| [高级字体设置](chromium/fonts-warning.png)                                                              | 可变字体轴输入 abc、OpenType 特性输入重复标签、两栏各输入 513 个字符，回车或 Tab 后显示错误，Esc 放弃。点击两栏的「填入示例」后均能按 Esc 放弃。合法值可单步撤销。                         |
| [网格样式](chromium/styles-created.png)和蒙版                                                           | 联集内选两个子层，蒙版按钮禁用。退出选择后从样式管理创建「网格样式 1」。                                                                                                                   |
| [当前行预览](chromium/export-preview.png)及[批量半选](chromium/export-partial.png)                      | 第二行跟随 4x，手填 -mobile 后改 2x 仍固定。清空恢复自动命名。单层及批量两次实际下载 ZIP，内含 a@2x.png、a@2x-2.png。四个 PNG 文件头均为 160 × 80。仅选一条时全选框显示半选。              |

## 复跑

在项目根目录启动编辑器及运行以下脚本。结果默认写入 output/interface-delivery/geometry/，历史截图与复验基线不会被覆盖。

```sh
npm run dev -- --host 127.0.0.1 --port 5342 --strictPort
```

```sh
for ENGINE in chromium firefox webkit; do
  ENGINE="$ENGINE" node docs/evidence/2026-12-19/interface-delivery/geometry/replay.mjs
done
npx tsx --test tests/{inspector-geometry,inspector-integrity,inspector-subpanels-audit,figma-panels,canvas-handles}.test.ts
```

同一工作区中上述五组测试共 151 项通过。Chrome 还执行了 inspector-layout，核对窄栏与常规宽度、保存重开、混合选区和恢复绑定变量的内边距。

## 范围

- 空后缀按倍率推导，1x 沿用批量导出的无后缀命名。已存的非空后缀继续按明确指定的文本处理。压缩包保留安全目录，单文件下载只取最后一段。
- 验收覆盖所列练习稿和浏览器。没有测试物理移动设备、所有字体组合、每一种栅格断点组合或长按方向键历史合并。外部网络、模型服务未参与。
