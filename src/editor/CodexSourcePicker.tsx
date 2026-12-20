import type { CodexSourceProps } from "./agent/models";
export type { CodexSourceProps } from "./agent/models";
export function CodexSourcePicker({
  localCodex,
  onLocalCodexChange,
  disabled,
}: CodexSourceProps & { disabled: boolean }) {
  return (
    <select
      className="agent-source-picker"
      aria-label="设计助手来源"
      data-tip="选择设计助手"
      disabled={disabled}
      value={localCodex ? "codex" : "provider"}
      onChange={(event) => onLocalCodexChange?.(event.target.value === "codex")}
    >
      <option value="provider">模型服务</option>
      <option value="codex">本机 Codex</option>
    </select>
  );
}
