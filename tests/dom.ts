/**
 * 给没有 DOM 的 Deno / Bun / Node 测试装一个 linkedom 文档。
 * React 19 与 Preact 11 的重渲染断言都要在真实节点上读 textContent。
 */

interface LinkedomWindow {
  document: Document;
  HTMLElement: typeof HTMLElement;
  Element: typeof Element;
  Node: typeof Node;
  navigator: Navigator;
  DocumentFragment: typeof DocumentFragment;
  MutationObserver: typeof MutationObserver;
  getComputedStyle: typeof getComputedStyle;
}

export async function ensureDom(): Promise<void> {
  if (typeof globalThis.document !== "undefined") return;
  const { parseHTML } = await import("linkedom") as {
    parseHTML: (html: string) => LinkedomWindow;
  };
  const win = parseHTML("<!doctype html><html><body></body></html>");
  const assign = (key: string, read: () => unknown) => {
    try {
      Object.defineProperty(globalThis, key, {
        value: read(),
        configurable: true,
        writable: true,
      });
    } catch {
      // Node 22 把 navigator 等做成了不可写的 getter。
      // 读取失败也不能挡住后面的 document 安装。
    }
  };
  assign("window", () => win);
  assign("document", () => win.document);
  assign("HTMLElement", () => win.HTMLElement);
  assign("Element", () => win.Element);
  assign("Node", () => win.Node);
  assign("navigator", () => win.navigator);
  assign("DocumentFragment", () => win.DocumentFragment);
  assign("MutationObserver", () => win.MutationObserver);
  if (typeof globalThis.getComputedStyle !== "function") {
    assign(
      "getComputedStyle",
      () =>
        typeof win.getComputedStyle === "function"
          ? win.getComputedStyle.bind(win)
          : () =>
            ({
              getPropertyValue: () => "",
            }) as unknown as CSSStyleDeclaration,
    );
  }
  if (typeof globalThis.requestAnimationFrame !== "function") {
    assign("requestAnimationFrame", () => (cb: FrameRequestCallback) => {
      return setTimeout(() => cb(Date.now()), 0) as unknown as number;
    });
    assign("cancelAnimationFrame", () => (id: number) => {
      clearTimeout(id);
    });
  }
  assign("IS_REACT_ACT_ENVIRONMENT", () => true);
}
