#!/usr/bin/env python3
"""Check numbered UI sheets and build the small linked indexes and offline data."""
import argparse
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
U = ROOT / "docs/specs/ui"
E = ROOT / "docs/evidence/2026-12-14/ui-audit"
D = ROOT / "docs/initiatives/2026-12-14-ui-audit"
GROUPS = dict(zip(["%02d" % i for i in range(1, 9)], [
    "文件与工作区", "图层与组件库", "画布与工具", "属性与组件",
    "变量与样式", "原型与评审", "检查与工程交付", "助手与生成",
]))
STATES = ["通过", "历史", "待验", "未满足"]
META = "最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/)、[运行时](../../../src/runtime/)、[工程生成](../../../src/compiler/)、[桌面端](../../../electron/)"
EVID = "../../evidence/2026-12-14/ui-audit/"
PLAN = "../../initiatives/2026-12-14-ui-audit/PLAN.md"
LINK = re.compile(r"\[([^\]]*)\]\(([^)]+)\)")
MOD = re.compile(r"^## (\d\d\.\d\d) (.+)$", re.M)
ROW = re.compile(r"^\| (\d\d\.\d\d-R\d{2,}) \|")
outputs = {}


def need(value, message):
    if not value:
        raise SystemExit(f"UI inventory: {message}")
    return value


def plain(text):
    return LINK.sub(r"\1", text.replace("`", "")).replace("**", "").strip()


def cells(line, count):
    parts = [c.strip() for c in line.strip("|").split("|")]
    need(len(parts) == count and all(parts), line)
    return parts


def data(file):
    return json.loads((E / file).read_text())


def url_at_evidence(base, dest):
    if dest.startswith(("https://", "http://")):
        return dest
    path, mark, anchor = dest.partition("#")
    return os.path.relpath((base / unquote(path)).resolve(), E) + mark + anchor


def get_modules():
    old = dict(re.findall(r"^\| \*\*(\d\d\.\d\d)\*\* ([^|]+)",
                          (U.parent / "EDITOR-PANEL-ACCEPTANCE.md").read_text(), re.M))
    need(len(old) == 61, "check frozen panel baseline")
    cases, exports = data("browser.json"), data("exports.json")
    modules, by_issue = {}, defaultdict(list)
    for file in sorted(U.glob("[0-9][0-9]-*.md")):
        source = file.read_text()
        blocks = list(MOD.finditer(source))
        need(blocks and len(blocks) == source.count("\n## "), file)
        need(len(re.findall(r"^\| \d", source, re.M)) ==
             sum(bool(ROW.match(s)) for s in source.splitlines()), f"{file}: malformed ID")
        for i, match in enumerate(blocks):
            num, title = match.groups()
            need(num not in modules and num[:2] == file.name[:2] and num[:2] in GROUPS, num)
            slug = "m-" + num.replace(".", "-")
            need(source[:match.start()].rstrip().endswith(f'<a id="{slug}"></a>'), slug)
            body = source[match.end():blocks[i + 1].start() if i + 1 < len(blocks) else None]
            entry = plain(body.split("\n|", 1)[0])
            need(entry and "src/" in source, num + " entry")
            rows = []
            for line in body.splitlines():
                if not ROW.match(line):
                    continue
                rid, action, state, proof = cells(line, 4)
                need(rid == f"{num}-R{len(rows)+1:02d}" and state in STATES, line)
                paths = LINK.findall(proof)
                target = url_at_evidence(U, paths[0][1]) if paths else ""
                tags = re.findall(r"`([^`]+)`", proof)
                if state == "通过":
                    need(tags or target, rid + " missing evidence")
                    for tag in tags:
                        if tag.startswith("test:exports "):
                            name = tag.split()[1]
                            need(exports.get(name, {}).get("installBuildBrowser") == "passed", tag)
                            target = "exports.json"
                        else:
                            need(tag in cases, rid + " " + tag)
                            target = "browser.json"
                    need(target.split("#")[0] in ("browser.json", "exports.json") or
                         "/" not in target or target.startswith(("recovery/", "systems/", "transitions/", "recheck/")), rid)
                if state in ("历史", "未满足"):
                    need(target, rid + " missing evidence")
                if state == "未满足":
                    issue = re.search(r"UI-\d+", proof)
                    if issue:
                        by_issue[issue[0]].append(rid)
                    else:
                        need(rid == "06.06-R08" and "mobile-pilot" in target, rid)
                rows.append([rid, plain(action), state, plain(proof), target])
            need(rows, num + " no requirements")
            modules[num] = dict(id=num, title=title, legacy=num in old, entry=entry, req=rows,
                                path=url_at_evidence(U, f"{file.name}#{slug}"),
                                state=max((r[2] for r in rows), key=STATES.index))
    for key, title in old.items():
        need(key in modules and modules[key]["title"] == title.strip(), key + " changed")
    return [modules[k] for k in sorted(modules)], by_issue


R = E / "recheck"
PLANS = [D / "PLAN.md", D / "RECHECK-PLAN.md"]
REVIEWS = [E / "REVIEW.md", R / "REVIEW.md"]


def recheck(modules):
    """The frozen cohort stays separate from the original 366 dispositions."""
    baseline = data("recheck/baseline.json")
    need(Counter(b[1] for b in baseline.values()) == {"待验": 229, "历史": 9}, "cohort changed")
    records = {}
    for file in sorted(R.glob("*/results.json")):
        for key, item in json.loads(file.read_text()).items():
            need(key not in records and key in baseline, f"extra receipt {key}")
            need(item["state"] in STATES and item["state"] != "历史", key)
            need(item["proof"].strip() and item["result"].strip(), key + " observation")
            need(bool(item.get("issue")) == (item["state"] == "未满足"), key + " finding")
            if item.get("image"):
                need((file.parent / item["image"]).is_file(), key + " screenshot")
            records[key] = (file.parent.name, item)
    need(set(records) == set(baseline), "missing receipts " + str(sorted(set(baseline) - set(records))))
    all_rows = {row[0]: row for m in modules for row in m["req"]}
    need(baseline.keys() <= all_rows.keys(), "missing cohort requirements")
    summary = (R / "README.md").read_text()
    prior = Counter()
    for key, (_, result) in records.items():
        prior[baseline[key][1], result["state"]] += 1
    for old, title in (("待验", "待验"), ("历史", "仅历史记录")):
        values = [prior[old, status] for status in ("通过", "未满足", "待验")]
        row = " | ".join(map(str, [sum(values), *values]))
        need(f"| {title} | {row} |" in summary, "cohort summary " + title)
    for title, rows in (("本轮", [all_rows[k] for k in baseline]), ("合并首轮后", list(all_rows.values()))):
        totals = Counter(row[2] for row in rows)
        row = " | ".join(map(str, [len(rows), totals["通过"], totals["未满足"], totals["待验"]]))
        need(f"| {title} | {row} |" in summary, "totals " + title)
    for g, title in GROUPS.items():
        keys = sorted(key for key in records if key.startswith(g + "."))
        counts = Counter(records[key][1]["state"] for key in keys)
        row = " | ".join(map(str, [len(keys), counts["通过"], counts["未满足"], counts["待验"]]))
        need(f"| [{g} {title}]({g}.md) | {row} |" in summary, f"summary {g}")
        lines = [f"# {g} {title} · 逐项复验", "",
                 f"2026-12-14 · [复验总览](README.md) · [模块目录](../../../../specs/ui/INDEX-{g}.md) · [外部证据](EXTERNAL.md) · [改法与关闭条件](../../../../initiatives/2026-12-14-ui-audit/RECHECK-PLAN.md)", "",
                 f"复验 {len(keys)} 条，通过 {counts['通过']} 条，未满足 {counts['未满足']} 条，待验 {counts['待验']} 条。下列编号可直接打开对应的离线条目。", ""]
        for key in keys:
            folder, item = records[key]
            original, prior_state, prior_proof = baseline[key]
            rid, action, state, label, target = all_rows[key]
            anchor = rid.lower().replace(".", "-")
            need(action == plain(original) and state == item["state"], rid + " drift")
            need(target == f"recheck/{g}.md#{anchor}", rid + " recheck link")
            all_rows[key].append({"previous": prior_state, "observation": item["result"],
                                  "image": "recheck/" + folder + "/" + item["image"] if item.get("image") else ""})
            finding = re.search(r"UI-\d+", label)
            status = f"[{finding[0]}](../index.html#{finding[0]})" if finding else state
            refs = [f"[逐项回执]({folder}/results.json)"]
            proof = item["proof"]
            # Link directly to raw receipts when available. Some actions share a fixture.
            raw = [rid + ".json", *re.findall(r"[\w.-]+\.json", proof)]
            for name in dict.fromkeys(raw):
                if (R / folder / name).is_file():
                    refs.append(f"[{name}]({folder}/{name})")
            for script in dict.fromkeys(re.findall(r"scripts/[\w.-]+\.mjs", proof)):
                if (ROOT / script).exists():
                    refs.append(f"[脚本](../../../../../{script})")
            if item.get("image"):
                refs.append(f"[实拍]({folder}/{item['image']})")
            if state == "待验":
                refs.append("[待补条件](EXTERNAL.md#" + anchor + ")")
            if key == "08.18-R06":
                refs.extend(["[暂停跟随](agent/scroll-paused.png)", "[快捷栏摘要](agent/summary.png)"])
            if key == "08.22-R05":
                refs.append("[已有样本局限](../../../2026-12-12/observed-workflows/SUMMARY.md)")
            if key == "08.23-R04":
                refs.extend(["[第二次下载设计稿](agent/teahouse.forma)", "[工程 ZIP](agent/teahouse-react.zip)",
                             "[受控退出对照](cli/fast-exit-record.json)"])
            if prior_state == "历史":
                old = LINK.sub(lambda m: "[" + m[1] + "](../" + url_at_evidence(U, m[2]) + ")", prior_proof)
                refs.append("原记录 " + old)
            lines.extend([f'<a id="{anchor}"></a>', "", f"## {rid} · {prior_state} → {state}", "",
                          f"[原需求](../index.html#{rid})　{action}", "",
                          f"**{status}**　{item['result']}", "",
                          " · ".join(refs) + (f"　{proof}" if folder not in ("agent", "systems") else ""), ""])
        outputs[R / f"{g}.md"] = "\n".join(lines).rstrip() + "\n"
    pending = [key for key, (_, rec) in records.items() if rec["state"] == "待验"]
    external = re.findall(r'<a id="(\d+-\d+-r\d+)"></a>', (R / "EXTERNAL.md").read_text())
    need(sorted(external) == sorted(key.lower().replace(".", "-") for key in pending), "external evidence list")
    return records


def get_review(by_issue):
    issues, walk = [], []
    for line in (line for plan in PLANS for line in plan.read_text().splitlines()):
        if not line.startswith("| UI-"):
            continue
        code, rank, rid, problem, solution, link = cells(line, 6)
        refs = by_issue.get(code, [])
        need(rank in ("P0", "P1", "P2") and rid in refs, line)
        path = url_at_evidence(D, LINK.search(link)[2])
        issues.append([code, rank, "、".join(refs), problem, solution, path])
    need(sorted(i[0] for i in issues) == sorted(by_issue), "orphan issue or unmet requirement")
    for file, line in ((file, line) for file in REVIEWS for line in file.read_text().splitlines()):
        if not re.match(r"^\| \[\d", line):
            continue
        link, action, result, text = cells(line, 4)
        num, shot = LINK.search(link).groups()
        need(num == f"{len(walk)+1:02d}" and (result in by_issue or result == "通过"), line)
        walk.append([num, url_at_evidence(file.parent, shot), action, result, text])
    # Capacity eviction is reproduced in the actual tab reducer. A screenshot would not show its unsaved bit.
    need((R / "files/capacity.json").is_file() and by_issue.get("UI-16") == ["01.09-R07"], "tab capacity")
    need({r[3] for r in walk} - {"通过"} == set(by_issue) - {"UI-16"}, "issue missing screenshot")
    need(sorted(by_issue) == [f"UI-{i:02d}" for i in range(1, len(issues)+1)], "issue sequence")
    for file in ("observations.json", "webkit.json"):
        receipt = data(file)
        need(not receipt["errors"] and len(receipt["steps"]) == 24, file)
        need([step["image"] for step in receipt["steps"]] == [x[1] for x in walk[:24]], file)
    outputs[E / "catalog/review.js"] = "window.review=" + encode(dict(issues=issues, walk=walk)) + ";\n"
    return issues, walk


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def counts(modules):
    c = Counter(r[2] for m in modules for r in m["req"])
    return " | ".join(map(str, [sum(c.values()), *(c[s] for s in STATES)]))


def indexes(modules, by_issue, issues, walk):
    old = sum(m["legacy"] for m in modules)
    files = len({m["path"].split("#")[0] for m in modules})
    totals = Counter(m["state"] for m in modules)
    status = "，".join(f"{totals[s]} 个{s}" for s in STATES)
    header = "需求 | 通过 | 历史 | 待验 | 未满足"
    as_of = META.replace("2026-12-14", "2026-12-15")
    overlay = "../../evidence/2026-12-15/product-review/ledger/index.html"
    lines = ["# Forma UI 功能与需求索引", "", as_of, "",
             f"**12 月 15 日当前台账 · 124 模块，609 条**　[五项 P0 复验](../../evidence/2026-12-15/p0/README.md) · [06.07 改版对照](../FLOW-COMPARISON.md)　[逐号查询新旧状态]({overlay}) · [5 项调整与新增 08.06-R04](../../evidence/2026-12-15/product-review/README.md) · [执行顺序](../../initiatives/2026-12-15-forma-product/index.html#plan)。下表保留 12 月 14 日原始统计。", "",
             f"[离线检索与 {len(walk)} 张走查实拍]({EVID}index.html) · [问题与优化方案 {len(issues)} 项]({PLAN}) · [首轮记录]({EVID}REPORT.md)", "",
             f"**第二轮**　[238 条逐项复验]({EVID}recheck/README.md) · [待补的外部证据]({EVID}recheck/EXTERNAL.md) · [新增问题与关闭条件]({PLAN.replace('PLAN.md','RECHECK-PLAN.md')})", "",
             f"**Web 0.29.1 · 桌面离屏 0.29.0**　保留[原表](../EDITOR-PANEL-ACCEPTANCE.md) {old} 个编号，补录 {len(modules)-old} 个。共 {len(modules)} 个模块、{files} 份分册。补号表示过去未单列，不能据此推断新增了功能。按组进入分册，或在离线页输入 01.10-R03 直达需求。", "",
             f"| 组别与模块目录 | 原有 | 补录 | 模块 | {header} |", "| " + "--- | " * 8 + "--- |"]
    for g, title in GROUPS.items():
        part = [m for m in modules if m["id"].startswith(g)]
        n = sum(m["legacy"] for m in part)
        lines.append(f"| [{g} {title}](INDEX-{g}.md) | {n} | {len(part)-n} | {len(part)} | {counts(part)} |")
        body = [f"# {g} {title}", "", as_of, "",
                ("[06.07 改版对照 · 新增 4 条通过](../FLOW-COMPARISON.md) · " if g=="06" else "")+f"[查看本组当前验收]({overlay}#{g})。下表保留 12 月 14 日状态。", "",
                f"[全部分组](README.md) · [本组复验]({EVID}recheck/{g}.md) · [问题与改法]({PLAN})", "",
                "点击模块查看操作与验收依据。汇总状态按未满足、待验、历史、通过的顺序取首个存在项。右侧是各状态的需求条数。", "",
                f"| 模块与分册 | 编号 | 状态 | {header} | 关联问题 |", "| " + "--- | " * 8 + "--- |"]
        for m in part:
            path = m["path"].split("specs/ui/")[1]
            refs = [f"[{k}]({EVID}index.html#{k})" for k, ids in sorted(by_issue.items())
                    if any(r.startswith(m["id"]) for r in ids)]
            if m["id"] == "06.06":
                refs.append("[移动专项](../../evidence/2026-12-14/mobile-pilot/REPORT.md)")
            body.append(f'| [{m["id"]} {m["title"]}]({path}) | {"原有" if m["legacy"] else "补录"} | {m["state"]} | {counts([m])} | {"、".join(refs) or "—"} |')
        outputs[U / f"INDEX-{g}.md"] = "\n".join(body) + "\n"
        code = encode(dict(id=g, title=title, modules=part))
        outputs[E / f"catalog/{g}.js"] = "window.catalog=window.catalog||[];window.catalog.push(" + code + ");\n"
    lines.extend([f"| 合计 | {old} | {len(modules)-old} | {len(modules)} | {counts(modules)} |", "",
                  f"**模块状态**　{status}。有未满足项优先标为未满足，其次是待验、历史。只有已列需求全部本轮通过，模块才标通过。", "",
                  "## 如何读这份清单", "",
                  "- 通过仅覆盖本轮具体断言。历史指其他轮次或平台的既有证据。待验包括代码已有入口但缺少相应实测的组合。未满足指可复现的差异，含移动专项遗留问题。新增预期与推荐方案须另行确认。",
                  f"- 每条编号下列出动作、可见结果、状态及依据。短名称对应[浏览器结果]({EVID}browser.json)，test:exports 对应[工程验证]({EVID}exports.json)。历史证据保留版本。待验项的观察仅覆盖已完成的步骤。",
                  "- 从三个方向查漏　[旧控件台账](CONTROLS.md) · [编辑命令](COMMANDS.md) · [界面源码](SOURCES.md)。这是入口覆盖检查，不能证明所有组合都已测试。外部平台服务、非交互算法与业务代码不单列面板。",
                  "- 新入口归入现有编号或在组尾追加，需求只追加，勿按排序重编号。先改分册、报告与证据，再运行 `python3 scripts/check-ui-inventory.py --write`。无参数可检查索引是否同步。"])
    outputs[U / "README.md"] = "\n".join(lines) + "\n"
    print(f"{len(modules)} modules ({status}), {files} sheets, requirements/通过/历史/待验/未满足 = {counts(modules)}, {len(issues)} issues, {len(walk)} steps")


def check_links():
    errors = []
    fragments = {"catalog", "issues", "walk", "main"}
    for file in U.glob("[0-9][0-9]-*.md"):
        fragments.update(code for code, _ in MOD.findall(file.read_text()))
        fragments.update(re.findall(r"^\| (\d\d\.\d\d-R\d+) ", file.read_text(), re.M))
    for plan in PLANS:
        fragments.update(re.findall(r"^\| (UI-\d+) ", plan.read_text(), re.M))
    for review in REVIEWS:
        fragments.update("walk-" + n for n in re.findall(r"^\| \[(\d+)\]", review.read_text(), re.M))
    for file in [*U.glob("*.md"), *D.glob("*.md"), *E.glob("*.md"), *R.glob("*.md"), E / "index.html"]:
        text = file.read_text()
        links = [href for _, href in LINK.findall(text)] if file.suffix == ".md" else re.findall(r'(?:href|src)="([^"]+)"', text)
        for ref in links:
            if ref.startswith(("https://", "http://", "#")):
                continue
            path, _, anchor = ref.partition("#")
            target = (file.parent / unquote(path)).resolve()
            valid = target.exists()
            if valid and anchor and target == E / "index.html":
                valid = anchor in fragments
            if valid and anchor.startswith("L") and anchor[1:].isdigit():
                valid = 1 <= int(anchor[1:]) <= len(target.read_text().splitlines())
            if valid and anchor and target.suffix == ".md":
                doc = target.read_text()
                if target.parent in (U, D, R) or anchor.startswith("m-"):
                    valid = f'id="{anchor}"' in doc or f"## {anchor.upper()}\n" in doc
            if not valid:
                errors.append(f"{file.name} -> {ref}")
    need(not errors, "\n".join(errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    subprocess.run([sys.executable, str(ROOT / "scripts/check-ui-coverage.py"),
                    *(["--write"] if args.write else [])], check=True)
    modules, by_issue = get_modules()
    receipts = recheck(modules)
    issues, walk = get_review(by_issue)
    for code, _, refs, problem, _, _ in issues:
        for key in refs.split("、"):
            if key in receipts:
                need(problem == receipts[key][1]["issue"], code + " changed title")
    indexes(modules, by_issue, issues, walk)
    print(f"UI inventory: {len(modules)} modules, {len(receipts)} rechecked, {len(by_issue)} issues, {counts(modules)}")
    for file, content in outputs.items():
        if args.write:
            file.parent.mkdir(exist_ok=True)
            file.write_text(content)
        else:
            need(file.exists() and file.read_text() == content, f"out of date: {file}")
    check_links()


if __name__ == "__main__":
    main()
