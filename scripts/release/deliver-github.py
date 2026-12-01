"""Verify Forma's public desktop release. --publish also resumes publication and prunes older installers."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import time

REPO = "hope-xw/forma"
ROOT = Path(__file__).resolve().parents[2]
PACKAGES = ROOT / "release"
PATTERN = re.compile(r"Forma-(\d+\.\d+\.\d+)-arm64\.(dmg|zip)(\.blockmap)?")
SUFFIXES = ("dmg", "zip", "dmg.blockmap", "zip.blockmap")


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def run(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True).strip()


def api(endpoint):
    sep = "&" if "?" in endpoint else "?"
    return json.loads(run("gh", "api", f"repos/{REPO}/{endpoint}{sep}fresh={time.time_ns()}"))


def latest():
    return api("releases/latest")["tag_name"]


def release(tag):
    release_id = run("gh", "release", "view", tag, "--repo", REPO, "--json", "databaseId", "--jq", ".databaseId")
    return api("releases/" + release_id)


def inventory():
    packages = {}
    for path in PACKAGES.iterdir():
        if PATTERN.fullmatch(path.name):
            packages[path.name] = path
        elif path.suffix in (".dmg", ".zip", ".blockmap", ".app") or path.name.startswith("mac-"):
            raise SystemExit(f"请核对额外的安装文件或解包目录 {path}")
    return packages


def stat_key(path):
    s = path.lstat()
    require(path.is_file() and not path.is_symlink(), f"安装文件类型异常 {path}")
    return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def check_assets(remote, expected):
    seen = set()
    for asset in remote["assets"]:
        name = asset["name"]
        require(name not in seen and name in expected, f"意外或重复附件 {name}")
        row = expected[name]
        require(asset["state"] == "uploaded" and asset["size"] == row["bytes"]
                and asset["digest"] == "sha256:" + row["sha256"], f"远端附件与验收记录不一致 {name}")
        seen.add(name)
    return sorted(set(expected) - seen)


def check_public(item):
    url, row, local = item
    with tempfile.TemporaryDirectory() as tmp:
        body, headers = Path(tmp) / "byte", Path(tmp) / "headers"
        code = run("curl", "-q", "-fsSL", "--proto", "=https", "--proto-redir", "=https",
                   "--retry", "3", "--max-time", "90", "--range", "0-0", "--max-filesize", "1",
                   "-D", str(headers), "-o", str(body), "-w", "%{http_code}", url)
        data = body.read_bytes()
        require(code == "206" and len(data) == 1 and
                f"content-range: bytes 0-0/{row['bytes']}" in headers.read_text().lower().splitlines(),
                f"公开下载未返回预期大小 {url}")
        if local is not None:
            with local.open("rb") as f:
                require(data == f.read(1), f"公开附件首字节不一致 {url}")


def current_release(tag, releases, expected, evidence, publish):
    commit = run("git", "rev-parse", tag + "^{commit}")
    require(api("commits/" + tag)["sha"] == commit, f"请先推送对应源码标签 {tag}")
    relative = evidence.relative_to(ROOT).as_posix()
    tagged = json.loads(run("git", "show", tag + ":" + relative))
    require(tagged["distribution"] == list(expected.values()) and
            json.loads(run("git", "show", tag + ":package.json"))["version"] == tag[1:],
            f"{tag} 的源码版本或附件验收记录不一致")
    if tag not in releases:
        require(publish, f"GitHub 缺少 {tag}")
        changelog = run("git", "show", tag + ":docs/CHANGELOG.md")
        body = re.search(r"^## " + re.escape(tag[1:]) + r" [^\n]+\n(.*?)(?=^## |\Z)", changelog, re.M | re.S)
        require(body, f"未找到 {tag} 的版本说明")
        with tempfile.TemporaryDirectory() as tmp:
            notes = Path(tmp) / "release.md"
            notes.write_text(body.group(1).strip() + f"\n\n[安装包验收记录](https://github.com/{REPO}/blob/{tag}/{relative})\n")
            run("gh", "release", "create", tag, "--repo", REPO, "--verify-tag", "--draft",
                "--title", "Forma " + tag, "--notes-file", str(notes))
    remote = release(tag)
    require(not remote["prerelease"], f"{tag} 是预发布版本")
    missing = check_assets(remote, expected)
    if missing:
        require(publish and remote["draft"], f"{tag} 缺少附件 {missing}")
        run("gh", "release", "upload", tag, *(str(PACKAGES / name) for name in missing), "--repo", REPO)
        remote = release(tag)
        require(not check_assets(remote, expected), f"{tag} 上传不完整")
    if publish and (remote["draft"] or latest() != tag):
        run("gh", "release", "edit", tag, "--repo", REPO, "--draft=false", "--latest=true")
    return release(tag)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish", action="store_true", help="发布当前正式版，验证全部附件后清理本地旧包")
    args = parser.parse_args()
    manifest = ROOT / "docs/evidence/release-manifest.json"
    manifest_digest = digest(manifest)
    current = json.loads(manifest.read_text())["lastDesktopRelease"]["version"]
    tag = "v" + current
    require(not (ROOT / "output/release-state/tx.json").exists(), "请等待本地打包操作完成")
    before = inventory()
    versions = {PATTERN.fullmatch(name)[1] for name in before} | {current}
    version_key = lambda v: tuple(map(int, v.split(".")))
    top = latest()
    require(re.fullmatch(r"v\d+\.\d+\.\d+", top) and version_key(top[1:]) <= version_key(current)
            and max(versions, key=version_key) == current, "请核对最新桌面版本，保留本地文件")
    snapshots = {name: stat_key(path) for name, path in before.items()}
    records = {}
    for v in sorted(versions, key=version_key):
        paths = list((ROOT / "docs/evidence").glob("*/desktop-" + v + ".json"))
        require(len(paths) == 1, f"{v} 缺少唯一桌面验收记录")
        record = json.loads(paths[0].read_text())
        rows = {a["filename"]: a for a in record["distribution"]}
        names = {f"Forma-{v}-arm64.{ext}" for ext in SUFFIXES}
        require(record["version"] == v and record["readOnlyDmg"] and record["zipMatchesDmgBundle"]
                and set(rows) == names and len(record["distribution"]) == 4, f"{v} 本地验收记录异常")
        for name, row in rows.items():
            if v == current or name in before:
                require(name in before and snapshots[name][2] == row["bytes"]
                        and digest(before[name]) == row["sha256"], f"本地附件与验收记录不一致 {name}")
        records[v] = (paths[0], rows)

    pages = json.loads(run("gh", "api", "--paginate", "--slurp",
                           f"repos/{REPO}/releases?per_page=100&fresh={time.time_ns()}"))
    releases = {r["tag_name"]: r for page in pages for r in page}
    releases[tag] = current_release(tag, releases, records[current][1], records[current][0], args.publish)
    require(latest() == tag, f"GitHub Latest 未指向 {tag}")
    public_latest = run("curl", "-q", "-fsSIL", "--retry", "3", "--max-time", "90", "-o", "/dev/null",
                        "-w", "%{http_code} %{url_effective}", f"https://github.com/{REPO}/releases/latest")
    require(public_latest == f"200 https://github.com/{REPO}/releases/tag/{tag}", "公开 Latest 跳转与目标版本不一致")
    downloads = []
    for v, (_, rows) in records.items():
        candidates = [releases[t] for t in ("v" + v, "archive-v" + v) if t in releases]
        require(len(candidates) == 1, f"{v} 缺少唯一 GitHub Release")
        remote = candidates[0]
        require(not remote["draft"] and not remote["prerelease"] and not check_assets(remote, rows),
                f"{v} 尚未完整公开")
        for a in remote["assets"]:
            name = a["name"]
            url = f"https://github.com/{REPO}/releases/download/{remote['tag_name']}/{name}"
            require(a["browser_download_url"] == url, f"附件地址异常 {name}")
            downloads.append((url, rows[name], before.get(name)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(check_public, downloads))
    require(latest() == tag and digest(manifest) == manifest_digest and
            not (ROOT / "output/release-state/tx.json").exists() and inventory() == before and
            all(stat_key(before[n]) == key for n, key in snapshots.items()), "验收期间版本或本地文件已变化")
    old = sorted(n for n in before if PATTERN.fullmatch(n)[1] != current)
    require(args.publish or not old, f"远端验证通过，仍有 {len(old)} 个本地旧附件待清理")
    for name in old:
        require(stat_key(before[name]) == snapshots[name], f"文件已变化 {name}")
        before[name].unlink()
    keep = sorted(records[current][1])
    require(sorted(inventory()) == keep, "本地安装包目录仍需核对")
    print(json.dumps(dict(latest=tag, versions=list(records), verifiedAssets=len(downloads),
                          removed=old, removedBytes=sum(snapshots[n][2] for n in old),
                          retained=keep), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
