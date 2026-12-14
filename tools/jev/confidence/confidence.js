#!/usr/bin/env node
// The general confidence tool: how likely each option of a question is the right answer on its merits,
// as TypeSafe's Jev model reads it over the context the caller names, sent as text.
//
//   node confidence.js --in <input.json | -> --caller <label> [--dry-run] [--spend-log <path>] [--endpoint <url>]
//
// --caller names who calls, for the spend log (`admin-team`, `run SpartanLaboratories-WebTools-66`).
// --dry-run builds the request and prints it with its estimate; it sends nothing and writes nothing.
// --spend-log and --endpoint are for the tests only. As a module: `evaluate(input, { caller })` returns
// the output object.
//
// Input, one JSON object:
//   question   the question as put
//   options    [{ name?, text, combines? }]: name an identifier of a few words of the option (made from
//              its first words when absent). One option alone is a proposal with no alternatives (the
//              recommendation on a question with no options): no Choice and no any-option-fits are
//              asked for it. `combines`, on a combined option, names the options it joins: two or more
//              other options of the input, none combined itself, no two combined options joining the
//              same names (else exit 2). Its own text is not sent (see below).
//   facts      [{ name, fact, source }]
//   context    [{ name, kind: rule | document | record, text }], most important first: trimming keeps
//              that order
//   about      optional: what these records are
//   extra      optional: { <id>: <a TypeSafe question> } asked over the same state, returned raw
//   readings   optional: which of choice, noul, score, anyFits to ask (default all four)
// Nothing in the input marks a recommended option: the caller looks it up in the output.
//
// The deciding fact: with two facts or more, a caller that wants Jev's pick of the fact that would most
// change the answer sends this entry in `extra` (decidingFactQuestion(facts) builds it):
//   "deciding_fact": { "type": "choice",
//     "instructions": "Which fact in `facts`, were it otherwise, would most change the right answer to `question`?",
//     "criteria": { "<fact name>": "`facts.<fact name>`", ... one per fact, in the facts' order } }
// The pick is the fact with the highest probability in the output's `extra.deciding_fact.probabilities`
// (decidingFactPick(output, facts)).
//
// What is asked, in one request (wording in WORDING below): a Choice among the options in their order
// and reversed (`right_option`, `right_option_reversed`), the reading the mean of the two; a Noul per
// option (`right_<name>`); a Score per option on five levels (`support_<name>`), the reading score / 4;
// and a Noul on whether any option fits (`any_option_fits`).
//
// When an option combines others, the options it joins are sent as `<name>_alone`, "<its text>, alone,
// without: <the texts of the others it is joined with>", and the combined option as
// `<name 1>_and_<name 2>_together`, "Together, all of these: <their texts>", each name cut to 64
// characters and made unique. Their Choice criteria and Noul `false` criteria name the case that
// confuses: `options.<a>_alone`, not `options.<a>_and_<c>_together`; `options.<a>_and_<c>_together`,
// not one of `options.<a>_alone` and `options.<c>_alone` on its own. Every other option is sent as it
// is. The output uses the caller's names.
//
// Output (stdout, one JSON object): { status: "evaluated", model, longContext, options: { <name>:
// { choice: {value, letter, forward, reversed}, noul: {value, letter}, score: {value, letter, score,
// levels} } }, jevChoice: the name of the option Jev's Choice picks, the highest mean of its two
// orders compared before the cut (the first in the caller's order on an exact tie; null with no Choice), anyFits: {value, letter}, extra: { <id>: <raw answer> }, sent: [{item, bytes, sha256,
// as}], left: [{item, why}], inputTokens, bytes, costUsd, monthUsd }, or { status: "none", reason }.
// Values are cut, not rounded, to two decimals; letters A 0.90 and up, B 0.80 to 0.89, C 0.70 to 0.79,
// D 0.60 to 0.69, F below 0.60. With --dry-run: { status: "dry-run", request, longContext, estimate,
// sent, left }.
// Exit codes: 0 evaluated (or a dry run); 3 no number, with the reason; 2 the input is malformed.
//
// State and limits: a token is counted as 3 bytes of UTF-8. The whole state is sent without the
// long-context header when the state plus the largest question is at most 30,000 tokens and the state
// plus every question at most 62,000; otherwise with the header, at 250,000 and 258,000. Context items
// go in whole in the caller's order while they fit; the first that does not is cut at a section
// boundary (a Markdown heading, else a blank line) and marked `[cut here: <n> bytes left out]`; a later
// item that does not fit whole is left out. A 400 max_tokens_exceeded rebuilds at 75% of the limits
// and sends once more.
//
// The credential guard: a context item named like a credential, or holding the key's value or a text
// shaped like a token or private key, is never sent and goes to `left`; a question, option, fact or
// extra question holding such a text sends nothing. The key is read from TYPESAFE_API_KEY only and sent
// only in the Authorization header; it is never printed, logged or written.
//
// The spend log, spend.jsonl beside this file (local, never mirrored): one line per call TypeSafe
// answers, { ts, caller, model, longContext, inputTokens, bytes, costUsd }. Before a call, under the
// lock spend.lock beside it (taken over after 60 s as stale), the UTC month's spend plus the call's
// estimate must not pass $5.00. The lock is held through the call and the line's append.
//
// The request is TypeSafe's SystemOneRequest { model, state, questions }; the answer its SystemOneResponse
// { model, answers: { <id>: Answer }, usage: { input_tokens, output_tokens } }, each Answer read by its
// `type` (readAnswer below), as the OpenAPI spec at api.typesafe.ai/openapi.json defines them. Where a
// 400 says max_tokens_exceeded the spec does not define; any 400 body naming it counts.

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
const MODEL = 'jev-latest';
const PRICE_PER_MILLION_TOKENS = 0.042;
const CAP_USD = 5.00;
const BYTES_PER_TOKEN = 3;
const LIMITS = { default: { question: 30000, total: 62000 }, long: { question: 250000, total: 258000 } };
const LONG_CONTEXT_HEADER = 'TypeSafe-Danger-Zone-Long-Context';
const CALL_TIMEOUT_MS = 15000;
const RETRY_WAIT_MAX_MS = 3000;
const RETRY_WAIT_DEFAULT_MS = 1000;
const LOCK_STALE_MS = 60000;
const RETRY_SCALE = 0.75;
const SPEND_LOG = path.join(__dirname, 'spend.jsonl');
const SCORE_LEVELS = 5;
const MAX_OPTIONS = 255;
const READINGS = ['choice', 'noul', 'score', 'anyFits'];
const KINDS = { rule: 'rules', document: 'documents', record: 'records' };
const LETTERS = [['A', 0.90], ['B', 0.80], ['C', 0.70], ['D', 0.60], ['F', 0]];

const IN_STATE = 'the rules, documents, records and facts in this state';
const WORDING = {
  choice: {
    type: 'choice',
    instructions: `Which option in \`options\` is the right answer to \`question\`, by ${IN_STATE}?`,
  },
  noul: (n, falseEnds = '') => ({
    type: 'noul',
    instructions: `Is \`options.${n}\` the right answer to \`question\`, by ${IN_STATE}?`,
    criteria: {
      true: `The rules, documents, records and facts in this state support \`options.${n}\` as the answer.`,
      false: `The rules, documents, records and facts in this state call for another answer than \`options.${n}\`${falseEnds}.`,
    },
  }),
  score: n => ({
    type: 'score',
    instructions: `How well do ${IN_STATE} support \`options.${n}\` as the right answer to \`question\`?`,
    criteria: [
      `The state calls for another answer than \`options.${n}\`.`,
      `The state leans against \`options.${n}\`.`,
      `The state does not settle whether \`options.${n}\` is right.`,
      `The state leans towards \`options.${n}\`.`,
      `The state shows \`options.${n}\` is the right answer.`,
    ],
  }),
  anyFits: {
    type: 'noul',
    instructions: `Is one of \`options\` a right answer to \`question\`, by ${IN_STATE}?`,
    criteria: {
      true: `One of \`options\` answers \`question\` as ${IN_STATE} call for.`,
      false: 'The state calls for an answer none of `options` gives.',
    },
  },
  // When an option combines others: the options it joins are sent as `<name>_alone`, the combined
  // option as `<name 1>_and_<name 2>_together`, worded as exclusive of each other.
  combined: {
    aloneName: name => `${name}_alone`,
    togetherName: names => `${names.join('_and_')}_together`,
    aloneText: (text, others) => `${text}, alone, without: ${others.join('; ')}`,
    togetherText: texts => `Together, all of these: ${texts.join('; ')}`,
    aloneCriterion: (alone, togethers) => `\`options.${alone}\`, not ${orList(togethers)}`,
    togetherCriterion: (together, alones) => `\`options.${together}\`, not one of ${andList(alones)} on its own`,
    aloneFalseEnds: togethers => `, ${orList(togethers)} among them`,
    togetherFalseEnds: alones => `, ${orList(alones)} on its own among them`,
  },
  plainCriterion: name => `\`options.${name}\``,
  decidingFact: 'Which fact in `facts`, were it otherwise, would most change the right answer to `question`?',
};
const DECIDING_FACT = WORDING.decidingFact;

function codeList(names, last) {
  const c = names.map(n => `\`options.${n}\``);
  return c.length < 2 ? c.join('') : `${c.slice(0, -1).join(', ')} ${last} ${c[c.length - 1]}`;
}
function orList(names) { return codeList(names, 'or'); }
function andList(names) { return codeList(names, 'and'); }

const REASONS = {
  noKey: 'TYPESAFE_API_KEY is not set in this session',
  refused: 'TypeSafe refused the key',
  unreachable: e => `TypeSafe could not be reached: ${e}`,
  rateLimited: 'TypeSafe is rate-limited',
  overloaded: 'TypeSafe is overloaded',
  tooLarge: 'the context did not fit Jev\'s limit',
  rejected: d => `TypeSafe rejected the request: ${d}`,
  cap: spent => `the month's $5 cap for Jev evaluations is reached ($${spent.toFixed(2)} spent)`,
  fixedTooLarge: 'the question and its facts alone pass Jev\'s limit',
  fixedHoldsKey: 'the question, its options, its facts or its extra questions hold a key-shaped text, so nothing was sent',
  unread: d => `TypeSafe answered in a form the tool does not read: ${d}`,
};

class InputError extends Error {}
class NoNumber extends Error {}

/* ---- numbers and letters ------------------------------------------------------------------------ */

function cut2(v) { return Math.floor(v * 100 + 1e-9) / 100; }
function letter(v) { return LETTERS.find(([, floor]) => v >= floor)[0]; }
function reading(v) { const value = cut2(v); return { value, letter: letter(value) }; }

/* ---- the credential guard ----------------------------------------------------------------------- */

const CREDENTIAL_NAMES = [/^\.env/i, /\.pem$/i, /\.key$/i, /^\.credentials\.json$/i, /^settings\.local\.json$/i, /^id_rsa/i];
const KEY_SHAPES = [
  /\bghp_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[bp]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
];

// The base name of an item's name or path: a line suffix, a folder and a git ref are dropped.
function baseName(name) {
  const s = String(name).replace(/:\d+(-\d+)?$/, '');
  return s.split(/[\\/:]/).filter(Boolean).pop() || '';
}
function credentialNamed(name) { const b = baseName(name); return CREDENTIAL_NAMES.some(re => re.test(b)); }
function holdsKey(text, key) {
  const s = String(text);
  return Boolean(key && s.includes(key)) || KEY_SHAPES.some(re => re.test(s));
}

/* ---- input -------------------------------------------------------------------------------------- */

const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

// An identifier made from a text's first words.
function nameFrom(text, taken = new Set()) {
  const words = String(text).toLowerCase().match(/[a-z0-9]+/g) || [];
  let base = words.slice(0, 5).join('_').slice(0, 48).replace(/_+$/, '') || 'option';
  if (!/^[a-z]/.test(base)) base = `option_${base}`;
  let name = base; let n = 2;
  while (taken.has(name)) name = `${base}_${n++}`;
  taken.add(name);
  return name;
}

function isText(v) { return typeof v === 'string' && v.trim() !== ''; }

function normalize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new InputError('the input is not one JSON object');
  if (!isText(input.question)) throw new InputError('question is not a non-empty text');
  if (!Array.isArray(input.options) || !input.options.length) throw new InputError('options is not a list of one or more');
  if (input.options.length > MAX_OPTIONS) throw new InputError(`options holds more than ${MAX_OPTIONS}, a Choice's limit`);
  const taken = new Set();
  input.options.forEach((o, i) => {
    if (!o || !isText(o.text)) throw new InputError(`options[${i}] has no text`);
    if (o.name !== undefined && o.name !== null) {
      if (!NAME_RE.test(o.name)) throw new InputError(`options[${i}].name ${JSON.stringify(o.name)} is not an identifier`);
      if (taken.has(o.name)) throw new InputError(`options[${i}].name ${o.name} is given twice`);
      taken.add(o.name);
    }
  });
  const options = input.options.map(o => ({ name: o.name || nameFrom(o.text, taken), text: o.text, combines: o.combines ?? null }));
  checkCombines(options);
  const facts = input.facts || [];
  if (!Array.isArray(facts)) throw new InputError('facts is not a list');
  const factNames = new Set();
  facts.forEach((f, i) => {
    if (!f || !NAME_RE.test(f.name || '')) throw new InputError(`facts[${i}].name is not an identifier`);
    if (factNames.has(f.name)) throw new InputError(`facts[${i}].name ${f.name} is given twice`);
    factNames.add(f.name);
    if (!isText(f.fact)) throw new InputError(`facts[${i}].fact is not a non-empty text`);
    if (f.source !== undefined && f.source !== null && typeof f.source !== 'string') throw new InputError(`facts[${i}].source is not a text`);
  });
  const context = input.context || [];
  if (!Array.isArray(context)) throw new InputError('context is not a list');
  context.forEach((c, i) => {
    if (!c || !isText(c.name)) throw new InputError(`context[${i}].name is not a non-empty text`);
    if (!KINDS[c.kind]) throw new InputError(`context[${i}].kind is not rule, document or record`);
    if (typeof c.text !== 'string') throw new InputError(`context[${i}].text is not a text`);
  });
  if (input.about !== undefined && input.about !== null && !isText(input.about)) throw new InputError('about is not a text');
  const extra = input.extra || {};
  if (typeof extra !== 'object' || Array.isArray(extra)) throw new InputError('extra is not an object of questions');
  let readings = input.readings || READINGS;
  if (!Array.isArray(readings) || !readings.length || readings.some(r => !READINGS.includes(r))) {
    throw new InputError(`readings is not a list of ${READINGS.join(', ')}`);
  }
  if (options.length === 1) readings = readings.filter(r => r !== 'choice' && r !== 'anyFits');
  if (!readings.some(r => r !== 'anyFits')) throw new InputError('readings asks nothing of the options');
  const sent = sentOptions(options);
  const questions = buildQuestions(sent, readings);
  for (const id of Object.keys(extra)) {
    if (id in questions) throw new InputError(`extra question ${id} has the id of an asked one`);
    const q = extra[id];
    if (!q || typeof q !== 'object' || !isText(q.type) || !isText(q.instructions)) throw new InputError(`extra question ${id} has no type or instructions`);
  }
  return { question: input.question, options, sent, facts, context, about: input.about || null, extra, readings, questions: { ...questions, ...extra } };
}

// A combined option's `combines`: two or more different names of other options of the input, none of
// them combined itself; no two combined options joining the same names.
function checkCombines(options) {
  const byName = new Map(options.map(o => [o.name, o]));
  const sets = new Map();
  for (const o of options) {
    if (o.combines === null) continue;
    const at = `options ${o.name}: combines`;
    if (!Array.isArray(o.combines) || o.combines.length < 2 || !o.combines.every(isText)) throw new InputError(`${at} is not a list of two or more option names`);
    if (new Set(o.combines).size !== o.combines.length) throw new InputError(`${at} names an option twice`);
    for (const k of o.combines) {
      if (k === o.name) throw new InputError(`${at} names the option itself`);
      const j = byName.get(k);
      if (!j) throw new InputError(`${at} names ${k}, no option of the input`);
      if (j.combines !== null) throw new InputError(`${at} names ${k}, itself a combined option`);
    }
    const set = [...o.combines].sort().join('\u0000');
    if (sets.has(set)) throw new InputError(`${at} joins the same options as ${sets.get(set)}`);
    sets.set(set, o.name);
  }
}

// The options as sent: each { caller, name, text, criterion, falseEnds }. With no combined option they
// are the caller's; with one, the options it joins and the combined option are worded as exclusive
// (WORDING.combined), their names cut to 64 characters and made unique. The caller's names come back in
// the output: the sent names live in the request only.
function sentOptions(options) {
  const combined = options.filter(o => o.combines !== null);
  if (!combined.length) {
    return options.map(o => ({ caller: o.name, name: o.name, text: o.text, criterion: WORDING.plainCriterion(o.name), falseEnds: '' }));
  }
  const W = WORDING.combined;
  const byName = new Map(options.map(o => [o.name, o]));
  const joined = new Set(combined.flatMap(o => o.combines));
  const taken = new Set(options.filter(o => o.combines === null && !joined.has(o.name)).map(o => o.name));
  const unique = base => {
    const b = base.slice(0, 64); let name = b; let k = 2;
    while (taken.has(name)) { const s = `_${k++}`; name = b.slice(0, 64 - s.length) + s; }
    taken.add(name);
    return name;
  };
  const sentName = new Map(options.map(o => [o.name,
    o.combines !== null ? unique(W.togetherName(o.combines)) : joined.has(o.name) ? unique(W.aloneName(o.name)) : o.name]));
  return options.map(o => {
    const name = sentName.get(o.name);
    if (o.combines !== null) {
      const alones = o.combines.map(k => sentName.get(k));
      return { caller: o.name, name, text: W.togetherText(o.combines.map(k => byName.get(k).text)),
        criterion: W.togetherCriterion(name, alones), falseEnds: W.togetherFalseEnds(alones) };
    }
    if (!joined.has(o.name)) return { caller: o.name, name, text: o.text, criterion: WORDING.plainCriterion(name), falseEnds: '' };
    const withMe = combined.filter(c => c.combines.includes(o.name));
    const togethers = withMe.map(c => sentName.get(c.name));
    const others = options.filter(x => x.name !== o.name && withMe.some(c => c.combines.includes(x.name))).map(x => x.text);
    return { caller: o.name, name, text: W.aloneText(o.text, others), criterion: W.aloneCriterion(name, togethers), falseEnds: W.aloneFalseEnds(togethers) };
  });
}

function buildQuestions(sent, readings) {
  const q = {};
  const crit = list => Object.fromEntries(list.map(o => [o.name, o.criterion]));
  if (readings.includes('choice')) {
    q.right_option = { ...WORDING.choice, criteria: crit(sent) };
    q.right_option_reversed = { ...WORDING.choice, criteria: crit([...sent].reverse()) };
  }
  for (const o of sent) {
    if (readings.includes('noul')) q[`right_${o.name}`] = WORDING.noul(o.name, o.falseEnds);
    if (readings.includes('score')) q[`support_${o.name}`] = WORDING.score(o.name);
  }
  if (readings.includes('anyFits')) q.any_option_fits = WORDING.anyFits;
  return q;
}

// The deciding-fact question for `extra.deciding_fact`, with two facts or more; null below two.
function decidingFactQuestion(facts) {
  if (!Array.isArray(facts) || facts.length < 2) return null;
  return { type: 'choice', instructions: DECIDING_FACT, criteria: Object.fromEntries(facts.map(f => [f.name, `\`facts.${f.name}\``])) };
}

// Jev's pick of the deciding fact: the fact with the highest probability in the output's
// `extra.deciding_fact` (the first of `facts` on an exact tie, when given); null when it was not asked.
function decidingFactPick(output, facts) {
  const p = choiceProbabilities(output && output.extra && output.extra.deciding_fact);
  if (!p) return null;
  const names = Array.isArray(facts) ? facts.map(f => (typeof f === 'string' ? f : f.name)) : Object.keys(p);
  let pick = null; let best = -1;
  for (const k of names) if (Number.isFinite(p[k]) && p[k] > best) { best = p[k]; pick = k; }
  return pick;
}

/* ---- state, limits and trimming ----------------------------------------------------------------- */

const bytesOf = s => Buffer.byteLength(s, 'utf8');
const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

function makeState(n, entries) {
  const state = {};
  if (n.about) state.about = n.about;
  state.question = n.question;
  state.options = Object.fromEntries(n.sent.map(o => [o.name, o.text]));
  if (n.facts.length) state.facts = Object.fromEntries(n.facts.map(f => [f.name, f.source ? { fact: f.fact, source: f.source } : { fact: f.fact }]));
  for (const e of entries) {
    const field = KINDS[e.kind];
    (state[field] = state[field] || {})[e.key] = e.text;
  }
  return state;
}

function fitter(n, limits, scale) {
  const sizes = Object.values(n.questions).map(q => bytesOf(JSON.stringify(q)));
  const largest = Math.max(...sizes);
  const all = bytesOf(JSON.stringify(n.questions));
  return state => {
    const s = bytesOf(JSON.stringify(state));
    return (s + largest) / BYTES_PER_TOKEN <= limits.question * scale && (s + all) / BYTES_PER_TOKEN <= limits.total * scale;
  };
}

// Where a text may be cut: the starts of Markdown headings, else the starts of blank lines.
function boundaries(text) {
  const heads = []; const blanks = [];
  const re = /\n/g; let m;
  while ((m = re.exec(text))) {
    const at = m.index + 1;
    const rest = text.slice(at, at + 8);
    if (/^#{1,6}\s/.test(rest)) heads.push(at);
    if (/^\r?\n/.test(rest)) blanks.push(at);
  }
  return [heads, blanks];
}
const cutText = (text, at) => {
  const kept = text.slice(0, at).replace(/\s+$/, '');
  return `${kept}\n\n[cut here: ${bytesOf(text) - bytesOf(kept)} bytes left out]`;
};

// Lays the state out: whether it needs the long-context header, and which items go in whole, cut or not.
function layout(n, key, scale = 1) {
  const left = []; const items = [];
  const used = new Set();
  for (const c of n.context) {
    if (credentialNamed(c.name)) { left.push({ item: c.name, why: 'named like a credential' }); continue; }
    if (holdsKey(c.text, key)) { left.push({ item: c.name, why: 'holds a key-shaped text' }); continue; }
    let k = c.name; let i = 2;
    while (used.has(`${c.kind}:${k}`)) k = `${c.name} (${i++})`;
    used.add(`${c.kind}:${k}`);
    items.push({ ...c, key: k });
  }
  const fixed = makeState(n, []);
  if (!fitter(n, LIMITS.long, scale)(fixed)) throw new NoNumber(REASONS.fixedTooLarge);
  const whole = makeState(n, items);
  let longContext = false; let entries = items; const sent = [];
  if (fitter(n, LIMITS.default, scale)(whole)) {
    for (const it of items) sent.push({ item: it.name, bytes: bytesOf(it.text), sha256: sha256(it.text), as: 'whole' });
  } else {
    longContext = true; entries = [];
    const fits = fitter(n, LIMITS.long, scale);
    let cutTried = false;
    for (const it of items) {
      if (fits(makeState(n, [...entries, it]))) {
        entries.push(it);
        sent.push({ item: it.name, bytes: bytesOf(it.text), sha256: sha256(it.text), as: 'whole' });
        continue;
      }
      if (cutTried) { left.push({ item: it.name, why: 'did not fit' }); continue; }
      cutTried = true;
      let best = null;
      for (const points of boundaries(it.text)) {
        let lo = 0; let hi = points.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const text = cutText(it.text, points[mid]);
          if (fits(makeState(n, [...entries, { ...it, text }]))) { best = text; lo = mid + 1; } else hi = mid - 1;
        }
        if (best) break;
      }
      if (!best) { left.push({ item: it.name, why: 'did not fit' }); continue; }
      entries.push({ ...it, text: best });
      sent.push({ item: it.name, bytes: bytesOf(best), sha256: sha256(best), as: 'cut' });
    }
  }
  const state = makeState(n, entries);
  const request = { model: MODEL, state, questions: n.questions };
  const body = JSON.stringify(request);
  const inputTokens = Math.ceil(bytesOf(body) / BYTES_PER_TOKEN);
  return { request, body, longContext, sent, left, estimate: { inputTokens, bytes: bytesOf(body), costUsd: costOf(inputTokens) } };
}

const costOf = tokens => tokens * PRICE_PER_MILLION_TOKENS / 1e6;

/* ---- the spend log and its lock ----------------------------------------------------------------- */

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function lock(lockPath, now = () => Date.now()) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
      fs.closeSync(fd);
      return () => { try { fs.unlinkSync(lockPath); } catch (e) { /* already taken over */ } };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let age = 0;
      try { age = now() - fs.statSync(lockPath).mtimeMs; } catch (s) { continue; }
      if (age > LOCK_STALE_MS) { try { fs.unlinkSync(lockPath); } catch (u) { /* another took it over */ } continue; }
      await sleep(50 + Math.floor(Math.random() * 50));
    }
  }
}

function monthSpent(logPath, at) {
  if (!fs.existsSync(logPath)) return 0;
  const month = at.toISOString().slice(0, 7);
  let sum = 0;
  for (const line of fs.readFileSync(logPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row; try { row = JSON.parse(line); } catch (e) { continue; }
    if (typeof row.ts === 'string' && row.ts.slice(0, 7) === month && Number.isFinite(row.costUsd)) sum += row.costUsd;
  }
  return sum;
}

/* ---- the call ----------------------------------------------------------------------------------- */

// How long to wait before the one retry: the response's retry-after, at most 3 s.
function retryDelay(header) {
  if (header === null || header === undefined || header === '') return RETRY_WAIT_DEFAULT_MS;
  const secs = Number(header);
  const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - Date.now();
  return Math.max(0, Math.min(RETRY_WAIT_MAX_MS, Number.isFinite(ms) ? ms : RETRY_WAIT_DEFAULT_MS));
}

// The explanation in an error body: a 400's HTTPBadRequestError { detail: <text or object> }, a 422's
// HTTPValidationError { detail: [{ loc, msg, type }] }.
function detail(text) {
  let d = text;
  try {
    const j = JSON.parse(text).detail;
    if (typeof j === 'string') d = j;
    else if (Array.isArray(j)) d = j.map(e => `${(e.loc || []).join('.')}: ${e.msg}`).join('; ');
    else if (j && typeof j === 'object') d = j.message || j.msg || JSON.stringify(j);
  } catch (e) { /* not JSON: the text as it is */ }
  return String(d).replace(/\s+/g, ' ').slice(0, 300);
}

async function post(endpoint, body, key, longContext) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  if (longContext) headers[LONG_CONTEXT_HEADER] = 'true';
  let res;
  try {
    res = await fetch(endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
  } catch (e) {
    const why = e && e.name === 'TimeoutError' ? 'no answer in 15 s' : ((e.cause && (e.cause.code || e.cause.message)) || e.message);
    throw new NoNumber(REASONS.unreachable(why));
  }
  let text;
  try { text = await res.text(); } catch (e) { throw new NoNumber(REASONS.unreachable(e.message)); }
  return { status: res.status, retryAfter: res.headers.get('retry-after'), text };
}

// One send, with its one retry on 429 or 529; a 200's body parsed, or no number.
async function send(endpoint, body, key, longContext) {
  let r = await post(endpoint, body, key, longContext);
  if (r.status === 429 || r.status === 529) {
    await sleep(retryDelay(r.retryAfter));
    r = await post(endpoint, body, key, longContext);
    if (r.status === 429) throw new NoNumber(REASONS.rateLimited);
    if (r.status === 529) throw new NoNumber(REASONS.overloaded);
  }
  if (r.status === 401) throw new NoNumber(REASONS.refused);
  if (r.status === 400 && /max_tokens_exceeded/.test(r.text)) return { tooLarge: true };
  if (r.status === 400 || r.status === 422) throw new NoNumber(REASONS.rejected(detail(r.text)));
  if (r.status !== 200) throw new NoNumber(REASONS.unreachable(`HTTP ${r.status}`));
  try { return { json: JSON.parse(r.text) }; } catch (e) { throw new NoNumber(REASONS.unread('the body is not JSON')); }
}

/* ---- reading the answer ------------------------------------------------------------------------- */

// The answer to a question, as TypeSafe's OpenAPI spec defines it (SystemOneResponse, Answer by its
// `type`): a NoulAnswer { type: "noul", noul: <probability of true> }; a ChoiceAnswer { type: "choice",
// choice, confidence, probabilities: { <name>: p } }; a ScoreAnswer { type: "score", score: <the
// probability-weighted level>, confidence, legend, probabilities: { <level>: p } }. Null when the answer
// is not of the type asked or lacks the field read.
const unit = v => Number.isFinite(v) && v >= 0 && v <= 1;
function answerOf(a, type) { return a && typeof a === 'object' && a.type === type ? a : null; }
function choiceProbabilities(a) {
  const c = answerOf(a, 'choice');
  if (!c || !c.probabilities || typeof c.probabilities !== 'object' || Array.isArray(c.probabilities)) return null;
  return Object.values(c.probabilities).every(unit) ? c.probabilities : null;
}
function noulTrue(a) {
  const c = answerOf(a, 'noul');
  return c && unit(c.noul) ? c.noul : null;
}
function scoreOf(a, levels) {
  const c = answerOf(a, 'score');
  if (!c || !Number.isFinite(c.score) || c.score < 0 || c.score > levels - 1) return null;
  return { score: c.score, levels: c.probabilities && typeof c.probabilities === 'object' ? c.probabilities : null };
}

function readAnswer(n, json) {
  const answers = json && json.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new NoNumber(REASONS.unread('no answers'));
  const need = id => { if (!(id in answers)) throw new NoNumber(REASONS.unread(`no answer to ${id}`)); return answers[id]; };
  const options = {};
  let fwd = null; let rev = null;
  if (n.readings.includes('choice')) {
    fwd = choiceProbabilities(need('right_option'));
    rev = choiceProbabilities(need('right_option_reversed'));
    if (!fwd || !rev) throw new NoNumber(REASONS.unread('right_option or right_option_reversed is not a choice answer with probabilities'));
  }
  for (const o of n.sent) {
    const r = {};
    if (fwd) {
      const f = fwd[o.name] ?? 0; const b = rev[o.name] ?? 0;
      r.choice = { ...reading((f + b) / 2), forward: cut2(f), reversed: cut2(b) };
    }
    if (n.readings.includes('noul')) {
      const p = noulTrue(need(`right_${o.name}`));
      if (p === null) throw new NoNumber(REASONS.unread(`right_${o.name} is not a noul answer`));
      r.noul = reading(p);
    }
    if (n.readings.includes('score')) {
      const s = scoreOf(need(`support_${o.name}`), SCORE_LEVELS);
      if (!s) throw new NoNumber(REASONS.unread(`support_${o.name} is not a score answer from 0 to ${SCORE_LEVELS - 1}`));
      r.score = { ...reading(s.score / (SCORE_LEVELS - 1)), score: cut2(s.score), levels: s.levels };
    }
    options[o.caller] = r;
  }
  let anyFits = null;
  if (n.readings.includes('anyFits')) {
    const p = noulTrue(need('any_option_fits'));
    if (p === null) throw new NoNumber(REASONS.unread('any_option_fits is not a noul answer'));
    anyFits = reading(p);
  }
  const extra = Object.fromEntries(Object.keys(n.extra).map(id => [id, answers[id] ?? null]));
  let jevChoice = null; let best = -1;
  if (fwd) {
    for (const o of n.sent) {
      const mean = ((fwd[o.name] ?? 0) + (rev[o.name] ?? 0)) / 2;
      if (mean > best) { best = mean; jevChoice = o.caller; }
    }
  }
  return { options, anyFits, jevChoice, extra };
}

/* ---- evaluate ----------------------------------------------------------------------------------- */

function fixedHoldsKey(n, key) {
  const texts = [n.question, n.about || '', ...n.options.map(o => o.text), ...n.sent.map(o => o.text), ...n.facts.flatMap(f => [f.fact, f.source || '']),
    JSON.stringify(n.extra)];
  return texts.some(t => holdsKey(t, key));
}

// opts: caller (required), dryRun, spendLog, endpoint, env (default process.env), now (a function
// returning a Date; for the tests).
async function evaluate(input, opts = {}) {
  if (!isText(opts.caller)) throw new InputError('--caller is not given');
  const n = normalize(input);
  const env = opts.env || process.env;
  const key = env.TYPESAFE_API_KEY || '';
  const endpoint = opts.endpoint || ENDPOINT;
  const spendLog = opts.spendLog || SPEND_LOG;
  const now = opts.now || (() => new Date());
  try {
    if (fixedHoldsKey(n, key)) throw new NoNumber(REASONS.fixedHoldsKey);
    let plan = layout(n, key);
    if (opts.dryRun) {
      return { status: 'dry-run', request: plan.request, longContext: plan.longContext, estimate: plan.estimate, sent: plan.sent, left: plan.left };
    }
    if (!key) throw new NoNumber(REASONS.noKey);
    const release = await lock(`${spendLog.replace(/\.jsonl$/, '')}.lock`);
    try {
      const spent = monthSpent(spendLog, now());
      if (spent + plan.estimate.costUsd > CAP_USD) throw new NoNumber(REASONS.cap(spent));
      let r = await send(endpoint, plan.body, key, plan.longContext);
      if (r.tooLarge) {
        plan = layout(n, key, RETRY_SCALE);
        r = await send(endpoint, plan.body, key, plan.longContext);
        if (r.tooLarge) throw new NoNumber(REASONS.tooLarge);
      }
      const json = r.json;
      const usage = json && json.usage && Number.isFinite(json.usage.input_tokens) ? json.usage.input_tokens : plan.estimate.inputTokens;
      const model = (json && json.model) || MODEL;
      const costUsd = costOf(usage);
      const line = { ts: now().toISOString(), caller: opts.caller, model, longContext: plan.longContext, inputTokens: usage, bytes: plan.estimate.bytes, costUsd };
      fs.appendFileSync(spendLog, `${JSON.stringify(line)}\n`);
      const read = readAnswer(n, json);
      return {
        status: 'evaluated', model, longContext: plan.longContext, options: read.options, jevChoice: read.jevChoice, anyFits: read.anyFits, extra: read.extra,
        sent: plan.sent, left: plan.left, inputTokens: usage, bytes: plan.estimate.bytes, costUsd, monthUsd: spent + costUsd,
      };
    } finally { release(); }
  } catch (e) {
    if (e instanceof NoNumber) return { status: 'none', reason: e.message };
    throw e;
  }
}

/* ---- the command -------------------------------------------------------------------------------- */

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
}

async function main(argv) {
  const inPath = arg(argv, '--in');
  try {
    if (!inPath) throw new InputError('--in is not given');
    const raw = inPath === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(inPath, 'utf8');
    let input;
    try { input = JSON.parse(raw); } catch (e) { throw new InputError(`the input is not JSON: ${e.message}`); }
    const out = await evaluate(input, {
      caller: arg(argv, '--caller'), dryRun: argv.includes('--dry-run'),
      spendLog: arg(argv, '--spend-log'), endpoint: arg(argv, '--endpoint'),
    });
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return out.status === 'none' ? 3 : 0;
  } catch (e) {
    if (e instanceof InputError || e.code === 'ENOENT') {
      process.stderr.write(`confidence.js: ${e.message}\nusage: confidence.js --in <input.json | -> --caller <label> [--dry-run]\n`);
      return 2;
    }
    throw e;
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => { process.stderr.write(`confidence.js: ${e.message}\n`); process.exitCode = 2; });
}

module.exports = {
  evaluate, normalize, layout, buildQuestions, sentOptions, nameFrom, credentialNamed, holdsKey, retryDelay, monthSpent,
  choiceProbabilities, noulTrue, scoreOf, readAnswer, letter, cut2, InputError, SCORE_LEVELS, NAME_RE,
  DECIDING_FACT, decidingFactQuestion, decidingFactPick,
  WORDING, LIMITS, CAP_USD, PRICE_PER_MILLION_TOKENS, MODEL, ENDPOINT, LONG_CONTEXT_HEADER,
};
