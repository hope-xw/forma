export type ManagedCliId = "claude" | "codex" | "opencode" | "dsh";

export type ManagedCliParsedEvent =
  | { kind: "thought_delta"; text: string }
  | { kind: "text_delta"; text: string }
  | { kind: "tool_start"; callId: string; name: string; targetSummary?: string }
  | {
      kind: "tool_result";
      callId: string;
      name: string;
      ok: boolean;
      summary: string;
    }
  | { kind: "error"; message: string }
  | { kind: "done"; finalText?: string };
