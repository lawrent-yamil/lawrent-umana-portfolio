/** Reads the chart week by week, with a pointer, a finger or the arrow keys. */
interface Point {
  x: number;
  date: string;
  sold?: [number, string];
  model?: [number, string];
  average?: string;
  range?: string;
}

class ForecastChart extends HTMLElement {
  private readonly plot = this.querySelector<HTMLElement>('.plot')!;
  private readonly cursor = this.querySelector<HTMLElement>('.cursor')!;
  private readonly reading = this.querySelector<HTMLElement>('.reading')!;
  private readonly rows = [...this.querySelectorAll<HTMLElement>('[data-row]')];
  private points: Point[] = [];
  private current = Number(this.dataset.start);

  connectedCallback() {
    const { plot } = this;
    plot.tabIndex = 0;
    plot.setAttribute('role', 'slider');
    this.prepare();
    document.addEventListener('page', this.prepare);

    plot.addEventListener('pointermove', this.follow);
    plot.addEventListener('pointerdown', this.follow);
    plot.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && document.activeElement !== plot) this.hide();
    });
    plot.addEventListener('focus', () => {
      if (plot.matches(':focus-visible')) this.show(this.current);
    });
    plot.addEventListener('blur', () => this.hide());
    plot.addEventListener('keydown', (event) => {
      const target = {
        ArrowLeft: this.current - 1,
        ArrowDown: this.current - 1,
        ArrowRight: this.current + 1,
        ArrowUp: this.current + 1,
        Home: 0,
        End: this.points.length - 1,
      }[event.key];
      if (event.key === 'Escape') this.hide();
      if (target === undefined) return;
      event.preventDefault();
      this.show(target);
    });
  }

  disconnectedCallback() {
    document.removeEventListener('page', this.prepare);
  }

  /** Reads the numbers and the words, which change with the language of the page. */
  private prepare = () => {
    this.points = JSON.parse(this.dataset.points!);
    this.plot.ariaLabel = this.dataset.label!;
    this.plot.ariaValueMin = '0';
    this.plot.ariaValueMax = String(this.points.length - 1);
    this.plot.ariaValueNow = String(this.current);
    this.hide();
  };

  private follow = (event: PointerEvent) => {
    const box = this.plot.getBoundingClientRect();
    const part = (event.clientX - box.left) / box.width;
    this.show(Math.round(part * (this.points.length - 1)));
  };

  private show(index: number) {
    const { plot, cursor, reading, points } = this;
    this.current = Math.max(0, Math.min(points.length - 1, index));
    const point = points[this.current]!;
    const date = `${this.dataset.week} ${point.date}`;
    const spoken = [date];
    reading.querySelector('[data-date]')!.textContent = date;
    for (const row of this.rows) {
      const content = point[row.dataset.row as 'sold' | 'model' | 'average' | 'range'];
      const text = Array.isArray(content) ? content[1] : content;
      row.hidden = text === undefined;
      row.lastElementChild!.textContent = text ?? '';
      if (text) spoken.push(`${row.firstElementChild!.textContent.trim()}: ${text}`);
    }
    for (const key of ['sold', 'model'] as const) {
      const dot = cursor.querySelector<HTMLElement>(`.${key}`)!;
      dot.hidden = !point[key];
      dot.style.top = `${point[key]?.[0] ?? 0}%`;
    }
    cursor.style.left = `${point.x}%`;
    cursor.hidden = reading.hidden = false;
    const room = plot.clientWidth - reading.offsetWidth;
    const x = (point.x / 100) * plot.clientWidth;
    const beside = x > reading.offsetWidth + 16 ? x - reading.offsetWidth - 14 : x + 14;
    reading.style.left = `${Math.max(0, Math.min(room, beside))}px`;
    plot.ariaValueNow = String(this.current);
    plot.ariaValueText = spoken.join(', ');
  }

  private hide() {
    this.cursor.hidden = this.reading.hidden = true;
  }
}

customElements.define('forecast-chart', ForecastChart);
