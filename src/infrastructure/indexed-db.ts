export function query<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// A successful request can still be rolled back. Wait for the transaction itself.
export function transactionDone(
  tx: IDBTransaction,
  abortMessage = "写入中断",
): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error(abortMessage));
  });
}
