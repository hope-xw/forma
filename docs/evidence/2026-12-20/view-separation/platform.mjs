// Exercise Ctrl shortcuts in a macOS browser reporting another platform.
// Only navigator.platform changes. Select adjacent layers with Shift so the
// physical Mac does not translate Ctrl + click into a context-menu request.
// This check does not establish Windows or Linux hardware compatibility.
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { readFileSync } from "node:fs";
import { runInThisContext, constants } from "node:vm";
import assert from "node:assert/strict";
const filename = "scripts/check-editor-input.browser.js";
const run = runInThisContext(readFileSync(filename, "utf8"), {
  filename,
  importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
});
for (const engine of ["chromium", "webkit", "firefox"]) {
  const browser = await launchQaBrowser(engine);
  try {
    for (const platform of ["Win32", "Linux x86_64"]) {
      const page = await browser.newPage({
        viewport: { width: 1460, height: 960 },
      });
      await page.addInitScript(
        (platform) =>
          Object.defineProperty(navigator, "platform", {
            value: platform,
            configurable: true,
          }),
        platform,
      );
      await page.goto(
        new URL("?editor=1", process.env.FORMA_URL || "http://127.0.0.1:4173/")
          .href,
      );
      await page.locator(".editor-canvas").waitFor();
      const result = await run(page, { selectionModifier: "Shift" });
      assert.equal(result.apple, false);
      console.log(
        JSON.stringify({
          engine,
          version: browser.version(),
          emulatedNavigatorPlatform: platform,
          result,
        }),
      );
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
