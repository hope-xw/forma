import * as fs from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import {
  scanReactCodebaseToLibrary,
  type CodeConnectScanOptions,
  type ScannedSourceFile,
} from "../src/agent/code-connect-scanner";

const maxFiles = 500;
const maxBytesPerFile = 512 * 1024;
const maxTotalBytes = 12 * 1024 * 1024;
const skipped = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "out-electron",
  "release",
]);
const credentials = new Set([".ssh", ".gnupg", ".aws", ".forma"]);

function inside(root: string, candidate: string) {
  const relative = path.relative(root, candidate);
  return (
    relative !== ".." &&
    !relative.startsWith(".." + path.sep) &&
    !path.isAbsolute(relative)
  );
}

function comparisonPath(value: string) {
  const resolved = path.resolve(value);
  return process.platform === "darwin" || process.platform === "win32"
    ? resolved.toLowerCase()
    : resolved;
}

const system = [
  "/etc",
  "/private/etc",
  "/System",
  "/usr",
  "/bin",
  "/sbin",
  "/Library",
];

function identity(stat: fs.BigIntStats) {
  return stat.dev + ":" + stat.ino;
}

function safeStatId(targetPath: string): string | undefined {
  try {
    const stat = fs.statSync(targetPath, {
      bigint: true,
      throwIfNoEntry: false,
    });
    return stat ? identity(stat) : undefined;
  } catch {
    return undefined;
  }
}

function sensitiveDirectoryIds() {
  const sensitive = new Set<string>();
  for (const dir of [
    ...system,
    ...Array.from(credentials, (name) => path.join(homedir(), name)),
  ]) {
    const id = safeStatId(dir);
    if (id) sensitive.add(id);
  }
  return { sensitive, home: safeStatId(homedir()) };
}

function checkRoot(
  candidate: string,
  { sensitive, home }: ReturnType<typeof sensitiveDirectoryIds>,
) {
  const root = comparisonPath(candidate);
  const temporaryRoots = [
    path.resolve(tmpdir()),
    fs.realpathSync(tmpdir()),
  ].map(comparisonPath);
  if (
    root === path.parse(root).root ||
    inside(root, comparisonPath(homedir())) ||
    root === comparisonPath("/private") ||
    root
      .split(path.sep)
      .some((part) => credentials.has(part.toLowerCase()) || part === ".git") ||
    system.some((dir) => inside(comparisonPath(dir), root)) ||
    (["/var", "/private/var"].some((dir) =>
      inside(comparisonPath(dir), root),
    ) &&
      !temporaryRoots.some((temp) => root !== temp && inside(temp, root)))
  )
    throw Error("Restricted repository path");

  for (let dir = candidate; ; dir = path.dirname(dir)) {
    const id = safeStatId(dir);
    if (id && (sensitive.has(id) || (dir === candidate && id === home)))
      throw Error("Restricted repository path");
    if (dir === path.dirname(dir)) break;
  }
}

export async function scanLocalCodebase(
  input: CodeConnectScanOptions & {
    repoPath?: string;
    files?: ScannedSourceFile[];
  },
) {
  const files: ScannedSourceFile[] = [];
  let total = 0;
  function reserve(bytes: number) {
    if (
      files.length >= maxFiles ||
      bytes > maxBytesPerFile ||
      total + bytes > maxTotalBytes
    )
      throw Error("Code Connect scan exceeds file or byte limit");
    total += bytes;
  }
  if (input.files !== undefined) {
    if (!Array.isArray(input.files) || input.files.length > maxFiles)
      throw Error("Invalid file count");
    for (const file of input.files) {
      if (
        !file ||
        typeof file.path !== "string" ||
        !file.path ||
        typeof file.content !== "string" ||
        /^(?:[\\/]|[A-Za-z]:)|[\x00-\x1f]/.test(file.path) ||
        file.path.split(/[\\/]/).includes("..")
      )
        throw Error("Invalid relative source path or content");
      reserve(Buffer.byteLength(file.content));
      files.push({
        path: file.path.replaceAll("\\", "/"),
        content: file.content,
      });
    }
  } else {
    const requested = input.repoPath;
    if (
      !requested ||
      !path.isAbsolute(requested) ||
      requested.split(path.sep).includes("..")
    )
      throw Error("Expected absolute repository path without traversal");
    const protectedIds = sensitiveDirectoryIds();
    checkRoot(path.resolve(requested), protectedIds);
    const root = fs.realpathSync(requested);
    checkRoot(root, protectedIds);
    if (!fs.statSync(root).isDirectory())
      throw Error("Expected repository directory");
    let visitedEntries = 0;
    async function walk(dir: string, depth: number) {
      for await (const { name } of await fs.promises.opendir(dir)) {
        if (++visitedEntries > 15_000)
          throw Error("仓库目录规模过大，请缩小扫描子目录范围");
        const lowerName = name.toLowerCase();
        if (
          skipped.has(name) ||
          skipped.has(lowerName) ||
          credentials.has(lowerName)
        )
          continue;
        const entry = path.join(dir, name);
        const stat = fs.lstatSync(entry);
        const real = fs.realpathSync(entry);
        if (!inside(root, real)) throw Error("Entry escapes repository root");
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          if (depth < 8) {
            const id = identity(fs.statSync(real, { bigint: true }));
            if (protectedIds.sensitive.has(id) || id === protectedIds.home)
              throw Error("Restricted repository path");
            await walk(real, depth + 1);
          }
        } else if (
          stat.isFile() &&
          /(?:\.(?:tsx?|jsx|css)$|^tailwind\.config\.|tokens.*\.json$)/i.test(
            name,
          )
        ) {
          reserve(stat.size);
          const fd = fs.openSync(
            real,
            fs.constants.O_RDONLY |
              fs.constants.O_NOFOLLOW |
              fs.constants.O_NONBLOCK,
          );
          try {
            const current = fs.fstatSync(fd);
            if (
              !current.isFile() ||
              current.ino !== stat.ino ||
              current.dev !== stat.dev ||
              current.size !== stat.size ||
              fs.realpathSync(entry) !== real
            )
              throw Error("Repository changed during scan");
            const buffer = Buffer.alloc(stat.size);
            let offset = 0;
            while (offset < buffer.length) {
              const count = fs.readSync(
                fd,
                buffer,
                offset,
                buffer.length - offset,
                offset,
              );
              if (!count) throw Error("Source truncated during scan");
              offset += count;
            }
            files.push({
              path: path.relative(root, real).split(path.sep).join("/"),
              content: buffer.toString("utf8"),
            });
          } finally {
            fs.closeSync(fd);
          }
        }
      }
    }
    await walk(root, 0);
  }
  return scanReactCodebaseToLibrary(files, input);
}
