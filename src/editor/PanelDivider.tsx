import { type PanelDividerProps, usePanelDivider } from "./usePanelDivider";

export function PanelDivider(props: PanelDividerProps) {
  const {
    startResize,
    continueResize,
    finishResize,
    cancelResize,
    handleDividerKeys,
    side,
    visible,
    panelId,
    ref,
    minimum,
    maximum,
    width,
  } = usePanelDivider(props);

  return (
    <div
      ref={ref}
      hidden={!visible}
      className={"panel-divider " + side}
      role="separator"
      aria-label={side === "left" ? "图层栏宽度" : "属性栏宽度"}
      aria-orientation="vertical"
      aria-controls={panelId ?? `${side}-panel`}
      aria-valuemin={minimum}
      aria-valuemax={maximum}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={startResize}
      onPointerMove={continueResize}
      onPointerUp={finishResize}
      onLostPointerCapture={cancelResize}
      onKeyDown={handleDividerKeys}
    />
  );
}
