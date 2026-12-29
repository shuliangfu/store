# @dreamer/store 测试报告

[English](../en-US/TEST_REPORT.md) | 中文 (Chinese)

## 📊 测试概览

- **包**：`@dreamer/store`
- **版本**：**2.1.0**（与 `deno.json`/`package.json` 对齐）
- **测试框架**：@dreamer/test@^1.2.6
- **报告日期**：**2026-12-29**
- **测试环境**：Deno 2.9+ / Bun 1.3+ / Node.js 22+

---

## 运行方式

在 **store 包根目录**下执行：

```bash
# Deno
deno task test

# Bun
bun test tests/

# Node.js 22+
npm install
npm run test:node
# 等价于：node --import tsx --test-force-exit test-node.mjs
```

---

## 📈 测试结果

### 运行时

| 运行时  | 版本 | 通过   | 失败  | 文件数 | 耗时  |
| ------- | ---- | ------ | ----- | ------ | ----- |
| Deno    | 2.9+ | **72** | **0** | 6      | ~3s   |
| Bun     | 1.3+ | **66** | **0** | 6      | ~2.5s |
| Node.js | 22+  | **66** | **0** | 6      | ~3s   |

> 6 个文件、66 个用例。Deno 每个文件还会跑一步 `@dreamer/test` 清理，所以合计
> 72。Bun 与 Node 计 66 个用例。无浏览器测试、无外部服务。三个运行时都是 **0
> 失败**。
>
> 本次 `deno coverage --include=src`：行 93.5%，分支 94.2%，函数 92.9%。
> `src/view.ts`、`src/react.ts`、`src/preact.ts` 都是 100%。`src/mod.ts` 行覆盖
> 95.0%。`src/indexeddb.ts` 行覆盖 79.5%。

### 测试文件统计

下表是用例数。Deno 每个文件还会多计 1 条清理。

| # | 测试文件         | 用例 | 状态        | 说明                                                        |
| - | ---------------- | ---- | ----------- | ----------------------------------------------------------- |
| 1 | `mod.test.ts`    | 41   | ✅ 全部通过 | defineStore、persist、IndexedDB、注册表、subscribe/getState |
| 2 | `view.test.ts`   | 10   | ✅ 全部通过 | useStoreSignal：按字段 signal、丢字段、NaN、取消订阅        |
| 3 | `react.test.ts`  | 7    | ✅ 全部通过 | useStore 在 setState、赋值、getter 后重渲染；SSR            |
| 4 | `preact.test.ts` | 5    | ✅ 全部通过 | useStore 在 setState、赋值、getter 后重渲染                 |
| 5 | `infer.test.ts`  | 2    | ✅ 全部通过 | defineStore 推断单对象和元组，不用类型断言                  |
| 6 | `dom.test.ts`    | 1    | ✅ 全部通过 | ensureDom 早退，以及不可写全局赋值失败                      |

---

## 功能测试详情

### 1. defineStore 核心用例

| 测试场景                                                                                       | 状态 |
| ---------------------------------------------------------------------------------------------- | ---- |
| ✅ 仅 state、asObject: false 时返回 [get, set]；get/set 及 set(fn) 正常                        | 通过 |
| ✅ 仅 state、asObject: true（默认）时返回单对象；store.xxx 可读                                | 通过 |
| ✅ 带 getters、asObject: false 时返回 [get, set, getters]；getter 随 state 更新                | 通过 |
| ✅ 带 actions、asObject: false 时返回 [get, set, actions]；action 生效                         | 通过 |
| ✅ 带 getters + actions、asObject: false 时返回 [get, set, getters, actions]                   | 通过 |
| ✅ 同一 key 返回同一实例（单例）                                                               | 通过 |
| ✅ action 内可调用 this.setState 与其它 action（this.otherAction()）                           | 通过 |
| ✅ action 内直接 this.xxx = value 能更新 state（与 view 一致）                                 | 通过 |
| ✅ asObject: true 且带 getters + actions 时单对象 store.xxx / store.double / store.increment() | 通过 |

**实现要点**：

- ✅ defineStore(key, config) 支持 state、getters、actions、persist、asObject
- ✅ 返回的 store 对象提供 subscribe、getState，供 View/React/Preact 响应式使用
- ✅ 元组形态 [get, set, getters?, actions?] 与单对象形态
- ✅ action 上下文 Proxy 支持直接赋值（this.xxx = value）与 setState
- ✅ 同一 key 返回同一 store 实例（全局注册表）

### 2. defineStore persist

| 测试场景                                                 | 状态 |
| -------------------------------------------------------- | ---- |
| ✅ persist 未传 storage 时使用初始 state                 | 通过 |
| ✅ persist 传入 mock storage 时能恢复并保存              | 通过 |
| ✅ persist 不传 key 时使用 defineStore 的 key 作为存储键 | 通过 |
| ✅ getItem 返回 Promise 时稍后恢复，之前的 setState 优先 | 通过 |
| ✅ getItem 或 setItem 的 Promise 拒绝时不抛出            | 通过 |
| ✅ 过期信封被丢掉，ttl 到点后删除已存快照                | 通过 |
| ✅ fields.maxSize 只截断点名的数组                       | 通过 |
| ✅ fields.ttl 只丢掉该字段的已存值                       | 通过 |
| ✅ fields 的名字不在 state 上时抛错                      | 通过 |
| ✅ IndexedDB 往返；没有 indexedDB 时不抛错               | 通过 |

**实现要点**：

- ✅ 可选 persist.key（默认使用 defineStore 的 key）
- ✅ 可选 persist.storage（默认在可用时使用 localStorage）
- ✅ `ttl` 和 `fields` 都可选，并且适用于任意 StorageLike
- ✅ 初始化时恢复、set 时保存

### 3. defineStore 边界

| 测试场景                                                    | 状态 |
| ----------------------------------------------------------- | ---- |
| ✅ state 为空对象 {} 时 get/set 正常                        | 通过 |
| ✅ 连续多次 set 只保留最后一次完整 state                    | 通过 |
| ✅ persist 时 storage.getItem 抛错不崩溃，使用初始 state    | 通过 |
| ✅ persist 时 storage.setItem 抛错不崩溃，内存 state 仍更新 | 通过 |

**实现要点**：

- ✅ 空 state 与连续更新行为正确
- ✅ persist 异常（getItem/setItem 抛错）被捕获，状态保持一致

### 4. View 适配

| 测试场景                                                            | 状态 |
| ------------------------------------------------------------------- | ---- |
| ✅ useStoreSignal(store) 返回响应式 state 对象，直接读与 store 一致 | 通过 |
| ✅ store.setState 后 state.xxx 为新值，createEffect 可据此响应      | 通过 |
| ✅ 返回对象可调用 setState、actions，与 store 同形                  | 通过 |
| ✅ 按字段拆 signal：只改部分字段时，仅读其他字段的 effect 不重跑    | 通过 |

**实现要点**：

- ✅ useStoreSignal(store) 订阅 store 并返回代理：state 键使用 **@dreamer/view**
  **Signal**（**`.value`**），actions/getters/setState 透传至 store。

### 5. React 适配

| 测试场景                                                                | 状态 |
| ----------------------------------------------------------------------- | ---- |
| ✅ store 含 subscribe 与 getState；getState() 与当前 state 一致         | 通过 |
| ✅ subscribe(listener) 在 setState 时被调用                             | 通过 |
| ✅ useSyncExternalStore 语义：listener 内可读 getState() 得到更新后状态 | 通过 |
| ✅ useStore(store) 返回完整 store，组件可读 state 并调用 actions        | 通过 |

**实现要点**：

- ✅ defineStore 单对象 store 满足 useStore 契约；useStore(store) 返回 store
  自身，可读 state 并调 actions。

### 6. Preact 适配

| 测试场景                                                   | 状态 |
| ---------------------------------------------------------- | ---- |
| ✅ store 含 subscribe 与 getState；getState() 一致         | 通过 |
| ✅ subscribe(listener) 在 setState 时被调用                | 通过 |
| ✅ useStore(store) 返回完整 store，可读 state 并调 actions | 通过 |

**实现要点**：

- ✅ 与 React 相同契约；useStore(store) 返回完整 store。

## 测试覆盖分析

### API 覆盖

| API / 行为                           | 覆盖情况                                                  |
| ------------------------------------ | --------------------------------------------------------- |
| defineStore(key, { state })          | ✅ 元组与单对象返回                                       |
| defineStore 带 getters               | ✅ [get, set, getters] 与单对象                           |
| defineStore 带 actions               | ✅ [get, set, actions] 与单对象；setState 与直接 this.xxx |
| defineStore 带 getters + actions     | ✅ 元组与单对象                                           |
| 同一 key 单例                        | ✅ 返回同一实例                                           |
| subscribe / getState（响应式）       | ✅ setState 时通知；getState() 快照                       |
| persist（key、storage、ttl、fields） | ✅ 任意 StorageLike；ttl 与 fields 可选；含 IndexedDB     |
| set(value) 与 set(fn)                | ✅ 两种形式均测试                                         |
| defineStore 返回类型推断             | ✅ 单对象与元组；useStoreSignal 保持该类型                |

### 适配器覆盖

| 适配器         | 覆盖情况                                                        |
| -------------- | --------------------------------------------------------------- |
| View           | ✅ useStoreSignal：Signal 按字段、batch、丢字段、NaN、onCleanup |
| React / Preact | ✅ getState 快照；外部 setState、赋值和 getter 都会让视图重渲染 |

## 优点

1. ✅ **defineStore 完整 API**：state、getters、actions、persist、asObject
2. ✅ **响应式**：store 提供 subscribe、getState，供 View/React/Preact 适配使用
3. ✅ **与 view 一致的 actions**：直接赋值（this.xxx = value）与 setState
4. ✅ **全局单例**：同一 key 返回同一实例
5. ✅ **持久化**：可选 key/storage/ttl/fields；任意 StorageLike；异常被处理
6. ✅ **类型**：`defineStore` 从配置推断 store
7. ✅ **适配器测试**：view(10)、react(7)、preact(5) 覆盖重渲染和完整 store
8. ✅ **100% 通过率**：66 个用例，Deno、Bun、Node 均为 0 失败

## 结论

@dreamer/store 2.1.0 在 Deno、Bun、Node 上通过 66 个用例（Deno 连清理共 72）。
defineStore（元组与单对象）、persist（`ttl`、`fields`、IndexedDB）、注册表，
以及 View、React、Preact 适配均有覆盖。`src/` 行覆盖率 93.5%。可用于生产环境。

**用例总数**：66（mod 41 + view 10 + react 7 + preact 5 + infer 2 + dom 1）。
