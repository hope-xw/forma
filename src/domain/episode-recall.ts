import {
  recalledEpisodeSchema,
  type RecalledEpisodePayload,
  type DesignEpisode,
} from "./project-memory";

export const episodeExcerpt = (text: string, length: number) =>
  text.trim().replace(/\s+/g, " ").slice(0, length);

export function tokenizeMemoryText(text: string): string[] {
  const tokens = new Set<string>();
  for (const [run] of text
    .toLowerCase()
    .matchAll(/[\p{Script=Latin}\p{Nd}]+|\p{Script=Han}+/gu)) {
    if (/^\p{Script=Han}/u.test(run)) {
      const chars = Array.from(run);
      for (let i = 0; i + 1 < chars.length && tokens.size < 256; i++) {
        tokens.add(chars[i] + chars[i + 1]);
        if (i + 2 < chars.length && tokens.size < 256)
          tokens.add(chars[i] + chars[i + 1] + chars[i + 2]);
      }
    } else if (run.length >= 2 && run.length <= 64) tokens.add(run);
    if (tokens.size >= 256) break;
  }
  return [...tokens];
}

interface RecallOptions {
  currentFileKey: string;
  explicitlyMentioned?: boolean;
  matchScore?: number;
  matchReasons?: string[];
}
export function toRecalledEpisodePayload(
  episode: DesignEpisode,
  options: RecallOptions,
): RecalledEpisodePayload {
  const {
    thumbnailSvg: _svg,
    scopeProjectId: _scope,
    sourceDocId: _doc,
    sourceLifetimeToken: _lifetime,
    sourceDocumentEpoch: _epoch,
    snapshotKey: _snapshot,
    captureId: _capture,
    legacyIdentity: _legacyIdentity,
    userId: _user,
    updatedAt: _updated,
    ...shared
  } = episode;
  const { currentFileKey, ...match } = options;
  return recalledEpisodeSchema.parse({
    ...shared,
    ...match,
    isCurrentFile: episode.sourceFileKey === currentFileKey,
  });
}

export function rankProjectEpisodes(options: {
  episodes: DesignEpisode[];
  prompt: string;
  currentFileKey: string;
  targetLibraryId?: string | null;
  explicitEpisodeIds?: string[];
  limit?: number;
  now?: number;
}): RecalledEpisodePayload[] {
  const limit = Math.max(1, Math.min(8, Math.trunc(options.limit ?? 5) || 1));
  const now = options.now ?? Date.now();
  const query = new Set(tokenizeMemoryText(options.prompt));
  const explicitIds = [...new Set(options.explicitEpisodeIds)];
  const ranked = options.episodes.map((episode) => {
    const explicit = explicitIds.indexOf(episode.id);
    const reasons: string[] = explicit < 0 ? [] : ["显式引用"];
    let score = 0;
    if (options.targetLibraryId && episode.libraryId) {
      if (options.targetLibraryId === episode.libraryId) {
        score += 30;
        reasons.push("同组件库");
      } else score -= 10;
    }
    const affinity = score;
    if (episode.sourceFileKey === options.currentFileKey) {
      score += 12;
      reasons.push("当前设计稿");
    } else reasons.push("同项目跨稿");
    const matched = new Set<string>();
    const fields: [number, string[]][] = [
      [3, [episode.title]],
      [
        2.2,
        [
          ...episode.tags,
          ...episode.customModules,
          ...episode.componentsUsed.map((c) => c.componentName),
        ],
      ],
      [1.8, [...episode.screens.map((s) => s.name), episode.summary]],
      [1, [episode.prompt, ...episode.screens.flatMap((s) => s.sampleTexts)]],
    ];
    for (const [weight, values] of fields) {
      if (!query.size) break;
      const hits = new Set<string>();
      for (const value of values)
        for (const token of tokenizeMemoryText(value))
          if (query.has(token)) hits.add(token);
      score += hits.size * weight;
      for (const term of hits) matched.add(term);
    }
    if (matched.size)
      reasons.push(
        "关键词：" + [...matched].slice(0, 3).join("、").slice(0, 150),
      );
    if (episode.pinned) {
      score += 8;
      reasons.push("已置顶");
    }
    const created = Date.parse(episode.createdAt);
    score +=
      6 * Math.max(0, Math.min(1, 1 - (now - created) / (30 * 86400000)));
    return {
      episode,
      explicit,
      matched: matched.size > 0,
      score,
      reasons,
      created,
      affinity,
    };
  });
  ranked.sort(
    (a, b) =>
      (a.explicit < 0 ? explicitIds.length : a.explicit) -
        (b.explicit < 0 ? explicitIds.length : b.explicit) ||
      Number(b.matched) - Number(a.matched) ||
      (!a.matched && !b.matched
        ? b.affinity - a.affinity ||
          Number(!!b.episode.pinned) - Number(!!a.episode.pinned) ||
          b.created - a.created
        : 0) ||
      b.score - a.score ||
      b.created - a.created ||
      a.episode.id.localeCompare(b.episode.id),
  );
  const result: RecalledEpisodePayload[] = [];
  let baseline = 0;
  for (const { episode, explicit, matched, score, reasons } of ranked) {
    if (result.length >= 8 || (explicit < 0 && result.length >= limit)) break;
    if (explicit < 0 && !matched && ++baseline > 2) break;
    result.push(
      toRecalledEpisodePayload(episode, {
        currentFileKey: options.currentFileKey,
        explicitlyMentioned: explicit >= 0 || undefined,
        matchScore: score,
        matchReasons: reasons,
      }),
    );
  }
  return result;
}
