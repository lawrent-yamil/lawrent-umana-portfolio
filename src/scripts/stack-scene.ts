/**
 * The live version of the model in the header: four slabs that turn, light up while a sale travels
 * through them and land on the columns of the stack. It only knows about positions on its canvas;
 * stack-model.ts reads them from the page and passes on what the visitor does.
 */
import { Group, Mesh, SphereGeometry, type IUniform } from 'three';
import { AZIMUTH, ELEVATION, type Point } from '../model/axonometry';
import { gap, guideCorners, parts, route, slab, type Part, type Role } from '../model/stack';
import { layers, type Layer } from '../site';
import {
  Drawing,
  lineMaterial,
  LiveLines,
  silhouette,
  Sketch,
  solidMaterial,
  type Palette,
  type Size,
} from './ink';
import { clamp, mix, ramp } from './ease';

/** The centre of a slab on the canvas, in CSS pixels, and its scale. */
export interface Place {
  x: number;
  y: number;
  scale: number;
}

/** Where a slab is on its way from the model to its place in the stack. */
export interface Flight {
  /** The part of a whole turn that it has done. */
  turn: number;
  /** From 0 to 1, how much it has of the size and the side of its place. */
  shift: number;
  /** How far down it is, in CSS pixels. */
  down: number;
}

/** Distance along the route of each stop. Falling from one layer to the next counts as `drop`. */
const drop = 90;
const stops = route.map(() => 0);
for (let i = 1; i < route.length; i++) {
  const [a, b] = [route[i - 1]!, route[i]!];
  const length = a.layer === b.layer ? Math.hypot(...a.at.map((n, axis) => n - b.at[axis]!)) : drop;
  stops[i] = stops[i - 1]! + length;
}

/** The story runs from `start`, where the last one is wiped, to a little after the last stop. */
const start = -45;
const end = stops.at(-1)! + 45;
const duration = 4900;

/** When the sale reaches each part, as a distance along the route. */
const first = (layer: Layer) => route.findIndex((stop) => stop.layer === layer);
const reaches: Record<Role, (at: Point) => number> = {
  button: () => start,
  row: () => stops[first('databases')]! - 12,
  disk: () => stops[route.findLastIndex((stop) => stop.layer === 'databases')]! - 14,
  stage: ([x]) => stops[first('cloud')]! + route[first('cloud')]!.at[0] - x - 8,
  bar: () => stops.at(-1)! - 6,
};

/** A part that changes while the sale passes. */
interface Actor {
  role: Role;
  at: Point;
  group: Group;
  lit: IUniform<number>;
  reach: number;
}

class Slab {
  readonly group = new Group();
  /** From 0 to 1 while someone points at it. */
  hot = 0;
  private readonly warm = { value: 0 };
  readonly actors: Actor[] = [];
  private readonly upright: Group[] = [];

  readonly flight: Flight = { turn: 0, shift: 0, down: 0 };
  /** From 0 to 1 while it leaves the model, when it lets go of the other slabs. */
  away = 0;

  constructor(layer: Layer, palette: Palette, hairline: ReturnType<typeof lineMaterial>) {
    const { width, height, depth } = slab;
    const body = new Sketch().box([0, -height, 0], [width, height, depth]);
    const still = new Sketch();

    for (const part of parts[layer]) {
      if (part.kind === 'stroke') still.line(...part.points);
      else if (part.role) this.addActor(part, part.role, palette, hairline);
      else this.draw(still, part, part.at, this.group, hairline);
    }

    this.group.add(
      body.solids(solidMaterial(palette, this.warm)),
      body.lines(hairline),
      still.solids(solidMaterial(palette)),
      still.lines(hairline),
    );
  }

  private draw(
    sketch: Sketch,
    part: Exclude<Part, { kind: 'stroke' }>,
    at: Point,
    parent: Group,
    hairline: ReturnType<typeof lineMaterial>,
  ): void {
    if (part.kind === 'box') {
      sketch.box(at, part.size);
      return;
    }
    sketch.cylinder(at, part.radius, part.height, part.rings);
    if (part.height > 2) {
      const sides = new Group();
      sides.position.set(...at);
      sides.add(silhouette(part.radius, part.height, hairline));
      parent.add(sides);
      this.upright.push(sides);
    }
  }

  private addActor(
    part: Exclude<Part, { kind: 'stroke' }>,
    role: Role,
    palette: Palette,
    hairline: ReturnType<typeof lineMaterial>,
  ): void {
    const group = new Group();
    const lit = { value: role === 'button' ? 1 : 0 };
    const sketch = new Sketch();
    group.position.set(...part.at);
    this.draw(sketch, part, [0, 0, 0], group, hairline);
    group.add(sketch.solids(solidMaterial(palette, lit)), sketch.lines(hairline));
    this.group.add(group);
    this.actors.push({ role, at: part.at, group, lit, reach: reaches[role](part.at) });
  }

  /** Puts the slab at a point of the canvas, seen from `elevation`. */
  place({ x, y, scale }: Place, turn: number, elevation: number): void {
    this.warm.value = 0.4 * this.hot;
    this.group.position.set(x, -y / Math.cos(elevation), 0);
    this.group.rotation.y = turn;
    this.group.scale.setScalar(scale);
    for (const sides of this.upright) sides.rotation.y = -turn;
  }

  /** A point of the slab in the scene. */
  point([x, y, z]: Point): Point {
    const { position, rotation, scale } = this.group;
    const [cos, sin] = [Math.cos(rotation.y), Math.sin(rotation.y)];
    return [
      position.x + scale.x * (x * cos + z * sin),
      position.y + scale.x * y,
      position.z + scale.x * (z * cos - x * sin),
    ];
  }

  /** Whether a point of the canvas falls on the slab. */
  contains(px: number, py: number, elevation: number): boolean {
    const { position, rotation, scale } = this.group;
    const [cos, sin] = [Math.cos(rotation.y), Math.sin(rotation.y)];
    return [0, 0.5, 1].some((level) => {
      const drawnAt = -(position.y - level * slab.height * scale.x) * Math.cos(elevation);
      const a = (px - position.x) / scale.x;
      const b = (py - drawnAt) / scale.x / Math.sin(elevation);
      return (
        Math.abs(a * cos - b * sin) <= slab.width / 2 &&
        Math.abs(a * sin + b * cos) <= slab.depth / 2
      );
    });
  }
}

/** What the scene tells the page. */
interface News {
  /** The sale reached a layer. */
  layer(index: number): void;
  /** The story ended. */
  end(): void;
  /** A layer was pressed. */
  pressed(index: number): void;
}

export class StackScene extends Drawing {
  private readonly slabs: Slab[];
  private readonly guides: LiveLines;
  private readonly trace: LiveLines;
  private readonly pulse: Mesh;

  private homes: Place[] = [];
  private docks: Place[] | null = null;
  private flights = layers.map((): Flight => ({ turn: 0, shift: 0, down: 0 }));

  private spin = 0;
  private speed = 0;
  private held = false;
  private look = { turn: 0, tilt: 0 };
  private lookAt = { turn: 0, tilt: 0 };
  private hovered = -1;

  /** Place of the sale on the route, and how lit the parts were before it left. */
  private travel = start;
  private before = 0;
  private telling = false;
  private layer = -1;

  constructor(
    context: WebGL2RenderingContext,
    readonly page: News,
  ) {
    super(context);
    const hairline = lineMaterial(this.palette.ink, 1);
    this.slabs = layers.map((layer) => new Slab(layer, this.palette, hairline));
    this.guides = new LiveLines(200, lineMaterial(this.palette.soft, 1));
    this.trace = new LiveLines(route.length, lineMaterial(this.palette.accent, 2.5));

    const ball = new SphereGeometry(1, 20, 14);
    const up = ball.getAttribute('normal');
    for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
    this.pulse = new Mesh(ball, solidMaterial(this.palette, { value: 1 }));

    const lines = [this.guides.object, this.trace.object];
    this.scene.add(...this.slabs.map(({ group }) => group), ...lines, this.pulse);
  }

  /** Where the slabs rest: on the model and, when they can travel, on their places in the stack. */
  arrange(size: Size, homes: Place[], docks: Place[] | null): void {
    this.resize(size);
    this.homes = homes;
    this.docks = docks;
  }

  /** Sends each slab to a point of its way. `now` skips what is in between. */
  fly(flights: Flight[], now = false): void {
    this.flights = flights;
    if (now) this.slabs.forEach((one, i) => Object.assign(one.flight, flights[i]));
  }

  hold(): void {
    this.held = true;
    this.speed = 0;
  }

  /** Turns the model by hand: `radians` in `ms` milliseconds. */
  turn(radians: number, ms: number): void {
    this.spin += radians;
    this.speed = mix(this.speed, radians / Math.max(ms, 1), 0.5);
  }

  release(stop: boolean): void {
    this.held = false;
    if (stop) this.speed = 0;
  }

  /** Leans the model towards the pointer: -1 to 1 on each axis. */
  lean(x: number, y: number): void {
    this.lookAt = { turn: x * 0.14, tilt: y * 0.09 };
  }

  hover(index: number): void {
    this.hovered = index;
  }

  /** Lifts the slab under a point of the canvas. */
  point(x: number, y: number): void {
    this.hovered = this.pick(x, y);
  }

  press(x: number, y: number): void {
    this.page.pressed(this.pick(x, y));
  }

  private pick(x: number, y: number): number {
    return this.slabs.findIndex((one) => one.contains(x, y, ELEVATION + this.look.tilt));
  }

  /** Sends a sale through the system. `now` shows only the end. */
  tell(now = false): void {
    if (this.travel > start) this.before = 1;
    this.travel = now ? end : start;
    this.telling = true;
    this.layer = -1;
  }

  /** Moves everything `ms` forward and draws it. Returns whether something is still moving. */
  update(ms: number): boolean {
    let moving = this.held || this.telling;
    const follow = (from: number, to: number, pace: number, least = 0.0004) => {
      const next = mix(to, from, Math.exp(-ms / pace));
      if (Math.abs(next - to) < least) return to;
      moving = true;
      return next;
    };

    if (!this.held && this.speed) {
      this.spin += this.speed * ms;
      this.speed *= Math.exp(-ms / 420);
      if (Math.abs(this.speed) < 0.00001) this.speed = 0;
      moving = true;
    }
    this.look.turn = follow(this.look.turn, this.lookAt.turn, 160);
    this.look.tilt = follow(this.look.tilt, this.lookAt.tilt, 160);
    if (this.telling) this.advance(ms);

    const elevation = ELEVATION + this.look.tilt;
    this.camera.rotation.x = -elevation;
    this.slabs.forEach((one, i) => {
      one.hot = follow(one.hot, this.hovered === i ? 1 : 0, 90);
      const { flight } = one;
      const next = this.flights[i]!;
      const turn = (flight.turn = follow(flight.turn, next.turn, 90));
      const shift = (flight.shift = follow(flight.shift, next.shift, 90));
      const down = (flight.down = follow(flight.down, next.down, 90, 0.05));
      const home = this.homes[i]!;
      const dock = this.docks?.[i] ?? home;
      one.away = clamp(down / (0.3 * gap * home.scale));
      one.place(
        {
          x: mix(home.x, dock.x, shift),
          y: home.y + down - 9 * one.hot * (1 - turn),
          scale: mix(home.scale, dock.scale, shift),
        },
        AZIMUTH +
          (this.spin + this.look.turn) * (1 - turn) -
          2 * Math.PI * turn +
          0.45 * one.hot * turn,
        elevation,
      );
      one.actors.forEach((actor) => this.act(actor));
    });
    this.drawGuides(elevation);
    this.drawTrace();
    this.draw();
    return moving;
  }

  private advance(ms: number): void {
    this.travel = Math.min(this.travel + (ms * (end - start)) / duration, end);
    const stop = stops.findLastIndex((at) => at <= this.travel);
    const layer = Math.max(-1, ...route.slice(0, stop + 1).map((one) => layers.indexOf(one.layer)));
    if (layer !== this.layer) {
      this.layer = layer;
      if (layer >= 0) this.page.layer(layer);
    }
    if (this.travel === end) {
      this.telling = false;
      this.page.end();
    }
  }

  /** The state of a part depends only on how far the sale is. */
  private act({ role, at, group, lit, reach }: Actor): void {
    const wiped = ramp(start, 0, this.travel);
    const idle = this.travel === start;
    const arrived = ramp(reach, reach + 34, this.travel);
    if (role === 'button') {
      group.position.y = at[1] - 4 * Math.sin(Math.PI * clamp((this.travel - start) / -start));
      return;
    }
    lit.value = idle ? this.before : Math.max(this.before * (1 - wiped), arrived);
    if (role === 'row' || role === 'bar') {
      const least = role === 'bar' ? 0.35 : 0;
      const size = idle ? 1 : Math.max(1 - wiped, arrived);
      group.scale.y = mix(least, 1, size);
      group.visible = group.scale.y > 0.02;
    }
    if (role === 'disk') group.position.y = at[1] + 14 * Math.sin(Math.PI * arrived);
  }

  /** Dashed lines from the corners of a slab to the next one. They let go when it leaves. */
  private drawGuides(elevation: number): void {
    const step = 4 / Math.cos(elevation);
    this.guides.begin();
    for (let i = 1; i < this.slabs.length; i++) {
      const [above, below] = [this.slabs[i - 1]!, this.slabs[i]!];
      const dash = step * (1 - Math.max(above.away, below.away));
      if (dash <= 0) continue;
      for (const [x, z] of guideCorners) {
        const [fromX, fromY, fromZ] = above.point([x, -slab.height, z]);
        const [, toY] = below.point([x, 0, z]);
        for (let y = fromY; y > toY; y -= 2 * step) {
          this.guides.segment([fromX, y, fromZ], [fromX, Math.max(y - dash, toY), fromZ]);
        }
      }
    }
    this.guides.finish();
  }

  private drawTrace(): void {
    const travelled = Math.min(this.travel, stops.at(-1)!);
    this.trace.begin();
    this.pulse.visible = false;
    for (let i = 1; i < route.length && stops[i - 1]! < travelled; i++) {
      const [a, b] = [route[i - 1]!, route[i]!];
      const [from, to] = [
        this.slabs[layers.indexOf(a.layer)]!,
        this.slabs[layers.indexOf(b.layer)]!,
      ];
      const [left, next] = [from.point(a.at), to.point(b.at)];
      const t = clamp((travelled - stops[i - 1]!) / (stops[i]! - stops[i - 1]!));
      const now: Point = [
        mix(left[0], next[0], t),
        mix(left[1], next[1], t),
        mix(left[2], next[2], t),
      ];
      // Away from the model there is nothing between one layer and the next.
      if (from !== to && Math.max(from.away, to.away) > 0.05) continue;
      this.trace.segment(left, now);
      if (t < 1 && this.telling) {
        this.pulse.visible = true;
        this.pulse.position.set(...now);
        this.pulse.scale.setScalar(5.5 * from.group.scale.x);
      }
    }
    this.trace.finish();
  }
}
