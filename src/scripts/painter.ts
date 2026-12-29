/**
 * The worker that draws the live models, so that the page never waits for them. The first message
 * brings the canvas. The ones that follow are calls to the scene.
 */
import { callsTo, type Call } from './calls';
import type { LandscapeScene } from './landscape-scene';
import type { StackScene } from './stack-scene';

export interface Scenes {
  stack: StackScene;
  landscape: LandscapeScene;
}

export interface Commission {
  scene: keyof Scenes;
  canvas: OffscreenCanvas;
}

/** What a scene tells the page. */
export type News<Scene> = Scene extends { readonly page: infer Heard } ? Heard : never;

/** And what the page hears about any of them. */
export interface Progress {
  /** The canvas has its first frame, also after losing the graphics card for a while. */
  drawn(): void;
  lost(): void;
}

const open = {
  stack: async () => (await import('./stack-scene')).StackScene,
  landscape: async () => (await import('./landscape-scene')).LandscapeScene,
};

const page = callsTo<Progress>(self);

/**
 * Returns a function that asks for a frame. Frames keep coming while `draw`, which gets the
 * milliseconds since the last one, says that something is still moving.
 */
function ticker(draw: (ms: number) => boolean): () => void {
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

async function start({ scene: name, canvas }: Commission) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  });
  // A device that cannot draw it smoothly keeps the still drawing and does not download Three.js.
  if (!context) return close();

  // What both scenes share, with Three.js in it, does not wait for the scene to ask for it.
  const [Scene] = await Promise.all([open[name](), import('./ink')]);
  const scene = new Scene(context, callsTo<News<StackScene> & News<LandscapeScene>>(self));
  let first = true;
  const play = ticker((ms) => {
    const moving = scene.update(ms);
    if (first) page.drawn();
    first = false;
    return moving;
  });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    page.lost();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    first = true;
    play();
  });

  return ([method, ...args]: Call) => {
    (scene as unknown as Record<string, (...args: unknown[]) => void>)[method]!(...args);
    play();
  };
}

let ready: ReturnType<typeof start> | undefined;

addEventListener('message', async ({ data }: MessageEvent) => {
  if (ready) (await ready)?.(data);
  else ready = start(data);
});
