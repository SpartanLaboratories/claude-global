#!/usr/bin/env node
// The counts the console agenda's mechanization check takes its task from (R-10134 (Questions), The console agenda,
// step 4): how often lately the team did the same kind of work. It reads the team's ledger and writes nothing.
//
//   node repeats.js [--days <n>] [--min <n>] [--json] [--team <dir>] [--ledger <path>]
//
// It counts two kinds of key, over the ledger lines of the last --days days (default 14):
//   job:<member>/<action>   each job a request line records, an id and attempt counted once: its member the line's
//                           own, else the one desk/config.json's laneMembers give its lane (the lane its row gives, for
//                           a request waiting for its placing), else the one its workerActions give its action, else `?`
//   step:<event>            each line `desk.js append` wrote, stamped `via: "append"`, by its event (or its type); a
//                           line appended before the stamp carries none and is not counted
// A key the console agenda raised (an `agenda-item` of kind `mechanize` naming it as its `key`) and the user answered
// (a `user-decision` or `user-direction` whose `id` is that item's) is left out; one raised and not answered may come
// up again. A key counted fewer than --min times (default 3) is left out.
//
// It prints each key, the most counted first (then the latest, then the key), with its count, its first and last
// time and up to three example ids; --json prints them as a list of {key, count, first, last, examples}.
// --team reads another copy of the team's folder (default ~/.claude/admin-team); --ledger names the ledger itself.
// Exit codes: 0; 2 a usage or read error.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAYS = 14;
const MIN = 3;
const EXAMPLES = 3;

// The ledger's lines, parsed; a line that does not parse is skipped.
function readLedger(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (e) { /* a torn line is skipped */ }
  }
  return out;
}

// The desk's settings: the lanes' members and the actions' workers.
function deskConfig(file = path.join(__dirname, 'desk', 'config.json')) {
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { laneMembers: c.laneMembers || [], workerActions: c.workerActions || {} };
  } catch (e) { return { laneMembers: [], workerActions: {} }; }
}

// The member of a lane, by the desk's laneMembers patterns; null when none matches.
function laneMember(lane, cfg) {
  if (!lane) return null;
  const hit = (cfg.laneMembers || []).find(m => new RegExp(m.pattern).test(lane));
  return hit ? hit.member : null;
}

// Whether a line is a request line, in either of the ledger's forms.
const isRequest = j => !!(j && j.id && (j.type === 'request' || (j.event === 'request' && !j.type)));

// The member a request line's job is for.
function memberOf(j, cfg) {
  const q = j.request || {};
  const action = q.action || q.mode || j.action || null;
  return j.member || laneMember(j.rowLane || j.lane, cfg) || (action && (cfg.workerActions || {})[action]) || '?';
}

// The keys the console agenda raised and the user answered: an agenda-item of kind mechanize whose id a user-decision
// or user-direction names.
function answeredKeys(events) {
  const raised = new Map();
  const answered = new Set();
  for (const e of events) {
    if (e.event === 'agenda-item' && e.kind === 'mechanize' && e.id && e.key) raised.set(e.id, e.key);
  }
  for (const e of events) {
    if ((e.event === 'user-decision' || e.event === 'user-direction') && raised.has(e.id)) answered.add(raised.get(e.id));
  }
  return answered;
}

// The counts, most counted first. o: days, min, now (ms), cfg (deskConfig()).
function countsOf(events, o = {}) {
  const days = o.days == null ? DAYS : Number(o.days);
  const min = o.min == null ? MIN : Number(o.min);
  const now = o.now == null ? Date.now() : o.now;
  const cfg = o.cfg || deskConfig();
  const since = now - days * 24 * 3600 * 1000;
  const skip = answeredKeys(events);
  const keys = new Map();
  const seen = new Set();
  const count = (key, ts, example) => {
    const k = keys.get(key) || { key, count: 0, first: null, last: null, examples: [] };
    k.count += 1;
    if (!k.first || ts < k.first) k.first = ts;
    if (!k.last || ts > k.last) k.last = ts;
    if (example && k.examples.length < EXAMPLES && !k.examples.includes(example)) k.examples.push(example);
    keys.set(key, k);
  };
  for (const j of events) {
    const at = Date.parse(j.ts || '');
    if (Number.isNaN(at) || at < since || at > now) continue;
    if (isRequest(j)) {
      const once = `${j.id}#${j.attempt || 1}`;
      if (seen.has(once)) continue;
      seen.add(once);
      const q = j.request || {};
      const action = q.action || q.mode || j.action || '?';
      count(`job:${memberOf(j, cfg)}/${action}`, j.ts, j.id);
    } else if (j.via === 'append') {
      count(`step:${j.event || j.type || '?'}`, j.ts, j.id || j.request || j.ts);
    }
  }
  return [...keys.values()]
    .filter(k => k.count >= min && !skip.has(k.key))
    .sort((a, b) => (b.count - a.count) || String(b.last).localeCompare(String(a.last)) || a.key.localeCompare(b.key));
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

function main() {
  const team = path.resolve(arg('--team', path.join(os.homedir(), '.claude', 'admin-team')));
  const ledger = path.resolve(arg('--ledger', path.join(team, 'ledger.jsonl')));
  const days = Number(arg('--days', DAYS));
  const min = Number(arg('--min', MIN));
  if (!Number.isFinite(days) || days <= 0 || !Number.isInteger(min) || min < 1) {
    console.error('usage: repeats.js [--days <n>] [--min <n>] [--json] [--team <dir>] [--ledger <path>]');
    return 2;
  }
  const list = countsOf(readLedger(ledger), { days, min });
  if (process.argv.includes('--json')) { console.log(JSON.stringify(list)); return 0; }
  if (!list.length) { console.log(`nothing counted ${min} times or more in the last ${days} days`); return 0; }
  for (const k of list) console.log(`${k.count}  ${k.key}  (${k.first} to ${k.last}; e.g. ${k.examples.join(', ')})`);
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
module.exports = { countsOf, answeredKeys, readLedger, deskConfig, laneMember, memberOf, isRequest };
