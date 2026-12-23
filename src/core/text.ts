/** "1 part", "2 parts", "1,250 parts" */
export const count = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;
