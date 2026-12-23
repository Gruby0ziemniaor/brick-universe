/**
 * Derives missing stud sockets from geometry for parts whose connection metadata lacks an underside.
 * A socket is accepted only where the voxelised solid shows a stud-sized cavity, on the 8 mm grid,
 * that walls or tubes actually grip from several sides.
 */
import type { Connector } from './ldraw-geometry.ts';
import type { Solid } from './solid.ts';

const CATS =
  /^(Brick|Plate|Tile|Slope|Arch|Wedge|Panel|Cylinder|Cone|Dish|Window|Door|Windscreen|Turntable|Hinge|Bracket|Wing|Baseplate|Technic|Tail|Fence|Support|Train|Vehicle|Car|Boat|Glass|Plant|Bar|Container|Tap|Roadsign|Cockpit|Homemaker|Gate|Staircase|Ladder|Cupboard|Propeller|Magnet|Crane|Wheel|Electric|Boat|Tipper|Excavator)/;

export function inferSockets(cat: string, con: Connector[], bd: number[], s: Solid): Connector[] {
  if (!CATS.test(cat) || con.some(c => c.g === 'F' && c.k === 'c')) return [];
  const solid = (x: number, y: number, z: number) => {
    const i = Math.floor((x - s.o[0]) / s.h[0]),
      j = Math.floor((y - s.o[1]) / s.h[1]),
      k = Math.floor((z - s.o[2]) / s.h[2]);
    return i >= 0 && j >= 0 && k >= 0 && i < s.n[0] && j < s.n[1] && k < s.n[2] && s.bits[(i * s.n[1] + j) * s.n[2] + k] === 1;
  };
  const nx = Math.round((bd[3] - bd[0]) / 20),
    nz = Math.round((bd[5] - bd[2]) / 20);
  if (nx < 1 || nz < 1 || nx * nz > 2400) return [];
  // the stud grid is taken from the part's own studs when it has any, else centred on the body
  const st = con.find(c => c.g === 'M' && c.k === 'c' && c.len <= 5 && c.a[1] < -0.99);
  const cx = st ? st.p[0] : (bd[0] + bd[3]) / 2 - (nx % 2 ? 0 : 10),
    cz = st ? st.p[2] : (bd[2] + bd[5]) / 2 - (nz % 2 ? 0 : 10);
  const x0 = cx + Math.ceil((bd[0] - cx) / 20) * 20,
    z0 = cz + Math.ceil((bd[2] - cz) / 20) * 20;
  const y = bd[4];
  const out: Connector[] = [];
  for (let x = x0; x < bd[3]; x += 20)
    for (let z = z0; z < bd[5]; z += 20) {
      let ok = true;
      for (const d of [1, 3])
        for (const r of [0, 3, 4.6])
          for (let a = 0; a < 8 && ok; a++)
            if (solid(x + r * Math.cos((a * Math.PI) / 4 + 0.2), y - d, z + r * Math.sin((a * Math.PI) / 4 + 0.2))) ok = false;
      if (!ok) continue;
      const hit: boolean[] = [];
      for (let a = 0; a < 24; a++) {
        const t = (a * Math.PI) / 12;
        hit.push([6.6, 7.6].some(r => solid(x + r * Math.cos(t), y - 2, z + r * Math.sin(t))));
      }
      const n = hit.filter(Boolean).length;
      let gap = 0,
        run = 0;
      for (let a = 0; a < 48; a++) {
        run = hit[a % 24] ? 0 : run + 1;
        gap = Math.max(gap, run);
      }
      if (n < 4 || gap > 13) continue;
      out.push({
        k: 'c',
        g: 'F',
        p: [Math.round(x * 100) / 100, y, Math.round(z * 100) / 100],
        a: [0, -1, 0],
        x: [1, 0, 0],
        s: [['R', 6, 4]],
        len: 4,
        caps: 'one',
        id: 'derived',
      });
    }
  return out;
}
