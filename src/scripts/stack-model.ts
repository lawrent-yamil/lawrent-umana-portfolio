/** Connects the live model with the page: where it is, what the visitor does and when it moves. */
import { gap, sheet, tile } from '../model/stack';
import { clamp, dark, paintOn, still, ticker, whenNear } from './live';
import type { Place, StackScene } from './stack-scene';

const roomy = matchMedia('(min-width: 66rem)');
const page = document.documentElement;

class StackModel extends HTMLElement {
  private scene!: StackScene;
  private readonly canvas = document.createElement('canvas');
  private readonly sheet = this.closest<HTMLElement>('.frame')!;
  private readonly drawing = this.querySelector<HTMLElement>('.drawing')!;
  private readonly button = this.querySelector('button')!;
  private readonly steps = [...this.querySelectorAll('li')];
  private readonly docks = [...document.querySelectorAll<HTMLElement>('[data-dock]')];

  /** Scroll positions where each slab leaves the model and lands on its row. */
  private trips: { from: number; to: number }[] = [];
  private readonly play = ticker((ms) => this.scene.update(ms));

  connectedCallback(): void {
    whenNear(this, () => this.start());
  }

  private async start(): Promise<void> {
    const context = paintOn(this.canvas);
    if (!context) return; // The drawing stays.
    const { StackScene } = await import('./stack-scene');
    this.scene = new StackScene(context);
    this.canvas.className = 'stack-canvas';
    this.sheet.append(this.canvas);
    this.listen();
    this.measure();
    this.scene.update(0);
    page.dataset.stack = 'live';
    this.button.hidden = false;
    if (!still.matches) this.tellOnce();
  }

  /** Reads from the page where the model and the rows are. */
  private measure(): void {
    const flies = roomy.matches && !still.matches;
    const sheetBox = this.sheet.getBoundingClientRect();
    const model = this.drawing.firstElementChild!.getBoundingClientRect();
    const rows = flies
      ? this.docks.map((dock) => dock.firstElementChild!.getBoundingClientRect())
      : [];
    const areas = [model, ...rows];
    const left = Math.max(Math.min(...areas.map((area) => area.left)) - 12, sheetBox.left);
    const top = Math.max(Math.min(...areas.map((area) => area.top)) - 24, sheetBox.top);
    const right = Math.min(Math.max(...areas.map((area) => area.right)) + 12, sheetBox.right);
    const bottom = Math.min(Math.max(...areas.map((area) => area.bottom)) + 12, sheetBox.bottom);

    Object.assign(this.canvas.style, {
      left: `${left - sheetBox.left - 1}px`,
      top: `${top - sheetBox.top - 1}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
    });
    this.scene.resize(right - left, bottom - top);

    const scale = model.width / sheet.width;
    const homes = this.steps.map((_, i): Place => ({
      x: model.left - left - sheet.x * scale,
      y: model.top - top + (i * gap - sheet.y) * scale,
      scale,
    }));
    const docks = rows.map((row): Place => {
      const size = row.width / tile.width;
      return { x: row.left - left - tile.x * size, y: row.top - top - tile.y * size, scale: size };
    });
    this.scene.arrange(homes, flies ? docks : null);
    page.toggleAttribute('data-stack-flies', flies);

    // The lowest slab leaves first, so that the model opens without crossing itself.
    const view = window.innerHeight;
    this.trips = rows.map((_, i) => {
      const landing = rows[0]!.top + rows[0]!.height / 2 + window.scrollY - 0.62 * view;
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
    this.steps.forEach((step, i) => (step.style.opacity = `${1 - Math.min(2 * flights[i]!, 1)}`));
    this.scene.fly(flights, now);
    this.play();
  }

  private listen(): void {
    const { scene } = this;
    const sizes = new ResizeObserver(() => this.measure());
    sizes.observe(this.sheet);
    sizes.observe(this);
    still.addEventListener('change', () => this.measure());
    dark.addEventListener('change', () => {
      scene.refreshColors();
      this.play();
    });
    window.addEventListener('scroll', () => this.travel(), { passive: true });

    scene.onLayer = (layer) =>
      this.steps.forEach((step, i) => step.classList.toggle('now', i === layer));
    scene.onEnd = () => (this.button.disabled = false);
    this.button.addEventListener('click', () => this.tell());

    this.listenToHand();
    const names = this.steps.map((step) => step.querySelector('a')!);
    const rows = this.docks.map((dock) => dock.closest('li')!);
    for (const list of [names, rows]) {
      list.forEach((element, i) => {
        element.addEventListener('pointerenter', () => this.hover(i));
        element.addEventListener('pointerleave', () => this.hover(-1));
      });
    }

    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      delete page.dataset.stack;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      page.dataset.stack = 'live';
      this.play();
    });
  }

  private hover(layer: number): void {
    this.scene.hover(layer);
    this.play();
  }

  /** Drag to turn, point to lift a layer, press to go to its row. */
  private listenToHand(): void {
    const { scene, drawing } = this;
    let drag: { x: number; time: number; moved: number } | null = null;

    const under = (event: PointerEvent) => {
      const box = this.canvas.getBoundingClientRect();
      return scene.pick(event.clientX - box.left, event.clientY - box.top);
    };

    drawing.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      drag = { x: event.clientX, time: event.timeStamp, moved: 0 };
      drawing.setPointerCapture(event.pointerId);
      scene.hold();
      this.play();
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
        scene.hover(under(event));
      }
      this.play();
    });

    const drop = (event: PointerEvent) => {
      if (!drag) return;
      const { moved, time } = drag;
      drag = null;
      // A hand that stops before letting go leaves the model where it is.
      scene.release(event.timeStamp - time > 80 || still.matches);
      const layer = event.type === 'pointerup' && moved < 5 ? under(event) : -1;
      this.steps[layer]?.querySelector('a')!.click();
      this.play();
    };
    drawing.addEventListener('pointerup', drop);
    drawing.addEventListener('pointercancel', drop);
    drawing.addEventListener('pointerleave', () => {
      if (drag) return;
      scene.lean(0, 0);
      this.hover(-1);
    });
  }

  private tell(): void {
    this.button.disabled = true;
    this.scene.tell(still.matches);
    this.play();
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
    this.button.addEventListener(
      'click',
      () => {
        clearTimeout(timer);
        seen.disconnect();
      },
      { once: true },
    );
  }
}

customElements.define('stack-model', StackModel);
