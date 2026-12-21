#!/usr/bin/env python3
"""Reconcile Forma's UI reference tables with the numbered module sheets."""

import argparse
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "docs/specs/ui"
CONTROL_SPEC = UI.parent / "EDITOR-UI-CONTROLS.md"
ACTIONS = ROOT / "src/editor/actions.ts"

# Map the controls by name, not by row number. A reordered source table must
# never silently reassign an existing control to its neighbour's module.
CONTROLS = {
    "Forma 品牌菜单": "01.01",
    "保存状态指示器": "01.01",
    "变量与样式": "05.01",
    "快捷键指南": "01.04",
    "新建空白文件": "01.07",
    "命令面板": "01.03",
    "下载设计源文件": "01.10",
    "查看 React 代码": "07.01",
    "原型交互预览": "06.03",
    "导出独立工程": "07.02",
    "图层页签": "02.02",
    "资源页签": "02.03",
    "AI 设计助手": "08.01",
    "导入设计文件": "01.10",
    "载入移动设计样例": "02.15",
    "新建页面": "02.01",
    "复制当前页面": "02.01",
    "重命名页面": "02.01",
    "删除当前页面": "02.01",
    "折叠图层": "02.02",
    "添加新画板": "03.03",
    "图层可见性": "02.08",
    "图层锁定": "02.08",
    "撤销（支持禁用态悬停）": "01.01 01.04",
    "重做（支持禁用态悬停）": "01.01 01.04",
    "标尺与辅助线": "03.02",
    "智能吸附对齐": "03.16",
    "缩小画布": "03.01",
    "缩放百分比读数": "03.01",
    "放大画布": "03.01",
    "适应全部内容": "03.01",
    "画布小地图": "03.12",
    "选择工具": "03.14",
    "抓手工具": "03.01",
    "画板工具": "03.03",
    "形状主按钮（动态）": "03.03",
    "形状下拉箭头": "03.03",
    "钢笔工具": "03.04",
    "文本工具": "03.05",
    "置入图像或 SVG": "03.07",
    "组件库管理": "02.11 02.10",
    "在线组件库": "02.06",
    "供 AI Agent 使用": "08.10 02.10",
    "导入外部组件库": "02.04",
    "保存为主组件（支持禁用态）": "04.17 02.04",
    "添加颜色到文件（规范页签）": "02.09",
    "关闭组件详情 / 关闭组件库管理": "02.03 02.11",
    "管理本地变量 / 新建或管理本地样式": "05.01 05.03",
    "可见性 / 锁定": "02.08",
    "左/水平中/右/顶/垂直中/底对齐": "04.23",
    "水平等距分布 / 垂直等距分布": "04.23",
    "智能整理": "03.06",
    "用作/解除矢量蒙版": "04.16",
    "子路径运算": "04.15",
    "布尔运算 4 项 / 拼合为矢量 / 水平与垂直翻转": "04.15 04.02",
    "数值拖拽图标（`Field`）": "04.02",
    "编辑矢量锚点（`VectorInspector`）": "03.04",
    "锁定宽高比": "04.03",
    "自动布局 4 模式": "04.04 04.05",
    "自动换行 / 9 宫格对齐 / 独立内边距 / 独立圆角": "04.04 04.07",
    "添加填充层 / 绘制设置 / 重排 / 显隐 / 移除填充": "04.08",
    "添加描边 / 移除描边 / 内中外描边位置 / 添加效果 / 切换效果类型 / 移除效果": "04.11 04.12",
    "绑定/解绑变量、关闭变量列表、关闭颜色选择器": "05.02 04.09",
    "加粗 / 斜体 / 下划线 / 删除线 / 选区字体设置": "03.05",
    "完成路径编辑": "03.04",
    "导入为独立文件 / 新建设计文件 / 关闭本机文件": "01.02 01.10",
    "撤销 / 重做 / 导入 / 导出 / 关闭 / 新建集合 / 关闭变量详情": "05.01 05.07",
    "重置原型状态 / 关闭预览": "06.03",
    "关闭代码预览 / 关闭提示": "07.01 01.16",
}

# Group by destination. Lookup uses the stable ActionId, not the translated label.
COMMAND_GROUPS = {
    "01.04": "undo redo",
    "02.08": "lock hide rename",
    "03.01": "fit fitSelection zoom100",
    "03.02": "rulers",
    "03.03": "createFrame",
    "03.05": "createText",
    "03.06": "tidy",
    "03.08": "createSection wrapSection",
    "03.09": "scaleTool pencilTool",
    "03.10": "createSlice",
    "03.14": "selectAll",
    "03.14 02.08": "selectMatching",
    "03.15": "cut copy paste pasteHere duplicate delete group ungroup wrapFrame "
             "front back forward backward copyStyle pasteStyle",
    "04.04": "autoLayout",
    "04.15": "union subtract intersect exclude",
    "04.16": "mask releaseMask",
    "04.17": "createComponent",
    "04.23": "alignLeft alignCenter alignRight alignTop alignMiddle alignBottom "
             "distributeX distributeY",
    "04.24": "outlineStroke outlineText",
    "06.04": "commentTool",
    "07.04": "toggleDevStatus",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def reconcile(what, expected, actual):
    missing, extra = set(expected) - set(actual), set(actual) - set(expected)
    require(not missing and not extra,
            f"{what}不一致。缺少 {sorted(missing)}，新增 {sorted(extra)}")


def read_modules():
    modules, sources = {}, defaultdict(set)
    for sheet in sorted(UI.glob("[0-9][0-9]-*.md")):
        text = sheet.read_text(encoding="utf-8")
        headings = list(re.finditer(r"^## (\d\d\.\d\d) (.+)$", text, re.M))
        require(headings, f"{sheet.name} 缺少模块标题")
        start = 0
        for i, heading in enumerate(headings):
            code, name = heading.groups()
            anchor = "m-" + code.replace(".", "-")
            prefix = text[start:heading.start()]
            require(code not in modules, f"模块重复 {code}")
            require(sheet.name.startswith(code[:2] + "-"), f"模块分组错误 {code}")
            require(prefix.rstrip().endswith(f'<a id="{anchor}"></a>'),
                    f"{sheet.name} 缺少当前模块的稳定锚点 {anchor}")
            modules[code] = (name, f"{sheet.name}#{anchor}")
            start = heading.end()
            end = headings[i+1].start() if i+1 < len(headings) else len(text)
            body = text[start:end]
            require(re.search(rf"^\| {re.escape(code)}-R\d+ \|", body, re.M),
                    f"模块 {code} 没有需求")
            # Only links inside this module count. Text such as "src/main.tsx"
            # may describe the exported project rather than Forma's entry point.
            for target in re.findall(r"\]\(([^()#\n]+\.tsx)(?:#[^)]*)?\)", body):
                if "://" in target:
                    continue
                path = (UI / target).resolve().relative_to(ROOT).as_posix()
                sources[path].add(code)
    disk = {p.relative_to(ROOT).as_posix() for p in (ROOT / "src").rglob("*.tsx")}
    require(modules and disk, "没有读到 UI 模块或 TSX 文件")
    reconcile("TSX 文件与分册中的源码链接", disk, sources)
    return modules, sources


def links(modules, codes, short=False):
    result = []
    for code in codes.split():
        require(code in modules, f"找不到关联模块 {code}")
        name, path = modules[code]
        label = code if short else f"{code} {name}"
        result.append(f"[{label}]({path})")
    require(result, "反查行没有关联模块")
    return " · ".join(result)


def header(title, source, description, updated="2026-12-14"):
    return [
        "# " + title, "",
        f"最近更新日期 {updated} · 状态 草案 · 关联源码 {source} · [返回总索引](README.md)", "",
        description, "",
        "验收方式　在项目根目录运行 `python3 scripts/check-ui-coverage.py` 校验三份反查表。"
        "更新分册与映射后加 `--write` 重建。验收状态以链接中的逐项记录为准。", "",
    ]


def controls_index(modules):
    text = CONTROL_SPEC.read_text(encoding="utf-8")
    section = re.search(r"^## 五、[^\n]*\n(.*?)^## 六、", text, re.M | re.S)
    require(section, "控件规格中未找到第五节")
    groups = re.findall(r"^### (\d+)\. ([^—\n]+)[^\n]*\n(.*?)(?=^### |\Z)",
                        section[1], re.M | re.S)
    require([n for n, _, _ in groups] == list("1234567"), "旧控件分组变化，请复核")
    out = header(
        "从旧控件表查模块", "[编辑器](../../../src/editor/)",
        f"[控件规格第五节](../EDITOR-UI-CONTROLS.md#五全产品功能入口完整台账)的 {len(groups)} 个区域、"
        f"{len(CONTROLS)} 行。按原行保留组合控件，区域编号用于定位旧表，不增加模块或需求数。", updated="2026-12-21",
    )
    notes = {
        "变量与样式": "宽窗左栏展开时在左栏，紧凑或左栏关闭时在顶栏。",
        "命令面板": "现名「操作」，位置随左栏变化。",
        "下载设计源文件": "旧表的 design.forma.json 指历史格式，当前顶栏保存 .forma。",
        "导入设计文件": "左栏对 Forma 原稿原位载入。文件菜单「打开」另建稿。",
        "缩放百分比读数": "工具提示 ⌘0，命令表 ⇧0。键盘处理同时支持两者。",
        "添加颜色到文件（规范页签）": "批量补入缺少的颜色。选区绑定和仅应用色值另查 05.05。",
    }
    seen = set()
    for n, area, body in groups:
        rows = [[cell.strip() for cell in line.strip()[1:-1].split("|")]
                for line in body.splitlines() if line.strip().startswith("|")]
        require(len(rows) >= 3 and "控件" in rows[0], f"{area} 未找到控件列")
        col = rows[0].index("控件")
        out += [f"## {n}. {area.strip()}（{len(rows)-2} 行）", "",
                "| 旧表定位 | 控件 | 模块与需求 | 入口变化与边界 |", "| --- | --- | --- | --- |"]
        for row_id, cells in enumerate(rows[2:], 1):
            require(len(cells) == len(rows[0]), f"{n}.{row_id} 表格列数错误")
            key = cells[col]
            require(key in CONTROLS and key not in seen, f"控件未映射或重复 {key}")
            seen.add(key)
            title = f"{cells[0]} · {key}" if col else key
            out.append(f"| {n}.{row_id:02} | {title} | {links(modules, CONTROLS[key])} | {notes.get(key, '—')} |")
        out.append("")
    reconcile("旧表控件", CONTROLS, seen)
    return out


def commands_index(modules):
    mapping = {}
    for codes, actions in COMMAND_GROUPS.items():
        for key in actions.split():
            require(key not in mapping, f"命令重复映射 {key}")
            mapping[key] = codes
    source = ACTIONS.read_text(encoding="utf-8")
    union = re.search(r"export type ActionId\s*=(.*?);", source, re.S)
    array = re.search(r"export const editActions[^=]*=\s*\[(.*?)\n\];", source, re.S)
    require(union and array, "ActionId 或 editActions 格式变更，请复核解析规则")
    members = re.findall(r'"([^"]+)"', union[1])
    require(len(members) == len(set(members)), "重复的 ActionId")
    reconcile("ActionId", mapping, members)
    groups, seen = defaultdict(list), set()
    for obj in re.findall(r"\{([^{}]*)\}", array[1]):
        fields = dict(re.findall(r'(\w+):\s*"([^"]*)"', obj))
        require(all(fields.get(k) for k in ("id","category","label")), "命令数据不完整")
        key = fields["id"]
        require(key in mapping and key not in seen, f"未映射或重复命令 {key}")
        seen.add(key)
        groups[fields["category"]].append(fields)
    reconcile("editActions", mapping, seen)
    out = header(
        "从操作命令查模块", "[actions.ts](../../../src/editor/actions.ts)",
        f"此表按底层动作的 {len(groups)} 类列出 {len(seen)} 个编辑命令。完整分类见[菜单与插件](../MENUS-AND-PLUGINS.md)。命令 ID 同时核对 ActionId 与 editActions。"
        "键位为命令表显示值，空白以「—」表示。检索、禁用和焦点另见 " + links(modules, "01.03") + "。",
        updated="2026-12-21",
    )
    for group, rows in groups.items():
        out += [f"## {group}（{len(rows)} 项）", "", "| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |",
                "| --- | --- | --- | --- |"]
        for item in rows:
            key = item["id"]
            out.append(f"| `{key}` | {item['label']} | {item.get('shortcut', '—')} | {links(modules, mapping[key])} |")
        out.append("")
    return out, len(seen)


def sources_index(modules, sources):
    out = header(
        "从 TSX 文件查模块", "[src/](../../../src/)",
        f"逐个查找 src 下的 {len(sources)} 个 TSX 文件。仅收录模块正文中的精确源码链接。"
        "同一文件可以服务多个模块，公共组件、应用入口和兼容转出也列入，不能据文件数推断功能数。",
        updated="2026-12-21",
    )
    by_parent = defaultdict(list)
    for path in sorted(sources):
        by_parent[str(Path(path).parent)].append(path)
    for parent, paths in sorted(by_parent.items()):
        out += [f"## {parent}（{len(paths)} 个）", "", "| 源文件 | 关联模块 |", "| --- | --- |"]
        for path in paths:
            names = sorted(sources[path])
            refs = links(modules, " ".join(names), short=len(names) > 2)
            label = f"[{Path(path).name}](../../../{path})"
            if path == "src/editor/agent/ComposerSettingsPopover.tsx":
                label += "（历史兼容转出，现为 IntegrationsModal）"
            out.append(f"| {label} | {refs} |")
        out.append("")
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="regenerate the three indexes")
    args = parser.parse_args()
    modules, sources = read_modules()
    commands, count = commands_index(modules)
    tables = {
        "CONTROLS.md": controls_index(modules),
        "COMMANDS.md": commands,
        "SOURCES.md": sources_index(modules, sources),
    }
    stale = []
    for filename, lines in tables.items():
        path = UI / filename
        expected = "\n".join(lines).encode("utf-8")
        if not path.exists() or path.read_bytes() != expected:
            if args.write:
                path.write_bytes(expected)
            else:
                stale.append(filename)
    require(not stale, f"反查表未同步 {stale}，请核对后运行 python3 scripts/check-ui-coverage.py --write")
    print(f"UI coverage: {len(modules)} modules, {len(CONTROLS)} controls, {count} commands, {len(sources)} TSX files.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        print(f"UI coverage: {exc}", file=sys.stderr)
        sys.exit(1)
