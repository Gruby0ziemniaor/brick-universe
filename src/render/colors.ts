/** LDraw colour table and the render material for each plastic finish. */
import * as THREE from 'three';
import table from '../core/parts/colors.json' with { type: 'json' };
export interface ColorInfo {
  code: number;
  name: string;
  hex: string;
  edge: string;
  alpha?: number;
  finish?: string;
  lego?: number;
}
export const COLORS = table as ColorInfo[];
export const colorByCode = new Map(COLORS.map(c => [c.code, c]));
/** not a colour of any brick: a part shown only as a faint shape, to see what is behind it */
export const GHOST = -9;
export function colorInfo(code: number): ColorInfo {
  const c = colorByCode.get(code);
  if (c) return c;
  if (code === GHOST) return { code, name: 'Ghost', hex: '#8fa3b5', edge: '#8fa3b5', alpha: 0.02 };
  if (code >= 0x2000000) {
    const hex = '#' + (code & 0xffffff).toString(16).padStart(6, '0');
    return { code, name: 'Direct ' + hex, hex, edge: '#333333' };
  }
  return { ...colorByCode.get(7)!, code, name: 'Unknown colour ' + code };
}
/** colours offered in the palette: solid production colours first, then transparent, then special finishes */
export const PALETTE: { name: string; colors: ColorInfo[] }[] = (() => {
  const ok = COLORS.filter(c => ![16, 24].includes(c.code) && c.code < 10000 && c.lego);
  const solid = ok.filter(c => !c.alpha && !c.finish),
    trans = ok.filter(c => c.alpha && !c.finish),
    special = ok.filter(c => c.finish && c.finish !== 'RUBBER'),
    rubber = COLORS.filter(c => c.finish === 'RUBBER' && c.code < 10000);
  const hue = (c: ColorInfo) => {
    const h = { h: 0, s: 0, l: 0 };
    new THREE.Color(c.hex).getHSL(h);
    return h.s < 0.14 ? h.l - 2 : Math.round(h.h * 12) + h.l * 0.5;
  };
  const by = (l: ColorInfo[]) => [...l].sort((a, b) => hue(a) - hue(b));
  return [
    { name: 'Solid', colors: by(solid) },
    { name: 'Transparent', colors: by(trans) },
    { name: 'Metal & pearl', colors: by(special) },
    { name: 'Rubber', colors: by(rubber) },
  ];
})();

const cache = new Map<string, THREE.MeshStandardMaterial>();
export function brickMaterial(code: number, double = false): THREE.MeshStandardMaterial {
  const k = code + (double ? 'd' : '');
  let m = cache.get(k);
  if (m) return m;
  const c = colorInfo(code);
  m = new THREE.MeshStandardMaterial({
    color: c.hex,
    roughness: 0.34,
    metalness: 0,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 1,
  });
  if (c.finish === 'CHROME') {
    m.metalness = 1;
    m.roughness = 0.09;
  } else if (c.finish === 'METAL') {
    m.metalness = 0.85;
    m.roughness = 0.34;
  } else if (c.finish === 'PEARLESCENT') {
    m.metalness = 0.4;
    m.roughness = 0.36;
  } else if (c.finish === 'RUBBER') {
    m.roughness = 0.88;
    m.envMapIntensity = 0.5;
  }
  if (c.alpha) {
    m.transparent = true;
    m.opacity = code === GHOST ? 0.035 : Math.min(0.85, c.alpha + 0.08);
    m.roughness = 0.07;
    m.depthWrite = false;
    m.forceSinglePass = true;
    m.envMapIntensity = code === GHOST ? 0.2 : 1.6;
  }
  m.name = c.name;
  cache.set(k, m);
  return m;
}
const edgeCache = new Map<number, THREE.LineBasicMaterial>();
export function edgeMaterial(code: number) {
  let m = edgeCache.get(code);
  if (!m) {
    const c = colorInfo(code);
    const l = new THREE.Color(c.hex).getHSL({ h: 0, s: 0, l: 0 }).l;
    m = new THREE.LineBasicMaterial({
      color: code === GHOST ? c.edge : l < 0.18 ? '#6b747c' : '#10151a',
      transparent: true,
      opacity: code === GHOST ? 0.045 : l < 0.18 ? 0.5 : 0.42,
      depthWrite: false,
    });
    edgeCache.set(code, m);
  }
  return m;
}
