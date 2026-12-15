import { z } from "zod";
import { assetHash } from "../domain/asset-bytes";
import type { DesignDocument } from "../domain/document";
import { pageList } from "../domain/pages";
import {
  protectedFlowSchema,
  type ProtectedFlow,
} from "../domain/protected-flow";

type Hop = Pick<
  ProtectedFlow["steps"][number],
  "sourceId" | "nodeId" | "targetId"
>;
export interface FlowExport {
  flowId: string;
  revision: number;
  projectHash: string;
  flowHash: string;
  documentId: string;
  pageId: string;
  exportId: string;
  steps: Hop[];
}

const instructions = `# 验证保护流程

在解压后的工程根目录运行。使用本机已安装的 Playwright 和 Chromium。
如果本项目没有安装 Playwright，可将环境变量 FORMA_PLAYWRIGHT_ROOT 指向已安装它的项目根目录。使用本机 Chrome 时可设置 BROWSER_CHANNEL=chrome。

    npm install
    npm run build
    node forma.check.mjs

脚本比对导出时的文件、流程和当前构建产物。只在本机临时启动静态服务，按画板和图层 ID 在浏览器中逐步点击。不会请求模型。每次运行写入 forma.receipt.json，非零退出表示未通过。请将回执交给设计师在导出该工程的 Forma 文件中读取。

本次检查仅对应此 ZIP 的原始源码与流程。修改工程、更新设计或重新导出后，请重新生成带流程的全稿 ZIP 并验证。回执用于内容核对，不能认证执行人的身份。回写设计时按原有说明打包源码，排除 dist、node_modules 和本次回执。
`;

const utf8 = new TextEncoder();

/** Attach after the standard manifest. Inspection and writeback still see the original generated files. */
export async function attachFlowCheck(
  files: Record<string, Uint8Array>,
  doc: DesignDocument,
  flow: ProtectedFlow,
  checker: string,
): Promise<FlowExport> {
  flow = protectedFlowSchema.parse(flow);
  const pageId = doc.activePage ?? pageList(doc)[0].id;
  if (flow.documentId !== doc.id || flow.pageId !== pageId)
    throw new Error("该保护流程不属于当前文件或页面，请返回原页面重新导出");
  if (!flow.steps.length) throw new Error("保护流程没有可验证的步骤");
  const first = doc.nodes.find((node) => node.id === flow.steps[0].sourceId);
  const clamp = (value: number) =>
    Math.max(1, Math.min(8192, Math.round(value)));
  const viewport = {
    width: clamp(first?.style.width ?? 390),
    height: clamp(first?.style.height ?? 844),
  };
  files["forma.check.mjs"] = utf8.encode(checker);
  files["FORMA-CHECK.md"] = utf8.encode(instructions);
  const fingerprints: [string, string][] = [];
  for (const name of Object.keys(files).sort())
    fingerprints.push([name, await assetHash(files[name])]);
  const projectHash = await assetHash(
    utf8.encode(JSON.stringify(fingerprints)),
  );
  const identity = {
    exportId: crypto.randomUUID(),
    flowId: flow.id,
    documentId: doc.id,
    pageId,
    revision: doc.revision,
    projectHash,
  };
  const steps = flow.steps.map(({ sourceId, nodeId, targetId }) => ({
    sourceId,
    nodeId,
    targetId,
  }));
  const contents = {
    version: 1,
    ...identity,
    recordedRevision: flow.revision,
    name: flow.name,
    viewport,
    steps,
  };
  const flowHash = await assetHash(utf8.encode(JSON.stringify(contents)));
  files["forma.flow.json"] = utf8.encode(
    JSON.stringify({ ...contents, flowHash }, null, 2) + "\n",
  );
  return { ...identity, flowHash, steps };
}

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().min(1).max(128);
const receiptSchema = z.strictObject({
  version: z.literal(1),
  exportId: z.uuid(),
  documentId: id,
  pageId: id,
  flowId: id,
  revision: z.number().int().nonnegative(),
  projectHash: sha,
  flowHash: sha,
  artifactHash: sha.nullable(),
  engine: z.string().max(150),
  runAt: z.iso.datetime(),
  stage: z.enum(["source", "build", "browser", "click", "complete"]),
  passed: z.boolean(),
  completed: z.number().int().nonnegative(),
  trace: z
    .array(z.strictObject({ sourceId: id, nodeId: id, targetId: id }))
    .max(64),
  error: z.string().min(1).max(2000).optional(),
});

export function parseFlowReceipt(
  raw: string,
  expected: FlowExport,
): { passed: boolean; completed: number; error?: string } {
  const reject = (error: string, completed = 0) => ({
    passed: false,
    completed,
    error,
  });
  if (raw.length > 1024 * 1024) return reject("回执超过 1 MiB，请检查文件");
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return reject("无法读取回执，请选择 forma.receipt.json");
  }
  const parsed = receiptSchema.safeParse(data);
  if (!parsed.success) return reject("回执结构不完整，请重新运行工程检查");
  const receipt = parsed.data;
  for (const field of [
    "exportId",
    "documentId",
    "pageId",
    "revision",
    "flowId",
    "projectHash",
    "flowHash",
  ] as const)
    if (receipt[field] !== expected[field])
      return reject("回执不属于本次导出的工程及流程，请使用最新 ZIP 重新检查");
  if (
    !expected.steps.length ||
    receipt.completed !== receipt.trace.length ||
    receipt.completed > expected.steps.length
  )
    return reject("回执的步骤数与流程不符");
  for (const [index, step] of receipt.trace.entries()) {
    const expectedStep = expected.steps[index];
    if (
      step.sourceId !== expectedStep.sourceId ||
      step.nodeId !== expectedStep.nodeId ||
      step.targetId !== expectedStep.targetId
    )
      return reject("回执第 " + (index + 1) + " 步与保护流程不符");
  }
  if (!receipt.passed)
    return reject(receipt.error || "工程检查未完成", receipt.completed);
  if (
    receipt.stage !== "complete" ||
    receipt.error ||
    !receipt.artifactHash ||
    !receipt.engine.trim() ||
    receipt.completed !== expected.steps.length
  )
    return reject("回执缺少完整的构建或逐步点击结果");
  return { passed: true, completed: receipt.completed };
}
