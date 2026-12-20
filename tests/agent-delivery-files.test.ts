import assert from "node:assert/strict";
import test from "node:test";
import { createStarter } from "../src/domain/seed";
import { addPage, openPage, pageList } from "../src/domain/pages";
import { reactFileProject } from "../src/compiler/file-project";
import { createNode } from "../src/domain/document";
import { readNativeDocument } from "../src/infrastructure/native-document";
import {
  createEmptyAgentSession,
  saveAgentSession,
  getAgentSession,
  deleteAgentSession,
} from "../src/infrastructure/agent-session-store";
import {
  requestedDeliveryFiles,
  prepareTurnDelivery,
} from "../src/infrastructure/delivery-files";

test("explicitly requested files survive declared plans, plain editing stays lightweight and exclusions win", () => {
  assert.deepEqual(
    requestedDeliveryFiles(
      "绘制四页春节年货流程，交付可编辑设计稿和 React 工程",
    ),
    ["editable_design", "react_project"],
  );
  assert.deepEqual(requestedDeliveryFiles("只改标题颜色"), []);
  assert.deepEqual(
    requestedDeliveryFiles("请交付可编辑设计稿，不要导出 React 工程", [
      "react_project",
    ]),
    ["editable_design"],
  );
  assert.deepEqual(
    requestedDeliveryFiles(
      "Deliver the React project without an editable design file",
    ),
    ["react_project"],
  );
  assert.deepEqual(
    requestedDeliveryFiles("继续完成剩余工作", ["react_project"]),
    ["react_project"],
  );
});

test("completed turn retains its editable snapshot and requested project even after editing or reloading the session", async () => {
  const doc = createStarter(),
    home = createNode("frame"),
    detail = createNode("frame");
  home.name = "原首页";
  detail.name = "详情";
  doc.nodes = [detail, home];
  const plan = {
    summary: "购买",
    screens: [home, detail].map((n, i) => ({
      key: "s" + i,
      title: n.name,
      width: 390,
      height: 844,
      role: i === 0 ? ("primary" as const) : ("detail" as const),
      status: "done" as const,
      artboardId: n.id,
      sectionsBuilt: 1,
      repairRounds: 0,
    })),
    flows: [],
    updatedAt: "2026-12-11",
  };
  const delivery = await prepareTurnDelivery(
    {
      doc,
      kinds: ["editable_design", "react_project"],
      plan,
      rootIds: [detail.id],
      appVersion: "0.25.0",
    },
    async (snapshot, selection) => {
      assert.deepEqual(selection, [home.id]);
      return new Blob([snapshot.name], { type: "application/zip" });
    },
  );
  const session = createEmptyAgentSession({
    fileKey: "delivery-test",
    documentId: doc.id,
    revision: doc.revision,
  });
  await saveAgentSession({
    ...session,
    turns: [
      {
        id: "t",
        role: "assistant",
        text: "已写入画布",
        delivery,
        createdAt: session.createdAt,
      },
    ],
  });
  home.name = "人工修改";
  try {
    const restored = (await getAgentSession(session.id))?.turns[0].delivery;
    assert.ok(restored);
    assert.equal(restored.files.length, 2);
    assert.equal(
      (await readNativeDocument(restored.files[0].blob!)).nodes.find(
        (n) => n.id === home.id,
      )?.name,
      "原首页",
    );
    assert.equal(await restored.files[1].blob!.text(), doc.name);
    assert.equal(restored.startId, home.id);
  } finally {
    await deleteAgentSession(session.id);
  }
});

test("a packaging error cannot turn into an empty download and leaves the other file available", async () => {
  const doc = createStarter();
  const output = await prepareTurnDelivery(
    { doc, kinds: ["react_project", "editable_design"] },
    async () => {
      throw new Error("无法生成工程");
    },
  );
  assert.equal(output.files[0].error, "无法生成工程");
  assert.equal(output.files[0].blob, undefined);
  assert.ok(output.files[1].blob?.size);
});

test("whole-file delivery keeps a disconnected state and sibling design pages while opening on the requested home screen", async () => {
  const home = createNode("frame"),
    empty = createNode("frame"),
    other = createNode("frame");
  home.name = "订单首页";
  empty.name = "未连接的空态";
  other.name = "另一页";
  const first = { ...createStarter(), nodes: [empty, home] };
  let file = addPage(first, "其他设计页");
  file.nodes = [other];
  file = openPage(file, pageList(first)[0].id);
  const output = await prepareTurnDelivery(
    {
      doc: file,
      kinds: ["editable_design", "react_project"],
      rootIds: [home.id, empty.id],
    },
    async (snapshot, start, scope) => {
      assert.equal(scope, "file");
      const generated = reactFileProject(snapshot, start, "", {}, "", false);
      for (const n of [home, empty, other])
        assert.ok(generated["src/pages.ts"].includes(n.id));
      assert.ok(
        generated["src/pages.ts"].includes(
          "export const start = " + JSON.stringify(home.id),
        ),
      );
      return new Blob([generated["src/pages.ts"]]);
    },
  );
  assert.ok(output.files[1].blob, output.files[1].error);
  const reopened = await readNativeDocument(output.files[0].blob!);
  assert.equal(pageList(reopened).length, 2);
  assert.ok(reopened.nodes.find((n) => n.id === empty.id));
  assert.ok(
    openPage(reopened, pageList(reopened)[1].id).nodes.find(
      (n) => n.id === other.id,
    ),
  );
});
