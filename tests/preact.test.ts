/**
 * Preact 适配测试：store 的 subscribe/getState 契约 + useStore 返回完整 store 可读 state 并调用 actions
 */

import { describe, expect, it } from "@dreamer/test";
import { defineStore } from "../src/mod.ts";
import { useStore } from "../src/preact.ts";
import { createElement, render } from "preact";
import { act } from "preact/test-utils";
import { ensureDom } from "./dom.ts";

const keyPreact = "test-preact-" + Math.random().toString(36).slice(2);

describe("useStore (preact adapter)", () => {
  it("defineStore 返回的 store 含 subscribe 与 getState，getState() 与 state 一致", () => {
    const store = defineStore(keyPreact + "-a", {
      state: { count: 5 },
    }) as {
      count: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { count: number };
    };
    expect(typeof store.subscribe).toBe("function");
    expect(typeof store.getState).toBe("function");
    expect(store.getState()).toEqual({ count: 5 });
    store.setState({ count: 15 });
    expect(store.getState()).toEqual({ count: 15 });
  });

  it("subscribe 在 setState 时被调用", () => {
    const store = defineStore(keyPreact + "-b", {
      state: { n: 0 },
    }) as {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
    };
    let calls = 0;
    store.subscribe(() => {
      calls++;
    });
    store.setState({ n: 1 });
    expect(calls).toBe(1);
  });

  it("useStore(store) 返回完整 store，state 变更后组件重渲染", async () => {
    await ensureDom();
    type StoreWithInc = {
      n: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
      inc: () => void;
    };
    const store = defineStore(keyPreact + "-c", {
      state: { n: 0 },
      actions: {
        inc() {
          this.n += 1;
        },
      },
    }) as StoreWithInc;
    let result: StoreWithInc | null = null;
    function Comp() {
      result = useStore(store);
      return createElement("span", null, String(result?.n ?? ""));
    }
    const div = globalThis.document.createElement("div");
    await act(() => {
      render(createElement(Comp, null), div);
    });
    expect(result).toBe(store);
    expect(result).not.toBeNull();
    const s = result as unknown as StoreWithInc;
    expect(s.n).toBe(0);
    expect(div.textContent).toBe("0");
    await act(() => {
      s.inc();
    });
    expect(s.n).toBe(1);
    expect(div.textContent).toBe("1");
    render(null, div);
  });

  it("组件外 setState、直接赋值和 getter 都会重渲染", async () => {
    await ensureDom();
    const store = defineStore(keyPreact + "-external", {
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
    function Comp() {
      const s = useStore(store);
      return createElement("span", null, `${s.count}:${s.double}`);
    }
    const div = globalThis.document.createElement("div");
    await act(() => {
      render(createElement(Comp, null), div);
    });
    expect(div.textContent).toBe("2:4");
    await act(() => {
      store.setState({ count: 3 });
    });
    expect(div.textContent).toBe("3:6");
    await act(() => {
      store.count = 5;
    });
    expect(div.textContent).toBe("5:10");
    render(null, div);
    store.setState({ count: 8 });
    expect(store.count).toBe(8);
    expect(div.textContent).toBe("");
  });

  it("同一个 store 的两个组件一起重渲染", async () => {
    await ensureDom();
    const store = defineStore(keyPreact + "-two", {
      state: { n: 1 },
    }) as {
      n: number;
      setState: (v: { n: number }) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    function Comp() {
      const s = useStore(store);
      return createElement("span", null, String(s.n));
    }
    const a = globalThis.document.createElement("div");
    const b = globalThis.document.createElement("div");
    await act(() => {
      render(createElement(Comp, null), a);
      render(createElement(Comp, null), b);
    });
    expect(a.textContent).toBe("1");
    expect(b.textContent).toBe("1");
    await act(() => {
      store.setState({ n: 4 });
    });
    expect(a.textContent).toBe("4");
    expect(b.textContent).toBe("4");
    render(null, a);
    render(null, b);
  });
});
