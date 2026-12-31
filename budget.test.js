import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { analyze } from './budget.js';
import { render } from './report.js';

function csv(fn, length = 72) {
  const rows = Array.from({ length }, (_, i) =>
    [new Date(300000 * i).toISOString(), ...fn(i)].join(','));
  return ['start_utc,requests,errors', ...rows].join('\n');
}
const clean = csv(() => [10000, 0]);
const sample = readFileSync('sample.csv', 'utf8');
const cli = (...args) => spawnSync(process.execPath, ['cli.js', 'sample.csv', ...args], {encoding:'utf8'});

test('sample catches fast burn only', () => {
  const r = analyze(sample);
  assert.deepEqual(r.checks.map(c => c.state), ['ALERT', 'OK']);
  assert.equal(r.period.remaining, -3414);
  assert.equal(r.checks[0].pair[1].burn, 20.875);
  assert.equal(r.checks[1].pair[0].burn, 27.5);
});
test('weight by traffic instead of averaging percentages', () => {
  const r = analyze(csv(i => i === 71 ? [1, 1] : [100000, 0]));
  assert.equal(r.state, 'OK');
  assert.equal(r.period.requests, 7100001);
});
test('exact fast threshold is inclusive', () => {
  const r = analyze(csv(i => [10000, i >= 60 ? 144 : 0]));
  assert.equal(r.checks[0].state, 'ALERT');
});
test('sustained slow burn', () => {
  assert.deepEqual(analyze(csv(() => [10000, 60])).checks.map(c => c.state), ['OK', 'ALERT']);
});
test('long breach alone is insufficient', () => {
  const r = analyze(csv(i => [10000, i < 66 ? 300 : 0]));
  assert.equal(r.state, 'OK');
  assert.ok(r.period.remaining < 0);
});
test('no traffic is unknown', () => {
  const r = analyze(csv(() => [0, 0]));
  assert.equal(r.state, 'UNKNOWN');
  assert.equal(r.period.availability, null);
});
test('confirmed alert takes precedence over missing short traffic', () => {
  assert.equal(analyze(csv(i => i === 71 ? [0,0] : [1000,10])).state, 'ALERT');
});
test('older traffic affects period only', () => {
  const r = analyze(csv(i => [1000, i === 0 ? 1000 : 0], 73));
  assert.equal(r.period.errors, 1000);
  assert.equal(r.history.length, 24);
  assert.equal(r.history[0].errors, 0);
});
test('fractional allowance rounds down once', () => {
  assert.equal(analyze(csv(() => [15,0])).period.remaining, 1);
});
test('strict target', () => {
  for (const bad of ['100','0','99.99999','NaN','<script>']) assert.throws(() => analyze(clean,bad));
  assert.equal(analyze(clean, '99.9999').target, 99.9999);
});
test('missing and repeated buckets', () => {
  for (const t of ['00:00','00:10','00:04']) assert.throws(() => analyze(clean.replace('00:05',t)));
});
test('malformed counts', () => {
  for (const row of ['1,2','-1,0','1.2,0','1e3,0','2,1,1']) {
    assert.throws(() => analyze(clean.replace('10000,0',row)), /line 2/);
  }
});
test('reject short history', () => assert.throws(() => analyze(csv(() => [1,0],71))));
test('CRLF supported', () => assert.equal(analyze(clean.replaceAll('\n','\r\n')).state,'OK'));
test('report avoids active content', () => {
  const html = render(analyze(sample));
  assert.match(html, /3414 errors over budget/);
  assert.doesNotMatch(html, /<script|https?:/);
});
test('CLI output and check status', () => {
  assert.equal(cli().status, 0);
  const check = cli('--check');
  assert.equal(check.status, 1);
  assert.equal(JSON.parse(check.stdout).state, 'ALERT');
  assert.equal(cli('--target','99','--check').status, 0);
  assert.equal(cli('--bad').status, 2);
});
