import { useEditorPort } from "../useEditorPort";
import type { PersistedAgentTurn } from "../../agent/harness/types";

export type DeliveryFilesCardProps = {
  delivery: NonNullable<PersistedAgentTurn["delivery"]>;
  locate?(id: string): void;
  preview?(id: string): void;
};
export function useDeliveryFilesCard({
  delivery,
  locate,
  preview,
}: DeliveryFilesCardProps) {
  const { download } = useEditorPort("files");

  const { startId, files } = delivery;
  const downloadAttachment = (filename: string, blob: Blob) =>
    download(filename, blob);
  return { locate, preview, startId, files, downloadAttachment };
}
