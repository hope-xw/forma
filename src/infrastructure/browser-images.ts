import type { SvgPreview } from "../application/ports/assets";

export function createSvgPreview(svg: string): SvgPreview {
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  let released = false;
  return {
    url,
    release() {
      if (released) return;
      released = true;
      URL.revokeObjectURL(url);
    },
  };
}

export async function ensurePngDataUrl(dataUrl: string): Promise<string> {
  const isPng = /^data:image\/png;base64,/i.test(dataUrl);
  if (typeof document === "undefined" || typeof Image === "undefined") {
    if (isPng) return dataUrl;
    throw new Error("当前环境不支持转换非 PNG 图像，请先转换为 PNG 后重试");
  }
  const canvas = document.createElement("canvas");
  const probeCtx =
    typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (!probeCtx) {
    if (isPng) return dataUrl;
    throw new Error("无法创建 2D 画布上下文以转换 PNG");
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("无法解码当前图像以执行抠图"));
    el.src = dataUrl;
  });
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error("当前图像尺寸无效，无法执行抠图");
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") ?? probeCtx;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}
