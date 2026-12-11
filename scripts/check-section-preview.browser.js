async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const { build } = await import("esbuild");
  // Mount the real overlay in isolation, without the server's first sanitizer.
  // Any outside request, including one triggered by a CSS value, is intercepted.
  const bundle = await build({
    absWorkingDir: process.env.FORMA_REPO_ROOT,
    entryPoints: ["scripts/browser-checks/agent/section-preview-fixture.tsx"],
    bundle: true,
    format: "iife",
    write: false,
    outfile: "preview.js",
    jsx: "automatic",
    define: {
      "process.env.NODE_ENV": '"production"',
      "import.meta.env.BASE_URL": '"/"',
    },
  });
  const base = "https://forma-preview.invalid/";
  const attempts = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url === base)
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/preview.css"><style>body{margin:0}#world{position:absolute;top:40px;left:0;transform-origin:0 0;transform:scale(.8)}</style><div id="world"></div><script src="/preview.js"></script>',
      });
    for (const file of bundle.outputFiles) {
      const name = file.path.endsWith(".js") ? "preview.js" : "preview.css";
      if (url === base + name)
        return route.fulfill({
          contentType: name.endsWith(".js") ? "text/javascript" : "text/css",
          body: Buffer.from(file.contents),
        });
    }
    attempts.push(url);
    return route.abort();
  });
  await page.goto(base);
  const exploit =
    '<input autofocus onfocus="parent.pwned=true" hidden><img src="/leak" onerror="parent.pwned=true"><script>parent.pwned=true</script><iframe src="/leak"></iframe><meta http-equiv="refresh" content="0;url=/leak"><style>@import "/leak";div{background:url(/leak)} b{background-image:image-set("/leak" 1x)}</style><b></b><svg width="0" height="0"><image href="/leak"/></svg>';
  const send = (id, board, html) =>
    page.evaluate(
      ([id, board, html]) => window.fixture.send(id, board, html),
      [id, board, html],
    );
  const frame = (id) =>
    page.locator('iframe[data-section-preview-id="' + id + '"]');
  const text = (id) => frame(id).contentFrame().locator("#forma-html-root");
  const block = (height, title) =>
    '<section style="height:' +
    height +
    'px;padding:20px;background:#225347;color:white"><h2>' +
    title +
    "</h2>" +
    exploit +
    "</section>";
  await send("first", "left", block(95, "茶室预约"));
  await send(
    "following",
    "left",
    '<section style="height:80px">加入等位</section>',
  );
  await send(
    "other",
    "right",
    '<section style="height:222px">双人茶席</section>',
  );
  await text("first").getByText("茶室预约").waitFor();
  await text("other").getByText("双人茶席").waitFor();
  await text("following").getByText("加入等位").waitFor();
  const geometry = async () =>
    Promise.all(
      ["first", "following", "other"].map(async (id) => {
        const { x, y, width, height } = await frame(id).boundingBox();
        return [x, y, width, height].map((v) => Math.round(v * 10) / 10);
      }),
    );
  const before = await geometry();
  assert.deepEqual(before, [
    [32, 117.6, 312, 76],
    [32, 193.6, 312, 64],
    [376, 117.6, 312, 177.6],
  ]);
  await send("first", "left", block(180, "新增可见内容"));
  await text("first").getByText("新增可见内容").waitFor();
  const after = await geometry();
  assert.deepEqual(after, [
    [32, 117.6, 312, 144],
    [32, 261.6, 312, 64],
    before[2],
  ]);
  const safety = await page.evaluate(() => {
    const frames = [
      ...document.querySelectorAll("iframe[data-section-preview-id]"),
    ];
    return {
      unchanged: window.fixture.unchanged(),
      ranScript: !!window.pwned,
      hit: frames.some((f) => {
        const { x, y } = f.getBoundingClientRect();
        return document.elementFromPoint(x + 4, y + 4) === f;
      }),
      blockedElements: frames.reduce(
        (count, f) =>
          count +
          f.contentDocument.querySelectorAll(
            "script,iframe,body meta,[src*=leak],[onerror],[autofocus]",
          ).length,
        0,
      ),
      isolated: frames.every(
        (f) =>
          f.getAttribute("sandbox") === "allow-same-origin" &&
          f.contentDocument.querySelector("#forma-html-root").inert &&
          getComputedStyle(f).pointerEvents === "none",
      ),
    };
  });
  assert.deepEqual(safety, {
    unchanged: true,
    ranScript: false,
    hit: false,
    blockedElements: 0,
    isolated: true,
  });
  const timings = await page.evaluate(async () => {
    const frame = document.querySelector(
        'iframe[data-section-preview-id="first"]',
      ),
      root = frame.contentDocument.getElementById("forma-html-root"),
      times = [];
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame);
      const start = performance.now();
      window.fixture.send(
        "first",
        "left",
        '<section style="height:180px">进度' + i + "</section>",
      );
      await Promise.resolve();
      frame.getBoundingClientRect();
      if (root.textContent !== "进度" + i)
        throw Error("预览没有同步更新，或重新加载了沙盒");
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return { updates: times.length, p50Ms: times[14], p95Ms: times[28] };
  });
  await send("first", "left", "");
  await send("first", "left", "迟到");
  await frame("first").waitFor({ state: "detached" });
  assert.equal(await frame("other").count(), 1);
  assert.equal(await frame("following").count(), 1);
  await page.evaluate(() => window.fixture.stop());
  await send("other", "right", "迟到");
  assert.equal(
    await page.locator("iframe[data-section-preview-id]").count(),
    0,
  );
  assert.equal(await page.evaluate(() => window.fixture.unchanged()), true);
  assert.deepEqual(attempts, []);
  assert.deepEqual(errors, []);
  return {
    scope:
      "Isolated real overlay, 2 boards, 2,004 source nodes. Timing is DOM update + layout, excluding paint and model latency.",
    before,
    after,
    safety,
    attemptedExternalRequests: attempts.length,
    remainingAfterAbort: 0,
    timings,
  };
};
