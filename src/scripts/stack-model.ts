/** Connects the live model with the page: where it is, what the visitor does, what it answers. */
import { gap, sheet, tile } from '../model/stack';
import type { Calls } from './calls';
import { clamp, mix, ramp } from './ease';
import { LiveDrawing, perform, still } from './live';
import type { Flight, Place, StackScene } from './stack-scene';

const page = document.documentElement;

/** The story starts by itself once in each visit. */
let told = false;

const home: Flight = { turn: 0, shift: 0, down: 0 };

/** The way of a slab from the model to its place in the stack. */
interface Trip {
  /** Scroll position where it leaves. */
  from: number;
  at(scroll: number): Flight;
}

/** Heights on the page of what the trips depend on. */
interface Heights {
  /** The end of the model, and its slabs. */
  end: number;
  homes: number[];
  docks: number[];
  view: number;
}

/** Side by side: the lowest slab leaves first, so that the model opens without crossing itself. */
function spread({ homes, docks, view }: Heights): Trip[] {
  return docks.map((dock, i) => {
    const landing = dock - (0.62 + 0.09 * i) * view;
    const soonest = 24 + 0.03 * (docks.length - 1 - i) * view;
    const from = Math.max(landing - 0.55 * view, soonest);
    const to = Math.max(landing, from + 0.2 * view);
    return {
      from,
      at(scroll) {
        const turn = ramp(from, to, scroll);
        // Along an arc: first down, beside the words, and then across, under them.
        const angle = (turn * Math.PI) / 2;
        return { turn, shift: 1 - Math.cos(angle), down: Math.sin(angle) * (dock - homes[i]!) };
      },
    };
  });
}

/**
 * One under another: the model goes down with the reader, `step` pixels between its slabs, and
 * leaves each one when its row gets to the middle of the screen.
 */
function descend({ end, homes, docks, view }: Heights, step: number): Trip[] {
  const line = 0.56 * view;
  const from = Math.max(Math.min(end - 0.75 * view, docks[0]! - line - 0.3 * view), 24);
  const stops = [from];
  for (const dock of docks) stops.push(Math.max(dock - line, stops.at(-1)! + 0.1 * view));
  // They get to their width before they reach the lists.
  const slim = mix(from, stops[1]!, 0.75);
  return docks.map((_, i) => {
    const start = homes[i]!;
    const heights = [start, ...docks.slice(0, i + 1).map((dock, row) => dock + step * (i - row))];
    return {
      from,
      at(scroll) {
        const next = clamp(stops.filter((stop) => stop <= scroll).length, 1, i + 1);
        const t = clamp((scroll - stops[next - 1]!) / (stops[next]! - stops[next - 1]!));
        return {
          turn: ramp(from, stops[i + 1]!, scroll),
          shift: ramp(from, slim, scroll),
          down: mix(heights[next - 1]!, heights[next]!, t) - start,
        };
      },
    };
  });
}

export default class StackModel extends LiveDrawing {
  private readonly scene!: Calls<StackScene>;
  private readonly canvas = this.host.querySelector('canvas')!;
  private readonly sheet = this.host.closest<HTMLElement>('.frame')!;
  private readonly drawing = this.host.querySelector<HTMLElement>('.drawing')!;
  private readonly button = this.host.querySelector('button')!;
  private readonly steps = [...this.host.querySelectorAll('li')];
  private readonly docks = [...this.sheet.querySelectorAll<HTMLElement>('[data-dock]')];

  private trips: Trip[] = [];
  /** Pixels between the slabs of the model. */
  private gap = 1;

  constructor(host: HTMLElement, life: AbortSignal) {
    super(host, life);
    const scene = perform('stack', this.canvas, life, {
      drawn: () => {
        if (this.button.hidden) this.listen();
        page.dataset.stack = 'live';
      },
      lost: () => delete page.dataset.stack,
      layer: (index) => this.steps.forEach((step, i) => step.classList.toggle('now', i === index)),
      end: () => (this.button.disabled = false),
      pressed: (index) => this.steps[index]?.querySelector('a')!.click(),
    });
    if (!scene) return;
    this.scene = scene;
    life.addEventListener('abort', () => {
      delete page.dataset.stack;
      delete page.dataset.stackFlies;
    });
    this.measure();
  }

  /** Reads from the page where the model and the parts of the stack are. */
  private measure(): void {
    const flies = !still.matches;
    const hostBox = this.host.getBoundingClientRect();
    const sheetBox = this.sheet.getBoundingClientRect();
    const model = this.drawing.firstElementChild!.getBoundingClientRect();
    const tiles = flies
      ? this.docks.map((dock) => dock.firstElementChild!.getBoundingClientRect())
      : [];
    const areas = [model, ...tiles];
    const left = Math.max(Math.min(...areas.map((area) => area.left)) - 12, sheetBox.left);
    const top = Math.max(Math.min(...areas.map((area) => area.top)) - 24, sheetBox.top);
    const right = Math.min(Math.max(...areas.map((area) => area.right)) + 12, sheetBox.right);
    const bottom = Math.min(Math.max(...areas.map((area) => area.bottom)) + 12, sheetBox.bottom);

    Object.assign(this.canvas.style, {
      left: `${left - hostBox.left}px`,
      top: `${top - hostBox.top}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
    });
    const scale = model.width / sheet.width;
    const homes = this.steps.map((_, i): Place => ({
      x: model.left - left - sheet.x * scale,
      y: model.top - top + (i * gap - sheet.y) * scale,
      scale,
    }));
    const docks = tiles.map((area): Place => {
      const size = area.width / tile.width;
      return {
        x: area.left - left - tile.x * size,
        y: area.top - top - tile.y * size,
        scale: size,
      };
    });
    this.scene.arrange(
      { width: right - left, height: bottom - top, density: devicePixelRatio },
      homes,
      flies ? docks : null,
    );
    page.toggleAttribute('data-stack-flies', flies);

    const start = top + window.scrollY;
    const heights: Heights = {
      end: model.bottom + window.scrollY,
      homes: homes.map(({ y }) => start + y),
      docks: docks.map(({ y }) => start + y),
      view: window.innerHeight,
    };
    const rows = tiles.length > 1 && tiles[1]!.top >= tiles[0]!.bottom;
    this.gap = gap * scale;
    this.trips = rows ? descend(heights, 1.15 * gap * docks[0]!.scale) : spread(heights);
    this.travel(true);
  }

  /** Whether every slab is still on the model. */
  private get whole(): boolean {
    return this.trips.every(({ from }) => window.scrollY <= from);
  }

  /** Sends each slab where the scroll says. */
  private travel(now = false): void {
    const { scrollY } = window;
    const flights = this.steps.map((_, i) => this.trips[i]?.at(scrollY) ?? home);
    flights.forEach(({ down }, i) =>
      this.steps[i]!.style.setProperty('--gone', `${clamp((2 * down) / this.gap)}`),
    );
    this.scene.fly(flights, now);
  }

  private listen(): void {
    const { scene, life } = this;
    const sizes = new ResizeObserver(() => this.measure());
    sizes.observe(this.sheet);
    sizes.observe(this.host);
    life.addEventListener('abort', () => sizes.disconnect());
    still.addEventListener('change', () => this.measure(), { signal: life });
    window.addEventListener('scroll', () => this.travel(), { passive: true, signal: life });

    this.button.hidden = false;
    this.button.addEventListener('click', () => {
      // The slabs come back to the model before the sale goes through them.
      if (!this.whole) window.scrollTo({ top: Math.min(...this.trips.map(({ from }) => from)) });
      this.tell();
    });

    this.listenToHand();
    const names = this.steps.map((step) => step.querySelector('a')!);
    const columns = this.docks.map((dock) => dock.closest('li')!);
    for (const list of [names, columns]) {
      list.forEach((element, i) => {
        element.addEventListener('pointerenter', () => scene.hover(i));
        element.addEventListener('pointerleave', () => scene.hover(-1));
      });
    }
    if (!still.matches && !told) this.tellOnce();
  }

  /** Drag to turn, point to lift a slab, press to go to its column. */
  private listenToHand(): void {
    const { scene, drawing } = this;
    let drag: { x: number; time: number; moved: number } | null = null;

    const onCanvas = (event: PointerEvent) => {
      const box = this.canvas.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top] as const;
    };

    drawing.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      drag = { x: event.clientX, time: event.timeStamp, moved: 0 };
      drawing.setPointerCapture(event.pointerId);
      scene.hold();
    });

    drawing.addEventListener('pointermove', (event) => {
      if (drag) {
        const step = event.clientX - drag.x;
        scene.turn(step / 130, event.timeStamp - drag.time);
        drag = { x: event.clientX, time: event.timeStamp, moved: drag.moved + Math.abs(step) };
      } else if (event.pointerType === 'mouse') {
        const box = drawing.getBoundingClientRect();
        const across = (2 * (event.clientX - box.left)) / box.width - 1;
        const down = (2 * (event.clientY - box.top)) / box.height - 1;
        if (!still.matches) scene.lean(across, down);
        scene.point(...onCanvas(event));
      }
    });

    const drop = (event: PointerEvent) => {
      if (!drag) return;
      const { moved, time } = drag;
      drag = null;
      // A hand that stops before letting go leaves the model where it is.
      scene.release(event.timeStamp - time > 80 || still.matches);
      if (event.type === 'pointerup' && moved < 5) scene.press(...onCanvas(event));
    };
    drawing.addEventListener('pointerup', drop);
    drawing.addEventListener('pointercancel', drop);
    drawing.addEventListener('pointerleave', () => {
      if (drag) return;
      scene.lean(0, 0);
      scene.hover(-1);
    });
  }

  private tell(): void {
    told = true;
    this.button.disabled = true;
    this.scene.tell(still.matches);
  }

  /** The story starts by itself once, when the model is whole and most of it is in view. */
  private tellOnce(): void {
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(() => {
        if (!this.whole) return wait();
        seen.disconnect();
        this.tell();
      }, 700);
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting) wait();
      },
      { threshold: 0.7 },
    );
    seen.observe(this.drawing);
    const stop = () => {
      clearTimeout(timer);
      seen.disconnect();
    };
    this.button.addEventListener('click', stop, { once: true });
    this.life.addEventListener('abort', stop);
  }
}
