#!/usr/bin/env node
// Tests for evaluate.js against the general tool's local stand-in for TypeSafe, on a fixture it builds
// itself (a team folder, a home folder, a git checkout and a stand-in rule-fetch.js). It never calls
// TypeSafe, and uses a made-up key, never the session's.
//   node evaluate.test.js --dir <an empty scratch folder> [--questions-js <path>]
// --questions-js names the question log's reader whose `validate` checks the record (default
// ../../archivist/questions.js, where it is placed). It writes only under --dir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');
const fake = require(path.join(__dirname, '..', '..', '..', 'tools', 'jev', 'confidence', 'test', 'fake-typesafe.js'));
const E = require('../evaluate.js');

const argOf = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
if (!argOf('--dir')) { console.error('usage: evaluate.test.js --dir <scratch folder> [--questions-js <path>]'); process.exit(2); }
const DIR = path.resolve(argOf('--dir'));
const QUESTIONS_JS = path.resolve(argOf('--questions-js') || path.join(__dirname, '..', '..', 'archivist', 'questions.js'));
const SCRIPT = path.join(__dirname, '..', 'evaluate.js');
const KEY = 'fake-key-for-the-tests-0123456789';
const ENV = { TYPESAFE_API_KEY: KEY };

// ---- the fixture ----------------------------------------------------------------------------------
const TEAM = path.join(DIR, 'team');
const HOME = path.join(DIR, 'home');
const REPO = path.join(DIR, 'repo');
const RULE_FETCH = path.join(DIR, 'rule-fetch.js');
let server;
let n = 0;
const spend = () => path.join(DIR, `spend-${++n}.jsonl`);
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };

function fixture() {
  fs.mkdirSync(DIR, { recursive: true });
  write(path.join(TEAM, 'ledger.jsonl'), [
    { ts: 't', event: 'question-asked', id: 'console/x/1', question: 'LEDGER-ONE' },
    { ts: 't', event: 'user-decision', id: 'console/x/1/answer', question: 'console/x/1', words: 'LEDGER-TWO' },
    { ts: 't', event: 'user-decision', id: 'console/xy', words: 'LEDGER-OTHER' },
  ].map(JSON.stringify).join('\n') + '\n');
  write(path.join(TEAM, 'questions.jsonl'), `${JSON.stringify({ id: 'q-5', text: 'QUESTION-FIVE' })}\n${JSON.stringify({ id: 'q-50', text: 'QUESTION-FIFTY' })}\n`);
  write(path.join(TEAM, 'hooks.jsonl'), `${JSON.stringify({ id: 'hook-3', text: 'HOOK-THREE' })}\n`);
  write(path.join(HOME, 'docs', 'guide.md'), '# Guide\nintro\n## B\nline b1\nline b2\n### B.1\nb sub\n## C\nline c\n');
  write(path.join(HOME, 'docs', 'data.txt'), Array.from({ length: 200 }, (_, i) => `data ${i + 1}`).join('\n'));
  write(path.join(HOME, 'docs', 'whole.txt'), 'UNIQUE-CONTEXT-TEXT whole file');
  write(path.join(HOME, '.env'), 'SECRET=1');
  write(RULE_FETCH, `const r = process.argv[2];
const rules = { 'R-10134': '### Questions\\nRULE-QUESTIONS text', 'R-555': '### Cited\\nRULE-CITED text' };
if (!rules[r]) { console.error(r + ': no such rule'); process.exit(1); }
console.log(rules[r]);\n`);
  write(path.join(REPO, 'README.md'), 'README-COMMITTED\n');
  const git = args => execFileSync('git', ['-C', REPO, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { timeout: 30000, stdio: 'pipe' });
  git(['init', '-q', '-b', 'main']);
  git(['add', 'README.md']);
  git(['commit', '-q', '-m', 'one']);
  write(path.join(REPO, 'README.md'), 'README-UNCOMMITTED\n');
}

function q(over = {}) {
  return {
    id: 'console/q/1',
    text: 'Where does the spend log live?',
    blocks: 'BLOCKS-TEXT the build',
    why: 'SECRET-WHY the reasons',
    options: [
      { key: 'a', name: 'in_the_tools_folder', text: 'Beside the tool' },
      { key: 'b', name: 'in_a_new_folder', text: 'In a new folder' },
    ],
    recommended: 'a',
    recommendedText: null,
    recommender: 'Direction-manager',
    changes: { text: 'the mirror copying the tools folder whole', fact: null },
    facts: [],
    context: [],
    ...over,
  };
}
// A question whose option d combines a and c (R7-p).
const COMBINED = [
  { key: 'a', name: 'keep_number', text: 'Keep the judged number' },
  { key: 'b', name: 'other_answer', text: 'Show no number at all' },
  { key: 'c', name: 'drop_badge', text: 'Drop the badge' },
  { key: 'd', text: 'a and c', combines: ['a', 'c'] },
];
// A question of two parts.
function partsQuestion(over = {}) {
  return {
    id: 'console/parts/1', text: 'QUESTION-AS-PUT: two things about the spend log, R-10134.', recommender: 'Direction-manager',
    parts: [
      { part: '1', text: 'Where does it live?', options: [{ key: '1a', name: 'beside_the_tool', text: 'Beside the tool' }, { key: '1b', name: 'new_folder', text: 'In a new folder' }],
        recommended: '1a', changes: { text: 'a mirror that copies it', fact: null }, facts: [], context: ['~/docs/whole.txt'] },
      { part: '2', text: 'Is it mirrored?', options: [{ key: '2a', name: 'never_mirrored', text: 'Never' }, { key: '2b', name: 'mirrored', text: 'Yes' }],
        recommended: '2a', changes: { text: 'the README list', fact: null }, facts: [], context: [] },
    ],
    ...over,
  };
}
const opts = (over = {}) => ({ by: 'coordinator', env: ENV, endpoint: server.url, spendLog: spend(), teamDir: TEAM, home: HOME, ruleFetch: RULE_FETCH, ...over });
const ledgerLines = () => fs.readFileSync(path.join(TEAM, 'ledger.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const evaluatedLines = () => ledgerLines().filter(l => l.event === 'confidence-evaluated');
const evaluatedLinesOf = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse).filter(l => l.event === 'confidence-evaluated');

function cli(args, env = ENV) {
  const base = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot || '', TEMP: process.env.TEMP || '', TMP: process.env.TMP || '' };
  return new Promise(resolve => {
    execFile(process.execPath, [SCRIPT, ...args], { env: { ...base, ...env }, timeout: 60000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
  });
}

test.before(async () => { fixture(); server = await fake.start(); });
test.after(async () => { await server.close(); });
test.beforeEach(() => server.reset());

test('each context form is gathered; what cannot be read goes to left', async () => {
  const context = ['R-10134', '~/docs/guide.md:4', '~/docs/data.txt:100', `${HOME.replace(/\\/g, '/')}/docs/data.txt:10-12`, '~/docs/whole.txt',
    'ledger:console/x/1', 'q-5', 'hook-3', `git:${REPO.replace(/\\/g, '/')}@main:README.md`,
    '~/.env', '~/docs/missing.md', 'q-999', 'R-424242', `git:${REPO.replace(/\\/g, '/')}@main:.env`];
  const out = await E.evaluateQuestions(q({ context }), opts({ dryRun: true }));
  const st = out.request.state;
  assert.deepStrictEqual(Object.keys(st.rules), ['R-10134 (Questions)']);
  assert.match(st.rules['R-10134 (Questions)'], /RULE-QUESTIONS/);
  assert.strictEqual(st.documents['~/docs/guide.md:4'], '## B\nline b1\nline b2\n### B.1\nb sub');
  const around = st.documents['~/docs/data.txt:100'].split('\n');
  assert.deepStrictEqual([around[0], around[around.length - 1], around.length], ['data 60', 'data 140', 81]);
  assert.strictEqual(st.documents[context[3]], 'data 10\ndata 11\ndata 12');
  assert.strictEqual(st.documents['~/docs/whole.txt'], 'UNIQUE-CONTEXT-TEXT whole file');
  const ledger = st.records['ledger:console/x/1'];
  assert.ok(ledger.includes('LEDGER-ONE') && ledger.includes('LEDGER-TWO') && !ledger.includes('LEDGER-OTHER'));
  assert.match(st.records['q-5'], /QUESTION-FIVE/);
  assert.ok(!st.records['q-5'].includes('FIFTY'));
  assert.match(st.records['hook-3'], /HOOK-THREE/);
  assert.match(st.documents[context[8]], /README-COMMITTED/);
  assert.deepStrictEqual(out.left, [
    { item: '~/.env', why: 'named like a credential' },
    { item: '~/docs/missing.md', why: 'not found' },
    { item: 'q-999', why: 'not found' },
    { item: 'R-424242', why: 'not found' },
    { item: context[13], why: 'named like a credential' },
  ]);
  assert.strictEqual(out.sent[0].item, 'R-10134');
  assert.ok(!JSON.stringify(out.request).includes('SECRET=1'));
  assert.strictEqual(server.requests.length, 0, 'a dry run sends nothing');
});

test('rules the question, its options or its facts cite are added after the named context, once', async () => {
  const out = await E.evaluateQuestions(q({
    text: 'Does R-555 hold here, as R-10134 says?', context: ['R-10134'],
    facts: [{ name: 'f1', fact: 'R-555 names it.', source: 'x' }],
  }), opts({ dryRun: true }));
  assert.deepStrictEqual(Object.keys(out.request.state.rules), ['R-10134 (Questions)', 'R-555 (Cited)']);
});

test('no key, recommender, reasons, blocks, option keys or recommended marker in the request', async () => {
  await E.evaluateQuestions(q({ facts: [{ name: 'f1', fact: 'one', source: 's' }, { name: 'f2', fact: 'two', source: 's' }] }), opts());
  const { raw, body } = server.requests[0];
  for (const s of ['Direction-manager', 'SECRET-WHY', 'BLOCKS-TEXT', 'recommend', KEY, 'the mirror copying']) assert.ok(!raw.includes(s), s);
  assert.deepStrictEqual(Object.keys(body.state.options), ['in_the_tools_folder', 'in_a_new_folder']);
  assert.strictEqual(body.state.about, E.ABOUT);
  assert.ok(!/"a"|"b"/.test(JSON.stringify(body.state.options)));
});

test('the five-question limit: six is exit 2 and nothing sent', async () => {
  const six = Array.from({ length: 6 }, (_, i) => q({ id: `console/q/${i}` }));
  await assert.rejects(E.evaluateQuestions(six, opts()), /at most 5/);
  const f = write(path.join(DIR, 'six.json'), JSON.stringify(six));
  const r = await cli(['--in', f, '--by', 'coordinator', '--endpoint', server.url, '--spend-log', spend(), '--ledger', path.join(DIR, 'cli-ledger.jsonl')]);
  assert.strictEqual(r.code, 2);
  assert.strictEqual(server.requests.length, 0);
  const five = await E.evaluateQuestions(six.slice(0, 5), opts({ ledger: path.join(DIR, 'five-ledger.jsonl') }));
  assert.strictEqual(five.length, 5);
  assert.strictEqual(server.requests.length, 5, 'one request per question');
});

test('the deciding fact: none, one, several; the one line and the two', async () => {
  const ledger = path.join(DIR, 'dec-ledger.jsonl');
  const none = await E.evaluateQuestions(q(), opts({ ledger }));
  assert.ok(!server.requests[0].body.questions.deciding_fact);
  assert.deepStrictEqual(none.record.changes, [{ text: 'the mirror copying the tools folder whole', by: ['Direction-manager'] }]);
  assert.strictEqual(none.line.split('\n').length, 2);

  const one = await E.evaluateQuestions(q({ facts: [{ name: 'f1', fact: 'The README lists it.', source: 's' }] }), opts({ ledger }));
  assert.ok(!server.requests[1].body.questions.deciding_fact);
  assert.deepStrictEqual(one.line.split('\n').slice(1), [
    'Would change it (Direction-manager): the mirror copying the tools folder whole',
    'Would change it (Jev): The README lists it.',
  ]);

  const facts = [{ name: 'f1', fact: 'Fact one.', source: 's' }, { name: 'f2', fact: 'Fact two.', source: 's' }, { name: 'f3', fact: 'Fact three.', source: 's' }];
  server.cfg = { pick: { deciding_fact: 'f2' } };
  const several = await E.evaluateQuestions(q({ facts }), opts({ ledger }));
  const dq = server.requests[2].body.questions.deciding_fact;
  assert.strictEqual(dq.type, 'choice');
  assert.deepStrictEqual(Object.keys(dq.criteria), ['f1', 'f2', 'f3']);
  assert.match(dq.instructions, /were it otherwise/);
  assert.deepStrictEqual(several.record.changes[1], { text: 'Fact two.', by: ['Jev'] });

  const agree = await E.evaluateQuestions(q({ facts, changes: { text: 'if fact two fell', fact: 'f2' } }), opts({ ledger }));
  assert.deepStrictEqual(agree.line.split('\n').slice(1), ['Would change it (Direction-manager, Jev): if fact two fell']);
  const lines = fs.readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepStrictEqual(lines.map(l => [l.decidingFact, l.changesAgree]), [[null, null], ['f1', false], ['f2', false], ['f2', true]]);
});

test('the line said: all readings, letters at their edges, cut not rounded', async () => {
  server.cfg = { pick: { right_option: 'in_the_tools_folder', right_option_reversed: 'in_a_new_folder' },
    noul: { right_in_the_tools_folder: 0.6999, any_option_fits: 0.9 }, score: 3.6 };
  const r = await E.evaluateQuestions(q(), opts({ ledger: path.join(DIR, 'edge-ledger.jsonl') }));
  assert.strictEqual(r.line.split('\n')[0], 'Confidence (jev-1.14.0): Choice F 0.50 (0.80 and 0.20 reversed), Noul D 0.69, Score A 0.90; any option fits: A 0.90.');
  server.reset();
  server.cfg = { pick: { right_option: 'in_the_tools_folder', right_option_reversed: 'in_the_tools_folder' },
    noul: { right_in_the_tools_folder: 0.8, any_option_fits: 0.5999 }, score: 2.8 };
  const s = await E.evaluateQuestions(q(), opts({ ledger: path.join(DIR, 'edge-ledger.jsonl') }));
  assert.strictEqual(s.line.split('\n')[0], 'Confidence (jev-1.14.0): Choice B 0.80 (0.80 and 0.80 reversed), Noul B 0.80, Score C 0.70; any option fits: F 0.59.');
});

test('the line: Jev\'s pick beside the recommendation when it differs; Triple A on it; Gold Star when it is the recommended option; neither below A', async () => {
  const ledger = path.join(DIR, 'aaa-ledger.jsonl');
  const favour = name => e => {
    const ok = server.ok(e);
    for (const id of ['right_option', 'right_option_reversed']) ok.body.answers[id].probabilities = { in_the_tools_folder: name === 'in_the_tools_folder' ? 0.95 : 0.05, in_a_new_folder: name === 'in_a_new_folder' ? 0.95 : 0.05 };
    return ok;
  };
  server.reset();
  server.cfg = { noul: { right_in_a_new_folder: 0.93, right_in_the_tools_folder: 0.7 }, score: 3.64 };
  server.reply = favour('in_a_new_folder');
  const other = await E.evaluateQuestions(q({ id: 'q-aaa1' }), opts({ ledger }));
  assert.strictEqual(other.record.jevChoice, 'b');
  assert.deepStrictEqual(other.line.split('\n').slice(1, 3), ['Jev\'s pick, b: Choice A 0.95, Noul A 0.93, Score A 0.91.', 'Triple A: Choice, Noul and Score all A on Jev\'s pick, b.']);
  const shown = E.showQuestions(q({ id: 'q-aaa1' }), opts({ ledger }));
  assert.deepStrictEqual([shown.line, shown.record], [other.line, other.record]);
  server.reset();
  server.cfg = { noul: { right_in_the_tools_folder: 0.93 }, score: 3.64 };
  server.reply = favour('in_the_tools_folder');
  const gold = await E.evaluateQuestions(q({ id: 'q-aaa2' }), opts({ ledger }));
  assert.strictEqual(gold.line.split('\n')[1], 'Gold Star: Triple A (Choice, Noul and Score all A) on the recommended option.');
  server.reset();
  server.cfg = { noul: { right_in_the_tools_folder: 0.89 }, score: 3.64 };
  server.reply = favour('in_the_tools_folder');
  const plain = await E.evaluateQuestions(q({ id: 'q-aaa3' }), opts({ ledger }));
  assert.strictEqual(plain.line.split('\n').length, 2, 'no mark and no pick line');
  server.reset();
});

test('every option\'s readings by key in the question\'s order, and jevChoice, a tie included', async () => {
  server.cfg = { pick: { right_option: 'in_a_new_folder', right_option_reversed: 'in_a_new_folder' }, noul: { right_in_a_new_folder: 0.81 } };
  const r = await E.evaluateQuestions(q(), opts({ ledger: path.join(DIR, 'opt-ledger.jsonl') }));
  assert.strictEqual(r.record.jevChoice, 'b');
  assert.deepStrictEqual(r.record.options, [
    { option: 'a', choice: { value: 0.2, letter: 'F' }, noul: { value: 0.77, letter: 'C' }, score: { value: 0.91, letter: 'A' } },
    { option: 'b', choice: { value: 0.8, letter: 'B' }, noul: { value: 0.81, letter: 'B' }, score: { value: 0.91, letter: 'A' } },
  ]);
  assert.deepStrictEqual(r.record.choice, { value: 0.2, letter: 'F', forward: 0.2, reversed: 0.2 });
  server.reset();
  server.reply = e => {
    const ok = server.ok(e);
    for (const id of ['right_option', 'right_option_reversed']) ok.body.answers[id].probabilities = { first_option: 0.4, second_option: 0.4, third_option: 0.2 };
    return ok;
  };
  const three = [{ key: 'x', name: 'first_option', text: 'one' }, { key: 'y', name: 'second_option', text: 'two' }, { key: 'z', name: 'third_option', text: 'three' }];
  const tie = await E.evaluateQuestions(q({ options: three, recommended: 'y' }), opts({ ledger: path.join(DIR, 'opt-ledger.jsonl') }));
  assert.strictEqual(tie.record.jevChoice, 'x', 'on an exact tie, the first in order');
  assert.deepStrictEqual(tie.record.options.map(o => o.option), ['x', 'y', 'z']);
});

test('a question with no options: its recommendation a proposal of its own, Noul and Score only', async () => {
  const r = await E.evaluateQuestions(q({ options: [], recommended: null, recommendedText: 'Both: beside the tool and a copy in the new folder' }),
    opts({ ledger: path.join(DIR, 'prop-ledger.jsonl') }));
  const { body } = server.requests[0];
  assert.deepStrictEqual(Object.keys(body.questions).sort(), ['right_both_beside_the_tool_and', 'support_both_beside_the_tool_and']);
  assert.deepStrictEqual(body.state.options, { both_beside_the_tool_and: 'Both: beside the tool and a copy in the new folder' });
  assert.strictEqual(r.line.split('\n')[0], 'Confidence (jev-1.14.0): Noul C 0.77, Score A 0.91.');
  assert.strictEqual(r.record.choice, null);
  assert.strictEqual(r.record.anyFits, null);
  assert.strictEqual(r.record.jevChoice, null);
  assert.strictEqual(r.record.options, null);
});

test('recommended and recommendedText each on its own kind of question only', async () => {
  const cases = [
    [q({ recommendedText: 'Both of them' }), /recommendedText is for a question with no options only/],
    [q({ recommended: null, recommendedText: 'Both of them' }), /recommended is required on a question with options/],
    [q({ recommended: null }), /recommended is required on a question with options/],
    [q({ options: [], recommended: 'a' }), /recommended names an option on a question with none/],
    [q({ options: [], recommended: null }), /recommendedText is required on a question with no options/],
  ];
  for (const [input, re] of cases) await assert.rejects(E.evaluateQuestions(input, opts()), re);
  assert.strictEqual(server.requests.length, 0);
});

test('no number: the reason said, noConfidence, and no ledger line', async () => {
  const before = evaluatedLines().length;
  const r = await E.evaluateQuestions(q(), opts({ env: {} }));
  assert.deepStrictEqual(r, { status: 'none', id: 'console/q/1', line: 'Confidence: none, TYPESAFE_API_KEY is not set in this session.', record: { noConfidence: 'TYPESAFE_API_KEY is not set in this session' } });
  assert.strictEqual(evaluatedLines().length, before);
  server.reply = () => ({ status: 401, body: {} });
  const refused = await E.evaluateQuestions(q(), opts());
  assert.strictEqual(refused.line, 'Confidence: none, TypeSafe refused the key.');
  assert.strictEqual(evaluatedLines().length, before);
});

test('the ledger line: its id numbered on one id, names and hashes, never the text sent', async () => {
  const before = evaluatedLines().length;
  const one = await E.evaluateQuestions(q({ id: 'console/led/7', context: ['~/docs/whole.txt', 'R-10134'] }), opts());
  const two = await E.evaluateQuestions(q({ id: 'console/led/7' }), opts());
  const three = await E.evaluateQuestions(q({ id: 'console/led/7' }), opts());
  assert.deepStrictEqual([one.ledgerId, two.ledgerId, three.ledgerId], ['console/led/7/confidence', 'console/led/7/confidence/2', 'console/led/7/confidence/3']);
  const lines = evaluatedLines();
  assert.strictEqual(lines.length, before + 3);
  const l = lines[before];
  assert.deepStrictEqual(Object.keys(l), ['ts', 'event', 'id', 'by', 'model', 'longContext', 'inputTokens', 'bytes', 'costUsd', 'monthUsd',
    'recommended', 'readings', 'options', 'jevChoice', 'decidingFact', 'changesAgree', 'input', 'sent', 'left']);
  assert.match(l.input, /^[0-9a-f]{64}$/);
  assert.strictEqual(l.by, 'evaluate.js, run by coordinator');
  assert.strictEqual(l.recommended, 'in_the_tools_folder');
  assert.deepStrictEqual(l.sent.map(s => [s.item, s.as]), [['~/docs/whole.txt', 'whole'], ['R-10134', 'whole']]);
  assert.match(l.sent[0].sha256, /^[0-9a-f]{64}$/);
  const raw = fs.readFileSync(path.join(TEAM, 'ledger.jsonl'), 'utf8');
  assert.ok(!raw.includes('UNIQUE-CONTEXT-TEXT') && !raw.includes('RULE-QUESTIONS') && !raw.includes(KEY));
  assert.strictEqual(one.record.evaluation, 'console/led/7/confidence');
  assert.strictEqual(one.record.by, 'jev-1.14.0');
});

test('the record passes the drafted questions.js validate', { skip: !fs.existsSync(QUESTIONS_JS) && `no questions.js at ${QUESTIONS_JS}` }, async () => {
  const ledger = path.join(DIR, 'val-ledger.jsonl');
  server.cfg = { pick: { right_option: 'in_a_new_folder', right_option_reversed: 'in_a_new_folder', deciding_fact: 'f2' } };
  const facts = [{ name: 'f1', fact: 'Fact one.', source: 's' }, { name: 'f2', fact: 'Fact two.', source: 's' }];
  const full = await E.evaluateQuestions(q({ facts }), opts({ ledger }));
  const prop = await E.evaluateQuestions(q({ options: [], recommended: null, recommendedText: 'Both of them' }), opts({ ledger }));
  const none = await E.evaluateQuestions(q(), opts({ ledger, env: {} }));
  server.reset();
  server.cfg = { pick: { right_option: 'keep_number_and_drop_badge_together', right_option_reversed: 'keep_number_and_drop_badge_together' } };
  const combined = await E.evaluateQuestions(q({ options: COMBINED, recommended: 'd' }), opts({ ledger }));
  server.reset();
  server.reply = (e, i) => (i === 2 ? { status: 401, body: { detail: 'bad key' } } : server.ok(e));
  const parted = await E.evaluateQuestions(partsQuestion(), opts({ ledger }));
  assert.strictEqual(parted.status, 'partial');
  const two = [{ key: 'a', text: 'Beside the tool' }, { key: 'b', text: 'In a new folder' }];
  const row = (id, options, rec) => ({
    id, ts: '2026-12-02T00:00:00Z', by: 'coordinator', lane: null, ledgerId: null, about: { kind: 'other', ref: null },
    text: 'Where does the spend log live?', options,
    recommendation: { option: rec.option, why: 'w', by: null, ...rec.extra }, blocks: [], blockedBy: [], urgency: 'optional', pin: null,
    premises: [], asked: ['2026-12-02T00:00:00Z'], putOff: [], status: 'open', answer: null, checked: null, note: null,
  });
  const logged = list => list.map(({ key, text, combines, part }) => ({ key, text, ...(combines ? { combines } : {}), ...(part ? { part } : {}) }));
  const partOptions = partsQuestion().parts.flatMap(p => p.options.map(o => ({ ...o, part: p.part })));
  const log = write(path.join(DIR, 'questions.jsonl'), [
    row('q-1', two, { option: 'a', extra: { confidence: full.record } }),
    row('q-2', [], { option: null, extra: { confidence: prop.record } }),
    row('q-3', two, { option: 'a', extra: none.record }),
    row('q-4', logged(COMBINED), { option: 'd', extra: { confidence: combined.record } }),
    row('q-5', logged(partOptions), { option: null, extra: { confidence: parted.record } }),
  ].map(JSON.stringify).join('\n') + '\n');
  let out = ''; let code = 0;
  try { out = execFileSync(process.execPath, [QUESTIONS_JS, 'validate', '--log', log], { encoding: 'utf8', timeout: 30000, stdio: 'pipe' }); } catch (e) { code = e.status; out = String(e.stdout) + String(e.stderr); }
  assert.strictEqual(code, 0, out);
});

test('the command: exit codes, --dry-run writes nothing, the key in no output', async () => {
  const ledger = path.join(DIR, 'cmd-ledger.jsonl');
  const f = write(path.join(DIR, 'cmd.json'), JSON.stringify(q({ context: [`${HOME.replace(/\\/g, '/')}/docs/whole.txt`] })));
  const base = ['--in', f, '--by', 'coordinator', '--endpoint', server.url, '--spend-log', spend(), '--ledger', ledger];
  const dry = await cli([...base, '--dry-run']);
  assert.strictEqual(dry.code, 0, dry.stderr);
  assert.strictEqual(JSON.parse(dry.stdout).status, 'dry-run');
  assert.ok(!fs.existsSync(ledger));
  assert.strictEqual(server.requests.length, 0);
  const ok = await cli(base);
  assert.strictEqual(ok.code, 0, ok.stderr);
  assert.strictEqual(JSON.parse(ok.stdout).status, 'evaluated');
  assert.strictEqual(fs.readFileSync(ledger, 'utf8').trim().split('\n').length, 1);
  const none = await cli(base, {});
  assert.strictEqual(none.code, 3);
  const noBy = await cli(['--in', f]);
  assert.strictEqual(noBy.code, 2);
  const bad = await cli(['--in', write(path.join(DIR, 'bad.json'), JSON.stringify(q({ recommended: 'zz' }))), '--by', 'c']);
  assert.strictEqual(bad.code, 2);
  for (const r of [dry, ok, none, noBy, bad]) assert.ok(!(r.stdout + r.stderr).includes(KEY));
});

// ---- the deciding fact, combined options, several parts -------------------------------------------
test('the deciding-fact question is the general tool\'s, sent as extra', async () => {
  const general = require(path.join(__dirname, '..', '..', '..', 'tools', 'jev', 'confidence', 'confidence.js'));
  const facts = [{ name: 'f1', fact: 'Fact one.', source: 's' }, { name: 'f2', fact: 'Fact two.', source: 's' }];
  await E.evaluateQuestions(q({ facts }), opts({ ledger: path.join(DIR, 'df-ledger.jsonl') }));
  assert.deepStrictEqual(server.requests[0].body.questions.deciding_fact, general.decidingFactQuestion(facts));
  assert.strictEqual(server.requests[0].body.questions.deciding_fact.instructions, general.DECIDING_FACT);
});

test('a combined option: combines as names, the exclusive wording sent, its readings under its key and as jevChoice', async () => {
  server.cfg = { pick: { right_option: 'keep_number_and_drop_badge_together', right_option_reversed: 'keep_number_and_drop_badge_together' } };
  const r = await E.evaluateQuestions(q({ options: COMBINED, recommended: 'd' }), opts({ ledger: path.join(DIR, 'comb-ledger.jsonl') }));
  const { body, raw } = server.requests[0];
  assert.deepStrictEqual(body.state.options, {
    keep_number_alone: 'Keep the judged number, alone, without: Drop the badge',
    other_answer: 'Show no number at all',
    drop_badge_alone: 'Drop the badge, alone, without: Keep the judged number',
    keep_number_and_drop_badge_together: 'Together, all of these: Keep the judged number; Drop the badge',
  });
  assert.ok(!raw.includes('a and c'), 'the combined option\'s own text is not sent');
  assert.strictEqual(body.questions.right_option.criteria.keep_number_and_drop_badge_together,
    '`options.keep_number_and_drop_badge_together`, not one of `options.keep_number_alone` and `options.drop_badge_alone` on its own');
  assert.strictEqual(body.questions.right_option.criteria.keep_number_alone, '`options.keep_number_alone`, not `options.keep_number_and_drop_badge_together`');
  assert.strictEqual(r.record.jevChoice, 'd');
  assert.deepStrictEqual(r.record.options.map(o => o.option), ['a', 'b', 'c', 'd']);
  assert.deepStrictEqual(r.record.choice, { value: 0.8, letter: 'B', forward: 0.8, reversed: 0.8 });
  const line = JSON.parse(fs.readFileSync(path.join(DIR, 'comb-ledger.jsonl'), 'utf8').trim().split('\n').pop());
  assert.strictEqual(line.recommended, 'a_and_c');
  assert.strictEqual(line.jevChoice, 'a_and_c');
  assert.deepStrictEqual(Object.keys(line.options), ['keep_number', 'other_answer', 'drop_badge', 'a_and_c']);
});

test('a malformed combines is exit 2, nothing sent', async () => {
  const bad = combines => q({ options: [...COMBINED.slice(0, 3), { key: 'd', text: 'x', combines }, { key: 'e', text: 'y', combines: ['a', 'b'] }], recommended: 'a' });
  const cases = [
    [bad(['a']), /is not a list of two or more keys/],
    [bad(['a', 'a']), /a key twice/],
    [bad(['a', 'z']), /z, no option of the question/],
    [bad(['a', 'd']), /combines itself/],
    [bad(['a', 'e']), /e, itself a combined option/],
    [bad(['b', 'a']), /the same options as/],
  ];
  for (const [input, re] of cases) await assert.rejects(E.evaluateQuestions(input, opts()), re);
  const f = write(path.join(DIR, 'bad-combines.json'), JSON.stringify(bad(['a'])));
  const r = await cli(['--in', f, '--by', 'coordinator', '--endpoint', server.url, '--spend-log', spend(), '--ledger', path.join(DIR, 'x.jsonl')]);
  assert.strictEqual(r.code, 2);
  assert.strictEqual(server.requests.length, 0);
});

test('another answer altogether: added as a plain option of its own, nothing more', async () => {
  const options = [...COMBINED.slice(0, 3), { key: 'e', name: 'a_new_answer', text: 'Keep the number only in the full text' }];
  const r = await E.evaluateQuestions(q({ options, recommended: 'e' }), opts({ ledger: path.join(DIR, 'o2-ledger.jsonl') }));
  assert.strictEqual(server.requests[0].body.state.options.a_new_answer, 'Keep the number only in the full text');
  assert.strictEqual(r.record.options.find(o => o.option === 'e').noul.value, r.record.noul.value);
});

test('a question of several parts: one call per part, the question as put first, its own ledger ids and lines', async () => {
  const ledger = path.join(DIR, 'parts-ledger.jsonl');
  const r = await E.evaluateQuestions(partsQuestion(), opts({ ledger }));
  assert.strictEqual(server.requests.length, 2);
  const [one, two] = server.requests.map(x => x.body);
  assert.strictEqual(one.state.question, 'Where does it live?');
  assert.strictEqual(two.state.question, 'Is it mirrored?');
  assert.strictEqual(Object.keys(one.state.records)[0], E.AS_PUT);
  assert.match(one.state.records[E.AS_PUT], /QUESTION-AS-PUT/);
  assert.deepStrictEqual(Object.keys(one.state.options), ['beside_the_tool', 'new_folder']);
  assert.ok(one.state.rules['R-10134 (Questions)'], 'a rule the question cites is added');
  assert.strictEqual(r.status, 'evaluated');
  assert.deepStrictEqual(r.ledgerIds, ['console/parts/1/confidence/part-1', 'console/parts/1/confidence/part-2']);
  const lines = r.line.split('\n');
  assert.deepStrictEqual([lines[0], lines[3]], ['Part 1:', 'Part 2:']);
  assert.match(lines[1], /^Confidence \(jev-1\.14\.0\): Choice/);
  assert.deepStrictEqual(r.record.parts.map(p => [p.part, p.option, p.evaluation]), [['1', '1a', 'console/parts/1/confidence/part-1'], ['2', '2a', 'console/parts/1/confidence/part-2']]);
  const sent = JSON.parse(fs.readFileSync(ledger, 'utf8').split('\n')[0]).sent;
  assert.strictEqual(sent[0].item, E.AS_PUT);
  const again = await E.evaluateQuestions(partsQuestion(), opts({ ledger }));
  assert.deepStrictEqual(again.ledgerIds, ['console/parts/1/confidence/part-1/2', 'console/parts/1/confidence/part-2/2']);
});

test('a part with no number: its reason in its entry, the others kept, exit 3', async () => {
  server.reply = (e, i) => (i === 2 ? { status: 401, body: { detail: 'bad key' } } : server.ok(e));
  const r = await E.evaluateQuestions(partsQuestion(), opts({ ledger: path.join(DIR, 'part-none-ledger.jsonl') }));
  assert.strictEqual(r.status, 'partial');
  assert.deepStrictEqual(r.record.parts[1], { part: '2', option: '2a', noConfidence: 'TypeSafe refused the key' });
  assert.strictEqual(r.record.parts[0].evaluation, 'console/parts/1/confidence/part-1');
  assert.deepStrictEqual(r.ledgerIds, ['console/parts/1/confidence/part-1']);
  assert.ok(r.line.endsWith('Part 2:\nConfidence: none, TypeSafe refused the key.'));
  server.reset();
  server.reply = (e, i) => (i === 2 ? { status: 401, body: {} } : server.ok(e));
  const f = write(path.join(DIR, 'parts.json'), JSON.stringify(partsQuestion({ parts: partsQuestion().parts.map(p => ({ ...p, context: [] })) })));
  const c = await cli(['--in', f, '--by', 'coordinator', '--endpoint', server.url, '--spend-log', spend(), '--ledger', path.join(DIR, 'parts-cli.jsonl')]);
  assert.strictEqual(c.code, 3, c.stderr);
  assert.strictEqual(JSON.parse(c.stdout).status, 'partial');
});

test('several parts: the five limit counts questions, not parts; the parts\' own fields only', async () => {
  const many = { ...partsQuestion(), parts: [1, 2, 3].map(n => ({ ...partsQuestion().parts[0], part: String(n), options: [{ key: `${n}a`, text: 'yes' }, { key: `${n}b`, text: 'no' }], recommended: `${n}a`, context: [] })) };
  const list = [many, q({ id: 'x/1' }), q({ id: 'x/2' }), q({ id: 'x/3' }), q({ id: 'x/4' })];
  const r = await E.evaluateQuestions(list, opts({ ledger: path.join(DIR, 'five-parts-ledger.jsonl') }));
  assert.strictEqual(r.length, 5);
  assert.strictEqual(server.requests.length, 7);
  await assert.rejects(E.evaluateQuestions(partsQuestion({ options: COMBINED }), opts()), /in its parts, not beside them/);
  await assert.rejects(E.evaluateQuestions(partsQuestion({ parts: [{ ...partsQuestion().parts[0], options: [], recommended: null, recommendedText: 'x' }] }), opts()), /a part has no options/);
  await assert.rejects(E.evaluateQuestions(partsQuestion({ parts: [partsQuestion().parts[0], partsQuestion().parts[0]] }), opts()), /given twice/);
});

test('several parts with --dry-run: one request per part, nothing written', async () => {
  const ledger = path.join(DIR, 'parts-dry.jsonl');
  const r = await E.evaluateQuestions(partsQuestion(), opts({ ledger, dryRun: true }));
  assert.strictEqual(r.status, 'dry-run');
  assert.deepStrictEqual(r.parts.map(p => [p.part, p.request.state.question]), [['1', 'Where does it live?'], ['2', 'Is it mirrored?']]);
  assert.ok(!fs.existsSync(ledger));
  assert.strictEqual(server.requests.length, 0);
});

test('the fingerprint: the dry run\'s is the ledger line\'s input; --show gives back the call\'s line and record while fresh', async () => {
  const ledger = path.join(DIR, 'show-ledger.jsonl');
  const ctx = write(path.join(HOME, 'docs', 'show.txt'), 'one\ntwo\nthree\n');
  const facts = [{ name: 'f1', fact: 'Fact one.', source: 's' }, { name: 'f2', fact: 'Fact two.', source: 's' }];
  const question = q({ id: 'q-31', options: COMBINED, recommended: 'd', facts, context: ['~/docs/show.txt:1-2', '~/docs/whole.txt'] });
  const dry = await E.evaluateQuestions(question, opts({ ledger, dryRun: true }));
  assert.match(dry.fingerprint, /^[0-9a-f]{64}$/);
  assert.strictEqual(E.showQuestions(question, opts({ ledger })).status, 'none');
  server.cfg = { pick: { deciding_fact: 'f2' } };
  const call = await E.evaluateQuestions(question, opts({ ledger }));
  assert.strictEqual(evaluatedLinesOf(ledger)[0].input, dry.fingerprint);
  const shown = E.showQuestions(question, opts({ ledger }));
  assert.strictEqual(shown.status, 'evaluated');
  assert.deepStrictEqual([shown.ledgerId, shown.line, shown.record], [call.ledgerId, call.line, call.record]);
  assert.strictEqual(server.requests.length, 1, '--show makes no call');

  // A second evaluation on the id: --show reads the latest.
  const again = await E.evaluateQuestions(question, opts({ ledger }));
  assert.strictEqual(E.showQuestions(question, opts({ ledger })).ledgerId, again.ledgerId);

  // The context changes: stale, naming the item; the recommendation changes: stale, naming none.
  write(ctx, 'one\nTWO\nthree\n');
  const stale = E.showQuestions(question, opts({ ledger }));
  assert.deepStrictEqual([stale.status, stale.reason, stale.changed], ['stale', 'its context has changed', ['~/docs/show.txt:1-2']]);
  write(ctx, 'one\ntwo\nthree\n');
  const other = E.showQuestions({ ...question, recommended: 'a' }, opts({ ledger }));
  assert.deepStrictEqual([other.status, other.reason, other.changed], ['stale', 'its question, options, facts or recommendation have changed', []]);
  // The one thing that would change it is not sent: changing it keeps the evaluation fresh.
  assert.strictEqual(E.showQuestions({ ...question, changes: { text: 'another thing', fact: null } }, opts({ ledger })).status, 'evaluated');
});

test('--show: a line with no fingerprint is fresh while what it sent whole hashes the same; parts are fresh only together; the command\'s exit codes', async () => {
  const ledger = path.join(DIR, 'show-parts-ledger.jsonl');
  // A line as written before fingerprints: the call's own line with its `input` taken out.
  const legacyLedger = path.join(DIR, 'show-legacy-ledger.jsonl');
  const ctx = write(path.join(HOME, 'docs', 'legacy.txt'), 'legacy one\n');
  const legacy = q({ id: 'q-32', context: ['~/docs/legacy.txt', '~/docs/whole.txt'] });
  const made = await E.evaluateQuestions(legacy, opts({ ledger: legacyLedger }));
  const { input, ...without } = evaluatedLinesOf(legacyLedger)[0];
  assert.match(input, /^[0-9a-f]{64}$/);
  write(legacyLedger, `${JSON.stringify(without)}\n`);
  const old = E.showQuestions(legacy, opts({ ledger: legacyLedger }));
  assert.deepStrictEqual([old.status, old.line, old.record], ['evaluated', made.line, made.record]);
  // The question's own words are not hashed on such a line: changing them keeps it fresh.
  assert.strictEqual(E.showQuestions({ ...legacy, text: 'Where, then?' }, opts({ ledger: legacyLedger })).status, 'evaluated');
  const other = E.showQuestions({ ...legacy, recommended: 'b' }, opts({ ledger: legacyLedger }));
  assert.deepStrictEqual([other.status, other.reason], ['stale', 'its recommendation has changed']);
  write(ctx, 'legacy two\n');
  const moved = E.showQuestions(legacy, opts({ ledger: legacyLedger }));
  assert.deepStrictEqual([moved.status, moved.reason, moved.changed], ['stale', 'its context has changed', ['~/docs/legacy.txt']]);
  const more = E.showQuestions({ ...legacy, context: [...legacy.context, '~/docs/data.txt:1-2'] }, opts({ ledger: legacyLedger }));
  assert.deepStrictEqual([more.status, more.changed], ['stale', ['~/docs/legacy.txt', '~/docs/data.txt:1-2']]);

  const pq = partsQuestion({ id: 'q-33' });
  const call = await E.evaluateQuestions(pq, opts({ ledger }));
  const shown = E.showQuestions(pq, opts({ ledger }));
  assert.deepStrictEqual([shown.status, shown.ledgerIds, shown.line, shown.record], ['evaluated', call.ledgerIds, call.line, call.record]);
  const changed = { ...pq, parts: [pq.parts[0], { ...pq.parts[1], text: 'Is it mirrored, then?' }] };
  const half = E.showQuestions(changed, opts({ ledger }));
  assert.strictEqual(half.status, 'stale');
  assert.deepStrictEqual(half.parts.map(p => p.status), ['evaluated', 'stale']);

  // The command, on a question whose context does not depend on the home folder or the rules.
  const plain = q({ id: 'q-34' });
  await E.evaluateQuestions(plain, opts({ ledger }));
  const f = write(path.join(DIR, 'show-cli.json'), JSON.stringify(plain));
  assert.strictEqual((await cli(['--in', f, '--show', '--ledger', ledger], {})).code, 0);
  const g = write(path.join(DIR, 'show-cli-2.json'), JSON.stringify({ ...plain, text: 'Where, then?' }));
  const r = await cli(['--in', g, '--show', '--ledger', ledger], {});
  assert.strictEqual(r.code, 3);
  assert.strictEqual(JSON.parse(r.stdout).status, 'stale');
});

test('a ledger reference leaves out the tool\'s own confidence-evaluated lines', async () => {
  const ledger = path.join(DIR, 'self-ledger.jsonl');
  write(ledger, `${[
    { ts: 't', event: 'question-asked', id: 'console/self', question: 'SELF-ASKED' },
    { ts: 't', event: 'confidence-evaluated', id: 'console/self/confidence', recommended: 'SELF-RECOMMENDED' },
  ].map(x => JSON.stringify(x)).join('\n')}\n`);
  const out = await E.evaluateQuestions(q({ context: ['ledger:console/self'] }), opts({ ledger, dryRun: true }));
  const text = out.request.state.records['ledger:console/self'];
  assert.ok(text.includes('SELF-ASKED') && !text.includes('SELF-RECOMMENDED'));
});

test('changed: the question\'s changed the input was written from; not sent and not in the fingerprint; malformed is exit 2', async () => {
  const ledger = path.join(DIR, 'changed-ledger.jsonl');
  const base = q({ id: 'q-35', changed: '2026-12-04T03:00:00Z' });
  const dry = await E.evaluateQuestions(base, opts({ ledger, dryRun: true }));
  assert.ok(!JSON.stringify(dry.request).includes('2026-12-04T03:00:00Z'));
  const other = await E.evaluateQuestions({ ...base, changed: null }, opts({ ledger, dryRun: true }));
  assert.strictEqual(other.fingerprint, dry.fingerprint);
  await E.evaluateQuestions(base, opts({ ledger }));
  assert.strictEqual(E.showQuestions({ ...base, changed: '2026-12-05T00:00:00Z' }, opts({ ledger })).status, 'evaluated');
  await assert.rejects(E.evaluateQuestions({ ...base, changed: 'yesterday' }, opts({ ledger })), /changed is neither null nor a time/);
  assert.throws(() => E.showQuestions({ ...base, changed: 7 }, opts({ ledger })), /changed is neither null nor a time/);
});

test('a heading reference: the section under it in a Markdown file; one that names no heading goes to left', async () => {
  const out = await E.evaluateQuestions(q({ context: ['~/docs/guide.md#B', '~/docs/guide.md#B.1', '~/docs/guide.md#Nowhere', '~/docs/data.txt#B'] }), opts({ dryRun: true }));
  const docs = out.request.state.documents;
  assert.strictEqual(docs['~/docs/guide.md#B'], '## B\nline b1\nline b2\n### B.1\nb sub');
  assert.strictEqual(docs['~/docs/guide.md#B.1'], '### B.1\nb sub');
  assert.deepStrictEqual(out.left, [{ item: '~/docs/guide.md#Nowhere', why: 'not found' }, { item: '~/docs/data.txt#B', why: 'not found' }]);
});
