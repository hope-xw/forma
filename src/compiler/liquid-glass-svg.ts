import { encodeBase64 } from "../domain/asset-bytes";
import { encodePng } from "../domain/png";
import type { DesignNode } from "../domain/document";
import { lensFor } from "../runtime/FormaRuntime";
import { glassCorner, type liquidGlassSettings } from "./liquid-glass";

type Material = NonNullable<ReturnType<typeof liquidGlassSettings>>;
type Define = (
  tag: string,
  attributes: Record<string, unknown>,
  content: string,
) => string;

function png(bytes: Uint8ClampedArray, width: number, height: number) {
  return (
    "data:image/png;base64," +
    encodeBase64(
      encodePng(
        new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length),
        width,
        height,
        width * 4,
      ),
    )
  );
}

// Reuse the lens field without sampling or rasterizing the foreground layers.
// A single selected control can have no backdrop. It still exports its tint,
// specular edge and editable artwork over transparency.
export function liquidGlassSvg(
  node: DesignNode,
  material: Material,
  w: number,
  h: number,
  fill: string,
  behind: string | undefined,
  define: Define,
) {
  const s = node.style;
  const radii = s.corners
    ? [s.corners.tl, s.corners.tr, s.corners.br, s.corners.bl]
    : [s.radius, s.radius, s.radius, s.radius];
  const curves = glassCorner(node, w, h);
  const lens = lensFor(
    w,
    h,
    radii.map((r) => Math.min(w / 2, h / 2, r)),
    2,
    node.type === "ellipse",
    png,
    curves?.corner,
    curves?.corners,
  );
  const alpha = s.fillOpacity ?? 1;
  const density = alpha * material.density;
  const light = material.highlight / 100;
  const area = { x: 0, y: 0, width: w, height: h };
  const region = `x="0" y="0" width="${w}" height="${h}"`;
  const image = (data: string) =>
    `${region} preserveAspectRatio="none" href="${data}"`;
  let content = "";
  if (behind && material.canSample) {
    const { saturation, blur, refraction } = material;
    const primitives = [
      `<feColorMatrix type="saturate" values="${saturation}"/>`,
      s.backdropBrightness !== undefined &&
        "<feComponentTransfer>" +
          ["R", "G", "B"]
            .map(
              (c) =>
                `<feFunc${c} type="linear" slope="${s.backdropBrightness}"/>`,
            )
            .join("") +
          "</feComponentTransfer>",
      `<feGaussianBlur stdDeviation="${lens ? Math.min(blur, 1.05) : blur}" edgeMode="duplicate" result="base"/>`,
    ];
    const refract = lens && refraction > 0;
    if (lens && refract)
      primitives.push(
        `<feImage ${image(lens.field)} result="field"/>`,
        `<feDisplacementMap in="base" in2="field" xChannelSelector="R" yChannelSelector="G" scale="${lens.depth * refraction * 0.049}" result="edge"/>`,
      );
    if (lens && blur > 0) {
      const input = refract ? "edge" : "base";
      primitives.push(
        `<feGaussianBlur in="${input}" stdDeviation="${blur}" edgeMode="duplicate" result="soft"/>`,
        `<feImage ${image(lens.body)} result="interior"/>`,
        '<feComposite in="soft" in2="interior" operator="in" result="center"/>',
        `<feComposite in="center" in2="${input}" operator="over"/>`,
      );
    }
    const filter = define(
      "filter",
      {
        ...area,
        filterUnits: "userSpaceOnUse",
        "color-interpolation-filters": "sRGB",
      },
      primitives.filter(Boolean).join(""),
    );
    content += `<g filter="url(#${filter})"><use href="#${behind}"/></g>`;
  }
  content += `<rect ${region} fill="${fill}" opacity="${density}"/>`;
  if (light > 0 && lens)
    content += `<image ${image(lens.sheen)} opacity="${light}"/>`;
  return content;
}
