/**
 * @fileoverview Store 测试 — defineStore(key, config)，自动回收无单独 API
 */

import { describe, expect, it } from "@dreamer/test";
import { createIndexedDBStorage, defineStore } from "../src/mod.ts";
import { installFakeIndexedDB } from "./fake-indexeddb.ts";

describe("defineStore", () => {
  const key = "test-store-" + Math.random().toString(36).slice(2);

  it("仅 state、asObject: false 时返回 [get, set]", () => {
    const result = defineStore(key + "-1", {
      state: { count: 0 },
      asObject: false,
    }) as [
      () => { count: number },
      (
        v: { count: number } | ((p: { count: number }) => { count: number }),
      ) => void,
    ];
    const [get, set] = result;

    expect(get().count).toBe(0);
    set({ count: 1 });
    expect(get().count).toBe(1);
    set((prev: { count: number }) => ({ ...prev, count: prev.count + 1 }));
    expect(get().count).toBe(2);
  });

  it("仅 state、asObject: true（默认）时返回单对象", () => {
    const store = defineStore(key + "-obj", {
      state: { count: 0 },
    }) as { count: number; setState: (v: unknown) => void };

    expect(store.count).toBe(0);
    store.setState({ count: 3 });
    expect(store.count).toBe(3);
  });

  it("带 getters、asObject: false 时返回 [get, set, getters]", () => {
    const result = defineStore(key + "-g", {
      state: { count: 2 },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      asObject: false,
    }) as [
      () => { count: number },
      (v: unknown) => void,
      { double: () => number },
    ];
    const [get, set, getters] = result;

    expect(get().count).toBe(2);
    expect(getters.double()).toBe(4);
    set({ count: 5 });
    expect(getters.double()).toBe(10);
  });

  it("带 actions、asObject: false 时返回 [get, set, actions]", () => {
    const result = defineStore(key + "-a", {
      state: { count: 0 },
      actions: {
        increment(step = 1) {
          this.setState({ ...this, count: this.count + step });
        },
      },
      asObject: false,
    }) as [
      () => { count: number },
      (v: unknown) => void,
      { increment: (step?: number) => void },
    ];
    const [get, , actions] = result;

    expect(get().count).toBe(0);
    actions.increment();
    expect(get().count).toBe(1);
    actions.increment(2);
    expect(get().count).toBe(3);
  });

  it("带 getters + actions、asObject: false 时返回 [get, set, getters, actions]", () => {
    const result = defineStore(key + "-ga", {
      state: { count: 1 },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      actions: {
        increment() {
          this.setState({ ...this, count: this.count + 1 });
        },
      },
      asObject: false,
    }) as [
      () => { count: number },
      (v: unknown) => void,
      { double: () => number },
      { increment: () => void },
    ];
    const [get, , getters, actions] = result;

    expect(get().count).toBe(1);
    expect(getters.double()).toBe(2);
    actions.increment();
    expect(get().count).toBe(2);
    expect(getters.double()).toBe(4);
  });

  it("同一 key 返回同一实例", () => {
    const k = key + "-same";
    const r1 = defineStore(k, { state: { x: 0 }, asObject: false }) as [
      () => { x: number },
      (v: unknown) => void,
    ];
    const [get1, set1] = r1;
    const r2 = defineStore(k, { state: { x: 99 }, asObject: false }) as [
      () => { x: number },
      (v: unknown) => void,
    ];
    const [get2, set2] = r2;

    set1({ x: 1 });
    expect(get1().x).toBe(1);
    expect(get2().x).toBe(1);
    set2({ x: 2 });
    expect(get1().x).toBe(2);
  });

  it("action 内可调用 this.setState 与其它 action", () => {
    const result = defineStore(key + "-chain", {
      state: { count: 0 },
      actions: {
        add(_n: number) {
          this.setState({ ...this, count: this.count + 2 });
        },
        addTwo() {
          (this as unknown as { add: (n: number) => void }).add(2);
        },
      },
      asObject: false,
    }) as [
      () => { count: number },
      (v: unknown) => void,
      { addTwo: () => void },
    ];
    const [get, , actions] = result;

    actions.addTwo();
    expect(get().count).toBe(2);
  });

  it("action 内直接 this.xxx = value 能更新 state（与 view 一致）", () => {
    const result = defineStore(key + "-direct", {
      state: { count: 0, name: "" },
      actions: {
        setCount(n: number) {
          this.count = n;
        },
        setName(name: string) {
          this.name = name;
        },
        reset() {
          this.count = 0;
          this.name = "";
        },
      },
      asObject: false,
    }) as [
      () => { count: number; name: string },
      (v: unknown) => void,
      {
        setCount: (n: number) => void;
        setName: (s: string) => void;
        reset: () => void;
      },
    ];
    const [get, , actions] = result;

    expect(get().count).toBe(0);
    expect(get().name).toBe("");
    actions.setCount(5);
    expect(get().count).toBe(5);
    actions.setName("hello");
    expect(get().name).toBe("hello");
    actions.reset();
    expect(get().count).toBe(0);
    expect(get().name).toBe("");
  });

  it("asObject: true 且带 getters + actions 时单对象可 store.xxx / store.double() / store.increment()", () => {
    const store = defineStore(key + "-obj-ga", {
      state: { count: 1 },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      actions: {
        increment() {
          this.count = this.count + 1;
        },
      },
    }) as {
      count: number;
      double: number;
      setState: (v: unknown) => void;
      subscribe: import("../src/mod.ts").StoreSubscribe;
      getState: () => { count: number };
      increment: () => void;
    };

    expect(store.count).toBe(1);
    expect(store.double).toBe(2);
    store.increment();
    expect(store.count).toBe(2);
    expect(store.double).toBe(4);
  });
});

describe("defineStore persist", () => {
  const storageKey = "store-persist-test";
  const store: Record<string, string> = {};
  const mockStorage: import("../src/mod.ts").StorageLike = {
    getItem(k: string) {
      return store[k] ?? null;
    },
    setItem(k: string, v: string) {
      store[k] = v;
    },
  };

  it("persist 未传 storage 时使用初始 state", () => {
    const k = "persist-no-storage-" + Math.random().toString(36).slice(2);
    const result = defineStore(k, {
      state: { count: 0 },
      persist: { key: storageKey },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    const [get] = result;
    expect(get().count).toBe(0);
  });

  it("persist 传入 mock storage 时能恢复并保存", () => {
    const k = "persist-mock-" + Math.random().toString(36).slice(2);
    store[storageKey] = JSON.stringify({ count: 42 });

    const result = defineStore(k, {
      state: { count: 0 },
      persist: { key: storageKey, storage: mockStorage },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    const [get, set] = result;

    expect(get().count).toBe(42);
    set({ count: 100 });
    expect(store[storageKey]).toBe(JSON.stringify({ count: 100 }));
  });

  it("persist 不传 key 时使用 defineStore 的 key 作为存储键", () => {
    const k = "persist-default-key-" + Math.random().toString(36).slice(2);
    store[k] = JSON.stringify({ count: 88 });

    const result = defineStore(k, {
      state: { count: 0 },
      persist: { storage: mockStorage },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    const [get, set] = result;

    expect(get().count).toBe(88);
    set({ count: 99 });
    expect(store[k]).toBe(JSON.stringify({ count: 99 }));
  });
});

describe("defineStore 边界", () => {
  const key = "edge-" + Math.random().toString(36).slice(2);

  it("state 为空对象 {} 时 get/set 正常", () => {
    const result = defineStore(key + "-empty", {
      state: {} as Record<string, number>,
      asObject: false,
    }) as [() => Record<string, number>, (v: Record<string, number>) => void];
    const [get, set] = result;

    expect(get()).toEqual({});
    set({ a: 1 });
    expect(get()).toEqual({ a: 1 });
  });

  it("连续多次 set 只保留最后一次完整 state", () => {
    const result = defineStore(key + "-multi", {
      state: { count: 0 },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    const [get, set] = result;

    set({ count: 1 });
    set({ count: 2 });
    set({ count: 3 });
    expect(get().count).toBe(3);
  });

  it("persist 时 storage.getItem 抛错不崩溃，使用初始 state", () => {
    const k = key + "-getitem-throw";
    const badStorage: import("../src/mod.ts").StorageLike = {
      getItem() {
        throw new Error("getItem failed");
      },
      setItem() {},
    };

    const result = defineStore(k, {
      state: { count: 10 },
      persist: { key: "bad", storage: badStorage },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    const [get] = result;
    expect(get().count).toBe(10);
  });

  it("asObject 只有 getters 时可读派生值，setState 后重算", () => {
    const store = defineStore(key + "-getters-only", {
      state: { count: 2 },
      getters: {
        double() {
          return this.count * 2;
        },
      },
    }) as {
      count: number;
      double: number;
      setState: (v: { count: number }) => void;
    };
    expect(store.double).toBe(4);
    store.setState({ count: 3 });
    expect(store.double).toBe(6);
  });

  it("非函数的 getter / action 会被跳过", () => {
    const store = defineStore(key + "-non-fn", {
      state: { count: 1 },
      getters: {
        bad: 1 as unknown as (this: { count: number }) => number,
        double() {
          return this.count * 2;
        },
      },
      actions: {
        bad: 1 as unknown as (this: { count: number }) => void,
        inc() {
          this.count += 1;
        },
      },
    }) as unknown as {
      count: number;
      double: number;
      bad: unknown;
      inc: () => void;
    };
    expect(store.double).toBe(2);
    expect(store.bad).toBeUndefined();
    store.inc();
    expect(store.count).toBe(2);
  });

  it("单对象上直接赋值会合并该字段，写内置方法、getter、action 会被忽略", () => {
    const store = defineStore(key + "-assign", {
      state: { count: 1, name: "a" },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      actions: {
        inc() {
          this.count += 1;
        },
      },
    }) as {
      count: number;
      name: string;
      double: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { count: number; name: string };
      inc: () => void;
    };
    store.count = 4;
    expect(store.count).toBe(4);
    expect(store.name).toBe("a");
    expect(store.double).toBe(8);
    const setState = store.setState;
    const subscribe = store.subscribe;
    const getState = store.getState;
    const inc = store.inc;
    store.setState = () => {};
    store.subscribe = () => () => {};
    store.getState = () => ({ count: 0, name: "" });
    store.inc = () => {};
    store.double = 0;
    expect(store.setState).toBe(setState);
    expect(store.subscribe).toBe(subscribe);
    expect(store.getState).toBe(getState);
    expect(store.inc).toBe(inc);
    expect(store.count).toBe(4);
    const sym = Symbol("extra");
    (store as unknown as Record<symbol, number>)[sym] = 7;
    expect(
      (store.getState() as
        & { count: number; name: string }
        & Record<
          symbol,
          number
        >)[sym],
    ).toBe(7);
    store.inc();
    expect(store.count).toBe(5);
  });

  it("action 里给 setState 或其它 action 赋值不会改掉方法", () => {
    const result = defineStore(key + "-assign-action", {
      state: { count: 1 },
      actions: {
        seal() {
          this.setState = () => {};
          this.seal = () => {};
        },
        add() {
          this.count += 1;
        },
      },
      asObject: false,
    }) as [
      () => { count: number },
      (v: unknown) => void,
      { seal: () => void; add: () => void },
    ];
    const [get, , actions] = result;
    actions.seal();
    actions.add();
    expect(get().count).toBe(2);
  });

  it("取消订阅后不再收到通知，其它监听仍然收到", () => {
    const store = defineStore(key + "-unsub", {
      state: { count: 0 },
    }) as {
      setState: (v: { count: number }) => void;
      subscribe: (fn: () => void) => () => void;
    };
    let a = 0;
    let b = 0;
    const off = store.subscribe(() => {
      a++;
    });
    store.subscribe(() => {
      b++;
    });
    store.setState({ count: 1 });
    expect(a).toBe(1);
    expect(b).toBe(1);
    off();
    store.setState({ count: 2 });
    expect(a).toBe(1);
    expect(b).toBe(2);
  });

  it("同一 key 的单对象是同一实例，第二次初始 state 被忽略", () => {
    const k = key + "-same-obj";
    const first = defineStore(k, { state: { count: 1 } }) as {
      count: number;
    };
    const second = defineStore(k, { state: { count: 99 } }) as {
      count: number;
    };
    expect(second).toBe(first);
    expect(second.count).toBe(1);
  });

  it("getState 在 setState 之前保持同一引用", () => {
    const store = defineStore(key + "-identity", {
      state: { count: 1 },
    }) as {
      setState: (v: { count: number }) => void;
      getState: () => { count: number };
    };
    const first = store.getState();
    expect(store.getState()).toBe(first);
    store.setState({ count: 2 });
    expect(store.getState()).not.toBe(first);
    expect(store.getState().count).toBe(2);
  });

  it("初始 state 是浅拷贝，之后改入参不影响 store", () => {
    const init = { count: 1 };
    const store = defineStore(key + "-copy", { state: init }) as {
      count: number;
    };
    init.count = 9;
    expect(store.count).toBe(1);
  });

  it("persist 时 storage.setItem 抛错不崩溃，state 仍更新", () => {
    const k = key + "-setitem-throw";
    const badStorage: import("../src/mod.ts").StorageLike = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("setItem failed");
      },
    };

    const result = defineStore(k, {
      state: { count: 0 },
      persist: { key: "bad2", storage: badStorage },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    const [get, set] = result;
    set({ count: 7 });
    expect(get().count).toBe(7);
  });
});

describe("defineStore persist 细节", () => {
  it("自定义 serialize / deserialize，并跳过反序列化结果里的 undefined", () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem(k) {
        return mem[k] ?? null;
      },
      setItem(k, v) {
        mem[k] = v;
      },
    };
    const k = "persist-custom-" + Math.random().toString(36).slice(2);
    mem[k] = "7|kept";
    const result = defineStore(k, {
      state: { count: 0, name: "init" },
      persist: {
        storage,
        serialize: (state) => `${state.count}|${state.name}`,
        deserialize: (raw) => {
          const [count, name] = raw.split("|");
          return {
            count: Number(count),
            name,
            skipped: undefined,
          } as { count: number; name: string };
        },
      },
      asObject: false,
    }) as [
      () => { count: number; name: string },
      (v: { count: number; name: string }) => void,
    ];
    const [get, set] = result;
    expect(get()).toEqual({ count: 7, name: "kept" });
    set({ count: 8, name: "next" });
    expect(mem[k]).toBe("8|next");
  });

  it("storage 为空字符串、非对象或 null 时保留初始 state", () => {
    const cases = ["", "null", "42", '"x"'];
    for (const raw of cases) {
      const k = "persist-skip-" + raw + Math.random().toString(36).slice(2);
      const result = defineStore(k, {
        state: { count: 5, name: "a" },
        persist: {
          storage: {
            getItem: () => raw,
            setItem: () => {},
          },
        },
        asObject: false,
      }) as [() => { count: number; name: string }, (v: unknown) => void];
      expect(result[0]()).toEqual({ count: 5, name: "a" });
    }
  });

  it("不传 storage 时使用 globalThis.localStorage", () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const k = "persist-local-" + Math.random().toString(36).slice(2);
    const mem: Record<string, string> = {
      [k]: JSON.stringify({ count: 4, name: "old" }),
    };
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: {
        getItem: (key: string) => mem[key] ?? null,
        setItem: (key: string, value: string) => {
          mem[key] = value;
        },
      },
    });
    try {
      const store = defineStore(k, {
        state: { count: 0, name: "init" },
        persist: {},
      }) as {
        count: number;
        name: string;
        setState: (v: { count: number; name: string }) => void;
      };
      expect(store.count).toBe(4);
      expect(store.name).toBe("old");
      store.setState({ count: 6, name: "new" });
      expect(mem[k]).toBe(JSON.stringify({ count: 6, name: "new" }));
    } finally {
      if (desc) Object.defineProperty(globalThis, "localStorage", desc);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it("没有 localStorage 时 persist 只改内存，不抛错", () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    delete (globalThis as { localStorage?: unknown }).localStorage;
    const k = "persist-nostorage-" + Math.random().toString(36).slice(2);
    try {
      const result = defineStore(k, {
        state: { count: 1 },
        persist: {},
        asObject: false,
      }) as [() => { count: number }, (v: { count: number }) => void];
      const [get, set] = result;
      expect(get().count).toBe(1);
      set({ count: 2 });
      expect(get().count).toBe(2);
    } finally {
      if (desc) Object.defineProperty(globalThis, "localStorage", desc);
    }
  });

  it("getItem 返回 Promise 时稍后恢复，setState 再写回", async () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: (key) => Promise.resolve(mem[key] ?? null),
      setItem: (key, value) => {
        mem[key] = value;
      },
    };
    const k = "persist-async-" + Math.random().toString(36).slice(2);
    mem[k] = JSON.stringify({ count: 3 });
    const result = defineStore(k, {
      state: { count: 0 },
      persist: { storage },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    expect(result[0]().count).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result[0]().count).toBe(3);
    result[1]({ count: 4 });
    expect(mem[k]).toBe(JSON.stringify({ count: 4 }));
  });

  it("异步恢复完成前的 setState 不会被旧数据盖掉", async () => {
    let resolveGet: (value: string | null) => void = () => {};
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: () =>
        new Promise((resolve) => {
          resolveGet = resolve;
        }),
      setItem: (key, value) => {
        mem[key] = value;
      },
    };
    const k = "persist-epoch-" + Math.random().toString(36).slice(2);
    const result = defineStore(k, {
      state: { count: 0 },
      persist: { storage },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    result[1]({ count: 9 });
    resolveGet(JSON.stringify({ count: 1 }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result[0]().count).toBe(9);
    expect(mem[k]).toBe(JSON.stringify({ count: 9 }));
  });

  it("getItem 或 setItem 的 Promise 拒绝时不把错误抛出 store", async () => {
    const k = "persist-reject-" + Math.random().toString(36).slice(2);
    const result = defineStore(k, {
      state: { count: 1 },
      persist: {
        storage: {
          getItem: () => Promise.reject(new Error("get failed")),
          setItem: () => Promise.reject(new Error("set failed")),
        },
      },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    expect(result[0]().count).toBe(1);
    result[1]({ count: 2 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result[0]().count).toBe(2);
  });

  it("过期的持久化快照会丢掉，没过期的还能恢复", async () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: (key) => mem[key] ?? null,
      setItem: (key, value) => {
        mem[key] = value;
      },
      removeItem: (key) => {
        delete mem[key];
      },
    };
    const expiredKey = "persist-expired-" + Math.random().toString(36).slice(2);
    mem[expiredKey] = JSON.stringify({
      "dreamer.store.persist": 1,
      exp: Date.now() - 1000,
      d: JSON.stringify({ count: 9 }),
    });
    const expired = defineStore(expiredKey, {
      state: { count: 0 },
      persist: { storage, ttl: 60 },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    expect(expired[0]().count).toBe(0);
    expect(mem[expiredKey]).toBeUndefined();

    const liveKey = "persist-live-" + Math.random().toString(36).slice(2);
    mem[liveKey] = JSON.stringify({
      "dreamer.store.persist": 1,
      exp: Date.now() + 60_000,
      d: JSON.stringify({ count: 6 }),
    });
    const live = defineStore(liveKey, {
      state: { count: 0 },
      persist: { storage, ttl: 60 },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    expect(live[0]().count).toBe(6);
    live[1]({ count: 7 });
    const saved = JSON.parse(mem[liveKey]) as { exp: number; d: string };
    expect(saved.exp).toBeGreaterThan(Date.now());
    expect(saved.d).toBe(JSON.stringify({ count: 7 }));
  });

  it("ttl 到点后自动删掉已存快照，下次不再恢复", async () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: (key) => mem[key] ?? null,
      setItem: (key, value) => {
        mem[key] = value;
      },
      removeItem: (key) => {
        delete mem[key];
      },
    };
    const k = "persist-ttl-" + Math.random().toString(36).slice(2);
    const result = defineStore(k, {
      state: { count: 1 },
      persist: { storage, ttl: 1 },
      asObject: false,
    }) as [() => { count: number }, (v: { count: number }) => void];
    result[1]({ count: 4 });
    expect(mem[k]).toContain("dreamer.store.persist");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(mem[k]).toBeUndefined();
    const again = defineStore(k + "-next", {
      state: { count: 0 },
      persist: { key: k, storage, ttl: 1 },
      asObject: false,
    }) as [() => { count: number }, (v: unknown) => void];
    expect(again[0]().count).toBe(0);
  });

  it("fields.maxSize 只截断点名的数组，其它字段整份保留", () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: (key) => mem[key] ?? null,
      setItem: (key, value) => {
        mem[key] = value;
      },
    };
    const k = "persist-fields-size-" + Math.random().toString(36).slice(2);
    mem[k] = JSON.stringify({
      draft: "hello",
      messages: [1, 2, 3, 4],
      tags: ["a", "b", "c"],
    });
    const result = defineStore(k, {
      state: {
        draft: "",
        messages: [] as number[],
        tags: [] as string[],
      },
      persist: { storage, fields: { messages: { maxSize: 2 } } },
      asObject: false,
    }) as [
      () => { draft: string; messages: number[]; tags: string[] },
      (
        v: { draft: string; messages: number[]; tags: string[] },
      ) => void,
    ];
    expect(result[0]()).toEqual({
      draft: "hello",
      messages: [3, 4],
      tags: ["a", "b", "c"],
    });
    expect(JSON.parse(mem[k])).toEqual({
      draft: "hello",
      messages: [3, 4],
      tags: ["a", "b", "c"],
    });

    result[1]({
      draft: "next",
      messages: [3, 4, 5, 6],
      tags: ["a", "b", "c", "d"],
    });
    expect(result[0]()).toEqual({
      draft: "next",
      messages: [5, 6],
      tags: ["a", "b", "c", "d"],
    });
    expect(JSON.parse(mem[k])).toEqual({
      draft: "next",
      messages: [5, 6],
      tags: ["a", "b", "c", "d"],
    });
  });

  it("fields.ttl 到期后只丢掉该字段，其它字段还在", async () => {
    const mem: Record<string, string> = {};
    const storage: import("../src/mod.ts").StorageLike = {
      getItem: (key) => mem[key] ?? null,
      setItem: (key, value) => {
        mem[key] = value;
      },
    };
    const k = "persist-fields-ttl-" + Math.random().toString(36).slice(2);
    const fields = {
      messages: { maxSize: 2, ttl: 1 },
      draft: { ttl: 60 },
    };
    const result = defineStore(k, {
      state: { draft: "", messages: [] as number[] },
      persist: { storage, fields },
      asObject: false,
    }) as [
      () => { draft: string; messages: number[] },
      (v: { draft: string; messages: number[] }) => void,
    ];
    result[1]({ draft: "hi", messages: [1, 2, 3] });
    expect(result[0]()).toEqual({ draft: "hi", messages: [2, 3] });

    await new Promise((resolve) => setTimeout(resolve, 1200));
    const saved = JSON.parse(mem[k]) as {
      d: string;
      fieldExp?: Record<string, number>;
    };
    expect(JSON.parse(saved.d)).toEqual({ draft: "hi", messages: [] });
    expect(saved.fieldExp?.messages).toBeUndefined();
    expect(saved.fieldExp?.draft).toBeGreaterThan(Date.now());
    expect(result[0]().messages).toEqual([2, 3]);

    const again = defineStore(k + "-next", {
      state: { draft: "", messages: [] as number[] },
      persist: { key: k, storage, fields },
      asObject: false,
    }) as [() => { draft: string; messages: number[] }, (v: unknown) => void];
    expect(again[0]()).toEqual({ draft: "hi", messages: [] });
  });

  it("fields 的字段不在 state 上时抛错，并且不登记这个 store", () => {
    const k = "persist-fields-missing-" + Math.random().toString(36).slice(2);
    const fields = { messages: { maxSize: 10000 } } as {
      draft?: { maxSize?: number };
    };
    let message = "";
    try {
      defineStore(k, {
        state: { draft: "" },
        persist: { fields },
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toBe('persist.fields 的 "messages" 在 state 里不存在');

    const ok = defineStore(k, {
      state: { draft: "kept" },
    }) as { draft: string };
    expect(ok.draft).toBe("kept");
  });
});

describe("createIndexedDBStorage", () => {
  it("能把 state 存进 IndexedDB，再恢复出来", async () => {
    const restore = installFakeIndexedDB();
    try {
      const storage = createIndexedDBStorage({
        dbName: "store-" + Math.random().toString(36).slice(2),
      });
      const persistKey = "idb-key-" + Math.random().toString(36).slice(2);
      const storeKey = "idb-store-" + Math.random().toString(36).slice(2);
      await storage.setItem(persistKey, JSON.stringify({ count: 5 }));
      const store = defineStore(storeKey, {
        state: { count: 0 },
        persist: { key: persistKey, storage },
      }) as {
        count: number;
        setState: (value: { count: number }) => void;
        subscribe: (listener: () => void) => () => void;
      };
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("indexedDB hydrate timeout")),
          1000,
        );
        const finish = () => {
          if (store.count !== 5) return;
          clearTimeout(timer);
          unsub();
          resolve();
        };
        const unsub = store.subscribe(finish);
        finish();
      });
      store.setState({ count: 6 });
      expect(await storage.getItem(persistKey)).toBe(
        JSON.stringify({ count: 6 }),
      );
    } finally {
      restore();
    }
  });

  it("没有 indexedDB 时 defineStore 不抛错，保留初始 state", async () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    delete (globalThis as { indexedDB?: unknown }).indexedDB;
    try {
      const storage = createIndexedDBStorage({
        dbName: "missing-" + Math.random().toString(36).slice(2),
      });
      const k = "idb-missing-" + Math.random().toString(36).slice(2);
      const store = defineStore(k, {
        state: { count: 1 },
        persist: { storage },
      }) as { count: number };
      expect(store.count).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(store.count).toBe(1);
    } finally {
      if (desc) Object.defineProperty(globalThis, "indexedDB", desc);
    }
  });
});

describe("defineStore 注册表", () => {
  it("WeakRef 已回收时同一 key 会新建 store", () => {
    const k = "registry-dead-" + Math.random().toString(36).slice(2);
    const map = (globalThis as unknown as Record<symbol, Map<string, unknown>>)[
      Symbol.for("dreamer.store.registry")
    ];
    map.set(k, { ref: { deref: () => undefined } });
    const store = defineStore(k, { state: { n: 3 } }) as { n: number };
    expect(store.n).toBe(3);
    expect(map.get(k)).not.toEqual({ ref: { deref: () => undefined } });
  });

  it("注册表里的强引用条目会原样返回", () => {
    const k = "registry-strong-" + Math.random().toString(36).slice(2);
    const existing = { n: 8, marker: true };
    const map = (globalThis as unknown as Record<symbol, Map<string, unknown>>)[
      Symbol.for("dreamer.store.registry")
    ];
    map.set(k, existing);
    const store = defineStore(k, { state: { n: 1 } });
    expect(store).toBe(existing);
  });

  it("没有 FinalizationRegistry 时用强引用登记，同一 key 仍是同一实例", () => {
    const saved = globalThis.FinalizationRegistry;
    globalThis.FinalizationRegistry =
      undefined as unknown as typeof FinalizationRegistry;
    const k = "registry-nofin-" + Math.random().toString(36).slice(2);
    try {
      const first = defineStore(k, { state: { n: 1 } }) as { n: number };
      const second = defineStore(k, { state: { n: 9 } }) as { n: number };
      expect(second).toBe(first);
      expect(second.n).toBe(1);
    } finally {
      globalThis.FinalizationRegistry = saved;
    }
  });
});
