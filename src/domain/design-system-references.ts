import type { DesignDocument } from "./document";
import type { DesignSystem } from "./design-system-schema";
import { paintVariables } from "./paint-bindings";
import { pageList } from "./pages";

// Check the final transaction, so unlinking and deleting in either order is safe.
// Imported files with stale links remain editable. Library templates have their
// own design system and IDs, unlike pages which share the document system.
export function protectDesignSystemReferences(
  previous: DesignSystem | undefined,
  next: DesignDocument,
) {
  const system = next.designSystem;
  if (!previous || !system) return;
  const removed = new Map<string, string>();
  for (const v of Object.values(previous.variables))
    if (
      !Object.hasOwn(system.variables, v.id) ||
      system.variables[v.id].type !== v.type
    )
      removed.set(v.id, v.name);
  const removedStyles = new Map(
    Object.values(previous.styles)
      .filter((s) => !Object.hasOwn(system.styles, s.id))
      .map((s) => [s.id, s.name]),
  );
  const removedModes = new Map<string, Map<string, string>>();
  for (const collection of Object.values(previous.collections)) {
    const modes = new Set(
      system.collections[collection.id]?.modes.map((m) => m.id),
    );
    const missing = new Map(
      collection.modes
        .filter((m) => !modes.has(m.id))
        .map((m) => [m.id, collection.name + " / " + m.name]),
    );
    if (missing.size) removedModes.set(collection.id, missing);
  }
  if (!removed.size && !removedStyles.size && !removedModes.size) return;
  const examples: string[] = [];
  let count = 0;
  function used(item: string, location: string) {
    count++;
    if (examples.length < 3) examples.push(`「${item}」用于${location}`);
  }
  function variable(id: string | undefined, location: string) {
    if (id && removed.has(id)) used(removed.get(id)!, location);
  }
  const pages = pageList(next);
  for (const page of pages) {
    const nodes =
      page.id === (next.activePage ?? pages[0].id)
        ? next.nodes
        : (page.nodes ?? []);
    for (const n of nodes) {
      const here = `${page.name} / ${n.name}`;
      if (removed.size) {
        for (const id of Object.values(n.variableBindings ?? {}))
          variable(id, here + " 的属性");
        for (const { id } of paintVariables(n.style))
          variable(id, here + " 的颜色或透明度");
        [n.interaction, ...(n.interactions ?? [])].forEach((rule, index) => {
          if (!rule) return;
          const path = here + " / 交互 " + (index + 1);
          variable(rule.condition?.variable, path + " 的条件");
          for (const key of ["actions", "otherwise"] as const)
            rule[key]?.forEach((a, i) => {
              if ("variable" in a)
                variable(
                  a.variable,
                  path +
                    (key === "actions" ? " / 动作 " : " / 备用动作 ") +
                    (i + 1),
                );
            });
        });
      }
      for (const id of Object.values(n.styleBindings ?? {}))
        if (id && removedStyles.has(id))
          used(removedStyles.get(id)!, here + " 的样式");
      for (const [key, mode] of Object.entries(n.variableModes ?? {})) {
        const name = removedModes.get(key)?.get(mode);
        if (name) used(name, here + " 的模式");
      }
    }
  }
  if (removed.size) {
    for (const v of Object.values(system.variables))
      for (const value of Object.values(v.values))
        if (typeof value === "object")
          variable(value.alias, "变量「" + v.name + "」的引用");
    for (const style of Object.values(system.styles)) {
      const here = "样式「" + style.name + "」";
      for (const id of Object.values(style.bindings)) variable(id, here);
      for (const { id } of paintVariables(style.properties)) variable(id, here);
    }
  }
  if (count)
    throw new Error(
      `仍有 ${count} 处引用，请先替换或解除关联。${examples.join("。")}${count > examples.length ? "…" : "。"}`,
    );
}
