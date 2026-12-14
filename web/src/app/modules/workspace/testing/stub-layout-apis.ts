// Spartan measures its popovers and scrolls active options. jsdom has no layout engine.
export function stubLayoutApis(): void {
  const stubResizeObserver = typeof ResizeObserver === 'undefined';
  const stubScrollIntoView = typeof HTMLElement.prototype.scrollIntoView === 'undefined';

  beforeAll(() => {
    if (stubResizeObserver) {
      vi.stubGlobal('ResizeObserver', class {
        observe() {}
        unobserve() {}
        disconnect() {}
      });
    }
    if (stubScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value: () => {},
      });
    }
  });

  afterAll(() => {
    if (stubResizeObserver) vi.unstubAllGlobals();
    if (stubScrollIntoView) Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });
}
