// Shared by the demo pages: the header's light and dark toggle. A script in each page's <head>
// applies a stored choice to the root's `color-scheme` before the first paint; with none, the page
// follows the system.

const KEY = 'mermaid-lightbox-demo-color-scheme';

/** Whether the page is dark, by the stored choice or else the system's. */
export function isDark() {
  const chosen = document.documentElement.style.colorScheme;
  return chosen ? chosen === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Name `button` after what a press will do, and switch on a press.
 *
 * @param {HTMLButtonElement} button
 */
export function addColorToggle(button) {
  const name = () => {
    const next = isDark() ? 'light' : 'dark';
    button.textContent = next === 'dark' ? 'Dark' : 'Light';
    button.setAttribute('aria-label', `Switch to ${next} mode`);
  };
  button.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
      // Mermaid draws with its theme once, so drawing again takes a reload.
      location.reload();
    } catch {
      // A reload would lose a choice that can't be stored, so switch all but the diagrams here.
      document.documentElement.style.colorScheme = next;
      name();
    }
  });
  name();
}
