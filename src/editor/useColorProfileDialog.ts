import { useEditorPort } from "./useEditorPort";
import { useState } from "react";
import { changeProfile, type ColorProfile } from "../domain/color-profile";
import type { DesignDocument } from "../domain/document";
import { useModalDialog } from "./useModalDialog";

export type ColorProfileDialogProps = {
  doc: DesignDocument;
  save: (doc: DesignDocument) => void;
  close: () => void;
};
export function useColorProfileDialog({
  doc,
  save,
  close,
}: ColorProfileDialogProps) {
  const { preferredProfile, setPreferredProfile } = useEditorPort("files");

  const current = doc.colorProfile ?? "srgb";
  const [target, setTarget] = useState(current);
  const [mode, setMode] = useState<"assign" | "convert">("assign");
  const [output, setOutput] = useState(doc.exportColorProfile ?? "file");
  const [preferred, setPreferred] = useState(preferredProfile);
  const ref = useModalDialog(true, close);
  const supportsP3 =
    typeof window !== "undefined" &&
    window.matchMedia?.("(color-gamut: p3)").matches;
  const dirty =
    current !== target ||
    output !== (doc.exportColorProfile ?? "file") ||
    preferred !== preferredProfile();
  const applyColorProfile = (ev: React.SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (current !== target || output !== (doc.exportColorProfile ?? "file"))
      save({
        ...changeProfile(doc, target, mode),
        exportColorProfile:
          output === "file" ? undefined : (output as ColorProfile),
      });
    if (preferred !== preferredProfile()) setPreferredProfile(preferred);
    close();
  };
  return {
    close,
    current,
    target,
    setTarget,
    mode,
    setMode,
    output,
    setOutput,
    preferred,
    setPreferred,
    ref,
    supportsP3,
    dirty,
    applyColorProfile,
  };
}
