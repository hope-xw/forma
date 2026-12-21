const identityQueues = new Map<string, Promise<void>>();
export async function withDocumentIdentityGuard<T>(
  fileKey: string,
  task: () => Promise<T>,
): Promise<T> {
  const previous = identityQueues.get(fileKey) ?? Promise.resolve();
  const result = previous.then(async () => {
    const locks = globalThis.navigator?.locks;
    return locks?.request
      ? locks.request(
          "forma:doc-identity:" + fileKey,
          { mode: "exclusive" },
          task,
        )
      : task();
  });
  const tail = result.then(
    () => {},
    () => {},
  );
  identityQueues.set(fileKey, tail);
  try {
    return await result;
  } finally {
    if (identityQueues.get(fileKey) === tail) identityQueues.delete(fileKey);
  }
}
