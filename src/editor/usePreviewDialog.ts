import { listen } from "./events";
import { useModalDialog } from "./useModalDialog";
import { usePreviewFlow, type PreviewFlowControl } from "./usePreviewFlow";
import { layoutBounds } from "../domain/geometry";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from "react";
import { runtimeNodes, prototypeProgram } from "../compiler/runtime";
import type { DesignDocument } from "../domain/document";
import { isSceneFrame, linkedPrototypeScene } from "../domain/prototype";
import { ancestors } from "../domain/tree";

export type PreviewDialogProps = {
  document: DesignDocument;
  selection: string[];
  flowControl?: PreviewFlowControl;
  close(): void;
};
export function usePreviewDialog({
  document: activePage,
  selection,
  flowControl,
  close,
}: PreviewDialogProps) {
  const document = useMemo(
    () => linkedPrototypeScene(activePage),
    [activePage],
  );
  const modal = useModalDialog(true, close);
  const [previewWidth, setPreviewWidth] = useState<number>();
  const [zoomMode, setZoomMode] = useState<"fit" | "100" | "fill">("fit");
  const [bezel, setBezel] = useState<
    "none" | "iphone16" | "ipad-pro" | "browser"
  >("none");
  const stage = useRef<HTMLDivElement>(null);
  const device = useRef<HTMLDivElement>(null);
  const display = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ width: 1, height: 1 });
  const [trim, setTrim] = useState({ width: 0, height: 0 });
  const [revision, setRevision] = useState(0);
  const [lastAction, setLastAction] = useState("");
  useLayoutEffect(() => {
    const element = stage.current!;
    element.focus({ preventScroll: true });
    const css = getComputedStyle(element);
    setArea({
      width: Math.max(
        1,
        element.clientWidth -
          parseFloat(css.paddingLeft) -
          parseFloat(css.paddingRight),
      ),
      height: Math.max(
        1,
        element.clientHeight -
          parseFloat(css.paddingTop) -
          parseFloat(css.paddingBottom),
      ),
    });
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setArea({ width: Math.max(1, width), height: Math.max(1, height) });
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);
  // Measure only the frame around the player. The design itself may change
  // size on every navigation and must never feed back into the fit calculation.
  useLayoutEffect(() => {
    const shell = device.current!;
    const content = display.current!;
    setTrim({
      width: shell.offsetWidth - content.offsetWidth,
      height: shell.offsetHeight - content.offsetHeight,
    });
  }, [bezel]);

  const selected = document.nodes.find((n) => n.id === selection[0]);
  const program = useMemo(() => prototypeProgram(document), [document]);
  const rootBoards = useMemo(() => {
    const index = new Map(document.nodes.map((n) => [n.id, n]));
    const nestedBoards = document.nodes.filter(
      (n) =>
        n.parentId &&
        !n.hidden &&
        isSceneFrame(n, index) &&
        !ancestors(document, n.id).some((p) => p.hidden),
    );
    const sections = new Set(
      nestedBoards.flatMap((n) => ancestors(document, n.id).map((p) => p.id)),
    );
    return [
      ...document.nodes.filter(
        (n) => !n.parentId && !n.hidden && !sections.has(n.id),
      ),
      ...nestedBoards,
    ];
  }, [document]);
  const root = useMemo(() => {
    if (!selected)
      return (
        document.nodes.find((n) => n.id === program?.flows[0]?.id) ??
        rootBoards[0]
      );
    const parents = ancestors(document, selected.id);
    const candidates = new Set(rootBoards.map((n) => n.id));
    return (
      [selected, ...parents].find((n) => candidates.has(n.id)) ??
      parents.at(-1) ??
      selected
    );
  }, [document, selected, program, rootBoards]);
  const [start, setStart] = useState(root?.id ?? "");
  const activeBoard =
    document.nodes.find((n) => n.id === start) ?? root ?? rootBoards[0];

  const [screen, setScreen] = useState(start);
  const boards = useMemo(
    () =>
      [...rootBoards].sort(
        (a, b) => a.style.x - b.style.x || a.style.y - b.style.y,
      ),
    [rootBoards],
  );
  const currentIdx = boards.findIndex((board) => board.id === screen);
  const show = useCallback((id: string) => {
    setStart(id);
    setScreen(id);
    setRevision((n) => n + 1);
    setLastAction("");
  }, []);
  const flow = usePreviewFlow(flowControl, activePage, screen, show, !!program);
  const step = useCallback(
    (delta: number) => {
      if (boards.length > 1)
        show(
          boards[
            (Math.max(0, currentIdx) + delta + boards.length) % boards.length
          ].id,
        );
    },
    [currentIdx, boards, show],
  );
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (
        flow.locked ||
        ev.defaultPrevented ||
        ev.isComposing ||
        (ev.target as Element)?.closest?.(
          "input,textarea,select,[contenteditable=true]",
        ) ||
        ev.ctrlKey ||
        ev.altKey ||
        ev.metaKey
      )
        return;
      if (ev.key.toLowerCase() === "r") show(start);
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight")
        step(ev.key === "ArrowLeft" ? -1 : 1);
      else return;
      ev.preventDefault();
    };
    return listen(window, "keydown", onKey);
  }, [start, step, show, flow.locked]);

  const nodes = useMemo(
    () =>
      runtimeNodes(
        document,
        !program && activeBoard ? [activeBoard.id] : undefined,
        !!program,
      ),
    [document, activeBoard, program],
  );
  const bounds = useMemo(() => layoutBounds(document), [document]),
    size = activeBoard ? bounds.get(activeBoard.id) : undefined;
  const responsiveWidth =
    previewWidth ??
    (activeBoard?.style.viewportContainer
      ? Math.min(size?.width ?? 390, window.innerWidth)
      : undefined);
  const width =
      (activeBoard?.style.viewportWidth && responsiveWidth) ||
      size?.width ||
      390,
    height = size?.height ?? 844;
  const stageW = Math.max(1, area.width - trim.width);
  const stageH = Math.max(1, area.height - trim.height);
  const scale =
    zoomMode === "100"
      ? 1
      : zoomMode === "fill"
        ? stageW / width
        : Math.min(1, stageW / width, stageH / height);
  return {
    nodes,
    actions: {
      recordAction(summary: Parameters<typeof setLastAction>[0]) {
        if (!flow.locked) flow.clearNotice?.();
        setLastAction(summary);
      },

      close,
      setPreviewWidth,
      setZoomMode,
      setBezel,
      setLastAction,
      setScreen,
      show,
      step,
    },
    state: {
      document,
      previewWidth,
      zoomMode,
      bezel,
      revision,
      lastAction,
      program,
      start,
      activeBoard,
      boards,
      currentIdx,
      flow,
      responsiveWidth,
      width,
      height,
      stageW,
      stageH,
      scale,
    },
    refs: { modal, stage, device, display },
  };
}
