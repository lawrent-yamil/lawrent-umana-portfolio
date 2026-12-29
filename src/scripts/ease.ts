/** How the live drawings move from one number to another. */
export const clamp = (n: number, min = 0, max = 1) => Math.min(Math.max(n, min), max);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** From 0 to 1 while `n` goes from one number to the other, slower at both ends. */
export const ramp = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
