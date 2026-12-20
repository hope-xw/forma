import { useContainerLayout } from "./runtime-layout";
import {
  createContext,
  useContext,
  useState,
  useLayoutEffect,
  type ReactNode,
} from "react";
import type {
  ControlValue,
  DesignNodeProps,
  RuntimeNode,
  VariantAppearance,
  VariantState,
} from "./runtime-model";
import { RuntimeHostContext } from "./runtime-host";
export const InteractionContext = createContext<{
  wired: ReadonlySet<string>;
  rules?: Record<string, { trigger?: "click" | "hover" | "delay" }>;
  multiRules?: Record<string, { trigger?: "click" | "hover" | "delay" }[]>;
  controls: Record<string, ControlValue>;
  changes: Record<string, ControlValue>;
  variables?: Record<string, ControlValue>;
} | null>(null);
export function instanceTemplate(
  node: RuntimeNode,
  instanceId: string,
  text: Record<string, string> = {},
  visibility: Record<string, boolean> = {},
  slots: Record<string, ReactNode> = {},
): RuntimeNode {
  function build(layer: RuntimeNode, root: boolean): RuntimeNode {
    const override =
      layer.key !== undefined && Object.hasOwn(text, layer.key)
        ? text[layer.key]
        : undefined;
    const visible =
      layer.key === undefined
        ? undefined
        : Object.hasOwn(visibility, layer.key)
          ? visibility[layer.key]
          : undefined;
    return {
      ...layer,
      id: root ? instanceId : instanceId + "/" + (layer.key ?? layer.id),
      ...(override === undefined ? {} : { text: override, parts: undefined }),
      ...(layer.key !== undefined && Object.hasOwn(slots, layer.key)
        ? { slotContent: slots[layer.key] }
        : {}),
      style: {
        ...layer.style,
        ...(root ? { position: "relative", left: 0, top: 0 } : {}),
        ...(visible === undefined
          ? {}
          : {
              display: visible
                ? (layer.visibleDisplay ?? layer.style.display)
                : "none",
            }),
      },
      children: layer.children.map((child) => build(child, false)),
    };
  }
  return build(node, true);
}
// Apply only differences between the source and destination templates. IDs,
// text overrides, slots and the instance layout remain local to this occurrence.
export function applyVariantAppearance(
  node: RuntimeNode,
  patch: VariantAppearance,
): RuntimeNode {
  const style = { ...node.style, ...patch.style };
  for (const key of patch.unset ?? []) Reflect.deleteProperty(style, key);
  const result = {
    ...node,
    ...patch.visual,
    style,
    children:
      patch.children?.map((child) =>
        "artwork" in child
          ? {
              ...instanceTemplate(
                child.artwork,
                node.id + "/" + child.artwork.id,
              ),
              style: child.artwork.style,
            }
          : applyVariantAppearance(node.children[child.index], child.patch),
      ) ?? node.children,
  };
  for (const key of patch.clear ?? []) Reflect.deleteProperty(result, key);
  return result;
}
// A change of flex alignment (e.g. a switch thumb) has no interpolatable CSS
// value. Capture the visible position just before the change, including any
// in-flight animation, and play the displacement back in local design units.
function variantParts(root: HTMLElement) {
  return [
    root,
    ...Array.from(
      root.querySelectorAll<HTMLElement>(":scope > [data-design-id]"),
    ),
  ];
}
function variantSample(root: HTMLElement, part: HTMLElement) {
  const box = root.getBoundingClientRect(),
    r = part.getBoundingClientRect();
  const style = getComputedStyle(part);
  return {
    x: box.width ? ((r.left - box.left) * root.offsetWidth) / box.width : 0,
    y: box.height ? ((r.top - box.top) * root.offsetHeight) / box.height : 0,
    backgroundColor: style.backgroundColor,
    opacity: style.opacity,
  };
}
function captureVariant(
  reducedMotion: () => boolean,
  root: HTMLElement | null,
  edge?: VariantState,
) {
  if (!root || !edge?.motion || !root.animate || reducedMotion()) return;
  return {
    duration: edge.motion.durationMs,
    parts: new Map(
      variantParts(root).map((part) => [
        part.dataset.designId,
        variantSample(root, part),
      ]),
    ),
  };
}
// Source spring [mass, stiffness, damping, initial velocity] = [1,10800,120,0].
// Sample its underdamped unit step, including the first overshoot. Finish at
// the actual target and leave no inline transforms on the editable elements.
export function variantSpringEasing(durationMs: number) {
  const decay = 60,
    frequency = Math.sqrt(10800 - decay * decay);
  const count = Math.min(128, Math.max(16, Math.ceil(durationMs / 4)));
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    if (i === count) return 1;
    const t = (durationMs * i) / count / 1000;
    return Number(
      (
        1 -
        Math.exp(-decay * t) *
          (Math.cos(frequency * t) +
            (decay / frequency) * Math.sin(frequency * t))
      ).toFixed(5),
    );
  });
  return "linear(" + samples.join(",") + ")";
}
type VariantMotion = ReturnType<typeof captureVariant>;
function playVariantMotion(
  root: HTMLElement,
  start: NonNullable<VariantMotion>,
) {
  const animations: Animation[] = [];
  const spring = variantSpringEasing(start.duration);
  const easing = CSS.supports("animation-timing-function", spring)
    ? spring
    : "ease-out";
  for (const part of variantParts(root)) {
    const prev = start.parts.get(part.dataset.designId);
    const next = variantSample(root, part);
    const from: Keyframe = {},
      to: Keyframe = {};
    if (prev && (prev.x !== next.x || prev.y !== next.y)) {
      from.translate = prev.x - next.x + "px " + (prev.y - next.y) + "px";
      to.translate = "0px 0px";
    }
    if (prev && prev.backgroundColor !== next.backgroundColor) {
      from.backgroundColor = prev.backgroundColor;
      to.backgroundColor = next.backgroundColor;
    }
    if (!prev || prev.opacity !== next.opacity) {
      from.opacity = prev?.opacity ?? "0";
      to.opacity = next.opacity;
    }
    if (Object.keys(from).length)
      animations.push(
        part.animate([from, to], { duration: start.duration, easing }),
      );
  }
  return () => animations.forEach((animation) => animation.cancel());
}

export function useDesignControls({
  node: original,
  onAction,
}: DesignNodeProps) {
  const host = useContext(RuntimeHostContext);
  const [state, setState] = useState<{
    active: number;
    hover?: number;
    motion?: VariantMotion;
  }>();
  const states = original.variantStates;
  const active = state?.active ?? 0;
  const current = states?.[state?.hover ?? active];
  const hover = current?.trigger === "hover" ? current.next : undefined;
  const pressed = hover === undefined ? current : states?.[hover];
  const click = pressed?.trigger === "click" ? pressed.next : undefined;
  const node = current?.patch
    ? applyVariantAppearance(original, current.patch)
    : original;
  const layout = useContainerLayout(node.gridBreakpoint, node.corners);
  useLayoutEffect(() => {
    const root = layout.ref.current;
    if (root && state?.motion) return playVariantMotion(root, state.motion);
  }, [state, layout.ref]);
  const c = node.control;
  const session = useContext(InteractionContext);
  const [localValue, setValue] = useState<ControlValue>(c?.value ?? "");
  const [localActivated, setActivated] = useState(false);
  const remote = session?.controls[node.id];
  const value = remote ?? localValue,
    activated = remote !== undefined || localActivated || c?.initialOverride;
  const namedOption =
    c?.kind === "segmented" && typeof value === "string"
      ? (c.options?.indexOf(value) ?? -1)
      : -1;
  const selectedOption = namedOption >= 0 ? namedOption : Number(value);
  const wired = session?.wired.has(node.id);
  const nodeRules =
    session?.multiRules?.[node.id] ??
    (session?.rules?.[node.id] ? [session.rules[node.id]] : []);
  const hasClick = nodeRules.some((r) => (r.trigger ?? "click") === "click");
  const hasHover = nodeRules.some((r) => r.trigger === "hover");
  const hotspot = !c && ((wired && hasClick) || click !== undefined);
  const activate = () => {
    if (click !== undefined)
      setState({
        active: click,
        motion: captureVariant(host.reducedMotion, layout.ref.current, pressed),
      });
    if (wired && hasClick) onAction?.(node.id, true);
  };
  const change = (next: string | number | boolean) => {
    if (c?.disabled) return;
    setActivated(true);
    setValue(next);
    onAction?.(node.id, next);
  };

  const leave =
    state?.hover !== undefined ? () => setState({ active }) : undefined;
  const events = {
    onPointerEnter:
      hover !== undefined
        ? (event: React.PointerEvent<HTMLDivElement>) => {
            if (event.pointerType !== "touch")
              setState({
                active,
                hover,
                motion: captureVariant(
                  host.reducedMotion,
                  event.currentTarget,
                  current,
                ),
              });
          }
        : undefined,
    onPointerLeave: leave,
    onPointerCancel: leave,
    ...(hotspot
      ? {
          role: "button",
          tabIndex: 0,
          "aria-label": node.name,
          onClick: (e: React.MouseEvent<HTMLDivElement>) => {
            if (
              (e.target as Element).closest("button,input,[role=button]") !==
              e.currentTarget
            )
              return;
            e.stopPropagation();
            activate();
          },
          onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
            if (
              e.target === e.currentTarget &&
              (e.key === "Enter" || e.key === " ")
            ) {
              e.preventDefault();
              e.stopPropagation();
              activate();
            }
          },
        }
      : {}),
  };
  return {
    node,
    current,
    layout,
    c,
    session,
    value,
    activated,
    selectedOption,
    wired,
    hasHover,
    hotspot,
    change,
    events,
  };
}
