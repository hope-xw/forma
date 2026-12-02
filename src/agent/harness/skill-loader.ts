import {
  scoreSkillRelevance,
  validResourcePath,
  validSkillResourcePrefix,
  withFormaSkillAdaptation,
  type ActivatedSkillPayload,
  type SkillCatalogEntry,
  type SkillResourcePageOptions,
  type SkillRuntimeProvider,
  type SkillSearchOptions,
} from "../skills";

export class ProgressiveSkillLoader {
  readonly enabledSkills: SkillCatalogEntry[];
  readonly suggestedSkillIds: string[];
  readonly preloadedSkills: ActivatedSkillPayload[] = [];
  readonly activatedSkills = new Set<string>();
  private readonly active = new Map<string, ActivatedSkillPayload>();

  constructor(
    private readonly provider: SkillRuntimeProvider | undefined,
    options: {
      prompt: string;
      pinnedSkillIds?: string[];
      excludedSkillIds?: string[];
      activeSkills?: string[];
    },
  ) {
    const excluded = new Set(options.excludedSkillIds);
    this.enabledSkills = (provider?.listEnabledSkills() ?? []).filter(
      (entry) => !excluded.has(entry.id) && !excluded.has(entry.name),
    );
    this.suggestedSkillIds = this.enabledSkills
      .map((entry) => ({
        id: entry.id,
        score: scoreSkillRelevance(entry, options.prompt),
      }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, "en"))
      .slice(0, 3)
      .map(({ id }) => id);
    for (const id of [
      ...(options.pinnedSkillIds ?? []),
      ...(options.activeSkills ?? []),
    ]) {
      const activated = this.activate(id);
      if (activated?.newlyActivated) this.preloadedSkills.push(activated.skill);
    }
  }

  buildTier1CatalogPrompt(): string {
    const lines: string[] = [];
    let length = 0;
    // Give suggestions a place even in large catalogs. Never split a catalog row at the budget.
    const suggested = new Set(this.suggestedSkillIds);
    const entries = [...this.enabledSkills].sort(
      (a, b) => Number(suggested.has(b.id)) - Number(suggested.has(a.id)),
    );
    for (const entry of entries) {
      const description = entry.description.replace(/\s+/g, " ").trim();
      const line =
        "- " +
        entry.id +
        " (" +
        entry.name +
        "): " +
        (description.length > 100
          ? description.slice(0, 99) + "…"
          : description) +
        (suggested.has(entry.id) ? " [suggested]" : "");
      const row = line.replace(/\s+/g, " ");
      if (length + row.length > 3200) continue;
      lines.push(row);
      length += row.length + 1;
    }
    return lines.join("\n");
  }

  activate(nameOrId: string) {
    const entry =
      this.enabledSkills.find((item) => item.id === nameOrId) ??
      this.enabledSkills.find((item) => item.name === nameOrId);
    if (!entry) return null;
    const cached = this.active.get(entry.id);
    if (cached) return { skill: cached, newlyActivated: false };
    const payload = this.provider?.activateSkill(entry.id);
    if (!payload || payload.id !== entry.id) return null;
    const skill = withFormaSkillAdaptation(payload);
    this.active.set(skill.id, skill);
    this.activatedSkills.add(skill.id);
    return { skill, newlyActivated: true };
  }

  readResource(
    nameOrId: string,
    relativePath: string,
    options?: SkillResourcePageOptions,
  ) {
    if (!validResourcePath(relativePath)) return null;
    const skill = this.activate(nameOrId)?.skill;
    if (!skill?.resources.includes(relativePath)) return null;
    return (
      this.provider?.readSkillResource(skill.id, relativePath, options) ?? null
    );
  }

  searchResources(
    nameOrId: string,
    query: string,
    options?: SkillSearchOptions,
  ) {
    if (options?.pathPrefix && !validSkillResourcePrefix(options.pathPrefix))
      return null;
    const skill = this.activate(nameOrId)?.skill;
    if (!skill || !query.trim()) return null;
    const result = this.provider?.searchSkillResources?.(
      skill.id,
      query,
      options,
    );
    if (!result) return null;
    return {
      ...result,
      matches: result.matches.filter(
        (match) =>
          validResourcePath(match.path) && skill.resources.includes(match.path),
      ),
    };
  }
}
