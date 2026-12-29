// Run with: node --test scripts/audit-tree.test.mjs
// The script runs against a stub `npm` on PATH that prints a fixed report, so the tests
// need no network: the reports are what npm prints when it succeeds and when it fails.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { acceptedIds, reportFrom, summarise } from './audit-tree.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'audit-tree.mjs');
const root = mkdtempSync(join(tmpdir(), 'audit-tree-test-'));
after(() => rmSync(root, { recursive: true, force: true }));

// The stub: prints the file in FAKE_NPM_PROD for `--omit=dev`, FAKE_NPM_ALL otherwise,
// and exits with FAKE_NPM_EXIT, as npm exits 1 both on a finding and on a failure.
writeFileSync(
  join(root, 'fake-npm.mjs'),
  [
    "import { readFileSync } from 'node:fs';",
    "const file = process.argv.includes('--omit=dev') ? process.env.FAKE_NPM_PROD : process.env.FAKE_NPM_ALL;",
    "process.stdout.write(readFileSync(file, 'utf8'));",
    "process.exitCode = Number(process.env.FAKE_NPM_EXIT ?? '0');",
  ].join('\n')
);
writeFileSync(join(root, 'npm'), '#!/bin/sh\nexec node "$(dirname "$0")/fake-npm.mjs" "$@"\n');
chmodSync(join(root, 'npm'), 0o755);
writeFileSync(join(root, 'npm.cmd'), '@node "%~dp0fake-npm.mjs" %*\r\n');

const URL_A = 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc';
const URL_B = 'https://github.com/advisories/GHSA-dddd-eeee-ffff';
const via = (url, severity, name = 'lodash') => ({
  name,
  title: `Advisory ${url.slice(-4)}`,
  url,
  severity,
});
const clean = { auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: {} } };
const withAdvisories = (...vias) => ({
  auditReportVersion: 2,
  vulnerabilities: Object.fromEntries(vias.map((v) => [v.name, { name: v.name, via: [v] }])),
  metadata: { vulnerabilities: {} },
});

// What npm prints when it cannot do its work (#70).
const UNREACHABLE = JSON.stringify({
  message:
    'request to https://registry.npmjs.org/-/npm/v1/security/advisories/bulk failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org',
  error: {
    code: 'ENOTFOUND',
    summary:
      'request to https://registry.npmjs.org/-/npm/v1/security/advisories/bulk failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org',
  },
});
const HTTP_500 = JSON.stringify({
  error: {
    code: 'E500',
    summary:
      '500 Internal Server Error - POST https://registry.npmjs.org/-/npm/v1/security/advisories/bulk',
  },
});
const HTML = '<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>';

let teller = 0;
function run({ prod, all = prod, accepted = '# none\n', exit = '1' }) {
  const n = teller++;
  const write = (name, value) => {
    const file = join(root, `${n}-${name}`);
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
    return file;
  };
  const reportFile = join(root, `${n}-report.md`);
  const result = spawnSync(process.execPath, [SCRIPT, 'acc (test)'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      FAKE_NPM_PROD: write('prod.json', prod),
      FAKE_NPM_ALL: write('all.json', all),
      FAKE_NPM_EXIT: exit,
      NPM_AUDIT_ACCEPTED:
        accepted === null ? join(root, 'missing.txt') : write('accepted.txt', accepted),
      AUDIT_REPORT_FILE: reportFile,
      GITHUB_STEP_SUMMARY: '',
    },
  });
  let report = '';
  try {
    report = readFileSync(reportFile, 'utf8');
  } catch {
    // no report written
  }
  return { status: result.status, report, stderr: result.stderr };
}

describe('a run that could not finish is not clean (#70)', () => {
  for (const [name, output] of [
    ['the registry cannot be reached', UNREACHABLE],
    ['the registry answers HTTP 500', HTTP_500],
    ['the registry answers with an HTML page', HTML],
    ['npm prints an empty object', '{}'],
  ]) {
    test(`exits 2 when ${name}`, () => {
      const { status, report } = run({ prod: output });
      assert.equal(status, 2);
      assert.match(report, /The audit could not run/);
      assert.doesNotMatch(report, /No advisories/);
    });
  }

  test("gives npm's reason", () => {
    assert.match(run({ prod: HTTP_500 }).report, /500 Internal Server Error/);
    assert.match(run({ prod: UNREACHABLE }).report, /ENOTFOUND/);
  });

  test('exits 0 on a clean report', () => {
    const { status, report } = run({ prod: clean, exit: '0' });
    assert.equal(status, 0);
    assert.match(report, /No advisories\./);
  });

  test('exits 1 on a shipped high advisory', () => {
    const { status, report } = run({ prod: withAdvisories(via(URL_A, 'high')) });
    assert.equal(status, 1);
    assert.match(report, /\*\*high\*\* Advisory/);
  });
});

describe('accepted advisories (#69)', () => {
  const list = (...lines) => ['# accepted', '', ...lines, ''].join('\n');

  test('an accepted advisory passes and is still listed', () => {
    const { status, report } = run({
      prod: withAdvisories(via(URL_A, 'critical')),
      accepted: list('GHSA-aaaa-bbbb-cccc # no fix yet; not reachable here'),
    });
    assert.equal(status, 0);
    assert.match(report, /\*\*Accepted\*\*/);
    assert.match(report, /GHSA-aaaa-bbbb-cccc/);
  });

  test('another advisory in the same package fails as usual', () => {
    const { status } = run({
      prod: withAdvisories(via(URL_A, 'critical'), via(URL_B, 'high', 'lodash')),
      accepted: list('GHSA-aaaa-bbbb-cccc # no fix yet'),
    });
    assert.equal(status, 1);
  });

  test('a line without a reason stops the audit', () => {
    const { status, report } = run({ prod: clean, accepted: list('GHSA-aaaa-bbbb-cccc') });
    assert.equal(status, 2);
    assert.match(report, /not a GHSA id, a # and a reason/);
  });

  test('a line without a valid id stops the audit', () => {
    assert.equal(run({ prod: clean, accepted: list('lodash # we trust it') }).status, 2);
  });

  test('a missing list stops the audit', () => {
    const { status, report } = run({ prod: clean, accepted: null });
    assert.equal(status, 2);
    assert.match(report, /list of accepted advisories is missing/);
  });

  test('an accepted id that is no longer found is reported, without failing', () => {
    const { status, report } = run({
      prod: clean,
      exit: '0',
      accepted: list('GHSA-aaaa-bbbb-cccc # fixed upstream, waiting for the lock file'),
    });
    assert.equal(status, 0);
    assert.match(report, /not found any more/);
    assert.match(report, /GHSA-aaaa-bbbb-cccc/);
  });

  test('the shipped list starts empty and is valid', () => {
    const text = readFileSync(join(dirname(SCRIPT), 'npm-audit-accepted.txt'), 'utf8');
    assert.deepEqual(acceptedIds(text), []);
  });
});

describe('the functions', () => {
  test('reportFrom refuses a report without metadata', () => {
    assert.throws(() => reportFrom(JSON.stringify({ vulnerabilities: {} })), /npm audit failed/);
  });

  test('summarise accepts by id only, not by package', () => {
    const prod = withAdvisories(via(URL_B, 'high', 'lodash'));
    const { blocking } = summarise('x', prod, prod, ['GHSA-aaaa-bbbb-cccc']);
    assert.equal(blocking.length, 1);
  });
});
