/** Connects the live model with the page: where it is, what the visitor does, what it answers. */
import { gap, sheet, tile } from '../model/stack';
import type { Calls } from './calls';
import { clamp } from './ease';
import { LiveDrawing, perform, still } from './live';
import type { Place, StackScene } from './stack-scene';

const roomy = matchMedia('(min-width: 66rem)');
const page = document.documentElement;

/** The story starts by itself once in each visit. */
let told = false;

export default class StackModel extends LiveDrawing {
  private readonly scene!: Calls<StackScene>;
  private readonly canvas = this.host.querySelector('canvas')!;
  private readonly sheet = this.host.closest<HTMLElement>('.frame')!;
  private readonly drawing = this.host.querySelector<HTMLElement>('.drawing')!;
  private readonly button = this.host.querySelector('button')!;
  private readonly steps = [...this.host.querySelectorAll('li')];
  private readonly docks = [...this.sheet.querySelectorAll<HTMLElement>('[data-dock]')];

  /** Scroll positions where each slab leaves the model and lands on its column. */
  private trips: { from: number; to: number }[] = [];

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

  /** Reads from the page where the model and the columns are. */
  private measure(): void {
    const flies = roomy.matches && !still.matches;
    const hostBox = this.host.getBoundingClientRect();
    const sheetBox = this.sheet.getBoundingClientRect();
    const model = this.drawing.firstElementChild!.getBoundingClientRect();
    const columns = flies
      ? this.docks.map((dock) => dock.firstElementChild!.getBoundingClientRect())
      : [];
    const areas = [model, ...columns];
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
    const docks = columns.map((column): Place => {
      const size = column.width / tile.width;
      return {
        x: column.left - left - tile.x * size,
        y: column.top - top - tile.y * size,
        scale: size,
      };
    });
    this.scene.arrange(
      { width: right - left, height: bottom - top, density: devicePixelRatio },
      homes,
      flies ? docks : null,
    );
    page.toggleAttribute('data-stack-flies', flies);

    // The lowest slab leaves first, so that the model opens without crossing itself.
    const view = window.innerHeight;
    this.trips = columns.map((column, i) => {
      const landing = column.top + column.height / 2 + window.scrollY - 0.62 * view;
      const to = landing - 0.09 * view * i;
      return { from: Math.max(to - 0.55 * view, 24), to };
    });
    this.travel(true);
  }

  /** Sends each slab where the scroll says. */
  private travel(now = false): void {
    const flights = this.steps.map((_, i) => {
      const trip = this.trips[i];
      if (!trip) return 0;
      return clamp((window.scrollY - trip.from) / (trip.to - trip.from));
    });
    this.steps.forEach((step, i) => step.style.setProperty('--gone', `${2 * flights[i]!}`));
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
    this.button.addEventListener('click', () => this.tell());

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

  /** The story starts by itself once, when most of the model is in view. */
  private tellOnce(): void {
    let timer = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry?.isIntersecting) return;
        timer = window.setTimeout(() => {
          seen.disconnect();
          this.tell();
        }, 700);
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
