"""Build the live UI ledger. The 12/14 inventory and 12/15 prerepair review are immutable baselines."""
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
E = ROOT / 'docs/evidence/2026-12-15'
R = E / 'product-review/ledger'
P = E / 'p0'
CATALOG = R / 'index.json'


def read(path):
    return json.loads(path.read_text())


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify():
    reports = read(P / "tabs/tabs.json")["cases"]
    check([case["startTabs"] for case in reports] == [2, 24], "tab limits")
    for case in reports:
        check(case["draft"]["hash"] == case["copy"]["hash"] and case["peer"] == case["peerAfter"]
              and len(case["draft"]["frames"]) == 2 and case["draft"] == case["download"]
              and len(case["paths"]) >= 6, "lost draft or peer overwrite")
    check(reports[0]["quota"] == "blocked", "quota")
    checks = read(P / "import/import.json")["paths"]
    check(checks["defaultOpen"]["newTab"] and checks["defaultOpen"]["originalUnchanged"], "import")
    for step in ["escape", "cancel", "truncatedPackage", "quotaRollback"]:
        check(checks[step]["unchanged"], step)
    for field in ["nodeHash", "assets"]:
        check(checks["independentCopy"][field] == checks["original"][field], field)
    check(checks["concurrentUpdate"]["peerPreserved"] and checks["replacedPreserved"], "backup")
    manual = read(P / "manual/ui.json")
    check(len(manual["cases"]) == 4 and all(c["pass"] for c in manual["cases"]), "protected edits")
    scope = read(P / "scope/scope.json")
    check(scope["external"] == 0 and scope["legacyPreference"] is None, "external request")
    check([r["enabled"] for r in scope["chat"]] == [True, False, True, False, True, False, False, False, False, False], "scope")
    for browser in ["chromium.json","webkit/webkit.json"]:
        deleted = read(P / "delete" / browser)
        check(deleted["passed"] and not deleted["errors"], "deleted files")
    report = read(E / "flow/report.json")
    cases = {c["name"]: c for c in report["checks"]}
    check(report["passed"] and not report["errors"] and cases["protected"]["reloaded"], "protected flow")
    check(cases["changed"]["hash"] == cases["undo"]["hash"] != cases["restored"]["hash"] == cases["redo"]["hash"], "flow history")
    check(cases["preview"]["failedAtBeforeRecovery"] == 2 and cases["preview"]["passed"], "preview")
    receipt = read(E / "flow/receipt.json")
    check(receipt == cases["export"]["receipt"] and receipt["passed"] and receipt["completed"] == len(receipt["trace"]) == 4 and "oldReceiptRejected" in cases, "React receipt")


def emit(path, text):
    if "--write" in sys.argv:
        path.write_text(text)
    check(path.read_text() == text, f"stale {path.name}, run --write")


def build():
    verify()
    base = read(CATALOG)
    entries = {r["id"]: dict(module=m["id"], status=r["status"], requirement=r["requirement"], evidence=r["source"])
               for g in base["groups"] for m in g["modules"] for r in m["requirements"]}
    for old in base["supplement"]:
        entries[old["id"]] = {k: old[k] for k in ("module", "status", "requirement")}
    updates = {}
    closed = [
        ("01.02-R05", "UI-01", "delete", "删除需确认，最近删除可跨刷新恢复，永久清除另行确认"),
        ("01.09-R07", "UI-16", "tabs", "两签及 24 签保存冲突拦住离开，下载与保留副本通过"),
        ("01.10-R03", "UI-03", "import", "左栏默认独立打开，显式替换前列出两稿和备份"),
        ("01.10-R08", "UI-03", "import", "显式备份并替换后撤销一次，恢复两块画板和原资源"),
        ("01.10-R11", "UI-03", "import", "替换后再保存两次，重开独立旧稿时节点与图片一致"),
        ("08.06-R04", "RV-06", "manual", "跨页后仍保护手改子层，明确选中子层才可改写"),
        ("08.17-R02", "RV-01", "scope", "仅授权本次发送，停止、成功、失败及换稿后不继承"),
    ]
    for rid, task, folder, result in closed:
        row = entries[rid]
        check(row["status"] == ("通过" if rid == "01.10-R08" else "未满足"), rid)
        check((P / folder / "README.md").is_file(), folder)
        updates[rid] = dict(status="通过", task=task, title=result, evidence=f"../../p0/{folder}/README.md")
        row.update(updates[rid], previous=row["status"], requirement=result)
    counts = dict(Counter(r["status"] for r in entries.values()))
    check(counts == {"通过": 552, "未满足": 39, "待验": 10, "待补证": 3, "需要澄清": 1}, counts)
    additions = {}
    for i,title in enumerate(["预览中录制并明确保护有序步骤，刷新重开", "区分文案与跳转变化，回写前看影响，定位首次错连", "只恢复跳转，保留新文案，撤销重做各一步", "预览与独立 React 工程分别复跑，旧回执失效"],1):
        rid = f"06.07-R0{i}"
        additions[rid] = entries[rid] = dict(module="06.07", status="通过", requirement=title, task=f"FD-0{i}", evidence="../../flow/README.md")
    counts = dict(Counter(r["status"] for r in entries.values()))
    modules = {}
    for r in entries.values():
        modules.setdefault(r["module"], Counter())[r["status"]] += 1
    meta = dict(counts=counts, updates=updates, modules=modules, additions=additions)
    emit(R / "current.js", "window.formaCurrent = " + json.dumps(meta, ensure_ascii=False, indent=2) + ";\n")
    emit(R / "current.json", json.dumps(dict(**meta, entries=entries), ensure_ascii=False, indent=2) + "\n")
    print(len(entries), "requirements", len(modules), "modules", counts)


if __name__ == "__main__":
    build()
