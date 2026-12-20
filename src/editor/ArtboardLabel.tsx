import { stopPropagation } from "./react-events";
import {
  artboardLabelEvents,
  useArtboardLabelEditor,
  roleNames,
  type ArtboardLabelProps,
} from "./useArtboardLabel";

export {
  collectArtboardLabelNodes,
  shouldAllowArtboardLabelPointer,
  shouldAllowArtboardLabelDrag,
} from "./artboard-label-geometry";

export { type ArtboardLabelProps } from "./useArtboardLabel";

function ArtboardLabelEditor(props: ArtboardLabelProps) {
  const {
    labelRole = "frame",
    maxWidth,
    nodeId,
    name,
    left,
    top,
    locked,
  } = props;
  const events = useArtboardLabelEditor(props);
  return (
    <input
      {...events}
      className={
        labelRole === "section"
          ? "frame-label-editor section-title-editor"
          : "frame-label-editor"
      }
      aria-label={labelRole === "section" ? "重命名分区" : "重命名画板"}
      data-frame-label-id={labelRole !== "section" ? nodeId : undefined}
      data-section-label-id={labelRole === "section" ? nodeId : undefined}
      style={{ left, top, maxWidth }}
      defaultValue={name}
      readOnly={locked}
      onPointerDown={stopPropagation}
      onDoubleClick={stopPropagation}
    />
  );
}

export function ArtboardLabel(props: ArtboardLabelProps) {
  const {
    labelRole = "frame",
    maxWidth,
    devStatus,
    nodeId,
    name,
    width,
    height,
    left,
    top,
    selected,
    locked,
    interactive,
  } = props;
  if (props.renaming) return <ArtboardLabelEditor key={nodeId} {...props} />;

  const className = [
    labelRole === "section" ? "section-title-pill" : "frame-label",
    selected && "selected",
    labelRole !== "section" && labelRole !== "frame" && "is-component",
    locked && "is-locked",
    !interactive && "is-passthrough",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type="button"
      className={className}
      data-frame-label-id={labelRole !== "section" ? nodeId : undefined}
      data-section-label-id={labelRole === "section" ? nodeId : undefined}
      aria-label={`${roleNames[labelRole]} ${name}`}
      tabIndex={interactive ? 0 : -1}
      style={{ left, top, maxWidth }}
      {...artboardLabelEvents(props)}
    >
      {labelRole === "section" ? (
        <>
          <span>{name}</span>
          {devStatus && (
            <small>
              {devStatus === "completed" ? "Completed" : "Ready for dev"}
            </small>
          )}
        </>
      ) : (
        <>
          {name}{" "}
          <small>
            {Math.round(width)} × {Math.round(height)}
          </small>
        </>
      )}
    </button>
  );
}
