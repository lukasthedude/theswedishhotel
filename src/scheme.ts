// Light and dark mode follow the device appearance. The page colours and the
// theme-color tags switch by themselves (CSS and media-aware meta tags), but
// several browsers ignore `media` on icon links or only read icons once. So the
// page keeps just the icon links for the current appearance in <head>, and
// swaps them (re-inserting, which makes browsers re-read the tab icon) when the
// device setting changes.

export const LIGHT_QUERY = '(prefers-color-scheme: light)';
const ICON_SELECTOR = 'link[rel="icon"], link[rel="apple-touch-icon"]';

export function syncIcons(doc: Document, light: boolean, icons: HTMLLinkElement[]): void {
  const want = light ? 'light' : 'dark';
  for (const link of icons) {
    link.remove();
    const media = link.getAttribute('media');
    if (media && !media.includes(want)) continue;
    if (link.type === 'image/svg+xml') {
      // The SVG icon adapts itself; a new URL per appearance makes browsers
      // re-render it instead of reusing the cached tab icon.
      link.dataset.href ??= link.getAttribute('href')!;
      const base = link.dataset.href;
      link.setAttribute('href', `${base}${base.includes('?') ? '&' : '?'}scheme=${want}`);
    }
    doc.head.appendChild(link);
  }
}

export function followColorScheme(win: Window = window): void {
  const doc = win.document;
  const icons = [...doc.querySelectorAll<HTMLLinkElement>(ICON_SELECTOR)];
  const query = win.matchMedia(LIGHT_QUERY);
  const sync = () => syncIcons(doc, query.matches, icons);
  sync();
  query.addEventListener('change', sync);
}
