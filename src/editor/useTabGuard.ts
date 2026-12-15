import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type RefObject,
} from "react";
import {
  makeFileTab,
  openTab,
  updateTabMeta,
  HOME_TAB_ID,
  MAX_OPEN_TABS,
  type WorkspaceTabsState,
} from "../application/workspace-tabs";
import type { DesignDocument } from "../domain/document";
export interface DraftSession {
  current(): DesignDocument;
  unsaved(): boolean;
  replacing(): boolean;
  flush(): Promise<void>;
  release(snapshot: DesignDocument): void;
}
type Change = (prev: WorkspaceTabsState) => WorkspaceTabsState;
export interface Blocked {
  id: string;
  session: DraftSession;
  snapshot: DesignDocument;
  retry: Change;
  reason: string;
}
type Registry = Map<string, DraftSession>;

// Inspect the live document, not the potentially delayed dot in the tab strip.
export function useTabGuard(
  state: RefObject<WorkspaceTabsState>,
  commit: Dispatch<SetStateAction<WorkspaceTabsState>>,
  notify: (text: string) => void,
) {
  const sessions = useRef<Registry>(new Map());
  const [blocked, setBlocked] = useState<Blocked>();
  const pending = useRef(false);
  const register = useCallback((id: string, session: DraftSession) => {
    sessions.current.set(id, session);
    return () => {
      if (sessions.current.get(id) === session) sessions.current.delete(id);
    };
  }, []);
  const navigate = useCallback(
    (change: Change, create?: () => void) => {
      if (pending.current) return;
      const check = () => {
        const before = state.current;
        const next = change(before);
        if (
          before.tabs.length >= MAX_OPEN_TABS &&
          (before === next || create) &&
          !before.tabs.some(
            (t) =>
              t.kind !== "home" &&
              t.id !== before.activeTabId &&
              !t.busyReason &&
              !t.dirty,
          )
        ) {
          notify("没有可替换的标签页。请先保存或关闭一份设计。");
          return;
        }
        for (const tab of before.tabs) {
          if (tab.id === HOME_TAB_ID) continue;
          const removed = !next.tabs.some((t) => t.id === tab.id);
          if (
            !removed &&
            (tab.id !== before.activeTabId ||
              (!create && next.activeTabId === tab.id))
          )
            continue;
          const session = sessions.current.get(tab.id);
          if (session?.replacing()) {
            notify("正在保存替换结果，请稍后再试。");
            return;
          }
          if (!session) {
            if (tab.dirty) {
              notify("文件尚未就绪，请稍后再试。");
              return;
            }
            continue;
          }
          // Active generation continues mounted in the background.
          if (!removed && tab.busyReason) continue;
          if (!session.unsaved()) continue;
          pending.current = true;
          const snapshot = session.current();
          void session
            .flush()
            .then(() => {
              if (
                sessions.current.get(tab.id) !== session ||
                session.unsaved() ||
                session.current() !== snapshot
              ) {
                pending.current = false;
                notify("保存期间设计已变化。请确认当前内容后再试。");
                return;
              }
              pending.current = false;
              check();
            })
            .catch((error: unknown) => {
              if (
                sessions.current.get(tab.id) !== session ||
                session.current() !== snapshot
              ) {
                pending.current = false;
                notify("设计已变化，请重新确认要保留的版本。");
                return;
              }
              setBlocked({
                id: tab.id,
                session,
                snapshot,
                retry: change,
                reason:
                  error instanceof Error &&
                  /其他|另一个|更新/.test(error.message)
                    ? "别处已保存了新版本。"
                    : "本机暂时无法保存这份设计。",
              });
            });
          return;
        }
        if (create) create();
        else commit(change);
      };
      check();
    },
    [commit, state, notify],
  );
  const close = () => {
    pending.current = false;
    setBlocked(undefined);
  };
  const finish = (copy?: { key: string; name: string }) => {
    if (!blocked) return;
    const { session, snapshot, id, retry } = blocked;
    if (
      sessions.current.get(id) !== session ||
      session.current() !== snapshot ||
      session.replacing()
    ) {
      close();
      notify("当前稿已经变化，已取消离开。请重新确认。");
      return;
    }
    const action: Change = (prev) => {
      const clean = updateTabMeta(prev, id, { dirty: false });
      return copy
        ? openTab(clean, makeFileTab({ fileKey: copy.key, title: copy.name }))
        : retry(clean);
    };
    const next = action(state.current);
    // Never use one discard confirmation for several documents.
    for (const tab of state.current.tabs) {
      if (tab.id === id || next.tabs.some((t) => t.id === tab.id)) continue;
      const other = sessions.current.get(tab.id);
      if (other?.replacing() || (other ? other.unsaved() : tab.dirty)) {
        close();
        notify("还有其他未保存的设计。请逐一确认后再关闭。");
        return;
      }
    }
    if (
      next.activeTabId === id ||
      (copy && next.activeTabId !== "file:" + copy.key)
    ) {
      notify("请先关闭其他已保存的标签页。");
      close();
      return;
    }
    session.release(snapshot);
    commit(action);
    close();
  };
  return {
    register,
    navigate,
    dialog: blocked ? { blocked, stay: close, finish } : null,
  };
}
