import { useMemo, type CSSProperties } from "react";
import {
  DesignNodeView,
  InteractionContext,
  type DesignAction,
  type RuntimeNode,
} from "./FormaRuntime";
import {
  usePrototypePlayer,
  type Motion,
  type PrototypePlayerProps,
} from "./usePrototypePlayer";
export {
  observedNavigation,
  resolvePlayerControls,
  type PrototypePlayerProps,
  type NavigationHop,
} from "./usePrototypePlayer";
export interface SmartAnimateMatch {
  name: string;
  fromId: string;
  toId: string;
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  fromOpacity: number;
  toOpacity: number;
}

function parseLength(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

interface NodeSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

function collectSnapshots(root: RuntimeNode): NodeSnapshot[] {
  const result: NodeSnapshot[] = [];
  const walk = (node: RuntimeNode, ox: number, oy: number) => {
    for (const child of node.children) {
      const x = ox + parseLength(child.style.left, 0);
      const y = oy + parseLength(child.style.top, 0);
      const width = child.geometry?.width ?? parseLength(child.style.width, 0);
      const height =
        child.geometry?.height ?? parseLength(child.style.height, 0);
      const opacity =
        typeof child.style.opacity === "number" ? child.style.opacity : 1;
      result.push({
        id: child.id,
        name: child.name,
        x,
        y,
        width,
        height,
        opacity,
      });
      walk(child, x, y);
    }
  };
  walk(root, 0, 0);
  return result;
}

/**
 * Match descendants by layer name between source and target screens and compute
 * FLIP interpolation deltas for Figma-style Smart Animate transitions.
 */
export function computeSmartAnimateMatches(
  fromScreen: RuntimeNode,
  toScreen: RuntimeNode,
): Map<string, SmartAnimateMatch> {
  const fromByName = new Map<string, NodeSnapshot>();
  for (const snap of collectSnapshots(fromScreen)) {
    if (!fromByName.has(snap.name)) fromByName.set(snap.name, snap);
  }
  const matches = new Map<string, SmartAnimateMatch>();
  for (const toSnap of collectSnapshots(toScreen)) {
    const fromSnap = fromByName.get(toSnap.name);
    if (!fromSnap) continue;
    const scaleX =
      toSnap.width > 0 && fromSnap.width > 0
        ? fromSnap.width / toSnap.width
        : 1;
    const scaleY =
      toSnap.height > 0 && fromSnap.height > 0
        ? fromSnap.height / toSnap.height
        : 1;
    matches.set(toSnap.id, {
      name: toSnap.name,
      fromId: fromSnap.id,
      toId: toSnap.id,
      dx: fromSnap.x - toSnap.x,
      dy: fromSnap.y - toSnap.y,
      scaleX,
      scaleY,
      fromOpacity: fromSnap.opacity,
      toOpacity: toSnap.opacity,
    });
  }
  return matches;
}

function applySmartAnimateTree(
  screen: RuntimeNode,
  matches: ReadonlyMap<string, SmartAnimateMatch>,
  duration: number,
  easing: string,
  role: "enter" | "exit",
): RuntimeNode {
  if (role === "exit") {
    const matchedFromIds = new Set(
      Array.from(matches.values(), (m) => m.fromId),
    );
    const hideMatched = (node: RuntimeNode): RuntimeNode => ({
      ...node,
      style: matchedFromIds.has(node.id)
        ? { ...node.style, opacity: 0 }
        : node.style,
      children: node.children.map(hideMatched),
    });
    return { ...screen, children: screen.children.map(hideMatched) };
  }

  const animateEnter = (
    node: RuntimeNode,
    ancestorMatched: boolean,
  ): RuntimeNode => {
    const match = matches.get(node.id);
    if (match && !ancestorMatched) {
      const existing = node.style.transform ? ` ${node.style.transform}` : "";
      const fromTransform = `translate(${match.dx}px, ${match.dy}px) scale(${match.scaleX}, ${match.scaleY})${existing}`;
      return {
        ...node,
        style: {
          ...node.style,
          "--forma-sa-from": fromTransform,
          "--forma-sa-opacity": match.fromOpacity,
          transformOrigin: "top left",
          animation: `forma-smart-enter ${duration}ms ${easing} both`,
        },
        children: node.children.map((c) => animateEnter(c, true)),
      };
    }
    if (!ancestorMatched && !match) {
      return {
        ...node,
        style: {
          ...node.style,
          "--forma-sa-opacity": 0,
          "--forma-sa-from": String(node.style.transform ?? "none"),
          animation: `forma-smart-enter ${duration}ms ${easing} both`,
        },
        children: node.children.map((c) => animateEnter(c, false)),
      };
    }
    return {
      ...node,
      children: node.children.map((c) => animateEnter(c, ancestorMatched)),
    };
  };
  return {
    ...screen,
    children: screen.children.map((c) => animateEnter(c, false)),
  };
}

// Kept local to the player so exported React projects remain self-contained.
const motionCss = `
@keyframes forma-enter {from {transform:translate(var(--forma-dx),var(--forma-dy));opacity:var(--forma-in-opacity)}}
@keyframes forma-exit {to {transform:translate(var(--forma-ex),var(--forma-ey));opacity:var(--forma-out-opacity)}}
@keyframes forma-smart-enter {from {transform:var(--forma-sa-from);opacity:var(--forma-sa-opacity)}}
[data-forma-hints] [data-active-screen] [data-forma-hotspot]::after {content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;box-shadow:inset 0 0 0 2px #0d99ff;background:rgba(13,153,255,0.14);z-index:2147483647}
@media(prefers-reduced-motion:reduce){[data-forma-motion],[data-forma-motion] *{animation-duration:1ms!important}}
`;
function animation(
  motion: Motion,
  exit = false,
  hasSmartMatches = false,
): CSSProperties {
  const {
    direction = "left",
    duration = 300,
    easing = "ease-out",
    type,
  } = motion.transition;
  if (type === "smart-animate") {
    if (!exit && hasSmartMatches) return {};
    return {
      "--forma-dx": "0%",
      "--forma-dy": "0%",
      "--forma-ex": "0%",
      "--forma-ey": "0%",
      "--forma-in-opacity": 0,
      "--forma-out-opacity": 0,
      animation: `forma-${exit ? "exit" : "enter"} ${duration}ms ${easing} both`,
    } as CSSProperties;
  }
  const x = direction === "left" ? 100 : direction === "right" ? -100 : 0;
  const y = direction === "top" ? 100 : direction === "bottom" ? -100 : 0;
  const distance = type === "dissolve" ? 0 : 1;
  const outgoing = type === "push" ? 1 : type === "slide-in" ? 0.25 : 0;
  return {
    "--forma-dx": x * distance + "%",
    "--forma-dy": y * distance + "%",
    "--forma-ex": -x * outgoing + "%",
    "--forma-ey": -y * outgoing + "%",
    "--forma-in-opacity": type === "dissolve" ? 0 : 1,
    "--forma-out-opacity": type === "dissolve" ? 0 : 1,
    animation: `forma-${exit ? "exit" : "enter"} ${duration}ms ${easing} both`,
  } as CSSProperties;
}
export function ProjectPrototypePlayer({
  onAction,
  ...props
}: Omit<PrototypePlayerProps, "onAction"> & { onAction?: DesignAction }) {
  return <PrototypePlayer {...props} onControlAction={onAction} />;
}
export function PrototypePlayer(
  props: PrototypePlayerProps,
): React.JSX.Element | null;
export function PrototypePlayer(
  props: Omit<PrototypePlayerProps, "onAction"> & { onAction?: DesignAction },
): React.JSX.Element | null;
export function PrototypePlayer(
  props: Omit<PrototypePlayerProps, "onAction"> & {
    onAction?: DesignAction | PrototypePlayerProps["onAction"];
  },
) {
  const { nodes, program, fit, previewWidth, style } = props;
  const {
    host,
    hostEvents,
    hint,
    screen,
    session,
    motion,
    activate,
    handleRegionKeys,
    dismissBackdrop,
    wired,
    controls,
  } = usePrototypePlayer(props);
  const smartMatches = useMemo(() => {
    if (!motion || motion.transition.type !== "smart-animate" || motion.overlay)
      return null;
    const fromNode = nodes.find((n) => n.id === motion.from);
    const toNode = nodes.find((n) => n.id === motion.to);
    if (!fromNode || !toNode) return null;
    const matched = computeSmartAnimateMatches(fromNode, toNode);
    return matched.size ? matched : null;
  }, [motion, nodes]);
  if (!screen) return null;
  const responsive = screen.style.width === "100%";
  const designWidth =
    screen.geometry?.width ?? (Number(screen.style.width) || 390);
  const width = responsive && fit && previewWidth ? previewWidth : designWidth;
  const height =
    screen.geometry?.height ?? (Number(screen.style.height) || 844);
  const scale =
    !fit || fit.mode === "100"
      ? 1
      : fit.mode === "fill"
        ? fit.width / width
        : Math.min(1, fit.width / width, fit.height / height);
  const variables = Object.fromEntries(
    Object.entries(session.changes).map(([key, value]) => [
      program.cssNames[key],
      program.p3Variables?.includes(key) &&
      typeof value === "string" &&
      /^#[a-f0-9]{6}$/i.test(value)
        ? "color(display-p3 " +
          [1, 3, 5]
            .map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
            .join(" ") +
          ")"
        : String(value),
    ]),
  );
  const render = (node: RuntimeNode, overlay: boolean, index: number) => {
    const active = overlay
      ? index === session.overlays.length - 1
      : !session.overlays.length;
    const isSmartEntering =
      !overlay &&
      motion?.to === node.id &&
      motion.transition.type === "smart-animate" &&
      Boolean(smartMatches);
    const baseLayer = {
      ...node,
      style: { ...node.style, left: 0, top: 0, position: "relative" as const },
    };
    const layer =
      isSmartEntering && smartMatches
        ? applySmartAnimateTree(
            baseLayer,
            smartMatches,
            motion!.transition.duration ?? 300,
            motion!.transition.easing ?? "ease-out",
            "enter",
          )
        : baseLayer;
    const region = (
      <div
        key={node.id}
        data-forma-motion={motion?.to === node.id ? "" : undefined}
        data-screen={node.id}
        data-active-screen={active ? "" : undefined}
        inert={!active}
        role={overlay ? "dialog" : undefined}
        aria-modal={overlay && active ? true : undefined}
        aria-label={node.name}
        tabIndex={-1}
        style={{
          position: "relative",
          ...(motion?.to === node.id
            ? animation(motion, false, Boolean(smartMatches))
            : {}),
          outline: "none",
          maxWidth: "100%",
          maxHeight: "100%",
          overflow: "auto",
        }}
        onKeyDown={(event) => handleRegionKeys(event, overlay, active)}
      >
        <DesignNodeView node={layer} onAction={activate} />
      </div>
    );
    return overlay ? (
      <div
        key={node.id}
        style={{
          position: "absolute",
          inset: 0,
          background: "#0006",
          display: "flex",
          justifyContent: "center",
          alignItems:
            session.overlays[index].position === "bottom" ? "end" : "center",
        }}
        onClick={(event) => dismissBackdrop(event, active)}
      >
        {region}
      </div>
    ) : (
      region
    );
  };
  return (
    <div
      style={{
        width: responsive && !fit ? "100%" : width * scale,
        height: height * scale,
        position: "relative",
      }}
    >
      <div
        ref={host}
        data-forma-viewport=""
        data-forma-hints={hint ? "" : undefined}
        {...hostEvents}
        style={{
          ...style,
          ...variables,
          position: "relative",
          width: responsive && !fit ? "100%" : width,
          height,
          minWidth: 0,
          minHeight: 0,
          overflow: "hidden",
          transform: "scale(" + scale + ")",
          willChange: scale === 1 ? "transform" : undefined,
          transformOrigin: "top left",
        }}
      >
        <style>{motionCss}</style>
        <InteractionContext.Provider
          value={{
            wired,
            rules: program.rules,
            multiRules: program.multiRules,
            controls,
            changes: session.changes,
            variables: session.variables,
          }}
        >
          {motion &&
            !motion.overlay &&
            (() => {
              const old = nodes.find((n) => n.id === motion.from);
              const exitingNode =
                old &&
                smartMatches &&
                motion.transition.type === "smart-animate"
                  ? applySmartAnimateTree(
                      {
                        ...old,
                        style: {
                          ...old.style,
                          position: "relative",
                          left: 0,
                          top: 0,
                        },
                      },
                      smartMatches,
                      motion.transition.duration ?? 300,
                      motion.transition.easing ?? "ease-out",
                      "exit",
                    )
                  : old && {
                      ...old,
                      style: {
                        ...old.style,
                        position: "relative" as const,
                        left: 0,
                        top: 0,
                      },
                    };
              return (
                exitingNode && (
                  <div
                    key={motion.sequence}
                    inert
                    aria-hidden="true"
                    data-forma-motion=""
                    style={{
                      position: "absolute",
                      inset: 0,
                      pointerEvents: "none",
                      ...animation(motion, true, Boolean(smartMatches)),
                    }}
                  >
                    <DesignNodeView node={exitingNode} />
                  </div>
                )
              );
            })()}
          <div key={session.screen + ":" + session.resetCount}>
            {render(screen, false, 0)}
          </div>
          {session.overlays.map((overlay, index) => {
            const node = nodes.find((n) => n.id === overlay.target);
            return node && render(node, true, index);
          })}
        </InteractionContext.Provider>
      </div>
    </div>
  );
}
