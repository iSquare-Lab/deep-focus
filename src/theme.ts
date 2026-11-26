/**
 * Light and dark theme. The system setting is followed until the user picks a theme with the
 * toggle; that choice is remembered, and an inline script in index.html applies it before the
 * first paint.
 */
import { icons } from './icons';
import { KEY } from './prefs';
import { loadString, saveString } from './storage';

export type Theme = 'light' | 'dark';

const THEME_COLOR: Record<Theme, string> = { light: '#f4f2ee', dark: '#0d1220' };
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

export function effectiveTheme(): Theme {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'light' || forced === 'dark') return forced;
  return systemDark.matches ? 'dark' : 'light';
}

function render(button: HTMLButtonElement): void {
  const theme = effectiveTheme();
  button.innerHTML = theme === 'dark' ? icons.sun : icons.moon;
  button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  // One theme-color for the page's actual theme, so the browser bar matches a forced theme too.
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta, i) => {
    if (i > 0) {
      meta.remove();
      return;
    }
    meta.content = THEME_COLOR[theme];
    meta.removeAttribute('media');
  });
}

/** Applies the remembered theme, keeps the toggle in step, and returns the toggle action. */
export function setUpTheme(button: HTMLButtonElement): () => void {
  const stored = loadString(KEY.theme);
  if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
  render(button);
  systemDark.addEventListener('change', () => render(button));
  window.addEventListener('storage', (e) => {
    // key is null when another tab clears all storage.
    if (e.key !== KEY.theme && e.key !== null) return;
    const value = e.key === null ? null : e.newValue;
    if (value === 'light' || value === 'dark') document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
    render(button);
  });
  return () => {
    const next: Theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    saveString(KEY.theme, next);
    render(button);
  };
}
