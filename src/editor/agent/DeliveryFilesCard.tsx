import type { PersistedAgentTurn } from "../../agent/harness/types";
import { download } from "../../infrastructure/storage";

export function DeliveryFilesCard({
  delivery,
  locate,
  preview,
}: {
  delivery: NonNullable<PersistedAgentTurn["delivery"]>;
  locate?(id: string): void;
  preview?(id: string): void;
}) {
  return (
    <section className="agent-scope-card" role="group" aria-label="本轮交付物">
      <strong>本轮交付物</strong>
      <small>文件保留本轮完成时的版本</small>
      {delivery.files.map((f) => (
        <div key={f.kind}>
          {f.blob ? (
            <>
              <button
                type="button"
                className="wide"
                onClick={() => download(f.filename, f.blob!)}
              >
                {f.kind === "react_project"
                  ? "下载 React 工程"
                  : "下载可编辑设计稿"}
              </button>
              <small>
                {f.kind === "react_project"
                  ? "整文件源码 ZIP 已生成 · 未执行独立构建"
                  : "当前设计文件 · .forma"}{" "}
                · {Math.max(1, Math.round(f.blob.size / 1024))} KB
              </small>
            </>
          ) : (
            <p role="status">
              {f.kind === "react_project" ? "React 工程" : "可编辑设计稿"}未生成
              · {f.error ?? "文件不可用"}
            </p>
          )}
        </div>
      ))}
      {delivery.startId && (locate || preview) && (
        <div className="agent-chips-row">
          {locate && (
            <button type="button" onClick={() => locate(delivery.startId!)}>
              定位当前画板
            </button>
          )}
          {preview && (
            <button type="button" onClick={() => preview(delivery.startId!)}>
              试玩当前原型
            </button>
          )}
        </div>
      )}
    </section>
  );
}
