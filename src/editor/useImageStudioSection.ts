import { useRef, useState } from "react";
import type { ImageStudioAction } from "./agent/models";
export type ImageStudioAspectRatio = "1:1" | "16:9" | "9:16" | "4:3";

export const IMAGE_STUDIO_ASPECT_RATIOS: readonly ImageStudioAspectRatio[] = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
];

export interface ImageStudioSectionProps {
  hasImage: boolean;
  disabled?: boolean;
  configured: boolean;
  busy: boolean;
  activeAction?: ImageStudioAction | null;
  error?: string;
  lastNote?: string;
  onGenerate(prompt: string, aspectRatio: string): void;
  onReplaceBg(prompt: string): void;
  onRemoveBg(): void;
  onOpenConfig(): void;
}

export function useImageStudioSection({
  hasImage,
  disabled = false,
  configured,
  busy,
  activeAction = null,
  error,
  lastNote,
  onGenerate,
  onReplaceBg,
  onRemoveBg,
  onOpenConfig,
}: ImageStudioSectionProps) {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<ImageStudioAspectRatio>("1:1");
  const [localHint, setLocalHint] = useState("");
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const controlsLocked = disabled || busy;
  const generateDisabled = controlsLocked || !configured;
  const replaceBgDisabled = controlsLocked || !hasImage || !configured;
  const removeBgDisabled = controlsLocked || !hasImage;

  const handleGenerate = () => {
    if (generateDisabled) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setLocalHint("请先输入生图描述词，再点击「AI 生图」");
      promptInputRef.current?.focus();
      return;
    }
    setLocalHint("");
    onGenerate(trimmed, aspectRatio);
  };

  const handleReplaceBg = () => {
    if (replaceBgDisabled) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setLocalHint("请输入期望的新背景描述，再点击「换背景」");
      promptInputRef.current?.focus();
      return;
    }
    setLocalHint("");
    onReplaceBg(trimmed);
  };

  const handleRemoveBg = () => {
    if (removeBgDisabled) return;
    setLocalHint("");
    onRemoveBg();
  };

  function handlePromptKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      handleGenerate();
    }
  }
  function editPrompt(event: React.ChangeEvent<HTMLInputElement>) {
    setPrompt(event.currentTarget.value);
    setLocalHint("");
  }
  return {
    hasImage,
    disabled,
    configured,
    busy,
    activeAction,
    error,
    lastNote,
    onOpenConfig,
    prompt,
    aspectRatio,
    setAspectRatio,
    localHint,
    promptInputRef,
    controlsLocked,
    generateDisabled,
    replaceBgDisabled,
    removeBgDisabled,
    handleGenerate,
    handleReplaceBg,
    handleRemoveBg,
    handlePromptKey,
    editPrompt,
  };
}
