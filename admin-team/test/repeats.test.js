#!/usr/bin/env node
// Tests for repeats.js on a fixture ledger it builds itself.
//   node repeats.test.js --dir <an empty scratch folder>
// It writes only under --dir.

'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const i = process.argv.indexOf('--dir');
if (i < 0) { console.error('usage: repeats.test.js --dir <scratch folder>'); process.exit(2); }
const dir = path.resolve(process.argv[i + 1]);
fs.mkdirSync(dir, { recursive: true });
const script = path.join(__dirname, '..', 'repeats.js');
const R = require(script);

let pass = 0; let fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name}`); } }
function run(args) {
  try { return { code: 0, out: execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
}

const now = Date.parse('2026-12-14T12:00:00Z');
const ago = days => new Date(now - days * 24 * 3600 * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
const cfg = { laneMembers: [{ pattern: '^direction$', member: 'direction-manager' }, { pattern: '^(unique|replies)$', member: 'triage-officer' }],
  workerActions: { 'mirror-sync': 'version-control-manager' } };
const req = (id, lane, action, over) => Object.assign({ ts: ago(1), type: 'request', id, attempt: 1, lane, request: { v: 1, id, action } }, over);
const events = [
  req('a/1', 'direction', 'apply'),
  req('a/1', 'direction', 'apply'),                                  // the same id and attempt: counted once
  req('a/1', 'direction', 'apply', { attempt: 2 }),                  // a later attempt: counted again
  req('a/2', 'unique', 'apply', { rowLane: 'direction' }),           // waiting for its placing: its row's lane
  req('a/3', 'elsewhere', 'mirror-sync'),                            // no lane member: the action's worker
  req('a/4', 'elsewhere', 'odd'),                                    // neither: ?
  req('a/5', 'direction', 'audit', { member: 'presenter' }),         // the line's own member
  req('a/6', 'direction', 'apply', { ts: ago(20) }),                 // outside the window
  { ts: ago(1), type: 'state', id: 'a/1', state: 'done' },           // a state line: not a job
  { ts: ago(2), event: 'board-note', id: 'n/1', via: 'append' },
  { ts: ago(2), event: 'board-note', id: 'n/2', via: 'append' },
  { ts: ago(2), event: 'board-note', id: 'n/3' },                    // not stamped: not counted
  { ts: ago(3), event: 'mirror-note', id: 'm/1', via: 'append' },
];

let list = R.countsOf(events, { now, cfg, min: 1 });
const of = key => list.find(k => k.key === key);
ok(of('job:direction-manager/apply') && of('job:direction-manager/apply').count === 3, 'countsOf: an id and attempt counted once, a later attempt again, a request waiting for its placing by its row\'s lane');
ok(of('job:version-control-manager/mirror-sync').count === 1 && of('job:?/odd').count === 1 && of('job:presenter/audit').count === 1,
  'countsOf: the member by the action\'s worker, as ?, or the line\'s own');
ok(of('step:board-note').count === 2 && of('step:mirror-note').count === 1 && !list.some(k => k.key.startsWith('step:state')), 'countsOf: only the lines append stamped are steps');
ok(list[0].key === 'job:direction-manager/apply' && of('step:board-note').examples.join() === 'n/1,n/2', 'countsOf: the most counted first; examples are ids');
ok(of('job:direction-manager/apply').first === ago(1) && !list.some(k => k.examples.includes('a/6')), 'countsOf: the window leaves out older lines');
list = R.countsOf(events, { now, cfg });
ok(list.length === 1 && list[0].key === 'job:direction-manager/apply', 'countsOf: --min 3 by default');
list = R.countsOf(events, { now, cfg, min: 1, days: 30 });
ok(of('job:direction-manager/apply').count === 4, 'countsOf: a wider window counts more');

// a key the agenda raised: left out once the user answered it, kept while not
const raised = [
  { ts: ago(1), event: 'agenda-item', id: 'c/m1', step: 4, kind: 'mechanize', key: 'step:board-note' },
  { ts: ago(1), event: 'agenda-item', id: 'c/m2', step: 4, kind: 'mechanize', key: 'step:mirror-note' },
  { ts: ago(1), event: 'user-decision', id: 'c/m1', words: 'no' },
];
list = R.countsOf(events.concat(raised), { now, cfg, min: 1 });
ok(!of('step:board-note') && of('step:mirror-note'), 'countsOf: a raised key the user answered is left out; one not answered stays');
ok([...R.answeredKeys(events.concat(raised))].join() === 'step:board-note', 'answeredKeys: the keys of the answered mechanize items');

// the command, on a ledger near now
const nowLines = [0, 1, 2].map(k => ({ ts: new Date(Date.now() - (k + 1) * 3600 * 1000).toISOString(), type: 'request', id: `b/${k}`, attempt: 1, lane: 'direction', request: { v: 1, id: `b/${k}`, action: 'apply' } }));
const team = path.join(dir, 'team'); fs.mkdirSync(team, { recursive: true });
fs.writeFileSync(path.join(team, 'ledger.jsonl'), nowLines.map(l => JSON.stringify(l)).join('\n') + '\n{torn\n');
let r = run(['--team', team, '--json']);
const got = JSON.parse(r.out);
ok(r.code === 0 && got.length === 1 && got[0].key === 'job:direction-manager/apply' && got[0].count === 3, 'the command: --json, a torn line skipped');
r = run(['--team', team]);
ok(r.code === 0 && /^3 {2}job:direction-manager\/apply {2}\(/m.test(r.out), 'the command: the text form');
r = run(['--team', team, '--min', '4']);
ok(r.code === 0 && /nothing counted 4 times or more in the last 14 days/.test(r.out), 'the command: nothing to print');
r = run(['--team', team, '--days', '0']);
ok(r.code === 2, 'the command: a usage error, exit 2');

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
