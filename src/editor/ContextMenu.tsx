import { onBackdrop } from "./react-events";
import {
  useContextMenu,
  groups,
  type ContextMenuProps,
} from "./useContextMenu";
import { ChevronRight, Layers, Check } from "./icons";
import { editActions, type ActionId } from "./actions";

export { type ContextMenuProps } from "./useContextMenu";

export function ContextMenu(props: ContextMenuProps) {
  const { e, nodes, state, actions, refs } = useContextMenu(props);
  const { masterRef } = refs;

  const command = (id: ActionId) => {
    const item = editActions.find((action) => action.id === id)!;
    return (
      <button
        key={id}
        role="menuitem"
        disabled={!actions.allowed(id)}
        onMouseEnter={actions.hoverCommand}
        onClick={() => actions.chooseCommand(id)}
      >
        <span>{actions.labelFor(id, item.label)}</span>
        {item.shortcut && <kbd>{item.shortcut}</kbd>}
      </button>
    );
  };

  return (
    <div
      className="context-backdrop"
      onPointerDown={onBackdrop(actions.close)}
      onContextMenu={actions.dismissBackdrop}
    >
      <div
        className="action-menu compact-context"
        ref={refs.surface}
        role="menu"
        aria-label={state.openGroup ?? "编辑菜单"}
        onKeyDown={actions.handleMenuKeys}
      >
        {(nodes.length
          ? (["cut", "copy", "paste", "duplicate"] as const)
          : (["paste", "pasteHere", "selectAll", "undo", "redo"] as const)
        ).map(command)}
        <hr />
        {nodes.length > 0 &&
          actions.onEditWithAgent &&
          !e.devMode &&
          !e.hasPreview &&
          !state.locked &&
          !state.inside && (
            <button
              type="button"
              role="menuitem"
              onMouseEnter={() => actions.setOpenGroup(null)}
              onClick={actions.editWithAgent}
            >
              <span>用 AI 优化选区</span>
              <kbd>⌘↵</kbd>
            </button>
          )}
        {nodes.length > 0 && (
          <button
            role="menuitem"
            data-category="复制为"
            aria-haspopup="menu"
            aria-expanded={state.openGroup === "复制为"}
            onMouseEnter={actions.showSubmenu("复制为")}
            onClick={actions.showSubmenu("复制为", true)}
          >
            <span>复制为</span>
            <ChevronRight size={14} />
          </button>
        )}
        {state.categories
          .filter((name) => groups[name].some(actions.allowed))
          .map((name) => (
            <button
              key={name}
              role="menuitem"
              data-category={name}
              aria-haspopup="menu"
              aria-expanded={state.openGroup === name}
              onMouseEnter={actions.showSubmenu(name)}
              onClick={actions.showSubmenu(name, true)}
            >
              <span>{name}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        {props.onPlugins && nodes.length > 0 && (
          <button
            role="menuitem"
            onMouseEnter={actions.leaveGroup}
            onClick={actions.openPlugins}
          >
            <span>插件…</span>
          </button>
        )}
        {nodes.length > 0 && (
          <>
            <button
              role="menuitem"
              disabled={!actions.allowed("wrapSection")}
              onMouseEnter={actions.leaveGroup}
              onClick={actions.handleWrapSection}
            >
              <span>包裹为画布分区</span>
            </button>
            <button
              role="menuitem"
              onMouseEnter={actions.leaveGroup}
              onClick={actions.handleSelectMatching}
            >
              <span>选择匹配图层</span>
              <kbd>⌥⌘A</kbd>
            </button>
            {actions.allowed("toggleDevStatus") && (
              <button
                role="menuitem"
                onMouseEnter={actions.leaveGroup}
                onClick={actions.handleToggleDevStatus}
              >
                <span>
                  {state.allDevReady
                    ? "取消待开发标记"
                    : "标记为待开发 (Ready for dev)"}
                </span>
              </button>
            )}
            {!e.devMode && nodes.length === 1 && actions.onDropPinAtNode && (
              <button
                type="button"
                role="menuitem"
                aria-label="钉图钉局部批改 (Touch Edit)"
                data-tip="钉图钉局部批改"
                data-tip-desc="在所选图层上落点并输入局部修改指令"
                data-tip-side="right"
                onMouseEnter={actions.leaveGroup}
                onClick={actions.pinSelection}
              >
                <span>钉图钉局部批改 (Touch Edit)</span>
              </button>
            )}
            {!e.devMode &&
              nodes.length === 1 &&
              actions.onOpenSketchReconstruct && (
                <button
                  type="button"
                  role="menuitem"
                  aria-label="截图 / 草图逆向重构"
                  data-tip="截图 / 草图逆向重构"
                  data-tip-desc="上传线框草图或参考截图并智能重构为可编辑矢量图层"
                  data-tip-side="right"
                  onMouseEnter={actions.leaveGroup}
                  onClick={actions.reconstructSelection}
                >
                  <span>截图 / 草图逆向重构…</span>
                </button>
              )}
          </>
        )}
        {!!state.position.layers && state.position.layers.length > 1 && (
          <button
            role="menuitem"
            data-category="选择重叠图层"
            aria-haspopup="menu"
            aria-expanded={state.openGroup === "选择重叠图层"}
            onMouseEnter={actions.showSubmenu("选择重叠图层")}
            onClick={actions.showSubmenu("选择重叠图层", true)}
          >
            <span>选择重叠图层</span>
            <ChevronRight size={14} />
          </button>
        )}
        {nodes.length > 0 && (
          <>
            <hr />
            {state.singleInstance && (
              <>
                {masterRef && (
                  <button role="menuitem" onClick={actions.selectMaster}>
                    <span>定位到主组件</span>
                  </button>
                )}
                <button
                  disabled={e.devMode}
                  role="menuitem"
                  onClick={actions.resetInstanceOverrides}
                >
                  <span>重置实例覆盖</span>
                </button>
                <button
                  disabled={e.devMode}
                  role="menuitem"
                  onClick={actions.detachSelection}
                >
                  <span>分离组件实例</span>
                  <kbd>⌥ ⌘ B</kbd>
                </button>
              </>
            )}
            {command("delete")}
          </>
        )}
        {state.openGroup && state.subPos && (
          <div
            ref={refs.submenuRef}
            className="context-cascade-submenu"
            style={{ left: state.subPos.left, top: state.subPos.top }}
          >
            {state.openGroup === "选择重叠图层" ? (
              state.position.layers?.map((id) => {
                const n = e.doc.nodes.find((n) => n.id === id);
                return (
                  n && (
                    <button
                      key={id}
                      role="menuitem"
                      aria-label={"选取 " + n.name}
                      onClick={() => actions.selectLayer(id)}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          minWidth: 0,
                        }}
                      >
                        <Layers size={12} />
                        <span className="truncate">{n.name}</span>
                      </span>
                      {e.selection.includes(id) && <Check size={12} />}
                    </button>
                  )
                );
              })
            ) : state.openGroup === "复制为" ? (
              <>
                <button
                  role="menuitem"
                  disabled={!nodes.length}
                  onClick={actions.copyCss}
                >
                  <span>复制 CSS</span>
                </button>
                <button
                  role="menuitem"
                  disabled={!nodes.length}
                  onClick={actions.copySvg}
                >
                  <span>复制 SVG</span>
                </button>
                <hr />
                {command("copyStyle")}
                {command("pasteStyle")}
              </>
            ) : (
              <>
                {groups[state.openGroup].filter(actions.allowed).map(command)}
                {state.openGroup === "组织" &&
                  nodes.length === 1 &&
                  actions.allowed("createComponent") &&
                  actions.onPromoteModule && (
                    <button role="menuitem" onClick={actions.promoteSelection}>
                      沉淀为组件库模块…
                    </button>
                  )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
