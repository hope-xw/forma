import type { DeliveryFileKind } from "../contracts/agent-session";
const fileKinds: DeliveryFileKind[] = ["editable_design", "react_project"];
const targets: Record<DeliveryFileKind, string> = {
  editable_design:
    "(?:可编辑(?:的)?(?:设计)?(?:稿件?|文件)|设计源文件|原生设计文件|\\.forma\\b|editable (?:design|source)(?: file)?)",
  react_project:
    "(?:React(?:\\s*\\+\\s*(?:TypeScript|TS))?\\s*(?:工程|项目|源码|project|app|source|zip)|(?:工程|项目)\\s*ZIP|react[ -]project)",
};

/** Deterministic fallback for old/model-less plans; an explicit exclusion wins. */
export function requestedDeliveryFiles(
  brief: string,
  declared: readonly DeliveryFileKind[] = [],
) {
  return fileKinds.filter((k) => {
    const noun = targets[k];
    const chunks = brief.split(/[,，。；;！!？?\n]/);
    if (
      chunks.some((c) =>
        new RegExp(
          "(?:不要|不用|无需|不需|别|不必|不含|without|do not|don't|no )[^。；;]{0,20}" +
            noun,
          "i",
        ).test(c),
      )
    )
      return false;
    return (
      declared.includes(k) || chunks.some((c) => new RegExp(noun, "i").test(c))
    );
  });
}
