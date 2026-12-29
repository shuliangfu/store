/**
 * defineStore 从 config 推断 state、getter 返回值和 action 参数，不用再手写 StoreType。
 */

import { describe, expect, it } from "@dreamer/test";
import { defineStore } from "../src/mod.ts";
import { useStoreSignal } from "../src/view.ts";

type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2) ? true : false;

describe("defineStore 类型推断", () => {
  it("单对象能读 state、getter 值，并能调用 action", () => {
    const store = defineStore("infer-object", {
      state: { count: 0, name: "a" },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      actions: {
        increment(step = 1) {
          this.count += step;
        },
        rename(name: string) {
          this.name = name;
          this.increment();
        },
      },
    });

    const _double: Eq<typeof store.double, number> = true;
    const _inc: Eq<typeof store.increment, (step?: number) => void> = true;
    const _rename: Eq<typeof store.rename, (name: string) => void> = true;
    expect(_double && _inc && _rename).toBe(true);

    expect(store.count).toBe(0);
    expect(store.double).toBe(0);
    store.increment(2);
    expect(store.count).toBe(2);
    expect(store.double).toBe(4);
    store.rename("b");
    expect(store.name).toBe("b");
    expect(store.count).toBe(3);

    const state = useStoreSignal(store);
    const _stateDouble: Eq<typeof state.double, number> = true;
    expect(_stateDouble).toBe(true);
    expect(state.count).toBe(3);
    state.increment();
    expect(store.count).toBe(4);
  });

  it("asObject: false 推断元组，getter 仍是函数", () => {
    const [get, set, getters, actions] = defineStore("infer-tuple", {
      state: { count: 1 },
      getters: {
        double() {
          return this.count * 2;
        },
      },
      actions: {
        increment(step = 1) {
          this.count += step;
        },
      },
      asObject: false,
    });

    const _getter: Eq<typeof getters.double, () => number> = true;
    const _action: Eq<typeof actions.increment, (step?: number) => void> = true;
    expect(_getter && _action).toBe(true);

    expect(get().count).toBe(1);
    expect(getters.double()).toBe(2);
    actions.increment(3);
    expect(get().count).toBe(4);
    set({ count: 5 });
    expect(getters.double()).toBe(10);
  });
});
