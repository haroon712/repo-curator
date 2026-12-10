#!/usr/bin/env node
// Composition root: the only place real ports are built. Also holds `rules` and `auth`.

import { Command, CommanderError } from "commander";
import { readFileSync } from "node:fs";
import type { ToolInfo } from "./dataset.ts";
import { createGit } from "./git.ts";
import { createGitHubClient, type GitHubClient } from "./github.ts";
import { PARAM_FLAGS, defaultFilterConfig, describeFilter, formatParam, type FilterDescription } from "./rules.ts";
import { EXIT_FAILED, EXIT_USAGE, registerScrape, stderrLog } from "./scrape.ts";
import { registerUi } from "./ui-server.ts";

function loadDotEnv(): void {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/** package.json sits one level above both src/ and dist/. */
function readToolInfo(): ToolInfo {
  const pkg: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const version = typeof pkg === "object" && pkg !== null && "version" in pkg ? pkg.version : undefined;
  if (typeof version !== "string") throw new Error("package.json has no version");
  return { name: "repocurator", version };
}

function registerRules(program: Command): void {
  program
    .command("rules")
    .description("List every filter rule: stage, id, whether it can be disabled, its flag, and its reason.")
    .option("--json", "print the manifest's filter block as JSON", false)
    .action((flags: { json: boolean }) => {
      const description = describeFilter(defaultFilterConfig());
      process.stdout.write(flags.json ? `${JSON.stringify(description, null, 2)}\n` : renderTable(description));
    });
}

function renderTable(description: FilterDescription): string {
  const rows = description.rules.map((rule) => [
    rule.stage,
    rule.id,
    rule.switchable ? "yes" : "no",
    PARAM_FLAGS.filter((p) => p.ruleId === rule.id).map((p) => `${p.flag} ${formatParam(p.spec, p.spec.default)}`).join(" "),
    rule.details === undefined ? rule.reason : `${rule.reason} [${rule.details.join(", ")}]`,
  ]);
  const table = [["STAGE", "RULE", "CAN DISABLE", "FLAG", "REASON"], ...rows];
  const widths = [0, 1, 2, 3].map((column) => Math.max(...table.map((row) => row[column]!.length)));
  return table.map((row) => row.map((cell, column) => (column < 4 ? cell.padEnd(widths[column]! + 2) : cell)).join("").trimEnd()).join("\n") + "\n";
}

function registerAuth(program: Command, github: () => GitHubClient): void {
  program
    .command("auth")
    .description("Check GITHUB_TOKEN and show the GitHub API rate limit. A token is optional.")
    .action(async () => {
      const client = github();
      const out = (line: string) => process.stdout.write(`${line}\n`);
      if (!client.authenticated) {
        out("No GITHUB_TOKEN set. Requests are unauthenticated (60 per hour), which is enough for small runs.");
      } else {
        try {
          out(`Authenticated as ${(await client.whoami())?.login}.`);
        } catch (error) {
          process.stderr.write(`GITHUB_TOKEN was rejected: ${error instanceof Error ? error.message : String(error)}\n`);
          process.exitCode = EXIT_FAILED;
          return;
        }
      }
      const limit = await client.rateLimit();
      out(limit === null ? "Rate limit: unavailable." : `Rate limit: ${limit.remaining}/${limit.limit} remaining, resets at ${limit.resetAt.toISOString()}.`);
    });
}

async function main(argv: readonly string[]): Promise<void> {
  loadDotEnv();
  const tool = readToolInfo();
  const token = process.env.GITHUB_TOKEN?.trim() || null;
  const github = () => createGitHubClient({ token, userAgent: `${tool.name}/${tool.version}` });

  const program = new Command()
    .name(tool.name)
    .description("Curate GitHub repositories into publishable datasets: provenance and license on every record, junk dropped by named rules, a manifest for every run.")
    .version(tool.version)
    .exitOverride();

  registerScrape(program, ({ verbose }) => {
    const log = stderrLog(verbose);
    return { github: github(), git: createGit(verbose ? { onStderr: (line) => log.verbose("git", line) } : {}), log, tool };
  });
  registerRules(program);
  registerAuth(program, github);
  registerUi(program, () => ({ github: github(), git: createGit(), tool, log: stderrLog(false), cwd: process.cwd() }));

  try {
    await program.parseAsync([...argv]);
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
    process.exitCode = error.exitCode === 0 ? 0 : EXIT_USAGE;
  }
}

main(process.argv).catch((error: unknown) => {
  process.stderr.write(`${"[error]".padEnd(11)}${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = EXIT_FAILED;
});
