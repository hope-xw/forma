import { useSvgPreview } from "../useSvgPreview";
import { useEpisodeDrawer } from "./useEpisodeDrawer";
import { FolderOpen, Pin, PinOff, Trash2, X } from "../icons";
import { episodeIdentityKey } from "../../domain/episode-identity";

import type { EpisodeDrawerProps } from "./useEpisodeArchive";
function EpisodeThumbnail({ svg }: { svg: string }) {
  const url = useSvgPreview(svg);
  return url ? <img className="agent-episode-thumb" src={url} alt="" /> : null;
}

export type { EpisodeDrawerProps } from "./useEpisodeArchive";
export function EpisodeDrawer(props: EpisodeDrawerProps) {
  const {
    handleDrawerKeys,
    episodes,
    fileKey,
    fileLifetimeInvalid,
    referenceEpisode,
    onOpenFileBrowser,
    onClose,
    query,
    setQuery,
    note,

    saving,
    searchRef,
    filtered,
    archive,
    scopeTitle,
    togglePinned,
    deleteEpisode,
  } = useEpisodeDrawer(props);

  return (
    <div
      className="agent-memory-drawer"
      role="region"
      aria-label="项目历史需求档案"
      data-escape-local="true"
      onKeyDown={handleDrawerKeys}
    >
      <div className="agent-memory-drawer-head">
        <span className="agent-memory-drawer-title" title={scopeTitle}>
          {scopeTitle}
        </span>
        <span className="agent-memory-drawer-count">{episodes.length}</span>
        {onOpenFileBrowser && (
          <button
            type="button"
            className="agent-memory-space-btn"
            aria-label="切换项目空间"
            data-tip="管理项目空间"
            data-tip-desc="归入同一项目后，多份设计稿可共享历史设计记忆"
            data-tip-side="bottom"
            onClick={onOpenFileBrowser}
          >
            <FolderOpen size={12} />
            <span>项目</span>
          </button>
        )}
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="关闭设计记忆"
          data-tip="关闭"
          data-tip-kbd="Esc"
          data-tip-side="bottom"
          onClick={onClose}
        >
          <X size={12} />
        </button>
      </div>

      <div className="agent-memory-search">
        <input
          ref={searchRef}
          type="search"
          aria-label="搜索历史需求档案"
          placeholder="搜索历史记录…"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
        <button
          type="button"
          aria-label="归档当前画板"
          data-tip="记录当前画板"
          data-tip-desc="将当前选中的画板存入设计记忆，方便后续 @引用"
          data-tip-side="bottom"
          onClick={() => void archive()}
          disabled={saving || fileLifetimeInvalid}
        >
          归档当前画板
        </button>
      </div>

      {note && !fileLifetimeInvalid && (
        <div className="agent-memory-note" role="status">
          {note}
        </div>
      )}

      <div className="agent-memory-list">
        {!filtered.length && !fileLifetimeInvalid && (
          <div className="agent-memory-empty">
            {episodes.length
              ? "没有匹配的历史设计"
              : "采纳方案后会自动记录，也可手动归档画板供 @引用。"}
          </div>
        )}
        {filtered.map((ep) => (
          <article
            key={episodeIdentityKey(ep)}
            className="agent-episode-card"
            aria-label={ep.title}
          >
            <div className="agent-episode-heading">
              {ep.thumbnailSvg && <EpisodeThumbnail svg={ep.thumbnailSvg} />}
              <div>
                <strong>{ep.title}</strong>
                <div className="agent-episode-badges">
                  <span>
                    {ep.sourceFileKey === fileKey
                      ? "当前稿"
                      : `跨稿 · ${ep.sourceFileName}`}
                  </span>
                  {ep.libraryName && <span>{ep.libraryName}</span>}
                </div>
              </div>
            </div>
            {ep.componentsUsed.length > 0 && (
              <div className="agent-episode-badges">
                {ep.componentsUsed.slice(0, 3).map((c) => (
                  <span
                    key={JSON.stringify([
                      c.libraryId,
                      c.componentId,
                      c.variantId,
                    ])}
                  >
                    {c.componentName} ×{c.count}
                  </span>
                ))}
              </div>
            )}
            <details className="agent-episode-details">
              <summary>查看需求与决策</summary>
              <p>
                <strong>摘要</strong> {ep.summary}
              </p>
              <p>
                <strong>原始需求</strong> {ep.prompt}
              </p>
              {ep.decisions.length > 0 && (
                <ul>
                  {ep.decisions.map((decision, index) => (
                    <li key={index}>
                      {decision.question} → {decision.choice}
                    </li>
                  ))}
                </ul>
              )}
            </details>
            <div className="agent-episode-actions">
              <small>
                {ep.screens.length} 画板 · {ep.decisions.length} 项决策
              </small>
              <button
                type="button"
                aria-label="@引用"
                data-tip="@引用到对话"
                data-tip-desc={ep.title}
                data-tip-side="top"
                onClick={() => referenceEpisode(ep)}
              >
                @引用
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={ep.pinned ? "取消置顶" : "置顶"}
                data-tip={ep.pinned ? "取消置顶" : "置顶保护"}
                data-tip-side="top"
                aria-pressed={!!ep.pinned}
                onClick={() => togglePinned(ep)}
              >
                {ep.pinned ? <PinOff size={13} /> : <Pin size={13} />}
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="删除档案"
                data-tip="删除记录"
                data-tip-side="top"
                data-tip-desc={ep.title}
                onClick={() => deleteEpisode(ep)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
