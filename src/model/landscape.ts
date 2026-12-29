/**
 * Two years of weekly sales as a landscape: one ridge per product, one step per week. Units are
 * pixels at scale 1 and the origin is the middle of the ground.
 */
import demand from '../data/demand.json';
import type { Point } from './axonometry';

export const view = { azimuth: (-36 * Math.PI) / 180, elevation: (36 * Math.PI) / 180 } as const;

/** Area of the drawing around the origin. */
export const sheet = { x: -280, y: -200, width: 560, height: 372 } as const;

/** Room for the ridges, and the slab they stand on. */
export const ground = { width: 430, depth: 290, height: 66 } as const;
export const plate = { width: 454, depth: 314, height: 18 } as const;

export const categories = ['tools', 'electrical', 'paint', 'garden', 'plumbing'] as const;
export type Category = (typeof categories)[number];

export interface Product {
  name: string;
  category: Category;
  /** Units sold each week, and the units the model expects for the weeks that follow. */
  sold: number[];
  next: number[];
  /** Error on the 12 test weeks, as a percentage of the units sold: model and simple average. */
  model: number;
  average: number;
}

export const products = demand.products as Product[];
const firstWeek = Date.parse(demand.start);
export const sold = products[0]!.sold.length;
export const weeks = sold + products[0]!.next.length;

/** Units of a product in a week, sold or expected. */
export const units = ({ sold: past, next }: Product, week: number) =>
  week < past.length ? past[week]! : next[week - past.length]!;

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

const days = 24 * 60 * 60 * 1000;
export const dateOf = (week: number) => new Date(firstWeek + week * 7 * days);
/** Weeks from the first one to a date, with decimals. */
export const weekOf = (date: number) => (date - firstWeek) / (7 * days);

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
