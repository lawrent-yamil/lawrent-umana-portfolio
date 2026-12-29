/**
 * Two years of weekly sales as a landscape: one ridge per product, one step per week. Units are
 * pixels at scale 1 and the origin is the middle of the ground.
 */
import type { Point } from './axonometry';
import { categories, products, sold, units, weekOf, weeks } from './demand';

export const view = { azimuth: (-36 * Math.PI) / 180, elevation: (36 * Math.PI) / 180 } as const;

/** Area of the drawing around the origin. */
export const sheet = { x: -280, y: -200, width: 560, height: 372 } as const;

/** Room for the ridges, and the slab they stand on. */
export const ground = { width: 430, depth: 290, height: 66 } as const;
export const plate = { width: 454, depth: 314, height: 18 } as const;

/** Average of a week and the three before it: the shape of the season without the noise. */
const calm = products.map((product) =>
  Array.from({ length: weeks }, (_, week) => {
    const from = Math.max(week - 3, 0);
    let sum = 0;
    for (let i = from; i <= week; i++) sum += units(product, i);
    return sum / (week - from + 1);
  }),
);

/** Height of each ridge in each week, from 0 to 1 of its own highest point. */
export const relief = calm.map((series) => {
  const peak = Math.max(...series);
  return series.map((value) => value / peak);
});

export const across = (week: number) => (week / (weeks - 1) - 0.5) * ground.width;

/** Ridges are closer together inside a category than between two of them. */
const gap = 1.9;
const places = products.map((product, i) => i + (gap - 1) * categories.indexOf(product.category));
const last = places.at(-1)!;
export const depths = places.map((place) => (place / last - 0.5) * ground.depth);

/** Top of a ridge between two weeks, both included. */
export const ridge = (index: number, from: number, to: number): Point[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const week = from + i;
    return [across(week), relief[index]![week]! * ground.height, depths[index]!];
  });

/** Where the names go: at the end of each category, and under the middle of each year. */
export const categorySpots = categories.map((category): Point => {
  const rows = depths.filter((_, i) => products[i]!.category === category);
  return [plate.width / 2, -plate.height, (rows[0]! + rows.at(-1)!) / 2];
});

export const years = [2025, 2026] as const;
export const yearStarts = years.map((year) => Math.max(weekOf(Date.UTC(year)), 0));
export const yearSpots = yearStarts.map((start, i): Point => {
  const end = Math.min(yearStarts[i + 1] ?? sold, sold);
  return [across((start + end) / 2), -plate.height, plate.depth / 2];
});
