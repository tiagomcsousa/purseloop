// jsdom has no matchMedia.
window.matchMedia ??= (media) =>
  Object.assign(new EventTarget(), { media, matches: false }) as MediaQueryList;

// jsdom has no layout, so nothing to scroll.
Element.prototype.scrollIntoView ??= () => undefined;
