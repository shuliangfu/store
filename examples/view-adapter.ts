/**
 * 示例：View 适配 useStoreSignal(store)
 *
 * 返回与 store 同形的代理，可响应式读 state、可调用 setState / actions / getters。
 * 在 createEffect 里读 storeState.xxx 会被追踪，store 变更时 effect 重新执行。
 *
 * 运行：deno run -A examples/view-adapter.ts
 */

import { defineStore } from "../src/mod.ts";
import { useStoreSignal } from "../src/view.ts";

const store = defineStore("counter-view", {
  state: { count: 0 },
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
});

// useStoreSignal 返回与 store 相同的类型：可读 state，可调 actions，getter 是值
const storeState = useStoreSignal(store);

console.log("初始:", storeState.count, "double:", storeState.double);
storeState.increment(2);
console.log("increment(2) 后:", storeState.count, "double:", storeState.double);
storeState.setState({ count: 10 });
console.log("setState({ count: 10 }) 后:", storeState.count);

// 在 @dreamer/view 的 createEffect 里读 storeState.count 即可被追踪，例如：
// createEffect(() => { console.log(storeState.count); });
export { store, storeState };
