import type {
  DeliveryFileKind,
  DesignTaskPlan,
  PersistedAgentTurn,
  TurnDeliveryFile,
} from "../../agent/harness/types";
import type { DesignDocument } from "../../domain/document";
import { ancestors } from "../../domain/tree";
import {
  formaFilename,
  formaPackageBlob,
} from "../../infrastructure/native-document";

const fileKinds: DeliveryFileKind[] = ["editable_design", "react_project"];
const targets: Record<DeliveryFileKind, string> = {
  editable_design:
    "(?:可编辑(?:的)?(?:设计)?(?:稿件?|文件)|设计源文件|原生设计文件|\\.forma\\b|editable (?:design|source)(?: file)?)",
  react_project:
    "(?:React(?:\\s*\\+\\s*(?:TypeScript|TS))?\\s*(?:工程|项目|源码|project|app|source|zip)|(?:工程|项目)\\s*ZIP|react[ -]project)",
};

/** Deterministic fallback for old/model-less plans; an explicit exclusion wins. */
export function requestedDeliveryFiles(
  brief: string,
  declared: readonly DeliveryFileKind[] = [],
) {
  return fileKinds.filter((k) => {
    const noun = targets[k];
    const chunks = brief.split(/[,，。；;！!？?\n]/);
    if (
      chunks.some((c) =>
        new RegExp(
          "(?:不要|不用|无需|不需|别|不必|不含|without|do not|don't|no )[^。；;]{0,20}" +
            noun,
          "i",
        ).test(c),
      )
    )
      return false;
    return (
      declared.includes(k) || chunks.some((c) => new RegExp(noun, "i").test(c))
    );
  });
}

export async function prepareTurnDelivery(
  input: {
    doc: DesignDocument;
    kinds: DeliveryFileKind[];
    plan?: DesignTaskPlan;
    rootIds?: string[];
    selection?: string | null;
    appVersion?: string;
  },
  produceZip = async (doc: DesignDocument, start: string[], scope: "file") => {
    const { prepareReactProjectBlob } =
      await import("../../infrastructure/export-project");
    return prepareReactProjectBlob(doc, start, scope);
  },
): Promise<NonNullable<PersistedAgentTurn["delivery"]>> {
  const { doc, kinds, plan } = input;
  const planned =
    plan?.screens.find((s) => s.role === "primary")?.artboardId ??
    plan?.screens[0]?.artboardId;
  const anchor = [planned, input.rootIds?.[0], input.selection].find(
    (id): id is string => !!id && doc.nodes.some((n) => n.id === id),
  );
  const startId =
    anchor &&
    ([doc.nodes.find((n) => n.id === anchor), ...ancestors(doc, anchor)]
      .filter((n) => n?.type === "frame")
      .at(-1)?.id ??
      anchor);
  const stem = formaFilename(doc.name).slice(0, -6);
  const files: TurnDeliveryFile[] = [];
  for (const kind of new Set(kinds)) {
    const filename =
      kind === "react_project" ? stem + "-react.zip" : formaFilename(doc.name);
    try {
      const blob =
        kind === "react_project"
          ? await produceZip(doc, startId ? [startId] : [], "file")
          : formaPackageBlob(doc, { appVersion: input.appVersion });
      if (!blob.size) throw Error("文件为空");
      files.push({ kind, filename, blob });
    } catch (error) {
      files.push({
        kind,
        filename,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { revision: doc.revision, startId, files };
}
