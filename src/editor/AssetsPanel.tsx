import { variantLabel } from "./variant-labels";
import type {
  ComponentVariant,
  ComponentLibrary,
} from "../domain/library-schema";
import { TemplatePreviewDialog } from "./TemplatePreviewDialog";
import { Maximize2, ArrowUpRight, BookOpen } from "./icons";
import { onBackdrop, openPicker } from "./react-events";
import {
  usePreviewStage,
  templatePlatforms,
  phoneFilter,
  tabletFilter,
  glassFilter,
  useTemplatePreview,
  type AssetsPanelProps,
  useAssetsPanel,
  type AssetAnnotationsProps,
  useAssetAnnotations,
  type FoundationsProps,
  useFoundations,
} from "./useAssetsPanel";
import { displayColor } from "../domain/color-profile";
import { PublishLibrary } from "./PublishLibrary";
import { LibraryReview } from "./LibraryReview";
import { LibrarySubscriptions } from "./LibrarySubscriptions";
import { memo } from "react";
import {
  RefreshCw,
  Plus,
  Search,
  Upload,
  X,
  Download,
  Component,
  Bot,
  LayoutGrid,
  List,
  Frame,
  Square,
  Circle,
  Type,
  MousePointerClick,
  ChevronRight,
  Library,
  PackagePlus,
} from "./icons";
import {
  BUILTIN_LIBRARIES,
  findBuiltinEntry,
  type Appearance,
} from "../design-system/catalog";

import { LibraryManagerModal } from "./LibraryManagerModal";
import "./assets-panel.css";
import type { AssetTier } from "../domain/library-schema";
import { AssetPreview } from "./AssetPreview";

const basicElements = [
  ["frame", "画板", Frame],
  ["rectangle", "矩形", Square],
  ["ellipse", "椭圆", Circle],
  ["text", "文本", Type],
  ["button", "按钮", MousePointerClick],
] as const;
const ComponentPreview = memo(function ComponentPreview({
  variant,
  images,
  designSystem,
  compact,
}: {
  variant: ComponentVariant;
  images?: ComponentLibrary["images"];
  designSystem?: ComponentLibrary["designSystem"];
  compact: boolean;
}) {
  const { stage, visible } = usePreviewStage();
  return (
    <div ref={stage} className="component-card-stage">
      {visible && (
        <AssetPreview
          variant={variant}
          images={images}
          designSystem={designSystem}
          compact={compact}
        />
      )}
    </div>
  );
});

const TemplatePreview = memo(function TemplatePreview({
  id,
  appearance,
}: {
  id: string;
  appearance: Appearance;
}) {
  const { stage, preview } = useTemplatePreview(id, appearance);
  return (
    <div ref={stage} className="template-stage">
      {preview ? (
        <AssetPreview page {...preview} />
      ) : preview === null ? (
        "预览不可用"
      ) : null}
    </div>
  );
});

export function AssetsPanel(props: AssetsPanelProps) {
  const { e, view, state, actions, refs } = useAssetsPanel(props);
  const {
    detail,
    searchingTemplates,
    searchValue,
    searchTarget,
    previewIndex,
    templateQuery,
    visibleTemplates,
    appearance,
  } = state;
  const { onOpenMobileExample, insertPage, setPreviewIndex, setSearchValue } =
    actions;

  return (
    <div className="assets-panel">
      <div className="assets-sticky-top">
        <div className="assets-top-row">
          <div className="asset-tabs">
            {(
              [
                ["components", "组件"],
                ["templates", "页面"],
                ["foundations", "规范"],
              ] as const
            ).map(([key, label]) => (
              <button
                className={view === key ? "active" : ""}
                key={key}
                aria-pressed={view === key}
                onClick={() => actions.setView(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm assets-manage-btn"
            aria-label="组件库管理"
            data-tip="组件库管理"
            data-tip-kbd="⌥3"
            data-tip-desc="按文件启用 iOS 与 iPadOS、Material 3、AntD 5 或 shadcn，管理自定义与导入组件库"
            data-tip-side="bottom"
            onClick={() => actions.setManagerOpen(true)}
          >
            <Library size={14} />
            <small>{state.libraries.length}</small>
          </button>
        </div>
        <div className="assets-controls">
          {view !== "foundations" && (
            <label className="asset-search">
              <Search size={13} />
              <input
                aria-label={`搜索${searchTarget}`}
                placeholder={
                  searchingTemplates
                    ? "搜索页面、设备、尺寸…"
                    : "搜索组件、用途…"
                }
                value={searchValue}
                onChange={(ev) => setSearchValue(ev.target.value)}
              />
              {searchValue && (
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  style={{ width: 18, height: 18 }}
                  aria-label={`清空${searchTarget}搜索`}
                  data-tip={`清空${searchTarget}搜索`}
                  onClick={() => setSearchValue("")}
                >
                  <X size={11} />
                </button>
              )}
            </label>
          )}
          <div className="asset-filters">
            {view === "components" && (
              <select
                aria-label="组件分类"
                value={state.activeCategory}
                onChange={(ev) => actions.setCategory(ev.target.value)}
              >
                {state.categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
            {view !== "components" && (
              <select
                aria-label={view === "templates" ? "模板体系" : "规范体系"}
                value={
                  view === "templates"
                    ? state.templateLibFilter
                    : state.foundation.id
                }
                onChange={(event) => actions.filterLibrary(event.target.value)}
              >
                {view === "templates" && (
                  <>
                    <option value="all">全部体系</option>
                    <option value="iOS">{phoneFilter}</option>
                    <option value="iPadOS">{tabletFilter}</option>
                    <option>{glassFilter}</option>
                  </>
                )}
                {BUILTIN_LIBRARIES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.shortName}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="资源外观"
              value={state.appearance}
              onChange={(ev) =>
                actions.setAppearance(ev.target.value as Appearance)
              }
            >
              <option value="Light">浅色</option>
              <option value="Dark">深色</option>
            </select>
          </div>
        </div>
        {view === "components" && (
          <div className="library-actions">
            <LibrarySubscriptions
              key={state.subscriptionVersion}
              editor={e}
              review={actions.reviewLibrary}
            />
            {state.upgradeAvailable && (
              <button
                className="icon-btn icon-btn-sm"
                aria-label="更新内置组件库"
                data-tip="更新内置组件库"
                data-tip-desc="查看版本差异和关联实例"
                data-tip-side="bottom"
                onClick={actions.reviewUpgrade}
              >
                <RefreshCw size={15} />
              </button>
            )}
            <button
              className="icon-btn icon-btn-sm"
              title="允许 Agent 使用此库"
              aria-label="供 Agent 使用"
              data-tip="供 AI Agent 使用"
              data-tip-desc="将已启用的官方组件库注册到当前文件，供 AI 助手检索与插入"
              data-tip-side="bottom"
              onClick={actions.allowAgentLibrary}
            >
              <Bot size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="导入组件库"
              aria-label="导入组件库"
              data-tip="导入外部组件库"
              data-tip-desc="从本地 .forma-library.json 文件导入共享组件与变量"
              data-tip-side="bottom"
              onClick={openPicker(refs.file)}
            >
              <Upload size={14} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="将选区创建为主组件"
              aria-label="保存选区"
              data-tip="将选区创建为主组件"
              data-tip-kbd="⌥⌘K"
              data-tip-desc={
                e.componentUnavailable ||
                (e.selected[0]?.instance
                  ? "将当前实例保存为独立的可复用快照"
                  : "将选中的图层创建为可复用的主组件")
              }
              data-tip-side="bottom"
              disabled={!!e.componentUnavailable}
              onClick={actions.saveAsComponent}
            >
              <Component size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="沉淀选区到组件库"
              data-tip="沉淀选区到组件库"
              data-tip-desc="将选中的新造或派生模块沉淀到项目衍生库或自定义库，并自动刷新 AI 说明书"
              data-tip-side="bottom"
              disabled={!!e.componentUnavailable}
              onClick={() => actions.onPromoteModule?.()}
            >
              <PackagePlus size={15} />
            </button>
            <span style={{ flex: 1 }} />
            <button
              className={`icon-btn icon-btn-sm ${state.layoutMode === "grid" ? "active" : ""}`}
              aria-label={
                state.layoutMode === "grid"
                  ? "切换为列表视图"
                  : "切换为网格视图"
              }
              data-tip={
                state.layoutMode === "grid"
                  ? "切换列表视图"
                  : "切换 2 列网格视图"
              }
              data-tip-side="bottom"
              onClick={() =>
                actions.setLayoutMode((m) => (m === "grid" ? "list" : "grid"))
              }
            >
              {state.layoutMode === "grid" ? (
                <LayoutGrid size={13} />
              ) : (
                <List size={13} />
              )}
            </button>
          </div>
        )}
      </div>
      <div className="assets-list" key={view}>
        {view === "templates" &&
          onOpenMobileExample &&
          !templateQuery.trim() &&
          visibleTemplates.some((t) => t.device) && (
            <button
              type="button"
              className="mobile-sample-link"
              onClick={onOpenMobileExample}
              data-tip="打开完整设计稿"
              data-tip-desc="在独立标签页浏览明暗页面、颜色、字体和组件实例"
            >
              <BookOpen size={14} />
              iOS 与 iPadOS 设计系统
              <ArrowUpRight size={13} />
            </button>
          )}
        {view === "components" &&
          state.groupedVisible.map(({ library, components }) => (
            <details className="assets-lib-group" key={library.id} open>
              <summary>
                <ChevronRight size={12} className="disclosure-chevron" />
                <span className="assets-lib-name">{library.name}</span>
                <span className="platform-pill">
                  {findBuiltinEntry(library.id)?.platformLabel ?? "自定义"}
                </span>
                <small
                  style={{ color: "var(--text-secondary)", fontWeight: 400 }}
                >
                  r{library.revision} · {components.length}
                </small>
              </summary>
              <div
                className={
                  state.layoutMode === "grid" ? "assets-grid-2col" : ""
                }
                style={
                  state.layoutMode === "list"
                    ? { display: "flex", flexDirection: "column", gap: 6 }
                    : undefined
                }
              >
                {components.map((component) => {
                  const variant = actions.previewVariant(component);
                  return (
                    <button
                      className="component-card"
                      key={`${library.id}/${component.id}`}
                      draggable
                      onDragStart={(ev) =>
                        actions.beginAssetDrag(library, component, variant, ev)
                      }
                      onClick={() =>
                        actions.setDetail({
                          libraryId: library.id,
                          componentId: component.id,
                          variantId: variant.id,
                        })
                      }
                      aria-label={`查看 ${component.name}`}
                      title={`点击查看变体，或直接拖到画布插入 ${component.name}`}
                    >
                      <ComponentPreview
                        variant={variant}
                        images={library.images}
                        designSystem={library.designSystem}
                        compact={state.layoutMode === "grid"}
                      />
                      <div className="component-card-meta">
                        <strong>{component.name}</strong>
                        <span>
                          {component.variants.length} 变体 <Plus size={11} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </details>
          ))}
        {view === "components" && !state.groupedVisible.length && (
          <p className="asset-empty">没有匹配的组件，试试其他关键词。</p>
        )}
        {view === "components" && (
          <button
            className="manage-more"
            onClick={() => actions.setManagerOpen(true)}
          >
            管理更多组件库（Material 3 · AntD 5 · shadcn）
          </button>
        )}
        {view === "templates" &&
          visibleTemplates.map((t, i) => (
            <div key={t.id} className="template-entry">
              <button
                type="button"
                className="template-card"
                title={t.description}
                onClick={() => insertPage(t.id, appearance)}
              >
                <TemplatePreview id={t.id} appearance={appearance} />
                <span className="template-meta">
                  <strong>{t.name}</strong>
                  <span className="platform-pill">
                    {t.device ?? templatePlatforms[t.platform]}
                  </span>
                </span>
                <small>
                  {t.width} × {t.height} · 插入页面
                </small>
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm template-expand"
                aria-label={`预览页面 ${t.name}`}
                data-tip="放大预览"
                data-tip-desc="查看原始尺寸，切换浅色与深色外观"
                data-tip-side="right"
                onClick={() => setPreviewIndex(i)}
              >
                <Maximize2 size={14} />
              </button>
            </div>
          ))}
        {view === "templates" && !visibleTemplates.length && (
          <p className="asset-empty">没有匹配的页面，试试其他设备或关键词。</p>
        )}
        {view === "foundations" && (
          <Foundations
            editor={e}
            entry={state.foundation}
            appearance={state.appearance}
          />
        )}
        <details className="basic-assets">
          <summary>
            <ChevronRight className="disclosure-chevron" size={12} />
            基础元素
          </summary>
          <div className="basic-asset-grid">
            {basicElements.map(([type, label, Icon]) => (
              <button
                type="button"
                key={type}
                onClick={() => actions.addPrimitive(type)}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>
        </details>
      </div>
      <input
        type="file"
        accept=".json"
        hidden
        ref={refs.file}
        onChange={actions.importLibraryFile}
      />
      {state.managerOpen && (
        <LibraryManagerModal
          editor={e}
          enabledIds={state.enabledIds}
          onEnabledChange={actions.changeEnabled}
          close={() => actions.setManagerOpen(false)}
          onFoundations={actions.openFoundations}
          onImportLibrary={actions.importLibrary}
          onReviewLibrary={actions.reviewFromManager}
          onSubscriptionsChange={() =>
            actions.setSubscriptionVersion((v) => v + 1)
          }
        />
      )}
      {state.upgrade && (
        <LibraryReview
          editor={e}
          base={state.upgrade.base}
          incoming={state.upgrade.lib}
          close={() => actions.setUpgrade(null)}
        />
      )}
      {previewIndex !== null && visibleTemplates[previewIndex] && (
        <TemplatePreviewDialog
          templates={visibleTemplates}
          initialIndex={previewIndex}
          initialAppearance={appearance}
          close={() => setPreviewIndex(null)}
          insert={insertPage}
        />
      )}
      {detail && (
        <div
          className="modal-backdrop"
          onMouseDown={onBackdrop(() => actions.setDetail(null))}
        >
          <div
            className="library-dialog"
            ref={refs.modal}
            aria-modal="true"
            tabIndex={-1}
            role="dialog"
            aria-label="组件详情"
          >
            <div className="panel-heading">
              <div>
                <strong>{detail.component.name}</strong>
                <small>
                  {detail.library.name} / {detail.component.category}
                </small>
              </div>
              <button
                className="icon-btn icon-btn-sm"
                aria-label="关闭组件详情"
                data-tip="关闭详情"
                data-tip-kbd="Esc"
                data-tip-side="bottom"
                onClick={() => actions.setDetail(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="library-dialog-body">
              <div
                className={`library-stage ${detail.variant.properties.Appearance === "Dark" ? "dark" : ""}`}
              >
                <AssetPreview
                  variant={detail.variant}
                  images={detail.library.images}
                  designSystem={detail.library.designSystem}
                  large
                />
              </div>
              <div className="library-options">
                <p>{detail.component.description}</p>
                {Object.keys(detail.variant.properties).map((key) => (
                  <label key={key}>
                    {variantLabel(detail.library.id, detail.component, key)}
                    <select
                      aria-label={`预览 ${key}`}
                      value={detail.variant.properties[key]}
                      onChange={(ev) => actions.chooseProperty(key, ev)}
                    >
                      {[
                        ...new Set(
                          detail.component.variants.map(
                            (v) => v.properties[key],
                          ),
                        ),
                      ].map((value) => (
                        <option key={value} value={value}>
                          {variantLabel(
                            detail.library.id,
                            detail.component,
                            key,
                            value,
                          )}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <AssetAnnotations
                  key={detail.component.id}
                  editor={e}
                  library={detail.library}
                  component={detail.component}
                />
                <div className="component-stats">
                  <span>{detail.variant.nodes.length} 个可编辑图层</span>
                  <span>
                    {detail.variant.nodes[0].style.width} ×{" "}
                    {detail.variant.nodes[0].style.height}
                  </span>
                </div>
                <button
                  className="primary wide"
                  onClick={() =>
                    actions.insert(
                      detail.library,
                      detail.component,
                      detail.variant,
                    )
                  }
                >
                  <Plus size={15} />
                  插入组件
                </button>
                <button
                  className="wide"
                  onClick={actions.downloadSelectedLibrary}
                >
                  <Download size={14} />
                  导出此组件库
                </button>
                {detail.library.components.some(
                  (c) => c.master?.documentId === e.doc.id,
                ) && <PublishLibrary library={detail.library} />}
                <small className="library-provenance">
                  {detail.library.source.license}
                </small>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const assetTiers = {
  page: "Page 页面样板",
  block: "Block 业务模块",
  component: "Component 原子组件",
};

function AssetAnnotations(props: AssetAnnotationsProps) {
  const {
    component,
    manifest,
    slots,
    tier,
    setTier,
    hint,
    setHint,
    installed,
    unchanged,
    saveAnnotation,
  } = useAssetAnnotations(props);

  return (
    <div className="asset-ai-annotations">
      <strong>Forma AI 资产标注</strong>
      <small>
        {assetTiers[manifest.assetTier]} ·{" "}
        {component.assetTier ? "已标注" : "自动推断"}
      </small>
      <small>默认槽位 · {slots.length ? slots.join("、") : "无"}</small>
      {installed && (
        <>
          <label>
            资产层级
            <select
              aria-label="AI 资产层级"
              value={tier}
              onChange={(ev) => setTier(ev.target.value as AssetTier)}
            >
              {(["component", "block", "page"] as const).map((t) => (
                <option key={t} value={t}>
                  {assetTiers[t]}
                </option>
              ))}
            </select>
          </label>
          <label>
            适用场景
            <input
              aria-label="AI 适用场景提示"
              maxLength={500}
              value={hint}
              placeholder="例如：双列瀑布流商品展示，标题最多两行"
              onChange={(ev) => setHint(ev.target.value)}
            />
          </label>
          <button type="button" disabled={unchanged} onClick={saveAnnotation}>
            保存 AI 标注
          </button>
        </>
      )}
    </div>
  );
}

function Foundations(props: FoundationsProps) {
  const {
    e,
    entry,
    appearance,
    tokens,
    fileTokens,
    missing,
    feedback,
    unlocked,
    bindColor,
    setBindColor,
    textTarget,
    applyColorToken,
    installTokens,
    applyTypography,
  } = useFoundations(props);

  function colorRow(token: {
    id: string;
    label: string;
    value: string;
    variableId?: string;
  }) {
    const binding =
      bindColor && token.variableId
        ? { entry, appearance, variableId: token.variableId }
        : undefined;
    const locked = e.selected.length > 0 && !unlocked.length;
    return (
      <button
        type="button"
        key={token.id}
        className="token-row foundation-token-row"
        disabled={locked}
        data-tip={
          locked
            ? "选区已锁定"
            : !e.selected.length
              ? "复制 HEX"
              : binding
                ? "绑定变量"
                : "仅应用色值"
        }
        data-tip-side="right"
        onClick={() => applyColorToken(token, binding)}
      >
        <i
          className="token-swatch"
          style={{ background: displayColor(token.value, e.doc.colorProfile) }}
        />
        <span>{token.label}</span>
        <code aria-live="polite">
          {feedback?.id === token.id
            ? feedback.message
            : token.value.toUpperCase()}
        </code>
      </button>
    );
  }

  return (
    <div className="asset-foundations">
      <section>
        <div className="foundation-section-head">
          <h3>语义颜色</h3>
          <small>{tokens.length}</small>
          <button
            type="button"
            className="foundation-add"
            aria-label="添加颜色到文件"
            disabled={!missing.length}
            onClick={installTokens}
          >
            {missing.length ? (
              <>
                <Plus size={11} />
                添加到文件
              </>
            ) : (
              "已添加"
            )}
          </button>
        </div>
        {!!e.selected.length && (
          <div
            role="group"
            aria-label="语义颜色应用方式"
            className="asset-tabs foundation-mode"
          >
            {[true, false].map((bind) => {
              const title = bind ? "绑定变量" : "仅应用色值";
              return (
                <button
                  type="button"
                  key={title}
                  aria-pressed={bindColor === bind}
                  data-tip={title}
                  data-tip-side="right"
                  data-tip-desc={
                    bind
                      ? "替换选区的颜色绑定，跟随文件的变量模式"
                      : "解除选区的颜色绑定，使用色卡上的固定色值"
                  }
                  className={bindColor === bind ? "active" : ""}
                  onClick={() => setBindColor(bind)}
                >
                  {title}
                </button>
              );
            })}
          </div>
        )}
        <div className="foundation-token-list">{tokens.map(colorRow)}</div>
      </section>
      <section>
        <div className="foundation-section-head">
          <h3>文字层级</h3>
          <small>{entry.typography.length}</small>
        </div>
        <div className="foundation-type-list">
          {entry.typography.map((t) => (
            <button
              type="button"
              className="type-spec foundation-type-row"
              key={t.name}
              data-tip={textTarget ? "应用到所选文本" : "插入样例文本"}
              data-tip-side="right"
              onClick={() => applyTypography(t)}
            >
              <strong
                style={{
                  fontSize: Math.min(
                    16,
                    Math.max(11, Math.round(t.size * 0.48)),
                  ),
                  fontWeight: t.weight,
                }}
              >
                {t.name}
              </strong>
              <span>
                {t.size}/{t.lineHeight} · {t.weight}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <div className="foundation-section-head">
          <h3>圆角与间距</h3>
        </div>
        <div className="foundation-scale-grid">
          {entry.scales.map((s) => (
            <div key={s.name}>
              <span>{s.name}</span>
              <code>{s.value}</code>
            </div>
          ))}
        </div>
      </section>
      {!!fileTokens.length && (
        <section>
          <div className="foundation-section-head">
            <h3>文件颜色</h3>
            <small>{fileTokens.length}</small>
          </div>
          <div className="foundation-token-list">
            {fileTokens.map(colorRow)}
          </div>
        </section>
      )}
    </div>
  );
}
