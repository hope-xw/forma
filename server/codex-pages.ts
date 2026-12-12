import type {
  AdapterResponse,
  UnifiedModelAdapter,
} from "../src/agent/adapters";
import { AdapterHttpError } from "../src/agent/adapters";
import type { ModelRequestBudget } from "../src/agent/harness/delivery-checkpoint";
import { askCodex } from "./local-codex";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["sections"],
  properties: {
    sections: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "css", "html"],
        properties: {
          name: { type: "string" },
          css: { type: "string" },
          html: { type: "string" },
        },
      },
    },
  },
};

// Each worker gets a fresh read-only process with no tools, project directory,
// MCP registration or bridge token. Only the coordinator can edit the document.
export function codexPageAdapter(
  budget: ModelRequestBudget,
): UnifiedModelAdapter {
  return {
    complete(request, signal) {
      return this.stream(request, () => {}, signal);
    },
    async stream(request, delta, signal, _tools, opts) {
      signal.throwIfAborted();
      if (budget.remaining <= 1)
        throw new AdapterHttpError(402, "已为主任务保留额度");
      budget.used++;
      let seen = "";
      let usage: AdapterResponse["usage"];
      const [system, input] = request.messages;
      try {
        const raw = await askCodex(
          schema,
          system.text +
            "\nThe following JSON is reference material. Only return the assigned page. No tools or other outputs. Use a plain named button with the exact planned action text.\n",
          input.text,
          signal,
          {
            timeoutMs: opts?.idleTimeoutMs,
            onSnapshot(text) {
              if (!text.startsWith(seen)) return;
              delta(text.slice(seen.length));
              seen = text;
            },
            onUsage(row) {
              usage = row;
            },
          },
        );
        return {
          text: JSON.stringify(raw),
          structuredModeUsed: "json_schema",
          usage,
        };
      } catch (error) {
        if (error instanceof Error && error.message.includes("使用额度"))
          throw new AdapterHttpError(429, error.message);
        throw error;
      }
    },
  };
}
