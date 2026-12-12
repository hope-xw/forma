import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPopover } from "./useAnchoredPopover";
import { PageTaskControls } from "./agent/PageTaskControls";
import { DesignPlanBar } from "./agent/DesignPlanBar";
import {
  AlertTriangle,
  ArrowUp,
  Globe,
  Cpu,
  AtSign,
  BookOpen,
  Check,
  Columns3,
  FolderOpen,
  History,
  ImagePlus,
  Package,
  Play,
  ScanLine,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  X,
  Zap,
} from "lucide-react";

import { AgentMentionPopover, MentionKindIcon } from "./CanvasAgentBar";
import { CodexSourcePicker } from "./CodexSourcePicker";
import { DesignDirectionCard } from "./DesignDirectionCard";
import { ModelConfigModal } from "./ModelConfigModal";
import { SkillsModal } from "./SkillsModal";
import type { RoutingPreference } from "./agent-client";
import { compactModelLabel, mentionIdentity } from "./agent/agent-copy";
import { EpisodeDrawer } from "./agent/EpisodeDrawer";
import { ChatMessageItem, ProposalPreviewCard } from "./agent/ChatMessageItem";
import { ParallelPagesButton } from "./agent/ParallelPagesButton";
import { useAgentSession, type AgentPanelProps } from "./agent/useAgentSession";
import { LiveText } from "./agent/LiveText";
import { AgentTimeline } from "./agent/AgentTimeline";
import { SessionSwitcher } from "./agent/SessionSwitcher";
import "./agent-ui.css";
import "./agent-wave-a.css";
import "./agent-wave-b.css";
import "./agent-harness.css";

export type { AgentPanelProps } from "./agent/useAgentSession";
export type {
  AppliedProposalEvent,
  ExternalChatRequest,
} from "./agent/agent-copy";
export {
  archiveAppliedProposal,
  projectMemoryReadErrorMessage,
  projectMemoryUnavailableNotice,
  readFileProjectEpisodes,
  useEpisodeArchive,
} from "./agent/EpisodeDrawer";
export {
  staleProposalMessage,
  scopeProblem,
  chatGeneration,
  composeConfirmedScope,
  capturePickerMention,
} from "../application/agent-session";

type AgentSession = ReturnType<typeof useAgentSession>;

const ROUTE_TIER_LABELS = {
  fast: "极速",
  balanced: "均衡",
  flagship: "旗舰",
} as const;

const ROUTING_PREF_LABELS: Record<RoutingPreference, string> = {
  auto: "智能路由",
  fast: "极速",
  flagship: "旗舰",
};

export function AgentPanel(props: AgentPanelProps) {
  const {
    header,
    direction,
    drawer,
    conversation,
    composer,
    skillsModal,
    modelConfig,
  } = useAgentSession(props);
  return (
    <div className="panel-body agent-panel-root">
      <PanelHeader {...header} />
      <div className="agent-session-body">
        {direction.visible && (
          <div className="wave-agent-direction-slot">
            <DesignDirectionCard
              value={direction.value}
              disabled={direction.disabled}
              busy={direction.busy}
              onSave={direction.onSave}
              onExtractFromDocument={direction.onExtractFromDocument}
            />
          </div>
        )}
        {conversation.designPlan && (
          <div className="wave-agent-direction-slot">
            <DesignPlanBar
              plan={conversation.designPlan}
              tasks={conversation.activePageTasks}
              onFocusNode={conversation.onFocusNode}
            />
            <PageTaskControls
              tasks={conversation.activePageTasks}
              onStop={conversation.onStopPageDraft}
            />
          </div>
        )}
        {drawer && <EpisodeDrawer key={drawer.scopeProjectId} {...drawer} />}
        <Conversation {...conversation} />
      </div>
      {conversation.incompleteTurn && (
        <IncompleteBar
          view={conversation}
          summary={conversation.incompleteTurn}
        />
      )}
      <Composer {...composer} />
      {skillsModal && <SkillsModal {...skillsModal} />}
      {modelConfig && <ModelConfigModal {...modelConfig} />}
    </div>
  );
}

function PanelHeader(view: AgentSession["header"]) {
  return (
    <>
      <div className="agent-panel-header">
        <div className="agent-header-brand">
          <Sparkles
            size={14}
            style={{ color: "var(--figma-blue)", flexShrink: 0 }}
          />
          <strong>Forma AI</strong>
          <span
            className="agent-scope-badge"
            title={
              view.selectedNode
                ? `当前选区：${view.selectedNode.name}`
                : view.selectionCount > 1
                  ? `已选 ${view.selectionCount} 层`
                  : "作用于当前页面"
            }
          >
            {view.scopeBadgeLabel}
          </span>
        </div>

        <div className="agent-header-actions">
          {view.sessionSwitcher && (
            <SessionSwitcher {...view.sessionSwitcher} />
          )}
          <button
            ref={view.drawerToggleRef}
            type="button"
            className={`icon-btn icon-btn-sm agent-header-memory-btn ${view.memoryDrawerOpen ? "active" : ""}`}
            aria-label="历史需求档案"
            data-tip="设计记忆"
            data-tip-desc={
              view.episodes.length > 0
                ? `${view.memoryScope.scopeLabel} · ${view.episodes.length} 条历史记录`
                : "查看或归档当前画板，供后续 @引用"
            }
            data-tip-side="bottom"
            aria-expanded={view.memoryDrawerOpen}
            onClick={view.toggleMemory}
          >
            <History size={14} />
            {view.episodes.length > 0 && (
              <span className="agent-header-badge" aria-hidden="true">
                {view.episodes.length > 99 ? "99+" : view.episodes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className="icon-btn icon-btn-sm agent-header-skills-btn"
            aria-label="管理设计技能（Skills）"
            data-tip="设计技能"
            data-tip-desc="管理或导入 SKILL.md 设计规范与风格技能"
            data-tip-side="bottom"
            aria-haspopup="dialog"
            onClick={view.openSkillsManager}
          >
            <BookOpen size={14} />
          </button>

          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="配置模型供应商"
            data-tip="模型连接设置"
            data-tip-desc={
              view.activeModelSummary ||
              "配置 OpenAI、Claude、Gemini、DeepSeek 等模型"
            }
            data-tip-side="bottom"
            onClick={view.openModelConfig}
          >
            <Settings2 size={14} />
          </button>

          {view.hasMessages && !view.sessionSwitcher && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label="清空对话历史"
              data-tip="开启新对话"
              data-tip-desc="清空当前对话记录，开始新的设计主题"
              data-tip-side="bottom"
              disabled={view.busy}
              onClick={view.clearHistory}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Optional subtle Project Space bar — only visible when assigned to a project or missing project library */}
      {view.showProjectContextStrip && (
        <div className="agent-project-strip">
          <button
            type="button"
            className="agent-project-strip-label"
            data-tip={view.memoryScope.scopeLabel}
            data-tip-desc="点击管理项目空间与归属文件"
            data-tip-side="bottom"
            disabled={!view.onOpenFileBrowser}
            onClick={view.onOpenFileBrowser}
          >
            <FolderOpen size={12} />
            <span>
              {view.activeProject === undefined
                ? "正在确认项目…"
                : view.activeProject
                  ? `项目记忆 · ${view.activeProject.name}`
                  : "当前文件"}
            </span>
          </button>
          {view.installDefaultLibrary && (
            <button
              type="button"
              className="agent-memory-install"
              aria-label="载入项目默认库"
              data-tip="将此项目绑定的默认组件库载入当前文件"
              data-tip-side="bottom"
              disabled={view.installingLibrary}
              onClick={view.installDefaultLibrary}
            >
              载入项目默认库
            </button>
          )}
        </div>
      )}

      {view.lifetimeInvalid && (
        <p role="status" className="agent-lifetime-banner">
          当前文件已在其他窗口更新或删除，请重新打开文件以恢复项目记忆
        </p>
      )}
    </>
  );
}

function UndoTurnButton({ onUndo }: { onUndo?: () => void }) {
  return (
    <button
      type="button"
      aria-label="撤回本轮"
      data-tip="撤回本轮"
      data-tip-kbd="⌘Z"
      data-tip-side="top"
      disabled={!onUndo}
      onClick={onUndo}
    >
      <Undo2 size={12} />
      撤回本轮 (⌘Z)
    </button>
  );
}

function IncompleteBar({
  view,
  summary,
}: {
  view: AgentSession["conversation"];
  summary: NonNullable<AgentSession["conversation"]["incompleteTurn"]>;
}) {
  return (
    <div className="agent-undo-bar harness-incomplete-bar" role="status">
      <span className="agent-undo-msg">
        <AlertTriangle size={13} aria-hidden="true" />
        {view.requestLimitReached && "已达请求上限。"}
        {summary.remainingScreenTitles.length
          ? `已完成 ${summary.completedScreens}/${summary.totalScreens} 页，剩余 ${summary.remainingScreenTitles.length} 页未画完`
          : view.incompleteWrote
            ? "本轮中途停止，已保留当前画布修改"
            : "本轮中途停止，可继续完成设计"}
      </span>
      <div className="agent-undo-actions">
        <button
          type="button"
          className="harness-resume"
          aria-label="继续完成剩余页面"
          data-tip="继续完成剩余页面"
          data-tip-desc="保留已完成画板，自动续画剩余未完成页面"
          data-tip-side="top"
          disabled={view.busy}
          onClick={view.onResumeIncomplete}
        >
          继续完成剩余页面
        </button>
        <UndoTurnButton
          onUndo={view.canUndoIncomplete ? view.onUndo : undefined}
        />
      </div>
    </div>
  );
}

function Conversation(view: AgentSession["conversation"]) {
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const lastMessage = view.messages.at(-1);
  useLayoutEffect(() => {
    if (lastMessage?.role === "user") follow.current = true;
  }, [lastMessage?.id, lastMessage?.role]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [
    view.replySource,
    view.thoughtSource,
    view.liveTimeline,
    view.messages,
    view.preview,
    view.busy,
  ]);
  // The streamed text grows outside React. Follow real line wraps, without
  // pulling a designer back down after they scroll up to review earlier turns.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!view.busy || !el || typeof ResizeObserver === "undefined") return;
    const thread = el.querySelector(".agent-chat-thread");
    if (!thread) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, [view.busy, view.isEmptyConversation]);
  return (
    <div
      className="agent-workspace-scroll"
      ref={scroll}
      onScroll={({ currentTarget: el }) => {
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 32;
      }}
    >
      {view.isEmptyConversation ? (
        <div className="agent-welcome">
          <div className="agent-welcome-hero">
            <span className="agent-welcome-mark" aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <h3>
              {view.selectedNode
                ? `要如何优化「${view.selectedNode.name}」？`
                : view.selectionCount > 1
                  ? `要如何调整已选的 ${view.selectionCount} 个图层？`
                  : view.localCodex
                    ? "想设计什么流程？"
                    : "想设计什么界面？"}
            </h3>
            <p>
              {view.localCodex
                ? "清空选区可创建可点击的流程。单选图层可修改文案、跳转或样式。"
                : view.hasSelection
                  ? "可以直接调整排版、配色、文案，或整理为自动布局。"
                  : "描述页面目标与视觉方向，基于设计系统生成可编辑画板。"}
            </p>
          </div>

          {view.connection !== "ready" && (
            <div className="agent-connect-card">
              <div className="agent-connect-status" role="status">
                <i
                  aria-hidden="true"
                  className={`agent-status-dot ${
                    view.connection === "unavailable"
                      ? "is-unavailable"
                      : view.connection === "checking"
                        ? "is-checking"
                        : ""
                  }`}
                />
                <span>
                  {view.connection === "checking"
                    ? "正在检测本地服务…"
                    : view.connection === "unavailable"
                      ? "模型服务暂不可用"
                      : "未连接模型"}
                </span>
              </div>
              {view.connection !== "checking" && (
                <>
                  <p>
                    {view.statusNote ||
                      "连接 AI 模型即可对话创作，手动编辑与导出不受影响。"}
                  </p>
                  <div className="agent-connect-actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={view.openModelConfig}
                    >
                      配置模型
                    </button>
                    <button
                      type="button"
                      className="agent-connect-probe"
                      aria-label="连接模型服务"
                      data-tip="检测本机已保存的模型配置"
                      data-tip-side="bottom"
                      onClick={() => void view.connect()}
                    >
                      检测本地连接
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {view.quickPrompts.length > 0 && (
            <div className="agent-starters-block">
              <span className="agent-starters-label">试试这样说</span>
              <div className="agent-quick-chips" aria-label="快捷设计需求">
                {view.quickPrompts.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="agent-quick-chip"
                    onClick={() => view.choosePrompt(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="agent-chat-thread" role="log" aria-label="AI 对话记录">
          {view.messages.map((msg) => (
            <ChatMessageItem key={msg.id} {...view.messageProps(msg)} />
          ))}

          {view.busy &&
            (!view.liveText ||
              !!view.liveThoughtText ||
              view.liveTimeline.length > 0) && (
              <AgentTimeline
                busy
                statusText={view.liveStatus}
                thoughtText={view.liveThoughtText}
                thoughtSource={view.thoughtSource}
                items={view.liveTimeline}
                elapsedSec={view.elapsedSec}
                onFocusNode={view.onFocusNode}
              />
            )}
          {view.busy && view.replySource && (
            <div
              className="agent-msg agent-msg-assistant"
              data-agent-live-reply
              aria-busy="true"
            >
              <div className="agent-msg-head">
                <span className="agent-msg-role">Forma AI</span>
                <span>正在生成</span>
              </div>
              <div className="agent-msg-text">
                <LiveText source={view.replySource} />
              </div>
            </div>
          )}

          {/* Pending Proposal Preview */}
          {view.preview && <ProposalPreviewCard {...view.preview} />}

          {/* Post-Apply Confirmation & Quick Actions */}
          {!view.incompleteTurn && view.showApplied && (
            <div className="agent-undo-bar harness-direct-bar" role="status">
              <span className="agent-undo-msg">
                <Check size={13} />
                {view.episodeSavedNote || "已写入画布"}
              </span>
              <div className="agent-undo-actions">
                {view.canPlayPrototype && view.onOpenPrototypePreview && (
                  <button
                    type="button"
                    className="wave-play-prototype-pill"
                    aria-label="点击试玩活原型"
                    data-tip="点击试玩活原型"
                    data-tip-desc="打开交互原型播放器，立即体验已生成的页面跳转与交互状态"
                    data-tip-side="top"
                    onClick={() => view.onOpenPrototypePreview?.()}
                  >
                    <Play size={12} aria-hidden="true" />
                    点击试玩活原型
                  </button>
                )}
                {view.onPromote && (
                  <button
                    type="button"
                    aria-label="沉淀选中模块"
                    data-tip="将选中模块沉淀至组件库，方便后续复用"
                    data-tip-side="top"
                    onClick={view.onPromote}
                  >
                    沉淀为组件
                  </button>
                )}
                {view.onUndo ? (
                  <UndoTurnButton onUndo={view.onUndo} />
                ) : (
                  <span className="agent-undo-hint">⌘Z 可撤回</span>
                )}
              </div>
            </div>
          )}

          {view.lastRouteInfo && (
            <div
              className="wave-route-banner"
              role="status"
              title={`${view.lastRouteInfo.modelUsed} · ${view.lastRouteInfo.reason}`}
            >
              <Zap size={11} aria-hidden="true" />
              <span>
                {ROUTE_TIER_LABELS[view.lastRouteInfo.tier]} ·{" "}
                {view.lastRouteInfo.reason} ·{" "}
                {compactModelLabel(view.lastRouteInfo.modelUsed)}
              </span>
            </div>
          )}
        </div>
      )}

      {view.error && (
        <p role="alert" className="inline-error">
          {view.error}
        </p>
      )}

      {/* Compact reconnect strip only when mid-chat and disconnected */}
      {!view.isEmptyConversation && view.connection !== "ready" && (
        <div className="agent-reconnect-bar" role="status">
          <span className="agent-reconnect-label">
            <i aria-hidden="true" className="agent-status-dot" />
            {view.connection === "checking"
              ? "正在检测本地服务…"
              : view.connection === "unavailable"
                ? "模型服务暂不可用"
                : "未连接模型"}
          </span>
          {view.connection !== "checking" && (
            <>
              <button type="button" onClick={view.openModelConfig}>
                配置模型
              </button>
              <button
                type="button"
                aria-label="连接模型服务"
                onClick={() => void view.connect()}
              >
                检测连接
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function EnginePicker({ view }: { view: AgentSession["composer"] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => view.setEngineOpen(false);
  useAnchoredPopover({
    open: view.engineOpen,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: "bottom",
    onClose: close,
  });
  useEffect(() => {
    if (view.engineOpen)
      popup.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [view.engineOpen]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="agent-composer-chip wave-composer-pill-btn"
        aria-label="选择设计引擎"
        data-tip="选择设计引擎"
        data-tip-desc="切换内置模型或已安装的本机 CLI"
        data-tip-side="top"
        aria-haspopup="dialog"
        aria-expanded={view.engineOpen}
        aria-controls={view.engineOpen ? id : undefined}
        disabled={view.busy}
        onClick={() => view.setEngineOpen(!view.engineOpen)}
      >
        <Cpu size={12} />
        {view.engineMode === "builtin"
          ? "内置引擎"
          : "本机 CLI · " + view.managedCli}
      </button>
      {view.engineOpen &&
        createPortal(
          <div
            className="harness-engine-menu"
            id={id}
            role="dialog"
            aria-label="设计引擎"
            ref={popup}
            onBlur={(e) => {
              if (
                e.relatedTarget &&
                !e.currentTarget.contains(e.relatedTarget) &&
                e.relatedTarget !== trigger.current
              )
                close();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                close();
                trigger.current?.focus();
              }
            }}
          >
            <button
              type="button"
              aria-pressed={view.engineMode === "builtin"}
              onClick={() => view.chooseEngine()}
            >
              内置引擎
            </button>
            {(view.engineMode === "builtin" || view.managedCli === "codex") && (
              <fieldset className="harness-delivery-options">
                <legend>多页任务</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={view.parallelPages}
                    onChange={view.toggleParallelPages}
                  />{" "}
                  多 Agent
                </label>
                <label>
                  并行上限
                  <select
                    aria-label="并行上限"
                    value={view.parallelPageLimit}
                    onChange={(e) =>
                      view.updateParallelPageLimit(e.target.value)
                    }
                  >
                    {[2, 3, 4].map((count) => (
                      <option key={count} value={count}>
                        {count} 页
                      </option>
                    ))}
                  </select>
                </label>
                <small>首屏通过检查后，分头绘制其余页面。可能增加用量。</small>
                {view.engineMode === "builtin" ? (
                  <>
                    <label>
                      每次任务的生成请求上限
                      <input
                        type="number"
                        aria-label="生成请求上限"
                        min={1}
                        max={100000}
                        step={1}
                        placeholder="自动"
                        value={view.requestCap}
                        onChange={(e) => view.updateRequestCap(e.target.value)}
                      />
                    </label>
                    <small>包含分工与自动续做，不含视觉评审、素材费用。</small>
                  </>
                ) : (
                  <small>
                    子任务使用本机 Codex 的独立只读会话，计入 Codex 额度。
                  </small>
                )}
              </fieldset>
            )}
            {view.cliError ? (
              <p role="alert">{view.cliError}</p>
            ) : (
              !view.detectedClis && <p role="status">正在检查本机 CLI…</p>
            )}
            {view.detectedClis?.map((cli) => (
              <button
                type="button"
                key={cli.id}
                disabled={!cli.installed}
                aria-pressed={
                  view.engineMode === "managed-cli" &&
                  view.managedCli === cli.id
                }
                data-tip={cli.name}
                data-tip-desc={
                  cli.installed ? "使用本机登录的 CLI" : cli.installHint
                }
                data-tip-side="left"
                onClick={() => view.chooseEngine(cli.id)}
              >
                <span>{cli.id === "dsh" ? "DeepSeek dsh" : cli.name}</span>
                <small>{cli.installed ? "已安装" : "未安装"}</small>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

function Composer(view: AgentSession["composer"]) {
  return (
    <div className="agent-composer">
      {!view.localCodex && (
        <div className="harness-mention-options" hidden={!view.picker}>
          {view.picker && <AgentMentionPopover {...view.picker} />}
          {!!view.skills?.length && (
            <select
              aria-label="点名设计技能"
              value=""
              disabled={view.busy}
              onChange={(event) => view.pinSkill(event.target.value)}
            >
              <option value="" disabled>
                点名设计技能…
              </option>
              {view.skills.map((skill) => (
                <option
                  key={skill.id}
                  value={skill.id}
                  disabled={
                    view.activeSkills.includes(skill.id) ||
                    view.activeSkills.length >= 16
                  }
                >
                  {skill.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {!view.localCodex && view.skillError && (
        <p className="agent-config-error" role="status">
          无法载入本轮技能，可在「设计技能」中重试。
        </p>
      )}

      <div className="agent-composer-box">
        {/* Active context tags — only shown when user set constraints or attached refs */}
        {!view.localCodex && view.hasContext && (
          <div className="agent-chips-row agent-composer-context">
            {view.mentions.map((m) => (
              <span key={mentionIdentity(m)} className="agent-mention-chip">
                <MentionKindIcon kind={m.kind} />
                <span className="agent-chip-label">@{m.label}</span>
                <button
                  type="button"
                  className="agent-chip-remove"
                  aria-label={`移除引用 ${m.label}`}
                  data-tip="移除引用"
                  data-tip-side="top"
                  onClick={() => view.removeMention(m)}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
            {view.attachments.map((att, idx) => (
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
                  onClick={() => view.removeAttachment(idx)}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
            {view.activeSkills.length > 0 && (
              <div className="agent-chips-inline" aria-label="本轮已选技能">
                {view.activeSkills.map((id) => (
                  <button
                    type="button"
                    key={id}
                    className="agent-skill-badge"
                    aria-label={"移除本轮技能 " + id}
                    data-tip="移除本轮技能"
                    data-tip-side="top"
                    onClick={() => view.toggleSkill(id)}
                  >
                    <BookOpen size={10} />
                    {view.skills?.find((skill) => skill.id === id)?.name ?? id}
                    <X size={10} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <textarea
          ref={view.composerRef}
          rows={2}
          aria-label="设计需求"
          placeholder={
            view.localCodex
              ? view.singleSelection
                ? "让 Codex 修改当前选区…"
                : view.selectionCount > 1
                  ? "请选择一个图层，或清空选区"
                  : "描述页面、弹窗与成功和失败路径…"
              : view.hasSelection
                ? "告诉 Forma AI 如何调整选中内容…"
                : "描述想设计的页面或交互…"
          }
          value={view.prompt}
          disabled={view.busy}
          onChange={(e) => view.setPrompt(e.target.value)}
          onKeyDown={view.onComposerKeyDown}
        />

        {!view.localCodex &&
          view.webSearchEnabled &&
          view.engineMode === "builtin" &&
          view.searchNote && (
            <div className="harness-search-note" role="status">
              {view.searchNote}{" "}
              <button type="button" onClick={view.openModelConfig}>
                模型设置
              </button>
            </div>
          )}

        <div className="agent-composer-footer agent-composer-actions">
          <div className="agent-composer-tools">
            <CodexSourcePicker
              localCodex={view.localCodex}
              onLocalCodexChange={view.onLocalCodexChange}
              disabled={view.busy}
            />
            {view.switchToParallelCodex && (
              <button
                type="button"
                className="agent-composer-chip wave-composer-pill-btn"
                aria-label="切换到 Codex CLI 多 Agent 直绘"
                data-tip="切换到 Codex CLI 多 Agent 直绘"
                data-tip-desc="下一次发送时直接绘制到画布，可整轮撤回。多页起稿可能增加 Codex 用量。"
                data-tip-side="top"
                disabled={view.busy}
                onClick={view.switchToParallelCodex}
              >
                切换到多 Agent 直绘
              </button>
            )}
            {!view.localCodex && (
              <>
                <EnginePicker view={view} />
                <ParallelPagesButton
                  options={view.canvasEngine}
                  busy={view.busy}
                  exploring={view.effectiveExplorationCount === 3}
                  inPanel
                />
                <button
                  type="button"
                  className={`agent-composer-chip wave-composer-pill-btn ${view.webSearchEnabled ? "is-active" : ""}`}
                  aria-label="联网参考"
                  data-tip="联网参考"
                  data-tip-desc="允许本轮对话检索网页参考"
                  data-tip-side="top"
                  aria-pressed={view.webSearchEnabled}
                  disabled={view.busy}
                  onClick={view.toggleWebSearch}
                >
                  <Globe size={12} />
                  联网参考
                </button>
                <button
                  type="button"
                  className={`icon-btn icon-btn-sm ${view.mentionOpen ? "active" : ""}`}
                  aria-label="引用组件、变量、样式、画板或历史需求"
                  aria-expanded={view.mentionOpen}
                  data-tip="引用设计元素"
                  data-tip-kbd="@"
                  data-tip-desc="引用画布中的组件、样式变量或历史设计"
                  data-tip-side="top"
                  disabled={view.busy}
                  onClick={view.toggleMentions}
                >
                  <AtSign size={13} />
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  aria-label="上传参考图"
                  data-tip="添加参考图"
                  data-tip-desc={
                    view.connection !== "ready"
                      ? "连接支持识图的模型后可上传参考图"
                      : view.supportsVision
                        ? "上传界面截图或草图供 AI 参考（最多 3 张）"
                        : "当前模型未开启识图，可在模型设置中调整"
                  }
                  data-tip-side="top"
                  disabled={
                    view.busy ||
                    view.connection !== "ready" ||
                    !view.supportsVision ||
                    view.attachments.length >= 3
                  }
                  onClick={() => view.fileInputRef.current?.click()}
                >
                  <ImagePlus size={13} />
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  aria-label="截图或草图逆向重构"
                  data-tip="截图 / 草图逆向重构"
                  data-tip-desc="导入竞品截图或手绘草图，按目标组件库重构为可编辑原生图层"
                  data-tip-side="top"
                  disabled={view.busy}
                  onClick={() => view.onOpenSketchReconstruct?.()}
                >
                  <ScanLine size={13} />
                </button>

                <label
                  className="agent-composer-lib-pill"
                  data-tip="目标组件库"
                  data-tip-side="top"
                >
                  <Package size={12} aria-hidden="true" />
                  <select
                    aria-label="目标组件库"
                    value={view.selectedLibraryId}
                    disabled={view.busy}
                    onChange={(event) => view.chooseLibrary(event.target.value)}
                  >
                    <option value="">自动匹配</option>
                    {view.libraries.map((lib) => (
                      <option key={lib.id} value={lib.id}>
                        {lib.name}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className={`wave-composer-pill-btn ${view.effectiveExplorationCount === 3 ? "is-active" : ""}`}
                  aria-pressed={view.effectiveExplorationCount === 3}
                  aria-label="3方案并排探索"
                  disabled={view.busy || view.hasSelection}
                  data-tip="1 Prompt 并排探索 3 套方案"
                  data-tip-desc="同时生成极简、专业高密与品牌张力 3 个方向供画布对比选用"
                  data-tip-side="top"
                  onClick={() =>
                    view.setExplorationCount(
                      view.explorationCount === 3 ? 1 : 3,
                    )
                  }
                >
                  <Columns3 size={12} aria-hidden="true" />
                  <span>3方案</span>
                </button>

                {view.engineMode === "builtin" && (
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
                      value={view.routingPreference}
                      disabled={view.busy}
                      onChange={(ev) =>
                        view.setRoutingPreference(
                          ev.target.value as "" | RoutingPreference,
                        )
                      }
                    >
                      <option value="">
                        {view.activeProfile?.routingPreference
                          ? `遵循配置 (${ROUTING_PREF_LABELS[view.activeProfile.routingPreference]})`
                          : "遵循配置"}
                      </option>
                      <option value="auto">智能路由</option>
                      <option value="fast">极速</option>
                      <option value="flagship">旗舰</option>
                    </select>
                  </label>
                )}
              </>
            )}
            <input
              ref={view.fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
              onChange={(ev) => {
                void view.handleAddImages(ev.currentTarget.files);
                ev.currentTarget.value = "";
              }}
            />
          </div>

          <div className="agent-composer-submit-group">
            {view.connection === "ready" &&
              !view.localCodex &&
              view.engineMode === "builtin" &&
              view.activeProfile && (
                <div
                  className="agent-model-pill"
                  data-tip={view.activeModelSummary}
                  data-tip-side="top"
                >
                  <span
                    className="agent-status-dot is-ready"
                    aria-hidden="true"
                    style={
                      view.profileBadge
                        ? { background: view.profileBadge.accent }
                        : undefined
                    }
                  />
                  <select
                    aria-label="切换当前模型"
                    value={view.activeProfile.selectedModel}
                    disabled={
                      view.busy ||
                      view.switchingModel ||
                      view.activeProfile.source === "env"
                    }
                    onChange={(ev) =>
                      void view.handleModelSwitch(ev.target.value)
                    }
                  >
                    {view.activeModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {compactModelLabel(m.id, m.label)}
                        {m.recommended ? " ★" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

            {view.busy ? (
              <button
                type="button"
                className="agent-stop-circle"
                aria-label="停止生成"
                data-tip="停止生成"
                data-tip-side="top"
                onClick={() => view.cancelChat(true)}
              >
                <Square size={10} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                className="agent-send-circle"
                aria-label="生成设计"
                data-tip={
                  view.connection !== "ready"
                    ? "请先连接模型"
                    : view.prompt.trim()
                      ? "发送"
                      : "请输入设计需求"
                }
                data-tip-kbd={view.connection === "ready" ? "↵" : undefined}
                data-tip-side="top"
                disabled={
                  (view.localCodex && view.selectionCount > 1) ||
                  view.lifetimeInvalid ||
                  !view.prompt.trim() ||
                  view.connection !== "ready"
                }
                onClick={view.submit}
              >
                <ArrowUp size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
