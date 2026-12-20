import { createContext } from "react";
import type { ColorProfile } from "../domain/color-profile";
export const FileColorContext = createContext<ColorProfile>("srgb");

export type { PaintChannel } from "../application/inspector-edits";
