import { isStraightSegment } from "../domain/vector-path";
import type { DesignNode } from "../domain/document";
import {
  Diamond,
  Component,
  Mask,
  PenTool,
  Slash,
  Pentagon,
  Star,
  Combine,
  Circle,
  Frame,
  Group,
  Square,
  ControlButton,
  ToggleLeft,
  ControlCheckbox,
  ControlInput,
  ControlSlider,
  ControlStepper,
  ControlSegmented,
  ControlProgress,
  Type,
  ColumnLayout,
  RowLayout,
  Grid2X2,
  WrapText,
  SelectionSet,
  LayoutPanelTop,
  Scissors,
  Image as ImageIcon,
} from "./icons";
const controls = {
  button: ControlButton,
  switch: ToggleLeft,
  checkbox: ControlCheckbox,
  textfield: ControlInput,
  slider: ControlSlider,
  stepper: ControlStepper,
  segmented: ControlSegmented,
  progress: ControlProgress,
} satisfies Record<
  NonNullable<DesignNode["control"]>["kind"],
  typeof ControlButton
>;
export function layerIcon(node: DesignNode, isMaster: boolean) {
  const isSet = !!node.componentSet;
  const hasImageFill = !!node.image;
  const frameIcon =
    node.style.layout === "grid"
      ? Grid2X2
      : node.style.layout === "row"
        ? node.style.wrap
          ? WrapText
          : RowLayout
        : node.style.layout === "column"
          ? ColumnLayout
          : Frame;
  return isSet
    ? SelectionSet
    : isMaster
      ? Component
      : node.instance
        ? Diamond
        : node.maskSourceId
          ? Mask
          : node.booleanOperation
            ? Combine
            : node.control
              ? controls[node.control.kind]
              : node.type === "rectangle" && hasImageFill
                ? ImageIcon
                : {
                    frame: frameIcon,
                    group: Group,
                    section: LayoutPanelTop,
                    slice: Scissors,
                    text: Type,
                    ellipse: Circle,
                    rectangle: Square,
                    button: ControlButton,
                    vector:
                      node.vector?.radial?.kind === "star"
                        ? Star
                        : node.vector?.radial
                          ? Pentagon
                          : node.vector?.paths.length === 1 &&
                              isStraightSegment(node.vector.paths[0].d)
                            ? Slash
                            : PenTool,
                  }[node.type];
}
