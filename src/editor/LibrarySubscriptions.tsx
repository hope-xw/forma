import { cancelAndRun, onBackdrop } from "./react-events";
import {
  type LibrarySubscriptionsProps,
  useLibrarySubscriptions,
} from "./useLibrarySubscriptions";

import { Rss, X } from "./icons";

export function LibrarySubscriptions(props: LibrarySubscriptionsProps) {
  const {
    e,
    links,
    status,
    message,
    address,
    setAddress,
    busy,
    open,
    setOpen,
    modal,
    life,
    check,
    subscribeLibrary,
    pending,
    installSubscription,
    unsubscribe,
  } = useLibrarySubscriptions(props);

  return (
    <>
      <button
        className="icon-btn icon-btn-sm"
        aria-label="在线组件库"
        data-tip="在线组件库"
        data-tip-desc="订阅地址、检查修订并审阅更新"
        data-tip-side="bottom"
        onClick={() => setOpen(true)}
      >
        <Rss size={15} />
        {!!pending.length && <sup>{pending.length}</sup>}
      </button>
      {open && (
        <div
          className="modal-backdrop"
          onMouseDown={onBackdrop(() => setOpen(false))}
        >
          <div
            ref={modal}
            className="library-update-dialog review-wide"
            style={{ width: "min(540px, 92vw)" }}
            role="dialog"
            aria-modal="true"
            aria-label="在线组件库"
            tabIndex={-1}
          >
            <div className="review-sticky-header">
              <strong>在线组件库</strong>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭在线组件库"
                data-tip="关闭"
                data-tip-kbd="Esc"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="review-scroll-body">
              <form
                onSubmit={cancelAndRun(subscribeLibrary)}
                style={{
                  display: "flex",
                  gap: 6,
                  alignItems: "flex-end",
                  marginBottom: 12,
                }}
              >
                <label style={{ flex: 1 }}>
                  组件库地址
                  <input
                    type="url"
                    required
                    aria-label="组件库地址"
                    placeholder="https://…/library.forma-library.json"
                    value={address}
                    onChange={(ev) => setAddress(ev.target.value)}
                  />
                </label>
                <button
                  className="primary"
                  style={{ height: 26, padding: "0 12px" }}
                  disabled={busy || !address.trim()}
                >
                  {busy ? "正在连接…" : "订阅"}
                </button>
              </form>
              {message && <p role="alert">{message}</p>}
              {!links.length && (
                <p
                  style={{
                    color: "var(--text-muted)",
                    margin: "16px 0",
                    textAlign: "center",
                  }}
                >
                  尚未订阅任何在线组件库。粘贴团队组件库地址即可自动跟踪修订与更新。
                </p>
              )}
              {links.map((link) => {
                const result = status[link.id],
                  lib = result?.library,
                  installed = e.doc.libraries?.[link.id];
                return (
                  <section
                    key={link.id}
                    style={{
                      padding: "10px 0",
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <strong>{link.name}</strong>
                    <p
                      title={link.url}
                      style={{
                        margin: "4px 0 8px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {result?.message ||
                        (lib &&
                        (!installed || lib.revision > installed.revision)
                          ? "可用版本 r" + lib.revision
                          : lib &&
                              installed &&
                              lib.revision < installed.revision
                            ? "远端版本较早 r" + lib.revision
                            : lib &&
                                installed &&
                                JSON.stringify(installed) !==
                                  JSON.stringify(lib)
                              ? "修订号相同，快照内容不同"
                              : lib
                                ? "已是最新版本"
                                : "等待检查")}
                      {installed && " · 本地 r" + installed.revision}
                    </p>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        disabled={result?.message === "检查中…"}
                        onClick={() => void check(link, life.current.signal)}
                      >
                        检查更新
                      </button>
                      {lib &&
                        (!installed || lib.revision > installed.revision) && (
                          <button
                            className="primary"
                            onClick={() => installSubscription(lib)}
                          >
                            {installed ? "查看更新" : "重新安装"}
                          </button>
                        )}
                      <button onClick={() => unsubscribe(link)}>
                        取消订阅
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
            <footer className="review-sticky-footer">
              <button onClick={() => setOpen(false)}>完成</button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
