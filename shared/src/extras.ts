/**
 * Extras for Spidi, earned in the other Spidi games (github.com/defendeggu/spidi-kit). They only change the looks.
 * They are never part of a profile: the server keeps who wears what.
 */
export interface Extra {
  slot: 'hat' | 'skin';
  name: string;
}
export const EXTRAS: Readonly<Record<string, Extra>> = {
  'muster-insel': { slot: 'skin', name: 'Inselmuster' },
  'hut-stroh': { slot: 'hat', name: 'Strohhut' },
  'helm-rennfahrer': { slot: 'hat', name: 'Rennfahrerhelm' },
};
/** chosen extra per slot */
export type Extras = Partial<Record<Extra['slot'], string>>;

/** Favourite badge of the Spidi Hub: one emoji, chosen there. Undefined for anything else. */
export const parseEmblem = (v: unknown) =>
  typeof v === 'string' && v.length <= 16 && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(v) ? v : undefined;
