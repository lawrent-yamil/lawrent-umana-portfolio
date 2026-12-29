/** Connects the live landscape with the page: the hand, the list of products and the axes. */
import { projection } from '../model/axonometry';
import {
  categorySpots,
  dateOf,
  products,
  sheet,
  sold,
  units,
  view,
  weeks,
  yearSpots,
} from '../model/landscape';
import type { LandscapeScene } from './landscape-scene';
import { clamp, dark, paintOn, ramp, still, ticker, whenNear } from './live';

interface Texts {
  hint: string;
  error: string;
  worse: string;
  week: string;
  units: string;
  expected: string;
}

const spots = [...categorySpots, ...yearSpots];
const home = spots.map(projection(view.azimuth, view.elevation));

/** The least distance, from top to bottom, between the names of two categories. */
const spaceBetween = (at: [number, number][]) =>
  Math.min(...categorySpots.slice(1).map((_, i) => at[i + 1]![1] - at[i]![1]));

/** Distance between round numbers that puts from three to six of them under `peak`. */
function stepFor(peak: number): number {
  const size = 10 ** Math.floor(Math.log10(peak / 4));
  const rest = peak / 4 / size;
  return size * (rest < 1.5 ? 1 : rest < 3.5 ? 2 : rest < 7.5 ? 5 : 10);
}

class SalesLandscape extends HTMLElement {
  private scene!: LandscapeScene;
  private readonly texts: Texts = JSON.parse(this.dataset.texts!);
  private readonly stage = this.querySelector<HTMLElement>('.stage')!;
  private readonly drawing = this.querySelector('svg')!;
  private readonly canvas = this.querySelector('canvas')!;
  private readonly controls = this.querySelector<HTMLElement>('.controls')!;
  private readonly list = this.querySelector('select')!;
  private readonly note = this.querySelector<HTMLElement>('.note')!;
  private readonly back = this.querySelector<HTMLButtonElement>('.stage button')!;
  private readonly names = this.querySelector<HTMLElement>('.names')!;
  private readonly axes = this.querySelector<HTMLElement>('.axes')!;
  private readonly ticks = [...this.querySelectorAll<HTMLElement>('.tick')];
  private readonly cursor = this.querySelector<HTMLElement>('.cursor')!;
  private readonly reading = this.querySelector<HTMLElement>('.reading')!;
  private readonly tag = this.querySelector<HTMLElement>('.tag')!;

  private readonly day = new Intl.DateTimeFormat(
    document.documentElement.lang === 'es' ? 'es-CR' : 'en-US',
    { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' },
  );

  private chosen = -1;
  private top = 1;
  private scale = 1;
  /** Origin of the drawing on the canvas. */
  private origin = { x: 0, y: 0 };

  private readonly play = ticker((ms) => {
    const moving = this.scene.update(ms);
    this.follow();
    return moving;
  });

  connectedCallback(): void {
    whenNear(this, () => this.start());
  }

  private async start(): Promise<void> {
    const context = paintOn(this.canvas);
    if (!context) return; // The drawing and the table stay.
    const { LandscapeScene } = await import('./landscape-scene');
    this.scene = new LandscapeScene(context);
    this.controls.hidden = false;
    this.list.value = '-1';
    this.listen();
    this.measure();
    this.scene.update(0);
    this.follow();
    this.dataset.live = '';
    if (!still.matches) this.greetOnce();
  }

  private measure(): void {
    const canvas = this.canvas.getBoundingClientRect();
    const drawing = this.drawing.getBoundingClientRect();
    const axes = this.axes.getBoundingClientRect();
    this.scale = drawing.width / sheet.width;
    this.origin = {
      x: drawing.left - canvas.left - sheet.x * this.scale,
      y: drawing.top - canvas.top - sheet.y * this.scale,
    };
    this.scene.resize(canvas.width, canvas.height);
    this.scene.arrange(
      { ...this.origin, scale: this.scale },
      {
        x: axes.left - canvas.left,
        y: axes.bottom - canvas.top,
        width: axes.width,
        height: axes.height,
      },
    );
    this.play();
  }

  /** Keeps the names beside the landscape and shows the axes once the chart is there. */
  private follow(): void {
    const { scene, scale, origin } = this;
    const open = scene.openness;
    const at = spots.map((spot) => scene.locate(spot));
    // Names that would touch each other are better hidden. At rest they always have room.
    const enough = Math.min(15, 0.9 * spaceBetween(home) * scale);
    this.names.classList.toggle('crowded', spaceBetween(at) < enough);
    [...this.names.children].forEach((name, i) => {
      const [x, y] = at[i]!;
      const [left, top] = home[i]!;
      (name as HTMLElement).style.translate =
        `${x - origin.x - left * scale}px ${y - origin.y - top * scale}px`;
    });
    this.names.style.opacity = `${1 - ramp(0, 0.35, open)}`;
    this.axes.style.opacity = `${ramp(0.7, 1, open)}`;
  }

  /** Opens a product as a chart, or goes back to all of them with -1. */
  private choose(index: number): void {
    if (index === this.chosen) return;
    this.chosen = index;
    this.list.value = String(index);
    this.toggleAttribute('data-open', index >= 0);
    this.back.hidden = index < 0;
    this.leave();

    const product = products[index];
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

    this.scene.choose(index, this.top, still.matches);
    this.play();
  }

  private listen(): void {
    new ResizeObserver(() => this.measure()).observe(this.stage);
    dark.addEventListener('change', () => {
      this.scene.refreshColors();
      this.play();
    });
    this.list.addEventListener('change', () => this.choose(Number(this.list.value)));
    this.back.addEventListener('click', (event) => {
      this.choose(-1);
      // The button hides. With a keyboard, the list is the place to go on from.
      if (!event.detail) this.list.focus({ preventScroll: true });
    });
    this.listenToHand();

    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.choose(-1);
      delete this.dataset.live;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.dataset.live = '';
      this.play();
    });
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
      this.play();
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
        const index = event.target === this.back ? -1 : scene.pick(...onCanvas(event));
        scene.hover(index);
        this.name(products[index]?.name, event);
      }
      this.play();
    });

    const drop = (event: PointerEvent) => {
      if (!drag) return;
      const { moved, time } = drag;
      drag = null;
      // A hand that stops before letting go leaves the landscape where it is.
      scene.release(event.timeStamp - time > 80 || still.matches);
      if (event.type === 'pointerup' && moved < 5) this.choose(scene.pick(...onCanvas(event)));
      this.play();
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
    const date = this.texts.week.replace('{date}', this.day.format(dateOf(week)));
    const count = week < sold ? this.texts.units : this.texts.expected;
    this.reading.textContent = `${date}\n${count.replace('{units}', String(amount))}`;
  }

  /** Writes the name of a product over the pointer, or nothing. */
  private name(text: string | undefined, event: PointerEvent): void {
    this.tag.hidden = !text;
    if (!text) return;
    this.tag.textContent = text;
    const box = this.stage.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = this.tag;
    const x = clamp(event.clientX - box.left - width / 2, 0, box.width - width);
    const y = Math.max(event.clientY - box.top - height - 14, -20);
    this.tag.style.translate = `${x}px ${y}px`;
  }

  private leave(): void {
    this.tag.hidden = this.cursor.hidden = true;
    this.reading.textContent = '';
    this.scene.hover(-1);
    this.play();
  }

  /** The first time it is in view it turns a little, so that people see that it can turn. */
  private greetOnce(): void {
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        this.scene.greet();
        this.play();
      },
      { threshold: 0.8 },
    );
    seen.observe(this.drawing);
  }
}

customElements.define('sales-landscape', SalesLandscape);
