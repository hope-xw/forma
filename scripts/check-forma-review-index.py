"""Verify the 2026-12-15 review against the immutable 12/14 catalog. Use --write to regenerate."""
from argparse import ArgumentParser
from collections import Counter
from functools import cache
import json
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/evidence/2026-12-15/product-review/ledger"
ARCHIVE = "../../../2026-12-14/ui-audit/"
PLAN = "../../../../initiatives/2026-12-15-forma-product/"
CATALOG = OUT / ARCHIVE / "catalog"
SCOPE = "../scope/scope.json"
MANUAL = "../manual/ui/"
HISTORICAL = {"通过": 551, "未满足": 43, "待验": 10}
REVIEWED = {"通过": 546, "未满足": 44, "待验": 10, "待补证": 3, "需要澄清": 1}
CHANGES = {
    "08.17-R02": {
        "status": "未满足",
        "title": "仅允许本轮联网，停止后下一轮仍然开启",
        "reason": "开启一次后，连续两轮请求都带有联网许可。刷新和另建文件后开关也曾显示开启。聊天请求全部在浏览器内截停，未观察到对外检索。",
        "regression": "全局允许后仅授权一轮。分别在成功、停止和失败后发下一轮，再刷新、换会话和换文件。未经再次授权，开关与请求都应关闭。",
        "evidence": SCOPE,
    },
    "08.01-R05": {
        "status": "需要澄清",
        "title": "智能路由和遵循配置有不同含义",
        "reason": "原文把切回自动写成沿用已存设置。智能路由显式发送 auto，遵循配置不传覆盖值。受控请求记录能区分两者，不能证明最终选择了哪个模型。",
        "regression": "先明确两个选项各自的行为。保存非自动偏好，分别选智能路由和遵循配置，逐次核对请求、实际路由与选中模型。",
        "evidence": SCOPE,
    },
    "01.04-R04": {
        "status": "待补证",
        "title": "组合输入期间的真实快捷键尚未验证",
        "reason": "脚本注入 rft 组合串与最终文字，组合结束后才按 Enter。未复现系统候选窗中的逐键输入和选词。",
        "regression": "在改名框、原位文字中用系统中文输入法逐键输入 R、F、T，分别按 Enter 确认和 Esc 取消，核对文本、图层数、工具状态与一次撤销结果。",
        "evidence": "../../../../../scripts/check-follow-files.mjs#L627-L652",
    },
    "05.02-R05": {
        "status": "待补证",
        "title": "已验证绑定传播，缺少从界面建立绑定的证据",
        "reason": "样稿预先带有五类绑定。模式切换、重开、预览与导出验证了已有引用，未覆盖用户逐个创建绑定。",
        "regression": "从未绑定图层开始，在界面分别绑定文字、可见性、行距、单边内边距和单角。修改变量后逐项核对画布、重开、预览和独立工程。",
        "evidence": "../../../../../scripts/check-follow-systems.mjs#L715-L759",
    },
    "08.06-R02": {
        "status": "待补证",
        "title": "可点击整理，还需核对整理结果",
        "reason": "轮数和画布保留已有记录。脚本点击整理后等待 550 毫秒就切换会话，未检查摘要生成、保存和后续使用。",
        "regression": "构造达到整理条件的多轮对话，等到完成并核对摘要。切换会话、重开后继续提问，检查保留的约束、文件、轮次和画布。失败时应保留原对话。",
        "evidence": "../../../../../scripts/check-follow-wave.mjs#L155-L164",
    },
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


@cache
def read(path):
    return path.read_text(encoding="utf-8")


def check_link(link):
    name, _, anchor = link.partition("#")
    source = (OUT / name).resolve()
    require(source.is_relative_to(ROOT) and source.is_file(), f"Missing local file: {link}")
    if anchor and source.suffix == ".md":
        require(f'id="{anchor}"' in read(source), f"Missing anchor: {link}")
    if anchor and source.suffix == ".mjs":
        require(int(anchor.split("-L")[-1]) <= len(read(source).splitlines()), link)
    return source


def verify_scope():
    scope = json.loads(read(check_link(SCOPE)))
    states = {s["key"]: s["pressed"] for s in scope["states"]}
    for step in ("停止第1轮", "刷新", "再次从工作台新建"):
        require(states[step] == "true", f"Check network permission evidence: {step}")
    first, second = scope["chat"][:2]
    require(first == {"enabled": "true", "route": "auto"}, "Check explicit auto route")
    require(second == {"enabled": "true", "route": None}, "Check inherited route")
    require(scope["external"] == 0, "Review external requests")


def manual_protection():
    source = MANUAL + "ui.json"
    evidence = json.loads(read(check_link(source)))
    cases = {case["scenario"]: case for case in evidence["cases"]}
    require(evidence["id"] == "RV-06" and not cases["turnOnB"]["pass"], "Check manual replay")
    for key in ("samePage", "switchOnly", "directTarget"):
        require(cases[key]["pass"], f"Check control case: {key}")
    case = cases["turnOnB"]
    turn = case["turns"][-1]
    require(turn["selectionCount"] == 1 and turn["selection"] == "a" and turn["target"] == "at",
            "Check replay selection")
    require(all(row["injected"] for row in case["turns"]), "Check controlled responses")
    files = {}
    for phase, text in (("before", "手动改字"), ("after", "新提案")):
        files[phase] = MANUAL + f"turnOnB-{phase}.forma"
        with ZipFile(check_link(files[phase])) as package:
            doc = json.loads(package.read("document.json"))
        title = next(node for node in doc["nodes"] if node["id"] == "at")
        require(title["text"] == case[phase]["A"] == text, f"Title mismatch: {phase}")
        require(doc["revision"] == case[phase]["revision"], f"Revision mismatch: {phase}")
    require(case["undo"]["A"] == case["reopen"]["A"] == "手动改字", "Check undo")
    return {
        "id": "08.06-R04", "module": "08.06", "status": "未满足", "task": "RV-06",
        "priority": "P0", "detail": PLAN + "index.html#RV-06", "source": source,
        "title": "跨页完成一轮后，助手覆盖手改标题",
        "requirement": "助手在 B 页完成一轮后，回到 A 页只选父层，仍应保留手改的子层标题。",
        "reason": "受控模型响应。只切页时保留手改，若在 B 页完成一轮，回 A 页只选父层，标题由「手动改字」变成「新提案」。撤销后重开可恢复。",
        "regression": "对照同页、仅切页、在 B 页完成一轮三组。均应保留手改标题，直接选中标题本身才允许改写。",
        "files": files,
    }


def archive_groups():
    prefix = "window.catalog=window.catalog||[];window.catalog.push("
    for i in range(1, 9):
        key = f"{i:02}"
        raw = read(CATALOG / f"{key}.js").strip()
        require(raw.startswith(prefix) and raw.endswith(");"), f"Invalid archive: {key}")
        group = json.loads(raw[len(prefix):-2])
        require(group["id"] == key, f"Invalid group: {key}")
        yield group


def task_index():
    # Read the plan sources directly. The product data.js generator consumes this ledger.
    mapped = {}
    for book in ("PROTECTION", "EDITING", "BOUNDARIES"):
        href = PLAN + book + ".md"
        for line in read(check_link(href)).splitlines():
            if not line.startswith(("| UI-", "| RV-", "| MOB-")):
                continue
            key, priority, _, ids, *_ = [v.strip() for v in line.split("|")[1:-1]]
            for rid in ids.split("、"):
                require(rid not in mapped, f"Duplicate task: {rid}")
                mapped[rid] = {"id": key, "priority": priority, "detail": PLAN + "index.html#" + key}
    expected = {f"UI-{i:02}" for i in range(1, 39)} | {f"RV-{i:02}" for i in range(1, 7)} | {"MOB-01"}
    require({task["id"] for task in mapped.values()} == expected, "Check plan links")
    return mapped


def build():
    verify_scope()
    for change in CHANGES.values():
        check_link(change["evidence"])
    before, after = {}, {}
    groups, modules, documents = [], set(), set()
    for group in archive_groups():
        for module in group["modules"]:
            mid = module["id"]
            require(mid.startswith(group["id"] + ".") and mid not in modules, mid)
            modules.add(mid)
            module["path"] = ARCHIVE + module["path"]
            spec = check_link(module["path"])
            documents.add(spec)
            rows = []
            for rid, title, status, label, url, *extra in module.pop("req"):
                require(re.fullmatch(re.escape(mid) + r"-R\d{2}", rid) and rid not in before, rid)
                lines = [line for line in read(spec).splitlines() if line.startswith(f"| {rid} |")]
                require(len(lines) == 1 and f"| {status} |" in lines[0], f"Spec mismatch: {rid}")
                before[rid] = status
                after[rid] = CHANGES.get(rid, {}).get("status", status)
                check_link(ARCHIVE + url)
                image = extra[0].get("image") if extra else None
                if image:
                    check_link(ARCHIVE + image)
                rows.append({
                    "id": rid, "requirement": title, "historicalStatus": status,
                    "status": after[rid], "detail": ARCHIVE + "index.html#" + rid,
                    "source": ARCHIVE + url, "sourceLabel": label,
                    "observation": extra[0]["observation"] if extra else None,
                    "image": ARCHIVE + image if image else None,
                })
            module["historicalStatus"] = module.pop("state")
            module["reviewedCounts"] = dict(Counter(row["status"] for row in rows))
            module["requirements"] = rows
        groups.append(group)
    require(len(modules) == 123 and len(documents) == 23, "Module or spec count mismatch")
    require(len(before) == len(after) == 604 and before.keys() == after.keys(), "ID mismatch")
    require(Counter(before.values()) == HISTORICAL, "Historical totals changed")
    require(Counter(after.values()) == REVIEWED, "Review totals changed")
    require({rid for rid in before if before[rid] != after[rid]} == CHANGES.keys(), "Unexpected changes")
    require(all(before[rid] == "通过" for rid in CHANGES), "Unexpected prior state")
    tasks = task_index()
    addition = manual_protection()
    require(addition["id"] not in before and addition["module"] in modules, "Invalid supplement")
    require(tasks.pop(addition["id"]) == {
        "id": addition["task"], "priority": addition["priority"], "detail": addition["detail"],
    }, "Check supplementary task")
    original = {rid for rid in before if before[rid] == "未满足"}
    require(tasks.keys() == original | CHANGES.keys(), "Task-to-requirement mismatch")
    missing = read(check_link(ARCHIVE + "recheck/EXTERNAL.md"))
    external = set(re.findall(r"^- \[(\d{2}\.\d{2}-R\d{2})\]", missing, re.M))
    require(external == {rid for rid in after if after[rid] == "待验"}, "External evidence list changed")
    meta = {
        "date": "2026-12-15", "baseDate": "2026-12-14", "archive": ARCHIVE,
        "scope": "本次调整 5 条。其余 599 条沿用 12 月 14 日结论，未做全量复测。",
        "historical": HISTORICAL, "reviewed": REVIEWED, "changes": CHANGES, "tasks": tasks,
        "supplement": [addition],
    }
    return meta, groups


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="regenerate index.json and review.js")
    args = parser.parse_args()
    meta, groups = build()
    # Reuse the archived classic scripts on file:// instead of fetching or duplicating 604 rows.
    output = {
        "index.json": json.dumps({**meta, "groups": groups}, ensure_ascii=False, indent=2) + "\n",
        "review.js": "window.formaReview = " + json.dumps(meta, ensure_ascii=False, indent=2) + ";\n",
    }
    for name, expected in output.items():
        path = OUT / name
        if args.write:
            path.write_text(expected, encoding="utf-8")
        require(path.read_text(encoding="utf-8") == expected, f"Stale {name}. Run with --write.")
    print("8 组 · 123 模块 · 23 分册 · 604 个唯一编号 · 5 项调整 · 599 项沿用")
    print("历史", HISTORICAL, "复审", REVIEWED)
    print("另列 08.06-R04 · RV-06 · P0 · 未满足，已核对前后两份 .forma")


if __name__ == "__main__":
    main()
