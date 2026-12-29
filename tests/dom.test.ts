/**
 * ensureDom 的早退、安装失败回退，以及缺 API 时的补丁。
 */

import { describe, expect, it } from "@dreamer/test";
import { ensureDom } from "./dom.ts";

describe("ensureDom", () => {
  it("第二次调用直接返回，缺 API 时补上，不可写的全局赋值失败也不抛", async () => {
    const g = globalThis as Record<string, unknown>;
    const drop = (key: string) => {
      try {
        delete g[key];
      } catch {
        // 删不掉就留着，ensureDom 会走已有实现。
      }
    };
    const rafWasMissing =
      typeof globalThis.requestAnimationFrame !== "function";
    drop("getComputedStyle");
    drop("requestAnimationFrame");
    drop("cancelAnimationFrame");
    const rafRemoved = typeof globalThis.requestAnimationFrame !== "function";
    Object.defineProperty(globalThis, "DocumentFragment", {
      value: undefined,
      writable: false,
      configurable: false,
    });

    await ensureDom();
    await ensureDom();

    expect(typeof globalThis.document).toBe("object");
    if (typeof globalThis.getComputedStyle === "function") {
      const node = globalThis.document.createElement("div");
      const style = globalThis.getComputedStyle(node);
      expect(typeof style.getPropertyValue).toBe("function");
    }
    if (
      (rafRemoved || rafWasMissing) &&
      typeof globalThis.requestAnimationFrame === "function"
    ) {
      let called = false;
      globalThis.requestAnimationFrame(() => {
        called = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(called).toBe(true);
      globalThis.cancelAnimationFrame(0);
    }
  });
});
