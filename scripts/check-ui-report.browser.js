// Opt in to verify the archived 2026-12-14 report directly over file://.
async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const { pathToFileURL } = await import("node:url");
  const { realpath } = await import("node:fs/promises");
  const path = await realpath(
    (process.env.FORMA_REPO_ROOT || ".") +
      "/docs/evidence/2026-12-14/ui-audit/index.html",
  );
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path).href);
  const stats = await page.evaluate(() => [
    window.catalog.length,
    window.catalog.flatMap((g) => g.modules).length,
    window.catalog.flatMap((g) => g.modules).flatMap((m) => m.req).length,
    window.review.issues.length,
    window.review.walk.length,
  ]);
  assert.equal(stats[0], 8);
  assert.ok(
    stats[1] >= 123 && stats[2] >= 604 && stats[3] >= 13 && stats[4] >= 35,
  );
  const expected = await page.evaluate(() => ({
    unmet: catalog
      .flatMap((g) => g.modules)
      .flatMap((m) => m.req)
      .filter((row) => row[2] === "未满足").length,
    groupSize: catalog.find((g) => g.id === "05").modules.length,
    blockers: review.issues.filter((row) => row[1] === "P0").length,
  }));
  const fit = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      page.url() + " overflow",
    );
  const { mkdir } = await import("node:fs/promises");
  const dir = "output/playwright/ui-report";
  await mkdir(dir, { recursive: true });
  const shot = async (name) =>
    page.screenshot({ path: dir + "/" + name + ".png" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await fit();
  await shot("home");
  for (const [scope, count] of [
    ["all-rechecks", 238],
    ["历史", 9],
    ["待验", 229],
    ["", 604],
  ]) {
    await page.locator("#scope").selectOption(scope);
    assert.equal(await page.locator("#modules .requirement").count(), count);
    if (scope === "历史") {
      await page.locator('#states [data-choice="未满足"]').click();
      assert.equal(await page.locator("#modules .requirement").count(), 1);
      await page.locator('[id="req-08.23-R04"]').waitFor();
    }
    if (scope === "all-rechecks") {
      await page.locator('#states [data-choice="未满足"]').click();
      assert.equal(await page.locator("#modules .requirement").count(), 25);
      await shot("recheck");
    }
  }
  const totals = await page.evaluate(() => {
    const all = window.catalog.flatMap((g) => g.modules.flatMap((m) => m.req));
    const cohort = all.filter((row) => row[5]);
    return [
      cohort.length,
      cohort.filter((r) => r[5].previous === "历史").length,
      cohort.filter((r) => r[5].previous === "待验").length,
      cohort.every((r) => r[5].observation && r[4].startsWith("recheck/")),
    ];
  });
  assert.deepEqual(totals, [238, 9, 229, true]);
  await page.locator("#query").fill("kill EPERM");
  const tea = page.locator('[id="req-08.23-R04"]');
  await tea.locator(".observation").filter({ hasText: "第二次" }).waitFor();
  await tea.locator('a[href="#UI-36"]').click();
  await page.locator("#issue-UI-36.highlight").waitFor();
  await page.locator('#issue-UI-36 a[href="#08.23-R04"]').click();
  await page.locator('[id="req-08.23-R04"].highlight').waitFor();
  await page.locator('#states [data-choice="待验"]').click();
  assert.equal(await page.locator("#modules .requirement").count(), 10);
  await page.locator("#reset").click();
  await page.locator("#query").fill("文件名");
  await page.locator('[id="req-01.01-R01"]').waitFor();
  await page.locator("#query").fill("UI-11");
  for (const rid of ["05.03-R07", "05.03-R08"]) {
    await page.locator('[id="req-' + rid + '"] a[href="#UI-11"]').waitFor();
  }
  await page.locator("#query").fill("01.10-R11");
  await page.locator('[id="req-01.10-R11"]').waitFor();
  assert.equal(await page.locator("#modules .requirement").count(), 1);
  await page.locator('[id="req-01.10-R11"] a[href="#UI-03"]').click();
  await page.locator("#issue-UI-03.highlight").waitFor();
  await fit();
  await shot("issue");
  await page.locator('#issue-UI-03 a[href="#walk-26"]').click();
  await page.locator("#shot-26.highlight").waitFor();
  const images = await page.evaluate(
    async () =>
      await Promise.all(
        review.walk.map(
          ([id, src]) =>
            new Promise((res) => {
              const im = new Image();
              im.onload = () => res(im.naturalWidth);
              im.onerror = () => res(0);
              im.src = src;
            }),
        ),
      ),
  );
  assert.ok(images.every((s) => s > 0));
  await fit();
  await shot("walk");
  await page.locator('nav a[href="#issues"]').click();
  await page.locator('#priority button[data-choice="P0"]').click();
  assert.equal(
    await page.locator("#issue-list article").count(),
    expected.blockers,
  );
  await page.locator('#issue-UI-03 a[href="#01.10-R11"]').click();
  await page.locator('[id="req-01.10-R11"].highlight').waitFor();
  await page.locator('#states [data-choice="未满足"]').click();
  assert.equal(
    await page.locator("#modules .requirement").count(),
    expected.unmet,
  );
  await page.locator("#reset").click();
  await page.locator('#groups [data-choice="05"]').click();
  assert.equal(
    await page.locator("#modules details").count(),
    expected.groupSize,
  );
  await page.locator("#reset").click();
  for (const width of [721, 390]) {
    await page.setViewportSize({ width, height: width === 721 ? 480 : 844 });
    for (const name of ["issues", "walk", "catalog"]) {
      await page.locator('nav a[href="#' + name + '"]').click();
      await page.locator("#pane-" + name).waitFor();
      await fit();
      if (width === 390) await shot("mobile-" + name);
    }
  }
  assert.deepEqual(errors, []);
  return {
    stats,
    totals,
    images: images.length,
    errors,
    viewportWidths: [1280, 721, 390],
    protocol: "file:",
  };
};
