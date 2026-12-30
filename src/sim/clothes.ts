// What players look like: the colours of shirt, trousers and hair. Both sides use it: the browser draws them, the server checks and keeps them.
export type RGB = readonly [number, number, number];
/** Places in the lists below. Stored: only ever add colours at the end. */
export type Clothes = readonly [shirt: number, trousers: number, hair: number];
export const SHIRTS: readonly (readonly [name: string, colour: RGB])[] = [
  ['Red', [.78, .25, .22]], ['Blue', [.2, .45, .75]], ['Green', [.3, .6, .32]], ['Yellow', [.88, .62, .2]], ['Purple', [.5, .32, .68]], ['Teal', [.2, .62, .62]], ['Pink', [.85, .45, .6]], ['Grey', [.55, .58, .62]],
  ['White', [.9, .9, .87]], ['Black', [.17, .17, .2]], ['Brown', [.46, .31, .2]], ['Lime', [.62, .78, .26]]];
export const TROUSERS: readonly (readonly [name: string, colour: RGB])[] = [
  ['Dark blue', [.22, .26, .4]], ['Brown', [.32, .27, .22]], ['Dark grey', [.25, .25, .27]], ['Olive', [.36, .4, .28]], ['Sand', [.68, .58, .42]], ['Light grey', [.6, .61, .63]], ['Dark red', [.45, .17, .17]], ['Dark green', [.15, .33, .25]]];
export const HAIRS: readonly (readonly [name: string, colour: RGB])[] = [
  ['Dark brown', [.2, .14, .1]], ['Brown', [.42, .27, .15]], ['Blond', [.72, .52, .26]], ['Black', [.12, .12, .14]], ['Red', [.55, .22, .12]], ['Grey', [.56, .56, .57]], ['White', [.88, .87, .83]], ['Blue', [.22, .4, .72]]];
export const WARDROBE = [['Shirt', SHIRTS], ['Trousers', TROUSERS], ['Hair', HAIRS]] as const;
/** What somebody wears who never chose: it comes from the name. */
export function usual(name: string): Clothes {
  let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h = (h ^ h >>> 13) >>> 0; return [(h >>> 6) % 8, (h >>> 10) % 4, (h >>> 3) % 5];
}
export const isClothes = (v: unknown): v is Clothes => Array.isArray(v) && v.length === 3 && v.every((q, i) => Number.isInteger(q) && q >= 0 && q < WARDROBE[i][1].length);
