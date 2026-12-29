// Audits the checked-out tree against the npm advisory database and prints a
// summary grouped by ADVISORY, not by package.
//
// Why grouped: `npm audit` reports one entry per affected package, so a single
// advisory on a widely-depended-on package looks like dozens of findings. On
// 2026-09-24 this repository's 28 "moderate" entries were three advisories —
// @tiptap/core, reached through 24 @tiptap/extension-* packages, and qs twice.
// A number that overstates the problem by an order of magnitude gets ignored,
// which is the failure mode a daily audit exists to avoid.
//
// Reads the lockfile only (`--package-lock-only`), so it needs no install, and
// audits production dependencies (`--omit=dev`) for the pass/fail verdict:
// a dev-only advisory is not shipped. Dev findings are still printed.
//
// An advisory that was assessed and accepted is listed under its own heading and
// does not fail the audit (#69). The list is scripts/npm-audit-accepted.txt, or the
// file in NPM_AUDIT_ACCEPTED: one advisory id (GHSA-…), a `#` and the reason per
// line. Accepting is by id, so another advisory in the same package still fails.
// The format is the one open-regels/norm-editor uses.
//
// Usage: node scripts/audit-tree.mjs <label>
// Exit: 0 when no production high/critical advisory that is not accepted, 1 when
// there is one, 2 when the audit itself could not run — which must not read as
// "clean": npm's own error report (registry unreachable, an HTTP error, an HTML
// page), output that is not JSON, a report without `vulnerabilities` or
// `metadata`, or a missing or malformed list of accepted advisories (#70).
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ID = 'GHSA(?:-[a-z0-9]{4}){3}';
const ORDER = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
const FAILING = new Set(['critical', 'high']);

/** An error that means "the audit could not run", exit 2. */
class KonNietDraaien extends Error {}

/**
 * The accepted advisory ids in the text of the list. Comment lines (`#`) and empty
 * lines are skipped; any other line must be an id, a `#` and a reason.
 */
export function acceptedIds(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => !/^\s*(#|$)/.test(line))
    .map((line) => {
      const entry = line.match(new RegExp(`^\\s*(${ID})\\s+#\\s*\\S`));
      if (!entry) {
        throw new KonNietDraaien(
          `a line in the list of accepted advisories is not a GHSA id, a # and a reason: ${line.trim()}`
        );
      }
      return entry[1];
    });
}

/**
 * The report in npm's output, checked: npm prints JSON when it fails too, with an
 * `error` or a `message` and no `vulnerabilities`, so a parsable object is not enough.
 */
export function reportFrom(out) {
  let report;
  try {
    report = JSON.parse(out);
  } catch {
    throw new KonNietDraaien('npm audit gave output that is not JSON');
  }
  if (!report || typeof report !== 'object') {
    throw new KonNietDraaien('npm audit gave no report');
  }
  if (report.error || !report.vulnerabilities || !report.metadata) {
    const why = report.error?.summary || report.message || report.error?.code || 'no reason given';
    throw new KonNietDraaien(`npm audit failed: ${String(why).replace(/\s+/g, ' ').trim()}`);
  }
  return report;
}

// The GHSA id of an advisory, from its address.
const idOf = (url) =>
  url?.match(new RegExp(`^https://github\\.com/advisories/(${ID})$`))?.[1] ?? null;

// One row per advisory: its title, severity, and which packages carry it.
export function byAdvisory(report) {
  const advisories = new Map();
  for (const entry of Object.values(report.vulnerabilities)) {
    for (const via of entry.via ?? []) {
      if (typeof via === 'string') continue; // an indirect edge, not an advisory
      const key = via.url ?? via.title;
      const row = advisories.get(key) ?? {
        title: via.title,
        severity: via.severity,
        url: via.url,
        id: idOf(via.url),
        packages: new Set(),
      };
      row.packages.add(via.name ?? entry.name);
      advisories.set(key, row);
    }
  }
  return [...advisories.values()];
}

/**
 * The verdict and the Markdown section for one tree, from the production and the full
 * report and the accepted ids.
 */
export function summarise(label, prod, all, accepted) {
  const isAccepted = (a) => a.id !== null && accepted.includes(a.id);
  const prodAdvisories = byAdvisory(prod);
  const allAdvisories = byAdvisory(all);
  const prodKeys = new Set(prodAdvisories.map((a) => a.url ?? a.title));
  const devOnly = allAdvisories.filter((a) => !prodKeys.has(a.url ?? a.title));
  const acceptedFound = [...prodAdvisories, ...devOnly].filter(isAccepted);
  const open = prodAdvisories.filter((a) => !isAccepted(a));
  const blocking = open.filter((a) => FAILING.has(a.severity));
  const devOpen = devOnly.filter((a) => !isAccepted(a));
  const foundIds = new Set(allAdvisories.map((a) => a.id));
  const unused = accepted.filter((id) => !foundIds.has(id));

  const fmt = (rows) =>
    [...rows]
      .sort((a, b) => (ORDER[a.severity] ?? 9) - (ORDER[b.severity] ?? 9))
      .map(
        (a) =>
          `- **${a.severity}** ${a.title}${a.url ? ` (${a.url})` : ''}\n  packages: ${[...a.packages].sort().join(', ')}`
      )
      .join('\n');

  const lines = [`### ${label}`, ''];
  lines.push(
    `production: ${open.length} advisor${open.length === 1 ? 'y' : 'ies'} ` +
      `across ${Object.keys(prod.vulnerabilities).length} package entries; ` +
      `dev-only: ${devOpen.length}; accepted: ${acceptedFound.length}`
  );
  lines.push('');
  if (open.length) lines.push(fmt(open));
  if (acceptedFound.length) {
    lines.push('');
    lines.push('**Accepted** (does not fail; SECURITY-PIPELINE.md has the reason)');
    lines.push('');
    lines.push(fmt(acceptedFound));
  }
  if (unused.length) {
    lines.push('');
    lines.push('**Accepted, but not found any more** (remove the line and its row)');
    lines.push('');
    lines.push(unused.map((id) => `- \`${id}\` in \`scripts/npm-audit-accepted.txt\``).join('\n'));
  }
  if (devOpen.length) {
    lines.push('');
    lines.push('<details><summary>dev-only advisories</summary>');
    lines.push('');
    lines.push(fmt(devOpen));
    lines.push('');
    lines.push('</details>');
  }
  if (!open.length && !devOpen.length && !acceptedFound.length) lines.push('No advisories.');

  return { body: lines.join('\n'), blocking, unused };
}

function audit(omitDev) {
  const args = ['audit', '--package-lock-only', '--json'];
  if (omitDev) args.push('--omit=dev');
  let out;
  try {
    // npm exits non-zero when it finds anything and when it fails, so the report on
    // stdout decides either way (reportFrom).
    out = execFileSync('npm', args, {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
      shell: process.platform === 'win32',
    });
  } catch (e) {
    out = e.stdout ?? '';
  }
  return reportFrom(out);
}

function readAccepted() {
  const file =
    process.env.NPM_AUDIT_ACCEPTED ??
    join(fileURLToPath(new URL('.', import.meta.url)), 'npm-audit-accepted.txt');
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    throw new KonNietDraaien(`the list of accepted advisories is missing: ${file}`);
  }
  return acceptedIds(text);
}

function report(body) {
  console.log(body);
  for (const file of [process.env.GITHUB_STEP_SUMMARY, process.env.AUDIT_REPORT_FILE]) {
    if (file) appendFileSync(file, body + '\n\n');
  }
}

function main() {
  const label = process.argv[2] ?? 'HEAD';
  try {
    const accepted = readAccepted();
    const { body, blocking } = summarise(label, audit(true), audit(false), accepted);
    report(body);
    if (blocking.length) {
      console.error(
        `::error::${label}: ${blocking.length} high or critical advisory in production dependencies`
      );
      return 1;
    }
    return 0;
  } catch (e) {
    // Anything that stops the audit, expected or not, is "could not run": exit 1
    // would read as an advisory, exit 0 as clean.
    const why = e instanceof KonNietDraaien ? e.message : `unexpected error: ${e?.message ?? e}`;
    report(`### ${label}\n\n- **The audit could not run**: ${why}`);
    console.error(`::error::${label}: the audit could not run: ${why}`);
    return 2;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main();
}
