// The layering as a failing test, so the shortest import path cannot erode it.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

/** No fs, network or child process: these run unchanged against in-memory ports. */
const PURE = ["curate.ts", "dataset.ts", "minhash.ts", "preview-sink.ts", "rules.ts", "text.ts", "types.ts"];
/** Implement the ports. */
const ADAPTERS = ["git.ts", "github.ts", "shard-sink.ts"];
/** Parse argv or HTTP requests, wire adapters into the pipeline, print or serve the page. */
const SHELL = ["main.ts", "scrape.ts", "ui-page.ts", "ui-server.ts"];

const SRC = new URL("../src/", import.meta.url);
const source = (file: string): string => readFileSync(new URL(file, SRC), "utf8");

function imports(file: string): { specifier: string; line: number }[] {
  const text = source(file);
  return [...text.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => ({
    specifier: m[1]!,
    line: text.slice(0, m.index).split("\n").length,
  }));
}

test("every source file has a declared layer", () => {
  assert.deepEqual(readdirSync(SRC).sort(), [...PURE, ...ADAPTERS, ...SHELL].sort());
});

test("pure modules import only each other and node:crypto, and never touch process or fetch", () => {
  const allowed = new Set(["node:crypto", ...PURE.map((f) => `./${f}`)]);
  const violations: string[] = [];
  for (const file of PURE) {
    for (const { specifier, line } of imports(file)) {
      if (!allowed.has(specifier)) violations.push(`src/${file}:${line} imports ${specifier}`);
    }
    source(file).split("\n").forEach((text, i) => {
      if (/\bprocess\.|\bfetch\s*\(|\brequire\s*\(/.test(text)) violations.push(`src/${file}:${i + 1} uses ${text.trim()}`);
    });
  }
  assert.deepEqual(violations, []);
});

test("adapters never import the shell, and nothing imports the entry point", () => {
  const violations: string[] = [];
  for (const file of [...PURE, ...ADAPTERS, ...SHELL]) {
    for (const { specifier, line } of imports(file)) {
      const target = specifier.replace(/^\.\//, "");
      if (target === "main.ts") violations.push(`src/${file}:${line} imports the entry point`);
      if (ADAPTERS.includes(file) && SHELL.includes(target)) violations.push(`src/${file}:${line} imports ${specifier}`);
    }
  }
  assert.deepEqual(violations, []);
});
