#!/usr/bin/env node
// The team's confidence evaluation: Jev's reading of a recommendation on a question put at the team's
// console, built on the general tool, ~/.claude/tools/jev/confidence/confidence.js.
//
//   node evaluate.js --in <a file under ~/.claude/admin-team/work/confidence/>
//        --by <coordinator | the member's agent id> [--dry-run] [--ledger <path>] [--endpoint <url>]
//   node evaluate.js --in <file> --show [--ledger <path>]
//
// --dry-run gathers the context and prints each request the general tool would send, with its
// estimate and its fingerprint (below); it sends nothing and writes nothing. --show makes no call
// either: for each question it prints the line and the record of its latest evaluation while that
// evaluation is fresh, its fingerprint the one the input gives now, and else status "stale" or "none"
// with the reason. --ledger, --endpoint and --spend-log are for the tests only.
//
// Input: one question as put, or a list of at most five (more is exit 2, nothing sent; a question of
// several parts counts as one; --show takes any number). Each:
//   id                the question's log id (q-<n>), or for a member's own call its job's id
//   text              the question as put
//   blocks            what waits on the answer (not sent)
//   options           [{ key, name?, text, combines? }]: only the name and the text are sent, never the
//                     key. `combines`, on a combined option, is the keys it joins: two or more other
//                     options of the question, none combined itself, no two combined options joining
//                     the same keys; they are handed to the general tool as names.
//   recommended       the recommended option's key, required when the question has options (a combined
//                     option's key when the recommendation joins options; the key of the option it was
//                     added as when it is another answer altogether)
//   recommendedText   on a question with no options only: the recommendation, sent as a proposal of its
//                     own (its text the one thing evaluated, Noul and Score only)
//   recommender       its spoken name (Coordinator, Direction-manager, Archivist, ...)
//   changed           the question's `changed` the input was written from: the time a recheck last
//                     changed it in place, or null (or absent) when none has. Not sent and not in the
//                     fingerprint: `questions.js readiness` compares it with the question's own `changed`
//                     to tell an input written before the question last changed
//   changes           { text: the one thing that would change it, fact: the fact it turns on, or null }
//   facts             [{ name, fact, source }]
//   context           what the recommender names, most important first:
//                       R-<id>                    the rule, section or file, as rule-fetch.js prints it
//                       <path>                    a whole file (it may start ~/)
//                       <path>:<n>                in Markdown the section holding line n, else lines n-40 to n+40
//                       <path>:<a>-<b>            those lines
//                       <path>#<heading>          in a Markdown file, the section under that heading, to the next
//                                                 heading of the same or a higher level (the first, when two match)
//                       ledger:<id>               every ledger line whose id or question is <id> or starts <id>/,
//                                                 save this tool's own `confidence-evaluated` lines
//                       q-<n>, hook-<n>           that line of the question log or the hook log
//                       git:<checkout>@<ref>:<path>  a file as a branch holds it (git show, read-only)
//                     A credential-named path is not read; an item that cannot be read goes to `left`
//                     as "not found".
//   parts             a question of several parts: in place of options, recommended, recommendedText,
//                     changes, facts and context, a list of its parts, each { part, text, options,
//                     recommended, changes, facts, context } as above, its options keyed as put (1a, 1b).
//                     Each part is evaluated as a question of its own, one call each, its question the
//                     part's text and the question's own text sent first in its context, as a record
//                     named "the question as put". id and recommender are the question's.
//
// What it does, for each question or part: gathers the named context, then each rule the question's
// text, its options or its facts cite as R-<id> not already gathered; builds the general tool's input
// with the options by name, the facts and the context, and no recommender, recommended option or
// reasons; adds the general tool's deciding-fact question (`extra.deciding_fact`) when there are two
// facts or more; calls the general tool as caller `admin-team`; reads every option's readings by key,
// jevChoice and the fact Jev picked (with one fact, that fact; with none, no Jev line); and prints the
// line said at the console (the recommended option's readings; when Jev's Choice picks another option,
// that option's Choice, Noul and Score as Jev's pick; Triple A when Jev's pick has all three A, Gold
// Star when it is also the recommended option; the lines that would change it; --show says the same)
// and the record the Archivist writes (`recommendation.confidence`: by,
// evaluation, choice, noul, score, anyFits, jevChoice, options, changes, `options` and `jevChoice` null
// for a proposal of its own; or `noConfidence` with the reason; for a question of several parts,
// { parts: [{ part, option, ...that part's record }] }), appending its `confidence-evaluated` line to the
// ledger for each call TypeSafe answers. The ledger line's id is `<id>/confidence` (a part's
// `<id>/confidence/part-<part>`), then `/2`, `/3` for a second and third on one id; it holds names,
// paths and hashes, never the text sent. Its `input` is the evaluation's fingerprint: the SHA-256 of
// everything the general tool is given for the question or part (the question, the options by name,
// the facts, the context as gathered, whole, and the readings asked), with the recommended option's
// name. An evaluation is fresh while the input, read again, gives the same fingerprint. A line with no
// `input`, written before fingerprints, is fresh while its recommended option is the input's and every
// context item it sent was sent whole and still hashes the same, with none gathered now that it did not
// send.
//
// --show, for each question or part: the latest `confidence-evaluated` line on its id. None: status
// "none". Its `input` not the fingerprint now: status "stale", with `changed`, the context items whose
// text differs from what the line records as sent whole (an item sent cut counts as changed), and the
// reason. Else status "evaluated", with the line said and the record, rebuilt from that ledger line and
// the input as the call that wrote it built them.
//
// Output (stdout): one JSON object per question, { status, id, line, record, ledgerId } (for a question
// of several parts, ledgerIds and status "evaluated", "partial" or "none"; a list for a list), or with
// --dry-run { status: "dry-run", id, request, longContext, estimate, fingerprint, sent, left } (for
// parts, { status, id, parts: [{ part, request, ... }] }); with --show the same as a call's, or
// { status: "stale" | "none", id, reason, ledgerId, changed } (for parts, status "evaluated" only when
// every part is, else "stale" or "none", with `parts`: [{ part, status, reason, ledgerId, changed }]).
// Exit codes: 0 every question and part evaluated (or a dry run, or with --show every one fresh); 3 one
// or more with no number, or not fresh; 2 the input is malformed.

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const general = require(path.join(__dirname, '..', '..', 'tools', 'jev', 'confidence', 'confidence.js'));

const MAX_QUESTIONS = 5;
const CALLER = 'admin-team';
const READINGS = ['choice', 'noul', 'score', 'anyFits'];
const PROPOSAL_READINGS = ['noul', 'score'];
const TEAM_DIR = path.join(os.homedir(), '.claude', 'admin-team');
const READ_TIMEOUT_MS = 20000;
const AROUND = 40;
const ABOUT = 'These are records of the Spartan Labs software organization. One person, the user, decides its rules '
  + 'and design. An admin team of AI agents keeps its repositories and its direction documents and puts questions '
  + 'to the user at a console. Rules are cited as R-<id> (Name) and `rules` holds the text of each one cited. '
  + '`facts` were checked when the question was put. `documents` and `records` are the files and log entries the '
  + 'question turns on.';
const AS_PUT = 'the question as put';
const UNIT_FIELDS = ['options', 'recommended', 'recommendedText', 'changes', 'facts', 'context'];
const RULE_RE = /^R-\d+(?:-[A-Za-z]*\d+)*$/;
const CITED_RE = /\bR-\d+(?:-[A-Za-z]*\d+)*\b/g;

const { InputError, NAME_RE } = general;
const isText = v => typeof v === 'string' && v.trim() !== '';
const given = v => v !== undefined && v !== null;

/* ---- input -------------------------------------------------------------------------------------- */

// The combined options of a question or part, checked by key.
function checkCombines(options, at) {
  const byKey = new Map(options.map(o => [o.key, o]));
  const sets = new Map();
  for (const o of options) {
    if (!given(o.combines)) continue;
    const where = `${at}: option ${o.key} combines`;
    if (!Array.isArray(o.combines) || o.combines.length < 2 || !o.combines.every(isText)) throw new InputError(`${where} is not a list of two or more keys`);
    if (new Set(o.combines).size !== o.combines.length) throw new InputError(`${where} a key twice`);
    for (const k of o.combines) {
      if (k === o.key) throw new InputError(`${where} itself`);
      const j = byKey.get(k);
      if (!j) throw new InputError(`${where} ${k}, no option of the question`);
      if (given(j.combines)) throw new InputError(`${where} ${k}, itself a combined option`);
    }
    const set = [...o.combines].sort().join('\u0000');
    if (sets.has(set)) throw new InputError(`${where} the same options as ${sets.get(set)}`);
    sets.set(set, o.key);
  }
}

// A question's or a part's options, recommendation, changes, facts and context.
function validateUnit(u, at, inPart) {
  if (!Array.isArray(u.options)) throw new InputError(`${at}: options is not a list`);
  const keys = new Set();
  u.options.forEach((o, n) => {
    if (!o || !isText(o.key) || !isText(o.text)) throw new InputError(`${at}: options[${n}] has no key or text`);
    if (keys.has(o.key)) throw new InputError(`${at}: option key ${o.key} is given twice`);
    keys.add(o.key);
    if (given(o.name) && !NAME_RE.test(o.name)) throw new InputError(`${at}: options[${n}].name is not an identifier`);
  });
  checkCombines(u.options, at);
  if (u.options.length) {
    if (!given(u.recommended)) throw new InputError(`${at}: recommended is required on a question with options`);
    if (!keys.has(u.recommended)) throw new InputError(`${at}: recommended ${JSON.stringify(u.recommended)} is no option's key`);
    if (given(u.recommendedText)) throw new InputError(`${at}: recommendedText is for a question with no options only`);
  } else {
    if (inPart) throw new InputError(`${at}: a part has no options`);
    if (given(u.recommended)) throw new InputError(`${at}: recommended names an option on a question with none`);
    if (!isText(u.recommendedText)) throw new InputError(`${at}: recommendedText is required on a question with no options`);
  }
  if (!u.changes || !isText(u.changes.text)) throw new InputError(`${at}: changes.text is not a non-empty text`);
  const facts = u.facts || [];
  if (!Array.isArray(facts)) throw new InputError(`${at}: facts is not a list`);
  facts.forEach((f, n) => { if (!f || !NAME_RE.test(f.name || '') || !isText(f.fact)) throw new InputError(`${at}: facts[${n}] has no identifier name or no fact`); });
  const names = new Set(facts.map(f => f.name));
  if (given(u.changes.fact) && !names.has(u.changes.fact)) throw new InputError(`${at}: changes.fact ${JSON.stringify(u.changes.fact)} is no fact's name`);
  if (u.context !== undefined && (!Array.isArray(u.context) || !u.context.every(isText))) throw new InputError(`${at}: context is not a list of references`);
}

function validate(q, i) {
  const at = `question ${i + 1}`;
  if (!q || typeof q !== 'object' || Array.isArray(q)) throw new InputError(`${at} is not an object`);
  if (!isText(q.id)) throw new InputError(`${at}: id is not a non-empty text`);
  if (!isText(q.text)) throw new InputError(`${at}: text is not a non-empty text`);
  if (!isText(q.recommender)) throw new InputError(`${at}: recommender is not a non-empty text`);
  if (given(q.changed) && (!isText(q.changed) || Number.isNaN(Date.parse(q.changed)))) throw new InputError(`${at}: changed is neither null nor a time`);
  if (!given(q.parts)) { validateUnit(q, at, false); return; }
  if (!Array.isArray(q.parts) || !q.parts.length) throw new InputError(`${at}: parts is not a list of one or more`);
  const beside = UNIT_FIELDS.filter(k => given(q[k]));
  if (beside.length) throw new InputError(`${at}: a question of several parts gives ${beside.join(', ')} in its parts, not beside them`);
  const seen = new Set();
  q.parts.forEach((p, n) => {
    if (!p || typeof p !== 'object' || !isText(p.part)) throw new InputError(`${at}: parts[${n}] names no part`);
    if (seen.has(p.part)) throw new InputError(`${at}: part ${p.part} is given twice`);
    seen.add(p.part);
    if (!isText(p.text)) throw new InputError(`${at}, part ${p.part}: text is not a non-empty text`);
    validateUnit(p, `${at}, part ${p.part}`, true);
  });
}

/* ---- gathering the context ---------------------------------------------------------------------- */

function expand(p, home) { return p.startsWith('~/') ? path.join(home, p.slice(2)) : p; }

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => l.trim()).map(l => {
    try { return { raw: l, row: JSON.parse(l) }; } catch (e) { return { raw: l, row: null }; }
  });
}

// In Markdown, the section holding line n (from its heading to the next heading of the same or a higher
// level); else lines n-40 to n+40.
function around(lines, n, markdown) {
  const i = Math.min(Math.max(n, 1), lines.length) - 1;
  if (markdown) {
    let start = -1; let level = 0;
    for (let k = i; k >= 0; k--) { const m = /^(#{1,6})\s/.exec(lines[k]); if (m) { start = k; level = m[1].length; break; } }
    if (start >= 0) {
      let end = lines.length;
      for (let k = start + 1; k < lines.length; k++) { const m = /^(#{1,6})\s/.exec(lines[k]); if (m && m[1].length <= level) { end = k; break; } }
      return lines.slice(start, end).join('\n');
    }
  }
  return lines.slice(Math.max(0, i - AROUND), i + AROUND + 1).join('\n');
}

// The section under the heading `name`: from that heading to the next of the same or a higher level.
function section(lines, name) {
  const at = lines.findIndex(l => { const m = /^#{1,6}\s+(.+?)\s*$/.exec(l); return m && m[1] === name; });
  if (at < 0) return null;
  const level = /^(#{1,6})/.exec(lines[at])[1].length;
  let end = lines.length;
  for (let k = at + 1; k < lines.length; k++) { const m = /^(#{1,6})\s/.exec(lines[k]); if (m && m[1].length <= level) { end = k; break; } }
  return lines.slice(at, end).join('\n');
}

function readPath(ref, home) {
  const h = /^(.+\.(?:md|markdown))#(.+)$/i.exec(ref);
  if (h) {
    const file = expand(h[1], home);
    if (general.credentialNamed(file)) return { why: 'named like a credential' };
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return { why: 'not found' };
    const text = section(fs.readFileSync(file, 'utf8').split(/\r?\n/), h[2].trim());
    return text === null ? { why: 'not found' } : { text };
  }
  const m = /^(.+?):(\d+)(?:-(\d+))?$/.exec(ref);
  const file = expand(m && m[1].length > 1 ? m[1] : ref, home);
  const lineRef = m && m[1].length > 1;
  if (general.credentialNamed(file)) return { why: 'named like a credential' };
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return { why: 'not found' };
  const text = fs.readFileSync(file, 'utf8');
  if (!lineRef) return { text };
  const lines = text.split(/\r?\n/);
  if (m[3]) return { text: lines.slice(Number(m[2]) - 1, Number(m[3])).join('\n') };
  return { text: around(lines, Number(m[2]), /\.(md|markdown)$/i.test(file)) };
}

function readRule(ref, ruleFetch) {
  if (!ruleFetch || !fs.existsSync(ruleFetch)) return { why: 'not found (rule-fetch.js is not reachable)' };
  try {
    const text = execFileSync(process.execPath, [ruleFetch, ref], { encoding: 'utf8', timeout: READ_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] });
    if (!text.trim()) return { why: 'not found' };
    const head = /^#{1,6}\s+(.+?)\s*$/m.exec(text);
    return { text, name: head ? `${ref} (${head[1]})` : ref };
  } catch (e) { return { why: 'not found' }; }
}

function readGit(ref) {
  const m = /^git:(.+)@([^@:]+):(.+)$/.exec(ref);
  if (!m) return { why: 'not found' };
  const [, checkout, branch, file] = m;
  if (general.credentialNamed(file)) return { why: 'named like a credential' };
  try {
    return { text: execFileSync('git', ['-C', checkout, 'show', `${branch}:${file}`], { encoding: 'utf8', timeout: READ_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (e) { return { why: 'not found' }; }
}

function gatherOne(ref, o) {
  if (RULE_RE.test(ref)) return { kind: 'rule', ...readRule(ref, o.ruleFetch) };
  let m;
  if ((m = /^ledger:(.+)$/.exec(ref))) {
    const id = m[1];
    const hits = readJsonl(o.ledger).filter(({ row }) => row && row.event !== 'confidence-evaluated'
      && [row.id, row.question].some(v => typeof v === 'string' && (v === id || v.startsWith(`${id}/`))));
    return hits.length ? { kind: 'record', text: hits.map(h => h.raw).join('\n') } : { kind: 'record', why: 'not found' };
  }
  if ((m = /^(q|hook)-\d+$/.exec(ref))) {
    const file = path.join(o.teamDir, m[1] === 'q' ? 'questions.jsonl' : 'hooks.jsonl');
    const hits = readJsonl(file).filter(({ row }) => row && row.id === ref);
    return hits.length ? { kind: 'record', text: hits[hits.length - 1].raw } : { kind: 'record', why: 'not found' };
  }
  if (ref.startsWith('git:')) return { kind: 'document', ...readGit(ref) };
  return { kind: 'document', ...readPath(ref, o.home) };
}

// The context to send for a question or part `u` of question `q`, the items left out and each sent
// name's reference. A part's context starts with the question as put.
function gather(u, q, o) {
  const refs = [...(u.context || [])];
  const texts = [q.text, u.text || '', ...u.options.map(x => x.text), u.recommendedText || '', ...(u.facts || []).map(f => f.fact)];
  for (const r of texts.join('\n').match(CITED_RE) || []) if (!refs.includes(r)) refs.push(r);
  const context = []; const left = []; const refOf = {};
  if (u !== q) { context.push({ name: AS_PUT, kind: 'record', text: q.text }); refOf[AS_PUT] = AS_PUT; }
  for (const ref of refs) {
    const g = gatherOne(ref, o);
    if (g.why) { left.push({ item: ref, why: g.why }); continue; }
    const name = g.name || ref;
    refOf[name] = ref;
    context.push({ name, kind: g.kind, text: g.text });
  }
  return { context, left, refOf };
}

/* ---- the general tool's input ------------------------------------------------------------------- */

function optionsOf(u) {
  if (!u.options.length) {
    const name = general.nameFrom(u.recommendedText);
    return { options: [{ name, text: u.recommendedText }], recommended: name, proposal: true, keys: {} };
  }
  const taken = new Set(u.options.filter(x => x.name).map(x => x.name));
  const options = u.options.map(x => ({ key: x.key, name: x.name || general.nameFrom(x.text, taken), text: x.text, combines: x.combines }));
  const nameOf = new Map(options.map(x => [x.key, x.name]));
  return {
    options: options.map(({ name, text, combines }) => (given(combines) ? { name, text, combines: combines.map(k => nameOf.get(k)) } : { name, text })),
    recommended: nameOf.get(u.recommended),
    proposal: false,
    keys: Object.fromEntries(options.map(x => [x.name, x.key])),
  };
}

function inputOf(question, u, opts, context) {
  const facts = (u.facts || []).map(f => ({ name: f.name, fact: f.fact, source: f.source }));
  const input = {
    about: ABOUT, question, options: opts.options, facts, context,
    readings: opts.options.length < 2 ? PROPOSAL_READINGS : READINGS,
  };
  const deciding = general.decidingFactQuestion(facts);
  if (deciding) input.extra = { deciding_fact: deciding };
  return input;
}

/* ---- the fingerprint ---------------------------------------------------------------------------- */

const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// An evaluation's fingerprint: what the general tool is given for it, with the recommended option's name.
function fingerprint(input, recommended) { return sha256(JSON.stringify({ input, recommended })); }

/* ---- the line, the record and the ledger line --------------------------------------------------- */

const two = v => v.toFixed(2);

function decidingFact(u, out) {
  const facts = u.facts || [];
  if (facts.length === 1) return facts[0].name;
  return general.decidingFactPick(out, facts);
}

function changesOf(u, recommender, picked) {
  const mine = { text: u.changes.text, by: [recommender] };
  if (!picked) return [mine];
  if (u.changes.fact === picked) return [{ text: u.changes.text, by: [recommender, 'Jev'] }];
  return [mine, { text: u.facts.find(f => f.name === picked).fact, by: ['Jev'] }];
}

// What the line says beside the recommendation's readings, all read from the one call's readings of every option:
// Jev's pick, the readings of the option Jev's Choice picks when it is not the recommended one (null when it is,
// or with no Choice); and the marks, Triple A when Jev's pick has its Choice, its Noul and its Score all A, Gold
// Star when that option is also the recommended one. `options` holds a value or a reading for each, by name.
const valueOf = r => (r && typeof r === 'object' ? r.value : r);
function pickOf(options, jevChoice, recommended, keyOf) {
  const v = jevChoice ? options[jevChoice] : null;
  const tripleA = !!v && ['choice', 'noul', 'score'].every(k => given(valueOf(v[k])) && valueOf(v[k]) >= 0.9);
  const same = jevChoice === recommended;
  const jevPick = v && !same ? { option: keyOf(jevChoice), choice: reading(valueOf(v.choice)), noul: reading(valueOf(v.noul)), score: reading(valueOf(v.score)) } : null;
  return { jevPick, tripleA, goldStar: tripleA && same };
}

function shownLine(model, readings, changes, pick = {}) {
  const parts = [];
  const c = readings.choice;
  if (c) parts.push(`Choice ${c.letter} ${two(c.value)} (${two(c.forward)} and ${two(c.reversed)} reversed)`);
  if (readings.noul) parts.push(`Noul ${readings.noul.letter} ${two(readings.noul.value)}`);
  if (readings.score) parts.push(`Score ${readings.score.letter} ${two(readings.score.value)}`);
  let first = `Confidence (${model}): ${parts.join(', ')}`;
  if (readings.anyFits) first += `; any option fits: ${readings.anyFits.letter} ${two(readings.anyFits.value)}`;
  const said = [`${first}.`];
  const j = pick.jevPick;
  if (j) said.push(`Jev's pick, ${j.option}: ${[['Choice', j.choice], ['Noul', j.noul], ['Score', j.score]].filter(([, r]) => r).map(([n, r]) => `${n} ${r.letter} ${two(r.value)}`).join(', ')}.`);
  if (pick.goldStar) said.push('Gold Star: Triple A (Choice, Noul and Score all A) on the recommended option.');
  else if (pick.tripleA) said.push(`Triple A: Choice, Noul and Score all A on Jev's pick${j ? `, ${j.option}` : ''}.`);
  return [...said, ...changes.map(l => `Would change it (${l.by.join(', ')}): ${l.text}`)].join('\n');
}

// The next free ledger id on `base`: base itself, then base/2, base/3.
function nextLedgerId(ledger, base) {
  const n = readJsonl(ledger).filter(({ row }) => row && row.event === 'confidence-evaluated' && typeof row.id === 'string'
    && (row.id === base || (row.id.startsWith(`${base}/`) && /^\d+$/.test(row.id.slice(base.length + 1))))).length;
  return n === 0 ? base : `${base}/${n + 1}`;
}

// One call of the general tool for a question, or for one part of it.
async function evaluateUnit(u, q, o, ledgerBase) {
  const g = gather(u, q, o);
  const opts = optionsOf(u);
  const input = inputOf(u === q ? q.text : u.text, u, opts, g.context);
  const fp = fingerprint(input, opts.recommended);
  const out = await general.evaluate(input, {
    caller: CALLER, dryRun: o.dryRun, spendLog: o.spendLog, endpoint: o.endpoint, env: o.env, now: o.now,
  });
  const ref = x => ({ ...x, item: g.refOf[x.item] || x.item });
  if (out.status === 'dry-run') {
    return { status: 'dry-run', request: out.request, longContext: out.longContext, estimate: out.estimate, fingerprint: fp, sent: out.sent.map(ref), left: [...g.left, ...out.left.map(ref)] };
  }
  if (out.status !== 'evaluated') return { status: 'none', line: `Confidence: none, ${out.reason}.`, record: { noConfidence: out.reason } };
  const mine = out.options[opts.recommended];
  const brief = r => (r ? { value: r.value, letter: r.letter } : null);
  const readings = { choice: mine.choice || null, noul: mine.noul || null, score: brief(mine.score), anyFits: out.anyFits || null };
  const picked = decidingFact(u, out);
  const changes = changesOf(u, q.recommender, picked);
  const ledgerId = nextLedgerId(o.ledger, ledgerBase);
  const line = {
    ts: (o.now ? o.now() : new Date()).toISOString(), event: 'confidence-evaluated', id: ledgerId, by: `evaluate.js, run by ${o.by}`,
    model: out.model, longContext: out.longContext, inputTokens: out.inputTokens, bytes: out.bytes, costUsd: out.costUsd, monthUsd: out.monthUsd,
    recommended: opts.recommended, readings,
    options: Object.fromEntries(Object.entries(out.options).map(([k, v]) => [k, { choice: v.choice ? v.choice.value : null, noul: v.noul ? v.noul.value : null, score: v.score ? v.score.value : null }])),
    jevChoice: out.jevChoice, decidingFact: picked, changesAgree: picked ? u.changes.fact === picked : null,
    input: fp, sent: out.sent.map(ref), left: [...g.left, ...out.left.map(ref)],
  };
  fs.appendFileSync(o.ledger, `${JSON.stringify(line)}\n`);
  const keyOf = name => (opts.keys[name] !== undefined ? opts.keys[name] : null);
  const pick = opts.proposal ? {} : pickOf(out.options, out.jevChoice, opts.recommended, keyOf);
  const record = {
    by: out.model, evaluation: ledgerId, ...readings,
    jevChoice: out.jevChoice ? keyOf(out.jevChoice) : null,
    options: opts.proposal ? null : opts.options.map(({ name }) => {
      const v = out.options[name];
      return { option: keyOf(name), choice: brief(v.choice), noul: brief(v.noul), score: brief(v.score) };
    }),
    changes,
  };
  return { status: 'evaluated', ledgerId, line: shownLine(out.model, readings, changes, pick), record };
}

async function evaluateOne(q, o) {
  if (!given(q.parts)) {
    const r = await evaluateUnit(q, q, o, `${q.id}/confidence`);
    return { status: r.status, id: q.id, ...r };
  }
  const results = [];
  for (const p of q.parts) results.push({ p, r: await evaluateUnit(p, q, o, `${q.id}/confidence/part-${p.part}`) });
  if (o.dryRun) return { status: 'dry-run', id: q.id, parts: results.map(({ p, r }) => { const { status, ...rest } = r; return { part: p.part, ...rest }; }) };
  const got = results.filter(({ r }) => r.status === 'evaluated').length;
  return {
    status: got === results.length ? 'evaluated' : got ? 'partial' : 'none',
    id: q.id,
    ledgerIds: results.filter(({ r }) => r.ledgerId).map(({ r }) => r.ledgerId),
    line: results.map(({ p, r }) => `Part ${p.part}:\n${r.line}`).join('\n'),
    record: { parts: results.map(({ p, r }) => ({ part: p.part, option: p.recommended, ...r.record })) },
  };
}

// opts: by (required), dryRun, ledger, endpoint, spendLog, teamDir, home, ruleFetch, env, now.
async function evaluateQuestions(input, opts = {}) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) throw new InputError('the input holds no question');
  if (list.length > MAX_QUESTIONS) throw new InputError(`${list.length} questions given; at most ${MAX_QUESTIONS} are evaluated at once`);
  if (!isText(opts.by)) throw new InputError('--by is not given');
  list.forEach(validate);
  const teamDir = opts.teamDir || TEAM_DIR;
  const o = {
    ...opts,
    teamDir,
    home: opts.home || os.homedir(),
    ledger: opts.ledger || path.join(teamDir, 'ledger.jsonl'),
    ruleFetch: opts.ruleFetch !== undefined ? opts.ruleFetch
      : (process.env.SPARTAN_ORG_POLICIES ? path.join(process.env.SPARTAN_ORG_POLICIES, 'scripts', 'rule-fetch.js') : null),
  };
  const results = [];
  for (const q of list) results.push(await evaluateOne(q, o));
  return Array.isArray(input) ? results : results[0];
}

/* ---- --show: the latest evaluation, while it is fresh ------------------------------------------- */

const letterOf = v => (v >= 0.9 ? 'A' : v >= 0.8 ? 'B' : v >= 0.7 ? 'C' : v >= 0.6 ? 'D' : 'F');
const reading = v => (given(v) ? { value: v, letter: letterOf(v) } : null);

// The latest `confidence-evaluated` line on `base` (base itself, then base/2, base/3), or null.
function latestLine(rows, base) {
  let best = null; let bestN = 0;
  for (const { row } of rows) {
    if (!row || row.event !== 'confidence-evaluated' || typeof row.id !== 'string') continue;
    const rest = row.id.startsWith(`${base}/`) ? row.id.slice(base.length + 1) : null;
    const n = row.id === base ? 1 : rest !== null && /^\d+$/.test(rest) ? Number(rest) : 0;
    if (n && n >= bestN) { best = row; bestN = n; }
  }
  return best;
}

// One question or part, read against its latest ledger line.
function showUnit(u, q, o, base, rows) {
  const g = gather(u, q, o);
  const opts = optionsOf(u);
  const fp = fingerprint(inputOf(u === q ? q.text : u.text, u, opts, g.context), opts.recommended);
  const line = latestLine(rows, base);
  if (!line) return { status: 'none', reason: 'not evaluated', ledgerId: null, changed: [] };
  const now = new Map(g.context.map(c => [g.refOf[c.name] || c.name, sha256(c.text)]));
  const sent = line.sent || [];
  const then = new Map(sent.filter(s => s.as === 'whole').map(s => [s.item, s.sha256]));
  const items = [...new Set([...now.keys(), ...sent.map(s => s.item)])];
  const changed = items.filter(k => now.get(k) !== then.get(k));
  const fresh = line.input ? line.input === fp : !changed.length && line.recommended === opts.recommended;
  if (!fresh) {
    const reason = changed.length ? 'its context has changed'
      : line.input ? 'its question, options, facts or recommendation have changed'
        : 'its recommendation has changed';
    return { status: 'stale', reason, ledgerId: line.id, changed };
  }
  const keyOf = name => (opts.keys[name] !== undefined ? opts.keys[name] : null);
  const readings = line.readings;
  const changes = changesOf(u, q.recommender, line.decidingFact || null);
  const record = {
    by: line.model, evaluation: line.id, ...readings,
    jevChoice: line.jevChoice ? keyOf(line.jevChoice) : null,
    options: opts.proposal ? null : opts.options.map(({ name }) => {
      const v = (line.options || {})[name] || {};
      return { option: keyOf(name), choice: reading(v.choice), noul: reading(v.noul), score: reading(v.score) };
    }),
    changes,
  };
  const pick = opts.proposal ? {} : pickOf(line.options || {}, line.jevChoice || null, opts.recommended, keyOf);
  return { status: 'evaluated', ledgerId: line.id, line: shownLine(line.model, readings, changes, pick), record };
}

function showOne(q, o, rows) {
  if (!given(q.parts)) {
    const r = showUnit(q, q, o, `${q.id}/confidence`, rows);
    return { status: r.status, id: q.id, ...r };
  }
  const results = q.parts.map(p => ({ p, r: showUnit(p, q, o, `${q.id}/confidence/part-${p.part}`, rows) }));
  const fresh = results.every(({ r }) => r.status === 'evaluated');
  if (!fresh) {
    return {
      status: results.some(({ r }) => r.status === 'stale') ? 'stale' : 'none',
      id: q.id,
      parts: results.map(({ p, r }) => ({ part: p.part, status: r.status, reason: r.reason || null, ledgerId: r.ledgerId, changed: r.changed || [] })),
    };
  }
  return {
    status: 'evaluated',
    id: q.id,
    ledgerIds: results.map(({ r }) => r.ledgerId),
    line: results.map(({ p, r }) => `Part ${p.part}:\n${r.line}`).join('\n'),
    record: { parts: results.map(({ p, r }) => ({ part: p.part, option: p.recommended, ...r.record })) },
  };
}

// opts: ledger, teamDir, home, ruleFetch. Makes no call and writes nothing.
function showQuestions(input, opts = {}) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) throw new InputError('the input holds no question');
  list.forEach(validate);
  const teamDir = opts.teamDir || TEAM_DIR;
  const o = {
    ...opts,
    teamDir,
    home: opts.home || os.homedir(),
    ledger: opts.ledger || path.join(teamDir, 'ledger.jsonl'),
    ruleFetch: opts.ruleFetch !== undefined ? opts.ruleFetch
      : (process.env.SPARTAN_ORG_POLICIES ? path.join(process.env.SPARTAN_ORG_POLICIES, 'scripts', 'rule-fetch.js') : null),
  };
  const rows = readJsonl(o.ledger);
  const results = list.map(q => showOne(q, o, rows));
  return Array.isArray(input) ? results : results[0];
}

/* ---- the command -------------------------------------------------------------------------------- */

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
}

async function main(argv) {
  try {
    const inPath = arg(argv, '--in');
    if (!inPath) throw new InputError('--in is not given');
    let input;
    try { input = JSON.parse(fs.readFileSync(inPath, 'utf8')); } catch (e) { throw new InputError(`the input cannot be read as JSON: ${e.message}`); }
    if (argv.includes('--show')) {
      const shown = showQuestions(input, { ledger: arg(argv, '--ledger') });
      process.stdout.write(`${JSON.stringify(shown, null, 2)}\n`);
      return [].concat(shown).some(r => r.status !== 'evaluated') ? 3 : 0;
    }
    const out = await evaluateQuestions(input, {
      by: arg(argv, '--by'), dryRun: argv.includes('--dry-run'), ledger: arg(argv, '--ledger'),
      endpoint: arg(argv, '--endpoint'), spendLog: arg(argv, '--spend-log'),
    });
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return [].concat(out).some(r => r.status !== 'evaluated' && r.status !== 'dry-run') ? 3 : 0;
  } catch (e) {
    if (e instanceof InputError) {
      process.stderr.write(`evaluate.js: ${e.message}\nusage: evaluate.js --in <file> --by <coordinator | agent id> [--dry-run] | --in <file> --show\n`);
      return 2;
    }
    throw e;
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => { process.stderr.write(`evaluate.js: ${e.message}\n`); process.exitCode = 2; });
}

module.exports = {
  evaluateQuestions, showQuestions, validate, fingerprint, gather, gatherOne, shownLine, nextLedgerId, latestLine,
  MAX_QUESTIONS, ABOUT, AS_PUT,
};
