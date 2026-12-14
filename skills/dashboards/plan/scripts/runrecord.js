// A run's record (plan/RULES.md §3, "The units' run records"; §5; §10): the data the work boards and the tracking boards keep of a run,
// written once here and read by every writer and the checks. Not a command.
//   runOf(plan)            the record of a board's run (verify/fixtures/prp-contracts/board.rows.run.json)
//   runProblems(R, at)     what keeps a record from its form, one line each ([] when none)
//   pickRun(R)             a record held to its own fields, nothing else riding along (the org work board's pass-through)
//   unitRecords(plan, dir) on an open tracking board, what each unit Row's mirror should be: unit.run, or for a unit that is itself a
//                          tracking board unit.runs (verify/fixtures/prp-contracts/unit.run.json, its nestedExample)
//   mirrorUnitRecords(plan, dir)   writes them (embed.js), one line per change
//   unitRecordProblems(plan, dir)  { fail, warn } of the unit mirrors (check.js)
// A record is the run's finished step visits net of the waits on the user and the outages, as the Timeline Tile bounds them (lib.js
// timelineSteps()), never the clock from its sizing to its merge: a visit with both bounds recorded is listed and summed (activeMs); one with
// an approximate, unknown or "by" bound, or bounds out of order, is counted in untimed and never summed; the visit running now is neither.
// activeMs is null when no visit is timed, never 0. With them: the Rows by as-built state, the Quality Reviews with their findings by kind,
// the sizing and the merge. No sizing field of a board is read.
"use strict";
const path = require("path");
const L = require("./lib.js"), LV = require("./levels.js");

const RUN_FIELDS = ["visits", "activeMs", "untimed", "rows", "asBuilt", "qa", "sized", "merged"];
const VISIT_FIELDS = ["step", "label", "family", "shade", "from", "to", "ms"];
const QA_FIELDS = ["pass", "verdict", "at", "findings", "route"];
/* a pass's route with its neutral id (GUIDANCE.md §4, "No internal names"): a board recorded before the rename keeps the older ids */
const ROUTE_NEUTRAL = { "rookie-dev": "remediation", "planner-then-rookie-dev": "re-plan-then-remediation" };
const obj = x => !!x && typeof x === "object" && !Array.isArray(x), cnt = x => Number.isInteger(x) && x >= 0, nul = (x, f) => x === null || f(x);
const word = x => typeof x === "string" && /^[a-z][a-z-]*$/.test(x);
const kinds = f => obj(f) ? Object.fromEntries(Object.entries(f).filter(([, x]) => cnt(x))) : null;

function runOf(P) {
  const w = (P && P.wip) || {}, done = L.timelineSteps(P).visits.filter(v => !v.open);
  const timed = done.filter(v => v.ms != null && !v.approx && v.from && v.to && v.from.how === "exact" && v.to.how === "exact"), asBuilt = {};
  (Array.isArray(P.rows) ? P.rows : []).forEach(r => { const s = (r && r.asBuilt && typeof r.asBuilt.state === "string" && r.asBuilt.state) || "pending"; asBuilt[s] = (asBuilt[s] || 0) + 1; });
  return { visits: timed.map(v => ({ step: v.step, label: v.label, family: v.family, shade: v.shade, from: v.from.t, to: v.to.t, ms: v.ms })),
    activeMs: timed.length ? timed.reduce((s, v) => s + v.ms, 0) : null, untimed: done.length - timed.length, rows: Array.isArray(P.rows) ? P.rows.length : 0, asBuilt,
    qa: (Array.isArray(w.qa) ? w.qa : []).filter(obj).map(q => ({ pass: Number.isInteger(q.pass) ? q.pass : null, verdict: typeof q.verdict === "string" ? q.verdict : null,
      at: L.isTime(q.at) ? q.at : null, findings: kinds(q.findings), route: typeof q.route === "string" ? ROUTE_NEUTRAL[q.route] || q.route : null })),
    sized: L.isTime(P.sized) ? P.sized : null, merged: L.isTime((P.asBuilt || {}).at) ? P.asBuilt.at : null };
}

function runProblems(R, at) {
  if (!obj(R)) return [`${at} must be a run record { ${RUN_FIELDS.join(", ")} } (got ${JSON.stringify(R)})`];
  const P = [], FAM = [...L.TL_FAMILIES.map(f => f.id), "other"];
  Object.keys(R).filter(k => !RUN_FIELDS.includes(k)).forEach(k => P.push(`${at} carries ${k}, which a run record does not keep`));
  if (!Array.isArray(R.visits)) P.push(`${at}.visits must be the list of the run's timed visits`);
  else R.visits.forEach((v, i) => { if (!obj(v) || Object.keys(v).some(k => !VISIT_FIELDS.includes(k)) || !word(v.step) || typeof v.label !== "string" || !v.label.trim() || /[\\/]/.test(v.label) || !FAM.includes(v.family)
    || typeof v.shade !== "number" || v.shade < 0 || v.shade > 100 || !L.isTime(v.from) || !L.isTime(v.to) || !cnt(v.ms) || Date.parse(v.to) - Date.parse(v.from) !== v.ms)
    P.push(`${at}.visits[${i}] must be { ${VISIT_FIELDS.join(", ")} }, ms the span of its two recorded bounds (got ${JSON.stringify(v)})`); });
  if (Array.isArray(R.visits)) { const sum = R.visits.reduce((s, v) => s + (obj(v) && cnt(v.ms) ? v.ms : 0), 0);
    if (R.visits.length ? R.activeMs !== sum : R.activeMs !== null) P.push(`${at}.activeMs must be ${R.visits.length ? `the sum of its visits, ${sum}` : "null: a run with no timed visit has no active time, never 0"} (got ${JSON.stringify(R.activeMs)})`); }
  ["untimed", "rows"].forEach(k => { if (!cnt(R[k])) P.push(`${at}.${k} must be a count (got ${JSON.stringify(R[k])})`); });
  if (!obj(R.asBuilt) || Object.entries(R.asBuilt).some(([k, n]) => !word(k) || !Number.isInteger(n) || n < 1) || (cnt(R.rows) && Object.values(R.asBuilt).reduce((s, n) => s + n, 0) !== R.rows))
    P.push(`${at}.asBuilt must count the Rows by as-built state, summing to rows (got ${JSON.stringify(R.asBuilt)})`);
  if (!Array.isArray(R.qa)) P.push(`${at}.qa must be the list of its Quality Reviews`);
  else R.qa.forEach((q, i) => { if (!obj(q) || Object.keys(q).some(k => !QA_FIELDS.includes(k)) || !nul(q.pass, x => Number.isInteger(x) && x > 0) || !nul(q.verdict, word) || !nul(q.at, L.isTime)
    || !nul(q.findings, f => obj(f) && Object.entries(f).every(([k, n]) => word(k) && cnt(n))) || !nul(q.route, word))
    P.push(`${at}.qa[${i}] must be { ${QA_FIELDS.join(", ")} }, findings a count per kind or null (got ${JSON.stringify(q)})`); });
  ["sized", "merged"].forEach(k => { if (!nul(R[k], L.isTime)) P.push(`${at}.${k} must be a time or null (got ${JSON.stringify(R[k])})`); });
  return P;
}

/* the nested form, unit.runs: [{ issue, run }], one per unit of the unit's own tracking board whose board is in the tree */
function runsProblems(list, at) {
  if (!Array.isArray(list) || !list.length) return [`${at} must be a non-empty list of { issue, run }, its units' runs (got ${JSON.stringify(list)})`];
  const P = [], seen = new Set();
  list.forEach((x, i) => { const a = `${at}[${i}]`;
    if (!obj(x) || Object.keys(x).some(k => !["issue", "run"].includes(k)) || !Number.isInteger(x.issue) || x.issue <= 0) { P.push(`${a} must be { issue, run } (got ${JSON.stringify(x)})`); return; }
    if (seen.has(x.issue)) P.push(`${a}: #${x.issue} is listed twice`); seen.add(x.issue);
    P.push(...runProblems(x.run, `${a}.run`)); });
  return P;
}

const pick = (o, ks) => Object.fromEntries(ks.filter(k => k in o).map(k => [k, o[k]]));
function pickRun(R) {
  if (!obj(R)) return null;
  const out = {};
  RUN_FIELDS.forEach(k => { if (!(k in R)) return;
    out[k] = k === "visits" && Array.isArray(R.visits) ? R.visits.map(v => obj(v) ? pick(v, VISIT_FIELDS) : v) : k === "qa" && Array.isArray(R.qa) ? R.qa.map(q => obj(q) ? pick(q, QA_FIELDS) : q) : R[k]; });
  return out;
}

/* A unit's board in the tree, seen from its tracking board's folder: { plan, dir }, or null (no board, one that does not parse, or a
   board of another issue). The folder is the view copy's where lib.js reads one (its view links on). */
function unitBoard(dir, unit) {
  const hit = L.subIssueBoard(dir, unit); if (!hit) return null;
  const plan = L.subIssuePlan(dir, unit); if (!plan) return null;
  return { plan, dir: L.viewedFolder(path.join(dir, hit.folder)) };
}
const unitRows = plan => (plan && Array.isArray(plan.rows) ? plan.rows : []).filter(r => r && r.unit && Number.isInteger(r.unit.issue) && r.unit.issue > 0);
/* What each unit Row's mirror should be, on an open tracking board: { row, unit, want, have, kind }, want { run } for a unit whose board
   is an issue board, { runs } for one whose board is a tracking board (its units' runs, two levels down, in its Rows' order, each read
   from that unit's own board, a closed one as it closed: read, never written), null for a unit with no board in the tree (or a tracking
   unit none of whose units has one); have the Row's { run } or { runs } as it stands, or null. A closed tracking board, or a board that is
   not a tracking board, gives []: it keeps what it holds. */
function unitRecords(plan, dir) {
  if (!plan || plan.kind !== "tracking" || LV.boardClosed(plan)) return [];
  return unitRows(plan).map(r => {
    const b = unitBoard(dir, r.unit); let want = null, kind = b ? (b.plan.kind === "tracking" ? "tracking" : "issue") : "none";
    if (kind === "issue") want = { run: runOf(b.plan) };
    else if (kind === "tracking") { const runs = unitRows(b.plan).map(x => { const c = unitBoard(b.dir, x.unit); return c && c.plan.kind !== "tracking" ? { issue: x.unit.issue, run: runOf(c.plan) } : null; }).filter(Boolean);
      if (runs.length) want = { runs }; }
    const have = r.unit.run !== undefined ? { run: r.unit.run } : r.unit.runs !== undefined ? { runs: r.unit.runs } : null;
    return { row: r, unit: r.unit, want, have, kind };
  });
}
function mirrorUnitRecords(plan, dir) {
  const changes = [];
  unitRecords(plan, dir).forEach(x => {
    if (JSON.stringify(x.have) === JSON.stringify(x.want) && !(x.unit.run !== undefined && x.unit.runs !== undefined)) return;
    delete x.unit.run; delete x.unit.runs;
    if (x.want && x.want.run) { x.unit.run = x.want.run; changes.push(`#${x.unit.issue}: run record mirrored from its board (${x.want.run.visits.length} timed visit${x.want.run.visits.length === 1 ? "" : "s"}, ${x.want.run.untimed} untimed)`); }
    else if (x.want) { x.unit.runs = x.want.runs; changes.push(`#${x.unit.issue}: its units' run records mirrored from their boards (${x.want.runs.map(y => "#" + y.issue).join(", ")})`); }
    else changes.push(`#${x.unit.issue}: run record mirror cleared (${x.kind === "tracking" ? "none of its units has a board in this tree" : "no board of its own in this tree"})`);
  });
  return changes;
}
/* The unit mirrors' form on any board (a malformed one fails: only embed.js writes it), and on an open tracking board the mirrors that lag
   their boards (each a warning; embed.js fixes it): missing, differing from its board, or one embed.js would clear. */
function unitRecordProblems(plan, dir) {
  const fail = [], warn = [], tracking = !!plan && plan.kind === "tracking";
  (plan && Array.isArray(plan.rows) ? plan.rows : []).forEach((r, i) => { if (!r || !obj(r.unit)) return; const at = `rows[${i}] (${r.id}).unit`;
    if (r.unit.run === undefined && r.unit.runs === undefined) return;
    if (!tracking) { fail.push(`${at}.${r.unit.run !== undefined ? "run" : "runs"} on a board that is not a tracking board`); return; }
    if (r.unit.run !== undefined && r.unit.runs !== undefined) fail.push(`${at} carries both run and runs: a unit has a run of its own, or, as a tracking board, its units' runs`);
    if (r.unit.run !== undefined) fail.push(...runProblems(r.unit.run, `${at}.run`));
    if (r.unit.runs !== undefined) fail.push(...runsProblems(r.unit.runs, `${at}.runs`)); });
  if (tracking) unitRecords(plan, dir).forEach(x => { if (JSON.stringify(x.have) === JSON.stringify(x.want)) return; const at = `rows(${x.row.id}).unit (#${x.unit.issue})`;
    if (!x.want) warn.push(`${at}.${x.have.run !== undefined ? "run" : "runs"} is a mirror embed.js would clear (${x.kind === "tracking" ? "none of its units has a board in this tree" : "no board of its own in this tree"})`);
    else if (!x.have) warn.push(`${at}.${x.want.run ? "run" : "runs"} is missing: ${x.want.run ? "its board is" : "its units' boards are"} in this tree (embed.js mirrors it)`);
    else warn.push(`${at}.${x.want.run ? "run" : "runs"} differs from ${x.want.run ? "its board's run" : "its units' runs"} (embed.js rewrites it)`); });
  return { fail, warn };
}

module.exports = { RUN_FIELDS, VISIT_FIELDS, QA_FIELDS, ROUTE_NEUTRAL, runOf, runProblems, runsProblems, pickRun, unitBoard, unitRecords, mirrorUnitRecords, unitRecordProblems };
