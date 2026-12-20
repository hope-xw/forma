import { useEditorPort } from "./useEditorPort";
import { useContext, useEffect, useRef, useState } from "react";
import { PopoverOwnerContext } from "./useAnchoredPopover";
import type {
  ImportSkillPayload,
  SkillDetail,
  SkillsListResponse,
  SkillSummary,
} from "../application/ports/agent";
import { useModalDialog } from "./useModalDialog";

type Resource = { path: string; content: string };

export type SkillInstructionsProps = { id: string };
export function useSkillInstructions({ id }: SkillInstructionsProps) {
  const { fetchSkillDetail } = useEditorPort("agent");

  const [detail, setDetail] = useState<SkillDetail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetchSkillDetail(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDetail(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [id]);
  return { detail, error };
}

export type ImportSkillFormProps = {
  busy: boolean;
  submit(payload: ImportSkillPayload): void;
};
export function useImportSkillForm({ busy, submit }: ImportSkillFormProps) {
  const host = useEditorPort("host");

  const [mode, setMode] = useState<"text" | "path">("text");
  const [markdown, setMarkdown] = useState("");
  const [resources, setResources] = useState<Resource[]>([]);
  const [directory, setDirectory] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  async function readFiles(files: File[], manifest: boolean) {
    if (!files.length) return;
    setReading(true);
    setError("");
    try {
      if (manifest) setMarkdown(await host.readText(files[0]));
      else {
        const existing = new Map(resources.map((r) => [r.path, r]));
        for (const file of files) {
          const path = "references/" + file.name;
          existing.set(path, { path, content: await host.readText(file) });
        }
        setResources(Array.from(existing.values()));
      }
    } catch {
      setError("读取文件失败，请重新选择文件");
    } finally {
      setReading(false);
    }
  }
  return {
    loadExample(example: string) {
      setMarkdown(example);
      setMode("text");
    },

    busy,
    submit,
    mode,
    setMode,
    markdown,
    setMarkdown,
    resources,
    setResources,
    directory,
    setDirectory,
    reading,
    error,
    readFiles,
  };
}

export type SkillsModalProps = {
  onClose(): void;
  onListChange(skills: SkillSummary[]): void;
};
export function useSkillsModal({ onClose, onListChange }: SkillsModalProps) {
  const {
    fetchSkills,
    updateSkillSettings,
    rescanSkills,
    setSkillEnabled,
    deleteSkill,
    importSkill,
  } = useEditorPort("agent");

  const dialog = useModalDialog(true, onClose);
  const portal = useContext(PopoverOwnerContext)?.current ?? document.body;
  const [tab, setTab] = useState<"list" | "import">("list");
  const [data, setData] = useState<SkillsListResponse | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const notify = useRef(onListChange);
  notify.current = onListChange;
  async function load(
    action: (signal: AbortSignal) => Promise<SkillsListResponse>,
    success?: string,
    optimistic?: (prev: SkillsListResponse) => SkillsListResponse,
  ) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const previous = data;
    if (optimistic && previous) setData(optimistic(previous));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await action(controller.signal);
      if (controller.signal.aborted) return;
      setData(response);
      notify.current(response.skills);
      setRevision((prev) => prev + 1);
      if (success) {
        setNotice(success);
        setTab("list");
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        if (optimistic && previous) setData(previous);
        setError(err instanceof Error ? err.message : "技能请求失败");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    void load(fetchSkills);
    return () => request.current?.abort();
  }, []);
  const toggleExternalDirectories = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const scanExternalStandardDirs = e.target.checked;
    void load(
      (signal) => updateSkillSettings({ scanExternalStandardDirs }, signal),
      undefined,
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          scanExternalStandardDirs,
        },
      }),
    );
  };
  const rescan = () => void load(rescanSkills, "扫描完成");
  const toggleSkill = (skill: SkillSummary) => {
    const nextEnabled = !skill.enabled;
    void load(
      (signal) => setSkillEnabled(skill.id, nextEnabled, signal),
      undefined,
      (prev) => ({
        ...prev,
        skills: prev.skills.map((item) =>
          item.id === skill.id ? { ...item, enabled: nextEnabled } : item,
        ),
      }),
    );
  };
  const removeSkill = (skill: SkillSummary) =>
    void load(
      (signal) => deleteSkill(skill.id, signal),
      "已删除 " + skill.name,
    );
  const addSkill = (payload: ImportSkillPayload) =>
    void load((signal) => importSkill(payload, signal), "技能已导入");
  return {
    showTab(t: typeof tab) {
      setTab(t);
      setError("");
      setNotice("");
    },

    onClose,
    dialog,
    portal,
    tab,
    setTab,
    data,
    busy,
    error,
    setError,
    notice,
    setNotice,
    revision,
    toggleExternalDirectories,
    rescan,
    toggleSkill,
    removeSkill,
    addSkill,
  };
}
