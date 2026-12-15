# 工程设计与验证边界

最近更新 2026-12-15 ｜ 状态 已实施并验收（首轮内部清理） ｜ 关联源码 [架构检查](../../../scripts/check-architecture.mjs)、[依赖清单](../../../scripts/report-dependencies.mjs)、[边界测试](../../../tests/architecture-boundaries.test.ts) 与 [本轮文件清单](../../evidence/2026-12-15/code-health/code.json)

## 依赖方向

```text
编辑器文件操作 ─┐
应用会话 ──────┴→ 组件库自有键查询
    └→ 记录标识计算 → stableHash
浏览器导入、草稿、Agent、服务 → 图片头检查 → 资源预算
Agent 草稿与区块 → 调用方持有的模板 → 同一套 HTML、CSS 清洗
会话、组件库、记忆、文档分片 → IndexedDB 请求与事务完成通知
编译器 → 共享渲染逻辑 ← 设计预览、独立 React 工程
桌面壳 → 预加载桥与内置服务 ← 服务构建脚本
```

## 接口与约束

| 优先级 | 问题与处理 | 保持的行为与验证 |
| --- | --- | --- |
| P1 · 宿主状态 | `forma-tools.ts` 和 `harness/canvas-tools.ts` 曾各自替换全局 document。改为把调用内的惰性模板传给 `sanitizeDesignTemplate(template, html, css)`。去掉 `elementImageUsage` 重复查询的素材标志。 | 浏览器入口仍为 `sanitizeDesignHtml(html, css = "")`。模板只需可读写 innerHTML 与 content.querySelectorAll("*")。保留两端既有 CSS、资源、图标、组件诊断差异，不改变清洗或联网规则。锁定宿主属性复验两入口。 |
| P1 · 会话依赖 | `application/agent-session.ts` 从 `agent/episode-identity.ts` 取标识，仅以类型引用 `DesignEpisode`。原 `project-memory.ts` 再导出 4 个函数。跨应用和编辑器的组件查找共用 `domain/library-lookup.ts`。 | v2、legacy、unbound、长标识摘要及字段顺序不变。保留 `findInstalledLibrary` 和 `ownLibrary` 两个入口，空 ID 和继承键返回 undefined。原缩略图生成仍沿用画布测宽。 |
| P1 · 存储 | `indexed-db.ts` 统一 `query<T>(IDBRequest<T>)` 及 `transactionDone(tx, abortMessage?)`。`storage-parts.ts` 保留原导出。 | 请求成功不等于事务提交。优先传递原生错误，再用原默认文案或两种项目记忆文案。不改数据库版本、锁、迁移、补偿与删除。 |
| P1 · 资源 | `domain/image-bytes.ts` 提供纯字节检查。服务与 Agent 不再为读取图片尺寸引用浏览器导入器。旧 `design-import/image.ts` 再导出 `inspectImageBytes`。图片与两类 Worker 共用 `assetHash`。 | PNG、JPEG、GIF、WebP，单边 32,768 px、总像素 64,000,000、单文件 32 MiB 限制沿用原顺序。普通图片上传保留原先 8 MiB 限制。摘要只覆盖视图范围，算法及 img- 前缀不变。 |
| P2 · 数值与类型 | `domain/color.ts` 统一四处通道线性化、三处亮度和两处对比度。删除 `document.ts` 对另一模块的隐式重载。 | 旧阈值 0.03928 和 0.04045 都位于 10/255 与 11/255 之间。只对 8 位通道验证等价。设计检查保留两位显示，QA 使用原始精度。`styleForSlot` 在定义处声明 `ReusableStyle & { properties: Partial<NodeStyle> }`，不放宽 Zod。 |
| P2 · 工程 | `native-document.ts` 原已静态再导出 `decodeFormaPackage`，读取 ZIP 时又做一次动态导入。改为直接复用本地绑定。 | 保留文件大小校验、异步读取、历史 JSON 和 ZIP 入口。对应 Vite 混合导入警告消失。 |

## 静态检查

`npm run lint:arch` 继续使用 `checkArchitecture(rootDir, { checkCss? })` 和 `{ok, violations, asAnyCount, importantCount}`。八种后缀统一识别 import、export、import type、import()、require 和导入等号。按引用文件解析相对路径及 Vite 根路径。只读报告的图按字面量引用计数，静态、显式纯类型、动态、原文四类分别记录。

- 保留 domain、application 禁止 React 的规则。核心层禁止反向导入适配器。浏览器层禁止 Node 内置模块。Agent 中确有服务端入口，允许其引用 Node 模块。编辑器的三个服务端纯类型引用仍合法。
- server 不得直接依赖编辑器、浏览器基础设施和桌面壳。Electron 通过构建产物接入服务。应用代码不依赖工程脚本。脚本本身由清单统计，不套用产品类型预算。
- 三个入口额外按 esbuild 实际模块图验证传递依赖。会话计算排除编辑器、基础设施与编译器，会话存储排除领域、编辑器与编译器，Agent 服务排除浏览器基础设施和编辑器。单测使用外置包，体积对比采用下方单独口径。
- `node scripts/report-dependencies.mjs` 在标准输出给出文件数、分层导入、静态强连通分量和未解析项。使用项目现有 TypeScript 解析本地模块。排除 CSS、JSON、外部包、非字面量计算路径。静态图基于源码语法，可能含被编译器消去的普通导入。单次 require 计为静态，不推断实际执行次序。未解析项须结合打包、IPC、Worker 与动态路由复核。

## 安全与回退

保持 Zod 入口、事务原子性、密钥边界、无脚本沙盒、离线默认及网络限制。浏览器回归使用独立目录、回环服务、受控模型和临时浏览器上下文。没有迁移或新依赖。回退应按整组恢复原实现和导入路径，禁止单删被再导出的实现文件或覆盖其他工作区变更。

## 复跑

在项目根目录执行。浏览器回归会写入 output/playwright，本轮用临时目录内的相同源码和脚本执行，避免改动既有证据。预览服务使用独立配置目录。使用本地 npm 缓存验证工程时可设置 `npm_config_offline=true`。

```sh
npm run lint:arch
node scripts/report-dependencies.mjs
node --import tsx --test tests/{architecture-boundaries,color-math,indexed-db,agent-session-application,agent-harness-bridge,design-archive}.test.ts
node --import tsx --test --test-name-pattern='^async HTML proposal sanitizes|^HTML bridge sanitizes|^server HTML drafts' --import='data:text/javascript,Object.defineProperty(globalThis,%22document%22,%7Bvalue:undefined,configurable:false%7D)' tests/agent-tools.test.ts tests/agent-harness-bridge.test.ts
npm test
npm run format:check
npm run build
npm run release:assess
```

在独立终端启动生产预览，随后从另一个终端执行浏览器和工程用例。

```sh
qa_home=$(mktemp -d)
HOME="$qa_home" FORMA_AGENT_CONFIG_DIR="$qa_home/agent" FORMA_LIBRARY_DIRECTORY="$qa_home/libraries" AGENT_PORT=39773 node_modules/.bin/vite preview --host 127.0.0.1 --port 39772 --strictPort
```

```sh
FORMA_URL=http://127.0.0.1:39772/ npm run test:browser -- workspace-home storage files images color-profile library-tokens assets-libraries optional-gateway agent-scope agent-harness agent-canvas-chat
npm run test:exports -- image color-profile color-profile-srgb assets-libraries agent-harness agent-canvas-chat
```

色彩抽样按同一顺序生成 256 行，每行 7 项。将各行的 JSON 数组连续写入 SHA-256，不加换行。前后摘要见[代码对照](../../evidence/2026-12-15/code-health/code.json)。

```sh
node --import tsx --input-type=module <<'JS'
import {createHash} from "node:crypto"
import {rgbToHex} from "./src/domain/color.ts"
import {contrastRatio} from "./src/domain/design-lint.ts"
import {convertColor} from "./src/domain/color-profile.ts"
import {adjustHexColor} from "./src/application/style-sliders.ts"
const hash = createHash("sha256")
for (let i=0; i<256; i++) {
  const h = rgbToHex(i,255-i,(i*19+5)%256)
  hash.update(JSON.stringify([
    contrastRatio(h,"#000"), contrastRatio(h,"#fff"),
    convertColor(h+"42","srgb","display-p3"), convertColor(h+"67","display-p3","srgb"),
    adjustHexColor(h,1.8,180), adjustHexColor(h,0.2,-100), adjustHexColor(h,0.8,10)
  ]))
}
console.log(hash.digest("hex"))
JS
```

入口探针按相同 Node 与 esbuild 版本分别在待比较的源码目录运行，输出为输入模块数及压缩 JavaScript 字节数，不含 gzip。服务端外置 npm 包，两个浏览器入口打入各自依赖。

```sh
node --input-type=module <<'JS'
import {build} from "esbuild"
for (const entry of ["src/application/agent-session.ts","src/infrastructure/agent-session-store.ts","server/agent-service.ts"]) {
  const server = entry.startsWith("server/")
  const r = await build({entryPoints:[entry], platform:server?"node":"browser", packages:server?"external":"bundle", format:"esm", bundle:true, minify:true, write:false, metafile:true})
  const inputs = Object.keys(r.metafile.inputs)
  console.log(entry, inputs.length, inputs.filter(f => /^(src|server)\//.test(f)).length, r.outputFiles[0].contents.byteLength)
}
JS
```

## 集成时发现的 macOS 收尾问题

`server/managed-harness.ts` 在 SIGTERM 成功后查询进程组是否仍存在。实测 macOS 偶发 EPERM，原实现将已完成的队列操作报告为失败。仅在 macOS 的原 400 ms 轮询期内，第一次只读查询拒绝后沿用原 20 ms 间隔复查。第二次拒绝或其他错误直接抛出。SIGTERM、SIGKILL 的发送错误不重试，令牌注销、进程组范围、Windows 分支和目录清理契约保留。测试使用本机合成命令，真正启动和回收进程，只对组状态查询模拟临时或持续拒绝。

```sh
node --import tsx --test tests/{managed-harness,managed-cli-stream,managed-delivery}.test.ts
npm run release:assess -- --significance bugfix --files server/managed-harness.ts,tests/managed-harness.test.ts
```
