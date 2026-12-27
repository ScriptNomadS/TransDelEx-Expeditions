/**
 * Language dropdown (UA / EN / DA).
 * Only the selection is stored for now; page copy is not translated yet.
 */

const STORAGE_KEY = 'transdelex:lang';
const DEFAULT_LANG = 'uk';

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function store(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage unavailable (private mode) — selection simply isn't remembered */
  }
}

export function initLangSwitch(root) {
  const button = root.querySelector('.lang');
  const list = root.querySelector('[role="listbox"]');
  const current = root.querySelector('[data-lang-current]');
  const options = [...list.querySelectorAll('[role="option"]')];
  if (!button || !list || !current || !options.length) return;

  let activeIndex = 0;

  const selectedIndex = () => Math.max(0, options.findIndex((o) => o.getAttribute('aria-selected') === 'true'));

  const setActive = (index) => {
    activeIndex = (index + options.length) % options.length;
    options.forEach((o, i) => o.classList.toggle('is-active', i === activeIndex));
    list.setAttribute('aria-activedescendant', options[activeIndex].id);
  };

  const apply = (lang, persist) => {
    const option = options.find((o) => o.dataset.lang === lang) ?? options[0];
    options.forEach((o) => o.setAttribute('aria-selected', String(o === option)));
    current.textContent = option.dataset.code;
    button.setAttribute('aria-label', `Мова сайту: ${option.textContent}`);
    if (persist) store(option.dataset.lang);
  };

  const open = () => {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    setActive(selectedIndex());
    list.focus({ preventScroll: true });
  };

  const close = ({ returnFocus = false } = {}) => {
    if (list.hidden) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    options.forEach((o) => o.classList.remove('is-active'));
    if (returnFocus) button.focus();
  };

  const choose = (index) => {
    apply(options[index].dataset.lang, true);
    close({ returnFocus: true });
  };

  button.addEventListener('click', () => (list.hidden ? open() : close()));

  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open();
    }
  });

  list.addEventListener('click', (event) => {
    const index = options.indexOf(event.target.closest('[role="option"]'));
    if (index >= 0) choose(index);
  });

  list.addEventListener('pointermove', (event) => {
    const index = options.indexOf(event.target.closest('[role="option"]'));
    if (index >= 0 && index !== activeIndex) setActive(index);
  });

  list.addEventListener('keydown', (event) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); setActive(activeIndex + 1); break;
      case 'ArrowUp': event.preventDefault(); setActive(activeIndex - 1); break;
      case 'Home': event.preventDefault(); setActive(0); break;
      case 'End': event.preventDefault(); setActive(options.length - 1); break;
      case 'Enter':
      case ' ': event.preventDefault(); choose(activeIndex); break;
      case 'Escape': event.preventDefault(); close({ returnFocus: true }); break;
      case 'Tab': close(); break;
      default:
    }
  });

  document.addEventListener('click', (event) => {
    if (!root.contains(event.target)) close();
  });

  apply(readStored() ?? DEFAULT_LANG, false);
}
