import { FileColorContext } from "./color-context";
import {
  useContext,
  useMemo,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { liquidGlassFor } from "../domain/liquid-glass";
import { variantPreview } from "../domain/library";
import type {
  ComponentLibrary,
  ComponentVariant,
} from "../domain/library-schema";
import { CanvasNode } from "./CanvasNode";
import { hasGlass, useGlassStage } from "./useAssetPreview";
export { hasGlass } from "./useAssetPreview";
export function AssetPreview({
  variant,
  images,
  designSystem,
  large = false,
  page = false,
  compact = false,
  scale: previewScale,
}: {
  variant: ComponentVariant;
  images?: ComponentLibrary["images"];
  designSystem?: ComponentLibrary["designSystem"];
  large?: boolean;
  page?: boolean;
  compact?: boolean;
  scale?: number;
}) {
  const colorProfile = useContext(FileColorContext);
  const [held, setHeld] = useState<ComponentVariant | null>(null);
  const comparing = held === variant && large;
  const doc = useMemo(() => {
    const preview = variantPreview(variant);
    if (comparing) {
      // Hide only the optical pass, retaining the same base fills and
      // ordinary backdrop blur. The inserted variant is always untouched.
      preview.nodes = preview.nodes.map((node) => {
        const lens = liquidGlassFor(node, preview);
        return lens?.visible
          ? {
              ...node,
              style: {
                ...node.style,
                liquidGlass: { ...lens, visible: false },
              },
            }
          : node;
      });
    }
    return { ...preview, images, designSystem, colorProfile };
  }, [variant, comparing, images, designSystem, colorProfile]);
  const root = doc.nodes.find((n) => n.parentId === null)!;
  const scale =
    previewScale ??
    Math.min(
      large ? 1 : compact ? 0.56 : 0.68,
      (large ? 560 : compact ? 90 : 212) / root.style.width,
      (large ? 420 : compact ? 62 : page ? 158 : 108) / root.style.height,
    );
  const glass = !page && previewScale === undefined && hasGlass(variant);
  const tone = variant.properties.Appearance === "Dark" ? "dark" : "light";
  const art = (
    <div
      style={{
        width: root.style.width * scale,
        height: root.style.height * scale,
      }}
    >
      <div
        data-forma-viewport=""
        style={{
          position: "relative",
          width: root.style.width,
          height: root.style.height,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <CanvasNode node={root} document={doc} selection={[]} editing={null} />
      </div>
    </div>
  );
  if (glass && large)
    return (
      <GlassStage
        tone={tone}
        comparing={comparing}
        compare={(active) => setHeld(active ? variant : null)}
      >
        {art}
      </GlassStage>
    );
  return (
    <div
      className={`asset-preview ${large ? "large" : ""}`}
      data-glass-stage={glass ? tone : undefined}
    >
      {glass && <span aria-hidden="true" className="glass-artwork" />}
      {art}
    </div>
  );
}

/** Only the preview backdrop moves. Its colors and position never enter the
 * variant, the user's undo stack or the document being edited. */
function GlassStage({
  children,
  tone,
  comparing,
  compare,
}: {
  children: ReactNode;
  tone: "light" | "dark";
  comparing: boolean;
  compare: (active: boolean) => void;
}) {
  const {
    pattern,
    offset,
    draggable,
    backgroundEvents,
    compareEvents,
    selectPattern,
  } = useGlassStage(compare);
  return (
    <div className="glass-demo">
      <div
        className="asset-preview large"
        data-glass-stage={tone}
        data-pattern={pattern}
        style={{ "--glass-offset": offset * 0.16 + "%" } as CSSProperties}
        role={draggable ? "slider" : undefined}
        tabIndex={draggable ? 0 : undefined}
        aria-label={draggable ? "玻璃背景位置" : undefined}
        aria-valuemin={draggable ? -100 : undefined}
        aria-valuemax={draggable ? 100 : undefined}
        aria-valuenow={draggable ? offset : undefined}
        {...backgroundEvents}
      >
        <span aria-hidden="true" className="glass-artwork" />
        {children}
      </div>
      <div className="glass-choices" role="group" aria-label="玻璃预览背景">
        <span>{draggable ? "左右拖动背景" : "预览背景"}</span>
        {(
          [
            ["surf", "流光"],
            ["lines", "条纹"],
            ["plain", "纯色"],
          ] as const
        ).map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={pattern === id}
            onClick={() => selectPattern(id)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="glass-compare"
          aria-pressed={comparing}
          data-tip="按住对比"
          data-tip-kbd="Space"
          data-tip-desc="暂时隐藏玻璃效果，松开恢复。插入的组件保留玻璃材质。"
          {...compareEvents}
        >
          按住对比
        </button>
      </div>
    </div>
  );
}
