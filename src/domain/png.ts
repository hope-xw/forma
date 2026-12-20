import { zlibSync } from "fflate";
import { crc32 } from "./checksum";

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  view.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
  return chunk;
}

// Use straight-alpha RGBA, one unfiltered scanline per row.
export function encodePng(
  pixels: Uint8Array,
  width: number,
  height: number,
  stride: number,
) {
  const header = new Uint8Array(13),
    view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const rowSize = width * 4 + 1;
  const rows = new Uint8Array(rowSize * height);
  for (let y = 0; y < height; y++)
    rows.set(
      pixels.subarray(y * stride, y * stride + width * 4),
      y * rowSize + 1,
    );
  const chunks = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlibSync(rows)),
    pngChunk("IEND", new Uint8Array()),
  ];
  const result = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let p = 0;
  for (const chunk of chunks) {
    result.set(chunk, p);
    p += chunk.length;
  }
  return result;
}
