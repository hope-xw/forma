import {
  type ChangeEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronRight,
  Crop,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import type { EditorController } from "./useEditor";
import type { DesignNode } from "../domain/document";
import { instanceAncestor, isLocked } from "../domain/tree";
import { readImage } from "../infrastructure/image-import";
import { useInspectorPreview } from "./GradientEditor";
import type { Operation } from "../domain/commands";
import {
  ImageStudioSection,
  type ImageStudioAction,
} from "./ImageStudioSection";
import {
  editImageStudio,
  generateImageStudio,
  hasConfiguredImageHint,
  openImageConfigModal,
  type ImageGenerationInput,
  type ImagePipelineResult,
} from "./agent-client";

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

async function ensurePngDataUrl(dataUrl: string): Promise<string> {
  const isPng = /^data:image\/png;base64,/i.test(dataUrl);
  if (typeof document === "undefined" || typeof Image === "undefined") {
    if (isPng) return dataUrl;
    throw new Error("当前环境不支持转换非 PNG 图像，请先转换为 PNG 后重试");
  }
  const canvas = document.createElement("canvas");
  const probeCtx =
    typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (!probeCtx) {
    if (isPng) return dataUrl;
    throw new Error("无法创建 2D 画布上下文以转换 PNG");
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("无法解码当前图像以执行抠图"));
    el.src = dataUrl;
  });
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error("当前图像尺寸无效，无法执行抠图");
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") ?? probeCtx;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/png");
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

function useImageImport(e: EditorController, nodeId: string) {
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
export function ImageFillTrigger({
  editor: e,
  node,
}: {
  editor: EditorController;
  node: DesignNode;
}) {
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
  return (
    <>
      <button
        type="button"
        className={`icon-btn icon-btn-sm ${hasImage ? "active" : ""}`}
        disabled={locked}
        title={hasImage ? "更换图像填充" : "添加图像填充"}
        aria-label="选择图像"
        data-tip={hasImage ? "更换图像填充" : "添加图像填充"}
        data-tip-desc="上传 PNG / JPG / WebP 作为图层图像填充"
        data-tip-side="left"
        onClick={() => input.current?.click()}
      >
        <ImagePlus size={13} />
      </button>
      <input
        ref={input}
        type="file"
        disabled={locked}
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={chooseImage}
      />
    </>
  );
}

export function ImageInspector({
  editor: e,
  node,
  hideWhenEmpty = false,
  forceShowStudio = false,
}: {
  editor: EditorController;
  node: DesignNode;
  hideWhenEmpty?: boolean;
  forceShowStudio?: boolean;
}) {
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
  const [studioError, setStudioError] = useState("");
  const [studioNote, setStudioNote] = useState("");
  const studioGenRef = useRef(0);
  const studioAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setConfigured(hasConfiguredImageHint());
    if (typeof window === "undefined") return;
    const onConfigChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ configured?: boolean }>).detail;
      if (typeof detail?.configured === "boolean") {
        setConfigured(detail.configured);
      } else {
        setConfigured(hasConfiguredImageHint());
      }
    };
    window.addEventListener("forma:image-config-changed", onConfigChanged);
    return () => {
      window.removeEventListener("forma:image-config-changed", onConfigChanged);
    };
  }, []);

  useLayoutEffect(() => {
    studioGenRef.current++;
    studioAbortRef.current?.abort();
    studioAbortRef.current = null;
    setStudioBusy(false);
    setActiveAction(null);
    setStudioError("");
    setStudioNote("");
    return () => {
      studioGenRef.current++;
      studioAbortRef.current?.abort();
      studioAbortRef.current = null;
    };
  }, [e.doc.id, node.id]);

  const fill = node.image,
    asset = fill && e.doc.images?.[fill.assetId];
  const hasImage = Boolean(fill && asset);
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
    setStudioError("");
    setStudioNote("");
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
      setStudioNote(res.note || defaultNote);
    } catch (error) {
      if (isCurrent()) {
        setStudioError(
          error instanceof Error ? error.message : "图像处理失败，请重试",
        );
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
  return (
    <fieldset className="image-inspector">
      <div className="section-title">
        图像填充
        <div>
          {!hideWhenEmpty && (
            <button
              disabled={disabled}
              title="选择图像"
              aria-label="选择图像"
              data-tip="选择图像"
              onClick={() => input.current?.click()}
            >
              <ImagePlus size={14} />
            </button>
          )}
          {fill && fill.fit !== "tile" && (
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              disabled={disabled}
              aria-label="在画布裁切"
              data-tip="在画布裁切"
              data-tip-desc="拖动图像调整焦点，拖右下角改变倍率，Enter 完成"
              aria-pressed={e.cropping === node.id}
              onClick={() => {
                if (disabled || e.previewRef?.current) return;
                e.setTool("select");
                e.setEditing(null);
                e.setCropping(e.cropping === node.id ? null : node.id);
              }}
            >
              <Crop size={14} />
            </button>
          )}
          {fill && (
            <button
              disabled={disabled}
              title="移除图像"
              aria-label="移除图像"
              data-tip="移除图像"
              onClick={() => update({ image: undefined })}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
      {!hideWhenEmpty && (
        <input
          ref={input}
          disabled={disabled}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={chooseImage}
        />
      )}
      {fill && asset && (
        <>
          <div className="image-meta">
            <img src={asset.data} alt="" />
            <span title={asset.width + " × " + asset.height}>{asset.name}</span>
            <select
              disabled={disabled}
              aria-label="图像适配"
              value={fill.fit}
              onChange={(ev) =>
                update({
                  image: { ...fill, fit: ev.target.value as typeof fill.fit },
                })
              }
            >
              <option value="cover">填充</option>
              <option value="contain">适应</option>
              <option value="fill">拉伸</option>
              <option value="tile">平铺</option>
            </select>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              title="顺时针旋转 90°"
              disabled={disabled}
              aria-label="顺时针旋转 90°"
              data-tip="顺时针旋转 90°"
              data-tip-desc="将图像填充顺时针旋转 90°"
              data-tip-side="left"
              onClick={() => {
                const cur =
                  ((Math.round(fill.rotation ?? 0) % 360) + 360) % 360;
                const next = (cur + 90) % 360;
                update({
                  image: {
                    ...fill,
                    rotation: next === 0 ? undefined : next,
                  },
                });
              }}
              style={{
                width: "auto",
                padding: "0 5px",
                gap: 3,
                fontSize: 10,
                fontVariantNumeric: "tabular-nums",
                flexShrink: 0,
              }}
            >
              <RotateCw size={12} />
              <span>
                {((Math.round(fill.rotation ?? 0) % 360) + 360) % 360}°
              </span>
            </button>
          </div>
          <div className="image-crop">
            {(
              ["x", "y", fill.fit === "tile" ? "tileScale" : "zoom"] as const
            ).map((k, i) => {
              const scale = i === 2;
              return (
                <ImageNumber
                  disabled={disabled}
                  key={k}
                  label={
                    [
                      "水平焦点",
                      "垂直焦点",
                      fill.fit === "tile" ? "图块倍率" : "裁切倍率",
                    ][i]
                  }
                  prefix={["X", "Y", "×"][i]}
                  value={fill[k] ?? 1}
                  min={scale ? (k === "tileScale" ? 0.1 : 1) : 0}
                  max={scale ? 8 : 100}
                  step={0.1}
                  commit={(n) => update({ image: { ...fill, [k]: n } })}
                />
              );
            })}
          </div>
          <details className="advanced-properties image-adjustments">
            <summary>图像调色</summary>
            <div className="image-adjustment-fields">
              <ImageNumber
                disabled={disabled}
                label="图像不透明度"
                prefix="不透明度"
                value={Math.round((fill.opacity ?? 1) * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                commit={(value) =>
                  update({
                    image: {
                      ...fill,
                      opacity: value === 100 ? undefined : value / 100,
                    },
                  })
                }
              />
              {(["brightness", "contrast", "saturation"] as const).map(
                (key, i) => (
                  <ImageNumber
                    disabled={disabled}
                    key={key}
                    label={["亮度", "对比度", "饱和度"][i]}
                    prefix={["亮度", "对比度", "饱和度"][i]}
                    value={Math.round((fill[key] ?? 1) * 100)}
                    min={0}
                    max={200}
                    step={1}
                    suffix="%"
                    commit={(n) =>
                      update({
                        image: {
                          ...fill,
                          [key]: n === 100 ? undefined : n / 100,
                        },
                      })
                    }
                  />
                ),
              )}
              <button
                className="icon-btn icon-btn-sm"
                title="重置图像调色"
                aria-label="重置图像调色"
                data-tip="重置图像调色"
                data-tip-desc="恢复默认亮度、对比度、饱和度、高级调色与旋转角度"
                disabled={
                  disabled ||
                  ([fill.brightness, fill.contrast, fill.saturation].every(
                    (v) => (v ?? 1) === 1,
                  ) &&
                    [
                      fill.exposure,
                      fill.temperature,
                      fill.tint,
                      fill.highlights,
                      fill.shadows,
                      fill.rotation,
                    ].every((v) => !v))
                }
                onClick={() =>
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
                      rotation: undefined,
                    },
                  })
                }
              >
                <RotateCcw size={13} />
              </button>
            </div>
            <div className="advanced-properties" style={{ marginTop: 6 }}>
              <button
                type="button"
                aria-expanded={advancedOpen}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "2px 0",
                  fontSize: 11,
                  color: "var(--text-secondary)",
                  background: "transparent",
                }}
                onClick={() => setAdvancedOpen((v) => !v)}
              >
                <ChevronRight
                  size={12}
                  style={{
                    transform: advancedOpen ? "rotate(90deg)" : "none",
                    transition: "transform 120ms ease",
                  }}
                />
                <span>高级调色</span>
              </button>
              {advancedOpen && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    marginTop: 6,
                  }}
                >
                  {(
                    [
                      ["exposure", "曝光"],
                      ["temperature", "色温"],
                      ["tint", "色调"],
                      ["highlights", "高光"],
                      ["shadows", "阴影"],
                    ] as const
                  ).map(([key, label]) => {
                    const pct = Math.round((fill[key] ?? 0) * 100);
                    return (
                      <label
                        key={key}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "36px 1fr 38px",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 11,
                        }}
                      >
                        <span style={{ color: "var(--text-secondary)" }}>
                          {label}
                        </span>
                        <input
                          disabled={disabled}
                          type="range"
                          aria-label={label}
                          min={-100}
                          max={100}
                          step={1}
                          value={pct}
                          onPointerDown={(ev) =>
                            ev.currentTarget.setPointerCapture(ev.pointerId)
                          }
                          onPointerUp={finishAdjustment}
                          onPointerCancel={cancelAdjustment}
                          onLostPointerCapture={cancelAdjustment}
                          onBlur={finishAdjustment}
                          onKeyUp={(ev) => {
                            if (
                              [
                                "ArrowLeft",
                                "ArrowRight",
                                "ArrowDown",
                                "ArrowUp",
                                "Home",
                                "End",
                                "PageUp",
                                "PageDown",
                              ].includes(ev.key)
                            )
                              finishAdjustment();
                          }}
                          onKeyDown={(ev) => {
                            if (ev.key === "Escape") {
                              ev.preventDefault();
                              ev.stopPropagation();
                              cancelAdjustment();
                            }
                          }}
                          onChange={(ev) => {
                            if (locked || preview.blocked) return;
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
                          }}
                        />
                        <span
                          style={{
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                            color: "var(--text-muted)",
                          }}
                        >
                          {pct > 0 ? `+${pct}%` : `${pct}%`}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </details>
        </>
      )}
      {showStudio && (
        <ImageStudioSection
          hasImage={hasImage}
          disabled={disabled}
          configured={configured}
          busy={studioBusy}
          activeAction={activeAction}
          error={studioError || undefined}
          lastNote={studioNote || undefined}
          onGenerate={(prompt, aspectRatio) => {
            void runStudioAction("generate", (signal) =>
              generateImageStudio(
                {
                  prompt,
                  aspectRatio: normalizeAspectRatio(aspectRatio),
                },
                signal,
              ),
            );
          }}
          onReplaceBg={(prompt) => {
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
          }}
          onRemoveBg={() => {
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
          }}
          onOpenConfig={openImageConfigModal}
        />
      )}
    </fieldset>
  );
}

function ImageNumber({
  disabled,
  label,
  prefix,
  value,
  min,
  max,
  step,
  suffix,
  commit,
}: {
  label: string;
  disabled: boolean;
  prefix: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  commit: (value: number) => void;
}) {
  return (
    <label className="property-field" data-tip={label}>
      <span>{prefix}</span>
      <input
        type="number"
        aria-label={label}
        disabled={disabled}
        key={value}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        onBlur={(ev) => {
          const el = ev.currentTarget,
            next = el.valueAsNumber;
          if (!el.validity.valid || !Number.isFinite(next))
            el.value = String(value);
          else if (next !== value) commit(next);
        }}
        onKeyDown={(ev) => {
          if (ev.nativeEvent.isComposing) return;
          if (ev.key === "Enter") ev.currentTarget.blur();
          if (ev.key === "Escape") {
            ev.currentTarget.value = String(value);
            ev.currentTarget.blur();
            ev.stopPropagation();
          }
        }}
      />
      {suffix && <small>{suffix}</small>}
    </label>
  );
}
