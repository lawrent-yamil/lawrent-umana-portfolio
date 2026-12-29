/** What the live drawings share: when to start, when to draw a frame and how to ease a number. */
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const dark = matchMedia('(prefers-color-scheme: dark)');

/** Runs `start` once, when the element is close to the view and the browser has nothing else to do. */
export function whenNear(element: Element, start: () => void): void {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
      else setTimeout(start, 200);
    },
    { rootMargin: '50% 0px' },
  );
  near.observe(element);
}

/**
 * What a live drawing paints on, or null when the device cannot do it smoothly. Asked before
 * Three.js is downloaded, because without it there is nothing to download.
 */
export const paintOn = (canvas: HTMLCanvasElement) =>
  canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  });

/**
 * Returns a function that asks for a frame. Frames keep coming while `draw`, which gets the
 * milliseconds since the last one, says that something is still moving.
 */
export function ticker(draw: (ms: number) => boolean): () => void {
  let frame = 0;
  let last = 0;
  const step = (time: number) => {
    const moving = draw(Math.min(Math.max(time - last, 0), 48));
    last = time;
    frame = moving ? requestAnimationFrame(step) : 0;
  };
  return () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };
}

export const clamp = (n: number, min = 0, max = 1) => Math.min(Math.max(n, min), max);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** From 0 to 1 while `n` goes from one number to the other, slower at both ends. */
export const ramp = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
