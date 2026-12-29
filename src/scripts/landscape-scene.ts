/**
 * The live version of the sales landscape. It turns, finds the ridge under the pointer and unfolds
 * one product as a chart seen from the front. Positions are CSS pixels on its canvas.
 */
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import { projection, type Point } from '../model/axonometry';
import { products, sold, units, weeks } from '../model/demand';
import {
  across,
  categorySpots,
  depths,
  ground,
  plate,
  relief,
  view,
  yearSpots,
} from '../model/landscape';
import { clamp, mix, ramp } from './ease';
import {
  Drawing,
  hatchedSides,
  hatchMaterial,
  lineMaterial,
  LiveLines,
  Sketch,
  solidMaterial,
  type Size,
} from './ink';

/** Where the landscape is drawn: its origin and its scale. */
export interface Home {
  x: number;
  y: number;
  scale: number;
}

/** Where the chart of one product goes. `y` is the line of zero units. */
export interface Chart {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far it turns: the forecast always stays on the side of the reader. */
const around = { min: -1.1, max: -0.06 };
const above = { min: 0.3, max: 0.72 };
/** How far the front corner of the plate hangs below the origin. */
const hang = (azimuth: number, elevation: number) =>
  ((plate.depth / 2) * Math.cos(azimuth) + (plate.width / 2) * Math.abs(Math.sin(azimuth))) *
    Math.sin(elevation) +
  plate.height * Math.cos(elevation);
const unfoldTime = 900;
const greetTime = 2800;

/** The names beside the landscape, and where the still drawing has them. */
const names = [...categorySpots, ...yearSpots];
const namesAtRest = names.map(projection(view.azimuth, view.elevation));

/** The least distance, from top to bottom, between the names of two categories. */
const spaceBetween = (at: [number, number][]) =>
  Math.min(...categorySpots.slice(1).map((_, i) => at[i + 1]![1] - at[i]![1]));

/** What the scene tells the page. */
interface News {
  /**
   * After each frame: how much of the chart is there, from 0 to 1, how far each name is from its
   * place in the drawing, and whether some of them would touch.
   */
  moved(open: number, names: [number, number][], crowded: boolean): void;
  /** The pointer is over another ridge, or over none, -1. */
  over(index: number): void;
  /** A ridge was pressed, or none, -1. */
  pressed(index: number): void;
}

export class LandscapeScene extends Drawing {
  private readonly root = new Group();
  private readonly base = new Group();

  private readonly corners: BufferAttribute;
  private readonly past: LiveLines;
  private readonly next: LiveLines;
  private readonly bold: LiveLines;
  private readonly marked: LiveLines;

  private home: Home = { x: 0, y: 0, scale: 1 };
  private chart: Chart = { x: 0, y: 0, width: 1, height: 1 };

  private spin = 0;
  private tilt = 0;
  private speed = 0;
  private held = false;
  private greeting = greetTime;

  /** From 0, the landscape, to 1, the chart, and the same for each ridge. */
  private unfolded = 0;
  private risen = products.map(() => 0);
  private chosen = -1;
  private hovered = -1;
  private tops = products.map(() => 1);
  private stale = true;

  constructor(
    context: WebGL2RenderingContext,
    readonly page: News,
  ) {
    super(context, 2);
    const { ink, accent } = this.palette;

    const count = products.length * weeks * 2;
    this.corners = new BufferAttribute(new Float32Array(count * 3), 3);
    const walls = (from: number, to: number, facing: Point, lit: number) => {
      const normals = Array.from({ length: count }, () => facing).flat();
      const index: number[] = [];
      products.forEach((_, i) => {
        for (let week = from; week < to; week++) {
          const a = 2 * (i * weeks + week);
          index.push(a, a + 2, a + 3, a, a + 3, a + 1);
        }
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', this.corners);
      geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
      geometry.setIndex(index);
      const mesh = new Mesh(geometry, solidMaterial(this.palette, { value: lit }));
      mesh.frustumCulled = false;
      return mesh;
    };

    this.past = new LiveLines(products.length * sold, lineMaterial(ink, 1));
    this.next = new LiveLines(products.length * (weeks - sold), lineMaterial(accent, 1.5));
    this.bold = new LiveLines(products.length * sold, lineMaterial(ink, 1));
    this.marked = new LiveLines(weeks, lineMaterial(accent, 2.25));

    const { width, height, depth } = plate;
    const top = new Sketch().box([0, -height, 0], [width, height, depth]);
    const cover = new Sketch().face(
      [
        [-width / 2, 0, depth / 2],
        [width / 2, 0, depth / 2],
        [width / 2, 0, -depth / 2],
        [-width / 2, 0, -depth / 2],
      ],
      [0, 1, 0],
    );
    this.base.add(
      hatchedSides(
        [width, height, depth],
        [view.azimuth, view.elevation],
        hatchMaterial(this.palette, 2, { value: 0 }),
      ),
      cover.solids(solidMaterial(this.palette)),
      top.lines(lineMaterial(ink, 1)),
    );

    this.root.add(
      this.base,
      walls(0, sold - 1, [0, 0, 1], 0),
      walls(sold - 1, weeks - 1, [0, 1, 0], 0.34),
      ...[this.past, this.next, this.bold, this.marked].map((lines) => lines.object),
    );
    this.scene.add(this.root);
  }

  arrange(size: Size, home: Home, chart: Chart): void {
    this.resize(size);
    this.home = home;
    this.chart = chart;
    this.stale = true;
  }

  /** Turns a little and comes back, to show that it can be turned. */
  greet(): void {
    this.greeting = 0;
  }

  hold(): void {
    this.spin = this.azimuth - view.azimuth;
    this.greeting = greetTime;
    this.held = true;
    this.speed = 0;
  }

  /** Turns the landscape by hand, in radians, in `ms` milliseconds. */
  turn(sideways: number, up: number, ms: number): void {
    const { azimuth, elevation } = view;
    this.spin = clamp(this.spin + sideways, around.min - azimuth, around.max - azimuth);
    this.tilt = clamp(this.tilt + up, above.min - elevation, above.max - elevation);
    this.speed = mix(this.speed, sideways / Math.max(ms, 1), 0.5);
  }

  release(stop: boolean): void {
    this.held = false;
    if (stop) this.speed = 0;
  }

  /** Marks the ridge under a point of the canvas. */
  point(x: number, y: number): void {
    this.hover(this.pick(x, y));
  }

  /** The pointer left. */
  leave(): void {
    this.hover(-1);
  }

  press(x: number, y: number): void {
    this.page.pressed(this.pick(x, y));
  }

  private hover(index: number): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.stale = true;
    this.page.over(index);
  }

  /** Unfolds a product as a chart that reaches `top` units, or folds it back with -1. */
  choose(index: number, top = 1, now = false): void {
    this.chosen = index;
    if (index >= 0) this.tops[index] = top;
    if (now) {
      this.unfolded = index < 0 ? 0 : 1;
      this.risen = products.map((_, i) => (i === index ? 1 : 0));
    }
    this.stale = true;
  }

  /** How much of the chart is there, from 0 to 1. */
  private get openness(): number {
    return ramp(0, 1, this.unfolded);
  }

  /** The position on the canvas of a point of the landscape. */
  private locate([x, y, z]: Point): [number, number] {
    const { x: left, y: top, scale } = this.origin;
    const [cosA, sinA] = [Math.cos(this.azimuth), Math.sin(this.azimuth)];
    const depth = z * cosA - x * this.stretch * sinA;
    return [
      left + scale * (x * this.stretch * cosA + z * sinA),
      top + scale * (depth * Math.sin(this.elevation) - y * Math.cos(this.elevation)),
    ];
  }

  /** The ridge under a point of the canvas, or -1. The first one from the front hides the rest. */
  private pick(px: number, py: number): number {
    const { x: left, y: top, scale } = this.origin;
    const [cosA, sinA] = [Math.cos(this.azimuth), Math.sin(this.azimuth)];
    for (let i = products.length - 1; i >= 0; i--) {
      const z = depths[i]!;
      const x = ((px - left) / scale - z * sinA) / cosA;
      const depth = z * cosA - x * sinA;
      const y = (depth * Math.sin(this.elevation) - (py - top) / scale) / Math.cos(this.elevation);
      const week = Math.round((x / ground.width + 0.5) * (weeks - 1));
      const height = (relief[i]![week] ?? -1) * ground.height;
      if (y >= 0 && y <= height + 3) return i;
    }
    return -1;
  }

  /** Moves everything `ms` forward and draws it. Returns whether something is still moving. */
  update(ms: number): boolean {
    let moving = this.held;

    if (this.greeting < greetTime) {
      this.greeting += ms;
      moving = true;
    }
    if (!this.held && this.speed) {
      this.turn(this.speed * ms, 0, ms);
      this.speed *= Math.exp(-ms / 420);
      if (Math.abs(this.speed) < 0.00001) this.speed = 0;
      moving = true;
    }

    const step = ms / unfoldTime;
    const advance = (from: number, to: number) => {
      if (from === to) return to;
      moving = this.stale = true;
      return from < to ? Math.min(from + step, to) : Math.max(from - step, to);
    };
    this.unfolded = advance(this.unfolded, this.chosen < 0 ? 0 : 1);
    this.risen = this.risen.map((one, i) => advance(one, i === this.chosen ? 1 : 0));

    if (this.stale) this.shape();
    const { x, y, scale } = this.origin;
    this.camera.rotation.x = -this.elevation;
    this.root.rotation.y = this.azimuth;
    this.root.position.set(x, -y / Math.cos(this.elevation), 0);
    this.root.scale.setScalar(scale);
    this.draw();
    this.report();
    return moving;
  }

  private report(): void {
    const { home } = this;
    const at = names.map((spot) => this.locate(spot));
    const moves = at.map(([x, y], i): [number, number] => {
      const [left, top] = namesAtRest[i]!;
      return [x - home.x - left * home.scale, y - home.y - top * home.scale];
    });
    // At rest the names always have room, so there they are never crowded.
    const enough = Math.min(15, 0.9 * spaceBetween(namesAtRest) * home.scale);
    this.page.moved(this.openness, moves, spaceBetween(at) < enough);
  }

  private get azimuth(): number {
    const greeting = -0.36 * Math.sin(Math.PI * ramp(0, greetTime, this.greeting));
    return mix(view.azimuth + this.spin + greeting, 0, this.openness);
  }

  private get elevation(): number {
    return mix(view.elevation + this.tilt, 0, this.openness);
  }

  private get origin(): Home {
    const { home, chart, openness } = this;
    // However it turns, it never hangs lower than at rest, where the legend starts.
    const lift = hang(this.azimuth, this.elevation) - hang(view.azimuth, view.elevation);
    return {
      x: mix(home.x, chart.x + chart.width / 2, openness),
      y: mix(home.y - Math.max(lift, 0) * home.scale, chart.y, openness),
      scale: mix(home.scale, 1, openness),
    };
  }

  /** How much wider the weeks are than on the landscape. */
  private get stretch(): number {
    return mix(1, this.chart.width / ground.width, this.openness);
  }

  /** Writes the height of every week. */
  private shape(): void {
    this.stale = false;
    const { openness, stretch, chart } = this;
    const lines = [this.past, this.next, this.bold, this.marked];
    lines.forEach((one) => one.begin());

    products.forEach((product, i) => {
      const risen = ramp(0, 1, this.risen[i]!);
      const z = depths[i]!;
      let before: Point = [0, 0, z];
      for (let week = 0; week < weeks; week++) {
        const low = relief[i]![week]! * ground.height * (1 - openness);
        const high = (units(product, week) / this.tops[i]!) * chart.height;
        const at: Point = [across(week) * stretch, mix(low, high, risen), z];
        const corner = 2 * (i * weeks + week);
        this.corners.setXYZ(corner, at[0], 0, z);
        this.corners.setXYZ(corner + 1, ...at);
        if (week > 0) {
          const future = week >= sold;
          (future ? this.next : risen > 0 ? this.bold : this.past).segment(before, at);
          if (i === this.hovered && openness === 0) this.marked.segment(before, at);
        }
        before = at;
      }
    });

    this.corners.needsUpdate = true;
    lines.forEach((one) => one.finish());
    this.bold.width = mix(1, 1.75, openness);
    this.base.scale.set(mix(1, chart.width / plate.width, openness), mix(1, 0.5, openness), 1);
  }
}
