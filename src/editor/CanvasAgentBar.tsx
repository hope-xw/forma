import { openPicker, stopPropagation, takeFiles } from "./react-events";
import {
  MENTION_KIND_LABELS,
  useAgentMentionPopover,
  useCanvasAgentBar,
  type CanvasAgentBarProps,
} from "./useCanvasAgentBar";

import {
  episodeMentionLimitNote,
  type MentionPopoverProps,
  type PendingAgentProposal,
} from "./agent/models";
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  AtSign,
  Box,
  Check,
  Columns3,
  Component,
  History,
  ImagePlus,
  LoaderCircle,
  MessageSquare,
  StyleSwatch,
  Search,
  Sparkles,
  Stop,
  Variable,
  X,
  Zap,
} from "./icons";
import { ParallelPagesButton } from "./agent/ParallelPagesButton";
import { AgentActivity } from "./agent/AgentActivity";
import { AssistantReply } from "./agent/AssistantReply";
import { LiveText } from "./agent/LiveText";
import type {
  AgentMention,
  RoutingPreference,
} from "../application/ports/agent";
import { compactModelLabel } from "./agent/agent-copy";
import "./agent-ui.css";
import "./agent-wave-a.css";
import "./agent-canvas-experience.css";

import { CodexSourcePicker } from "./CodexSourcePicker";
export {
  type PendingAgentProposal,
  MAX_EPISODE_MENTIONS,
  episodeMentionLimitNote,
  episodeLimitReached,
} from "./agent/models";
export { type CanvasAgentBarProps } from "./useCanvasAgentBar";

const ROUTING_PREF_LABELS: Record<RoutingPreference, string> = {
  auto: "智能路由",
  fast: "极速",
  flagship: "旗舰",
};

export function MentionKindIcon({ kind }: { kind: AgentMention["kind"] }) {
  switch (kind) {
    case "component":
      return (
        <Component size={12} style={{ color: "var(--figma-purple-soft)" }} />
      );
    case "variable":
      return <Variable size={12} />;
    case "style":
      return <StyleSwatch size={12} />;
    case "node":
      return <Box size={12} />;
    case "episode":
      return <History size={12} />;
  }
}

export function AgentMentionPopover(props: MentionPopoverProps) {
  const {
    handleMentionKey,
    placement,
    selectMention,
    onClose,
    query,
    setQuery,
    kindFilter,
    filterMentions,
    activeIndex,
    setActiveIndex,
    inputRef,
    listRef,
    allItems,
    episodeById,
    filtered,
    listboxId,
    activeItem,
    optionId,
    atLimit,
    blocked,
  } = useAgentMentionPopover(props);

  return (
    <div
      className={`agent-mention-popover ${placement === "inline" ? "is-inline" : ""}`}
      role="dialog"
      aria-label="引用设计元素"
      data-escape-local="true"
      onKeyDown={handleMentionKey}
    >
      <div className="agent-mention-search-row">
        <Search size={12} />
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeItem ? optionId(activeItem) : undefined}
          type="text"
          aria-label="搜索组件、变量、样式、画板或历史需求"
          placeholder="搜索组件、样式、画板或历史设计…"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="关闭引用列表"
          title="关闭引用列表"
          data-tip="关闭引用列表"
          data-tip-kbd="Esc"
          data-tip-side="top"
          onClick={onClose}
        >
          <X size={12} />
        </button>
      </div>
      <div className="agent-mention-tabs" role="tablist" aria-label="引用类别">
        {(
          [
            ["all", "全部"],
            ["component", "组件"],
            ["variable", "变量"],
            ["style", "样式"],
            ["node", "画板"],
            ["episode", "历史需求"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kindFilter === k}
            className={kindFilter === k ? "active" : ""}
            onClick={() => filterMentions(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {atLimit && (
        <div role="status" className="agent-memory-note">
          {episodeMentionLimitNote}
        </div>
      )}
      <div
        id={listboxId}
        ref={listRef}
        className="agent-mention-list"
        role="listbox"
        aria-label="可引用项"
      >
        {filtered.length === 0 ? (
          <div className="agent-mention-empty">
            {allItems.length === 0
              ? "当前文档暂无可引用的组件、变量或画板"
              : "没有匹配的引用项"}
          </div>
        ) : (
          filtered.map((item, idx) => {
            const ep = item.kind === "episode" && episodeById.get(item.id);
            return (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                id={optionId(item)}
                role="option"
                aria-disabled={blocked(item)}
                aria-selected={idx === activeIndex}
                className={`agent-mention-item ${idx === activeIndex ? "is-active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onClick={() => selectMention(item)}
              >
                <MentionKindIcon kind={item.kind} />
                <span className="agent-mention-item-name">
                  {item.label}
                  {ep && (
                    <small className="agent-mention-item-sub">
                      {[ep.sourceFileName, ep.libraryName]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                </span>
                <span className="agent-mention-item-kind">
                  {MENTION_KIND_LABELS[item.kind]}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function formatProposalHudSummary(proposal: PendingAgentProposal): string {
  const s = proposal.stats;
  if (s) {
    const parts: string[] = [];
    if (s.created > 0) parts.push(`新增 ${s.created} 层`);
    if (s.updated > 0) parts.push(`调整 ${s.updated} 层`);
    if (s.componentsInserted > 0) parts.push(`${s.componentsInserted} 个组件`);
    if (s.tokensBound > 0) parts.push(`${s.tokensBound} 处变量`);
    if (parts.length > 0) {
      return `预览中 · ${parts.join(" · ")}`;
    }
  }
  if (proposal.summary.trim()) {
    return `预览中 · ${proposal.summary.trim()}`;
  }
  return `预览中 · ${proposal.transaction.operations.length} 项改动`;
}

export function CanvasAgentBar(props: CanvasAgentBarProps) {
  const model = useCanvasAgentBar(props);
  if (!model) return null;
  const { selection, state, actions, refs } = model;

  return (
    <div
      className="canvas-agent-stack"
      ref={refs.stackRef}
      onPointerDown={stopPropagation}
      onCopy={stopPropagation}
      onCut={stopPropagation}
      onPaste={stopPropagation}
      onKeyDownCapture={actions.keepCanvasFocus}
      onKeyDown={actions.handleComposerKeys}
    >
      {/* 1. Live Preview HUD */}
      {state.pendingProposal && (
        <div
          className="canvas-agent-hud"
          role="region"
          aria-label="AI 预览操作栏"
        >
          <span className="canvas-agent-hud-summary" role="status">
            {state.busy ? (
              <LoaderCircle
                size={14}
                className="agent-spin"
                aria-hidden="true"
              />
            ) : (
              <Sparkles
                size={14}
                style={{ color: "var(--forma-action)", flexShrink: 0 }}
              />
            )}
            <span title={formatProposalHudSummary(state.pendingProposal)}>
              {state.busy && !state.open && state.progressText
                ? state.progressText
                : formatProposalHudSummary(state.pendingProposal)}
            </span>
          </span>

          {state.pendingProposal.codexSelection !== undefined && (
            <details className="codex-change-list">
              <summary>查看改动</summary>
              <p>{state.pendingProposal.reply}</p>
            </details>
          )}
          {state.isProposalStale && (
            <span className="canvas-agent-hud-stale" role="status">
              <AlertTriangle size={11} />
              画布已变更，请重新生成
            </span>
          )}

          <div className="canvas-agent-hud-actions">
            <button
              type="button"
              className="hud-accept"
              disabled={
                state.isProposalStale || state.applyingProposal || state.busy
              }
              onClick={actions.onApplyProposal}
            >
              <Check size={12} />
              采纳到画布
            </button>
            <button
              type="button"
              className="hud-refine"
              disabled={state.applyingProposal || state.busy}
              onClick={actions.onOpenFullChat}
            >
              继续微调
            </button>
            <button
              type="button"
              className="hud-discard"
              disabled={state.applyingProposal || state.busy}
              onClick={actions.onDiscardProposal}
            >
              丢弃
            </button>
          </div>
        </div>
      )}

      {/* 2. Canvas Inline Prompt Bar */}
      {state.open && (!state.pendingProposal || state.busy) && (
        <div
          className="canvas-agent-bar"
          role="region"
          aria-label="画布 AI 快捷对话栏"
        >
          {!state.localCodex && state.mentionOpen && (
            <AgentMentionPopover
              document={state.document}
              episodes={state.projectEpisodes}
              attached={state.mentions}
              initialQuery={state.mentionQuery}
              onSelect={actions.handleSelectMention}
              onClose={actions.closeMentionPanel}
            />
          )}

          <div className="canvas-agent-bar-top">
            <span className="canvas-agent-scope-pill" title={state.scopeText}>
              <Sparkles size={14} aria-hidden="true" />
              <span>{state.scopeText}</span>
            </span>

            <div className="canvas-agent-top-right">
              {!state.busy && (
                <>
                  <CodexSourcePicker
                    localCodex={state.localCodex}
                    onLocalCodexChange={actions.onLocalCodexChange}
                    disabled={state.busy}
                  />
                  {!state.localCodex && state.engine?.managedCli && (
                    <button
                      type="button"
                      className="canvas-agent-model-chip"
                      aria-label={`当前设计引擎 本机 CLI · ${state.engine.managedCli}，打开完整对话`}
                      data-tip="本机 CLI"
                      data-tip-desc="在完整对话的设计引擎菜单中切换"
                      data-tip-side="top"
                      onClick={actions.expandChat}
                    >
                      <span>本机 CLI · {state.engine.managedCli}</span>
                    </button>
                  )}
                  {!state.localCodex &&
                    !state.engine?.managedCli &&
                    state.isConfigured &&
                    state.status?.activeProfile && (
                      <button
                        type="button"
                        className="canvas-agent-model-chip"
                        aria-label={`当前模型 ${state.status.activeProfile.providerName} ${state.status.activeProfile.selectedModel}，点击切换或配置`}
                        data-tip="切换或管理 AI 模型"
                        data-tip-side="top"
                        onClick={actions.onOpenConfig}
                      >
                        <span
                          className="agent-status-dot is-ready"
                          aria-hidden="true"
                        />
                        <span>
                          {compactModelLabel(
                            state.status.activeProfile.selectedModel,
                          )}
                        </span>
                      </button>
                    )}
                </>
              )}
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="展开完整 AI 对话面板"
                disabled={!state.busy && state.localContextBlocked}
                data-tip="打开侧栏完整对话"
                data-tip-desc="查看多轮对话、历史设计与更多创作偏好"
                data-tip-side="top"
                onClick={actions.expandChat}
              >
                <MessageSquare size={15} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭画布 AI 对话栏"
                data-tip="关闭"
                data-tip-kbd="Esc"
                data-tip-side="top"
                onClick={actions.onClose}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {state.busy ? (
            <div className="canvas-agent-busy">
              <div className="canvas-agent-progress">
                {state.progressSource && (
                  <LiveText source={state.progressSource} limit={80} />
                )}
                <AgentActivity
                  source={state.progressSource}
                  thoughtSource={state.thoughtSource}
                  tool={state.progressText}
                />
              </div>
              <button
                type="button"
                className="canvas-agent-stop-btn"
                aria-label="停止生成"
                data-tip="停止生成"
                data-tip-side="top"
                onClick={actions.onCancel}
              >
                <Stop size={10} fill="currentColor" />
                停止
              </button>
            </div>
          ) : (
            <>
              {state.hasContext && (
                <div className="agent-chips-row">
                  {state.mentions.map((m) => (
                    <span
                      key={`${m.kind}:${m.id}`}
                      className="agent-mention-chip"
                    >
                      <MentionKindIcon kind={m.kind} />
                      <span className="agent-chip-label">@{m.label}</span>
                      <button
                        type="button"
                        className="agent-chip-remove"
                        aria-label={`移除引用 ${m.label}`}
                        data-tip="移除引用"
                        data-tip-side="top"
                        onClick={() =>
                          actions.setMentions((prev) =>
                            prev.filter(
                              (item) =>
                                !(item.kind === m.kind && item.id === m.id),
                            ),
                          )
                        }
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                  {state.attachments.map((att, idx) => (
                    <span
                      key={`${att.name}:${idx}`}
                      className="agent-attachment-chip"
                    >
                      <img
                        className="agent-attachment-thumb"
                        src={att.dataUrl}
                        alt={att.name}
                      />
                      <span className="agent-chip-label">{att.name}</span>
                      <button
                        type="button"
                        className="agent-chip-remove"
                        aria-label={`移除参考图 ${att.name}`}
                        data-tip="移除参考图"
                        data-tip-side="top"
                        onClick={() =>
                          actions.setAttachments((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {state.localContextBlocked && (
                <div className="harness-search-note" role="status">
                  本机 Codex 不支持参考图或引用。请切回模型服务，或移除后发送。
                </div>
              )}
              {state.showSuggestions && state.reply ? (
                <button
                  type="button"
                  className="canvas-agent-reply"
                  aria-label="在侧栏查看完整回复"
                  data-tip="查看完整回复"
                  data-tip-side="top"
                  onClick={actions.onOpenFullChat}
                >
                  <span>
                    <AssistantReply text={state.reply} />
                  </span>
                  <span>
                    查看回复 <ArrowUpRight size={13} aria-hidden="true" />
                  </span>
                </button>
              ) : (
                state.showSuggestions &&
                state.starters.length > 0 && (
                  <div
                    className="canvas-agent-starters"
                    aria-label="快捷设计提示"
                  >
                    {state.starters.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        className="canvas-agent-starter-chip"
                        onClick={() => actions.chooseStarterPrompt(starter)}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                )
              )}
              <textarea
                ref={refs.textareaRef}
                rows={1}
                aria-label="画布 AI 指令"
                placeholder={
                  state.localCodex
                    ? selection
                      ? "让 Codex 修改当前选区…"
                      : state.selectionCount > 1
                        ? "请选择一个图层，或清空选区"
                        : "描述页面、弹窗与成功和失败路径…"
                    : state.selectedNode
                      ? "想怎么调整这个图层？"
                      : state.selectionCount > 1
                        ? "想怎么调整这些图层？"
                        : "描述想创建的页面或组件…"
                }
                value={state.prompt}
                onChange={actions.editPrompt}
                onKeyDown={actions.handlePromptKeys}
              />

              <div className="canvas-agent-input-row">
                {!state.localCodex && (
                  <>
                    <button
                      type="button"
                      className={`icon-btn icon-btn-sm ${state.mentionOpen ? "active" : ""}`}
                      aria-label="引用组件、变量、样式、画板或历史需求"
                      aria-expanded={state.mentionOpen}
                      data-tip="引用设计元素"
                      data-tip-kbd="@"
                      data-tip-desc="引用画布中的组件、样式变量或历史设计"
                      data-tip-side="top"
                      disabled={state.busy}
                      onClick={actions.toggleMentions}
                    >
                      <AtSign size={14} />
                    </button>

                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label="添加参考图"
                      data-tip="添加参考图"
                      data-tip-desc={
                        !state.isConfigured
                          ? "连接支持识图的模型后可上传参考图"
                          : state.supportsVision
                            ? "上传截图或草图供 AI 参考（最多 3 张）"
                            : "当前模型未开启识图，可在模型设置中调整"
                      }
                      data-tip-side="top"
                      disabled={
                        state.busy ||
                        !state.isConfigured ||
                        !state.supportsVision ||
                        state.attachments.length >= 3
                      }
                      onClick={openPicker(refs.fileInputRef)}
                    >
                      <ImagePlus size={14} />
                    </button>

                    <input
                      ref={refs.fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      hidden
                      onChange={takeFiles(actions.handleAddImages)}
                    />
                  </>
                )}
                {!state.localCodex && state.isConfigured && (
                  <div
                    className="wave-canvas-bar-footer"
                    role="group"
                    aria-label="画布生成偏好"
                  >
                    {!state.selectionCount && (
                      <button
                        type="button"
                        className={`wave-composer-pill-btn ${state.effectiveExplorationCount === 3 ? "is-active" : ""}`}
                        aria-pressed={state.effectiveExplorationCount === 3}
                        aria-label="3方案并排探索"
                        disabled={state.busy}
                        data-tip="1 Prompt 并排探索 3 套方案"
                        data-tip-desc="同时生成极简、专业高密与品牌张力 3 个方向供画布对比选用"
                        data-tip-side="top"
                        onClick={() =>
                          actions.setExplorationCount(
                            state.explorationCount === 3 ? 1 : 3,
                          )
                        }
                      >
                        <Columns3 size={12} aria-hidden="true" />
                        <span>3方案</span>
                      </button>
                    )}

                    {state.engine && (
                      <ParallelPagesButton
                        options={state.engine}
                        busy={state.busy}
                        exploring={state.effectiveExplorationCount === 3}
                      />
                    )}
                    {!state.engine?.managedCli && (
                      <label
                        className="wave-composer-route-pill"
                        data-tip="模型路由策略"
                        data-tip-desc="默认遵循模型配置中的路由策略，也可为本轮对话临时覆盖"
                        data-tip-side="top"
                      >
                        <Zap size={11} aria-hidden="true" />
                        <select
                          aria-label="模型路由策略"
                          data-tip="模型路由策略"
                          data-tip-desc="选择遵循配置，或临时切换智能路由、极速、旗舰策略"
                          data-tip-side="top"
                          value={state.routingPreference}
                          disabled={state.busy}
                          onChange={(ev) =>
                            actions.setRoutingPreference(
                              ev.target.value as "" | RoutingPreference,
                            )
                          }
                        >
                          <option value="">
                            {state.status?.activeProfile?.routingPreference
                              ? `默认 · ${ROUTING_PREF_LABELS[state.status.activeProfile.routingPreference]}`
                              : "遵循配置"}
                          </option>
                          <option value="auto">智能路由</option>
                          <option value="fast">极速</option>
                          <option value="flagship">旗舰</option>
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {state.isConfigured ? (
                  <button
                    type="button"
                    className="canvas-agent-send-btn"
                    aria-label="发送 AI 指令"
                    data-tip="发送 AI 指令"
                    data-tip-kbd="Enter"
                    data-tip-desc="按 Shift + Enter 换行"
                    data-tip-side="top"
                    disabled={!state.prompt.trim() || state.submitBlocked}
                    onClick={actions.handleSubmit}
                  >
                    <ArrowUp size={17} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="canvas-agent-send-btn is-connect"
                    onClick={actions.onOpenConfig}
                  >
                    连接模型
                  </button>
                )}
              </div>
            </>
          )}
          {state.displayError && (
            <p className="canvas-agent-error" role="alert">
              {state.displayError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
