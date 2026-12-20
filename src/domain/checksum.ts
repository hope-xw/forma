const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let bit = 0; bit < 8; bit++)
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});
export function crc32(bytes: Uint8Array) {
  let checksum = -1;
  for (const value of bytes)
    checksum = crcTable[(checksum ^ value) & 255] ^ (checksum >>> 8);
  return (checksum ^ -1) >>> 0;
}
