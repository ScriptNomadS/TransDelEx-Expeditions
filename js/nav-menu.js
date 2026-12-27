/**
 * Navigation dropdown panels (disclosure pattern).
 *
 * Desktop: opens on hover (mouse) and on click / ArrowDown; a click "pins" the panel open.
 * Mobile: a plain accordion inside the burger menu.
 * Esc, a click outside or moving focus away closes the panel. Only one panel is open at a time.
 *
 * Links with [data-tab-target="<tab id>"] also switch the module tab they point to.
 */

const HOVER_CLOSE_DELAY = 220;

export function initNavMenus({ header, desktopQuery }) {
  const items = [...document.querySelectorAll('[data-nav-item]')];
  if (!header || !items.length) return () => {};

  const desktop = window.matchMedia(desktopQuery);
  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Map();

  const buttonOf = (item) => item.querySelector(':scope > .nav__link--has-sub');
  const panelOf = (item) => item.querySelector(':scope > .mega');
  const isOpen = (item) => item.classList.contains('is-open');

  const syncHeader = () => {
    header.classList.toggle('has-mega-open', desktop.matches && items.some(isOpen));
  };

  const open = (item, { pin = false } = {}) => {
    items.forEach((other) => {
      if (other !== item) close(other);
    });
    clearTimeout(timers.get(item));
    item.classList.add('is-open');
    if (pin) item.dataset.pinned = 'true';
    buttonOf(item).setAttribute('aria-expanded', 'true');
    syncHeader();
  };

  function close(item, { returnFocus = false } = {}) {
    clearTimeout(timers.get(item));
    if (!isOpen(item)) return;
    item.classList.remove('is-open');
    delete item.dataset.pinned;
    const button = buttonOf(item);
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
    syncHeader();
  }

  const closeAll = () => items.forEach((item) => close(item));

  const scheduleClose = (item) => {
    clearTimeout(timers.get(item));
    timers.set(item, setTimeout(() => close(item), HOVER_CLOSE_DELAY));
  };

  items.forEach((item) => {
    const button = buttonOf(item);
    const panel = panelOf(item);
    if (!button || !panel) return;

    item.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType === 'mouse' && desktop.matches) open(item);
      },
      { signal },
    );

    item.addEventListener(
      'pointerleave',
      (event) => {
        if (event.pointerType === 'mouse' && desktop.matches && item.dataset.pinned !== 'true') scheduleClose(item);
      },
      { signal },
    );

    button.addEventListener(
      'click',
      () => {
        if (!desktop.matches) {
          if (isOpen(item)) close(item);
          else open(item);
          return;
        }
        // opened by hover → the click keeps it open; a second click closes it
        if (isOpen(item) && item.dataset.pinned !== 'true') item.dataset.pinned = 'true';
        else if (isOpen(item)) close(item);
        else open(item, { pin: true });
      },
      { signal },
    );

    button.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'ArrowDown') return;
        event.preventDefault();
        open(item, { pin: true });
        panel.querySelector('a[href]')?.focus();
      },
      { signal },
    );

    item.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && isOpen(item)) {
          event.stopPropagation();
          close(item, { returnFocus: true });
        }
      },
      { signal },
    );

    item.addEventListener(
      'focusout',
      (event) => {
        if (desktop.matches && event.relatedTarget && !item.contains(event.relatedTarget)) close(item);
      },
      { signal },
    );

    panel.addEventListener(
      'click',
      (event) => {
        const link = event.target.closest('a[href]');
        if (!link) return;
        const tabId = link.dataset.tabTarget;
        if (tabId) document.getElementById(tabId)?.click();
        close(item);
      },
      { signal },
    );
  });

  document.addEventListener(
    'click',
    (event) => {
      if (!event.target.closest('[data-nav-item]')) closeAll();
    },
    { signal },
  );

  desktop.addEventListener('change', closeAll, { signal });

  return () => {
    controller.abort();
    timers.forEach(clearTimeout);
  };
}
