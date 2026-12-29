/**
 * Axonometric projection shared by the drawings made at build time (SVG) and the live models
 * (Three.js), so that one can take the place of the other without a jump.
 *
 * Axes: x to the right, y up, z towards the reader. A drawing is first turned around y (azimuth)
 * and then tilted around x (elevation).
 */
export type Point = readonly [x: number, y: number, z: number];

export const AZIMUTH = (-40 * Math.PI) / 180;
export const ELEVATION = (30 * Math.PI) / 180;

/** Turns points in space into positions on the page, with y down as in SVG. */
export function projection(azimuth: number, elevation: number) {
  const [cosA, sinA] = [Math.cos(azimuth), Math.sin(azimuth)];
  const [cosE, sinE] = [Math.cos(elevation), Math.sin(elevation)];
  return ([x, y, z]: Point): [number, number] => {
    const depth = z * cosA - x * sinA;
    return [x * cosA + z * sinA, depth * sinE - y * cosE];
  };
}

export const project = projection(AZIMUTH, ELEVATION);

/** SVG path through some points, in steps of a tenth of a unit from one to the next. */
export function path(points: readonly Point[], close = true, view = project): string {
  let [left, top] = [0, 0];
  const steps = points.map((point) => {
    const [x, y] = view(point).map((n) => Math.round(n * 10)) as [number, number];
    const step = `${(x - left) / 10} ${(y - top) / 10}`;
    [left, top] = [x, y];
    return step;
  });
  return `M${steps[0]}l${steps.slice(1).join(' ')}${close ? 'z' : ''}`;
}

/** Matrices that lay a flat SVG pattern on the two upright faces that the reader sees. */
export function faceMatrices(azimuth: number, elevation: number) {
  const [cosA, sinA] = [Math.cos(azimuth), Math.sin(azimuth)];
  const [cosE, sinE] = [Math.cos(elevation), Math.sin(elevation)];
  const matrix = (...values: number[]) => values.map((n) => n.toFixed(4)).join(' ');
  return {
    z: matrix(cosA, -sinA * sinE, 0, cosE, 0, 0),
    x: matrix(-sinA, -cosA * sinE, 0, cosE, 0, 0),
  };
}

/** A circle on a level plane is seen as an ellipse this flat. */
export const flatten = Math.sin(ELEVATION);
export const upright = Math.cos(ELEVATION);
