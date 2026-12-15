import type { DesignDocument } from "../domain/document";
import {
  compareProtectedFlow,
  flowPageId,
  protectedFlowSchema,
  type ProtectedFlow,
} from "../domain/protected-flow";

const maxLength = 512 * 1024;

function storageKey(fileKey: string, doc: DesignDocument) {
  if (!fileKey.trim()) throw Error("无法识别当前文件，不能读写保护流程");
  return (
    "forma.protected-flow." + JSON.stringify([fileKey, doc.id, flowPageId(doc)])
  );
}

function validate(doc: DesignDocument, value: unknown) {
  const result = protectedFlowSchema.safeParse(value);
  if (!result.success)
    throw Error("保护流程记录损坏或版本不受支持，请清除后重新记录");
  const flow = result.data;
  if (flow.documentId !== doc.id || flow.pageId !== flowPageId(doc))
    throw Error("保护流程与当前文件或页面不匹配");
  return flow;
}

export function loadProtectedFlow(
  fileKey: string,
  doc: DesignDocument,
): ProtectedFlow | null {
  const key = storageKey(fileKey, doc);
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    throw Error("无法读取本机存储，请检查浏览器存储权限");
  }
  if (raw === null) return null;
  let value: unknown;
  try {
    if (raw.length > maxLength) throw Error();
    value = JSON.parse(raw);
  } catch {
    throw Error("保护流程记录损坏，请清除后重新记录");
  }
  // Keep a valid baseline available for comparison even after an action or
  // board has been deleted. Applicability is rechecked before restoration.
  return validate(doc, value);
}

export function saveProtectedFlow(
  fileKey: string,
  doc: DesignDocument,
  flow: ProtectedFlow | null,
): void {
  const key = storageKey(fileKey, doc);
  if (flow === null) {
    try {
      localStorage.removeItem(key);
    } catch {
      throw Error("无法清除保护流程，请检查本机存储权限");
    }
    return;
  }
  const checked = validate(doc, flow);
  if (checked.revision !== doc.revision)
    throw Error("文件已变化，请重新预览后再保护流程");
  for (const {
    step,
    actual,
    changedTarget,
    changedText,
    blocked,
  } of compareProtectedFlow(doc, checked)) {
    if (blocked) throw Error(blocked);
    if (
      !actual ||
      changedTarget ||
      changedText ||
      step.sourceName !== actual.sourceName ||
      step.targetName !== actual.targetName
    )
      throw Error("步骤与当前设计不一致，请重新预览后再保护流程");
  }
  const raw = JSON.stringify(checked);
  if (raw.length > maxLength) throw Error("保护流程过长，请减少步骤");
  try {
    localStorage.setItem(key, raw);
  } catch {
    throw Error("无法保存保护流程，请检查本机存储权限和剩余空间");
  }
}
