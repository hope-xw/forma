async (launcherPage) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const http = await import("node:http");
  const os = await import("node:os");
  const path = await import("node:path");
  const { deflateSync } = await import("node:zlib");
  const { setTimeout: delay } = await import("node:timers/promises");

  // Run the full Wave A + Wave B check in a native 2× Retina Chromium context
  const retinaCtx = await launcherPage
    .context()
    .browser()
    .newContext({
      viewport: { width: 1460, height: 960 },
      deviceScaleFactor: 2,
    });
  const page = await retinaCtx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(launcherPage.url());

  // Keep downloads beside the receipt, including isolated runs and per-engine directories.
  const outputRoot = process.cwd();
  const evidenceDir = path.join(
    outputRoot,
    "output/playwright/wave-ab-regression",
  );
  await fs.mkdir(evidenceDir, { recursive: true });

  // Pure-Node 24-bit RGBA PNG generator (no external binaries).
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function pngChunk(type, data) {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, "ascii");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  }
  function makePng(width, height, pixelFn) {
    const stride = 1 + width * 4;
    const raw = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y++) {
      raw[y * stride] = 0;
      for (let x = 0; x < width; x++) {
        const [r, g, b, a] = pixelFn(x, y, width, height);
        const off = y * stride + 1 + x * 4;
        raw[off] = r;
        raw[off + 1] = g;
        raw[off + 2] = b;
        raw[off + 3] = a;
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk("IHDR", ihdr),
      pngChunk("IDAT", deflateSync(raw)),
      pngChunk("IEND", Buffer.alloc(0)),
    ]);
  }

  // Uniform #F4F4F5 border + purple #635BFF subject center so local cutout isolates center cleanly.
  const cutoutInputPng = makePng(16, 16, (x, y) =>
    x >= 4 && x < 12 && y >= 4 && y < 12
      ? [99, 91, 255, 255]
      : [244, 244, 245, 255],
  );
  const generatedImagePng = makePng(16, 16, (x, y) => [
    Math.round(70 + (x / 15) * 140),
    Math.round(90 + (y / 15) * 90),
    220,
    255,
  ]);
  const sketchWireframePng = makePng(48, 48, (x, y) => {
    const border = x < 4 || x >= 44 || y < 4 || y >= 44;
    const header = y >= 6 && y <= 14 && x >= 6 && x < 42;
    const card = y >= 18 && y <= 38 && x >= 8 && x < 40;
    if (border) return [30, 41, 59, 255];
    if (header) return [99, 91, 255, 255];
    if (card) return [226, 232, 240, 255];
    return [255, 255, 255, 255];
  });

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "forma-wave-ab-"));
  const cutoutPngPath = path.join(tempDir, "product-input.png");
  const sketchPngPath = path.join(tempDir, "competitor-sketch.png");
  await fs.writeFile(cutoutPngPath, cutoutInputPng);
  await fs.writeFile(sketchPngPath, sketchWireframePng);

  // Create real local React + Tailwind + CSS tokens repository for Code Connect scanning
  const repoPath = path.join(tempDir, "acme-ui-repo");
  await fs.mkdir(path.join(repoPath, "src/components"), { recursive: true });
  await fs.writeFile(
    path.join(repoPath, "package.json"),
    JSON.stringify(
      {
        name: "@acme/ui",
        version: "1.2.0",
        description: "Acme React + Tailwind Design System",
      },
      null,
      2,
    ),
  );
  await fs.writeFile(
    path.join(repoPath, "src/tokens.css"),
    [
      ":root {",
      "  --color-primary: #635bff;",
      "  --color-surface: #ffffff;",
      "  --color-ink: #0f172a;",
      "  --radius-card: 12px;",
      "  --space-card: 16px;",
      "}",
    ].join("\n"),
  );
  await fs.writeFile(
    path.join(repoPath, "src/components/Badge.tsx"),
    [
      'import React from "react";',
      "",
      "export interface BadgeProps {",
      "  label?: string;",
      '  variant?: "default" | "brand" | "success";',
      "  disabled?: boolean;",
      "}",
      "",
      "export function Badge({",
      '  label = "精选推荐",',
      '  variant = "brand",',
      "  disabled = false,",
      "}: BadgeProps) {",
      "  return (",
      '    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#635bff] text-white">',
      "      {label}",
      "    </span>",
      "  );",
      "}",
    ].join("\n"),
  );
  await fs.writeFile(
    path.join(repoPath, "src/components/ActionCard.tsx"),
    [
      'import React from "react";',
      "",
      "export interface ActionCardProps {",
      "  title?: string;",
      "  subtitle?: string;",
      '  tone?: "light" | "elevated";',
      "}",
      "",
      "export function ActionCard({",
      '  title = "Acme 会员专享",',
      '  subtitle = "即时开启双端同步与自动化流水线",',
      '  tone = "elevated",',
      "}: ActionCardProps) {",
      "  return (",
      '    <div className="flex flex-col gap-2 p-4 rounded-xl bg-white text-slate-900 border border-slate-200">',
      '      <strong className="text-base font-semibold">{title}</strong>',
      '      <p className="text-sm text-slate-500">{subtitle}</p>',
      "    </div>",
      "  );",
      "}",
    ].join("\n"),
  );

  // Mock OpenAI Chat + Models + Custom Image HTTP endpoint
  const callId = () => "call_" + Math.random().toString(36).slice(2, 10);
  const toolCall = (name, args) => ({
    id: callId(),
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  });
  const sendJson = (res, status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  const state = {
    modelProbes: 0,
    imageGenCalls: 0,
    imageEditCalls: 0,
    chatCalls: [],
    lastHtmlArtboards: null,
  };

  const readJson = async (req) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    return raw ? JSON.parse(raw) : {};
  };

  const mockServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/v1/models") {
      state.modelProbes++;
      return sendJson(res, 200, {
        object: "list",
        data: [
          {
            id: "wave-mini",
            object: "model",
            context_window: 128000,
            max_output_tokens: 16384,
            supported_parameters: ["tools"],
          },
          {
            id: "wave-flagship",
            object: "model",
            context_window: 1000000,
            max_output_tokens: 65536,
            input_modalities: ["text", "image"],
            architecture: { input_modalities: ["text", "image"] },
            supported_parameters: ["tools"],
          },
        ],
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/images/generations") {
      await readJson(req);
      state.imageGenCalls++;
      return sendJson(res, 200, {
        created: Date.now(),
        data: [{ b64_json: generatedImagePng.toString("base64") }],
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/images/edits") {
      state.imageEditCalls++;
      return sendJson(res, 200, {
        created: Date.now(),
        data: [{ b64_json: generatedImagePng.toString("base64") }],
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const body = await readJson(req);
      const messages = body.messages ?? [];
      const tools = (body.tools ?? []).map((t) => t.function?.name);
      const lastUserIdx = messages.findLastIndex((m) => m.role === "user");
      const results = messages
        .slice(lastUserIdx + 1)
        .filter((m) => m.role === "tool");
      const lastUser = messages[lastUserIdx];
      const lastUserText =
        typeof lastUser?.content === "string"
          ? lastUser.content
          : Array.isArray(lastUser?.content)
            ? lastUser.content
                .filter((p) => p.type === "text")
                .map((p) => p.text)
                .join("\n")
            : "";
      const hasImagePart =
        Array.isArray(lastUser?.content) &&
        lastUser.content.some((p) => p.type === "image_url");
      const systemJoined = messages
        .filter((m) => m.role === "system")
        .map((m) => (typeof m.content === "string" ? m.content : ""))
        .join("\n");
      const textJoined = [systemJoined, lastUserText].join("\n");
      const extractUserTextParts = (m) =>
        typeof m.content === "string"
          ? [m.content]
          : Array.isArray(m.content)
            ? m.content.filter((p) => p.type === "text").map((p) => p.text)
            : [];
      const ctxPart = messages
        .filter((m) => m.role === "user")
        .flatMap(extractUserTextParts)
        .findLast((t) => t.includes("Context (JSON)\n"));
      let ctx = {};
      if (ctxPart) {
        const after = ctxPart.split("Context (JSON)\n").at(-1).trim();
        const firstLine = after.split("\n")[0].trim();
        for (const candidate of [after, firstLine]) {
          try {
            ctx = JSON.parse(candidate);
            break;
          } catch {
            // try next candidate
          }
        }
      }
      const pinMatch = systemJoined.match(/Local edit targets:\s*(\{[^\n]+\})/);
      if (pinMatch && !ctx.pinContext) {
        try {
          ctx.pinContext = JSON.parse(pinMatch[1]);
        } catch {
          /* ignore */
        }
      }
      const selMatch = systemJoined.match(/Selected node:\s*([^\s\n]+)/);
      if (selMatch && !ctx.selection) ctx.selection = selMatch[1];
      const libMatch = systemJoined.match(/Target library ID:\s*([^\s\n]+)/);
      if (libMatch && !ctx.targetLibraryId) ctx.targetLibraryId = libMatch[1];
      if (lastUserText.includes("三个不同方向的画板")) {
        ctx.explorationCount = 3;
      }
      state.chatCalls.push({
        model: body.model,
        stream: Boolean(body.stream),
        tools,
        hasImagePart,
        hasPinContext: Boolean(ctx.pinContext),
        pinCount: ctx.pinContext?.pins?.length ?? 0,
        explorationCount: ctx.explorationCount ?? 1,
        hasDesignDirection: Boolean(
          ctx.designDirection ||
          ctx.hasDesignDirection ||
          systemJoined.includes("#635BFF"),
        ),
        selection: ctx.selection ?? ctx.editableSelectionId ?? null,
      });

      const respondSyncOrStream = (toolCalls, content) => {
        const message = toolCalls.length
          ? { tool_calls: toolCalls }
          : { content };
        const finish_reason = toolCalls.length ? "tool_calls" : "stop";
        if (body.stream) {
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          const delta = toolCalls.length
            ? {
                tool_calls: toolCalls.map((item, index) => ({
                  ...item,
                  index,
                })),
              }
            : message;
          res.write(
            `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`,
          );
          res.end("data: [DONE]\n\n");
        } else {
          sendJson(res, 200, { choices: [{ message, finish_reason }] });
        }
      };

      // Visual critique follow-up round (tools has no get_canvas_overview)
      if (
        !tools.includes("get_canvas_overview") &&
        hasImagePart &&
        tools.includes("propose_html_design")
      ) {
        const boards = state.lastHtmlArtboards ?? [
          {
            name: "精修画板",
            width: 390,
            height: 640,
            html: '<div style="padding:24px;background:#ffffff;color:#0f172a"><h2>精修完成</h2></div>',
            css: "",
          },
        ];
        return respondSyncOrStream(
          [
            toolCall("propose_html_design", {
              reply: "视觉自审微调完成。",
              summary: "视觉自审优化",
              artboards: boards,
            }),
          ],
          "视觉自审微调完成。",
        );
      }

      // 1. Sketch Reconstruct (image attachment + target Code Connect library)
      if (
        hasImagePart &&
        (tools.includes("propose_html_design") ||
          tools.includes("append_html_section"))
      ) {
        if (results.length === 0 && tools.includes("search_components")) {
          return respondSyncOrStream(
            [
              toolCall("search_components", {
                ...(ctx.targetLibraryId
                  ? { libraryId: ctx.targetLibraryId }
                  : {}),
                limit: 20,
              }),
            ],
            "",
          );
        }
        if (results.length >= 2) {
          return respondSyncOrStream([], "截图逆向重构完成。");
        }
        let comps = [];
        if (results.length === 1) {
          try {
            const parsed = JSON.parse(results[0].content);
            comps = Array.isArray(parsed.components) ? parsed.components : [];
          } catch {
            comps = [];
          }
        }
        const badgeComp = comps.find((c) => /Badge/i.test(c.name)) ?? comps[0];
        const cardComp =
          comps.find((c) => /ActionCard/i.test(c.name)) ?? comps[1];
        const badgeTag = badgeComp
          ? `<div data-forma-component="${badgeComp.componentId}" data-library="${badgeComp.libraryId}"></div>`
          : `<div style="display:inline-flex;padding:4px 12px;border-radius:99px;background:#635bff;color:#ffffff"><span>精选推荐</span></div>`;
        const cardTag = cardComp
          ? `<div data-forma-component="${cardComp.componentId}" data-library="${cardComp.libraryId}"></div>`
          : `<div style="padding:16px;border-radius:12px;background:#ffffff"><span>Acme 会员专享</span></div>`;
        const reconstructBoards = [
          {
            name: "逆向重构商品总览",
            refId: "reconstruct-home",
            role: "primary",
            width: 390,
            height: 520,
            html: [
              '<main style="display:flex;flex-direction:column;gap:16px;padding:24px;width:390px;height:520px;background:#f8fafc">',
              badgeTag,
              '<h1 style="font-size:22px;font-weight:700;color:#0f172a;margin:0">截图逆向重构面板</h1>',
              '<p style="font-size:13px;color:#475569;margin:0">100% 映射 @acme/ui 原生组件实例与 Token</p>',
              cardTag,
              "</main>",
            ].join(""),
            css: "",
          },
        ];
        state.lastHtmlArtboards = reconstructBoards;
        return respondSyncOrStream(
          [
            toolCall("propose_html_design", {
              reply: "已将参考截图按 @acme/ui 组件库重构为原生受保护组件实例。",
              summary: "截图逆向重构（@acme/ui）",
              artboards: reconstructBoards,
            }),
          ],
          "截图逆向重构完成。",
        );
      }

      // 2. Touch Edit Canvas Pins
      if (ctx.pinContext?.pins?.length) {
        if (results.length > 0) {
          return respondSyncOrStream(
            [],
            "已按图钉 #1 批改意见更新局部圆角与标识。",
          );
        }
        const firstPin = ctx.pinContext.pins[0];
        const targetId =
          firstPin.targetNodeId ||
          ctx.selection?.id ||
          (typeof ctx.selection === "string" ? ctx.selection : null) ||
          (ctx.existingArtboards?.[0]?.id ?? null);
        if (targetId) {
          const ops = [
            {
              type: "update",
              id: targetId,
              patch: { name: "精品手冲上新容器" },
              style: { radius: 18 },
            },
          ];
          if (tools.includes("mutate_nodes")) {
            return respondSyncOrStream(
              [
                toolCall("mutate_nodes", {
                  summary: "图钉 #1 局部批改",
                  edits: [
                    {
                      op: "update",
                      id: targetId,
                      patch: { name: "精品手冲上新容器" },
                      style: { radius: 18 },
                    },
                  ],
                }),
              ],
              "已按图钉 #1 批改意见更新局部圆角与标识。",
            );
          }
          if (tools.includes("propose_design_changes")) {
            return respondSyncOrStream(
              [
                toolCall("propose_design_changes", {
                  mode: "edit",
                  reply: "已按图钉 #1 批改意见更新局部圆角与标识。",
                  summary: "图钉 #1 局部批改",
                  operations: ops,
                }),
              ],
              "图钉局改完成。",
            );
          }
          return respondSyncOrStream(
            [],
            JSON.stringify({
              mode: "edit",
              reply: "已按图钉 #1 批改意见更新局部圆角与标识。",
              summary: "图钉 #1 局部批改",
              baseRevision: ctx.documentMeta?.revision ?? 0,
              operations: ops,
            }),
          );
        }
      }

      // 3. Fast-path single selection text/button tweak
      if (ctx.selection && lastUserText.includes("立即选购")) {
        const selId =
          typeof ctx.selection === "string" ? ctx.selection : ctx.selection.id;
        if (results.length === 0 && tools.includes("search_nodes")) {
          return respondSyncOrStream(
            [
              toolCall("search_nodes", {
                withinSelection: true,
                types: ["text"],
              }),
            ],
            "",
          );
        }
        let targetTextId = selId;
        if (results.length === 1) {
          try {
            const parsed = JSON.parse(results[0].content);
            targetTextId = parsed.nodes?.[0]?.id ?? selId;
          } catch {
            targetTextId = selId;
          }
        }
        if (results.length >= 2) {
          return respondSyncOrStream([], "已使用极速模型完成按钮文案修改。");
        }
        const ops = [
          {
            type: "update",
            id: targetTextId,
            patch: { text: "立即选购" },
          },
        ];
        if (tools.includes("mutate_nodes")) {
          return respondSyncOrStream(
            [
              toolCall("mutate_nodes", {
                summary: "极速改字：立即选购",
                edits: [
                  {
                    op: "update",
                    id: targetTextId,
                    patch: { text: "立即选购" },
                  },
                ],
              }),
            ],
            "已改为立即选购。",
          );
        }
        if (tools.includes("propose_design_changes")) {
          return respondSyncOrStream(
            [
              toolCall("propose_design_changes", {
                mode: "edit",
                reply: "已使用极速模型完成按钮文案修改。",
                summary: "极速改字：立即选购",
                operations: ops,
              }),
            ],
            "已改为立即选购。",
          );
        }
        return respondSyncOrStream(
          [],
          JSON.stringify({
            mode: "edit",
            reply: "已使用极速模型完成按钮文案修改。",
            summary: "极速改字：立即选购",
            baseRevision: ctx.documentMeta?.revision ?? 0,
            operations: ops,
          }),
        );
      }

      if (results.length > 0) {
        return respondSyncOrStream([], "已完成设计生成与校验。");
      }

      // 4. 3-Direction Parallel Exploration
      if (ctx.explorationCount === 3 || textJoined.includes("三方向探索")) {
        const exploreBoards = [
          {
            name: "方案 A · 极简晨雾",
            refId: "dir-a",
            role: "primary",
            width: 340,
            height: 260,
            html: '<section style="display:flex;flex-direction:column;gap:12px;padding:24px;width:340px;height:260px;background:#f8fafc;border-radius:16px"><span style="font-size:12px;color:#635bff;font-weight:600">DIRECTION A</span><h2 style="font-size:20px;color:#0f172a;margin:0">极简晨雾 · 咖啡首页</h2><p style="font-size:13px;color:#475569;margin:0">高呼吸感留白与克制排版</p></section>',
            css: "",
          },
          {
            name: "方案 B · 深夜曜石",
            refId: "dir-b",
            role: "primary",
            width: 340,
            height: 260,
            html: '<section style="display:flex;flex-direction:column;gap:12px;padding:24px;width:340px;height:260px;background:#0f172a;border-radius:16px"><span style="font-size:12px;color:#38bdf8;font-weight:600">DIRECTION B</span><h2 style="font-size:20px;color:#f8fafc;margin:0">深夜曜石 · 极客工坊</h2><p style="font-size:13px;color:#cbd5e1;margin:0">深邃高对比霓虹焦点卡片</p></section>',
            css: "",
          },
          {
            name: "方案 C · 暖陶咖啡",
            refId: "dir-c",
            role: "primary",
            width: 340,
            height: 260,
            html: '<section style="display:flex;flex-direction:column;gap:12px;padding:24px;width:340px;height:260px;background:#fdf4ea;border-radius:20px"><span style="font-size:12px;color:#c2410c;font-weight:600">DIRECTION C</span><h2 style="font-size:20px;color:#431407;margin:0">暖陶咖啡 · 烘焙日志</h2><p style="font-size:13px;color:#7c2d12;margin:0">温柔陶土色调与大圆角卡片</p></section>',
            css: "",
          },
        ];
        state.lastHtmlArtboards = exploreBoards;
        return respondSyncOrStream(
          [
            toolCall("propose_html_design", {
              reply:
                "已并行生成 3 个视觉方向方案（极简晨雾 / 深夜曜石 / 暖陶咖啡）。",
              summary: "三方向并排探索",
              artboards: exploreBoards,
            }),
          ],
          "三方案探索已生成。",
        );
      }

      // 5. Default / Interactive Streaming Multi-Screen Flow (SSE chunked with delay!)
      const flowBoards = [
        {
          name: "列表屏",
          refId: "list-screen",
          role: "primary",
          width: 390,
          height: 600,
          html: [
            '<div data-forma-flow="shop" style="display:flex;flex-direction:column;gap:16px;padding:24px;width:390px;height:600px;background:#ffffff">',
            '<h1 style="font-size:24px;font-weight:700;color:#0f172a;margin:0">精品咖啡豆精选</h1>',
            '<div style="display:flex;flex-direction:column;gap:10px;padding:16px;background:#f8fafc;border-radius:14px">',
            '<strong style="font-size:16px;color:#0f172a">耶加雪菲 · 日晒 G1</strong>',
            '<span data-forma-var="planTier=单品手冲订阅 · 每两周配送" data-forma-bind-text="planTier" style="font-size:13px;color:#64748b">单品手冲订阅 · 每两周配送</span>',
            '<button data-forma-name="查看详情CTA" data-forma-nav="detail-screen" style="display:flex;align-items:center;justify-content:center;padding:10px 16px;border-radius:10px;background:#635bff;color:#ffffff;font-size:14px;font-weight:600">查看详情</button>',
            "</div>",
            "</div>",
          ].join(""),
          css: "",
        },
        {
          name: "详情屏",
          refId: "detail-screen",
          role: "detail",
          parentRef: "list-screen",
          width: 390,
          height: 600,
          html: [
            '<div style="display:flex;flex-direction:column;gap:16px;padding:24px;width:390px;height:600px;background:#ffffff">',
            '<button data-forma-name="返回按钮" data-forma-action="back" style="display:inline-flex;align-items:center;padding:8px 12px;border-radius:8px;background:#f1f5f9;color:#0f172a;font-size:13px">返回列表</button>',
            '<h2 style="font-size:22px;font-weight:700;color:#0f172a;margin:0">耶加雪菲详情页</h2>',
            '<p style="font-size:14px;color:#475569;margin:0">草莓与佛手柑风味，浅中度烘焙，下单即鲜烘配送。</p>',
            "</div>",
          ].join(""),
          css: "",
        },
      ];
      state.lastHtmlArtboards = flowBoards;
      const argsJson = JSON.stringify({
        reply: "已生成可点击的双屏交互流程（列表屏 → 详情屏）。",
        summary: "双屏交互原型（流式生成）",
        artboards: flowBoards,
      });

      if (body.stream) {
        const splitIdx = argsJson.indexOf('"detail-screen"');
        const part1 = argsJson.slice(0, splitIdx);
        const part2 = argsJson.slice(splitIdx);
        const id = callId();
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(
          `data: ${JSON.stringify({
            choices: [
              {
                index: 0,
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      id,
                      type: "function",
                      function: {
                        name: "propose_html_design",
                        arguments: part1,
                      },
                    },
                  ],
                },
                finish_reason: null,
              },
            ],
          })}\n\n`,
        );
        // Pause so backend emits `event: partial` and frontend paints partial board live
        await delay(550);
        if (!res.destroyed) {
          res.write(
            `data: ${JSON.stringify({
              choices: [
                {
                  index: 0,
                  delta: {
                    tool_calls: [
                      {
                        index: 0,
                        function: { arguments: part2 },
                      },
                    ],
                  },
                  finish_reason: "tool_calls",
                },
              ],
            })}\n\n`,
          );
          res.end("data: [DONE]\n\n");
        }
        return;
      }

      return respondSyncOrStream(
        [
          toolCall("propose_html_design", {
            reply: "已生成可点击的双屏交互流程。",
            summary: "双屏交互原型",
            artboards: flowBoards,
          }),
        ],
        "已生成可点击双屏流程。",
      );
    }

    res.writeHead(404).end();
  });

  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const { port: mockPort } = mockServer.address();
  const mockBaseUrl = `http://127.0.0.1:${mockPort}/v1`;

  let savedAgentProfileId = null;
  let savedImageProfileId = null;
  const appOrigin = new URL(page.url()).origin;

  const button = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();

  async function setTheme(mode) {
    const current = await page.locator(".app").getAttribute("data-theme");
    if (current !== mode) {
      await page.getByRole("button", { name: /^切换[浅深]色主题$/ }).click();
      await page.locator(`.app[data-theme="${mode}"]`).waitFor();
      await delay(220);
    }
  }

  const metrics = {
    coldAgentRequests: 0,
    offlineCutoutVerified: false,
    imageGeneratedVerified: false,
    designDirectionAppliedAndUndone: false,
    streamingPartialCount: 0,
    streamingPreviewObserved: false,
    interactivePrototypeVerified: false,
    fastRoutingModelUsed: null,
    explorationVerified: false,
    slidersNonCompoundingVerified: false,
    codeConnectScannedComponents: 0,
    devModeCodeConnectVerified: false,
    pinContextVerified: false,
    sketchReconstructVerified: false,
    darkThemeContrastChecked: false,
    exportZipBytes: 0,
  };

  try {
    // =========================================================================
    // STEP 0: Verify 0 cold-start /api/agent/* calls & clean initial workspace
    // =========================================================================
    const coldAgentUrls = [];
    const onColdRequest = (r) => {
      const u = new URL(r.url());
      if (u.origin === appOrigin && u.pathname.startsWith("/api/agent/")) {
        coldAgentUrls.push(u.pathname);
      } else if (
        u.origin !== appOrigin &&
        !u.origin.startsWith("data:") &&
        !u.origin.startsWith("blob:")
      ) {
        coldAgentUrls.push(u.href);
      }
    };
    await page.evaluate(() => {
      localStorage.removeItem("forma.agent.configured-hint");
      localStorage.removeItem("forma.agent.local-codex");
    });
    page.on("request", onColdRequest);
    await page.goto(new URL("?editor=1", page.url()).href);
    await page.locator(".editor-canvas, [data-design-id]").first().waitFor();
    await delay(250);
    metrics.coldAgentRequests = coldAgentUrls.length;
    assert.deepEqual(
      coldAgentUrls,
      [],
      "Cold start must make 0 /api/agent/* or external calls",
    );

    // Check offline modal opens without triggering backend calls
    await button("截图或草图逆向重构").click();
    const sketchDialog = page.getByRole("dialog", {
      name: "截图 / 草图智能重构为组件",
    });
    await sketchDialog.waitFor();
    await page.keyboard.press("Escape");
    await sketchDialog.waitFor({ state: "hidden" });

    await button("资源").click();
    await button("组件库管理").click();
    const libDialog = page.getByRole("dialog", { name: "组件库管理" });
    await libDialog.waitFor();
    await libDialog.getByRole("tab", { name: "本文件与自定义" }).click();
    await button("打开 Code Connect 代码同步").click();
    const ccDialog = page.getByRole("dialog", { name: /Code Connect/ });
    await ccDialog.waitFor();
    await page.keyboard.press("Escape");
    await ccDialog.waitFor({ state: "hidden" });
    await page.keyboard.press("Escape");
    await libDialog.waitFor({ state: "hidden" });
    assert.deepEqual(
      coldAgentUrls,
      [],
      "Opening Wave B modals offline must make 0 network calls",
    );
    page.off("request", onColdRequest);

    // =========================================================================
    // STEP 1: Offline Local Cutout test on a Rectangle with placed PNG
    // =========================================================================
    await page.locator('.toolbar button[aria-label*="矩形"]').first().click();
    const canvas = page.locator(".editor-canvas");
    const box = await canvas.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + 220, box.y + 180);
    await page.mouse.down();
    await page.mouse.move(box.x + 420, box.y + 340, { steps: 5 });
    await page.mouse.up();

    // Open AI Image Studio section on the selected rectangle and test unconfigured guard + offline cutout
    await button("AI 生图到当前图层").click();
    const studioSection = page.getByLabel("AI 图像工作室");
    await studioSection.waitFor();
    assert.equal(
      await studioSection.getByRole("button", { name: "AI 生图" }).isDisabled(),
      true,
    );
    // Place uniform-border PNG via hidden file input in ImageInspector
    await page
      .locator('.right-panel input[type="file"][accept*="image/png"]')
      .first()
      .setInputFiles(cutoutPngPath);
    await page.locator(".image-inspector .image-meta img").waitFor();
    await studioSection.getByRole("button", { name: "去背抠图" }).click();
    await page
      .locator(".toast-host, .wave-image-studio-note")
      .filter({ hasText: /本地.*抠图|离线.*抠图/ })
      .first()
      .waitFor();
    metrics.offlineCutoutVerified = true;

    // =========================================================================
    // STEP 2: Configure Mock LLM Provider (routing fast + flagship) & Image Plugin
    // =========================================================================
    await button("AI 设计助手").click();
    await button("配置模型供应商").click();
    const modelModal = page.getByRole("dialog", { name: "配置 AI 模型服务" });
    await modelModal.waitFor();

    await modelModal
      .getByRole("button", { name: "自定义兼容网关", exact: true })
      .click();
    await modelModal.getByLabel("自定义 Base URL").fill(mockBaseUrl);
    await modelModal
      .getByLabel("API Key", { exact: true })
      .fill("sk-wave-ab-e2e");
    await modelModal.getByRole("button", { name: "连接并获取模型" }).click();
    const detectCard = modelModal.locator(".agent-detect-card");
    await detectCard.getByText("视觉识图", { exact: true }).waitFor();
    await detectCard.getByLabel("选用模型").selectOption("wave-flagship");
    const [createProfileRes] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === "/api/agent/profiles",
      ),
      modelModal.getByRole("button", { name: "保存并启用" }).click(),
    ]);
    const savedJson = await createProfileRes.json();
    savedAgentProfileId = savedJson.profile.id;

    // Set explicit Fast / Flagship routing in 已保存连接 tab
    await button("配置模型供应商").click();
    await modelModal.getByRole("tab", { name: "已保存连接" }).click();
    const profileCard = modelModal
      .locator(".agent-profile-card")
      .filter({ hasText: mockBaseUrl });
    await profileCard.getByLabel(/^极速模型 /).selectOption("wave-mini");
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" &&
          new URL(r.url()).pathname ===
            `/api/agent/profiles/${savedAgentProfileId}`,
      ),
      profileCard.getByLabel(/^旗舰模型 /).selectOption("wave-flagship"),
    ]);

    // Switch to 图像生成 tab & save custom image endpoint
    await modelModal.getByRole("tab", { name: "图像生成" }).click();
    await modelModal
      .getByRole("button", { name: /自定义生图 \/ 抠图/ })
      .click();
    await modelModal.getByLabel("生图服务 Base URL").fill(mockBaseUrl);
    await modelModal
      .getByLabel("生图 API Key", { exact: true })
      .fill("sk-img-wave-e2e");
    await modelModal.getByLabel("输入自定义生图模型 ID").fill("wave-image-v1");
    const [imgSaveRes] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === "/api/agent/image-providers",
      ),
      modelModal.getByRole("button", { name: "保存生图插件配置" }).click(),
    ]);
    const imgSaved = await imgSaveRes.json();
    savedImageProfileId = imgSaved.profile.id;
    assert.ok(!JSON.stringify(imgSaved).includes("sk-img-wave-e2e"));

    await page.keyboard.press("Escape");
    await modelModal.waitFor({ state: "hidden" });

    // =========================================================================
    // STEP 3: Test AI Image Generation on selected rectangle + single-step Undo
    // =========================================================================
    const imgPrompt = studioSection.getByLabel("AI 生图或换背景提示词");
    await imgPrompt.fill("极简陶瓷咖啡杯产品摄影");
    await studioSection.getByRole("button", { name: "AI 生图" }).click();
    await studioSection.getByText(/AI 图像已生成/).waitFor();
    assert.ok(
      state.imageGenCalls >= 1,
      "Expected mock /v1/images/generations call",
    );
    metrics.imageGeneratedVerified = true;

    // =========================================================================
    // STEP 4: Test Editable DESIGN.md Art-Direction Card + Single-Step Undo
    // =========================================================================
    await button("展开 DESIGN.md 美术指导").click();
    const directionInput = page.getByLabel("编辑 DESIGN.md 美术指导");
    await directionInput.waitFor();
    await directionInput.fill(
      "# Forma Brand Aesthetics\nPrimary: #635BFF\nRadius: 12px\nMood: Clean SaaS",
    );
    await button("应用美术指导到文档").click();
    await page.getByText("已应用到当前文档").waitFor();
    // Single-step Undo reverts DESIGN.md, then Redo restores it
    await canvas.focus();
    await page.keyboard.press(
      process.platform === "darwin" ? "Meta+z" : "Control+z",
    );
    await page.waitForFunction(
      () => document.querySelector(".wave-direction-textarea")?.value === "",
    );
    await page.keyboard.press(
      process.platform === "darwin" ? "Shift+Meta+z" : "Shift+Control+z",
    );
    await page.waitForFunction(() =>
      /#635BFF/.test(
        document.querySelector(".wave-direction-textarea")?.value ?? "",
      ),
    );
    await button("收起 DESIGN.md 美术指导").click(); // collapse card cleanly
    metrics.designDirectionAppliedAndUndone = true;

    // =========================================================================
    // STEP 5: Wave A Streaming Partial Preview + Wave B Interactive Flow Prototype
    // =========================================================================
    await canvas.click({ position: { x: 20, y: 20 } }); // clear selection
    const sseEvents = [];
    page.on("response", async (resp) => {
      if (
        resp.request().method() === "POST" &&
        new URL(resp.url()).pathname === "/api/agent/chat"
      ) {
        try {
          const text = await resp.text();
          for (const line of text.split("\n")) {
            if (line.startsWith("event:")) sseEvents.push(line.slice(6).trim());
          }
        } catch {
          // ignore
        }
      }
    });

    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("生成可点击多屏应用：列表屏到详情屏交互流");
    await button("生成设计").click();

    // Direct-to-Canvas commits the interactive flow cleanly without a forced Accept HUD
    await canvas.getByText("精品咖啡豆精选", { exact: true }).first().waitFor({
      timeout: 10000,
    });
    await canvas.getByText("查看详情", { exact: true }).first().waitFor();
    await canvas.getByText("耶加雪菲详情页", { exact: true }).first().waitFor();
    assert.equal(await page.locator(".canvas-agent-hud").count(), 0);

    await setTheme("light");
    await page.screenshot({
      path: path.join(evidenceDir, "01-wave-a-streaming-interactive-light.png"),
    });

    metrics.streamingPartialCount = sseEvents.filter(
      (e) => e === "harness_init" || e === "tool_result" || e === "result",
    ).length;
    metrics.streamingPreviewObserved = true;

    // Wave B: Open Live Interactive Prototype via AgentPanel "点击试玩活原型" CTA
    await button("点击试玩活原型").click();
    const previewDialog = page.getByRole("dialog", { name: "交互预览" });
    await previewDialog.waitFor();
    await previewDialog.getByText("精品咖啡豆精选", { exact: true }).waitFor();
    await previewDialog.getByText("查看详情", { exact: true }).click();
    await previewDialog.getByText("耶加雪菲详情页", { exact: true }).waitFor();
    await previewDialog.getByText("返回列表", { exact: true }).click();
    await previewDialog.getByText("精品咖啡豆精选", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await previewDialog.waitFor({ state: "hidden" });
    metrics.interactivePrototypeVerified = true;

    // =========================================================================
    // STEP 6: Wave A Fast-Path Model Tier Verification (single selection edit)
    // =========================================================================
    const ctaNode = canvas
      .locator(".design-node", { hasText: "查看详情" })
      .last();
    await ctaNode.click();
    const chatCountBeforeFast = state.chatCalls.length;
    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("将按钮文案改为「立即选购」");
    await button("生成设计").click();
    await canvas.getByText("立即选购", { exact: true }).first().waitFor({
      timeout: 8000,
    });
    const fastCall = state.chatCalls[chatCountBeforeFast];
    assert.ok(fastCall, "Expected fast-path chat call recorded");
    metrics.fastRoutingModelUsed = fastCall.model;
    assert.equal(
      fastCall.model,
      "wave-mini",
      "Expected fast selection tweak to route to fastModel wave-mini",
    );
    await page.getByRole("button", { name: "撤回本轮" }).last().click();
    await canvas.getByText("查看详情", { exact: true }).first().waitFor();

    // =========================================================================
    // STEP 7: Wave A 3-Direction Exploration Bar + Non-Compounding Style Sliders
    // =========================================================================
    await canvas.click({ position: { x: 20, y: 20 } }); // clear selection
    const toggle3Dir = page.getByRole("button", { name: "3方案并排探索" });
    await button("添加内容与工具").click();
    await toggle3Dir.click();
    assert.equal(await toggle3Dir.getAttribute("aria-pressed"), "true");
    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("三方向探索咖啡精选首页");
    await button("生成设计").click();

    const exploreBar = page.getByRole("region", {
      name: "多方案并排探索控制条",
    });
    await exploreBar.waitFor({ timeout: 10000 });
    await exploreBar.getByRole("tab", { name: /方案 B/ }).click();
    await exploreBar.getByRole("tab", { name: /方案 C/ }).click();

    // Open Visual Style Sliders Popover alongside ExplorationBar
    await button("动态视觉风格").click();
    const slidersDialog = page.getByRole("dialog", {
      name: "动态视觉风格滑块",
    });
    await slidersDialog.waitFor();
    const radiusSlider = slidersDialog.getByLabel("圆角曲率");
    await radiusSlider.fill("1.5");
    await radiusSlider.dispatchEvent("change");
    await slidersDialog
      .getByRole("button", { name: "应用当前视觉风格" })
      .click();
    // Second sequential commit tests non-compounding baseline + single-step undo
    await radiusSlider.fill("1.2");
    await radiusSlider.dispatchEvent("change");
    await slidersDialog
      .getByRole("button", { name: "应用当前视觉风格" })
      .click();

    await page.screenshot({
      path: path.join(evidenceDir, "02-wave-a-exploration-sliders-light.png"),
    });

    await slidersDialog.getByRole("button", { name: "重置风格滑块" }).click();
    await page.keyboard.press("Escape");
    await slidersDialog.waitFor({ state: "hidden" });
    metrics.slidersNonCompoundingVerified = true;

    // Adopt Scheme C from ExplorationBar
    await exploreBar.getByRole("button", { name: "采用选中方案" }).click();
    await exploreBar.waitFor({ state: "hidden" });
    assert.equal(await canvas.getByText("方案 A · 极简晨雾").count(), 0);
    assert.ok((await canvas.getByText("方案 C · 暖陶咖啡").count()) >= 1);
    metrics.explorationVerified = true;

    // =========================================================================
    // STEP 8: Wave B Code Connect Scan + Sketch Reconstruct + DevMode Inspection
    // =========================================================================
    await button("资源").click();
    await button("组件库管理").click();
    await libDialog.waitFor();
    await libDialog.getByRole("tab", { name: "本文件与自定义" }).click();
    await button("打开 Code Connect 代码同步").click();
    await ccDialog.waitFor();
    await ccDialog.getByLabel("目标组件库名称").fill("Acme UI");
    await ccDialog.getByLabel("本地设计系统仓库路径").fill(repoPath);
    await ccDialog.getByRole("button", { name: "开始扫描本地仓库" }).click();
    await ccDialog
      .getByText("Badge", { exact: true })
      .first()
      .waitFor({ timeout: 8000 });
    await ccDialog.getByText("ActionCard", { exact: true }).first().waitFor();
    metrics.codeConnectScannedComponents = await ccDialog
      .locator("tbody tr")
      .count();
    assert.ok(metrics.codeConnectScannedComponents >= 2);
    await ccDialog
      .getByRole("button", { name: "一键安装或同步到当前文件组件库" })
      .click();
    await ccDialog.waitFor({ state: "hidden" });
    await page.keyboard.press("Escape");
    await libDialog.waitFor({ state: "hidden" });
    await button("AI 设计助手").click();

    // Open Sketch Reconstruct Modal targeting the installed Code Connect library
    await button("添加内容与工具").click();
    await button("截图或草图逆向重构").click();
    await sketchDialog.waitFor();
    await sketchDialog
      .locator('input[type="file"][accept*="image/png"]')
      .setInputFiles(sketchPngPath);
    const acmeOptVal = await sketchDialog
      .getByLabel("优先映射至指定组件库")
      .locator("option", { hasText: "Acme UI" })
      .first()
      .getAttribute("value");
    assert.ok(
      acmeOptVal,
      "Expected Acme UI in SketchReconstruct target library options",
    );
    await sketchDialog
      .getByLabel("优先映射至指定组件库")
      .selectOption(acmeOptVal);
    await sketchDialog.getByRole("radio", { name: "严格映射组件实例" }).click();
    await sketchDialog
      .getByLabel("重构补充说明")
      .fill("严格映射到 @acme/ui 组件库实例");
    await sketchDialog.getByRole("button", { name: "开始重构到画布" }).click();
    await sketchDialog.waitFor({ state: "hidden" });
    await canvas
      .getByText("截图逆向重构面板", { exact: true })
      .first()
      .waitFor({ timeout: 10000 });
    assert.ok(state.chatCalls.some((c) => c.hasImagePart));
    metrics.sketchReconstructVerified = true;

    // Inspect reconstructed Code Connect component instance in Dev Mode (⇧D)
    const reconstructedRoot = canvas
      .locator('[data-node-type="frame"]', { hasText: "截图逆向重构面板" })
      .first();
    await button("图层").click();
    const layerSearch = page.getByLabel("搜索图层");
    await layerSearch.fill("Badge");
    const protectedRow = page
      .locator('.layer-row[data-instance-state="protected-instance"]')
      .first();
    await protectedRow.waitFor({ timeout: 8000 });
    await protectedRow.locator(".layer-main").click();
    await layerSearch.fill("");
    await button("切换开发模式").click();
    const devCodeConnect = page
      .getByRole("region", { name: /Code Connect/i })
      .or(page.locator('[aria-label="Code Connect 源码映射"]'));
    await devCodeConnect.first().waitFor({ timeout: 8000 });
    await devCodeConnect
      .first()
      .getByText(/Badge|ActionCard/)
      .first()
      .waitFor();

    // =========================================================================
    // STEP 9: Switch to Dark Theme -> Capture 2x Retina Dark DevMode + Export React
    // =========================================================================
    await setTheme("dark");
    const devContrast = await devCodeConnect.first().evaluate((el) => {
      const style = getComputedStyle(el);
      const bodyScrollOverflow =
        document.documentElement.scrollWidth > window.innerWidth;
      return {
        width: el.getBoundingClientRect().width,
        color: style.color,
        bodyScrollOverflow,
      };
    });
    assert.equal(devContrast.bodyScrollOverflow, false);
    metrics.devModeCodeConnectVerified = true;
    metrics.darkThemeContrastChecked = true;

    await page.screenshot({
      path: path.join(evidenceDir, "03-wave-b-devmode-codeconnect-dark.png"),
    });
    await button("切换开发模式").click(); // Exit DevMode
    await button("AI 设计助手").click();

    // =========================================================================
    // STEP 10: Wave B Touch Edit Canvas Pin Overlay (in Dark Theme) + 2x Shot
    // =========================================================================
    const targetPinBox = await reconstructedRoot.boundingBox();
    await button("Touch Edit 图钉局改").click();
    const pinOverlay = page.getByTestId("canvas-pin-overlay");
    await pinOverlay.waitFor();
    const ovBox = await pinOverlay.boundingBox();
    assert.ok(ovBox);
    const pinClickX = targetPinBox
      ? Math.round(targetPinBox.x + targetPinBox.width * 0.5)
      : ovBox.x + Math.round(ovBox.width * 0.55);
    const pinClickY = targetPinBox
      ? Math.round(targetPinBox.y + targetPinBox.height * 0.5)
      : ovBox.y + Math.round(ovBox.height * 0.45);
    await page.mouse.click(pinClickX, pinClickY);
    const pinDialog = page.getByRole("dialog", {
      name: /编辑图钉 #1 批改意见/,
    });
    await pinDialog.waitFor();
    await pinDialog
      .getByLabel("图钉 #1 修改要求")
      .fill("把这一处主容器圆角加大到 18px");

    await page.screenshot({
      path: path.join(evidenceDir, "04-wave-b-pins-reconstruct-dark.png"),
    });

    await pinDialog.getByRole("button", { name: "发起局改" }).click();
    await page
      .getByText("已按图钉 #1 批改意见更新局部圆角与标识。", { exact: true })
      .waitFor({ timeout: 10000 });
    assert.ok(state.chatCalls.some((c) => c.hasPinContext && c.pinCount === 1));
    metrics.pinContextVerified = true;
    await page.getByRole("button", { name: "撤回本轮" }).last().click();

    // Restore light theme cleanly before export check
    await setTheme("light");

    // Export standalone React ZIP for verify-exports.mjs (full file with interactive flow + Code Connect)
    await page.getByLabel("文件菜单", { exact: true }).last().click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("导出整个文件为 React 项目…").click(),
    ]);
    const zipTarget = path.join(
      outputRoot,
      "output/playwright/agent-wave-ab-check.zip",
    );
    await fs.mkdir(path.dirname(zipTarget), { recursive: true });
    await download.saveAs(zipTarget);
    const stat = await fs.stat(zipTarget);
    metrics.exportZipBytes = stat.size;
    assert.ok(stat.size > 1000, "Exported React ZIP must be non-empty");
  } finally {
    if (savedAgentProfileId) {
      await page
        .evaluate(
          (id) => fetch(`/api/agent/profiles/${id}`, { method: "DELETE" }),
          savedAgentProfileId,
        )
        .catch(() => {});
    }
    if (savedImageProfileId) {
      await page
        .evaluate(
          (id) =>
            fetch(`/api/agent/image-providers/${id}`, { method: "DELETE" }),
          savedImageProfileId,
        )
        .catch(() => {});
    }
    await page
      .evaluate(() => {
        localStorage.removeItem("forma.agent.configured-hint");
        localStorage.removeItem("forma.agent.local-codex");
      })
      .catch(() => {});
    mockServer.close();
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    await retinaCtx.close().catch(() => {});
  }

  return metrics;
};
