# 变更日志

@dreamer/store 的所有重要变更均记录于此。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

---

## [2.1.0] - 2026-12-29

### 新增

- **`createIndexedDBStorage`**：给 `persist.storage` 用的 IndexedDB
  `StorageLike`。默认数据库 `dreamer-store`，对象仓库 `state`，版本 `1`。
- **`persist.ttl`**：可选，整份快照的秒数。每次写入重新计时。不写、写 `0` 或
  负数时，整份快照不过期。
- **`persist.fields`**：可选，按字段设置 `ttl` 和 `maxSize`。`maxSize`
  只留该数组 末尾最新的若干条。字段名不是 `state` 自己的属性时，`defineStore`
  抛错。
- **异步存储**：`getItem`、`setItem`、`removeItem` 可以返回 Promise。已经
  `setState` 之后，迟到的读取结果会被丢掉。

### 变更

- `ttl` 和 `fields` 互不依赖，两个都可选。两个都不写时，仍保存原来的原始快照，
  不过期，也不截断。
- 同一套持久化配置适用于 `localStorage`、IndexedDB 和任意自定义 `StorageLike`。
  IndexedDB 不是单独的一种持久化模式。
- 字段过期和 `maxSize` 只改已存快照。当前内存里的 state 留到下次 `defineStore`。
- 用 `array.push` 追加不会通知，也不会保存。需要赋一个新数组。

## [2.0.0] - 2026-12-29

### 新增

- **store 类型从配置推断**：`defineStore` 从 `state`、getters、actions
  读出类型。`useStore` 与 `useStoreSignal` 返回同一类型。
- getter 的 `this` 是 state。action 的 `this` 是 state、`setState` 以及其它
  action。`asObject: false` 时，元组里的 getter 函数和 action 参数同样推断。
- 补了类型推断、注册表回退、persist 边界、View 字段增删，以及 React/Preact
  重渲染测试。`linkedom` 只作开发依赖，给 Deno、Bun、Node 测试提供 DOM。 发布的
  `src/` 不引用它。

### 变更

- **依赖**：`@dreamer/view` ^3.2.0、`@dreamer/test` ^1.2.6、`react` 与
  `react-dom` 19.3.1、`preact` ^11.3.0、`tsx` ^4.23.16。`deno.json` 与
  `package.json` 版本一致。
- **View 适配**：字段更新放进 `batch`，用 `onCleanup` 取消订阅，用 `Object.is`
  比较值，`setState` 丢掉的键写成 `undefined`。

### 移除

- 公开类型 `DefineStoreReturnType`、`StoreBuiltIn`、`StoreAsObjectStateOnly`、
  `StoreAsObjectWithGetters`、`StoreAsObject`、
  `StoreAsObjectWithGettersAndActions`。store 的类型由 `defineStore` 给出。

### 修复

- **React 与 Preact 的 `useStore`**：`useSyncExternalStore` 的快照改为
  `getState()`。React 19 与 Preact 11 用 `Object.is` 比较快照。原先快照是 store
  对象本身，身份不变，组件不会重渲染。

---

## [1.1.0] - 2026-07-23

### 新增

- **Node.js 22+ 兼容**：全面支持 Node.js 22+，与 Deno、Bun 三端并行。
  `@dreamer/view` 升级至 ^2.2.0（Node 兼容版），`@dreamer/test` 升级至 ^1.2.3。
- **Node.js 测试基础设施**：`test-node.mjs` 运行器（主进程执行，无 fork/IPC）、
  `tsconfig.json`（Bundler 模块解析）、deno.json 与 package.json 中新增
  `test:node` 脚本。
- **9 任务 CI 矩阵**：3 Deno v2.9 + 3 Bun + 3 Node 22（Linux/macOS/Windows）。
  无 Chromium、无外部服务——4 个测试文件均为纯单元测试。
- package.json 新增 `engines.node: ">=22"` 与 `engines.bun: ">=1.3"`。
- deno.json 新增 `nodeModulesDir: "auto"` 与 `minimumDependencyAge: "0"` 以支持
  JSR 依赖解析。
- 新增 `react-dom` 依赖（`@dreamer/view` 的 React 服务端渲染类型所需）。

### 变更

- **View 适配 API 迁移**：`@dreamer/view@2.x` 将 `createSignal`/`createEffect`/
  `Signal` 移至 `@dreamer/view/reactivity` 子路径，移除了旧的
  `@dreamer/view/signal` 与 `@dreamer/view/effect` 子路径。`src/view.ts`
  已更新为 从 `@dreamer/view/reactivity` 导入；`SignalRef` 类型更名为 `Signal`。
- `deno.json` 与 `package.json` 依赖版本同步（均使用 `^` 范围）。

### 说明

- **src 运行时无关**：零 `Deno.*` API 调用、零 `IS_NODE` 检查——纯逻辑 + 跨运行时
  Web API。除 View v2 API 迁移外，无需任何源码改动即可支持 Node.js。

---

## [1.0.4] - 2026-03-22

### 修复

- **View 适配（`@dreamer/store/view`）**：`useStoreSignal` 改为使用
  **@dreamer/view** 的 **`SignalRef`**（**`createSignal`** 通过 **`.value`**
  读/写），修复在 **@dreamer/view@1.3+** 下运行时出现
  **`createSignal is not a function or its return value is not iterable`**
  的问题（View 已取消元组解构形态）。

### 变更

- **依赖**：**@dreamer/view** **^1.3.4**（`deno.json` / `package.json`
  已对齐）。

---

## [1.0.3] - 2026-03-14

### 变更

- **View 适配**：`useStoreSignal` 改为按 state 字段拆成独立
  signal；仅当组件/effect 读取的字段变化时才重跑（例如只改 `contracts` 时，只读
  `web3` 的 effect 不再被触发）。

---

## [1.0.2] - 2026-03-14

### 新增

- **类型辅助**：`StoreBuiltIn<T>` 与 `DefineStoreReturnType<T, K?>`，用于简洁的
  store 类型定义；可选第二泛型为 state 键名（省略则按非函数键推断）。
- 测试报告与文档更新：30 个测试（Deno）、27（Bun）；View/React/Preact 适配测试及
  完整 store 返回行为已写入文档。

---

## [1.0.1] - 2026-03-13

### 新增

- **响应式**：store 对象（`asObject: true` 时）提供 `subscribe(listener)` 与
  `getState()`，用于框架集成。
- **框架适配**：`@dreamer/store/view`（useStoreSignal）、`@dreamer/store/react`（useStore）、`@dreamer/store/preact`（useStore）。
- 新增 view、react、preact 适配相关测试。

### 变更

- **View 适配**：`useStoreSignal(store)` 改为返回响应式 state 对象，不再返回刻度
  getter。在 `createEffect` 中直接读取 `state.count`（或任意
  `state.xxx`）即可响应 store 更新，无需先调用 getter。

---

## [1.0.0] - 2026-02-19

### 新增

首个稳定版本。客户端状态管理，与 @dreamer/view store 同风格 API。

#### 核心 API

- **defineStore(key, config)**
  - 使用唯一 `key` 定义 store；同一 key 返回同一实例（按 key 单例），适合按 key
    共享状态的 code-split 场景。
  - **state**（必填）：初始状态对象；内部对状态做浅拷贝。
  - **getters**（可选）：派生只读值；每个 getter 为函数，`this` 指向当前
    state；返回值作为 getter 暴露。
  - **actions**（可选）：可读写 state 的方法；`this` 为包含当前
    state、`setState` 及其他 actions
    的上下文（可互相调用）。支持直接赋值（`this.xxx = value`）与
    `this.setState(value | updater)` 合并更新，与 @dreamer/view store 一致。
  - **persist**（可选）：初始化时从 storage 恢复状态，每次 `setState`
    后写入。支持 `key`（存储键，默认用 store 的
    key）、`storage`（StorageLike，默认在存在时使用
    `globalThis.localStorage`）、`serialize` / `deserialize`（默认 JSON）。
  - **asObject**（可选，默认 `true`）：为 `true` 时返回单对象（state +
    `setState` + getters + actions）；为 `false` 时返回元组
    `[get, set, getters?, actions?]`。
  - 返回类型：元组或
    `StoreAsObjectStateOnly`、`StoreAsObjectWithGetters`、`StoreAsObject`、`StoreAsObjectWithGettersAndActions`
    之一，由 config 决定。
  - 无单独「移除 store」API：在支持 WeakRef/FinalizationRegistry
    的运行时中，用户不再持有返回值后由 GC 自动从注册表清理。

#### 类型与接口

- **StorageLike**：持久化存储接口（`getItem`、`setItem`，可选 `removeItem`）。
- **CreateStorePersistOptions<T>**：persist 的
  `key`、`storage`、`serialize`、`deserialize`。
- **CreateStoreConfig<T, G, A>**：defineStore 的
  `state`、`getters`、`actions`、`persist`、`asObject`。
- **StoreGetters<T>**、**StoreActionContextBase<T>**、**StoreActionContext<T,
  A>**、**StoreActions<T, A>**：getters/actions 及其 `this` 上下文类型。
- **StoreAsObjectStateOnly<T>**、**StoreAsObjectWithGetters<T,
  G>**、**StoreAsObject<T, A>**、**StoreAsObjectWithGettersAndActions<T, G,
  A>**：`asObject: true` 时的返回形态类型。

#### 行为与环境

- **全局注册表**：store 实例按字符串 key
  存放在全局注册表（Symbol.for），多模块使用同一 key 时共享同一 store。
- **自动回收**：在支持 WeakRef 与 FinalizationRegistry 的运行时中，注册表对
  store 使用弱引用；当用户不再持有 defineStore 的返回值时，由 GC
  触发回调从注册表移除该
  key。不支持时注册表为强引用。自动回收**仅清理内存注册表**，不会删除 persist
  使用的 localStorage 等 storage 中的数据；下次 `defineStore(key, config)`
  会新建实例并照常从 persist 恢复。
- **仅客户端**：本库面向客户端（浏览器）状态，不保证服务端行为。
- **持久化**：配置 `persist` 且未提供自定义 `storage` 时，在存在时使用
  `globalThis.localStorage`；否则跳过持久化。序列化默认 JSON，支持自定义
  `serialize` / `deserialize`。
- **兼容性**：Deno 2.6+、Bun 1.3.5+ 及浏览器（在可用时使用 localStorage
  做持久化）。

### 兼容性

- Deno 2.6+
- Bun 1.3.5+
- 浏览器（持久化时使用 localStorage）
