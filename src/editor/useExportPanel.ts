import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSvgPreview } from "./useSvgPreview";
import { useEditorPort } from "./useEditorPort";

import type {
  DesignDocument,
  DesignNode,
  ExportSetting,
} from "../domain/document";
import { isLocked } from "../domain/tree";
import { svgAsset } from "../compiler/svg-export";
import {
  collectExportTargets,
  nodeExportTargets,
} from "../application/export-targets";
import { useModalDialog } from "./useModalDialog";

export interface ExportPanelProps {
  document: DesignDocument;
  node: DesignNode;
  previewBlocked?: boolean;
  onUpdateSettings(settings: NonNullable<DesignNode["exportSettings"]>): void;
  onOpenBatchExport?(): void;
}

export interface BatchExportModalProps {
  open: boolean;
  document: DesignDocument;
  onClose(): void;
}

export const MAX_EXPORT_ROWS = 16;

function safeFileStem(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .trim()
      .replace(/[. ]+$/, "") || "Forma"
  );
}

function nextPresetFor(existing: ExportSetting[]): ExportSetting {
  const has2x = existing.some((s) => s.scale === 2 && s.format === "png");
  const has3x = existing.some((s) => s.scale === 3 && s.format === "png");
  const hasSvg = existing.some((s) => s.format === "svg");
  if (!has2x) {
    return {
      id: crypto.randomUUID(),
      format: "png",
      scale: 2,
      suffix: "",
    };
  }
  if (!has3x) {
    return {
      id: crypto.randomUUID(),
      format: "png",
      scale: 3,
      suffix: "",
    };
  }
  if (!hasSvg) {
    return {
      id: crypto.randomUUID(),
      format: "svg",
      scale: 1,
      suffix: "",
    };
  }
  return {
    id: crypto.randomUUID(),
    format: "png",
    scale: 1,
    suffix: "",
  };
}

export function useExportPanel({
  document,
  node,
  previewBlocked = false,
  onUpdateSettings,
  onOpenBatchExport,
}: ExportPanelProps) {
  const { downloadAsset, downloadAssets } = useEditorPort("delivery");

  const fallbackRow = useMemo<ExportSetting>(
    () => ({
      id: crypto.randomUUID(),
      format: "png",
      scale: 1,
      suffix: "",
    }),
    [document.id, node.id],
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [localBatchOpen, setLocalBatchOpen] = useState(false);

  const layerLocked = useMemo(
    () => isLocked(document, node.id),
    [document, node.id],
  );
  const locked = previewBlocked || layerLocked;
  const hasSavedSettings = (node.exportSettings?.length ?? 0) > 0;
  const rows: ExportSetting[] = hasSavedSettings
    ? node.exportSettings!
    : [fallbackRow];

  const [activeRow, setActiveRow] = useState<string>();
  const activeIndex = Math.max(
    0,
    rows.findIndex((row) => row.id === activeRow),
  );
  const primaryRow = rows[activeIndex];
  const targets = nodeExportTargets(node, rows);
  // A single download cannot create the folders used within a ZIP.
  const filename =
    rows.length === 1
      ? targets[0].path.split("/").at(-1)!
      : targets[activeIndex].path;

  // Live SVG preview (computed only when collapsible preview is open)
  const previewAsset = useMemo(() => {
    if (!previewOpen) return null;
    try {
      return svgAsset(document, node.id);
    } catch {
      return null;
    }
  }, [previewOpen, document, node.id]);

  const previewSvg = previewAsset?.svg;
  // Match the painted extent (including effects), then scale exactly once.
  // SVGs retain fractional dimensions while raster targets use whole pixels.
  const outputDimension = (size: number) => {
    const scaled = size * primaryRow.scale;
    return primaryRow.format === "svg"
      ? Number(scaled.toFixed(4))
      : Math.max(1, Math.round(scaled));
  };
  const outputSize = previewAsset
    ? outputDimension(previewAsset.width) +
      "×" +
      outputDimension(previewAsset.height)
    : undefined;
  const previewUrl = useSvgPreview(previewSvg);
  const updateRow = (index: number, patch: Partial<ExportSetting>) => {
    if (locked) return;
    setError("");
    setActiveRow(rows[index].id);
    const next = rows.map((row, i) =>
      i === index ? { ...row, ...patch } : row,
    );
    onUpdateSettings(next);
  };

  const addRow = () => {
    if (locked || rows.length >= MAX_EXPORT_ROWS) return;
    setError("");
    const added = nextPresetFor(rows);
    setActiveRow(added.id);
    onUpdateSettings([...rows, added]);
  };

  const removeRow = (index: number) => {
    if (locked || !hasSavedSettings) return;
    setError("");
    const next = rows.filter((_, i) => i !== index);
    onUpdateSettings(next);
  };

  const handleExport = async () => {
    setExporting(true);
    setError("");
    try {
      if (rows.length === 1) {
        await downloadAsset(document, node.id, rows[0]!, filename);
      } else {
        await downloadAssets(
          document,
          targets,
          `${safeFileStem(node.name)}-exports.zip`,
        );
      }
    } catch (err) {
      setError(
        `导出素材失败：${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setExporting(false);
    }
  };

  const handleOpenBatch = () => {
    if (onOpenBatchExport) onOpenBatchExport();
    else setLocalBatchOpen(true);
  };
  return {
    document,
    node,
    onOpenBatchExport,
    previewOpen,
    setPreviewOpen,
    exporting,
    error,
    localBatchOpen,
    setLocalBatchOpen,
    locked,
    hasSavedSettings,
    rows,
    setActiveRow,
    primaryRow,
    filename,
    outputSize,
    previewUrl,
    updateRow,
    addRow,
    removeRow,
    handleExport,
    handleOpenBatch,
  };
}

export function useBatchExportModal({
  open,
  document,
  onClose,
}: BatchExportModalProps) {
  const { downloadAssets } = useEditorPort("delivery");

  const dialogRef = useModalDialog(open, onClose, true);
  const targets = useMemo(
    () => (open ? collectExportTargets(document) : []),
    [open, document],
  );

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    if (open) {
      setSelectedPaths(new Set(targets.map((t) => t.path)));
      setError("");
    }
  }, [open, targets]);

  if (!open) return null;

  const selectedTargets = targets.filter((t) => selectedPaths.has(t.path));
  const allChecked =
    targets.length > 0 && selectedPaths.size === targets.length;

  const toggleAll = () => {
    if (allChecked) setSelectedPaths(new Set());
    else setSelectedPaths(new Set(targets.map((t) => t.path)));
  };

  const toggleOne = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleBatchDownload = async () => {
    if (!selectedTargets.length) return;
    setBusy(true);
    setError("");
    try {
      await downloadAssets(
        document,
        selectedTargets,
        `${safeFileStem(document.name)}-assets.zip`,
      );
      onClose();
    } catch (err) {
      setError(
        `批量导出失败：${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBusy(false);
    }
  };
  return {
    onClose,
    dialogRef,
    targets,
    selectedPaths,
    busy,
    error,
    selectedTargets,
    allChecked,
    toggleAll,
    toggleOne,
    handleBatchDownload,
  };
}

export type ExportSuffixProps = {
  label: string;
  scale: number;
  suffix: string;
  disabled: boolean;
  commit(value: string): void;
};
export function useExportSuffix({
  label,
  scale,
  suffix,
  disabled,
  commit,
}: ExportSuffixProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    setDraft(null);
  }, [suffix, disabled]);
  function handleSuffixKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      cancelled.current = ev.key === "Escape";
      ev.currentTarget.blur();
    }
  }
  function finishSuffix() {
    if (!cancelled.current && !disabled && draft !== null && draft !== suffix)
      commit(draft);
    cancelled.current = false;
    setDraft(null);
  }
  return {
    handleSuffixKey,
    finishSuffix,
    label,
    scale,
    suffix,
    disabled,
    draft,
    setDraft,
  };
}
