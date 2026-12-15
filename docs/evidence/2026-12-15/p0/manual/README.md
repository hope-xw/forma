# RV-06 · 08.06-R04 跨页手改保护复验

2026-12-15 · 已实施并验收 · Forma 0.29.1 工作区修复后独立生产构建 · macOS arm64 · Chrome 159.0.8154.59 · 1460 × 960 · Node 25.8.0

**内置助手同一会话的四项对照均通过。** [修复前](../../product-review/manual/ui/README.md)跨页后仅选父画板即可覆盖手改子标题。修复后，从受控助手写入 A 页标题开始，双击标题改为「手动改字」。在 B 页完成一次改字，再回到 A 页只选画板，提案被拒绝。下载并解压[操作前](turnOnB-before.forma)和[操作后](turnOnB-after.forma)的副本，两个 `document.json` 逐字段一致，A 保留「手动改字」，B 保留「乙页改字」。

| 最后一次提交 | 提交前后修订 | 观察结果 |
| --- | --- | --- |
| 留在 A，只选父画板 | 3 → 3 | [拒绝](samePage-after.png) |
| 到 B 完成一轮，再回 A 只选父画板 | 9 → 9 | [提交前](turnOnB-before.png)与[提交后](turnOnB-after.png)标题一致，工具返回「已保留手动修改」 |
| 只切到 B，再回 A 只选父画板 | 14 → 14 | [拒绝](switchOnly-after.png) |
| 留在 A，直接选中标题 | 17 → 18 | [写入](directTarget-after.png)「新提案」，[⌘Z 撤销](directTarget-undo.png)后修订 19，保存后刷新仍为「手动改字」 |

[界面请求、工具回执和文件结果](ui.json) · [纯函数结果](manual.json) · [原始验收规则](../../../../specs/DELIVERY-RELIABILITY.md)

## 实现与边界

[手改检测](../../../../../src/application/agent-turn-history.ts)按文件 ID、生命周期、替换代次及页面匹配快照。[会话存储类型](../../../../../src/agent/harness/types.ts)兼容旧记录，记录会话到过的其他页各一份基线与已识别的保护字段，后续保存时移除已删除页。[内置助手](../../../../../src/editor/agent/useAgentSession.ts)继续向写入守卫传递受保护的节点和字段。基线留在本地，不发送会话中的历史快照。

使用临时模型配置、独立浏览器上下文和本机固定 `mutate_nodes` 回复。真实编辑器负责选区、提案、写入、保存、下载和撤销。结果覆盖上述同一会话场景。没有调用真实模型，没有验证不同会话间共享手改保护、独立本机 Codex 或大量页面时的存储成本。复验验证了拒绝覆盖，没有新增逐字段确认界面。

## 复跑

在仓库根目录安装好依赖后执行。[纯函数脚本](../../../../../scripts/check-forma-manual-review.ts)和[界面脚本](../../../../../scripts/check-forma-manual-ui.mjs)均在断言失败时返回非零。界面脚本自启 127.0.0.1 上的 5278 端口。使用临时目录保留既有记录。

```sh
out=$(mktemp -d)
echo "$out"
node_modules/.bin/vite build --outDir tmp/rv-01-06-build
node --import tsx scripts/check-forma-manual-review.ts > "$out/manual.json"
FORMA_BUILD_DIR=tmp/rv-01-06-build QA_OUT="$out" node scripts/check-forma-manual-ui.mjs
node --import tsx --test tests/agent-turn-history.test.ts
```

[单元测试](../../../../../tests/agent-turn-history.test.ts)还覆盖旧单页文件新增页面、特殊页面 ID、会话存取、反复切页、删页和文件替换后重新建立基线。
