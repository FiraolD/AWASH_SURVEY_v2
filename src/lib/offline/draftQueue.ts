export type PendingHeaderPayload = {
  coverage: "comprehensive" | "third_party" | null;
  reportDate?: string;
  branchId: number | null;
  vehicleType: string;
  plateNo: string;
  engineNo: string;
  chassisNo: string;
  model: string;
  manufactureYear?: number | null;
  printLang: "en" | "am" | "om";
  remarks: string;
  claimRef: string;
  expectedVersion?: number;
};

type QueuedEntry = {
  reportId: string;
  payload: PendingHeaderPayload;
  queuedAt: number;
};

const DB_NAME = "awash-survey-offline";
const STORE_NAME = "pendingHeaders";

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "reportId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function queuePendingHeader(
  reportId: string,
  payload: PendingHeaderPayload,
): Promise<boolean> {
  const db = await openQueueDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const entry: QueuedEntry = { reportId, payload, queuedAt: Date.now() };
      store.put(entry);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getPendingHeader(reportId: string): Promise<QueuedEntry | null> {
  const db = await openQueueDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(reportId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as QueuedEntry | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearPendingHeader(reportId: string): Promise<void> {
  const db = await openQueueDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(reportId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
