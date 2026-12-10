// The page `repocurator ui` serves: one self-contained document with no external resource,
// so it works offline. It builds its options from GET /api/config and names no rule itself.
// Text from scraped repos only ever reaches the DOM through text nodes.

const STYLE = String.raw`
:root {
  color-scheme: light;
  --paper: #ffffff;
  --ink: #000000;
  --graphite: #5e5e5e;
  --hairline: #d4d4d4;
  --wash: #f2f2f2;
  --hatch: repeating-linear-gradient(135deg, var(--ink) 0 1.5px, var(--paper) 1.5px 6px);
  --stripes: linear-gradient(135deg, var(--ink) 0 18%, transparent 18% 50%, var(--ink) 50% 68%, transparent 68%);
  --ease: cubic-bezier(0.2, 0.7, 0.2, 1);
  --rule-line: linear-gradient(var(--ink), var(--ink));
  --ui: Bahnschrift, "DIN Alternate", "DIN Next", "Roboto Condensed", "Arial Narrow", sans-serif;
  --code: Consolas, "Cascadia Mono", "SF Mono", Menlo, monospace;
}
* { box-sizing: border-box; }
html { background: var(--paper); }
body { margin: 0; color: var(--ink); background: var(--paper); font: 15px/1.5 var(--ui); font-variant-numeric: tabular-nums; }
h1, h2, h3, p { margin: 0; }
code, pre, textarea, .path { font-family: var(--code); font-size: 13.5px; }
button, input, select, textarea { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.muted { color: var(--graphite); }

.masthead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 28px; padding: 22px 32px 18px; border-bottom: 3px solid var(--ink); }
.masthead h1 { font-size: clamp(28px, 3.2vw + 10px, 44px); line-height: 1; font-weight: 700; font-stretch: 80%; letter-spacing: -0.01em; }
#version { color: var(--graphite); font-size: 15px; }
.auth { flex: 1 1 320px; display: flex; justify-content: flex-end; gap: 10px; align-items: baseline; max-width: 100%; color: var(--graphite); font-size: 14px; text-align: right; }
.auth strong { color: var(--ink); font-weight: 600; }
.chip { flex: none; padding: 1px 8px; font-size: 13px; font-weight: 600; line-height: 1.5; border: 1.5px solid var(--ink); }
.chip.solid { color: var(--paper); background: var(--ink); }

.sheet { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); align-items: start; max-width: 1480px; margin: 0 auto; }
.intake { position: sticky; top: 0; display: grid; gap: 18px; max-height: 100vh; overflow-y: auto; padding: 26px 28px 40px 32px; }
.proof { min-width: 0; min-height: calc(100vh - 80px); padding: 26px 32px 64px; border-left: 1px solid var(--hairline); }

.field { display: grid; gap: 6px; }
.field > label, .intake h2 { font-size: 15px; font-weight: 600; }
.hint { color: var(--graphite); font-size: 13px; }
textarea, input[type="text"], input[type="number"], select {
  width: 100%; padding: 8px 10px; background: var(--paper); border: 1.5px solid var(--ink); border-radius: 0;
}
textarea { min-height: 11em; resize: vertical; line-height: 1.65; }
textarea::placeholder, input::placeholder { color: #8a8a8a; }
select { appearance: none; background-image: linear-gradient(45deg, transparent 50%, var(--ink) 50%), linear-gradient(135deg, var(--ink) 50%, transparent 50%); background-position: calc(100% - 17px) 55%, calc(100% - 12px) 55%; background-size: 5px 5px; background-repeat: no-repeat; padding-right: 30px; }
[aria-invalid="true"] { border-width: 3px; }
.errors, .notes { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 13.5px; }
.errors li { padding: 4px 9px; color: var(--paper); background: var(--ink); }
.notes li { padding: 3px 9px; border-left: 3px solid var(--ink); }
.errors:empty, .notes:empty { display: none; }

.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.actions button { position: relative; padding: 9px 20px; font-size: 15px; font-weight: 600; border: 2px solid var(--ink); border-radius: 0; cursor: pointer;
  transition: transform 140ms var(--ease), box-shadow 140ms var(--ease), color 200ms var(--ease); }
#preview { color: var(--paper); background: var(--ink); }
#preview:hover:not(:disabled) { transform: translate(-2px, -2px); box-shadow: 3px 3px 0 var(--graphite); }
#preview:active:not(:disabled) { transform: none; box-shadow: 0 0 0 var(--graphite); transition-duration: 60ms; }
.wipe { isolation: isolate; overflow: hidden; background: var(--paper); }
.wipe::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--ink); transform: scaleX(0); transform-origin: left; transition: transform 260ms var(--ease); }
.wipe:hover:not(:disabled), .wipe:focus-visible { color: var(--paper); }
.wipe:hover:not(:disabled)::before, .wipe:focus-visible::before { transform: scaleX(1); }
.wipe:active:not(:disabled) { transform: translateY(1px); }
#cancel { padding: 9px 4px; background: none; border-color: transparent; text-decoration: underline; text-underline-offset: 3px; }
#cancel:hover { text-decoration-thickness: 2px; }
.actions button:disabled { color: var(--graphite); background: var(--wash); border-color: var(--hairline); cursor: not-allowed; }
.actions button:disabled::before { display: none; }

details.drawer { border-top: 1px solid var(--ink); }
details.drawer > summary { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 12px 0; cursor: pointer; list-style: none; font-weight: 600; }
details.drawer > summary::-webkit-details-marker { display: none; }
details.drawer > summary::after {
  content: ""; flex: none; width: 13px; height: 13px; align-self: center;
  background: var(--rule-line) center / 13px 2px no-repeat, var(--rule-line) center / 2px 13px no-repeat;
  transition: background-size 260ms var(--ease), transform 260ms var(--ease);
}
details.drawer[open] > summary::after { background-size: 13px 2px, 2px 0; transform: rotate(180deg); }
details.drawer > summary:hover::after { transform: rotate(90deg); }
details.drawer[open] > summary:hover::after { transform: rotate(180deg); }
details.drawer.closing > summary::after, details.drawer.closing > summary:hover::after { background-size: 13px 2px, 2px 13px; transform: none; }
details.drawer > summary .state { flex: 1; overflow: hidden; color: var(--graphite); font-weight: 400; font-size: 13.5px; text-align: right; white-space: nowrap; text-overflow: ellipsis; }
.drawer-body { display: grid; gap: 16px; padding: 4px 0 18px; overflow: hidden; }

.stage h3 { margin: 6px 0 2px; font-size: 13.5px; font-weight: 600; color: var(--graphite); }
.rules { margin: 0; padding: 0; list-style: none; counter-reset: rule; }
.rule { counter-increment: rule; display: grid; grid-template-columns: 22px 18px minmax(0, 1fr); gap: 0 8px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--hairline); }
.rule::before { content: counter(rule); color: var(--graphite); font-size: 12px; text-align: right; }
.rule input[type="checkbox"] { width: 15px; height: 15px; margin: 0; transform: translateY(2px); accent-color: var(--ink); }
.rule > label code { font-size: 13.5px; background: var(--rule-line) left 55% / 0 1.5px no-repeat; transition: background-size 280ms var(--ease), color 280ms var(--ease); }
.rule.off > label code { color: var(--graphite); background-size: 100% 1.5px; }
.rule > label { cursor: pointer; }
.rule.locked > label code { color: var(--graphite); }
.rule .reason, .rule .param, .rule .errors { grid-column: 3; }
.rule .reason { color: var(--graphite); font-size: 13px; line-height: 1.4; }
.rule .param { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 6px; font-size: 13px; }
.rule .param input { width: 9em; padding: 4px 7px; border-width: 1px; }
.tag { margin-left: 8px; font-size: 12px; color: var(--graphite); }

#status { display: grid; gap: 10px; margin-bottom: 24px; }
#status .lead { font-size: 21px; font-weight: 600; line-height: 1.3; font-stretch: 90%; }
.empty { display: grid; gap: 18px; max-width: 64ch; padding-top: 8px; }
#status .empty .lead { font-size: 26px; font-weight: 600; line-height: 1.25; font-stretch: 85%; }
.sample { margin: 0; padding: 0; list-style: none; border-top: 2px solid var(--ink); }
.sample li { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid var(--hairline); animation: row-in 420ms var(--ease) both; animation-delay: calc(300ms + var(--i, 0) * 140ms); }
.sample s { text-decoration: none; background: var(--rule-line) left 55% / 100% 1.5px no-repeat; animation: strike 480ms var(--ease) both; animation-delay: 900ms; }
.meter { height: 6px; border: 1px solid var(--ink); background: var(--paper); }
.meter.running { background-image: var(--stripes); background-size: 8px 8px; animation: crawl 700ms linear infinite; }
.meter span { display: block; height: 100%; background: var(--ink); transition: width 400ms var(--ease); }
.live { margin: 0; padding: 0; list-style: none; font-size: 14px; }
.live li { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid var(--hairline); overflow-wrap: anywhere; }

.totals { display: grid; gap: 12px; padding-bottom: 26px; }
.totals .lead { font-size: 26px; font-weight: 600; line-height: 1.25; font-stretch: 85%; max-width: 40ch; }
.sieve { display: grid; gap: 6px; margin: 0; }
.sieve-bar { position: relative; display: flex; height: 14px; border: 1.5px solid var(--ink); }
.reveal .sieve-bar::after { content: ""; position: absolute; inset: 0; background: var(--paper); transform-origin: right; transition: transform 900ms var(--ease) 250ms; }
.reveal.in .sieve-bar::after { transform: scaleX(0); }
.totals .sieve-bar { height: 22px; }
.seg { min-width: 2px; }
.seg.kept { background: var(--ink); }
.seg.cut { background: var(--hatch); }
.sieve figcaption { display: flex; flex-wrap: wrap; gap: 2px 18px; font-size: 13px; color: var(--graphite); }
.key::before { content: ""; display: inline-block; width: 10px; height: 10px; margin-right: 6px; border: 1px solid var(--ink); vertical-align: -1px; }
.key.kept::before { background: var(--ink); }
.key.cut::before { background: var(--hatch); }

.advisories { position: relative; display: grid; gap: 12px; margin-bottom: 26px; padding: 22px 18px 18px; border: 1.5px solid var(--ink); }
.advisories::before { content: ""; position: absolute; top: -1.5px; left: -1.5px; right: -1.5px; height: 8px; background: var(--hatch); border-bottom: 1.5px solid var(--ink); transform-origin: left; }
.advisories h3 { font-size: 17px; font-weight: 700; font-stretch: 90%; }
.advisories ul { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
.advisories li { display: grid; gap: 6px; padding-left: 14px; border-left: 3px solid var(--ink); max-width: 75ch; }
.advisory-repos { color: var(--graphite); font-size: 13.5px; overflow-wrap: anywhere; }
.advisory-fix { position: relative; justify-self: start; min-height: 38px; padding: 6px 14px; font-size: 14px; font-weight: 600; border: 1.5px solid var(--ink); border-radius: 0; cursor: pointer; transition: color 200ms var(--ease); }
.repo, .written { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 25px 0 28px; }
.repo::before, .written::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--ink); transform-origin: left; }
.reveal { opacity: 0; transform: translateY(18px); transition: opacity 560ms var(--ease) 120ms, transform 560ms var(--ease) 120ms; }
.reveal.in { opacity: 1; transform: none; }
.reveal::before { transform: scaleX(0); transition: transform 620ms var(--ease); }
.reveal.in::before { transform: scaleX(1); }
.repo-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; }
.repo-head h3 { font-size: 17px; font-weight: 700; overflow-wrap: anywhere; }
.repo-head h3 code { font-size: 17px; }
.repo-meta { color: var(--graphite); font-size: 14px; }
.repo-meta code { font-size: 13px; }
.count { font-size: 15px; font-weight: 600; white-space: nowrap; }
.problem { padding: 10px 12px; border-left: 3px solid var(--ink); overflow-wrap: anywhere; }

.filters { display: flex; flex-wrap: wrap; gap: 0; }
.filters button { position: relative; padding: 5px 12px; font-size: 13.5px; border: 1.5px solid var(--ink); border-radius: 0; cursor: pointer; transition: color 200ms var(--ease); }
.filters button + button { margin-left: -1.5px; }
.filters button[aria-pressed="true"] { color: var(--paper); }
.filters button[aria-pressed="true"]::before { transform: scaleX(1); }
.cuts { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; list-style: none; font-size: 13.5px; color: var(--graphite); }
.cuts code { color: var(--ink); }

.ledger-wrap { overflow-x: auto; }
table.ledger { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 14px; }
.ledger .col-lang { width: 8.5em; }
.ledger .col-num { width: 5.5em; }
.ledger th { padding: 6px 10px 6px 0; font-size: 13px; font-weight: 400; color: var(--graphite); text-align: left; border-bottom: 1.5px solid var(--ink); }
.ledger td { padding: 6px 10px 6px 0; vertical-align: baseline; border-bottom: 1px solid var(--hairline); }
.ledger .num { text-align: right; white-space: nowrap; }
.ledger td.lang { color: var(--graphite); white-space: nowrap; }
.path { all: unset; overflow-wrap: anywhere; cursor: pointer; background: var(--rule-line) left 100% / 0 1px no-repeat; transition: background-size 220ms var(--ease); }
.ledger tbody tr { transition: background-color 180ms var(--ease); }
tr.kept:hover, tr.kept.open { background: var(--wash); }
tr.kept:hover .path, .path:focus-visible, tr.kept.open .path { background-size: 100% 1px; }
tr.cut td.file { color: var(--graphite); }
tr.cut s { text-decoration: none; background: var(--rule-line) left 55% / 100% 1.5px no-repeat; }
tr.enter { animation: row-in 380ms var(--ease) both; animation-delay: calc(var(--i, 0) * 22ms); }
tr.enter s { animation: strike 420ms var(--ease) both; animation-delay: calc(160ms + var(--i, 0) * 22ms); }
.reveal tr.enter, .reveal tr.enter s { animation-play-state: paused; }
.reveal.in tr.enter, .reveal.in tr.enter s { animation-play-state: running; }
td.margin { overflow: hidden; text-align: right; white-space: nowrap; text-overflow: ellipsis; }
td.margin code { font-size: 13px; }
td.margin .detail { margin-left: 8px; color: var(--graphite); font-size: 13px; }
tr.snippet > td { padding: 0 0 14px; background: var(--wash); }
tr.snippet .note { padding: 8px 12px 0; font-size: 13px; color: var(--graphite); }
pre { max-height: 28em; margin: 0; padding: 12px 14px; overflow: auto; background: var(--paper); border: 1px solid var(--ink); border-width: 0 0 0 3px; }
tr.snippet > td > * { animation: drop 320ms var(--ease) both; }
.more { justify-self: start; padding: 6px 0; background: none; border: 0; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.more:hover { text-decoration-thickness: 2px; }

@keyframes row-in { from { opacity: 0; transform: translateX(-8px); } }
@keyframes strike { from { background-size: 0 1.5px; } }
@keyframes drop { from { opacity: 0; clip-path: inset(0 0 100% 0); transform: translateY(-6px); } to { opacity: 1; clip-path: inset(0); transform: none; } }
@keyframes crawl { to { background-position: 8px 0; } }
@keyframes settle { from { opacity: 0; transform: translateY(8px); } }
#status > * { animation: settle 360ms var(--ease) both; }
#status.live-update > * { animation: none; }

.written table { width: 100%; border-collapse: collapse; font-size: 14px; }
.written td { padding: 6px 10px 6px 0; border-bottom: 1px solid var(--hairline); }
.written .num { text-align: right; white-space: nowrap; }

.totals .lead, #status .empty .lead { font-size: clamp(21px, 1.4vw + 14px, 28px); }

@media (max-width: 1100px) {
  .sheet { grid-template-columns: minmax(280px, 320px) minmax(0, 1fr); }
  .intake { padding: 22px 20px 36px 24px; }
  .proof { padding: 22px 24px 56px; }
  .masthead { padding: 18px 24px 16px; }
}
@media (max-width: 860px) {
  .sheet { grid-template-columns: minmax(0, 1fr); }
  .intake { position: static; max-height: none; overflow: visible; padding: 20px 16px 8px; }
  .proof { min-height: 0; padding: 20px 16px 48px; border-left: 0; border-top: 1px solid var(--hairline); }
  .masthead { padding: 16px; }
  .auth { flex-basis: 100%; justify-content: flex-start; text-align: left; font-size: 13px; }
  body { padding-bottom: calc(68px + env(safe-area-inset-bottom, 0px)); }
  .actions { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2; flex-wrap: nowrap; padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px)); background: var(--paper); border-top: 1.5px solid var(--ink); }
  .actions button { flex: 1 1 auto; min-height: 44px; }
  #cancel { flex: 0 0 auto; }
  .filters button { min-height: 40px; padding: 6px 14px; }
  details.drawer > summary { min-height: 44px; align-items: center; }
  td.margin .detail { display: none; }
  .ledger .col-lang, .ledger td.lang { width: 0; padding: 0; overflow: hidden; font-size: 0; }
  .ledger .col-num { width: 4.5em; }
}
@media (max-width: 420px) {
  .repo-head h3, .repo-head h3 code { font-size: 15px; }
  .ledger .col-num { width: 3.8em; }
  .ledger, code, .path { font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  .reveal { opacity: 1; transform: none; }
  .reveal::before, .reveal .sieve-bar::after { transform: none; }
  .reveal .sieve-bar::after { display: none; }
}
`;

export const UI_SCRIPT = String.raw`
"use strict";
const TOKEN = new URLSearchParams(location.search).get("token") || "";
const $ = (id) => document.getElementById(id);
const fmt = (value) => Number(value).toLocaleString();
const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
const plural = (n, one, many) => fmt(n) + " " + (n === 1 ? one : many);
const STAGE_NAMES = { dir: "Folders", entry: "File names and sizes", bytes: "Raw bytes", text: "File contents", corpus: "Across the whole run" };
const LEDGER_PAGE = 300;
const ANIMATED_ROWS = 60;
const PERMISSIVE_LICENSES = ["mit", "apache-2.0", "bsd-2-clause", "bsd-3-clause", "isc"];
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const revealer = !reducedMotion && "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("in");
        revealer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 })
  : null;

function reveal(el) {
  if (!revealer) return el;
  el.classList.add("reveal");
  revealer.observe(el);
  return el;
}

function setupDrawer(details) {
  const summary = details.querySelector("summary");
  const body = details.querySelector(".drawer-body");
  let running = null;
  summary.addEventListener("click", (event) => {
    if (reducedMotion) return;
    event.preventDefault();
    if (running) running.cancel();
    const opening = !details.open || details.classList.contains("closing");
    details.classList.toggle("closing", !opening);
    details.open = true;
    const from = running ? body.getBoundingClientRect().height : opening ? 0 : body.scrollHeight;
    const to = opening ? body.scrollHeight : 0;
    running = body.animate([{ height: from + "px", opacity: opening ? 0 : 1 }, { height: to + "px", opacity: opening ? 1 : 0 }],
      { duration: opening ? 320 : 240, easing: EASE });
    running.onfinish = () => {
      running = null;
      details.classList.remove("closing");
      if (!opening) details.open = false;
    };
  });
}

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
    ? fmt(limit.remaining) + " of " + fmt(limit.limit) + " GitHub requests left until " +
      new Date(limit.resetAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + "."
    : "GitHub did not report a rate limit.";
  let parts;
  if (auth.configured && auth.valid) {
    parts = [h("span", { class: "chip" }, "Token"), h("span", null, "Signed in as ", h("strong", null, auth.login), ". " + left)];
  } else if (auth.configured) {
    parts = [h("span", { class: "chip solid" }, "Token rejected"), h("span", null,
      "Fix GITHUB_TOKEN or unset it, then restart repocurator ui. " + auth.error)];
  } else {
    parts = [h("span", { class: "chip" }, "No token"), h("span", null, left +
      " Each repo costs one request, two with @ref. Set GITHUB_TOKEN for 5,000 an hour.")];
  }
  $("auth").replaceChildren(...parts);
}

function buildOptions() {
  for (const format of config.formats) $("format").append(h("option", { value: format, selected: format === config.defaults.format }, format));
  $("output").value = config.defaults.output;
  $("output-hint").textContent = "Relative to " + config.cwd + ". A scrape replaces the dataset already there.";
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
    const own = config.rules.filter((r) => r.stage === stage);
    if (own.length === 0) continue;
    rules.append(h("li", { class: "stage" }, h("h3", null, STAGE_NAMES[stage] || stage)));
    for (const rule of own) rules.append(ruleRow(rule));
  }
  for (const id of ["output", "format", "license", "shard-size"]) $(id).addEventListener("input", summarizeOutput);
  $("rules").addEventListener("input", summarizeRules);
  summarizeOutput();
  summarizeRules();
}

function ruleRow(rule) {
  const id = "rule-" + rule.id;
  const box = h("input", { type: "checkbox", id: id, checked: true, disabled: !rule.switchable, "aria-describedby": id + "-reason" });
  if (rule.switchable) ruleBoxes.push({ rule: rule, box: box });
  box.addEventListener("change", () => row.classList.toggle("off", !box.checked));
  const row = h("li", { class: rule.switchable ? "rule" : "rule locked" },
    box,
    h("label", { for: id }, h("code", null, rule.id), rule.switchable ? null : h("span", { class: "tag" }, "always on")),
    h("p", { class: "reason", id: id + "-reason" }, capitalize(rule.reason)));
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

function summarizeOutput() {
  const license = $("license").value.trim();
  $("output-state").textContent = ($("output").value.trim() || "no directory") + ", " + $("format").value +
    (license ? ", only " + license : ", any license");
}

function summarizeRules() {
  const off = ruleBoxes.filter((r) => !r.box.checked).length;
  const tuned = paramInputs.filter((p) => String(p.input.value) !== String(p.param.default)).length;
  const parts = [off === 0 ? "all " + config.rules.length + " on" : plural(off, "rule", "rules") + " off"];
  if (tuned > 0) parts.push(plural(tuned, "threshold", "thresholds") + " changed");
  $("rules-state").textContent = parts.join(", ");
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
    const drawer = slot.list.closest("details");
    if (drawer) drawer.open = true;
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
  $("cancel").textContent = "Cancel";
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
    showNotes(["Another run is still going, so it is shown here. Cancel it or wait for it to finish."]);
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
  const bar = h("span");
  bar.style.width = (progress.total ? (finished / progress.total) * 100 : 0) + "%";
  $("status").classList.add("live-update");
  $("status").replaceChildren(
    h("p", { class: "lead" }, current && !current.result
      ? verb + " " + current.repo + ", " + (progress.current + 1) + " of " + progress.total
      : verb + "…"),
    h("div", { class: "meter running", role: "progressbar", "aria-label": "Repositories finished", "aria-valuemin": 0,
      "aria-valuemax": progress.total || 1, "aria-valuenow": finished }, bar),
    h("ul", { class: "live" }, progress.repos.map((r) => h("li", null, h("code", null, r.repo),
      h("span", { class: "muted" }, r.result ? resultLine(r.result) : "reading, " + fmt(r.skipped) + " cut so far")))));
  $("body").replaceChildren();
}

function resultLine(result) {
  if (result.status === "ok") return "kept " + fmt(result.kept) + " of " + fmt(result.entries);
  if (result.status === "license_rejected") return "license " + licenseText(result) + " not allowed";
  return "failed at " + result.stage;
}

function stopped(message) {
  $("status").classList.remove("live-update");
  $("status").replaceChildren(h("p", { class: "lead" }, message));
}

function licenseText(result) {
  if (result.license) return result.license;
  return result.license_status === "none" ? "none" : "unrecognized";
}

function licenseLabel(result) {
  if (result.license) return result.license + " license";
  return result.license_status === "none" ? "No license" : "Unidentified license";
}

function showResult(result) {
  const repos = result.mode === "preview" ? result.repos : result.repos.map((r) => ({ result: r, kept: null, skipped: null }));
  $("status").classList.remove("live-update");
  $("status").replaceChildren(h("p", { class: "muted" }, result.mode === "preview"
    ? "Preview finished. Nothing was written."
    : "Scrape finished and written to " + result.dir + "."));
  $("body").replaceChildren(
    totalsView(result.totals),
    ...(result.advisories && result.advisories.length > 0 ? [advisoriesView(result.advisories)] : []),
    ...(result.mode === "scrape" ? [writtenView(result)] : []),
    ...repos.map(repoView),
  );
  for (const section of $("body").children) reveal(section);
}

function totalsView(t) {
  const skipped = sum(t.skipped);
  const unread = [];
  if (t.repos_license_rejected > 0) {
    unread.push(t.repos_license_rejected === 1 ? "1 repo refused for its license" : fmt(t.repos_license_rejected) + " repos refused for their licenses");
  }
  if (t.repos_failed > 0) unread.push(plural(t.repos_failed, "repo", "repos") + " failed");
  return h("section", { class: "totals", "aria-label": "Totals" },
    h("p", { class: "lead" }, "Kept " + fmt(t.records) + " of " + plural(t.entries, "file", "files") + " (" + size(t.record_bytes) +
      ") from " + plural(t.repos_ok, "repository", "repositories") + "."),
    unread.length ? h("p", null, capitalize(unread.join(", ")) + ".") : null,
    sieve(t.records, skipped));
}

function sieve(kept, cut) {
  const parts = [{ tone: "kept", label: "kept", count: kept }, { tone: "cut", label: "cut", count: cut }].filter((p) => p.count > 0);
  const described = parts.map((p) => p.label + " " + fmt(p.count)).join(", ");
  return h("figure", { class: "sieve" },
    h("div", { class: "sieve-bar", role: "img", "aria-label": described || "no files" }, parts.map((p) => {
      const segment = h("span", { class: "seg " + p.tone });
      segment.style.flexGrow = String(p.count);
      return segment;
    })),
    h("figcaption", null, parts.map((p) => h("span", { class: "key " + p.tone }, p.label + " " + fmt(p.count)))));
}

function advisoriesView(advisories) {
  return h("section", { class: "advisories", "aria-label": "Licenses to check" },
    h("h3", null, "Check these licenses before you publish"),
    h("ul", null, advisories.map((a) => h("li", null,
      h("p", null, a.message),
      h("p", { class: "advisory-repos" }, a.repos.map((repo, i) => [i > 0 ? ", " : "", h("code", null, repo)])),
      a.kind === "unlicensed" ? h("button", { type: "button", class: "advisory-fix wipe", onclick: allowPermissive }, "Keep only permissive licenses") : null))));
}

function allowPermissive() {
  $("license").value = PERMISSIVE_LICENSES.join(", ");
  summarizeOutput();
  const drawer = $("license").closest("details");
  if (drawer) drawer.open = true;
  $("license").scrollIntoView({ block: "center" });
  $("license").focus();
  showNotes(["Allowed licenses is now " + PERMISSIVE_LICENSES.join(", ") + ". Preview again to see what that leaves out."]);
}

function writtenView(result) {
  const output = result.output;
  return h("section", { class: "written", "aria-label": "Files written" },
    h("div", { class: "repo-head" }, h("h3", null, "Written"), h("code", null, result.dir)),
    h("table", null, h("tbody", null,
      h("tr", null, h("td", null, h("code", null, "manifest.json")), h("td", { class: "muted" }, "every repo, rule and shard"), h("td")),
      output.shards.map((s) => h("tr", null, h("td", null, h("code", null, s.file)), h("td", { class: "muted" }, plural(s.records, "record", "records")),
        h("td", { class: "num" }, size(s.bytes)))),
      output.skip_ledger ? h("tr", null, h("td", null, h("code", null, output.skip_ledger)), h("td", { class: "muted" }, "every cut file and its rule"), h("td")) : null)));
}

function repoView(item) {
  const r = item.result;
  const name = h("h3", null, h("code", null, r.repo + (r.requested_ref ? "@" + r.requested_ref : "")));
  if (r.status === "failed") {
    return h("article", { class: "repo" }, h("header", { class: "repo-head" }, name, h("span", { class: "chip solid" }, "Failed")),
      h("p", { class: "problem" }, "Stopped at " + r.stage + ". " + capitalize(r.error)));
  }
  if (r.status === "license_rejected") {
    return h("article", { class: "repo" }, h("header", { class: "repo-head" }, name, h("span", { class: "chip" }, "Not allowed")),
      h("p", { class: "problem" }, "Its license is " + licenseText(r) + ", which is not in your allowed list, so it was not cloned."));
  }
  const cut = sum(r.skipped);
  return h("article", { class: "repo" },
    h("header", { class: "repo-head" }, name, h("span", { class: "count" }, fmt(r.kept) + " of " + fmt(r.entries) + " kept")),
    h("p", { class: "repo-meta" }, licenseLabel(r) + ", commit ", h("code", { title: r.commit_sha }, r.commit_sha.slice(0, 12)),
      ", " + size(r.kept_bytes) + " kept"),
    sieve(r.kept, cut),
    item.kept ? ledgerView(item.kept, item.skipped) : cutCounts(r.skipped));
}

function cutCounts(counts) {
  const rows = config.rules.filter((r) => counts[r.id]).map((r) => h("li", null, h("code", null, r.id), " " + fmt(counts[r.id])));
  return rows.length === 0 ? null : h("ul", { class: "cuts", "aria-label": "Cut files by rule" }, rows);
}

function ledgerView(kept, skipped) {
  const reasons = Object.fromEntries(config.rules.map((r) => [r.id, r.reason]));
  const entries = kept.map((f) => ({ path: f.path, file: f })).concat(skipped.map((s) => ({ path: s.path, skip: s })));
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const filters = [
    { key: "all", label: "All " + fmt(entries.length), test: () => true },
    { key: "kept", label: "Kept " + fmt(kept.length), test: (e) => !!e.file },
    { key: "cut", label: "Cut " + fmt(skipped.length), test: (e) => !!e.skip },
  ];
  let filter = filters[0];
  let limit = LEDGER_PAGE;
  const body = h("tbody");
  const more = h("button", { type: "button", class: "more" });
  const buttons = filters.map((f) => h("button", { type: "button", class: "wipe", "aria-pressed": String(f === filter), onclick: () => {
    filter = f;
    limit = LEDGER_PAGE;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === buttons[filters.indexOf(f)]));
    fill();
  } }, f.label));
  more.addEventListener("click", () => {
    limit = Infinity;
    fill();
  });
  function fill() {
    const shown = entries.filter(filter.test);
    body.replaceChildren(...shown.slice(0, limit).map((e, i) => {
      const row = e.file ? keptRow(e.file) : cutRow(e.skip, reasons);
      if (i < ANIMATED_ROWS) {
        row.classList.add("enter");
        row.style.setProperty("--i", String(Math.min(i, 24)));
      }
      return row;
    }));
    more.hidden = shown.length <= limit;
    more.textContent = "Show all " + fmt(shown.length) + " files";
  }
  fill();
  return h("div", { class: "ledger-block" },
    h("div", { class: "filters", role: "group", "aria-label": "Show files" }, buttons),
    h("div", { class: "ledger-wrap" }, h("table", { class: "ledger" },
      h("thead", null, h("tr", null,
        h("th", { scope: "col" }, "File"), h("th", { scope: "col", class: "col-lang" }, "Language"),
        h("th", { scope: "col", class: "num col-num" }, "Lines"), h("th", { scope: "col", class: "num col-num" }, "Size"))),
      body)),
    more);
}

function keptRow(file) {
  const button = h("button", { type: "button", class: "path", "aria-expanded": "false" }, file.path);
  const row = h("tr", { class: "kept" },
    h("td", { class: "file" }, button),
    h("td", { class: "lang" }, file.language || "unknown"),
    h("td", { class: "num" }, fmt(file.lines)),
    h("td", { class: "num" }, size(file.size_bytes)));
  let open = null;
  button.addEventListener("click", () => {
    if (open) {
      open.remove();
      open = null;
    } else {
      open = h("tr", { class: "snippet" }, h("td", { colspan: 4 },
        file.size_bytes > config.snippetBytes ? h("p", { class: "note" }, "The first " + size(config.snippetBytes) + " of " + size(file.size_bytes) + ".") : null,
        h("pre", null, h("code", null, file.snippet))));
      row.after(open);
    }
    row.classList.toggle("open", open !== null);
    button.setAttribute("aria-expanded", String(open !== null));
  });
  return row;
}

function cutRow(skip, reasons) {
  return h("tr", { class: "cut" },
    h("td", { class: "file" }, h("s", { class: "path-text" }, h("code", null, skip.path))),
    h("td", { class: "margin", colspan: 3, title: capitalize(reasons[skip.rule] || "") },
      h("code", null, skip.rule), skip.detail ? h("span", { class: "detail" }, skip.detail) : null));
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  start("preview");
});
$("scrape").addEventListener("click", () => start("scrape"));
$("cancel").addEventListener("click", async () => {
  if (!active) return;
  $("cancel").disabled = true;
  $("cancel").textContent = "Cancelling…";
  await api("/api/runs/" + active.id + "/cancel", { method: "POST" }).catch(() => {});
});
for (const drawer of document.querySelectorAll("details.drawer")) setupDrawer(drawer);
load();
`;

/**
 * The tab icon: a proof sheet with a heavy rule, two kept rows in ink, and one cut row in
 * grey with a strike through it. Plain shapes on a 32-unit grid, so it stays crisp at 16px.
 */
export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<rect x="1.5" y="1.5" width="29" height="29" rx="3" fill="#ffffff" stroke="#000000" stroke-width="3"/>
<rect x="7" y="8" width="18" height="4" fill="#000000"/>
<rect x="7" y="14" width="12" height="4" fill="#000000"/>
<rect x="7" y="20" width="15" height="4" fill="#a3a3a3"/>
<rect x="5" y="21" width="21" height="2" fill="#000000"/>
</svg>
`;

export const UI_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>repocurator | Scraper for all </title> 
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${STYLE}</style>
</head>
<body>
<header class="masthead">
  <h1>repocurator</h1>
  <span id="version"></span>
  <p id="auth" class="auth" role="status">Checking GitHub access&#8230;</p>
</header>
<main class="sheet">
  <form id="form" class="intake" novalidate>
    <div class="field">
      <label for="repos">Repositories</label>
      <textarea id="repos" rows="8" spellcheck="false" autocomplete="off" aria-describedby="repos-hint errors-repos"
        placeholder="sindresorhus/slugify&#10;expressjs/express@4.x   # a branch or tag&#10;https://github.com/tj/commander.js"></textarea>
      <p id="repos-hint" class="hint">One per line: owner/name, owner/name@ref, or a GitHub URL. Lines starting with # are ignored.</p>
      <ul id="errors-repos" class="errors"></ul>
    </div>
    <div class="actions">
      <button type="submit" id="preview" disabled>Preview</button>
      <button type="button" id="scrape" class="wipe" disabled>Scrape and write</button>
      <button type="button" id="cancel" hidden>Cancel</button>
    </div>
    <ul id="errors-general" class="errors" role="alert"></ul>
    <ul id="notes" class="notes" role="status"></ul>
    <details class="drawer">
      <summary>Output <span id="output-state" class="state"></span></summary>
      <div class="drawer-body">
        <div class="field">
          <label for="output">Dataset folder</label>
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
          <label for="shard-size">Largest file per shard</label>
          <input type="text" id="shard-size" spellcheck="false" autocomplete="off" aria-describedby="shard-hint errors-shard-size">
          <p id="shard-hint" class="hint">A size such as 256MiB. Bigger datasets are split across several files.</p>
          <ul id="errors-shard-size" class="errors"></ul>
        </div>
        <div class="field">
          <label for="license">Allowed licenses</label>
          <input type="text" id="license" spellcheck="false" autocomplete="off" placeholder="mit, apache-2.0" aria-describedby="license-hint errors-license">
          <p id="license-hint" class="hint">SPDX ids, comma separated. Leave empty to take every repo, unlicensed ones included.</p>
          <ul id="errors-license" class="errors"></ul>
        </div>
      </div>
    </details>
    <details class="drawer">
      <summary>Rules <span id="rules-state" class="state"></span></summary>
      <div class="drawer-body">
        <p class="hint">They run in this order, and the first one that matches cuts the file. Rules marked always on keep every record valid UTF-8 text.</p>
        <ul id="errors-rules" class="errors"></ul>
        <ol id="rules" class="rules"></ol>
      </div>
    </details>
  </form>
  <section class="proof" aria-label="Results">
    <div id="status" aria-live="polite">
      <div class="empty">
        <p class="lead">Paste repositories, then preview what goes into the dataset.</p>
        <p class="muted">Each repo comes back as a list of every file in it. Kept files are set in black. Cut files stay in the list, struck through, with the rule that removed them beside them. Nothing is written until you choose Scrape and write.</p>
        <ul class="sample" aria-hidden="true">
          <li style="--i: 0"><code>index.js</code><span class="muted">javascript, 162 lines</span></li>
          <li style="--i: 1"><s><code>.npmrc</code></s><code>config-dotfile</code></li>
          <li style="--i: 2"><code>readme.md</code><span class="muted">markdown, 316 lines</span></li>
        </ul>
      </div>
    </div>
    <div id="body"></div>
  </section>
</main>
<script>${UI_SCRIPT}</script>
</body>
</html>
`;
