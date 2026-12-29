/**
 * The four parts of a system as solids on a slab. Units are pixels at scale 1. The origin of
 * each layer is the centre of the top face of its slab.
 */
import type { Layer } from '../site';
import type { Point } from './axonometry';

/** Parts that move or light up while a sale travels through the system. */
export type Role = 'button' | 'bar' | 'row' | 'disk' | 'stage';

export interface Box {
  kind: 'box';
  /** Centre of the base. */
  at: Point;
  /** Width, height and depth. */
  size: Point;
  role?: Role;
}

export interface Cylinder {
  kind: 'cylinder';
  at: Point;
  radius: number;
  height: number;
  /** Heights of the rings drawn around it. */
  rings?: readonly number[];
  role?: Role;
}

/** Detail drawn on a face. */
export interface Stroke {
  kind: 'stroke';
  points: readonly Point[];
}

export type Part = Box | Cylinder | Stroke;

export const slab = { width: 236, depth: 168, height: 24 } as const;

/** Distance on the page between the slabs of the assembled model. */
export const gap = 118;

/** Area that the drawings take around their origin: the assembled model and one layer alone. */
export const sheet = { x: -150, y: -86, width: 300, height: 534 } as const;
export const tile = { x: -150, y: -106, width: 300, height: 200 } as const;

/** The outermost corners on the page, x and z: the guides between slabs start there. */
export const guideCorners = [
  [-slab.width / 2, slab.depth / 2],
  [slab.width / 2, -slab.depth / 2],
] as const;

const box = (at: Point, size: Point, role?: Role): Box => ({ kind: 'box', at, size, role });
const stroke = (...points: Point[]): Stroke => ({ kind: 'stroke', points });
const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Horizontal lines on the front of a box, from its base up. */
const slots = ([x, y, z]: Point, [w, h, d]: Point, step: number): Stroke[] =>
  range(Math.floor((h - 4) / step)).map((i) => {
    const height = y + h - (i + 1) * step;
    return stroke([x - w / 2 + 5, height, z + d / 2], [x + w / 2 - 5, height, z + d / 2]);
  });

/** Vertical lines on the front and the side of a container. */
const ribs = ([x, y, z]: Point, [w, h, d]: Point): Stroke[] => [
  ...range(5).map((i) => {
    const across = x - w / 2 + ((i + 1) * w) / 6;
    return stroke([across, y + 3, z + d / 2], [across, y + h - 3, z + d / 2]);
  }),
  ...range(2).map((i) => {
    const along = z + d / 2 - ((i + 1) * d) / 3;
    return stroke([x + w / 2, y + 3, along], [x + w / 2, y + h - 3, along]);
  }),
];

const racks: [Point, Point][] = [
  [[-88, 0, -44], [38, 46, 46]],
  [[-44, 0, -44], [38, 46, 46]],
  [[0, 0, -44], [38, 32, 46]],
];

const containers: [Point, Point][] = [
  [[74, 0, -50], [58, 19, 26]],
  [[74, 0, -18], [58, 19, 26]],
  [[74, 19, -50], [58, 19, 26]],
];

export const parts: Record<Layer, readonly Part[]> = {
  /* A browser window with a chart, and a phone with the button that starts everything. */
  frontend: [
    box([-32, 0, 0], [148, 5, 128]),
    box([-32, 5, -54], [148, 3, 20]),
    ...[-96, -86, -76].map(
      (x): Cylinder => ({ kind: 'cylinder', at: [x, 8, -54], radius: 2.8, height: 1.5 }),
    ),
    box([-14, 8, -54], [84, 1.5, 9]),
    stroke([-74, 5, -44], [-74, 5, 64]),
    ...[-32, -20, -8, 4].map((z) => stroke([-99, 5, z], [-82, 5, z])),
    box([-42, 5, -24], [46, 4, 26]),
    box([12, 5, -24], [46, 4, 26]),
    stroke([-66, 5, 48], [36, 5, 48]),
    ...[11, 17, 13, 23, 19].map((h, i) => box([-57 + i * 17, 5, 38], [10, h, 14])),
    box([28, 5, 38], [10, 31, 14], 'bar'),
    box([82, 0, 6], [52, 6, 104]),
    stroke([62, 6, -38], [102, 6, -38], [102, 6, 50], [62, 6, 50], [62, 6, -38]),
    box([82, 6, -18], [32, 3, 28]),
    stroke([66, 6, 6], [98, 6, 6]),
    stroke([66, 6, 14], [88, 6, 14]),
    box([82, 6, 36], [32, 6, 14], 'button'),
  ],

  /* An API gateway, the service with the rules and the modules it talks to. */
  backend: [
    box([82, 0, 36], [36, 14, 32]),
    box([82, 0, 8], [6, 3, 24]),
    box([54, 0, -1], [50, 3, 6]),
    box([0, 0, -1], [58, 32, 54]),
    box([0, 32, -1], [40, 5, 36]),
    box([-47, 0, -1], [36, 3, 6]),
    box([-82, 0, -1], [34, 18, 34]),
    box([-82, 0, -30], [6, 3, 24]),
    box([-82, 0, -55], [34, 24, 26]),
    box([-82, 0, 30.5], [6, 3, 29]),
    box([-82, 0, 58], [34, 12, 26]),
    box([82, 0, -54], [36, 22, 28]),
    box([33.5, 0, -54], [61, 3, 6]),
    box([0, 0, -42.5], [6, 3, 29]),
    stroke([-10, 0, 56], [48, 0, 56]),
    stroke([-10, 0, 66], [30, 0, 66]),
  ],

  /* A table that gets one more row, and the databases behind it. */
  databases: [
    box([-46, 0, 14], [120, 5, 116]),
    ...[-28, -12, 4, 20, 36].map((z) => stroke([-106, 5, z], [14, 5, z])),
    ...[-76, -28].map((x) => stroke([x, 5, -44], [x, 5, 72])),
    box([-46, 5, 28], [120, 4, 16], 'row'),
    { kind: 'cylinder', at: [66, 0, 26], radius: 36, height: 44, rings: [15, 30] },
    { kind: 'cylinder', at: [66, 44, 26], radius: 36, height: 5, role: 'disk' },
    { kind: 'cylinder', at: [88, 0, -50], radius: 22, height: 30, rings: [10, 20] },
    { kind: 'cylinder', at: [36, 0, -54], radius: 17, height: 22, rings: [11] },
  ],

  /* Servers, containers and the pipeline that every change goes through. */
  cloud: [
    ...racks.flatMap(([at, size]) => [box(at, size), ...slots(at, size, 9)]),
    ...containers.flatMap(([at, size]) => [box(at, size), ...ribs(at, size)]),
    box([0, 0, 46], [212, 3, 12]),
    ...[-78, -26, 26, 78].map((x) => box([x, 3, 46], [24, 16, 24], 'stage')),
  ],
};

/** Route of a sale: from the button down to the servers and back up to the chart. */
export const route: readonly { layer: Layer; at: Point }[] = [
  { layer: 'frontend', at: [82, 12, 36] },
  { layer: 'backend', at: [82, 14, 36] },
  { layer: 'backend', at: [82, 14, 20] },
  { layer: 'backend', at: [82, 4, 20] },
  { layer: 'backend', at: [82, 4, -1] },
  { layer: 'backend', at: [29, 4, -1] },
  { layer: 'backend', at: [29, 32, -1] },
  { layer: 'backend', at: [0, 38, -1] },
  { layer: 'databases', at: [0, 10, 28] },
  { layer: 'databases', at: [30, 10, 28] },
  { layer: 'databases', at: [30, 50, 27] },
  { layer: 'databases', at: [66, 50, 26] },
  { layer: 'cloud', at: [78, 20, 46] },
  { layer: 'cloud', at: [-78, 20, 46] },
  { layer: 'frontend', at: [-57, 6, 56] },
  { layer: 'frontend', at: [28, 6, 56] },
];
