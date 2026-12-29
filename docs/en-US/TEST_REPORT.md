# @dreamer/store Test Report

English | [中文 (Chinese)](../zh-CN/TEST_REPORT.md)

## 📊 Test Overview

- **Package**: `@dreamer/store`
- **Version**: **2.0.0** (aligned with `deno.json`/`package.json`)
- **Test framework**: @dreamer/test@^1.2.6
- **Report date**: **2026-12-29**
- **Test environment**: Deno 2.9+ / Bun 1.3+ / Node.js 22+

---

## How to Run

From the **store package root**:

```bash
# Deno
deno task test

# Bun
bun test tests/

# Node.js 22+
npm install
npm run test:node
# equivalent: node --import tsx --test-force-exit test-node.mjs
```

---

## 📈 Test Results

### Runtimes

| Runtime | Version | Passed | Failed | Files | Duration |
| ------- | ------- | ------ | ------ | ----- | -------- |
| Deno    | 2.9+    | **72** | **0**  | 6     | ~3s      |
| Bun     | 1.3+    | **66** | **0**  | 6     | ~2.5s    |
| Node.js | 22+     | **66** | **0**  | 6     | ~3s      |

> 66 cases across 6 files. Deno also runs one `@dreamer/test` cleanup step per
> file, so its total is 72. Bun and Node count the 66 cases. No browser tests
> and no external services. **0 failures** on all three runtimes.
>
> `deno coverage --include=src` on this run: line 93.5%, branch 94.2%, function
> 92.9%. `src/view.ts`, `src/react.ts`, and `src/preact.ts` are each 100%.
> `src/mod.ts` is 95.0% line. `src/indexeddb.ts` is 79.5% line.

### Test File Statistics

Counts below are cases. Deno's per-file total is one higher because of cleanup.

| # | Test File        | Cases | Status        | Description                                                   |
| - | ---------------- | ----- | ------------- | ------------------------------------------------------------- |
| 1 | `mod.test.ts`    | 41    | ✅ All passed | defineStore, persist, IndexedDB, registry, subscribe/getState |
| 2 | `view.test.ts`   | 10    | ✅ All passed | useStoreSignal: per-field signals, dropped keys, NaN, dispose |
| 3 | `react.test.ts`  | 7     | ✅ All passed | useStore re-renders on setState, assign, getter; SSR          |
| 4 | `preact.test.ts` | 5     | ✅ All passed | useStore re-renders on setState, assign, getter               |
| 5 | `infer.test.ts`  | 2     | ✅ All passed | defineStore infers object and tuple types without a cast      |
| 6 | `dom.test.ts`    | 1     | ✅ All passed | ensureDom early return and non-writable global assignment     |

---

## Functional Test Details

### 1. defineStore core cases

| Test Scenario                                                                           | Status |
| --------------------------------------------------------------------------------------- | ------ |
| ✅ State only, asObject: false → returns [get, set]; get/set and set(fn) work           | Pass   |
| ✅ State only, asObject: true (default) → returns single object; store.xxx              | Pass   |
| ✅ With getters, asObject: false → returns [get, set, getters]; getters update          | Pass   |
| ✅ With actions, asObject: false → returns [get, set, actions]; actions work            | Pass   |
| ✅ With getters + actions, asObject: false → [get, set, getters, actions]               | Pass   |
| ✅ Same key returns same instance (singleton)                                           | Pass   |
| ✅ Action can call this.setState and other actions (this.otherAction())                 | Pass   |
| ✅ Direct this.xxx = value in action updates state (view-style assignment)              | Pass   |
| ✅ asObject: true with getters + actions → store.xxx / store.double / store.increment() | Pass   |

**Implementation Highlights**:

- ✅ defineStore(key, config) supports state, getters, actions, persist,
  asObject
- ✅ Store object exposes subscribe and getState for View/React/Preact
  reactivity
- ✅ Tuple return [get, set, getters?, actions?] and single-object return
- ✅ Action context Proxy supports direct assignment (this.xxx = value) and
  setState
- ✅ Same key returns same store instance (global registry)

### 2. defineStore persist

| Test Scenario                                              | Status |
| ---------------------------------------------------------- | ------ |
| ✅ persist without storage uses initial state              | Pass   |
| ✅ persist with mock storage restores and saves state      | Pass   |
| ✅ persist without key uses defineStore key as storage key | Pass   |
| ✅ Promise getItem hydrates later; a prior setState wins   | Pass   |
| ✅ Rejected getItem or setItem does not throw              | Pass   |
| ✅ Expired envelope is dropped; a live ttl deletes it      | Pass   |
| ✅ fields.maxSize trims only the named array               | Pass   |
| ✅ fields.ttl drops only that saved field                  | Pass   |
| ✅ A fields name missing from state throws                 | Pass   |
| ✅ IndexedDB round-trip; missing indexedDB does not throw  | Pass   |

**Implementation Highlights**:

- ✅ Optional persist.key (defaults to defineStore key)
- ✅ Optional persist.storage (defaults to localStorage when available)
- ✅ `ttl` and `fields` are optional and apply to any StorageLike
- ✅ Restore on init, save on set

### 3. defineStore edge cases

| Test Scenario                                                                | Status |
| ---------------------------------------------------------------------------- | ------ |
| ✅ Empty state {} → get/set work normally                                    | Pass   |
| ✅ Multiple consecutive set → final state is last set                        | Pass   |
| ✅ persist: storage.getItem throws → no crash, use initial state             | Pass   |
| ✅ persist: storage.setItem throws → no crash, in-memory state still updated | Pass   |

**Implementation Highlights**:

- ✅ Empty state and consecutive updates behave correctly
- ✅ Persist errors (getItem/setItem throw) are caught; state remains consistent

### 4. View adapter

| Test Scenario                                                                           | Status |
| --------------------------------------------------------------------------------------- | ------ |
| ✅ useStoreSignal(store) returns reactive state object; direct read matches             | Pass   |
| ✅ After store.setState, state.xxx reflects new value; createEffect can react           | Pass   |
| ✅ Returned object supports setState, actions, same shape as store                      | Pass   |
| ✅ Per-field signals: changing one field does not re-run effects that only read another | Pass   |

**Implementation Highlights**:

- ✅ useStoreSignal(store) subscribes to store and returns a proxy: state keys
  use **@dreamer/view** **Signal** (`.value`), actions/getters/setState are
  forwarded to the store.

### 5. React adapter

| Test Scenario                                                                    | Status |
| -------------------------------------------------------------------------------- | ------ |
| ✅ Store has subscribe and getState; getState() matches current state            | Pass   |
| ✅ subscribe(listener) is called when setState runs                              | Pass   |
| ✅ useSyncExternalStore semantics: listener can read getState() after notify     | Pass   |
| ✅ useStore(store) returns full store; component can read state and call actions | Pass   |

**Implementation Highlights**:

- ✅ defineStore asObject store fulfills useStore (useSyncExternalStore)
  contract; useStore(store) returns the store itself for state + actions.

### 6. Preact adapter

| Test Scenario                                                      | Status |
| ------------------------------------------------------------------ | ------ |
| ✅ Store has subscribe and getState; getState() matches state      | Pass   |
| ✅ subscribe(listener) is called when setState runs                | Pass   |
| ✅ useStore(store) returns full store; read state and call actions | Pass   |

**Implementation Highlights**:

- ✅ Same subscribe/getState contract as React; useStore(store) returns full
  store.

## Test Coverage Analysis

### API Coverage

| API / Behaviour                       | Coverage                                                              |
| ------------------------------------- | --------------------------------------------------------------------- |
| defineStore(key, { state })           | ✅ Tuple and object return                                            |
| defineStore with getters              | ✅ Tuple [get, set, getters] and object                               |
| defineStore with actions              | ✅ Tuple [get, set, actions] and object; setState and direct this.xxx |
| defineStore with getters + actions    | ✅ Tuple and object                                                   |
| Same key singleton                    | ✅ Same instance returned                                             |
| subscribe / getState (reactivity)     | ✅ Notify on setState; getState() snapshot                            |
| persist (key, storage, ttl, fields)   | ✅ Any StorageLike; ttl and fields optional; IndexedDB included      |
| set(value) and set(fn)                | ✅ Both forms tested                                                  |
| defineStore return inference          | ✅ Object and tuple forms; useStoreSignal keeps the type              |

### Adapter Coverage

| Adapter        | Coverage                                                                        |
| -------------- | ------------------------------------------------------------------------------- |
| View           | ✅ useStoreSignal: Signal per field, batch, dropped keys, NaN, onCleanup        |
| React / Preact | ✅ getState snapshot; external setState, assign, and getters re-render the view |

## Strengths

1. ✅ **Full defineStore API**: state, getters, actions, persist, asObject
2. ✅ **Reactivity**: subscribe and getState on store for View/React/Preact
3. ✅ **View-style actions**: Direct assignment (this.xxx = value) and setState
4. ✅ **Global singleton**: Same key returns same instance
5. ✅ **Persist**: Optional key/storage/ttl/fields; any StorageLike; errors
   handled
6. ✅ **Types**: `defineStore` infers the store from the config
7. ✅ **Adapter tests**: view (10), react (7), preact (5) cover re-render and
   the full store shape
8. ✅ **100% pass rate**: 66 cases, 0 failed on Deno, Bun, and Node

## Conclusion

@dreamer/store 2.0.0 passed 66 cases on Deno, Bun, and Node (Deno reports 72
including cleanup). defineStore (tuple and object), persist (`ttl`, `fields`,
IndexedDB), the registry, and the View, React, and Preact adapters are covered.
`src/` line coverage is 93.5%. The implementation is suitable for production
use.

**Total cases**: 66 (mod 41 + view 10 + react 7 + preact 5 + infer 2 + dom 1).
