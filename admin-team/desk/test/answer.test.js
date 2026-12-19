#!/usr/bin/env node
// Tests for desk.js answer on a fixture team folder it builds itself (a ledger and a question log).
//   node answer.test.js --dir <an empty scratch folder>
// It writes only under --dir.

'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const i = process.argv.indexOf('--dir');
if (i < 0) { console.error('usage: answer.test.js --dir <scratch folder>'); process.exit(2); }
const root = path.resolve(process.argv[i + 1]);
fs.mkdirSync(root, { recursive: true });
const desk = path.join(__dirname, '..', 'desk.js');

let pass = 0; let fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name}`); } }

const q = (id, over) => Object.assign({
  id, ts: '2026-12-19T10:00:00Z', by: 'coordinator', lane: null, ledgerId: null, about: { kind: 'other', ref: null },
  text: `question ${id}`, options: [{ key: 'a', text: 'A' }, { key: 'b', text: 'B' }],
  recommendation: { option: 'a', why: 'w', by: 'coordinator' }, blocks: [], blockedBy: [], urgency: 'optional', pin: null,
  premises: [], asked: [], putOff: [], status: 'open', answer: null, checked: null, note: null }, over);
const asked = (id, ts, log = null) => ({ ts, event: 'question-asked', id, to: 'the user', question: 'q', position: 1, log, lane: null, step: 1 });

let n = 0;
// A team folder of its own for each case: its ledger and its question log.
function team(questions, ledger, { bom = false, crlf = false } = {}) {
  const dir = path.join(root, 'team-' + (++n));
  fs.mkdirSync(dir, { recursive: true });
  const eol = crlf ? '\r\n' : '\n';
  fs.writeFileSync(path.join(dir, 'questions.jsonl'), (bom ? '\uFEFF' : '') + questions.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(eol) + eol);
  fs.writeFileSync(path.join(dir, 'ledger.jsonl'), ledger.map(x => JSON.stringify(x)).join('\n') + (ledger.length ? '\n' : ''));
  return dir;
}
function run(dir, args) {
  const r = spawnSync(process.execPath, [desk, 'answer', ...args, '--team', dir], { encoding: 'utf8' });
  return { code: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
}
const log = dir => fs.readFileSync(path.join(dir, 'questions.jsonl'), 'utf8');
const rows = dir => log(dir).replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch (e) { return l; } });
const ledger = dir => fs.readFileSync(path.join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const decisions = dir => ledger(dir).filter(e => e.event === 'user-decision');

// --- the usual answer: named by its ledger id, the log's ledgerId and asked filled from the ledger ---
{
  const dir = team([q('q-1011'), q('q-1012')], [asked('console/q-1012', '2026-12-19T11:00:00Z', 'q-1012')]);
  const r = run(dir, ['console/q-1012', '--option', 'b', '--words', '1012B.', '--by', 'the user at the console (voice call)', '--decision', 'go with B']);
  ok(r.code === 0 && /^ANSWERED q-1012 \(console\/q-1012\): option b/m.test(r.out) && /filled ledgerId and asked from the ledger/.test(r.out), 'answer: prints what it recorded and what it filled');
  const d = decisions(dir);
  ok(d.length === 1 && d[0].id === 'console/q-1012' && d[0].log === 'q-1012' && d[0].words === '1012B.' && d[0].option === 'b'
    && d[0].by === 'the user at the console (voice call)' && d[0].decision === 'go with B' && d[0].via === 'answer' && /Z$/.test(d[0].ts),
    'answer: one user-decision, the question\'s ledger id, its log id, the words, the option, by, decision, via answer');
  const [one, two] = rows(dir);
  ok(one.status === 'open' && one.answer === null, 'answer: the other questions are left as they were');
  ok(two.status === 'answered' && two.ledgerId === 'console/q-1012' && JSON.stringify(two.asked) === '["2026-12-19T11:00:00Z"]',
    'answer: status answered, ledgerId and asked from the question-asked line');
  ok(JSON.stringify(two.answer) === JSON.stringify({ ts: d[0].ts, words: '1012B.', option: 'b', ledger: 'console/q-1012' }), 'answer: {ts, words, option, ledger}, ts the user-decision\'s');
  ok(two.text === 'question q-1012' && two.recommendation.option === 'a', 'answer: the rest of the record unchanged');
}

// --- named by its log id; the log's own ledgerId and asked kept; by defaults ---
{
  const dir = team([q('q-5', { ledgerId: 'console/five', asked: ['2026-12-19T09:00:00Z'] })],
    [asked('console/five', '2026-12-19T09:00:01Z', null)]);
  const r = run(dir, ['q-5', '--option', 'a', '--words', 'a please']);
  const [x] = rows(dir); const d = decisions(dir);
  ok(r.code === 0 && !/filled/.test(r.out), 'answer by log id: nothing filled when the log has both');
  ok(JSON.stringify(x.asked) === '["2026-12-19T09:00:00Z"]' && x.ledgerId === 'console/five' && d[0].id === 'console/five' && d[0].by === 'the user at the console' && !('decision' in d[0]),
    'answer by log id: the log\'s asked kept, the ledger id from the log, by the user at the console, no decision key unless given');
}

// --- a question with no options: the words alone ---
{
  const dir = team([q('q-7', { options: [], recommendation: { option: null, why: 'a proposal', by: 'coordinator' }, ledgerId: 'c/7', asked: ['2026-12-19T09:00:00Z'] })], []);
  const r = run(dir, ['q-7', '--words', 'yes, do that']);
  const [x] = rows(dir);
  ok(r.code === 0 && x.status === 'answered' && x.answer.option === null && x.answer.words === 'yes, do that', 'no options: the words, option null');
  const r2 = run(team([q('q-8', { options: [], ledgerId: 'c/8', asked: ['2026-12-19T09:00:00Z'] })], []), ['q-8', '--option', 'a', '--words', 'w']);
  ok(r2.code === 5 && /has no options/.test(r2.out), 'no options and an option given: refused');
}

// --- a question of several parts: one option of each part, in part order ---
{
  const parts = [{ key: '1a', text: 'x', part: 1 }, { key: '1b', text: 'y', part: 1 }, { key: '2a', text: 'z', part: 2 }, { key: '2b', text: 'w', part: 2 }];
  const dir = team([q('q-9', { options: parts, ledgerId: 'c/9', asked: ['2026-12-19T09:00:00Z'] })], []);
  const r = run(dir, ['q-9', '--option', '2b,1a', '--words', '1a and 2b']);
  const [x] = rows(dir);
  ok(r.code === 0 && JSON.stringify(x.answer.option) === '["1a","2b"]' && /option 1a, 2b/.test(r.out), 'parts: one option each, written in part order');
  const inPart = team([q('q-9', { options: parts, ledgerId: 'c/9', asked: ['2026-12-19T09:00:00Z'] })], []);
  const r2 = run(inPart, ['q-9', '--option', '1a', '--words', '1a, the rest later']);
  ok(r2.code === 5 && /an answer in part: part 2/.test(r2.out) && /close-question/.test(r2.out) && rows(inPart)[0].status === 'open' && decisions(inPart).length === 0,
    'parts: an answer in part is the Archivist\'s, nothing written');
  const r3 = run(inPart, ['q-9', '--option', '1a,1b,2a', '--words', 'both']);
  ok(r3.code === 5 && /part 1 of q-9 was given more than one option/.test(r3.out), 'parts: two options of one part refused');
}

// --- the unusual cases: refused, nothing written ---
{
  const base = () => team([q('q-1', { ledgerId: 'c/1', asked: ['2026-12-19T09:00:00Z'] }), q('q-2', { status: 'answered', ledgerId: 'c/2', asked: ['t'] }), q('q-3')], []);
  const cases = [
    [['q-1', '--option', 'c', '--words', 'c, a new one'], /c is not an option of q-1 \(a, b\)/, 'an option the question does not have'],
    [['q-1', '--option', 'a,b', '--words', 'both'], /more than one option of q-1/, 'two options of a question of one part'],
    [['q-1', '--words', 'hmm'], /has options and none was given/, 'no option for a question with options'],
    [['q-2', '--option', 'a', '--words', 'a'], /q-2 is answered, not open/, 'a question not open'],
    [['q-404', '--option', 'a', '--words', 'a'], /no question q-404 in the question log/, 'a question not logged'],
    [['q-3', '--option', 'a', '--words', 'a'], /q-3 has no ledger id/, 'a question with no ledger id and no question-asked line'],
  ];
  for (const [args, re, name] of cases) {
    const dir = base(); const before = log(dir);
    const r = run(dir, args);
    ok(r.code === 5 && re.test(r.out) && /^STOP /m.test(r.out) && log(dir) === before && decisions(dir).length === 0, `refused, nothing written: ${name}`);
  }
  const never = team([q('q-6', { ledgerId: 'c/6' })], []);
  ok(run(never, ['q-6', '--option', 'a', '--words', 'a']).code === 5, 'refused: a question never put');
  const twice = team([q('q-4')], [asked('c/4', '2026-12-19T09:00:00Z', 'q-4'), asked('c/4-again', '2026-12-19T09:05:00Z', 'q-4')]);
  const rt = run(twice, ['q-4', '--option', 'a', '--words', 'a']);
  ok(rt.code === 5 && /put under more than one ledger id/.test(rt.out), 'refused: a question put under two ledger ids');
  const usage = run(base(), ['q-1', '--option', 'a']);
  ok(usage.code === 2 && /^STOP answer </m.test(usage.out), 'no --words: usage');
}

// --- an Archivist question job running: it waits, nothing written ---
{
  const dir = team([q('q-1', { ledgerId: 'c/1', asked: ['2026-12-19T09:00:00Z'] })], [
    { ts: '2026-12-19T09:10:00Z', type: 'request', id: 'admin-team/archive/7', attempt: 1, lane: 'archive-questions', request: { v: 1, id: 'admin-team/archive/7', action: 'recheck' } },
    { ts: '2026-12-19T09:11:00Z', type: 'state', id: 'admin-team/archive/7', attempt: 1, state: 'started', lane: 'archive-questions' }]);
  const before = log(dir);
  const r = run(dir, ['q-1', '--option', 'a', '--words', 'a']);
  ok(r.code === 4 && /archive-questions \(admin-team\/archive\/7\)/.test(r.out) && log(dir) === before && decisions(dir).length === 0, 'an archive-questions job running: waits, nothing written');
}

// --- run again: no second user-decision; a cut-off call's line found and used ---
{
  const dir = team([q('q-1', { ledgerId: 'c/1', asked: ['2026-12-19T09:00:00Z'] })],
    [{ ts: '2026-12-19T09:30:00Z', event: 'user-decision', id: 'c/1', log: 'q-1', by: 'the user at the console', words: 'a', option: 'a', via: 'answer' }]);
  const r = run(dir, ['q-1', '--option', 'a', '--words', 'a']);
  const [x] = rows(dir);
  ok(r.code === 0 && decisions(dir).length === 1 && x.answer.ts === '2026-12-19T09:30:00Z', 'run again after a cut-off call: its user-decision used, no second');
}

// --- the file kept as it was around the line: a byte-order mark, CRLF, a line that does not parse ---
{
  const dir = team([q('q-1', { ledgerId: 'c/1', asked: ['2026-12-19T09:00:00Z'] }), '{not json', q('q-2')], [], { bom: true, crlf: true });
  const r = run(dir, ['q-1', '--option', 'b', '--words', 'b']);
  const text = log(dir);
  const lines = text.replace(/^\uFEFF/, '').split('\r\n');
  ok(r.code === 0 && text.startsWith('\uFEFF') && lines.length === 4 && lines[3] === '' && lines[1] === '{not json' && JSON.parse(lines[0]).status === 'answered' && JSON.parse(lines[2]).status === 'open',
    'the byte-order mark, the CRLF ends and an unparsed line kept');
}

// --- --dry: prints, writes nothing ---
{
  const dir = team([q('q-1', { ledgerId: 'c/1', asked: ['2026-12-19T09:00:00Z'] })], []);
  const before = log(dir);
  const r = run(dir, ['q-1', '--option', 'a', '--words', 'a', '--dry']);
  ok(r.code === 0 && /\(dry\) would append 1 ledger line/.test(r.out) && /\(dry\) would write .*questions\.jsonl/.test(r.out) && log(dir) === before && decisions(dir).length === 0, '--dry: writes nothing');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
