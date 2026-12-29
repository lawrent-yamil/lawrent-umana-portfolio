/** Weekly sales of the 24 products of the demo, and what the model expects for the next weeks. */
import demand from '../data/demand.json';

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

const days = 24 * 60 * 60 * 1000;
export const dateOf = (week: number) => new Date(firstWeek + week * 7 * days);
/** Weeks from the first one to a date, with decimals. */
export const weekOf = (date: number) => (date - firstWeek) / (7 * days);
