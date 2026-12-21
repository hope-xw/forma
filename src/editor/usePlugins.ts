import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  assertPluginUpgrade,
  parsePluginFile,
  pluginFileByteLimit,
  pluginPrefixReason,
  pluginSelectionReason,
  preparePluginRename,
  runSizeCheck,
  type PluginCommand,
  type PluginRecord,
} from "../application/plugins";
import { listenAll } from "./events";
import type { EditorController } from "./useEditor";
import { useEditorPort } from "./useEditorPort";
import { useModalDialog } from "./useModalDialog";
import { pluginCommandId, usePluginCatalog } from "./usePluginCatalog";

const lifetime = 5 * 60 * 1000;
const expired = "文件、选区或授权已变更，请重新运行。";
type Panel =
  | { kind: "manage"; remove?: PluginRecord; reset?: boolean }
  | { kind: "install"; reading?: boolean; attempt?: number }
  | { kind: "grant"; incoming: PluginRecord; previous?: PluginRecord }
  | { kind: "expired"; message: string }
  | {
      kind: "size";
      title: string;
      source: string;
      width: number;
      height: number;
      issues: ReturnType<typeof runSizeCheck>;
    }
  | {
      kind: "prefix";
      title: string;
      source: string;
      command: PluginCommand;
      prefix: string;
      plan?: ReturnType<typeof preparePluginRename>;
    };

type Session = {
  panel: Panel;
  scope: object;
  raw: string | null;
  expires: number;
  activation: number;
  revision: number;
};

function blocked(editor: EditorController, busy: boolean) {
  if (busy || editor.hasActiveAgentTurn()) return "请先完成或停止当前任务";
  if (
    editor.hasPreview ||
    editor.previewRef.current ||
    editor.isExternalPreviewRef.current
  )
    return "请先结束拖动或处理当前预览";
  if (editor.editing || editor.cropping || editor.renaming)
    return "请先结束当前图层编辑";
  if (editor.isReplacingFile() || editor.protectCache)
    return "请先完成文件恢复或替换";
}

function reason(error: unknown) {
  return error instanceof Error ? error.message : "插件操作失败，请重试。";
}

export function usePlugins(
  editor: EditorController,
  active: boolean,
  busy = false,
) {
  const host = useEditorPort("host");
  const { records, raw, store, warning, last } = usePluginCatalog();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const live = useRef<Session | null>(null);
  const { committed: doc, selection, devMode, documentSession } = editor;
  const unavailable = blocked(editor, busy);
  const history = editor.historyRef.current;
  // Object identity distinguishes a return to the same page, layer or undo
  // revision from an uninterrupted run. Never retarget a pending action.
  const scope = useMemo(
    () => ({}),
    [active, doc, documentSession, devMode, selection, history, unavailable],
  );
  const current = useRef(scope);
  const file = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);

  function show(panel: Panel | null, prior?: Session) {
    const next = panel
      ? {
          ...(prior ?? {
            scope,
            raw,
            expires: Date.now() + lifetime,
            activation: editor.activationTokenRef.current,
            revision: doc.revision,
          }),
          panel,
        }
      : null;
    live.current = next;
    setSession(next);
    setError("");
    return next;
  }
  function close() {
    show(null);
  }
  const dialogRef = useModalDialog(active && !!session, close);
  const kind = session?.panel.kind;
  useLayoutEffect(() => {
    current.current = scope;
    if (!session || live.current !== session) return;
    if (!active) return close();
    if (kind === "expired" || kind === "manage") return;
    if (scope !== session.scope || raw !== session.raw) {
      show({ kind: "expired", message: expired });
      return;
    }
    const invalidate = () => {
      if (live.current === session)
        show({ kind: "expired", message: "本次操作已失效，请重新运行。" });
    };
    const stop = listenAll((on) => {
      // Native file pickers temporarily take focus.
      if (kind !== "install") on(window, "blur", invalidate);
      on(document, "visibilitychange", () => {
        if (document.hidden && kind !== "install") invalidate();
      });
    });
    const timer = window.setTimeout(
      invalidate,
      Math.max(0, session.expires - Date.now()),
    );
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [active, scope, raw, session]);
  useLayoutEffect(() => {
    if (kind === "prefix") field.current?.select();
  }, [kind]);
  useLayoutEffect(() => {
    // A replaced button (such as Preview → Confirm) must not leave keyboard
    // focus on the canvas or transfer a held Enter key to a write action.
    if (
      active &&
      session &&
      !dialogRef.current?.contains(document.activeElement)
    )
      body.current?.focus({ preventScroll: true });
  }, [active, session]);
  useLayoutEffect(
    () => () => {
      live.current = null;
    },
    [],
  );

  const entries = useMemo(() => {
    const reasons = new Map<string, string | undefined>();
    return records
      .filter((r) => r.enabled)
      .flatMap((record) =>
        record.manifest.commands.map((command) => {
          const rule = command.rule.kind;
          if (!reasons.has(rule))
            reasons.set(
              rule,
              unavailable ||
                (devMode && rule === "prefixName"
                  ? "开发检查中只可运行只读规则"
                  : pluginSelectionReason(doc, selection, rule)),
            );
          const source = record.builtin
            ? "Forma 内置"
            : "本机 · " + record.manifest.name;
          return {
            id: pluginCommandId(record, command.id),
            label: record.builtin
              ? command.label
              : source + " / " + command.label,
            source,
            command,
            disabledReason: reasons.get(rule),
          };
        }),
      );
  }, [records, doc, selection, devMode, unavailable]);
  const latest = entries.find((item) => item.id === last);
  const commands = [
    {
      id: "plugin.last",
      label: "再次运行上一个插件",
      disabledReason: latest ? latest.disabledReason : "还没有运行过可用插件",
    },
    ...entries.map(({ id, label, disabledReason }) => ({
      id,
      label,
      disabledReason,
    })),
    {
      id: "plugin.install",
      label: "从本机安装规则…",
      disabledReason: warning || undefined,
    },
    { id: "plugin.manage", label: "管理插件…" },
  ];

  function run(id: string) {
    if (!active || live.current || current.current !== scope) return;
    if (id === "plugin.manage") return void show({ kind: "manage" });
    if (id === "plugin.install" && !warning)
      return void show({ kind: "install" });
    const entry =
      id === "plugin.last" ? latest : entries.find((item) => item.id === id);
    if (!entry) return;
    const { command, source, disabledReason } = entry;
    try {
      store.assertCurrent(raw);
      if (id === "plugin.last" && store.snapshot().last !== entry.id)
        throw Error(expired);
      if (editor.historyRef.current !== history) throw Error(expired);
      const why = blocked(editor, busy) || disabledReason;
      if (why) throw Error(why);
      const title = command.label;
      const rule = command.rule;
      if (rule.kind === "minSize") {
        const issues = runSizeCheck(doc, selection, command);
        show({
          kind: "size",
          title,
          source,
          issues,
          width: rule.width,
          height: rule.height,
        });
      } else {
        show({
          kind: "prefix",
          title,
          source,
          command,
          prefix: rule.defaultPrefix,
        });
      }
      store.remember(entry.id);
    } catch (e) {
      show({ kind: "expired", message: reason(e) });
    }
  }

  function check(target: Session) {
    if (
      live.current !== target ||
      !active ||
      current.current !== target.scope ||
      target.activation !== editor.activationTokenRef.current ||
      history !== editor.historyRef.current ||
      doc.revision !== target.revision ||
      Date.now() >= target.expires
    )
      throw Error(expired);
    store.assertCurrent(target.raw);
    if (target.panel.kind === "size" || target.panel.kind === "prefix") {
      const why = blocked(editor, busy);
      if (why) throw Error(why);
    }
  }

  async function read(file: File) {
    if (
      !session ||
      live.current !== session ||
      session.panel.kind !== "install" ||
      session.panel.reading
    )
      return;
    const pending = show({ kind: "install", reading: true }, session)!;
    try {
      if (file.size > pluginFileByteLimit)
        throw Error("插件文件不能超过 64 KiB。");
      const bytes = await host.readBytes(file);
      check(pending);
      const incoming = parsePluginFile(bytes);
      const previous = records.find(
        (r) => r.manifest.id === incoming.manifest.id,
      );
      assertPluginUpgrade(previous, incoming);
      show({ kind: "grant", incoming, previous }, pending);
    } catch (e) {
      if (live.current !== pending) return;
      // Firefox needs a fresh file input when retrying a rejected file.
      show({ kind: "install", attempt: (session.panel.attempt ?? 0) + 1 });
      setError(reason(e));
    }
  }

  function change(record: PluginRecord, enabled: boolean | null) {
    if (!session || live.current !== session || session.panel.kind !== "manage")
      return;
    if (enabled === null && session.panel.remove !== record) {
      show({ kind: "manage", remove: record });
      return;
    }
    try {
      store.change(raw, record, enabled);
      show({ kind: "manage" });
    } catch (e) {
      setError(reason(e));
    }
  }

  function reset() {
    if (!session || live.current !== session || session.panel.kind !== "manage")
      return;
    if (!session.panel.reset) return void show({ kind: "manage", reset: true });
    try {
      store.reset(raw);
      show({ kind: "manage" });
    } catch (e) {
      setError(reason(e));
    }
  }

  function authorize() {
    if (!session || live.current !== session || session.panel.kind !== "grant")
      return;
    try {
      check(session);
      store.install(session.raw, session.panel.incoming);
      show({ kind: "manage" });
    } catch (e) {
      setError(reason(e));
    }
  }

  function locate(id: string) {
    if (
      !session ||
      live.current !== session ||
      session.panel.kind !== "size" ||
      !session.panel.issues.some((row) => row.id === id)
    )
      return;
    try {
      check(session);
      close();
      editor.setSelection([id]);
      editor.api.current?.fit([id]);
    } catch (e) {
      show({ kind: "expired", message: reason(e) });
    }
  }

  function editPrefix(prefix: string) {
    if (session && live.current === session && session.panel.kind === "prefix")
      show({ ...session.panel, prefix, plan: undefined }, session);
  }

  function preview() {
    if (!session || live.current !== session || session.panel.kind !== "prefix")
      return;
    const panel = session.panel;
    try {
      check(session);
      const plan = preparePluginRename(
        doc,
        selection,
        panel.command,
        panel.prefix,
      );
      show({ ...panel, plan }, session);
    } catch (e) {
      show({ ...panel, plan: undefined }, session);
      setError(reason(e));
    }
  }

  function confirmRename() {
    if (!session || live.current !== session || session.panel.kind !== "prefix")
      return;
    const plan = session.panel.plan;
    if (!plan?.changes.length) return;
    try {
      check(session);
      if (devMode || history.present !== doc) throw Error(expired);
      // Consume the proposal before entering the single shared history path.
      live.current = null;
      const applied = editor.apply(plan.operations, session.revision, {
        validateResult(before, after) {
          plan.validateResult(before, after);
          store.assertCurrent(session.raw);
          if (Date.now() >= session.expires) throw Error(expired);
        },
      });
      if (applied === false) throw Error(expired);
      close();
    } catch (e) {
      show({ kind: "expired", message: reason(e) });
    }
  }

  const panel = session?.panel;
  const dialog =
    !active || !panel
      ? null
      : {
          panel:
            panel.kind === "prefix"
              ? {
                  kind: panel.kind,
                  title: panel.title,
                  source: panel.source,
                  prefix: panel.prefix,
                  changes: panel.plan?.changes,
                }
              : panel,
          error,
          records,
          warning,
          dialogRef,
          body,
          field,
          file,
          count: selection.length,
          prefixError:
            panel.kind === "prefix"
              ? pluginPrefixReason(panel.prefix)
              : undefined,
          close,
          change,
          reset,
          read,
          authorize,
          locate,
          editPrefix,
          preview,
          confirmRename,
          install: () => show({ kind: "install" }),
          manage: () => show({ kind: "manage" }),
        };
  const menuScope = useMemo(() => ({}), [raw, last]);
  return { commands, run, dialog, menuScope };
}

export type PluginDialogProps = NonNullable<
  ReturnType<typeof usePlugins>["dialog"]
>;
