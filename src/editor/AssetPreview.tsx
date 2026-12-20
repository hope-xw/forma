import { FileColorContext } from "./ColorProfileDialog";
import {
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { liquidGlassFor, supportsLiquidGlass } from "../domain/liquid-glass";
import { variantPreview } from "../domain/library";
import type {
  ComponentLibrary,
  ComponentVariant,
} from "../domain/library-schema";
import { CanvasNode } from "./CanvasNode";
export function hasGlass(variant: ComponentVariant) {
  // Component snapshots from the earlier mobile library only carry the blur.
  const legacy = variant.nodes.some(
    (n) => n.id === "root" && n.variableModes?.["mobile-appearance"],
  );
  return variant.nodes.some(
    (n) =>
      (n.style.liquidGlass?.visible ?? (legacy && n.style.backdropBlur)) &&
      supportsLiquidGlass(n),
  );
}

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
  const [pattern, setPattern] = useState("surf");
  const [offset, setOffset] = useState(0);
  const anchor = useRef({ clientX: 0, offset: 0 });
  const move = (x: number) =>
    setOffset(Math.max(-100, Math.min(100, Math.round(x))));
  const draggable = pattern !== "plain";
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
        onPointerDown={(e) => {
          if (!draggable || e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          anchor.current = { clientX: e.clientX, offset };
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const start = anchor.current;
          move(
            start.offset +
              ((e.clientX - start.clientX) * 400) / e.currentTarget.clientWidth,
          );
        }}
        onDoubleClick={() => move(0)}
        onKeyDown={(e) => {
          const steps: Record<string, number> = {
            ArrowLeft: offset - 10,
            ArrowDown: offset - 10,
            ArrowUp: offset + 10,
            ArrowRight: offset + 10,
            Home: -100,
            End: 100,
          };
          if (!Object.hasOwn(steps, e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          move(steps[e.key]);
        }}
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
            onClick={() => {
              setPattern(id);
              move(0);
            }}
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
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            compare(true);
          }}
          onPointerUp={() => compare(false)}
          onLostPointerCapture={() => compare(false)}
          onPointerCancel={() => compare(false)}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            e.stopPropagation();
            compare(true);
          }}
          onKeyUp={(e) => {
            if (e.key === " " || e.key === "Enter") compare(false);
          }}
          onBlur={() => compare(false)}
        >
          按住对比
        </button>
      </div>
    </div>
  );
}
