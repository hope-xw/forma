import { useEditorPort } from "./useEditorPort";
import { useRangeGesture } from "./useRangeGesture";
import {
  type ChangeEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { EditorController } from "./useEditor";
import type { DesignNode } from "../domain/document";
import { instanceAncestor, isLocked } from "../domain/tree";
import { useInspectorPreview } from "./useGradientEditor";
import type { Operation } from "../domain/commands";
import type { ImageStudioAction } from "./agent/models";
import type {
  ImageGenerationInput,
  ImagePipelineResult,
} from "../application/ports/agent";

const VALID_ASPECT_RATIOS = new Set<string>([
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
]);

function normalizeAspectRatio(
  raw: string,
): ImageGenerationInput["aspectRatio"] | undefined {
  return VALID_ASPECT_RATIOS.has(raw)
    ? (raw as NonNullable<ImageGenerationInput["aspectRatio"]>)
    : undefined;
}

const pendingImports = new WeakMap<
  EditorController["historyRef"],
  Map<string, object>
>();

function claimLayerImageOp(
  historyRef: EditorController["historyRef"],
  nodeId: string,
): { token: object; requests: Map<string, object> } {
  const requests = pendingImports.get(historyRef) ?? new Map<string, object>();
  pendingImports.set(historyRef, requests);
  const token = {};
  requests.set(nodeId, token);
  return { token, requests };
}

export function useImageImport(e: EditorController, nodeId: string) {
  const { readImage } = useEditorPort("assets");

  const requestGenRef = useRef(0);
  useLayoutEffect(
    () => () => {
      requestGenRef.current++;
    },
    [e.doc.id, nodeId],
  );
  return async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.currentTarget.files?.[0];
    ev.currentTarget.value = "";
    if (
      !file ||
      e.previewRef?.current ||
      isLocked(e.doc, nodeId) ||
      instanceAncestor(e.doc, nodeId)
    )
      return;
    const generation = ++requestGenRef.current;
    // Header, body pickers, and AI Studio edits share the latest per-layer request token.
    const { token, requests } = claimLayerImageOp(e.historyRef, nodeId);
    const docId = e.committed.id;
    const lifetime = e.getCurrentLifetimeToken?.();
    const epoch = e.getCurrentDocumentEpoch?.();
    function isCurrent() {
      const doc = e.historyRef.current.present;
      return (
        requestGenRef.current === generation &&
        requests.get(nodeId) === token &&
        doc.id === docId &&
        e.getCurrentLifetimeToken?.() === lifetime &&
        e.getCurrentDocumentEpoch?.() === epoch &&
        !e.previewRef?.current &&
        doc.nodes.some((n) => n.id === nodeId) &&
        !isLocked(doc, nodeId) &&
        !instanceAncestor(doc, nodeId)
      );
    }
    try {
      const { id, image } = await readImage(file);
      if (!isCurrent()) return;
      e.apply([
        { type: "putImage", id, image },
        {
          type: "update",
          id: nodeId,
          patch: {
            image: { assetId: id, fit: "cover", zoom: 1, x: 50, y: 50 },
          },
        },
      ]);
    } catch (error) {
      if (isCurrent())
        e.setError(error instanceof Error ? error.message : String(error));
    } finally {
      if (requests.get(nodeId) === token) requests.delete(nodeId);
    }
  };
}

export type ImageFillTriggerProps = {
  editor: EditorController;
  node: DesignNode;
};
export function useImageFillTrigger({
  editor: e,
  node,
}: ImageFillTriggerProps) {
  const chooseImage = useImageImport(e, node.id);
  const input = useRef<HTMLInputElement>(null);
  const previewBlocked = Boolean(
    e.previewRef?.current && e.doc !== e.committed,
  );
  const locked =
    previewBlocked ||
    isLocked(e.doc, node.id) ||
    Boolean(instanceAncestor(e.doc, node.id));
  const hasImage = Boolean(node.image && e.doc.images?.[node.image.assetId]);
  return { chooseImage, input, locked, hasImage };
}

export type ImageInspectorProps = {
  editor: EditorController;
  node: DesignNode;
  hideWhenEmpty?: boolean;
  forceShowStudio?: boolean;
};
export function useImageInspector({
  editor: e,
  node,
  hideWhenEmpty = false,
  forceShowStudio = false,
}: ImageInspectorProps) {
  const {
    hasConfiguredImageHint,
    onImageConfiguration,
    generateImageStudio,
    editImageStudio,
  } = useEditorPort("agent");
  const { ensurePngDataUrl } = useEditorPort("assets");
  const { openImageConfigModal } = useEditorPort("host");
  const configureImages = () => openImageConfigModal();

  const chooseImage = useImageImport(e, node.id);
  const input = useRef<HTMLInputElement>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [configured, setConfigured] = useState<boolean>(() =>
    hasConfiguredImageHint(),
  );
  const [studioBusy, setStudioBusy] = useState(false);
  const [activeAction, setActiveAction] = useState<ImageStudioAction | null>(
    null,
  );
  const [studioFeedback, setStudioFeedback] = useState<{
    assetId: string | undefined;
    note?: string;
    error?: string;
  }>();
  const studioGenRef = useRef(0);
  const studioAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setConfigured(hasConfiguredImageHint());
    return onImageConfiguration(setConfigured);
  }, []);

  useLayoutEffect(() => {
    studioGenRef.current++;
    studioAbortRef.current?.abort();
    studioAbortRef.current = null;
    setStudioBusy(false);
    setActiveAction(null);
    setStudioFeedback(undefined);
    return () => {
      studioGenRef.current++;
      studioAbortRef.current?.abort();
      studioAbortRef.current = null;
    };
  }, [e.doc.id, node.id]);

  const fill = node.image,
    asset = fill && e.doc.images?.[fill.assetId];
  const hasImage = Boolean(fill && asset);
  // A replacement or undo can keep this inspector mounted on the same layer.
  useLayoutEffect(() => {
    setStudioFeedback((current) =>
      current?.assetId === fill?.assetId ? current : undefined,
    );
  }, [fill?.assetId]);
  const preview = useInspectorPreview(
    e,
    JSON.stringify([e.doc.id, node.id, fill?.assetId, advancedOpen]),
  );
  const locked =
    isLocked(e.doc, node.id) || Boolean(instanceAncestor(e.doc, node.id));
  const pending = useRef<Operation | null>(null);
  const cancelAdjustment = () => {
    pending.current = null;
    preview.cancel();
  };
  const finishAdjustment = () => {
    const operation = pending.current;
    pending.current = null;
    if (operation && !locked && preview.owns())
      e.attempt(() => preview.apply([operation]));
  };
  const adjustmentGesture = useRangeGesture(finishAdjustment, cancelAdjustment);
  const disabled = locked || preview.blocked;
  function update(patch: Partial<DesignNode>) {
    if (!disabled && !e.previewRef?.current) e.update(patch);
  }

  async function runStudioAction(
    action: ImageStudioAction,
    task: (signal: AbortSignal) => Promise<ImagePipelineResult>,
    sourceAssetId?: string,
  ) {
    if (
      studioBusy ||
      disabled ||
      e.previewRef?.current ||
      isLocked(e.doc, node.id) ||
      instanceAncestor(e.doc, node.id)
    ) {
      return;
    }
    const generation = ++studioGenRef.current;
    studioAbortRef.current?.abort();
    const controller = new AbortController();
    studioAbortRef.current = controller;
    const docId = e.committed.id;
    const targetNodeId = node.id;
    const { token, requests } = claimLayerImageOp(e.historyRef, targetNodeId);
    const lifetime = e.getCurrentLifetimeToken?.();
    const epoch = e.getCurrentDocumentEpoch?.();
    const isCurrent = () => {
      const doc = e.historyRef.current.present;
      const liveNode = doc.nodes.find((n) => n.id === targetNodeId);
      if (!liveNode) return false;
      if (
        sourceAssetId !== undefined &&
        liveNode.image?.assetId !== sourceAssetId
      ) {
        return false;
      }
      return (
        !controller.signal.aborted &&
        studioGenRef.current === generation &&
        requests.get(targetNodeId) === token &&
        doc.id === docId &&
        e.getCurrentLifetimeToken?.() === lifetime &&
        e.getCurrentDocumentEpoch?.() === epoch &&
        !e.previewRef?.current &&
        !isLocked(doc, targetNodeId) &&
        !instanceAncestor(doc, targetNodeId)
      );
    };
    setStudioBusy(true);
    setActiveAction(action);
    setStudioFeedback(undefined);
    try {
      const res = await task(controller.signal);
      if (!isCurrent()) return;
      const liveNode = e.historyRef.current.present.nodes.find(
        (n) => n.id === targetNodeId,
      );
      const liveFill = liveNode?.image;
      if (
        !liveNode ||
        (sourceAssetId !== undefined && liveFill?.assetId !== sourceAssetId)
      ) {
        return;
      }
      e.apply([
        { type: "putImage", id: res.assetId, image: res.asset },
        {
          type: "update",
          id: targetNodeId,
          patch: {
            image: {
              ...(liveFill ?? { fit: "cover", zoom: 1, x: 50, y: 50 }),
              assetId: res.assetId,
            },
          },
        },
      ]);
      const defaultNote =
        res.engine === "local-alpha-matting"
          ? "已使用本机离线前景抠图"
          : action === "generate"
            ? "AI 图像已生成并填充到当前图层"
            : action === "replace_bg"
              ? "已替换当前图像背景"
              : "已完成去背抠图";
      setStudioFeedback({
        assetId: res.assetId,
        note: res.note || defaultNote,
      });
    } catch (error) {
      if (isCurrent()) {
        setStudioFeedback({
          assetId: fill?.assetId,
          error:
            error instanceof Error ? error.message : "图像处理失败，请重试",
        });
      }
    } finally {
      if (requests.get(targetNodeId) === token) {
        requests.delete(targetNodeId);
      }
      if (studioAbortRef.current === controller) {
        studioAbortRef.current = null;
      }
      if (studioGenRef.current === generation) {
        setStudioBusy(false);
        setActiveAction(null);
      }
    }
  }

  const showStudio = hasImage || forceShowStudio || !hideWhenEmpty;
  if (hideWhenEmpty && !hasImage && !forceShowStudio) return null;
  const adjustImage = (
    key: "tint" | "shadows" | "exposure" | "temperature" | "highlights",
    ev: React.ChangeEvent<HTMLInputElement>,
  ) => {
    if (!fill) return;

    if (locked || preview.blocked || adjustmentGesture.cancelled()) return;
    const v = ev.currentTarget.valueAsNumber;
    const operation: Operation = {
      type: "update",
      id: node.id,
      patch: {
        image: {
          ...fill,
          [key]: v === 0 ? undefined : v / 100,
        },
      },
    };
    e.attempt(() => {
      preview.apply([operation], true);
      if (preview.owns()) pending.current = operation;
    });
  };
  const generateImage = (prompt: string, aspectRatio: string) => {
    void runStudioAction("generate", (signal) =>
      generateImageStudio(
        {
          prompt,
          aspectRatio: normalizeAspectRatio(aspectRatio),
        },
        signal,
      ),
    );
  };
  const replaceBackground = (prompt: string) => {
    if (!fill || !asset) return;
    const sourceAssetId = fill.assetId;
    void runStudioAction(
      "replace_bg",
      (signal) =>
        editImageStudio(
          {
            mode: "replace_bg",
            prompt,
            imageDataUrl: asset.data,
          },
          signal,
        ),
      sourceAssetId,
    );
  };
  const removeBackground = () => {
    if (!fill || !asset) return;
    const sourceAssetId = fill.assetId;
    void runStudioAction(
      "remove_bg",
      async (signal) => {
        const imageDataUrl = await ensurePngDataUrl(asset.data);
        return editImageStudio(
          {
            mode: "remove_bg",
            imageDataUrl,
          },
          signal,
        );
      },
      sourceAssetId,
    );
  };
  const beginCropMode = () => {
    if (disabled || e.previewRef?.current) return;
    e.setTool("select");
    e.setEditing(null);
    e.setCropping(e.cropping === node.id ? null : node.id);
  };
  const rotateImage = () => {
    if (!fill) return;
    const cur = ((Math.round(fill.rotation ?? 0) % 360) + 360) % 360;
    const next = (cur + 90) % 360;
    update({
      image: {
        ...fill,
        rotation: next === 0 ? undefined : next,
      },
    });
  };
  const resetImageAdjustments = () =>
    fill &&
    update({
      image: {
        ...fill,
        brightness: undefined,
        contrast: undefined,
        saturation: undefined,
        exposure: undefined,
        temperature: undefined,
        tint: undefined,
        highlights: undefined,
        shadows: undefined,
      },
    });

  return {
    beginCropMode,
    rotateImage,
    resetImageAdjustments,
    e,
    node,
    hideWhenEmpty,
    configureImages,
    chooseImage,
    input,
    advancedOpen,
    setAdvancedOpen,
    configured,
    studioBusy,
    activeAction,
    studioFeedback,
    fill,
    asset,
    hasImage,
    adjustmentGesture,
    disabled,
    update,
    showStudio,
    adjustImage,
    generateImage,
    replaceBackground,
    removeBackground,
  };
}
