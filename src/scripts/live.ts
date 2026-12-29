/** What the live drawings share on the page: the visitor's settings and the worker that draws. */
import { callsTo, type Call, type Calls } from './calls';
import type { Drawing, Palette } from './ink';
import type { Commission, News, Progress, Scenes } from './painter';

export const still = matchMedia('(prefers-reduced-motion: reduce)');

/** A drawing of the page that comes to life, and ends with its `life`. */
export abstract class LiveDrawing {
  constructor(
    protected readonly host: HTMLElement,
    protected readonly life: AbortSignal,
  ) {}
}

/** The colours of the page. The worker cannot read them. */
export function colors(): Parameters<Palette['set']>[0] {
  const probe = document.body.appendChild(document.createElement('i'));
  const read = (name: string) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color;
  };
  const found = {
    paper: read('--paper'),
    ink: read('--ink'),
    soft: read('--ink-soft'),
    accent: read('--accent'),
  };
  probe.remove();
  return found;
}

/**
 * Leaves a canvas in the hands of a worker that draws the scene on it, in the colours of the theme
 * on screen, until its `life` ends. What comes back has the methods of the scene; what the scene
 * has to say arrives at `news`. Returns null where a worker cannot draw: the still drawing stays.
 */
export function perform<Name extends keyof Scenes>(
  name: Name,
  element: HTMLCanvasElement,
  life: AbortSignal,
  news: Calls<News<Scenes[Name]>> & Progress,
): Calls<Scenes[Name]> | null {
  if (!element.transferControlToOffscreen) return null;
  const worker = new Worker(new URL('./painter.ts', import.meta.url), { type: 'module' });
  life.addEventListener('abort', () => worker.terminate());
  const listeners = news as unknown as Record<string, (...args: unknown[]) => void>;
  worker.addEventListener('message', ({ data: [name, ...args] }: MessageEvent<Call>) => {
    if (life.aborted) return;
    // A frame needs a moment to get from the worker to the screen.
    if (name === 'drawn') requestAnimationFrame(() => requestAnimationFrame(news.drawn));
    else listeners[name]!(...args);
  });
  const canvas = element.transferControlToOffscreen();
  worker.postMessage({ scene: name, canvas } satisfies Commission, [canvas]);

  const { paint } = callsTo<Drawing>(worker);
  const dye = () => paint(colors());
  document.addEventListener('theme', dye, { signal: life });
  dye();
  return callsTo<Scenes[Name]>(worker);
}
