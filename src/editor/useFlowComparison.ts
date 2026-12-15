import { useEffect, useMemo, useRef, useState } from "react";
import {
  compareProtectedFlow,
  restoreFlowStep,
  type ProtectedFlow,
} from "../domain/protected-flow";
import {
  loadProtectedFlow,
  saveProtectedFlow,
} from "../infrastructure/protected-flow-store";
import type { FlowExport } from "../infrastructure/flow-check";
import type { DesignDocument } from "../domain/document";
import type { useEditor } from "./useEditor";

type Result = { passed: boolean; completed: number; error?: string };
type Run<T> = { token: object; flowId: string; data: T };
export type Delivery = { expected: FlowExport; result?: Result };
export function useFlowComparison(
  editor: ReturnType<typeof useEditor>,
  fileKey: string,
  active: boolean,
) {
  const doc = editor.committed;
  const [version, refresh] = useState(0);
  const [opened, open] = useState<DesignDocument | null>(null);
  const [preview, setPreview] = useState<Run<Result>>();
  const [delivery, setDelivery] = useState<Run<Delivery>>();
  const [notice, notify] = useState("");
  const epoch = editor.getCurrentDocumentEpoch();
  const key = JSON.stringify([
    fileKey,
    editor.getCurrentLifetimeToken(),
    epoch,
  ]);
  const token = useMemo(() => ({}), [doc, key]);
  const request = useRef(0);
  const { flow, problem } = useMemo(() => {
    try {
      return { flow: loadProtectedFlow(key, doc) };
    } catch (e) {
      return {
        flow: null,
        problem: e instanceof Error ? e.message : String(e),
      };
    }
  }, [key, doc.id, doc.activePage, epoch, version]);
  useEffect(() => {
    function reload(event: StorageEvent) {
      if (
        event.storageArea === localStorage &&
        (!event.key || event.key.startsWith("forma.protected-flow."))
      ) {
        open(null);
        refresh((x) => x + 1);
      }
    }
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);
  useEffect(() => {
    if (!active) open(null);
  }, [active]);
  const changes = useMemo(
    () => (flow ? compareProtectedFlow(doc, flow) : []),
    [doc, flow],
  );
  const affected = changes.filter(
    (x) => x.blocked || x.changedText || x.changedTarget,
  ).length;
  const current = (run?: Run<unknown>) =>
    !!run && run.token === token && run.flowId === flow?.id;
  function requireCurrent() {
    if (
      !active ||
      editor.previewRef.current ||
      editor.historyRef.current.present !== doc ||
      editor.protectCache ||
      editor.hasPreview
    )
      throw Error("当前稿件不可写或正在预览提案，请回到已提交的设计稿。");
    if (JSON.stringify(loadProtectedFlow(key, doc)) !== JSON.stringify(flow))
      throw Error("保护流程已在另一窗口更新，请重新打开。");
  }
  function save(next: ProtectedFlow | null) {
    if (!problem) requireCurrent();
    saveProtectedFlow(key, doc, next);
    request.current++;
    setDelivery(undefined);
    setPreview(undefined);
    refresh((x) => x + 1);
    open(null);
  }
  function run<T>(data: T): Run<T> {
    return { token, flowId: flow!.id, data };
  }
  return {
    flow,
    problem,
    changes,
    affected,
    opened,
    notice,
    show() {
      notify("");
      open(doc);
    },
    close() {
      open(null);
    },
    control:
      active && !problem && !editor.hasPreview && !editor.protectCache
        ? {
            flow,
            protect: save,
            checked: (result: Result) => {
              if (flow) setPreview(run(result));
            },
          }
        : undefined,
    reset() {
      save(null);
    },
    restore(index: number) {
      requireCurrent();
      if (!flow || opened !== doc)
        throw Error("稿件已变化，请重新打开改版对照。");
      const ops = restoreFlowStep(doc, flow, index);
      if (!ops.length || editor.apply(ops, doc.revision) === false)
        throw Error("未能安全恢复，请重新核对这一步。");
      open(editor.historyRef.current.present);
      notify("已恢复第 " + (index + 1) + " 步的跳转。其他字段未改动，可撤销。");
    },
    preview: current(preview) ? preview?.data : undefined,
    delivery: current(delivery) ? delivery?.data : undefined,
    oldPreview: !!preview && !current(preview),
    oldDelivery: !!delivery && !current(delivery),
    async download() {
      requireCurrent();
      if (!flow) return;
      const seq = ++request.current;
      setDelivery(undefined);
      const { downloadReactProject } =
        await import("../infrastructure/export-project");
      const expected = await downloadReactProject(
        doc,
        [flow.steps[0].sourceId],
        "file",
        flow,
      );
      if (seq !== request.current) return;
      if (!expected) throw Error("工程未附带检查文件。");
      setDelivery(run({ expected }));
    },
    async receive(file: File) {
      const expected = delivery?.data.expected;
      if (!expected || !current(delivery)) throw Error("请先导出本版工程。");
      const seq = ++request.current;
      setDelivery(run({ expected }));
      if (file.size > 256 * 1024)
        throw Error("回执过大，请选择本次运行生成的 JSON。");
      const { parseFlowReceipt } = await import("../infrastructure/flow-check");
      const result = parseFlowReceipt(await file.text(), expected);
      requireCurrent();
      if (seq === request.current) setDelivery(run({ expected, result }));
    },
  };
}
export type FlowComparison = ReturnType<typeof useFlowComparison>;
