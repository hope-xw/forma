import { usePanelIntent } from "./usePanelIntent";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Annotation,
  DesignDocument,
  DesignNode,
} from "../domain/document";
import { useEditorPort } from "./useEditorPort";

import { inspectNodeForDev, type DevUnit } from "../compiler/dev-inspect";
import { instanceAncestor, isLocked } from "../domain/tree";

export interface DevModePanelProps {
  document: DesignDocument;
  selectedIds: string[];
  previewBlocked?: boolean;
  onSelectNode(id: string): void;
  onUpdateNode(id: string, patch: Partial<DesignNode>): boolean | void;
  onOpenFullCode(): void;
  onExportReact(): void;
}

type SnippetTab = "css" | "tailwind" | "react";

type PlatformTab = "web" | "react" | "ios" | "android";

function toPascalIdentifier(name: string, fallback = "Component"): string {
  const words = name
    .replace(/[^a-zA-Z0-9_$]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  const pascal = words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  return /^[a-zA-Z_$]/.test(pascal) ? pascal : `${fallback}${pascal}`;
}

function formatCodeConnectImport(
  exportName: string,
  importPath: string,
  componentName: string,
): string {
  if (exportName === "default") {
    const ident = toPascalIdentifier(componentName, "Component");
    return `import ${ident} from "${importPath}";`;
  }
  return `import { ${exportName} } from "${importPath}";`;
}

export function useDevModePanel({
  document,
  selectedIds,
  previewBlocked = false,
  onSelectNode,
  onUpdateNode,
  onOpenFullCode,
  onExportReact,
}: DevModePanelProps) {
  const host = useEditorPort("host");

  const [unit, setUnit] = useState<DevUnit>("px");
  const [snippetTab, setSnippetTab] = useState<SnippetTab>("css");
  const [platform, setPlatform] = useState<PlatformTab>("web");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const primaryNode = useMemo(() => {
    const id = selectedIds[0];
    return id ? (document.nodes.find((n) => n.id === id) ?? null) : null;
  }, [document.nodes, selectedIds]);

  const inspection = useMemo(() => {
    if (!primaryNode) return null;
    try {
      return inspectNodeForDev(document, primaryNode.id, unit);
    } catch {
      return null;
    }
  }, [document, primaryNode, unit]);

  const codeConnectInfo = useMemo(() => {
    const ref = primaryNode?.instance;
    if (!ref) return null;
    const lib = document.libraries?.[ref.libraryId];
    const component = lib?.components.find((c) => c.id === ref.componentId);
    if (!component?.codeConnect) return null;
    return {
      componentName: component.name,
      codeConnect: component.codeConnect,
      importStatement: formatCodeConnectImport(
        component.codeConnect.exportName,
        component.codeConnect.importPath,
        component.name,
      ),
    };
  }, [document.libraries, primaryNode]);

  const readyItems = useMemo(() => {
    const items = document.nodes.filter(
      (n) => n.devStatus === "ready" || n.devStatus === "completed",
    );
    return items.sort((a, b) => {
      if (a.devStatus === b.devStatus) return 0;
      return a.devStatus === "ready" ? -1 : 1;
    });
  }, [document.nodes]);

  const rootContainers = useMemo(
    () =>
      document.nodes.filter(
        (n) =>
          !n.parentId &&
          (n.type === "frame" || n.type === "section") &&
          !n.hidden,
      ),
    [document.nodes],
  );

  const handleCopy = async (key: string, text: string) => {
    const ok = await host.copyText(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    }
  };

  const canSetDevStatus =
    primaryNode &&
    (primaryNode.type === "frame" ||
      primaryNode.type === "section" ||
      Boolean(primaryNode.instance) ||
      Boolean(primaryNode.componentSet));

  const disabled =
    !primaryNode ||
    previewBlocked ||
    isLocked(document, primaryNode.id) ||
    Boolean(instanceAncestor(document, primaryNode.id));
  const current = useRef({
    documentId: document.id,
    nodeId: primaryNode?.id,
    disabled,
  });
  current.current = {
    documentId: document.id,
    nodeId: primaryNode?.id,
    disabled,
  };
  function updateNode(nodeId: string, patch: Partial<DesignNode>) {
    if (
      current.current.documentId !== document.id ||
      current.current.nodeId !== nodeId ||
      current.current.disabled
    )
      return false;
    return onUpdateNode(nodeId, patch);
  }
  return {
    document,
    selectedIds,
    onSelectNode,
    onOpenFullCode,
    onExportReact,
    unit,
    setUnit,
    snippetTab,
    setSnippetTab,
    platform,
    setPlatform,
    copiedKey,
    primaryNode,
    inspection,
    codeConnectInfo,
    readyItems,
    rootContainers,
    handleCopy,
    canSetDevStatus,
    disabled,
    updateNode,
  };
}

export type AnnotationEditorProps = {
  nodeId: string;
  annotations: Annotation[];
  disabled: boolean;
  updateNode: DevModePanelProps["onUpdateNode"];
};
export function useAnnotationEditor({
  nodeId,
  annotations,
  disabled,
  updateNode,
}: AnnotationEditorProps) {
  const [addingNote, setAddingNote] = useState(false);
  const [noteCategory, setNoteCategory] =
    useState<Annotation["category"]>("spec");
  usePanelIntent(["annotation"], () => {
    if (disabled) return;
    setAddingNote(true);
  });
  const [noteText, setNoteText] = useState("");
  const [noteProps, setNoteProps] = useState<string[]>([]);

  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");
  // The host can catch transaction errors and return void. Acknowledge the write
  // only once this layer contains the submitted annotation.
  useEffect(() => {
    if (submittedId && annotations.some((note) => note.id === submittedId)) {
      setSubmittedId(null);
      setNoteText("");
      setNoteProps([]);
      setSaveError("");
      setAddingNote(false);
    }
  }, [annotations, submittedId]);
  const submitAnnotation = () => {
    if (disabled) return;
    const text = noteText.trim();
    if (!text) return;
    const next: Annotation = {
      id: crypto.randomUUID(),
      category: noteCategory,
      text,
      ...(noteProps.length ? { properties: noteProps } : {}),
    };
    try {
      if (updateNode(nodeId, { annotations: [...annotations, next] }) === false)
        return;
      setSubmittedId(next.id);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    }
  };

  const removeAnnotation = (annotationId: string) => {
    if (disabled) return;
    const next = annotations.filter((a) => a.id !== annotationId);
    updateNode(nodeId, { annotations: next });
  };

  const toggleNoteProp = (tag: string) => {
    setNoteProps((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };
  return {
    discardNote() {
      setAddingNote(false);
      setNoteText("");
      setNoteProps([]);
    },

    annotations,
    disabled,
    addingNote,
    setAddingNote,
    noteCategory,
    setNoteCategory,
    noteText,
    setNoteText,
    noteProps,
    setNoteProps,
    saveError,
    submitAnnotation,
    removeAnnotation,
    toggleNoteProp,
  };
}

export function navigateTabs(event: React.KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>(
      'button[role="tab"]',
    ),
  );
  const index = tabs.findIndex((tab) => tab === event.target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? tabs.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) %
          tabs.length;
  tabs[next].focus();
  tabs[next].click();
}
