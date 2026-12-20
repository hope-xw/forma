import { onBackdrop } from "./react-events";
import {
  usePromoteModuleModal,
  type PromoteModuleModalProps,
} from "./usePromoteModuleModal";
import { X } from "./icons";
import { NEW_PROJECT_LIBRARY_TARGET } from "../domain/library-promotion";

export { type PromoteModuleModalProps } from "./usePromoteModuleModal";

export function PromoteModuleModal(props: PromoteModuleModalProps) {
  const {
    clearPendingAttempt,
    fileLifetimeInvalid,
    activeProject,
    source,
    setup,
    target,
    setTarget,
    busy,
    committed,
    workspaceOnly,
    error,
    dismiss,
    ref,
    derivedId,
    submit,
  } = usePromoteModuleModal(props);

  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(dismiss)}>
      <div
        className="promote-modal"
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="沉淀为组件库模块"
      >
        <div className="panel-heading">
          <strong>沉淀为组件库模块</strong>
          <button
            className="icon-btn icon-btn-sm"
            aria-label="关闭沉淀弹窗"
            data-tip="关闭"
            data-tip-side="bottom"
            data-tip-kbd="Esc"
            disabled={busy}
            onClick={dismiss}
          >
            <X size={16} />
          </button>
        </div>
        {fileLifetimeInvalid ? (
          <p className="file-browser-notice" role="alert">
            {error || "当前文件已在其他窗口删除或替换，请重新打开文件"}
          </p>
        ) : setup ? (
          <form
            className="promote-form"
            onSubmit={submit}
            onChange={clearPendingAttempt}
          >
            <div className="promote-scroll">
              <fieldset disabled={busy || !!committed || workspaceOnly}>
                <label>
                  组件名称
                  <input
                    name="componentName"
                    required
                    maxLength={120}
                    defaultValue={setup.defaults.componentName.slice(0, 120)}
                  />
                </label>
                <label>
                  目标组件库
                  <select
                    aria-label="目标组件库"
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                  >
                    {!setup.libraries.some((lib) => lib.id === derivedId) && (
                      <option value={NEW_PROJECT_LIBRARY_TARGET}>
                        {source.projectId
                          ? "新建项目衍生库"
                          : "新建自定义模块库"}
                        （{setup.defaults.suggestedNewLibraryName}）
                      </option>
                    )}
                    {setup.libraries.map((lib) => (
                      <option key={lib.id} value={lib.id}>
                        {lib.name}
                        {lib.id === derivedId ? "（当前项目衍生库）" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {target === NEW_PROJECT_LIBRARY_TARGET && (
                  <label>
                    新组件库名称
                    <input
                      name="newLibraryName"
                      required
                      maxLength={200}
                      defaultValue={setup.defaults.suggestedNewLibraryName}
                    />
                  </label>
                )}
                <p className="promote-hint">
                  官方内置 4
                  大体系保持只读，新造或派生模块将沉淀至项目衍生库或自定义组件库。
                </p>
                <div className="promote-classification">
                  <label>
                    资产层级
                    <select
                      name="assetTier"
                      aria-label="资产层级"
                      defaultValue={setup.defaults.assetTier}
                    >
                      <option value="page">页面样板</option>
                      <option value="block">业务模块</option>
                      <option value="component">原子组件</option>
                    </select>
                  </label>
                  <label>
                    组件分类
                    <input
                      name="category"
                      aria-label="组件分类"
                      maxLength={200}
                      defaultValue={setup.defaults.category}
                    />
                  </label>
                </div>
                <label>
                  AI 适用场景提示
                  <textarea
                    name="whenToUse"
                    aria-label="AI 适用场景提示"
                    maxLength={500}
                    rows={2}
                    placeholder="描述该模块适用业务场景、文案边界或组合建议，将写入 AI 说明书"
                  />
                </label>
                <label>
                  检索标签
                  <input
                    name="tagsText"
                    aria-label="检索标签"
                    placeholder="用逗号或空格分隔"
                  />
                </label>
                <label className="promote-checkbox-row">
                  <input
                    name="refreshPlaybook"
                    type="checkbox"
                    defaultChecked
                  />
                  自动增量刷新目标库 AI 说明书（保留手动备注）
                </label>
                <label className="promote-checkbox-row">
                  <input name="replaceSelectionWithInstance" type="checkbox" />
                  同时将画布选区替换为受保护组件实例（支持 ⌘Z 单步撤销）
                </label>
              </fieldset>
              {activeProject && (
                <label className="promote-checkbox-row">
                  <input type="checkbox" name="setDefault" disabled={busy} />
                  设为当前项目默认组件库
                </label>
              )}
            </div>
            {error && (
              <p role="alert" className="file-browser-notice">
                {committed && "画布已更新。"}
                {error}
              </p>
            )}
            <div className="promote-footer">
              <button type="button" disabled={busy} onClick={dismiss}>
                取消
              </button>
              <button
                className="project-submit"
                type="submit"
                disabled={busy || workspaceOnly}
              >
                {busy ? "正在保存…" : committed ? "重试保存" : "沉淀到组件库"}
              </button>
            </div>
          </form>
        ) : (
          <p className="file-browser-notice" role={error ? "alert" : "status"}>
            {error || "正在读取本机组件库…"}
          </p>
        )}
      </div>
    </div>
  );
}
