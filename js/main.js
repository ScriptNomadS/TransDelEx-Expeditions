/**
 * TransDelEx - Logistics — entry point.
 * Each feature lives in its own init function so new modules can be added without touching existing ones.
 */

import { initMarquee } from './marquee.js';
import { initRouteDemo } from './route-demo.js';
import { initModals } from './modal.js';
import { initRequestForm } from './request-form.js';
import { initLangSwitch } from './lang.js';
import { initPostsFilter } from './news-filter.js';
import { initNavMenus } from './nav-menu.js';

const DESKTOP_QUERY = '(min-width: 68.75em)'; // keep in sync with the CSS breakpoint (1100px)

/**
 * Mobile menu: toggles the nav + contacts panels under the header.
 * On desktop both panels are always visible, so the controller stays idle.
 */
function initMenu() {
  const header = document.getElementById('site-header');
  const toggle = document.getElementById('menu-toggle');
  const top = document.getElementById('site-header-top');
  if (!header || !toggle || !top) return;

  const desktop = window.matchMedia(DESKTOP_QUERY);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const OPEN_CLASS = 'is-menu-open';
  const COLLAPSED_CLASS = 'is-top-collapsed';
  const ANIMATING_CLASS = 'is-top-animating';

  const isOpen = () => header.classList.contains(OPEN_CLASS);
  const isCollapsed = () => header.classList.contains(COLLAPSED_CLASS);

  /* Mobile: the burger opens the nav panel */
  const setOpen = (open) => {
    header.classList.toggle(OPEN_CLASS, open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
  };

  /* Desktop: the burger collapses / expands the top row (logo, language, login) */
  const setCollapsed = (collapsed) => {
    header.classList.toggle(COLLAPSED_CLASS, collapsed);
    top.inert = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', collapsed ? 'Розгорнути верхню панель' : 'Згорнути верхню панель');
  };

  /* Keeps overflow clipped only for the duration of the movement */
  const markAnimating = () => {
    if (reducedMotion.matches) return;
    header.classList.add(ANIMATING_CLASS);
  };

  top.addEventListener('transitionend', (event) => {
    if (event.target === top && event.propertyName === 'grid-template-rows') {
      header.classList.remove(ANIMATING_CLASS);
    }
  });

  /* Brings aria attributes and state in line with the current layout */
  const syncMode = () => {
    header.classList.remove(ANIMATING_CLASS);
    if (desktop.matches) {
      setOpen(false);
      toggle.setAttribute('aria-controls', 'site-header-top');
      setCollapsed(isCollapsed());
    } else {
      header.classList.remove(COLLAPSED_CLASS);
      top.inert = false;
      toggle.setAttribute('aria-controls', 'site-nav');
      setOpen(false);
    }
  };

  toggle.addEventListener('click', () => {
    if (desktop.matches) {
      markAnimating();
      setCollapsed(!isCollapsed());
    } else {
      setOpen(!isOpen());
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (isOpen() && !header.contains(event.target)) setOpen(false);
  });

  header.addEventListener('click', (event) => {
    if (isOpen() && event.target.closest('.nav a[href]')) setOpen(false);
  });

  desktop.addEventListener('change', syncMode);
  syncMode();
}

/**
 * Header: switches to the compact state once the page leaves the top.
 * Uses IntersectionObserver instead of a scroll handler, so nothing runs on every scroll frame.
 */
function initHeaderState() {
  const header = document.getElementById('site-header');
  const sentinel = document.getElementById('scroll-sentinel');
  if (!header || !sentinel || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(([entry]) => {
    header.classList.toggle('is-scrolled', !entry.isIntersecting);
  });
  observer.observe(sentinel);
}

/**
 * Tabs (ARIA tabs pattern): click, arrow keys, Home/End.
 * Works for any [data-tabs] root, so more tab groups can be added without new code.
 */
function initTabs() {
  document.querySelectorAll('[data-tabs]').forEach((root) => {
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
    if (!tabs.length) return;

    const select = (index, { focus = false } = {}) => {
      tabs.forEach((tab, i) => {
        const active = i === index;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[i]?.classList.toggle('is-active', active);
      });
      if (focus) tabs[index].focus();
      // keep the chosen tab in view inside the horizontally scrolling mobile list
      tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    // deep link from other pages: index.html?tab=tab-analytics#modules
    const wanted = tabs.findIndex((tab) => tab.id === new URLSearchParams(location.search).get('tab'));
    if (wanted > 0) select(wanted);

    root.addEventListener('click', (event) => {
      const index = tabs.indexOf(event.target.closest('[role="tab"]'));
      if (index !== -1) select(index);
    });

    root.addEventListener('keydown', (event) => {
      const current = tabs.indexOf(document.activeElement);
      if (current === -1) return;
      const last = tabs.length - 1;
      const next = {
        ArrowDown: current === last ? 0 : current + 1,
        ArrowRight: current === last ? 0 : current + 1,
        ArrowUp: current === 0 ? last : current - 1,
        ArrowLeft: current === 0 ? last : current - 1,
        Home: 0,
        End: last,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, { focus: true });
    });
  });
}

function init() {
  initMenu();
  initHeaderState();
  document.querySelectorAll('[data-lang-switch]').forEach(initLangSwitch);
  initNavMenus({ header: document.getElementById('site-header'), desktopQuery: DESKTOP_QUERY });
  initTabs();
  document.querySelectorAll('[data-marquee]').forEach(initMarquee);
  initModals();
  document.querySelectorAll('[data-posts]').forEach(initPostsFilter);
  document.querySelectorAll('[data-route-demo]').forEach(initRouteDemo);
  document.querySelectorAll('#request-form').forEach(initRequestForm);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
