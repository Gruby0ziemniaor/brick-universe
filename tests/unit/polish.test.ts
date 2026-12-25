import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collect, missing } from '../../scripts/i18n.ts';
import { choose, digits, load, pluralPl, tr } from '../../src/app/i18n/i18n.ts';
import { PL, polish } from '../../src/app/i18n/pl.ts';
import { lib } from '../lib.ts';

const nb = (s: string) => s.replace(/\u00a0/g, ' ');
describe('Polish', () => {
  beforeEach(() => polish());
  afterEach(() => load('en'));
  it('knows every text of the program', async () => {
    expect((await missing()).map(x => x[0])).toEqual([]);
  });
  it('leaves no text half in English', () => {
    // credits and file headers, words for the language model, and texts that are joined from forms tested below
    const known =
      /LDraw Parts Library|^0 |never state|part\{1\}|part type\{1\}|^\{\d\} (fewer|not attached|in this design|from unofficial|to be pushed)|\{0\} no BrickLink|^Found in the library: \{0\}|Postage is not included\. Most|^I can work on the open project|^Four values/i;
    const half = [...collect().keys()].filter(en => {
      const words = (s: string) => s.replace(/\{\d+\}/g, ' § ').split(/\s+/);
      const w = words(en),
        pl = ` ${words(tr(en)).join(' ')} `;
      return w.some((_, i) => {
        const x = w.slice(i, i + 3);
        return x.length === 3 && x.every(y => /^[A-Za-z’'-]{2,}[,.:]?$/.test(y)) && pl.includes(` ${x.join(' ')} `);
      });
    });
    expect(half.filter(x => !known.test(x))).toEqual([]);
  });
  it('uses every translation that has a gap for something', () => {
    // a rule that is there but does not take hold: “Marked 2 parts:” stayed English
    const idle = PL.filter(([en]) => /\{\d+\}/.test(en) && /[A-Za-z]{3}/.test(en.replace(/\{\d+\}/g, '')))
      .flatMap(([en]) => ['2 parts', '7'].map(x => en.replace(/\{\d+\}/g, x)))
      .filter(x => tr(x) === x);
    expect(idle).toEqual([]);
  });
  it('has one translation for each text', () => {
    const m = new Map<string, string>();
    for (const [en, pl] of PL) {
      expect(m.get(en) ?? pl, en).toBe(pl);
      m.set(en, pl);
    }
  });
  it('picks the form that fits the number', () => {
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 102, 112, 1.5].map(pluralPl)).toEqual([0, 1, 1, 2, 2, 2, 2, 2, 1, 2, 1, 2, 1]);
    expect(tr('1 part')).toBe('1 część');
    expect(tr('3 pieces')).toBe('3 sztuki');
    expect(tr('12 pieces')).toBe('12 sztuk');
    expect(tr('Connects at 1 point')).toBe('Łączy się w 1 punkcie');
    expect(tr('Connects at 5 points')).toBe('Łączy się w 5 punktach');
  });
  it('writes numbers the Polish way', () => {
    expect(nb(digits('1,957 parts, 0.85 kg'))).toBe('1 957 parts, 0,85 kg');
    expect(digits('1.0.3')).toBe('1.0.3');
    expect(nb(tr('1,957 parts selected'))).toBe('Zaznaczono 1 957 części');
  });
  it('translates texts made of pieces', () => {
    const t = (en: string, pl: string) => expect(nb(tr(en))).toBe(pl);
    t('Off-road SUV is ready: 1,957 parts', 'Terenowy SUV: gotowe, 1 957 części');
    t('2 parts are not attached to the main build. The steps say so.', '2 części są poza główną budowlą. Kroki to zaznaczają.');
    t('1 part has to be pushed in between others.', '1 część trzeba wcisnąć między inne.');
    t(
      '5 pairs of parts overlap in this design and may not fit in reality.',
      '5 par części nachodzi na siebie w tym projekcie i w rzeczywistości mogą nie pasować.',
    );
    t('3 parts come from unofficial part files.', '3 części pochodzą z nieoficjalnych plików.');
    t('2 lots have fewer pieces on offer than you need.', '2 pozycje mają w ofercie mniej sztuk, niż potrzebujesz.');
    t(
      'Wanted list saved. 4 lots have no BrickLink colour and cannot be listed.',
      'Lista zakupów zapisana. 4 pozycji nie ma koloru BrickLink, więc ich tam nie ma.',
    );
    t('2 parts have no mirrored version and were left out', '2 części nie mają wersji lustrzanej, więc je pominięto');
    t(
      '2 part types are not in the database and cannot be shown: 9x, 9y',
      '2 rodzajów części nie ma w bazie, nie można ich pokazać: 9x, 9y',
    );
    t(
      '- Motor 1: 0.33 turns per motor turn, reversed, 120 rpm, up to 5.2 N·cm',
      '- Silnik 1: 0,33 obrotu na obrót silnika, odwrotnie, 120 obr./min, do 5,2 N·cm',
    );
    t('Undo Rotate', 'Cofnij: Obrót');
    t('Found in the library:', 'Znalezione w bibliotece:');
    t(
      'Estimated at €222.07 for 1,957 parts. This is an estimate from weight, kind and colour, not a shop offer. Postage is not included.',
      'Szacunkowo €222,07 za 1 957 części. To szacunek według wagi, rodzaju i koloru, a nie oferta sklepu. Bez kosztów wysyłki.',
    );
    t(
      'About €9.50 for 3 parts. 2 lots use your own prices or offers that were read; the rest are estimates. Postage is not included.',
      'Około €9,50 za 3 części. 2 pozycje mają Twoje ceny albo odczytane oferty, reszta to szacunek. Bez kosztów wysyłki.',
    );
    t('4 cm from the wall', '4 cm od ściany');
    t('1.5 m to the blocks', '1,5 m do bloków');
  });
  it('names the parts and colours in the lines of a list', () => {
    const t = (en: string, pl: string) => expect(nb(tr(en))).toBe(pl);
    t('- 1,203× Plate 1 x 1, Dark Green (3024)', '- 1 203× Płytka 1 x 1, ciemny zielony (3024)');
    t('2× Technic Bush: €0.10', '2× Tulejka Technic: €0,10');
    t(
      '1× Electric Power Functions Rechargeable Battery Box (Complete), Dark Bluish Grey: €29.40',
      '1× Power Functions: akumulator (kompletny), ciemny niebieskawoszary: €29,40',
    );
    t('Winch (6)', 'Wciągarka (6)');
    t('drive (W / S)', 'napęd (W / S)');
  });
  it('leaves what it does not know as it is', () => {
    expect(tr('Zdzisław 3')).toBe('Zdzisław 3');
    expect(tr('Mój Tower projekt')).toBe('Mój Tower projekt');
    load('en');
    expect(tr('Settings')).toBe('Settings');
  });
  it('names parts and colours', () => {
    expect(tr('Brick 2 x 4')).toBe('Klocek 2 x 4');
    expect(tr('Technic Gear 24 Tooth')).toBe('Zębatka Technic 24 zębów');
    expect(tr('Dark Bluish Grey')).toBe('ciemny niebieskawoszary');
    expect(tr('Trans Clear')).toBe('przezroczysty bezbarwny');
  });
  it('follows the setting, then the computer', () => {
    expect(choose('auto', 'pl-PL')).toBe('pl');
    expect(choose('auto', 'de')).toBe('en');
    expect(choose('en', 'pl')).toBe('en');
    expect(choose('pl', 'en-US')).toBe('pl');
  });
});
describe('search in Polish', () => {
  it('finds the same parts as in English', async () => {
    const l = await lib();
    for (const [pl, en] of [
      ['klocek 2x4', 'brick 2x4'],
      ['płytka 1x2', 'plate 1x2'],
      ['zębatka 24', 'gear 24'],
      ['oś 5', 'axle 5'],
      ['amortyzator', 'shock absorber'],
      ['koło', 'wheel'],
      ['dyferencjał', 'differential'],
      ['belka 7', 'beam 7'],
    ]) {
      const a = l.search(pl, undefined, 5).map(r => r.id);
      expect(a.length, pl).toBeGreaterThan(0);
      expect(a, pl).toEqual(l.search(en, undefined, 5).map(r => r.id));
    }
  });
  it('translates answers that are put together from several sentences', () => {
    polish();
    const say: [string, string][] = [
      ['- Parts: at most 1,500. Not met. Now: 2,024', '- Części: najwyżej 1\u00a0500. Niespełnione. Teraz: 2\u00a0024'],
      [
        'The weight is well shared. Front wheels 44%, rear wheels 56%. Left side 50%, right side 50%.',
        'Masa jest dobrze rozłożona. Koła przednie 44%, tylne 56%. Strona lewa 50%, prawa 50%.',
      ],
      [
        'Use 122 longer parts instead of 277 short ones. Fewer parts and fewer joints make the model stiffer and quicker to build. The shape and the colours stay the same.',
        'Połącz krótkie części w dłuższe: 122 zamiast 277. Mniej części i mniej połączeń to sztywniejszy model i krótsza budowa. Kształt i kolory zostają takie same.',
      ],
      ['Bodywork, lower part: 940 g', 'Karoseria, część dolna: 940 g'],
    ];
    for (const [en, pl] of say) expect(tr(en)).toBe(pl);
  });
});
