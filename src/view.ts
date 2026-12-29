/**
 * View 响应式适配：useStoreSignal 返回与 store 同形的代理，读 state 响应式、可调用 actions/getters
 *
 * - 读 .count、.name 等 state 字段：按字段拆成独立 signal，仅该字段变化时依赖它的 effect 才重跑
 * - 读 .setState、.connectWallet 等 actions/getters：透传到原 store，可直接调用
 *
 * @example
 * import { useStoreSignal } from "@dreamer/store/view";
 * import { createEffect } from "@dreamer/view/reactivity";
 * const storeState = useStoreSignal(myStore);
 * createEffect(() => { console.log(storeState.count); });  // 只有 count 变时才跑
 * storeState.increment();  // 调用 action
 */

import {
  batch,
  createSignal,
  onCleanup,
  type Signal,
} from "@dreamer/view/reactivity";
import type { StoreSubscribe } from "./mod.ts";

/** 带 subscribe 与 getState 的 store（defineStore 单对象形态） */
export type SubscribableStore<T = Record<string, unknown>> = {
  subscribe: StoreSubscribe;
  getState: () => T;
};

/** 每个 state 字段对应一个 View {@link Signal}（`.value` 读/写，与 createSignal 新 API 一致） */
type FieldSignal = Signal<unknown>;

/**
 * 返回与 store 同形的代理：每个 state 字段对应独立 signal，仅该字段变化时依赖它的 effect 才重跑；其余透传
 *
 * @param store - 由 defineStore 返回的 store 对象（含 subscribe、getState、setState、actions、getters）
 * @returns 与 store 同类型 S，读 state 可被 createEffect 追踪，可调用 store 上的方法
 */
export function useStoreSignal<
  S extends object & SubscribableStore<Record<string, unknown>>,
>(store: S): S {
  const state = store.getState();
  const stateKeys = Object.keys(state);
  const signals: Record<string, FieldSignal> = Object.create(null);
  const lastValues: Record<string, unknown> = Object.create(null);

  for (const key of stateKeys) {
    const initial = state[key as keyof typeof state];
    signals[key] = createSignal(initial);
    lastValues[key] = initial;
  }

  const unsubscribe = store.subscribe(() => {
    const newState = store.getState() as Record<string, unknown>;
    batch(() => {
      const seen = new Set<string>();
      for (const key of Object.keys(newState)) {
        seen.add(key);
        const newVal = newState[key];
        const existing = signals[key];
        if (existing === undefined) {
          signals[key] = createSignal(newVal);
          lastValues[key] = newVal;
          continue;
        }
        if (!Object.is(newVal, lastValues[key])) {
          lastValues[key] = newVal;
          existing.value = newVal;
        }
      }
      // setState 是整表替换。被丢掉的字段要写成 undefined，代理才能和 getState 一致。
      for (const key of Object.keys(signals)) {
        if (seen.has(key) || Object.is(lastValues[key], undefined)) continue;
        lastValues[key] = undefined;
        signals[key].value = undefined;
      }
    });
  });
  onCleanup(unsubscribe);

  return new Proxy(store, {
    get(target, prop: string) {
      if (signals[prop]) {
        return signals[prop].value;
      }
      return (target as Record<string, unknown>)[prop];
    },
  }) as S;
}
