// `repocurator ui`: a page on 127.0.0.1 that previews and runs scrapes through the same
// planFromFlags, runCuration and sinks as `repocurator scrape`.
//
// Any website the user visits can send requests to localhost, so every request must name
// this server in its Host header (against DNS rebinding) and every /api request must carry
// the session token in a header, which a cross-origin page can neither read nor send
// without a CORS preflight this server never answers.

import type { Command } from "commander";
import { spawn } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { runCuration, type ProgressEvent, type RunPlan } from "./curate.ts";
import { OUTPUT_FORMATS, licenseAdvisories, type LicenseAdvisory, type OutputSummary, type RepoResult, type ToolInfo, type Totals } from "./dataset.ts";
import type { Git } from "./git.ts";
import type { GitHubClient } from "./github.ts";
import { SNIPPET_BYTES, createPreviewSink, type PreviewRepo } from "./preview-sink.ts";
import { PARAM_FLAGS, STAGES, defaultFilterConfig, describeFilter, formatBytes, formatParam, type ParamKey } from "./rules.ts";
import { EXIT_USAGE, SCRAPE_DEFAULTS, githubSource, planFromFlags, stderrLog, type Log, type ScrapeFlags } from "./scrape.ts";
import { openShardSink } from "./shard-sink.ts";
import type { Result } from "./types.ts";
import { FAVICON_SVG, UI_PAGE, UI_SCRIPT } from "./ui-page.ts";

export const DEFAULT_UI_PORT = 4173;
export const TOKEN_HEADER = "x-repocurator-token";
const MAX_BODY_BYTES = 1024 * 1024;

/** Everything effectful the server needs. Tests pass a fake GitHub and a file:// git. */
export interface UiDeps {
  readonly github: GitHubClient;
  readonly git: Git;
  readonly tool: ToolInfo;
  readonly log: Log;
  /** A relative output directory resolves against this. */
  readonly cwd: string;
}

export interface UiServer {
  /** The page URL, with the session token. */
  readonly url: string;
  readonly port: number;
  readonly token: string;
  /** Cancels the active run, waits for it to settle, then closes every connection. */
  close(): Promise<void>;
}

type RunRequest =
  | { readonly mode: "preview"; readonly plan: RunPlan }
  | { readonly mode: "scrape"; readonly plan: RunPlan; readonly dir: string };

export type RunResult =
  | { readonly mode: "preview"; readonly totals: Totals; readonly advisories: readonly LicenseAdvisory[]; readonly repos: readonly PreviewRepo[] }
  | {
      readonly mode: "scrape"; readonly dir: string; readonly totals: Totals; readonly advisories: readonly LicenseAdvisory[];
      readonly repos: readonly RepoResult[]; readonly output: OutputSummary;
    };

/** One run's stream. Exactly one terminal event, `done`, `failed` or `cancelled`, ends it. */
export type RunEvent =
  | { readonly type: "progress"; readonly data: ProgressEvent }
  | { readonly type: "done"; readonly data: RunResult }
  | { readonly type: "failed" | "cancelled"; readonly data: { readonly error: string } };

class Run {
  readonly id = randomBytes(8).toString("hex");
  readonly mode: RunRequest["mode"];
  readonly abort = new AbortController();
  /** Resolves to the terminal event; a thrown run becomes `failed` or `cancelled`. */
  readonly settled: Promise<RunEvent>;
  readonly #events: RunEvent[] = [];
  readonly #followers = new Set<ServerResponse>();

  constructor(request: RunRequest, deps: UiDeps) {
    this.mode = request.mode;
    this.settled = execute(request, deps, this.abort.signal, (data) => this.#emit({ type: "progress", data }))
      .then(
        (data): RunEvent => ({ type: "done", data }),
        (error: unknown): RunEvent => ({ type: this.abort.signal.aborted ? "cancelled" : "failed", data: { error: messageOf(error) } }),
      )
      .then((event) => {
        this.#emit(event);
        return event;
      });
  }

  get finished(): boolean {
    const last = this.#events.at(-1);
    return last !== undefined && last.type !== "progress";
  }

  /** Replays every event so far, then streams the rest and ends after the terminal one. */
  follow(res: ServerResponse): void {
    for (const event of this.#events) writeEvent(res, event);
    if (this.finished) {
      res.end();
      return;
    }
    this.#followers.add(res);
    res.on("close", () => this.#followers.delete(res));
  }

  #emit(event: RunEvent): void {
    this.#events.push(event);
    for (const res of this.#followers) writeEvent(res, event);
    if (!this.finished) return;
    for (const res of this.#followers) res.end();
    this.#followers.clear();
  }
}

async function execute(request: RunRequest, deps: UiDeps, signal: AbortSignal, onProgress: (event: ProgressEvent) => void): Promise<RunResult> {
  const { plan } = request;
  const curation = { plan, tool: deps.tool, signal, onProgress, source: githubSource(plan.repos, deps) };
  if (request.mode === "preview") {
    const sink = createPreviewSink(plan.format);
    const manifest = await runCuration({ ...curation, sink });
    return { mode: "preview", totals: manifest.totals, advisories: licenseAdvisories(manifest.repos), repos: sink.repos(manifest.repos) };
  }
  const sink = await openShardSink({ dir: request.dir, format: plan.format, shardBytes: plan.shardBytes });
  const manifest = await runCuration({ ...curation, sink });
  return {
    mode: "scrape", dir: request.dir, totals: manifest.totals, advisories: licenseAdvisories(manifest.repos),
    repos: manifest.repos, output: manifest.output,
  };
}

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

// The script hash, not 'unsafe-inline', so text from a scraped repo can never run as script.
const PAGE_CSP = [
  "default-src 'none'",
  `script-src 'sha256-${createHash("sha256").update(UI_SCRIPT, "utf8").digest("base64")}'`,
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

export async function startUiServer(deps: UiDeps, port: number): Promise<UiServer> {
  const token = randomBytes(24).toString("base64url");
  const expected = Buffer.from(token);
  const tokenMatches = (value: unknown): boolean => {
    if (typeof value !== "string") return false;
    const given = Buffer.from(value);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };
  let hosts: ReadonlySet<string> = new Set();
  let current: Run | null = null;

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!hosts.has(req.headers.host?.toLowerCase() ?? "")) return sendJson(res, 403, { error: "this server answers only to 127.0.0.1 and localhost" });
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/" && req.method === "GET") {
      if (!tokenMatches(url.searchParams.get("token"))) {
        return send(res, 401, "text/plain", "Open the URL that `repocurator ui` printed. It carries this session's token.\n");
      }
      return send(res, 200, "text/html", UI_PAGE, { "content-security-policy": PAGE_CSP });
    }
    // A fixed public asset, so it needs no token: browsers fetch icons without the page's query.
    if (url.pathname === "/favicon.svg" && req.method === "GET") return send(res, 200, "image/svg+xml", FAVICON_SVG);
    if (!url.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "not found" });
    if (!tokenMatches(req.headers[TOKEN_HEADER])) return sendJson(res, 401, { error: `missing or wrong ${TOKEN_HEADER} header` });

    const route = `${req.method} ${url.pathname}`;
    if (route === "GET /api/config") return sendJson(res, 200, await describeConfig(deps));
    if (route === "POST /api/runs") {
      const body = await readJson(req);
      const request = body.ok ? await parseRunRequest(body.value, deps.cwd) : { ok: false as const, error: [body.error] };
      if (!request.ok) return sendJson(res, 400, { errors: request.error });
      if (current !== null && !current.finished) {
        return sendJson(res, 409, { error: "another run is still active; cancel it or wait for it to finish", id: current.id, mode: current.mode });
      }
      const run = new Run(request.value.request, deps);
      current = run;
      deps.log.info("ui", `${run.mode} of ${request.value.request.plan.repos.length} repo(s) started`);
      void run.settled.then((event) => deps.log.info("ui", `${run.mode} ${event.type}${"error" in event.data ? `: ${event.data.error}` : ""}`));
      return sendJson(res, 202, { id: run.id, warnings: request.value.warnings });
    }

    const id = /^\/api\/runs\/([0-9a-f]+)\/(?:events|cancel)$/.exec(url.pathname)?.[1];
    if (id === undefined) return sendJson(res, 404, { error: "not found" });
    const run = current?.id === id ? current : null;
    if (run === null) return sendJson(res, 404, { error: "no such run; only the latest run is kept" });
    if (route === `GET /api/runs/${id}/events`) {
      res.writeHead(200, { ...SECURITY_HEADERS, "content-type": "text/event-stream; charset=utf-8" });
      res.flushHeaders();
      return run.follow(res);
    }
    if (route === `POST /api/runs/${id}/cancel`) {
      run.abort.abort(new Error("cancelled"));
      return sendJson(res, 202, {});
    }
    return sendJson(res, 405, { error: "method not allowed" });
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      if (res.headersSent) res.destroy();
      else sendJson(res, 500, { error: messageOf(error) });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) =>
      reject(error.code === "EADDRINUSE" ? new Error(`127.0.0.1:${port} is in use; pass --port <n>, or --port 0 for any free port`) : error),
    );
    server.listen(port, "127.0.0.1", resolve);
  });
  const bound = (server.address() as AddressInfo).port;
  hosts = new Set([`127.0.0.1:${bound}`, `localhost:${bound}`]);

  return {
    url: `http://127.0.0.1:${bound}/?token=${token}`,
    port: bound,
    token,
    async close() {
      current?.abort.abort(new Error("the UI server is shutting down"));
      await current?.settled;
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
      await closed;
    },
  };
}

/**
 * The request body's shape is checked here; everything else goes through planFromFlags, with
 * the repos text read as a batch file named "repos", so its errors read `repos:<line>: ...`.
 */
async function parseRunRequest(body: unknown, cwd: string): Promise<Result<{ request: RunRequest; warnings: string[] }, string[]>> {
  const fields = asRecord(body);
  if (fields === null) return { ok: false, error: ["request body: expected a JSON object"] };
  const errors: string[] = [];
  const text = (key: string, fallback: string): string => {
    const value = fields[key] ?? fallback;
    if (typeof value === "string") return value;
    errors.push(`${key}: expected a string`);
    return fallback;
  };

  const mode = fields.mode;
  if (mode !== "preview" && mode !== "scrape") errors.push(`mode: expected "preview" or "scrape"`);
  const repos = text("repos", "");
  const output = text("output", SCRAPE_DEFAULTS.output).trim();
  if (mode === "scrape" && output === "") errors.push("output: expected a directory");
  const license = text("license", "").trim();

  const disable = fields.disable ?? [];
  const disableValid = Array.isArray(disable) && disable.every((id) => typeof id === "string");
  if (!disableValid) errors.push("disable: expected a list of rule ids");

  const params: { [K in ParamKey]?: string } = {};
  const rawParams = asRecord(fields.params ?? {});
  if (rawParams === null) errors.push("params: expected an object of parameter values");
  for (const [key, value] of Object.entries(rawParams ?? {})) {
    const param = PARAM_FLAGS.find((p) => p.key === key);
    if (param === undefined) errors.push(`params: unknown parameter "${key}"; known: ${PARAM_FLAGS.map((p) => p.key).join(", ")}`);
    else if (typeof value === "string" || typeof value === "number") params[param.key] = String(value);
    else errors.push(`${param.flag}: expected a value`);
  }

  const flags: ScrapeFlags = {
    output,
    format: text("format", SCRAPE_DEFAULTS.format),
    batch: "repos",
    shardSize: text("shardSize", SCRAPE_DEFAULTS.shardSize),
    disable: disableValid ? (disable as string[]) : [],
    verbose: false,
    ...(license === "" ? {} : { license }),
    ...params,
  };
  const warnings: string[] = [];
  const plan = await planFromFlags([], flags, (warning) => warnings.push(warning), async () => repos);
  if (!plan.ok) errors.push(...plan.error);
  if (errors.length > 0 || !plan.ok) return { ok: false, error: errors };
  const request: RunRequest = mode === "scrape" ? { mode, plan: plan.value, dir: path.resolve(cwd, output) } : { mode: "preview", plan: plan.value };
  return { ok: true, value: { request, warnings } };
}

/** Everything the page builds its form from, so the page names no rule, flag or default. */
async function describeConfig(deps: UiDeps) {
  return {
    tool: deps.tool,
    cwd: deps.cwd,
    auth: await authStatus(deps.github),
    formats: OUTPUT_FORMATS,
    defaults: SCRAPE_DEFAULTS,
    snippetBytes: SNIPPET_BYTES,
    stages: STAGES,
    rules: describeFilter(defaultFilterConfig()).rules.map((rule) => ({
      id: rule.id,
      stage: rule.stage,
      switchable: rule.switchable,
      reason: rule.reason,
      params: PARAM_FLAGS.filter((p) => p.ruleId === rule.id).map((p) => ({
        key: p.key,
        flag: p.flag,
        kind: p.spec.kind,
        default: formatParam(p.spec, p.spec.default),
        description: p.spec.describe,
        ...(p.spec.kind === "int" ? { min: p.spec.min } : {}),
      })),
    })),
  };
}

async function authStatus(github: GitHubClient) {
  const [who, limit] = await Promise.all([
    github.whoami().then((user) => ({ login: user?.login ?? null, error: null }), (error: unknown) => ({ login: null, error: messageOf(error) })),
    github.rateLimit(),
  ]);
  return {
    configured: github.authenticated,
    valid: github.authenticated ? who.error === null : null,
    login: who.login,
    error: who.error,
    rateLimit: limit === null ? null : { remaining: limit.remaining, limit: limit.limit, resetAt: limit.resetAt.toISOString() },
  };
}

async function readJson(req: IncomingMessage): Promise<Result<unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  // Keeps reading past the limit so the 400 can still be sent on an intact socket.
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) return { ok: false, error: `request body: larger than ${formatBytes(MAX_BODY_BYTES)}` };
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { ok: false, error: "request body: not valid JSON" };
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function writeEvent(res: ServerResponse, event: RunEvent): void {
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
}

function send(res: ServerResponse, status: number, type: string, body: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers, "content-type": `${type}; charset=utf-8` });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  send(res, status, "application/json", JSON.stringify(body));
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function registerUi(program: Command, deps: () => UiDeps): void {
  program
    .command("ui")
    .description("Serve a local page to preview, configure and run scrapes. Listens on 127.0.0.1 only.")
    .option("--port <n>", "port to listen on; 0 picks a free one", String(DEFAULT_UI_PORT))
    .option("--open", "open the page in the default browser", false)
    .action(async (flags: { port: string; open: boolean }) => {
      const log = stderrLog(false);
      const port = Number(flags.port);
      if (!/^\d+$/.test(flags.port) || port > 65535) {
        log.error("usage", `--port: expected a whole number from 0 to 65535, got "${flags.port}"`);
        process.exitCode = EXIT_USAGE;
        return;
      }
      const server = await startUiServer(deps(), port);
      process.stdout.write(`${server.url}\n`);
      log.info("ui", "listening on 127.0.0.1 only; open the URL above, which carries this session's token. Ctrl-C stops the server.");
      if (flags.open) openBrowser(server.url, log);
      await new Promise<void>((resolve) => process.once("SIGINT", resolve));
      await server.close();
    });
}

function openBrowser(url: string, log: Log): void {
  // `start` is a cmd builtin; its first quoted argument is a window title, hence the "".
  const [command, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  const child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
  child.on("error", () => log.info("ui", "could not open a browser; open the URL above yourself"));
  child.unref();
}
