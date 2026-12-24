import { vi } from 'vitest';

/** Só para specs: o jsdom não tem WebGL. */
export const fakeRenderer = () => ({
  domElement: document.createElement('canvas'),
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
  forceContextLoss: vi.fn(),
});
