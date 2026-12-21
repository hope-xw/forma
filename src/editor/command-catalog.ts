import catalog from "../application/menu-catalog.json";
import { editActions, type EditAction } from "./actions";

interface Leaf {
  id: string;
  name: string;
  key?: string;
}
type Item = Leaf | { name: string; children: (Leaf | null)[] } | null;
export interface Command {
  id: string;
  label: string;
  category: string;
  path: string;
  keywords: string;
  alternate?: Pick<Command, "category" | "label" | "path">;
  shortcut?: string;
  disabledReason?: string;
  checked?: boolean;
}

const system = new Set([
  "about",
  "services",
  "hideApp",
  "hideOthers",
  "unhide",
  "quit",
  "newWindow",
  "closeWindow",
  "fullscreen",
  "min",
  "zoom",
  "allWindows",
  "devtools",
  "reload",
]);
export const workspaceIds = new Set([
  "newTab",
  "mobile",
  "web",
  "newAI",
  "home",
  "reopenTab",
  "closeTab",
  "prev",
  "next",
  "move",
  "closeOther",
  "closeRight",
  "ios",
  "aura",
  "atlas",
]);
const synonyms: Record<string, string> = {
  "project.scene": "导出 React 项目 导出选区 react project export",
  "project.all": "导出整个文件为 React 项目 react project export",
  update: "工程更新 react project update",
  writeback: "工程回写 react writeback",
  inspect: "开发模式 切换开发模式 dev mode",
  compare: "流程对照",
  profile: "文件颜色配置 sRGB P3",
  assistant: "Agent 设计助手 对话",
  tokens: "tokens design system 设计系统",
  libraries: "组件库管理 library",
  connections: "MCP A2A 外部工具集成",
  models: "供应商 模型配置",
  vision: "截图逆向重构",
  image: "置入图片",
  play: "播放 preview",
  "plugin.install": "安装插件 导入插件",
  "plugin.manage": "插件管理 卸载插件",
};
export const actionMap = new Map<string, EditAction>(
  editActions.map((a) => [a.id, a]),
);
function buildCatalog(groups: Record<string, Item[]>) {
  const commands = new Map<string, Command>();
  function add(leaf: Leaf, category: string, path = category) {
    if (system.has(leaf.id)) return;
    const { id, name, key } = leaf;
    const edit = actionMap.get(id);
    const previous = commands.get(id);
    if (previous) commands.delete(id);
    commands.set(id, {
      alternate: previous && {
        category: previous.category,
        path: previous.path,
        label: previous.label,
      },
      id,
      category,
      path,
      label: name,
      shortcut: key,
      keywords: [
        id,
        edit?.label,
        edit?.keywords,
        synonyms[id],
        path,
        previous?.keywords,
        previous?.label,
      ]
        .filter(Boolean)
        .join(" "),
    });
  }
  for (const [category, items] of Object.entries(groups)) {
    for (const item of items) {
      if (!item) continue;
      if ("children" in item) {
        for (const child of item.children)
          if (child) add(child, category, category + " › " + item.name);
      } else add(item, category);
    }
  }
  return [...commands.values()];
}
export const editorCatalog = buildCatalog(catalog);
export const commandSections = Object.keys(catalog);

// Keep names and aliases together, but never interpret plug-in text as a selector or executable code.
export function searchCommands(
  commands: readonly Command[],
  query: string,
  section: string,
  recent: string[],
) {
  const term = query.trim().toLowerCase();
  function score(c: Command) {
    if (!term) return 0;
    const title = c.label.toLowerCase();
    if (title === term || c.id.toLowerCase() === term) return 0;
    if (title.startsWith(term)) return 1;
    if (title.includes(term)) return 2;
    const source = c.keywords.toLowerCase() + " " + (c.shortcut || "");
    if (source.includes(term)) return 3;
    if (term.length < 2) return 5;
    for (const word of [title, ...source.split(/\s+/)]) {
      let at = 0;
      for (const ch of word)
        if (ch === term[at] && ++at === term.length) return 4;
    }
    return 5;
  }
  const matches = commands
    .map((c) =>
      section && !term && c.alternate?.category === section
        ? { ...c, ...c.alternate }
        : c,
    )
    .filter((c) => !section || term || c.category === section)
    .map((c) => ({
      c,
      rank: score(c),
      pos: !section && !term ? recent.indexOf(c.id) : -1,
    }))
    .filter((r) => r.rank < 5);
  // Fuzzy matching helps with abbreviations, but must not pollute precise
  // matches such as React with createSection or createComponent.
  const direct = matches.some((r) => r.rank < 4);
  return matches
    .filter((r) => !direct || r.rank < 4)
    .sort(
      (a, b) =>
        a.rank - b.rank || (a.pos < 0 ? 99 : a.pos) - (b.pos < 0 ? 99 : b.pos),
    )
    .map((r) => r.c);
}
