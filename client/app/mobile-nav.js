(function (scope, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else scope.MobileNavigation = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  function create({ root, mediaQuery = '(max-width: 580px)' }) {
    const win = root.ownerDocument.defaultView;
    const media = win.matchMedia(mediaQuery);

    let currentLink = null, lastLeft, lastWidth;
    function sync() {
      const active = media.matches && Array.from(root.querySelectorAll('nav [data-page]')).find(link =>
        link.getAttribute('aria-current') === 'page' || link.classList.contains('active'));
      const rect = active && active.getBoundingClientRect();
      const visible = Boolean(rect && rect.width && rect.height);
      if (!visible) {
        currentLink = null;
        lastLeft = lastWidth = undefined;
        root.classList.remove('has-nav-indicator', 'nav-indicator-snap');
        return;
      }
      const left = rect.left - root.getBoundingClientRect().left - root.clientLeft;
      if (active === currentLink && left === lastLeft && rect.width === lastWidth) return;
      // Only a change of selected tab should slide. A resized tab is already in its new position.
      root.classList[currentLink && currentLink !== active ? 'remove' : 'add']('nav-indicator-snap');
      currentLink = active;
      if (left !== lastLeft) root.style.setProperty('--nav-indicator-x', `${left}px`);
      if (rect.width !== lastWidth) root.style.setProperty('--nav-indicator-width', `${rect.width}px`);
      lastLeft = left;
      lastWidth = rect.width;
      root.classList.add('has-nav-indicator');
    }

    let observedWidth;
    function resizeTo(width) {
      if (observedWidth === width) return;
      observedWidth = width;
      sync();
    }
    const onWindowResize = () => resizeTo(root.ownerDocument.documentElement.clientWidth);
    const sizeObserver = win.ResizeObserver && new win.ResizeObserver(([entry]) => resizeTo(entry.contentRect.width));
    if (sizeObserver) sizeObserver.observe(root);
    else {
      observedWidth = root.ownerDocument.documentElement.clientWidth;
      win.addEventListener('resize', onWindowResize);
    }
    if (media.addEventListener) media.addEventListener('change', sync);
    else media.addListener(sync);
    sync();
    return {
      sync,
      destroy() {
        if (sizeObserver) sizeObserver.disconnect();
        else win.removeEventListener('resize', onWindowResize);
        if (media.removeEventListener) media.removeEventListener('change', sync);
        else media.removeListener(sync);
        root.classList.remove('has-nav-indicator', 'nav-indicator-snap');
        root.style.removeProperty('--nav-indicator-x');
        root.style.removeProperty('--nav-indicator-width');
      },
    };
  }

  return { create };
});
