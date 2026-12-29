# @dreamer/store

> A client-side state management library (Deno / Bun / Node.js 22+) with the
> same API style as @dreamer/view store: global keyed stores, getters, actions,
> and optional persist.

[![JSR](https://jsr.io/badges/@dreamer/store)](https://jsr.io/@dreamer/store)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Tests](https://img.shields.io/badge/tests-Deno%2FBun%2FNode-brightgreen)](./docs/en-US/TEST_REPORT.md)

📖 **Docs**: English | [中文 (Chinese)](./docs/zh-CN/README.md)

---

## 🎯 Features

- **defineStore(key, config)** — Create a store by key; same key returns the
  same instance (global singleton).
- **state / getters / actions** — `config.state` (required), optional `getters`
  (derived via `this`), optional `actions` (direct `this.xxx = value` or
  `this.setState`, and `this.otherAction()`).
- **persist** — Optional restore from storage on init and save on update.
  Default key is the store key. Default storage is `localStorage` when
  available. `ttl` and `fields` are both optional, and they apply to every
  storage adapter.
- **Return shape** — `asObject: true` (default): single object (e.g.
  `store.count`, `store.increment()`). `asObject: false`: tuple
  `[get, set, getters?, actions?]`.
- **Reactivity** — When `asObject: true`, the store object has
  `subscribe(listener)` and `getState()` so View / React / Preact can re-render
  or re-run effects when state changes. Use the framework adapters:
  `@dreamer/store/view`, `@dreamer/store/react`, `@dreamer/store/preact`.
- **Auto-cleanup** — When the runtime supports WeakRef/FinalizationRegistry and
  no references to the store remain, the key is removed from the global
  registry; only the in-memory registry is cleared, **persist** storage is not
  affected.

---

## 📦 Installation

```bash
# Deno
deno add jsr:@dreamer/store

# Bun
bunx jsr add @dreamer/store

# Node.js 22+
npx jsr add @dreamer/store
```

**Framework adapters** (optional): use the subpath that matches your UI
framework so the store triggers re-renders or effects.

- View: `jsr:@dreamer/store/view` → `useStoreSignal`
- React: `jsr:@dreamer/store/react` → `useStore`
- Preact: `jsr:@dreamer/store/preact` → `useStore` (`preact/compat`)

---

## 🌍 Runtimes

| Environment | Version | Support                                                    |
| ----------- | ------- | ---------------------------------------------------------- |
| **Deno**    | 2.6+    | ✅                                                         |
| **Bun**     | 1.3+    | ✅                                                         |
| **Node.js** | 22+     | ✅                                                         |
| Server      | -       | ❌ (client-only; persist uses localStorage when available) |
| Browser     | -       | ✅                                                         |

---

## ✨ Features (detailed)

- **Store**
  - `defineStore(key, config)` — state (required), getters, actions, persist,
    asObject
  - Same key → same instance; state persists across SPA page navigation
  - In actions: direct assignment (`this.xxx = value`) or `this.setState(...)`;
    call other actions via `this.otherAction()`
- **Persist**
  - Optional `persist.key` (default: store key) and `persist.storage`. Storage
    may be `localStorage`, `createIndexedDBStorage()`, or any `StorageLike`.
    `serialize` / `deserialize` are optional
  - `persist.ttl` and `persist.fields` are both optional. Omit both and the
    whole snapshot is stored with no expiry and no size cap
  - `persist.ttl` is the whole snapshot, in seconds, and restarts on each
    write. Omit it, or use `0` or a negative number, and the snapshot does not
    expire
  - `persist.fields` names fields that already exist on `state`. Each field
    may set `ttl`, `maxSize`, or both. A missing name throws at `defineStore`
  - `maxSize` keeps the newest tail of that array. Assign a new array. `push`
    does not save
  - Expiry deletes saved data only. The value on the current page stays until
    the next `defineStore`
  - Restore on init; save on every set
- **TypeScript**
  - `defineStore` infers state fields, getter values, and action parameters from
    the config. `useStore` and `useStoreSignal` return that same type
- **Framework adapters**
  - **View**: `useStoreSignal(store)` — returns a reactive state object; read
    `state.xxx` in `createEffect` to react.
  - **React**: `useStore(store)` — hook that re-renders when store state changes
    (`useSyncExternalStore`).
  - **Preact**: `useStore(store)` — same as React, from `preact/compat`.

---

## 🎯 Use cases

- Global client state (e.g. user, theme, UI flags)
- SPA state that survives route changes (same store instance)
- Optional persistence to localStorage (e.g. preferences), with or without
  `ttl`
- Chat history in IndexedDB: cap one array with `fields.maxSize` and leave
  the other fields whole

---

## 🚀 Quick start

### Single object (default, `asObject: true`)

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

// Read state and getters
console.log(store.count, store.double);
store.increment(2);
store.setName("hello");
```

### Tuple (`asObject: false`): `[get, set, getters?, actions?]`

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

### Persist (e.g. localStorage)

```typescript
const store = defineStore("theme", {
  state: { theme: "light" as "light" | "dark" },
  actions: {
    setTheme(theme: "light" | "dark") {
      this.theme = theme;
    },
  },
  persist: { key: "my-theme" }, // ttl and fields are optional
});

// Whole snapshot only. fields is omitted.
defineStore("session", {
  state: { token: "" },
  persist: { ttl: 86400 },
});

// One field only. persist.ttl is omitted. peerId is stored in full.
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

`ttl` and `fields` can be set together. `ttl` still expires the whole
snapshot. `fields` still limits only the named fields. The same options work
for `localStorage`, IndexedDB, and a custom storage.

### Actions: direct assignment and calling other actions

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

## 🔌 Framework adapters (React / Preact / View)

The store returned by `defineStore` (when `asObject: true`) has
**`subscribe(listener)`** and **`getState()`**. Use the following entry points
so your UI framework re-renders or re-runs effects when the store changes.

### View — `@dreamer/store/view`

**useStoreSignal(store)** returns a reactive state object. Read `state.count`,
`state.name`, etc. inside `createEffect`; the effect re-runs when the store
updates.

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

| Export                  | Description                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `useStoreSignal(store)` | Subscribes to `store`; returns a reactive state object. Read `state.xxx` in `createEffect` to react to store updates. |

### React — `@dreamer/store/react`

**useStore(store)** returns the store and re-renders the component when state
changes. The snapshot passed to `useSyncExternalStore` is `getState()`. React 19
compares snapshots with `Object.is`.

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

| Export            | Description                                                                        |
| ----------------- | ---------------------------------------------------------------------------------- |
| `useStore(store)` | Returns the store and re-renders when state changes. The snapshot is `getState()`. |

### Preact — `@dreamer/store/preact`

**useStore(store)** — same API as React adapter; uses `preact/compat`’s
`useSyncExternalStore`. No need to install React.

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

| Export            | Description                                                         |
| ----------------- | ------------------------------------------------------------------- |
| `useStore(store)` | Same as React: returns the store and re-renders when state changes. |

---

## 📚 API

### defineStore(key, config)

| Parameter         | Type                                                                | Description                                                                                                                    |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `key`             | `string`                                                            | Unique key; same key returns the same store instance. Used as default persist key when `persist.key` is omitted.               |
| `config.state`    | `T` (record)                                                        | Initial state (required). Shallow-copied.                                                                                      |
| `config.getters`  | `Record<string, (this: T) => unknown>`                              | Optional. Each getter reads `this` (current state).                                                                            |
| `config.actions`  | `Record<string, (this: Ctx, ...args) => any>`                       | Optional. In actions, `this` has state, `setState`, and other actions; you can use `this.xxx = value` or `this.setState(...)`. |
| `config.persist`  | `CreateStorePersistOptions<T>`                                      | Optional. Restore on init; save on set. `ttl` and `fields` are optional.                                                       |
| `config.asObject` | `boolean`                                                           | Default `true`. `true` → single object; `false` → tuple `[get, set, getters?, actions?]`.                                      |

**Returns**: Single object (when `asObject: true`) or tuple
`[get, set, getters?, actions?]` (when `asObject: false`).

### Persist options

Every field below is optional. `defineStore` applies `ttl` and `fields` before
it writes a string, so every `StorageLike` gets the same behavior.

| Option                  | Type                                              | Description                                                                                          |
| ----------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `key`                   | `string`                                          | Storage key. Default is the `defineStore` key.                                                       |
| `storage`               | `StorageLike \| null`                             | Default is `localStorage` when it exists.                                                            |
| `ttl`                   | `number`                                          | Whole snapshot, in seconds. Omit, `0`, or negative: the snapshot does not expire.                    |
| `fields`                | `{ [field]?: { ttl?: number; maxSize?: number } }` | Per-field `ttl` and `maxSize`. The name must be an own property of `state`.                        |
| `serialize`             | `(state: T) => string`                            | Default `JSON.stringify`.                                                                            |
| `deserialize`           | `(raw: string) => T`                              | Default `JSON.parse`.                                                                                |

`createIndexedDBStorage({ dbName?, storeName?, version? })` returns a
`StorageLike`. Defaults are database `dreamer-store`, object store `state`,
and version `1`.

### Auto-cleanup

When the runtime supports WeakRef and FinalizationRegistry, the registry holds
weak references to stores; when no references to the return value of
`defineStore` remain, GC reclaims the object and a callback removes the key from
the registry. **Only the in-memory registry is cleared**; data in persist
storage (e.g. localStorage) is not deleted. A later `defineStore(key, config)`
creates a new instance and restores from persist. There is no separate
“unregister store” API; manual cleanup is usually unnecessary.

### Store object (when `asObject: true`): subscribe and getState

- **`store.subscribe(listener: () => void): () => void`** — Subscribe to state
  changes. Called after each `setState` or direct assignment in actions. Returns
  an unsubscribe function.
- **`store.getState(): T`** — Returns the current state snapshot (same reference
  until the next update). Used by `useStore` (React/Preact) and for custom
  subscriptions.

### Types (exported)

- `StorageLike` — `getItem(key)`, `setItem(key, value)`, optional
  `removeItem(key)`. Each method may return a value or a Promise.
- `StoreSubscribe` — Type of `subscribe`:
  `(listener: () => void) => () => void`.
- `CreateStorePersistOptions<T>` — `key?`, `storage?`, `ttl?`, `fields?`,
  `serialize?`, `deserialize?`.
- `PersistFieldOptions` — `ttl?` and `maxSize?` for one field.
- `createIndexedDBStorage`, `IndexedDBStorageOptions` — IndexedDB
  `StorageLike`.
- `CreateStoreConfig<T, G, A>` — Config shape for `defineStore`.
- `StoreActionContextBase<T>`, `StoreActionContext<T, A>`, `StoreGetters<T>`,
  `StoreActions<T, A>` — For typing getters/actions.

---

## 📋 Changelog

### Unreleased

- **Added**: `createIndexedDBStorage`. Optional `persist.ttl` for the whole
  snapshot. Optional `persist.fields` with per-field `ttl` and `maxSize`. A
  `fields` name that is not on `state` throws.
- **Changed**: `ttl` and `fields` stay optional. Omitting both still stores the
  raw snapshot. Both options apply to every storage adapter.

Full history: [docs/en-US/CHANGELOG.md](./docs/en-US/CHANGELOG.md)

---

## 📊 Test report

- **Date**: 2026-12-29
- **Total**: 66 cases, 0 failed on Deno, Bun, and Node. Deno reports 72
  including cleanup. `src/` line coverage is 93.5%.
- **Details**: [docs/en-US/TEST_REPORT.md](./docs/en-US/TEST_REPORT.md)

---

## 📝 Notes

- Client-only: intended for browser/SPA. Persist uses `localStorage` when
  available, or the `StorageLike` you pass. `ttl` and `fields` are optional.
- Global registry: same `key` returns the same instance; state is kept across
  SPA page navigation until no references remain (then the key may be
  auto-removed from the registry where supported) or page reload. Auto-cleanup
  does not delete persist data.
- API is aligned with @dreamer/view store (direct assignment in actions,
  getters/actions/persist shape).
- Reactivity: use `store.subscribe` and `store.getState` with the
  View/React/Preact adapters so components or effects update when the store
  changes.

---

## 🤝 Contributing

Issues and Pull Requests are welcome.

---

## 📄 License

Apache-2.0 — see [LICENSE](./LICENSE).

---

<div align="center">**Made with ❤️ by Dreamer Team**</div>
