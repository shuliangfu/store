/**
 * @module @dreamer/store
 *
 * 客户端状态管理库，采用与 view store 相同的调用方式。
 *
 * API：
 * - defineStore(key, config) — state / getters / actions / persist，返回 [get, set, getters?, actions?] 或单对象
 * - createIndexedDBStorage(options?) — IndexedDB 适配器，传给 persist.storage
 * persist.storage 的 getItem / setItem 可以同步返回，也可以返回 Promise。
 * persist.ttl 单位是秒；到期后删掉已存快照，下次启动不再恢复。
 * persist.fields 按字段设置 ttl 和 maxSize。数组只留末尾最新的若干条，到期只丢掉该字段。
 * 字段名必须是 state 自己的属性，否则 defineStore 抛错。
 * （store 无引用后由 WeakRef/FinalizationRegistry 自动从注册表清理，无单独导出 API）
 */

/** 全局 store 注册表 key，用于 code-split 下同一 key 取到同一实例 */
const KEY_STORE_REGISTRY = Symbol.for("dreamer.store.registry");
/** 支持自动回收时，注册表存 { ref: WeakRef(store) }，GC 后由 FinalizationRegistry 回调删除 key */
const KEY_FINALIZATION_REGISTRY = Symbol.for("dreamer.store.finalization");

type RegistryMap = Map<string, unknown | { ref: WeakRef<object> }>;

function getStoreRegistry(): RegistryMap {
  const g = globalThis as unknown as Record<symbol, RegistryMap>;
  if (!g[KEY_STORE_REGISTRY]) {
    g[KEY_STORE_REGISTRY] = new Map();
  }
  return g[KEY_STORE_REGISTRY];
}

function getFinalizationRegistry(): FinalizationRegistry<string> | null {
  if (typeof FinalizationRegistry === "undefined") return null;
  const g = globalThis as unknown as Record<
    symbol,
    FinalizationRegistry<string>
  >;
  if (!g[KEY_FINALIZATION_REGISTRY]) {
    g[KEY_FINALIZATION_REGISTRY] = new FinalizationRegistry<string>((key) => {
      getStoreRegistry().delete(key);
    });
  }
  return g[KEY_FINALIZATION_REGISTRY];
}

/** 从全局注册表取 store；同一 key 返回同一实例。若使用 WeakRef 且已被 GC 则返回 undefined。 */
function getGlobalStore(key: string): unknown {
  const map = getStoreRegistry();
  const entry = map.get(key);
  if (entry == null) return undefined;
  const withRef = entry as { ref?: WeakRef<object> };
  if (typeof withRef.ref?.deref === "function") {
    const v = withRef.ref.deref();
    if (v === undefined) {
      map.delete(key);
      return undefined;
    }
    return v;
  }
  return entry as unknown;
}

/** 将 store 注册到全局；若环境支持 WeakRef/FinalizationRegistry 则弱引用 + 自动回收，否则强引用。 */
function setGlobalStore(key: string, store: unknown): void {
  const map = getStoreRegistry();
  if (
    typeof WeakRef !== "undefined" &&
    getFinalizationRegistry() &&
    typeof store === "object" &&
    store !== null
  ) {
    const ref = new WeakRef(store as object);
    map.set(key, { ref });
    getFinalizationRegistry()!.register(store as object, key);
  } else {
    map.set(key, store);
  }
}

/** defineStore 用持久化存储。方法可以同步返回，也可以返回 Promise（IndexedDB）。 */
export interface StorageLike {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}

/** 单个字段的持久化限制。ttl 和 maxSize 可以只写一个。 */
export interface PersistFieldOptions {
  /**
   * 这个字段的失效时间（秒）。每次写入重新计时。
   * 到期后只丢掉这个字段的已存值，其它字段还在。
   * 当前页面上的值留着，下次启动这个字段回到初始值。
   */
  ttl?: number;
  /**
   * 这个字段是数组时，最多保留末尾多少条。小于 1 则不截断。
   * 新的一条用赋值追加到数组末尾。
   */
  maxSize?: number;
}

/** defineStore 用持久化配置 */
export interface CreateStorePersistOptions<T extends Record<string, unknown>> {
  /** 存储键名（不传时使用 defineStore 的 key） */
  key?: string;
  /** 存储实现；不传时使用 globalThis.localStorage（若存在） */
  storage?: StorageLike | null;
  /**
   * 整份快照的失效时间（秒）。每次写入重新计时。到期后删除全部已存数据。
   * 不传或小于等于 0 时不给整份快照设过期。当前页面上的 state 不会被清掉。
   */
  ttl?: number;
  /**
   * 按字段设置 ttl 和 maxSize。没点名的字段整份保存。
   * 字段名必须是 state 自己的属性。写了 state 上没有的名字，defineStore 抛错。
   *
   * @example
   * persist: { fields: { messages: { maxSize: 10000, ttl: 604800 } } }
   */
  fields?: { [K in keyof T]?: PersistFieldOptions };
  serialize?: (state: T) => string;
  deserialize?: (raw: string) => T;
}

export { createIndexedDBStorage } from "./indexeddb.ts";
export type { IndexedDBStorageOptions } from "./indexeddb.ts";

/** getters：通过 this 读 state，返回派生值 */
export type StoreGetters<T extends Record<string, unknown>> = Record<
  string,
  (this: T) => unknown
>;

/** action 内 this 基类型：state + setState */
export type StoreActionContextBase<T extends Record<string, unknown>> = T & {
  setState: (value: T | ((prev: T) => T)) => void;
};

/** action 内 this 完整类型：state + setState + 其它 actions（可 this.otherAction()） */
export type StoreActionContext<
  T extends Record<string, unknown>,
  A extends Record<string, (...args: unknown[]) => unknown>,
> = StoreActionContextBase<T> & A;

/** actions：通过 this 读写 state（直接 this.xxx = value 或 setState）、调用其它 action */
export type StoreActions<
  T extends Record<string, unknown>,
  A extends Record<string, (...args: unknown[]) => unknown> = Record<
    string,
    (...args: unknown[]) => unknown
  >,
> = {
  [K in keyof A]: (
    this: StoreActionContext<T, A>,
    // deno-lint-ignore no-explicit-any
    ...args: any[]
  ) => ReturnType<A[K]>;
};

/** defineStore 配置：state 必填，getters / actions / persist 可选 */
export interface CreateStoreConfig<
  T extends Record<string, unknown>,
  G extends StoreGetters<T> = StoreGetters<T>,
  A extends Record<string, (...args: unknown[]) => unknown> = Record<
    string,
    (...args: unknown[]) => unknown
  >,
> {
  /** 初始状态（会被浅拷贝） */
  state: T;
  /** 派生只读：每个 getter 通过 this 读 state */
  getters?: G;
  /** 方法：通过 this 读 state；可直接 this.xxx = value 赋值（与 view store 一致），也可 this.setState；this 上可访问其他 action */
  actions?: StoreActions<T, A>;
  /** 持久化：初始化从 storage 恢复，set 后写入 */
  persist?: CreateStorePersistOptions<T>;
  /** 默认 true 返回单对象；false 返回 [get, set, getters?, actions?] 元组 */
  asObject?: boolean;
}

/** 订阅函数：state 变更时调用，返回取消订阅函数 */
export type StoreSubscribe = (listener: () => void) => () => void;

/** store 上的 setState、subscribe、getState */
type StoreBuiltIn<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  setState: (value: T | ((prev: T) => T)) => void;
  subscribe: StoreSubscribe;
  getState: () => T;
};

/** 把交叉类型收成一个对象，查看类型时能直接看到字段 */
type Prettify<T> = { [K in keyof T]: T[K] };

/** 没传 getters / actions 时的占位。键是 never，不会混进 store */
type NoMembers = Record<never, never>;

/** 返回类型不参与泛型推断，旧版编辑器也不依赖内置 NoInfer */
type Hide<T> = [T][T extends unknown ? 0 : never];

/** 函数返回值。this 参数不参与推断 */
type CallReturn<F> = F extends (...args: infer _Args) => infer R ? R : F;

/** 对外可调用的 action：去掉 this，保留参数和返回值 */
type PublicActions<A> = {
  [K in keyof A]: A[K] extends (...args: infer P) => infer R ? (...args: P) => R
    : A[K];
};

/** 单对象上的 getter：读到的是返回值，不是函数 */
type GetterValues<G> = {
  [K in keyof G]: CallReturn<G[K]>;
};

/** 元组里的 getter：仍是无参函数 */
type GetterFns<G> = {
  [K in keyof G]: () => CallReturn<G[K]>;
};

type HasKeys<T> = [keyof T] extends [never] ? false : true;

/**
 * action 里的 this：当前 state、setState，以及同 store 的其它 action。
 * getter 的 this 只有 state，运行时不会挂上 action。
 */
type StoreActionThis<T extends Record<string, unknown>, A> = T & {
  setState: (value: T | ((prev: T) => T)) => void;
} & A;

type StoreSetter<T> = (value: T | ((prev: T) => T)) => void;

/** asObject: false 时的元组。没有 getters / actions 就不占位 */
type StoreTuple<T extends Record<string, unknown>, G, A> = HasKeys<G> extends
  true ? HasKeys<A> extends true ? [
      () => T,
      StoreSetter<T>,
      GetterFns<G>,
      PublicActions<A>,
    ]
  : [() => T, StoreSetter<T>, GetterFns<G>]
  : HasKeys<A> extends true ? [() => T, StoreSetter<T>, PublicActions<A>]
  : [() => T, StoreSetter<T>];

/** asObject 默认 true 时的单对象 */
type StoreObject<T extends Record<string, unknown>, G, A> = Prettify<
  T & StoreBuiltIn<T> & GetterValues<G> & PublicActions<A>
>;

/**
 * 只有 asObject 为 false 时才是元组。包一层元组，避免 boolean 被拆成对象 | 元组，
 * 编辑器就能直接点出 count / double / increment。
 */
type StoreResult<
  T extends Record<string, unknown>,
  G,
  A,
  AsObject,
> = [AsObject] extends [false] ? StoreTuple<T, Hide<G>, Hide<A>>
  : StoreObject<T, Hide<G>, Hide<A>>;

/** 仅 state 时返回对象形态 */
type StoreAsObjectStateOnly<T extends Record<string, unknown>> = T & {
  setState: (value: T | ((prev: T) => T)) => void;
  /** 订阅 state 变更，用于 View/React/Preact 响应式联动 */
  subscribe: StoreSubscribe;
  /** 当前 state 快照（同一引用直至 setState），供 useSyncExternalStore 等使用 */
  getState: () => T;
};

/** state + getters 时返回对象形态 */
type StoreAsObjectWithGetters<
  T extends Record<string, unknown>,
  G extends StoreGetters<T>,
> = T & {
  setState: (value: T | ((prev: T) => T)) => void;
  subscribe: StoreSubscribe;
  getState: () => T;
} & { [K in keyof G]: ReturnType<G[K]> };

/** state + actions 时返回对象形态 */
type StoreAsObject<
  T extends Record<string, unknown>,
  A extends Record<string, (...args: unknown[]) => unknown>,
> = T & {
  setState: (value: T | ((prev: T) => T)) => void;
  subscribe: StoreSubscribe;
  getState: () => T;
} & A;

/** state + getters + actions 时返回对象形态 */
type StoreAsObjectWithGettersAndActions<
  T extends Record<string, unknown>,
  G extends StoreGetters<T>,
  A extends Record<string, (...args: unknown[]) => unknown>,
> =
  & T
  & {
    setState: (value: T | ((prev: T) => T)) => void;
    subscribe: StoreSubscribe;
    getState: () => T;
  }
  & { [K in keyof G]: ReturnType<G[K]> }
  & A;

function defaultSerialize<T>(state: T): string {
  return JSON.stringify(state);
}

function defaultDeserialize<T>(raw: string): T {
  return JSON.parse(raw) as T;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof globalThis !== "undefined" && "localStorage" in globalThis) {
    return (globalThis as unknown as { localStorage: StorageLike })
      .localStorage;
  }
  return null;
}

const PERSIST_MARK = "dreamer.store.persist";
/** setTimeout 能接受的最大延迟。更长的 ttl 会分段再预约。 */
const MAX_TIMEOUT_MS = 2_147_483_647;

function isThenable<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof value === "object" && value !== null &&
    typeof (value as Promise<T>).then === "function";
}

/** 写存储的 Promise 失败时吞掉，避免变成未处理拒绝。同步抛错由调用方 catch。 */
function settle(result: void | Promise<void>): void {
  if (isThenable(result)) result.catch(() => {});
}

/**
 * 安排一次性定时器，不阻止进程退出。
 * 浏览器里定时器照常运行；Deno / Node 测试不会被它挂住。
 */
function scheduleTimer(fn: () => void, delayMs: number): () => void {
  const handle = setTimeout(fn, delayMs);
  const timeout = handle as unknown as { unref?: () => void };
  if (typeof timeout.unref === "function") {
    timeout.unref();
  } else if (typeof handle === "number") {
    const deno = (globalThis as {
      Deno?: { unrefTimer?: (id: number) => void };
    }).Deno;
    deno?.unrefTimer?.(handle);
  }
  return () => clearTimeout(handle);
}

/**
 * fields 的键必须是 state 自己的属性。类型推断挡不住多余的键，所以在这里抛错。
 */
function assertPersistFields(
  state: object,
  fields: object | null | undefined,
): void {
  if (fields == null) return;
  for (const key of Object.keys(fields)) {
    if (!Object.prototype.hasOwnProperty.call(state, key)) {
      throw new Error(`persist.fields 的 "${key}" 在 state 里不存在`);
    }
  }
}

/**
 * 按字段 maxSize 截断顶层数组，只留末尾。没超长就返回原对象。
 */
function capFields<T extends Record<string, unknown>>(
  state: T,
  fields: { [K in keyof T]?: PersistFieldOptions } | undefined,
): T {
  if (!fields) return state;
  let copy: T | undefined;
  for (const key of Object.keys(fields)) {
    const limit = fields[key as keyof T]?.maxSize;
    if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 1) {
      continue;
    }
    const size = Math.floor(limit);
    const value = state[key as keyof T];
    if (!Array.isArray(value) || value.length <= size) continue;
    if (!copy) copy = { ...state };
    copy[key as keyof T] = value.slice(value.length - size) as T[keyof T];
  }
  return copy ?? state;
}

/** 这次写入后，每个带 ttl 的字段的到期时间。 */
function fieldExpiries<T extends Record<string, unknown>>(
  fields: { [K in keyof T]?: PersistFieldOptions } | undefined,
  now: number,
): Record<string, number> | undefined {
  if (!fields) return undefined;
  const exp: Record<string, number> = {};
  for (const key of Object.keys(fields)) {
    const ttl = fields[key as keyof T]?.ttl;
    if (typeof ttl === "number" && Number.isFinite(ttl) && ttl > 0) {
      exp[key] = now + ttl * 1000;
    }
  }
  return Object.keys(exp).length > 0 ? exp : undefined;
}

function readFieldExp(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const exp: Record<string, number> = {};
  for (const [key, time] of Object.entries(value as Record<string, unknown>)) {
    if (typeof time === "number" && Number.isFinite(time)) exp[key] = time;
  }
  return Object.keys(exp).length > 0 ? exp : undefined;
}

function encodePersisted(
  serialized: string,
  exp: number | undefined,
  fieldExp: Record<string, number> | undefined,
): string {
  const hasField = fieldExp != null && Object.keys(fieldExp).length > 0;
  if (exp == null && !hasField) return serialized;
  return JSON.stringify({
    [PERSIST_MARK]: 1,
    ...(exp != null ? { exp } : {}),
    ...(hasField ? { fieldExp } : {}),
    d: serialized,
  });
}

function decodePersisted(raw: string): {
  expired: boolean;
  data: string | null;
  exp?: number;
  fieldExp?: Record<string, number>;
} {
  if (!raw.includes(PERSIST_MARK)) {
    return { expired: false, data: raw };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      parsed && parsed[PERSIST_MARK] === 1 && typeof parsed.d === "string"
    ) {
      const exp = typeof parsed.exp === "number" ? parsed.exp : undefined;
      const fieldExp = readFieldExp(parsed.fieldExp);
      if (exp != null && exp <= Date.now()) {
        return { expired: true, data: null, exp, fieldExp };
      }
      return { expired: false, data: parsed.d, exp, fieldExp };
    }
  } catch {
    // 不是信封，按原始内容交给 deserialize
  }
  return { expired: false, data: raw };
}

/**
 * 定义 Store（与 view store 相同的调用方式）
 *
 * @param key - 唯一 key，同一 key 返回同一实例；也可用于 persist 默认 key
 * @param config - state 必填；可选 getters、actions、persist；asObject 默认 true
 * @returns [get, set] 或 [get, set, getters] 或 [get, set, actions] 或 [get, set, getters, actions]，或 asObject 时的单对象
 *
 * @example
 * const store = defineStore("counter", {
 *   state: { count: 0 },
 *   getters: { double() { return this.count * 2; } },
 *   actions: { increment(step = 1) { this.count += step; } },
 * });
 * store.count;
 * store.double;
 * store.increment(2);
 */
export function defineStore<
  T extends Record<string, unknown>,
  G extends object = NoMembers,
  A extends object = NoMembers,
  AsObject extends boolean = true,
>(
  key: string,
  config: {
    /** 初始状态（会被浅拷贝） */
    state: T;
    /** 派生只读。this 是 state */
    getters?: G & ThisType<T>;
    /** 方法。this 是 state + setState + 其它 action，可直接 this.xxx = value */
    actions?: A & ThisType<StoreActionThis<T, A>>;
    /** 持久化：初始化从 storage 恢复，set 后写入 */
    persist?: CreateStorePersistOptions<T>;
    /** 默认 true 返回单对象；false 返回 [get, set, getters?, actions?] */
    asObject?: AsObject;
  },
): StoreResult<T, G, A, AsObject> {
  return defineStoreCore(key, config as never) as never;
}

function defineStoreCore<
  T extends Record<string, unknown>,
  G extends StoreGetters<T> = StoreGetters<T>,
  A extends Record<string, (...args: unknown[]) => unknown> = Record<
    string,
    (...args: unknown[]) => unknown
  >,
>(
  key: string,
  config: CreateStoreConfig<T, G, A>,
):
  | [getter: () => T, setter: (value: T | ((prev: T) => T)) => void]
  | [
    getter: () => T,
    setter: (value: T | ((prev: T) => T)) => void,
    getters: { [K in keyof G]: () => ReturnType<G[K]> },
  ]
  | [
    getter: () => T,
    setter: (value: T | ((prev: T) => T)) => void,
    actions: { [K in keyof A]: (...args: unknown[]) => ReturnType<A[K]> },
  ]
  | [
    getter: () => T,
    setter: (value: T | ((prev: T) => T)) => void,
    getters: { [K in keyof G]: () => ReturnType<G[K]> },
    actions: { [K in keyof A]: (...args: unknown[]) => ReturnType<A[K]> },
  ]
  | StoreAsObjectStateOnly<T>
  | StoreAsObjectWithGetters<T, G>
  | StoreAsObject<T, A>
  | StoreAsObjectWithGettersAndActions<T, G, A> {
  const existing = getGlobalStore(key);
  if (existing !== undefined) {
    return existing as
      | [getter: () => T, setter: (value: T | ((prev: T) => T)) => void]
      | StoreAsObjectStateOnly<T>
      | StoreAsObjectWithGetters<T, G>
      | StoreAsObject<T, A>
      | StoreAsObjectWithGettersAndActions<T, G, A>;
  }
  const {
    state: initial,
    getters: gettersConfig,
    actions: actionsConfig,
    persist: persistConfig,
    asObject = true,
  } = config;

  assertPersistFields(initial, persistConfig?.fields);
  let state: T = capFields({ ...initial } as T, persistConfig?.fields);
  // 每次 setState 加一。异步恢复若赶在写入之后到达，就不能盖掉新 state。
  let epoch = 0;
  const listeners = new Set<() => void>();
  const subscribe: StoreSubscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const persistKey = persistConfig?.key ?? key;
  const persistTtl = persistConfig?.ttl;
  let cancelExpire: (() => void) | undefined;
  /** 整份快照的绝对到期时间。字段 ttl 到期时不能把它重新计时。 */
  let wholeExp: number | undefined;
  let fieldExpMap: Record<string, number> | undefined;

  const persistStorage = (): StorageLike | null => {
    if (!persistConfig) return null;
    return persistConfig.storage ?? getDefaultStorage();
  };

  const forgetPersisted = (storage: StorageLike): void => {
    if (!storage.removeItem) return;
    try {
      settle(storage.removeItem(persistKey));
    } catch {
      // 忽略
    }
  };

  const clearExpire = (): void => {
    cancelExpire?.();
    cancelExpire = undefined;
  };

  const writePersisted = (snapshot: T): void => {
    const storage = persistStorage();
    const serialize = persistConfig?.serialize ?? defaultSerialize;
    if (!storage || !persistConfig) return;
    try {
      const encoded = encodePersisted(
        serialize(snapshot),
        wholeExp,
        fieldExpMap,
      );
      settle(storage.setItem(persistKey, encoded));
    } catch {
      // 忽略
    }
  };

  // 到期只改存储。当前页面上的 state 留着，下次启动才回到初始值。
  // 整份 ttl 到了删掉全部；字段 ttl 到了只把该字段的已存值换成初始值。
  const expireDue = (): void => {
    const now = Date.now();
    const storage = persistStorage();
    if (!storage) return;
    if (wholeExp != null && wholeExp <= now) {
      wholeExp = undefined;
      fieldExpMap = undefined;
      forgetPersisted(storage);
      clearExpire();
      return;
    }
    if (!fieldExpMap) return;
    const snapshot = { ...state };
    let dropped = false;
    for (const field of Object.keys(fieldExpMap)) {
      if (fieldExpMap[field] <= now) {
        snapshot[field as keyof T] = initial[field as keyof T];
        delete fieldExpMap[field];
        dropped = true;
      }
    }
    if (Object.keys(fieldExpMap).length === 0) fieldExpMap = undefined;
    if (dropped) writePersisted(snapshot);
    armExpire();
  };

  const armExpire = (): void => {
    clearExpire();
    const times: number[] = [];
    if (wholeExp != null) times.push(wholeExp);
    if (fieldExpMap) {
      for (const exp of Object.values(fieldExpMap)) times.push(exp);
    }
    if (times.length === 0) return;
    const soonest = Math.min(...times);
    if (!persistStorage()) return;
    const wait = (): void => {
      const delay = soonest - Date.now();
      if (delay <= 0) {
        expireDue();
        return;
      }
      cancelExpire = scheduleTimer(() => {
        cancelExpire = undefined;
        if (Date.now() >= soonest) expireDue();
        else wait();
      }, Math.min(delay, MAX_TIMEOUT_MS));
    };
    wait();
  };

  const stampFresh = (): void => {
    const now = Date.now();
    wholeExp = persistTtl != null && Number.isFinite(persistTtl) &&
        persistTtl > 0
      ? now + persistTtl * 1000
      : undefined;
    fieldExpMap = fieldExpiries(persistConfig?.fields, now);
  };

  const applyPersisted = (
    raw: string,
    epochAtRead: number,
    deserialize: (raw: string) => T,
  ): boolean => {
    if (epoch !== epochAtRead) return false;
    const decoded = decodePersisted(raw);
    if (decoded.expired) {
      const storage = persistStorage();
      if (storage) forgetPersisted(storage);
      clearExpire();
      return false;
    }
    if (decoded.data == null) return false;
    try {
      const loaded = deserialize(decoded.data) as T;
      if (loaded && typeof loaded === "object") {
        const merged = { ...initial } as T;
        for (const k of Object.keys(loaded) as (keyof T)[]) {
          if (
            (loaded as Record<string, unknown>)[k as string] !== undefined
          ) {
            merged[k] = loaded[k];
          }
        }
        if (epoch !== epochAtRead) return false;
        const nextFieldExp = decoded.fieldExp
          ? { ...decoded.fieldExp }
          : undefined;
        let changed = false;
        const now = Date.now();
        if (nextFieldExp) {
          for (const field of Object.keys(nextFieldExp)) {
            if (nextFieldExp[field] <= now) {
              merged[field as keyof T] = initial[field as keyof T];
              delete nextFieldExp[field];
              changed = true;
            }
          }
        }
        const capped = capFields(merged, persistConfig?.fields);
        if (capped !== merged) changed = true;
        state = capped;
        wholeExp = decoded.exp;
        fieldExpMap = nextFieldExp && Object.keys(nextFieldExp).length > 0
          ? nextFieldExp
          : undefined;
        if (changed) writePersisted(capped);
        armExpire();
        return true;
      }
    } catch {
      // 忽略
    }
    return false;
  };

  if (persistConfig) {
    const storage = persistStorage();
    const deserialize = persistConfig.deserialize ?? defaultDeserialize;
    if (storage) {
      try {
        const raw = storage.getItem(persistKey);
        if (isThenable(raw)) {
          const epochAtRead = epoch;
          raw.then((value) => {
            if (value == null || value === "") return;
            const changed = applyPersisted(value, epochAtRead, deserialize);
            if (changed) listeners.forEach((fn) => fn());
          }).catch(() => {});
        } else if (raw != null && raw !== "") {
          applyPersisted(raw, epoch, deserialize);
        }
      } catch {
        // 忽略
      }
    }
  }

  const getter = (): T => state;
  const setter = (value: T | ((prev: T) => T)): void => {
    const prev = state;
    const next = typeof value === "function"
      ? (value as (prev: T) => T)(prev)
      : value;
    epoch += 1;
    state = capFields({ ...next } as T, persistConfig?.fields);
    if (persistConfig) {
      stampFresh();
      writePersisted(state);
      armExpire();
    }
    listeners.forEach((fn) => fn());
  };

  const hasGetters = !!gettersConfig && Object.keys(gettersConfig).length > 0;
  const hasActions = !!actionsConfig && Object.keys(actionsConfig).length > 0;
  let gettersObj: Record<string, () => unknown> | undefined;
  let actionsObj: Record<string, (...args: unknown[]) => unknown> | undefined;

  if (hasGetters && gettersConfig) {
    gettersObj = {};
    for (const [k, fn] of Object.entries(gettersConfig)) {
      if (typeof fn === "function") {
        gettersObj[k] = () => (fn as (this: T) => unknown).call(getter());
      }
    }
  }

  if (hasActions && actionsConfig) {
    actionsObj = {};
    /** action 内 this 的 Proxy：读 state 走 getter，写 state 走 setter(merge)，支持直接 this.xxx = value（与 view store 一致） */
    const buildCtx = (): StoreActionContext<T, A> =>
      new Proxy({} as StoreActionContext<T, A>, {
        get(_, prop: string | symbol) {
          if (prop === "setState") return setter;
          if (
            typeof prop === "string" &&
            actionsObj &&
            Object.prototype.hasOwnProperty.call(actionsObj, prop)
          ) {
            return actionsObj[prop];
          }
          return (getter() as Record<string, unknown>)[prop as string];
        },
        set(_, prop: string | symbol, value: unknown) {
          if (prop === "setState") return true;
          if (
            typeof prop === "string" &&
            actionsObj &&
            Object.prototype.hasOwnProperty.call(actionsObj, prop)
          ) {
            return true;
          }
          setter({
            ...(getter() as Record<string, unknown>),
            [prop as string]: value,
          } as T);
          return true;
        },
      });
    for (const [k, fn] of Object.entries(actionsConfig)) {
      if (typeof fn === "function") {
        actionsObj[k] = (...args: unknown[]) =>
          (fn as (this: StoreActionContext<T, A>, ...a: unknown[]) => unknown)
            .call(buildCtx(), ...args);
      }
    }
  }

  const register = (result: unknown) => {
    setGlobalStore(key, result);
    return result;
  };

  if (asObject) {
    const storeObject = new Proxy(
      {} as StoreAsObjectWithGettersAndActions<T, G, A>,
      {
        get(_, prop: string | symbol) {
          if (prop === "setState") return setter;
          if (prop === "subscribe") return subscribe;
          if (prop === "getState") return getter;
          if (
            typeof prop === "string" &&
            actionsObj &&
            Object.prototype.hasOwnProperty.call(actionsObj, prop)
          ) {
            return actionsObj[prop];
          }
          if (
            typeof prop === "string" &&
            gettersObj &&
            Object.prototype.hasOwnProperty.call(gettersObj, prop)
          ) {
            return gettersObj[prop]!();
          }
          return (getter() as Record<string, unknown>)[prop as string];
        },
        set(_, prop: string | symbol, value: unknown) {
          if (
            prop === "setState" || prop === "subscribe" || prop === "getState"
          ) return true;
          if (
            typeof prop === "string" &&
            ((actionsObj &&
              Object.prototype.hasOwnProperty.call(actionsObj, prop)) ||
              (gettersObj &&
                Object.prototype.hasOwnProperty.call(gettersObj, prop)))
          ) {
            return true;
          }
          setter({ ...getter(), [prop as keyof T]: value } as T);
          return true;
        },
      },
    );
    if (hasGetters && hasActions) {
      return register(storeObject) as StoreAsObjectWithGettersAndActions<
        T,
        G,
        A
      >;
    }
    if (hasGetters) {
      return register(storeObject) as StoreAsObjectWithGetters<T, G>;
    }
    if (hasActions) {
      return register(storeObject) as StoreAsObject<T, A>;
    }
    return register(storeObject) as StoreAsObjectStateOnly<T>;
  }

  if (hasGetters && hasActions) {
    return register([
      getter,
      setter,
      gettersObj!,
      actionsObj!,
    ]) as [
      typeof getter,
      typeof setter,
      { [K in keyof G]: () => ReturnType<G[K]> },
      { [K in keyof A]: (...args: unknown[]) => ReturnType<A[K]> },
    ];
  }
  if (hasGetters) {
    return register([getter, setter, gettersObj!]) as [
      typeof getter,
      typeof setter,
      { [K in keyof G]: () => ReturnType<G[K]> },
    ];
  }
  if (hasActions) {
    return register([getter, setter, actionsObj!]) as [
      typeof getter,
      typeof setter,
      { [K in keyof A]: (...args: unknown[]) => ReturnType<A[K]> },
    ];
  }
  return register([getter, setter]) as [
    getter: () => T,
    setter: (value: T | ((prev: T) => T)) => void,
  ];
}
