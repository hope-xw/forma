import { useSyncExternalStore } from "react";
import {
  assertPluginUpgrade,
  builtinPlugin,
  restorePluginRecords,
  type PluginRecord,
} from "../application/plugins";
import type { PreferencesPort } from "../application/ports/host";
import { createSignal } from "../application/signal";
import { listenAll } from "./events";
import { useEditorPort } from "./useEditorPort";

const catalogKey = "forma.plugins.v1";
const lastKey = "forma.last-plugin-command";
const commandLimit = 128;

export function pluginCommandId(record: PluginRecord, command: string) {
  return record.builtin
    ? "plugin." + command
    : "plugin.local." + record.manifest.id + ":" + command;
}

function checkLimit(records: PluginRecord[]) {
  const count = records.reduce(
    (n, record) => n + (record.builtin ? 0 : record.manifest.commands.length),
    0,
  );
  if (count > commandLimit)
    throw Error("本机插件最多可安装 128 条命令。请先卸载不再使用的插件。");
}

function decode(raw: string | null) {
  if (raw === null) return { records: [builtinPlugin], warning: "" };
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      !("generation" in value) ||
      typeof value.generation !== "string" ||
      !("records" in value) ||
      !Array.isArray(value.records)
    )
      throw Error();
    const records = restorePluginRecords(value.records);
    if ("builtinEnabled" in value) {
      if (typeof value.builtinEnabled !== "boolean") throw Error();
      records[0].enabled = value.builtinEnabled;
    }
    checkLimit(records);
    return { records, warning: "" };
  } catch {
    return {
      records: [] as PluginRecord[],
      warning: "本机插件记录损坏，已暂停全部插件。重置会清除本机安装和授权。",
    };
  }
}

// Every root using the same host sees an edit immediately. Storage events
// cover other windows. Check the backing value again before consuming a grant.
function createCatalog(prefs: PreferencesPort) {
  const signal = createSignal<void>();
  let subscribers = 0;
  let stop: (() => void) | undefined;
  const raw = prefs.get(catalogKey);
  let state = { ...decode(raw), raw, last: prefs.get(lastKey) };

  function refresh() {
    const next = prefs.get(catalogKey);
    const last = prefs.get(lastKey);
    if (state.raw === next && state.last === last) return;
    state = { ...(state.raw === next ? state : decode(next)), raw: next, last };
    signal.emit();
  }

  function assertCurrent(expected: string | null) {
    refresh();
    if (state.raw !== expected) throw Error("插件或授权已变更，请重新操作。");
  }

  function save(
    expected: string | null,
    records: PluginRecord[],
    replaced?: PluginRecord,
  ) {
    assertCurrent(expected);
    checkLimit(records);
    // Disable → enable must still invalidate an open preview in another window.
    // Ship the current built-in definition with the app. A new label or rule
    // must not invalidate unrelated grants saved by an earlier build.
    const value = JSON.stringify({
      generation: crypto.randomUUID(),
      builtinEnabled: records.find((r) => r.builtin)?.enabled ?? true,
      records: records.filter((r) => !r.builtin),
    });
    prefs.put(catalogKey, value);
    if (prefs.get(catalogKey) !== value) {
      refresh();
      throw Error("无法保存插件设置，请检查本机存储空间或权限。");
    }
    // The command palette excludes plug-ins from its own recent actions.
    const last = prefs.get(lastKey);
    if (
      last &&
      replaced?.manifest.commands.some(
        (command) => pluginCommandId(replaced, command.id) === last,
      )
    )
      prefs.forget(lastKey);
    refresh();
  }

  return {
    snapshot: () => state,
    subscribe(notify: () => void) {
      const off = signal.subscribe(notify);
      if (++subscribers === 1)
        stop = listenAll((on) => {
          on(window, "storage", (event) => {
            if (!event.key || event.key === catalogKey || event.key === lastKey)
              refresh();
          });
          on(window, "focus", refresh);
        });
      refresh();
      return () => {
        if (--subscribers === 0) stop?.();
        off();
      };
    },
    assertCurrent,
    remember(id: string) {
      prefs.put(lastKey, id);
      refresh();
    },
    reset(expected: string | null) {
      if (!state.warning) return;
      save(expected, [builtinPlugin]);
      prefs.forget(lastKey);
      refresh();
    },
    change(
      expected: string | null,
      record: PluginRecord,
      enabled: boolean | null,
    ) {
      if (
        !state.records.includes(record) ||
        (record.builtin && enabled === null)
      )
        throw Error("该插件已变更，请重新检查。");
      const records =
        enabled === null
          ? state.records.filter((item) => item !== record)
          : state.records.map((item) =>
              item === record ? { ...item, enabled } : item,
            );
      save(expected, records, record);
    },
    install(expected: string | null, incoming: PluginRecord) {
      assertCurrent(expected);
      if (state.warning) throw Error(state.warning);
      const old = state.records.find(
        (item) => item.manifest.id === incoming.manifest.id,
      );
      assertPluginUpgrade(old, incoming);
      const records = old
        ? state.records.map((item) => (item === old ? incoming : item))
        : [...state.records, incoming];
      save(expected, records, old);
    },
  };
}

const stores = new WeakMap<PreferencesPort, ReturnType<typeof createCatalog>>();

export function usePluginCatalog() {
  const prefs = useEditorPort("preferences");
  let store = stores.get(prefs);
  if (!store) {
    store = createCatalog(prefs);
    stores.set(prefs, store);
  }
  const state = useSyncExternalStore(store.subscribe, store.snapshot);
  return { store, ...state };
}
