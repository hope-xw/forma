# Forma 0.33.0 发行复验

- **最近更新日期** 2026-12-19
- **状态**：已实施并验收
- **关联源码** [标签源码](https://github.com/hope-xw/forma/tree/v0.33.0) · [发行工具](../../../../../scripts/release/pipeline.ts) · [附件发布](../../../../../scripts/release/deliver-github.py)

[公开下载](https://github.com/hope-xw/forma/releases/tag/v0.33.0) · [源码提交](https://github.com/hope-xw/forma/commit/9c18db6ccd733da042f5db0cef4b5fd8c3fb7ca0) · [选区对照与实操明细](../index.html)

## 从修复到标签

- macOS 27.3 arm64、Node 25.8.0、Chrome 159.0.8154.110。第一次发行预检在挂载画布时发现测试窗口没有 Element 全局对象。修为检查事件目标自身，29 条挂载测试和 6 条浏览器流程通过。重新走 208 屏的 5,944 个按钮及折叠项，浅色组件集载入超时的一屏单独重试，重建的 208 份记录逐份一致。见[流程及版本](regression.json)。
- 重新执行 release:assess 判定 minor。release:run 顺序完成格式、测试、构建、桌面服务和原生包验证。1,997 条 Node 测试中 1,995 条通过、2 条按条件跳过，分别是在线 Codex 和 Node 环境的 IndexedDB。没有失败。浏览器使用隔离的设计文件与模拟服务。
- [只读 DMG](../../desktop-0.33.0.json)确认应用版本 0.33.0、ZIP 与 DMG 内应用一致，分别打开明暗版本日志和 shared-paint.fig。Apple Silicon 构建采用本机临时签名，已通过 codesign 校验，未做 Apple 公证。
- [独立重建](rebuild.json)从 git archive 标签离线安装并重建，核对 63 个前端文件、4 个 Electron 文件、2 个服务和应用包元数据。重建版另跑 11 条浏览器流程，复测 34 组面板操作与配色，取回 104 张展开图。[逐图比较](compared.json)中 87 张字节一致，17 张每张有 1 至 31 个不同像素，单通道差值最大 11，宽高相同。原始工作区截图保留在上级目录。发行版工作台见[浅色](light-home.png)与[深色](dark-home.png)。

## 发布核对

直推曾断线，改用同仓库临时草稿和校验工作流。确认完整包哈希、前驱提交、目标提交和标签，核对每件安装包与更新索引。临时传输草稿及分支在验证后清理。运行发布工具，将 v0.33.0 设为 Latest。见[发布与旧包清理记录](publication.json)。

[公开下载记录](downloads.json)通过未登录的下载地址分段取回四个文件的全部字节，按顺序计算 SHA-256，与只读挂载验收清单逐一核对。本机 release 目录保留 0.33.0 的 DMG、ZIP 和两个 blockmap。
