/** Draws the layers as SVG at build time: what everyone sees before, or without, the live model. */
import type { Layer } from '../site';
import { flatten, path, project, upright, type Point } from './axonometry';
import { gap, guideCorners, parts, slab, type Part } from './stack';

type Bounds = { min: Point; max: Point };

function bounds(part: Part): Bounds {
  if (part.kind === 'stroke') {
    const axis = (i: 0 | 1 | 2) => part.points.map((point) => point[i]);
    return {
      min: [Math.min(...axis(0)), Math.min(...axis(1)), Math.min(...axis(2))],
      max: [Math.max(...axis(0)), Math.max(...axis(1)), Math.max(...axis(2))],
    };
  }
  const [x, y, z] = part.at;
  const [w, h, d] =
    part.kind === 'box' ? part.size : [2 * part.radius, part.height, 2 * part.radius];
  return { min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2] };
}

/** True when `a` can be painted before `b`: the reader looks from the right, above and in front. */
const isBehind = (a: Bounds, b: Bounds) =>
  ([0, 1, 2] as const).some((axis) => a.max[axis] <= b.min[axis]);

/** Orders the parts so that each one is painted after everything it hides. */
function backToFront(list: readonly Part[]): Part[] {
  const left = list.map((part) => ({ part, box: bounds(part) }));
  const sorted: Part[] = [];
  while (left.length) {
    const next = left.findIndex(({ box }, i) =>
      left.every((other, j) => i === j || isBehind(box, other.box) || !isBehind(other.box, box)),
    );
    sorted.push(left.splice(Math.max(next, 0), 1)[0]!.part);
  }
  return sorted;
}

const face = (kind: string, points: Point[]) => `<path class="${kind}" d="${path(points)}"/>`;

function drawBox([x, y, z]: Point, [w, h, d]: Point, lit = false): string {
  const [l, r, b, f, t] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h];
  const kinds = lit ? ['at', 'af', 'as'] : ['t', 'f', 's'];
  return (
    face(kinds[1]!, [[l, t, f], [r, t, f], [r, y, f], [l, y, f]]) +
    face(kinds[2]!, [[r, t, f], [r, t, b], [r, y, b], [r, y, f]]) +
    face(kinds[0]!, [[l, t, b], [r, t, b], [r, t, f], [l, t, f]])
  );
}

function drawCylinder([x, y, z]: Point, radius: number, height: number, rings: readonly number[]) {
  const at = (level: number) => project([x, y + level, z]).map((n) => +n.toFixed(1)) as [number, number];
  const ry = +(radius * flatten).toFixed(1);
  const front = (level: number) => {
    const [cx, cy] = at(level);
    return `M${cx - radius} ${cy}a${radius} ${ry} 0 0 0 ${2 * radius} 0`;
  };
  const [cx, top] = at(height);
  return (
    `<path class="c" d="${front(0)}v${(-height * upright).toFixed(1)}h${-2 * radius}z"/>` +
    rings.map((ring) => `<path class="l" d="${front(ring)}"/>`).join('') +
    `<ellipse class="t" cx="${cx}" cy="${top}" rx="${radius}" ry="${ry}"/>`
  );
}

/** One layer, with the origin at the centre of its slab. */
export function drawLayer(layer: Layer): string {
  const [x, y, z] = [slab.width / 2, -slab.height, slab.depth / 2];
  const front: Point[] = [[-x, 0, z], [x, 0, z], [x, y, z], [-x, y, z]];
  const side: Point[] = [[x, 0, z], [x, 0, -z], [x, y, -z], [x, y, z]];
  const cut = (points: Point[], axis: 'x' | 'z') =>
    `${face('t', points)}<path class="cut" fill="url(#cut-${layer}-${axis})" d="${path(points)}"/>`;

  return (
    cut(front, 'z') +
    cut(side, 'x') +
    face('t', [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]]) +
    backToFront(parts[layer])
      .map((part) => {
        if (part.kind === 'stroke') return `<path class="l" d="${path(part.points, false)}"/>`;
        if (part.kind === 'box') return drawBox(part.at, part.size, part.role === 'button');
        return drawCylinder(part.at, part.radius, part.height, part.rings ?? []);
      })
      .join('')
  );
}

/** Dashed lines that join the corners of one slab with those of the slab below. */
export function drawGuides(): string {
  return guideCorners
    .map(([x, z]) => {
      const [sx, sy] = project([x, -slab.height, z]);
      const end = project([x, 0, z])[1] + gap;
      return `<path class="guide" d="M${sx.toFixed(1)} ${sy.toFixed(1)}V${end.toFixed(1)}"/>`;
    })
    .join('');
}
