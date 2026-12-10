import assert from "node:assert/strict";
import { test } from "node:test";
import { licenseAdvisories, type LicenseStatus, type RepoResult } from "../src/dataset.ts";
import { parseCommitSha, type SpdxId } from "../src/types.ts";

function ok(repo: string, license: string | null, status: LicenseStatus = license === null ? "none" : "spdx", kept = 3, ref: string | null = null): RepoResult {
  return {
    repo, status: "ok", requested_ref: ref, commit_sha: parseCommitSha("a".repeat(40)),
    license: license as SpdxId | null, license_status: status, entries: kept + 1, kept, kept_bytes: 100 * kept, skipped: {},
  };
}

test("permissively licensed repos raise no advisory", () => {
  assert.deepEqual(licenseAdvisories([ok("acme/a", "MIT"), ok("acme/b", "Apache-2.0"), ok("acme/c", "BSD-3-Clause")]), []);
});

test("unlicensed, unrecognized and copyleft repos each get one advisory naming them", () => {
  const advisories = licenseAdvisories([
    ok("acme/none", null),
    ok("acme/pinned", null, "none", 2, "v1"),
    ok("acme/odd", null, "unrecognized"),
    ok("acme/gpl", "GPL-3.0"),
    ok("acme/agpl", "AGPL-3.0"),
    ok("acme/mit", "MIT"),
  ]);
  assert.deepEqual(advisories.map((a) => [a.kind, a.repos]), [
    ["unlicensed", ["acme/none", "acme/pinned@v1"]],
    ["unrecognized", ["acme/odd"]],
    ["copyleft", ["acme/gpl", "acme/agpl"]],
  ]);
  assert.match(advisories[0]!.message, /^2 repos have no license, so the code is all rights reserved by default\. .*--license mit,apache-2\.0/);
  assert.match(advisories[1]!.message, /^1 repo has a license GitHub could not identify\./);
  assert.match(advisories[2]!.message, /\(GPL-3\.0, AGPL-3\.0\)/);
});

test("repos that put nothing in the dataset are ignored", () => {
  const advisories = licenseAdvisories([
    ok("acme/empty", null, "none", 0),
    { repo: "acme/rejected", status: "license_rejected", requested_ref: null, license: null, license_status: "none" },
    { repo: "acme/broken", status: "failed", requested_ref: null, stage: "metadata", error: "Not Found (HTTP 404)" },
  ]);
  assert.deepEqual(advisories, []);
});
