/** What the live drawings share on the page: the visitor's settings and the worker that draws. */
import { callsTo, type Call, type Calls } from './calls';
import type { Palette } from './ink';
import type { Commission, News, Progress, Scenes } from './painter';

export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const dark = matchMedia('(prefers-color-scheme: dark)');

/** The colours of the page. The worker cannot read them. */
export function colors(): Parameters<Palette['set']>[0] {
  const page = getComputedStyle(document.documentElement);
  const read = (name: string) => page.getPropertyValue(name).trim();
  return {
    paper: read('--paper'),
    ink: read('--ink'),
    soft: read('--ink-soft'),
    accent: read('--accent'),
  };
}

/**
 * Leaves a canvas in the hands of a worker that draws the scene on it. What comes back has the
 * methods of the scene; what the scene has to say arrives at `news`. Returns null where a worker
 * cannot draw: the still drawing stays.
 */
export function perform<Name extends keyof Scenes>(
  scene: Name,
  element: HTMLCanvasElement,
  news: Calls<News<Scenes[Name]>> & Progress,
): Calls<Scenes[Name]> | null {
  if (!element.transferControlToOffscreen) return null;
  const worker = new Worker(new URL('./painter.ts', import.meta.url), { type: 'module' });
  const listeners = news as unknown as Record<string, (...args: unknown[]) => void>;
  worker.addEventListener('message', ({ data: [name, ...args] }: MessageEvent<Call>) => {
    // A frame needs a moment to get from the worker to the screen.
    if (name === 'drawn') requestAnimationFrame(() => requestAnimationFrame(news.drawn));
    else listeners[name]!(...args);
  });
  const canvas = element.transferControlToOffscreen();
  worker.postMessage({ scene, canvas } satisfies Commission, [canvas]);
  return callsTo<Scenes[Name]>(worker);
}
