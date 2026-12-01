import '@testing-library/jest-dom/vitest';

// jsdom does not implement matchMedia; several libraries (GSAP included)
// call it at import time. Provide the standard minimal stub so module
// imports never throw in tests. Components still guard the call themselves.
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as typeof window.matchMedia);
}
