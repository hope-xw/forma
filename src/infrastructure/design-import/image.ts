import { assetHash, encodeBase64 } from "../../domain/asset-bytes";
import { inspectImageBytes } from "../../domain/image-bytes";
import type { ImageAsset } from "../../domain/images";

export { inspectImageBytes };

export async function importImageBytes(
  bytes: Uint8Array,
  name: string,
): Promise<{ id: string; image: ImageAsset }> {
  const info = inspectImageBytes(bytes);
  return {
    id: "img-" + (await assetHash(bytes)),
    image: {
      name: name.slice(0, 255) || "图片",
      width: info.width,
      height: info.height,
      data: "data:image/" + info.mime + ";base64," + encodeBase64(bytes),
    },
  };
}
