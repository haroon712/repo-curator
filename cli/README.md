# repocurator

`repocurator` turns public GitHub repositories into a dataset you can publish without cleaning it by hand. Every record carries the repo, commit, path, and SPDX license it came from. Named rules drop lockfiles, vendored code, build output, binaries, minified bundles, credentials, data files, embedded blobs, and exact and near duplicates. Every run writes a `manifest.json` that accounts for every file in every repo, plus a skip ledger that says why each dropped file was dropped.

## Requirements

- Node.js 22 or later
- `git` on your `PATH`

## Quickstart

```sh
cd cli
npm install
npm run build
node dist/main.js scrape sindresorhus/slugify -o dataset
```

The run prints progress to stderr and leaves this in `dataset/`:

```text
manifest.json
data-00000-16dd8c255176592b.jsonl
skipped-9ab72ede6c7d6593.jsonl
```

To put `repocurator` on your `PATH`, run `npm link` in `cli/`.

## Commands

### `repocurator scrape [repos...]`

Curates each repo into one dataset directory. A repo is `owner/name`, `owner/name@ref` for a branch or tag, or the same behind `https://github.com/`.

```sh
repocurator scrape sindresorhus/slugify
repocurator scrape expressjs/express@4.x tj/commander.js -o dataset
repocurator scrape --batch repos.txt --license mit,apache-2.0 -o dataset
repocurator scrape --batch repos.txt --disable config-dotfile,avg-line-length --max-file-bytes 2MiB
```

A batch file holds one repo per line. `#` starts a comment, and blank lines are ignored. Arguments and batch lines combine, arguments first. A repo listed twice is curated once.

```text
# repos.txt
sindresorhus/slugify
expressjs/express@4.x   # pinned to a branch
tj/commander.js@v12.1.0 # pinned to a tag
```

| Flag | Default | Meaning |
| --- | --- | --- |
| `-o, --output <dir>` | `./dataset` | Dataset directory. |
| `-f, --format <format>` | `jsonl` | `jsonl` or `txt`. |
| `--batch <file>` | | File with one repo per line. |
| `--license <spdx,...>` | | Admit only repos whose license is in this list, compared case-insensitively. |
| `--shard-size <bytes>` | `256MiB` | Largest shard file. |
| `--disable <rule,...>` | | Switch rules off. Repeatable. |
| `-v, --verbose` | off | Log every skipped entry and git's stderr. |
| `--max-file-bytes <bytes>` | `1MiB` | Threshold of the `max-file-bytes` rule. |
| `--max-line-length <int>` | `1000` | Threshold of the `max-line-length` rule. |
| `--max-avg-line-length <int>` | `100` | Threshold of the `avg-line-length` rule. |
| `--min-alnum-share <ratio>` | `0.25` | Threshold of the `min-alnum-share` rule. |
| `--max-data-file-bytes <bytes>` | `32KiB` | Threshold of the `data-file` rule for JSON, XML, YAML and TOML. |
| `--max-encoded-run <int>` | `256` | Threshold of the `encoded-blob` rule. |
| `--max-repeated-line-share <ratio>` | `0.75` | Threshold of the `repeated-lines` rule. |
| `--max-literal-line-share <ratio>` | `0.8` | Threshold of the `literal-lines` rule. |
| `--near-duplicate-threshold <ratio>` | `0.85` | Threshold of the `near-duplicate` rule. |

Sizes accept a plain byte count or a `KiB`, `MiB`, `GiB`, `KB`, `MB`, or `GB` suffix.

### `repocurator rules [--json]`

Prints the rule table. `--json` prints exactly the `filter` block that goes into the manifest.

### `repocurator auth`

Reports whether `GITHUB_TOKEN` is set and valid, and how many API requests are left. A token is optional. `repocurator` reads `GITHUB_TOKEN` from the environment or from a `.env` file in the current directory. See `.env.example`.

### `repocurator ui [--port <n>] [--open]`

Serves the local page described in [Local UI](#local-ui).

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Every repo is `ok` or `license_rejected`. |
| 1 | At least one repo `failed` (the manifest is still written and says which), or the run stopped with an error and wrote no new manifest. |
| 2 | Usage error. Nothing ran. |

## Local UI

`repocurator ui` serves a local page where you build a run, preview it, and then scrape it.

```sh
repocurator ui            # prints http://127.0.0.1:4173/?token=...
repocurator ui --open     # also opens that URL in the default browser
repocurator ui --port 0   # any free port
```

Paste repos in the batch-file format: one `owner/name`, `owner/name@ref` or GitHub URL per line, with `#` comments. The page has every `scrape` option, and it builds the rule list from the same table as `repocurator rules`. Errors appear next to the field they concern.

- **Preview** runs the real pipeline with real GitHub metadata and real clones, and writes nothing. For each repo it shows the status, commit and license. It lists every kept file with its language, lines, size and first 2 KiB, and every skipped file grouped under the rule that dropped it.
- **Scrape** writes the dataset exactly as `repocurator scrape` does, then lists the files it wrote.
- **Cancel run** stops the active run, and the previous dataset is unchanged, as with Ctrl-C. A run that is waiting on GitHub or on a clone stops once that step returns.

One run is active at a time. A relative dataset directory resolves against the directory where you started `repocurator ui`. `GITHUB_TOKEN` is read at startup, so restart the server after you change it. The page header says whether the token is missing or rejected.

The server listens on 127.0.0.1 only, and the page loads nothing from the network. The printed URL carries a random token for this session. The page sends it with every API request, and a request without it gets 401. A request whose `Host` header is not `127.0.0.1` or `localhost` gets 403, and the server sends no CORS headers. Together these stop another website open in your browser from starting a scrape.

## Record schema

Each line of a `data-*.jsonl` shard is one kept file, with keys in this order.

| Field | Type | Meaning |
| --- | --- | --- |
| `schema_version` | `1` | Record format version. |
| `id` | string | First 32 hex characters of `sha256("github.com/{repo}@{commit_sha}:{path}")`. The same on every rerun and machine. |
| `repo` | string | `owner/name` in GitHub's canonical casing. |
| `commit_sha` | string | The commit that was read, from `git rev-parse`. |
| `path` | string | Path inside the repo, with `/` separators. |
| `language` | string or null | From the file extension or a well-known file name. Null when unknown. |
| `license` | string or null | The repo's SPDX id from GitHub, such as `MIT`. Null when the repo has no license or GitHub could not classify it. |
| `size_bytes` | number | UTF-8 byte length of `content`. |
| `lines` | number | Line count of `content`. A trailing newline does not start a new line. |
| `sha256` | string | sha256 of the UTF-8 bytes of `content`. |
| `content` | string | The file text with a leading BOM removed and CRLF or lone CR turned into LF. |

`sha256` and `size_bytes` describe `content` as written, so you can check any record against itself. Dedup compares the same normalized text, so two files that differ only in line endings count as duplicates.

```json
{"schema_version":1,"id":"7a3d7b838db52cd07767400dc60defc7","repo":"sindresorhus/slugify","commit_sha":"3b17b2e84b97624a683aafaa38184bf2746fab22","path":"index.js","language":"javascript","license":"MIT","size_bytes":5893,"lines":162,"sha256":"65f19dcf087db337e168a80aa4258be749a690ccb6ff96f961156531815b8d74","content":"import escapeStringRegexp from 'escape-string-regexp';\n..."}
```

With `--format txt`, shards hold `===== FILE: owner/name:path =====` blocks instead, with the same manifest and ledger. JSONL is the dataset. TXT is for reading.

## Manifest and skip ledger

`manifest.json` has these top-level keys.

| Key | Contents |
| --- | --- |
| `schema_version` | Manifest format version, `1`. |
| `tool` | `name` and `version`, read from `package.json`. |
| `plan` | `format`, `shard_bytes`, and the sorted `license_allow` list or null. |
| `filter` | Every rule in table order with `id`, `stage`, `enabled`, `switchable`, effective `params`, `details` where the rule has them, and `reason`. |
| `repos` | One result per repo, in the order you listed them. |
| `totals` | Repo counts by status, plus entries, records, record bytes, and skip counts summed over `ok` repos. |
| `output` | `format`, `shards` (each with `file`, `records`, `bytes`, and `sha256`), the `skip_ledger` file name, and `dataset_digest`. |

Each entry in `repos` has a `status`:

- `ok` has `requested_ref`, `commit_sha`, `license`, `license_status`, `entries`, `kept`, `kept_bytes`, and `skipped`, which counts entries per rule. `kept` plus the sum of `skipped` always equals `entries`.
- `license_rejected` has `requested_ref`, `license`, and `license_status`. The repo was never cloned.
- `failed` has `requested_ref`, `stage` (`metadata` or `checkout`), and `error`.

`license_status` is `spdx`, `none` (no license file), or `unrecognized` (GitHub reports `NOASSERTION`).

The manifest has no timestamps. Two runs over the same commits with the same options write byte-identical directories, so `diff` between runs shows only real changes. Timing goes to stderr.

The skip ledger, `skipped-<hash>.jsonl`, has one line per skipped entry:

```json
{"repo":"sindresorhus/slugify","path":".npmrc","rule":"config-dotfile"}
{"repo":"acme/app","path":"config.js","rule":"secret","detail":"aws-access-key-id"}
```

`detail` is present only for some rules. It names the secret detector, the entry kind for `not-regular-file`, the data-file kind (`data-format` or `large-structured`), or the `id` of the earlier record a `duplicate` or `near-duplicate` matched. It never contains a matched value.

## Rules

Each file gets exactly one outcome. Rules run by stage, cheapest first, and in table order within a stage. The first rule that hits is the file's only skip reason, so `.env` counts as `env-file`, not `config-dotfile`.

- `dir` rules see each ancestor directory. A hit skips every file below it without reading it.
- `entry` rules see the path, the entry kind, and the blob size from git, before any read.
- `bytes` rules see the result of one read, which `max-file-bytes` bounds.
- `text` rules see the decoded, normalized text.
- `corpus` rules see the content hash, whether an earlier record in this run already kept it, and the most similar earlier record.

| Stage | Rule | Can disable | Flag (default) | Reason |
| --- | --- | --- | --- | --- |
| dir | `vcs-dir` | yes | | version-control metadata directory |
| dir | `dependency-dir` | yes | | installed dependencies or interpreter caches |
| dir | `build-output-dir` | yes | | build or coverage output directory |
| dir | `vendored-dir` | yes | | vendored third-party code, which carries its own provenance and license |
| dir | `ide-dir` | yes | | editor or IDE workspace directory |
| dir | `fixture-dir` | yes | | test fixtures, test data, or snapshot directory: inputs and recorded outputs, not code |
| entry | `not-regular-file` | no | | symlink, submodule, or a path that is not valid UTF-8; never followed |
| entry | `env-file` | yes | | environment file, likely to hold credentials |
| entry | `lockfile` | yes | | package manager lockfile |
| entry | `compiled-python` | yes | | compiled Python bytecode |
| entry | `os-junk` | yes | | operating system metadata file |
| entry | `config-dotfile` | yes | | tool or editor dotfile (.editorconfig, .npmrc, .gitattributes, ...) |
| entry | `minified-name` | yes | | minified bundle or source map, by file name |
| entry | `generated-name` | yes | | generated code, by file name (protobuf, dart codegen, designer files) |
| entry | `data-file` | yes | `--max-data-file-bytes 32KiB` | data rather than code: a data format (CSV, SVG, notebook, snapshot), or JSON, XML, YAML or TOML over the size limit |
| entry | `max-file-bytes` | no | `--max-file-bytes 1MiB` | file larger than the size limit; this bound keeps memory at one file |
| bytes | `unreadable` | no | | the blob could not be read |
| bytes | `binary` | no | | binary content (a NUL byte, or mostly control bytes, in the first 8 KiB) |
| bytes | `invalid-utf8` | no | | not valid UTF-8; skipped rather than silently corrupted with U+FFFD |
| text | `empty` | yes | | empty or whitespace-only file |
| text | `secret` | yes | | likely credential; the whole file is dropped and only the detector id is recorded |
| text | `generated-marker` | yes | | generated code, by a header marker such as @generated or DO NOT EDIT |
| text | `max-line-length` | yes | `--max-line-length 1000` | a very long line suggests minified code or embedded data; prose files are exempt |
| text | `avg-line-length` | yes | `--max-avg-line-length 100` | long average lines suggest data or machine output rather than code; prose files are exempt |
| text | `min-alnum-share` | yes | `--min-alnum-share 0.25` | few letters or digits suggests encoded blobs, ASCII art, or tables |
| text | `encoded-blob` | yes | `--max-encoded-run 256` | an unbroken run of base64 or hex characters is an inlined image, font, or binary; prose files are not exempt |
| text | `repeated-lines` | yes | `--max-repeated-line-share 0.75` | most lines repeat earlier ones: logs, tables, or machine-written sequences; files under 10 lines are exempt |
| text | `literal-lines` | yes | `--max-literal-line-share 0.8` | most lines are only numbers, strings and commas: an embedded table or byte array in a code file; prose, JSON, YAML, TOML and XML are exempt |
| corpus | `duplicate` | yes | | exact duplicate of normalized content already kept earlier in this run |
| corpus | `near-duplicate` | yes | `--near-duplicate-threshold 0.85` | near-duplicate of a record kept earlier in this run: MinHash finds candidates, exact Jaccard over 5-token shingles decides; files under 20 tokens are only checked for exact duplicates |

The `secret` detectors are `aws-access-key-id`, `github-token`, `private-key-block`, `slack-token`, and `generic-api-key`.

Prose files are those whose language is `markdown`, `text`, `restructuredtext` or `asciidoc`. That includes `LICENSE`, `COPYING`, `NOTICE`, `AUTHORS` and extensionless `README` files. Docs and licenses often keep each paragraph on one line, so the two line-length rules skip them. The other rules still apply.

The five rules you cannot disable protect the dataset itself. `max-file-bytes` keeps memory bounded by one file. `unreadable`, `binary`, and `invalid-utf8` guarantee that `content` is real UTF-8 text. `not-regular-file` means symlinks are never followed. You can still tune `--max-file-bytes`.

`data-file` drops data formats such as `.csv`, `.svg`, `.ipynb` and `.snap` at any size. JSON, XML, YAML and TOML are kept while small, because `package.json`, `tsconfig.json` and CI workflows are code-adjacent config. Over `--max-data-file-bytes` they are usually fixtures, translations or API dumps.

`repeated-lines` compares trimmed lines and ignores lines under 8 characters, so `}` and `end` never count as repeats. `literal-lines` counts a line as a literal when it holds only numbers, quoted strings and `, ; : ( ) [ ] { }`, such as `0x1f, 0x8b, 0x08,`. The defaults are high on purpose. Test files with repeated setup lines and hand-written lookup tables, such as an HTTP status code map, measure around 50% to 65% and are kept. Embedded byte arrays and machine-written logs measure above 85%.

### Near-duplicates

`near-duplicate` catches forks, vendored copies and files edited by a few lines, which exact hashing misses. Each kept file gets a MinHash signature of 128 hashes over its lowercased word tokens, taken five at a time. Whitespace, punctuation and case do not change the signature. An LSH index of 16 bands of 8 rows finds candidates without comparing every pair. A pair at similarity 0.85 becomes a candidate 99% of the time, and a pair at 0.75 about 81% of the time. Thresholds below about 0.75 therefore miss some pairs.

The signature only finds candidates. The verdict compares each candidate's full set of shingles and computes their exact Jaccard similarity, so the threshold is applied to the true similarity, not an estimate. An estimate from 128 hashes is off by about 0.03 near 0.85, which is enough to move files across the threshold either way. On a 13-repo test batch, the exact check kept 18 files the estimate would have dropped and dropped 1 it would have kept.

Like `duplicate`, the index spans the run, so the first repo in batch order keeps the file and later copies point at its `id`. Similarity is measured on sets of shingles, so a file that repeats another file's text, even many times over, counts as its near-duplicate. The index holds 4 bytes per distinct shingle of each kept record. That came to about 2.6 KiB per record, or about 37% of the kept text, on the same test batch. A run with `--disable near-duplicate` computes no fingerprints.

`bin/` is deliberately not a build-output directory, because Node and Ruby packages keep hand-written entry scripts there. Files that are not valid UTF-8, such as Latin-1 text, are skipped and counted rather than guessed at.

Run `repocurator rules` to print this table from the code. Each new rule in `src/rules.ts` gets its `--disable` choice, its flags, and its manifest entry automatically.

## Licenses

`repocurator` asks the GitHub API for each repo's license before it clones anything. `GET /repos/{owner}/{repo}` gives the license and the default branch. For `owner/name@ref`, it also calls `GET /repos/{owner}/{repo}/license?ref=<ref>`, so the recorded license is the one in the tree it reads. GitHub detects the license at the repo level, so every record from a repo carries that repo's license.

- Without `--license`, every repo is admitted. Records from a repo with no license file get `license: null`, and the manifest says `license_status: "none"`. That code is all rights reserved by default, so pass `--license` if you plan to publish.
- With `--license mit,apache-2.0`, only repos whose SPDX id is on the list are curated. Every other repo, including one with no license or an unrecognized one, is `license_rejected` and is never cloned.
- If the metadata request fails, the repo is `failed` at stage `metadata`. It is never recorded with a null license, because "unknown" and "none" are different facts.

After each run, the summary prints a `warn` line for each kind of license worth checking among the repos that put files in the dataset: no license, a license GitHub could not identify, or a copyleft license such as GPL-3.0. Each line names the repos. The local UI shows the same warnings under the totals, with a button that limits the run to permissive licenses. The warnings never block a run or change its exit code.

Unauthenticated requests get 60 per hour, and each repo costs one request, or two with `@ref`. Once the limit runs out, the remaining repos fail fast with the reset time in their `error`. Set `GITHUB_TOKEN` for 5000 requests per hour. The token goes only in the `Authorization` header of API requests. Clones use public HTTPS URLs without it.

## Responsible use

`repocurator` reads only public repositories, but public code is not automatically free to reuse. You are responsible for how you use what it collects. This section is practical guidance, not legal advice.

- **Check the licenses.** Every record carries its repo's license as GitHub detected it. That detection works at the repo level and can be wrong, and a repo can contain files under other terms. Keep the license and attribution with any dataset you publish, and use `--license` to keep only repos whose terms allow your use.
- **Unlicensed code is all rights reserved.** A repo with no license gives you no permission to redistribute it. The run summary and the local UI warn when one ends up in a dataset.
- **Copyleft licenses carry conditions.** GPL, AGPL, LGPL, MPL and similar licenses attach conditions to redistribution. Whether those reach a dataset, or a model trained on one, is unsettled. The run summary and the UI flag these repos so you can decide.
- **Personal data is not removed.** Code and comments can contain names, email addresses and other personal data. The `secret` rule drops files that look like they hold credentials, but no rule removes personal data. Review a dataset before you publish it if that matters for your use or jurisdiction.
- **Follow GitHub's terms.** Respect GitHub's Terms of Service and Acceptable Use Policies, and stay within the API rate limits. Set `GITHUB_TOKEN` for a higher limit rather than working around it.
- **Honor removal requests.** If you publish a dataset, give authors a way to ask for their code to be taken out, and act on it. The manifest records every repo and commit, so you can drop a repo from your list and re-run.

## Reruns and crashes

Shard names contain a hash of their bytes, and `manifest.json` is renamed into place last. A crash or Ctrl-C before that rename leaves the previous manifest and every file it lists intact. Files from the interrupted run are not listed in any manifest, and the next run deletes them. That cleanup touches only `data-*` and `skipped-*` names that match the tool's own pattern, so other files in the directory are safe. A lock file stops two runs from writing into one directory at once. A lock left by a process that no longer exists is taken over.

`repocurator` reads each commit from git's object database (`git clone --no-checkout`, `git ls-tree`, `git cat-file --batch`) instead of a checked-out worktree. A Windows run therefore reads the same bytes as a Linux run, with no line-ending conversion, no symlinks turned into text files, and no checkout failures on names like `con.h`.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

The tests run the TypeScript sources directly with Node's built-in type stripping, so they need Node 22.18 or later. They need `git` but no network. The end-to-end test builds a bare repo in a temp directory, clones it over `file://`, and uses a fake GitHub client.

The source is fourteen files in `src/`. `types.ts`, `rules.ts`, `text.ts`, `minhash.ts`, `dataset.ts`, `curate.ts`, and `preview-sink.ts` never touch the filesystem, the network, or child processes. `tests/architecture.test.ts` fails if one of them starts to.

## License

MIT. See `LICENSE`.
