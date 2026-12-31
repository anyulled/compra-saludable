export function applyDomPolyfills(dom) {
  const { window } = dom;
  globalThis.window = window;
  globalThis.document = window.document;
  Object.defineProperty(globalThis, "navigator", {
    value: window.navigator,
    configurable: true,
  });
  const globals = [
    "HTMLElement",
    "Element",
    "SVGElement",
    "Node",
    "NodeFilter",
    "DocumentFragment",
    "EventTarget",
    "Event",
    "CustomEvent",
    "KeyboardEvent",
    "MouseEvent",
    "MutationObserver",
    "localStorage",
  ];
  for (const name of globals) {
    if (window[name] !== undefined) {
      globalThis[name] = window[name];
    }
  }
  window.PointerEvent = window.PointerEvent || window.MouseEvent;
  if (!globalThis.PointerEvent) {
    globalThis.PointerEvent = window.PointerEvent;
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
  }
  if (!window.HTMLElement.prototype.hasPointerCapture) {
    window.HTMLElement.prototype.hasPointerCapture = function hasPointerCapture() {
      return false;
    };
  }
  if (!window.HTMLElement.prototype.releasePointerCapture) {
    window.HTMLElement.prototype.releasePointerCapture = function releasePointerCapture() {};
  }
  if (!globalThis.requestAnimationFrame) {
    globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), 0);
  }
  if (!globalThis.cancelAnimationFrame) {
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  }
}
