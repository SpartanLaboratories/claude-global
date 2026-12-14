#!/usr/bin/env node
// Tests for questions.js on a fixture log it builds itself.
//   node questions.test.js --dir <an empty scratch folder>
// It writes only under --dir.

'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const i = process.argv.indexOf('--dir');
if (i < 0) { console.error('usage: questions.test.js --dir <scratch folder>'); process.exit(2); }
const dir = path.resolve(process.argv[i + 1]);
fs.mkdirSync(dir, { recursive: true });
const script = path.join(__dirname, '..', 'questions.js');

let pass = 0; let fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name}`); } }
function run(args) {
  try { return { code: 0, out: execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
}
function q(id, over) {
  return Object.assign({
    id, ts: '2026-11-13T00:00:00Z', by: 'coordinator', lane: null, ledgerId: null,
    about: { kind: 'other', ref: null }, text: `question ${id}`, options: [{ key: 'a', text: 'yes' }, { key: 'b', text: 'no' }],
    recommendation: { option: 'a', why: 'w', by: 'coordinator' },
    blocks: [], blockedBy: [], urgency: 'optional', pin: null, premises: [],
    asked: ['2026-11-13T00:00:00Z'], putOff: [], status: 'open', answer: null, checked: null, note: null,
  }, over);
}
function write(name, rows) { const p = path.join(dir, name); fs.writeFileSync(p, rows.map(r => JSON.stringify(r)).join('\n') + '\n'); return p; }

// --- the ordering rules, one fixture each -------------------------------------
const f = path.join(dir, 'target.txt'); fs.writeFileSync(f, 'alpha beta\n');
const log1 = write('order.jsonl', [
  q('q-1', { ts: '2026-11-13T01:00:00Z' }),                                                // optional, old
  q('q-2', { urgency: 'blocking', blocks: [{ kind: 'lane', ref: 'direction', requester: null }] }),
  q('q-3', { urgency: 'blocking', blocks: [{ kind: 'request', ref: 'run/1', requester: 'run-a' }] }), // another session waits
  q('q-4', { urgency: 'blocking', blocks: [{ kind: 'lane', ref: 'a' }, { kind: 'lane', ref: 'b' }] }), // holds more
  q('q-5', { pin: 'first' }),
  q('q-6', { pin: 'last', urgency: 'blocking' }),
  q('q-7', { urgency: 'blocking', blocks: [{ kind: 'request', ref: 'run/2', requester: 'run-b' }], blockedBy: ['q-1'] }),
  q('q-8', { status: 'answered' }),
  q('q-9', { ts: '2026-11-12T00:00:00Z' }),                                                // optional, older than q-1
]);
let r = run(['queue', '--log', log1, '--json']);
const order1 = JSON.parse(r.out).queue;
ok(r.code === 0, 'queue: exit 0 with no cycle');
ok(order1[0] === 'q-5', 'rule 2: pin first leads');
ok(order1[order1.length - 1] === 'q-6', 'rule 2: pin last ends, even when blocking');
ok(order1.indexOf('q-3') < order1.indexOf('q-4'), 'rule 4: another session waiting goes before team-only work');
ok(order1.indexOf('q-4') < order1.indexOf('q-2'), 'rule 5: holding more goes earlier');
ok(order1.indexOf('q-2') < order1.indexOf('q-9'), 'rule 3: blocking before optional');
ok(order1.indexOf('q-9') < order1.indexOf('q-1'), 'rule 6: the older first');
ok(order1.indexOf('q-1') < order1.indexOf('q-7'), 'rule 1: waits behind its open blocker, whatever else it has');
ok(!order1.includes('q-8'), 'only open questions are queued');

// --- blockedBy chains, cycles, dangling ----------------------------------------
const log2 = write('chain.jsonl', [
  q('q-1', { urgency: 'blocking', blockedBy: ['q-2'] }),
  q('q-2', { blockedBy: ['q-3'] }),
  q('q-3', {}),
  q('q-4', { blockedBy: ['q-5'] }),
  q('q-5', { status: 'answered' }),
]);
r = run(['queue', '--log', log2, '--json']);
const order2 = JSON.parse(r.out).queue;
ok(order2.indexOf('q-3') < order2.indexOf('q-2') && order2.indexOf('q-2') < order2.indexOf('q-1'), 'a chain is put root first');
ok(order2.indexOf('q-4') >= 0, 'a blocker that is closed no longer holds a question');

const log3 = write('cycle.jsonl', [q('q-1', { blockedBy: ['q-2'] }), q('q-2', { blockedBy: ['q-1'] }), q('q-3', { blockedBy: ['q-99'] })]);
r = run(['queue', '--log', log3]);
ok(r.code === 1 && /CYCLE: q-1 -> q-2/.test(r.out), 'a cycle is reported, exit 1');
ok(/DANGLING: q-3 blockedBy q-99/.test(r.out), 'a blockedBy naming no question is reported');
ok(/q-1/.test(r.out) && /q-2/.test(r.out), 'the questions in a cycle are still listed');

// --- waiting: what state.json's waitingOnUser is derived from ------------------
r = run(['waiting', '--log', log1]);
const waiting = JSON.parse(r.out);
ok(waiting.map(w => w.id).join() === order1.join(), 'waiting lists the open ids in the queue order');
ok(waiting[0].text === 'question q-5' && 'lane' in waiting[0] && 'urgency' in waiting[0], 'waiting carries id, lane, urgency, text');

// --- check: premises read again, ledger events that may answer -----------------
const ledger = write('ledger.jsonl', [
  { ts: '2026-11-12T23:00:00Z', event: 'user-decision', id: 'x/choice-1', words: 'before it was asked' },
  { ts: '2026-11-13T02:00:00Z', event: 'user-decision', id: 'x/choice-1', words: 'a' },
  { ts: '2026-11-13T02:00:00Z', type: 'state', id: 'run/1', state: 'cancelled' },
  { ts: '2026-11-13T03:00:00Z', type: 'state', id: 'job/7', state: 'done' },
]);
const log4 = write('check.jsonl', [
  q('q-1', { ledgerId: 'x/choice-1', premises: [
    { fact: 'the file says alpha', source: 'target.txt:1', check: { type: 'file-contains', path: f, text: 'alpha' }, as: true },
    { fact: 'the job is running', source: 'ledger', check: { type: 'ledger-state', id: 'job/7' }, as: 'started' },
    { fact: 'worth asking', source: 'judgement', check: null, as: null },
  ] }),
  q('q-2', { blocks: [{ kind: 'request', ref: 'run/1', requester: 'run-a' }], premises: [
    { fact: 'the file is as read', source: 'target.txt', check: { type: 'file-sha256', path: f }, as: require('crypto').createHash('sha256').update('alpha beta\n').digest('hex') },
    { fact: 'the file exists', source: 'target.txt', check: { type: 'exists', path: f }, as: true },
  ] }),
]);
r = run(['check', '--log', log4, '--ledger', ledger, '--json']);
const res = JSON.parse(r.out);
const c1 = res.find(x => x.id === 'q-1'); const c2 = res.find(x => x.id === 'q-2');
ok(c1.premises[0].holds === true, 'check: an unchanged file-contains premise holds');
ok(c1.premises[1].holds === false && c1.premises[1].now === 'done', 'check: a changed ledger-state premise is CHANGED');
ok(c1.premises[2].holds === null, 'check: a judgement premise is left to the Archivist');
ok(c1.mayAnswer.length === 1 && c1.mayAnswer[0].words === 'a', 'check: only ledger events since it was first put may answer it');
ok(c2.premises.every(p => p.holds === true), 'check: unchanged sha256 and exists premises hold');
ok(c2.ended.length === 1 && c2.ended[0].state === 'cancelled', 'check: a request it blocks that ended is reported');
ok(r.code === 1, 'check: exit 1 when a premise changed');
fs.writeFileSync(f, 'gamma\n');
r = run(['check', '--log', log4, '--ledger', ledger, '--json', '--id', 'q-2']);
ok(JSON.parse(r.out)[0].premises[0].holds === false, 'check: a changed file-sha256 premise is CHANGED');

// --- validate and stats ----------------------------------------------------------
const log5 = path.join(dir, 'bad.jsonl');
fs.writeFileSync(log5, JSON.stringify(q('q-1')) + '\n{not json\n' + JSON.stringify(q('q-1', { status: 'later' })) + '\n');
r = run(['validate', '--log', log5]);
ok(r.code === 1 && /not JSON/.test(r.out) && /duplicate q-1/.test(r.out) && /status later/.test(r.out), 'validate: bad JSON, duplicate id, unknown status');
r = run(['validate', '--log', log1]);
ok(r.code === 0 && /OK: 9 question/.test(r.out), 'validate: a good log passes');
r = run(['stats', '--log', log1]);
ok(JSON.parse(r.out).byStatus.open === 8, 'stats: counts by status');
r = run(['queue', '--log', path.join(dir, 'none.jsonl')]);
ok(r.code === 0 && /no open questions/.test(r.out), 'a missing log is an empty queue');

// --- a recommendation's confidence -----------------------------------------------
const { confidenceProblems } = require(script);
const rec = (confidence) => ({ option: 'a', why: 'w', by: 'direction-manager', confidence });
const good = [
  { level: 'high', value: 0.85, changes: 'c' },
  { level: 'medium', value: 0.65, changes: 'c' },
  { level: 'low', value: 0.3, changes: 'c' },
  { level: 'high', value: 0.8, changes: 'c' },
  { level: 'medium', value: 0.79, changes: 'c' },
  { level: 'medium', value: 0.5, changes: 'c' },
  { level: 'low', value: 0.49, changes: 'c' },
  { level: 'low', value: 0, changes: 'c' },
  { level: 'high', value: 1, changes: 'c' },
  { level: 'medium', value: 0.6, changes: 'c', by: 'coordinator' },
];
ok(good.every(c => confidenceProblems(c).length === 0), 'confidence: each band, its edges and one with by are well formed');
ok(/not a number from 0 to 1/.test(confidenceProblems({ level: 'high', value: 1.2, changes: 'c' })[0])
  && /not a number from 0 to 1/.test(confidenceProblems({ level: 'low', value: -0.1, changes: 'c' })[0]), 'confidence: a number outside 0 to 1');
ok(/not a number from 0 to 1/.test(confidenceProblems({ level: 'medium', value: '0.6', changes: 'c' })[0]), 'confidence: a string for the number');
ok(/level "certain"/.test(confidenceProblems({ level: 'certain', value: 0.9, changes: 'c' })[0]), 'confidence: a word that is not a level');
ok(/does not match value 0.6 \(medium\)/.test(confidenceProblems({ level: 'high', value: 0.6, changes: 'c' })[0])
  && /does not match value 0.8 \(high\)/.test(confidenceProblems({ level: 'medium', value: 0.8, changes: 'c' })[0]), 'confidence: a level that does not match its band');
ok(/changes/.test(confidenceProblems({ level: 'low', value: 0.3, changes: '  ' })[0])
  && /changes/.test(confidenceProblems({ level: 'low', value: 0.3 })[0]), 'confidence: a blank or missing changes');
ok(/not an object/.test(confidenceProblems('high, 0.85')[0]) && /not an object/.test(confidenceProblems(null)[0]), 'confidence: a string or null for the key');

const log6 = write('confidence-good.jsonl', good.map((c, n) => q(`q-${n + 1}`, { recommendation: rec(c) }))
  .concat([q('q-20', { recommendation: { option: 'a', why: 'w', by: null } }), q('q-21', { recommendation: null })]));
r = run(['validate', '--log', log6]);
ok(r.code === 0 && /OK: 12 question/.test(r.out), 'validate: well-formed confidences, an entry without the key and a null recommendation pass');
const log7 = write('confidence-bad.jsonl', [
  q('q-1', { recommendation: rec({ level: 'high', value: 1.2, changes: 'c' }) }),
  q('q-2', { recommendation: rec({ level: 'medium', value: '0.6', changes: 'c' }) }),
  q('q-3', { recommendation: rec({ level: 'certain', value: 0.9, changes: 'c' }) }),
  q('q-4', { recommendation: rec({ level: 'high', value: 0.6, changes: 'c' }) }),
  q('q-5', { recommendation: rec({ level: 'low', value: 0.3, changes: '' }) }),
  q('q-6', { recommendation: rec({ level: 'low', value: 0.3 }) }),
  q('q-7', { recommendation: rec('high, 0.85') }),
  q('q-8', { recommendation: rec(null) }),
  q('q-9', { recommendation: rec({ level: 'high', value: 0.9, changes: 'c' }) }),
]);
r = run(['validate', '--log', log7]);
ok(r.code === 1 && /FINDINGS: 8/.test(r.out) && [1, 2, 3, 4, 5, 6, 7, 8].every(n => new RegExp(`line ${n}: confidence`).test(r.out))
  && !/line 9:/.test(r.out), 'validate: each malformed confidence is named on its line');

// --- an evaluated confidence, and the reason a recommendation has none ---------------------
const { noConfidenceProblems, letter } = require(script);
ok(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'F', 'F'].join() === [1, 0.9, 0.89, 0.8, 0.79, 0.7, 0.69, 0.6, 0.59, 0].map(letter).join(),
  'letter: each letter and its edges');
const reading = (value, l) => ({ value, letter: l });
const evaluated = {
  by: 'jev-1.14.0', evaluation: 'console/x/1/confidence',
  choice: { value: 0.84, letter: 'B', forward: 0.86, reversed: 0.82 }, noul: reading(0.77, 'C'), score: reading(0.91, 'A'),
  anyFits: reading(0.95, 'A'), jevChoice: 'a',
  options: [
    { option: 'a', choice: reading(0.84, 'B'), noul: reading(0.77, 'C'), score: reading(0.91, 'A') },
    { option: 'b', choice: reading(0.16, 'F'), noul: reading(0.81, 'B'), score: reading(0.45, 'F') },
  ],
  changes: [{ text: 'c', by: ['Direction-manager'] }, { text: 'p', by: ['Jev'] }],
};
ok(confidenceProblems(evaluated).length === 0, 'confidence: an evaluated one, with all its readings and two tagged lines, is well formed');
ok(confidenceProblems(evaluated, 'a', ['a', 'b']).length === 0,
  'confidence: an evaluated one whose other option has the higher Noul, checked against its question, is well formed');
ok(confidenceProblems({ ...evaluated, choice: null, anyFits: null, jevChoice: null, options: null, changes: [{ text: 'c', by: ['Coordinator', 'Jev'] }] }).length === 0,
  'confidence: a proposal of its own, with no Choice, no companion, no options and one line tagged with both names, is well formed');
const [optA, optB] = evaluated.options;
const opts = (a, b) => ({ ...evaluated, options: [a, b] });
ok(/jevChoice a has a lower Choice than b/.test(confidenceProblems(opts(optA, { ...optB, choice: reading(0.9, 'A') })).join('\n')),
  'confidence: a jevChoice that is not the highest Choice');
ok(/jevChoice "c" is no option/.test(confidenceProblems({ ...evaluated, jevChoice: 'c' }).join('\n')), 'confidence: a jevChoice that is no option');
ok(/jevChoice is set with no options/.test(confidenceProblems({ ...evaluated, options: null }).join('\n')), 'confidence: a jevChoice with no options');
ok(/jevChoice is set with no Choice asked/.test(confidenceProblems({ ...evaluated, choice: null, options: [{ ...optA, choice: null }] }).join('\n')),
  'confidence: a jevChoice with no Choice asked');
ok(/options is missing/.test(confidenceProblems((({ options, ...rest }) => rest)(evaluated)).join('\n'))
  && /jevChoice is missing/.test(confidenceProblems((({ jevChoice, ...rest }) => rest)(evaluated)).join('\n')), 'confidence: options or jevChoice left out rather than null');
ok(/options c is no option of the question/.test(confidenceProblems(opts(optA, { ...optB, option: 'c' }), 'a', ['a', 'b']).join('\n'))
  && /options a is listed twice/.test(confidenceProblems(opts(optA, optA)).join('\n'))
  && /options 2 names no option/.test(confidenceProblems(opts(optA, { ...optB, option: '' })).join('\n')),
  'confidence: options naming a key the question has not, one twice, or none');
ok(/noul 0.77 is not options a's 0.7/.test(confidenceProblems(opts({ ...optA, noul: reading(0.7, 'C') }, optB), 'a').join('\n')),
  'confidence: the recommended option\'s readings differ from the confidence\'s own');
ok(/options b has no score, which the recommendation has/.test(confidenceProblems(opts(optA, { ...optB, score: null })).join('\n'))
  && /options b noul letter "A" does not match/.test(confidenceProblems(opts(optA, { ...optB, noul: reading(0.81, 'A') })).join('\n')),
  'confidence: an option missing a reading asked, or with a wrong letter');
ok(/letter "A" does not match value 0.84 \(B\)/.test(confidenceProblems({ ...evaluated, choice: { ...evaluated.choice, letter: 'A' } }).join('\n')),
  'confidence: a letter that does not match its value');
ok(/forward and reversed/.test(confidenceProblems({ ...evaluated, choice: reading(0.84, 'B') }).join('\n')), 'confidence: a Choice with no two orders');
ok(/none of choice, noul and score/.test(confidenceProblems({ ...evaluated, choice: null, noul: null, score: null }).join('\n')), 'confidence: no reading asked');
ok(/noul is missing/.test(confidenceProblems((({ noul, ...rest }) => rest)(evaluated)).join('\n')), 'confidence: a reading left out rather than null');
ok(/by is not a non-empty text/.test(confidenceProblems({ ...evaluated, by: '' }).join('\n')), 'confidence: a blank model');
ok(/evaluation is not a non-empty text/.test(confidenceProblems({ ...evaluated, evaluation: ' ' }).join('\n')), 'confidence: a blank evaluation');
ok(/not one or two lines/.test(confidenceProblems({ ...evaluated, changes: [] }).join('\n'))
  && /not one or two lines/.test(confidenceProblems({ ...evaluated, changes: 'c' }).join('\n')), 'confidence: no changes line, or a text');
ok(/tagged with no name/.test(confidenceProblems({ ...evaluated, changes: [{ text: 'c', by: [] }] }).join('\n')), 'confidence: a line tagged with no name');
ok(noConfidenceProblems({ option: 'a', noConfidence: 'the month\'s cap is reached' }).length === 0
  && noConfidenceProblems({ option: 'a' }).length === 0, 'noConfidence: a reason, or no key, is well formed');
ok(/not a non-empty text/.test(noConfidenceProblems({ option: 'a', noConfidence: '' })[0]), 'noConfidence: a blank reason');
ok(/beside a confidence/.test(noConfidenceProblems({ option: 'a', noConfidence: 'r', confidence: evaluated }).join('\n')), 'noConfidence: beside a confidence');

const log8 = write('evaluated.jsonl', [
  q('q-1', { recommendation: rec(evaluated) }),
  q('q-2', { recommendation: { option: 'a', why: 'w', by: 'coordinator', noConfidence: 'TYPESAFE_API_KEY is not set in this session' } }),
  q('q-3', { recommendation: { option: 'a', why: 'w', by: 'coordinator', noConfidence: '' } }),
  q('q-4', { recommendation: { ...rec(evaluated), noConfidence: 'r' } }),
  q('q-5', { recommendation: rec({ ...evaluated, score: reading(0.91, 'B') }) }),
  q('q-6', { recommendation: rec({ level: 'medium', value: 0.6, changes: 'c' }), status: 'answered' }),
]);
r = run(['validate', '--log', log8]);
ok(r.code === 1 && /FINDINGS: 3/.test(r.out) && /line 3: noConfidence/.test(r.out) && /line 4: noConfidence beside/.test(r.out)
  && /line 5: confidence score letter/.test(r.out) && !/line [126]:/.test(r.out),
  'validate: an evaluated confidence, a reason and a judged one pass; each malformed one is named on its line');

// --- a combined option, and a question of several parts ------------------------------------
const { combinesProblems } = require(script);
const opt = (key, text, over) => ({ key, text, ...over });
const abcd = [opt('a', 'one'), opt('b', 'two'), opt('c', 'three'), opt('d', 'a and c', { combines: ['a', 'c'] })];
ok(combinesProblems(abcd).length === 0 && combinesProblems([]).length === 0 && combinesProblems(undefined).length === 0,
  'combines: a combined option joining two others, and a question with none, are well formed');
const cp = list => combinesProblems(list).join('\n');
ok(/combines is not a list of two or more keys/.test(cp([opt('a', 'x'), opt('d', 'a', { combines: ['a'] })]))
  && /combines is not a list of two or more keys/.test(cp([opt('a', 'x'), opt('d', 'a', { combines: 'a,c' })])), 'combines: one key, or a text');
ok(/combines a key twice/.test(cp([opt('a', 'x'), opt('c', 'y'), opt('d', 'a', { combines: ['a', 'a', 'c'] })])), 'combines: a key twice');
ok(/d combines itself/.test(cp([opt('a', 'x'), opt('d', 'a', { combines: ['a', 'd'] })])), 'combines: itself');
ok(/d combines e, no option of the question/.test(cp([opt('a', 'x'), opt('d', 'a', { combines: ['a', 'e'] })])), 'combines: a key the question has not');
ok(/e combines d, itself a combined option/.test(cp([...abcd, opt('e', 'd and b', { combines: ['d', 'b'] })])), 'combines: a combined option joined again');
ok(/e combines the same options as d/.test(cp([...abcd, opt('e', 'c and a', { combines: ['c', 'a'] })])), 'combines: two options joining the same keys');
ok(/1c combines 2a, an option of another part/.test(cp([opt('1a', 'x', { part: '1' }), opt('1b', 'y', { part: '1' }), opt('2a', 'z', { part: '2' }),
  opt('1c', '1a and 2a', { part: '1', combines: ['1a', '2a'] })])), 'combines: an option of another part');

const four = [
  { option: 'a', choice: reading(0.2, 'F'), noul: reading(0.5, 'F'), score: reading(0.5, 'F') },
  { option: 'b', choice: reading(0.1, 'F'), noul: reading(0.2, 'F'), score: reading(0.25, 'F') },
  { option: 'c', choice: reading(0.15, 'F'), noul: reading(0.6, 'D'), score: reading(0.5, 'F') },
  { option: 'd', choice: reading(0.55, 'F'), noul: reading(0.84, 'B'), score: reading(0.75, 'C') },
];
const combined = { ...evaluated, choice: { value: 0.55, letter: 'F', forward: 0.6, reversed: 0.5 }, noul: reading(0.84, 'B'), score: reading(0.75, 'C'),
  jevChoice: 'd', options: four };
ok(confidenceProblems(combined, 'd', ['a', 'b', 'c', 'd']).length === 0, 'confidence: a recommended combined option that is Jev\'s Choice is well formed');
ok(/options holds no readings of the recommended option e/.test(confidenceProblems(combined, 'e', ['a', 'b', 'c', 'd']).join('\n')),
  'confidence: a recommended option with no readings in options');
ok(/options is null on a question with options/.test(confidenceProblems({ ...evaluated, choice: null, anyFits: null, jevChoice: null, options: null }, 'a', ['a', 'b']).join('\n')),
  'confidence: a proposal of its own on a question with options');

const part = (name, option, over) => ({ part: name, option, ...evaluated, evaluation: `console/x/1/confidence/${name}`, ...over });
const p1 = part('1', 'a');
const p2 = { part: '2', option: 'b', noConfidence: 'TypeSafe is rate-limited' };
const twoParts = new Map([['1', ['a', 'b']], ['2', ['b', 'c']]]);
ok(confidenceProblems({ parts: [p1, p2] }, '1a, 2b', [], twoParts).length === 0
  && confidenceProblems({ parts: [p1, p2] }).length === 0, 'confidence: a question of several parts, one part evaluated and one with a reason, is well formed');
const pp = (c, pk = twoParts) => confidenceProblems(c, null, [], pk).join('\n');
ok(/parts is not a list of one or more/.test(pp({ parts: [] })) && /beside its parts/.test(pp({ parts: [p1], by: 'jev-1.14.0' })),
  'confidence: parts empty, or other keys beside them');
ok(/part 1 is listed twice/.test(pp({ parts: [p1, p1] })) && /parts 2 names no part/.test(pp({ parts: [p1, { option: 'b' }] })),
  'confidence: a part twice, or an entry naming none');
ok(/part 3 is no part of the question's options/.test(pp({ parts: [{ ...p2, part: '3' }] })), 'confidence: a part the options do not have');
ok(/part 2 option a is no option of its part/.test(pp({ parts: [{ ...p2, option: 'a' }] }))
  && /part 2 names no recommended option/.test(pp({ parts: [{ ...p2, option: '' }] })), 'confidence: a part\'s recommendation outside it, or none');
ok(/part 2 has neither readings nor noConfidence/.test(pp({ parts: [{ part: '2', option: 'b' }] }))
  && /part 2 noConfidence is not a non-empty text/.test(pp({ parts: [{ ...p2, noConfidence: '' }] }))
  && /part 1 noConfidence beside its readings/.test(pp({ parts: [{ ...p1, noConfidence: 'r' }] })), 'confidence: a part with neither, a blank reason, or both');
ok(/confidence part 1 noul letter "A" does not match/.test(pp({ parts: [{ ...p1, noul: reading(0.77, 'A') }] })), 'confidence: a part\'s malformed reading is named under its part');

const log9 = write('combined.jsonl', [
  q('q-1', { options: abcd, recommendation: { option: 'd', why: 'w', by: 'coordinator', confidence: combined } }),
  q('q-2', { options: [opt('a', 'x'), opt('d', 'a', { combines: ['a', 'e'] })] }),
  q('q-3', { options: [opt('1a', 'x', { part: '1' }), opt('1b', 'y', { part: '1' }), opt('2b', 'z', { part: '2' }), opt('2c', 'w', { part: '2' })],
    recommendation: { option: '1a, 2b', why: 'w', by: 'coordinator', confidence: { parts: [part('1', '1a', { jevChoice: '1a',
      options: [{ ...evaluated.options[0], option: '1a' }, { ...evaluated.options[1], option: '1b' }] }), { ...p2, option: '2b' }] } } }),
  q('q-4', { options: [opt('1a', 'x', { part: '1' }), opt('2a', 'y', { part: '2' })],
    recommendation: { option: '1a, 3a', why: 'w', by: 'coordinator', confidence: { parts: [{ part: '3', option: '3a', noConfidence: 'r' }] } } }),
  q('q-5', { options: abcd, recommendation: { option: 'a', why: 'w', by: 'coordinator',
    confidence: { ...evaluated, choice: null, anyFits: null, jevChoice: null, options: null } } }),
]);
r = run(['validate', '--log', log9]);
ok(r.code === 1 && /FINDINGS: 3/.test(r.out) && /line 2: option d combines e/.test(r.out) && /line 4: confidence part 3 is no part/.test(r.out)
  && /line 5: confidence options is null on a question with options/.test(r.out) && !/line [13]:/.test(r.out),
  'validate: a combined option and a question of several parts pass; each malformed one is named on its line');

// --- changed: when a recheck last changed the question in place ----------------
const log10 = write('changed.jsonl', [
  q('q-1'),
  q('q-2', { changed: null }),
  q('q-3', { changed: '2026-11-14T00:00:00Z' }),
  q('q-4', { changed: 'yesterday' }),
  q('q-5', { changed: 7 }),
]);
r = run(['validate', '--log', log10]);
ok(r.code === 1 && /FINDINGS: 2/.test(r.out) && /line 4: changed is neither null nor a time/.test(r.out)
  && /line 5: changed is neither null nor a time/.test(r.out) && !/line [123]:/.test(r.out),
  'validate: changed is absent, null or a time');

// --- addedRecommendations: a recommendation added beside the original -----------
const log11 = write('added.jsonl', [
  q('q-1'),
  q('q-2', { addedRecommendations: [] }),
  q('q-3', { recommendation: { option: 'a', why: 'w', by: 'presenter' }, addedRecommendations: [{ option: 'b', why: 'w', by: 'archivist' }] }),
  q('q-4', { addedRecommendations: { option: 'b', why: 'w', by: 'archivist' } }),
  q('q-5', { addedRecommendations: [{ option: '', why: 'w', by: 'archivist' }, { option: 'b', by: '' }, 7] }),
]);
r = run(['validate', '--log', log11]);
ok(r.code === 1 && /FINDINGS: 5/.test(r.out) && /line 4: addedRecommendations is not a list/.test(r.out)
  && /line 5: addedRecommendations 1 names no option/.test(r.out) && /line 5: addedRecommendations 2 has no why/.test(r.out)
  && /line 5: addedRecommendations 2 names no maker/.test(r.out) && /line 5: addedRecommendations 3 is not an object/.test(r.out)
  && !/line [123]:/.test(r.out),
  'validate: addedRecommendations is absent, or a list of {option, why, by}');

// --- answerable as written: the form of an open question ---------------------------
const incompleteCheck = { ts: '2026-11-14T00:00:00Z', result: 'incomplete', note: 'its first line is a heading' };
const log12 = write('form.jsonl', [
  q('q-1', {}),                                                                                     // complete
  q('q-2', { options: [], recommendation: null }),                                                  // recovered with nothing
  q('q-3', { recommendation: { option: 'a', why: 'w', by: null } }),                                // names no one
  q('q-4', { recommendation: { option: null, why: 'none: its poser gave none', by: 'presenter' } }), // none given, recorded
  q('q-5', { recommendation: null }),                                                               // none, not recorded
  q('q-6', { options: [], recommendation: { option: null, why: 'do it', by: 'presenter' } }),       // a proposal
  q('q-7', { options: [], recommendation: { option: null, why: 'do it', by: null } }),              // a proposal naming no one
  q('q-8', { options: [], recommendation: null, byDesign: 'a list kept elsewhere' }),               // by design
  q('q-9', { options: [], recommendation: null, status: 'answered' }),                              // closed: not tested
  q('q-10', { text: '  ' }),                                                                        // no question
  q('q-11', { checked: incompleteCheck }),                                                          // its last check found it incomplete
  q('q-12', { recommendation: { option: null, why: '', by: 'presenter' } }),                        // neither
]);
r = run(['validate', '--log', log12]);
ok(r.code === 0 && /OK: 12 question\(s\); 7 warning\(s\)/.test(r.out), 'validate: an open question that cannot be answered as written is a warning, not a finding');
ok(/WARNING line 2: q-2 cannot be answered as written: no options, and no proposal/.test(r.out)
  && /q-5 cannot be answered as written: no recommendation, and no record that none was given/.test(r.out)
  && /q-12 cannot be answered as written: no recommendation, and no record/.test(r.out), 'validate: no options and no proposal, or no recommendation and no record of none, are named');
ok(/q-3 cannot be answered as written: a recommendation that names no one/.test(r.out) && /q-7 cannot be answered as written: a proposal that names no one/.test(r.out),
  'validate: a recommendation or a proposal that names no one is named');
ok(/q-10 cannot be answered as written: no question/.test(r.out) && /q-11 cannot be answered as written: its last check found it incomplete: its first line is a heading/.test(r.out),
  'validate: a blank text, and a last check that found the question incomplete, are named');
ok(!/q-1 /.test(r.out) && !/q-4 /.test(r.out) && !/q-6 /.test(r.out) && !/q-8 /.test(r.out) && !/q-9 /.test(r.out),
  'validate: a complete question, the record that none was given, a named proposal, byDesign and a closed question pass');
r = run(['validate', '--log', write('form-bad.jsonl', [q('q-1', { byDesign: ' ' })])]);
ok(r.code === 1 && /line 1: byDesign gives no reason/.test(r.out), 'validate: byDesign with no reason is a finding');
r = run(['waiting', '--log', log12]);
ok(JSON.parse(r.out).map(w => w.id).sort().join() === 'q-1,q-4,q-6,q-8', 'waiting: leaves out the open questions that cannot be answered as written');
r = run(['queue', '--log', log12, '--json']);
ok(JSON.parse(r.out).queue.length === 11 && Object.keys(JSON.parse(r.out).incomplete).sort().join() === 'q-10,q-11,q-12,q-2,q-3,q-5,q-7',
  'queue: keeps every open question and names the incomplete ones');
r = run(['queue', '--log', log12]);
ok(/q-2 \[optional, incomplete: no options, and no proposal\]/.test(r.out), 'queue: marks an incomplete question in its line');
r = run(['check', '--log', log12, '--ledger', ledger, '--json', '--id', 'q-3']);
ok(r.code === 1 && JSON.parse(r.out)[0].lacks.length === 1, 'check: names what a question lacks, exit 1');
r = run(['check', '--log', log12, '--ledger', ledger, '--id', 'q-4']);
ok(r.code === 0 && !/cannot be answered/.test(r.out), 'check: a complete question lacks nothing, exit 0');
const { evaluableOf } = require(script);
const rows12 = fs.readFileSync(log12, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const row = id => rows12.find(x => x.id === id);
ok(evaluableOf(row('q-1')) && evaluableOf(row('q-6')) && !evaluableOf(row('q-4')) && !evaluableOf(row('q-5')),
  'evaluable: a recommended option and a proposal are; the record that none was given and no recommendation are not');

// --- category, and the recheck's batches over the open questions -----------------
r = run(['validate', '--log', write('category.jsonl', [q('q-1', { category: 'console' }), q('q-2', { category: ' ' }), q('q-3', { category: 7 })])]);
ok(r.code === 1 && /FINDINGS: 2/.test(r.out) && /line 2: category names none/.test(r.out) && /line 3: category names none/.test(r.out) && !/line 1:/.test(r.out),
  'validate: a category, where a line has it, is a name');
const { order: orderOf, groupsOf, recheckBatchesOf } = require(script);
const held = (kind, ref) => [{ kind, ref, requester: null }];
const batchRows = [
  q('q-1', { ts: at0(1), blocks: held('lane', 'x') }),
  q('q-2', { ts: at0(2), blocks: held('lane', 'y') }),
  q('q-3', { ts: at0(3), blocks: held('lane', 'x') }),
  q('q-4', { ts: at0(4) }),
  q('q-5', { ts: at0(5), blockedBy: ['q-2'] }),
  q('q-6', { ts: at0(6), blockedBy: ['q-4'] }),
];
function at0(n) { return `2026-11-13T00:0${n}:00Z`; }
const bq = orderOf(batchRows).queue;
const ids = list => list.map(x => x.id).join(' ');
ok(ids(groupsOf(bq).get(bq.find(x => x.id === 'q-1'))) === 'q-1 q-3' && ids(groupsOf(bq).get(bq.find(x => x.id === 'q-5'))) === 'q-2 q-5',
  'groupsOf: one item held, or a blockedBy, links two questions');
ok(recheckBatchesOf(bq).map(ids).join(' | ') === 'q-1 | q-3 | q-2 q-5 | q-4 q-6',
  'recheckBatchesOf: the head alone, the rest of its group, each other group, then those that hold nothing');
ok(recheckBatchesOf([]).length === 0, 'recheckBatchesOf: no open question, no batch');

// --- readiness: the four states and what the window wants ------------------------
const evaluateJs = path.resolve(process.argv.includes('--evaluate') ? process.argv[process.argv.indexOf('--evaluate') + 1]
  : path.join(__dirname, '..', '..', 'confidence', 'evaluate.js'));
// The console agenda's script, which gives readiness its window: --agenda, default the live one.
const agendaJs = path.resolve(process.argv.includes('--agenda') ? process.argv[process.argv.indexOf('--agenda') + 1]
  : path.join(require('os').homedir(), '.claude', 'admin-team', 'agenda.js'));
if (!fs.existsSync(evaluateJs)) console.log(`skip readiness: no evaluate.js at ${evaluateJs}`);
else if (!fs.existsSync(agendaJs)) console.log(`skip readiness: no agenda.js at ${agendaJs}`);
else {
  const work = path.join(dir, 'work'); fs.mkdirSync(work, { recursive: true });
  const ctx = path.join(dir, 'ctx.txt').replace(/\\/g, '/'); fs.writeFileSync(ctx, 'one\ntwo\nthree\n');
  const holds = { ts: '2026-11-14T00:00:00Z', result: 'holds', note: null };
  const rec = { option: 'a', why: 'w', by: 'direction-manager' };
  const none = { option: null, why: 'none: its poser gave none', by: 'presenter' };
  const at = n => `2026-11-13T00:${String(n).padStart(2, '0')}:00Z`;
  const input = (id, context = [ctx]) => ({ id, text: `question ${id}`, recommender: 'Direction-manager',
    options: [{ key: 'a', text: 'Yes' }, { key: 'b', text: 'No' }], recommended: 'a', changes: { text: 't', fact: null }, facts: [], context });
  const putInput = (id, body) => fs.writeFileSync(path.join(work, `${id}.json`), typeof body === 'string' ? body : JSON.stringify(body));
  putInput('q-3', input('q-3')); putInput('q-4', input('q-4')); putInput('q-8', input('q-8'));
  putInput('q-9', input('q-9', [`${ctx}:1-2`])); putInput('q-11', '{"id":"q-11"}');
  const dry = JSON.parse(execFileSync(process.execPath, [evaluateJs, '--in', path.join(work, 'q-4.json'), '--by', 'test', '--dry-run'], { encoding: 'utf8' }));
  const line = (id, over) => ({ ts: '2026-11-15T00:00:00Z', event: 'confidence-evaluated', id, model: 'jev-test', recommended: 'yes',
    readings: { choice: null, noul: { value: 0.8, letter: 'B' }, score: { value: 0.8, letter: 'B' }, anyFits: null },
    options: {}, jevChoice: null, decidingFact: null, sent: [], ...over });
  const ledgerR = write('readiness-ledger.jsonl', [
    line('q-4/confidence', { input: dry.fingerprint }),
    line('q-9/confidence', { input: '0'.repeat(64), sent: [{ item: `${ctx}:1-2`, sha256: '0'.repeat(64), as: 'whole' }] }),
    { ts: '2026-11-20T00:00:00Z', event: 'user-decision', id: 'q-10', words: 'w' },
    // the agenda last put its step 1: it is at step 2, and its window evaluates step 2 and preps step 3
    { ts: '2026-11-20T00:01:00Z', event: 'question-asked', id: 'x/put-1', step: 1 },
  ]);
  // the user's queue: one open hook, assessed, whose questions are step 3's
  fs.writeFileSync(path.join(dir, 'hooks.jsonl'), JSON.stringify({ id: 'hook-1', queue: '1', status: 'open', assessment: [{ by: 'presenter', state: 'answered' }] }) + '\n');
  const onHook = { kind: 'hook', ref: 'hook-1' };
  const logR = write('readiness.jsonl', [
    q('q-1', { ts: at(1), recommendation: rec }),
    q('q-2', { ts: at(2), recommendation: rec, checked: holds }),
    q('q-3', { ts: at(3), recommendation: rec, checked: holds }),
    q('q-4', { ts: at(4), recommendation: rec, checked: holds }),
    q('q-9', { ts: at(5), recommendation: rec, checked: holds }),
    q('q-5', { ts: at(6), about: onHook, recommendation: rec, checked: { ...holds, result: 'changed' } }),
    q('q-6', { ts: at(7), about: onHook, recommendation: none, checked: holds }),
    q('q-7', { ts: at(8), about: onHook, recommendation: rec, checked: holds,
      premises: [{ fact: 'ctx says absent', source: 'ctx', check: { type: 'file-contains', path: ctx, text: 'absent' }, as: true }] }),
    q('q-8', { ts: at(9), about: onHook, recommendation: rec, checked: holds }),
    q('q-10', { ts: at(10), about: onHook, recommendation: rec, checked: holds }),
    q('q-11', { ts: at(11), recommendation: rec, checked: holds }),
    q('q-12', { ts: at(12), recommendation: { ...rec, by: null }, by: 'presenter', checked: holds }),
  ]);
  r = run(['readiness', '--log', logR, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const got = JSON.parse(r.out);
  const of = id => got.find(x => x.id === id) || {};
  const is = (id, state, next) => of(id).state === state && of(id).next === next;
  ok(r.code === 1 && got.map(x => x.id).join(' ') === 'q-1 q-2 q-3 q-4 q-9 q-5 q-6 q-7 q-8 q-10 q-11 q-12', 'readiness: every open question, in blocking order, exit 1 when the window wants something');
  ok(is('q-1', 'unchecked', 'recheck') && of('q-1').why[0] === 'never checked', 'readiness: never checked is unchecked, to recheck');
  ok(is('q-2', 'valid', 'prep'), 'readiness: valid with no input, to prep');
  ok(is('q-3', 'context-prepped', 'evaluate') && /not evaluated/.test(of('q-3').why[0]), 'readiness: an input wanted evaluated (the next step), not evaluated, to evaluate');
  ok(is('q-4', 'evaluated', null) && of('q-4').evaluation[0] === 'q-4/confidence', 'readiness: a fresh evaluation is evaluated');
  ok(is('q-9', 'context-prepped', 'fix') && of('q-9').changed[0] === `${ctx}:1-2` && of('q-9').to === 'coordinator', 'readiness: a stale evaluation with a line reference changed, to fix, by its poser');
  ok(is('q-5', 'valid', 'prep'), 'readiness: a last check that changed it in place, nothing moved since, valid');
  ok(is('q-6', 'valid', null) && /no recommendation/.test(of('q-6').why[0]), 'readiness: the record that no recommendation was given, valid is its last state');
  ok(is('q-7', 'unchecked', 'recheck') && /premise reads otherwise/.test(of('q-7').why[0]), 'readiness: a premise reading otherwise drops it to unchecked');
  ok(is('q-8', 'context-prepped', null) && of('q-8').wants === 'context-prepped', 'readiness: the step after the next wants no evaluation');
  ok(['q-1', 'q-2', 'q-3', 'q-4', 'q-9'].every(id => of(id).step === 2 && of(id).wants === 'evaluated')
    && ['q-5', 'q-6', 'q-7', 'q-8', 'q-10'].every(id => of(id).step === 3 && of(id).wants === 'context-prepped')
    && of('q-11').step === null && of('q-1').head && !of('q-4').head,
  'readiness: the window is the agenda\'s next step with questions, evaluated, and the one after it, prepped; each names its step');
  ok(is('q-10', 'unchecked', 'recheck') && /may answer it/.test(of('q-10').why[0]), 'readiness: an event since the check that may answer it drops it to unchecked');
  ok(is('q-11', 'valid', null) && /malformed/.test(of('q-11').why[0]) && of('q-11').wants === null, 'readiness: a malformed input is no input; outside the window nothing is wanted');
  ok(of('q-12').poser === 'presenter' && of('q-12').recommender === null && of('q-2').recommender === 'direction-manager'
  && of('q-2').to === 'coordinator' && of('q-1').to === 'archivist' && of('q-3').to === 'coordinator', 'readiness: the prep goes to the poser, the question\'s by; the recommender is the recommendation\'s by');
ok(of('q-1').meanwhile === 'q-4', 'readiness: the agenda\'s next question not ready, the first ready question of its step tied with it is named meanwhile');
  r = run(['readiness', '--log', logR, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs]);
  ok(/^4\. q-4 \[step 2\] evaluated$/m.test(r.out) && /^12\. q-12 valid/m.test(r.out) && /window: 3 to recheck, 2 to prep, 1 to evaluate, 1 to fix/.test(r.out)
  && /next question q-1 not ready: meanwhile q-4/.test(r.out), 'readiness: the text form');
  const calm = write('readiness-calm.jsonl', [q('q-4', { recommendation: rec, checked: holds }), q('q-6', { recommendation: none, checked: holds })]);
  r = run(['readiness', '--log', calm, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs]);
  ok(r.code === 0 && /window: as it wants/.test(r.out), 'readiness: exit 0 when the window is as it wants');

  // A head that holds up a step keeps its turn: nothing is put meanwhile.
  const holding = write('readiness-holding.jsonl', [q('q-1', { urgency: 'blocking', blocks: [{ kind: 'lane', ref: 'direction', requester: null }], recommendation: rec }),
    q('q-4', { recommendation: rec, checked: holds })]);
  r = run(['readiness', '--log', holding, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  ok(JSON.parse(r.out)[0].meanwhile === null, 'readiness: a head that holds up a step keeps its turn; nothing tied with it');

  // A question changed in place: read by its premises as the change left them; its input counts
  // only when it records the question's `changed`.
  const premise = (text, as) => ({ fact: `ctx says ${text}`, source: 'ctx', check: { type: 'file-contains', path: ctx, text }, as });
  const changedAt = '2026-11-14T00:00:00Z';
  const changedCheck = { ts: changedAt, result: 'changed', note: 'n' };
  putInput('q-20', { ...input('q-20'), changed: changedAt }); putInput('q-21', { ...input('q-21'), changed: changedAt });
  putInput('q-23', input('q-23')); putInput('q-24', { ...input('q-24'), changed: changedAt });
  const logC = write('changed-in-place.jsonl', [
    q('q-20', { ts: at(1), recommendation: rec, premises: [premise('one', true)], checked: changedCheck, changed: changedAt }),
    q('q-21', { ts: at(2), recommendation: rec, premises: [premise('one', true)], checked: changedCheck, changed: '2999-01-01T00:00:00Z' }),
    q('q-22', { ts: at(3), recommendation: rec, premises: [premise('absent', true)], checked: changedCheck, changed: changedAt }),
    q('q-23', { ts: at(4), recommendation: rec, premises: [premise('one', true)], checked: changedCheck, changed: changedAt }),
    q('q-24', { ts: at(5), recommendation: rec, checked: holds, changed: null }),
  ]);
  r = run(['check', '--log', logC, '--ledger', ledgerR, '--json']);
  const checkC = JSON.parse(r.out);
  ok(!checkC.find(x => x.id === 'q-20').changed && checkC.find(x => x.id === 'q-22').changed,
    'check: a question changed in place is read by its own premises');
  r = run(['readiness', '--log', logC, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const gotC = JSON.parse(r.out); const ofC = id => gotC.find(x => x.id === id);
  ok(ofC('q-20').state === 'context-prepped' && ofC('q-20').next === 'evaluate', 'readiness: changed in place, its input recording that change, context-prepped');
  ok(ofC('q-21').state === 'valid' && ofC('q-21').next === 'prep' && /written from changed 2026-11-14T00:00:00Z, the question's is 2999/.test(ofC('q-21').why[0]),
    'readiness: changed in place again after its input was written, valid, to prep again');
  ok(ofC('q-23').state === 'valid' && ofC('q-23').next === 'prep' && /written from changed null/.test(ofC('q-23').why[0]),
    'readiness: an input recording no change, on a question changed in place, to prep again');
  ok(ofC('q-24').state === 'valid' && ofC('q-24').next === 'prep' && /the question's is null/.test(ofC('q-24').why[0]),
    'readiness: an input recording a change the question never had, to prep again');
  ok(ofC('q-22').state === 'unchecked' && ofC('q-22').next === 'recheck', 'readiness: changed in place, then a premise moved, to recheck');

  // Rule text named by a file and line: flagged, to fix, whatever the evaluation.
  const claude = path.join(dir, 'claude');
  fs.mkdirSync(path.join(claude, 'agents'), { recursive: true });
  const ruleFile = path.join(claude, 'agents', 'rule.md').replace(/\\/g, '/');
  const plainFile = path.join(claude, 'agents', 'plain.md').replace(/\\/g, '/');
  fs.writeFileSync(ruleFile, '# Rule\none\ntwo\nthree\n'); fs.writeFileSync(plainFile, '# Plain\none\ntwo\nthree\n');
  const rules = path.join(dir, 'rule-files.json');
  fs.writeFileSync(rules, JSON.stringify({ roots: { G: { main: 'CLAUDE.md', files: { 'agents/rule.md': {} }, listed: {} } } }));
  putInput('q-30', input('q-30', [`${ruleFile}:2-3`])); putInput('q-31', input('q-31', [`${plainFile}:2-3`])); putInput('q-32', input('q-32', [`${ruleFile}#Rule`]));
  const logRule = write('rule-lines.jsonl', ['q-30', 'q-31', 'q-32'].map((id, k) => q(id, { ts: at(k + 1), recommendation: rec, checked: holds })));
  r = run(['readiness', '--log', logRule, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--rules', rules, '--claude', claude, '--json']);
  const gotRule = JSON.parse(r.out); const ofRule = id => gotRule.find(x => x.id === id);
  ok(ofRule('q-30').next === 'fix' && ofRule('q-30').ruleLines[0] === `${ruleFile}:2-3` && /names rule text by line/.test(ofRule('q-30').why.join(' ')),
    'readiness: an input naming a rule file by line, to fix');
  ok(ofRule('q-31').next === 'evaluate' && !ofRule('q-31').ruleLines.length && ofRule('q-32').next === 'evaluate', 'readiness: a line in another file, or a rule file by its heading, is not flagged');

  // A question that cannot be answered as written: completed first, by the Archivist, then by its poser.
  const logF = write('readiness-complete.jsonl', [
    q('q-40', { ts: at(1), recommendation: null, checked: holds }),
    q('q-41', { ts: at(2), recommendation: null, by: 'presenter', checked: { ...holds, result: 'incomplete', note: 'its poser gave nothing' } }),
    q('q-42', { ts: at(3), recommendation: none, checked: holds }),
    q('q-43', { ts: at(4), recommendation: null }),
  ]);
  r = run(['readiness', '--log', logF, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const gotF = JSON.parse(r.out); const ofF = id => gotF.find(x => x.id === id);
  ok(ofF('q-40').next === 'complete' && ofF('q-40').to === 'archivist' && /no recommendation, and no record/.test(ofF('q-40').lacks[0]),
    'readiness: one that cannot be answered as written, to complete, by the Archivist first');
  ok(ofF('q-41').next === 'complete' && ofF('q-41').to === 'presenter', 'readiness: once its last check reads incomplete, to complete, by its poser');
  ok(ofF('q-43').next === 'recheck', 'readiness: never checked, to recheck first, which completes it');
  ok(ofF('q-42').next === null && !ofF('q-42').lacks.length && ofF('q-40').meanwhile === 'q-42', 'readiness: the record that none was given is complete, and may be put meanwhile');
  r = run(['readiness', '--log', logF, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs]);
  ok(/^1\. q-40 \[step 2\] valid, next: complete \(to archivist\)/m.test(r.out) && /cannot be answered as written: no recommendation/.test(r.out), 'readiness: the text form of complete');
  // An incomplete question is never put meanwhile, and the meanwhile question is of the next question's step.
  const logM = write('readiness-meanwhile.jsonl', [q('q-80', { ts: at(10) }), q('q-81', { ts: at(11) }),
    q('q-91', { ts: at(30), recommendation: none, checked: { ...holds, result: 'incomplete', note: 'its first line is a heading' } }),
    q('q-92', { ts: at(31), recommendation: none, checked: holds })]);
  r = run(['readiness', '--log', logM, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const gotM = JSON.parse(r.out);
  ok(gotM[0].meanwhile === 'q-92' && gotM.find(x => x.id === 'q-91').next === 'complete', 'readiness: an incomplete question of the step is never the meanwhile question');
  const fillers = Array.from({ length: 5 }, (_, k) => q(`q-${81 + k}`, { ts: at(11 + k) }));
  const logM2 = write('readiness-meanwhile-2.jsonl', [q('q-80', { ts: at(10) }), ...fillers, q('q-92', { ts: at(31), recommendation: none, checked: holds })]);
  r = run(['readiness', '--log', logM2, '--ledger', ledgerR, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const gotM2 = JSON.parse(r.out);
  ok(gotM2[0].meanwhile === null && gotM2.find(x => x.id === 'q-92').step === null, 'readiness: a ready question outside the next question\'s step is not put meanwhile');

  // The blocking questions are evaluated wherever they stand, and come before the agenda's steps; a featured
  // category's first question is step 1.
  const ledgerF = write('readiness-featured-ledger.jsonl', [
    { ts: '2026-11-20T00:00:00Z', event: 'user-direction', id: 'x/feature', agenda: { featured: 'cat' } },
    { ts: '2026-11-20T00:01:00Z', event: 'agenda-item', id: 'x/presenter', step: 6, kind: 'job-ask', member: 'presenter' },
  ]);
  const logB = write('readiness-blocking.jsonl', [
    ...Array.from({ length: 7 }, (_, k) => q(`q-${100 + k}`, { ts: at(k + 1), recommendation: rec, checked: holds })),
    q('q-110', { ts: at(20), recommendation: rec, checked: holds, category: 'cat' }),
    q('q-111', { ts: at(21), recommendation: rec, checked: holds, category: 'cat' }),
    q('q-120', { ts: at(30), urgency: 'blocking', pin: 'last', recommendation: rec, checked: holds }),
  ]);
  r = run(['readiness', '--log', logB, '--ledger', ledgerF, '--work', work, '--evaluate', evaluateJs, '--agenda', agendaJs, '--json']);
  const gotB = JSON.parse(r.out); const ofB = id => gotB.find(x => x.id === id);
  ok(ofB('q-120').step === 'blocking' && ofB('q-120').wants === 'evaluated' && ofB('q-120').head && ofB('q-120').place === 10,
    'readiness: a blocking question is evaluated wherever it stands in the blocking order, and is the next question');
  ok(ofB('q-110').step === 1 && ofB('q-110').wants === 'evaluated' && ofB('q-111').step === null && ofB('q-111').wants === null,
    'readiness: after step 6, step 1 is the featured category\'s first open question, evaluated');
  ok(['q-100', 'q-101', 'q-102', 'q-103', 'q-104'].every(id => ofB(id).step === 2 && ofB(id).wants === 'context-prepped')
    && ofB('q-105').wants === null, 'readiness: step 2 after it, its five prepped, the sixth outside the window');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
