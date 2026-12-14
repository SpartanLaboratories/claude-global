#!/usr/bin/env node
// The console agenda as it stands (R-10134 (Questions), The console agenda): the order in which the Coordinator puts
// what waits on the user, read from the question log, the ledger and the hooks. It writes nothing.
//
//   node agenda.js [--json] [--team <dir>]
//
// --team reads another copy of the team's folder (default ~/.claude/admin-team): its questions.jsonl, ledger.jsonl and
// hooks.jsonl. It prints the setting, the agenda's position, the blocking questions, the cycle's six steps from the
// one the agenda is at, the window and the next item; --json prints the same as one object (agendaOf, with window).
//
// The setting: the latest user-direction carrying each key of `agenda`: `quantity` (`one`, `batch` or a whole number;
// `one` when none is set), `featured` (a category, or null) and `running` (true until the user first stops it).
// The position: the latest question-asked or agenda-item whose `step` is 1 to 6. The agenda is at that step while it
// is unfinished (step 2 until five of its questions are put in a row, or none is left to put; step 3 until its hook's
// questions are put in a row, or its work is started), else at the step after it (6 is followed by 1); with no
// position, at step 1. A question-asked line names its question by `log`, or by its `id`, the question's `ledgerId`.
//
// The blocking questions: the open `blocking` ones, in blocking order (questions.js `order`). The steps:
//   1  the first open question of the featured category, blocking ones aside; with none, `pose`: the question of which
//      category is featured next, with the categories that have open questions and their counts; with no open
//      question but blocking ones, nothing
//   2  the first five open questions that are neither blocking nor in the featured category; in the step the agenda
//      is at, less those put in its run, five less as many as were put
//   3  the first hook in the user's queue (hooks.jsonl, its `queue`, open or decided, in the order state-rebuild.js
//      sorts it) whose every assessment is answered and that no open job carries: decided, its work to start
//      (`hook-start`); open, its open questions (`about` or `blocks` naming the hook), blocking ones aside, or with
//      none `pose`, its choices to pose
//   4  the most counted key repeats.js gives (countsOf), the user's answered ones left out (`mechanize`)
//   5  `job-ask` when the direction manager has no open job that carries a change of the user's (a request line's
//      `carries`, desk.js enqueue --carries, its latest state not terminal), its lanes by desk/config.json
//   6  the same for the presenter
// A step with none of these has nothing to put and is passed over. Steps 1 and 2, and step 3 with an open hook, have
// questions; the others never do.
//
// The window (windowOf): every open blocking question, and the questions of the first step from where the agenda is
// that has questions, are to be evaluated; the questions of the next step after it that has questions, within one
// cycle, to be context-prepped; `pose` names a step among those two whose question is not yet logged; `stepOf` maps
// each question of the cycle to its step (`blocking` for a blocking one); `head` is the agenda's next question, the
// first blocking question or else the first question of the window's evaluated step. The window stands whether the
// agenda runs or is stopped.
//
// The next item: the head of the blocking questions that can be answered as written, whether or not the agenda runs;
// else, while it runs, the first step from where it is with something to put, or `waiting` when none has; while it is
// stopped, none. Of questions, as many as the quantity says: one; a batch, the first with those of the step's that
// share its batch (questions.js recheckBatchesOf over the open questions as they stand); a number, that many of those.
// A question that cannot be answered as written is not put, and is named as waiting to be completed.
// Exit codes: 0; 2 a read error.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const Q = require(path.join(__dirname, 'archivist', 'questions.js'));
const R = require(path.join(__dirname, 'repeats.js'));
const LEDGER = require(path.join(__dirname, 'desk', 'ledger.js'));

const STEPS = 6;
const BACKLOG = 5;
const MEMBERS = { 5: 'direction-manager', 6: 'presenter' };
const NAMES = { 1: 'a featured category question', 2: 'five backlogged questions', 3: 'a queued hook', 4: 'a mechanization check',
  5: "the direction manager's job", 6: "the presenter's job" };

// A JSONL file's lines, parsed; a missing file is empty and a line that does not parse is skipped.
function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (e) { /* skipped */ }
  }
  return out;
}

// A step as a line records it: 'blocking', 1 to 6, or null.
function stepValue(v) {
  if (v === 'blocking') return 'blocking';
  const n = Number(v);
  return v !== null && v !== '' && Number.isInteger(n) && n >= 1 && n <= STEPS ? n : null;
}

// The quantity as the user set it: 'one', 'batch' or a whole number from 1; anything else reads as 'one'.
function quantityValue(v) {
  if (v === 'one' || v === 'batch') return v;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 'one';
}

// The setting, from the user-directions that carry `agenda`.
function settingOf(events) {
  const s = { quantity: 'one', featured: null, running: true };
  for (const e of events) {
    if (e.event !== 'user-direction' || !e.agenda || typeof e.agenda !== 'object') continue;
    if ('quantity' in e.agenda) s.quantity = quantityValue(e.agenda.quantity);
    if ('featured' in e.agenda) s.featured = e.agenda.featured == null || e.agenda.featured === '' ? null : String(e.agenda.featured);
    if ('running' in e.agenda) s.running = e.agenda.running !== false;
  }
  return s;
}

// The lines that put an item of the agenda's steps 1 to 6.
const stepLines = events => events.filter(e => (e.event === 'question-asked' || e.event === 'agenda-item') && typeof stepValue(e.step) === 'number');

// The position: the latest line that put an item of steps 1 to 6, or null.
function positionOf(events) {
  const lines = stepLines(events);
  const last = lines[lines.length - 1];
  return last ? { step: stepValue(last.step), ts: last.ts || null, id: last.id || null, event: last.event } : null;
}

// The run of the position's step: the lines at the end that put an item of that step, one after another.
function runOf(events, pos) {
  const lines = stepLines(events);
  const run = [];
  for (let i = lines.length - 1; i >= 0 && stepValue(lines[i].step) === pos.step; i--) run.unshift(lines[i]);
  return run;
}

// The open jobs that carry a change of the user's, each {id, member, carries, state}.
function carryingJobs(events, cfg) {
  const req = {};
  for (const j of events) {
    let st;
    if (LEDGER.isRequest(j)) {
      const r = req[j.id] = req[j.id] || { id: j.id };
      if (Array.isArray(j.carries) && j.carries.length) r.carries = j.carries;
      r.lane = j.rowLane || j.lane || r.lane;
      r.member = j.member || r.member;
      const q = j.request || {};
      r.action = q.action || q.mode || j.action || r.action;
      r.state = j.state || r.state || 'received';
    } else if ((st = LEDGER.stateOf(j)) && req[j.id]) req[j.id].state = st;
    if (j.event === 'request-placed' && req[j.id]) Object.assign(req[j.id], { lane: j.lane || req[j.id].lane, member: j.member || req[j.id].member });
  }
  return Object.values(req)
    .filter(r => r.carries && !LEDGER.TERMINAL.has(r.state))
    .map(r => ({ id: r.id, member: r.member || R.laneMember(r.lane, cfg) || (cfg.workerActions || {})[r.action] || null, carries: r.carries, state: r.state }));
}

// The hooks of the user's queue, head first.
function hookQueue(hooks) {
  return hooks.filter(h => h && h.queue && (h.status === 'open' || h.status === 'decided'))
    .sort((a, b) => String(a.queue).localeCompare(String(b.queue), undefined, { numeric: true }));
}

// Whether every assessment of a hook is answered.
function assessed(h) {
  const a = h.assessment;
  const list = Array.isArray(a) ? a : a && typeof a === 'object' ? Object.values(a) : [];
  return list.every(v => v && v.state === 'answered');
}

// Whether a question is about a hook, or holds it.
function aboutHook(q, id) {
  return (q.about && q.about.kind === 'hook' && q.about.ref === id) || (q.blocks || []).some(b => b && b.kind === 'hook' && b.ref === id);
}

// The agenda as it stands. given: rows (the question log), events (the ledger), hooks, and optionally counts
// (repeats.js countsOf) and cfg (repeats.js deskConfig).
function agendaOf(given) {
  const rows = given.rows || [];
  const events = given.events || [];
  const cfg = given.cfg || R.deskConfig();
  const setting = settingOf(events);
  const { queue } = Q.order(rows);
  const byId = new Map(queue.map(q => [q.id, q]));
  const complete = q => !Q.incompleteWhy(q).length;
  const blocking = queue.filter(q => q.urgency === 'blocking');
  const rest = queue.filter(q => q.urgency !== 'blocking');
  const inFeatured = q => setting.featured !== null && q.category === setting.featured;
  const jobs = carryingJobs(events, cfg);
  const pos = positionOf(events);
  const run = pos ? runOf(events, pos) : [];
  const byLedgerId = new Map(rows.filter(q => q.ledgerId).map(q => [q.ledgerId, q.id]));
  const putInRun = new Set(run.filter(e => e.event === 'question-asked').map(e => e.log || byLedgerId.get(e.id)).filter(Boolean));
  let counts = null;
  const countsNow = () => { counts = counts || given.counts || R.countsOf(events, { cfg }); return counts; };

  const content = (n, inRun) => {
    const base = { step: n, name: NAMES[n] };
    if (n === 1) {
      const list = rest.filter(inFeatured);
      if (list.length) return { ...base, kind: 'questions', ids: [list[0].id], questions: true };
      if (!rest.length) return { ...base, kind: 'none' };
      const categories = {};
      for (const q of rest) if (typeof q.category === 'string' && q.category.trim()) categories[q.category] = (categories[q.category] || 0) + 1;
      return { ...base, kind: 'pose', pose: 'the category featured next', categories, questions: true };
    }
    if (n === 2) {
      const left = inRun ? BACKLOG - run.filter(e => e.event === 'question-asked').length : BACKLOG;
      const list = rest.filter(q => !inFeatured(q) && !(inRun && putInRun.has(q.id))).slice(0, Math.max(0, left));
      return list.length ? { ...base, kind: 'questions', ids: list.map(q => q.id), questions: true } : { ...base, kind: 'none' };
    }
    if (n === 3) {
      if (inRun && run.some(e => e.event === 'agenda-item' && e.kind === 'hook-started')) return { ...base, kind: 'none' };
      const carried = new Set(jobs.flatMap(j => j.carries));
      const h = hookQueue(given.hooks || []).find(x => assessed(x) && !carried.has(x.id));
      if (!h) return { ...base, kind: 'none' };
      if (h.status === 'decided') return { ...base, kind: 'hook-start', hook: h.id, questions: false };
      const list = rest.filter(q => aboutHook(q, h.id) && !(inRun && putInRun.has(q.id)));
      if (list.length) return { ...base, kind: 'questions', hook: h.id, ids: list.map(q => q.id), questions: true };
      if (inRun && putInRun.size) return { ...base, kind: 'none', hook: h.id };
      return { ...base, kind: 'pose', pose: 'its choices', hook: h.id, questions: true };
    }
    if (n === 4) {
      const top = countsNow()[0];
      return top ? { ...base, kind: 'mechanize', key: top.key, count: top.count, examples: top.examples } : { ...base, kind: 'none' };
    }
    const member = MEMBERS[n];
    const mine = jobs.filter(j => j.member === member).map(j => j.id);
    return mine.length ? { ...base, kind: 'none', member, jobs: mine } : { ...base, kind: 'job-ask', member };
  };

  // where the agenda is: the position's step while it is unfinished, else the step after it
  const unfinished = pos && (pos.step === 2 || pos.step === 3) && content(pos.step, true).kind === 'questions';
  const at = !pos ? 1 : unfinished ? pos.step : (pos.step % STEPS) + 1;
  const cycle = [];
  for (let k = 0; k < STEPS; k++) {
    const n = ((at - 1 + k) % STEPS) + 1;
    cycle.push(content(n, k === 0 && unfinished));
  }

  // the questions put at once: one, or those of the list that share the first one's batch, as many as the number says
  const batchOf = new Map();
  Q.recheckBatchesOf(queue).forEach((b, i) => b.forEach(q => batchOf.set(q.id, i)));
  const share = list => {
    if (!list.length) return [];
    if (setting.quantity === 'one') return [list[0].id];
    const same = list.filter(q => batchOf.get(q.id) === batchOf.get(list[0].id)).map(q => q.id);
    return setting.quantity === 'batch' ? same : same.slice(0, setting.quantity);
  };
  const readyBlocking = blocking.filter(complete);
  let next;
  if (readyBlocking.length) next = { kind: 'blocking', ids: share(readyBlocking) };
  else if (!setting.running) next = null;
  else {
    const c = cycle.find(x => x.kind !== 'none');
    if (!c) next = { kind: 'waiting' };
    else if (c.kind === 'questions') {
      const list = c.ids.map(id => byId.get(id));
      next = { ...c, ids: share(list.filter(complete)), toComplete: list.filter(q => !complete(q)).map(q => q.id) };
    } else next = { ...c };
  }
  return { setting, position: pos, at, blocking: blocking.map(q => q.id), cycle, next, stopped: !setting.running, jobs };
}

// The window over an agenda (agendaOf): {evaluated, prepped, pose, stepOf, head}, ids.
function windowOf(agenda) {
  const withQuestions = agenda.cycle.filter(c => c.questions);
  const [first, second] = withQuestions;
  const evaluated = [...agenda.blocking, ...((first && first.ids) || []).filter(id => !agenda.blocking.includes(id))];
  const prepped = ((second && second.ids) || []).filter(id => !evaluated.includes(id));
  const pose = [first, second].filter(c => c && c.kind === 'pose').map(c => ({ step: c.step, pose: c.pose, hook: c.hook || undefined }));
  const stepOf = new Map(agenda.blocking.map(id => [id, 'blocking']));
  for (const c of agenda.cycle) for (const id of c.ids || []) if (!stepOf.has(id)) stepOf.set(id, c.step);
  const head = agenda.blocking[0] || (first && first.ids && first.ids[0]) || null;
  return { evaluated, prepped, pose, stepOf, head };
}

// The agenda read from a copy of the team's folder, with its window.
function agendaFor(team = path.join(os.homedir(), '.claude', 'admin-team')) {
  const rows = Q.readLog(path.join(team, 'questions.jsonl')).rows;
  const events = LEDGER.read(path.join(team, 'ledger.jsonl')).events;
  const agenda = agendaOf({ rows, events, hooks: readJsonl(path.join(team, 'hooks.jsonl')) });
  return Object.assign(agenda, { window: windowOf(agenda) });
}

// One step as a line.
function stepLine(c) {
  const what = c.kind === 'questions' ? `${c.hook ? `${c.hook}, its questions ` : ''}${c.ids.join(', ')}`
    : c.kind === 'pose' ? `to pose: ${c.pose}${c.hook ? ` of ${c.hook}` : ''}${c.categories ? ` (categories: ${Object.entries(c.categories).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'})` : ''}`
      : c.kind === 'hook-start' ? `start ${c.hook}'s work (decided)`
        : c.kind === 'mechanize' ? `${c.key}, counted ${c.count}`
          : c.kind === 'job-ask' ? `ask for a job for the ${c.member} (it has none)`
            : `nothing to put${c.jobs ? ` (its jobs: ${c.jobs.join(', ')})` : ''}`;
  return `${c.step}. ${c.name}: ${what}`;
}

// The next item as a line.
function nextLine(a) {
  const n = a.next;
  if (!n) return 'next: none, the agenda is stopped';
  if (n.kind === 'blocking') return `next: blocking ${n.ids.join(', ')}`;
  if (n.kind === 'waiting') return 'next: waiting, no step has anything to put';
  if (n.kind === 'questions') return `next: step ${n.step}, ${n.ids.length ? n.ids.join(', ') : 'none ready to put'}${n.toComplete.length ? ` (to complete first: ${n.toComplete.join(', ')})` : ''}`;
  return `next: ${stepLine(n).replace(/^\d\. /, `step ${n.step}, `)}`;
}

function main() {
  const i = process.argv.indexOf('--team');
  const team = i > 0 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : undefined;
  const a = agendaFor(team);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ ...a, window: { ...a.window, stepOf: Object.fromEntries(a.window.stepOf) } }));
    return 0;
  }
  const s = a.setting;
  const p = a.position;
  console.log(`agenda: ${s.running ? 'running' : 'stopped'}; quantity ${s.quantity}; featured ${s.featured || 'none'}; last step ${p ? `${p.step} (${p.ts})` : 'none'}`);
  console.log(`blocking: ${a.blocking.length ? a.blocking.join(', ') : 'none'}`);
  console.log(`cycle, from step ${a.at}:`);
  for (const c of a.cycle) console.log(`  ${stepLine(c)}`);
  const w = a.window;
  console.log(`window: evaluated ${w.evaluated.join(', ') || 'none'}; prepped ${w.prepped.join(', ') || 'none'}${w.pose.length ? `; to pose ahead: ${w.pose.map(x => `step ${x.step}, ${x.pose}${x.hook ? ` of ${x.hook}` : ''}`).join('; ')}` : ''}`);
  console.log(a.stopped ? `stopped${a.next ? `; ${nextLine(a)}` : ''}` : nextLine(a));
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
module.exports = { agendaOf, windowOf, agendaFor, nextLine, stepLine, settingOf, positionOf, runOf, carryingJobs, hookQueue, readJsonl, stepValue, quantityValue };
