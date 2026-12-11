# 茶室原稿人工修改与独立重开验收

2026-12-11，macOS arm64，Chromium 158，1460 × 960。输入为本次真实托管 Codex CLI 生成完毕后，从聊天的「下载可编辑设计稿」按钮获得的 [teahouse.forma](teahouse.forma)。其 SHA-256 为 `81b5bcf2f7bbc1132a4d06ac5a7818b11ad396a9b16a233900decc19df59b3ba`。

1. 从编辑器的「文件菜单 → 打开设计文件…」导入原稿，双击图层列表中的根画板「茶单首页」，改为「茶单首页 · 人工复核」。
2. 通过「保存本地副本 (.forma)」保存[改名后的可编辑稿](teahouse-edited.forma)。逐层核对保存文件，127 层中只有该画板的名称改变。四张必需画板都保留原有 ID。
3. 在全新、没有旧本地工作区的浏览器上下文运行编辑器，再通过文件菜单打开改名副本。重新保存并核对，127 层的 ID、父子关系、样式、文字和交互都与上一步一致。
4. 在重开的文件选择首页进入预览，依次点「查看茶品 → 加入订单 → 确认下单 → 返回茶单」四个按钮，分别抵达详情、订单确认、成功页和已改名首页。页面没有触发异常。没有调用支付或真实业务接口。

[机器可读结果](result.json) · [重开后的界面截图](reopened.png)。复现实验可先启动本地编辑器，再运行下方命令；用 `FORMA_URL` 指向实际编辑器地址。

```sh
FORMA_DELIVERY_DOCUMENT=docs/evidence/2026-12-11/teahouse-reopen/teahouse.forma npm run test:browser -- delivery-reopen
```
