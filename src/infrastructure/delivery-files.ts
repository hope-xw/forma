import type { TurnDeliveryInput } from "../application/ports/delivery";
import type {
  PersistedAgentTurn,
  TurnDeliveryFile,
} from "../contracts/agent-session";
import type { DesignDocument } from "../domain/document";
import { ancestors } from "../domain/tree";
import { formaFilename, formaPackageBlob } from "./native-document";
export { requestedDeliveryFiles } from "../application/delivery-files";

export async function prepareTurnDelivery(
  input: TurnDeliveryInput,
  produceZip = async (doc: DesignDocument, start: string[], scope: "file") => {
    const { prepareReactProjectBlob } = await import("./export-project");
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
