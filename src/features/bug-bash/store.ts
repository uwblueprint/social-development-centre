// Bug bash comments live in this browser only (IndexedDB), so they survive reloads and page changes
// until someone downloads them. No backend.

export type BugBashComment = {
  id: string;
  createdAt: string;
  url: string;
  path: string;
  pageTitle: string;
  viewport: { width: number; height: number };
  /** The selected area in viewport pixels; null when the whole screen was captured. */
  area: { x: number; y: number; width: number; height: number } | null;
  text: string;
  /** PNG of the selected area; null when the screenshot couldn't be taken. */
  image: Blob | null;
  userAgent: string;
};

const DB_NAME = "sdc-bug-bash";
const STORE = "comments";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = fn(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadComments(): Promise<BugBashComment[]> {
  const all = await run<BugBashComment[]>("readonly", (s) => s.getAll() as IDBRequest<BugBashComment[]>);
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const saveComment = (comment: BugBashComment) => run("readwrite", (s) => s.put(comment));
export const deleteComment = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearComments = () => run("readwrite", (s) => s.clear());
