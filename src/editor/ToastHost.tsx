import {
  useToastCard,
  useToastHost,
  type ToastProps,
  type ToastItem,
} from "./useToastHost";
import { createPortal } from "react-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "./icons";
export { type StatusSeverity } from "./useToastHost";

export { type ShellNotice } from "./useToastHost";

const severityIcons = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

function ToastCard(props: ToastItem) {
  const { kind, severity, message, onDismiss, card, isError, closeLabel } =
    useToastCard(props);

  const Icon = severityIcons[severity];
  return (
    <div
      ref={card}
      role={isError ? "alert" : "status"}
      data-kind={kind}
      data-severity={severity}
      className={
        isError
          ? "forma-toast forma-toast-error toast"
          : "forma-toast forma-toast-info toast project-status-toast"
      }
    >
      <span className="forma-toast-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="forma-toast-message">{message}</span>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={closeLabel}
        data-tip={closeLabel}
        onClick={onDismiss}
      >
        <X size={13} />
      </button>
    </div>
  );
}

export function ToastHost(props: ToastProps) {
  const model = useToastHost(props);
  if (!model) return null;
  const { host, stack, portalTarget, cards } = model;

  const layer = (
    <div className="forma-toast-layer">
      <div className="forma-toast-host" ref={host}>
        <div className="forma-toast-stack" ref={stack}>
          {cards.map(({ id, ...card }) => (
            <ToastCard key={id} {...card} />
          ))}
        </div>
      </div>
    </div>
  );
  return portalTarget ? createPortal(layer, portalTarget) : layer;
}
