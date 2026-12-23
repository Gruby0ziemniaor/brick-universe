/**
 * Offline price estimates. There is no price data in the parts database, so these are rough figures from
 * a part's weight, kind and colour. They are never mixed up with offers read from a shop: every price
 * carries its source.
 */
import type { PartDef } from '../parts/library.ts';
export type Currency = 'EUR' | 'PLN' | 'USD' | 'GBP' | 'CZK';
/** Fixed, approximate exchange rates, used for estimates only. */
export const RATE: Record<Currency, number> = { EUR: 1, PLN: 4.3, USD: 1.1, GBP: 0.86, CZK: 25 };
export const money = (v: number, c: Currency) =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency: c,
    minimumFractionDigits: 2,
    maximumFractionDigits: v > 0 && v < 0.1 ? 3 : 2,
  }).format(v);
const COMMON = new Set([0, 1, 2, 4, 14, 15, 19, 28, 70, 71, 72, 7, 8, 47, 256, 25, 36, 43, 46, 40]);
const FAIR = new Set([
  10, 27, 73, 272, 288, 320, 308, 484, 191, 212, 226, 321, 322, 323, 330, 378, 379, 92, 84, 78, 29, 5, 30, 31, 85, 26, 9, 6, 41, 34, 35, 33,
  57, 148, 297, 179, 324, 496,
]);
export type Rarity = 'common' | 'less common' | 'rare';
/** how easily a colour is found, by the number of parts usually sold in it (estimate) */
export function rarity(color: number): Rarity {
  return COMMON.has(color) ? 'common' : FAIR.has(color) ? 'less common' : 'rare';
}
const COLOUR: Record<Rarity, number> = { common: 1, 'less common': 1.5, rare: 3.2 };
/** estimated price of one new part, EUR */
export function estimate(def: PartDef, color: number): number {
  const n = def.name,
    r = def.role,
    m = def.mass;
  let v = 0.02 + 0.036 * m;
  if (r.motor) v = 9 + m * 0.25;
  else if (r.battery) v = 14 + m * 0.2;
  else if (/\b(Electric|Light Brick|Sensor|Hub)\b/.test(n) && m > 4) v = 6 + m * 0.2;
  else if (/Pneumatic/.test(n) && m > 0.4) v = 1.5 + m * 0.35;
  else if (/Shock Absorber/.test(n)) v = 0.9 + m * 0.1;
  else if (/Turntable/.test(n) && m > 3) v = 1.2 + m * 0.15;
  else if (/Baseplate/.test(n)) v = 1.5 + m * 0.11;
  else if (r.wheel) v = 0.06 + m * 0.055;
  else if (/Differential|Universal Joint|Steering/.test(n)) v = 0.35 + m * 0.12;
  else if (r.gear) v = 0.05 + m * 0.07;
  else if (/^Minifig|^Animal/.test(n)) v = 0.12 + m * 0.25;
  else if (/Window|Glass|Door|Windscreen|Panel|Canopy/.test(n)) v = 0.05 + m * 0.07;
  else if (/Panel|Hull|Boat|Track Rail|Rock/.test(n)) v = 0.1 + m * 0.08;
  else if (/Sticker/.test(n)) v = 2;
  if (/ with .*(Pattern|Print)/i.test(n)) v = v * 1.6 + 0.08;
  const finish = color === 383 || color === 334 || (color >= 60 && color <= 64);
  return Math.round(v * (r.motor || r.battery ? 1 : finish ? 14 : COLOUR[rarity(color)]) * 1000) / 1000;
}
