import { useEditorPort } from "./useEditorPort";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type {
  ReconstructComponentStrictness,
  ReconstructSourceKind,
} from "../application/vision-reconstruct";
import type { ComponentLibrary } from "../domain/library-schema";
import { useModalDialog } from "./useModalDialog";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export interface SketchReconstructAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface SketchReconstructSubmitPayload {
  attachment: SketchReconstructAttachment;
  sourceKind: ReconstructSourceKind;
  targetLibraryId?: string;
  strictness: ReconstructComponentStrictness;
  notes: string;
}

export interface SketchReconstructModalProps {
  open: boolean;
  libraries: ComponentLibrary[];
  activeLibraryId?: string | null;
  supportsVision: boolean;
  initialAttachment?: SketchReconstructAttachment | null;
  busy?: boolean;
  onClose(): void;
  onOpenModelConfig(): void;
  onSubmit(payload: SketchReconstructSubmitPayload): void;
}

export function useSketchReconstructModalInner({
  libraries,
  activeLibraryId,
  supportsVision,
  initialAttachment = null,
  busy = false,
  onClose,
  onOpenModelConfig,
  onSubmit,
}: Omit<SketchReconstructModalProps, "open">) {
  const host = useEditorPort("host");

  const dialog = useModalDialog(true, onClose);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialLibraryId =
    activeLibraryId && libraries.some((lib) => lib.id === activeLibraryId)
      ? activeLibraryId
      : (libraries[0]?.id ?? "");

  const [sourceKind, setSourceKind] =
    useState<ReconstructSourceKind>("screenshot");
  const [targetLibraryId, setTargetLibraryId] = useState(initialLibraryId);
  const [strictness, setStrictness] =
    useState<ReconstructComponentStrictness>("hybrid-native");
  const [notes, setNotes] = useState("");
  const [attachment, setAttachment] =
    useState<SketchReconstructAttachment | null>(initialAttachment);
  const [dragOver, setDragOver] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setAttachment(initialAttachment ?? null);
    setLocalError("");
  }, [initialAttachment]);

  const stopHotkeyPropagation = (ev: ReactKeyboardEvent<HTMLElement>) => {
    if (ev.key !== "Escape") {
      ev.stopPropagation();
    }
  };

  const loadImageFile = (file: File) => {
    setLocalError("");
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setLocalError("仅支持 PNG、JPG、WebP 格式的参考截图或草图。");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setLocalError("参考图片体积不能超过 8 MB，请压缩后重试。");
      return;
    }
    void host.readImageUrl(file).then(
      (dataUrl) =>
        setAttachment({
          name: file.name || "reference-image.png",
          mimeType: file.type,
          dataUrl,
        }),
      (error) =>
        setLocalError(error instanceof Error ? error.message : String(error)),
    );
  };

  const handleDrop = (ev: ReactDragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    setDragOver(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) loadImageFile(file);
  };

  const handlePaste = (ev: ReactClipboardEvent<HTMLElement>) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file" && ALLOWED_MIME_TYPES.has(item.type)) {
        const file = item.getAsFile();
        if (file) {
          ev.preventDefault();
          loadImageFile(file);
          break;
        }
      }
    }
  };

  const canSubmit = Boolean(attachment) && supportsVision && !busy;
  const submitReconstruction = () => {
    if (!attachment) return;
    onSubmit({
      attachment,
      sourceKind,
      ...(targetLibraryId ? { targetLibraryId } : {}),
      strictness,
      notes: notes.trim(),
    });
  };

  return {
    submitReconstruction,
    libraries,
    supportsVision,
    busy,
    onClose,
    onOpenModelConfig,
    dialog,
    fileInputRef,
    sourceKind,
    setSourceKind,
    targetLibraryId,
    setTargetLibraryId,
    strictness,
    setStrictness,
    notes,
    setNotes,
    attachment,
    setAttachment,
    dragOver,
    setDragOver,
    localError,
    stopHotkeyPropagation,
    loadImageFile,
    handleDrop,
    handlePaste,
    canSubmit,
  };
}
