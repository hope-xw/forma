import { cancelAndRun, selectInput } from "./react-events";
import {
  type PublishLibraryProps,
  usePublishLibrary,
} from "./usePublishLibrary";
import { Check, Copy } from "./icons";

export function PublishLibrary(props: PublishLibraryProps) {
  const {
    library,
    address,
    setAddress,
    token,
    setToken,
    url,
    notice,
    copied,
    error,
    busy,
    publish,
    copyUrl,
  } = usePublishLibrary(props);

  return (
    <details className="advanced-properties publish-library">
      <summary>发布组件库</summary>
      <form onSubmit={cancelAndRun(publish)}>
        <label>
          发布服务
          <input
            aria-label="组件库发布服务"
            type="url"
            placeholder="本机服务或团队 HTTPS 地址"
            value={address}
            onChange={(ev) => setAddress(ev.target.value)}
          />
        </label>
        <label>
          发布凭证
          <input
            aria-label="组件库发布凭证"
            type="password"
            placeholder="可选"
            autoComplete="off"
            value={token}
            onChange={(ev) => setToken(ev.target.value)}
          />
        </label>
        <button className="primary wide" disabled={busy}>
          {busy ? "发布中…" : "发布修订 r" + library.revision}
        </button>
      </form>
      {notice && (
        <small style={{ color: "var(--forma-success)", display: "block" }}>
          {notice}
        </small>
      )}
      {!!url && (
        <label>
          {["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
            ? "本机订阅地址"
            : "团队订阅地址"}
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <input
              aria-label="可分享的订阅地址"
              readOnly
              value={url}
              style={{ flex: 1, minWidth: 0 }}
              onFocus={selectInput}
            />
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label="复制订阅地址"
              data-tip={copied ? "已复制" : "复制订阅地址"}
              onClick={() => void copyUrl()}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
