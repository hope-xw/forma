import type { DesignDocument } from "../domain/document";
import type { FilePort } from "../application/ports/files";

export function recoveryAction(
  read: () => DesignDocument | null,
  exportRecoveryBackup: FilePort["exportRecoveryBackup"],
) {
  // Read the last committed revision only on request, even if rendering failed.
  return () => {
    try {
      const document = read();
      if (!document) return "暂时没有可导出的设计文件";
      exportRecoveryBackup(document);
      return "已导出恢复备份文件";
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      return `无法导出设计备份：${detail}`;
    }
  };
}
