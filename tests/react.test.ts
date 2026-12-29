/**
 * React 适配测试：store 的 subscribe/getState 契约 + useStore 返回完整 store 可读 state 并调用 actions
 */

import { describe, expect, it } from "@dreamer/test";
import { defineStore } from "../src/mod.ts";
import { useStore } from "../src/react.ts";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act } from "react";
import { ensureDom } from "./dom.ts";

const key = "test-react-" + Math.random().toString(36).slice(2);

describe("useStore (react adapter)", () => {
  it("defineStore 返回的 store 含 subscribe 与 getState，getState() 与 state 一致", () => {
    const store = defineStore(key + "-a", {
      state: { count: 10 },
    }) as {
      count: number;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { count: number };
    };
    expect(typeof store.subscribe).toBe("function");
    expect(typeof store.getState).toBe("function");
    expect(store.getState()).toEqual({ count: 10 });
    expect(store.count).toBe(10);
    store.setState({ count: 20 });
    expect(store.getState()).toEqual({ count: 20 });
  });

  it("subscribe 在 setState 时被调用", () => {
    const store = defineStore(key + "-b", {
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
    expect(calls).toBe(0);
    store.setState({ n: 1 });
    expect(calls).toBe(1);
    store.setState({ n: 2 });
    expect(calls).toBe(2);
  });

  it("useSyncExternalStore 语义：用 subscribe + getState 可拿到当前 state", () => {
    const store = defineStore(key + "-c", {
      state: { value: "a" },
    }) as {
      value: string;
      setState: (v: unknown) => void;
      subscribe: (fn: () => void) => () => void;
      getState: () => { value: string };
    };
    let snapshot = store.getState();
    store.subscribe(() => {
      snapshot = store.getState();
    });
    expect(snapshot.value).toBe("a");
    store.setState({ value: "b" });
    expect(snapshot.value).toBe("b");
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
    const store = defineStore(key + "-d", {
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
    const root = createRoot(div);
    await act(() => {
      root.render(createElement(Comp));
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
    await act(() => {
      root.unmount();
    });
  });

  it("组件外 setState、直接赋值和 getter 都会重渲染", async () => {
    await ensureDom();
    const store = defineStore(key + "-external", {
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
    const root = createRoot(div);
    await act(() => {
      root.render(createElement(Comp));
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
    await act(() => {
      root.unmount();
    });
    store.setState({ count: 8 });
    expect(store.count).toBe(8);
    expect(div.textContent).toBe("");
  });

  it("同一个 store 的两个组件一起重渲染", async () => {
    await ensureDom();
    const store = defineStore(key + "-two", {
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
    const rootA = createRoot(a);
    const rootB = createRoot(b);
    await act(() => {
      rootA.render(createElement(Comp));
      rootB.render(createElement(Comp));
    });
    expect(a.textContent).toBe("1");
    expect(b.textContent).toBe("1");
    await act(() => {
      store.setState({ n: 4 });
    });
    expect(a.textContent).toBe("4");
    expect(b.textContent).toBe("4");
    await act(() => {
      rootA.unmount();
      rootB.unmount();
    });
  });

  it("服务端渲染读到当前 state", () => {
    const store = defineStore(key + "-ssr", {
      state: { n: 4 },
    }) as {
      n: number;
      subscribe: (fn: () => void) => () => void;
      getState: () => { n: number };
    };
    function Comp() {
      const s = useStore(store);
      return createElement("span", null, String(s.n));
    }
    expect(renderToString(createElement(Comp))).toContain(">4<");
  });
});
