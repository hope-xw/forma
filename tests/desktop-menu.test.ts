import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import test from "node:test";
import type {
  DesktopMenuEntry,
  DesktopMenuRequest,
  DesktopMenuSnapshot,
} from "../src/application/ports/desktop";

type Template = {
  id?: string;
  role?: string;
  label?: string;
  enabled?: boolean;
  visible?: boolean;
  type?: string;
  checked?: boolean;
  accelerator?: string;
  submenu?: Template[];
  click?(item: Template, target?: Host): void;
};

class Menu extends EventEmitter {
  items;
  constructor(template: Template[]) {
    super();
    this.items = template.map(
      ({
        submenu,
        ...item
      }): Omit<Template, "submenu"> & { submenu?: Menu } => ({
        ...item,
        ...(submenu && { submenu: new Menu(submenu) }),
      }),
    );
  }
  find(id: string): Template | undefined {
    for (const item of this.items) {
      if (item.id === id) {
        const { submenu: _children, ...leaf } = item;
        return leaf;
      }
      const child = item.submenu?.find(id);
      if (child) return child;
    }
  }
}

class Host {
  readonly sent: DesktopMenuRequest[] = [];
  destroyed = false;
  readonly session = randomUUID();
  isDestroyed = () => this.destroyed;
  url = "forma://app/";
  webContents = {
    isDestroyed: this.isDestroyed,
    getURL: () => this.url,
    send: (name: string, request: DesktopMenuRequest) => {
      assert.equal(name, "forma:menu-request");
      this.sent.push(request);
    },
  };
}

const {
  desktopMenu,
  parseMenuState,
}: {
  desktopMenu(options: object): {
    publish(win: Host, state: DesktopMenuSnapshot): void;
    update(): void;
    release(win: Host): void;
  };
  parseMenuState(data: unknown): { plugins: { id: string; name: string }[] };
} = await import(new URL("../electron/menu.mjs", import.meta.url).href);

const snapshot = (
  host: Host,
  entries: DesktopMenuEntry[],
  version = 1,
  home = false,
): DesktopMenuSnapshot => ({
  session: host.session,
  version,
  activation: version,
  home,
  blocked: false,
  entries,
});
const command = (id: string, enabled = true) => ({ id, enabled });
const local = {
  id: "plugin.local.team.atlas:measure",
  label: "本机 · 团队 / 测量",
  enabled: true,
};
function fixture() {
  const launched: Host[] = [];
  let focus: Host | undefined;
  let menu: Menu;
  let openIsCurrent: (() => boolean) | undefined;
  const root = desktopMenu({
    Menu: {
      buildFromTemplate: (template: Template[]) => new Menu(template),
      setApplicationMenu: (next: Menu) => {
        menu = next;
      },
    },
    BrowserWindow: { getFocusedWindow: () => focus },
    createWindow: () => {
      const win = new Host();
      launched.push(win);
      return win;
    },
    isAppUrl: (url: string) => url.startsWith("forma://app/"),
    openFile: (_win: Host, current: () => boolean) => {
      openIsCurrent = current;
    },
    version: "1.2.3",
  });
  root.update();
  return {
    root,
    launched,
    menu: () => menu,
    focus: (target?: Host) => {
      focus = target;
      root.update();
    },
    current: () => openIsCurrent?.(),
    click(id: string, owner = focus) {
      const item = menu.find(id);
      assert.ok(item?.click, id);
      item.click(item, owner);
    },
  };
}

test("native menu accepts only known commands and plain plugin entries", () => {
  const state = snapshot(new Host(), [command("save"), local]);
  assert.equal(parseMenuState(state).plugins[0].id, local.id);
  for (const entries of [
    [local, local],
    [{ ...local, id: "plugin.authority" }],
    [{ ...local, label: "name\n⌘S" }],
    [{ ...local, label: "\u202eabc" }],
    [{ ...local, label: "x".repeat(161) }],
    [{ ...local, id: "plugin.local.thing:" }],
    [{ ...local, role: "quit" }],
    [{ ...local, accelerator: "Cmd+S" }],
    [{ ...local, children: [] }],
    [command("launchShell")],
    [{ ...local, checked: 1 }],
    [{ ...local, enabled: null }],
  ])
    assert.throws(() => parseMenuState({ ...state, entries }));
  assert.throws(() => parseMenuState({ ...state, session: "not a session" }));
  assert.throws(() => parseMenuState({ ...state, version: 0 }));
  assert.throws(() => parseMenuState({ ...state, document: {} }));
});

test("native command availability follows only the focused window and current session", () => {
  const f = fixture(),
    a = new Host(),
    b = new Host();
  f.root.publish(a, snapshot(a, [command("save"), local]));
  f.root.publish(b, snapshot(b, [command("save", false)]));
  assert.equal(f.menu().find("save")?.enabled, false);
  f.click("save");
  assert.equal(a.sent.length, 0);
  f.focus(a);
  assert.equal(f.menu().find("save")?.enabled, true);
  f.click("save", b);
  f.click(local.id);
  f.click("save");
  assert.deepEqual(a.sent, [
    { id: local.id, session: a.session, version: 1, request: 1 },
    { id: "save", session: a.session, version: 1, request: 2 },
  ]);
  f.focus(b);
  assert.equal(f.menu().find(local.id), undefined);
  f.click("save");
  assert.equal(b.sent.length, 0);
  f.root.publish(b, snapshot(b, [command("save")], 3));
  f.root.publish(b, snapshot(b, [command("save", false)], 2));
  assert.equal(f.menu().find("save")?.enabled, true);
  b.url = "https://example.invalid";
  f.click("save");
  assert.equal(b.sent.length, 0);
  f.root.release(b);
  assert.equal(f.menu().find("save")?.enabled, false);
  assert.equal(a.sent.length, 2);
});

test("native clipboard roles and accelerator aliases do not steal renderer shortcuts", () => {
  const f = fixture(),
    a = new Host();
  f.focus(a);
  f.root.publish(
    a,
    snapshot(
      a,
      [
        command("newTab"),
        command("copy"),
        command("closeTab"),
        { id: "guides", enabled: true, checked: false },
      ],
      1,
      true,
    ),
  );
  const initial = f.menu();
  assert.equal(initial.find("copy")?.role, "copy");
  for (const id of [
    "group",
    "rename",
    "guides",
    "search",
    "outlineText",
    "next",
    "frameTool",
  ])
    assert.equal(initial.find(id)?.accelerator, undefined);
  assert.equal(initial.find("closeTab")?.label, "关闭窗口");
  assert.equal(initial.find("newTab.alias")?.accelerator, "CmdOrCtrl+T");
  f.click("newTab.alias");
  assert.equal(a.sent.at(-1)?.id, "newTab");
  f.root.publish(
    a,
    snapshot(a, [{ id: "guides", enabled: true, checked: true }], 2, true),
  );
  assert.equal(f.menu(), initial);
  assert.equal(f.menu().find("guides")?.checked, true);
  f.root.publish(a, snapshot(a, [command("closeTab")], 3));
  assert.equal(f.menu().find("closeTab")?.label, "关闭标签页");
});

test("open menus and file pickers cannot retarget actions after a tab changes", () => {
  const f = fixture(),
    a = new Host();
  f.focus(a);
  f.root.publish(a, snapshot(a, [command("duplicate")]));
  f.click("open");
  assert.equal(f.current(), true);
  const menu = f.menu();
  menu.emit("menu-will-show");
  f.root.publish(a, snapshot(a, [command("duplicate")], 2));
  f.click("duplicate");
  assert.equal(f.current(), false);
  assert.equal(a.sent.length, 0);
  menu.emit("menu-will-close");
  f.click("duplicate");
  assert.equal(a.sent.at(-1)?.version, 2);
});

test("with no focused window a launch command opens its own workspace once", () => {
  const f = fixture();
  f.click("models");
  assert.equal(f.launched.length, 1);
  const first = f.launched[0];
  f.root.publish(first, snapshot(first, [command("models")], 1, true));
  f.focus(new Host());
  assert.equal(first.sent.length, 0);
  f.focus(first);
  f.root.update();
  assert.equal(first.sent.length, 1);
  assert.equal(first.sent[0].id, "models");
});
