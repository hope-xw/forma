import { useEditorPort } from "./useEditorPort";
import { useEffect, useState } from "react";
import type { AgentStatusResponse } from "../application/ports/agent";
import { compactModelLabel } from "./agent/agent-copy";
import type { OpenFileTab } from "../application/ports/files";
import { useModalDialog } from "./useModalDialog";
import type { WorkspaceHomeProps } from "./useWorkspaceHome";

export interface WorkspaceHomeShellProps {
  onOpenFileTab?: OpenFileTab;
  onOpenExampleTab?: WorkspaceHomeProps["onOpenExampleTab"];
  openFileKeys?: ReadonlySet<string>;
}

export type HomeIntegrationsGuideDialogProps = {
  open: boolean;
  onClose(): void;
  onOpenFileTab?: OpenFileTab;
};
export function useHomeIntegrationsGuideDialog({
  open,
  onClose,
  onOpenFileTab,
}: HomeIntegrationsGuideDialogProps) {
  const { createDesignTab, newDesignFile } = useEditorPort("files");

  const dialogRef = useModalDialog(open, onClose);
  const [creating, setCreating] = useState(false);
  if (!open) return null;
  const createFromGuide = () => {
    setCreating(true);
    const create = onOpenFileTab
      ? createDesignTab(onOpenFileTab, "blank").then(onClose)
      : newDesignFile({ preset: "blank" });
    void create.catch(() => setCreating(false));
  };
  return { onClose, dialogRef, creating, createFromGuide };
}

export function useWorkspaceHomeShell({
  onOpenFileTab,
  onOpenExampleTab,
  openFileKeys,
}: WorkspaceHomeShellProps) {
  const host = useEditorPort("host");
  const { hasConfiguredAgentHint, fetchAgentStatus } = useEditorPort("agent");
  const { readNativeDocument, createDocumentTab, createBrowserFile } =
    useEditorPort("files");
  const { loadFonts } = useEditorPort("assets");

  const [agentStatus, setAgentStatus] = useState<AgentStatusResponse | null>(
    null,
  );
  const [modelConfigOpen, setModelConfigOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const appVersion = host.desktop()?.version || __FORMA_VERSION__;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void (async () => {
      let shouldHydrate = hasConfiguredAgentHint();
      const desktopBridge = host.desktop();
      if (!shouldHydrate && desktopBridge?.hasConfiguredAgent) {
        try {
          shouldHydrate = await desktopBridge.hasConfiguredAgent();
        } catch {
          shouldHydrate = false;
        }
      }
      if (!shouldHydrate || !active) return;
      try {
        const status = await fetchAgentStatus(controller.signal);
        if (active) setAgentStatus(status);
      } catch {
        /* Keep home usable when local agent service is offline. */
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const agentConnectedLabel =
    agentStatus?.configured && agentStatus.activeProfile
      ? compactModelLabel(agentStatus.activeProfile.selectedModel)
      : null;
  const openNativeFile = async (file: File, projectId: string | null) => {
    const doc = await readNativeDocument(file);
    await loadFonts(doc.fonts);
    if (onOpenFileTab) await createDocumentTab(onOpenFileTab, doc, projectId);
    else host.navigate(await createBrowserFile(doc, projectId));
  };
  return {
    onOpenFileTab,
    onOpenExampleTab,
    openFileKeys,
    agentStatus,
    setAgentStatus,
    modelConfigOpen,
    setModelConfigOpen,
    integrationsOpen,
    setIntegrationsOpen,
    releaseNotesOpen,
    setReleaseNotesOpen,
    appVersion,
    agentConnectedLabel,
    openNativeFile,
  };
}
