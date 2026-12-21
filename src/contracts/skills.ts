export type SkillSource =
  "builtin" | "user" | "workspace" | "external-standard";

export interface SkillCatalogEntry {
  id: string;
  name: string;
  description: string;
  source: SkillSource;
  tags?: string[];
}

export type SkillCompatibilityLevel = "native" | "adapted" | "limited";

export interface SkillCompatibilityReport {
  level: SkillCompatibilityLevel;
  label: string;
  notes: string[];
  hasExternalUrlFetch: boolean;
  hasScriptDependency: boolean;
  hasCodeCentricRules: boolean;
  resourceCounts: { markdown: number; data: number; other: number };
}

export interface SkillSearchMatch {
  path: string;
  score: number;
  location: string;
  excerpt: string;
  record?: Record<string, string>;
}

export interface SkillResourcePageOptions {
  offset?: number;
  limit?: number;
}

export interface SkillSearchOptions {
  pathPrefix?: string;
  limit?: number;
}

export interface ActivatedSkillPayload {
  id: string;
  name: string;
  description: string;
  instructions: string;
  resources: string[];
  hasScripts?: boolean;
  compatibility?: SkillCompatibilityReport;
  formaAdaptationNote?: string;
}

export interface SkillRuntimeProvider {
  listEnabledSkills(): SkillCatalogEntry[];
  activateSkill(nameOrId: string): ActivatedSkillPayload | null;
  readSkillResource(
    nameOrId: string,
    relativePath: string,
    options?: SkillResourcePageOptions,
  ): {
    path: string;
    content: string;
    truncated?: boolean;
    totalChars?: number;
  } | null;
  searchSkillResources?(
    nameOrId: string,
    query: string,
    options?: SkillSearchOptions,
  ): { matches: SkillSearchMatch[]; searchedFiles: number } | null;
}

export interface SkillSummary extends SkillCatalogEntry {
  sourceLabel: string;
  enabled: boolean;
  editable: boolean;
  location?: string;
  license?: string;
  author?: string;
  version?: string;
  tags: string[];
  resources: string[];
  hasScripts: boolean;
  compatibility: SkillCompatibilityReport;
}

export interface SkillSettings {
  scanExternalStandardDirs: boolean;
  externalDirsDetected: { dir: string; label: string; exists: boolean }[];
}

export interface SkillsListResponse {
  skills: SkillSummary[];
  settings: SkillSettings;
}
