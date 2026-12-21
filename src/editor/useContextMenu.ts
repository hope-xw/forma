import { listen } from "./events";
import { useEditorPort } from "./useEditorPort";
import { useLayoutEffect, useRef, useState } from "react";
import { isEditActionEnabled, type ActionId } from "./actions";
import type { DesignNode } from "../domain/document";
import { instanceAncestor, isLocked } from "../domain/tree";
import {
  detachInstance,
  instanceSource,
  switchInstance,
} from "../domain/library";
import { findMatchingLayers, wrapInSection } from "../domain/section";
import { inspectNodeForDev } from "../compiler/dev-inspect";
import { exportNodeToSvg } from "../compiler/svg-export";
import type { EditorController } from "./useEditor";

export const groups = {
  排列: ["front", "forward", "backward", "back"],
  组织: [
    "createComponent",
    "group",
    "ungroup",
    "wrapFrame",
    "autoLayout",
    "mask",
    "releaseMask",
    "outlineStroke",
    "outlineText",
  ],
  布尔运算: ["union", "subtract", "intersect", "exclude"],
  对齐与分布: [
    "tidy",
    "alignLeft",
    "alignCenter",
    "alignRight",
    "alignTop",
    "alignMiddle",
    "alignBottom",
    "distributeX",
    "distributeY",
  ],
  图层与样式: [
    "rename",
    "hide",
    "lock",
    "copyStyle",
    "pasteStyle",
    "pasteHere",
    "fitSelection",
  ],
  视图: ["fit", "zoom100", "rulers"],
} as const satisfies Record<string, readonly ActionId[]>;

type Group = keyof typeof groups | "选择重叠图层" | "复制为";

export interface ContextMenuProps {
  editor: EditorController;
  position: { x: number; y: number; layers?: string[] };
  close(): void;
  onPlugins?(): void;
  onWrapSection?(): void;
  onSelectMatching?(): void;
  onToggleDevStatus?(): void;
  onPromoteModule?(): void;
  onEditWithAgent?(): void;
  onOpenSketchReconstruct?(node?: DesignNode): void;
  onDropPinAtNode?(node: DesignNode): void;
}

export function useContextMenu({
  editor: e,
  position,
  close,
  onPlugins,
  onWrapSection,
  onSelectMatching,
  onToggleDevStatus,
  onPromoteModule,
  onEditWithAgent,
  onOpenSketchReconstruct,
  onDropPinAtNode,
}: ContextMenuProps) {
  const host = useEditorPort("host");

  const [openGroup, setOpenGroup] = useState<Group | null>(null);
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(
    null,
  );
  const surface = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);

  const nodes = e.selected,
    locked = nodes.some((n) => isLocked(e.doc, n.id)),
    inside = nodes.some((n) => instanceAncestor(e.doc, n.id));

  function allowed(id: ActionId) {
    return isEditActionEnabled(id, e.actionEligibility);
  }

  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement;
    return () => {
      if (
        previous?.isConnected &&
        !document.activeElement?.classList.contains("layer-rename")
      )
        previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const el = surface.current!;
    const place = () => {
      const box = el.getBoundingClientRect();
      const left =
          position.x + box.width + 6 <= innerWidth
            ? position.x
            : position.x - box.width,
        top =
          position.y + box.height + 6 <= innerHeight
            ? position.y
            : position.y - box.height;
      el.style.left =
        Math.max(6, Math.min(innerWidth - box.width - 6, left)) + "px";
      el.style.top =
        Math.max(6, Math.min(innerHeight - box.height - 6, top)) + "px";
    };
    place();
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({
      preventScroll: true,
    });
    return listen(window, "resize", place);
  }, [position]);

  const openSubmenu = (
    name: Group,
    triggerEl: HTMLElement,
    focusFirst = false,
  ) => {
    const parentBox = surface.current?.getBoundingClientRect();
    const rowBox = triggerEl.getBoundingClientRect();
    const subW = 216;
    const estH = 260;
    const rightSpace = innerWidth - (parentBox?.right ?? rowBox.right) - 8;
    const left =
      rightSpace >= subW
        ? (parentBox?.right ?? rowBox.right) + 4
        : Math.max(6, (parentBox?.left ?? rowBox.left) - subW - 4);
    const top = Math.max(6, Math.min(innerHeight - estH - 6, rowBox.top - 4));
    setSubPos({ left, top });
    setOpenGroup(name);
    if (focusFirst) {
      requestAnimationFrame(() => {
        submenuRef.current
          ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
          ?.focus({ preventScroll: true });
      });
    }
  };

  useLayoutEffect(() => {
    if (!openGroup || !submenuRef.current) return;
    const box = submenuRef.current.getBoundingClientRect();
    if (box.bottom > innerHeight - 6) {
      submenuRef.current.style.top =
        Math.max(6, innerHeight - box.height - 6) + "px";
    }
  }, [openGroup, subPos]);

  const labelFor = (id: ActionId, fallback: string) => {
    if (id === "hide" && nodes.length)
      return nodes.every((n) => n.hidden) ? "显示" : "隐藏";
    if (id === "lock" && nodes.length)
      return nodes.every((n) => n.locked) ? "解锁" : "锁定";
    return fallback;
  };

  const categories = (
    nodes.length
      ? ["排列", "组织", "布尔运算", "对齐与分布", "图层与样式"]
      : ["视图"]
  ) as (keyof typeof groups)[];

  const singleInstance =
    nodes.length === 1 &&
    nodes[0].instance &&
    !locked &&
    !inside &&
    !e.hasPreview
      ? nodes[0]
      : null;
  const masterRef = (() => {
    if (!singleInstance) return null;
    const src = instanceSource(e.doc, singleInstance);
    if (!src || src.component.master?.documentId !== e.committed.id)
      return null;
    return src.variant.masterNodeId ?? src.component.master.nodeId;
  })();

  const allDevReady =
    nodes.length > 0 &&
    nodes.every((n) => n.devStatus === "ready" || n.devStatus === "completed");

  const copyText = (text: string) => {
    void host.writeClipboard(text).catch(() => {});
  };

  const handleWrapSection = () => {
    close();
    if (onWrapSection) {
      onWrapSection();
      return;
    }
    e.attempt(() => {
      const res = wrapInSection(e.committed, e.selection);
      e.apply(res.operations);
      e.setSelection([res.id]);
    });
  };

  const handleSelectMatching = () => {
    close();
    if (onSelectMatching) {
      onSelectMatching();
      return;
    }
    const ids = findMatchingLayers(e.committed, e.selection);
    if (ids.length) e.setSelection(ids);
  };

  const handleToggleDevStatus = () => {
    close();
    if (onToggleDevStatus) {
      onToggleDevStatus();
      return;
    }
    const nextStatus = allDevReady ? "none" : "ready";
    e.attempt(() => {
      e.apply(
        nodes.map((n) => ({
          type: "update" as const,
          id: n.id,
          patch: { devStatus: nextStatus },
        })),
      );
    });
  };
  const chooseCommand = (id: ActionId) => {
    close();
    e.perform(id);
  };
  const resetInstanceOverrides = () => {
    if (!singleInstance) return;

    close();
    e.attempt(() =>
      e.apply(
        switchInstance(
          e.doc,
          singleInstance.id,
          singleInstance.instance!.variantId,
          true,
        ),
      ),
    );
  };
  const detachSelection = () => {
    if (!singleInstance) return;

    close();
    e.attempt(() => e.apply(detachInstance(e.doc, singleInstance.id)));
  };
  const copyCss = () => {
    const first = nodes[0];
    close();
    if (!first) return;
    e.attempt(() => {
      const out = inspectNodeForDev(e.doc, first.id, "px");
      copyText(out.snippets.css);
    });
  };
  const copySvg = () => {
    const first = nodes[0];
    close();
    if (!first) return;
    e.attempt(() => {
      const svg = exportNodeToSvg(e.doc, first.id, 1);
      copyText(svg);
    });
  };
  const handleMenuKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    ev.stopPropagation();
    const inSub = !!submenuRef.current?.contains(document.activeElement);
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (openGroup) {
        const prevCat = openGroup;
        setOpenGroup(null);
        surface.current
          ?.querySelector<HTMLButtonElement>(
            `button[data-category="${prevCat}"]`,
          )
          ?.focus({ preventScroll: true });
      } else close();
      return;
    }
    if (ev.key === "ArrowLeft" && openGroup) {
      ev.preventDefault();
      const prevCat = openGroup;
      setOpenGroup(null);
      surface.current
        ?.querySelector<HTMLButtonElement>(`button[data-category="${prevCat}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (ev.key === "Tab") {
      ev.preventDefault();
      close();
      return;
    }
    const container = inSub ? submenuRef.current! : surface.current!;
    const items = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        inSub ? "button:not(:disabled)" : ":scope > button:not(:disabled)",
      ),
    );
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (!inSub && ev.key === "ArrowRight" && items[index]?.dataset.category) {
      ev.preventDefault();
      openSubmenu(items[index].dataset.category as Group, items[index], true);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(ev.key)) {
      ev.preventDefault();
      items[
        ev.key === "Home"
          ? 0
          : ev.key === "End"
            ? items.length - 1
            : (index + (ev.key === "ArrowDown" ? 1 : -1) + items.length) %
              items.length
      ]?.focus();
    }
  };
  const selectMaster = () => {
    if (!masterRef) return;
    close();
    e.setSelection([masterRef]);
    requestAnimationFrame(() => e.api.current?.fit([masterRef]));
  };
  const selectLayer = (id: string) => {
    e.setSelection([id]);
    close();
  };

  return {
    e,
    nodes,
    state: {
      position,
      openGroup,
      subPos,
      locked,
      inside,
      categories,
      singleInstance,
      allDevReady,
    },
    actions: {
      hoverCommand(event: React.MouseEvent<HTMLElement>) {
        if (!submenuRef.current?.contains(event.currentTarget))
          setOpenGroup(null);
      },
      leaveGroup() {
        if (!submenuRef.current?.contains(document.activeElement))
          setOpenGroup(null);
      },
      dismissBackdrop(event: React.MouseEvent) {
        event.preventDefault();
        if (event.target === event.currentTarget) close();
      },
      showSubmenu(name: Group, focusFirst = false) {
        return (event: React.MouseEvent<HTMLElement>) =>
          openSubmenu(name, event.currentTarget, focusFirst);
      },
      editWithAgent() {
        close();
        onEditWithAgent?.();
      },
      pinSelection() {
        const node = nodes[0];
        close();
        onDropPinAtNode?.(node);
      },
      reconstructSelection() {
        const node = nodes[0];
        close();
        onOpenSketchReconstruct?.(node);
      },
      promoteSelection() {
        close();
        onPromoteModule?.();
      },

      handleMenuKeys,
      selectMaster,
      selectLayer,
      close,
      onPromoteModule,
      onEditWithAgent,
      onOpenSketchReconstruct,
      onDropPinAtNode,
      setOpenGroup,
      allowed,
      openSubmenu,
      labelFor,
      openPlugins() {
        close();
        onPlugins?.();
      },
      handleWrapSection,
      handleSelectMatching,
      handleToggleDevStatus,
      chooseCommand,
      resetInstanceOverrides,
      detachSelection,
      copyCss,
      copySvg,
    },
    refs: { surface, submenuRef, masterRef },
  };
}
