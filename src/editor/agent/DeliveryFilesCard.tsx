import type { PersistedAgentTurn } from "../../agent/harness/types";
import { download } from "../../infrastructure/storage";
import {
  AlertTriangle,
  Download,
  FileCode2,
  Frame,
  Play,
  LocateFixed,
} from "../icons";

export function DeliveryFilesCard({
  delivery,
  locate,
  preview,
}: {
  delivery: NonNullable<PersistedAgentTurn["delivery"]>;
  locate?(id: string): void;
  preview?(id: string): void;
}) {
  const { startId, files } = delivery;
  return (
    <div
      className="agent-scope-card agent-files"
      role="group"
      aria-label="本轮交付物"
    >
      <div className="agent-files-heading">
        <strong>本轮交付物</strong>
        <small>保留完成时的版本</small>
      </div>
      {files.map(({ kind, filename, blob, error }) => {
        const project = kind === "react_project";
        const Icon = project ? FileCode2 : Frame;
        const label = project ? "React 工程" : "可编辑设计稿";
        return blob ? (
          <button
            type="button"
            key={kind}
            className="agent-file-download"
            aria-label={project ? "下载 React 工程" : "下载可编辑设计稿"}
            data-tip={project ? "下载 React 工程" : "下载可编辑设计稿"}
            data-tip-desc={filename}
            data-tip-side="top"
            onClick={() => download(filename, blob)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>
              <strong>{label}</strong>
              <small>
                {project ? "ZIP" : ".forma"} ·{" "}
                {Math.max(1, Math.round(blob.size / 1024))} KB
                {project && " · 未独立构建"}
              </small>
            </span>
            <Download size={14} aria-hidden="true" />
          </button>
        ) : (
          <div className="agent-file-error" role="status" key={kind}>
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              {label}未生成 · {error ?? "文件不可用"}
            </span>
          </div>
        );
      })}
      {startId && (locate || preview) && (
        <div className="agent-file-actions">
          {locate && (
            <button type="button" onClick={() => locate(startId)}>
              <LocateFixed size={13} aria-hidden="true" />
              定位当前画板
            </button>
          )}
          {preview && (
            <button type="button" onClick={() => preview(startId)}>
              <Play size={13} aria-hidden="true" />
              试玩当前原型
            </button>
          )}
        </div>
      )}
    </div>
  );
}
