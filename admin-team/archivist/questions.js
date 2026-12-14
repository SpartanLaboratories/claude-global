#!/usr/bin/env node
// The question log's reader. It reads questions.jsonl (and, for `check`, the
// ledger and the files the premises name) and writes nothing.
//
//   node questions.js queue    [--log <path>] [--json]   open questions in blocking order, each one that
//                                                        cannot be answered as written marked incomplete
//   node questions.js waiting  [--log <path>]            the same as JSON, less the incomplete ones, for
//                                                        state.json's waitingOnUser
//   node questions.js check    [--log <path>] [--ledger <path>] [--id q-<n>] [--json]
//                                                        premises read again, ledger events that may answer,
//                                                        what the question lacks to be answered as written
//   node questions.js stats    [--log <path>]            counts by status
//   node questions.js validate [--log <path>]            every line parses and has the record's keys,
//                                                        each combined option joins options of the question,
//                                                        a recommendation's confidence, or the reason
//                                                        it has none, is well formed, `changed`,
//                                                        where a line has it, is null or a time,
//                                                        `addedRecommendations`, where a line has it,
//                                                        is a list of {option, why, by}, `byDesign`,
//                                                        where a line has it, gives a reason, and
//                                                        `category`, where a line has it, is a name; a
//                                                        warning for each open question that cannot be
//                                                        answered as written
//   node questions.js readiness [--log <path>] [--ledger <path>] [--work <dir>] [--evaluate <path>]
//                              [--rules <path>] [--claude <dir>] [--policies <dir>] [--agenda <path>] [--json]
//                                                        each open question's readiness, in blocking order,
//                                                        with its place, its step in the console agenda and
//                                                        what the window wants next
//
// The record, the blocking order and the readiness are defined in the
// Archivist's brief (its section The questions). Paths default to
// ~/.claude/admin-team/; a path in a premise may start with `~/`.
//
// Answerable as written (the brief's The questions, Answerable as written): an
// open question has a text and, with options, a recommendation of one of them
// that names who gives it (`by`), or the record that none was given (`option`
// null, `why` saying so, `by` who gave none); with no options, a proposal
// (`option` null, its text in `why`, `by` who gives it). An entry with a
// `byDesign` reason is left out of the test. Whether the text's first line reads
// as the question is the Archivist's judgement and is not tested here: a last
// check that found the question incomplete (`checked.result` `incomplete`)
// stands for what it found. `validate` warns of what an open entry lacks and
// still exits 0 for it: an entry waiting on its completion is a state the log
// may be in.
//
// readiness: each open question, in blocking order, is
//   unchecked        never checked; or since its last check a premise's check reads
//                    otherwise than its `as`, the ledger records an event that may
//                    answer it, or a request it holds has ended
//   valid            none of these: its last check holds, or changed it in place
//   context-prepped  valid, and its evaluation input, <work>/<id>.json (--work defaults
//                    to ~/.claude/admin-team/work/confidence), is well formed as
//                    evaluate.js validates it and records the `changed` it was
//                    written from, the question's own (both null or absent alike)
//   evaluated        context-prepped, and its latest evaluation, or each of its parts',
//                    is fresh as `evaluate.js --show` reads it (--evaluate names
//                    evaluate.js, default ../confidence/evaluate.js beside this folder)
// A question with no recommendation, or with options and the record that none
// was given, has nothing to evaluate: valid is its last state.
// The window is the console agenda's (the team's brief, The window), as
// agenda.js `windowOf` gives it from the log, the ledger and the hooks
// (hooks.jsonl beside the log; --agenda names agenda.js, default
// ~/.claude/admin-team/agenda.js): every open blocking question and the questions
// of the agenda's next step that has questions want to be evaluated, the
// questions of the step after it that has questions to be context-prepped,
// each answerable as written, and `step` names where the agenda puts each
// question of its cycle (`blocking`, 1, 2 or 3; null for the rest). `next`, for
// a question in the window that is short of what it wants, with `to`, whom it
// goes to:
//   recheck   unchecked (the archivist)
//   complete  it cannot be answered as written (the archivist; once its last
//             check reads incomplete, the member that posed it, `by`)
//   prep      valid, no input or a malformed one (the member that posed it, `by`)
//   fix       its input names rule text by a file and line, a file the rule
//             registers list (--rules, G's, default ~/.claude/admin-team/rule-files.json,
//             read under --claude, default ~/.claude, and under the organization
//             checkout's claude/; and S, P and D's, the checkout's own
//             rule-files.json; --policies, default $SPARTAN_ORG_POLICIES); or,
//             wanted evaluated, its evaluation is stale with a line reference
//             among what changed (the member that posed it)
//   evaluate  wanted evaluated, its evaluation missing or stale otherwise (the
//             coordinator)
// Each question names its poser and its recommender (the recommendation's `by`). When
// the agenda's next question (the window's `head`, marked `head`) wants something,
// `meanwhile` names the first question of its step, or of the blocking
// questions, tied with it in the blocking order (the same pin and urgency,
// neither holding anything up) that is ready, answerable as written and
// evaluated or with nothing to evaluate, and waits behind no open question;
// else null.
// Exit codes: 0 clean, 1 findings (an invalid line, a cycle, a dangling
// `blockedBy`, a premise that reads otherwise, for `check` a question that
// cannot be answered as written, for readiness a question in the window that
// wants something), 2 usage or read error.

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const STATUSES = ['open', 'answered', 'withdrawn', 'superseded', 'hooked'];
const KEYS = ['id', 'ts', 'by', 'lane', 'ledgerId', 'about', 'text', 'options', 'recommendation', 'blocks',
  'blockedBy', 'urgency', 'pin', 'premises', 'asked', 'putOff', 'status', 'answer', 'checked', 'note'];
const LEVELS = ['high', 'medium', 'low'];

const READINGS = ['choice', 'noul', 'score', 'anyFits'];

// The level a judged confidence's value falls in: high 0.80 to 1.00, medium 0.50 to 0.79, low below 0.50.
function band(v) { return v >= 0.8 ? 'high' : v >= 0.5 ? 'medium' : 'low'; }

// The letter an evaluated reading's value falls in: A 0.90 and up, B 0.80 to 0.89, C 0.70 to 0.79,
// D 0.60 to 0.69, F below 0.60.
function letter(v) { return v >= 0.9 ? 'A' : v >= 0.8 ? 'B' : v >= 0.7 ? 'C' : v >= 0.6 ? 'D' : 'F'; }

function isUnit(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1; }
function isText(v) { return typeof v === 'string' && v.trim() !== ''; }

// What is wrong with one entry of an evaluated confidence's `options`, `{option, choice, noul, score}`,
// `option` its key and each reading `null` exactly when the recommendation's own is, else `{value, letter}`.
function optionProblems(n, o, c) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return [`confidence options ${n} is not an object`];
  if (!isText(o.option)) return [`confidence options ${n} names no option`];
  const out = [];
  const key = o.option;
  for (const k of ['choice', 'noul', 'score']) {
    const r = o[k];
    if (r === null || r === undefined) {
      if (c[k]) out.push(`confidence options ${key} has no ${k}, which the recommendation has`);
      continue;
    }
    if (!c[k]) { out.push(`confidence options ${key} has a ${k}, which the recommendation has not`); continue; }
    if (typeof r !== 'object' || Array.isArray(r)) { out.push(`confidence options ${key} ${k} is not an object or null`); continue; }
    if (!isUnit(r.value)) out.push(`confidence options ${key} ${k} value ${JSON.stringify(r.value)} is not a number from 0 to 1`);
    else if (r.letter !== letter(r.value)) out.push(`confidence options ${key} ${k} letter ${JSON.stringify(r.letter)} does not match value ${r.value} (${letter(r.value)})`);
  }
  return out;
}

// What is wrong with an evaluated confidence's `options` and `jevChoice`; `option` is the recommended key
// and `keys` the question's option keys. `options` is `null` for a proposal of its own, on a question with
// no options, with `jevChoice` `null`; else a list of each option's readings, each option once, the
// recommended option among them and its readings the same as the confidence's own. `jevChoice` is the key
// with the highest Choice, `null` when no Choice was asked.
function jevChoiceProblems(c, option, keys) {
  const out = [];
  if (!('options' in c)) return ['confidence options is missing'];
  if (!('jevChoice' in c)) out.push('confidence jevChoice is missing');
  const list = c.options;
  if (list === null) {
    if (c.jevChoice !== null && c.jevChoice !== undefined) out.push('confidence jevChoice is set with no options');
    if (keys.length) out.push('confidence options is null on a question with options');
    return out;
  }
  if (!Array.isArray(list) || !list.length) return [...out, 'confidence options is not a list of options or null'];
  const by = new Map();
  list.forEach((o, n) => {
    const problems = optionProblems(n + 1, o, c);
    out.push(...problems);
    if (!o || typeof o !== 'object' || !isText(o.option)) return;
    if (by.has(o.option)) out.push(`confidence options ${o.option} is listed twice`);
    else by.set(o.option, o);
    if (keys.length && !keys.includes(o.option)) out.push(`confidence options ${o.option} is no option of the question`);
  });
  const mine = by.get(option);
  if (option && !mine) out.push(`confidence options holds no readings of the recommended option ${option}`);
  if (mine) {
    for (const k of ['choice', 'noul', 'score']) {
      if (c[k] && mine[k] && c[k].value !== mine[k].value) out.push(`confidence ${k} ${c[k].value} is not options ${option}'s ${mine[k].value}`);
    }
  }
  if (!c.choice) {
    if (c.jevChoice !== null && c.jevChoice !== undefined) out.push('confidence jevChoice is set with no Choice asked');
  } else if (!by.has(c.jevChoice)) {
    out.push(`confidence jevChoice ${JSON.stringify(c.jevChoice)} is no option of its options`);
  } else {
    const top = by.get(c.jevChoice).choice;
    const beaten = [...by.values()].find(o => o.option !== c.jevChoice && o.choice && top && o.choice.value > top.value);
    if (beaten) out.push(`confidence jevChoice ${c.jevChoice} has a lower Choice than ${beaten.option}`);
  }
  return out;
}

// What is wrong with an evaluated confidence, `{by, evaluation, choice, noul, score, anyFits, jevChoice,
// options, changes}`; none when it is well formed. Each reading is `null` or `{value, letter}`, `choice`
// also with `forward` and `reversed`; at least one of `choice`, `noul` and `score` is asked. `jevChoice`
// and `options` are checked by jevChoiceProblems. `changes` is one or two `{text, by}`, `by` the names the line is tagged with.
function evaluatedProblems(c, option, keys) {
  const out = [];
  if (!isText(c.by)) out.push('confidence by is not a non-empty text naming its model');
  if (!isText(c.evaluation)) out.push('confidence evaluation is not a non-empty text');
  for (const k of READINGS) {
    if (!(k in c)) { out.push(`confidence ${k} is missing`); continue; }
    const r = c[k];
    if (r === null) continue;
    if (!r || typeof r !== 'object' || Array.isArray(r)) { out.push(`confidence ${k} is not an object or null`); continue; }
    if (!isUnit(r.value)) out.push(`confidence ${k} value ${JSON.stringify(r.value)} is not a number from 0 to 1`);
    else if (r.letter !== letter(r.value)) out.push(`confidence ${k} letter ${JSON.stringify(r.letter)} does not match value ${r.value} (${letter(r.value)})`);
    if (k === 'choice' && !(isUnit(r.forward) && isUnit(r.reversed))) out.push('confidence choice has no forward and reversed numbers from 0 to 1');
  }
  if (['choice', 'noul', 'score'].every(k => c[k] === null || c[k] === undefined)) out.push('confidence has none of choice, noul and score');
  out.push(...jevChoiceProblems(c, option, keys));
  const ch = c.changes;
  if (!Array.isArray(ch) || ch.length < 1 || ch.length > 2) out.push('confidence changes is not one or two lines');
  else ch.forEach((line, n) => {
    if (!line || !isText(line.text)) out.push(`confidence changes ${n + 1} has no text`);
    if (!line || !Array.isArray(line.by) || !line.by.length || !line.by.every(isText)) out.push(`confidence changes ${n + 1} is tagged with no name`);
  });
  return out;
}

// What is wrong with the confidence of a question of several parts, `{parts: [{part, option, ...}]}`: one
// entry per part, `part` its name, `option` that part's recommended key, and that part's evaluated readings
// or `noConfidence`, the reason it has none. `partKeys`, when given, maps each part of the question's
// options to its keys.
function partsProblems(c, partKeys) {
  const list = c.parts;
  if (!Array.isArray(list) || !list.length) return ['confidence parts is not a list of one or more'];
  const beside = Object.keys(c).filter(k => k !== 'parts');
  const out = beside.length ? [`confidence of several parts has ${beside.join(', ')} beside its parts`] : [];
  const seen = new Set();
  list.forEach((p, n) => {
    if (!p || typeof p !== 'object' || Array.isArray(p) || !isText(p.part)) { out.push(`confidence parts ${n + 1} names no part`); return; }
    const at = `confidence part ${p.part}`;
    if (seen.has(p.part)) out.push(`${at} is listed twice`);
    seen.add(p.part);
    const keys = partKeys ? partKeys.get(p.part) : [];
    if (!keys) { out.push(`${at} is no part of the question's options`); return; }
    if (!isText(p.option)) out.push(`${at} names no recommended option`);
    else if (keys.length && !keys.includes(p.option)) out.push(`${at} option ${p.option} is no option of its part`);
    if ('noConfidence' in p) {
      if (!isText(p.noConfidence)) out.push(`${at} noConfidence is not a non-empty text`);
      if ('evaluation' in p) out.push(`${at} noConfidence beside its readings`);
      return;
    }
    if (!('evaluation' in p)) { out.push(`${at} has neither readings nor noConfidence`); return; }
    out.push(...evaluatedProblems(p, String(p.option ?? ''), keys).map(w => w.replace(/^confidence /, `${at} `)));
  });
  return out;
}

// What is wrong with a question's combined options: each `combines` is a list of two or more different
// keys, each another option of the question that joins none and, in a question of several parts, of the
// same part; no two options join the same keys.
function combinesProblems(options) {
  if (!Array.isArray(options)) return [];
  const byKey = new Map(options.filter(o => o && typeof o === 'object').map(o => [String(o.key), o]));
  const out = []; const sets = new Map();
  for (const o of options) {
    if (!o || typeof o !== 'object' || !('combines' in o)) continue;
    const key = String(o.key); const joined = o.combines;
    if (!Array.isArray(joined) || joined.length < 2 || !joined.every(isText)) { out.push(`option ${key} combines is not a list of two or more keys`); continue; }
    if (new Set(joined).size !== joined.length) out.push(`option ${key} combines a key twice`);
    for (const k of new Set(joined)) {
      const j = byKey.get(k);
      if (k === key) out.push(`option ${key} combines itself`);
      else if (!j) out.push(`option ${key} combines ${k}, no option of the question`);
      else if ('combines' in j) out.push(`option ${key} combines ${k}, itself a combined option`);
      else if (('part' in o || 'part' in j) && String(o.part) !== String(j.part)) out.push(`option ${key} combines ${k}, an option of another part`);
    }
    const set = [...new Set(joined)].sort().join('\u0000');
    if (sets.has(set)) out.push(`option ${key} combines the same options as ${sets.get(set)}`);
    else sets.set(set, key);
  }
  return out;
}

// What is wrong with a recommendation's confidence; none when it is well formed. One with `parts` is a
// question of several parts' (partsProblems). One with `evaluation` is Jev's, checked against the
// recommended `option` and the question's option `keys` when given; one without is judged,
// `{level, value, changes, by?}`.
function confidenceProblems(c, option = null, keys = [], partKeys = undefined) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['confidence is not an object'];
  if ('parts' in c) return partsProblems(c, partKeys);
  if ('evaluation' in c) return evaluatedProblems(c, String(option ?? ''), keys);
  const out = [];
  const v = c.value;
  const inRange = typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  if (!inRange) out.push(`confidence value ${JSON.stringify(v)} is not a number from 0 to 1`);
  if (!LEVELS.includes(c.level)) out.push(`confidence level ${JSON.stringify(c.level)}`);
  else if (inRange && band(v) !== c.level) out.push(`confidence level ${c.level} does not match value ${v} (${band(v)})`);
  if (typeof c.changes !== 'string' || !c.changes.trim()) out.push('confidence changes is not a non-empty text');
  return out;
}

// What is wrong with a recommendation's `noConfidence`, the reason it was put with no number; none when it
// is a text with no `confidence` beside it, or is not there.
function noConfidenceProblems(rec) {
  if (!('noConfidence' in rec)) return [];
  const out = [];
  if (!isText(rec.noConfidence)) out.push('noConfidence is not a non-empty text');
  if ('confidence' in rec) out.push('noConfidence beside a confidence');
  return out;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
function home(p) { return p && p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p; }

const teamDir = path.join(os.homedir(), '.claude', 'admin-team');
const logPath = home(arg('--log', path.join(teamDir, 'questions.jsonl')));
const ledgerPath = home(arg('--ledger', path.join(teamDir, 'ledger.jsonl')));
const asJson = process.argv.includes('--json');

function readLog(p) {
  if (!fs.existsSync(p)) return { rows: [], bad: [] };
  const rows = []; const bad = [];
  fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    try { rows.push(Object.assign(JSON.parse(line), { _line: i + 1 })); } catch (e) { bad.push({ line: i + 1, why: 'not JSON' }); }
  });
  return { rows, bad };
}
function num(id) { const m = /^q-(\d+)$/.exec(id || ''); return m ? Number(m[1]) : Infinity; }
function external(q) { return (q.blocks || []).some(b => b && b.requester); }
function pinRank(q) { return q.pin === 'first' ? 0 : q.pin === 'last' ? 2 : 1; }

// What an open question lacks to be answered as written, each in a few words; [] when it lacks
// nothing the script can test, or carries a `byDesign` reason.
function formGaps(q) {
  if (isText(q.byDesign)) return [];
  const gaps = [];
  if (!isText(q.text)) gaps.push('no question');
  const hasOptions = Array.isArray(q.options) && q.options.length > 0;
  const r = q.recommendation && typeof q.recommendation === 'object' && !Array.isArray(q.recommendation) ? q.recommendation : null;
  const named = !!r && String(r.option ?? '').trim() !== '';
  if (!hasOptions) {
    if (!r || named || !isText(r.why)) gaps.push('no options, and no proposal');
    else if (!isText(r.by)) gaps.push('a proposal that names no one who gives it');
  } else if (!r || (!named && !isText(r.why))) gaps.push('no recommendation, and no record that none was given');
  else if (!isText(r.by)) gaps.push(named ? 'a recommendation that names no one who gives it' : 'a record that none was given that names no one');
  return gaps;
}

// What an open question lacks to be answered as written: what formGaps finds, or, when it finds
// nothing and the question's last check found it incomplete, that check's finding.
function incompleteWhy(q) {
  const gaps = formGaps(q);
  if (!gaps.length && !isText(q.byDesign) && q.checked && q.checked.result === 'incomplete') {
    gaps.push(`its last check found it incomplete${isText(q.checked.note) ? `: ${q.checked.note}` : ''}`);
  }
  return gaps;
}

// Whether a question's recommendation is one to evaluate: it names an option, or, on a question with
// no options, it is a proposal. One on a question with options that names none records that none was
// given, and has nothing to evaluate.
function evaluableOf(q) {
  const r = q.recommendation;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  if (String(r.option ?? '').trim() !== '') return true;
  return !(Array.isArray(q.options) && q.options.length) && isText(r.why);
}

// Rules 2 to 6 of the blocking order; rule 1 (blockedBy) is the ordering constraint.
function compare(a, b) {
  return (pinRank(a) - pinRank(b))
    || ((a.urgency === 'blocking' ? 0 : 1) - (b.urgency === 'blocking' ? 0 : 1))
    || ((external(a) ? 0 : 1) - (external(b) ? 0 : 1))
    || ((b.blocks || []).length - (a.blocks || []).length)
    || String(a.ts || '').localeCompare(String(b.ts || ''))
    || (num(a.id) - num(b.id));
}

// Open questions in blocking order. A question waits behind every open question
// its blockedBy names; among those free to go, compare() decides. A cycle is
// reported and broken by placing the best of what remains.
function order(rows) {
  const open = rows.filter(q => q.status === 'open');
  const byId = new Map(open.map(q => [q.id, q]));
  const known = new Set(rows.map(q => q.id));
  const dangling = [];
  for (const q of open) for (const d of q.blockedBy || []) if (!known.has(d)) dangling.push({ id: q.id, blockedBy: d });
  const placed = new Set(); const out = []; const cycles = [];
  while (out.length < open.length) {
    const free = open.filter(q => !placed.has(q.id)
      && (q.blockedBy || []).every(d => !byId.has(d) || placed.has(d)));
    let next;
    if (free.length) next = free.sort(compare)[0];
    else {
      const rest = open.filter(q => !placed.has(q.id)).sort(compare);
      cycles.push(rest.map(q => q.id));
      next = rest[0];
    }
    placed.add(next.id); out.push(next);
  }
  return { queue: out, cycles, dangling };
}

// The items a question holds, each as one text: the `kind` and `ref` of every entry of its `blocks`.
function heldItems(q) {
  return (Array.isArray(q.blocks) ? q.blocks : [])
    .filter(block => block !== null && typeof block === 'object')
    .map(block => JSON.stringify([block.kind, block.ref]));
}

// The group of each open question (the brief's recheck, a group): a Map from each entry of `queue` to the entries
// linked with it, itself among them, in the order `queue` gives. Two questions are linked when they hold the same item
// or the `blockedBy` of one names the other, and a group takes in every question linked to one of its own so; a
// question linked to none is alone.
function groupsOf(queue) {
  // the place in `queue` of the question that stands for the group of the one at each place: at first itself
  const lead = queue.map((q, place) => place);
  const leadOf = place => { let at = place; while (lead[at] !== at) at = lead[at]; return at; };
  const join = (a, b) => { const one = leadOf(a); const other = leadOf(b); lead[Math.max(one, other)] = Math.min(one, other); };
  const placeOf = new Map(queue.map((q, place) => [q.id, place]));
  const holder = new Map();
  queue.forEach((q, place) => {
    for (const item of heldItems(q)) {
      if (holder.has(item)) join(holder.get(item), place);
      else holder.set(item, place);
    }
    for (const id of Array.isArray(q.blockedBy) ? q.blockedBy : []) if (placeOf.has(id)) join(placeOf.get(id), place);
  });
  const members = new Map();
  queue.forEach((q, place) => {
    const first = leadOf(place);
    if (!members.has(first)) members.set(first, []);
    members.get(first).push(q);
  });
  return new Map(queue.map((q, place) => [q, members.get(leadOf(place))]));
}

// The batches of the brief's recheck, formed over `queue` (open questions in blocking order) as they stand: the head
// question alone; the rest of its group; each other group, in the blocking order of its first question; the questions
// that hold nothing, those left. Linked questions none of which holds anything are no group. Each batch is a list of
// questions in the blocking order; a batch with none is left out.
function recheckBatchesOf(queue) {
  if (!queue.length) return [];
  const groups = groupsOf(queue);
  const isGroup = members => members.some(q => heldItems(q).length > 0);
  const used = new Set();
  const take = list => { const out = list.filter(q => !used.has(q)); out.forEach(q => used.add(q)); return out; };
  const batches = [take([queue[0]])];
  if (isGroup(groups.get(queue[0]))) batches.push(take(groups.get(queue[0])));
  for (const q of queue) if (!used.has(q) && isGroup(groups.get(q))) batches.push(take(groups.get(q)));
  batches.push(take(queue));
  return batches.filter(b => b.length);
}

function sha256(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }

// Reads one premise again. Returns { now, holds } or { now: null, holds: null } for a judgement.
function readPremise(pr, ledger) {
  const c = pr.check;
  if (!c) return { now: null, holds: null, note: 'a judgement: read it again yourself' };
  const p = home(c.path);
  try {
    switch (c.type) {
      case 'exists': { const now = fs.existsSync(p); return { now, holds: String(now) === String(pr.as) }; }
      case 'file-sha256': { const now = fs.existsSync(p) ? sha256(p) : null; return { now, holds: now === pr.as }; }
      case 'file-contains': {
        const now = fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes(c.text);
        return { now, holds: String(now) === String(pr.as) };
      }
      case 'ledger-state': {
        let now = null;
        for (const e of ledger) if (e.id === c.id && e.type === 'state') now = e.state;
        return { now, holds: now === pr.as };
      }
      default: return { now: null, holds: null, note: `unknown check type ${c.type}` };
    }
  } catch (e) { return { now: null, holds: false, note: e.message }; }
}

function readLedger(p) {
  if (!fs.existsSync(p)) return [];
  const out = [];
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (e) { /* a torn last line is skipped */ }
  }
  return out;
}

const ENDED = ['done', 'cancelled', 'rejected', 'stopped'];
function check(q, ledger) {
  const since = (q.asked && q.asked[0]) || q.ts || '';
  const names = new Set([q.id, q.ledgerId].filter(Boolean));
  const mayAnswer = ledger.filter(e => (e.ts || '') >= since
    && (e.event === 'user-decision' || e.event === 'user-direction')
    && (names.has(e.id) || names.has(e.question) || names.has(e.qid)))
    .map(e => ({ ts: e.ts, event: e.event, id: e.id, words: e.words }));
  const blockRefs = new Set((q.blocks || []).filter(b => b && b.kind === 'request').map(b => b.ref));
  const ended = [];
  for (const e of ledger) {
    if (e.type === 'state' && blockRefs.has(e.id) && ENDED.includes(e.state) && (e.ts || '') >= since) {
      ended.push({ ts: e.ts, id: e.id, state: e.state });
    }
  }
  const premises = (q.premises || []).map(pr => Object.assign({ fact: pr.fact, as: pr.as }, readPremise(pr, ledger)));
  return { id: q.id, mayAnswer, ended, premises, changed: premises.some(p => p.holds === false), lacks: incompleteWhy(q) };
}

// A context item named by a file and a line or lines, as the evaluation tool reads them.
const LINE_REF = /^(?!R-|ledger:|git:|q-|hook-)(.+?):(\d+)(?:-(\d+))?$/;

// Why a question is unchecked, or [] when nothing has moved since its last check (which found it
// holding, or changed it in place).
function uncheckedWhy(q, ledger) {
  if (!q.checked) return ['never checked'];
  const why = [];
  const since = Date.parse(q.checked.ts || '');
  const after = ts => Number.isNaN(since) || Date.parse(ts || '') > since;
  const c = check(q, ledger);
  c.premises.filter(p => p.holds === false).forEach(p => why.push(`a premise reads otherwise: ${p.fact}`));
  const news = [...c.mayAnswer.filter(e => after(e.ts)).map(e => `since its check, ${e.event} ${e.id} may answer it`),
    ...c.ended.filter(e => after(e.ts)).map(e => `since its check, ${e.id} has ${e.state}`)];
  why.push(...news);
  return why;
}

// The rule files: those the two registers list (the main file, its files and its listed files), G's
// under the Claude Code folder and in the public copy under the organization checkout's claude/, and
// S, P and D's under that checkout. Each path resolved, lower-cased on Windows.
function norm(p) { const r = path.resolve(p); return process.platform === 'win32' ? r.toLowerCase() : r; }
function ruleFiles(o) {
  const set = new Set();
  const read = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } };
  const add = (register, rootOf) => {
    for (const [name, root] of Object.entries((register && register.roots) || {})) {
      const dir = rootOf(name);
      if (!dir || !root) continue;
      [root.main, ...Object.keys(root.files || {}), ...Object.keys(root.listed || {})].filter(Boolean).forEach(rel => set.add(norm(path.join(dir, rel))));
    }
  };
  const g = read(o.rules);
  add(g, n => (n === 'G' ? o.claude : null));
  if (o.policies) {
    add(g, n => (n === 'G' ? path.join(o.policies, 'claude') : null));
    add(read(path.join(o.policies, 'rule-files.json')), n => (n === 'G' ? null : o.policies));
  }
  return set;
}

// The context items of an input, its parts' included.
function contextOf(input) {
  return [...new Set([...(input.context || []), ...(input.parts || []).flatMap(p => p.context || [])])];
}

// A file expanded from a reference's path part.
function fileOf(ref, homeDir) {
  const m = LINE_REF.exec(ref);
  const p = m ? m[1] : ref;
  return p.startsWith('~/') ? path.join(homeDir, p.slice(2)) : p;
}

// Two `changed` values alike: both null or absent, or the same time.
function sameTime(a, b) {
  const none = v => v === undefined || v === null;
  if (none(a) || none(b)) return none(a) && none(b);
  return Date.parse(a) === Date.parse(b);
}

// Two questions tied in the blocking order: the same pin and urgency, and neither holding anything
// up (a question that holds up a step keeps its turn).
function tied(a, b) {
  return pinRank(a) === pinRank(b) && a.urgency === b.urgency && !(a.blocks || []).length && !(b.blocks || []).length;
}

// The console agenda's window over the log's rows, as agenda.js (o.agenda, default ~/.claude/admin-team/agenda.js,
// a real file there while this folder is a junction) gives it from the ledger and the hooks (o.hooks, default
// hooks.jsonl in o.teamDir). It is loaded only here, when no window is given: agenda.js reads this script.
function windowFor(rows, ledger, o) {
  const agenda = require(o.agenda || path.join(os.homedir(), '.claude', 'admin-team', 'agenda.js'));
  const hooks = agenda.readJsonl(o.hooks || path.join(o.teamDir, 'hooks.jsonl'));
  return agenda.windowOf(agenda.agendaOf({ rows, events: ledger, hooks }));
}

// Each open question's readiness, in blocking order. o: work (folder of inputs), evaluate (path of
// evaluate.js), ledgerPath, teamDir, rules (G's register), claude (the Claude Code folder), policies
// (the organization checkout, or null), home, and window, the console agenda's ({evaluated, prepped,
// stepOf, head}, ids; agenda.js windowOf), else read with windowFor.
function readiness(rows, ledger, o) {
  const { queue } = order(rows);
  const win = o.window || windowFor(rows, ledger, o);
  const evaluated = new Set(win.evaluated || []);
  const prepped = new Set(win.prepped || []);
  const stepOf = win.stepOf instanceof Map ? win.stepOf : new Map(Object.entries(win.stepOf || {}));
  let E = null;
  const tool = () => { E = E || require(o.evaluate); return E; };
  let rules = null;
  const isRule = file => { rules = rules || ruleFiles(o); return rules.has(norm(file)); };
  const list = queue.map((q, i) => {
    const place = i + 1;
    const wants = evaluated.has(q.id) ? 'evaluated' : prepped.has(q.id) ? 'context-prepped' : null;
    const step = stepOf.has(q.id) ? stepOf.get(q.id) : null;
    const recommender = (q.recommendation && q.recommendation.by) || null;
    const r = { place, id: q.id, step, head: q.id === win.head, state: null, wants, next: null, to: null, poser: q.by || null, recommender,
      why: uncheckedWhy(q, ledger), lacks: incompleteWhy(q), input: null, evaluation: null, changed: [], ruleLines: [], meanwhile: null };
    const evaluable = evaluableOf(q);
    if (r.why.length) r.state = 'unchecked';
    else if (!evaluable) { r.state = 'valid'; r.why = ['no recommendation: nothing to evaluate']; }
    else {
      r.state = 'valid';
      const file = path.join(o.work, `${q.id}.json`);
      if (!fs.existsSync(file)) r.why = ['no evaluation input'];
      else {
        r.input = file;
        let input = null;
        try {
          input = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (Array.isArray(input)) throw new Error('a list, not one question');
          tool().validate(input, 0);
        } catch (e) { input = null; r.why = [`its input is malformed: ${e.message}`]; }
        // An input written from another `changed` than the question's is no input: it is written again.
        if (input && !sameTime(input.changed, q.changed)) {
          r.why = [`its input was written from changed ${input.changed ?? 'null'}, the question's is ${q.changed ?? 'null'}`];
          input = null;
        }
        if (input) {
          r.state = 'context-prepped';
          r.ruleLines = contextOf(input).filter(c => LINE_REF.test(c) && isRule(fileOf(c, o.home)));
          const shown = tool().showQuestions(input, { ledger: o.ledgerPath, teamDir: o.teamDir, home: o.home });
          const units = shown.parts || [shown];
          if (shown.status === 'evaluated') { r.state = 'evaluated'; r.evaluation = shown.ledgerIds || [shown.ledgerId]; r.why = []; }
          else {
            const short = units.filter(x => x.status !== 'evaluated');
            const one = short.length > 1 && short.length === units.length && short.every(x => x.reason === short[0].reason);
            r.why = one ? [`every part: ${short[0].reason}`] : short.map(x => `${x.part ? `part ${x.part}: ` : ''}${x.reason}`);
            r.changed = [...new Set(units.flatMap(x => x.changed || []))];
            r.evaluation = units.map(x => x.ledgerId).filter(Boolean);
          }
          if (r.ruleLines.length) r.why.push(`names rule text by line: ${r.ruleLines.join(', ')}`);
        }
      }
    }
    if (wants) {
      const drifted = r.changed.some(c => LINE_REF.test(c));
      if (r.state === 'unchecked') r.next = 'recheck';
      else if (r.lacks.length) r.next = 'complete';
      else if (r.state === 'valid' && evaluable) r.next = 'prep';
      else if (r.ruleLines.length) r.next = 'fix';
      else if (r.state === 'context-prepped' && wants === 'evaluated') r.next = drifted ? 'fix' : 'evaluate';
      // Completing goes to the Archivist, and once its last check found the question incomplete, to its poser.
      const completer = q.checked && q.checked.result === 'incomplete' ? r.poser : 'archivist';
      r.to = { recheck: 'archivist', complete: completer, prep: r.poser, fix: r.poser, evaluate: 'coordinator' }[r.next] || null;
    }
    return r;
  });
  // The agenda's next question not ready: a ready question of its step, or of the blocking questions, tied with it
  // in the blocking order, answerable as written and waiting behind no open question, may be put meanwhile.
  const at = list.findIndex(x => x.id === win.head);
  const head = at < 0 ? null : list[at];
  if (head && head.next) {
    const open = new Set(queue.map(q => q.id));
    const ready = x => !x.lacks.length
      && (x.state === 'evaluated' || (x.state === 'valid' && !x.next && x.why[0] === 'no recommendation: nothing to evaluate'));
    const sameStep = x => x.step !== null && (x.step === head.step || x.step === 'blocking');
    const found = list.find((x, k) => k !== at && sameStep(x) && ready(x) && tied(queue[at], queue[k]) && !(queue[k].blockedBy || []).some(d => open.has(d)));
    head.meanwhile = found ? found.id : null;
  }
  return list;
}

// The readiness of the log's open questions, with each path not given taken as the team's.
function readinessFor(rows, given = {}) {
  const team = given.teamDir || teamDir;
  const o = {
    ledgerPath: path.join(team, 'ledger.jsonl'),
    work: path.join(team, 'work', 'confidence'),
    evaluate: path.join(__dirname, '..', 'confidence', 'evaluate.js'),
    rules: path.join(team, 'rule-files.json'),
    claude: path.join(os.homedir(), '.claude'),
    policies: process.env.SPARTAN_ORG_POLICIES || null,
    home: os.homedir(),
    ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined && v !== null)),
    teamDir: team,
  };
  return readiness(rows, readLedger(o.ledgerPath), o);
}

function main() {
  const cmd = process.argv[2];
  const { rows, bad } = readLog(logPath);
  if (cmd === 'validate') {
    const problems = bad.slice();
    const warnings = [];
    const seen = new Set();
    for (const q of rows) {
      for (const k of KEYS) if (!(k in q)) problems.push({ line: q._line, why: `missing ${k}` });
      if (!/^q-\d+$/.test(q.id || '')) problems.push({ line: q._line, why: 'id is not q-<n>' });
      if (seen.has(q.id)) problems.push({ line: q._line, why: `duplicate ${q.id}` });
      seen.add(q.id);
      if (!STATUSES.includes(q.status)) problems.push({ line: q._line, why: `status ${q.status}` });
      if (!['blocking', 'optional'].includes(q.urgency)) problems.push({ line: q._line, why: `urgency ${q.urgency}` });
      if ('changed' in q && q.changed !== null && (!isText(q.changed) || Number.isNaN(Date.parse(q.changed)))) problems.push({ line: q._line, why: 'changed is neither null nor a time' });
      if ('addedRecommendations' in q) {
        if (!Array.isArray(q.addedRecommendations)) problems.push({ line: q._line, why: 'addedRecommendations is not a list' });
        else q.addedRecommendations.forEach((a, n) => {
          if (!a || typeof a !== 'object' || Array.isArray(a)) problems.push({ line: q._line, why: `addedRecommendations ${n + 1} is not an object` });
          else {
            if (!isText(a.option)) problems.push({ line: q._line, why: `addedRecommendations ${n + 1} names no option` });
            if (typeof a.why !== 'string') problems.push({ line: q._line, why: `addedRecommendations ${n + 1} has no why` });
            if (!isText(a.by)) problems.push({ line: q._line, why: `addedRecommendations ${n + 1} names no maker` });
          }
        });
      }
      const rec = q.recommendation;
      if (rec && typeof rec === 'object' && 'confidence' in rec) {
        const options = Array.isArray(q.options) ? q.options : [];
        const keys = options.map(o => String(o && o.key));
        const partKeys = new Map();
        for (const o of options) {
          if (!o || typeof o !== 'object' || !('part' in o)) continue;
          const p = String(o.part);
          partKeys.set(p, [...(partKeys.get(p) || []), String(o.key)]);
        }
        for (const why of confidenceProblems(rec.confidence, rec.option, keys, partKeys)) problems.push({ line: q._line, why });
      }
      for (const why of combinesProblems(q.options)) problems.push({ line: q._line, why });
      if (rec && typeof rec === 'object') {
        for (const why of noConfidenceProblems(rec)) problems.push({ line: q._line, why });
      }
      if ('byDesign' in q && !isText(q.byDesign)) problems.push({ line: q._line, why: 'byDesign gives no reason' });
      if ('category' in q && !isText(q.category)) problems.push({ line: q._line, why: 'category names none' });
      if (q.status === 'open') for (const g of incompleteWhy(q)) warnings.push({ line: q._line, why: `${q.id} cannot be answered as written: ${g}` });
    }
    problems.forEach(p => console.log(`line ${p.line}: ${p.why}`));
    warnings.forEach(p => console.log(`WARNING line ${p.line}: ${p.why}`));
    const warned = warnings.length ? `; ${warnings.length} warning(s)` : '';
    console.log(problems.length ? `FINDINGS: ${problems.length}${warned}` : `OK: ${rows.length} question(s)${warned}`);
    return problems.length ? 1 : 0;
  }
  if (cmd === 'stats') {
    const c = {}; rows.forEach(q => { c[q.status] = (c[q.status] || 0) + 1; });
    console.log(JSON.stringify({ total: rows.length, byStatus: c }));
    return bad.length ? 1 : 0;
  }
  if (cmd === 'queue' || cmd === 'waiting') {
    const { queue, cycles, dangling } = order(rows);
    if (cmd === 'waiting') {
      console.log(JSON.stringify(queue.filter(q => !incompleteWhy(q).length).map(q => ({ id: q.id, lane: q.lane, urgency: q.urgency, text: q.text }))));
      return 0;
    }
    const incomplete = Object.fromEntries(queue.map(q => [q.id, incompleteWhy(q)]).filter(([, g]) => g.length));
    if (asJson) console.log(JSON.stringify({ queue: queue.map(q => q.id), incomplete, cycles, dangling }));
    else {
      queue.forEach((q, i) => console.log(`${i + 1}. ${q.id} [${q.urgency}${q.pin ? ', pin ' + q.pin : ''}${q.lane ? ', ' + q.lane : ''}${incomplete[q.id] ? ', incomplete: ' + incomplete[q.id].join('; ') : ''}] ${q.text}`));
      cycles.forEach(c => console.log(`CYCLE: ${c.join(' -> ')}`));
      dangling.forEach(d => console.log(`DANGLING: ${d.id} blockedBy ${d.blockedBy}`));
      if (!queue.length) console.log('no open questions');
    }
    return cycles.length || dangling.length ? 1 : 0;
  }
  if (cmd === 'check') {
    const ledger = readLedger(ledgerPath);
    const only = arg('--id', null);
    const results = rows.filter(q => q.status === 'open' && (!only || q.id === only)).map(q => check(q, ledger));
    if (asJson) console.log(JSON.stringify(results));
    else for (const r of results) {
      console.log(`${r.id}: ${r.changed ? 'CHANGED' : 'holds'}`);
      r.premises.forEach(p => console.log(`  premise ${p.holds === null ? 'unchecked' : p.holds ? 'holds' : 'CHANGED'}: ${p.fact}${p.note ? ' (' + p.note + ')' : ''}`));
      r.mayAnswer.forEach(e => console.log(`  may answer: ${e.ts} ${e.event} ${e.id}`));
      r.ended.forEach(e => console.log(`  ended: ${e.ts} ${e.id} ${e.state}`));
      r.lacks.forEach(g => console.log(`  cannot be answered as written: ${g}`));
    }
    return results.some(r => r.changed || r.lacks.length) ? 1 : 0;
  }
  if (cmd === 'readiness') {
    const list = readinessFor(rows, {
      teamDir: path.dirname(logPath), ledgerPath,
      work: home(arg('--work', path.join(teamDir, 'work', 'confidence'))),
      evaluate: home(arg('--evaluate', undefined)),
      rules: home(arg('--rules', path.join(teamDir, 'rule-files.json'))),
      claude: home(arg('--claude', undefined)),
      policies: home(arg('--policies', undefined)),
      agenda: home(arg('--agenda', undefined)),
    });
    if (asJson) console.log(JSON.stringify(list));
    else {
      for (const r of list) {
        const also = r.next === 'prep' && r.recommender && r.recommender !== r.poser ? `; would change it: ${r.recommender}` : '';
        const step = r.step === null ? '' : r.step === 'blocking' ? ' [blocking]' : ` [step ${r.step}]`;
        const head = `${r.place}. ${r.id}${step} ${r.state}${r.next ? `, next: ${r.next} (to ${r.to || 'no one named'}${also})` : ''}`;
        console.log(!r.why.length ? head : `${head}: ${r.why.join('; ')}`);
        if (r.changed.length) console.log(`   changed: ${r.changed.join(', ')}`);
        if (r.lacks.length) console.log(`   cannot be answered as written: ${r.lacks.join('; ')}`);
      }
      const wanted = {};
      list.filter(r => r.next).forEach(r => { wanted[r.next] = (wanted[r.next] || 0) + 1; });
      const said = Object.entries(wanted).map(([k, n]) => `${n} to ${k}`).join(', ');
      console.log(list.length ? `window: ${said || 'as it wants'}` : 'no open questions');
      const h = list.find(r => r.head);
      if (h && h.next) console.log(`next question ${h.id} not ready: meanwhile ${h.meanwhile || 'none tied and ready'}`);
    }
    return list.some(r => r.next) ? 1 : 0;
  }
  console.error('usage: questions.js queue|waiting|check|stats|validate|readiness [--log <path>] [--ledger <path>] [--id q-<n>] [--work <dir>] [--evaluate <path>] [--rules <path>] [--claude <dir>] [--policies <dir>] [--agenda <path>] [--json]');
  return 2;
}

// exported before main runs: readiness loads agenda.js, which reads this script's exports
module.exports = { readLog, groupsOf, recheckBatchesOf, windowFor, order, compare, check, readPremise, readLedger, readiness, readinessFor, uncheckedWhy, formGaps, incompleteWhy, evaluableOf, tied, ruleFiles, confidenceProblems, noConfidenceProblems, combinesProblems, letter };
if (require.main === module) {
  try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
