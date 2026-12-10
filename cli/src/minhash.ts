// Near-duplicate detection: MinHash signatures over word-token shingles, an LSH index that
// finds candidates without comparing every pair, and an exact Jaccard check of each
// candidate's shingle set, so the verdict never rests on the estimate. Deterministic: fixed
// seeds, and ties go to the record kept first, so the same inputs always give the same verdicts.

/** Hashes per signature. They only pick candidates: verdicts use the exact shingle sets. */
export const PERMUTATIONS = 128;
/** BANDS * ROWS === PERMUTATIONS. Two files become candidates when one band matches exactly. */
const BANDS = 16;
const ROWS = 8;
/** Tokens per shingle. */
const SHINGLE = 5;
/** Fewer tokens than this gives too few shingles for a meaningful estimate. */
export const MIN_TOKENS = 20;

const TOKEN = /[\p{L}\p{N}_]+/gu;

export type Signature = Uint32Array;

/** What the index keeps per record: the signature for LSH, the shingle set for the exact check. */
export interface Fingerprint {
  readonly signature: Signature;
  /** Distinct 32-bit shingle hashes, sorted ascending. */
  readonly shingles: Uint32Array;
}

/** One 32-bit seed per permutation, from splitmix32 with a fixed start, so every run agrees. */
const SEEDS: Uint32Array = (() => {
  const seeds = new Uint32Array(PERMUTATIONS);
  let state = 0x9e3779b9;
  for (let i = 0; i < PERMUTATIONS; i++) {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    seeds[i] = (z ^ (z >>> 16)) >>> 0;
  }
  return seeds;
})();

/** murmur3's finalizer: a cheap 32-bit mix with full avalanche. */
function fmix32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** FNV-1a over UTF-16 code units. */
function hashToken(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) h = Math.imul(h ^ token.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Lowercased word tokens, so formatting, punctuation and comment markers do not change the
 * fingerprint. Null when the file has fewer than MIN_TOKENS tokens.
 */
export function fingerprint(content: string): Fingerprint | null {
  const tokens: number[] = [];
  for (const match of content.toLowerCase().matchAll(TOKEN)) tokens.push(hashToken(match[0]));
  if (tokens.length < MIN_TOKENS) return null;

  const all = new Uint32Array(tokens.length - SHINGLE + 1);
  for (let start = 0; start < all.length; start++) {
    let shingle = 0x811c9dc5;
    for (let k = 0; k < SHINGLE; k++) shingle = Math.imul(shingle ^ tokens[start + k]!, 0x01000193);
    all[start] = shingle >>> 0;
  }
  all.sort();
  let distinct = 0;
  for (let i = 0; i < all.length; i++) if (i === 0 || all[i] !== all[i - 1]) all[distinct++] = all[i]!;
  const shingles = all.slice(0, distinct);

  const signature = new Uint32Array(PERMUTATIONS).fill(0xffffffff);
  for (const shingle of shingles) {
    for (let p = 0; p < PERMUTATIONS; p++) {
      const value = fmix32(shingle ^ SEEDS[p]!);
      if (value < signature[p]!) signature[p] = value;
    }
  }
  return { signature, shingles };
}

/** |A ∩ B| / |A ∪ B| of two sorted distinct shingle sets, by one merge pass. */
export function exactJaccard(a: Uint32Array, b: Uint32Array): number {
  let i = 0;
  let j = 0;
  let shared = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      shared++;
      i++;
      j++;
    } else if (a[i]! < b[j]!) {
      i++;
    } else {
      j++;
    }
  }
  const union = a.length + b.length - shared;
  return union === 0 ? 0 : shared / union;
}

/** Share of positions where the two signatures agree: an unbiased estimate of Jaccard similarity. */
export function estimateJaccard(a: Signature, b: Signature): number {
  let equal = 0;
  for (let i = 0; i < PERMUTATIONS; i++) if (a[i] === b[i]) equal++;
  return equal / PERMUTATIONS;
}

function bandKey(signature: Signature, band: number): number {
  let h = 0x811c9dc5;
  for (let r = band * ROWS; r < (band + 1) * ROWS; r++) h = Math.imul(h ^ signature[r]!, 0x01000193);
  return h >>> 0;
}

/**
 * Kept records, bucketed by signature band. With 16 bands of 8 rows, a pair at similarity
 * 0.85 becomes a candidate 99% of the time, 0.75 about 81%, and 0.5 under 7%. Each candidate
 * is then scored by exact Jaccard. Memory is 4 bytes per distinct shingle of each indexed
 * record, plus about 0.1 KiB of bucket entries.
 */
export class NearDuplicateIndex<Id> {
  private readonly ids: Id[] = [];
  private readonly shingleSets: Uint32Array[] = [];
  private readonly buckets: Map<number, number[]>[] = Array.from({ length: BANDS }, () => new Map());

  get size(): number {
    return this.ids.length;
  }

  /** Bytes held by indexed shingle sets, for reporting memory use. */
  get shingleBytes(): number {
    return this.shingleSets.reduce((sum, set) => sum + set.byteLength, 0);
  }

  add(print: Fingerprint, id: Id): void {
    const index = this.ids.length;
    this.ids.push(id);
    this.shingleSets.push(print.shingles);
    for (let band = 0; band < BANDS; band++) {
      const key = bandKey(print.signature, band);
      const bucket = this.buckets[band]!.get(key);
      if (bucket === undefined) this.buckets[band]!.set(key, [index]);
      else bucket.push(index);
    }
  }

  /** The LSH candidate with the highest exact Jaccard similarity; the earliest wins a tie. */
  nearest(print: Fingerprint): { readonly id: Id; readonly similarity: number } | null {
    const candidates = new Set<number>();
    for (let band = 0; band < BANDS; band++) {
      for (const index of this.buckets[band]!.get(bandKey(print.signature, band)) ?? []) candidates.add(index);
    }
    let best = -1;
    let bestSimilarity = -1;
    for (const index of candidates) {
      const similarity = exactJaccard(print.shingles, this.shingleSets[index]!);
      if (similarity > bestSimilarity || (similarity === bestSimilarity && index < best)) {
        best = index;
        bestSimilarity = similarity;
      }
    }
    return best < 0 ? null : { id: this.ids[best]!, similarity: bestSimilarity };
  }
}
