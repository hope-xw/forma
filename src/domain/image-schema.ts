import { z } from "zod";
import { maxEncodedAssetLength } from "./asset-bytes";
export const imageId = z.string().regex(/^img-[a-f\d]{64}$/);
export const imageSchema = z.object({
  name: z.string().min(1).max(255),
  width: z.number().int().positive().max(32768),
  height: z.number().int().positive().max(32768),
  data: z
    .string()
    .max(maxEncodedAssetLength)
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/]+=*$/),
});
export const imageAssets = z.record(imageId, imageSchema);
export const imageFillSchema = z.object({
  assetId: imageId,
  opacity: z.number().min(0).max(1).optional(),
  fit: z.enum(["cover", "contain", "fill", "tile"]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  zoom: z.number().min(1).max(8),
  tileScale: z.number().min(0.1).max(8).optional(),
  rotation: z.number().finite().min(-360).max(360).optional(),
  brightness: z.number().min(0).max(2).optional(),
  contrast: z.number().min(0).max(2).optional(),
  saturation: z.number().min(0).max(2).optional(),
  exposure: z.number().min(-1).max(1).optional(),
  temperature: z.number().min(-1).max(1).optional(),
  tint: z.number().min(-1).max(1).optional(),
  highlights: z.number().min(-1).max(1).optional(),
  shadows: z.number().min(-1).max(1).optional(),
});
export type ImageAsset = z.infer<typeof imageSchema>;
export type ImageFill = z.infer<typeof imageFillSchema>;
