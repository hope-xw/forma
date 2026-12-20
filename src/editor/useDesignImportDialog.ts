import { useEditorPort } from "./useEditorPort";
import type { DesignImportJob } from "../application/ports/assets";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  classifyImportIssue,
  importSummary,
  issueWeight,
  type ImportIssueCategory,
  type ImportSummary,
} from "../application/import-summary";
import type {
  DesignDocument,
  ImportIssue,
  ImportReport,
} from "../domain/document";
import { useModalDialog } from "./useModalDialog";

function groupDetailKey(detail: string): string {
  const paren = detail.indexOf("（共 ");
  if (paren > 0) return detail.slice(0, paren);
  const colon = detail.indexOf("：");
  if (
    colon > 0 &&
    /覆盖路径|共享样式缺失|换件主件|颜色变量缺失|未映射覆盖/.test(detail)
  )
    return detail.slice(0, colon);
  const guidAt = detail.indexOf(" fig-");
  if (guidAt > 0) return detail.slice(0, guidAt);
  return detail;
}

interface GroupedIssue {
  key: string;
  label: string;
  category: ImportIssueCategory;
  total: number;
  items: ImportIssue[];
}

export type DesignImportDialogProps = {
  file?: File;
  targetProjectId?: string | null;
  existing?: DesignDocument;
  close(): void;
  locate?(pageId: string, nodeId: string): void;
  onImported?(target: { fileKey: string; title: string }): void;
};
export function useDesignImportDialog({
  file,
  targetProjectId,
  existing,
  close,
  locate,
  onImported,
}: DesignImportDialogProps) {
  const { assignFileToProject } = useEditorPort("memory");
  const host = useEditorPort("host");
  const { importDesign } = useEditorPort("assets");
  const { download } = useEditorPort("files");

  const [preview, setPreview] = useState<{
    report: ImportReport;
    summary: ImportSummary;
  }>();
  const reader = useRef<DesignImportJob>(undefined);
  const [error, setError] = useState("");
  const [stage, setStage] = useState("正在读取设计文件");
  const [saving, setSaving] = useState(false);
  const [limit, setLimit] = useState(50);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ImportIssueCategory | "all">("all");
  const [viewMode, setViewMode] = useState<"auto" | "grouped" | "flat">("auto");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const savedFile = useRef<{ key: string; url: string } | null>(null);
  async function openSavedFile(result: { key: string; url: string }) {
    try {
      if (targetProjectId) {
        if (!result.key) throw new Error("缺少本机文件标识");
        await assignFileToProject(result.key, targetProjectId, {
          migrateDraftEpisodes: false,
          requireDurable: true,
        });
      }
      if (onImported && result.key) {
        const title =
          (preview?.report.filename || file?.name || "导入的设计").replace(
            /\.(fig|sketch|forma(?:\.json)?)$/i,
            "",
          ) || "导入的设计";
        close();
        onImported({ fileKey: result.key, title });
        return;
      }
      host.navigate(result.url);
    } catch (error) {
      setError(
        `设计已保存，归入项目失败，请重试：${error instanceof Error ? error.message : String(error)}`,
      );
      savingRef.current = false;
      setSaving(false);
    }
  }
  const savingRef = useRef(false);
  const dismiss = () => {
    if (!savingRef.current) close();
  };
  const modal = useModalDialog(true, dismiss);

  useEffect(() => {
    if (!file) return;
    savedFile.current = null;
    setPreview(undefined);
    setError("");
    setStage("正在读取设计文件");
    setCategory("all");
    setQuery("");
    setLimit(50);
    setViewMode("auto");
    setExpandedGroups({});
    let worker: DesignImportJob | undefined;
    try {
      worker = importDesign(
        file,
        (data) => {
          if (reader.current !== worker) return;
          if ("stage" in data) {
            setStage(data.stage);
            return;
          }
          if ("error" in data) {
            setError(data.error);
            savingRef.current = false;
            setSaving(false);
          } else if ("url" in data) {
            worker?.cancel();
            savedFile.current = { key: data.key, url: data.url };
            void openSavedFile(savedFile.current);
          } else {
            setPreview(data);
          }
        },
        () => {
          setError("设计读取器未能完成转换。");
          savingRef.current = false;
          setSaving(false);
          setPreview(undefined);
          worker?.cancel();
        },
      );
      reader.current = worker;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      reader.current = undefined;
      worker?.cancel();
    };
  }, [file, targetProjectId]);

  const report = existing?.importReport ?? preview?.report;
  const summary = useMemo(
    () => (existing ? importSummary(existing) : preview?.summary),
    [existing, preview],
  );

  const resolveLabel = (nodeId: string) =>
    summary?.positions.get(nodeId)?.name ??
    summary?.labels?.get(nodeId) ??
    nodeId;

  const categoryCounts = useMemo(() => {
    const counts: Record<ImportIssueCategory, number> = {
      font: 0,
      style: 0,
      component: 0,
      layout: 0,
      other: 0,
    };
    for (const issue of report?.issues ?? []) {
      counts[classifyImportIssue(issue.detail)]++;
    }
    return counts;
  }, [report]);

  const visibleIssues = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const rows = report?.issues ?? [];
    return rows.filter((issue) => {
      if (
        category !== "all" &&
        classifyImportIssue(issue.detail) !== category
      ) {
        return false;
      }
      if (!needle) return true;
      const pos = summary?.positions.get(issue.node);
      const resolved = summary?.labels?.get(issue.node);
      return [
        issue.detail,
        issue.node,
        pos?.name,
        pos?.pageName,
        resolved,
      ].some((value) => value?.toLocaleLowerCase().includes(needle));
    });
  }, [report, query, category, summary]);

  const groupedIssues = useMemo<GroupedIssue[]>(() => {
    const map = new Map<string, GroupedIssue>();
    for (const issue of visibleIssues) {
      const key = groupDetailKey(issue.detail);
      const hit = map.get(key);
      if (hit) {
        hit.total += issueWeight(issue);
        hit.items.push(issue);
      } else {
        map.set(key, {
          key,
          label: key,
          category: classifyImportIssue(issue.detail),
          total: issueWeight(issue),
          items: [issue],
        });
      }
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [visibleIssues]);

  const effectiveMode: "grouped" | "flat" =
    viewMode !== "auto"
      ? viewMode
      : (report?.issues.length ?? 0) > 25 && !existing
        ? "grouped"
        : "flat";

  function commit() {
    if (!preview || savingRef.current || !reader.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    if (savedFile.current) void openSavedFile(savedFile.current);
    else reader.current.save();
  }

  const totalIssues = report?.issues.length ?? 0;
  const saveReport = () =>
    report &&
    download(report.filename + ".import.json", JSON.stringify(report, null, 2));
  return {
    changeMode(mode: typeof viewMode) {
      setViewMode(mode);
      setLimit(50);
    },
    filterCategory(key: typeof category) {
      setCategory(key);
      setLimit(50);
    },
    filterIssues(value: string) {
      setQuery(value);
      setLimit(50);
    },

    file,
    existing,
    locate,
    preview,
    error,
    stage,
    saving,
    limit,
    setLimit,
    query,
    setQuery,
    category,
    setCategory,
    setViewMode,
    expandedGroups,
    setExpandedGroups,
    dismiss,
    modal,
    report,
    summary,
    resolveLabel,
    categoryCounts,
    visibleIssues,
    groupedIssues,
    effectiveMode,
    commit,
    totalIssues,
    saveReport,
  };
}
