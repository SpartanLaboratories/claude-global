#!/usr/bin/env node
// Tests for agenda.js on fixture questions, ledgers and hooks it builds itself.
//   node agenda.test.js --dir <an empty scratch folder>
// It writes only under --dir.

'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const i = process.argv.indexOf('--dir');
if (i < 0) { console.error('usage: agenda.test.js --dir <scratch folder>'); process.exit(2); }
const dir = path.resolve(process.argv[i + 1]);
fs.mkdirSync(dir, { recursive: true });
const script = path.join(__dirname, '..', 'agenda.js');
const A = require(script);

let pass = 0; let fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name}`); } }
function run(args) {
  try { return { code: 0, out: execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
}

const at = n => `2026-12-01T00:${String(n).padStart(2, '0')}:00Z`;
function q(id, n, over) {
  return Object.assign({
    id, ts: at(n), by: 'coordinator', lane: null, ledgerId: `console/${id}`, about: { kind: 'other', ref: null }, text: `question ${id}`,
    options: [{ key: 'a', text: 'yes' }, { key: 'b', text: 'no' }], recommendation: { option: 'a', why: 'w', by: 'coordinator' },
    blocks: [], blockedBy: [], urgency: 'optional', pin: null, premises: [], asked: [], putOff: [], status: 'open', answer: null,
    checked: null, note: null,
  }, over);
}
const cfg = { laneMembers: [{ pattern: '^direction$', member: 'direction-manager' }, { pattern: '^presenter:', member: 'presenter' },
  { pattern: '^unique$', member: 'triage-officer' }], workerActions: {} };
const agenda = (rows, events = [], hooks = [], counts = []) => A.agendaOf({ rows, events, hooks, counts, cfg });
const step = (a, n) => a.cycle.find(c => c.step === n);
const direct = (id, words) => ({ ts: at(50), event: 'user-direction', id, agenda: words });
const asked = (id, n, s) => ({ ts: at(n), event: 'question-asked', id: `console/${id}`, log: null, step: s });

// --- the setting -------------------------------------------------------------------
ok(JSON.stringify(A.settingOf([])) === '{"quantity":"one","featured":null,"running":true}', 'settingOf: one by one, none featured, running, by default');
const set = A.settingOf([direct('d/1', { quantity: 3, featured: 'boards' }), direct('d/2', { running: false }), direct('d/3', { quantity: 'batch' }),
  { ts: at(51), event: 'user-decision', id: 'd/4', agenda: { quantity: 9 } }]);
ok(set.quantity === 'batch' && set.featured === 'boards' && set.running === false, 'settingOf: the latest user-direction carrying each key; a user-decision sets nothing');
ok(A.settingOf([direct('d/1', { quantity: 'many' })]).quantity === 'one' && A.settingOf([direct('d/1', { quantity: '2' })]).quantity === 2,
  'settingOf: a quantity that is none of one, batch or a whole number reads as one');

// --- steps 1 and 2 -----------------------------------------------------------------
const base = [q('q-1', 1), q('q-2', 2, { category: 'boards' }), q('q-3', 3), q('q-4', 4, { category: 'boards' }), q('q-5', 5), q('q-6', 6), q('q-7', 7),
  q('q-8', 8), q('q-9', 9), q('q-10', 10, { urgency: 'blocking', blocks: [{ kind: 'lane', ref: 'x', requester: null }] })];
let a = agenda(base);
ok(a.at === 1 && step(a, 1).kind === 'pose' && JSON.stringify(step(a, 1).categories) === '{"boards":2}', 'step 1: with none featured, the category featured next is to pose, with the categories');
ok(step(a, 2).ids.join() === 'q-1,q-2,q-3,q-4,q-5', 'step 2: the first five open questions, blocking ones aside, featured none');
ok(a.blocking.join() === 'q-10' && a.next.kind === 'blocking' && a.next.ids.join() === 'q-10', 'the blocking questions come first');
const featured = [direct('d/f', { featured: 'boards' })];
a = agenda(base.slice(0, 9), featured);
ok(step(a, 1).ids.join() === 'q-2' && step(a, 2).ids.join() === 'q-1,q-3,q-5,q-6,q-7', 'step 1: the featured category\'s first question; step 2 leaves the category out');
ok(a.next.kind === 'questions' && a.next.step === 1 && a.next.ids.join() === 'q-2', 'the next item: step 1\'s question');

// the position and the run of step 2
a = agenda(base.slice(0, 9), featured.concat([asked('q-2', 20, 1)]));
ok(a.at === 2 && a.next.step === 2 && a.next.ids.join() === 'q-1', 'after step 1, step 2, one question at a time');
a = agenda(base.slice(0, 9), featured.concat([asked('q-2', 20, 1), asked('q-1', 21, 2), asked('q-3', 22, '2'), { ...asked('q-10', 23, 'blocking') }]));
ok(a.at === 2 && step(a, 2).ids.join() === 'q-5,q-6,q-7' && a.next.ids.join() === 'q-5',
  'step 2 goes on where it was: those put in its run left out, five less as many; a blocking question between breaks no run');
a = agenda(base.slice(0, 9), featured.concat([asked('q-2', 20, 1), ...['q-1', 'q-3', 'q-5', 'q-6', 'q-7'].map((id, k) => asked(id, 21 + k, 2))]));
ok(a.at === 3, 'step 2 is finished once five of its questions are put in a row');
a = agenda(base.slice(0, 9), featured.concat([{ ts: at(20), event: 'agenda-item', id: 'c/6', step: 6, kind: 'job-ask', member: 'presenter' }]));
ok(a.at === 1 && a.cycle.map(c => c.step).join() === '1,2,3,4,5,6', 'after step 6, step 1');

// quantity: a batch is the first question with those of the step that share its batch
const grouped = [q('q-1', 1, { blocks: [{ kind: 'lane', ref: 'x' }] }), q('q-2', 2, { blocks: [{ kind: 'lane', ref: 'x' }] }),
  q('q-3', 3, { blocks: [{ kind: 'lane', ref: 'x' }] }), q('q-4', 4), q('q-5', 5)];
a = agenda(grouped, [direct('d/q', { quantity: 'batch' }), asked('q-0', 20, 1)]);
ok(a.next.ids.join() === 'q-1', 'quantity batch: the head question is a batch of its own');
a = agenda(grouped, [direct('d/q', { quantity: 'batch' }), asked('q-0', 20, 1), { ...asked('q-1', 21, 2), log: 'q-1' }]);
ok(a.next.ids.join() === 'q-2,q-3', 'quantity batch: the rest of the head\'s group together');
a = agenda(grouped, [direct('d/q', { quantity: 1 }), asked('q-0', 20, 1), { ...asked('q-1', 21, 2), log: 'q-1' }]);
ok(a.next.ids.join() === 'q-2', 'quantity a number: that many of the batch');
a = agenda(grouped.filter(x => x.id !== 'q-1'), [direct('d/q', { quantity: 5 }), asked('q-0', 20, 1)]);
ok(a.next.ids.join() === 'q-2', 'quantity a number: fewer when the batch has fewer');

// a question that cannot be answered as written is not put
a = agenda([q('q-1', 1, { recommendation: null }), q('q-2', 2)], [asked('q-0', 20, 1)]);
ok(a.next.ids.join() === 'q-2' && a.next.toComplete.join() === 'q-1', 'a question that cannot be answered as written is not put, and is named to complete');

// --- step 3: the user's queue -------------------------------------------------------
const answered = [{ by: 'presenter', state: 'answered' }];
const hooks = [
  { id: 'hook-9', queue: '10', status: 'open', assessment: answered },
  { id: 'hook-1', queue: '1', status: 'open', assessment: [{ state: 'asked' }] },  // its viability unanswered: waits
  { id: 'hook-2', queue: '2', status: 'decided', assessment: answered },
  { id: 'hook-3', queue: '3', status: 'open', assessment: answered },
  { id: 'hook-4', status: 'open', assessment: answered },                          // not in the queue
];
const at3 = [asked('q-0', 20, 2), asked('q-01', 21, 2), asked('q-02', 22, 2), asked('q-03', 23, 2), asked('q-04', 24, 2)];
const none = [];
a = agenda(none, at3, hooks);
ok(a.at === 3 && step(a, 3).kind === 'hook-start' && step(a, 3).hook === 'hook-2' && a.next.kind === 'hook-start',
  'step 3: the first queued hook assessed and carried by no job; decided, its work to start');
const carrying = [{ ts: at(30), type: 'request', id: 'job/1', attempt: 1, lane: 'direction', carries: ['console/x', 'hook-2'], request: { v: 1, id: 'job/1', action: 'apply' } }];
a = agenda([q('q-1', 1, { about: { kind: 'hook', ref: 'hook-3' } }), q('q-2', 2, { blocks: [{ kind: 'hook', ref: 'hook-3' }] })], at3.concat(carrying), hooks);
ok(step(a, 3).hook === 'hook-3' && step(a, 3).kind === 'questions' && step(a, 3).ids.slice().sort().join() === 'q-1,q-2', 'step 3: a hook an open job carries is passed; an open hook\'s questions, by about or blocks');
a = agenda(none, at3.concat(carrying), hooks);
ok(step(a, 3).kind === 'pose' && step(a, 3).hook === 'hook-3', 'step 3: an open hook with no question logged, its choices to pose');
a = agenda(none, at3.concat(carrying, [{ ts: at(31), type: 'state', id: 'job/1', state: 'done' }]), hooks);
ok(step(a, 3).hook === 'hook-2', 'step 3: a job that ended carries the hook no longer');
a = agenda(none, at3.concat([{ ts: at(31), event: 'agenda-item', id: 'c/3', step: 3, kind: 'hook-started', hook: 'hook-2', jobs: ['job/2'] }]), hooks);
ok(a.at === 4, 'step 3 is finished once its hook\'s work is started');

// --- steps 4 to 6 --------------------------------------------------------------------
const counts = [{ key: 'job:archivist/log-question', count: 9, examples: ['x'] }];
a = agenda(none, [{ ts: at(20), event: 'agenda-item', id: 'c/3', step: 3, kind: 'hook-started' }], [], counts);
ok(step(a, 4).kind === 'mechanize' && step(a, 4).key === 'job:archivist/log-question' && a.next.step === 4, 'step 4: the most counted key');
ok(step(a, 5).kind === 'job-ask' && step(a, 5).member === 'direction-manager' && step(a, 6).member === 'presenter', 'steps 5 and 6: a member with no job is asked about');
const jobs = [
  { ts: at(30), type: 'request', id: 'job/d', attempt: 1, lane: 'unique', rowLane: 'direction', carries: ['console/y'], request: { v: 1, id: 'job/d', action: 'apply' } },
  { ts: at(30), type: 'request', id: 'job/p', attempt: 1, lane: 'presenter:a/b', carries: ['console/z'], request: { v: 1, id: 'job/p', action: 'state-boards' } },
  { ts: at(31), type: 'state', id: 'job/p', state: 'cancelled' },
  { ts: at(30), type: 'request', id: 'job/p2', attempt: 1, lane: 'presenter:a/b', request: { v: 1, id: 'job/p2', action: 'dashboards-refresh' } },
];
a = agenda(none, jobs, [], []);
ok(step(a, 5).kind === 'none' && step(a, 5).jobs.join() === 'job/d' && step(a, 6).kind === 'job-ask',
  'steps 5 and 6: a job is an open request that carries a change of the user\'s; one waiting for its placing counts; an ended one or one carrying none does not');
a = agenda(none, jobs.concat([{ ts: at(32), type: 'request', id: 'job/p3', attempt: 1, lane: 'presenter:a/b', carries: ['hook-3'], request: { v: 1, id: 'job/p3', action: 'state-boards' } }]), [], []);
ok(a.next.kind === 'waiting', 'nothing to put in any step: the agenda waits');

// --- stopped ----------------------------------------------------------------------------
a = agenda(base.slice(0, 9), [direct('d/s', { running: false })]);
ok(a.stopped && a.next === null && step(a, 2).ids.length === 5, 'stopped: no step is next, and the cycle still stands');
a = agenda(base, [direct('d/s', { running: false })]);
ok(a.next.kind === 'blocking' && a.next.ids.join() === 'q-10', 'stopped: a blocking question is still put');
a = agenda(base.slice(0, 9), [direct('d/s', { running: false }), direct('d/r', { running: true })]);
ok(!a.stopped && a.next.step === 1, 'resumed: it goes on where it was');

// --- the window ------------------------------------------------------------------------------
let w = A.windowOf(agenda(base, featured));
ok(w.evaluated.join() === 'q-10,q-2' && w.prepped.join() === 'q-1,q-3,q-5,q-6,q-7' && w.head === 'q-10',
  'window: every blocking question and the next step\'s questions evaluated, the step after it prepped; the head a blocking question');
ok(w.stepOf.get('q-10') === 'blocking' && w.stepOf.get('q-2') === 1 && w.stepOf.get('q-1') === 2 && !w.stepOf.has('q-8'), 'window: each question of the cycle names its step');
w = A.windowOf(agenda(base.slice(0, 9)));
ok(w.evaluated.length === 0 && w.pose.length === 1 && w.pose[0].step === 1 && w.prepped.length === 5 && w.head === null,
  'window: step 1 with its question to pose holds the evaluated place');
w = A.windowOf(agenda([q('q-1', 1, { about: { kind: 'hook', ref: 'hook-3' } }), q('q-5', 5)], at3, hooks.filter(h => h.id !== 'hook-2')));
ok(w.evaluated.join() === 'q-1' && w.pose.length === 1 && w.pose[0].step === 1 && w.prepped.length === 0,
  'window: steps 4 to 6 have no questions and are passed over; the step after step 3 with questions is step 1, to pose');
w = A.windowOf(agenda(none, at3.concat(carrying), hooks));
ok(w.pose.some(x => x.step === 3 && x.hook === 'hook-3'), 'window: a hook\'s choices to pose as its step enters the window');

// --- the command ------------------------------------------------------------------------------
const team = path.join(dir, 'team'); fs.mkdirSync(team, { recursive: true });
const jsonl = (name, rows) => fs.writeFileSync(path.join(team, name), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
jsonl('questions.jsonl', base.slice(0, 9));
jsonl('ledger.jsonl', featured.concat([asked('q-2', 20, 1)]));
jsonl('hooks.jsonl', hooks);
let r = run(['--team', team, '--json']);
const got = JSON.parse(r.out);
ok(r.code === 0 && got.at === 2 && got.next.ids.join() === 'q-1' && got.window.stepOf['q-1'] === 2, 'the command: --json, with its window');
r = run(['--team', team]);
ok(r.code === 0 && /^agenda: running; quantity one; featured boards; last step 1 /m.test(r.out) && /^cycle, from step 2:$/m.test(r.out)
  && /^ {2}3\. a queued hook: start hook-2's work \(decided\)$/m.test(r.out) && /^next: step 2, q-1$/m.test(r.out), 'the command: the text form');
jsonl('ledger.jsonl', featured.concat([asked('q-2', 20, 1), direct('d/s', { running: false })]));
r = run(['--team', team]);
ok(r.code === 0 && /^stopped$/m.test(r.out), 'the command: stopped');

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
