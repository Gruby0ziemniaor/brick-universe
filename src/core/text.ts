/** "1 part", "2 parts", "1,250 parts" */
export const count = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;
/** lower case without accents, so that "żółty" and "zolty" read the same */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
