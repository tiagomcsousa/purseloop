import { WAIT_LIMIT } from './testing/wait-for';

// A test waits several times, and a wait that fails must say why before the test runs out of time.
vi.setConfig({ testTimeout: 4 * WAIT_LIMIT, hookTimeout: 4 * WAIT_LIMIT });

// jsdom has no matchMedia.
window.matchMedia ??= (media) =>
  Object.assign(new EventTarget(), { media, matches: false }) as MediaQueryList;

// jsdom has no layout, so nothing to scroll.
Element.prototype.scrollIntoView ??= () => undefined;
