(function (scope, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else scope.MobileNavigation = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  function create({ root, mediaQuery = '(max-width: 580px)' }) {
    const win = root.ownerDocument.defaultView;
    const media = win.matchMedia(mediaQuery);

    function sync() {
      const active = media.matches && Array.from(root.querySelectorAll('nav [data-page]')).find(link =>
        link.getAttribute('aria-current') === 'page' || link.classList.contains('active'));
      const rect = active && active.getBoundingClientRect();
      const visible = Boolean(rect && rect.width && rect.height);
      if (!visible) {
        root.classList.remove('has-nav-indicator');
        return;
      }
      const left = rect.left - root.getBoundingClientRect().left - root.clientLeft;
      root.style.setProperty('--nav-indicator-x', `${left}px`);
      root.style.setProperty('--nav-indicator-width', `${rect.width}px`);
      root.classList.add('has-nav-indicator');
    }

    win.addEventListener('resize', sync);
    if (media.addEventListener) media.addEventListener('change', sync);
    else media.addListener(sync);
    sync();
    return {
      sync,
      destroy() {
        win.removeEventListener('resize', sync);
        if (media.removeEventListener) media.removeEventListener('change', sync);
        else media.removeListener(sync);
        root.classList.remove('has-nav-indicator');
        root.style.removeProperty('--nav-indicator-x');
        root.style.removeProperty('--nav-indicator-width');
      },
    };
  }

  return { create };
});
