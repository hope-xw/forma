import type { RecalledEpisodePayload } from "../domain/project-memory";
export * from "../domain/project-memory";
import { episodeExcerpt } from "../domain/episode-recall";
export {
  tokenizeMemoryText,
  toRecalledEpisodePayload,
  rankProjectEpisodes,
} from "../domain/episode-recall";
export {
  buildEpisodeFromAppliedProposal,
  buildManualEpisodeFromSelection,
} from "../compiler/episode-archive";
export { sanitizeEpisodeThumbnailSvg } from "../domain/episode-thumbnail";
export {
  deriveLegacySnapshotKey,
  episodeIdentityKey,
  freezeLegacyIdentity,
  legacySnapshotContent,
} from "../domain/episode-identity";

export function formatEpisodePromptSection(
  episodes: RecalledEpisodePayload[],
  scopeLabel?: string,
): string {
  if (!episodes.length) return "";
  const heading =
    "## 项目历史需求记忆（L2）" +
    (scopeLabel ? " · " + episodeExcerpt(scopeLabel, 120) : "");
  const rows = episodes.slice(0, 8).map((ep) => {
    const source =
      (ep.isCurrentFile ? "当前稿" : "跨稿") +
      "《" +
      episodeExcerpt(ep.sourceFileName, 100) +
      "》";
    const lines = [
      "- " +
        episodeExcerpt(ep.title, 120) +
        "（" +
        [
          source,
          ep.libraryName ?? ep.libraryId,
          ep.explicitlyMentioned && "显式引用",
        ]
          .filter(Boolean)
          .join(" · ") +
        "，ID " +
        ep.id +
        "）",
    ];
    const details = [
      ["需求", episodeExcerpt(ep.prompt, 160)],
      ["摘要", episodeExcerpt(ep.summary, 240)],
      [
        "画板",
        ep.screens
          .slice(0, 5)
          .map((s) => s.name + " " + s.width + "×" + s.height)
          .join("、"),
      ],
      [
        "复用组件",
        ep.componentsUsed
          .slice(0, 6)
          .map((c) => c.componentName + " ×" + c.count)
          .join("、"),
      ],
      ["自建模块", ep.customModules.slice(0, 6).join("、")],
      [
        "已确认决策",
        ep.decisions
          .slice(0, 6)
          .map((d) => d.question + " → " + d.choice)
          .join("；"),
      ],
    ];
    for (const [label, value] of details)
      if (value) lines.push("  " + label + "：" + episodeExcerpt(value, 320));
    return lines.join("\n");
  });
  return [heading, ...rows].join("\n");
}
