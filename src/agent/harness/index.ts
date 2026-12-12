import { parseDocument } from "../../domain/document";
import {
  AdapterHttpError,
  createModelAdapter,
  type AdapterMessage,
} from "../adapters";
import { runDesignChat } from "../design-engine";
import {
  assessDesignTaskComplexity,
  selectRoutedModel,
} from "../model-routing";
import { runDeterministicArtboardQa } from "../qa/deterministic-qa";
import { createAiSdkAdapter } from "./ai-sdk-model";
import {
  ModelRequestBudget,
  deliveryCheckpoint,
  requestedPages,
  seedConfirmedScope,
  missingDeliverable,
} from "./delivery-checkpoint";
import {
  ParallelPages,
  parallelPageScopeAllowed,
  singleBlankBoardSelected,
} from "./parallel-pages";
import { runHarnessAgentLoop } from "./agent-loop";
import { emptyArtboards, HarnessCanvasToolExecutor } from "./canvas-tools";
import { buildHarnessSystemPrompt } from "./context-manager";
import { ProgressiveSkillLoader } from "./skill-loader";
import type {
  HarnessChatContext,
  HarnessChatResult,
  RunHarnessChatOptions,
} from "./types";

export type * from "./types";

export function resolveHarnessRoute(
  ctx: HarnessChatContext,
  options: RunHarnessChatOptions,
) {
  const config = options.adapterConfig;
  const assessment = assessDesignTaskComplexity({
    ...ctx,
    hasSelection: Boolean(ctx.selection || ctx.selectionCount),
    hasAttachments: Boolean(ctx.attachments?.length),
    hasConfirmedScope: Boolean(ctx.confirmedScope),
    preference: options.routingPreference ?? ctx.routingPreference,
  });
  const { model, capabilities } = selectRoutedModel(
    {
      selectedModel: config.model,
      capabilities: config.capabilities,
      models: options.models ?? config.models ?? [],
      fastModel: options.fastModel,
      flagshipModel: options.flagshipModel,
    },
    assessment,
  );
  return {
    model,
    capabilities,
    routeInfo: {
      tier: assessment.tier,
      modelUsed: model,
      reason: assessment.reason,
      fastPath: false,
    },
  };
}

export async function runHarnessDesignChat(
  rawContext: HarnessChatContext,
  options: RunHarnessChatOptions,
): Promise<HarnessChatResult> {
  options.signal.throwIfAborted();
  const ctx = { ...rawContext, document: parseDocument(rawContext.document) };
  const { model, capabilities, routeInfo } = resolveHarnessRoute(ctx, options);
  const adapterConfig = { ...options.adapterConfig, model, capabilities };
  const requestBudget = new ModelRequestBudget(ctx.maxModelRequests);
  const modelFetch = requestBudget.transport(options.fetchImpl);
  const createAdapter =
    options.useAiSdk === false ? createModelAdapter : createAiSdkAdapter;
  const adapter = createAdapter(adapterConfig, modelFetch);
  const requiredPageCount =
    ctx.confirmedScope?.screens.length || requestedPages(ctx.prompt);
  const runStructuredFallback = async (): Promise<HarnessChatResult> => {
    try {
      const legacy = await runDesignChat(ctx, {
        adapterConfig: { ...options.adapterConfig, model, capabilities },
        models: options.models,
        routingPreference: options.routingPreference,
        fastModel: options.fastModel,
        flagshipModel: options.flagshipModel,
        providerName: options.providerName,
        fetchImpl: modelFetch,
        signal: options.signal,
        skillProvider: options.skillProvider,
        enableTools: false,
        enableScopePlan: false,
        allowNetworkMedia: options.allowNetworkMedia,
        imageGenerator: options.imageGenerator,
      });
      const outputs = legacy.htmlDraft
        ? legacy.htmlDraft.artboards?.length || 1
        : legacy.createdRootIds.length ||
          (legacy.transaction?.operations.length ? 1 : 0);
      const shortfall =
        requiredPageCount > outputs && legacy.mode !== "clarify";
      const message =
        "需求要求 " +
        requiredPageCount +
        " 个页面，当前仅形成 " +
        outputs +
        " 个。可保留已有提案，继续补齐剩余内容。";
      return {
        ...legacy,
        ...(shortfall ? { reply: message, summary: message } : {}),
        modelRequests: requestBudget.used,
        directApplied: false,
        nodeLedger: ctx.nodeLedger ?? [],
        sessionSummary: ctx.sessionSummary,
        timeline: [],
        compacted: false,
        stoppedReason: shortfall ? "step_budget" : "completed",
      };
    } catch (error) {
      options.signal.throwIfAborted();
      if (!requestBudget.denied) throw error;
      const message = "已达到本次生成请求上限，尚未生成可用的方案。";
      return {
        mode: "answer",
        reply: message,
        summary: message,
        directApplied: false,
        createdRootIds: [],
        stats: {
          created: 0,
          updated: 0,
          removed: 0,
          componentsInserted: 0,
          tokensBound: 0,
        },
        modelUsed: model,
        providerId: adapterConfig.providerId,
        providerName: options.providerName,
        capabilities,
        nodeLedger: ctx.nodeLedger ?? [],
        stoppedReason: "request_limit",
        modelRequests: requestBudget.used,
      };
    }
  };
  if (capabilities.supportsTools === false) return runStructuredFallback();
  const skills = new ProgressiveSkillLoader(options.skillProvider, ctx);
  const bridge =
    ctx.supportsClientBridge === false ? undefined : options.bridge;
  const hasSelection = Boolean(
    ctx.selection || ctx.selectionCount || ctx.selectionIds?.length,
  );
  const selectedIsEmptyRoot = singleBlankBoardSelected(ctx);
  const enableScopePlan =
    !hasSelection &&
    !ctx.resumeDesignPlan &&
    !ctx.confirmedScope &&
    options.enableScopePlan !== false;
  const parallel =
    ctx.parallelPages &&
    bridge &&
    ctx.engineMode !== "managed-cli" &&
    parallelPageScopeAllowed(ctx)
      ? new ParallelPages(
          ctx,
          createAdapter(
            adapterConfig,
            requestBudget.transport(options.fetchImpl, "worker"),
          ),
          requestBudget,
          options.onEvent,
          bridge.openPageDraftAttempt,
        )
      : undefined;
  const executor = new HarnessCanvasToolExecutor(
    ctx,
    {
      ...options,
      onEvent: parallel?.onEvent ?? options.onEvent,
      adapterConfig,
      bridge,
      capabilities,
      enableScopePlan,
      deterministicQa: options.deterministicQa ?? runDeterministicArtboardQa,
    },
    skills,
  );
  if (bridge && !ctx.resumeDesignPlan)
    await seedConfirmedScope(executor, ctx.confirmedScope, options.signal);
  const prompt = buildHarnessSystemPrompt({
    ctx,
    capabilities,
    skillCatalogPrompt: skills.buildTier1CatalogPrompt(),
    preloadedSkills: skills.preloadedSkills,
    enableScopePlan,
    supportsClientBridge: !!bridge,
    emptyArtboards: emptyArtboards(ctx.document),
    resumeDesignPlan: executor.planManager.plan,
  });
  const messages: AdapterMessage[] = [
    {
      role: "system",
      text: [
        prompt.fullPrompt,
        ctx.resumeDesignPlan
          ? "Continue the existing plan using its screen keys and bound artboard IDs."
          : "For a request for two or more screens, call set_design_plan FIRST. Use each screen key as create_artboard refId. Build and finish every screen, including details and overlays, and connect the intended flows with wire_prototype before summarizing.",
        ...(parallel ? [parallel.instructions] : []),
        "Prefer resolve_icon (style color-badge for colorful King Kong / festival icons) and resolve_visual_asset with precise Chinese or English subjects. Use returned assets instead of guessing URLs.",
        "finish_artboard runs L1 deterministic QA and, when available, independent L2 screenshot review. Immediately fix returned P0 issues with targeted append_html_section(..., replaceNodeId), resolve_visual_asset, or mutate_nodes, then finish again.",
      ].join("\n"),
    },
    ...(ctx.history ?? []).filter((t) => t.text.trim()),
    {
      role: "user",
      text: [
        ctx.prompt,
        ctx.mentions
          ?.map((m) => "@" + m.label + " (" + m.kind + " " + m.id + ")")
          .join("\n"),
        ctx.recalledEpisodes?.length &&
          "Recalled episodes (reference):\n" +
            ctx.recalledEpisodes
              .map((ep) =>
                JSON.stringify({
                  id: ep.id,
                  title: ep.title,
                  summary: ep.summary.replace(/\s+/g, " ").trim().slice(0, 400),
                  decisions: ep.decisions,
                }),
              )
              .join("\n"),
        ctx.explorationCount === 3 && "请在同一提案中生成三个不同方向的画板。",
      ]
        .filter(Boolean)
        .join("\n"),
      images: ctx.attachments,
    },
  ];
  for (const skill of skills.preloadedSkills)
    options.onEvent?.({
      type: "skill_activated",
      skillId: skill.id,
      skillName: skill.name,
      tier: 2,
    });
  let result;
  try {
    // A resumed turn can already have a checked reference screen. Avoid a
    // coordinator round trip just to discover which screens can be drafted.
    if (parallel && ctx.resumeDesignPlan) {
      const receipt = await parallel.run(
        executor,
        0,
        options.signal,
        options.idleTimeoutMs,
      );
      if (receipt) messages.push({ role: "user", text: receipt });
    }
    result = await runHarnessAgentLoop({
      adapter,
      executor,
      messages,
      capabilities,
      signal: options.signal,
      evaluateCompletionGate: (response) => {
        if (
          response?.finishReason === "[DONE]" ||
          (options.useAiSdk === false && !response?.finishReason)
        )
          executor.acknowledgeLegacySectionEdit();
        const gate = executor.evaluateCompletionGate();
        const remaining = missingDeliverable(executor, requiredPageCount);
        if (gate.allowStop && remaining)
          return { allowStop: false, reminderMessage: remaining };
        return gate;
      },
      checkpoint: bridge ? () => deliveryCheckpoint(executor) : undefined,
      requestBudget,
      afterToolBatch: parallel
        ? (step, signal) =>
            parallel.run(executor, step, signal, options.idleTimeoutMs)
        : undefined,
      getMaxSteps: () =>
        executor.planManager.computeDynamicStepBudget({
          hasSelection: hasSelection && !selectedIsEmptyRoot,
          explorationCount: ctx.explorationCount,
          baseMaxSteps: options.maxSteps,
        }),
      idleTimeoutMs: options.idleTimeoutMs,
      sessionSummary: ctx.sessionSummary,
      forceCompact: ctx.forceCompact,
      onEvent: options.onEvent,
    });
  } catch (error) {
    if (
      !executor.hasCanvasProgress() &&
      error instanceof AdapterHttpError &&
      error.status === 400 &&
      !options.signal.aborted
    )
      return runStructuredFallback();
    throw error;
  }
  const directApplied = executor.hasCanvasProgress();
  const proposal = executor.latestLegacyProposal;
  const htmlDraft =
    !bridge || !directApplied ? executor.latestLegacyHtmlDraft : undefined;
  const scope = executor.latestScopeProposal;
  const completedProposal =
    result.stoppedReason === "completed" && !directApplied;
  return {
    ...result,
    modelRequests: requestBudget.used,
    mode: scope
      ? "clarify"
      : directApplied
        ? executor.createdRootIds.length
          ? "generate"
          : "edit"
        : htmlDraft
          ? "generate"
          : (proposal?.mode ?? "answer"),
    reply:
      scope?.reply ??
      ((completedProposal && (htmlDraft?.reply || proposal?.reply)) ||
        result.reply),
    summary:
      scope?.scopeProposal.summary ??
      ((completedProposal && (htmlDraft?.summary || proposal?.summary)) ||
        result.summary),
    directApplied,
    createdRootIds: executor.createdRootIds.length
      ? executor.createdRootIds
      : (proposal?.createdRootIds ?? []),
    stats: directApplied ? executor.stats : (proposal?.stats ?? executor.stats),
    nodeLedger: executor.nodeLedger,
    designPlan: executor.planManager.plan,
    qaReports: executor.qaReports,
    toolTrace: executor.toolTrace,
    activatedSkills: [...skills.activatedSkills],
    scopeProposal: scope?.scopeProposal,
    htmlDraft,
    transaction: directApplied ? undefined : proposal?.transaction,
    diagnostics: proposal?.diagnostics,
    targetLibraryId: ctx.targetLibraryId ?? ctx.confirmedScope?.targetLibraryId,
    routeInfo,
    modelUsed: model,
    providerId: options.adapterConfig.providerId,
    providerName: options.providerName,
    capabilities,
    recalledEpisodeIds: executor.recalledEpisodeIds,
  };
}
