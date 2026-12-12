import type { DesignDocument, DesignNode } from "../../domain/document";
import type { DesignTaskPlan } from "../harness/types";

const contact = /^(?:联系手机|手机号(?:码)?|手机|联系电话|联系方式)$/;
const identity = /^(?:姓名|报名人|联系人)$/;
const missing = /^(?:未提供|未填写|未填)$/;
const masked = /^1[3-9]\d\*{4}\d{4}$/;

// Conservative check for a single person's masked example on consecutive
// generated form screens. Never infer missing digits, edit the canvas here,
// or include a person's name or number in a receipt.
export function confirmationReminder(
  doc: DesignDocument,
  plan: DesignTaskPlan | undefined,
  created: string[],
) {
  if (!plan?.flows.length || created.length < 2) return;
  const screens = new Map(plan.screens.map((s) => [s.key, s]));
  const own = new Set(created);
  const edges = plan.flows.filter((f) => {
    const from = screens.get(f.from),
      to = screens.get(f.to);
    return (
      from?.artboardId &&
      to?.artboardId &&
      own.has(from.artboardId) &&
      own.has(to.artboardId) &&
      from !== to &&
      /预览|核对|确认/.test(to.title) &&
      /联系/.test(from.title)
    );
  });
  if (!edges.length) return;
  const children = new Map<string, DesignNode[]>();
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const n of doc.nodes) {
    if (!n.parentId || n.hidden || n.locked || n.style.opacity === 0) continue;
    let list = children.get(n.parentId);
    if (!list) children.set(n.parentId, (list = []));
    list.push(n);
  }
  const fields = (id: string) => {
    const root = byId.get(id);
    const rows: { label: string; value: DesignNode }[] = [];
    const text: string[] = [];
    if (root && !root.hidden && !root.locked && root.style.opacity !== 0) {
      const pending = [root.id];
      while (pending.length) {
        const nodes = children.get(pending.pop()!) ?? [];
        const labels = nodes.filter((n) => n.type === "text" && n.text.trim());
        if (labels.length === 2)
          rows.push({
            label: labels[0].text.trim().replace(/[：:]$/, ""),
            value: labels[1],
          });
        for (const node of nodes) {
          if (node.type === "text") text.push(node.text.trim());
          else if (!node.instance) pending.push(node.id);
        }
      }
    }
    const names = rows.filter((r) => identity.test(r.label));
    const phones = rows.filter((r) => contact.test(r.label));
    return {
      text,
      names,
      field: phones.length === 1 ? phones[0].value : undefined,
    };
  };
  for (const edge of edges) {
    const from = screens.get(edge.from)!,
      to = screens.get(edge.to)!;
    const a = fields(from.artboardId!),
      b = fields(to.artboardId!);
    if (
      !a.field ||
      !b.field ||
      !masked.test(a.field.text.replace(/\s/g, "")) ||
      !missing.test(b.field.text.trim()) ||
      b.names.length !== 1 ||
      a.names.length > 1
    )
      continue;
    const person = b.names[0].value.text.trim();
    if (
      person.length < 2 ||
      missing.test(person) ||
      (a.names.length
        ? a.names[0].value.text.trim() !== person
        : !a.text.some((t) =>
            t.split(/[·|｜]/).some((part) => part.trim() === person),
          ))
    )
      continue;
    return (
      "跨页联系方式不一致。「" +
      from.title +
      "」已显示脱敏手机（" +
      a.field.id +
      "），「" +
      to.title +
      "」的同一人却显示未提供（" +
      b.field.id +
      "）。用 get_node_details 核对这两个图层，用 mutate_nodes 在原位沿用脱敏显示并留足宽度，不要补全号码。再对修改的画板调用 finish_artboard"
    );
  }
}
