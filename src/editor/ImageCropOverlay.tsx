import { stopAndRun } from "./react-events";
import {
  type ImageCropOverlayProps,
  useImageCropOverlay,
} from "./useImageCropOverlay";
import type { CSSProperties } from "react";

import type { CropHandle } from "./image-crop";

const HANDLE_META: {
  id: Exclude<CropHandle, "pan">;
  label: string;
  tip: string;
  cursor: string;
  style: CSSProperties;
}[] = [
  {
    id: "nw",
    label: "从左上角裁切缩放",
    tip: "左上角裁切缩放",
    cursor: "nwse-resize",
    style: { left: -5, top: -5, width: 10, height: 10, borderRadius: 2 },
  },
  {
    id: "ne",
    label: "从右上角裁切缩放",
    tip: "右上角裁切缩放",
    cursor: "nesw-resize",
    style: { right: -5, top: -5, width: 10, height: 10, borderRadius: 2 },
  },
  {
    id: "sw",
    label: "从左下角裁切缩放",
    tip: "左下角裁切缩放",
    cursor: "nesw-resize",
    style: { left: -5, bottom: -5, width: 10, height: 10, borderRadius: 2 },
  },
  {
    id: "se",
    label: "缩放裁切图像",
    tip: "右下角裁切缩放",
    cursor: "nwse-resize",
    style: { right: -5, bottom: -5, width: 10, height: 10, borderRadius: 2 },
  },
  {
    id: "n",
    label: "从上边裁切缩放",
    tip: "上边缘裁切",
    cursor: "ns-resize",
    style: {
      left: "50%",
      top: -4,
      width: 18,
      height: 6,
      marginLeft: -9,
      borderRadius: 3,
    },
  },
  {
    id: "s",
    label: "从下边裁切缩放",
    tip: "下边缘裁切",
    cursor: "ns-resize",
    style: {
      left: "50%",
      bottom: -4,
      width: 18,
      height: 6,
      marginLeft: -9,
      borderRadius: 3,
    },
  },
  {
    id: "w",
    label: "从左边裁切缩放",
    tip: "左边缘裁切",
    cursor: "ew-resize",
    style: {
      left: -4,
      top: "50%",
      width: 6,
      height: 18,
      marginTop: -9,
      borderRadius: 3,
    },
  },
  {
    id: "e",
    label: "从右边裁切缩放",
    tip: "右边缘裁切",
    cursor: "ew-resize",
    style: {
      right: -4,
      top: "50%",
      width: 6,
      height: 18,
      marginTop: -9,
      borderRadius: 3,
    },
  },
];

export function ImageCropOverlay(props: ImageCropOverlayProps) {
  const {
    cancelLostCrop,
    beginCrop,
    style,
    surface,
    finish,
    change,
    finishCrop,
    editCrop,
  } = useImageCropOverlay(props);

  return (
    <div
      className="image-crop-overlay"
      style={style}
      ref={surface}
      tabIndex={0}
      role="group"
      aria-label="画布裁切"
      onPointerDown={beginCrop}
      onPointerMove={change}
      onPointerUp={finishCrop}
      onLostPointerCapture={cancelLostCrop}
      onDoubleClick={stopAndRun(finish)}
      onKeyDown={editCrop}
    >
      {HANDLE_META.map((h) => (
        <button
          key={h.id}
          type="button"
          className={h.id === "se" ? "crop-scale" : undefined}
          data-crop-handle={h.id}
          title={h.label}
          aria-label={h.label}
          data-tip={h.tip}
          data-tip-desc={
            h.id.length === 2
              ? "拖动时固定对角，按住 ⌥ 从中心缩放"
              : "拖动时固定对边中点，按住 ⌥ 从中心缩放"
          }
          style={{
            position: "absolute",
            padding: 0,
            background: "#ffffff",
            border: "1.5px solid var(--forma-selection)",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.28)",
            cursor: h.cursor,
            ...h.style,
          }}
        />
      ))}
    </div>
  );
}
