/**
 * Goes from one page to another without loading it again. The bar, the theme and the footer stay,
 * and only the content changes. The other language changes the words where they are. Browsers
 * without the Navigation API follow the links as always.
 */

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const parser = new DOMParser();

/** Pages that are already here, by path. They last a while, in case there is a new version. */
const pages = new Map<string, Promise<string>>();
const minutes = 5;

function bring(path: string): Promise<string> {
  const here = pages.get(path);
  if (here) return here;
  const page = fetch(path, { priority: 'low' }).then((answer) => {
    if (!answer.ok || answer.redirected) throw new Error(`${path}: ${answer.status}`);
    return answer.text();
  });
  const forget = () => pages.delete(path);
  page.then(() => setTimeout(forget, minutes * 60_000), forget);
  pages.set(path, page);
  return page;
}

/** How far down the visitor was in each entry of the history. */
const places = new Map<string, number>();

/** What the scripts change on their own, and the page of the other language does not know. */
const kept = new Set(['class', 'style', 'hidden', 'media']);

/** Gives an element the words and the links that it has on another page, without replacing it. */
function blend(now: Element, next: Element): void {
  for (const { name, value } of next.attributes)
    if (!kept.has(name) && now.getAttribute(name) !== value) now.setAttribute(name, value);
  if (!next.hasAttribute('aria-current')) now.removeAttribute('aria-current');

  const [old, fresh] = [[...now.childNodes], [...next.childNodes]];
  const alike = ({ nodeName }: Node, i: number) => nodeName === fresh[i]?.nodeName;
  if (old.length !== fresh.length || !old.every(alike)) return now.replaceChildren(...fresh);
  old.forEach((node, i) => {
    const other = fresh[i]!;
    if (node instanceof Element) blend(node, other as Element);
    else if (node.nodeValue !== other.nodeValue) node.nodeValue = other.nodeValue;
  });
}

/** Changes the title, the metadata and the styles. What both pages have stays. */
function dress(next: Document): void {
  const [old, fresh] = [[...document.head.children], [...next.head.children]];
  document.head.append(...fresh.filter((node) => !old.some((one) => one.isEqualNode(node))));
  const spare = old.filter((node) => !fresh.some((one) => one.isEqualNode(node)));
  spare.forEach((node) => node.remove());
}

/** The script of the site, which has another name in each version. */
const version = (page: Document) => page.querySelector('script[src]')?.getAttribute('src');

/** Paths of the page on screen in each language. */
const languages = () =>
  [...document.querySelectorAll<HTMLLinkElement>('link[hreflang]')].map(
    ({ href }) => new URL(href).pathname,
  );

/** Keeps what the visitor is reading in its place while the text above it changes its length. */
function steady(main: Element, change: () => void): void {
  const top = (node: Element) => node.getBoundingClientRect().top;
  const mark = [...main.querySelectorAll('h1, h2, h3, p, li, dt')].find((node) => top(node) > 60);
  const before = mark && top(mark);
  change();
  if (!scrollY || before === undefined || !mark!.isConnected) return;
  scrollBy({ top: top(mark!) - before, behavior: 'instant' });
}

/** Puts a page in the place of the one on screen. `stays` when only the language is different. */
function put(next: Document, event: NavigateEvent, stays: boolean): void {
  const main = document.querySelector('main')!;
  const content = next.querySelector('main')!;
  const swap = () => {
    dress(next);
    root.lang = next.documentElement.lang;
    delete root.dataset.first;
    for (const part of ['.skip', 'body > header', 'body > footer'])
      blend(document.querySelector(part)!, next.querySelector(part)!);
    if (stays) blend(main, content);
    else main.replaceWith(content);
    document.querySelector('[data-news]')!.textContent = document.title;
    document.dispatchEvent(new Event('page'));
  };

  const back = event.navigationType === 'traverse';
  if (stays && !back) return steady(main, swap);
  swap();
  const { key, url } = event.destination;
  const top = back ? places.get(key) : new URL(url).hash ? undefined : 0;
  if (top === undefined) event.scroll();
  else scrollTo({ top, behavior: 'instant' });
}

async function show(event: NavigateEvent, path: string, stays: boolean): Promise<void> {
  const text = await bring(path).catch(() => null);
  if (event.signal.aborted) return;
  const next = parser.parseFromString(text ?? '', 'text/html');
  // The browser knows better how to say that something went wrong, or how to bring a new version.
  if (version(next) !== version(document)) return location.reload();
  const change = () => {
    if (!event.signal.aborted) put(next, event, stays);
  };

  if (still.matches || !document.startViewTransition) {
    change();
  } else {
    const fade = document.startViewTransition(change);
    fade.ready.catch(() => {});
    await fade.updateCallbackDone;
  }
  prepare();
}

const ours = ({ origin, pathname }: HTMLAnchorElement) =>
  origin === location.origin && pathname.endsWith('/') && pathname !== location.pathname;

/** Brings the pages of the bar, one by one, so that they open at once. */
async function prepare(): Promise<void> {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (connection?.saveData) return;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('body > header a'))
    if (ours(link)) await bring(link.pathname).catch(() => {});
}

document.addEventListener('click', ({ target }) => {
  const lang = (target as Element).closest<HTMLElement>('[data-lang]')?.dataset.lang;
  try {
    if (lang) localStorage.setItem('lang', lang);
  } catch {
    // Storage can be blocked. The link still works.
  }
});

if (import.meta.env.PROD && 'navigation' in window) {
  navigation.addEventListener('navigate', (event) => {
    const { hash, pathname } = new URL(event.destination.url);
    const other =
      !event.canIntercept ||
      event.hashChange ||
      event.formData ||
      event.downloadRequest !== null ||
      event.navigationType === 'reload' ||
      !pathname.endsWith('/');
    if (other) return;
    places.set(navigation.currentEntry!.key, scrollY);
    const stays = !hash && pathname !== location.pathname && languages().includes(pathname);
    event.intercept({
      scroll: 'manual',
      focusReset: stays ? 'manual' : 'after-transition',
      handler: () => show(event, pathname, stays),
    });
  });

  // A page starts to come when the visitor points at its link.
  const point = ({ target }: Event) => {
    const link = (target as Element).closest?.('a');
    if (link && ours(link)) bring(link.pathname).catch(() => {});
  };
  document.addEventListener('pointerover', point, { passive: true });
  document.addEventListener('focusin', point);

  const begin = () => (window.requestIdleCallback ?? setTimeout)(prepare);
  if (document.readyState === 'complete') begin();
  else addEventListener('load', begin);
}
