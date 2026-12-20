export const acceptedDesignFiles = ".forma,.json,.sketch,.fig";
export const maxDesignBytes = 256 * 1024 * 1024;
export const maxNativeBytes = 512 * 1024 * 1024;
export function checkDesignFileSize(size: number, external = true) {
  const limit = external ? maxDesignBytes : maxNativeBytes;
  if (size > limit) throw Error(`设计文件超过 ${limit / 1024 / 1024} MiB`);
}
