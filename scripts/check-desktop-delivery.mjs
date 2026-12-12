// Run the same generation, cancellation, downloads and undo on the packaged macOS app.
import { _electron } from "playwright";
import { readFile, mkdtemp, rm, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { constants, runInThisContext } from "node:vm";
import { fileURLToPath } from "node:url";
const executablePath = process.argv[2];
if (!executablePath || !path.isAbsolute(executablePath))
  throw Error("Pass an absolute path to the Forma executable");
const root = fileURLToPath(new URL("../", import.meta.url));
const work = await mkdtemp(path.join(tmpdir(), "forma-desktop-delivery-"));
const output = path.join(root, "output/playwright/desktop-delivery");
await mkdir(output, { recursive: true });
const env = Object.fromEntries(
  ["HOME", "PATH", "TMPDIR", "LANG", "LC_ALL", "USER", "LOGNAME"]
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
);
const completed = [];
let info;
for (const theme of process.argv.includes("--stream")
  ? ["light", "dark"]
  : ["light", "dark", "three"]) {
  const app = await _electron.launch({
    executablePath,
    args: ["--forma-offscreen-qa", "--user-data-dir=" + path.join(work, theme)],
    cwd: work,
    env: {
      ...env,
      AGENT_PORT: "0",
      FORMA_LIBRARY_DIRECTORY: path.join(work, "libraries"),
    },
  });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    await page.locator(".workspace-home").waitFor();
    info = await page.evaluate(() => ({
      version: window.formaDesktop?.version,
      protocol: location.protocol,
    }));
    if (!info.version || info.protocol !== "forma:")
      throw Error("Expected packaged Forma");
    const filename = path.join(
      root,
      process.argv.includes("--stream")
        ? "scripts/check-agent-live-stream.browser.js"
        : "scripts/check-agent-incomplete.browser.js",
    );
    const run = runInThisContext(await readFile(filename, "utf8"), {
      filename,
      importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
    });
    process.env.FORMA_TEST_CANCEL_DRAFT = "1";
    process.chdir(output);
    const captureDownload = async (button, target) => {
      // Electron owns downloads for its custom protocol. Select a path for this
      // acceptance run through the real DownloadItem, avoiding the system dialog.
      await app.evaluate(({ BrowserWindow }, file) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.session.once("will-download", (_event, item) => {
          item.setSavePath(file);
          item.on("done", (_event, state) => {
            globalThis.formaQaDownloadState = state;
          });
        });
        globalThis.formaQaDownloadState = "waiting";
      }, target);
      await button.click();
      const deadline = Date.now() + 20000;
      let state;
      do {
        state = await app.evaluate(() => globalThis.formaQaDownloadState);
        if (state !== "waiting") break;
        await new Promise((resolve) => setTimeout(resolve, 80));
      } while (Date.now() < deadline);
      if (state !== "completed" || !(await stat(target)).size)
        throw Error("Desktop file download did not complete: " + state);
    };
    const result = await run(page, {
      delivery: true,
      scenarios: [theme],
      captureDownload,
    });
    completed.push(...result);
  } finally {
    // Close the isolated QA document without a native unsaved-changes prompt.
    await app
      .evaluate(({ BrowserWindow }) => {
        for (const w of BrowserWindow.getAllWindows()) w.destroy();
      })
      .catch(() => {});
    await app.close().catch(() => {});
  }
}
await rm(work, { recursive: true, force: true });
console.log(JSON.stringify({ ...info, result: completed }, null, 2));
