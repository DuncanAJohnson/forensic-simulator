/**
 * A small seeded random number generator (mulberry32).
 *
 * Every print is rebuilt from a seed, so the same seed must give the same
 * numbers in every browser, forever. Math.random can't promise that, so prints
 * use this instead. Changing this file changes every print ever shared.
 */
export type Random = () => number;

export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number between min and max. */
export function between(random: Random, min: number, max: number): number {
  return min + random() * (max - min);
}

/** A fresh seed for a new print. */
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}
