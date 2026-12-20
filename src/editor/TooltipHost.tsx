import { useTooltipHost, TOOLTIP_ID } from "./useTooltipHost";
import { createPortal } from "react-dom";

export function TooltipHost() {
  const model = useTooltipHost();
  if (!model) return null;
  const { tip, tipRef } = model;

  return createPortal(
    <div
      ref={tipRef}
      role="tooltip"
      id={TOOLTIP_ID}
      className={`forma-tooltip ${tip.warm ? "warm" : ""}`}
      data-side={tip.side}
      style={{ visibility: "hidden" }}
    >
      <div className="forma-tooltip-row">
        <span className="forma-tooltip-label">{tip.label}</span>
        {tip.kbd && <kbd className="forma-tooltip-kbd">{tip.kbd}</kbd>}
      </div>
      {tip.desc && <div className="forma-tooltip-desc">{tip.desc}</div>}
    </div>,
    document.body,
  );
}
