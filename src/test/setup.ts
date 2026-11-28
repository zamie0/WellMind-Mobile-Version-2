import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { MotionGlobalConfig } from 'framer-motion';

// Make Framer Motion transitions instant so AnimatePresence exits do not stall in jsdom.
MotionGlobalConfig.skipAnimations = true;

// jsdom gaps used by the UI libraries.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!('ResizeObserver' in window)) {
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Any network access during tests is a bug in the offline edition.
const networkError = () => {
  throw new Error('Unexpected network request in offline edition');
};

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(networkError));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
