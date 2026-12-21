import { cancelAndRun, onBackdrop, openPicker } from "./react-events";
import {
  tabNames,
  useCustomLibraries,
  useExpandedPublisher,
  useLibraryManagerModal,
  useLibraryPlaybookEditor,
  useOnlineLibraries,
  type CustomLibrariesProps,
  type ExpandedPublisherProps,
  type LibraryPlaybookEditorProps,
  type ManagerProps,
  type OnlineLibrariesProps,
} from "./useLibraryManagerModal";

import { createPortal } from "react-dom";
import {
  Archive,
  ArrowLeft,
  Code2,
  FileInput,
  Layers,
  Library,
  RefreshCw,
  X,
} from "./icons";
import {
  BUILTIN_LIBRARIES,
  BUILTIN_LIBRARY_IDS,
} from "../design-system/catalog";

import { AssetPreview } from "./AssetPreview";
import { CodeConnectModal } from "./CodeConnectModal";
import { PublishLibrary } from "./PublishLibrary";
export { browsableLibrary } from "./useLibraryManagerModal";

export { guideSaveNotice } from "./useLibraryManagerModal";

export function LibraryManagerModal(inputProps: ManagerProps) {
  const {
    handleTabs,
    props,
    e,
    enabledIds,
    close,
    tab,
    setGuideId,
    modal,
    guideLibrary,
    openGuide,
    notice,
    setNotice,
    counts,
    selectTab,
    toggle,
    saveGuide,
    downloadBuiltin,
  } = useLibraryManagerModal(inputProps);

  return createPortal(
    <div
      className="modal-backdrop library-manager-backdrop"
      onMouseDown={onBackdrop(close)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="组件库管理"
        tabIndex={-1}
        ref={modal}
        className="library-manager"
      >
        <div className="manager-heading">
          <Library size={17} />
          <h2>组件库管理</h2>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭组件库管理"
            data-tip="关闭组件库管理"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={close}
          >
            <X size={15} />
          </button>
        </div>
        <div role="tablist" aria-label="组件库来源" className="manager-tabs">
          {tabNames.map(([id, label], i) => (
            <button
              key={id}
              role="tab"
              id={"library-tab-" + id}
              aria-controls="library-manager-content"
              aria-selected={tab === id}
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(ev) => handleTabs(i, ev)}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {notice && (
          <div
            className="manager-notice"
            role={notice.error ? "alert" : "status"}
          >
            {notice.message}
          </div>
        )}
        <div
          className="manager-body"
          role="tabpanel"
          id="library-manager-content"
          aria-labelledby={"library-tab-" + tab}
          key={tab}
        >
          {guideLibrary && (
            <LibraryPlaybookEditor
              key={guideLibrary.id}
              library={guideLibrary}
              back={() => setGuideId("")}
              editorError={e.error}
              save={saveGuide}
            />
          )}
          {!guideLibrary && tab === "builtin" && (
            <>
              <p className="manager-intro">
                已启用{" "}
                <strong>
                  {enabledIds.length} / {BUILTIN_LIBRARIES.length}
                </strong>{" "}
                套官方设计体系 · 全部 100% 离线可编辑，启用后自动同步画布与 AI
                助手
              </p>
              <div className="kit-grid">
                {BUILTIN_LIBRARIES.map((entry) => {
                  const active = enabledIds.includes(entry.id),
                    used = counts[entry.id] ?? 0;
                  const components = entry.library.components;
                  return (
                    <section
                      className="kit-card"
                      key={entry.id}
                      data-library-id={entry.id}
                    >
                      <div className="kit-heading">
                        <div>
                          <span className="platform-pill">
                            {entry.platformLabel}
                          </span>
                          <h3>{entry.name}</h3>
                        </div>
                        <label className="lib-switch">
                          <input
                            type="checkbox"
                            role="switch"
                            aria-label={`启用 ${entry.name}`}
                            checked={active}
                            onChange={(ev) => toggle(entry, ev.target.checked)}
                          />
                          <span aria-hidden="true" />
                        </label>
                      </div>
                      <div className="kit-swatches">
                        {entry.swatches.map((color, i) => (
                          <i key={i} style={{ background: color }} />
                        ))}
                      </div>
                      <div className="kit-preview">
                        {components.slice(0, 2).map((c) => (
                          <AssetPreview
                            key={c.id}
                            compact
                            variant={c.variants[0]}
                            images={entry.library.images}
                            designSystem={entry.library.designSystem}
                          />
                        ))}
                      </div>
                      <div className="kit-metrics">
                        <span>
                          {components.length} 组件 ·{" "}
                          {components.reduce(
                            (n, c) => n + c.variants.length,
                            0,
                          )}{" "}
                          变体 · {entry.templates.length} 页面模板
                        </span>
                        <small className="kit-status" data-active={active}>
                          {used
                            ? `画布已用 ${used} 实例`
                            : active
                              ? "已启用 · AI 可用"
                              : "未启用"}
                        </small>
                      </div>
                      <p>{entry.summary}</p>
                      <div className="manager-actions kit-actions">
                        <button onClick={() => props.onFoundations(entry.id)}>
                          查看规范
                        </button>
                        <PlaybookButton
                          id={entry.id}
                          name={
                            e.doc.libraries?.[entry.id]?.name ??
                            entry.library.name
                          }
                          open={() => openGuide(entry.id)}
                        />
                        <button onClick={() => downloadBuiltin(entry)}>
                          导出 JSON
                        </button>
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}
          {!guideLibrary && tab === "custom" && (
            <CustomLibraries
              {...props}
              counts={counts}
              notify={setNotice}
              openGuide={openGuide}
            />
          )}
          {!guideLibrary && tab === "subscriptions" && (
            <OnlineLibraries
              editor={e}
              onReviewLibrary={props.onReviewLibrary}
              onImportLibrary={props.onImportLibrary}
              onSubscriptionsChange={props.onSubscriptionsChange}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PlaybookButton({
  id,
  name,
  open,
}: {
  id: string;
  name: string;
  open: () => void;
}) {
  return (
    <button
      type="button"
      data-guide-trigger={id}
      aria-label={`AI 说明书 · ${name}`}
      data-tip="查看与编辑 AI 说明书"
      data-tip-side="top"
      onClick={open}
    >
      AI 说明书
    </button>
  );
}

function LibraryPlaybookEditor(props: LibraryPlaybookEditorProps) {
  const {
    editPlaybook,
    generateGuide,
    library,
    back,
    editorError,
    manifest,
    draft,
    notice,
    saving,
    savePlaybook,
    page,
    block,
    component,
  } = useLibraryPlaybookEditor(props);

  return (
    <div className="library-playbook">
      <div className="library-playbook-title">
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="返回组件库列表"
          data-tip="返回组件库列表"
          data-tip-side="bottom"
          onClick={back}
          autoFocus
        >
          <ArrowLeft size={14} />
        </button>
        <h3>{library.name} · AI 说明书</h3>
      </div>
      <div className="library-playbook-toolbar">
        <span className="library-playbook-counts">
          Page {page} · Block {block} · Component {component} · 异常态{" "}
          {manifest.exceptionComponents.length}
        </span>
        <div className="manager-actions">
          <button type="button" disabled={saving} onClick={generateGuide}>
            增量刷新
          </button>
          <button
            type="button"
            className="primary"
            aria-disabled={saving}
            onClick={savePlaybook}
          >
            保存说明书
          </button>
        </div>
      </div>
      <textarea
        aria-label="组件库 AI 说明书 Markdown"
        maxLength={64000}
        spellCheck={false}
        readOnly={saving}
        value={draft.playbookMarkdown ?? ""}
        onChange={(event) => editPlaybook(event.target.value)}
      />
      {editorError && !notice?.message.includes(editorError) && (
        <small className="library-guide-error" role="alert">
          {editorError}
        </small>
      )}
      {notice && (
        <small
          className={notice.error ? "library-guide-error" : undefined}
          role={notice.error ? "alert" : "status"}
        >
          {notice.message}
        </small>
      )}
    </div>
  );
}

const sourceLabels = {
  json: "JSON",
  figma: "Figma",
  sketch: "Sketch",
  packaged: "打包",
} as const;
function CustomLibraries(props: CustomLibrariesProps) {
  const { e, state, actions, refs } = useCustomLibraries(props);

  return (
    <>
      <div className="library-quick-grid">
        <div className="library-quick-card">
          <FileInput size={17} />
          <h3>导入 JSON 组件库</h3>
          <p>安装到当前文件，并保存至工作区。</p>
          <button
            data-library-command="importLib"
            aria-label="从 JSON 导入组件库"
            onClick={openPicker(refs.json)}
          >
            选择 JSON
          </button>
          <input
            ref={refs.json}
            type="file"
            hidden
            accept=".json"
            onChange={actions.importLibrarySelection}
          />
        </div>
        <div className="library-quick-card">
          <Layers size={17} />
          <h3>从原稿提取组件库</h3>
          <p>从 .fig 或 .sketch 原稿提取组件与变体。</p>
          {state.stage ? (
            <>
              <small role="status">{state.stage}</small>
              <button onClick={actions.cancelExtraction}>取消提取</button>
            </>
          ) : (
            <button
              data-library-command="extract"
              aria-label="从 Figma 或 Sketch 提取组件库"
              onClick={openPicker(refs.design)}
            >
              选择原稿
            </button>
          )}
          <input
            ref={refs.design}
            type="file"
            hidden
            accept=".fig,.sketch"
            onChange={actions.extractLibrarySelection}
          />
        </div>
        <div className="library-quick-card">
          <Code2 size={17} />
          <h3>从前端代码同步 (Code Connect)</h3>
          <p>
            扫描 React / Tailwind / Storybook 仓库，生成原生组件与代码映射。
          </p>
          <button
            type="button"
            data-library-command="codeConnect"
            aria-label="打开 Code Connect 代码同步"
            data-tip="Code Connect 代码同步"
            data-tip-desc="双向扫描本地前端组件库代码，生成带 Code Connect 映射的 Forma 组件库"
            data-tip-side="top"
            onClick={actions.openCodeConnect}
          >
            打开代码同步
          </button>
        </div>
        <div className="library-quick-card">
          <Archive size={17} />
          <h3>打包当前文档主组件</h3>
          <input
            data-library-command="pack"
            aria-label="打包组件库名称"
            value={state.packageName}
            maxLength={200}
            onChange={(ev) => actions.setPackageName(ev.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={state.includeImported}
              onChange={(ev) => actions.setIncludeImported(ev.target.checked)}
            />
            包含已导入库组件
          </label>
          <button
            disabled={!state.packageName.trim()}
            onClick={actions.publishDocumentLibrary}
          >
            打包并保存
          </button>
        </div>
      </div>
      <section className="manager-section">
        <h3>
          当前文档已安装组件库 <small>{state.installed.length}</small>
        </h3>
        {!state.installed.length && <p>当前文件尚未安装组件库。</p>}
        {state.installed.map((lib) => {
          const builtin = BUILTIN_LIBRARY_IDS.has(lib.id),
            local = lib.components.some(
              (c) => c.master?.documentId === e.doc.id,
            ),
            used = state.counts[lib.id] ?? 0,
            codeConnectCount = lib.components.filter((c) =>
              Boolean(c.codeConnect),
            ).length;
          return (
            <div key={lib.id} className="library-record">
              <div className="library-record-line">
                <div>
                  <strong>{lib.name}</strong>{" "}
                  <span className="platform-pill">
                    {builtin ? "官方内置" : local ? "本地主组件" : "外部导入"}
                  </span>
                  {codeConnectCount > 0 && (
                    <>
                      {" "}
                      <span className="platform-pill">
                        Code Connect · {codeConnectCount}
                      </span>
                    </>
                  )}
                  <small>
                    r{lib.revision} · {lib.components.length} 组件 · 画布已用{" "}
                    {used} 实例
                  </small>
                </div>
                <div className="manager-actions">
                  <PlaybookButton
                    id={lib.id}
                    name={lib.name}
                    open={() => actions.openGuide(lib.id)}
                  />
                  <button
                    data-library-command="exportLib"
                    onClick={() => actions.downloadLocal(lib)}
                  >
                    导出
                  </button>
                  {!builtin && (
                    <button onClick={() => actions.saveLocal(lib, local)}>
                      存至工作区
                    </button>
                  )}
                  {local && (
                    <button
                      data-library-command="publish"
                      aria-expanded={state.publishing === lib.id}
                      onClick={() =>
                        actions.setPublishing(
                          state.publishing === lib.id ? "" : lib.id,
                        )
                      }
                    >
                      发布
                    </button>
                  )}
                  <button
                    aria-label={`移除组件库 ${lib.name}`}
                    data-tip={
                      used
                        ? `画布仍有 ${used} 个实例正在使用此库`
                        : "移除组件库"
                    }
                    onClick={() => actions.remove(lib)}
                  >
                    移除
                  </button>
                </div>
              </div>
              {state.publishing === lib.id && (
                <ExpandedPublisher library={lib} />
              )}
            </div>
          );
        })}
      </section>
      <section className="manager-section">
        <div className="manager-section-heading">
          <h3>
            工作区已保存组件库（跨文件复用）{" "}
            <small>{state.records.length}</small>
          </h3>
          <button
            className="icon-btn icon-btn-sm"
            aria-label="刷新工作区组件库"
            data-tip="刷新工作区组件库"
            data-tip-side="left"
            onClick={() => void actions.refresh()}
          >
            <RefreshCw size={13} />
          </button>
        </div>
        {!state.records.length && (
          <p>从文件导入或打包主组件后，可在这里跨文件复用。</p>
        )}
        {state.records.map((r) => {
          const ccCount = r.library.components.filter((c) =>
            Boolean(c.codeConnect),
          ).length;
          return (
            <div className="library-record library-record-line" key={r.id}>
              <div>
                <strong>{r.name}</strong>{" "}
                <span className="platform-pill">
                  {sourceLabels[r.sourceKind]}
                </span>
                {ccCount > 0 && (
                  <>
                    {" "}
                    <span className="platform-pill">
                      Code Connect · {ccCount}
                    </span>
                  </>
                )}
                <small>
                  {r.componentCount} 组件 · {r.variantCount} 变体
                </small>
              </div>
              <div className="manager-actions">
                <button onClick={() => actions.installWorkspaceLibrary(r)}>
                  启用到当前文件
                </button>
                <button
                  data-library-command="exportLib"
                  onClick={() => actions.downloadWorkspaceLibrary(r)}
                >
                  导出 JSON
                </button>
                <button onClick={() => actions.removeWorkspaceLibrary(r)}>
                  删除
                </button>
              </div>
            </div>
          );
        })}
      </section>
      <CodeConnectModal
        open={state.codeConnectOpen}
        existingLibraries={state.installed}
        busy={state.codeConnectBusy}
        error={state.codeConnectError}
        result={state.codeConnectResult}
        onScanRepoPath={actions.handleScanRepo}
        onScanFiles={actions.handleScanFiles}
        onInstallLibrary={actions.installConnectedLibrary}
        onClose={() => actions.setCodeConnectOpen(false)}
      />
    </>
  );
}

function ExpandedPublisher(props: ExpandedPublisherProps) {
  const { library, container } = useExpandedPublisher(props);

  return (
    <div ref={container}>
      <PublishLibrary library={library} />
    </div>
  );
}

function OnlineLibraries(props: OnlineLibrariesProps) {
  const {
    e,
    links,
    address,
    setAddress,
    busy,
    error,
    results,
    check,
    subscribeLibrary,
    installOnlineLibrary,
    removeSubscription,
  } = useOnlineLibraries(props);

  return (
    <section className="manager-section online-libraries">
      <form onSubmit={cancelAndRun(subscribeLibrary)}>
        <label>
          团队组件库地址
          <input
            type="url"
            required
            data-library-command="subscribe"
            aria-label="组件库地址"
            placeholder="https://…/library.forma-library.json"
            value={address}
            onChange={(ev) => setAddress(ev.target.value)}
          />
        </label>
        <button className="primary" disabled={busy || !address.trim()}>
          {busy ? "正在连接…" : "订阅"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {!links.length && <p>尚未订阅在线组件库。</p>}
      {links.map((link) => {
        const result = results[link.id],
          lib = result?.library,
          installed = e.doc.libraries?.[link.id];
        const available =
          lib && (!installed || lib.revision > installed.revision);
        const status =
          result?.message ||
          (available
            ? "可用版本 r" + lib.revision
            : !lib
              ? "等待检查"
              : installed && installed.revision > lib.revision
                ? "远端版本较早"
                : JSON.stringify(installed) !== JSON.stringify(lib)
                  ? "修订号相同，快照内容不同"
                  : "已是最新版本");
        return (
          <div key={link.id} className="library-record library-record-line">
            <div>
              <strong>{link.name}</strong>
              <small>{link.url}</small>
              <small>
                {status}
                {installed && " · 本地 r" + installed.revision}
              </small>
            </div>
            <div className="manager-actions">
              <button
                disabled={result?.message === "检查中…"}
                onClick={() => void check(link)}
              >
                检查更新
              </button>
              {available && (
                <button onClick={() => installOnlineLibrary(lib)}>
                  {installed ? "查看更新" : "重新安装"}
                </button>
              )}
              <button onClick={() => removeSubscription(link)}>取消订阅</button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
