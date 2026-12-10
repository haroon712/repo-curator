// Near-duplicate detection: MinHash signatures over word-token shingles, and an LSH index
// that finds candidates without comparing every pair. Deterministic: fixed seeds, and ties
// go to the record kept first, so the same inputs always give the same verdicts.

/** Hashes per signature. The similarity estimate's standard error is about 0.03 near 0.85. */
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
export function minhashSignature(content: string): Signature | null {
  const tokens: number[] = [];
  for (const match of content.toLowerCase().matchAll(TOKEN)) tokens.push(hashToken(match[0]));
  if (tokens.length < MIN_TOKENS) return null;

  const signature = new Uint32Array(PERMUTATIONS).fill(0xffffffff);
  for (let start = 0; start + SHINGLE <= tokens.length; start++) {
    let shingle = 0x811c9dc5;
    for (let k = 0; k < SHINGLE; k++) shingle = Math.imul(shingle ^ tokens[start + k]!, 0x01000193);
    for (let p = 0; p < PERMUTATIONS; p++) {
      const value = fmix32(shingle ^ SEEDS[p]!);
      if (value < signature[p]!) signature[p] = value;
    }
  }
  return signature;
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
 * Signatures of kept records, bucketed by band. With 16 bands of 8 rows, a pair at
 * similarity 0.85 becomes a candidate 99% of the time, 0.75 about 81%, and 0.5 under 7%.
 * Memory is about 0.6 KiB per indexed record.
 */
export class NearDuplicateIndex<Id> {
  private readonly ids: Id[] = [];
  private readonly signatures: Signature[] = [];
  private readonly buckets: Map<number, number[]>[] = Array.from({ length: BANDS }, () => new Map());

  get size(): number {
    return this.ids.length;
  }

  add(signature: Signature, id: Id): void {
    const index = this.ids.length;
    this.ids.push(id);
    this.signatures.push(signature);
    for (let band = 0; band < BANDS; band++) {
      const key = bandKey(signature, band);
      const bucket = this.buckets[band]!.get(key);
      if (bucket === undefined) this.buckets[band]!.set(key, [index]);
      else bucket.push(index);
    }
  }

  /** The most similar indexed signature among the LSH candidates; the earliest wins a tie. */
  nearest(signature: Signature): { readonly id: Id; readonly similarity: number } | null {
    const candidates = new Set<number>();
    for (let band = 0; band < BANDS; band++) {
      for (const index of this.buckets[band]!.get(bandKey(signature, band)) ?? []) candidates.add(index);
    }
    let best = -1;
    let bestSimilarity = -1;
    for (const index of candidates) {
      const similarity = estimateJaccard(signature, this.signatures[index]!);
      if (similarity > bestSimilarity || (similarity === bestSimilarity && index < best)) {
        best = index;
        bestSimilarity = similarity;
      }
    }
    return best < 0 ? null : { id: this.ids[best]!, similarity: bestSimilarity };
  }
}
