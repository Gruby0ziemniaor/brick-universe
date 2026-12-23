/** What people really type: Polish with its own letters, "without", "from red to blue", names made of two words, old part numbers. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { build } from '../../../src/core/ai/build.ts';
import { modifyPlan, planOffline } from '../../../src/core/ai/plan.ts';
import { understand } from '../../../src/core/manager/intent.ts';
import { importLdr } from '../../../src/core/model/ldraw-io.ts';
import { library } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const tool = (t: string, plan = true) =>
  understand(t, { parts: 100, plan })
    .map(x => x.tool)
    .join();
/** all wrong answers at once, so that one run shows the whole extent */
const wrong = <T>(l: [string, T][], got: (t: string) => T) =>
  l.filter(([t, want]) => got(t) !== want).map(([t, want]) => `"${t}" gives ${JSON.stringify(got(t))}, expected ${JSON.stringify(want)}`);
/** the wrong answers stand in the message, vitest itself would shorten the list */
const none = (l: string[]) => expect(l.length, l.join('; ')).toBe(0);

describe('AI manager (offline), everyday sentences', () => {
  it('[MAN-06] Polish orders that begin or end with a Polish letter are understood like the English ones', () => {
    // the README and the roadmap promise Polish; each pair is the same order
    const pairs: [string, string][] = [
      ['Change the colour to blue', 'Zmień kolor na niebieski'],
      ['Remove the chimney', 'Usuń komin'],
      ['Remove the loose bricks', 'Usuń luźne klocki'],
      ['Remove the overlapping bricks', 'Usuń nakładające się klocki'],
      ['I want to build a castle', 'Chcę zbudować zamek'],
      ['Can you build a castle', 'Czy możesz zbudować zamek'],
      ['What is the price?', 'Podaj cenę'],
      ['Hit it with a wrecking ball', 'Uderz kulą'],
    ];
    none(pairs.filter(([en]) => !tool(en)).map(p => p[0]));
    none(
      wrong(
        pairs.map(([en, pl]) => [pl, tool(en)]),
        tool,
      ),
    );
  });
  it('[MAN-07] questions about weight, number of parts and size are understood in both languages', () => {
    none(
      wrong(
        [
          ['How much does it weigh?', 'project_status'],
          ['How many parts does it have?', 'project_status'],
          ['How tall is it?', 'project_status'],
          ['Ile to waży?', 'project_status'],
          ['Ile waży ten model?', 'project_status'],
          ['Ile ma części?', 'project_status'],
          ['Jak wysoki jest?', 'project_status'],
          ['Jak ciężki jest?', 'project_status'],
          ['Is it stable?', 'check_model'],
          ['Czy jest stabilny?', 'check_model'],
        ],
        tool,
      ),
    );
  });
  it('[MAN-08] "from red to blue" ends in blue, not in red', () => {
    const red = planOffline('red car', 7);
    expect(red.colors.main).toBe(4);
    const main = (t: string) => modifyPlan(red, t).plan.colors.main;
    none(
      wrong(
        [
          ['make it blue', 1],
          ['change red to blue', 1],
          ['change the colour from red to blue', 1],
          ['paint the red parts black', 0],
          ['zmien czerwony na niebieski', 1],
        ],
        main,
      ),
    );
  });
});

describe('AI builder, everyday wishes', () => {
  it('[AIC-12] Polish colours and sizes are used like the English ones', () => {
    const c = (t: string) => planOffline(t).colors.main;
    const s = (t: string) => planOffline(t).size;
    none([
      ...wrong(
        [
          ['yellow car', 14],
          ['czerwony samochód', 4],
          ['zielony samochód', 2],
          ['żółty samochód', 14],
          ['żółta koparka', 14],
          ['żółty dom', 14],
        ],
        c,
      ),
      ...wrong(
        [
          ['small boat', 0.75],
          ['mała łódź', 0.75],
          ['małą łódź', 0.75],
          ['large truck', 1.2],
          ['duża ciężarówka', 1.2],
          ['dużą ciężarówkę', 1.2],
        ],
        s,
      ),
    ]);
  });
  it('[AIC-13] "without a spoiler" and "without a chimney" are respected', async () => {
    const f = (t: string) => planOffline(t).features.join();
    none(
      wrong(
        [
          ['red car with a spoiler', 'spoiler'],
          ['red car without a spoiler', ''],
          ['red car, no spoiler', ''],
          ['czerwony samochód bez spoilera', ''],
          ['house without a chimney', ''],
        ],
        f,
      ),
    );
    const n = async (t: string) => (await build(L, planOffline(t, 42), {})).items.length;
    expect(await n('red car without a spoiler'), 'parts of a car without a spoiler, like a plain car').toBe(await n('red car'));
  });
  it('[AIC-14] a subject of two words is not taken for another one', () => {
    const k = (t: string) => {
      const p = planOffline(t);
      return p.limits.some(l => /did not recognise/.test(l)) ? 'says it does not know' : p.kind;
    };
    none(
      wrong(
        [
          ['bus', 'truck'],
          ['school bus', 'truck'],
          ['firefighter truck', 'truck'],
          ['crane', 'crane'],
          ['tower crane', 'crane'],
          ['castle', 'castle'],
          ['I am building a castle', 'castle'],
          ['warship', 'ship'],
          ['battleship', 'ship'],
        ],
        k,
      ),
    );
  });
  it('[AIC-15] the number of floors is understood in both languages', () => {
    none(
      wrong(
        [
          ['house with two floors', 2],
          ['house with 5 floors', 5],
          ['dom trzy piętra', 3],
          ['dom z dwoma piętrami', 2],
          ['dom dwa piętra', 2],
          ['dom cztery piętra', 4],
          ['dom 5 pięter', 5],
        ],
        t => planOffline(t).floors,
      ),
    );
  });
});

describe('old part numbers and foreign files', () => {
  it('[LIB-11] a part is found under its old number too', () => {
    // these numbers stand in older instructions and shops; the import already knows them
    const old = Object.keys(L.alias).filter(a => {
      const c = L.resolve(a);
      return c && !L.byId.get(c)!.hidden;
    });
    expect(old.length).toBeGreaterThan(100);
    const lost = old.filter(a => !L.search(a).some(r => r.id === L.resolve(a)));
    expect(lost.length, `old numbers without a result, for example ${lost.slice(0, 6).map(a => `${a} (now ${L.resolve(a)})`)}`).toBe(0);
  });
  const LINE = '1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat';
  it('[IOX-09] the name of an LDraw model comes from its title lines, never from an order for the viewer', () => {
    const name = (t: string) => importLdr(t, L).name;
    none(
      wrong(
        [
          [`0 Cool car\n0 Name: car.ldr\n${LINE}`, 'Cool car'],
          [`0 Name: Cool car.ldr\n0 Author: Me\n${LINE}`, 'Cool car'],
          [`${LINE}\n0 ROTSTEP 0 0 0\n`, 'Imported model'],
          [`0 CLEAR\n${LINE}`, 'Imported model'],
        ],
        name,
      ),
    );
  });
  it('[IOX-10] line ends of every system can be read, and a part squeezed to nothing is not taken in', () => {
    const n = (t: string) => importLdr(t, L).bricks.length;
    expect(n(`0 a\n${LINE}\n`), 'Linux').toBe(1);
    expect(n(`0 a\r\n${LINE}\r\n`), 'Windows').toBe(1);
    expect.soft(n(`0 a\r${LINE}\r`), 'old Mac').toBe(1);
    expect.soft(n('0 a\n1 4 0 0 0 0 0 0 0 0 0 0 0 0 3001.dat\n'), 'a part of size zero').toBe(0);
  });
});
