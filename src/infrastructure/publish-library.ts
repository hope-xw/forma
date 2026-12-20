import type { ComponentLibrary } from "../domain/library-schema";
const PUBLISH_ADDR_KEY = "forma.library-publish-url";
export function lastPublishAddress() {
  try {
    return localStorage.getItem(PUBLISH_ADDR_KEY) ?? "";
  } catch {
    return "";
  }
}
export async function publishLibrary(
  library: ComponentLibrary,
  address: string,
  token: string,
) {
  const trimmed = address.trim();
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(
    location.hostname,
  );
  const endpointBase =
    trimmed ||
    (window.formaDesktop
      ? await window.formaDesktop.localLibraryAddress()
      : localHost
        ? location.origin
        : "");
  if (!endpointBase) throw Error("填写团队的组件库发布服务地址");
  const base = new URL(endpointBase);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw Error("请输入 HTTP 或 HTTPS 服务地址");
  if (
    token &&
    base.protocol !== "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
  )
    throw Error("发布凭证需要 HTTPS 或本机服务");
  if (trimmed) {
    try {
      localStorage.setItem(PUBLISH_ADDR_KEY, trimmed);
    } catch {
      /* ignore storage quota errors */
    }
  }
  const endpoint = new URL(
    base.pathname.replace(/\/$/, "") +
      "/libraries/" +
      encodeURIComponent(library.id),
    base,
  ).href;
  const signal = AbortSignal.timeout(20000);
  const head = await fetch(endpoint, {
    method: "GET",
    credentials: "omit",
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!head.ok && head.status !== 404)
    throw Error("读取远端版本失败 · " + head.status);
  const tag = head.headers.get("etag");
  if (head.ok) {
    const previous = await head.json();
    if (previous.id !== library.id) throw Error("地址属于其他组件库");
    if (JSON.stringify(previous) === JSON.stringify(library)) {
      return { url: endpoint, unchanged: true };
    }
    if (previous.revision >= library.revision)
      throw Error("远端已有相同或更高修订，发布已停止");
    if (!tag) throw Error("发布服务未返回版本标识 ETag");
  }
  const response = await fetch(endpoint, {
    method: "PUT",
    signal,
    redirect: "error",
    credentials: "omit",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(head.ok ? { "If-Match": tag! } : { "If-None-Match": "*" }),
    },
    body: JSON.stringify(library),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.error ?? "发布失败 · " + response.status);
  }
  return { url: endpoint, unchanged: false };
}
