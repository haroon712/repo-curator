// A DatasetSink that writes nothing. It keeps each outcome's metadata and a snippet in
// memory, so `repocurator ui` can show exactly what a scrape with the same plan would keep.

import type { DatasetSink } from "./curate.ts";
import type { DatasetRecord, Manifest, OutputFormat, OutputSummary, RepoResult, SkipEntry } from "./dataset.ts";
import { sha256Utf8 } from "./text.ts";
import type { RelPath } from "./types.ts";

export const SNIPPET_BYTES = 2048;

export interface PreviewFile {
  readonly path: RelPath;
  readonly language: string | null;
  readonly size_bytes: number;
  readonly lines: number;
  /** The longest prefix of `content` that fits in SNIPPET_BYTES of UTF-8 without splitting a character. */
  readonly snippet: string;
}

export type PreviewSkip = Omit<SkipEntry, "repo">;

export interface PreviewRepo {
  readonly result: RepoResult;
  readonly kept: readonly PreviewFile[];
  readonly skipped: readonly PreviewSkip[];
}

export interface PreviewSink extends DatasetSink {
  /**
   * Pairs each result with its own outcomes. Repos are curated one at a time and an ok repo
   * produces exactly `entries` outcomes, so the stream splits by count. Splitting by slug
   * would merge `owner/name` and `owner/name@ref`.
   */
  repos(results: readonly RepoResult[]): PreviewRepo[];
}

type Outcome = { readonly kept: PreviewFile } | { readonly skipped: PreviewSkip };

export function createPreviewSink(format: OutputFormat): PreviewSink {
  let outcomes: Outcome[] = [];
  return {
    append: async (record: DatasetRecord) => void outcomes.push({ kept: previewFile(record) }),
    noteSkip: async ({ repo: _, ...skip }: SkipEntry) => void outcomes.push({ skipped: skip }),
    // Nothing was written, so the output is exactly that of an empty dataset.
    commit: async (finalize: (output: OutputSummary) => Manifest) =>
      finalize({ format, shards: [], skip_ledger: null, dataset_digest: sha256Utf8("") }),
    abort: async () => void (outcomes = []),
    repos(results) {
      let next = 0;
      return results.map((result) => {
        const own = result.status === "ok" ? outcomes.slice(next, (next += result.entries)) : [];
        return {
          result,
          kept: own.flatMap((o) => ("kept" in o ? [o.kept] : [])),
          skipped: own.flatMap((o) => ("skipped" in o ? [o.skipped] : [])),
        };
      });
    },
  };
}

function previewFile(record: DatasetRecord): PreviewFile {
  const { read } = new TextEncoder().encodeInto(record.content, new Uint8Array(SNIPPET_BYTES));
  return { path: record.path, language: record.language, size_bytes: record.size_bytes, lines: record.lines, snippet: record.content.slice(0, read) };
}
