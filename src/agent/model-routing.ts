import type { RoutingPreference, RouteTier } from "../contracts/agent-chat";
export type { RoutingPreference, RouteTier } from "../contracts/agent-chat";
import type { DiscoveredModel, ModelCapabilities } from "./capabilities";

export interface TaskComplexityAssessment {
  tier: RouteTier;
  reason: string;
  skipTools: boolean;
  skipCritique: boolean;
  maxToolTurns: number;
  requiresVision: boolean;
}

const screenTask =
  /multi[- ]?(screen|page|artboard)|(?:multiple|several|two|three|four|\d+)\s+(?:screens?|pages?|artboards?)|(?:new|create|generate|build|design|redesign)\b.{0,40}\b(?:screen|page|artboard)s?\b|(?:full|complete|entire) redesign|redesign (?:the )?(?:whole|entire)|from scratch|0\s*(?:->|→|to|到)\s*1|从零|多[屏页]|多个(?:页面|画板)|[两三四五六七八九十\d]+\s*(?:个)?(?:屏|页|画板)|(?:新建|新增|创建|生成|设计|重做|重构).{0,12}(?:页面|画板|整屏|首页|登录页|详情页)|整体重设计/i;
const visionTask =
  /(?:screenshot|sketch|wireframe).{0,35}(?:reconstruct|recreate|to design)|(?:reconstruct|recreate|replicate|convert).{0,35}(?:screenshot|sketch|wireframe)|(?:截图|草图|手绘).{0,15}(?:重构|还原|复刻|转设计)|(?:重构|还原|复刻).{0,15}(?:截图|草图)/i;
const localEdit =
  /\b(?:copy|text|colou?r|font(?:[-\s]*size)?|radius|spacing|gap|padding|rename|hide|show|opacity|align(?:ment)?|button (?:label|text|caption)|background|justify|centre|center)\b|[红橙黄绿青蓝紫黑白灰]色|背景色|改字|文案|文字|文本|颜色|配色|字体|字号|圆角|间距|内边距|重命名|改名|隐藏|显示|透明度|对齐|按钮.{0,4}(?:标题|标签|改为)/i;

export function assessDesignTaskComplexity(input: {
  prompt: string;
  hasSelection: boolean;
  selectionCount?: number;
  hasAttachments?: boolean;
  generationMode?: "auto" | "html" | "blueprint";
  hasConfirmedScope?: boolean;
  explorationCount?: number;
  preference?: RoutingPreference;
}): TaskComplexityAssessment {
  const requiresVision = Boolean(
    input.hasAttachments || visionTask.test(input.prompt),
  );
  function result(
    tier: RouteTier,
    reason: string,
    singleShot = false,
  ): TaskComplexityAssessment {
    return {
      tier,
      reason,
      skipTools: singleShot,
      skipCritique: singleShot,
      maxToolTurns: singleShot ? 0 : 10,
      requiresVision,
    };
  }
  if (requiresVision) return result("flagship", "需要视觉输入");
  if (input.hasConfirmedScope) return result("flagship", "设计范围已确认");
  if ((input.explorationCount ?? 0) > 1)
    return result("flagship", "多方案探索");
  if (screenTask.test(input.prompt))
    return result("flagship", "整屏或多页设计");
  if (input.preference === "flagship")
    return result("flagship", "用户选择旗舰模型");
  // Harmonizing multiple layers requires inspecting their existing styles.
  const compareSelection =
    (input.selectionCount ?? 0) > 1 &&
    /harmoni[sz]e|standardize|match.{0,12}(?:styles?|each other)|统一|协调/i.test(
      input.prompt,
    );
  const local =
    input.hasSelection &&
    !compareSelection &&
    input.prompt.trim().length <= 180 &&
    localEdit.test(input.prompt) &&
    !/redesign|show me|重新设计|全面改版/i.test(input.prompt);
  if (local) return result("fast", "选区局部调整", true);
  if (input.preference === "fast") return result("fast", "用户选择快速模型");
  return result("balanced", "常规设计任务");
}

const fastFamily =
  /mini|flash|haiku|deepseek-chat|qwen-plus|qwen-turbo|glm-4-air|doubao.*lite/i;

export function selectRoutedModel(
  input: {
    selectedModel: string;
    capabilities: ModelCapabilities;
    models: DiscoveredModel[];
    fastModel?: string;
    flagshipModel?: string;
  },
  assessment: TaskComplexityAssessment,
): { model: string; capabilities: ModelCapabilities; routedFrom?: string } {
  const selected = {
    id: input.selectedModel,
    capabilities: input.capabilities,
  };
  const candidates = [
    selected,
    ...input.models.filter((m) => m.id !== selected.id),
  ].filter(
    (m) =>
      m.id && (!assessment.requiresVision || m.capabilities.supportsVision),
  );
  let choice;
  if (assessment.tier === "fast") {
    const fast = candidates.filter((m) => fastFamily.test(m.id));
    choice =
      candidates.find((m) => m.id === input.fastModel) ??
      fast.find((m) => !m.capabilities.isReasoning) ??
      fast[0];
  } else if (assessment.tier === "flagship") {
    choice =
      candidates.find(
        (m) =>
          m.id === input.flagshipModel &&
          input.models.some((entry) => entry.id === m.id),
      ) ??
      candidates.find((m) => m.id === selected.id) ??
      candidates.find((m) => !fastFamily.test(m.id));
  }
  choice ??=
    candidates.find((m) => m.id === selected.id) ?? candidates[0] ?? selected;
  return {
    model: choice.id,
    capabilities: choice.capabilities,
    ...(choice.id !== selected.id && { routedFrom: selected.id }),
  };
}
