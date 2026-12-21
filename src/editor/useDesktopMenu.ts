import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type {
  DesktopMenuEntry,
  DesktopMenuRequest,
  DesktopMenuSnapshot,
  DesktopPort,
} from "../application/ports/desktop";
import type { HostPort } from "../application/ports/host";
import { listenAll } from "./events";
import { hasActiveModal } from "./modal-stack";
import { useEditorPort } from "./useEditorPort";

export type { DesktopMenuEntry };

type CommandTarget = {
  owner: object;
  context: unknown;
  entries: readonly DesktopMenuEntry[];
  run(id: string): void;
};

const textCommands = new Set(["undo", "redo", "selectAll"]);
const clipboard = new Set(["cut", "copy", "paste"]);

function editingText() {
  const el = document.activeElement;
  return (
    el instanceof HTMLElement &&
    (el.isContentEditable || el.matches("input,textarea,select,[role=textbox]"))
  );
}

function sameEntries(
  lhs: readonly DesktopMenuEntry[],
  rhs: readonly DesktopMenuEntry[],
) {
  return (
    lhs.length === rhs.length &&
    lhs.every((entry, index) => {
      const other = rhs[index];
      return (
        entry.id === other.id &&
        entry.enabled === other.enabled &&
        entry.checked === other.checked &&
        entry.label === other.label
      );
    })
  );
}

// One channel per mounted workspace. A hidden document cannot register a target
// or publish its own snapshot through the active editor's host.
class NativeMenu {
  private target?: CommandTarget;
  private workspace?: CommandTarget;
  private home = true;
  private composing = false;
  private session = "";
  private version = 0;
  private request = 0;
  private activation = 0;
  private pending = false;
  private snapshot?: DesktopMenuSnapshot;
  private focus?: Element | null;
  private dirty = true;
  constructor(
    private host: HostPort,
    private bridge?: DesktopPort,
  ) {}

  connect() {
    if (!this.bridge?.onMenuRequest || !this.bridge.publishMenu) return;
    this.session = crypto.randomUUID();
    this.dirty = true;
    const off = this.bridge.onMenuRequest(this.receive);
    const stop = listenAll((on) => {
      on(document, "focusin", this.schedule, true);
      on(document, "focusout", this.schedule, true);
      on(
        document,
        "compositionstart",
        () => {
          this.composing = true;
          this.schedule();
        },
        true,
      );
      on(
        document,
        "compositionend",
        () => {
          this.composing = false;
          this.schedule();
        },
        true,
      );
      on(window, "blur", () => {
        this.composing = false;
        this.dirty = true;
        this.schedule();
      });
      on(window, "focus", this.schedule);
    });
    this.schedule();
    return () => {
      this.session = "";
      stop();
      off();
    };
  }

  setTarget(target: CommandTarget, workspace = false, home = false) {
    if (!this.bridge?.publishMenu) return;
    const old = workspace ? this.workspace : this.target;
    if (workspace) {
      this.workspace = target;
      this.home = home;
    } else this.target = target;
    if (old?.owner !== target.owner || old.context !== target.context) {
      this.dirty = true;
      this.activation++;
    }
    if (this.dirty || !old || !sameEntries(old.entries, target.entries))
      this.schedule();
  }

  detach(owner: object) {
    if (this.target?.owner !== owner) return;
    this.target = undefined;
    this.dirty = true;
    this.schedule();
  }

  // React commits the new tab and its editor in separate effects. Publish
  // once after both effects, even when the same file is reactivated.
  private schedule = () => {
    if (this.pending || !this.session) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      this.refresh();
    });
  };

  private refresh() {
    const { workspace, session, target } = this;
    if (!session || !workspace || !this.bridge?.publishMenu) return;
    const blocked = this.composing || hasActiveModal(document);
    const text = editingText();
    const commands = new Map<string, DesktopMenuEntry>();
    for (const entry of target?.entries ?? []) {
      if (commands.has(entry.id)) continue;
      commands.set(entry.id, {
        id: entry.id,
        checked: entry.checked,
        label:
          entry.id.startsWith("plugin.") || entry.id === "theme"
            ? entry.label
            : undefined,
        enabled: entry.enabled && !blocked,
      });
    }
    for (const entry of workspace.entries) {
      commands.set(entry.id, { ...entry, enabled: entry.enabled && !blocked });
    }
    // A focused dialog field has its own native edit history and clipboard.
    // Canvas commands cannot fall through while a dialog or IME owns input.
    if (text && !this.composing) {
      for (const id of [...textCommands, ...clipboard])
        commands.set(id, { id, enabled: true });
    }
    const entries = [...commands.values()];
    const previous = this.snapshot;
    if (
      !this.dirty &&
      this.focus === document.activeElement &&
      previous &&
      previous.blocked === blocked &&
      previous.home === this.home &&
      sameEntries(previous.entries, entries)
    )
      return;
    this.dirty = false;
    this.focus = document.activeElement;
    const snapshot = {
      session,
      version: ++this.version,
      activation: this.activation,
      home: this.home,
      blocked,
      entries,
    };
    this.snapshot = snapshot;
    void this.bridge.publishMenu(snapshot).catch(() => {
      // A navigation tears down the frame asynchronously. Do not retry in a
      // different document or log any menu labels from user-installed rules.
      if (this.snapshot === snapshot) this.dirty = true;
    });
  }

  private receive = ({ session, version, id, request }: DesktopMenuRequest) => {
    if (
      !this.session ||
      this.session !== session ||
      request <= this.request ||
      !Number.isSafeInteger(request)
    )
      return;
    this.request = request;
    this.refresh();
    const snapshot = this.snapshot;
    if (
      snapshot?.version !== version ||
      !snapshot.entries.some((entry) => entry.id === id && entry.enabled)
    )
      return;
    if (textCommands.has(id) && editingText()) {
      this.host.executeEdit(id);
      return;
    }
    if (snapshot.blocked || clipboard.has(id)) return;
    const target = this.workspace?.entries.some((item) => item.id === id)
      ? this.workspace
      : this.target;
    target?.run(id);
  };
}

interface WorkspaceMenu {
  channel: NativeMenu;
  requestWorkspaceCommand(id: string): boolean;
  workspaceCommandEnabled(id: string): boolean | undefined;
}
export const WorkspaceMenuContext = createContext<WorkspaceMenu | null>(null);

export function useWorkspaceMenu(
  tabId: string,
  home: boolean,
  states: Record<string, boolean>,
  run: (id: string) => void,
): WorkspaceMenu {
  const host = useEditorPort("host");
  const channel = useMemo(() => new NativeMenu(host, host.desktop()), [host]);
  useLayoutEffect(() => channel.connect(), [channel]);
  useLayoutEffect(() => {
    channel.setTarget(
      {
        owner: channel,
        context: tabId,
        run,
        entries: Object.entries(states).map(([id, enabled]) => ({
          id,
          enabled,
        })),
      },
      true,
      home,
    );
  });
  return {
    channel,
    workspaceCommandEnabled: (id) =>
      Object.hasOwn(states, id) ? states[id] : undefined,
    requestWorkspaceCommand(id) {
      if (!Object.hasOwn(states, id) || !states[id]) return false;
      run(id);
      return true;
    },
  };
}

export function useWorkspaceCommands() {
  return (
    useContext(WorkspaceMenuContext) ?? {
      requestWorkspaceCommand: (_id: string) => false,
      workspaceCommandEnabled: (_id: string) => undefined,
    }
  );
}

export function useDesktopMenu(
  active: boolean,
  entries: readonly DesktopMenuEntry[],
  run: (id: string) => void,
  context?: unknown,
) {
  const channel = useContext(WorkspaceMenuContext)?.channel;
  const owner = useRef({});
  useLayoutEffect(() => {
    if (active)
      channel?.setTarget({ owner: owner.current, context, entries, run });
  });
  useLayoutEffect(() => {
    if (!active || !channel) return;
    const token = owner.current;
    return () => channel.detach(token);
  }, [channel, active]);
}
