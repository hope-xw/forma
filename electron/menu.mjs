import fs from "node:fs";

const paths = [
  "../src/application/menu-catalog.json",
  "../dist/menu-catalog.json",
];
const source = paths
  .map((file) => new URL(file, import.meta.url))
  .find((file) => fs.existsSync(file));
const catalog = JSON.parse(fs.readFileSync(source, "utf8"));
const commandIds = new Set();
function collect(items) {
  for (const item of items) {
    if (item?.children) collect(item.children);
    else if (item) commandIds.add(item.id);
  }
}
for (const items of Object.values(catalog)) collect(items);

// Menu selection is a real user gesture, but Chromium does not transfer its
// activation to the renderer across IPC. Only file chooser commands need it.
const pickers = new Set(["replace", "image", "writeback", "update"]);
const builtins = new Set(["plugin.size", "plugin.prefix"]);
const plugin = (id) =>
  builtins.has(id) ||
  /^plugin\.local\.[a-z][a-z0-9.-]{0,47}:[a-z][a-z0-9.-]{0,31}$/.test(id);
const nativeRoles = new Map(
  Object.entries({
    about: "about",
    services: "services",
    hideApp: "hide",
    hideOthers: "hideOthers",
    unhide: "unhide",
    quit: "quit",
    min: "minimize",
    zoom: "zoom",
    allWindows: "front",
    fullscreen: "togglefullscreen",
    closeWindow: "close",
    cut: "cut",
    copy: "copy",
    paste: "paste",
  }),
);
const windowRoles = new Set(["min", "zoom", "fullscreen", "closeWindow"]);
const clipboard = new Set(["cut", "copy", "paste"]);
const launchable = new Set([
  "newTab",
  "mobile",
  "web",
  "newAI",
  "ios",
  "aura",
  "atlas",
  "recent",
  "browse",
  "models",
  "connections",
  "notes",
  "theme",
]);

// Only keys owned by the native menu have accelerators. Electron on macOS
// registers even registerAccelerator:false. Drawing keys stay in the renderer.
const accelerators = new Map(
  Object.entries({
    newTab: "CmdOrCtrl+N",
    newWindow: "Shift+CmdOrCtrl+N",
    open: "CmdOrCtrl+O",
    save: "CmdOrCtrl+S",
    saveAs: "Shift+CmdOrCtrl+S",
    reopenTab: "Shift+CmdOrCtrl+T",
    closeTab: "CmdOrCtrl+W",
    closeWindow: "Shift+CmdOrCtrl+W",
    undo: "CmdOrCtrl+Z",
    redo: "Shift+CmdOrCtrl+Z",
    selectAll: "CmdOrCtrl+A",
    devtools: process.platform === "darwin" ? "Alt+Command+I" : "Ctrl+Shift+I",
    reload: "Shift+CmdOrCtrl+R",
  }),
);

function validLabel(label) {
  return (
    typeof label === "string" &&
    label.length > 0 &&
    label.length <= 160 &&
    !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(label)
  );
}

// The renderer publishes data, never native roles, accelerators, scripts,
// callbacks or nested menus. Dynamic commands can only appear under Plugins.
export function parseMenuState(data) {
  if (
    !data ||
    typeof data.session !== "string" ||
    !/^[a-f0-9-]{36}$/.test(data.session) ||
    !Number.isSafeInteger(data.version) ||
    data.version < 1 ||
    !Number.isSafeInteger(data.activation) ||
    data.activation < 1 ||
    typeof data.home !== "boolean" ||
    typeof data.blocked !== "boolean" ||
    !Array.isArray(data.entries) ||
    data.entries.length > commandIds.size + 130 ||
    Object.keys(data).length !== 6
  )
    throw Error("菜单状态无效");
  const entries = new Map();
  const plugins = [];
  for (const row of data.entries) {
    if (
      !row ||
      typeof row.id !== "string" ||
      row.id.length > 128 ||
      entries.has(row.id) ||
      typeof row.enabled !== "boolean" ||
      (row.checked !== undefined && typeof row.checked !== "boolean") ||
      (row.label !== undefined && !validLabel(row.label)) ||
      Object.keys(row).some(
        (k) => !["id", "enabled", "checked", "label"].includes(k),
      )
    )
      throw Error("菜单命令无效");
    if (plugin(row.id)) {
      if (!validLabel(row.label) || plugins.length >= 130)
        throw Error("插件菜单无效");
      plugins.push({ id: row.id, name: row.label });
    } else if (!commandIds.has(row.id)) throw Error("未知菜单命令");
    entries.set(row.id, row);
  }
  return {
    session: data.session,
    version: data.version,
    activation: data.activation,
    home: data.home,
    blocked: data.blocked,
    entries,
    plugins,
  };
}

export function desktopMenu({
  Menu,
  BrowserWindow,
  dialog,
  version,
  createWindow,
  openFile,
  isAppUrl,
}) {
  const windows = new WeakMap();
  const deferred = new WeakMap();
  let active;
  let installed;
  let serial = 0;
  let shown;

  function focused() {
    const win = BrowserWindow.getFocusedWindow?.();
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
    return win;
  }

  function enabled(id, win, state) {
    if (clipboard.has(id)) return !!state?.entries.get(id)?.enabled;
    if (windowRoles.has(id))
      return !!win && (id !== "closeWindow" || !state?.blocked);
    if (nativeRoles.has(id)) return true;
    if (id === "newWindow" || id === "open") return !state?.blocked;
    if (id === "devtools" || id === "reload") return !!win && !state?.blocked;
    if (!win) return launchable.has(id);
    return !!state?.entries.get(id)?.enabled;
  }

  function send(win, state, id) {
    if (
      focused() !== win ||
      !isAppUrl(win.webContents.getURL()) ||
      windows.get(win) !== state ||
      !state?.entries.get(id)?.enabled
    )
      return;
    win.webContents.send("forma:menu-request", {
      session: state.session,
      version: state.version,
      id,
      request: ++serial,
    });
  }

  function execute(id, clicked) {
    const win = focused();
    const state = win && windows.get(win);
    if (clicked && clicked !== win) return;
    if (shown && (shown.win !== win || shown.state !== state)) return;
    if (
      active?.win !== win ||
      active?.state !== state ||
      !enabled(id, win, state)
    )
      return;
    if (id === "newWindow") return createWindow();
    const current = () => {
      if (!win || !state || win.isDestroyed() || win.webContents.isDestroyed())
        return false;
      const now = windows.get(win);
      return (
        now?.session === state.session &&
        now.activation === state.activation &&
        isAppUrl(win.webContents.getURL())
      );
    };
    if (id === "open") return void openFile(win, current);
    if (!win) {
      if (launchable.has(id)) deferred.set(createWindow(), id);
      return;
    }
    if (id === "devtools") return win.webContents.toggleDevTools();
    if (id === "reload") {
      void dialog
        .showMessageBox(win, {
          type: "warning",
          title: "重新加载 Forma",
          message: "强制重新加载当前窗口？",
          detail: "未保存的更改可能丢失，正在进行的任务会中断。",
          buttons: ["取消", "重新加载"],
          defaultId: 0,
          cancelId: 0,
        })
        .then(({ response }) => {
          if (response === 1 && current())
            win.webContents.reloadIgnoringCache();
        });
      return;
    }
    if (pickers.has(id)) {
      const frame = win.webContents.mainFrame;
      if (!isAppUrl(frame.url)) return;
      // Constant source only. No strings from the catalog, document or plugin
      // are evaluated, and a reloaded frame cannot inherit a pending click.
      void frame
        .executeJavaScript("void 0", true)
        .then(() => {
          if (
            !frame.isDestroyed() &&
            current() &&
            win.webContents.mainFrame === frame
          )
            send(win, state, id);
        })
        .catch(() => {});
      return;
    }
    send(win, state, id);
  }

  function leaf({ id, name, key }, win, state) {
    const row = state?.entries.get(id);
    const role = nativeRoles.get(id);
    const accelerator = accelerators.get(id);
    const checked = role ? undefined : row?.checked;
    const title =
      id === "about"
        ? "关于 Forma (v" + version + ")"
        : id === "closeTab" && state?.home
          ? "关闭窗口"
          : id === "theme" && row?.label
            ? row.label
            : name;
    const label = key && !role && !accelerator ? title + "　　" + key : title;
    return {
      id,
      label,
      enabled: enabled(id, win, state),
      ...(id === "closeWindow" && state?.home
        ? { visible: false, acceleratorWorksWhenHidden: true }
        : {}),
      ...(accelerator && { accelerator }),
      ...(typeof checked === "boolean" && { type: "checkbox", checked }),
      ...(role
        ? { role }
        : {
            click: (item, target) => {
              // Native checkboxes toggle first. The editor owns the committed
              // value, including when a stale or rejected request changes nothing.
              if (item?.type === "checkbox")
                item.checked = !!active?.state?.entries.get(id)?.checked;
              execute(id, target);
            },
          }),
    };
  }

  function items(rows, win, state) {
    return rows.flatMap((row) => {
      if (!row) return [{ type: "separator" }];
      if (row.children)
        return [{ label: row.name, submenu: items(row.children, win, state) }];
      if (
        process.platform !== "darwin" &&
        ["hideApp", "hideOthers", "unhide", "services", "allWindows"].includes(
          row.id,
        )
      )
        return [];
      const item = leaf(row, win, state);
      if (row.id === "newTab")
        return [
          item,
          {
            ...item,
            id: "newTab.alias",
            accelerator: "CmdOrCtrl+T",
            visible: false,
            acceleratorWorksWhenHidden: true,
          },
        ];
      if (row.id === "plugin.last" && state?.plugins.length)
        return [
          item,
          { type: "separator" },
          ...state.plugins.map((entry) => leaf(entry, win, state)),
        ];
      return [item];
    });
  }

  function observe(menu) {
    menu?.on("menu-will-show", () => {
      shown = active;
    });
    menu?.on("menu-will-close", () => {
      shown = undefined;
    });
    for (const item of menu?.items ?? [])
      if (item.submenu) observe(item.submenu);
  }

  function update() {
    const win = focused();
    const state = win && windows.get(win);
    active = { win, state };
    // Selection, history and focus normally change only enabled/checked flags.
    // Rebuild the native tree for changed titles, plugin membership or types.
    const signature = JSON.stringify([
      state?.home,
      state?.entries.get("theme")?.label,
      state?.plugins,
      [...(state?.entries.values() ?? [])]
        .filter((e) => typeof e.checked === "boolean")
        .map((e) => e.id),
    ]);
    if (installed?.signature !== signature) {
      const template = Object.entries(catalog).map(([label, rows]) => ({
        label,
        ...(label === "帮助" && { role: "help" }),
        submenu: items(rows, win, state),
      }));
      const menu = Menu.buildFromTemplate(template);
      observe(menu);
      Menu.setApplicationMenu(menu);
      installed = { signature, menu };
    } else {
      const visit = (menu) => {
        for (const item of menu?.items ?? []) {
          if (item.submenu) visit(item.submenu);
          if (!item.id) continue;
          const id = item.id === "newTab.alias" ? "newTab" : item.id;
          const allow = enabled(id, win, state);
          if (item.enabled !== allow) item.enabled = allow;
          if (item.type === "checkbox") {
            const checked = !!state?.entries.get(id)?.checked;
            if (item.checked !== checked) item.checked = checked;
          }
        }
      };
      visit(installed.menu);
    }
    const intent = win && deferred.get(win);
    if (intent && state?.entries.has(intent)) {
      deferred.delete(win);
      send(win, state, intent);
    }
  }

  return {
    update,
    publish(win, data) {
      const snapshot = parseMenuState(data);
      const previous = windows.get(win);
      if (
        previous?.session === snapshot.session &&
        snapshot.version <= previous.version
      )
        return;
      windows.set(win, snapshot);
      if (win === focused()) update();
    },
    release(win) {
      windows.delete(win);
      deferred.delete(win);
      if (win === active?.win) update();
    },
  };
}
