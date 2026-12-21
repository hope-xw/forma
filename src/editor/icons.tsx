// Product UI only. Canvas artwork, imported SVGs and exported designs keep their original geometry.
import { forwardRef } from "react";
import * as Lucide from "lucide-react";
import type { LucideIcon, LucideProps } from "lucide-react";

export function iconSize(size: LucideProps["size"] = 16) {
  if (typeof size !== "number") return size;
  return size <= 12
    ? 12
    : size <= 14
      ? 14
      : size <= 16
        ? 16
        : size <= 20
          ? 20
          : size <= 24
            ? 24
            : 32;
}

// Small disclosures and actions use dedicated paths so a 12 px mark has open counters.
const compact: Record<string, string> = {
  ChevronDown: "M3 4.5 6 7.5 9 4.5",
  ChevronRight: "M4.5 3 7.5 6 4.5 9",
  ChevronLeft: "M7.5 3 4.5 6 7.5 9",
  ChevronUp: "M3 7.5 6 4.5 9 7.5",
  Plus: "M2 6h8M6 2v8",
  Minus: "M2 6h8",
  X: "M3 3l6 6m0-6-6 6",
  Check: "M2 6l2.75 2.75L10 3.5",
  Ellipsis: "M2 6h.15M6 6h.15M10 6h.15",
  Sparkles: "M6 1.5Q6 6 10.5 6 6 6 6 10.5 6 6 1.5 6 6 6 6 1.5Z",
};
// Match optical weight on the 16px Forma grid and the 24px Lucide grid.
function symbol(
  name: string,
  shape: { line?: string; solid?: string; guide?: string; base?: LucideIcon },
): LucideIcon {
  const Glyph = forwardRef<SVGSVGElement, LucideProps>(
    ({ size, strokeWidth, absoluteStrokeWidth, ...props }, ref) => {
      const px = iconSize(size);
      const weight =
        typeof px === "number" && px <= 12
          ? 1.55
          : typeof px === "number" && px >= 24
            ? 1.2
            : 1.4;
      const shared = {
        "aria-hidden": props["aria-label"] ? undefined : true,
        "data-ui-icon": name,
        focusable: false,
        ...props,
      };
      if (px === 12 && compact[name]) {
        return (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            ref={ref}
            width={12}
            height={12}
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth ?? (name === "Ellipsis" ? 1.85 : 1.25)}
            strokeLinecap="round"
            strokeLinejoin="round"
            {...shared}
          >
            <path d={compact[name]} />
          </svg>
        );
      }
      if (shape.base) {
        const Base = shape.base;
        return (
          <Base
            {...shared}
            ref={ref}
            size={px}
            strokeWidth={strokeWidth ?? weight * 1.5}
            absoluteStrokeWidth={absoluteStrokeWidth}
          />
        );
      }
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={px}
          height={px}
          viewBox="0 0 16 16"
          strokeWidth={strokeWidth ?? weight}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          stroke="currentColor"
          {...shared}
          ref={ref}
        >
          {shape.guide && (
            <path d={shape.guide} opacity={0.5} strokeWidth={1.1} />
          )}
          {shape.line && <path d={shape.line} />}
          {shape.solid && (
            <path d={shape.solid} fill="currentColor" stroke="none" />
          )}
        </svg>
      );
    },
  );
  Glyph.displayName = name;
  return Glyph;
}
export const Angle = symbol("Angle", {
  line: "M13.5 12.5h-11l7.7-9.2M8 12.5a5.5 5.5 0 0 0-2-4.2",
  solid: "M11 7.5a1 1 0 1 0 2 0 1 1 0 0 0-2 0",
});
export const TurnClockwise = symbol("TurnClockwise", {
  line: "M13.5 6A5.7 5.7 0 1 0 12 12M13.5 2.5V6H10",
});
export const Radius = symbol("Radius", {
  line: "M2 3.5h4.5a6 6 0 0 1 6 6V14",
  solid: "M5.25 9.5a1.25 1.25 0 1 0 2.5 0 1.25 1.25 0 1 0-2.5 0",
});
export const Corners = symbol("Corners", {
  line: "M2 6V4a2 2 0 0 1 2-2h2m4 0h2a2 2 0 0 1 2 2v2m0 4v2a2 2 0 0 1-2 2h-2m-4 0H4a2 2 0 0 1-2-2v-2",
  solid: "M6.75 8a1.25 1.25 0 1 0 2.5 0 1.25 1.25 0 1 0-2.5 0",
});
export const PaddingSides = symbol("PaddingSides", {
  line: "M2 2h12v12H2ZM5.5 5.5h5v5h-5Z",
});
export const StrokeSides = symbol("StrokeSides", {
  line: "M4.5 2h7M2 4.5v7M14 4.5v7M4.5 14h7",
  solid: "M4 1.25h8v2.5H4Z",
});
export const Opacity = symbol("Opacity", {
  line: "M2 8a6 6 0 1 0 12 0A6 6 0 1 0 2 8Z",
  solid: "M8 2a6 6 0 0 0 0 12Z",
});
export const Mask = symbol("Mask", {
  guide: "M5 10.75a5 5 0 1 0 5.75-5.75 M1.75 1.75h9v9h-9Z",
  solid: "M10.75 5a5.75 5.75 0 0 0-5.75 5.75h5.75Z",
});
export const StrokeWidth = symbol("StrokeWidth", {
  line: "M2 2h12M2 14h12M5.8 6.4 8 4.3l2.2 2.1M8 4.3v7.4m-2.2-2.1L8 11.7l2.2-2.1",
});
export const Variable = symbol("Variable", {
  line: "M8 1.5 13.7 4.7v6.6L8 14.5l-5.7-3.2V4.7Z",
  solid: "M6.25 8a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 0 0-3.5 0",
});
export const EffectStyle = symbol("EffectStyle", {
  line: "M2 2.5h9v9H2Z",
  solid: "M12.5 5H14v9H5v-1.5h7.5Z",
});
export const StyleSwatch = symbol("StyleSwatch", {
  line: "M2 2h8v8H2ZM13.5 5.5v8h-8",
  solid: "M2 10a8 8 0 0 1 8-8v8Z",
});
export const Sparkles = symbol("Sparkles", {
  line: "M8 1.8Q8 8 14.2 8 8 8 8 14.2 8 8 1.8 8 8 8 8 1.8Z",
});
export const FreeLayout = symbol("FreeLayout", {
  line: "M1.8 1.8h5.5v5.5H1.8Zm7 7h5.4v5.4H8.8Z",
});
export const RowLayout = symbol("RowLayout", {
  line: "M1.8 3.2h4.3v9.6H1.8Zm8.1 0h4.3v9.6H9.9Z",
});
export const ColumnLayout = symbol("ColumnLayout", {
  line: "M3.2 1.8h9.6v4.3H3.2Zm0 8.1h9.6v4.3H3.2Z",
});
export const Grid2X2 = symbol("Grid2X2", {
  line: "M2 2h12v12H2ZM8 2v12M2 8h12",
});
export const Space = symbol("Space", {
  line: "M2 3v10M14 3v10M5 8h6M5 6v4M11 6v4",
});
export const AbsolutePosition = symbol("AbsolutePosition", {
  line: "M2 9V2h7m-3 4h7.5v7.5H6Z",
  solid: "M.8 2a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0",
});
export const Tidy = symbol("Tidy", {
  line: "M2 2h4v4H2Zm0 8h4v4H2ZM9 4h5m-5 8h5",
});
export const Flatten = symbol("Flatten", { line: "M2 2h8v4h4v8H6v-4H2Z" });
export const Union = symbol("Union", {
  guide: "M2 2h8v8H2ZM6 6h8v8H6Z",
  solid: "M2 2h8v4h4v8H6v-4H2Z",
});
export const Subtract = symbol("Subtract", {
  guide: "M2 2h8v8H2ZM6 6h8v8H6Z",
  solid: "M2 2h8v4H6v4H2Z",
});
export const Intersect = symbol("Intersect", {
  guide: "M2 2h8v8H2ZM6 6h8v8H6Z",
  solid: "M6 6h4v4H6Z",
});
export const Exclude = symbol("Exclude", {
  guide: "M2 2h8v8H2ZM6 6h8v8H6Z",
  solid: "M2 2h8v4H6v4H2ZM10 6h4v8H6v-4h4Z",
});
export const SmoothAnchor = symbol("SmoothAnchor", {
  guide: "M2 14a6 6 0 0 1 4-6m4 0a6 6 0 0 1 4 6 M6 6h4v4H6ZM2 8h4m4 0h4",
  solid:
    "M.9 8a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 0 0-2.2 0M12.9 8a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 0 0-2.2 0",
});
export const BranchPath = symbol("BranchPath", {
  line: "M2.5 13.5V9a6 6 0 0 1 6-6H13M2.5 13.5a5 5 0 0 1 5-5H11",
  solid:
    "M11.6 3a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 0 0-2.8 0M9.6 8.5a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 0 0-2.8 0",
});
export const LocateFixed = symbol("LocateFixed", {
  line: "M3 6.3V3h3.3m3.4 0H13v3.3m0 3.4V13H9.7m-3.4 0H3V9.7",
  solid: "M6.3 8a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0",
});
export const Play = symbol("Play", { line: "M4 2.3 13.5 8 4 13.7Z" });
export const Stop = symbol("Stop", { solid: "M3 3h10v10H3Z" });
export const MainComponent = symbol("MainComponent", {
  line: "M6 4.2 10.8 9 6 13.8 1.2 9ZM10.5 2H14v3.5M9.8 6.2 14 2",
});
export const DetachInstance = symbol("DetachInstance", {
  line: "M5.5 1.5 9 5 5.5 8.5 2 5ZM10.5 7.5 14 11l-3.5 3.5L7 11Z",
});
export const ExportProject = symbol("ExportProject", {
  line: "M8 10V1.8M4.7 5.1 8 1.8l3.3 3.3M2 9.5v4h12v-4",
});
export const Lock = symbol("Lock", {
  line: "M5 7V5a3 3 0 0 1 6 0v2",
  solid: "M3 7h10v7H3Z",
});
export const Unlock = symbol("Unlock", {
  line: "M5 7V5a3 3 0 0 1 6 0M3 7h10v7H3Z",
});
export const FlipHorizontal2 = symbol("FlipHorizontal2", {
  line: "M8 2v2m0 3v2m0 3v2M5 4 1.5 11H5Zm6 0 3.5 7H11Z",
});
export const FlipVertical2 = symbol("FlipVertical2", {
  line: "M2 8h2m3 0h2m3 0h2M4 5 11 1.5V5Zm0 6 7 3.5V11Z",
});
export const LinkEndpoints = symbol("LinkEndpoints", {
  line: "M2 10V4h4m8 2v6h-4M5 11l6-6",
  solid: "M1 9h3v3H1ZM12 3h3v3h-3Z",
});
export const OutlinePath = symbol("OutlinePath", {
  line: "M3 5v6m2 2h6m2-2V5m-2-2H5M1.5 1.5h3v3h-3Zm10 0h3v3h-3Zm0 10h3v3h-3Zm-10 0h3v3h-3Z",
});
export const ReleaseMask = symbol("ReleaseMask", {
  line: "M2 6V2h8M2 9v1h3m5-5v5H8m-.6 3a5 5 0 0 0 5.6-7M1.8 14.2 14.2 1.8",
});
export const MatchColor = symbol("MatchColor", {
  line: "M2 5a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM8 11a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z M12 2v4m-2-2h4",
});
export const DevReady = symbol("DevReady", {
  line: "M5 3.5 1.5 8 5 12.5M10 3.5 13.5 8l-1 1.2 M8.5 12.2 10.5 14 14.5 10",
});
export const TextSpacing = symbol("TextSpacing", {
  line: "M2 10 5 2.5 8 10M3 7.5h4m3-5H14m-2 0V10M2 12v2m0-1h12m0-1v2",
});
export const TextLeading = symbol("TextLeading", {
  line: "M7 3h7M7 8h5m-5 5h7M3 2v12m-2-2 2 2 2-2M1 4l2-2 2 2",
});
export const DropShadow = symbol("DropShadow", {
  line: "M3 3h10v8H3Z",
  solid: "M3 12.5h10V14H3z",
});
export const InnerShadow = symbol("InnerShadow", {
  line: "M3 3h10v10H3Z",
  solid: "M4.5 4.5h7V6h-7z",
});
export const GlassLens = symbol("GlassLens", {
  line: "M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM4.6 7.3a3.5 3.5 0 0 1 2.7-2.7m4.1 4.1a3.5 3.5 0 0 1-2.7 2.7",
});
export const GripVertical = symbol("GripVertical", {
  base: Lucide.GripVertical,
});
export const LayerBlur = symbol("LayerBlur", {
  line: "M8 2a6 6 0 1 0 0 12",
  solid:
    "M10 2h1.6v1.6H10ZM10 7.2h1.6v1.6H10Zm0 5.2h1.6V14H10ZM13 4.5h1.6v1.6H13Zm0 5h1.6v1.6H13Z",
});
export const BackdropBlur = symbol("BackdropBlur", {
  line: "M2 2h8v2M2 2v8h2m2-4h8v8H6Z",
  solid: "M8 8h2v2H8Zm3 3h2v2h-2Z",
});
export const SpaceX = symbol("SpaceX", {
  line: "M1.5 2v12m13-12v12M4.5 5v6m7-6v6M6.8 8h2.4",
});
export const SpaceY = symbol("SpaceY", {
  line: "M2 1.5h12m-12 13h12M5 4.5h6m-6 7h6M8 6.8v2.4",
});
export const RemoveVariant = symbol("RemoveVariant", {
  line: "M6 4 11 9l-5 5-5-5ZM9 2.5h5.5",
});
export const PreviewImage = symbol("PreviewImage", {
  line: "M2 2.5h12v11H2ZM4 8q4-6 8 0-4 6-8 0Z",
  solid: "M7 8a1 1 0 1 0 2 0 1 1 0 0 0-2 0",
});
export const ControlButton = symbol("ControlButton", {
  line: "M1.5 4h13v8h-13ZM6 8h4",
});
export const ControlCheckbox = symbol("ControlCheckbox", {
  line: "M3.5 2h9a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2ZM5 8l2 2 4-4",
});
export const ControlInput = symbol("ControlInput", {
  line: "M1.5 4h13v8h-13ZM5 6.5v3",
});
export const ControlSlider = symbol("ControlSlider", {
  line: "M1.5 8h13",
  solid: "M7 8a2.8 2.8 0 1 0 5.6 0 2.8 2.8 0 1 0-5.6 0",
});
export const ControlStepper = symbol("ControlStepper", {
  line: "M1.5 8h4m5 0h4m-2-2v4",
  guide: "M8 3v10",
});
export const ControlSegmented = symbol("ControlSegmented", {
  line: "M1.5 4h13v8h-13ZM10 4v8",
  solid: "M1.5 4H6v8H1.5Z",
});
export const ControlProgress = symbol("ControlProgress", {
  line: "M4 5.5h8a2.5 2.5 0 0 1 0 5H4a2.5 2.5 0 1 1 0-5Z",
  solid: "M4 5.5h5v5H4a2.5 2.5 0 1 1 0-5Z",
});
export const SelectionSet = symbol("SelectionSet", {
  line: "M8 1l3 3-3 3-3-3Zm-4 4 3 3-3 3-3-3Zm8 0 3 3-3 3-3-3ZM8 9l3 3-3 3-3-3Z",
});
export const MoveUp = symbol("MoveUp", { line: "M4 9 8 5l4 4M8 5v9M3 2h10" });
export const MoveDown = symbol("MoveDown", {
  line: "M4 7l4 4 4-4m-4 4V2M3 14h10",
});

// Familiar commands use the library outlines on the same sizing and color system.
export const AlertCircle = symbol("AlertCircle", { base: Lucide.AlertCircle });
export const AlertTriangle = symbol("AlertTriangle", {
  base: Lucide.AlertTriangle,
});
export const AlignCenter = symbol("AlignCenter", { base: Lucide.AlignCenter });
export const AlignCenterHorizontal = symbol("AlignCenterHorizontal", {
  base: Lucide.AlignCenterHorizontal,
});
export const AlignCenterVertical = symbol("AlignCenterVertical", {
  base: Lucide.AlignCenterVertical,
});
export const AlignEndHorizontal = symbol("AlignEndHorizontal", {
  base: Lucide.AlignEndHorizontal,
});
export const AlignEndVertical = symbol("AlignEndVertical", {
  base: Lucide.AlignEndVertical,
});
export const AlignHorizontalSpaceAround = symbol("AlignHorizontalSpaceAround", {
  base: Lucide.AlignHorizontalSpaceAround,
});
export const AlignJustify = symbol("AlignJustify", {
  base: Lucide.AlignJustify,
});
export const AlignLeft = symbol("AlignLeft", { base: Lucide.AlignLeft });
export const AlignRight = symbol("AlignRight", { base: Lucide.AlignRight });
export const AlignStartHorizontal = symbol("AlignStartHorizontal", {
  base: Lucide.AlignStartHorizontal,
});
export const AlignStartVertical = symbol("AlignStartVertical", {
  base: Lucide.AlignStartVertical,
});
export const AlignVerticalJustifyCenter = symbol("AlignVerticalJustifyCenter", {
  base: Lucide.AlignVerticalJustifyCenter,
});
export const AlignVerticalJustifyEnd = symbol("AlignVerticalJustifyEnd", {
  base: Lucide.AlignVerticalJustifyEnd,
});
export const AlignVerticalJustifyStart = symbol("AlignVerticalJustifyStart", {
  base: Lucide.AlignVerticalJustifyStart,
});
export const AlignVerticalSpaceAround = symbol("AlignVerticalSpaceAround", {
  base: Lucide.AlignVerticalSpaceAround,
});
export const AppWindow = symbol("AppWindow", { base: Lucide.AppWindow });
export const Archive = symbol("Archive", { base: Lucide.Archive });
export const ArrowLeft = symbol("ArrowLeft", { base: Lucide.ArrowLeft });
export const ArrowRight = symbol("ArrowRight", { base: Lucide.ArrowRight });
export const ArrowUp = symbol("ArrowUp", { base: Lucide.ArrowUp });
export const ArrowUpRight = symbol("ArrowUpRight", {
  base: Lucide.ArrowUpRight,
});
export const AtSign = symbol("AtSign", { base: Lucide.AtSign });
export const Bold = symbol("Bold", { base: Lucide.Bold });
export const BookOpen = symbol("BookOpen", { base: Lucide.BookOpen });
export const Bot = symbol("Bot", { base: Lucide.Bot });
export const Box = symbol("Box", { base: Lucide.Box });
export const Cable = symbol("Cable", { base: Lucide.Cable });
export const CaseSensitive = symbol("CaseSensitive", {
  base: Lucide.CaseSensitive,
});
export const Check = symbol("Check", { base: Lucide.Check });
export const CheckCircle2 = symbol("CheckCircle2", {
  base: Lucide.CheckCircle2,
});
export const ChevronDown = symbol("ChevronDown", { base: Lucide.ChevronDown });
export const ChevronLeft = symbol("ChevronLeft", { base: Lucide.ChevronLeft });
export const ChevronRight = symbol("ChevronRight", {
  base: Lucide.ChevronRight,
});
export const ChevronUp = symbol("ChevronUp", { base: Lucide.ChevronUp });
export const ChevronsDownUp = symbol("ChevronsDownUp", {
  base: Lucide.ChevronsDownUp,
});
export const Circle = symbol("Circle", { base: Lucide.Circle });
export const Clock3 = symbol("Clock3", { base: Lucide.Clock3 });
export const Code2 = symbol("Code2", { base: Lucide.Code2 });
export const Columns3 = symbol("Columns3", { base: Lucide.Columns3 });
export const Combine = symbol("Combine", { base: Lucide.Combine });
export const Compass = symbol("Compass", { base: Lucide.Compass });
export const Component = symbol("Component", {
  line: "M8 1.5 14.5 8 8 14.5 1.5 8Z",
  solid: "M8 4.9 11.1 8 8 11.1 4.9 8Z",
});
export const Copy = symbol("Copy", { base: Lucide.Copy });
export const CopyCheck = symbol("CopyCheck", { base: Lucide.CopyCheck });
export const Cpu = symbol("Cpu", { base: Lucide.Cpu });
export const Crop = symbol("Crop", { base: Lucide.Crop });
export const Diamond = symbol("Diamond", { base: Lucide.Diamond });
export const Download = symbol("Download", { base: Lucide.Download });
export const Ellipsis = symbol("Ellipsis", { base: Lucide.Ellipsis });
export const Eraser = symbol("Eraser", { base: Lucide.Eraser });
export const ExternalLink = symbol("ExternalLink", {
  base: Lucide.ExternalLink,
});
export const Eye = symbol("Eye", { base: Lucide.Eye });
export const EyeOff = symbol("EyeOff", { base: Lucide.EyeOff });
export const File = symbol("File", { base: Lucide.File });
export const FileCode2 = symbol("FileCode2", { base: Lucide.FileCode2 });
export const FileDiff = symbol("FileDiff", { base: Lucide.FileDiff });
export const FileInput = symbol("FileInput", { base: Lucide.FileInput });
export const FilePlus2 = symbol("FilePlus2", { base: Lucide.FilePlus2 });
export const FileText = symbol("FileText", { base: Lucide.FileText });
export const Files = symbol("Files", { base: Lucide.Files });
export const FlaskConical = symbol("FlaskConical", {
  base: Lucide.FlaskConical,
});
export const Folder = symbol("Folder", { base: Lucide.Folder });
export const FolderArchive = symbol("FolderArchive", {
  base: Lucide.FolderArchive,
});
export const FolderOpen = symbol("FolderOpen", { base: Lucide.FolderOpen });
export const FolderPlus = symbol("FolderPlus", { base: Lucide.FolderPlus });
export const FolderSearch = symbol("FolderSearch", {
  base: Lucide.FolderSearch,
});
export const FolderSync = symbol("FolderSync", { base: Lucide.FolderSync });
export const Frame = symbol("Frame", { base: Lucide.Frame });
export const GitCompareArrows = symbol("GitCompareArrows", {
  base: Lucide.GitCompareArrows,
});
export const Globe = symbol("Globe", { base: Lucide.Globe });
export const Grid3X3 = symbol("Grid3X3", { base: Lucide.Grid3X3 });
export const Group = symbol("Group", { base: Lucide.Group });
export const Hand = symbol("Hand", { base: Lucide.Hand });
export const HardDriveDownload = symbol("HardDriveDownload", {
  base: Lucide.HardDriveDownload,
});
export const HelpCircle = symbol("HelpCircle", { base: Lucide.HelpCircle });
export const History = symbol("History", { base: Lucide.History });
export const House = symbol("House", { base: Lucide.House });
export const Image = symbol("Image", { base: Lucide.Image });
export const ImagePlus = symbol("ImagePlus", { base: Lucide.ImagePlus });
export const Inbox = symbol("Inbox", { base: Lucide.Inbox });
export const Info = symbol("Info", { base: Lucide.Info });
export const Italic = symbol("Italic", { base: Lucide.Italic });
export const Layers = symbol("Layers", { base: Lucide.Layers });
export const Layers2 = symbol("Layers2", { base: Lucide.Layers2 });
export const LayoutGrid = symbol("LayoutGrid", { base: Lucide.LayoutGrid });
export const LayoutPanelTop = symbol("LayoutPanelTop", {
  base: Lucide.LayoutPanelTop,
});
export const Library = symbol("Library", { base: Lucide.Library });
export const Link2 = symbol("Link2", { base: Lucide.Link2 });
export const List = symbol("List", { base: Lucide.List });
export const ListFilter = symbol("ListFilter", { base: Lucide.ListFilter });
export const LoaderCircle = symbol("LoaderCircle", {
  base: Lucide.LoaderCircle,
});
export const Magnet = symbol("Magnet", { base: Lucide.Magnet });
export const Map = symbol("Map", { base: Lucide.Map });
export const MapPin = symbol("MapPin", { base: Lucide.MapPin });
export const Maximize = symbol("Maximize", { base: Lucide.Maximize });
export const Maximize2 = symbol("Maximize2", { base: Lucide.Maximize2 });
export const Menu = symbol("Menu", { base: Lucide.Menu });
export const MessageSquare = symbol("MessageSquare", {
  base: Lucide.MessageSquare,
});
export const MessageSquarePlus = symbol("MessageSquarePlus", {
  base: Lucide.MessageSquarePlus,
});
export const MessagesSquare = symbol("MessagesSquare", {
  base: Lucide.MessagesSquare,
});
export const Minimize2 = symbol("Minimize2", { base: Lucide.Minimize2 });
export const Minus = symbol("Minus", { base: Lucide.Minus });
export const Monitor = symbol("Monitor", { base: Lucide.Monitor });
export const Moon = symbol("Moon", { base: Lucide.Moon });
export const MousePointer2 = symbol("MousePointer2", {
  base: Lucide.MousePointer2,
});
export const MousePointerClick = symbol("MousePointerClick", {
  base: Lucide.MousePointerClick,
});
export const Network = symbol("Network", { base: Lucide.Network });
export const Package = symbol("Package", { base: Lucide.Package });
export const PackageCheck = symbol("PackageCheck", {
  base: Lucide.PackageCheck,
});
export const PackagePlus = symbol("PackagePlus", { base: Lucide.PackagePlus });
export const Paintbrush = symbol("Paintbrush", { base: Lucide.Paintbrush });
export const Palette = symbol("Palette", { base: Lucide.Palette });
export const PanelLeft = symbol("PanelLeft", { base: Lucide.PanelLeft });
export const PanelRight = symbol("PanelRight", { base: Lucide.PanelRight });
export const PanelsTopLeft = symbol("PanelsTopLeft", {
  base: Lucide.PanelsTopLeft,
});
export const PenTool = symbol("PenTool", { base: Lucide.PenTool });
export const Pencil = symbol("Pencil", { base: Lucide.Pencil });
export const Pentagon = symbol("Pentagon", { base: Lucide.Pentagon });
export const Pin = symbol("Pin", { base: Lucide.Pin });
export const PinOff = symbol("PinOff", { base: Lucide.PinOff });
export const Pipette = symbol("Pipette", { base: Lucide.Pipette });
export const Plus = symbol("Plus", { base: Lucide.Plus });
export const Presentation = symbol("Presentation", {
  base: Lucide.Presentation,
});
export const Redo2 = symbol("Redo2", { base: Lucide.Redo2 });
export const RefreshCw = symbol("RefreshCw", { base: Lucide.RefreshCw });
export const RemoveFormatting = symbol("RemoveFormatting", {
  base: Lucide.RemoveFormatting,
});
export const Replace = symbol("Replace", { base: Lucide.Replace });
export const RotateCcw = symbol("RotateCcw", { base: Lucide.RotateCcw });
export const Rows3 = symbol("Rows3", { base: Lucide.Rows3 });
export const Rss = symbol("Rss", { base: Lucide.Rss });
export const Ruler = symbol("Ruler", { base: Lucide.Ruler });
export const Save = symbol("Save", { base: Lucide.Save });
export const Scaling = symbol("Scaling", { base: Lucide.Scaling });
export const ScanLine = symbol("ScanLine", { base: Lucide.ScanLine });
export const Scissors = symbol("Scissors", { base: Lucide.Scissors });
export const Search = symbol("Search", { base: Lucide.Search });
export const Send = symbol("Send", { base: Lucide.Send });
export const Settings2 = symbol("Settings2", { base: Lucide.Settings2 });
export const Shapes = symbol("Shapes", { base: Lucide.Shapes });
export const Share2 = symbol("Share2", { base: Lucide.Share2 });
export const ShieldCheck = symbol("ShieldCheck", { base: Lucide.ShieldCheck });
export const Slash = symbol("Slash", { base: Lucide.Slash });
export const SlidersHorizontal = symbol("SlidersHorizontal", {
  base: Lucide.SlidersHorizontal,
});
export const Smartphone = symbol("Smartphone", { base: Lucide.Smartphone });
export const Spline = symbol("Spline", { base: Lucide.Spline });
export const Square = symbol("Square", { base: Lucide.Square });
export const SquareDashed = symbol("SquareDashed", {
  base: Lucide.SquareDashed,
});
export const Star = symbol("Star", { base: Lucide.Star });
export const Strikethrough = symbol("Strikethrough", {
  base: Lucide.Strikethrough,
});
export const Sun = symbol("Sun", { base: Lucide.Sun });
export const Tablet = symbol("Tablet", { base: Lucide.Tablet });
export const Trash2 = symbol("Trash2", { base: Lucide.Trash2 });
export const Type = symbol("Type", { base: Lucide.Type });
export const Underline = symbol("Underline", { base: Lucide.Underline });
export const Undo2 = symbol("Undo2", { base: Lucide.Undo2 });
export const Unlink = symbol("Unlink", { base: Lucide.Unlink });
export const Unlink2 = symbol("Unlink2", { base: Lucide.Unlink2 });
export const Unplug = symbol("Unplug", { base: Lucide.Unplug });
export const Upload = symbol("Upload", { base: Lucide.Upload });
export const Wand2 = symbol("Wand2", { base: Lucide.Wand2 });
export const Watch = symbol("Watch", { base: Lucide.Watch });
export const WrapText = symbol("WrapText", { base: Lucide.WrapText });
export const Wrench = symbol("Wrench", { base: Lucide.Wrench });
export const X = symbol("X", { base: Lucide.X });
export const Zap = symbol("Zap", { base: Lucide.Zap });

export const ToggleLeft = symbol("ToggleLeft", { base: Lucide.ToggleLeft });
export const ProgressDot = symbol("ProgressDot", {
  solid: "M3 8a5 5 0 1 0 10 0 5 5 0 1 0-10 0",
});
