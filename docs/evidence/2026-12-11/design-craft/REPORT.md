# 同一设计需求的视觉对照

2026-12-11 · macOS arm64 · Codex CLI 0.171.0 · gpt-6.2-astra、low · Chromium 158。每组独立会话 1 次。使用虚构品牌和相同的[两屏需求](brief.txt)，只替换画面生成指引。两次均在空目录、只读模式运行，不使用绘图工具和外部素材。结果为真实模型生成的静态 HTML，此实验单独检查原稿精细度，不代表编辑器编译和 React 工程的保真验收。

| 画板 | [旧指引](baseline-instructions.txt) | [新指引](updated-instructions.txt) |
| --- | --- | --- |
| 发布页 | ![旧版发布页](A-1.png) | ![新版发布页](B-1.png) |
| 商品详情 | ![旧版商品详情](A-2.png) | ![新版商品详情](B-2.png) |

两版均在 390×844 原尺寸显示，两个首页的主按钮都链接到存在的详情页。四种茶名、数量、净含量与价格都出现在详情。新版在详情中逐款标出 2 袋，用四种不同的植物形状辅助识别；旧版统一写「每款 2 袋」，用包装色区分四种茶，风味文字更丰富。两版都选择茶盒、玻璃杯和山形插画，依然有类似的构图。新版首页比旧版少了深绿底部的强对比。没有组织独立设计师盲评，不能凭这一对样本断言普遍审美提升。

可以打开[A 原稿](A.html)、[B 原稿](B.html)。在项目根目录运行 `node docs/evidence/2026-12-11/design-craft/render.mjs` 重渲染。[浏览器记录](observations.json)包含画板尺寸、正文、首页入口目标。网页脚本禁用，外部请求被阻止。B 的行为指引使用实施时的版本，交付前把工具段落里的 8 KB 改为建议值，其视觉方法保持不变。

[适配来源](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design/SKILL.md)为 Anthropic 的 frontend-design。保留按真实内容选择构图、信息层级和评审的做法，补充 Forma 的多页内容、素材依据和局部返工要求。[许可和变更声明](../../../../public/licenses/anthropic-frontend-design-NOTICE.txt)随 Web 和桌面资源一起交付。
