#!/usr/bin/env node
// Tests for confidence.js against a local stand-in for TypeSafe (fake-typesafe.js). It never calls
// TypeSafe, and uses a made-up key, never the session's.
//   node confidence.test.js --dir <an empty scratch folder> [--openapi <TypeSafe's openapi.json>]
// With --openapi, the request is also checked against the spec's SystemOneRequest and question schemas,
// and the answer examples below against the spec's own.
// It writes only under --dir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const fake = require('./fake-typesafe.js');
const C = require('../confidence.js');

const di = process.argv.indexOf('--dir');
if (di < 0) { console.error('usage: confidence.test.js --dir <scratch folder>'); process.exit(2); }
const DIR = path.resolve(process.argv[di + 1]);
const oi = process.argv.indexOf('--openapi');
const SPEC = oi >= 0 ? JSON.parse(fs.readFileSync(process.argv[oi + 1], 'utf8')) : null;
fs.mkdirSync(DIR, { recursive: true });
const SCRIPT = path.join(__dirname, '..', 'confidence.js');
const KEY = 'fake-key-for-the-tests-0123456789';
const ENV = { TYPESAFE_API_KEY: KEY };
let server;
let n = 0;
const log = () => path.join(DIR, `spend-${++n}.jsonl`);
const nowAt = iso => () => new Date(iso);

function input(over = {}) {
  return {
    question: 'Where does the spend log live?',
    options: [
      { name: 'in_the_tools_folder', text: 'Beside the tool, named in the mirror README\'s Not included list' },
      { name: 'in_a_new_folder', text: 'In a new top-level folder no mirrored path covers' },
    ],
    facts: [{ name: 'graphify_precedent', fact: 'The Not included list names graphify-usage.jsonl.', source: 'claude/README.md:28' }],
    context: [{ name: 'R-1129 (Mirror)', kind: 'rule', text: 'Keep the mirror in sync.' },
      { name: 'claude/README.md', kind: 'document', text: '## Not included\n- graphify-usage.jsonl' }],
    ...over,
  };
}
const run = (inp, opts = {}) => C.evaluate(inp, { caller: 'test', env: ENV, endpoint: server.url, spendLog: opts.spendLog || log(), ...opts });

// The CLI in a child process, its environment holding only what node needs and the made-up key.
function cli(args, stdinText, env = ENV) {
  const base = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot || '', TEMP: process.env.TEMP || '', TMP: process.env.TMP || '' };
  return new Promise(resolve => {
    const child = execFile(process.execPath, [SCRIPT, ...args], { env: { ...base, ...env }, timeout: 60000 }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
    if (stdinText !== undefined) { child.stdin.end(stdinText); }
  });
}
function file(name, obj) { const p = path.join(DIR, name); fs.writeFileSync(p, JSON.stringify(obj)); return p; }

test.before(async () => { server = await fake.start(); });
test.after(async () => { await server.close(); });
test.beforeEach(() => server.reset());

test('the request: model, state, both Choice orders, one Noul and one Score per option, any-option-fits', async () => {
  const out = await run(input());
  assert.strictEqual(out.status, 'evaluated');
  assert.strictEqual(server.requests.length, 1);
  const { body, headers } = server.requests[0];
  assert.strictEqual(body.model, 'jev-latest');
  assert.deepStrictEqual(Object.keys(body.state), ['question', 'options', 'facts', 'rules', 'documents']);
  assert.deepStrictEqual(Object.keys(body.state.options), ['in_the_tools_folder', 'in_a_new_folder']);
  assert.deepStrictEqual(body.state.facts.graphify_precedent, { fact: 'The Not included list names graphify-usage.jsonl.', source: 'claude/README.md:28' });
  const q = body.questions;
  assert.deepStrictEqual(Object.keys(q).sort(), ['any_option_fits', 'right_in_a_new_folder', 'right_in_the_tools_folder', 'right_option',
    'right_option_reversed', 'support_in_a_new_folder', 'support_in_the_tools_folder']);
  assert.deepStrictEqual(Object.keys(q.right_option.criteria), ['in_the_tools_folder', 'in_a_new_folder']);
  assert.deepStrictEqual(Object.keys(q.right_option_reversed.criteria), ['in_a_new_folder', 'in_the_tools_folder']);
  assert.strictEqual(q.right_option.type, 'choice');
  assert.strictEqual(q.right_in_a_new_folder.type, 'noul');
  assert.deepStrictEqual(Object.keys(q.right_in_a_new_folder.criteria), ['true', 'false']);
  assert.strictEqual(q.support_in_a_new_folder.type, 'score');
  assert.strictEqual(q.support_in_a_new_folder.criteria.length, 5);
  assert.strictEqual(q.any_option_fits.type, 'noul');
  assert.strictEqual(headers.authorization, `Bearer ${KEY}`);
  assert.strictEqual(headers[C.LONG_CONTEXT_HEADER.toLowerCase()], undefined);
  assert.ok(!/recommend/i.test(server.requests[0].raw), 'nothing in the request marks a recommended option');
});

test('the output: readings cut to two decimals, letters, both orders, jevChoice, the spend line', async () => {
  const spendLog = log();
  server.cfg = { pick: { right_option: 'in_the_tools_folder', right_option_reversed: 'in_the_tools_folder' }, noul: 0.8999, score: 3.64 };
  const out = await run(input(), { spendLog, now: nowAt('2026-12-05T10:00:00Z') });
  const o = out.options.in_the_tools_folder;
  assert.deepStrictEqual(o.choice, { value: 0.8, letter: 'B', forward: 0.8, reversed: 0.8 });
  assert.deepStrictEqual(o.noul, { value: 0.89, letter: 'B' });
  assert.strictEqual(o.score.value, 0.91);
  assert.strictEqual(o.score.letter, 'A');
  assert.strictEqual(out.options.in_a_new_folder.choice.value, 0.2);
  assert.strictEqual(out.jevChoice, 'in_the_tools_folder');
  assert.deepStrictEqual(out.anyFits, { value: 0.89, letter: 'B' });
  assert.strictEqual(out.model, 'jev-1.14.0');
  const lines = fs.readFileSync(spendLog, 'utf8').trim().split('\n').map(JSON.parse);
  assert.strictEqual(lines.length, 1);
  assert.deepStrictEqual(Object.keys(lines[0]), ['ts', 'caller', 'model', 'longContext', 'inputTokens', 'bytes', 'costUsd']);
  assert.strictEqual(lines[0].model, 'jev-1.14.0');
  assert.strictEqual(lines[0].costUsd, lines[0].inputTokens * 0.042 / 1e6);
  assert.strictEqual(out.monthUsd, lines[0].costUsd);
});

test('letters at their edges, values cut not rounded', () => {
  for (const [v, l] of [[1, 'A'], [0.9, 'A'], [0.8999, 'B'], [0.8, 'B'], [0.79, 'C'], [0.7, 'C'], [0.6999, 'D'], [0.6, 'D'], [0.5999, 'F'], [0, 'F']]) {
    assert.strictEqual(C.letter(C.cut2(v)), l, `${v}`);
  }
  assert.strictEqual(C.cut2(0.299999), 0.29);
  assert.strictEqual(C.cut2(0.29), 0.29);
  assert.strictEqual(C.cut2(0.999), 0.99);
});

test('a choice in the reversed order differing: the mean of the two', async () => {
  server.cfg = { pick: { right_option: 'in_the_tools_folder', right_option_reversed: 'in_a_new_folder' } };
  const out = await run(input());
  assert.deepStrictEqual(out.options.in_the_tools_folder.choice, { value: 0.5, letter: 'F', forward: 0.8, reversed: 0.2 });
});

test('one option is a proposal: no Choice and no any-option-fits', async () => {
  const out = await run(input({ options: [{ text: 'Both: beside the tool, and a copy in the new folder' }] }));
  const q = server.requests[0].body.questions;
  assert.deepStrictEqual(Object.keys(q).sort(), ['right_both_beside_the_tool_and', 'support_both_beside_the_tool_and']);
  assert.strictEqual(out.anyFits, null);
  assert.strictEqual(out.jevChoice, null);
  assert.strictEqual(out.options.both_beside_the_tool_and.choice, undefined);
});

test('an option with no name gets one from its first words; readings narrow what is asked', async () => {
  await run(input({ options: [{ text: 'Keep the judged number' }, { text: '2 Drop it' }], readings: ['noul'] }));
  assert.deepStrictEqual(Object.keys(server.requests[0].body.questions).sort(), ['right_keep_the_judged_number', 'right_option_2_drop_it']);
});

test('extra questions are asked over the same state and returned raw', async () => {
  const extra = { deciding_fact: { type: 'choice', instructions: 'Which fact?', criteria: { graphify_precedent: '`facts.graphify_precedent`' } } };
  const out = await run(input({ extra }));
  assert.ok(server.requests[0].body.questions.deciding_fact);
  assert.deepStrictEqual(out.extra.deciding_fact.probabilities, { graphify_precedent: 1 });
});

test('trimming: the long-context switch, whole, cut at a heading, left out', async () => {
  const section = i => `## Section ${i}\n${'x'.repeat(10000)}\n`;
  const big = Array.from({ length: 60 }, (_, i) => section(i)).join('');
  const ctx = [
    { name: 'first', kind: 'document', text: 'y'.repeat(400000) },
    { name: 'second', kind: 'document', text: big },
    { name: 'third', kind: 'record', text: 'z'.repeat(200000) },
  ];
  const out = await run(input({ context: ctx }));
  assert.strictEqual(out.longContext, true);
  assert.strictEqual(server.requests[0].headers[C.LONG_CONTEXT_HEADER.toLowerCase()], 'true');
  assert.deepStrictEqual(out.sent.map(s => [s.item, s.as]), [['first', 'whole'], ['second', 'cut']]);
  assert.deepStrictEqual(out.left, [{ item: 'third', why: 'did not fit' }]);
  const sent = server.requests[0].body.state.documents.second;
  assert.match(sent, /\[cut here: \d+ bytes left out\]$/);
  assert.match(sent.replace(/\s*\[cut here.*$/, ''), /x$/, 'cut at the end of a section');
  assert.ok(server.requests[0].bytes / 3 <= C.LIMITS.long.total);
  const left = Number(/cut here: (\d+)/.exec(sent)[1]);
  assert.strictEqual(Buffer.byteLength(sent.replace(/\n\n\[cut here.*$/, '')) + left, Buffer.byteLength(big));
});

test('trimming: a blank line when there is no heading; the default limits when it fits', async () => {
  const paras = Array.from({ length: 80 }, () => 'p'.repeat(10000)).join('\n\n');
  const out = await run(input({ context: [{ name: 'a', kind: 'document', text: 'q'.repeat(600000) }, { name: 'b', kind: 'document', text: paras }] }));
  assert.deepStrictEqual(out.sent.map(s => s.as), ['whole', 'cut']);
  const small = await run(input());
  assert.strictEqual(small.longContext, false);
  assert.deepStrictEqual(small.sent.map(s => s.as), ['whole', 'whole']);
});

test('the fixed part alone past the limit sends nothing', async () => {
  const out = await run(input({ question: 'w'.repeat(800000) }));
  assert.deepStrictEqual(out, { status: 'none', reason: 'the question and its facts alone pass Jev\'s limit' });
  assert.strictEqual(server.requests.length, 0);
});

test('the credential guard: names, key shapes, the key\'s own value', async () => {
  const ctx = [
    { name: '~/.claude/.env', kind: 'document', text: 'A=1' },
    { name: 'D:/repo/.env.local:10', kind: 'document', text: 'A=1' },
    { name: 'git:D:/repo@main:certs/server.pem', kind: 'document', text: 'x' },
    { name: '~/.ssh/id_rsa.pub', kind: 'document', text: 'x' },
    { name: '.claude/settings.local.json', kind: 'document', text: 'x' },
    { name: 'C:/x/.credentials.json', kind: 'document', text: 'x' },
    { name: 'tok', kind: 'record', text: `a token ghp_${'A'.repeat(36)}` },
    { name: 'pat', kind: 'record', text: `github_pat_${'b'.repeat(40)}` },
    { name: 'aws', kind: 'record', text: 'AKIAABCDEFGHIJKLMNOP' },
    { name: 'slack', kind: 'record', text: 'xoxb-1234567890-abc' },
    { name: 'pk', kind: 'record', text: '-----BEGIN RSA PRIVATE KEY-----\nabc' },
    { name: 'own', kind: 'record', text: `the key is ${KEY} here` },
    { name: 'fine', kind: 'record', text: 'a task-list and ghp_ and sk- named bare, and -----BEGIN ... PRIVATE KEY-----' },
  ];
  const out = await run(input({ context: ctx }));
  assert.deepStrictEqual(out.sent.map(s => s.item), ['fine']);
  assert.strictEqual(out.left.length, 12);
  assert.ok(out.left.slice(0, 6).every(l => l.why === 'named like a credential'));
  assert.ok(out.left.slice(6).every(l => l.why === 'holds a key-shaped text'));
  assert.ok(!server.requests[0].raw.includes(KEY));
});

test('a key-shaped text in the question, an option or a fact sends nothing', async () => {
  for (const over of [{ question: `sk-${'a'.repeat(30)}?` }, { facts: [{ name: 'f', fact: `key ${KEY}` }] },
    { options: [{ name: 'a', text: `ghp_${'Z'.repeat(36)}` }, { name: 'b', text: 'no' }] }]) {
    const out = await run(input(over));
    assert.strictEqual(out.status, 'none');
    assert.match(out.reason, /key-shaped/);
  }
  assert.strictEqual(server.requests.length, 0);
});

test('the cap: $4.999 spent refuses a call that would pass $5 and lets a smaller one through', async () => {
  const spendLog = log();
  fs.writeFileSync(spendLog, `${JSON.stringify({ ts: '2026-12-01T00:00:00.000Z', caller: 'x', model: 'jev-1.14.0', longContext: false, inputTokens: 1, bytes: 1, costUsd: 4.999 })}\n`);
  const now = nowAt('2026-12-31T23:59:59Z');
  const big = await run(input({ context: [{ name: 'big', kind: 'document', text: 'b'.repeat(150000) }] }), { spendLog, now });
  assert.deepStrictEqual(big, { status: 'none', reason: 'the month\'s $5 cap for Jev evaluations is reached ($5.00 spent)' });
  assert.strictEqual(server.requests.length, 0);
  const small = await run(input(), { spendLog, now });
  assert.strictEqual(small.status, 'evaluated');
  assert.ok(small.monthUsd > 4.999 && small.monthUsd <= 5);
});

test('the cap counts the UTC calendar month only', async () => {
  const spendLog = log();
  const row = (ts, costUsd) => `${JSON.stringify({ ts, caller: 'x', model: 'm', longContext: false, inputTokens: 1, bytes: 1, costUsd })}\n`;
  fs.writeFileSync(spendLog, row('2026-11-30T23:59:59.999Z', 5) + row('2026-12-01T00:00:00.000Z', 0.001));
  assert.strictEqual(C.monthSpent(spendLog, new Date('2026-12-01T00:00:00Z')), 0.001);
  assert.strictEqual(C.monthSpent(spendLog, new Date('2026-11-30T23:59:59Z')), 5);
  const out = await run(input(), { spendLog, now: nowAt('2026-12-01T00:00:00Z') });
  assert.strictEqual(out.status, 'evaluated');
  const before = await run(input(), { spendLog, now: nowAt('2026-11-30T23:59:59Z') });
  assert.strictEqual(before.status, 'none');
});

test('the lock: two callers at once near the cap, only one passes', async () => {
  const spendLog = log();
  const inPath = file('lock-input.json', input());
  const est = C.layout(C.normalize(input()), KEY).estimate.costUsd;
  // The fake answers input_tokens of bytes / 3, which is the estimate: one call fits, two do not.
  fs.writeFileSync(spendLog, `${JSON.stringify({ ts: new Date().toISOString(), caller: 'x', model: 'm', longContext: false, inputTokens: 1, bytes: 1, costUsd: 5 - 1.5 * est })}\n`);
  server.delayMs = 700;
  const args = ['--in', inPath, '--caller', 'test', '--endpoint', server.url, '--spend-log', spendLog];
  const [a, b] = await Promise.all([cli(args), cli(args)]);
  assert.deepStrictEqual([a.code, b.code].sort(), [0, 3]);
  assert.match([a, b].find(r => r.code === 3).stdout, /cap for Jev evaluations is reached/);
  assert.strictEqual(server.requests.length, 1);
  assert.strictEqual(fs.readFileSync(spendLog, 'utf8').trim().split('\n').length, 2);
  assert.ok(!fs.existsSync(spendLog.replace(/\.jsonl$/, '.lock')), 'the lock is released');
});

test('the lock: a stale lock is taken over after 60 s; a fresh one is waited on', async () => {
  const spendLog = log();
  const lockPath = spendLog.replace(/\.jsonl$/, '.lock');
  fs.writeFileSync(lockPath, 'old');
  const old = new Date(Date.now() - 61000);
  fs.utimesSync(lockPath, old, old);
  assert.strictEqual((await run(input(), { spendLog })).status, 'evaluated');
  fs.writeFileSync(lockPath, 'fresh');
  setTimeout(() => fs.unlinkSync(lockPath), 400);
  const t0 = Date.now();
  assert.strictEqual((await run(input(), { spendLog })).status, 'evaluated');
  assert.ok(Date.now() - t0 >= 350, 'it waited for the lock');
});

test('429 then 200: one retry after its retry-after', async () => {
  server.reply = (e, i) => (i === 1 ? { status: 429, headers: { 'retry-after': '0' }, body: { error: 'slow down' } } : server.ok(e));
  const spendLog = log();
  const out = await run(input(), { spendLog });
  assert.strictEqual(out.status, 'evaluated');
  assert.strictEqual(server.requests.length, 2);
  assert.strictEqual(fs.readFileSync(spendLog, 'utf8').trim().split('\n').length, 1);
});

test('429 or 529 again after one wait gives no number, and no spend line', async () => {
  for (const [status, reason] of [[429, 'TypeSafe is rate-limited'], [529, 'TypeSafe is overloaded']]) {
    server.reset();
    server.reply = () => ({ status, headers: { 'retry-after': '0' }, body: {} });
    const spendLog = log();
    assert.deepStrictEqual(await run(input(), { spendLog }), { status: 'none', reason });
    assert.strictEqual(server.requests.length, 2);
    assert.ok(!fs.existsSync(spendLog));
  }
  assert.strictEqual(C.retryDelay('10'), 3000);
  assert.strictEqual(C.retryDelay('2'), 2000);
  assert.strictEqual(C.retryDelay(null), 1000);
});

test('each failure\'s reason', async () => {
  const cases = [
    [() => ({ status: 401, body: { error: 'bad key' } }), 'TypeSafe refused the key'],
    [() => ({ status: 422, body: { detail: [{ loc: ['body', 'questions', 'support_x', 'score', 'criteria'], msg: 'Field required', type: 'missing' }, { loc: ['body', 'state'], msg: 'Field required', type: 'missing' }] } }),
      'TypeSafe rejected the request: body.questions.support_x.score.criteria: Field required; body.state: Field required'],
    [() => ({ status: 400, body: { detail: 'unknown model' } }), 'TypeSafe rejected the request: unknown model'],
    [() => ({ status: 400, body: { detail: { message: 'state too deep' } } }), 'TypeSafe rejected the request: state too deep'],
    [() => ({ status: 400, body: { detail: { type: 'max_tokens_exceeded', message: 'too long' } } }), 'the context did not fit Jev\'s limit'],
    [() => ({ status: 500, body: 'oops' }), 'TypeSafe could not be reached: HTTP 500'],
    [() => ({ status: 200, body: { model: 'jev-1.14.0', usage: { input_tokens: 5 } } }), 'TypeSafe answered in a form the tool does not read: no answers'],
  ];
  for (const [reply, reason] of cases) {
    server.reset();
    server.reply = reply;
    assert.deepStrictEqual(await run(input()), { status: 'none', reason });
  }
  const out = await C.evaluate(input(), { caller: 't', env: ENV, endpoint: 'http://127.0.0.1:9/v1/systemone', spendLog: log() });
  assert.strictEqual(out.status, 'none');
  assert.match(out.reason, /^TypeSafe could not be reached: /);
  assert.deepStrictEqual(await C.evaluate(input(), { caller: 't', env: {}, endpoint: server.url, spendLog: log() }),
    { status: 'none', reason: 'TYPESAFE_API_KEY is not set in this session' });
});

test('max_tokens_exceeded once: rebuilt at 75% and sent once more', async () => {
  server.reply = (e, i) => (i === 1 ? { status: 400, body: { detail: 'max_tokens_exceeded: the request is too long' } } : server.ok(e));
  const ctx = [{ name: 'a', kind: 'document', text: 'a'.repeat(400000) }, { name: 'b', kind: 'document', text: 'b\n\n'.repeat(150000) }];
  const out = await run(input({ context: ctx }));
  assert.strictEqual(out.status, 'evaluated');
  assert.strictEqual(server.requests.length, 2);
  assert.ok(server.requests[1].bytes < server.requests[0].bytes * 0.8);
  assert.ok(server.requests[1].bytes / 3 <= C.LIMITS.long.total * 0.75);
});

test('the command: exit codes, --dry-run, stdin, and the key in no output', async () => {
  const spendLog = path.join(DIR, 'cli-spend.jsonl');
  const inPath = file('cli-input.json', input({ context: [{ name: 'own', kind: 'record', text: `has ${KEY}` }] }));
  const base = ['--caller', 'test', '--endpoint', server.url, '--spend-log', spendLog];
  const ok = await cli(['--in', inPath, ...base]);
  assert.strictEqual(ok.code, 0, ok.stderr);
  assert.strictEqual(JSON.parse(ok.stdout).status, 'evaluated');
  const piped = await cli(['--in', '-', ...base], JSON.stringify(input()));
  assert.strictEqual(piped.code, 0);
  server.reset();
  const plain = file('cli-plain.json', input());
  const dry = await cli(['--in', plain, ...base, '--dry-run'], undefined, {});
  assert.strictEqual(dry.code, 0, dry.stderr);
  const d = JSON.parse(dry.stdout);
  assert.strictEqual(d.status, 'dry-run');
  assert.strictEqual(d.request.model, 'jev-latest');
  assert.ok(d.estimate.inputTokens > 0 && d.estimate.costUsd > 0);
  assert.strictEqual(server.requests.length, 0);
  assert.strictEqual(fs.readFileSync(spendLog, 'utf8').trim().split('\n').length, 2, 'the dry run wrote nothing');
  const none = await cli(['--in', plain, ...base], undefined, {});
  assert.strictEqual(none.code, 3);
  assert.strictEqual(JSON.parse(none.stdout).reason, 'TYPESAFE_API_KEY is not set in this session');
  const bad = await cli(['--in', file('bad.json', { question: 'q', options: [] }), ...base]);
  assert.strictEqual(bad.code, 2);
  const noCaller = await cli(['--in', inPath]);
  assert.strictEqual(noCaller.code, 2);
  const notJson = path.join(DIR, 'notjson.json'); fs.writeFileSync(notJson, '{');
  assert.strictEqual((await cli(['--in', notJson, ...base])).code, 2);
  for (const r of [ok, piped, dry, none, bad, noCaller]) assert.ok(!(r.stdout + r.stderr).includes(KEY), 'the key in no output');
  assert.ok(!fs.readFileSync(spendLog, 'utf8').includes(KEY));
});

// ---- the spec's answer shapes -------------------------------------------------------------------
// The 200 examples of POST /v1/systemone in TypeSafe's OpenAPI spec, as it gives them.
const SPEC_EXAMPLES = {
  noul: { model: 'jev-latest', answers: { billing: { type: 'noul', noul: 0.98 } }, usage: { input_tokens: 120, output_tokens: 12 } },
  choice: { model: 'jev-latest', answers: { tone: { type: 'choice', choice: 'calm', confidence: 0.7, probabilities: { angry: 0.15, calm: 0.8, excited: 0.05 } } }, usage: { input_tokens: 120, output_tokens: 12 } },
  score: { model: 'jev-latest', answers: { urgency: { type: 'score', score: 1.7, confidence: 0.55, legend: { 0: 'Can wait', 1: 'Needs attention this week', 2: 'Needs attention today' }, probabilities: { 0: 0.1, 1: 0.1, 2: 0.8 } } }, usage: { input_tokens: 120, output_tokens: 12 } },
};

test("the examples are the spec's own", { skip: !SPEC && 'no --openapi given' }, () => {
  const ex = SPEC.paths['/v1/systemone'].post.responses['200'].content['application/json'].examples;
  for (const k of Object.keys(SPEC_EXAMPLES)) assert.deepStrictEqual(JSON.parse(JSON.stringify(SPEC_EXAMPLES[k])), ex[k].value, k);
});

test("a NoulAnswer, from the spec's example: its noul read; any other shape not", () => {
  assert.strictEqual(C.noulTrue(SPEC_EXAMPLES.noul.answers.billing), 0.98);
  assert.strictEqual(C.noulTrue({ type: 'noul', probability: 0.98 }), null);
  assert.strictEqual(C.noulTrue({ type: 'noul', probabilities: { true: 0.98 } }), null);
  assert.strictEqual(C.noulTrue({ type: 'choice', noul: 0.98 }), null, 'the type discriminates');
  assert.strictEqual(C.noulTrue({ type: 'noul', noul: 1.2 }), null);
});

test("a ChoiceAnswer, from the spec's example: its probabilities read by name", () => {
  assert.deepStrictEqual(C.choiceProbabilities(SPEC_EXAMPLES.choice.answers.tone), { angry: 0.15, calm: 0.8, excited: 0.05 });
  assert.strictEqual(C.choiceProbabilities({ type: 'noul', probabilities: { calm: 1 } }), null);
  assert.strictEqual(C.choiceProbabilities({ type: 'choice', choice: 'calm', confidence: 0.7 }), null);
});

test("a ScoreAnswer, from the spec's example: its score, within its levels", () => {
  const s = C.scoreOf(SPEC_EXAMPLES.score.answers.urgency, 3);
  assert.strictEqual(s.score, 1.7);
  assert.deepStrictEqual(s.levels, { 0: 0.1, 1: 0.1, 2: 0.8 });
  assert.strictEqual(C.scoreOf(SPEC_EXAMPLES.score.answers.urgency, 2), null, 'a score past the top level');
  assert.strictEqual(C.scoreOf({ type: 'noul', score: 1 }, 5), null);
});

test('an answer of the wrong type is unread, never taken for a number', async () => {
  server.reply = e => { const ok = server.ok(e); ok.body.answers.any_option_fits = { type: 'score', score: 4, confidence: 1, legend: {}, probabilities: {} }; return ok; };
  assert.deepStrictEqual(await run(input()), { status: 'none', reason: 'TypeSafe answered in a form the tool does not read: any_option_fits is not a noul answer' });
});

test("the request against the spec's SystemOneRequest and question schemas", { skip: !SPEC && 'no --openapi given' }, async () => {
  const sc = SPEC.components.schemas;
  // A combined option among the options, and the deciding-fact question in extra, built by the tool.
  const facts = [{ name: 'f1', fact: 'One.', source: 's' }, { name: 'f2', fact: 'Two.', source: 's' }];
  await run(input({ options: COMBINED, facts, extra: { deciding_fact: C.decidingFactQuestion(facts) } }));
  const body = server.requests[0].body;
  const req = sc.SystemOneRequest;
  for (const k of req.required) assert.ok(k in body, k);
  for (const k of Object.keys(body)) assert.ok(k in req.properties, `no field ${k} in SystemOneRequest`);
  assert.strictEqual(typeof body.model, 'string');
  assert.ok(body.state && typeof body.state === 'object');
  assert.ok(Object.keys(body.questions).length >= req.properties.questions.minProperties);
  const byType = sc.Question.discriminator.mapping;
  for (const [id, q] of Object.entries(body.questions)) {
    const schema = sc[byType[q.type].split('/').pop()];
    for (const k of schema.required) assert.ok(k in q, `${id} lacks ${k}`);
    for (const k of Object.keys(q)) assert.ok(k in schema.properties, `${id}: no field ${k} in ${schema.title}`);
    assert.strictEqual(typeof q.instructions, 'string');
    const crit = schema.properties.criteria;
    if (q.type === 'choice') {
      const n = Object.keys(q.criteria).length;
      assert.ok(n >= crit.minProperties && n <= crit.maxProperties, id);
      assert.ok(Object.values(q.criteria).every(v => typeof v === 'string'), id);
    } else if (q.type === 'noul') {
      const allowed = Object.keys(sc.NoulCriteria.properties);
      assert.ok(Object.keys(q.criteria).every(k => allowed.includes(k)), id);
      assert.ok(Object.values(q.criteria).every(v => typeof v === 'string'), id);
    } else if (q.type === 'score') {
      assert.ok(Array.isArray(q.criteria) && q.criteria.length >= crit.minItems && q.criteria.length <= crit.maxItems, id);
      assert.ok(q.criteria.every(v => typeof v === 'string'), id);
    } else assert.fail(`${id} has type ${q.type}`);
  }
  const params = SPEC.paths['/v1/systemone'].post.parameters.map(p => p.name);
  assert.ok(params.includes(C.LONG_CONTEXT_HEADER), 'the long-context header is one the spec names');
});

test("the fake answers in the spec's shapes, and the full reading of them", { skip: !SPEC && 'no --openapi given' }, async () => {
  const sc = SPEC.components.schemas;
  await run(input());
  const json = server.ok(server.requests[0]).body;
  for (const k of sc.SystemOneResponse.required) assert.ok(k in json, k);
  for (const k of sc.Usage.required) assert.ok(Number.isInteger(json.usage[k]), k);
  for (const [id, a] of Object.entries(json.answers)) {
    const schema = sc[sc.Answer.discriminator.mapping[a.type].split('/').pop()];
    assert.deepStrictEqual(Object.keys(a).sort(), [...schema.required].sort(), id);
  }
});

// ---- combined options and the deciding fact ---------------------------------------------------------
const COMBINED = [
  { name: 'keep_number', text: 'Keep the judged number' },
  { name: 'other_answer', text: 'Show no number at all' },
  { name: 'drop_badge', text: 'Drop the badge' },
  { name: 'keep_and_drop', text: 'a and c', combines: ['keep_number', 'drop_badge'] },
];

test('a combined option: the exclusive names, texts and criteria sent; the output under the caller\'s names', async () => {
  server.cfg = { pick: { right_option: 'keep_number_and_drop_badge_together', right_option_reversed: 'keep_number_and_drop_badge_together' },
    noul: { right_keep_number_and_drop_badge_together: 0.91 } };
  const out = await run(input({ options: COMBINED }));
  const { body, raw } = server.requests[0];
  assert.deepStrictEqual(body.state.options, {
    keep_number_alone: 'Keep the judged number, alone, without: Drop the badge',
    other_answer: 'Show no number at all',
    drop_badge_alone: 'Drop the badge, alone, without: Keep the judged number',
    keep_number_and_drop_badge_together: 'Together, all of these: Keep the judged number; Drop the badge',
  });
  assert.ok(!raw.includes('a and c') && !raw.includes('keep_and_drop'), 'the combined option\'s own text and name are not sent');
  assert.deepStrictEqual(body.questions.right_option.criteria, {
    keep_number_alone: '`options.keep_number_alone`, not `options.keep_number_and_drop_badge_together`',
    other_answer: '`options.other_answer`',
    drop_badge_alone: '`options.drop_badge_alone`, not `options.keep_number_and_drop_badge_together`',
    keep_number_and_drop_badge_together: '`options.keep_number_and_drop_badge_together`, not one of `options.keep_number_alone` and `options.drop_badge_alone` on its own',
  });
  assert.deepStrictEqual(Object.keys(body.questions.right_option_reversed.criteria), ['keep_number_and_drop_badge_together', 'drop_badge_alone', 'other_answer', 'keep_number_alone']);
  assert.strictEqual(body.questions.right_keep_number_alone.criteria.false,
    'The rules, documents, records and facts in this state call for another answer than `options.keep_number_alone`, `options.keep_number_and_drop_badge_together` among them.');
  assert.strictEqual(body.questions.right_keep_number_and_drop_badge_together.criteria.false,
    'The rules, documents, records and facts in this state call for another answer than `options.keep_number_and_drop_badge_together`, `options.keep_number_alone` or `options.drop_badge_alone` on its own among them.');
  assert.strictEqual(body.questions.right_other_answer.criteria.false,
    'The rules, documents, records and facts in this state call for another answer than `options.other_answer`.');
  assert.deepStrictEqual(body.questions.support_keep_number_and_drop_badge_together.criteria, C.WORDING.score('keep_number_and_drop_badge_together').criteria, 'the Score is unchanged');
  assert.deepStrictEqual(Object.keys(out.options), ['keep_number', 'other_answer', 'drop_badge', 'keep_and_drop']);
  assert.strictEqual(out.jevChoice, 'keep_and_drop');
  assert.deepStrictEqual(out.options.keep_and_drop.noul, { value: 0.91, letter: 'A' });
  assert.strictEqual(out.options.keep_number.choice.value, 0.06);
});

test('combined options sharing an option: "or" between them; names cut to 64 and made unique', () => {
  const long = 'a'.repeat(40); const longer = 'b'.repeat(40);
  const n = C.normalize(input({ options: [
    { name: 'x', text: 'X' }, { name: 'y', text: 'Y' }, { name: 'z', text: 'Z' },
    { name: 'xy', text: 'x and y', combines: ['x', 'y'] }, { name: 'xz', text: 'x and z', combines: ['x', 'z'] },
    { name: long, text: 'L' }, { name: longer, text: 'M' }, { name: 'lm', text: 'l and m', combines: [long, longer] },
    { name: 'y_alone', text: 'a plain option named like a sent one' },
  ] }));
  const sent = Object.fromEntries(n.sent.map(o => [o.caller, o]));
  assert.strictEqual(sent.x.text, 'X, alone, without: Y; Z');
  assert.strictEqual(sent.x.criterion, '`options.x_alone`, not `options.x_and_y_together` or `options.x_and_z_together`');
  assert.strictEqual(sent.x.falseEnds, ', `options.x_and_y_together` or `options.x_and_z_together` among them');
  assert.strictEqual(sent.y_alone.name, 'y_alone', 'a plain option keeps its name');
  assert.strictEqual(sent.y.name, 'y_alone_2', 'a sent name is made unique');
  assert.strictEqual(sent.lm.name.length, 64);
  assert.strictEqual(sent.lm.name, `${long}_and_${longer}_together`.slice(0, 64));
  for (const o of n.sent) assert.match(o.name, C.NAME_RE);
  assert.strictEqual(new Set(n.sent.map(o => o.name)).size, n.sent.length);
});

test('each malformed combines is exit 2', async () => {
  const base = [{ name: 'a', text: 'A' }, { name: 'b', text: 'B' }, { name: 'c', text: 'C' }];
  const cases = [
    [[...base, { name: 'd', text: 'd', combines: ['a'] }], /not a list of two or more option names/],
    [[...base, { name: 'd', text: 'd', combines: 'a, b' }], /not a list of two or more option names/],
    [[...base, { name: 'd', text: 'd', combines: ['a', 'a'] }], /names an option twice/],
    [[...base, { name: 'd', text: 'd', combines: ['a', 'd'] }], /names the option itself/],
    [[...base, { name: 'd', text: 'd', combines: ['a', 'q'] }], /names q, no option of the input/],
    [[...base, { name: 'd', text: 'd', combines: ['a', 'b'] }, { name: 'e', text: 'e', combines: ['a', 'd'] }], /names d, itself a combined option/],
    [[...base, { name: 'd', text: 'd', combines: ['a', 'b'] }, { name: 'e', text: 'e', combines: ['b', 'a'] }], /joins the same options as d/],
  ];
  for (const [options, re] of cases) assert.throws(() => C.normalize(input({ options })), re);
  const r = await cli(['--in', file('bad-combines.json', input({ options: cases[0][0] })), '--caller', 'test', '--endpoint', server.url, '--spend-log', log()]);
  assert.strictEqual(r.code, 2);
  assert.match(r.stderr, /combines is not a list/);
  assert.strictEqual(server.requests.length, 0);
});

test('the deciding-fact question: built by decidingFactQuestion, the entry the header writes, read back', async () => {
  const facts = [{ name: 'graphify_precedent', fact: 'One.', source: 's' }, { name: 'sync_leaves_out', fact: 'Two.', source: 's' }, { name: 'third', fact: 'Three.' }];
  assert.strictEqual(C.decidingFactQuestion(facts.slice(0, 1)), null);
  assert.strictEqual(C.decidingFactQuestion([]), null);
  const entry = C.decidingFactQuestion(facts);
  assert.deepStrictEqual(entry, {
    type: 'choice',
    instructions: 'Which fact in `facts`, were it otherwise, would most change the right answer to `question`?',
    criteria: { graphify_precedent: '`facts.graphify_precedent`', sync_leaves_out: '`facts.sync_leaves_out`', third: '`facts.third`' },
  });
  assert.strictEqual(entry.instructions, C.DECIDING_FACT);
  const header = fs.readFileSync(SCRIPT, 'utf8');
  assert.ok(header.includes(`"instructions": "${C.DECIDING_FACT}"`), 'the header writes the entry out');
  server.cfg = { pick: { deciding_fact: 'sync_leaves_out' } };
  const out = await run(input({ facts, extra: { deciding_fact: entry } }));
  assert.deepStrictEqual(server.requests[0].body.questions.deciding_fact, entry);
  assert.strictEqual(C.decidingFactPick(out, facts), 'sync_leaves_out');
  assert.strictEqual(C.decidingFactPick(out), 'sync_leaves_out');
  const tie = { extra: { deciding_fact: { type: 'choice', choice: 'third', confidence: 0.5, probabilities: { third: 0.5, graphify_precedent: 0.5 } } } };
  assert.strictEqual(C.decidingFactPick(tie, facts), 'graphify_precedent', 'on an exact tie, the first of the facts');
  assert.strictEqual(C.decidingFactPick({ extra: {} }, facts), null);
});
