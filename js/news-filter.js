/**
 * News & blog: filters the post list by category.
 * Buttons carry data-filter ("all" | category), posts carry data-category.
 * Returns a teardown function that removes the listener.
 */
export function initPostsFilter(root) {
  const buttons = [...root.querySelectorAll('[data-filter]')];
  const posts = [...root.querySelectorAll('[data-category]')];
  if (!buttons.length || !posts.length) return () => {};

  const controller = new AbortController();

  const apply = (filter) => {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
    posts.forEach((post) => {
      post.hidden = filter !== 'all' && post.dataset.category !== filter;
    });
  };

  root.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('[data-filter]');
      if (button) apply(button.dataset.filter);
    },
    { signal: controller.signal },
  );

  return () => controller.abort();
}
