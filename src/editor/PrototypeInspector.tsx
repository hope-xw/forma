import { onDetailsToggle } from "./react-events";
import {
  useAddInteraction,
  usePrototypeInspector,
  useRuleEditor,
  type AddInteractionProps,
  type PrototypeInspectorProps,
  type RuleEditorProps,
} from "./usePrototypeInspector";

import "./prototype-inspector.css";
import {
  LocateFixed,
  MoveUp,
  MoveDown,
  Minus,
  Plus,
  ChevronRight,
  Trash2,
  Variable,
} from "./icons";
import {
  isSceneFrame,
  type Interaction,
  type PrototypeAction,
} from "../domain/prototype";

import { DraftNumberInput } from "./GridTracks";
import {
  ValueField,
  PrototypeComposer,
  TargetOptions,
} from "./PrototypeComposer";
import { labels, triggerName } from "./prototype-catalog";

export function PrototypeInspector(props: PrototypeInspectorProps) {
  const {
    selectVariant,
    returnToOrigin,
    changeVariantTrigger,
    finishFlowName,
    handleFlowNameKey,
    e,
    openVariables,
    origin,
    activePage,
    reveal,
    node,
    activeById,
    locate,
    flows,
    catalog,
    rule,
    change,
    states,
    extraRules,
    previewBlocked,
    disabled,
    patch,
    updateExtraRules,
    patchExtra,
    drafting,
    openDraft,
    flowsOpen,
    setFlowsOpen,
    selectedIssues,
  } = usePrototypeInspector(props);

  return (
    <div className="page-inspector prototype-panel">
      {origin?.file === e.doc.id && (
        <button
          disabled={previewBlocked && origin.page !== activePage}
          onClick={returnToOrigin}
        >
          返回连线来源
        </button>
      )}
      {flows.length > 0 && (
        <section className="prototype-flows">
          <details
            className="advanced-properties"
            open={flowsOpen ?? !node}
            onToggle={onDetailsToggle(setFlowsOpen)}
          >
            <summary>全部流程起点 · {flows.length}</summary>
            {flows.map(({ group, board }) => (
              <button
                key={group.id + ":" + board.id}
                disabled={previewBlocked && group.id !== activePage}
                className="local-style-row"
                aria-current={board.id === node?.id ? "location" : undefined}
                data-tip="定位流程起点"
                data-tip-desc={group.name + " / " + board.name}
                onClick={() => reveal(group.id, board.id)}
              >
                <LocateFixed size={14} />
                <span className="truncate">{board.interaction!.flow}</span>
                {group.id !== activePage && (
                  <small className="truncate">{group.name}</small>
                )}
              </button>
            ))}
          </details>
        </section>
      )}
      {node && catalog ? (
        <fieldset
          aria-label={node.name + "的原型设置"}
          key={JSON.stringify([e.doc.id, activePage, node.id])}
        >
          <section className="prototype-settings">
            <div className="section-title">
              <span className="truncate" title={node.name}>
                {node.name}
              </span>
              {node.hidden && <small>已隐藏</small>}
              {disabled && (
                <small>{previewBlocked ? "预览中" : "已锁定"}</small>
              )}
            </div>
            {(node.type === "section" || node.type === "slice") && (
              <small>
                {node.type === "section" ? "分区" : "切片"}
                不参与原型播放。请选择画板或画板内的图层设置交互。
              </small>
            )}
            {isSceneFrame(node, activeById) && (
              <label className="prototype-field">
                流程起点
                <input
                  aria-label="流程名称"
                  key={node.id + rule.flow}
                  defaultValue={rule.flow ?? ""}
                  placeholder="输入流程名称"
                  maxLength={100}
                  disabled={disabled}
                  onBlur={finishFlowName}
                  onKeyDown={handleFlowNameKey}
                />
              </label>
            )}
            {node.type === "frame" && (
              <label className="prototype-field">
                溢出滚动
                <select
                  aria-label="溢出滚动"
                  disabled={disabled}
                  value={rule.scroll ?? ""}
                  onChange={(ev) =>
                    patch({
                      scroll:
                        (ev.target.value as Interaction["scroll"]) || undefined,
                    })
                  }
                >
                  <option value="">无</option>
                  <option value="vertical">垂直</option>
                  <option value="horizontal">水平</option>
                  <option value="both">双向</option>
                </select>
              </label>
            )}
          </section>
          {change && (
            <section className="prototype-settings">
              <div className="section-title">切换组件状态</div>
              <label className="prototype-field">
                触发
                <select
                  aria-label="组件状态触发方式"
                  value={change.disabled ? "none" : change.trigger}
                  disabled={disabled}
                  onChange={changeVariantTrigger}
                >
                  <option value="hover">悬停时，移出恢复</option>
                  <option value="click">点击时</option>
                  <option value="none">停用</option>
                </select>
              </label>
              <label className="prototype-field">
                切换到
                <select
                  aria-label="目标组件状态"
                  value={change.to.variantId}
                  disabled={disabled || change.disabled}
                  onChange={(event) => selectVariant(event.target.value)}
                >
                  {states.map(({ name, ref }) => (
                    <option key={ref.variantId} value={ref.variantId}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}
          {[rule, ...extraRules].map((item, index) => (
            <RuleEditor
              key={node.id + ":" + index}
              editor={e}
              node={node}
              rule={item}
              number={index ? index + 1 : undefined}
              patch={index ? (p) => patchExtra(index - 1, p) : patch}
              disabled={disabled}
              catalog={catalog}
              creating={
                drafting === index + "/actions"
                  ? "actions"
                  : drafting === index + "/otherwise"
                    ? "otherwise"
                    : null
              }
              setCreating={(key) => openDraft(key ? index + "/" + key : null)}
              locate={locate}
              openVariables={openVariables}
              remove={() =>
                updateExtraRules(extraRules.filter((_, j) => j !== index - 1))
              }
            />
          ))}
          <AddInteraction
            catalog={catalog}
            creating={drafting === "extra"}
            setCreating={(flag) => openDraft(flag ? "extra" : null)}
            disabled={disabled || extraRules.length >= 16}
            add={(interaction) =>
              updateExtraRules([...extraRules, interaction])
            }
          />
        </fieldset>
      ) : (
        <section className="prototype-empty">
          {e.selected.length > 1
            ? "一次只能编辑一个图层"
            : "选择图层以设置交互"}
        </section>
      )}
      {[...new Set(selectedIssues)].map((issue, i) => (
        <p key={i} role="status">
          {issue.replace(/缺少变量 .+$/, "变量已删除，请重新选择变量")}
        </p>
      ))}
    </div>
  );
}

function AddInteraction(props: AddInteractionProps) {
  const {
    cancelNewInteraction,
    submitInteraction,
    catalog,
    disabled,
    creating,
    setCreating,
    section,
    count,
  } = useAddInteraction(props);

  return (
    <section ref={section}>
      {creating && !disabled ? (
        <PrototypeComposer
          catalog={catalog}
          createRule
          cancel={cancelNewInteraction}
          submit={submitInteraction}
        />
      ) : (
        <button
          type="button"
          className="prototype-add"
          aria-label="添加交互"
          disabled={disabled}
          onClick={() => setCreating(true)}
        >
          <Plus size={14} />
          添加交互
        </button>
      )}
      {count >= 16 && <small>最多添加 16 条附加交互</small>}
    </section>
  );
}

function RuleEditor(props: RuleEditorProps) {
  const { e, node, state, actions, refs } = useRuleEditor(props);

  function sequence(key: "actions" | "otherwise") {
    const {
      toggleList,
      openComposer,
      cancelComposer,
      appendAction,
      changeKind,
      removeAction,
      saveLink,
      editLink,
      selectTarget,
      changeTransition,
      changeDuration,
      changeDirection,
      changeEasing,
      changeScroll,
      changeOverlayPosition,
      changeVariableType,
      changeVariable,
      changeValue,
      list,
      hidden,
      branch,
      addLabel,
      reorder,
    } = actions.sequenceActions(key);
    return (
      <div
        role="group"
        aria-label={actions.label(branch)}
        className="prototype-sequence"
        data-branch={key}
      >
        <div className="section-title">
          {list.length > 1 ? (
            <button
              type="button"
              className="prototype-disclosure"
              aria-expanded={!hidden}
              onClick={toggleList}
            >
              <ChevronRight size={14} />
              {branch} · {list.length}
            </button>
          ) : (
            branch
          )}
          <button
            type="button"
            className="prototype-add-action icon-btn icon-btn-sm"
            aria-label={addLabel}
            data-tip={branch === "动作" ? "添加动作" : `${branch} · 添加动作`}
            disabled={
              state.disabled || list.length >= 64 || state.invalidTrigger
            }
            aria-expanded={state.creating === key}
            onClick={openComposer}
          >
            <Plus size={14} />
          </button>
        </div>
        {list.length >= 64 && <small>每个分支最多设置 64 个动作</small>}
        {state.creating === key &&
          !state.disabled &&
          !hidden &&
          !state.invalidTrigger && (
            <PrototypeComposer
              key={key}
              catalog={state.catalog}
              cancel={cancelComposer}
              submit={appendAction}
            />
          )}
        {!hidden &&
          list.map((a, i) => (
            <div
              key={key + ":" + state.version[key] + ":" + i}
              role="group"
              aria-label={`${branch} ${i + 1}`}
              className="prototype-action"
              data-action-index={i}
            >
              <div className="prototype-row prototype-action-type">
                {list.length > 1 && (
                  <small className="prototype-index">{i + 1}</small>
                )}
                <select
                  disabled={state.disabled}
                  aria-label={actions.label("动作类型")}
                  value={a.kind}
                  onChange={(ev) => changeKind(i, a, ev)}
                >
                  {Object.entries(labels).map(([k, name]) => (
                    <option
                      key={k}
                      value={k}
                      disabled={
                        !state.catalog.available.includes(
                          k as PrototypeAction["kind"],
                        )
                      }
                    >
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  aria-label={actions.label("上移动作")}
                  className="icon-btn icon-btn-sm"
                  data-tip="上移动作"
                  disabled={state.disabled || i === 0}
                  onClick={(ev) => reorder(ev, i, i - 1)}
                >
                  <MoveUp size={13} />
                </button>
                <button
                  aria-label={actions.label("下移动作")}
                  className="icon-btn icon-btn-sm"
                  data-tip="下移动作"
                  disabled={state.disabled || i === list.length - 1}
                  onClick={(ev) => reorder(ev, i, i + 1)}
                >
                  <MoveDown size={13} />
                </button>
                <button
                  disabled={state.disabled}
                  aria-label={
                    state.number ? `删除交互 ${state.number} 动作` : "删除动作"
                  }
                  className="icon-btn icon-btn-sm"
                  data-tip="删除动作"
                  onClick={(ev) => removeAction(i, ev)}
                >
                  <Minus size={13} />
                </button>
              </div>
              {a.kind === "openLink" && (
                <label className="prototype-field">
                  链接
                  <input
                    disabled={state.disabled}
                    aria-label={actions.label("链接地址")}
                    type="url"
                    placeholder="https://example.com"
                    key={node.id + ":" + a.url}
                    defaultValue={a.url}
                    onBlur={(ev) => saveLink(i, a, ev)}
                    onKeyDown={(ev) => editLink(a, ev)}
                  />
                </label>
              )}
              {"target" in a && (
                <div className="prototype-row prototype-field">
                  目标
                  <select
                    disabled={state.disabled}
                    aria-label={actions.label("动作目标")}
                    value={a.target}
                    onChange={(ev) => selectTarget(i, a, ev)}
                  >
                    {!(
                      a.kind === "overlay" || a.kind === "navigate"
                        ? state.targetBoards
                        : a.kind === "control"
                          ? state.controls
                          : e.doc.nodes
                    ).some((n) => n.id === a.target) && (
                      <option value={a.target} disabled>
                        {state.catalog.byId.has(a.target) ||
                        e.doc.pages?.some((p) =>
                          p.nodes?.some((item) => item.id === a.target),
                        )
                          ? "目标不可用"
                          : "目标已删除"}
                      </option>
                    )}
                    <TargetOptions catalog={state.catalog} kind={a.kind} />
                  </select>
                  {(a.kind === "navigate" || a.kind === "overlay") && node && (
                    <button
                      className="icon-btn icon-btn-sm"
                      aria-label={actions.label("定位目标画板")}
                      data-tip="定位目标画板"
                      data-tip-desc="在设计画布中查看连线目标"
                      disabled={
                        !state.targetBoards.some((b) => b.id === a.target) ||
                        (Boolean(
                          e.previewRef?.current && e.doc !== e.committed,
                        ) &&
                          !state.boardGroups[0].nodes.some(
                            (b) => b.id === a.target,
                          ))
                      }
                      onClick={() => actions.locate(a.target)}
                    >
                      <LocateFixed size={13} />
                    </button>
                  )}
                </div>
              )}
              {(a.kind === "navigate" || a.kind === "overlay") && (
                <>
                  <div className="prototype-row prototype-field">
                    转场
                    <select
                      disabled={state.disabled}
                      aria-label={actions.label("转场动画")}
                      value={a.transition?.type ?? "instant"}
                      onChange={(ev) => changeTransition(i, a, ev)}
                    >
                      <option value="instant">瞬间切换</option>
                      <option value="dissolve">溶解淡入</option>
                      <option value="smart-animate">智能动画</option>
                      <option value="move-in">移入</option>
                      <option value="push">推入</option>
                      <option value="slide-in">滑入</option>
                    </select>
                    {a.transition && a.transition.type !== "instant" && (
                      <label className="prototype-duration property-field">
                        <DraftNumberInput
                          feedback="inline"
                          disabled={state.disabled}
                          aria-label={actions.label("转场时长毫秒")}
                          min={0}
                          max={5000}
                          value={a.transition.duration ?? 300}
                          onCommit={(duration) =>
                            changeDuration(i, a, duration)
                          }
                        />
                        <small aria-hidden="true">ms</small>
                      </label>
                    )}
                  </div>
                  {a.transition && a.transition.type !== "instant" && (
                    <div className="prototype-row prototype-field prototype-motion">
                      动效
                      {!["smart-animate", "dissolve"].includes(
                        a.transition.type,
                      ) && (
                        <select
                          disabled={state.disabled}
                          aria-label={actions.label("转场方向")}
                          value={a.transition.direction ?? "left"}
                          onChange={(ev) => changeDirection(i, a, ev)}
                        >
                          <option value="left">向左</option>
                          <option value="right">向右</option>
                          <option value="top">向上</option>
                          <option value="bottom">向下</option>
                        </select>
                      )}
                      <select
                        disabled={state.disabled}
                        aria-label={actions.label("缓动曲线")}
                        value={a.transition.easing ?? "ease-out"}
                        onChange={(ev) => changeEasing(i, a, ev)}
                      >
                        <option value="ease-out">缓出</option>
                        <option value="ease-in-out">缓入缓出</option>
                        <option value="linear">线性</option>
                      </select>
                    </div>
                  )}
                </>
              )}
              {a.kind === "navigate" && (
                <label className="prototype-check">
                  <input
                    aria-label={actions.label("重置目标滚动位置")}
                    disabled={state.disabled}
                    type="checkbox"
                    checked={!!a.resetScroll}
                    onChange={(ev) => changeScroll(i, a, ev)}
                  />
                  重置目标滚动位置
                </label>
              )}
              {a.kind === "overlay" && (
                <label className="prototype-field">
                  浮层位置
                  <select
                    disabled={state.disabled}
                    aria-label={actions.label("浮层位置")}
                    value={a.position}
                    onChange={(ev) => changeOverlayPosition(i, a, ev)}
                  >
                    <option value="center">居中</option>
                    <option value="bottom">底部</option>
                  </select>
                </label>
              )}
              {a.kind === "set" && (
                <label className="prototype-field">
                  赋值类型
                  <select
                    disabled={state.disabled}
                    aria-label={actions.label("赋值类型")}
                    value={actions.setType(a)}
                    onChange={(ev) => changeVariableType(i, a, ev)}
                  >
                    {[...new Set(state.vars.map((v) => v.type))].map((type) => (
                      <option key={type} value={type}>
                        {
                          {
                            color: "颜色",
                            string: "文本",
                            number: "数值",
                            boolean: "布尔",
                          }[type]
                        }
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {"variable" in a && (
                <label className="prototype-field">
                  目标变量
                  <select
                    disabled={state.disabled}
                    aria-label={actions.label("目标变量")}
                    value={a.variable}
                    onChange={(ev) => changeVariable(i, a, ev)}
                  >
                    {state.system?.variables[a.variable]?.type !==
                      actions.variableType(a) && (
                      <option value={a.variable} disabled>
                        {a.kind === "input" &&
                        node.control?.kind === "button" &&
                        state.system?.variables[a.variable]?.type ===
                          typeof node.control.value
                          ? state.catalog.variableName(
                              state.system.variables[a.variable],
                            ) + "（旧绑定）"
                          : "变量不可用"}
                      </option>
                    )}
                    {state.vars
                      .filter((v) => v.type === actions.variableType(a))
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {state.catalog.variableName(v)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {a.kind === "input" &&
                node.control?.kind === "button" &&
                state.system?.variables[a.variable]?.type ===
                  typeof node.control.value &&
                typeof node.control.value !== "boolean" && (
                  <small>
                    旧绑定仍写入按钮原值「{String(node.control.value)}
                    」。改选布尔变量后写入「真」。
                  </small>
                )}
              {"value" in a && (
                <div className="prototype-field">
                  值
                  <ValueField
                    disabled={state.disabled}
                    key={JSON.stringify([
                      a.kind,
                      a.kind === "control" ? a.target : a.variable,
                      a.value,
                    ])}
                    control={
                      a.kind === "control"
                        ? state.catalog.byId.get(a.target)?.control
                        : undefined
                    }
                    value={a.value}
                    colorLabel={
                      "variable" in a &&
                      state.system?.variables[a.variable]?.type === "color"
                        ? actions.label("赋值")
                        : undefined
                    }
                    onChange={(value) => changeValue(i, a, value)}
                  />
                </div>
              )}
            </div>
          ))}
      </div>
    );
  }
  return (
    <section
      ref={refs.section}
      data-extra-rule={state.number ? state.number - 2 : undefined}
      className="prototype-rule"
    >
      <div className="section-title">
        <button
          type="button"
          className="prototype-disclosure"
          aria-expanded={!state.collapsed}
          aria-label={state.heading}
          title={state.collapsed ? state.summary : undefined}
          onClick={actions.toggleDetails}
        >
          <ChevronRight size={14} />
          {state.heading}
        </button>
        {state.number ? (
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={state.disabled}
            aria-label={"删除交互 " + state.number}
            data-tip="删除此交互"
            onClick={actions.requestDelete}
          >
            <Trash2 size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={state.disabled}
            aria-label="管理原型变量"
            data-tip="管理原型变量"
            data-tip-desc="创建变量，用于条件判断或赋值"
            onClick={actions.showVariables}
          >
            <Variable size={14} />
          </button>
        )}
      </div>
      {state.deleting === state.rule && !state.disabled && (
        <div className="prototype-confirm" onKeyDown={actions.handleDeleteKeys}>
          <span role="status">
            将删除「{state.heading}」中的 {state.length} 个动作，确认继续？
          </span>
          <button type="button" autoFocus onClick={actions.cancelDelete}>
            取消
          </button>
          <button type="button" className="danger" onClick={actions.deleteRule}>
            确认删除
          </button>
        </div>
      )}
      {state.collapsed ? (
        <button
          type="button"
          className="prototype-summary"
          title={state.summary}
          onClick={actions.expandDetails}
        >
          {state.summary}
        </button>
      ) : (
        <>
          <div className="prototype-settings">
            <div className="prototype-row prototype-field">
              触发方式
              <select
                aria-label={actions.label("触发方式")}
                disabled={state.disabled}
                className="prototype-trigger"
                value={state.rule.trigger ?? "click"}
                onChange={actions.changeTrigger}
              >
                <option value="click" disabled={state.progress}>
                  {state.invalidTrigger
                    ? "选择触发方式"
                    : triggerName(node, "click")}
                </option>
                <option value="hover">悬停时</option>
                <option value="delay">延迟后</option>
              </select>
              {state.rule.trigger === "delay" && (
                <label className="prototype-duration property-field">
                  <DraftNumberInput
                    feedback="inline"
                    aria-label={actions.label("延迟毫秒")}
                    disabled={state.disabled}
                    min={0}
                    max={60000}
                    step={1}
                    value={state.rule.delayMs ?? 1000}
                    onCommit={actions.changeDelay}
                  />
                  <small aria-hidden="true">ms</small>
                </label>
              )}
            </div>
            {state.invalidTrigger && (
              <small>进度条为只读控件，可使用悬停或延迟触发。</small>
            )}
            <label className="prototype-field">
              变量条件
              <select
                disabled={
                  state.disabled ||
                  (!state.vars.length && !state.rule.condition)
                }
                aria-label={actions.label("条件变量")}
                value={state.rule.condition?.variable ?? ""}
                onChange={actions.changeCondition}
              >
                <option value="">
                  {!state.vars.length && !state.rule.condition
                    ? "暂无变量"
                    : "无"}
                </option>
                {state.rule.condition &&
                  !state.vars.some(
                    (v) => v.id === state.rule.condition?.variable,
                  ) && (
                    <option value={state.rule.condition.variable} disabled>
                      变量已删除
                    </option>
                  )}
                {state.vars.map((v) => (
                  <option key={v.id} value={v.id}>
                    {state.catalog.variableName(v)}
                  </option>
                ))}
              </select>
            </label>
            {state.rule.condition && (
              <div className="prototype-row prototype-test">
                <select
                  disabled={state.disabled}
                  aria-label={actions.label("比较方式")}
                  value={state.rule.condition.operator}
                  onChange={actions.changeOperator}
                >
                  <option value="equals">等于</option>
                  <option value="different">不等于</option>
                  {typeof state.rule.condition.value === "number" && (
                    <>
                      <option value="greater">大于</option>
                      <option value="less">小于</option>
                    </>
                  )}
                </select>
                <ValueField
                  disabled={state.disabled}
                  key={JSON.stringify([
                    state.rule.condition.variable,
                    state.rule.condition.value,
                  ])}
                  value={state.rule.condition.value}
                  colorLabel={
                    state.system?.variables[state.rule.condition.variable]
                      ?.type === "color"
                      ? actions.label("条件")
                      : undefined
                  }
                  onChange={actions.changeComparedValue}
                />
              </div>
            )}
            <label className="prototype-check">
              <input
                aria-label={actions.label("需要联网")}
                type="checkbox"
                disabled={state.disabled}
                checked={!!state.rule.requiresOnline}
                onChange={actions.toggleRequiresOnline}
              />
              需要联网
            </label>
            {state.rule.condition && state.rule.requiresOnline && (
              <small>需联网且满足变量条件，否则执行备用动作。</small>
            )}
            {state.pendingRemoval?.rule === state.rule && !state.disabled && (
              <div
                className="prototype-confirm"
                onKeyDown={actions.handleRemoveKeys}
              >
                <span role="status">
                  取消条件将一并删除 {state.rule.otherwise?.length} 个备用动作。
                </span>
                <button
                  type="button"
                  autoFocus
                  onClick={actions.closeConfirmation}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={actions.confirmRemoval}
                >
                  确认删除
                </button>
              </div>
            )}
          </div>
          {sequence("actions")}
          {(state.rule.condition ||
            state.rule.requiresOnline ||
            !!state.rule.otherwise?.length) &&
            sequence("otherwise")}
        </>
      )}
    </section>
  );
}
