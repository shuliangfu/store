/**
 * View 适配测试：useStoreSignal 返回响应式 state，直接读 .xxx 即可在 createEffect 中响应 store 变更
 */

import { describe, expect, it } from "@dreamer/test";
import { createEffect, createRoot } from "@dreamer/view/reactivity";
import { defineStore } from "../src/mod.ts";
import { useStoreSignal } from "../src/view.ts";

describe("useStoreSignal (view adapter)", () => {
  const key = "test-view-" + Math.random().toString(36).slice(2);

  it("返回响应式 state 对象，直接读属性与 store 当前 state 一致", () => {
    const store = defineStore(key + "-a", {
      state: { n: 0 },
    }) as {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    const state = useStoreSignal(store);
    expect(state.n).toBe(0);
  });

  it("store.setState 后读取 state.xxx 得到新值，createEffect 可据此响应", () => {
    const store = defineStore(key + "-b", {
      state: { n: 0 },
    }) as {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    const state = useStoreSignal(store);
    expect(state.n).toBe(0);
    store.setState({ n: 1 });
    expect(state.n).toBe(1);
    store.setState({ n: 2 });
    expect(state.n).toBe(2);
  });

  it("返回对象可调用 setState、actions，与 store 同形", () => {
    const store = defineStore(key + "-c", {
      state: { n: 0 },
      actions: {
        inc() {
          this.n += 1;
        },
      },
    }) as {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
      inc: () => void;
    };
    const state = useStoreSignal(store);
    expect(state.n).toBe(0);
    state.inc();
    expect(state.n).toBe(1);
    state.setState({ n: 10 });
    expect(state.n).toBe(10);
  });

  it("按字段拆 signal：只改 contracts 时，只读 web3 的 effect 不重跑", async () => {
    const store = defineStore(key + "-d", {
      state: {
        web3: null as string | null,
        contracts: {} as Record<string, unknown>,
      },
    }) as {
      web3: string | null;
      contracts: Record<string, unknown>;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => {
        web3: string | null;
        contracts: Record<string, unknown>;
      };
    };
    const state = useStoreSignal(store);
    let web3ReadCount = 0;
    createEffect(() => {
      void state.web3;
      web3ReadCount++;
    });
    expect(web3ReadCount).toBe(1);
    store.setState({ web3: null, contracts: { x: 1 } });
    expect(web3ReadCount).toBe(1);
    store.setState({ web3: "ok", contracts: { x: 1 } });
    await new Promise((r) => setTimeout(r, 0));
    expect(web3ReadCount).toBe(2);
  });

  it("setState 整表替换时，被丢掉的字段读到 undefined", () => {
    const store = defineStore(key + "-e", {
      state: { a: 1, b: 2 },
    }) as {
      a: number;
      b: number | undefined;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { a: number; b?: number };
    };
    const state = useStoreSignal(store);
    store.setState({ a: 3 });
    expect(state.a).toBe(3);
    expect(state.b).toBeUndefined();
    expect(store.getState()).toEqual({ a: 3 });
  });

  it("一次 setState 改两个字段时，同时读取的 effect 只多跑一次", async () => {
    const store = defineStore(key + "-f", {
      state: { a: 1, b: 2 },
    }) as {
      a: number;
      b: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { a: number; b: number };
    };
    const state = useStoreSignal(store);
    let runs = 0;
    createEffect(() => {
      void state.a;
      void state.b;
      runs++;
    });
    expect(runs).toBe(1);
    store.setState({ a: 3, b: 4 });
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2);
    expect(state.a).toBe(3);
    expect(state.b).toBe(4);
  });

  it("setState 带上新字段时，代理能读到并被 effect 追踪", async () => {
    const store = defineStore(key + "-new", {
      state: { n: 0 },
    }) as {
      n: number;
      extra?: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number; extra?: number };
    };
    const state = useStoreSignal(store);
    let runs = 0;
    store.setState({ n: 1, extra: 5 });
    expect(state.extra).toBe(5);
    createEffect(() => {
      void state.extra;
      runs++;
    });
    expect(runs).toBe(1);
    store.setState({ n: 1, extra: 6 });
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2);
    expect(state.n).toBe(1);
  });

  it("NaN 再次写入不会让 effect 重跑", async () => {
    const store = defineStore(key + "-nan", {
      state: { n: Number.NaN },
    }) as {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    const state = useStoreSignal(store);
    let runs = 0;
    createEffect(() => {
      void state.n;
      runs++;
    });
    expect(runs).toBe(1);
    store.setState({ n: Number.NaN });
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(1);
    store.setState({ n: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2);
    expect(state.n).toBe(1);
  });

  it("getter 透传到原 store，不是独立 signal", () => {
    const store = defineStore(key + "-getter", {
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
      subscribe: (fn: () => void) => () => void;
      getState: () => { count: number };
    };
    const state = useStoreSignal(store);
    expect(state.double).toBe(4);
    expect((state as { missing?: unknown }).missing).toBeUndefined();
    store.setState({ count: 3 });
    expect(state.double).toBe(6);
  });

  it("createRoot 销毁后不再跟随 store", () => {
    const store = defineStore(key + "-dispose", {
      state: { n: 0 },
    }) as {
      n: number;
      setState: (v: { n: number }) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    let state: { n: number } | undefined;
    const dispose = createRoot((done) => {
      state = useStoreSignal(store);
      return done;
    });
    expect(state?.n).toBe(0);
    dispose();
    store.setState({ n: 4 });
    expect(state?.n).toBe(0);
    expect(store.getState().n).toBe(4);
  });
});
