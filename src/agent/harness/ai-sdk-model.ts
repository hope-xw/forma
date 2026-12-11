import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import {
  EventSourceParserStream,
  type EventSourceMessage,
} from "@ai-sdk/provider-utils";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type {
  LanguageModelV4Content,
  LanguageModelV4Middleware,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import {
  APICallError,
  generateText,
  jsonSchema,
  Output,
  streamText,
  tool,
  wrapLanguageModel,
  type AssistantContent,
  type ModelMessage,
  type ProviderMetadata,
  type ToolSet,
} from "ai";
import {
  AdapterHttpError,
  AdapterIdleTimeoutError,
  type AdapterConfig,
  type AdapterMessage,
  type AdapterRequest,
  type AdapterResponse,
  type AdapterToolCall,
  type UnifiedModelAdapter,
} from "../adapters";
import { inferModelCapabilities } from "../capabilities";
import { normalizeBaseUrl } from "../provider-registry";
import type { CriticModelConfig } from "./types";

type SdkModelConfig = Omit<CriticModelConfig, "protocol"> & {
  capabilities?: AdapterConfig["capabilities"];
  protocol:
    | CriticModelConfig["protocol"]
    | "anthropic"
    | "gemini"
    | "openai"
    | "openai-compatible";
};
type RecoveredCall = { toolCallId: string; toolName: string; input: string };

function jsonOrText(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

// Only a split tag is held back from visible prose. HTML inside parameters is data.
class DsmlDecoder {
  private tail = "";
  private wrapped = false;
  private call?: { id: string; name: string; args: Map<string, unknown> };
  private parameter?: { name: string; literal: boolean; value: string };
  readonly calls: RecoveredCall[] = [];

  feed(
    chunk: string,
    final = false,
    emit?: (part: LanguageModelV4StreamPart) => void,
  ) {
    // Forward only argument bytes for preview. The de-duplicated tool-call below
    // remains the sole executable result, even on mixed native/DSML gateways.
    const addInput = (delta: string) => {
      if (delta && this.call?.name === "append_html_section")
        emit?.({ type: "tool-input-delta", id: this.call.id, delta });
    };
    const source = this.tail + chunk;
    const marker =
      /<(\/?)[|｜]+DSML[|｜]+\s*((?:function_)?calls|invoke|parameter)\b([^>]*)>/gi;
    let text = "",
      offset = 0;
    const append = (data: string) => {
      if (this.parameter) {
        this.parameter.value += data;
        if (this.parameter.literal) addInput(JSON.stringify(data).slice(1, -1));
      } else if (!this.call && !this.wrapped) text += data;
    };
    for (const tag of source.matchAll(marker)) {
      append(source.slice(offset, tag.index));
      offset = tag.index + tag[0].length;
      const [, closing, type, attrs] = tag;
      const name = /\bname\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      switch (type.toLowerCase()) {
        case "function_calls":
        case "calls":
          this.wrapped = !closing;
          break;
        case "invoke":
          if (closing && this.call && !this.parameter) {
            addInput("}");
            if (this.call.name === "append_html_section")
              emit?.({ type: "tool-input-end", id: this.call.id });
            this.calls.push({
              toolCallId: this.call.id,
              toolName: this.call.name,
              input: JSON.stringify(Object.fromEntries(this.call.args)),
            });
          }
          this.call =
            !closing && name
              ? { id: crypto.randomUUID(), name, args: new Map() }
              : undefined;
          if (this.call?.name === "append_html_section") {
            emit?.({
              type: "tool-input-start",
              id: this.call.id,
              toolName: this.call.name,
            });
            addInput("{");
          }
          this.parameter = undefined;
          break;
        case "parameter":
          if (closing && this.parameter) {
            const { name, literal, value } = this.parameter;
            const decoded = literal ? value : jsonOrText(value);
            this.call?.args.set(name, decoded);
            addInput(literal ? '"' : JSON.stringify(decoded));
          }
          this.parameter =
            !closing && name && this.call
              ? {
                  name,
                  literal: !/\bstring\s*=\s*["']false["']/i.test(attrs),
                  value: "",
                }
              : undefined;
          if (this.parameter && this.call) {
            addInput(
              (this.call.args.size ? "," : "") +
                JSON.stringify(this.parameter.name) +
                ":" +
                (this.parameter.literal ? '"' : ""),
            );
          }
          break;
      }
    }
    const rest = source.slice(offset);
    this.tail =
      /<\/?(?:[|｜]+(?:D(?:S(?:M(?:L(?:[|｜]+[^<>]*)?)?)?)?)?)?$/i.exec(
        rest,
      )?.[0] ?? "";
    append(rest.slice(0, rest.length - this.tail.length));
    if (final) {
      if (!/[|｜]/.test(this.tail)) append(this.tail);
      this.tail = "";
    }
    return text;
  }
}

export function parseDsmlToolCalls(text: string) {
  const decoder = new DsmlDecoder();
  return { cleanText: decoder.feed(text, true), toolCalls: decoder.calls };
}

// A gateway can include both native calls and their DSML rendering.
function takeUnmatchedCalls(calls: RecoveredCall[], native: RecoveredCall[]) {
  return calls.filter((call) => {
    const index = native.findIndex(
      (n) =>
        n.toolName === call.toolName &&
        isDeepStrictEqual(jsonOrText(n.input), jsonOrText(call.input)),
    );
    if (index < 0) return true;
    native.splice(index, 1);
    return false;
  });
}

export function createDsmlRecoveryMiddleware(): LanguageModelV4Middleware {
  return {
    specificationVersion: "v4",
    async wrapGenerate({ doGenerate }) {
      const response = await doGenerate();
      const native = response.content.filter(
        (part) => part.type === "tool-call",
      );
      const decoder = new DsmlDecoder();
      const content: LanguageModelV4Content[] = [];
      for (const part of response.content) {
        if (part.type !== "text") {
          content.push(part);
          continue;
        }
        const text = decoder.feed(part.text);
        if (text) content.push({ ...part, text });
      }
      const tail = decoder.feed("", true);
      if (tail) content.push({ type: "text", text: tail });
      const calls = takeUnmatchedCalls(decoder.calls, native);
      for (const call of calls) content.push({ type: "tool-call", ...call });
      return {
        ...response,
        content,
        finishReason: calls.length
          ? { ...response.finishReason, unified: "tool-calls" }
          : response.finishReason,
      };
    },
    async wrapStream({ doStream }) {
      const response = await doStream();
      const decoder = new DsmlDecoder();
      const native: RecoveredCall[] = [];
      return {
        ...response,
        stream: response.stream.pipeThrough(
          new TransformStream<
            LanguageModelV4StreamPart,
            LanguageModelV4StreamPart
          >({
            transform(part, controller) {
              if (part.type === "text-delta") {
                // A single DSML wire chunk may contain an entire invocation. Keep its
                // adjacent parameter slices together so it cannot fake several frames.
                const inputs: LanguageModelV4StreamPart[] = [];
                const delta = decoder.feed(part.delta, false, (piece) => {
                  const previous = inputs.at(-1);
                  if (
                    previous?.type === "tool-input-delta" &&
                    piece.type === "tool-input-delta" &&
                    previous.id === piece.id
                  )
                    previous.delta += piece.delta;
                  else inputs.push(piece);
                });
                for (const input of inputs) controller.enqueue(input);
                if (delta) controller.enqueue({ ...part, delta });
                return;
              }
              if (part.type === "tool-call") native.push(part);
              if (part.type !== "finish") {
                controller.enqueue(part);
                return;
              }
              const tail = decoder.feed("", true);
              if (tail) {
                const id = crypto.randomUUID();
                controller.enqueue({ type: "text-start", id });
                controller.enqueue({ type: "text-delta", id, delta: tail });
                controller.enqueue({ type: "text-end", id });
              }
              const calls = takeUnmatchedCalls(decoder.calls, native);
              for (const call of calls)
                controller.enqueue({ type: "tool-call", ...call });
              controller.enqueue(
                calls.length
                  ? {
                      ...part,
                      finishReason: {
                        ...part.finishReason,
                        unified: "tool-calls",
                      },
                    }
                  : part,
              );
            },
          }),
        ),
      };
    },
  };
}

const emptyModelOutput = "模型本轮未返回有效文本或工具调用，请重试或切换模型";

const jsonCompletion = z.looseObject({
  choices: z.array(
    z.looseObject({
      message: z.looseObject({
        tool_calls: z.array(z.looseObject({})).nullish(),
      }),
      finish_reason: z.string().nullish(),
    }),
  ),
});

// Some compatible gateways send a terminal [DONE] in lieu of choices[].finish_reason.
// Never synthesize completion on a broken connection (EOF without that sentinel).
function compatibleFetch(fetchImpl: typeof fetch): typeof fetch {
  return async (url, init) => {
    const response = await fetchImpl(url, init);
    if (!response.ok || !response.body) return response;
    const contentType = response.headers.get("content-type")?.toLowerCase();
    if (
      contentType?.includes("application/json") &&
      typeof init?.body === "string" &&
      JSON.parse(init.body).stream === true
    ) {
      const completion = jsonCompletion.parse(await response.json());
      if (!completion.choices.length) throw new Error(emptyModelOutput);
      const choices = completion.choices.map(
        ({ message, finish_reason, ...choice }) => {
          const { tool_calls, ...delta } = message;
          return {
            ...choice,
            delta: {
              ...delta,
              ...(tool_calls && {
                tool_calls: tool_calls.map((call, index) => ({
                  ...call,
                  index,
                })),
              }),
            },
            finish_reason:
              finish_reason ?? (tool_calls?.length ? "tool_calls" : "stop"),
          };
        },
      );
      const headers = new Headers(response.headers);
      headers.set("content-type", "text/event-stream");
      headers.delete("content-length");
      headers.delete("content-encoding");
      const chunk = { ...completion, object: "chat.completion.chunk", choices };
      return new Response(
        "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
        { headers },
      );
    }
    if (!contentType?.includes("text/event-stream")) return response;
    let finished = false,
      tools = false;
    const encoder = new TextEncoder();
    const stream = response.body
      .pipeThrough(new TextDecoderStream())
      .pipeThrough(
        new EventSourceParserStream({ maxBufferSize: 64 * 1024 * 1024 }),
      )
      .pipeThrough(
        new TransformStream<EventSourceMessage, Uint8Array>({
          transform({ data }, controller) {
            if (data === "[DONE]" && !finished) {
              const choice = {
                delta: {},
                finish_reason: tools ? "tool_calls" : "[DONE]",
              };
              controller.enqueue(
                encoder.encode(
                  "data: " + JSON.stringify({ choices: [choice] }) + "\n\n",
                ),
              );
            } else if (!finished) {
              const packet: unknown = jsonOrText(data);
              if (
                packet &&
                typeof packet === "object" &&
                "choices" in packet &&
                Array.isArray(packet.choices)
              ) {
                const choice = packet.choices[0];
                finished =
                  typeof choice?.finish_reason === "string" &&
                  !!choice.finish_reason;
                tools ||= Array.isArray(choice?.delta?.tool_calls);
              }
            }
            controller.enqueue(
              encoder.encode(
                "data: " + data.replaceAll("\n", "\ndata: ") + "\n\n",
              ),
            );
          },
        }),
      );
    return new Response(stream, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };
}

function providerProtocol(
  protocol: SdkModelConfig["protocol"],
): CriticModelConfig["protocol"] {
  if (protocol === "gemini" || protocol === "gemini-native")
    return "gemini-native";
  if (protocol === "anthropic" || protocol === "anthropic-messages")
    return "anthropic-messages";
  return "openai-chat";
}

export function createAiSdkLanguageModel(
  config: SdkModelConfig,
  fetchImpl?: typeof fetch,
) {
  const baseURL = normalizeBaseUrl(config.baseUrl);
  if (!baseURL) throw Error("模型服务地址未配置");
  const settings = {
    baseURL,
    apiKey: config.apiKey.trim(),
    headers: config.extraHeaders,
    fetch: fetchImpl,
  };
  switch (providerProtocol(config.protocol)) {
    case "anthropic-messages":
      return createAnthropic({
        ...settings,
        baseURL: new URL(baseURL).pathname === "/" ? baseURL + "/v1" : baseURL,
      })(config.model);
    case "gemini-native":
      return createGoogleGenerativeAI(settings)(
        config.model.replace(/^models\//, ""),
      );
    default: {
      const model = createOpenAICompatible({
        ...settings,
        fetch: compatibleFetch(fetchImpl ?? fetch),
        transformRequestBody:
          config.capabilities?.tokenLimitParam === "max_completion_tokens"
            ? ({ max_tokens, ...body }) => ({
                ...body,
                max_completion_tokens: max_tokens,
              })
            : undefined,
        name: config.providerId || "forma-provider",
      }).chatModel(config.model);
      return wrapLanguageModel({
        model,
        middleware: createDsmlRecoveryMiddleware(),
      });
    }
  }
}

type ReplayCall = AdapterToolCall & {
  providerOptions?: ProviderMetadata;
  reasoningParts?: Extract<AssistantContent[number], { type: "reasoning" }>[];
};

function toModelMessages(
  messages: AdapterMessage[],
  vision: boolean,
): ModelMessage[] {
  return messages.map((m): ModelMessage => {
    if (m.role === "system") return { role: "system", content: m.text };
    if (m.role === "tool") {
      if (!m.toolCallId || !m.toolName) throw Error("工具结果缺少调用标识");
      return {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: m.toolCallId,
            toolName: m.toolName,
            output: { type: "text", value: m.text },
          },
        ],
      };
    }
    if (m.role === "user") {
      const images = vision
        ? m.images?.filter((i) =>
            /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(i.dataUrl),
          )
        : undefined;
      return {
        role: "user",
        content: images?.length
          ? [
              { type: "text", text: m.text },
              ...images.map((i) => ({
                type: "file" as const,
                data: i.dataUrl,
                mediaType: i.mimeType,
              })),
            ]
          : m.text,
      };
    }
    const calls: ReplayCall[] = m.toolCalls ?? [];
    const content: AssistantContent = [
      ...(calls[0]?.reasoningParts ??
        (m.reasoningContent
          ? [{ type: "reasoning" as const, text: m.reasoningContent }]
          : [])),
    ];
    if (m.text) content.push({ type: "text", text: m.text });
    for (const call of calls)
      content.push({
        type: "tool-call",
        toolName: call.name,
        toolCallId: call.id,
        input: jsonOrText(call.arguments),
        providerOptions: call.providerOptions,
      });
    return { role: "assistant", content };
  });
}

function rethrowSdkError(error: unknown, signal: AbortSignal): never {
  signal.throwIfAborted();
  if (APICallError.isInstance(error) && error.statusCode)
    throw new AdapterHttpError(error.statusCode);
  throw error;
}

export function createAiSdkAdapter(
  config: AdapterConfig | SdkModelConfig,
  fetchImpl?: typeof fetch,
): UnifiedModelAdapter {
  const protocol =
    "protocol" in config
      ? providerProtocol(config.protocol)
      : config.capabilities.protocol;
  const capabilities =
    config.capabilities ??
    inferModelCapabilities(config.providerId, protocol, config.model);
  const modelConfig = { ...config, capabilities, protocol };
  const model = createAiSdkLanguageModel(modelConfig, fetchImpl);
  function outputMode(req: AdapterRequest) {
    if (req.tools?.length) return "tool_call";
    return req.jsonSchema
      ? (req.structuredOutputOverride ?? capabilities.structuredOutput)
      : "prompt_json";
  }
  function settings(req: AdapterRequest, signal: AbortSignal) {
    const mode = outputMode(req);
    const schema = req.jsonSchema;
    const system = req.messages
      .filter((m) => m.role === "system")
      .map((m) => m.text);
    const output =
      schema && !req.tools?.length && mode === "json_schema"
        ? Output.object({ ...schema, schema: jsonSchema(schema.schema) })
        : schema && !req.tools?.length && mode === "json_object"
          ? Output.json()
          : undefined;
    if (schema && !req.tools?.length && mode !== "json_schema")
      system.push(
        "Return JSON matching this schema: " + JSON.stringify(schema.schema),
      );
    const tools: ToolSet = Object.fromEntries(
      (req.tools ?? []).map((t) => [
        t.name,
        tool({
          description: t.description,
          inputSchema: jsonSchema(t.parameters),
        }),
      ]),
    );
    const messages = toModelMessages(req.messages, capabilities.supportsVision);
    return {
      model,
      messages: messages.filter((m) => m.role !== "system"),
      system: system.join("\n\n") || undefined,
      output,
      tools,
      toolChoice: req.toolChoice,
      abortSignal: signal,
      maxRetries: 0,
      maxOutputTokens: req.maxOutputTokens ?? capabilities.maxOutputTokens,
      temperature:
        capabilities.temperatureMode === "normal"
          ? (req.temperature ?? 0.3)
          : capabilities.temperatureMode === "fixed_one"
            ? 1
            : undefined,
    };
  }

  type SdkResult = Awaited<ReturnType<typeof generateText<ToolSet>>>;
  function fromStep(
    req: AdapterRequest,
    step: Pick<
      SdkResult,
      | "toolCalls"
      | "text"
      | "content"
      | "reasoningText"
      | "finishReason"
      | "rawFinishReason"
      | "usage"
    >,
  ): AdapterResponse {
    const reasoningParts = step.content.flatMap((part) =>
      part.type === "reasoning"
        ? [
            {
              type: "reasoning" as const,
              text: part.text,
              providerOptions: part.providerMetadata,
            },
          ]
        : [],
    );
    const signedReasoning = reasoningParts.some((part) => part.providerOptions);
    const toolCalls = step.toolCalls.map((call, index): ReplayCall => ({
      id: call.toolCallId,
      name: call.toolName,
      arguments:
        typeof call.input === "string" && call.invalid
          ? call.input
          : JSON.stringify(call.input ?? {}),
      ...(call.providerMetadata && { providerOptions: call.providerMetadata }),
      ...(index === 0 && signedReasoning && { reasoningParts }),
    }));
    if (!step.text.trim() && !toolCalls.length)
      throw new Error(emptyModelOutput);
    return {
      text: step.text,
      toolCalls,
      reasoningContent: step.reasoningText,
      finishReason:
        step.rawFinishReason === "[DONE]" && !toolCalls.length
          ? "[DONE]"
          : step.finishReason,
      structuredModeUsed: outputMode(req),
      usage: {
        inputTokens: step.usage.inputTokens,
        outputTokens: step.usage.outputTokens,
      },
    };
  }
  return {
    async complete(req, signal) {
      try {
        return fromStep(req, await generateText(settings(req, signal)));
      } catch (error) {
        return rethrowSdkError(error, signal);
      }
    },
    async stream(req, onDelta, signal, onToolDelta, options) {
      if (!capabilities.supportsStreaming) {
        const response = await this.complete(req, signal);
        if (response.text) onDelta(response.text);
        if (response.reasoningContent)
          options?.onReasoningDelta?.(response.reasoningContent);
        response.toolCalls?.forEach((call, i) => onToolDelta?.(i, call));
        return response;
      }
      // Count wire activity, including DSML argument bytes that are intentionally
      // hidden from the text channel. An active long section must not time out.
      const idle = options?.idleTimeoutMs;
      const deadline = new AbortController();
      const runSignal = AbortSignal.any([signal, deadline.signal]);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const refresh = () => {
        clearTimeout(timer);
        if (idle && idle > 0)
          timer = setTimeout(
            () => deadline.abort(new AdapterIdleTimeoutError()),
            idle,
          );
      };
      const monitoredFetch: typeof fetch = async (url, init) => {
        const response = await (fetchImpl ?? fetch)(url, init);
        if (!response.body) return response;
        refresh();
        const stream = response.body.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(bytes, controller) {
              refresh();
              controller.enqueue(bytes);
            },
          }),
          { signal: runSignal },
        );
        return new Response(stream, {
          headers: response.headers,
          status: response.status,
          statusText: response.statusText,
        });
      };
      refresh();
      try {
        const result = streamText({
          ...settings(req, runSignal),
          model: idle
            ? createAiSdkLanguageModel(modelConfig, monitoredFetch)
            : model,
          onError() {},
        });
        // The SDK's tool-call arrives after JSON validation. Its input parts carry
        // the bytes while the provider is still generating, interleaved by call ID.
        const inputs = new Map<
          string,
          { index: number; name: string; arguments: string }
        >();
        for await (const part of result.fullStream) {
          if (part.type === "error") throw part.error;
          if (part.type === "abort") {
            runSignal.throwIfAborted();
            throw new Error(part.reason || "模型流已中断");
          }
          if (part.type === "reasoning-delta")
            options?.onReasoningDelta?.(part.text);
          if (part.type === "text-delta") onDelta(part.text);
          if (!onToolDelta) continue;
          if (part.type === "tool-input-start") {
            inputs.set(part.id, {
              index: inputs.size,
              name: part.toolName,
              arguments: "",
            });
          } else if (part.type === "tool-input-delta") {
            const call = inputs.get(part.id);
            if (call && part.delta) {
              call.arguments += part.delta;
              onToolDelta(call.index, {
                id: part.id,
                name: call.name,
                arguments: call.arguments,
              });
            }
          } else if (part.type === "tool-call") {
            const call = inputs.get(part.toolCallId);
            if (!call?.arguments) {
              const entry = call ?? {
                index: inputs.size,
                name: part.toolName,
                arguments: "",
              };
              entry.arguments = JSON.stringify(part.input);
              inputs.set(part.toolCallId, entry);
              onToolDelta(entry.index, {
                id: part.toolCallId,
                name: part.toolName,
                arguments: entry.arguments,
              });
            }
          }
        }
        return fromStep(req, await result.finalStep);
      } catch (error) {
        return rethrowSdkError(error, runSignal);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
