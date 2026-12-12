import { assertAgentWrite, type AgentEditScope } from "./edit-scope";
import { z } from "zod";
import { parseDocument, type DesignDocument } from "../domain/document";
import { transactionSchema, transact } from "../domain/commands";
import { extractJsonPayload } from "./adapters";
export const generationSchema = z.object({
  prompt: z.string().trim().min(1).max(8000),
  document: z.unknown(),
  selection: z.string().nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;
export interface GenerationContext extends AgentEditScope {
  prompt: string;
  document: DesignDocument;
  selection: string | null;
}
export interface ModelProvider {
  generate(context: GenerationContext, signal: AbortSignal): Promise<unknown>;
}

export function validateProposal(
  context: GenerationContext,
  input: unknown,
): Transaction {
  return validateProposalSnapshot(context, input).transaction;
}

export function validateProposalSnapshot(
  context: GenerationContext,
  input: unknown,
) {
  const proposal = transactionSchema.parse(input);
  const before = parseDocument(context.document);
  const after = transact(before, proposal);
  assertAgentWrite(context, before, after);
  return { transaction: proposal, document: after };
}

export class CompatibleProvider implements ModelProvider {
  constructor(
    private config: { baseUrl: string; apiKey: string; model: string },
    private request: typeof fetch = fetch,
  ) {}
  async generate(context: GenerationContext, signal: AbortSignal) {
    const endpoint = new URL(
      this.config.baseUrl.replace(/\/$/, "") + "/chat/completions",
    );
    if (!["http:", "https:"].includes(endpoint.protocol))
      throw new Error("模型服务地址协议无效");
    const response = await this.request(endpoint, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: "system",
            content: [
              "You are a professional UI designer. Return only one JSON transaction satisfying the schema below. Never return code or markdown.",
              "Use the current document revision. Preserve existing edits. Modify only the selected subtree if selection is provided.",
              "Create editable native nodes with unique IDs. Use balanced spacing, hierarchy, clear Chinese copy, and existing color tokens. Respect supported node and style types.",
              "You may only express features the schema supports. Do not claim unsupported interactions or assets are implemented.",
              "Prefer insertComponent operations for components in componentCatalog. Use its exact library/component/variant IDs. Position is in document world coordinates. Definitions are already installed; do not emit putLibrary. Instances have protected structure: change text and appearance only inside them. Move/copy whole instances or use switchInstance. Never remove/reparent/reorder internal layers, modify their geometry, or strip instance/templateKey metadata. Use detachInstance only when the user explicitly requests detaching. Do not redraw library components as approximations.",
              JSON.stringify(z.toJSONSchema(transactionSchema)),
            ].join("\n"),
          },
          {
            role: "user",
            content: JSON.stringify({
              ...context,
              document: {
                ...context.document,
                pages: context.document.pages?.map(({ id, name }) => ({
                  id,
                  name,
                })),
                libraries: undefined,
                images: Object.fromEntries(
                  Object.entries(context.document.images ?? {}).map(
                    ([id, { name, width, height }]) => [
                      id,
                      { name, width, height },
                    ],
                  ),
                ),
              },
              componentCatalog: Object.values(
                context.document.libraries ?? {},
              ).map((library) => ({
                id: library.id,
                name: library.name,
                components: library.components.map((component) => ({
                  id: component.id,
                  name: component.name,
                  category: component.category,
                  variants: component.variants.map((variant) => ({
                    id: variant.id,
                    properties: variant.properties,
                    width: variant.nodes.find((n) => !n.parentId)?.style.width,
                    height: variant.nodes.find((n) => !n.parentId)?.style
                      .height,
                  })),
                })),
              })),
            }),
          },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!response.ok)
      throw new Error(
        `模型服务请求失败（HTTP ${response.status}），请检查配置或额度`,
      );
    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("模型未返回设计事务");
    if (content.length > 2_000_000) throw new Error("模型输出超过大小限制");
    return extractJsonPayload(content);
  }
}
