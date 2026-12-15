# 已有文件的打开、替换与删除

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [文件列表](../../../src/editor/FileBrowser.tsx)、[打开与导入](../../../src/editor/App.tsx)、[保存](../../../src/editor/useDocument.ts)、[存储](../../../src/infrastructure/storage.ts) · [返回方案](PLAN.md)

## UI-01

01.02-R05 · [同图副本](../../evidence/2026-12-14/ui-audit/03-delete-ready.png) → [一次点击后](../../evidence/2026-12-14/ui-audit/04-deleted.png)。卡片并排给改名、复制、下载与删除留出固定宽度，长文件名难以辨认。删除路径直接清除文件记录、分块、资源和目录。项目删除已有确认，文件删除更容易误触。

**补救窗口**　[另一窗口删除后](../../evidence/2026-12-14/ui-audit/recovery/06-missing-record.png)存储备份已不可用，但仍打开的原窗口能下载设计文件，[重新打开副本](../../evidence/2026-12-14/ui-audit/recovery/07-rescued.png)后名称与节点数组一致。建议把此时的「请重新打开文件」改为「先另存当前画布」，直接提供下载。没有尚打开的副本时不能依赖这条路径。

**参照**　[Penpot 的文件与项目回收](https://help.penpot.app/user-guide/account-teams/projects-files/)和 [Figma 文件浏览器](https://help.figma.com/hc/en-us/articles/14381406380183-Guide-to-the-file-browser)都允许从已删除内容中找回文件。Forma 的本地数据受可用空间限制，不承诺云端留存。

**首版**　网格卡片第一行保留文件名，悬停与键盘聚焦显示完整名称及所属项目，下载常驻，删除移至「更多」。还没有回收能力时，明确写「永久删除『文件全名』？本机版本和资源也会删除」，默认聚焦取消。不可把界面文字提前改成「移入回收站」。

**后续**　工作台以「最近删除」保留文件键、原项目、快照和资源引用。取消删除与撤回必须恢复同一份内容，项目不存在则回到未归类草稿并提示。永久删除沿用生命周期校验，只在确认后清理。空间不足时提示管理空间，禁止静默清理或覆盖。

**验收**　同名与同图副本、当前与非当前稿、唯一文件各测一次。Esc / 取消后文件数和内容哈希保持。确认后旧窗口保存须报冲突。回收版另测刷新恢复后主组件、Token、字体、媒体和预览，恢复失败仍可导出或重试。现有 panel-parity 需保留复制、删除和返回路径，再增加保护断言。

## UI-03

01.10-R03 · [B 两板](../../evidence/2026-12-14/ui-audit/05-before-import.png) → [A 覆盖当前标签](../../evidence/2026-12-14/ui-audit/06-in-place.png) → [撤销后改走打开](../../evidence/2026-12-14/ui-audit/07-open.png)。`showFileChooser(false)` 对原生稿原位载入，`true` 另建文件。外部原稿另走兼容报告。两处动词不足以说明文件去向。

**补测恢复边界**　另建 [393 px 移动稿](../../evidence/2026-12-14/ui-audit/recovery/01-before.png)，原位[换入 1440 px 桌面稿](../../evidence/2026-12-14/ui-audit/recovery/02-replaced.png)。刷新后撤销失效，立即「恢复上次保存版本」[可以找回移动稿](../../evidence/2026-12-14/ui-audit/recovery/03-restored.png)。重新替换并改名保存后，备份里两个版本都变成桌面稿，[恢复也只得到旧名称的桌面稿](../../evidence/2026-12-14/ui-audit/recovery/04-after-next-save.png)。需要保留两稿时，当前请走文件菜单「打开设计文件…」。误替换后先停手，优先撤销。

**参照**　[Figma 导入文件](https://help.figma.com/hc/en-us/articles/360041003114-Import-files-to-the-file-browser)从文件浏览器指定位置，[Penpot 导入预检](https://help.penpot.app/user-guide/export-import/export-import-files/)允许先审阅再舍弃不需要的文件。

**建议流程**　工作台、文件菜单和左栏统一「打开设计文件…」，默认保留当前稿，独立打开。菜单另列「用文件替换当前稿…」。预检展示来源文件、目标全名、画板数与当前保存状态。提供「取消」「另开副本」「替换当前稿」，默认另开。受保护、只读、提案处理中或无法存入恢复点时禁用替换并说明原因。外部 .fig / .sketch 继续走预检新开。

**验收**　含两板的 B 打开 A 后两者都可编辑，B 的选区和修订不变。替换前切标签、解析失败、写入失败或取消均不能改 B。显式替换后撤销一次恢复 B 两板，重开仍可访问替换前恢复点。校验历史需求档案不串稿。旧 JSON 和 .forma 都需执行。

## UI-09

01.09-R03 · [菜单第 5](../../evidence/2026-12-14/ui-audit/21-menu-recent.png)与[首页第 1](../../evidence/2026-12-14/ui-audit/22-home-recent.png)。沿用 [Figma 的最近查看语义](https://help.figma.com/hc/en-us/articles/14381406380183-Guide-to-the-file-browser)。[首页](../../../src/editor/WorkspaceHome.tsx)与[菜单](../../../src/editor/RecentFilesSubmenu.tsx)共用打开顺序与去重，已打开标签激活时也记一次。首页保留 24 条，菜单取前 10，更新时间只用于「最近更新」与无打开记录时的回退。分别用 6、11、25 份文件，打开旧稿不改动，再重开、删除、切标签，核对两处相同前缀、无重复、已删不出现。
