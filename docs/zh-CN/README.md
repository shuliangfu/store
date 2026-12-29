# @dreamer/store

> 与 @dreamer/view store 相同风格的客户端状态管理库（Deno / Bun / Node.js
> 22+）： 按 key 的全局 store、getters、actions，以及可选的持久化。

[![JSR](https://jsr.io/badges/@dreamer/store)](https://jsr.io/@dreamer/store)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](../../LICENSE)
[![Tests](https://img.shields.io/badge/tests-Deno%2FBun%2FNode-brightgreen)](./TEST_REPORT.md)

📖 **文档**：[English](../../README.md) | 中文 (Chinese)

---

## 🎯 功能

- **defineStore(key, config)** — 按 key 创建 store；同一 key
  返回同一实例（全局单例）。
- **state / getters / actions** — `config.state`（必填），可选 `getters`（通过
  `this` 派生），可选 `actions`（直接 `this.xxx = value` 或
  `this.setState`，以及 `this.otherAction()`）。
- **persist** — 可选：初始化时从 storage 恢复、更新时保存。默认 key 为 store 的
  key，默认 storage 为可用的 `localStorage`。`ttl` 和 `fields` 都是可选的，
  并且对每一种存储适配器都生效。
- **返回形态** — `asObject: true`（默认）：单对象（如
  `store.count`、`store.increment()`）。`asObject: false`：元组
  `[get, set, getters?, actions?]`。
- **响应式** — `asObject: true` 时，store 对象提供 `subscribe(listener)` 与
  `getState()`，便于 View / React / Preact 在 state 变更时重渲染或重新执行
  effect。可使用框架适配入口：`@dreamer/store/view`、`@dreamer/store/react`、`@dreamer/store/preact`。
- **自动回收** — 在支持 WeakRef/FinalizationRegistry 的运行时中，当不再持有
  store 引用时，会从全局注册表移除该 key；仅清理内存注册表，**不影响** persist
  的 storage 数据。

---

## 📦 安装

```bash
# Deno
deno add jsr:@dreamer/store

# Bun
bunx jsr add @dreamer/store

# Node.js 22+
npx jsr add @dreamer/store
```

**框架适配**（可选）：按所用 UI 框架选择子路径，使 store 能触发重渲染或 effect。

- View：`jsr:@dreamer/store/view` → `useStoreSignal`
- React：`jsr:@dreamer/store/react` → `useStore`
- Preact：`jsr:@dreamer/store/preact` → `useStore`（`preact/compat`）

---

## 🌍 运行环境

| 环境        | 版本 | 支持                                              |
| ----------- | ---- | ------------------------------------------------- |
| **Deno**    | 2.6+ | ✅                                                |
| **Bun**     | 1.3+ | ✅                                                |
| **Node.js** | 22+  | ✅                                                |
| 服务端      | -    | ❌（仅客户端；persist 在可用时使用 localStorage） |
| 浏览器      | -    | ✅                                                |

---

## ✨ 特性（详细）

- **Store**
  - `defineStore(key, config)` —
    state（必填）、getters、actions、persist、asObject
  - 同一 key → 同一实例；SPA 页面切换时状态保持
  - action 内：直接赋值（`this.xxx = value`）或 `this.setState(...)`；通过
    `this.otherAction()` 调用其它 action
- **持久化**
  - 可选 `persist.key`（默认 store key）和 `persist.storage`。storage 可以是
    `localStorage`、`createIndexedDBStorage()`，或任意 `StorageLike`。
    `serialize` / `deserialize` 也可选
  - `persist.ttl` 和 `persist.fields` 都是可选的。两个都不写时，整份快照照旧保存，
    不过期，也不截断
  - `persist.ttl` 是整份快照的秒数，每次写入重新计时。不写、写 `0` 或负数时，
    整份快照不过期
  - `persist.fields` 只给 `state` 上已有的字段设置 `ttl`、`maxSize`，或两个都设。
    名字不在 `state` 上时，`defineStore` 抛错
  - `maxSize` 只留该数组末尾最新的若干条。用赋值追加。`push` 不会保存
  - 到期只删已存数据。当前页面上的值留到下次 `defineStore`
  - 初始化时恢复；每次 set 时保存
- **TypeScript**
  - `defineStore` 从配置推断 state 字段、getter 值和 action 参数。`useStore` 与
    `useStoreSignal` 返回同一类型
- **框架适配**
  - **View**：`useStoreSignal(store)` — 返回响应式 state 对象；在 `createEffect`
    中读 `state.xxx` 即可响应。
  - **React**：`useStore(store)` — 在 store 变更时触发重渲染的
    hook（`useSyncExternalStore`）。
  - **Preact**：`useStore(store)` — 与 React 相同，来自 `preact/compat`。

---

## 🎯 使用场景

- 全局客户端状态（如用户、主题、UI 开关）
- 在路由切换时需保留的 SPA 状态（同一 store 实例）
- 可选的 localStorage 持久化（如用户偏好），可以带 `ttl`，也可以不带
- 聊天记录放 IndexedDB：用 `fields.maxSize` 只限制一个数组，其它字段整份保存

---

## 🚀 快速开始

### 单对象（默认，`asObject: true`）

```typescript
import { defineStore } from "jsr:@dreamer/store";

const store = defineStore("counter", {
  state: { count: 0, name: "" },
  getters: {
    double() {
      return this.count * 2;
    },
  },
  actions: {
    increment(step = 1) {
      this.count = this.count + step;
    },
    setName(name: string) {
      this.name = name;
    },
  },
});

// 读 state 与 getter
console.log(store.count, store.double);
store.increment(2);
store.setName("hello");
```

### 元组（`asObject: false`）：`[get, set, getters?, actions?]`

```typescript
import { defineStore } from "jsr:@dreamer/store";

const [get, set, actions] = defineStore("counter-tuple", {
  state: { count: 0 },
  actions: {
    increment() {
      this.count = this.count + 1;
    },
  },
  asObject: false,
}) as [
  () => { count: number },
  (
    v: { count: number } | ((p: { count: number }) => { count: number }),
  ) => void,
  { increment: () => void },
];

console.log(get().count);
actions.increment();
set({ count: get().count + 1 });
```

### 持久化（如 localStorage）

```typescript
const store = defineStore("theme", {
  state: { theme: "light" as "light" | "dark" },
  actions: {
    setTheme(theme: "light" | "dark") {
      this.theme = theme;
    },
  },
  persist: { key: "my-theme" }, // ttl 和 fields 都可不写
});

// 只给整份快照设过期。不写 fields。
defineStore("session", {
  state: { token: "" },
  persist: { ttl: 86400 },
});

// 只限制一个字段。不写 persist.ttl。peerId 整份保存。
import { createIndexedDBStorage } from "jsr:@dreamer/store";

defineStore("chat", {
  state: { draft: "", peerId: "", messages: [] as string[] },
  actions: {
    add(message: string) {
      this.messages = [...this.messages, message];
    },
  },
  persist: {
    storage: createIndexedDBStorage(),
    fields: { messages: { maxSize: 10000, ttl: 7 * 24 * 3600 } },
  },
});
```

`ttl` 和 `fields` 可以同时写。`ttl` 仍然让整份快照过期，`fields` 仍然只限制点名的字段。
`localStorage`、IndexedDB 和自定义 storage 用的是同一套配置。

### Actions：直接赋值与调用其它 action

```typescript
defineStore("counter-mixed", {
  state: { count: 0, step: 1, history: [] as number[] },
  actions: {
    increment() {
      this.count = this.count + this.step;
      this.addToHistory();
    },
    addToHistory() {
      this.history = [...this.history, this.count];
    },
    reset() {
      this.count = 0;
      this.clearHistory();
    },
    clearHistory() {
      this.history = [];
    },
  },
  asObject: false,
});
```

---

## 🔌 框架适配（React / Preact / View）

`defineStore` 在 `asObject: true` 时返回的 store 带有 **`subscribe(listener)`**
和 **`getState()`**。使用下列入口可在 store 变更时让 UI 框架重渲染或重新执行
effect。

### View — `@dreamer/store/view`

**useStoreSignal(store)** 返回响应式 state 对象。在 `createEffect` 里直接读
`state.count`、`state.name` 等即可被追踪，store 变更时 effect 重新执行。

```typescript
import { defineStore } from "jsr:@dreamer/store";
import { useStoreSignal } from "jsr:@dreamer/store/view";
import { createEffect } from "@dreamer/view/reactivity";

const store = defineStore("counter", {
  state: { count: 0 },
  actions: {
    increment() {
      this.count++;
    },
  },
});

const state = useStoreSignal(store);

createEffect(() => {
  console.log(state.count); // 直接读 state.count，自动监听
});
```

| 导出                    | 说明                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `useStoreSignal(store)` | 订阅 `store`；返回响应式 state 对象。在 `createEffect` 中读 `state.xxx` 即可响应 store 更新。 |

### React — `@dreamer/store/react`

**useStore(store)** 返回 store，并在 state 变更时重渲染。传给
`useSyncExternalStore` 的快照是 `getState()`。React 19 用 `Object.is` 比较快照。

```typescript
import { defineStore } from "jsr:@dreamer/store";
import { useStore } from "jsr:@dreamer/store/react";

const store = defineStore("counter", {
  state: { count: 0 },
  actions: {
    increment() {
      this.count++;
    },
  },
});

function Counter() {
  const state = useStore(store);
  return (
    <div>
      <span>{state.count}</span>
      <button type="button" onClick={() => store.increment()}>+1</button>
    </div>
  );
}
```

| 导出              | 说明                                                  |
| ----------------- | ----------------------------------------------------- |
| `useStore(store)` | 返回 store，state 变更时重渲染。快照是 `getState()`。 |

### Preact — `@dreamer/store/preact`

**useStore(store)** — API 与 React 适配相同；使用 `preact/compat` 的
`useSyncExternalStore`。无需安装 React。

```typescript
import { defineStore } from "jsr:@dreamer/store";
import { useStore } from "jsr:@dreamer/store/preact";

const store = defineStore("counter", {
  state: { count: 0 },
  actions: {
    increment() {
      this.count++;
    },
  },
});

function Counter() {
  const state = useStore(store);
  return (
    <div>
      <span>{state.count}</span>
      <button type="button" onClick={() => store.increment()}>+1</button>
    </div>
  );
}
```

| 导出              | 说明                                            |
| ----------------- | ----------------------------------------------- |
| `useStore(store)` | 与 React 相同：返回 store，state 变更时重渲染。 |

---

## 📚 API

### defineStore(key, config)

| 参数              | 类型                                                                | 说明                                                                                                          |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `key`             | `string`                                                            | 唯一 key；同一 key 返回同一 store 实例。未传 `persist.key` 时用作默认持久化 key。                             |
| `config.state`    | `T`（对象）                                                         | 初始 state（必填）。浅拷贝。                                                                                  |
| `config.getters`  | `Record<string, (this: T) => unknown>`                              | 可选。每个 getter 通过 `this` 读当前 state。                                                                  |
| `config.actions`  | `Record<string, (this: Ctx, ...args) => any>`                       | 可选。action 内 `this` 含 state、`setState` 及其它 actions；可写 `this.xxx = value` 或 `this.setState(...)`。 |
| `config.persist`  | `CreateStorePersistOptions<T>`                                      | 可选。初始化时恢复；set 时保存。`ttl` 和 `fields` 都可不写。                                                  |
| `config.asObject` | `boolean`                                                           | 默认 `true`。`true` → 单对象；`false` → 元组 `[get, set, getters?, actions?]`。                               |

**返回**：`asObject: true` 时为单对象；`asObject: false` 时为元组
`[get, set, getters?, actions?]`。

### 持久化选项

下面每一项都是可选的。`defineStore` 先处理 `ttl` 和 `fields`，再把字符串交给
storage，所以每种 `StorageLike` 的行为一样。

| 选项          | 类型                                              | 说明                                                                          |
| ------------- | ------------------------------------------------- | ----------------------------------------------------------------------------- |
| `key`         | `string`                                          | 存储键。默认是 `defineStore` 的 key。                                        |
| `storage`     | `StorageLike \| null`                             | 存在 `localStorage` 时默认用它。                                              |
| `ttl`         | `number`                                          | 整份快照，单位秒。不写、`0` 或负数：整份快照不过期。                          |
| `fields`      | `{ [field]?: { ttl?: number; maxSize?: number } }` | 按字段设置 `ttl` 和 `maxSize`。字段名必须是 `state` 自己的属性。             |
| `serialize`   | `(state: T) => string`                            | 默认 `JSON.stringify`。                                                       |
| `deserialize` | `(raw: string) => T`                              | 默认 `JSON.parse`。                                                           |

`createIndexedDBStorage({ dbName?, storeName?, version? })` 返回 `StorageLike`。
默认数据库 `dreamer-store`，对象仓库 `state`，版本 `1`。

### 自动回收

在支持 WeakRef 与 FinalizationRegistry 的运行时中，注册表对 store 使用弱引用；
当没有任何引用再指向 `defineStore` 的返回值时，GC 会回收该对象并触发回调，
从注册表移除该 key。**仅清理内存注册表**，不会删除 persist 使用的 localStorage
等 storage 中的数据；之后再次 `defineStore(key, config)` 会新建 实例并从 persist
恢复。无单独“移除 store”的 API，一般无需手动清理。

### Store 对象（`asObject: true` 时）：subscribe 与 getState

- **`store.subscribe(listener: () => void): () => void`** — 订阅 state
  变更。每次 `setState` 或 action 内直接赋值后调用。返回取消订阅函数。
- **`store.getState(): T`** — 返回当前 state 快照（同一引用直至下次更新）。供
  `useStore`（React/Preact）及自定义订阅使用。

### 类型（导出）

- `StorageLike` — `getItem(key)`、`setItem(key, value)`、可选
  `removeItem(key)`。每个方法可以返回值，也可以返回 Promise。
- `StoreSubscribe` — `subscribe`
  的类型：`(listener: () => void) => () => void`。
- `CreateStorePersistOptions<T>` —
  `key?`、`storage?`、`ttl?`、`fields?`、`serialize?`、`deserialize?`。
- `PersistFieldOptions` — 单个字段的 `ttl?` 和 `maxSize?`。
- `createIndexedDBStorage`、`IndexedDBStorageOptions` — IndexedDB 的
  `StorageLike`。
- `CreateStoreConfig<T, G, A>` — `defineStore` 的 config 类型。
- `StoreActionContextBase<T>`、`StoreActionContext<T, A>`、`StoreGetters<T>`、`StoreActions<T, A>`
  — 用于 getters/actions 类型标注。

---

## 📋 变更日志

### 未发布

- **新增**：`createIndexedDBStorage`。可选的 `persist.ttl` 管整份快照。可选的
  `persist.fields` 按字段设置 `ttl` 和 `maxSize`。`fields` 的名字不在 `state`
  上时抛错。
- **变更**：`ttl` 和 `fields` 仍然都可选。两个都不写时仍保存原来的原始快照。
  这两项对每一种存储适配器都生效。

完整历史：[CHANGELOG.md](./CHANGELOG.md)

---

## 📊 测试报告

- **日期**：2026-12-29
- **总计**：66 个用例，Deno、Bun、Node 均为 0 失败。Deno 连清理共 72。`src/`
  行覆盖率 93.5%。
- **详情**：[TEST_REPORT.md](./TEST_REPORT.md)

---

## 📝 注意事项

- 仅客户端：面向浏览器/SPA。persist 在可用时使用 `localStorage`，也可以传入
  自己的 `StorageLike`。`ttl` 和 `fields` 都可不写。
- 全局注册表：同一 `key` 返回同一实例；SPA 页面切换时状态保持；当不再持有 store
  引用时（支持 WeakRef 的运行时）会从注册表自动移除该 key，或页面刷新。
  自动回收仅清理内存注册表，不删除 persist 数据。
- API 与 @dreamer/view store 对齐（action 内直接赋值，getters/actions/persist
  形态一致）。
- 响应式：通过 `store.subscribe` 与 `store.getState` 配合 View/React/Preact
  适配，可在 store 变更时更新组件或 effect。

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request。

---

## 📄 许可证

Apache-2.0 — 详见 [LICENSE](../../LICENSE)。

---

<div align="center">**Made with ❤️ by Dreamer Team**</div>
