'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const Review = require('./review.js');
const Examples = require('./examples.js');

test('matching row counts mask a duplicate and a missing receipt', () => {
  const result = Review.receipts(Examples.receipts());
  assert.equal(result.ready, false);
  assert.deepEqual(result.matches.map(m => m.flags), [['Duplicate'], ['Missing']]);
});

test('the cutoff is inclusive and the following minute is late', () => {
  const run = at => Review.receipts(Examples.receipts({ invoice: 'INV-105', at }));
  assert.equal(run('10:00').ready, true);
  assert.deepEqual(run('10:01').matches[1].flags, ['Late']);
  assert.equal(run('10:01').ready, false);
});

test('reusing one receipt ID across invoices cannot pass', () => {
  const sample = Examples.receipts({ invoice: 'INV-105' });
  sample.receipts[1].id = sample.receipts[0].id;
  const result = Review.receipts(sample);
  assert.equal(result.ready, false);
  assert.match(result.issues[0], /Repeated receipt/);
});

test('an unexpected receipt blocks even an otherwise complete batch', () => {
  const sample = Examples.receipts({ invoice: 'INV-105' });
  sample.receipts.push({ id: 'R-83', invoice: 'INV-999', at: '09:45' });
  const result = Review.receipts(sample);
  assert.equal(result.ready, false);
  assert.match(result.issues[0], /unknown invoice/);
});

test('missing evidence differs from a malformed invoice snapshot', () => {
  const sample = Examples.receipts();
  assert.equal(Review.receipts({ ...sample, receipts: [] }).ready, false);
  assert.throws(() => Review.receipts({ ...sample, invoices: [] }), /Missing/);
  assert.throws(() => Review.receipts({ ...sample, invoices: ['A', 'A'] }), /Duplicate/);
  assert.throws(() => Review.receipts({ ...sample, cutoff: '24:01' }), /24-hour/);
});

test('a successful retry does not guarantee delivery', () => {
  const result = Review.incident(Examples.incident());
  assert.equal(result.ready, false);
  assert.equal(result.confirmed, 13);
  assert.match(result.handoff, /13 of 18/);
});

test('a complete run passes at the freshness boundary', () => {
  const run = observedAt => Review.incident(Examples.incident({ evidence: 'full', observedAt }));
  assert.equal(run('09:50').ready, true);
  assert.equal(run('09:49').confirmed, null);
  assert.equal(run('09:49').ready, false);
  assert.equal(run('10:01').ready, false);
});

test('wrong run or missing feed means unknown, not zero', () => {
  for (const evidence of ['wrong', 'absent']) {
    const result = Review.incident(Examples.incident({ evidence }));
    assert.equal(result.ready, false);
    assert.equal(result.confirmed, null);
  }
});

test('matching counts with duplicate or unrelated IDs do not prove delivery', () => {
  for (const replacement of ['DOC-101', 'UNRELATED']) {
    const input = Examples.incident({ evidence: 'full' });
    input.ledger.delivered[17] = replacement;
    const result = Review.incident(input);
    assert.equal(result.ready, false);
    assert.equal(result.confirmed, 17);
  }
});

test('a fresh ledger cannot stand in for the job monitor', () => {
  const sample = Examples.incident({ evidence: 'full' });
  for (const monitor of [null, { run: 'RUN-70', completed: true }, { run: 'RUN-72', completed: false }]) {
    assert.equal(Review.incident({ ...sample, monitor }).ready, false);
  }
});

test('an unmitigated stoppage outranks an overdue update without losing it', () => {
  const result = Review.accounts(Examples.accounts({ due: '09:55' }));
  assert.deepEqual(result.queue.map(r => r.name), ['Alder', 'Birch', 'Cedar']);
  assert.equal(result.queue[1].minutesToUpdate, -5);
});

test('confirming a workaround makes commitments decisive', () => {
  const run = due => Review.accounts(Examples.accounts({ workaround: 'yes', due }));
  assert.equal(run('10:10').queue[0].name, 'Birch');
  assert.equal(run('10:35').queue[0].name, 'Cedar');
  assert.match(run('09:55').handoff, /overdue since 09:55/);
});

test('equal deadlines are stable across input order', () => {
  const input = Examples.accounts({ workaround: 'yes', due: '10:20' });
  const baseline = Review.accounts(input);
  input.accounts.reverse();
  assert.deepEqual(Review.accounts(input), baseline);
  assert.equal(baseline.queue[0].name, 'Birch');
});

test('ambiguous impact, absent owners and empty queues are rejected', () => {
  const sample = Examples.accounts();
  assert.throws(() => Review.accounts({ ...sample, accounts: [] }), /Missing/);
  sample.accounts[0].workaround = 'no';
  assert.throws(() => Review.accounts(sample), /booleans/);
  sample.accounts[0].workaround = false;
  sample.accounts[0].owner = ' ';
  assert.throws(() => Review.accounts(sample), /owner/);
});

test('all checks replay deterministically without modifying input', () => {
  for (const key of Object.keys(Examples)) {
    const input = Examples[key]();
    const original = structuredClone(input);
    const first = Review[key](input);
    assert.deepEqual(input, original);
    assert.deepEqual(Review[key](input), first);
  }
});

test('CLI distinguishes ready, hold and invalid snapshots', () => {
  const run = (command, data) => spawnSync(process.execPath,
    [join(__dirname, 'cli.js'), command, '--stdin'], { input: data, encoding: 'utf8' });
  const good = Examples.receipts({ invoice: 'INV-105' });
  const ready = run('receipts', JSON.stringify(good));
  assert.equal(ready.status, 0);
  assert.deepEqual(JSON.parse(ready.stdout).result, Review.receipts(good));
  assert.equal(run('incident', JSON.stringify(Examples.incident())).status, 1);
  assert.equal(run('accounts', JSON.stringify(Examples.accounts())).status, 0);
  assert.equal(run('receipts', '{}').status, 2);
  assert.equal(run('incident', '{').status, 2);
  assert.equal(run('__proto__', '{}').status, 2);
});
