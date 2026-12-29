/** Connects the live landscape with the page: the hand, the list of products and the axes. */
import { dateOf, products, sold, units, weeks } from '../model/demand';
import type { Calls } from './calls';
import { clamp, ramp } from './ease';
import type { LandscapeScene } from './landscape-scene';
import { LiveDrawing, perform, still } from './live';

interface Texts {
  hint: string;
  error: string;
  worse: string;
  week: string;
  units: string;
  expected: string;
}

/** Distance between round numbers that puts from three to six of them under `peak`. */
function stepFor(peak: number): number {
  const size = 10 ** Math.floor(Math.log10(peak / 4));
  const rest = peak / 4 / size;
  return size * (rest < 1.5 ? 1 : rest < 3.5 ? 2 : rest < 7.5 ? 5 : 10);
}

export default class SalesLandscape extends LiveDrawing {
  private readonly scene!: Calls<LandscapeScene>;
  private texts!: Texts;
  private readonly stage = this.host.querySelector<HTMLElement>('.stage')!;
  private readonly drawing = this.host.querySelector('svg')!;
  private readonly canvas = this.host.querySelector('canvas')!;
  private readonly controls = this.host.querySelector<HTMLElement>('.controls')!;
  private readonly list = this.host.querySelector('select')!;
  private readonly note = this.host.querySelector<HTMLElement>('.note')!;
  private readonly back = this.host.querySelector<HTMLButtonElement>('.stage button')!;
  private readonly names = this.host.querySelector<HTMLElement>('.names')!;
  private readonly axes = this.host.querySelector<HTMLElement>('.axes')!;
  private readonly ticks = [...this.host.querySelectorAll<HTMLElement>('.tick')];
  private readonly cursor = this.host.querySelector<HTMLElement>('.cursor')!;
  private readonly reading = this.host.querySelector<HTMLElement>('.reading')!;
  private readonly tag = this.host.querySelector<HTMLElement>('.tag')!;

  /** Slow to make, so it waits until someone reads a week. */
  private day: Intl.DateTimeFormat | null = null;

  private chosen = -1;
  private top = 1;
  /** Where the pointer was seen last on the stage. */
  private pointer = { x: 0, y: 0 };

  constructor(host: HTMLElement, life: AbortSignal) {
    super(host, life);
    const scene = perform('landscape', this.canvas, life, {
      drawn: () => {
        if (this.controls.hidden) this.listen();
        host.dataset.live = '';
      },
      lost: () => {
        this.choose(-1);
        delete host.dataset.live;
      },
      moved: (open, names, crowded) => this.follow(open, names, crowded),
      over: (index) => this.name(products[index]?.name),
      pressed: (index) => this.choose(index),
    });
    if (!scene) return; // The drawing and the table stay.
    this.scene = scene;
    this.measure();
  }

  private measure(): void {
    const canvas = this.canvas.getBoundingClientRect();
    const drawing = this.drawing.getBoundingClientRect();
    const axes = this.axes.getBoundingClientRect();
    const sheet = this.drawing.viewBox.baseVal;
    const scale = drawing.width / sheet.width;
    this.scene.arrange(
      { width: canvas.width, height: canvas.height, density: devicePixelRatio },
      {
        x: drawing.left - canvas.left - sheet.x * scale,
        y: drawing.top - canvas.top - sheet.y * scale,
        scale,
      },
      {
        x: axes.left - canvas.left,
        y: axes.bottom - canvas.top,
        width: axes.width,
        height: axes.height,
      },
    );
  }

  /** Keeps the names beside the landscape and shows the axes once the chart is there. */
  private follow(open: number, names: [number, number][], crowded: boolean): void {
    // Names that would touch each other are better hidden.
    this.names.classList.toggle('crowded', crowded);
    [...this.names.children].forEach((name, i) => {
      const [x, y] = names[i]!;
      (name as HTMLElement).style.translate = `${x}px ${y}px`;
    });
    this.names.style.opacity = `${1 - ramp(0, 0.35, open)}`;
    this.axes.style.opacity = `${ramp(0.7, 1, open)}`;
  }

  /** Opens a product as a chart, or goes back to all of them with -1. */
  private choose(index: number): void {
    if (index === this.chosen) return;
    this.chosen = index;
    this.list.value = String(index);
    this.host.toggleAttribute('data-open', index >= 0);
    this.back.hidden = index < 0;
    this.leave();
    this.write();
    this.scene.choose(index, this.top, still.matches);
  }

  /** Writes what goes with the chosen product, in the language of the page. */
  private write(): void {
    this.texts = JSON.parse(this.host.dataset.texts!);
    this.day = null;
    const product = products[this.chosen];
    if (product) {
      const peak = Math.max(...product.sold, ...product.next);
      const step = stepFor(peak);
      this.top = peak * 1.04;
      this.ticks.forEach((tick, i) => {
        tick.hidden = i * step > this.top;
        tick.textContent = String(i * step);
        tick.style.top = `${100 * (1 - (i * step) / this.top)}%`;
      });
      const { error, worse } = this.texts;
      const result = error
        .replace('{model}', product.model.toFixed(1))
        .replace('{average}', product.average.toFixed(1));
      this.note.textContent = product.average < product.model ? `${result} ${worse}` : result;
    } else {
      this.note.textContent = this.texts.hint;
    }
  }

  private listen(): void {
    const { life } = this;
    this.controls.hidden = false;
    this.list.value = '-1';
    this.write();
    document.addEventListener('page', () => this.write(), { signal: life });
    const sizes = new ResizeObserver(() => this.measure());
    sizes.observe(this.stage);
    life.addEventListener('abort', () => sizes.disconnect());
    this.list.addEventListener('change', () => this.choose(Number(this.list.value)));
    this.back.addEventListener('click', (event) => {
      this.choose(-1);
      // The button hides. With a keyboard, the list is the place to go on from.
      if (!event.detail) this.list.focus({ preventScroll: true });
    });
    this.listenToHand();
    if (!still.matches) this.greetOnce();
  }

  /** Drag to turn, point to read, press to open. */
  private listenToHand(): void {
    const { scene, stage } = this;
    let drag: { x: number; y: number; time: number; moved: number } | null = null;

    const onCanvas = (event: PointerEvent) => {
      const box = this.canvas.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top] as const;
    };

    stage.addEventListener('pointerdown', (event) => {
      if (event.button || event.target === this.back) return;
      if (this.chosen >= 0) return this.read(event);
      drag = { x: event.clientX, y: event.clientY, time: event.timeStamp, moved: 0 };
      stage.setPointerCapture(event.pointerId);
      scene.hold();
    });

    stage.addEventListener('pointermove', (event) => {
      if (drag) {
        const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
        const up = event.pointerType === 'mouse' ? dy / 260 : 0;
        scene.turn(dx / 260, up, event.timeStamp - drag.time);
        const moved = drag.moved + Math.hypot(dx, dy);
        drag = { x: event.clientX, y: event.clientY, time: event.timeStamp, moved };
        if (moved >= 5) this.leave();
      } else if (this.chosen >= 0) {
        this.read(event);
      } else if (event.pointerType === 'mouse') {
        this.pointer = { x: event.clientX, y: event.clientY };
        this.followPointer();
        scene.point(...onCanvas(event));
      }
    });

    const drop = (event: PointerEvent) => {
      if (!drag) return;
      const { moved, time } = drag;
      drag = null;
      // A hand that stops before letting go leaves the landscape where it is.
      scene.release(event.timeStamp - time > 80 || still.matches);
      if (event.type === 'pointerup' && moved < 5) scene.press(...onCanvas(event));
    };
    stage.addEventListener('pointerup', drop);
    stage.addEventListener('pointercancel', drop);
    stage.addEventListener('pointerleave', (event) => {
      if (!drag && event.pointerType === 'mouse') this.leave();
    });
  }

  /** Shows the units of the week under the pointer. */
  private read(event: PointerEvent): void {
    const box = this.axes.getBoundingClientRect();
    const part = clamp((event.clientX - box.left) / box.width);
    const week = Math.round(part * (weeks - 1));
    const amount = units(products[this.chosen]!, week);
    this.cursor.hidden = false;
    this.cursor.classList.toggle('next', week >= sold);
    this.cursor.style.left = `${(100 * week) / (weeks - 1)}%`;
    this.cursor.style.setProperty('--at', `${100 * (1 - amount / this.top)}%`);
    const region = document.documentElement.lang === 'es' ? 'es-CR' : 'en-US';
    this.day ??= new Intl.DateTimeFormat(region, {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const date = this.texts.week.replace('{date}', this.day.format(dateOf(week)));
    const count = week < sold ? this.texts.units : this.texts.expected;
    this.reading.textContent = `${date}\n${count.replace('{units}', String(amount))}`;
  }

  /** Writes the name of a product over the pointer, or nothing. */
  private name(text: string | undefined): void {
    this.tag.hidden = !text;
    this.tag.textContent = text ?? '';
    this.followPointer();
  }

  private followPointer(): void {
    if (this.tag.hidden) return;
    const box = this.stage.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = this.tag;
    const x = clamp(this.pointer.x - box.left - width / 2, 0, box.width - width);
    const y = Math.max(this.pointer.y - box.top - height - 14, -20);
    this.tag.style.translate = `${x}px ${y}px`;
  }

  private leave(): void {
    this.tag.hidden = this.cursor.hidden = true;
    this.reading.textContent = '';
    this.scene.leave();
  }

  /** The first time it is in view it turns a little, so that people see that it can turn. */
  private greetOnce(): void {
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        this.scene.greet();
      },
      { threshold: 0.8 },
    );
    seen.observe(this.drawing);
  }
}
