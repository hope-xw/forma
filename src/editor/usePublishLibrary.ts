import { useEditorPort } from "./useEditorPort";
import { useState } from "react";
import type { ComponentLibrary } from "../domain/library-schema";

export type PublishLibraryProps = { library: ComponentLibrary };
export function usePublishLibrary({ library }: PublishLibraryProps) {
  const { lastPublishAddress, publishLibrary } = useEditorPort("libraries");
  const host = useEditorPort("host");

  const [address, setAddress] = useState(lastPublishAddress),
    [token, setToken] = useState(""),
    [url, setUrl] = useState(""),
    [notice, setNotice] = useState(""),
    [copied, setCopied] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function publish() {
    setBusy(true);
    setError("");
    setNotice("");
    setUrl("");
    try {
      const result = await publishLibrary(library, address, token);
      setUrl(result.url);
      setNotice(
        (result.unchanged ? "远端已是相同快照 r" : "已发布修订 r") +
          library.revision,
      );
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "无法连接发布服务，请检查服务地址和允许的编辑器来源"
          : err instanceof Error
            ? err.message
            : String(err),
      );
    } finally {
      setBusy(false);
    }
  }
  async function copyUrl() {
    if (!url) return;
    try {
      await host.writeClipboard(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore clipboard deny */
    }
  }
  return {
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
  };
}
