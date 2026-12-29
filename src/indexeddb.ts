/**
 * IndexedDB 持久化。给 defineStore 的 persist.storage 用。
 * 浏览器没有 indexedDB 时，getItem / setItem / removeItem 返回拒绝的 Promise，
 * defineStore 会忽略错误并保留内存里的 state。
 *
 * @example
 * const storage = createIndexedDBStorage();
 * const store = defineStore("theme", {
 *   state: { mode: "light" },
 *   persist: { storage, ttl: 86400 },
 * });
 */

export interface IndexedDBStorageOptions {
  /** 数据库名，默认 dreamer-store */
  dbName?: string;
  /** 对象仓库名，默认 state。改名后需要同时提高 version */
  storeName?: string;
  /** 数据库版本，默认 1 */
  version?: number;
}

interface IDBRequestLike {
  result: unknown;
  error: { message?: string } | null;
  onsuccess: ((ev: { target: IDBRequestLike }) => void) | null;
  onerror: ((ev: { target: IDBRequestLike }) => void) | null;
}

interface IDBOpenRequestLike extends IDBRequestLike {
  onupgradeneeded:
    | ((ev: { target: IDBOpenRequestLike }) => void)
    | null;
}

interface ObjectStoreNamesLike {
  contains(name: string): boolean;
}

interface ObjectStoreLike {
  get(key: string): IDBRequestLike;
  put(value: string, key: string): IDBRequestLike;
  delete(key: string): IDBRequestLike;
}

interface DatabaseLike {
  objectStoreNames: ObjectStoreNamesLike;
  createObjectStore(name: string): unknown;
  transaction(
    storeNames: string[],
    mode: "readonly" | "readwrite",
  ): { objectStore(name: string): ObjectStoreLike };
  onclose: (() => void) | null;
}

interface IndexedDBLike {
  open(name: string, version?: number): IDBOpenRequestLike;
}

/** defineStore 能直接拿去当 persist.storage 的 IndexedDB。 */
export function createIndexedDBStorage(
  options: IndexedDBStorageOptions = {},
): {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
} {
  const dbName = options.dbName ?? "dreamer-store";
  const storeName = options.storeName ?? "state";
  const version = options.version ?? 1;
  let opening: Promise<DatabaseLike> | null = null;
  let chain: Promise<unknown> = Promise.resolve();

  // 读写串成一条链，后面的读能看到前面的写。
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.then(() => undefined, () => undefined);
    return run;
  }

  function open(): Promise<DatabaseLike> {
    if (opening) return opening;
    const indexedDB = (globalThis as { indexedDB?: IndexedDBLike }).indexedDB;
    if (!indexedDB) {
      return Promise.reject(new Error("indexedDB is not available"));
    }
    opening = new Promise((resolve, reject) => {
      let request: IDBOpenRequestLike;
      try {
        request = indexedDB.open(dbName, version);
      } catch (error) {
        opening = null;
        reject(error);
        return;
      }
      request.onerror = () => {
        opening = null;
        reject(request.error ?? new Error("indexedDB open failed"));
      };
      request.onupgradeneeded = (event) => {
        const db = event.target.result as DatabaseLike;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      };
      request.onsuccess = () => {
        const db = request.result as DatabaseLike;
        db.onclose = () => {
          opening = null;
        };
        resolve(db);
      };
    });
    return opening;
  }

  function run<T>(
    mode: "readonly" | "readwrite",
    op: (store: ObjectStoreLike) => IDBRequestLike,
    read: (request: IDBRequestLike) => T,
  ): Promise<T> {
    return enqueue(() =>
      open().then((db) =>
        new Promise<T>((resolve, reject) => {
          const store = db.transaction([storeName], mode).objectStore(
            storeName,
          );
          const request = op(store);
          request.onerror = () => {
            reject(request.error ?? new Error("indexedDB request failed"));
          };
          request.onsuccess = () => {
            resolve(read(request));
          };
        })
      )
    );
  }

  return {
    getItem(key) {
      return run("readonly", (store) => store.get(key), (request) => {
        const value = request.result;
        return typeof value === "string" ? value : null;
      });
    },
    setItem(key, value) {
      return run(
        "readwrite",
        (store) => store.put(value, key),
        () => undefined,
      );
    },
    removeItem(key) {
      return run("readwrite", (store) => store.delete(key), () => undefined);
    },
  };
}
