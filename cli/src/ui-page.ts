// The page `repocurator ui` serves: one self-contained document with no external resource,
// so it works offline. It builds its options from GET /api/config and names no rule itself.
// Text from scraped repos only ever reaches the DOM through text nodes.

const STYLE = String.raw`
:root {
  color-scheme: light dark;
  --paper: #eef1f4;
  --panel: #ffffff;
  --soft: #f4f6f9;
  --ink: #17212b;
  --muted: #586472;
  --line: #ccd4dd;
  --accent: #1f5fa8;
  --on-accent: #ffffff;
  --bad: #b42318;
  --warn: #8a5a00;
  --tone-kept: #1e7b4e;
  --tone-dir: #a07a1c;
  --tone-entry: #8e4c8c;
  --tone-bytes: #66727f;
  --tone-text: #2e6fb0;
  --tone-corpus: #6d55c4;
  --mono: "Cascadia Mono", "SF Mono", Menlo, Consolas, ui-monospace, monospace;
  --sans: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #10151b;
    --panel: #171e26;
    --soft: #1e2630;
    --ink: #e3e8ee;
    --muted: #97a3b0;
    --line: #2d3743;
    --accent: #8db4f0;
    --on-accent: #10151b;
    --bad: #ff8f84;
    --warn: #f0c060;
    --tone-kept: #4cc38a;
    --tone-dir: #d9b04a;
    --tone-entry: #d58ad2;
    --tone-bytes: #9aa7b4;
    --tone-text: #79aef0;
    --tone-corpus: #a796f0;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.5 var(--sans); }
code, pre, textarea { font-family: var(--mono); font-size: 13px; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: 19px; font-weight: 650; letter-spacing: -0.01em; }
h2 { font-size: 16px; font-weight: 650; }
h3 { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }

.top { display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: center; justify-content: space-between; padding: 12px 20px; background: var(--panel); border-bottom: 1px solid var(--line); }
.brand { display: flex; align-items: baseline; gap: 10px; }
.auth { display: flex; gap: 8px; align-items: baseline; max-width: 76ch; font-size: 13px; color: var(--muted); }
.auth strong { color: var(--ink); }
.dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--muted); transform: translateY(-1px); }
.dot.ok { background: var(--tone-kept); }
.dot.warn { background: var(--warn); }
.dot.bad { background: var(--bad); }

main { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: 20px; align-items: start; max-width: 1440px; margin: 0 auto; padding: 20px; }
@media (max-width: 760px) {
  main { grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 12px; }
  .top { padding: 10px 12px; }
}

.controls { display: grid; gap: 16px; min-width: 0; }
.field { display: grid; gap: 6px; }
label { font-weight: 600; }
textarea, input[type="text"], input[type="number"], select {
  width: 100%; padding: 7px 9px; font: inherit; color: var(--ink); background: var(--panel);
  border: 1px solid var(--line); border-radius: 6px;
}
textarea { min-height: 10em; resize: vertical; font-family: var(--mono); font-size: 13px; line-height: 1.6; }
[aria-invalid="true"] { border-color: var(--bad); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.hint, .muted { font-size: 13px; color: var(--muted); }
.errors, .notes { margin: 0; padding: 0; list-style: none; font-size: 13px; }
.errors { color: var(--bad); }
.notes { color: var(--warn); }
.errors:empty, .notes:empty { display: none; }

.actions { display: flex; flex-wrap: wrap; gap: 8px; }
button { padding: 7px 16px; font: inherit; color: var(--ink); background: var(--panel); border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
button.primary { color: var(--on-accent); background: var(--accent); border-color: var(--accent); font-weight: 600; }
button:disabled { opacity: 0.5; cursor: not-allowed; }

fieldset { display: grid; gap: 12px; min-width: 0; margin: 0; padding: 12px 14px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
legend { padding: 0 6px; font-weight: 650; }
.stage legend { display: flex; align-items: center; gap: 8px; font-family: var(--mono); font-size: 14px; }
.swatch { width: 10px; height: 10px; border-radius: 2px; background: var(--c); }
.rules-intro { display: grid; gap: 4px; }
.rule { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 10px; align-items: baseline; }
.rule input[type="checkbox"] { width: 16px; height: 16px; margin: 0; transform: translateY(3px); accent-color: var(--accent); }
.rule > label { font-weight: 400; }
.rule .reason, .rule .param, .rule .errors { grid-column: 2; }
.rule .reason { font-size: 13px; color: var(--muted); }
.rule.locked > label code { color: var(--muted); }
.rule .param { display: grid; gap: 4px; margin-top: 6px; }
.rule .param label { font-size: 13px; font-weight: 400; }
.rule .param input { max-width: 13em; }
.tag { margin-left: 8px; padding: 0 7px; font-size: 12px; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; }

.results { display: grid; gap: 16px; min-width: 0; }
.panel { display: grid; gap: 12px; min-width: 0; padding: 14px 16px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
.status p { font-weight: 600; }
.status .muted { font-weight: 400; }
progress { width: 100%; height: 6px; accent-color: var(--accent); }
.live { margin: 0; padding-left: 22px; font-size: 13px; }
.live li { overflow-wrap: anywhere; }

.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px 16px; margin: 0; }
.facts dt { font-size: 12px; color: var(--muted); }
.facts dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.repo-head { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; justify-content: space-between; }
.badge { padding: 0 9px; font-size: 12px; border: 1px solid currentColor; border-radius: 999px; }
.badge-ok { color: var(--tone-kept); }
.badge-license_rejected { color: var(--warn); }
.badge-failed { color: var(--bad); }
.problem { color: var(--bad); overflow-wrap: anywhere; }

.sieve { display: grid; gap: 6px; margin: 0; }
.sieve-bar { display: flex; gap: 2px; height: 12px; overflow: hidden; background: var(--soft); border-radius: 3px; }
.totals .sieve-bar { height: 22px; }
.seg { min-width: 3px; background: var(--c); }
.sieve figcaption { display: flex; flex-wrap: wrap; gap: 2px 14px; font-size: 12px; color: var(--muted); }
.key i { display: inline-block; width: 9px; height: 9px; margin-right: 5px; background: var(--c); border-radius: 2px; }
.tone-kept { --c: var(--tone-kept); }
.tone-dir { --c: var(--tone-dir); }
.tone-entry { --c: var(--tone-entry); }
.tone-bytes { --c: var(--tone-bytes); }
.tone-text { --c: var(--tone-text); }
.tone-corpus { --c: var(--tone-corpus); }

details > summary { cursor: pointer; font-weight: 600; }
.table-wrap { margin-top: 8px; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { padding: 5px 8px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
th { font-weight: 600; color: var(--muted); }
.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
tr.file { cursor: pointer; }
tr.file:hover, tr.file.open { background: var(--soft); }
button.path { all: unset; font-family: var(--mono); font-size: 13px; overflow-wrap: anywhere; cursor: pointer; }
button.path:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
tr.snippet > td { padding: 8px; background: var(--soft); }
tr.snippet p { margin-bottom: 6px; }
pre { max-height: 26em; margin: 0; padding: 10px 12px; overflow: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
.groups { display: grid; gap: 6px; margin-top: 8px; }
.group > summary { font-weight: 400; }
.group .count { margin: 0 10px; font-variant-numeric: tabular-nums; font-weight: 600; }
.group .reason { color: var(--muted); font-size: 13px; }
.paths { margin: 6px 0 4px; padding-left: 22px; font-size: 13px; }
.paths li { overflow-wrap: anywhere; }
.detail { margin-left: 8px; color: var(--muted); }
.skip-counts { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; list-style: none; font-size: 13px; }
`;

export const UI_SCRIPT = String.raw`
"use strict";
const TOKEN = new URLSearchParams(location.search).get("token") || "";
const $ = (id) => document.getElementById(id);
const fmt = (value) => Number(value).toLocaleString();
const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

let config = null;
let active = null;
let progress = null;
let renderQueued = false;
const slots = [];
const ruleBoxes = [];
const paramInputs = [];

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const key of Object.keys(attrs || {})) {
    const value = attrs[key];
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "class") el.className = value;
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

function size(bytes) {
  if (bytes < 1024) return fmt(bytes) + " B";
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return (value < 10 ? value.toFixed(1) : Math.round(value)) + " " + units[unit];
}

function api(path, options) {
  const init = { method: (options && options.method) || "GET", headers: { "x-repocurator-token": TOKEN } };
  if (options && options.body !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  return fetch(path, init);
}

async function load() {
  let response;
  try {
    response = await api("/api/config");
  } catch (error) {
    return showGeneral(["Could not reach the repocurator ui server. Start it again and open the URL it prints."]);
  }
  if (!response.ok) return showGeneral(["The server refused this page (" + response.status + "). Open the URL that repocurator ui printed."]);
  config = await response.json();
  $("version").textContent = "v" + config.tool.version;
  renderAuth(config.auth);
  buildOptions();
  $("preview").disabled = false;
  $("scrape").disabled = false;
}

function renderAuth(auth) {
  const limit = auth.rateLimit;
  const left = limit
    ? fmt(limit.remaining) + " of " + fmt(limit.limit) + " GitHub API requests left, resetting at " +
      new Date(auth.rateLimit.resetAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + "."
    : "GitHub did not report a rate limit.";
  let parts;
  if (auth.configured && auth.valid) {
    parts = [h("span", { class: "dot ok" }), h("span", null, "Signed in to GitHub as ", h("strong", null, auth.login), ". " + left)];
  } else if (auth.configured) {
    parts = [h("span", { class: "dot bad" }), h("span", null, h("strong", null, "GitHub rejected GITHUB_TOKEN. "),
      "Fix it or unset it, then restart repocurator ui. " + auth.error)];
  } else {
    parts = [h("span", { class: "dot warn" }), h("span", null, h("strong", null, "No GITHUB_TOKEN. "), left +
      " Each repo costs one request, or two with @ref. Set GITHUB_TOKEN in the environment or in .env for 5,000 an hour, then restart repocurator ui.")];
  }
  $("auth").replaceChildren(...parts);
}

function buildOptions() {
  for (const format of config.formats) $("format").append(h("option", { value: format, selected: format === config.defaults.format }, format));
  $("output").value = config.defaults.output;
  $("output-hint").textContent = "Relative paths start at " + config.cwd + ". A scrape replaces the dataset already in that directory.";
  $("shard-size").value = config.defaults.shardSize;
  slots.push(
    { prefix: "repos", list: $("errors-repos"), input: $("repos") },
    { prefix: "output", list: $("errors-output"), input: $("output") },
    { prefix: "--format", list: $("errors-format"), input: $("format") },
    { prefix: "--license", list: $("errors-license"), input: $("license") },
    { prefix: "--shard-size", list: $("errors-shard-size"), input: $("shard-size") },
    { prefix: "--disable", list: $("errors-rules"), input: null },
  );
  const rules = $("rules");
  for (const stage of config.stages) {
    const fieldset = h("fieldset", { class: "stage tone-" + stage }, h("legend", null, h("span", { class: "swatch", "aria-hidden": "true" }), stage));
    for (const rule of config.rules.filter((r) => r.stage === stage)) fieldset.append(ruleRow(rule));
    rules.append(fieldset);
  }
}

function ruleRow(rule) {
  const id = "rule-" + rule.id;
  const box = h("input", { type: "checkbox", id: id, checked: true, disabled: !rule.switchable, "aria-describedby": id + "-reason" });
  if (rule.switchable) ruleBoxes.push({ rule: rule, box: box });
  const row = h("div", { class: rule.switchable ? "rule" : "rule locked" },
    box,
    h("label", { for: id }, h("code", null, rule.id), rule.switchable ? null : h("span", { class: "tag" }, "always on")),
    h("p", { class: "reason", id: id + "-reason" }, rule.reason));
  for (const param of rule.params) {
    const inputId = "param-" + param.key;
    const input = h("input", paramAttributes(param, inputId));
    const errors = h("ul", { class: "errors", id: inputId + "-errors" });
    input.setAttribute("aria-describedby", inputId + "-errors");
    paramInputs.push({ param: param, input: input });
    slots.push({ prefix: param.flag, list: errors, input: input });
    row.append(h("div", { class: "param" }, h("label", { for: inputId }, capitalize(param.description)), input), errors);
  }
  return row;
}

function paramAttributes(param, id) {
  const base = { id: id, value: param.default, autocomplete: "off" };
  if (param.kind === "int") return Object.assign(base, { type: "number", min: param.min, step: 1, inputmode: "numeric" });
  if (param.kind === "ratio") return Object.assign(base, { type: "number", min: 0, max: 1, step: 0.01, inputmode: "decimal" });
  return Object.assign(base, { type: "text", spellcheck: "false", title: "A byte count, or a size such as 512KiB or 2MiB" });
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function requestBody(mode) {
  return {
    mode: mode,
    repos: $("repos").value,
    output: $("output").value,
    format: $("format").value,
    license: $("license").value,
    shardSize: $("shard-size").value,
    disable: ruleBoxes.filter((r) => !r.box.checked).map((r) => r.rule.id),
    params: Object.fromEntries(paramInputs.map((p) => [p.param.key, p.input.value])),
  };
}

function showErrors(errors) {
  for (const slot of slots) {
    slot.list.replaceChildren();
    if (slot.input) slot.input.removeAttribute("aria-invalid");
  }
  const general = [];
  for (const error of errors) {
    const slot = slots.find((s) => error.startsWith(s.prefix + ":"));
    if (!slot) {
      general.push(error);
      continue;
    }
    let text = error.slice(slot.prefix.length + 1).trim();
    if (slot.prefix === "repos") text = text.replace(/^(\d+):\s*/, "Line $1: ");
    slot.list.append(h("li", null, capitalize(text)));
    if (slot.input) slot.input.setAttribute("aria-invalid", "true");
  }
  showGeneral(general);
  const first = slots.find((s) => s.list.childElementCount > 0);
  if (first && general.length === 0) (first.input || first.list).scrollIntoView({ block: "center" });
}

function showGeneral(errors) {
  $("errors-general").replaceChildren(...errors.map((e) => h("li", null, capitalize(e))));
}

function showNotes(notes) {
  $("notes").replaceChildren(...notes.map((n) => h("li", null, capitalize(n))));
}

function setBusy(busy) {
  $("preview").disabled = busy;
  $("scrape").disabled = busy;
  $("cancel").hidden = !busy;
  $("cancel").disabled = false;
  $("cancel").textContent = "Cancel run";
}

async function start(mode) {
  if (active || !config) return;
  showErrors([]);
  showNotes([]);
  setBusy(true);
  let response;
  let payload;
  try {
    response = await api("/api/runs", { method: "POST", body: requestBody(mode) });
    payload = await response.json();
  } catch (error) {
    setBusy(false);
    return showGeneral(["Could not reach the repocurator ui server. Is it still running?"]);
  }
  if (response.status === 400) {
    setBusy(false);
    return showErrors(payload.errors);
  }
  if (response.status === 409) {
    showNotes(["Another run is still active, so it is shown here. Cancel it or wait for it to finish."]);
    return follow(payload.id, payload.mode);
  }
  if (!response.ok) {
    setBusy(false);
    return showGeneral([payload.error || "The server answered " + response.status + "."]);
  }
  showNotes(payload.warnings);
  return follow(payload.id, mode);
}

async function follow(id, mode) {
  active = { id: id, mode: mode };
  progress = { mode: mode, total: 0, current: -1, repos: [] };
  setBusy(true);
  render();
  let ended = false;
  try {
    const response = await api("/api/runs/" + id + "/events");
    if (!response.ok || !response.body) throw new Error("the server answered " + response.status);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      let end;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        let type = "message";
        let data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event: ")) type = line.slice(7);
          else if (line.startsWith("data: ")) data += line.slice(6);
        }
        ended = onEvent(type, JSON.parse(data)) || ended;
      }
    }
  } catch (error) {
    stopped("Lost the connection to the server: " + error.message + ".");
    ended = true;
  }
  if (!ended) stopped("The server closed the event stream before the run finished.");
  active = null;
  setBusy(false);
}

function onEvent(type, data) {
  if (type === "progress") {
    if (data.kind === "repo-start") {
      progress.total = data.total;
      progress.current = data.index;
      progress.repos[data.index] = { repo: data.repo, skipped: 0, result: null };
    } else if (progress.repos[progress.current]) {
      const repo = progress.repos[progress.current];
      if (data.kind === "skip") repo.skipped++;
      else if (data.kind === "repo-done") repo.result = data.result;
    }
    if (!renderQueued) {
      renderQueued = true;
      requestAnimationFrame(() => {
        renderQueued = false;
        if (progress) render();
      });
    }
    return false;
  }
  progress = null;
  if (type === "done") showResult(data);
  else if (type === "cancelled") {
    stopped(active.mode === "scrape" ? "Scrape cancelled. The previous dataset is unchanged." : "Preview cancelled.");
  } else {
    stopped("The run stopped: " + data.error + (active.mode === "scrape" ? ". The previous dataset is unchanged." : "."));
  }
  return true;
}

function render() {
  const verb = progress.mode === "scrape" ? "Scraping" : "Previewing";
  const current = progress.repos[progress.current];
  const finished = progress.repos.filter((r) => r && r.result).length;
  $("status").replaceChildren(
    h("p", null, current && !current.result
      ? verb + " " + current.repo + ", repo " + (progress.current + 1) + " of " + progress.total + "."
      : verb + "..."),
    h("progress", { max: progress.total || 1, value: finished, "aria-label": "Repositories finished" }),
  );
  $("body").replaceChildren(h("section", { class: "panel" },
    h("h2", null, "Repositories"),
    h("ol", { class: "live" }, progress.repos.map((r) => h("li", null, h("code", null, r.repo), " ",
      r.result ? resultLine(r.result) : "reading, " + fmt(r.skipped) + " skipped so far")))));
}

function resultLine(result) {
  if (result.status === "ok") return "kept " + fmt(result.kept) + " of " + fmt(result.entries) + " files";
  if (result.status === "license_rejected") return "license " + licenseText(result) + " is not in the allowlist";
  return "failed at " + result.stage + ": " + result.error;
}

function stopped(message) {
  $("status").replaceChildren(h("p", null, message));
}

function licenseText(result) {
  if (result.license) return result.license;
  return result.license_status === "none" ? "none (no license file)" : "unrecognized";
}

function showResult(result) {
  const repos = result.mode === "preview" ? result.repos : result.repos.map((r) => ({ result: r, kept: null, skipped: null }));
  $("status").replaceChildren(h("p", null, result.mode === "preview"
    ? "Preview finished. Nothing was written."
    : "Scrape finished. The dataset is in " + result.dir + "."));
  $("body").replaceChildren(
    totalsView(result.totals),
    ...(result.mode === "scrape" ? [outputView(result)] : []),
    ...repos.map(repoView),
  );
}

function totalsView(t) {
  return h("section", { class: "panel totals", "aria-labelledby": "totals-title" },
    h("h2", { id: "totals-title" }, "Totals"),
    h("dl", { class: "facts" },
      fact("Repositories", fmt(t.repos)),
      fact("Curated", fmt(t.repos_ok)),
      fact("License rejected", fmt(t.repos_license_rejected)),
      fact("Failed", fmt(t.repos_failed)),
      fact("Files seen", fmt(t.entries)),
      fact("Kept", fmt(t.records) + " (" + size(t.record_bytes) + ")"),
      fact("Skipped", fmt(sum(t.skipped)))),
    sieve(t.records, t.skipped));
}

function fact(term, value) {
  return h("div", null, h("dt", null, term), h("dd", null, value));
}

function sieve(kept, skipped) {
  const parts = [{ tone: "kept", label: "kept", count: kept }].concat(config.stages.map((stage) => ({
    tone: stage,
    label: "skipped at " + stage,
    count: config.rules.filter((r) => r.stage === stage).reduce((n, r) => n + (skipped[r.id] || 0), 0),
  }))).filter((p) => p.count > 0);
  const described = parts.map((p) => p.label + " " + fmt(p.count)).join(", ");
  return h("figure", { class: "sieve" },
    h("div", { class: "sieve-bar", role: "img", "aria-label": described || "no files" }, parts.map((p) => {
      const segment = h("span", { class: "seg tone-" + p.tone, title: p.label + ": " + fmt(p.count) });
      segment.style.flexGrow = String(p.count);
      return segment;
    })),
    h("figcaption", null, parts.map((p) => h("span", { class: "key tone-" + p.tone }, h("i", { "aria-hidden": "true" }), p.label + " " + fmt(p.count)))));
}

function outputView(result) {
  const output = result.output;
  return h("section", { class: "panel", "aria-labelledby": "output-title" },
    h("h2", { id: "output-title" }, "Files written"),
    h("p", null, h("code", null, result.dir)),
    h("div", { class: "table-wrap" }, h("table", null,
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "File"), h("th", { scope: "col" }, "Contents"), h("th", { scope: "col", class: "num" }, "Size"))),
      h("tbody", null,
        h("tr", null, h("td", null, h("code", null, "manifest.json")), h("td", null, "every repo, rule and shard"), h("td")),
        output.shards.map((s) => h("tr", null, h("td", null, h("code", null, s.file)), h("td", null, fmt(s.records) + " records"), h("td", { class: "num" }, size(s.bytes)))),
        output.skip_ledger ? h("tr", null, h("td", null, h("code", null, output.skip_ledger)), h("td", null, "skip ledger"), h("td")) : null))));
}

function repoView(item) {
  const r = item.result;
  const head = h("header", { class: "repo-head" },
    h("h3", null, h("code", null, r.repo + (r.requested_ref ? "@" + r.requested_ref : ""))),
    h("span", { class: "badge badge-" + r.status }, r.status.replace("_", " ")));
  if (r.status === "failed") return h("article", { class: "panel" }, head, h("p", { class: "problem" }, "Failed at " + r.stage + ": " + r.error));
  if (r.status === "license_rejected") {
    return h("article", { class: "panel" }, head, h("p", null, "License " + licenseText(r) + " is not in the allowlist, so the repo was not cloned."));
  }
  return h("article", { class: "panel" }, head,
    h("dl", { class: "facts" },
      fact("Commit", h("code", { title: r.commit_sha }, r.commit_sha.slice(0, 12))),
      fact("License", licenseText(r)),
      fact("Kept", fmt(r.kept) + " of " + fmt(r.entries) + " (" + size(r.kept_bytes) + ")"),
      fact("Skipped", fmt(sum(r.skipped)))),
    sieve(r.kept, r.skipped),
    item.kept ? keptView(item.kept) : null,
    item.skipped ? skippedView(item.skipped) : skipCounts(r.skipped));
}

function lazy(details, build) {
  details.addEventListener("toggle", () => {
    if (details.open && !details.dataset.built) {
      details.dataset.built = "true";
      details.append(build());
    }
  });
  return details;
}

function keptView(files) {
  return lazy(h("details", null, h("summary", null, "Kept files (" + fmt(files.length) + ")")), () => {
    if (files.length === 0) return h("p", { class: "muted" }, "No file passed every rule.");
    return h("div", { class: "table-wrap" }, h("table", null,
      h("thead", null, h("tr", null,
        h("th", { scope: "col" }, "Path"), h("th", { scope: "col" }, "Language"),
        h("th", { scope: "col", class: "num" }, "Lines"), h("th", { scope: "col", class: "num" }, "Size"))),
      h("tbody", null, files.map(keptRow))));
  });
}

function keptRow(file) {
  const button = h("button", { type: "button", class: "path", "aria-expanded": "false" }, file.path);
  const row = h("tr", { class: "file" },
    h("td", null, button),
    h("td", null, file.language || "unknown"),
    h("td", { class: "num" }, fmt(file.lines)),
    h("td", { class: "num" }, size(file.size_bytes)));
  let open = null;
  row.addEventListener("click", () => {
    if (open) {
      open.remove();
      open = null;
    } else {
      open = h("tr", { class: "snippet" }, h("td", { colspan: 4 },
        file.size_bytes > config.snippetBytes ? h("p", { class: "muted" }, "The first " + size(config.snippetBytes) + " of " + size(file.size_bytes) + ".") : null,
        h("pre", null, h("code", null, file.snippet))));
      row.after(open);
    }
    row.classList.toggle("open", open !== null);
    button.setAttribute("aria-expanded", String(open !== null));
  });
  return row;
}

function skippedView(skips) {
  return lazy(h("details", null, h("summary", null, "Skipped files (" + fmt(skips.length) + "), by rule")), () => {
    if (skips.length === 0) return h("p", { class: "muted" }, "No file was skipped.");
    const groups = h("div", { class: "groups" });
    for (const rule of config.rules) {
      const own = skips.filter((s) => s.rule === rule.id);
      if (own.length === 0) continue;
      groups.append(lazy(h("details", { class: "group" },
        h("summary", null, h("code", null, rule.id), h("span", { class: "count" }, fmt(own.length)), h("span", { class: "reason" }, rule.reason))),
        () => h("ul", { class: "paths" }, own.map((s) => h("li", null, h("code", null, s.path), s.detail ? h("span", { class: "detail" }, s.detail) : null)))));
    }
    return groups;
  });
}

function skipCounts(counts) {
  const rows = config.rules.filter((r) => counts[r.id]).map((r) => h("li", null, h("code", null, r.id), " " + fmt(counts[r.id])));
  return rows.length === 0 ? null : h("ul", { class: "skip-counts", "aria-label": "Skipped files by rule" }, rows);
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  start("preview");
});
$("scrape").addEventListener("click", () => start("scrape"));
$("cancel").addEventListener("click", async () => {
  if (!active) return;
  $("cancel").disabled = true;
  $("cancel").textContent = "Cancelling...";
  await api("/api/runs/" + active.id + "/cancel", { method: "POST" }).catch(() => {});
});
load();
`;

export const UI_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>repocurator</title>
<style>${STYLE}</style>
</head>
<body>
<header class="top">
  <div class="brand"><h1>repocurator</h1><span id="version" class="muted"></span></div>
  <div id="auth" class="auth" role="status">Checking GitHub access...</div>
</header>
<main>
  <form id="form" class="controls" novalidate>
    <div class="field">
      <label for="repos">Repositories</label>
      <textarea id="repos" rows="8" spellcheck="false" autocomplete="off" aria-describedby="repos-hint errors-repos"
        placeholder="sindresorhus/slugify&#10;expressjs/express@4.x   # a branch or tag&#10;https://github.com/tj/commander.js"></textarea>
      <p id="repos-hint" class="hint">One per line: owner/name, owner/name@ref, or a GitHub URL. # starts a comment.</p>
      <ul id="errors-repos" class="errors"></ul>
    </div>
    <div class="actions">
      <button type="submit" id="preview" class="primary" disabled>Preview</button>
      <button type="button" id="scrape" disabled>Scrape</button>
      <button type="button" id="cancel" hidden>Cancel run</button>
    </div>
    <ul id="errors-general" class="errors" role="alert"></ul>
    <ul id="notes" class="notes" role="status"></ul>
    <fieldset>
      <legend>Output</legend>
      <div class="field">
        <label for="output">Dataset directory</label>
        <input type="text" id="output" spellcheck="false" autocomplete="off" aria-describedby="output-hint errors-output">
        <p id="output-hint" class="hint"></p>
        <ul id="errors-output" class="errors"></ul>
      </div>
      <div class="field">
        <label for="format">Record format</label>
        <select id="format" aria-describedby="errors-format"></select>
        <ul id="errors-format" class="errors"></ul>
      </div>
      <div class="field">
        <label for="shard-size">Largest shard file</label>
        <input type="text" id="shard-size" spellcheck="false" autocomplete="off" aria-describedby="errors-shard-size">
        <ul id="errors-shard-size" class="errors"></ul>
      </div>
      <div class="field">
        <label for="license">Allowed licenses</label>
        <input type="text" id="license" spellcheck="false" autocomplete="off" placeholder="mit, apache-2.0" aria-describedby="license-hint errors-license">
        <p id="license-hint" class="hint">SPDX ids, comma separated. Leave empty to admit every repo, unlicensed ones included.</p>
        <ul id="errors-license" class="errors"></ul>
      </div>
    </fieldset>
    <div class="rules-intro">
      <h2>Rules, in the order they run</h2>
      <p class="hint">Each file is skipped by the first rule that matches it. Rules marked always on keep the dataset valid UTF-8 text with bounded memory.</p>
      <ul id="errors-rules" class="errors"></ul>
    </div>
    <div id="rules" class="controls"></div>
  </form>
  <div class="results">
    <section id="status" class="panel status" aria-live="polite">
      <p>Nothing has run yet.</p>
      <p class="muted">Paste repositories and choose Preview to see which files would be kept and which rule skips each of the rest. Nothing is written until you choose Scrape.</p>
    </section>
    <div id="body" class="results"></div>
  </div>
</main>
<script>${UI_SCRIPT}</script>
</body>
</html>
`;
