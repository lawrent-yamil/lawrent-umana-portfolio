/**
 * Turns the still drawings into live models. Each script comes after everything else: when the page
 * has loaded, its drawing is close to the view and the browser has nothing to do. When the drawing
 * leaves the page, its model stops.
 */
type Bring = () => Promise<{ default: new (host: HTMLElement, life: AbortSignal) => unknown }>;

const heard = (target: EventTarget, name: string) =>
  new Promise((resolve) => target.addEventListener(name, resolve, { once: true }));

const near = (element: Element) =>
  new Promise<void>((resolve) => {
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        resolve();
      },
      { rootMargin: '50% 0px' },
    );
    watch.observe(element);
  });

const idle = () =>
  new Promise<unknown>((resolve) => {
    if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 1500 });
    else setTimeout(resolve, 200);
  });

const live = (bring: Bring) =>
  class extends HTMLElement {
    private readonly life = new AbortController();

    async connectedCallback() {
      const { connection } = navigator as { connection?: { saveData?: boolean } };
      if (connection?.saveData) return;
      // The browser may prepare the page before the visitor opens it.
      const { prerendering } = document as { prerendering?: boolean };
      if (prerendering) await heard(document, 'prerenderingchange');
      if (document.readyState !== 'complete') await heard(window, 'load');
      await near(this);
      await idle();
      const { default: Model } = await bring();
      if (this.isConnected) new Model(this, this.life.signal);
    }

    disconnectedCallback() {
      this.life.abort();
    }
  };

customElements.define('stack-model', live(() => import('./stack-model')));
customElements.define('sales-landscape', live(() => import('./sales-landscape')));
