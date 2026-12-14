#!/usr/bin/env node
// The fast path for a plan-board event (plan/RULES.md §4, "The fast path"): applies what the event's facts alone decide to the board,
// deterministically and with no reasoning, so the team can run it itself in well under five seconds; what needs the folder's
// documents is left to a fill, which enriches the board afterwards (the summary's "enrich" line says whether, and why).
//   node apply-event.js --event <request.json> --worktree <path> [--repo <owner/repo>] [--main <checkout>] [--at <ISO time>]
//                       [--arrived <UTC ISO time>] [--view] [--no-live] [--no-gh] [--json]
// --event      the team protocol's plan-board request (action, event, folder, facts; the message's fenced json block, or the
//              JSON alone)
// --worktree   the worktree the issue's board lives in; the board is <worktree>/<folder>
// --repo       the GitHub slug, owner/repo; held to the request's github and the board's repo. A path to the main checkout is
//              accepted too, read as --main
// --main       the repository's main checkout, where the live repository work board lives (default: the request's repo, else the worktree)
// --at         the event's time (default: facts.at, else now); every stamp the event writes takes it
// --arrived    the request's arrival time at the team, given for a run's event (team-raised events and backfills go without it): a facts.at
//              that is missing, or more than ARRIVAL_TOLERANCE_S (2 minutes) from it, is replaced by the arrival time, and the summary's
//              "arrival" line says so, for the team to tell the run; a facts.at within it is kept. A facts.at more than that before the
//              arrival and before the board's last event, on an event that would take a stage or the step back, is a late delivery: it
//              writes nothing, result "late", and the arrival line and a
//              LATE EVENT warning say so (plan/RULES.md §4, "A late delivery"). A run's event of any time that would take an
//              implementation stage, the step or a Quality Review back by no way back the rules give is a stale report: it writes nothing,
//              result "stale", and the applied line and a STALE REPORT warning say so (plan/RULES.md §4, "A stale report"). The raised time of each open point the
//              event newly raises and the resolved time of each it newly resolves (facts.open; a point carried forward with what the board
//              holds is not read) are held to bounds, not to closeness: a missing one is stamped at the arrival time; one is kept when it is
//              not after the arrival plus the tolerance and, for a resolved time, not before the last event that still showed the point
//              open (the point's shownOpen, stored by the events that showed it open; the board's last event, wip.event, for a point
//              raised before the field); only one outside those bounds is replaced by the arrival time, each stamp and
//              replacement named on the arrival line with its reason. --at, when given, still wins
//              (plan/RULES.md §4, "The event's time")
// --view       the live view only (the land's landing and merge, the post-merge refresh's landed, plan/RULES.md §4, "The live view of a
//              landing"; and a run's board event that arrives after its issue's land is done, which the desk runs with --view and
//              --worktree the main checkout, never onto the tracked board): every board it would write in place (the issue's, its parent
//              tracking board) is written as its view copy under the main checkout's git-ignored docs/plans/.live/view/<folder under
//              docs/plans>/ instead, and read from that copy where one is fresher than the tracked board (lib.js viewOf()); no tracked file
//              is written. The worktree may be the run's, before the merge
//              (--main the checkout; the copy's <base> names the worktree's folder) or the main checkout, after it. A land step raised again is
//              a duplicate; one older than the board's last event is refused. The live repository work board then opens the copies
// --no-live    leave the live repository work board alone; --no-gh builds it from the boards alone (board.js --no-gh)
// --json       print the summary as one JSON object instead of key: value lines
// What it does: reads the request and <worktree>/<folder>/plan.json; applies the event (the step, the stages and the derived as-built
// states, the research questions and phase, the glow, the halt and its resume, the open points, the qa passes, the remediation, the
// questions a halt puts to the user in any step (the interview's, and wip.asked) and their answer at the halt's end, the detail, wip.event and wip.updated, one trail entry, the branch; the snapshot of the step it ended, frozen
// into wip.history.<step>, plan/RULES.md §3, "Finished steps"); re-renders the board onto the current
// template when it is not the verified template plus its data (plan/RULES.md §4, "Every event re-renders the board"); embeds the
// board (its data block and its plan.js sidecar); on a sub-issue applies the standing rule to its parent tracking board (a unit's
// start at sized, complete at an approving qa pass, landed at landed; for a unit that is itself a tracking issue its plan's landing, its units'
// filing, and one level further up its first unit's start) and re-embeds it, which mirrors the unit's run; runs check.js
// (no browser pass) on every board it wrote, once more where the check died in a crash of the Node process with no result (runCheck()), and
// regenerates the live repository work board (board.js --live --refresh-template) at once.
// Writes only the issue's board files, its parent tracking board's files and docs/plans/.live/; never git, never a commit, never the
// committed repository work board. Every file is written through a temporary file and a rename, and on any failure every file it wrote is put
// back as it was: exit 1, nothing changed. Exit 0 when applied, or when the event was already applied (the same event twice changes
// nothing); exit 2 on a usage error; exit 3 when a retime, a reword, a backfill-start or a steps-line is refused, or a land the route line does not
// give, nothing written: a refusal, not a failure (apply-event: refused, the reason on the refused line; the team replies rejected with it;
// plan/RULES.md §4, "A refused correction is no failure").
// The route line (plan/RULES.md §3, "The units' own runs"; §4, the steps-line row): the team-raised steps-line (facts { line: "one-branch", into? })
// puts a tracking board on sizing · interview · research · architecture · sub-issues · implementation · document · landing · merge · landed and
// records wip.line; on it the plan's Document stages are the sub-issues step's, every unit, the last included, lands into the line's branch (asBuilt.into,
// on its board and its Row) and no unit's landing moves or lands the tracking board: the tracking issue's own landing, a run of its own, moves it
// through its own document, landing and merge, and its landed, the branch's merge into the default branch, lands it.
// A sized on a folder with no board lays the foundation itself and then applies the event to it (plan/RULES.md §4, "The foundation"; layFoundation(),
// lib.js foundationPlan()), so the board can be opened within seconds of the run's start: the title, the issue's title and the function from
// the event, the issue on the tracker (not with --no-gh), the parent's unit row or the registry, each from the first that tells it; what none
// tells reads as being written, never invented, and the summary says enrich: yes, for a fill to write it behind the event. Should
// anything fail, it is as any failed event: nothing written, the summary names new.js --at with the event's time.
// Only an explicit signal from the run moves the board's step (plan/RULES.md §4, the implementation-stage and qa-pass rows):
// an implementation-stage's facts.step has no effect and every stage done implies nothing, so the
// step stays at implementation until the run's qa-pass with verdict "running", which opens the qa visit at the event's time; a returned verdict
// with no running before it for that pass still applies, and says so (summary: warnings; wip.qa[].startUnrecorded, which check.js warns on).
// The Document step's event (plan/RULES.md §4, the document row: document, facts.tasks, applied whole; a team-raised state-boards on a
// board in that flow is its state-boards stage), the land in two steps (landing, merge), an approving qa pass leading to the Document step;
// seeding at sized (a run's tree, a worktree or the main checkout, branched after a landing starts the boards the main checkout's live view
// shows landed, seedFromView());
// the team-raised seed (plan/RULES.md §4, its row), the seeding alone, board-less as reseed is: a docs-only branch, which sends no sized and has no
// board, carries the repository's pending corrections through it, with its own unit on its tracking board marked complete where facts.tracking and facts.unit
// name it (seed());
// the team-raised unit-landed (plan/RULES.md §4, its row), with --view after the merge, board-less as seed is: that docs-only unit landed
// on its tracking board's view copy by the standing rule (unitLanded()); and at any unit's landing that is its tracking issue's last, the tracking
// board's own landing once its impact is reconciled (lastUnitLanding()), else named for a fill; never on the route line, where the tracking issue's
// own landing lands it;
// the carry merges (plan/RULES.md §4, "The carry merges"): every copy the seeding, seed or reseed carries is merged into its tracked
// board (lib.js carryMerge(), on the base its landing's merge holds, carryBase()), never written over it, a copy the merge refuses not carried with the copies of
// the same landing, and the copies written deepest first, so a tracking board's embed reads its units' boards seeded (unit.landing kept);
// the team-raised backfill-start (plan/RULES.md §4, its row): one unit's start recorded at its recorded time on a tracking board laid after its units started
// (backfillStart()), its landing too where the unit's board in the tree has landed, one notes.corrections entry; refused as a correction is (exit 3);
// an open point's report outside the tree copied when the point is raised, for the live view (runOpenJobs()), and every open point
// resolved at the land (check.js fails one left open); a test set written by its old number written by its set's name.
// The fast path owns the Timeline (plan/RULES.md §4, "The fast path owns the Timeline"): the merge's time at landed from facts.mergedAt, git in
// the worktree, then the main checkout, then the pull request's merge time from the tracker (mergeTimes(), lib.js ghMergeTime(); not with
// --no-gh), a warning where none tells it, never an enrichment; the seeding at sized records it from git where the landing could not; a
// foundation it lays starts at the event's time.
// Tracking plans land, then file (plan/RULES.md §4, the architecture-signed-off and sub-issues-filed rows): architecture-signed-off moves a tracking board to its plan's document step; its
// land follows; sub-issues-filed, raised after the merge with --view, moves it to "sub-issues", and a final one closes the filing with nothing
// glowing; the first unit's sized seeds that copy, lays the unit's own board and moves the tracking board to implementation. No board is laid ahead
// of its run: boards-created is refused, and an older board's record of it is read and drawn.
// The sizing is never written (levels.js): the laying reads it from the request, else the team's local state, for the kind and the steps line only; a board
// not landed loses any it still holds at this rewrite (lib.js resolveBoard()); a landed one keeps them.
// No private repository is named (plan/RULES.md §1, "Private repositories"; privaterefs.js, at every rewrite, lib.js resolveBoard()): an issue's title or an excerpt
// that names one has the name cut to "…"; any other text that names one, a fact's or one the board already holds, fails the event, nothing written; while a
// sweep of the rule is in its warning stage (GUIDANCE.md §11, "A rule that can fail boards"; system/scripts/sweeplib.js), a text the sweep lists as already on
// a board (a seeded view copy's among them) is written and warned in the summary, naming the sweep, and only a text newly written fails the event.
// Events and fills share the boards' short lock (lib.js lockTree()), held for this whole run: a fill (fill.js) merges onto the latest plan.json behind it and
// waits at most this run's second or two, so neither overwrites the other, and every file is written through a rename (lib.js atomicWrite()).
// A stretch when the run was not running (run-restarted, facts { since, ended, reason }; team-raised; plan/RULES.md §2, "A run not running is not active time"): its
// bounds from the facts alone, recorded once, whichever visit it falls in (lib.js outageSteps()); it bounds the visits and no board mentions
// it (time that is not counted is not mentioned), so it writes no wip.event, no event note and no trail entry (wip.updated still moves).
// One event's recorded time corrected (retime, facts { event, from, to, reason }; team-raised; plan/RULES.md §4, its row): every place the record holds
// the old time moves to the new one (lib.js retimePlan(): plan.sized, the visits and their snapshots, the waits, the questions, the Tests tab's results, on a
// day change its trail entry's date; on a sub-issue its tracking board's record of it too), with one notes.corrections entry; refused, nothing written,
// where the record does not hold the old time, another event is named at it, it bounds a stretch when the run was not running, or the new time crosses
// any other recorded time. No wip.event, no note, no trail entry; a landed or cancelled board takes it, kept as it closed (not re-rendered). Raised again, a duplicate.
// One event's recorded text reworded (reword, facts { event, recordedAt, from, to, reason }; plan/RULES.md §4, its row): every place the
// event's record holds the passage (lib.js rewordPlan(): its reports by their finished time, its detail, its questions by their asked time, a review's
// note, every whole copy, its trail entry; on a sub-issue the tracking board's mirror at the re-embed), one notes.corrections entry keeping the passages as
// digests; refused before nothing is written where the record does not hold it, the event is the team's, the new wording breaks the writers' rule, or the
// board is past its Document commit. Both corrections may be the run's own (raised with --arrived, RUN_SENT): its own
// events only, a retime until its land is sent, a clock reading to the second, never later than the event's arrival can have been.
// A halt in the Document step applies the facts.tasks it carries as a document event does, stamped at the halt's time, the halt otherwise
// unchanged (plan/RULES.md §4, the halted row); the summary's "unread" line names every fact the event carried and no
// path of it read, so none is dropped in silence (trackFacts()).
// The plan stages (plan/RULES.md §3, "The plan stages"; lib.js planStageMove()): a sub-issue's re-pass from its parent, and a writing pass, are seeded
// with their stages by the event that opens the pass (sized, researched, resumed); plan-stage (facts.stage, facts.detail) opens a stage and closes
// the one before it, one trail line, the stage already open writing nothing (read before any refusal); late-update (facts.event plan-stage,
// facts.stage, facts.detail, no facts.at and no --at) records a stage passed over with no time, moving only wip.updated; plan-accepted closes
// them. A late-update with facts.event implementation-stage and facts.stages records an implementation stage built while the run was halted, the
// same way: done with no time (late: true), the other stages' states from facts.stages, the Rows' as-built states derived, the step unmoved
// (plan/RULES.md §3, "The late update of an implementation stage"). A refused plan-stage or late-update writes nothing, and no fill writes it either: the summary says enrich: no. A tracking board's
// architecture step runs as four architecture stages (plan/RULES.md §3, "A multi-system run's architecture step"; wip.architecture): seeded at
// researched, moved by the same two events read at that step, report closed and write consequences opened by architecture-signed-off, the board
// staying at its architecture step until plan-accepted closes them, clears them and moves it on.
// The verdicts at plan acceptance (plan/RULES.md §4, "The verdicts at plan acceptance"; writeVerdicts(), lib.js verdictEntry()): plan-accepted's
// facts.verdicts, one entry per row, writes each row's verdict (its kind and statements) and its options where it holds none, a row's entry whole
// or not at all; the verdict and considered milestones once every row holds them; the summary's "verdicts" line names what it left to the fill.
// Where the board's check fails with them, the event is applied again without them, every file put back first: they never fail the event.
"use strict";
const T0 = Date.now();
const fs = require("fs"), path = require("path"), cp = require("child_process");
const lib = require("./lib.js"), TL = require("./testslib.js");
const dev = require(path.resolve(__dirname, "..", "..", "system", "scripts", "deviation.js"));
const { levelRefs, levelSpans, elideSpans, scrubLevels, nameTestLevels } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "levelrefs.js"));
const { nameRefs, nameSpans, scrubNames, scrubWaits, unambiguous, cleanWritten: cleanWrittenOf } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "namerefs.js"));

const USAGE = "usage: node apply-event.js --event <request.json> --worktree <path> [--repo <owner/repo>] [--main <checkout>] [--at <ISO time>] [--arrived <UTC ISO time>] [--view] [--no-live] [--no-gh] [--json]";
const args = process.argv.slice(2);
require("../../system/scripts/cliargs.js").strict(args, { usage: USAGE, valued: ["event", "worktree", "repo", "main", "at", "arrived"], flags: ["view", "no-live", "no-gh", "json"], max: 0 });
const opt = n => lib.opt(args, n, null), flag = n => lib.flag(args, n);
/* The event's time held to its arrival (plan/RULES.md §4, "The event's time"): a run's facts.at further than this many seconds from the
   request's arrival time (--arrived) is taken for guessed or rounded, and the arrival time stamps the event instead. An open point's raised
   or resolved time is held to bounds instead (holdOpenTime()), and this is how far after the arrival its upper bound lies */
const ARRIVAL_TOLERANCE_S = 120;
const ARRIVED = opt("arrived");
/* a run's own request: every run's event is raised with --arrived, a team-raised one without it (plan/RULES.md §4, "The event's time"), so a
   retime or reword raised with it is the run's own correction, held to a run's limits (the board stores no sender, and --arrived is the one
   mark the team gives every run's event) */
const RUN_SENT = ARRIVED != null;
if (ARRIVED != null && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(ARRIVED) || isNaN(Date.parse(ARRIVED)))) { console.error(`${USAGE}\n(--arrived takes the request's arrival time as an ISO time with its zone, e.g. 2026-11-09T14:03:27Z; got ${JSON.stringify(ARRIVED)})`); process.exit(2); }

/* the summary, printed at the end whatever happens */
const S = { result: null, refused: null, event: null, arrival: null, unread: [], verdicts: null, issue: null, board: null, laid: null, applied: [], enrich: [], rerendered: [], wrote: [], view: [], seeded: [], parent: null, live: null, check: null, warnings: [], defects: [], error: null, restored: 0, unfinished: null };
/* the fast path's own warnings: printed under "warnings" and counted on the check line */
const WARNINGS = S.warnings;
/* the summary's verdicts line at plan-accepted (plan/RULES.md §4, "The verdicts at plan acceptance"): what facts.verdicts wrote and what it
   left to the fill, each row left with its reason; in --json the verdicts field */
const verdictsLine = V => {
  const n = V.written.length + V.kept.length + V.left.length, rowsW = k => `${k} row${k === 1 ? "" : "s"}`;
  const left = V.left.length ? `left to the fill: ${V.left.map(x => `${x.row} (${x.why})`).join(", ")}` : "none left to the fill";
  if (V.dropped) return `not written: ${V.dropped}; ${left}`;
  if (!V.sent) return `none sent; ${left}`;
  return [`${V.written.length} of ${rowsW(n)} written from the facts${V.options.length ? ` (options on ${V.options.length})` : ""}`, V.kept.length ? `${V.kept.length} kept as written` : null, left,
    V.extra.length ? `not written: ${V.extra.map(x => `${x.row || "an entry"} (${x.why})`).join(", ")}` : null].filter(Boolean).join("; ");
};
const say = () => {
  S.ms = Date.now() - T0;
  /* the open points' times stamped or replaced at the arrival (holdOpenTime()) join the event's own on the one arrival line */
  if (OPEN_HELD.size) S.arrival = [S.arrival, ...OPEN_HELD].filter(Boolean).join("; ");
  S.warnings.splice(0, S.warnings.length, ...new Set(S.warnings));
  /* the facts the event carried and did not read (unreadFacts()): only once it applied, when every path it takes has read what it reads */
  S.unread = S.result === "ok" ? unreadFacts() : [];
  if (S.warnings.length && S.check && !/fast-path warning/.test(S.check)) S.check += ` · ${S.warnings.length} fast-path warning${S.warnings.length === 1 ? "" : "s"} (below)`;
  const enrich = S.enrich.length ? "yes" : "no", noWork = S.unfinished ? "no enrichment: the run reports those stages' true states and the event is raised again" : S.result === "refused" ? (LINE_REFUSED && !CORRECTION ? LINE_REFUSED_WHY : CORRECTION_REFUSED) : S.result === "failed" && NO_FILL ? NO_FILL : "the event's facts decide everything it writes";
  if (flag("json")) { console.log(JSON.stringify({ ...S, enrich, why: S.enrich.length ? S.enrich : [noWork] })); return; }
  const L = [["apply-event", S.result], ["refused", S.refused], ["event", S.event], ["arrival", S.arrival], ["issue", S.issue != null ? "#" + S.issue : null], ["board", S.board], ["laid", S.laid],
    ["applied", S.applied.join("; ") || "nothing"], ["verdicts", S.verdicts ? verdictsLine(S.verdicts) : null], ["unread", S.unread.length ? `${S.unread.map(k => "facts." + k).join(", ")} (carried by the event and not read by it: nothing on the board came from ${S.unread.length === 1 ? "it" : "them"})` : null], ["enrich", enrich], ["why", S.enrich.length ? S.enrich.join("; ") : noWork],
    ["rerendered", S.rerendered.join(", ") || "none"], ["wrote", S.wrote.join(", ") || "nothing"], ["view", VIEWING ? S.view.join(", ") || "nothing" : null], ["seeded", S.seeded.length ? S.seeded.join(", ") : null], ["parent", S.parent || "none"], ["live", S.live || "untouched"],
    ["check", S.check || "not run"], ["warnings", S.warnings.length ? S.warnings.map(w => "warn " + w).join(" | ") : null], ["issue defects", S.defects.length ? S.defects.join(" | ") : null], ["error", S.error], ["kept", S.kept || null], ["unfinished", S.unfinished ? S.unfinished.join(", ") : null], ["restored", S.error ? `${S.restored} file${S.restored === 1 ? "" : "s"}, as they were` : null], ["time", `${S.ms} ms`]];
  L.filter(([, v]) => v != null).forEach(([k, v]) => console.log(`${k}: ${v}`));
};
class Refusal extends Error {}
const refuse = m => { throw new Refusal(m); };
/* The facts the event carries and does not read (plan/RULES.md §4, "The fast path"): never dropped in silence. Every top-level key of the
   request's facts is recorded as any path of this run reads it (trackFacts(), a Proxy over the facts); once the event has applied, the summary's
   "unread" line (in --json, the unread field) names each key the event carried that no path read, so the team's reply can pass it on to the run
   (a fact sent at the wrong event, a misspelt key, a field the board has no place for). A copy of the facts with a key set or dropped
   (factsWith()) stays tracked and reads no key itself, as a spread would read every one. facts.at counts as read: --at, when given, overrides it
   knowingly. Only an event that applied (result ok) names any: none is named for an event that was refused or failed, found a duplicate (its
   first application named them) or wrote nothing (result nothing or no-board). */
const FACTS_READ = new Set(), FACTS_RAW = new WeakMap();
let FACTS_KEYS = null;
function trackFacts(o) {
  const p = new Proxy(o, { get(t, k, r) { if (typeof k === "string" && Object.prototype.hasOwnProperty.call(t, k)) FACTS_READ.add(k); return Reflect.get(t, k, r); } });
  FACTS_RAW.set(p, o); return p;
}
function factsWith(f, set, drop) {
  const o = Object.assign({}, FACTS_RAW.get(f) || f); (drop || []).forEach(k => delete o[k]); Object.assign(o, set || {});
  return FACTS_RAW.has(f) ? trackFacts(o) : o;
}
const unreadFacts = () => (FACTS_KEYS || []).filter(k => k !== "at" && !FACTS_READ.has(k));

/* Files: every write is staged (its old bytes kept) and atomic (a temporary file, then a rename); rollback() puts every staged file
   back. A rename can meet a file a browser holds open for a moment (Windows): it is retried briefly. */
const staged = new Map(), madeDirs = [];
/* a tree's docs/plans/.live/sounds/, which board.js --live makes with the spoken clips (sounds.js), counted as made by this event while it is absent */
const soundsMade = t => { const d = path.join(t, "docs", "plans", ".live", "sounds"); if (!fs.existsSync(d)) madeDirs.push(d); };
const atomicWrite = lib.atomicWrite;
const stage = file => { if (!staged.has(file)) staged.set(file, fs.existsSync(file) ? fs.readFileSync(file) : null); };
function put(file, text) {
  stage(file);
  const old = staged.get(file), now = fs.existsSync(file) ? fs.readFileSync(file) : null;
  if (now && Buffer.compare(now, Buffer.from(text)) === 0) return false;
  atomicWrite(file, text);
  return old === null || Buffer.compare(old, Buffer.from(text)) !== 0;
}
function rollback() {
  let n = 0;
  for (const [file, old] of staged) {
    const cur = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (old === null) { if (cur !== null) { fs.rmSync(file, { force: true }); n++; } }
    /* a file whose folder went with it (a view copy board.js --live removed) is put back into the folder made again */
    else if (cur === null || Buffer.compare(cur, old) !== 0) { fs.mkdirSync(path.dirname(file), { recursive: true }); atomicWrite(file, old); n++; }
  }
  /* a clips folder this event's board.js --live made (soundsMade()) holds only the clips it copied there: it goes whole */
  madeDirs.forEach(d => { if (path.basename(d) === "sounds") fs.rmSync(d, { recursive: true, force: true }); });
  madeDirs.reverse().forEach(d => { try { fs.rmdirSync(d); } catch (e) { /* not empty */ } });
  return n;
}
/* every view copy's files under the main checkout's docs/plans/.live/view/ (plan.json, dashboard.html, plan.js), for the staged set */
function viewCopyFiles(main) {
  const out = [], walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    if (es.some(e => e.isFile() && e.name === "plan.json")) ["plan.json", "dashboard.html", "plan.js"].forEach(f => { if (fs.existsSync(path.join(d, f))) out.push(path.join(d, f)); });
    es.filter(e => e.isDirectory()).forEach(e => walk(path.join(d, e.name))); };
  walk(path.join(main, ...lib.VIEW));
  return out;
}

/* The request: the protocol's plan-board JSON, alone or as the message's fenced json block. */
function readRequest(file) {
  let t; try { t = fs.readFileSync(file, "utf8"); } catch (e) { refuse(`cannot read the request ${file}: ${e.message}`); }
  try { return JSON.parse(t); } catch (e) { /* a message: its json block */ }
  const m = t.match(/```json\s*\n([\s\S]*?)\n\s*```/);
  if (!m) refuse(`the request ${file} is neither JSON nor a message with a fenced json block`);
  try { return JSON.parse(m[1]); } catch (e) { refuse(`the request's json block does not parse: ${e.message}`); }
}

const ID = /^[a-z0-9][a-z0-9-]*$/, STEPS = ["sizing", "interview", "research", "architecture", "sub-issues", "boards", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "state-boards", "merge", "landed", "halted", "escalated", "cancelled"];
/* the remediation routes (plan/RULES.md §5, "Quality Reviews"): their ids name no role; a request (or a board) that carries the
   older ids, each named for a role, is read through routeId() and written with the new ones */
const ROUTES = ["on-the-spot", "remediation", "re-plan-then-remediation"], SSTATES = ["done", "current", "todo"];
/* a qa pass's counts by kind and by severity from facts.qa: flat (facts.qa {doc, test, code, severity}, the protocol's form), else nested as
   facts.qa.findings {documentation|doc, test, code}, which a run may send (KotlinBottools #23, Quality Review 1: its nested counts had been
   dropped, the findings line left with no kinds), else a level deeper as facts.qa.findings {byKind, bySeverity} (GeneralTools #25, Quality
   Review 1: both had been dropped, the pass recorded with no counts). The first count of a kind wins, a flat one first, so a facts.qa.doc
   naming the report leaves a nested documentation count standing; the severities from facts.qa.severity, else bySeverity, else the
   severities written beside the kinds in facts.qa.findings ({test, code, minor, other}: KotlinBottools #64, Quality Review 1, whose two
   severities had been dropped, the findings line left with the kinds alone). */
function qaCounts(Q) {
  const obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : null, pick = (...v) => v.find(n => Number.isInteger(n) && n >= 0);
  const QF = obj(Q && Q.findings) || {}, QK = obj(QF.byKind) || {};
  const QB = Object.fromEntries(lib.FINDING_SEVERITIES.filter(k => Number.isInteger(QF[k]) && QF[k] >= 0).map(k => [k, QF[k]]));
  const QS = obj(Q && Q.severity) || obj(QF.bySeverity) || obj(QF.severity) || QB;
  const findings = {}, severity = {};
  [["documentation", pick(Q.documentation, Q.doc, QF.documentation, QF.doc, QK.documentation, QK.doc)], ["test", pick(Q.test, QF.test, QK.test)], ["code", pick(Q.code, QF.code, QK.code)]].forEach(([k, n]) => { if (n != null) findings[k] = n; });
  Object.keys(QS).forEach(k => { if (Number.isInteger(QS[k]) && QS[k] >= 0) severity[k] = QS[k]; });
  return { findings, severity };
}
/* a qa verdict's neutral word (facts.qa.verdict, as a run writes it): approved, changes-requested, running, else null */
const qaVerdict = x => { const v = String(x || "").toLowerCase(); return /^(approved?|pass(ed)?|ok)$/.test(v) ? "approved" : /change|fail|reject|request/.test(v) ? "changes-requested" : /running/.test(v) ? "running" : null; };
const ROUTE_OLD = { "rookie-dev": "remediation", "planner-then-rookie-dev": "re-plan-then-remediation" };
const routeId = r => (typeof r === "string" && ROUTE_OLD[r]) || r;
/* a step named in the run's own words (plan/RULES.md §4, "The fast path", the wip.step row): "implement", the pipeline's name of its implementation step. Any
   event that reads facts.step may use it; an implementation-stage reads none (its facts.step has no effect, applyEvent()) */
const STEP_ALIASES = { implement: "implementation", implementing: "implementation" };
/* a step written as the run's own step list labels it (SpartanGraphics #3: "2. Plan (applying the verification's edits)"): the step's
   number before its name ("2.", "2)", "6.1") and one aside in parentheses after it are the label's, not the step's; the name left is read
   in any case ("Plan" is plan, "QA" is qa), through STEP_ALIASES and, on a tracking board, TRACKING_PLAN_WORDS, as any other. A name that
   is still no step of the board is warned on (STEP UNKNOWN). */
const stepLabel = s => s.replace(/^\d+(?:\.\d+)*[.)]?\s+(?=\S)/, "").replace(/\s*\([^()]*\)$/, "").trim();
/* a tracking board has no plan step (plan/RULES.md §3): its run's plan step is its architecture, so a facts.step in these words, on any
   event, is read as the board's architecture step (trackingArchStep()) and never opens wip.plan (KotlinBottools #2;
   §4, "The fast path", the wip.step row). On an issue board "planning" stays unread: there it may name research's planning phase. */
const TRACKING_PLAN_WORDS = new Set(["plan", "planning"]);
/* The column a step's trail entry sits in. */
const STEP_COLUMN = { "sub-issues": "considered", boards: "considered", sizing: "gap", interview: "gap", research: "gap", architecture: "considered", plan: "verdict", branch: "built", implementation: "built", qa: "built", remediation: "built", document: "built", landing: "built", "state-boards": "built", merge: "built", landed: "built", cancelled: "built" };
/* every step in a sentence, and the routes, by their names (passnames.js: one home for each name a board shows) */
const STEP_WORDS = lib.STEP_WORDS, stepWords = lib.stepWords;
const ROUTE_WORDS = lib.ROUTE_WORDS;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const code = s => "`" + s + "`";
/* a retime's time as the record writes one: UTC, to the second */
const retimeStamp = s => new Date(s).toISOString().replace(/\.\d+Z$/, "Z");

/* One event, applied to a copy of the board. Deterministic: the same board, facts and time give the same result. Returns
   { plan, applied, enrich, parentOp } — parentOp the standing rule's move on the parent tracking board, or null. */
function applyEvent(orig, ev, facts, req, now) {
  const plan = JSON.parse(JSON.stringify(orig)), applied = [], enrich = [], resolved = [], today = now.slice(0, 10);
  const w = plan.wip = plan.wip && typeof plan.wip === "object" ? plan.wip : {};
  /* Only an explicit signal from the run moves the board's step (plan/RULES.md §4, the implementation-stage and qa-pass rows): an implementation-stage's
     facts.step has no effect, whatever it names, "remediation" included, and every stage done does not imply qa: the step stays at
     implementation until the run's qa-pass with verdict "running". Remediation is recognised from the report alone: facts.remediation, or a
     report while the board stands at remediation, which is that remediation's, so a "qa" sent after one is ignored too and the board waits
     for the running event. */
  let remed = false;
  if (ev === "implementation-stage") {
    const said = typeof facts.step === "string" ? facts.step.trim() : "", rest = factsWith(facts, null, ["step"]);
    remed = !!facts.remediation || (["halted", "escalated"].includes(w.step) ? w.resume : w.step) === "remediation";
    facts = rest;
    if (said) applied.push(`facts.step ${JSON.stringify(said)} ignored: an implementation-stage moves no step of its own`);
  }
  /* the step the facts name on any other event, in the run's own words where they differ from the board's (plan/RULES.md §4,
     "The fast path", the wip.step row: "implement" is the implementation step); a facts.step that names no step is warned on, never dropped silently, and the step is derived
     from the event: the field is dropped, so no event takes it for a step (a resumed returns to the board's wip.resume) */
  if (ev === "step-complete" && typeof facts.step === "string" && facts.step.trim()) { applied.push(`facts.step ${JSON.stringify(facts.step.trim())} ignored: a step-complete moves no step`); facts = factsWith(facts, null, ["step"]); }
  /* a plan stage moves no step either (plan/RULES.md §3, "What the event writes"): its facts.step has no effect */
  if (["plan-stage", "late-update"].includes(ev) && typeof facts.step === "string" && facts.step.trim()) { applied.push(`facts.step ${JSON.stringify(facts.step.trim())} ignored: a ${ev} moves no step`); facts = factsWith(facts, null, ["step"]); }
  if (typeof facts.step === "string" && facts.step.trim()) {
    const said = facts.step.trim(), name = stepLabel(said), low = name.toLowerCase(), tplan = plan.kind === "tracking" && TRACKING_PLAN_WORDS.has(low);
    let step = tplan ? trackingArchStep(w) : STEP_ALIASES[low] || (STEPS.includes(low) ? low : said);
    /* on the route line the plan's own Document step is recorded inside the sub-issues step (plan/RULES.md §3, "The units' own runs"): a
       facts.step naming it before the units' runs reads as that step */
    const lineDoc = step === "document" && lib.oneBranch(plan) && lib.lineBeforeUnits(plan);
    if (lineDoc) step = "sub-issues";
    if (!STEPS.includes(step)) {
      facts = factsWith(facts, null, ["step"]);
      WARNINGS.push(`STEP UNKNOWN: facts.step ${JSON.stringify(said)} is no step of the board (${STEPS.join(", ")}): the step is derived from the event`);
    } else if (step !== facts.step) { facts = factsWith(facts, { step }); applied.push(`facts.step ${JSON.stringify(said)} read as ${step}${tplan ? " (a tracking board has no plan step: its run's plan is its architecture)" : lineDoc ? " (on the route line the plan's documents are recorded inside the sub-issues step)" : ""}`); }
  }
  /* a steps line written before the landing's three steps takes state-boards and merge after its landing, at any
     event of a board still in flight (a landed or cancelled board keeps its line) */
  /* a steps line written before the Document step takes it before its landing, and merge after it, at any event of a
     board in flight whose run has not reached its landing; a run at its landing or past it keeps the older three landing steps
     (landing, state-boards, merge; lib.js documentSteps()); a landed or cancelled board keeps its line */
  if (ev !== "step-complete" && ev !== "late-update" && Array.isArray(w.steps) && !["built", "abandoned"].includes(plan.status) && !["landed", "cancelled"].includes(w.step)) { const ls = lib.documentSteps(w.steps, lib.shownStep(w)); if (ls !== w.steps) { w.steps = ls; applied.push(`wip.steps: ${ls.includes("document") ? "the Document step before the landing, merge after it" : "state-boards and merge after the landing"}`); } }
  const rows = Array.isArray(plan.rows) ? plan.rows : [], ids = new Set(rows.map(r => r && r.id)), tracking = plan.kind === "tracking";
  /* a text from the facts, as one line; a sizing in it (GUIDANCE.md §4) is never written: the phrase is
     reworded or elided as levelrefs.js scrubLevels() says (its scope phrase becomes the unit's scope on a sub-issue's board, the issue's
     elsewhere; a numbered sizing before a noun elided; a sizing label dropped), and the text is left out only when a sizing would remain; a
     fill is asked for either way */
  const scope = plan.parent ? "unit" : "issue";
  /* an identifier (the branch, the version) is never reworded: one that names a sizing is left out, as before */
  const IDENT = new Set(["branch", "version"]);
  /* then an internal name (GUIDANCE.md §4, "No internal names"; namerefs.js scrubNames()): the pipeline's agents,
     sessions and roles and the approval flow are never written either: namerefs.js scrubNames() drops an agent phrase, writes a possessive as the article
     and a role before its work as the work, and drops an aside on the approval flow; a text that still names a barred name, whatever
     the words around it, is left out and named for a fill */
  const shortJ = r => JSON.stringify(r.length > 80 ? r.slice(0, 79) + "…" : r);
  const txt = (v, field) => {
    if (typeof v !== "string" || !v.trim()) return null;
    let s = v.replace(/\s+/g, " ").trim();
    /* a test set written by its old number is written by its set's name ("L2 test" → "component test", "L2 component" → "component";
       levelrefs.js nameTestLevels()): a rewording the facts alone decide */
    if (!IDENT.has(field)) { const nt = nameTestLevels(s); if (nt.named.length) { s = nt.text; applied.push(`facts.${field}: ${nt.named.join(", ")} written by ${nt.named.length === 1 ? "its set's name" : "their sets' names"} (${nt.as.join(", ")})`); } }
    /* a qa pass is named "Quality Review N" (passnames.js renamePassText(); "qa pass 1's fixes" → "Quality Review 1's fixes"): a rewording
       the facts alone decide, so neither a run nor a fill brings the older wording back */
    if (!IDENT.has(field)) { const qr = lib.renamePassText(s); if (qr !== s) { applied.push(`facts.${field}: ${lib.passRefs(s).map(h => JSON.stringify(h)).join(", ")} written as "${lib.PASS_NAME} N"`); s = qr; } }
    if (levelRefs(s).length) {
      const r = IDENT.has(field) ? null : scrubLevels(s, { scope });
      if (!r) { enrich.push(`facts.${field} names a grade, which a board never shows: not written`); return null; }
      enrich.push(`facts.${field} named a grade, which a board never shows: written reworded (${shortJ(r)})`);
      s = r;
    }
    /* a wait on the user reads "waiting on you" (GUIDANCE.md §4; namerefs.js scrubWaits()): a rewording the facts alone decide */
    if (!IDENT.has(field)) s = scrubWaits(s);
    if (!nameRefs(s).length) return s;
    const n = IDENT.has(field) ? { text: s, left: nameRefs(s) } : scrubNames(s);
    if (n.left.some(unambiguous)) { enrich.push(`facts.${field} names ${n.left.map(h => JSON.stringify(h)).join(", ")}, an internal name a board never shows: not written`); return null; }
    if (n.left.length) { enrich.push(`facts.${field} names ${n.left.map(h => JSON.stringify(h)).join(", ")}: written as it is; reword it if it names the pipeline's role rather than the code's`); return n.text; }
    enrich.push(`facts.${field} named an internal name, which a board never shows: written reworded (${shortJ(n.text)})`);
    return n.text;
  };
  /* a step derived from the board, not the facts (sized, resumed): plan on a tracking board, an older board's, reads as its architecture step */
  const tPlan = s => tracking && s === "plan" ? trackingArchStep(w) : s;
  const setStep = s => { if (w.step !== s) { w.step = s; w.since = now; applied.push(`wip.step ${s}`); } };
  const stopped = s => s === "halted" || s === "escalated";
  /* the plan step's pass opened where none stands (plan/RULES.md §3, "The plan stages"): a sub-issue's re-pass from its parent, any other issue's
     writing pass; with its plan stages, the first current at the event's time, on a line that has them (a research step on its steps line) where
     `staged` (a sized opens them on a sub-issue alone: another issue sized at its plan writes a small fix's plan, which has none, or checks the
     existing plan, which its detail says and the sized records as a re-pass from existing instead) */
  const openPass = staged => {
    w.plan = plan.parent ? { state: "re-pass", from: "parent", since: now } : { state: "writing", since: now };
    const sids = staged && lib.planStagesLine(plan) ? lib.planPassIds(w.plan) : null;
    if (sids) w.plan.stages = lib.seedPlanStages(sids, now);
    applied.push(`wip.plan ${w.plan.state}${sids ? `, with its ${sids.length} plan stages, ${sids[0]} current` : ""}`);
  };
  /* a tracking board's architecture stages seeded (plan/RULES.md §3, "A multi-system run's architecture step"): by the event that puts the board at
     its architecture step from another step (researched, a sized or a resumed naming it), where none stand, write current at the event's time. A
     board that already stood at its architecture step with none (a halt there included, or an older board left at "plan", which reads as it) is
     from before them, and keeps the step without them. */
  const shown0 = lib.shownStep(orig.wip || {});
  const openArch = () => {
    if (!tracking || lib.archStagesOf(w).length || ["architecture", "plan"].includes(shown0) || lib.shownStep(w) !== "architecture") return;
    w.architecture = { stages: lib.seedPlanStages(lib.ARCH_STAGES, now) };
    applied.push(`wip.architecture, with its ${lib.ARCH_STAGES.length} architecture stages, write current`);
  };
  const curStage = () => (w.stages || []).find(x => x && x.state === "current") || null;
  /* a facts.stage that is a stage's id ("S5"), else null: a sentence such as "S5 done; S6 current" is not an id */
  const stageIdOf = v => { const t = typeof v === "string" ? v.trim() : ""; return t && (w.stages || []).some(x => x && x.id === t) ? t : null; };
  let reportedStage = null, testStages = null;
  const builtCells = list => [...new Set((list || []).map(String).filter(id => ids.has(id)))].map(id => id + ".built");
  /* the rows the facts name: facts.rows, the protocol's form, else facts.qa.rows, nested with the pass that found them, as a run may send them
     (GeneralTools #25, Quality Review 1: its rows had been dropped, the whole As built column left glowing). An empty list names no rows:
     it is read as none given, so the cells already glowing (a fill's) are kept and a resend never puts them out (KotlinBottools #64) */
  const factRows = () => { const pick = x => Array.isArray(x) && x.some(y => typeof y === "string") ? x : null;
    const r = pick(facts.rows) || (facts.qa && pick(facts.qa.rows)); return r ? r.filter(x => typeof x === "string") : null; };
  /* wip.current for a step, by the step-to-column map (plan/RULES.md §3; lib.js GLOW_MAP) */
  const glow = step => {
    const m = lib.GLOW_MAP[step]; if (!m) return w.current || [];
    if (m.kind === "none") return [];
    if (m.kind === "columns") return m.cols.slice();
    if (m.kind === "research") return lib.researchGlow(plan).current;
    /* a tracking board filing its units (an older board also creating their boards): each unit row not done in the step glows on its own (lib.js filingGlow()) */
    if (m.kind === "filing") return lib.filingGlow(plan, step);
    if (m.kind === "cells") return (w.current || []).map(String).filter(a => a.split(".").length === 2);
    if (tracking) return (w.current || []).map(String).filter(a => /\.built$/.test(a) && rows.some(r => r.id === a.split(".")[0] && r.unit));
    /* an issue board: the cells of the rows the current stage touches; the whole As built column, ["built"], when it touches no rows
       or no stage is current (plan/RULES.md §3) */
    if (step === "implementation") { const c = curStage(), cells = c ? builtCells(c.rows) : []; return cells.length ? cells : ["built"]; }
    /* remediation: the rows the qa findings touch (facts.rows), else the cells already glowing, else the whole column while unknown */
    const fr = factRows(); if (fr) { const cells = builtCells(fr); return cells.length ? cells : ["built"]; }
    const keep = (w.current || []).map(String).filter(a => /\.built$/.test(a) && ids.has(a.split(".")[0]));
    return keep.length ? keep : ["built"];
  };
  const setGlow = step => {
    const g = glow(step);
    if (JSON.stringify(g) !== JSON.stringify(w.current || [])) { w.current = g; applied.push(`wip.current ${g.length ? g.join(", ") : "empty"}`); }
    /* a row the facts name that is not on the board is reported by its id, as facts.tests reports one (testslib.js): the facts did name rows, the board holds none of them */
    if (step === "remediation" && !tracking) { const fr = factRows() || [], off = [...new Set(fr.filter(x => !ids.has(x)))], full = g.length === 1 && g[0] === "built";
      if (fr.length && full && off.length === fr.length) enrich.push(`facts.rows names no row on this board: ${off.join(", ")} (the whole As built column glows until the presenter names them)`);
      else if (off.length) enrich.push(`facts.rows names rows not on this board (${off.join(", ")}): left out`);
      else if (full) enrich.push("the rows the qa findings touch are not known from the facts: the whole As built column glows until the presenter names them"); }
  };
  let detail = txt(facts.detail, "detail"), note = txt(facts.note, "note"), trail = null, parentOp = null;
  /* the Document step's stages a halt in it applied (the halted case below), so the visit the halt ended holds them as reported */
  let haltTasks = false;
  /* a late report keeps the WIP line the step wrote (keepLine, the implementation-stage case below) */
  let keepLine = false;
  /* a steps-line on a stopped board ends no visit: its wait runs on (noFreeze, the steps-line case below) */
  let noFreeze = false;
  /* the plan's pass with its stages closed by plan-accepted, for the visit it freezes (planClosed, the plan-accepted case below) */
  let planClosed = null;
  /* a tracking board's architecture stages closed by plan-accepted, for the architecture visit it freezes (archClosed) */
  let archClosed = null;
  /* the verdicts plan-accepted wrote from facts.verdicts and the rows it left to the fill (writeVerdicts(), below), for the summary */
  let verdicts = null;
  /* the Tests tab is due an update when a stage is reported done or a qa pass returns its verdict (plan/RULES.md §2, "The Tests tab") */
  let testsDue = false;
  const research = () => (w.research = w.research && typeof w.research === "object" ? w.research : { phase: null, drafted: 0, since: {} });
  const setPhase = ph => { const r = research(); r.since = r.since && typeof r.since === "object" ? r.since : {}; if (r.phase !== ph) { r.phase = ph; r.since[ph] = now; applied.push(`wip.research.phase ${ph}`); } };
  const qs = () => (w.questions = Array.isArray(w.questions) ? w.questions : []);
  const openList = () => { const q = qs(); return q.filter(x => !["returned", "verifying", "complete"].includes(lib.qState(x))).map(x => code(x.question)); };
  const researchDetail = () => { const q = qs(), ret = q.filter(x => x.findings != null).length;
    return q.length ? `Research: ${ret} of ${plural(q.length, "question")} returned${openList().length ? "; open: " + openList().join(", ") : ""}.` : "Research: the questions are being drafted."; };
  const docRef = f => fs.existsSync(path.join(DIR, f)) ? f : null;
  /* The verdicts at plan acceptance (plan/RULES.md §4, "The verdicts at plan acceptance"): each row's verdict, its kind and its statements, from
     facts.verdicts, and its options where it holds none; a row's entry written whole or not at all (lib.js verdictEntry()), every text through
     txt(); a row whose verdict is written already keeps it; an entry for no row is never matched by its name. The verdict milestone, and the
     considered one where options were written, once every row holds its options and its verdict. What it leaves is named, for the fill. Read at
     plan-accepted alone. */
  const writeVerdicts = () => {
    const given = facts.verdicts, sent = Array.isArray(given);
    const V = { sent: sent || !!VERDICTS_DROPPED, written: [], kept: [], options: [], left: [], extra: [], notes: [] };
    if (VERDICTS_DROPPED) V.dropped = VERDICTS_DROPPED;
    if (given != null && !sent) V.extra.push({ row: null, why: "facts.verdicts is not a list: nothing read from it" });
    const byRow = new Map(), rowOf = id => rows.find(r => r && r.id === id);
    (sent ? given : []).forEach((e, i) => {
      const id = e && typeof e === "object" && !Array.isArray(e) && typeof e.row === "string" ? e.row.trim() : null;
      if (!id) { V.extra.push({ row: null, why: `facts.verdicts[${i}] names no row` }); return; }
      if (!rowOf(id)) { V.extra.push({ row: id, why: "no row of the board has this id" }); return; }
      if (byRow.has(id)) { V.extra.push({ row: id, why: `named twice: facts.verdicts[${i}] not read` }); return; }
      byRow.set(id, e); });
    const plain = t => String(t).replace(/\s+/g, " ").trim(), pairs = ss => JSON.stringify((ss || []).map(s => [plain(s.text), String(s.ref || "").trim()]));
    rows.forEach(r => {
      if (!r || !r.id) return;
      const e = byRow.get(r.id), holds = Array.isArray(r.options) && r.options.length > 0;
      if (lib.verdictWritten(r.verdict)) { V.kept.push(r.id);
        if (e) { const K = lib.verdictEntry(e, DIR, plain); if (!K.verdict || pairs(K.verdict.statements) !== pairs(lib.stmtList(r.verdict))) V.extra.push({ row: r.id, why: "its verdict is written already and the entry differs: not written (a factual error is corrected in place, a change of mind goes in column 4)" }); }
        return; }
      if (!e) { V.left.push({ row: r.id, why: sent ? "no entry" : VERDICTS_DROPPED ? "the facts' verdicts were not written" : "no facts.verdicts" }); return; }
      const E = lib.verdictEntry(e, DIR, (t, f) => txt(t, `verdicts.${r.id}.${f}`), s => levelRefs(s).length ? "names a grade, which a board never shows" : null);
      if (E.why) { V.left.push({ row: r.id, why: E.why }); return; }
      if (!holds && !E.options) { V.left.push({ row: r.id, why: "it holds no option and the entry gives none" }); return; }
      r.verdict = Object.assign({}, r.verdict && typeof r.verdict === "object" && !Array.isArray(r.verdict) ? r.verdict : {}, E.verdict);
      if (!holds) { r.options = E.options; V.options.push(r.id); }
      else if (E.options) { const have = new Set(r.options.map(o => o && o.id)), add = E.options.filter(o => !have.has(o.id)).map(o => o.id);
        V.extra.push({ row: r.id, why: `its options are written already: the entry's options not written${add.length ? `; ${add.join(", ")} for the fill, the plan's addition` : ""}` }); }
      V.written.push(r.id);
      E.notes.forEach(n => V.notes.push(`${r.id}: ${n}`));
    });
    const all = rows.length > 0 && rows.every(r => r && lib.verdictWritten(r.verdict) && Array.isArray(r.options) && r.options.length > 0);
    if (all && sent) {
      const ms = plan.milestones = Array.isArray(plan.milestones) ? plan.milestones : [];
      const asked = typeof facts.plan === "string" && /\.md$/.test(facts.plan.trim()) ? facts.plan.trim().replace(/\\/g, "/") : null;
      const fromFacts = asked ? [path.relative(DIR, path.join(ROOT, asked)).split(path.sep).join("/"), asked].find(f => !f.startsWith("..") && docRef(f)) : null;
      const ref = tracking ? docRef("architecture.md") : fromFacts || docRef("plan.md");
      if (V.options.length && !ms.some(m => m && m.column === "considered")) { ms.push({ column: "considered", label: "Options weighed", date: today, ...(ref ? { ref } : {}) }); applied.push("milestone considered"); }
      if (!ms.some(m => m && m.column === "verdict")) { ms.push({ column: "verdict", label: tracking ? "Architecture final" : "Plan accepted", date: today, ...(ref ? { ref } : {}) }); applied.push("milestone verdict"); }
    }
    if (V.written.length) applied.push(`verdicts written from the facts: ${V.written.join(", ")}${V.options.length ? ` (options on ${V.options.join(", ")})` : ""}`);
    V.notes.forEach(n => enrich.push(`verdicts: ${n}`));
    V.extra.forEach(x => enrich.push(`verdicts: ${x.row ? x.row + ": " : ""}${x.why}`));
    return V;
  };
  /* the note, detail and trail entry of a remediation report: facts.stage (what the report says it reached) first, else the
     stages done and the current ones (several may run in parallel); from the facts alone, so the same event twice writes the same board */
  const remediationWording = () => {
    const R = w.remediation || {}, ss = R.steps || [], curs = ss.filter(x => x.state === "current"), dn = ss.filter(x => x.state === "done");
    const said = txt(facts.stage, "stage"), name = lib.remediationName(R.route, R.pass);
    const names = curs.map(x => x.name).join(curs.length > 1 ? " | " : "");
    const what = said || [dn.length ? `${plural(dn.length, "stage")} done` : null, curs.length === 1 ? `${names} current` : curs.length ? `${curs.length} stages current in parallel: ${names}` : ss.length ? "every stage done" : null].filter(Boolean).join("; ") || null;
    note = note || (said || [dn.length ? `${dn.length} of ${plural(ss.length, "stage")} done` : null, curs.length === 1 ? "the next current" : curs.length ? `${curs.length} current in parallel` : null].filter(Boolean).join("; ") || name);
    detail = detail || `${name}${curs.length === 1 ? ": " + names : what ? ": " + what : ""}.`;
    /* the step by its route's name (passnames.js remediationName(): "Correction", a later one "Correction of Quality Review 2"), then what it reached */
    trail = { column: "built", label: `${name}${what ? ": " + what : ""}` };
  };

  /* a small fix runs no research, so its steps line has no research step (lib.js STEPS_BY_LEVEL; plan/RULES.md §3, §4): an event that would put
     the board at research on such a line is refused, never answered by putting the step back, which would show research on a small fix. A line
     with no steps recorded (an older board) is not judged. */
  const noResearchStep = Array.isArray(w.steps) && w.steps.length > 0 && !w.steps.includes("research");
  const refuseResearch = what => refuse(`${what}: this board's steps line has no research step (a small fix runs no research, and nothing is sent for it), so the event does not apply: a small fix's sized names plan`);
  if (noResearchStep && ["research-planning", "research-started", "research-returned", "verification-started", "researched"].includes(ev)) refuseResearch(ev);
  switch (ev) {
    case "sized": {
      /* a tracking board's step a sized derives (no facts.step) is never plan either: an older board left there reads as its architecture */
      const step = facts.step || tPlan(w.step === "sizing" || !w.step ? null : stopped(w.step) ? w.resume : w.step);
      if (!step || !["interview", "research", "plan", "architecture"].includes(step)) refuse(`sized names no step to start at (facts.step: interview, research or plan; got ${JSON.stringify(facts.step || null)})`);
      if (step === "research" && noResearchStep) refuseResearch("sized names research");
      if (stopped(w.step)) { w.resume = null; w.waitingOn = null; }
      /* the run's start, kept once: the plan phase's first bound on the Timeline tile (plan/RULES.md §2, "The KPI tiles") */
      if (!lib.okStamp(plan.sized)) { plan.sized = now; applied.push(`sized ${now}`); }
      /* the plan's pass a corrected sizing re-reads (a sized again, no event between, the pass it laid having no stages) */
      const resized = !!(w.event && w.event.name === "sized" && w.plan && !w.plan.stages);
      setStep(step); setGlow(step);
      /* a run that checks the existing plan says so in its detail and names the plan (plan/RULES.md §3, wip.plan): on an issue that is no
         sub-issue, sized at its plan, the pass is a re-pass from existing, against the board's base, with no plan stages; anywhere else the
         detail is not read for it, and the summary says so */
      const ex = lib.existingPlanSaid(facts.detail);
      if (step === "plan" && !tracking && !plan.parent && ex.said && (!w.plan || resized)) {
        const against = plan.baseline && typeof plan.baseline.ref === "string" && plan.baseline.ref.trim() ? plan.baseline.ref.trim() : null;
        const P = { state: "re-pass", from: "existing", ...(against ? { against } : {}), since: resized && w.plan.since ? w.plan.since : now };
        if (JSON.stringify(P) !== JSON.stringify(w.plan)) { w.plan = P; applied.push(`wip.plan re-pass from existing${against ? ` against ${against}` : ""} (the detail says the run checks the existing plan)`); }
        if (!ex.named) WARNINGS.push("EXISTING PLAN UNNAMED: the sized detail says the run checks the existing plan but names no plan document (e.g. plan.md): the pass is recorded as the existing plan's verification; the run names the plan it is based on in its detail");
      } else {
        if (step === "plan" && !tracking && (!w.plan || (resized && w.plan.from === "existing"))) {
          const since0 = resized ? w.plan.since : null;
          openPass(!!plan.parent);
          if (since0) w.plan.since = since0;
        }
        if (ex.said) WARNINGS.push(`EXISTING PLAN NOT READ: the sized detail says the run checks the existing plan, but ${tracking ? "a tracking board has no plan pass" : plan.parent ? "a sub-issue's sized opens the re-pass from its parent's plan" : step !== "plan" ? `the sized names ${step}, where a run checking an existing plan names plan` : "a plan pass already stands"}: the detail is not read for the pass`);
      }
      if (step === "architecture") openArch();
      enrich.push(lib.foundationFilling(plan).function || lib.foundationFilling(plan).columns.length ? "sized: the foundation is laid and the event applied; what reads as being written comes from the issue and the documents: the function, the rows with their Gap and, for a sub-issue of a signed-off tracking plan, the Considered column, written in place on this board, as at any enrichment (embed.js clears plan.foundation)" : "sized: the function and, for a sub-issue of a signed-off tracking plan, the Gap and Considered columns come from the documents");
      detail = detail || `Sized; ${STEP_WORDS[step]} starts.`;
      /* a corrected sizing (a second sized with no event between, a request re-sent with corrected facts) adds no second entry where
         the trail already records the sizing that day (the foundation's "Run started" entry, or the first sized's own) */
      const resent = w.event && w.event.name === "sized" && (plan.trail || []).some(x => x && x.date === today && lib.trailStep(x.label) === "sizing");
      trail = resent ? null : { column: "gap", label: `Sized; ${STEP_WORDS[step]} starts` };
      if (plan.parent) parentOp = { kind: "start" };
      break;
    }
    case "halted": {
      if (!["waitingOn", "detail"].some(k => typeof facts[k] === "string" && facts[k].trim())) refuse("halted carries no facts.waitingOn (what waits on the user)");
      /* a text the board cannot show (a sizing) gives way to a plain one; a fill is asked for (txt) */
      const waiting = txt(facts.waitingOn, "waitingOn") || txt(facts.detail, "detail") || "An answer.";
      const resume = stopped(w.step) ? w.resume : w.step;
      if (!resume || stopped(resume)) refuse("halted: the board records no step to resume at");
      if (w.resume !== resume) { w.resume = resume; applied.push(`wip.resume ${resume}`); }
      setStep("halted");
      if (w.waitingOn !== waiting) { w.waitingOn = waiting; applied.push("wip.waitingOn"); }
      /* the questions the halt puts to the user, with the options each offers (plan/RULES.md §3, wip.asked): at a halt
         in any step, the interview's into wip.interview, any other step's into wip.asked with the step it halted in; the same question
         put again while it waits is no second one (the same event twice writes nothing more) */
      if (Array.isArray(facts.questions)) {
        const iv = resume === "interview" || facts.step === "interview", key = iv ? "interview" : "asked";
        const list = w[key] = Array.isArray(w[key]) ? w[key] : [];
        facts.questions.forEach((q, i) => {
          const text = txt(q && typeof q === "object" ? q.text : q, `questions[${i}].text`); if (!text) return;
          if (iv ? list.some(x => x && x.text === text) : list.some(x => x && x.text === text && x.step === resume && !lib.qAnswered(x))) return;
          const options = q && Array.isArray(q.options) ? q.options.map((o, j) => txt(o, `questions[${i}].options[${j}]`)).filter(Boolean) : [];
          list.push({ ...(iv ? {} : { step: resume }), text, ...(options.length ? { options } : {}), answer: null, asked: now }); applied.push(`wip.${key} + "${text.slice(0, 40)}"`);
        });
      }
      /* the Document step's stages a halt in it carries (plan/RULES.md §4, the halted row): the protocol gives facts.tasks at document, and
         a run that halts in the Document step may send them with the halt, as it reports where it stopped. They are applied as a document event
         applies them (mergeTasks(), forward: the team's stages never moved back), each stage that changes state stamped at the halt's time and a
         stage done taking the halt's own detail as its report, so the panel the wait shows says what the run reported. The halt stays a halt:
         its step, wait, questions and trail entry are as without them, and no stage entry of its own is added to the trail. A list the Document
         step would refuse (a stage with no id or state, the commit named done before the rest) is not applied, the halt still is, and the
         summary warns. A halt in any other step does not read them: the summary's unread line names them. */
      /* on the route line the plan's own Document stages are the sub-issues step's before the units' runs (plan/RULES.md §3, "The units' own runs") */
      if ((resume === "document" || (lib.oneBranch(plan) && lib.lineBeforeUnits(plan, resume))) && Array.isArray(facts.tasks) && facts.tasks.length) {
        const before = JSON.stringify(w.document || null), keep = S.unfinished;
        try {
          mergeTasks(w, facts.tasks, applied, enrich, txt, { forward: true, now, report: detail });
          haltTasks = true;
          if (JSON.stringify(w.document || null) !== before) applied.push("wip.document: the stages taken from a halted event in the Document step (the protocol gives them at document)");
        } catch (e) {
          if (!(e instanceof Refusal)) throw e;
          S.unfinished = keep;
          WARNINGS.push(`HALT TASKS NOT APPLIED: the halt's facts.tasks were not applied (${e.message}); the halt was; the run reports the stages' true states at its next document event`);
        }
      }
      detail = detail || `Waiting on you: ${waiting}`;
      /* a fix step by its route alone, "Halted at Correction", never its pass (passnames.js haltWords(); plan/RULES.md §3, "The step Panel") */
      trail = { column: STEP_COLUMN[resume] || "built", label: `Halted at ${lib.haltWords(resume, lib.ctxOf(w))}: waiting on you (${waiting})` };
      break;
    }
    case "resumed": {
      /* the step to return to: the facts', else the one the halt recorded; once resumed (the same event again), the step it is at */
      const step = facts.step || tPlan(w.resume || (!stopped(w.step) && w.event && w.event.name === "resumed" ? w.step : null));
      if (!step || !STEPS.includes(step) || stopped(step)) refuse(`resumed names no step to return to (facts.step, or the board's wip.resume; got ${JSON.stringify(step || null)})`);
      w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared");
      setStep(step); setGlow(step);
      /* the first event that puts the board at its plan step with no pass standing opens it, with its stages (plan/RULES.md §3, "The plan stages") */
      if (step === "plan" && !tracking && !w.plan) openPass(true);
      if (step === "architecture") openArch();
      if (step === "interview" && (w.interview || []).some(q => q && q.answer == null)) enrich.push("resumed: the interview's answers are recorded from the user's reply");
      detail = detail || `Resumed at ${stepWords(step, lib.ctxOf(w))}.`;
      trail = { column: STEP_COLUMN[step] || "built", label: `Resumed at ${stepWords(step, lib.ctxOf(w))}` };
      break;
    }
    case "research-planning": {
      const n = Number.isInteger(facts.drafted) && facts.drafted >= 0 ? facts.drafted : 0, r = research();
      setPhase("planning"); if (r.drafted !== n) { r.drafted = n; applied.push(`wip.research.drafted ${n}`); }
      setStep("research"); setGlow("research");
      detail = detail || `Research planning: ${plural(n, "question")} drafted.`;
      trail = { column: "gap", label: `Research planning: ${plural(n, "question")} drafted` };
      break;
    }
    case "research-started": {
      const list = Array.isArray(facts.researching) ? facts.researching : [];
      if (!list.length) refuse("research-started carries no facts.researching ([{question, rows}])");
      const q = qs(), added = [];
      list.forEach((x, i) => {
        const slug = x && x.question;
        if (typeof slug !== "string" || !ID.test(slug)) refuse(`facts.researching[${i}].question ${JSON.stringify(slug)} is not a kebab-case slug`);
        const rws = Array.isArray(x.rows) ? x.rows.filter(y => typeof y === "string" && ID.test(y)) : [];
        const off = rws.filter(y => !ids.has(y)); if (off.length) enrich.push(`question ${code(slug)} names rows not on the board yet (${off.join(", ")}): the presenter writes them`);
        const have = q.find(y => y && y.question === slug);
        if (!have) { q.push({ question: slug, rows: rws, findings: null, state: "researching", started: now }); added.push(code(slug)); }
        else if (lib.qState(have) === "planning") { Object.assign(have, { rows: [...new Set([...(have.rows || []), ...rws])], state: "researching", started: now }); added.push(code(slug)); }
      });
      if (added.length) applied.push(`wip.questions + ${added.join(", ")}`);
      setPhase("research"); setStep("research"); setGlow("research");
      detail = detail || researchDetail();
      trail = { column: "gap", label: `Research started: ${list.map(x => code(x.question)).join(", ")}` };
      break;
    }
    case "research-returned": {
      const r = facts.returned;
      if (!r || typeof r.question !== "string" || !ID.test(r.question) || typeof r.findings !== "string" || !r.findings.trim()) refuse("research-returned carries no facts.returned {question, findings}");
      let f = r.findings.trim().replace(/\\/g, "/").replace(/^\.\//, "");
      const folder = String(plan.folder || "").replace(/\/?$/, "/"); if (folder !== "/" && f.startsWith(folder)) f = f.slice(folder.length);
      if (!fs.existsSync(path.join(DIR, f))) enrich.push(`the findings ${f} are not in the folder yet`);
      const q = qs(); let have = q.find(y => y && y.question === r.question);
      if (!have) { have = { question: r.question, rows: [], findings: null, state: "researching" }; q.push(have); enrich.push(`question ${code(r.question)} was not recorded by a research-started: the presenter names its rows`); }
      if (have.findings !== f || lib.qState(have) !== "returned") { if (["verifying", "complete"].includes(lib.qState(have)) && have.findings === f) { /* already further on */ } else { Object.assign(have, { findings: f, state: "returned", returned: now }); applied.push(`wip.questions ${code(r.question)} returned`); } }
      setStep("research"); setGlow("research");
      note = note || `returned: ${r.question}`;
      detail = detail || researchDetail();
      trail = { column: "gap", label: `Research returned: ${code(r.question)}`, ref: f };
      break;
    }
    case "verification-started": {
      const q = qs(), ret = q.filter(x => lib.qState(x) === "returned");
      ret.forEach(x => { x.state = "verifying"; }); if (ret.length) applied.push(`wip.questions ${ret.map(x => code(x.question)).join(", ")} verifying`);
      const ver = q.filter(x => lib.qState(x) === "verifying").length;
      if (!ver) enrich.push("verification-started: no returned question is recorded to verify");
      setPhase("verification"); setStep("research"); setGlow("research");
      detail = detail || `Research: verifying ${plural(ver, "finding")}.`;
      trail = { column: "gap", label: `Verification started: ${plural(ver, "finding")}` };
      break;
    }
    case "researched": {
      const q = qs(), none = q.filter(x => x.findings == null);
      /* a later round (follow-up questions researched and verified after the research was verified once: SpartanLabsBuildFramework #1, the
         same day) is worded for its round, "Research verified again", naming the questions it completes, so its trail entry is never taken
         for the first one's; a resend (the board's last event is a researched already) keeps the first wording, which the same-day check holds */
      const round = q.filter(x => x.findings != null && x.state !== "complete").map(x => x.question).filter(x => typeof x === "string" && x);
      const again = !(lib.isObj(w.event) && w.event.name === "researched") && (Array.isArray(plan.trail) ? plan.trail : []).some(x => x && x.column === "gap" && /^(?:Research verified|Nothing to research)\b/.test(String(x.label || "")));
      /* nothing to research (plan/RULES.md §4, the researched row): a researched that names no
         documents, on a board that records no research question, says the run decided there was nothing to research. The board moves on at the
         event's time and records that, never a research that left no record: wip.research.nothing, its own detail and trail entry, and no
         enrichment from research documents that do not exist (the Gap was written at sized, from the issue and the code). */
      const docs = (Array.isArray(facts.documents) ? facts.documents : typeof facts.documents === "string" ? [facts.documents] : []).filter(x => typeof x === "string" && x.trim());
      const nothing = !docs.length && !q.length;
      q.filter(x => x.findings != null && x.state !== "complete").forEach(x => { x.state = "complete"; });
      if (q.length) applied.push("wip.questions complete");
      if (none.length) enrich.push(`questions with no findings recorded (${none.map(x => x.question).join(", ")}) cannot be complete`);
      setPhase("complete");
      if (nothing) { const r = research(); if (r.nothing !== true) { r.nothing = true; applied.push("wip.research.nothing: nothing to research"); } }
      else if (w.research && w.research.nothing) { delete w.research.nothing; applied.push("wip.research.nothing cleared: research recorded"); }
      const step = facts.step || (tracking ? "architecture" : "plan");
      if (!["architecture", "plan"].includes(step)) refuse(`researched: the next step is architecture or plan (got ${JSON.stringify(step)})`);
      setStep(step);
      /* the plan step's pass opens where none stands, with its stages (openPass(): a sub-issue's re-pass from its parent, else writing); a pass already
         standing (from the parent's plan at a sub-issue's sized, after a Quality Review, or verifying an existing plan) is kept with its stages as they
         stand, never overwritten by the research's end */
      if (step === "plan" && !tracking && !(w.plan && ["writing", "re-pass"].includes(w.plan.state))) openPass(true);
      /* a writing pass standing with no stages, laid by a sized at the plan step on an issue that is no sub-issue and whose line has a research
         step (SpartanUI #2: sized at plan, halted, resumed, then researched), takes its four stages here, write current at the event's time, as
         every writing pass on such a line runs them (plan/RULES.md §3, "The plan stages", S5); the pass and its since are kept. The same
         researched raised again on a board it moved on before this fix writes them at its own time, so such a board is repaired by raising it again */
      else if (step === "plan" && !tracking && !plan.parent && w.plan.state === "writing" && !lib.planStagesOf(w.plan).length && lib.planStagesLine(plan)) {
        w.plan.stages = lib.seedPlanStages(lib.planPassIds(w.plan), now);
        applied.push(`wip.plan writing: its ${w.plan.stages.length} plan stages, ${w.plan.stages[0].id} current (the pass stood with none)`);
      }
      /* a tracking board's architecture step opens with its four architecture stages, where none stand */
      if (step === "architecture") openArch();
      setGlow(step);
      if (!nothing) enrich.push("researched: the Gap column and its milestone come from research/README.md and the findings");
      const verified = again && !nothing ? `Research verified again${round.length ? `: ${round.map(x => `\`${x}\``).join(", ")}` : ""}` : "Research verified";
      detail = detail || (nothing ? `Nothing to research; ${STEP_WORDS[step]} next.` : `${verified}; ${STEP_WORDS[step]} next.`);
      trail = nothing ? { column: "gap", label: `Nothing to research; ${STEP_WORDS[step]} next` } : { column: "gap", label: `${verified}; ${STEP_WORDS[step]} next`, ref: docRef("research/README.md") };
      break;
    }
    case "architecture-signed-off": {
      if ((w.questions || []).length || w.research) applied.push("wip.questions and wip.research cleared");
      w.questions = []; w.research = null;
      /* a tracking board has no plan step: a plan pass a sized at "plan" left standing is cleared here (KotlinBottools #2; plan/RULES.md §3) */
      if (tracking && w.plan) { w.plan = null; applied.push("wip.plan cleared (a tracking board has no plan step)"); }
      /* a tracking board's own steps after its architecture: its plan's documents and its land; its units are filed after the merge. With
         architecture stages (plan/RULES.md §3, "A multi-system run's architecture step") the step lasts to plan-accepted: report done at the
         event's time with its detail, write consequences current from it (a stage before report open then: closed with no time, report not
         recorded), the board staying at its architecture step */
      const staged = tracking && lib.archStagesOf(w).length > 0;
      /* on the route line its units are filed next, with nothing landing first (plan/RULES.md §3, "The units' own runs") */
      const route = lib.oneBranch(plan), next = staged ? "architecture" : tracking ? (route ? "sub-issues" : "document") : "landing";
      if (staged) { const m = lib.planStageMove(w.architecture, "consequences", now, detail);
        applied.push(m.open ? "wip.architecture.stages: write consequences open already" : `wip.architecture.stages: consequences current${m.closed ? `; ${m.closed} ${m.closedWord}${m.passed.length ? ` with no time (${m.passed.join(", ")} passed over, not recorded)` : ""}` : ""}${m.back ? "; every stage after it that ran back to come, each keeping its rounds" : ""}`); }
      if (tracking) withUnitSteps(w, applied);
      setStep(next); setGlow(next);
      if (tracking && rows.some(r => r.unit)) { const nx = lib.nextUnit(plan), id = nx ? nx.id : null; if (w.next !== id) { w.next = id; applied.push(`wip.next ${id}`); } }
      enrich.push("architecture-signed-off: the Considered column and, on a tracking board, the unit rows come from architecture.md");
      detail = detail || (staged ? "Architecture signed off; its consequences are written next." : tracking && route ? `Architecture signed off; ${lineNext(plan)}` : tracking ? "Architecture signed off; the plan's documents and its land are next, and its units are filed after the merge." : "Architecture signed off; the plan lands next.");
      trail = { column: "considered", label: "Architecture signed off", ref: docRef("architecture.md") };
      break;
    }
    /* team-raised after the plan's merge, with --view (plan/RULES.md §4, the sub-issues-filed row): the units filed as sub-issues, each event
       per unit (facts.units [{unit: <row id>, issue: n}], one or more at a time) and a final one closing the step (facts.final: true). The
       first event ends the plan's merge. The glow is the units with no issue yet (lib.js filingGlow()), so each unit stops glowing as its issue is
       recorded; the counts are read from the rows. The final event, once every unit is filed, leaves the step at sub-issues with nothing glowing, until
       the first unit's start moves it to implementation (applyParent()); one that comes too early says so. facts.merge (and facts.pr) record the plan's
       merge (wip.landing), which the next sized in the repository holds it to when it seeds this copy (seedFromView()). */
    case "sub-issues-filed": {
      if (!tracking) refuse("sub-issues-filed is a tracking board's event");
      (Array.isArray(facts.units) ? facts.units : []).forEach(x => { const id = x && (x.unit || x.row || x.id), n = x && x.issue;
        const r = rows.find(y => y && y.id === id && y.unit); if (!r) { enrich.push(`sub-issues-filed names ${JSON.stringify(id)}, which is no unit row of the board`); return; }
        if (!Number.isInteger(n) || n <= 0) { enrich.push(`sub-issues-filed gives ${id} no issue number`); return; }
        if (r.unit.issue !== n) { r.unit.issue = n; applied.push(`${id}: unit.issue #${n}`); } });
      /* a unit's dependencies named by unit number before the filing ({ unit: k }) become the blocker's issue number as each blocker is filed
         (lib.js mapUnitBlockers(); plan/RULES.md §3, unit.blockedBy), so every unit links its blockers once they are filed */
      lib.mapUnitBlockers(plan).forEach(m => applied.push(m));
      /* each filed unit whose run has not started reads as filed: its pending summary, still the one written before the filing ("Not filed yet…"),
         or one this event wrote before (lib.js filedSummary()), becomes "Filed as #n; its run has not started." and when it starts, by its
         blockers; a summary written otherwise (a fill's, naming its blockers in words) is kept (KotlinBottools #27's four unit rows) */
      lib.filedSummaries(plan).forEach(m => applied.push(m));
      const units = rows.filter(r => r && r.unit), filed = units.filter(lib.unitFiled).length, final = facts.final === true, all = units.length > 0 && filed === units.length;
      const stray = units.filter(r => (r.unit.blockedBy || []).some(lib.isUnitRef)).map(r => r.id);
      if (final && all && stray.length) enrich.push(`sub-issues-filed closes the step, but ${stray.join(", ")} still name a blocker by a unit number no filed unit row carries: the presenter corrects unit.blockedBy`);
      if (!units.length) enrich.push("sub-issues-filed: the board has no unit rows yet: the presenter writes them from architecture.md");
      if (final && !all && units.length) enrich.push(`sub-issues-filed closes the step, but ${units.length - filed} of the ${plural(units.length, "unit")} have no issue yet: the step stays at sub-issues`);
      withUnitSteps(w, applied);
      /* a board already at its units' runs, or an older one at its boards step, stays there: a late filing moves nothing back */
      const stood = stopped(w.step) ? w.resume : w.step, next = ["implementation", "boards"].includes(stood) ? stood : "sub-issues", closed = final && all;
      recordPlanMerge(plan, w, facts, applied, txt);
      setStep(next); setGlow(next);
      /* on the route line the detail names the branch the units land into (plan/RULES.md §4, the sub-issues-filed row) */
      const into0 = lib.lineInto(plan);
      detail = detail || `${filed} of ${plural(units.length, "unit")} filed as sub-issues${into0 ? `, each to land into ${code(into0)}` : ""}${closed ? "; each unit's board appears when its run starts" : ""}.`;
      trail = { column: "considered", label: `${filed} of ${plural(units.length, "unit")} filed as sub-issues${closed ? "; filing done" : ""}` };
      /* the final event is recorded as such, so one that comes too early is not taken for the last per-unit event again (a duplicate) */
      if (final) note = note || (closed ? "final: filing done" : `final, too early: ${units.length - filed} of ${plural(units.length, "unit")} with no issue yet`);
      /* a tracking issue that is itself a unit: its Row on its parent names its units as they are filed (plan/RULES.md §3, "A unit that is itself a
         tracking issue") */
      if (plan.parent) parentOp = { kind: "units-filed" };
      break;
    }
    case "plan-accepted": {
      /* the plan stages (plan/RULES.md §3, "The plan stages"): the one open closes at the event's time, its report the event's detail (a stage before
         report closes with no time, the stages after it "not recorded"); the visit this event ends freezes them as they then stood (below) */
      if (!tracking && lib.planStagesOf(w.plan).length) { const P2 = JSON.parse(JSON.stringify(w.plan)), c = lib.planStagesClose(P2, now, detail);
        if (c) { planClosed = P2; applied.push(`wip.plan.stages: ${c.closed} done${c.passed.length ? `, ${c.passed.join(", ")} not recorded` : ""}`); } }
      /* a tracking board's architecture stages (§3, "A multi-system run's architecture step") close the same way, write consequences at the event's
         time, and wip.architecture is cleared; the visit this event ends freezes them as they then stood (below) */
      if (tracking && lib.archStagesOf(w).length) { const A2 = JSON.parse(JSON.stringify(w.architecture)), c = lib.planStagesClose(A2, now, detail);
        if (c) { archClosed = A2; applied.push(`wip.architecture.stages: ${c.closed} done${c.passed.length ? `, ${c.passed.join(", ")} not recorded` : ""}`); } }
      if (tracking && w.architecture != null) { w.architecture = null; applied.push("wip.architecture cleared"); }
      if ((w.questions || []).length || w.research || w.plan) applied.push("wip.questions, wip.research and wip.plan cleared");
      w.questions = []; w.research = null; w.plan = null;
      /* the verdicts the run sent (plan/RULES.md §4, "The verdicts at plan acceptance"), on an issue board and a tracking board alike */
      verdicts = writeVerdicts();
      const leftIds = verdicts.left.map(x => x.row), leftWords = leftIds.length ? `; the rows left to the fill, whole: ${leftIds.join(", ")}` : "";
      /* A tracking board has no plan, branch or build step before its units are filed (plan/RULES.md §3, §4): its run's plan-accepted
         (the architecture final with its units) keeps it in its own line, never at branch, where a unit not yet filed fails the check
         (KotlinBottools #2). */
      if (tracking) {
        withUnitSteps(w, applied);
        const next = trackingPlanStep(w, plan); setStep(next); setGlow(next);
        if (rows.some(r => r.unit) && w.next == null) { const nx = lib.nextUnit(plan); if (nx) { w.next = nx.id; applied.push(`wip.next ${nx.id}`); } }
        enrich.push(verdicts.written.length || verdicts.kept.length
          ? `plan-accepted on a tracking board: the rest of the unit rows' Considered and Verdict columns (the verdicts' defence and risks, the options' detail), the milestones' notes and the consequences come from architecture.md and consequences.md${leftWords}`
          : "plan-accepted on a tracking board: the unit rows' Considered and Verdict columns, the verdict milestone and the consequences come from architecture.md and consequences.md");
        detail = detail || (next === "sub-issues" && lib.oneBranch(plan) ? `Architecture final with its units; ${lineNext(plan)}` : next === "document" ? "Architecture final with its units; the plan's documents and its land are next, and its units are filed after the merge." : w.detail || null);
        trail = { column: "verdict", label: "Architecture final, with its units", ref: docRef("architecture.md") };
        break;
      }
      setStep("branch"); setGlow("branch");
      enrich.push(verdicts.written.length || verdicts.kept.length
        ? `plan-accepted: the rest of the Considered and Verdict columns (the verdicts' defence, steps, tests and risks, the options' detail, a sub-issue's added options), the milestones' notes and the consequences come from plan.md and consequences.md (impact.md in an older folder)${leftWords}`
        : "plan-accepted: the Considered and Verdict columns, the verdict milestone and the consequences come from plan.md and consequences.md (impact.md in an older folder)");
      detail = detail || "Plan accepted; the branch is confirmed next.";
      trail = { column: "verdict", label: "Plan accepted", ref: docRef("plan.md") };
      break;
    }
    /* A plan stage opens (plan/RULES.md §3, "The plan stages"; §4, the plan-stage row): facts.stage, the stage it opens, facts.detail, one plain sentence
       giving the result of the stage it closes. The stage already open writes nothing, read before any refusal (a sub-issue's re-pass stays current
       across the run's research step). On the fast path alone (lib.js planStageMove()): the stage current at the event's time, the one before it done
       with the detail as its report, a stage opened again its next round with every stage after it that ran back to come, a check round's result read
       from the stage that opens next, a stage passed over left "not recorded"; wip.event, wip.detail and one trail line; no step, no glow, no Row.
       Refused, nothing written, where §3 says. A tracking board takes it at its architecture step alone, as an architecture stage, on a board with
       architecture stages ("A multi-system run's architecture step"). */
    case "plan-stage": case "late-update": {
      const late = ev === "late-update", said = typeof facts.stage === "string" ? facts.stage.trim() : "";
      if (late && (typeof facts.event !== "string" || !["plan-stage", "implementation-stage"].includes(facts.event.trim()))) refuse(`late-update: facts.event names the event the update records late, plan-stage or implementation-stage (got ${JSON.stringify(facts.event == null ? null : facts.event)})`);
      /* An implementation stage built while the run was halted for its implementation, recorded late (plan/RULES.md §3, "The late update of an
         implementation stage"; the run's pauses for the user to build): the stage done with late: true and no
         finished, its report the detail, its steps done with it (a done stage's steps are drawn done); every other stage's state from
         facts.stages, a stage it turns done recorded late too, the stage it makes current with no started (it became current when the stage
         before it was built, at a time not recorded); the touched Rows' as-built states as an implementation-stage derives them; the step
         unmoved, no trail line, no wip.event, no wip.detail, wip.updated alone moving (below). Refused, nothing written, off the implementation
         step, on a tracking board or a board with no wip.stages, for a stage or a facts.stages entry the board does not know, without
         facts.stages or with one that leaves out a stage the board holds, with facts.remediation (a fix pass the user finished is closed by the run's implementation-stage), and for a stage
         recorded done with a time. A second late update of the same stage replaces its report. */
      if (late && facts.event.trim() === "implementation-stage") {
        if (!said) refuse("late-update carries no facts.stage, the implementation stage it records");
        if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`late-update: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"}, and a closed board is kept as it closed`);
        if (tracking) refuse("late-update: a tracking board keeps no implementation stages (its build is its units' runs): an implementation stage is recorded late on its unit's own board");
        const at = stopped(w.step) ? w.resume : w.step;
        if (at !== "implementation") refuse(`late-update: the board stands at ${at || "no step"}${stopped(w.step) ? ` (${w.step}, to resume there)` : ""}, not at its implementation step: an implementation stage is recorded late only there`);
        const have = Array.isArray(w.stages) ? w.stages.filter(x => x && typeof x === "object") : [];
        if (!have.length) refuse("late-update: this board records no implementation stages (wip.stages): nothing to record late");
        const X0 = have.find(x => x.id === said);
        if (!X0) refuse(`late-update: ${JSON.stringify(said)} is no implementation stage of this board (its stages: ${have.map(x => x.id).join(", ")})`);
        if (facts.remediation != null) refuse("late-update: a fix pass the user finished is closed by the run's implementation-stage with facts.remediation, sent after its check at its own time; a late update records an implementation stage alone");
        if (!Array.isArray(facts.stages) || !facts.stages.length) refuse("late-update: a late update of an implementation stage carries facts.stages, every stage's id and name with its state as it then stands");
        const off = facts.stages.filter(s => !s || typeof s.id !== "string" || !have.some(x => x.id === s.id.trim()));
        if (off.length) refuse(`late-update: facts.stages names ${off.map(s => JSON.stringify(s && s.id != null ? s.id : null)).join(", ")}, no stage of this board: a late update records the stages the board holds (a revised stage table comes with an implementation-stage)`);
        /* every stage the board holds, none left out: the merge takes facts.stages as the whole list, so a stage it left out would be dropped
           (KotlinBottools #64 lost s2 to s9 to a late update naming s1 alone) */
        const left = have.filter(x => !facts.stages.some(s => s.id.trim() === x.id)).map(x => x.id);
        if (left.length) refuse(`late-update: facts.stages leaves out ${left.join(", ")}: a late update carries every stage the board holds, each with its state as it then stands (its stages: ${have.map(x => x.id).join(", ")}); a revised stage table comes with an implementation-stage`);
        const mine = facts.stages.find(s => s.id.trim() === said);
        if (!mine || mine.state !== "done") refuse(`late-update: facts.stages gives ${said} as ${mine ? JSON.stringify(mine.state) : "nothing"}: the stage a late update records is done`);
        if (X0.state === "done" && X0.late !== true) refuse(`late-update: ${said} is recorded done already${X0.finished ? ` (finished ${X0.finished})` : ""}: a late update records only a stage built while the run was halted`);
        const before = JSON.parse(JSON.stringify(have)), was = JSON.stringify(w.stages);
        mergeStages(w, factsWith(facts, { stages: facts.stages.map(s => ({ ...s, id: s.id.trim() })) }), applied, enrich, false, ids, false, { now: null, report: null, txt });
        const st = Array.isArray(w.stages) ? w.stages : [], X = st.find(x => x.id === said);
        st.forEach(x => { const b = before.find(y => y.id === x.id) || {};
          if (x.state === "done" && (b.state !== "done" || b.late === true)) { x.late = true; delete x.finished; }
          if (x.state === "current" && b.state !== "current") delete x.started; });
        if (detail) X.report = detail; else if (X0.late === true && X0.report) X.report = X0.report; else delete X.report;
        /* each stage's fields in the order every merge writes them (STAGE_KEEP), so the same late update twice reads the same board */
        w.stages = st.map(x => { const o = { id: x.id, name: x.name, state: x.state, rows: x.rows }; STAGE_KEEP.forEach(k => { if (x[k] != null) o[k] = x[k]; }); Object.keys(x).forEach(k => { if (!(k in o)) o[k] = x[k]; }); return o; });
        if (JSON.stringify(w.stages) === was) return { plan: orig, applied, enrich, parentOp: null, unchanged: true, said: `the implementation stage ${said} is recorded late already with that report: nothing written` };
        const fresh = st.filter(x => x.state === "done" && !before.some(y => y.id === x.id && y.state === "done")), cur = st.find(x => x.state === "current");
        const withIt = fresh.filter(x => x.id !== said).map(x => x.id);
        applied.push(`wip.stages: ${said} done, recorded late with no time${X0.late === true ? " (its report replaced)" : ""}${withIt.length ? `; ${withIt.join(", ")} done with it, late` : ""}${cur ? `; ${cur.id} current${cur.started ? "" : ", its start not recorded"}` : ""}`);
        /* the derived as-built states, as an implementation-stage writes them (plan/RULES.md §2, "Before the outcome") */
        rows.forEach(r => {
          const s = lib.stagedState(plan, r), had = lib.recordedState(r);
          if (!s || s === had || !["pending", ...lib.BUILDING_STATES].includes(had)) return;
          if (s === "partially-built" && !(r.asBuilt && typeof r.asBuilt.summary === "string" && r.asBuilt.summary.trim())) { enrich.push(`${r.id} is partially built and has no summary yet`); return; }
          r.asBuilt = { ...(r.asBuilt || {}), state: s }; applied.push(`${r.id} ${s}`);
        });
        if (plan.status === "planned") { plan.status = "building"; applied.push("status building"); }
        const touched = [...new Set(fresh.flatMap(x => x.rows || []))].filter(id => ids.has(id));
        if (fresh.length) enrich.push(`stage${fresh.length > 1 ? "s" : ""} ${fresh.map(x => x.id).join(", ")} done, recorded late: the summaries and outcomes of ${touched.length ? touched.join(", ") : "the rows they touch"}, and any deviation from final-implementation.md, come from the documents`);
        else if (X0.late === true) enrich.push(`stage ${said}'s report replaced by a second late update: the rows it touched read as before`);
        /* the step stays where it is; at implementation (not stopped) its FullPulse follows the stage now current, as an implementation-stage's does */
        if (!stopped(w.step)) setGlow("implementation");
        detail = w.detail || null; note = null;
        break;
      }
      if (!said) refuse(`${ev} carries no facts.stage, the plan stage it ${late ? "records" : "opens"} (re-pass, write, check, consequences or report)`);
      /* on a tracking board the stages are its architecture stages (wip.architecture), read by the step the board stands at */
      const noun = tracking ? "architecture stage" : "plan stage", where = tracking ? "wip.architecture.stages" : "wip.plan.stages";
      const id = lib.planStageId(said), P = tracking ? w.architecture : w.plan, S0 = lib.planStagesOf(P), open = S0.find(x => x.state === "current"), nm = id ? lib.PLAN_STAGE_NAMES[id] : said;
      /* the stage already open: nothing written, whatever step the board stands at (read before any refusal) */
      if (!late && id && open && open.id === id) return { plan: orig, applied: [`the ${noun} ${nm} is open already: nothing written`], enrich, parentOp: null, nothing: true };
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`${ev}: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"}, and a closed board is kept as it closed`);
      const shown = stopped(w.step) ? w.resume : w.step;
      /* a tracking board (§3, "A multi-system run's architecture step"): at its architecture step alone, on a board with architecture stages; write,
         check or report (write consequences is opened by the sign-off alone); a report is never recorded late */
      if (tracking) {
        const line = Array.isArray(w.steps) ? w.steps : [], past = line.indexOf("architecture") >= 0 && line.indexOf(shown) > line.indexOf("architecture");
        if (shown !== "architecture") refuse(`${ev}: the board stands at ${shown || "no step"}${stopped(w.step) ? ` (${w.step}, to resume there)` : ""}, not at its architecture step${late && past ? ": the architecture was made final, its stages closed, and a late update is taken only until then" : ": an architecture stage moves only there"}`);
        if (!S0.length) refuse(`${ev}: a tracking board takes it at its architecture step alone, as an architecture stage, and only where the board has architecture stages; this board has none (a board from before them): nothing written`);
        if (!id || !S0.some(x => x.id === id)) refuse(`${ev}: ${JSON.stringify(said)} is no architecture stage (${id === "re-pass" ? "re-pass is a sub-issue's plan stage; " : ""}the architecture's: write, check, report, and write consequences, which the sign-off opens)`);
        if (!late && id === "consequences") refuse(`${ev}: write consequences is opened by the architecture's sign-off (architecture-signed-off), never by a plan-stage${S0.find(x => x.id === "consequences").state === "todo" ? ": the architecture is not signed off yet" : ""}`);
        if (late && id === "report") refuse("late-update: report is never recorded late: the run sends it as a plan-stage report at its relay of the report, before the halt that report causes, and a report neither sent stays not recorded");
      } else {
        if (shown !== "plan") refuse(`${ev}: the board stands at ${shown || "no step"}${stopped(w.step) ? ` (${w.step}, to resume there)` : ""}, not at its plan step${late && ["branch", "implementation", "qa", "remediation", "document"].includes(shown) ? ": the plan was accepted, and a late update is taken only until then" : ": a plan stage moves only there"}`);
        if (!S0.length) refuse(`${ev}: this plan step runs with no plan stages (${!P ? "no plan pass stands" : P.state === "re-pass" && P.from === "qa" ? "a re-pass after a Quality Review" : P.state === "re-pass" && P.from === "existing" ? "an existing plan's verification" : !lib.planStagesLine(plan) && Array.isArray(w.steps) && w.steps.length ? "a small fix's plan" : "a board from before the plan stages"}): nothing written`);
        if (!id) refuse(`${ev}: ${JSON.stringify(said)} is no plan stage (this pass's: ${S0.map(x => x.id).join(", ")})`);
        if (!S0.some(x => x.id === id)) refuse(`${ev}: ${id} is no stage of this pass (${P.state === "writing" ? "a writing pass runs from write: re-pass is a sub-issue's" : "its stages: " + S0.map(x => x.id).join(", ")})`);
      }
      /* late-update (plan/RULES.md §3, "The late update"): the stage passed over, done with no time, its report the detail; no trail line, no wip.event,
         no wip.detail, no step; wip.updated alone moves, never back (below) */
      if (late) {
        const r = lib.planStageLate(P, id, detail, noun);
        if (r.refused) refuse(`late-update: ${r.refused}`);
        if (!r.changed) return { plan: orig, applied, enrich, parentOp: null, unchanged: true, said: `the ${noun} ${nm} is recorded late already with that report: nothing written` };
        applied.push(`${where}: ${id} done, recorded late with no time${r.again ? " (its report replaced)" : ""}`);
        detail = w.detail || null; note = null;
        break;
      }
      const m = lib.planStageMove(P, id, now, detail);
      if (!m.wayBack) WARNINGS.push(tracking ? `PLAN STAGE ORDER: ${nm} opened again after ${lib.PLAN_STAGE_NAMES[m.closed]}, a way back the architecture step does not give (write after check/accept, write after report): recorded as sent`
        : `PLAN STAGE ORDER: ${nm} opened again after ${lib.PLAN_STAGE_NAMES[m.closed]}, a way back the plan step does not give (write after check/accept${S0[0].id === "re-pass" ? ", re-pass after check/accept" : ""}, ${lib.PLAN_STAGE_NAMES[S0[0].id]} after report): recorded as sent`);
      applied.push(`${where}: ${id} current${m.round > 1 ? ` (round ${m.round})` : ""}${m.closed ? `; ${m.closed} ${m.closedWord}${m.passed.length ? ` with no time (${m.passed.join(", ")} passed over, not recorded)` : ""}` : ""}${m.back ? "; every stage after it that ran back to come, each keeping its rounds" : ""}`);
      /* its trail line: an architecture stage's in the architecture step's column, worded "Architecture stage: …" */
      trail = { column: tracking ? STEP_COLUMN.architecture : "verdict", label: lib.planStageLine(m, id, detail, tracking ? "Architecture stage" : null) };
      detail = detail || `${tracking ? "Architecture stage" : "Plan stage"}: ${nm}${m.round > 1 ? `, round ${m.round}` : ""}.`;
      break;
    }
    case "branch-cut": {
      const b = txt(facts.branch, "branch") || txt(req.branch, "branch");
      if (b && plan.branch !== b) { plan.branch = b; applied.push(`branch ${b}`); }
      if (!b && !plan.branch) enrich.push("branch-cut names no branch");
      /* A tracking board's build is its units' runs, after their filing (plan/RULES.md §3): its run's branch-cut records the planning branch,
         its facts.stages are the units its rows already hold, so no wip.stages are written and the board stays in its own line
         (KotlinBottools #2). */
      if (tracking) {
        withUnitSteps(w, applied);
        const units = rows.filter(r => r && r.unit), said = Array.isArray(facts.stages) ? facts.stages.length : 0;
        if (said) applied.push(`facts.stages: ${plural(said, "stage")}, read as the units; no wip.stages on a tracking board`);
        if (!units.length) enrich.push("branch-cut on a tracking board with no unit rows yet: the presenter writes them from architecture.md");
        else if (said && said !== units.length) enrich.push(`branch-cut names ${plural(said, "stage")} and the board holds ${plural(units.length, "unit row")}: the presenter checks the units against architecture.md`);
        const next = trackingPlanStep(w, plan); setStep(next); setGlow(next);
        if (units.length && w.next == null) { const nx = lib.nextUnit(plan); if (nx) { w.next = nx.id; applied.push(`wip.next ${nx.id}`); } }
        detail = detail || (next === "sub-issues" && lib.oneBranch(plan) ? `Planning branch ${code(plan.branch || "?")} confirmed; ${lineNext(plan)}` : next === "document" ? `Planning branch ${code(plan.branch || "?")} confirmed; the plan's documents and its land are next.` : w.detail || null);
        trail = { column: "verdict", label: `Planning branch ${code(plan.branch || "?")} confirmed` };
        break;
      }
      mergeStages(w, facts, applied, enrich, true, ids, !!facts.remediation, { now, report: detail, txt });
      setStep("implementation"); setGlow("implementation");
      const c = curStage();
      detail = detail || `Branch ${code(plan.branch || "?")} cut; implementation starts${c ? ` at ${c.id}: ${c.name}` : ""}.`;
      trail = { column: "built", label: `Branch ${code(plan.branch || "?")} cut; implementation starts${c ? " at " + c.id : ""}` };
      break;
    }
    case "implementation-stage": {
      if (plan.status === "planned") { plan.status = "building"; applied.push("status building"); }
      reportedStage = stageIdOf(facts.stage) || (curStage() || {}).id || null;
      if (Array.isArray(facts.open)) mergeOpen(w, facts, applied, txt, `implementation-stage ${reportedStage || ""}`.trim(), resolved, plan.folder, DIR, enrich, now, ev);
      /* During remediation (facts.remediation, or a report while the board stands at remediation) the report answers a qa pass: its
         stages are written whether or not the facts also carry the stages (which are then merged too, every one done), and the wording
         follows the remediation, facts.stage first, never "Quality Review next". */
      const fixedBefore = new Set(((w.remediation || {}).steps || []).filter(x => x && x.state === "done").map(x => x.name));
      /* a late report on a board already at qa or past it moves nothing back (plan/RULES.md §4, the implementation-stage row), a remediation's
         included (KotlinBottools #24: a Correction's report sent while Quality Review 2 ran had moved the board back to the Correction): its
         stages are still recorded on the remediation they belong to, while the board holds it, and nothing else of the remediation is opened again */
      const stood = stopped(w.step) ? w.resume : w.step, past = ["qa", "document", "landing", "state-boards", "merge", "landed", "cancelled"].includes(stood);
      const remNow = remed && !past;
      /* the WIP line is the step's, and a late report moves nothing back, that line included (KotlinBottools #24, event 24/18: the stage results'
         sentence had replaced "Quality Review 2 running"): its detail goes where it belongs, into the record of each stage or stage it closes
         (their report, mergeStages() and setRemediation()), never onto the line */
      if (past) keepLine = true;
      if (facts.remediation) {
        if (!past || (w.remediation && w.remediation.pass === facts.remediation.pass)) setRemediation(w, facts.remediation, applied, enrich, txt, { now, report: detail });
        else applied.push(`facts.remediation (Quality Review ${facts.remediation.pass}'s fixes) not written: the board stands at ${stood}, past that remediation, and holds no record of it to add to`);
        if (past) applied.push(`a late remediation report: the board stays at ${stood}`);
      }
      /* A report can change what the rows say while it finishes no stage (WebTools #67, the report of qa pass 1's fixes: every stage already done, a stage done,
         a new deviation D7, and it said enrich: no): a remediation stage it finishes, or a deviation it names, needs the documents too (plan/RULES.md §4,
         "The fast path"). From the board and the facts alone, so the same report twice asks nothing new of the stages. */
      const reportWithoutStage = () => {
        const fixed = facts.remediation ? ((w.remediation || {}).steps || []).filter(x => x && x.state === "done" && !fixedBefore.has(x.name)) : [];
        const devs = (Array.isArray(facts.deviations) ? facts.deviations : []).filter(d => typeof d === "string" && d.trim());
        if (!fixed.length && !devs.length) return;
        const rws = (Array.isArray(facts.rows) ? facts.rows : []).filter(id => ids.has(id));
        enrich.push(`${[fixed.length ? `${plural(fixed.length, "remediation stage")} done` : null, devs.length ? `${plural(devs.length, "deviation")} named` : null].filter(Boolean).join(", ")}: the summaries and outcomes of ${rws.length ? rws.join(", ") : "the rows they touch"}, and any deviation from final-implementation.md, come from the documents`);
        if (fixed.length) testsDue = true;
      };
      if (remed && !Array.isArray(facts.stages)) {
        /* the stages, which it does not report, still follow the plan as it stands (refreshStageTable()) */
        if (Array.isArray(w.stages) && w.stages.length) { const PT = lib.planStageTable(DIR); refreshStageTable(w.stages, PT ? PT.stages : [], facts, enrich, applied); }
        /* a late one (above) keeps the step, its glow and the WIP line, and records its stages and its trail entry */
        if (!remNow) { reportWithoutStage(); detail = detail || w.detail || null; remediationWording(); break; }
        setStep("remediation"); setGlow("remediation");
        reportWithoutStage();
        remediationWording();
        break;
      }
      const before = JSON.parse(JSON.stringify(w.stages || []));
      mergeStages(w, facts, applied, enrich, false, ids, remed, { now, report: detail, txt });
      const st = w.stages || [], done = st.filter(x => x.state === "done" && !before.some(y => y.id === x.id && y.state === "done"));
      /* Several stages reported done at once (KotlinBottools #24: S1 to S5 run again in a remediation, and the Tests tab's classes all took
         S5): the stages this event finished (each finished at the event's time, so the same event twice reads the same), else, where it
         finished none, the stages the facts list done when the report is a remediation's or its facts.stage names no done stage. Its
         classes then take no single stage (testslib.js mergeTests(), o.stages): a class keeps the stage it has, and one with none takes the
         reported stage whose steps name it, else the remediation's fixes, else none, said */
      { const here = st.filter(x => x.state === "done" && x.finished === now), FS = Array.isArray(facts.stages) ? facts.stages : [], said = FS.filter(s => s && s.state === "done").map(s => s.id);
        const named = said.includes(typeof facts.stage === "string" ? facts.stage.trim() : null);
        const many = here.length >= 2 ? here.map(x => x.id) : !here.length && said.length >= 2 && (remed || !named) ? said : null;
        if (many) testStages = { label: `${many.slice(0, -1).join(", ")} and ${many[many.length - 1]}`,
          list: many.map(id => { const b = st.find(x => x.id === id) || {}, f = FS.find(s => s && s.id === id) || {};
            return { id, steps: [...(Array.isArray(b.steps) ? b.steps : []), ...(Array.isArray(f.steps) ? f.steps : [])] }; }) }; }
      /* the derived as-built states (plan/RULES.md §2, "Before the outcome"): never an outcome; an outcome a row already records stays */
      rows.forEach(r => {
        const s = lib.stagedState(plan, r), have = lib.recordedState(r);
        if (!s || s === have || !["pending", ...lib.BUILDING_STATES].includes(have)) return;
        if (s === "partially-built" && !(r.asBuilt && typeof r.asBuilt.summary === "string" && r.asBuilt.summary.trim())) { enrich.push(`${r.id} is partially built and has no summary yet`); return; }
        r.asBuilt = { ...(r.asBuilt || {}), state: s }; applied.push(`${r.id} ${s}`);
      });
      const touched = [...new Set(done.flatMap(x => x.rows || []))].filter(id => ids.has(id));
      testsDue = done.length > 0;
      if (done.length) enrich.push(`stage${done.length > 1 ? "s" : ""} ${done.map(x => x.id).join(", ")} done: the summaries and outcomes of ${touched.length ? touched.join(", ") : "the rows they touch"}, and any deviation from final-implementation.md, come from the documents`);
      else reportWithoutStage();
      const allDone = st.length > 0 && st.every(x => x.state === "done");
      /* the step: remediation when the report is one, else implementation, every stage done or not (only the run's qa-pass with verdict
         "running" moves it on); a late report on a board already at qa or past it moves nothing back */
      const step = remNow ? "remediation" : past ? stood : "implementation";
      setStep(step); setGlow(step);
      if (remNow) { remediationWording(); break; }
      /* the wording comes from the facts alone, never from what changed, so the same event twice writes the same board: the stage
         reported is facts.stage when it names a done stage, else the last done stage before the current one */
      const c = curStage(), ci = c ? st.indexOf(c) : st.length;
      const rep = st.find(x => x.id === facts.stage && x.state === "done") || st.slice(0, ci).reverse().find(x => x.state === "done") || null;
      /* the Tests tab's classes take the stage reported done, the one the note names (plan/RULES.md §4, facts.tests: "the reported stage"), not a
         stage facts.stage names as current (WebTools #68: stage 1 reported done with facts.stage "stage-2", and its five classes read "stage-2");
         from the facts and the stages alone, so the same event twice gives the same stage */
      if (rep) reportedStage = rep.id;
      note = note || [rep ? `${rep.id} reported done` : null, c ? `${c.id} current` : allDone && !past ? `${lib.PASS_NAME} next` : null].filter(Boolean).join("; ") || null;
      detail = detail || (past ? w.detail || null : c ? `Implementation at ${c.id} of ${st.length}${rep ? `: ${rep.id} is done` : ""}; ${c.id} takes ${c.name}.` : allDone ? `Implementation done, ${plural(st.length, "stage")}; ${lib.PASS_NAME} next.` : "Implementation.");
      trail = { column: "built", label: c ? `${rep ? rep.id + " done; " : ""}${c.id} current: ${c.name}` : allDone ? `Implementation done (${plural(st.length, "stage")})${past ? "" : `; ${lib.PASS_NAME} next`}` : "Implementation stage reported" };
      break;
    }
    case "qa-pass": {
      const Q = facts.qa;
      if (!Q || !Number.isInteger(Q.pass) || Q.pass < 1) refuse("qa-pass carries no facts.qa {pass, verdict, …}");
      const verdict = qaVerdict(Q.verdict);
      if (!verdict) refuse(`facts.qa.verdict ${JSON.stringify(Q.verdict)} is not approved, changes-requested or running`);
      const obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : null;
      const { findings, severity } = qaCounts(Q);
      const route = routeId(Q.route || (facts.remediation || {}).route || null);
      if (route && !ROUTES.includes(route)) refuse(`facts.qa.route ${JSON.stringify(route)} is not one of ${ROUTES.join(", ")}`);
      testsDue = verdict !== "running";
      /* a returned verdict's facts.step "qa" names the step the pass ran in, never the step after it: the step after is the verdict's
         (remediation, or the Document step), so the board never stays at qa with the whole As built column glowing once the pass is in */
      const after0 = verdict !== "running" && facts.step === "qa" ? null : facts.step;
      /* the pass's test report: facts.qa.report, else facts.qa.doc when it names the report rather than counting documentation findings (a run
         sends the report path there, PROTOCOL.md's qa {pass, verdict, doc, …}; WebTools #68, Quality Review 1), else the test report among
         facts.documents (the protocol carries the report path there) */
      const isReport = d => typeof d === "string" && /(^|[\\/])reports[\\/]tests[\\/](.+[\\/])?index\.html?$/i.test(d.trim());
      const rep0 = typeof Q.report === "string" && Q.report.trim() ? Q.report : isReport(Q.doc) ? Q.doc : (Array.isArray(facts.documents) ? facts.documents : []).find(isReport) || null;
      const entry = { pass: Q.pass, verdict, date: today, at: now, findings, ...(Object.keys(severity).length ? { severity } : {}), ...(verdict === "changes-requested" && route ? { route } : {}) };
      const qn = txt(Q.note, "qa.note"); if (qn) entry.note = qn;
      w.qa = Array.isArray(w.qa) ? w.qa : []; const k = w.qa.findIndex(x => x && x.pass === Q.pass);
      /* the pass's test report (facts.qa.report, build/reports/tests/index.html; plan/RULES.md §4, the qa-pass row): a build output, never
         committed, so recorded as plain text (its path from the repository root), and copied once, when the pass returns, under the
         git-ignored docs/plans/.live/open/ for the live view to link (reportCopy); a pass recorded before keeps its copy */
      const had = k >= 0 ? w.qa[k] : null;
      /* a returned verdict with no running before it for that pass still applies as it stands, and says so: the summary's warnings line and
         the entry's mark, which check.js warns on, so a pass whose start the run never signalled is not silent. A verdict sent again keeps
         the mark and says nothing new. */
      if (verdict !== "running" && !had) { entry.startUnrecorded = true; WARNINGS.push(`QA START NOT RECORDED: ${lib.passName(Q.pass)}'s verdict came with no qa-pass verdict "running" before it, so the pass's start is not on the record: its qa visit has no start of its own`); }
      else if (verdict !== "running" && had.startUnrecorded) entry.startUnrecorded = true;
      /* the same returned verdict sent again for a pass that holds it (a run resending its event: GeneralTools #25 resent Quality Review 1
         with its counts in the protocol's form) corrects that record in place, never a second return: the pass keeps the time and the day it
         was recorded at, its report and copy where the resend names none, its counts and severities where the resend carries none; its trail
         entry is reworded where it stands, a re-pass it opened keeps its start, and a board gone past the verdict's step stays where it is */
      const resent = verdict !== "running" && !!had && had.verdict === verdict;
      const wordsOf = p => `${lib.passName(Q.pass)}: ${verdict === "changes-requested" ? "changes requested" : verdict}${(c => c ? ", " + c : "")(lib.findingsWords(p.findings, p.severity))}`;
      if (resent) {
        if (lib.isTime(had.at)) entry.at = had.at; if (had.date) entry.date = had.date;
        if (!Object.keys(findings).length && obj(had.findings)) Object.assign(findings, had.findings);
        if (!Object.keys(severity).length && obj(had.severity)) { Object.assign(severity, had.severity); entry.severity = severity; }
        if (!rep0 && typeof had.report === "string") { entry.report = had.report; if (had.reportCopy) entry.reportCopy = had.reportCopy; }
        if (verdict === "changes-requested" && !route && had.route) entry.route = had.route;
      }
      if (rep0) { const rp = openRefLocal(rep0.trim().replace(/\\/g, "/")).replace(/^\.\//, "");
        if (!/^`/.test(rp)) { entry.report = rp; const cp0 = had && had.report === rp && had.reportCopy ? had.reportCopy : openCopyFor(rp, `${lib.passName(Q.pass)} test report`, plan.folder); if (cp0) entry.reportCopy = cp0; } }
      if (k < 0) w.qa.push(entry); else w.qa[k] = { ...(w.qa[k] && w.qa[k].note && !entry.note ? { note: w.qa[k].note } : {}), ...entry };
      w.qa.sort((a, b) => a.pass - b.pass); applied.push(`wip.qa pass ${Q.pass} ${verdict}`);
      /* an open point the qa report raises (or settles) is kept as at an implementation stage (plan/RULES.md §3, wip.open) */
      if (Array.isArray(facts.open)) mergeOpen(w, facts, applied, txt, lib.passName(Q.pass), resolved, plan.folder, DIR, enrich, now, ev);
      if (w.qaMax !== 3 && !Number.isInteger(w.qaMax)) w.qaMax = 3;
      /* what the pass returned, its findings line: the count, the severities, the kinds (passnames.js findingsWords(): "18 findings (2 minor,
         16 other; 3 documentation, 15 code)") */
      const counts = lib.findingsWords(findings, severity);
      const anyFinding = Object.values(findings).some(n => n > 0);
      if (verdict === "approved") {
        if (w.remediation) applied.push("wip.remediation cleared"); w.remediation = null;
        /* the Document step follows an approving pass (plan/RULES.md §4, the qa-pass row); a board on the older line goes to its landing */
        const after = Array.isArray(w.steps) && w.steps.length && !w.steps.includes("document") ? "landing" : "document";
        const step = after0 && STEPS.includes(after0) ? after0 : after; if (!resent || w.step === step) { setStep(step); setGlow(step); }
        if (anyFinding) enrich.push("qa-pass: the approving pass's findings detail comes from the qa report");
        detail = detail || `${lib.passName(Q.pass)} approved; ${step === "document" ? "the Document step follows" : "the landing follows"}.`;
        if (plan.parent) parentOp = { kind: "complete" };
      } else if (verdict === "changes-requested") {
        setRemediation(w, { pass: Q.pass, ...(facts.remediation || {}), route }, applied, enrich, txt, { now });
        if (route === "re-plan-then-remediation" && !(resent && w.plan && w.plan.from === "qa" && w.plan.pass === Q.pass)) { w.plan = { state: "re-pass", from: "qa", pass: Q.pass, since: now }; applied.push(`wip.plan re-pass after qa pass ${Q.pass}`); }
        const step = after0 && STEPS.includes(after0) ? after0 : "remediation"; if (!resent || w.step === step) { setStep(step); setGlow(step); }
        /* a resend that corrects the record in place (nothing recorded since) asks no fill where one already wrote the pass's note and named
           the rows the findings touch: the note is kept and the glow with it (factRows()), so nothing is left to the documents (KotlinBottools #64) */
        const filled = resent && !!(had && had.note) && (w.current || []).some(a => /\.built$/.test(a));
        if (!filled) enrich.push("qa-pass: the findings detail (the rows they touch, the pass's note) comes from the qa report");
        detail = detail || `${lib.passName(Q.pass)}: changes requested${counts ? ", " + counts : ""}${route ? "; " + ROUTE_WORDS[route] : ""}.`;
      } else { setStep("qa"); setGlow("qa"); detail = detail || `${lib.passName(Q.pass)} running.`; }
      note = note || `${lib.passName(Q.pass)}: ${verdict}`;
      trail = { column: "built", label: `${lib.passName(Q.pass)}: ${verdict === "changes-requested" ? "changes requested" : verdict}${counts ? ", " + counts : ""}` };
      if (resent) trail.replaces = wordsOf(had);
      break;
    }
    case "escalated": {
      const resume = stopped(w.step) ? w.resume : w.step;
      if (!resume || stopped(resume)) refuse("escalated: the board records no step it escalated from");
      if (w.resume !== resume) { w.resume = resume; applied.push(`wip.resume ${resume}`); }
      setStep("escalated");
      /* facts.proposedGrade is the team's, in its local state: never read here, never written to a board (levels.js) */
      w.waitingOn = txt(facts.waitingOn, "waitingOn") || "A re-sizing of the issue.";
      enrich.push("escalated: the board follows the issue's new sizing");
      detail = detail || "Escalated: waiting on a re-sizing.";
      trail = { column: STEP_COLUMN[resume] || "built", label: `Escalated at ${stepWords(resume, lib.ctxOf(w))}: waiting on a re-sizing` };
      break;
    }
    case "cancelled": {
      if (plan.status !== "abandoned") { plan.status = "abandoned"; applied.push("status abandoned"); }
      const reason = txt(facts.reason, "reason");
      plan.notes = plan.notes && typeof plan.notes === "object" ? plan.notes : {};
      if (reason) { plan.notes.cancelled = reason; applied.push("notes.cancelled"); } else enrich.push("cancelled carries no facts.reason");
      w.resume = null; w.waitingOn = null; setStep("cancelled"); setGlow("cancelled");
      enrich.push("cancelled: the board's closing state comes from the documents");
      detail = detail || `Cancelled${reason ? ": " + reason : "."}`;
      trail = { column: "built", label: `Cancelled${reason ? ": " + reason : ""}` };
      break;
    }
    /* landing and merge reach the view copies with --view (the land has committed the board; plan/RULES.md §4, "The live view of a landing").
       team-raised (plan/RULES.md §4), the landing in three steps on an older line: "landing", the land accepted, the branch
       brought up to date and the code, the version bump and the reconciled documents committed on it; "state-boards", the pre-merge refresh
       of the state boards on the branch, stamped at its head, and its board commit; "merge", the pull request merged. "landed" is applied
       after the merge (the post-merge refresh shows it in the live view; the next landing commits it). Each records its visit's time: the
       step's since, and the step before frozen with its end (wip.history). */
    /* The Document step (plan/RULES.md §4, the document row), between qa (or remediation) and the land: facts.tasks [{id, name, state}], ids
       documentation-review, reconcile-documentation, dokka-check, reconcile-plan, readme-changelog, state-boards and document-landing, states
       done | current | todo, merged by id into wip.document.tasks (a stage the event leaves out keeps its state; several may be current: the
       stages may run in parallel). The team raises the state-boards stage itself when it accepts the run's state-boards request: a
       "state-boards" event on a board in this flow is that stage, current (below). The document-landing stage is the team's too: state-boards
       with facts.done moves it to current, and the team raises this event naming it done, just before the commit is made, so the committed
       board carries it closed; naming it done is refused while another stage on the list is not done (mergeTasks()). This event never moves either of the two back (mergeTasks()), so a run's list, which may lack them or carry
       an older state, cannot undo them. Applied whole on the fast path: the step, the stages, the glow, the detail and the trail entry; nothing
       needs the documents. */
    case "document": {
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`document: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"} already`);
      /* on the route line, before its units' runs, the plan's own documents are committed on the branch and no land follows: their stages are
         recorded inside the sub-issues step, which the board keeps, and frozen with its visit at the first unit's start (plan/RULES.md §3, "The
         units' own runs"; §4, the document row). From the units' runs on, the Document step is the branch's own, before its merge */
      if (lib.oneBranch(plan) && lib.lineBeforeUnits(plan)) {
        const at = stopped(w.step) ? w.resume : w.step;
        if (stopped(w.step)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); setStep(at); setGlow(at); }
        mergeTasks(w, facts.tasks, applied, enrich, txt, { forward: true, now, report: detail });
        ({ note, detail, trail } = lineDocWording(w, note, detail, txt(facts.task, "task"), lib.lineInto(plan)));
        break;
      }
      if (stopped(w.step)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); }
      if (Array.isArray(w.steps) && !w.steps.includes("document")) { const ls = lib.documentSteps(w.steps, null); if (ls !== w.steps && ls.includes("document")) { w.steps = ls; applied.push("wip.steps: the Document step before the landing, merge after it"); } }
      mergeTasks(w, facts.tasks, applied, enrich, txt, { forward: true, now, report: detail });
      setStep("document"); setGlow("document");
      ({ note, detail, trail } = documentWording(w, note, detail, txt(facts.task, "task")));
      break;
    }
    case "landing": case "state-boards": case "merge": {
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`${ev}: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"} already`);
      /* the state boards in the Document step (plan/RULES.md §4, the state-boards row): on a board whose steps line has the Document step (or that is at it), the
         team-raised state-boards is the Document step's state-boards stage, current; on a board that reached its landing in the older line it
         is the step between landing and merge, and so it is on a board already at its landing (or past it), whose line then takes state-boards
         after its landing: the state boards are never put back before a land that has begun */
      const shown = lib.shownStep(w), ln = Array.isArray(w.steps) ? w.steps : [], beforeLand = !shown || shown === "document" || (ln.includes(shown) && ln.includes("landing") && ln.indexOf(shown) < ln.indexOf("landing"));
      const docFlow = w.step === "document" || (stopped(w.step) && w.resume === "document") || (ln.includes("document") && beforeLand);
      /* on the route line the branch lands once, after its last unit, in the tracking issue's own landing (plan/RULES.md §3, "The units' own runs";
         §4, the landing and merge rows): the tracking board's own landing or merge before every counted unit has landed is refused, nothing written */
      if (ev !== "state-boards" && lib.oneBranch(plan)) {
        const left = lib.countedUnits(plan).filter(r => !lib.UNIT_LANDED.includes(((r.asBuilt || {}).state) || "pending"));
        if (left.length) lineRefuse(`${ev}: on the route line the branch lands once, after its last unit, and ${left.map(r => Number.isInteger(r.unit.issue) ? `#${r.unit.issue}` : r.id).join(", ")} ${left.length === 1 ? "has" : "have"} not landed into it: the tracking issue's own landing, once every unit has landed into the branch, is the merge into the default branch`);
      }
      /* on the route line, before its units' runs, the state boards are a stage of the plan's own documents, recorded inside the sub-issues step */
      if (ev === "state-boards" && lib.oneBranch(plan) && lib.lineBeforeUnits(plan)) {
        const at = stopped(w.step) ? w.resume : w.step;
        if (stopped(w.step)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); setStep(at); setGlow(at); }
        const t0 = Array.isArray(facts.tasks) ? facts.tasks : [], given = t0.some(x => x && x.id === "state-boards");
        mergeTasks(w, given ? t0 : [...t0, { id: "state-boards", state: facts.done === true ? "done" : "current" }], applied, enrich, txt, { boards: true, now });
        ({ note, detail, trail } = lineDocWording(w, note, detail, "the state boards", lib.lineInto(plan)));
        break;
      }
      if (ev === "state-boards" && !docFlow && ln.includes("landing") && !ln.includes("state-boards")) { const st = ln.slice(); st.splice(st.indexOf("landing") + 1, 0, "state-boards"); w.steps = st; applied.push("wip.steps: state-boards after the landing (the older flow)"); }
      if (ev === "state-boards" && docFlow) {
        if (stopped(w.step)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); }
        const t0 = Array.isArray(facts.tasks) ? facts.tasks : [], given = t0.some(x => x && x.id === "state-boards");
        mergeTasks(w, given ? t0 : [...t0, { id: "state-boards", state: facts.done === true ? "done" : "current" }], applied, enrich, txt, { boards: true, now });
        setStep("document"); setGlow("document");
        ({ note, detail, trail } = documentWording(w, note, detail, "the state boards"));
        break;
      }
      if (stopped(w.step)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); }
      if (ev !== "state-boards") closeLandingCommit(w, applied, now);
      setStep(ev); setGlow(ev);
      const pr = Number.isInteger(facts.pr) && facts.pr > 0 ? facts.pr : null, inPr = pr ? " in PR #" + pr : "";
      const say = { landing: [`land accepted${pr ? ", PR #" + pr : ""}`, ln.includes("document") ? `Landing: the land accepted${inPr}; the branch carries the code, the version bump, the reconciled documents and the state boards.` : `Landing: the branch brought up to date; the code, the version bump and the reconciled documents committed on it.`, `Landing: the land accepted${inPr}`],
        "state-boards": ["the state boards refreshed on the branch", `State boards: the pre-merge refresh on the branch, stamped at its head, and its board commit.`, `State boards: refreshed on the branch before the merge`],
        merge: [`merging${pr ? " PR #" + pr : ""}`, `Merge: merging it${inPr}.`, `Merge: merging it${inPr}`] }[ev];
      note = note || say[0];
      detail = detail || say[1];
      trail = { column: "built", label: say[2], ...(pr ? { ref: `PR #${pr}` } : {}) };
      break;
    }
    case "landed": {
      /* a tracking plan not started on its units: this is its plan's merge, recorded on wip.landing; its asBuilt is the initiative's, written when its last unit lands */
      if (tracking && plan.status === "planned") {
        /* on the route line no plan merge comes before the units (plan/RULES.md §4, the landed row): refused, nothing written */
        if (lib.oneBranch(plan)) lineRefuse(`landed: the board is on the route line, where nothing lands on the default branch before its units, and its status is planned: the landing that lands it is the tracking issue's own, merging its branch into the default branch after every unit has landed into it`);
        recordPlanMerge(plan, w, facts, applied, txt);
        w.resume = null; w.waitingOn = null; setStep("merge"); setGlow("merge");
        const pr0 = Number.isInteger(facts.pr) ? facts.pr : null, m0 = (w.landing || {}).merge;
        detail = detail || `The plan landed${pr0 ? " in PR #" + pr0 : ""}; its units are filed next.`;
        trail = { column: "built", label: `The plan landed${pr0 ? " in PR #" + pr0 : ""}${m0 ? ", merge " + String(m0).slice(0, 7) : ""}`, ...(pr0 ? { ref: `PR #${pr0}` } : {}) };
        /* a tracking issue that is itself a unit reads pending again on its parent, its plan's merge never its landing (plan/RULES.md §3, "A unit
           that is itself a tracking issue") */
        if (plan.parent) parentOp = { kind: "plan-landed" };
        break;
      }
      closeLandingCommit(w, applied, now);
      const A = plan.asBuilt && typeof plan.asBuilt === "object" ? plan.asBuilt : {};
      const sha = [facts.sha, facts.merge].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)), pr = Number.isInteger(facts.pr) ? facts.pr : null;
      const next = { ...A, ...(sha ? { sha } : {}), ...(typeof facts.merge === "string" && /^[0-9a-f]{7,40}$/.test(facts.merge) ? { merge: facts.merge } : {}), ...(pr ? { pr } : {}),
        ...(txt(facts.version, "version") ? { version: txt(facts.version, "version") } : {}), date: /^\d{4}-\d{2}-\d{2}$/.test(String(facts.date || "")) ? facts.date : (A.date || today) };
      /* the branch the merge went into when it is not the default (plan/RULES.md §3, "The units' landings"; the route line): facts.into, else the
         branch the board records, else the branch the parent's route line names, which every unit lands into (landedInto()) */
      const LI = landedInto(facts, A);
      if (LI.into) { if (next.into !== LI.into) applied.push(`asBuilt.into ${LI.into}`); next.into = LI.into; } else if (LI.dropped && next.into != null) { delete next.into; applied.push("asBuilt.into dropped: the facts name the default branch"); }
      /* the merge's time and the branch's step commits, for the Timeline tile (plan/RULES.md §2, "The KPI tiles"):
         the fast path owns them (plan/RULES.md §4, "The fast path owns the Timeline"): facts.mergedAt when given, else git (the worktree,
         then the main checkout), else the pull request's merge time from the tracker; what none can tell is left unrecorded, never
         guessed, and recorded from git when the next run's sized seeds this board (seedFromView()); never a fill's */
      const mt = mergeTimes(plan, facts, req, next.merge || sha || null, next.pr || null);
      if (mt.at) next.at = mt.at; if (Array.isArray(mt.commits) && mt.commits.length) next.commits = mt.commits;
      if (mt.applied) applied.push(mt.applied);
      if (mt.warn) WARNINGS.push(mt.warn);
      /* the display build's records at the landing (verify/slots.json), each owned by one job: one that fails warns, records nothing more, never fails the event */
      try {
      /* slot s106 begin */
      /* the ABI dumps' change at the merge, into impact.dump (plan/scripts/dumpchange.js): the dumps at <merge>^1 and <merge>, read with git show
         in the main checkout, else the worktree; on an issue board only; on any error nothing is recorded, a warning says why, the event goes on */
      { const dc = require("./dumpchange.js").record(plan, { merge: next.merge || sha || null, roots: [MAIN, ROOT] });
        applied.push(...dc.applied); dc.warnings.forEach(x => WARNINGS.push(x)); }
      /* slot s106 end */
      } catch (e) { WARNINGS.push(`landed: a record of the board's displays failed (${e.message}); the landing applied without it`); }
      try {
      /* slot s107 begin */
      /* the change's footprint at the merge, into asBuilt.footprint (plan/scripts/footprint.js): git diff --numstat --no-renames <merge>^1 <merge>,
         read in the main checkout, else the worktree, its paths elided before they are written; on an issue board only; on any error nothing is
         recorded (one recorded before stays), a warning says why, the event goes on */
      { const fp = require("./footprint.js").record(plan, next, { merge: next.merge || sha || null, roots: [MAIN, ROOT] });
        applied.push(...fp.applied); fp.warnings.forEach(x => WARNINGS.push(x)); }
      /* slot s107 end */
      } catch (e) { WARNINGS.push(`landed: a record of the board's displays failed (${e.message}); the landing applied without it`); }
      plan.asBuilt = next; applied.push("asBuilt");
      builtMilestone(plan, next, next.merge || sha, x => applied.push(x));
      /* the board is built, and its step landed, only once every part is resolved and the merge is recorded (check.js); until the
         pre-merge refresh resolves them it stays at the landing, its merge recorded */
      /* a row's recorded state: the outcome its as-built statements derive, else its stored state (plan/RULES.md §2, "Statements") */
      const open = rows.filter(r => ["pending", ...lib.BUILDING_STATES].includes(lib.recordedState(r)));
      /* a tracking board on the route line, landed by its own landing at the branch's merge into the default branch (plan/RULES.md §3, "The units'
         own runs"), lands as a tracking board at its last unit does: once the initiative's impact is reconciled whole (basis as-built) as well;
         until then it stays at the merge, and landed raised again once a fill has reconciled it lands it */
      const rec0 = tracking && lib.oneBranch(plan) ? lib.reconciliation(plan) : null, unrec = !!rec0 && rec0.state !== "as-built";
      if (unrec) enrich.push(`landed: the initiative's impact is reconciled whole from the tracking folder's consequences.md (impact.md in an older folder) and final-implementation.md where it has one, basis "as-built" (plan/RULES.md §2, Consequences); then landed raised again on the tracking board lands it at this merge`);
      w.resume = null; w.waitingOn = null;
      if (next.sha && next.date && !open.length && !unrec) { if (plan.status !== "built") { plan.status = "built"; applied.push("status built"); } setStep("landed"); setGlow("landed"); }
      else { const at = (Array.isArray(w.steps) && w.steps.includes("merge")) || ["merge", "state-boards"].includes(w.step) ? "merge" : "landing"; setStep(at); setGlow(at); if (open.length) enrich.push(`landed: ${open.map(r => r.id).join(", ")} still to resolve before the board is built (it stays at the ${at === "merge" ? "merge" : "landing"} until then)`); else if (!(next.sha && next.date)) enrich.push("landed: asBuilt has no sha yet"); }
      /* what is still to write from the documents: the open parts are said above; the consequences while they are not reconciled, or not on the board with their document beside it. Nothing left, no enrichment */
      const rec = lib.reconciliation(plan), docs = DIR && ["consequences.md", "impact.md"].some(f => fs.existsSync(path.join(DIR, f)));
      if (!unrec && (rec ? rec.state !== "as-built" : docs)) enrich.push("landed: the consequences reconciled from final-implementation.md and consequences.md (impact.md in an older folder), on the board seeded at the next run's sized or by the presenter");
      /* raised again on a board it already landed, the detail the landing's record wrote stays: the same event twice changes nothing */
      const inTo = next.into ? ` into ${code(next.into)}` : "";
      detail = detail || ((w.event || {}).name === "landed" && w.detail ? w.detail : `Landed${inTo}${pr ? " in PR #" + pr : ""}.`);
      /* the merge commit names the merge: facts.merge when given (facts.sha may be the branch's last commit), else the one sha given */
      const mergeSha = next.merge || sha;
      trail = { column: "built", label: `Landed${inTo}${pr ? " in PR #" + pr : ""}${mergeSha ? ", merge " + mergeSha.slice(0, 7) : ""}`, ...(pr ? { ref: `PR #${pr}` } : {}) };
      if (plan.parent) parentOp = { kind: "landed" };
      break;
    }
    /* team-raised (plan/RULES.md §4, the run-restarted row; §2, "A run not running is not active time"): a request reported a restart, or a run's request came from a
       different session than its last one, so the run was not running from facts.since to facts.ended. Its bounds come from the facts alone
       and it is never inferred from a gap between events (a gap in one session's requests is never a break); nothing else in the facts is read. The step does not change: the visit it falls in
       is cut around it (lib.js outageSteps()). The same bounds again are a duplicate (main()). No wip.event, no event note and no trail entry: the stretch
       drops out of the times and no board mentions it; wip.outages and the cut visit's outage field keep it as data. */
    case "run-restarted": {
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`run-restarted: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"} already, and a finished run's board is kept as it ended`);
      if (!lib.isTime(facts.since) || !lib.isTime(facts.ended)) refuse(`run-restarted carries no facts.since and facts.ended, the UTC ISO times the run stopped and came back (got ${JSON.stringify([facts.since || null, facts.ended || null])})`);
      if (!(Date.parse(facts.since) < Date.parse(facts.ended))) refuse(`run-restarted: facts.since ${facts.since} is not before facts.ended ${facts.ended}`);
      if (Date.parse(facts.ended) > Date.parse(now)) refuse(`run-restarted: facts.ended ${facts.ended} is after the event's time ${now}: the event says the run has come back`);
      if (typeof facts.reason !== "string" || !facts.reason.trim()) refuse("run-restarted carries no facts.reason (why, in plain words, such as \"session restart\")");
      const reason = txt(facts.reason, "reason");
      const lastAt = w.event && lib.isTime(w.event.at) ? Date.parse(w.event.at) : null;
      if (lastAt != null && lastAt > Date.parse(facts.since) && lastAt < Date.parse(facts.ended)) WARNINGS.push(`RUN ACTIVE IN THE STRETCH: the board's last event (${w.event.name}, ${w.event.at}) falls inside ${facts.since} → ${facts.ended}: check the bounds`);
      const r = lib.outageSteps(orig, plan, { since: facts.since, ended: facts.ended, reason }, ev);
      if (r.refused) refuse(`run-restarted: ${r.refused}`);
      applied.push(...r.lines);
      detail = detail || w.detail || null;
      note = null; /* no event note, not even one the facts carry, and no wip.event (below): the stretch is mentioned nowhere */
      break;
    }
    /* One event's recorded time corrected (team-raised; plan/RULES.md §4, the retime row): facts.event, the event
       retimed, facts.from, the time the record holds for it, facts.to, the time it should hold, facts.reason, in plain words, and facts.question, optional, the research question whose stamps alone it
       moves where two questions hold one time. Every place the
       record holds the old time moves to the new one (lib.js retimePlan()), and one notes.corrections entry says so (plan/RULES.md §2: a
       factual error is corrected in place under notes.corrections). It is refused, nothing written, where the record does not hold the old
       time, where the new one would cross a neighbouring bound, or where another event is named at the same time. It writes no wip.event,
       no event note and no trail entry of its own, and changes neither the step nor the detail; wip.updated moves, never back. A board
       that has landed or was cancelled takes it too, kept as it closed otherwise (not re-rendered onto the template): a correction of a fact
       is the one edit its written record takes. On a sub-issue, its tracking board's record of the same time moves with it (main()). Raised
       again (its entry on record), it is a duplicate (main()). Nothing else in the facts is read. */
    case "retime": {
      const E = typeof facts.event === "string" ? facts.event.trim() : "";
      if (!E) refuse("retime carries no facts.event, the event whose recorded time it corrects");
      if (!lib.EVENTS.includes(E) || lib.RETIME_NOT.includes(E)) refuse(`retime: ${JSON.stringify(E)} is no event whose time a retime corrects (one of ${lib.EVENTS.filter(x => !lib.RETIME_NOT.includes(x)).join(", ")}; a stretch's bounds are its own facts)`);
      if (!lib.isTime(facts.from) || !lib.isTime(facts.to)) refuse(`retime carries no facts.from and facts.to, the UTC ISO times the record holds and should hold (got ${JSON.stringify([facts.from || null, facts.to || null])})`);
      const from = retimeStamp(facts.from), to = retimeStamp(facts.to);
      if (from === to) refuse(`retime: facts.from and facts.to are the same time, ${to}: nothing to correct`);
      if (Date.parse(to) > Date.parse(now)) refuse(`retime: facts.to ${to} is after the retime's own time ${now}: a time is never recorded ahead of the record`);
      if (typeof facts.reason !== "string" || !facts.reason.trim()) refuse("retime carries no facts.reason (why the recorded time is wrong, in plain words)");
      /* facts.question, optional: the research question whose start or return it corrects, by its id, where two questions hold one time */
      if (facts.question != null && (typeof facts.question !== "string" || !facts.question.trim())) refuse(`retime: facts.question names a research question by its id, or is left out (got ${JSON.stringify(facts.question)})`);
      const Q = facts.question != null ? facts.question.trim() : null;
      /* a run's own retime (raised, as every run's event, with --arrived): only
         for its own events (never the team's records, lib.js TEAM_RECORDS), only until its land is sent, and within two bounds:
         its facts.to a clock reading to the second, as `date -u +%FT%TZ` writes it,
         and never later than the event's arrival can have been, its recorded time plus the arrival tolerance (an event happens before it is sent,
         and its recorded time is its arrival, or within the tolerance of it). Earlier, a time is bounded as every retime's is: never past a
         neighbouring recorded time. */
      if (RUN_SENT) {
        if (lib.TEAM_RECORDS.includes(E)) refuse(`retime: ${E} is the team's record, and a run retimes only its own events (the team corrects its own at the presenter's word)`);
        if (lib.landSent(plan, w)) refuse("retime: the board's land has been sent, and a run's retime comes before it (the presenter may still have one raised)");
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(String(facts.to).trim())) refuse(`retime: facts.to ${JSON.stringify(facts.to)} is no clock reading to the second in UTC, as \`date -u +%FT%TZ\` writes one: a run's retime sends the time it read`);
        if (Date.parse(to) > Date.parse(from) + ARRIVAL_TOLERANCE_S * 1000) refuse(`retime: facts.to ${to} is later than ${E}'s arrival can have been (its recorded time ${from} plus ${ARRIVAL_TOLERANCE_S / 60} min): an event happens before it is sent`);
      }
      const r = lib.retimePlan(plan, { event: E, from, to, question: Q });
      if (r.refused) refuse(`retime: ${r.refused}`);
      applied.push(...r.lines);
      const reason = txt(facts.reason, "reason");
      if (!reason) enrich.push("retime: its reason was left out of the correction's entry (above): the presenter words it");
      const clock = s => `${s.slice(0, 10)} ${s.slice(11, 19)} UTC`;
      const head = `${lib.retimeWords(E, tracking)} was recorded at ${clock(from)}${reason ? `: ${reason.replace(/[\s.;:,]+$/, "")}` : ""}. It is recorded at ${to.slice(0, 10) === from.slice(0, 10) ? `${to.slice(11, 19)} UTC` : clock(to)}`;
      plan.notes = plan.notes && typeof plan.notes === "object" && !Array.isArray(plan.notes) ? plan.notes : {};
      plan.notes.corrections = Array.isArray(plan.notes.corrections) ? plan.notes.corrections : [];
      const entry = { what: lib.retimeWhat(head, r.words), when: today, retime: { event: E, from, to, ...(Q != null ? { question: Q } : {}) } };
      plan.notes.corrections.push(entry);
      applied.push("notes.corrections +1");
      /* the sub-issue's tracking board takes the same move in main(), which may add its words to this entry */
      if (plan.parent) parentOp = { kind: "retime", event: E, from, to, question: Q, head, words: r.words, entry: plan.notes.corrections.length - 1 };
      detail = w.detail || null;
      note = null; /* no event note and no wip.event (below): the correction is said once, in its notes.corrections entry */
      break;
    }
    /* One event's recorded text reworded (plan/RULES.md §4, the reword row): facts.event, the run's event whose text it is, facts.recordedAt,
       the time the record holds for it, facts.from, the passage as the record holds it, facts.to, what it should read (empty to take it out),
       facts.reason, in plain words. Sent by the run for its own events, or raised by the team when a board correction asks for it; either way only before
       the board's Document commit, never on a board that has landed or was cancelled, never for the team's records (lib.js TEAM_RECORDS). Every
       place the record holds the passage takes the new wording (lib.js rewordPlan()), and one notes.corrections entry says so, keeping the
       passages as digests (the withdrawn wording never returns to the board through its note). facts.to is held to the writers' one rule and
       refused, never reworded, where it would carry a sizing, an internal name, an older wording of a step's name or a test set by number: a
       reword writes the wording it was asked to write, or none. No wip.event, no event note, no trail entry of its own; the step, the times, the
       FullPulse and the states do not change; wip.updated moves, never back. On a sub-issue the tracking board's mirror of the run follows
       at its re-embed (main()). Raised again (its entry on record), a duplicate (main()). Nothing else in the facts is read. */
    case "reword": {
      const E = typeof facts.event === "string" ? facts.event.trim() : "";
      if (!E) refuse("reword carries no facts.event, the event whose recorded text it rewords");
      if (!lib.EVENTS.includes(E)) refuse(`reword: ${JSON.stringify(E)} is no plan-board event`);
      if (lib.TEAM_RECORDS.includes(E)) refuse(`reword: ${E} is the team's record, composed from the team's facts: a reword corrects a run's own text (one of ${lib.EVENTS.filter(x => !lib.TEAM_RECORDS.includes(x) && !lib.RETIRED_EVENTS.includes(x)).join(", ")})`);
      if (E === "late-update") refuse("reword: a late update records a stage with no time, so no recorded time finds its report; a second late update for the same stage replaces it (plan/RULES.md §3, \"The late update\")");
      if (!lib.isTime(facts.recordedAt)) refuse(`reword carries no facts.recordedAt, the UTC ISO time the record holds for ${E} (got ${JSON.stringify(facts.recordedAt || null)})`);
      if (typeof facts.from !== "string" || !facts.from.trim()) refuse("reword carries no facts.from, the passage as the record holds it");
      if (typeof facts.to !== "string") refuse("reword carries no facts.to, what the passage should read (an empty string takes it out)");
      if (facts.to === facts.from) refuse("reword: facts.from and facts.to are the same text: nothing to reword");
      if (typeof facts.reason !== "string" || !facts.reason.trim()) refuse("reword carries no facts.reason (why the text is reworded, in plain words)");
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`reword: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"}, and a closed board is kept as it closed: a reword comes before the Document commit`);
      if (lib.docCommitDone(w)) refuse("reword: the board's Document commit is recorded done, and a reword comes before it");
      /* the new wording under the writers' one rule (GUIDANCE.md §4): refused rather than reworded, so what is written is what was asked */
      const to = facts.to, bad = [];
      if (levelRefs(to).length) bad.push(`a grade (${levelRefs(to).map(h => JSON.stringify(h)).join(", ")})`);
      const cw = cleanWrittenOf(to); if (cw.out) bad.push(`an internal name (${cw.left.map(h => JSON.stringify(h)).join(", ")})`);
      if (lib.passRefs(to).length) bad.push(`an older wording of a step's name (${lib.passRefs(to).map(h => JSON.stringify(h)).join(", ")}; write "${lib.PASS_NAME} N" and the names passnames.js gives)`);
      if (nameTestLevels(to).named.length) bad.push(`a test set by number (${nameTestLevels(to).named.join(", ")}; write the set's name)`);
      if (bad.length) refuse(`reword: facts.to carries ${bad.join(", ")}, which a board never shows: send the wording it should read`);
      if (!cw.out && cw.left.length) WARNINGS.push(`REWORD NAME: facts.to names ${cw.left.map(h => JSON.stringify(h)).join(", ")}: written as sent; reword it if it names the pipeline's role rather than the code's`);
      const at = retimeStamp(facts.recordedAt), r = lib.rewordPlan(plan, { event: E, at, from: facts.from, to });
      if (r.refused) refuse(`reword: ${r.refused}`);
      applied.push(...r.lines);
      const reason = txt(facts.reason, "reason");
      if (!reason) enrich.push("reword: its reason was left out of the correction's entry (above): the presenter words it");
      plan.notes = plan.notes && typeof plan.notes === "object" && !Array.isArray(plan.notes) ? plan.notes : {};
      plan.notes.corrections = Array.isArray(plan.notes.corrections) ? plan.notes.corrections : [];
      plan.notes.corrections.push({ what: lib.rewordWhat(E, tracking, at, r.words, reason, to), when: today, reword: { event: E, at, from: lib.rewordDigest(facts.from), to: lib.rewordDigest(to) } });
      applied.push("notes.corrections +1");
      /* the tracking board's mirror of this run is rebuilt from this board at its re-embed (main()), which checks that it follows */
      if (plan.parent) parentOp = { kind: "reword", from: facts.from, was: r.was, entry: plan.notes.corrections.length - 1, words: r.words, event: E, at, reason, to };
      detail = w.detail || null;
      note = null; /* no event note and no wip.event (below): the correction is said once, in its notes.corrections entry */
      break;
    }
    /* A substage of a stage completes (plan/RULES.md §3, "The record of a substage"; the run's, one event per substage): on the fast path alone, enrich: no. The substage
       facts.stepId names, at any depth of the stage facts.stage names (each matched as a stage's id is, case and backticks aside), done at the event's
       time, every substage under it with it, and each substage it lies under whose substages are now all done (lib.js completeStep()). Nothing else moves: no
       trail entry, no detail, no step, stage or row state, no glow; wip.event and wip.updated as every event. A stage or substage the board does not hold
       writes nothing and is warned on (STEP COMPLETE), as does a board that has landed or was cancelled; a substage already done keeps its first time
       (a duplicate). */
    case "step-complete": {
      const sid = typeof facts.stage === "string" ? facts.stage.replace(/`/g, "").trim() : "", pid = typeof facts.stepId === "string" ? facts.stepId.replace(/`/g, "").trim() : "";
      if (!sid || !pid) refuse(`step-complete carries no ${!sid ? "facts.stage (the stage's id)" : "facts.stepId (the id of the substage that completed)"}`);
      detail = w.detail; note = null;
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) { WARNINGS.push(`STEP COMPLETE: ${sid} ${pid}: the board has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"}, kept as it closed: nothing written`); return { plan: orig, applied, enrich, parentOp: null, nothing: true }; }
      const st = (Array.isArray(w.stages) ? w.stages : []).find(x => x && typeof x === "object" && lib.stageKey(x.id) === lib.stageKey(sid));
      if (!st) { WARNINGS.push(`STEP COMPLETE: the board holds no stage ${JSON.stringify(sid)}${(w.stages || []).length ? ` (its stages: ${w.stages.map(x => x && x.id).filter(Boolean).join(", ")})` : " (it records no stages)"}: nothing written`); return { plan: orig, applied, enrich, parentOp: null, nothing: true }; }
      const r = lib.completeStep(st, pid, now);
      if (!r.found) { WARNINGS.push(`STEP COMPLETE: stage ${st.id} holds no substage ${JSON.stringify(pid)}${(st.steps || []).length ? "" : " (it records no substages)"}: nothing written`); return { plan: orig, applied, enrich, parentOp: null, nothing: true }; }
      if (!r.marked.length) return { plan: orig, applied, enrich, parentOp: null, unchanged: true };
      applied.push(`wip.stages ${st.id}: ${r.marked.join(", ")} done at ${now}${st.state === "todo" ? " (a stage still to come: kept for it)" : ""}`);
      break;
    }
    /* The route line chosen (plan/RULES.md §3, "The units' own runs"; §4, the steps-line row): team-raised on a tracking board whose units are
       filed and linked with nothing landing on the default branch first, each landing into one branch, which merges into the default branch at
       the tracking issue's own landing, once every unit has landed into it. Facts { line: "one-branch", into?: the branch, the board's own branch when left out }. It writes wip.steps (the
       route line, lib.js ONE_BRANCH_STEPS) and wip.line { name, into, at }; the step where the line has it, a step the line has not (the plan's
       Document step or its land, before any unit's start) as sub-issues (implementation once a unit has started), a stop's resume alike; into on
       each landed unit Row, every one of whose merges git in the tree finds off the default branch; the detail, one trail entry and one
       notes.corrections entry { what, when, line: { from, to } }. wip.history is kept as it is: a visit the move ends is frozen as any step's.
       No wip.event. Refused, nothing written (exit 3, as a correction): an issue board; a board landed or cancelled; an unknown line; no branch,
       or one that is no branch name or names the default branch; a board on a line already; a plan merge on record; a landed unit whose merge
       is on the default branch, or that git here cannot place. Raised again on the same line and branch, a duplicate. */
    case "steps-line": {
      const name = typeof facts.line === "string" ? facts.line.trim() : "", L0 = w.line;
      const into = facts.into != null ? (typeof facts.into === "string" ? facts.into.trim() : facts.into) : plan.branch;
      if (tracking && lib.isObj(L0) && L0.name === name && L0.into === into && lib.oneBranch(plan)) return { plan: orig, applied, enrich, parentOp: null, unchanged: true, said: `the board is on the ${name} line into ${into} already: nothing written` };
      if (!tracking) refuse(`steps-line: ${plan.folder || "the folder"} is #${plan.issue}'s issue board: a steps line is chosen on a tracking board`);
      if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w.step)) refuse(`steps-line: the tracking board #${plan.issue} has ${plan.status === "abandoned" || w.step === "cancelled" ? "been cancelled" : "landed"}, and a closed board is kept as it closed`);
      if (!lib.STEPS_LINES[name]) refuse(`steps-line: facts.line ${JSON.stringify(facts.line === undefined ? null : facts.line)} is no steps line (${Object.keys(lib.STEPS_LINES).join(", ")})`);
      if (into == null || into === "") refuse("steps-line names no branch: facts.into, or the board's own branch (plan.branch), is the branch its units land into");
      if (!lib.isBranchName(into)) refuse(`steps-line: ${JSON.stringify(into)} is no branch name`);
      if (lib.isObj(L0) && L0.name) refuse(`steps-line: the board is on the ${L0.name} line into ${L0.into} already: a line is chosen once`);
      if (lib.isObj(w.landing) && (w.landing.merge || w.landing.pr)) refuse(`steps-line: the board records its plan's merge (wip.landing${w.landing.pr ? `, PR #${w.landing.pr}` : ""}): its documents landed on the default branch before its units, which the route line does not give`);
      const st = r => ((r.asBuilt || {}).state) || "pending", landedRows = rows.filter(r => r && r.unit && lib.UNIT_LANDED.includes(st(r)));
      const def = lib.defaultBranchOf(ROOT);
      if (def && into === def) refuse(`steps-line: ${into} is the default branch: the route line's units land into a branch that merges into it`);
      if (landedRows.length && !def) refuse(`steps-line: ${plural(landedRows.length, "unit")} landed, and git here cannot tell the default branch (no origin/HEAD, origin/main or origin/master): nothing is guessed`);
      landedRows.forEach(r => {
        const who = Number.isInteger(r.unit.issue) ? `#${r.unit.issue}` : r.id, m = [(r.unit.landing || {}).merge, (r.asBuilt || {}).merge].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/i.test(s));
        if (!m) refuse(`steps-line: ${who} has landed and its Row records no merge (unit.landing, asBuilt.merge): where it landed cannot be told`);
        const p = lib.mergePlace(ROOT, m, def);
        if (p === null) refuse(`steps-line: ${who}'s merge ${m.slice(0, 7)} is not in this tree's history or origin/${def} is not: where it landed cannot be told here`);
        if (p === "default") refuse(`steps-line: ${who} landed on the default branch (its merge ${m.slice(0, 7)} is in origin/${def}): the route line is for units that land into a branch first`);
      });
      const was = Array.isArray(w.steps) ? w.steps.slice() : [];
      w.steps = lib.STEPS_LINES[name].slice(); w.line = { name, into, at: now };
      applied.push(`wip.steps: the ${name} line (${w.steps.join(" · ")})`, `wip.line ${name} into ${into}`);
      const started = rows.some(r => r && r.unit && (st(r) !== "pending" || lib.unitInRun(w.current, r.id)));
      /* the standard line's steps before the units (its plan's Document step, its land, an older board's boards step) stand before the units' runs */
      const mapStep = s => ["document", "landing", "state-boards", "merge", "boards"].includes(s) ? (started ? "implementation" : "sub-issues") : s;
      if (stopped(w.step)) {
        /* a stop keeps its wait: its resume is mapped, its glow the resumed step's, and no visit ends */
        const r2 = mapStep(w.resume);
        if (r2 !== w.resume) { applied.push(`wip.resume ${w.resume} → ${r2}`); w.resume = r2; const g = glow(r2); if (JSON.stringify(g) !== JSON.stringify(w.current || [])) { w.current = g; applied.push(`wip.current ${g.length ? g.join(", ") : "empty"}`); } }
        noFreeze = true;
      } else { const s2 = mapStep(w.step); if (s2 !== w.step) { setStep(s2); setGlow(s2); } }
      landedRows.forEach(r => { if (r.asBuilt.into !== into) { r.asBuilt = { ...r.asBuilt, into }; applied.push(`${r.id}: asBuilt.into ${into}`); } });
      /* a unit board in this tree that landed before the move records no branch: a fill writes it, as a factual correction (plan/RULES.md §4, the steps-line row) */
      landedRows.forEach(r => { const sub = DIR ? lib.subIssuePlan(DIR, r.unit) : null; if (sub && !(sub.asBuilt && sub.asBuilt.into)) enrich.push(`steps-line: #${r.unit.issue}'s board landed into ${into} before the move and records no asBuilt.into: a fill writes it`); });
      const shown = lib.shownStep(w);
      plan.notes = lib.isObj(plan.notes) ? plan.notes : {};
      plan.notes.corrections = Array.isArray(plan.notes.corrections) ? plan.notes.corrections : [];
      plan.notes.corrections.push({ what: `The board took the route line on ${today}: its units are filed with nothing landing on the default branch first, each lands into ${code(into)}, and the tracking issue's own landing, once every unit has landed, merges ${code(into)} into the default branch, so the Document step, landing and merge come after the units' runs. Its line was ${was.join(" · ") || "unrecorded"}; it is ${w.steps.join(" · ")}. What the board said before the move is kept as it was written.`, when: today, line: { from: was, to: w.steps.slice() } });
      applied.push("notes.corrections +1");
      detail = lib.lineBeforeUnits(plan) ? `Its units are filed as sub-issues; each lands into ${code(into)}, and the tracking issue's own landing, after the last of them, merges ${code(into)} into the default branch.`
        : `${chainDetail(plan)} Each unit lands into ${code(into)}, and the tracking issue's own landing, after the last of them, merges it into the default branch.`;
      note = null;
      trail = { column: STEP_COLUMN[shown] || "built", label: `The route line: each unit lands into ${code(into)}, and the tracking issue's own landing merges it into the default branch` };
      break;
    }
    default: refuse(`unknown event ${JSON.stringify(ev)}`);
  }
  /* The Tests tab (plan/RULES.md §2, "The Tests tab"): an event that carries facts.tests has it applied (testslib.js mergeTests()); an
     implementation stage or a qa verdict without one leaves the tab to a fill, from the branch's diff and the qa report */
  /* a late update reads no facts.tests (it carries no time to stamp a result at): left unread, named on the unread line */
  if (ev !== "late-update" && facts.tests != null && ev !== "retime" && ev !== "reword") {
    if (tracking) enrich.push("facts.tests on a tracking board: its units' boards record the tests (the presenter writes them there)");
    else { const qp = ev === "qa-pass" && facts.qa && Number.isInteger(facts.qa.pass) ? facts.qa.pass : null;
      /* A remediation's report names no stage of plan.md: its classes take "Quality Review n fixes", the pass the remediation answers, never the
         report's free-text note ("Quality Review 2 fixes done; reconciliation current" is a status, not a stage) */
      const remPass = remed && w.remediation && Number.isInteger(w.remediation.pass) ? w.remediation.pass : null;
      /* an event that reports several stages done at once names no one stage for its classes (testStages, above) */
      const fixes = remPass ? `${lib.passName(remPass)} fixes` : null;
      const r = TL.mergeTests(plan, facts.tests, { now, pass: qp, stage: ev === "implementation-stage" && !testStages ? reportedStage || stageIdOf(facts.stage) || fixes || (typeof facts.stage === "string" && facts.stage.trim() ? lib.renamePassText(facts.stage.trim()) : null) : null, stages: ev === "implementation-stage" && testStages ? { ...testStages, fallback: fixes } : null, ids, txt: v => txt(v, "tests.note") });
      /* what it changed (a recorded set replaced) is said under warnings */
      applied.push(...r.applied); enrich.push(...r.notes.map(n => "tests: " + n)); (r.warnings || []).forEach(x => WARNINGS.push(x)); }
  } else if (!tracking && testsDue)
    enrich.push(`the Tests tab: the event carries no facts.tests; ${ev === "qa-pass" ? "Relevant, Other and the results come from the qa report" : "Added and Amended come from the branch's diff against its base"}`);
  /* the fast path takes open points at every event (plan/RULES.md §4, "The fast path"): an
     implementation stage and a qa pass raise theirs above, any other event here, raised by the event's name */
  /* a late update takes none: it carries no time to raise or resolve one at (its facts.open is named unread) */
  if (ev !== "late-update" && Array.isArray(facts.open) && facts.open.length && !["implementation-stage", "qa-pass", "retime", "reword"].includes(ev)) mergeOpen(w, facts, applied, txt, ev, resolved, plan.folder, DIR, enrich, now, ev);
  if (keepLine) { if (detail != null && detail !== w.detail) applied.push("wip.detail kept: a late report, its detail recorded on the stages it closes"); }
  else if (detail !== w.detail) { w.detail = detail; applied.push("wip.detail"); }
  const evRec = { name: ev, at: now, ...(note ? { note } : {}) };
  /* run-restarted leaves wip.event as it was (plan/RULES.md §4): it is no event of the run's, and a later resumed reads the
     run's own last event, never the break; wip.updated still moves */
  /* retime leaves it too: it is a correction of the record, said in its notes.corrections entry; and its wip.updated never goes back (a
     correction raised with an older time than the board's last write still changed the board after it) */
  /* reword likewise: a correction of the record's wording, said in its one entry */
  /* late-update likewise: it records a stage with no time, and is no event the board shows as its last (plan/RULES.md §3, "The late update") */
  /* steps-line likewise: the board's line corrected, said in its trail entry and its notes.corrections entry */
  if (!["run-restarted", "retime", "reword", "late-update", "steps-line"].includes(ev)) w.event = evRec;
  w.updated = ["retime", "reword", "late-update"].includes(ev) && lib.isTime(w.updated) && Date.parse(w.updated) > Date.parse(now) ? w.updated : now;
  if (trail) {
    const t = { date: today, column: trail.column, label: trail.label, ...(trail.ref ? { ref: trail.ref } : {}) };
    plan.trail = Array.isArray(plan.trail) ? plan.trail : [];
    /* an entry an event sent again rewords (trail.replaces, a resent qa verdict): the last entry with the words it recorded takes the new
       words where it stands, on its own day; with none found, the entry is added as any other */
    const was = trail.replaces ? [...plan.trail].reverse().find(x => x && x.column === t.column && x.label === trail.replaces) : null;
    if (was) { if (was.label !== t.label && !plan.trail.some(x => x && x !== was && x.column === t.column && x.label === t.label)) { was.label = t.label; applied.push("trail entry reworded in place"); } }
    else if (!plan.trail.some(x => x && x.date === t.date && x.column === t.column && x.label === t.label && (x.ref || null) === (t.ref || null))) { plan.trail.push(t); applied.push("trail +1"); }
  }
  /* a resolved open point is kept in the trail (plan/RULES.md §3, wip.open) */
  resolved.forEach(o => { const t = { date: today, column: "built", label: `Open point resolved: ${o.text}`, ...(o.ref ? { ref: o.ref } : {}) };
    plan.trail = Array.isArray(plan.trail) ? plan.trail : [];
    if (!plan.trail.some(x => x && x.label === t.label)) { plan.trail.push(t); applied.push("trail +1 (open point resolved)"); } });
  /* the finished step's snapshot (plan/RULES.md §3, "Finished steps"): when the event ends the step the
     panel showed (or a remediation loop, or returns a qa verdict), its panel's facts are frozen into wip.history.<step>, as they stood */
  /* the questions put at a halt are answered once the run is out of it: at a resumed, or at any other event that takes the board out of the
     stop but cancelled (plan/RULES.md §4, the halted / resumed row) */
  { const was = stopped((orig.wip || {}).step); if (ev === "resumed" || (was && !stopped(w.step) && ev !== "cancelled")) applied.push(...lib.answerQuestions(w, now)); }
  if (!noFreeze) applied.push(...lib.freezeSteps(orig, plan, ev, now, facts));
  /* the plan visit plan-accepted ended holds its stages as plan-accepted closed them (planClosed): the freeze took the pass as it stood before the
     event cleared it */
  if (planClosed) { const HP = w.history && typeof w.history === "object" && Array.isArray(w.history.plan) ? w.history.plan : [], V = HP.find(v => v && v.ended === now && v.endedBy === "plan-accepted");
    if (V && JSON.stringify(V.plan || null) !== JSON.stringify(planClosed)) { V.plan = planClosed; applied.push("wip.history.plan: the visit holds the plan stages as plan-accepted closed them"); } }
  /* the architecture visit plan-accepted ended holds its stages as plan-accepted closed them (archClosed), the same way */
  if (archClosed) { const HA = w.history && typeof w.history === "object" && Array.isArray(w.history.architecture) ? w.history.architecture : [], V = HA.find(v => v && v.ended === now && v.endedBy === "plan-accepted");
    if (V && JSON.stringify(V.architecture || null) !== JSON.stringify(archClosed)) { V.architecture = archClosed; applied.push("wip.history.architecture: the visit holds the architecture stages as plan-accepted closed them"); } }
  /* a halt's Document stages on the visit that halt ended (haltTasks): the freeze takes them where it freezes the visit now; a halt raised
     again, its visit frozen before it carried them, brings that visit's snapshot to them */
  if (haltTasks && w.document) { const HD = w.history && typeof w.history === "object" && Array.isArray(w.history.document) ? w.history.document : [], V = HD.find(v => v && v.held && v.ended === now && v.endedBy === "halted");
    if (V && JSON.stringify(V.document || null) !== JSON.stringify(w.document)) { V.document = JSON.parse(JSON.stringify(w.document)); applied.push("wip.history.document: the visit the halt ended holds the stages the halt reported"); } }
  /* what a stop waited on and the step it was to resume at end with the stop, whichever event takes the board out of it (lib.js waitSteps()'s
     "resumed or any other"): an architecture-signed-off after a halt had left both standing */
  if (stopped((orig.wip || {}).step) && !stopped(w.step) && (w.resume != null || w.waitingOn != null)) { w.resume = null; w.waitingOn = null; applied.push("wip.resume and wip.waitingOn cleared"); }
  /* a halt's questions on the visit the halt ended, and every answer on the snapshots (lib.js syncAsked()) */
  applied.push(...lib.syncAsked(w));
  /* on a tracking board, a unit already in progress whose summary still reads as at its filing takes the start's plain fact (lib.js
     startedSummaries(); plan/RULES.md §4, the sized row); a correction of the record changes only what it names */
  if (tracking && !["retime", "reword", "steps-line"].includes(ev)) applied.push(...lib.startedSummaries(plan, DIR));
  /* and a unit that is itself a tracking issue moves as its own board in the tree stands (lib.js trackingUnitStates(); plan/RULES.md §3, "A unit
     that is itself a tracking issue") */
  if (tracking && !["retime", "reword", "steps-line"].includes(ev)) applied.push(...lib.trackingUnitStates(plan, DIR));
  return { plan, applied, enrich, parentOp, verdicts };
}

/* wip.stages from facts.stages ([{id, name, state}]), each keeping the rows the board records for it (plan.md's stages, written by the
   a fill); at branch-cut a list with no states starts with the first current and the rest to do. */
/* A tracking board's steps line with its filing step after its plan's merge (plan/RULES.md §3): inserted where a board written before it lacks it; an older line that has sub-issues (and boards) keeps them where they stand. */
function withUnitSteps(w, applied) {
  const st = Array.isArray(w.steps) ? w.steps.slice() : [];
  if (!st.length || st.includes("sub-issues")) return;
  const at = st.indexOf("merge"); if (at < 0) return;
  st.splice(at + 1, 0, "sub-issues"); w.steps = st; applied.push("wip.steps: sub-issues after the merge");
}
/* The step a tracking board stands at once its architecture is final (its run's plan-accepted and branch-cut; plan/RULES.md §3):
   the step it already stands at when that is past its architecture in its own line (the Document step, its land, the filing, its units' runs),
   else its plan's documents (document), as architecture-signed-off moves it; a stop is ended there, as any event ends it. */
function trackingPlanStep(w, plan) {
  const at = lib.shownStep(w), line = Array.isArray(w.steps) ? w.steps : [], arch = line.indexOf("architecture");
  if (at && at !== "landed" && line.includes(at) && arch >= 0 && line.indexOf(at) > arch) return at;
  /* on the route line its units are filed next, with nothing landing first (plan/RULES.md §3, "The units' own runs") */
  return plan && lib.oneBranch(plan) ? "sub-issues" : "document";
}
/* what follows a route-line board's architecture, in its detail (plan/RULES.md §4, the architecture-signed-off and plan-accepted rows) */
const lineNext = plan => { const b = lib.lineInto(plan); return `its units are filed as sub-issues next; each lands into ${b ? code(b) : "its branch"}, and the tracking issue's own landing, after the last of them, merges ${b ? "it" : "that branch"} into the default branch.`; };
/* The note, detail and trail entry of the plan's own documents on the route line, before the units' runs (plan/RULES.md §3, "The units' own
   runs"): documentWording()'s, said of the plan's documents on the branch, in the sub-issues step's column */
function lineDocWording(w, note, detail, said, into) {
  const D = documentWording(w, note, null, said), ts = ((w.document || {}).tasks || []), cur = ts.filter(x => x.state === "current"), dn = ts.filter(x => x.state === "done");
  const count = ts.length ? `${dn.length} of ${plural(ts.length, "stage")} done` : null, curWords = cur.length ? `${cur.map(x => x.name).join(", ")} ${cur.length > 1 ? "in parallel" : "current"}` : ts.length && dn.length === ts.length ? "every stage done" : null;
  return { note: D.note, detail: detail || `The plan's documents on ${into ? code(into) : "the branch"}: ${[count, curWords].filter(Boolean).join("; ") || "the stages begin"}.`,
    trail: { column: "considered", label: `The plan's documents: ${curWords || count || "the stages begin"}` } };
}
/* The branch a sub-issue's merge went into (plan/RULES.md §3, "The units' landings"; §4, the landed row): facts.into, else the branch its board
   records, else, under a tracking board on the route line, that line's branch (ROUTE), which every unit lands into, the last included: the
   tracking issue's own landing is the merge into the default branch. A facts.into that is no branch name is not read; one naming the default
   branch records none (the merge went into the default), with a warning under a tracking board on the route line; one that differs from the
   line's branch is written, with a warning: the facts win. Returns { into, dropped }. */
function landedInto(facts, A) {
  const given = facts.into != null, said = typeof facts.into === "string" ? facts.into.trim() : facts.into;
  if (given && !lib.isBranchName(said)) WARNINGS.push(`INTO NOT A BRANCH: facts.into ${JSON.stringify(facts.into)} is no branch name: not written`);
  else if (given) {
    const def = lib.defaultBranchOf(ROOT) || (MAIN && path.resolve(MAIN) !== path.resolve(ROOT) ? lib.defaultBranchOf(MAIN) : null);
    if (def && said === def) {
      if (ROUTE) WARNINGS.push(`INTO THE DEFAULT BRANCH: facts.into names ${def}, the default branch, while the tracking board #${ROUTE.parent}'s units land into ${ROUTE.into || "its branch"}, the last included, and its own landing merges that branch: no asBuilt.into written, as the facts give it`);
      return { into: null, dropped: true };
    }
    if (ROUTE && ROUTE.into && said !== ROUTE.into) WARNINGS.push(`INTO OFF THE LINE: facts.into ${said} is not ${ROUTE.into}, the branch the tracking board #${ROUTE.parent}'s units land into: written as the facts give it`);
    return { into: said };
  }
  if (lib.isBranchName(A && A.into)) return { into: A.into };
  return { into: ROUTE ? ROUTE.into : null };
}
/* The step a tracking board's "plan" names (TRACKING_PLAN_WORDS): its architecture, the step its run's plan is; once the board stands past
   its architecture in its own line (signed off: the Document step, its land, the filing, its units' runs), the step it stands at, so a
   "plan" sent then (a resumed after a halt in the run's plan step) never moves a signed-off board back (plan/RULES.md §4, "The fast path", the wip.step row). */
function trackingArchStep(w) {
  const at = lib.shownStep(w), line = Array.isArray(w.steps) ? w.steps : [], arch = line.indexOf("architecture");
  if (at && at !== "landed" && line.includes(at) && arch >= 0 && line.indexOf(at) > arch) return at;
  return "architecture";
}
/* A tracking plan's own merge, from the facts (facts.merge, else a sha in facts.sha; facts.pr; facts.version; facts.date): wip.landing (plan/RULES.md §4, the sub-issues-filed row). */
function recordPlanMerge(plan, w, facts, applied, txt) {
  const m = [facts.merge, facts.sha].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)) || null, pr = Number.isInteger(facts.pr) && facts.pr > 0 ? facts.pr : null;
  if (!m && !pr) return;
  const L = w.landing && typeof w.landing === "object" ? w.landing : {}, next = { ...L, ...(pr ? { pr } : {}), ...(m ? { merge: m } : {}), ...(txt(facts.version, "version") ? { version: txt(facts.version, "version") } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(String(facts.date || "")) ? { date: facts.date } : {}) };
  if (JSON.stringify(next) !== JSON.stringify(w.landing || null)) { w.landing = next; applied.push(`wip.landing ${m ? String(m).slice(0, 7) : "PR #" + pr}`); }
}
/* wip.stages from facts.stages (plan/RULES.md §4, "The fast path"). A stage's rows: facts.stages[i].rows when the event gives them (the
   board's row ids only; another is named in the summary and left out), else the rows the board records for it, else, for the one stage a
   remediation report adds (facts.remediation, or any report while the board stands at remediation), the rows the qa findings touch (facts.rows, the board's ids):
   the remediation's own stage then carries every finding, so its rows are exact. Two or more new stages in one report share facts.rows
   between them in a way only the documents tell, so they stay for a fill, as a plan stage's rows do (WebTools #65, R1 and R2). */
/* A stage's result (a stage of kind check): facts.stages[i].result, or facts.result when this event finishes that one stage: what its closing event reports, "passed" or "failed" (green or red, plan/RULES.md §3); nothing else is read. */
const RESULT_OF = v => { const t = String(v == null ? "" : v).trim().toLowerCase(); return /^(pass|passed|ok|green|good|success|succeeded)$/.test(t) ? "passed" : /^(fail|failed|red|bad|failure)$/.test(t) ? "failed" : null; };
/* Stage fields a merge keeps: copied at branch-cut from the plan's stage table (brief, kind, steps, ref), recorded from the events (started, finished, report, result). */
const STAGE_KEEP = ["brief", "kind", "steps", "ref", "started", "finished", "report", "result", "late"];
/* The brief goes on the board as the plan writes it, or not at all: a plan's text that names a sizing, an internal name or an older pass wording is the plan's to reword, never reworded here (GUIDANCE.md §4). */
const stageNope = s => levelRefs(s).length ? "a grade" : nameRefs(s).some(unambiguous) ? "an internal name" : lib.passRefs(s).length ? "an older wording of a review" : null;
const tableFields = (T, enrich) => lib.stageTableFields(T, stageNope, enrich);
/* a stage's fields from its table row, its steps keeping the records the board holds by their ids (lib.js carrySteps()), as refreshStageTable() keeps them */
const tableStage = (T, x, enrich) => { const f = tableFields(T, enrich); if (f.steps != null) f.steps = lib.carrySteps(f.steps, x.steps); return f; };
/* After branch-cut the plan's stage table may say something else than the stages hold: a plan revised during a Correction (KotlinBottools #24,
   its plan re-passed after Quality Review 1, "S2 — The six files" become "S2 — The seven files") kept the first plan's link, briefs and steps.
   So every later stage event brings each stage the table names to its row, where the table says something else: its steps and link, and its
   brief verbatim, or none where the plan has none to show (stageNope()). Its kind stays as branch-cut copied it: a check stage's recorded result
   rests on it, and a revision that turns a stage into another kind is a fill's to read. A stage the table does not name, or a plan with no table, takes the
   steps the event gives (facts.stages[i].steps: ids, or {id, name}), a step's name kept from the board where it has one. A finished visit's record
   (wip.history) is a copy of its own and keeps what it ran to. The same event twice changes nothing more. */
const STEP_ID = /^[A-Za-z0-9][\w.-]*$/;
function refreshStageTable(list, table, facts, enrich, applied) {
  const sig = x => JSON.stringify(["brief", "steps", "ref"].map(k => x[k] == null ? null : x[k]));
  let n = 0;
  list.forEach(x => {
    if (!x || typeof x !== "object") return;
    const was = sig(x), T = lib.stageRow(table, x.id), said = [];
    if (T) {
      const f = tableFields(T, said);
      /* the substages by the table, each keeping its record by its id at any depth (lib.js carrySteps(); plan/RULES.md §3, "The record of a substage") */
      if (f.steps != null) f.steps = lib.carrySteps(f.steps, x.steps);
      ["steps", "ref"].forEach(k => { if (f[k] != null) x[k] = f[k]; });
      /* the kind stays (above), but a revised table that gives another is never dropped silently: a fill reads it */
      if (f.kind && x.kind && f.kind !== x.kind) enrich.push(`the plan's stage table now makes ${x.id} a ${f.kind} stage; the board keeps it a ${x.kind} stage, as branch-cut copied it and its recorded result rests on it: read the revised plan and correct it on the board where the change is meant`);
      if (f.brief != null) x.brief = f.brief; else delete x.brief;
    } else {
      const s = (Array.isArray(facts.stages) ? facts.stages : []).find(y => y && lib.stageKey(y.id) === lib.stageKey(x.id));
      const old = Array.isArray(x.steps) ? x.steps : [];
      /* the event's steps, nested to any depth as the plan nests them ({id, name, steps?}, or an id), a name kept from the board where the event gives none */
      const read = L => (Array.isArray(L) ? L : []).map(y => typeof y === "string" ? { id: y.trim(), name: null, steps: [] } : y && typeof y === "object" && typeof y.id === "string" ? { id: y.id.trim(), name: typeof y.name === "string" && y.name.trim() ? y.name.trim() : null, steps: y.steps } : null)
        .filter(y => y && STEP_ID.test(y.id)).map(y => { const k = read(y.steps); return { id: y.id, name: y.name || lib.stepNameOf(old, y.id) || y.id, ...(k.length ? { steps: k } : {}) }; });
      const given = s && Array.isArray(s.steps) ? read(s.steps) : null;
      if (given && given.length) x.steps = lib.carrySteps(given, old);
    }
    if (sig(x) !== was) { n++; enrich.push(...said); }
  });
  if (n) applied.push(`wip.stages: ${plural(n, "stage")} brought to the plan's stage table as it stands now, or to the steps the event gives`);
}
function mergeStages(w, facts, applied, enrich, first, ids, remed = !!facts.remediation, how = {}) {
  const have = Array.isArray(w.stages) ? w.stages : [];
  /* the plan's stage table (plan/RULES.md §3), copied at branch-cut on the fast path; a plan without it gives no brief */
  /* read again at every later stage event too, so a plan revised during a Correction reaches the stages (refreshStageTable(), below) */
  const planTable = lib.planStageTable(DIR), table = planTable ? planTable.stages : [];
  /* a board from before the record: what its earlier events said, before this event's own stamps */
  const bf0 = first ? [] : lib.backfillStages(w); if (bf0.length) applied.push(`wip.stages from the earlier events: ${bf0.join(", ")}`);
  if (planTable && first) { planTable.problems.forEach(p => WARNINGS.push(`STAGE TABLE: ${p}`)); }
  /* a board whose branch-cut read no row of the table (the ids' case, before lib.js stageRow()) catches it up at its next event */
  if (!first) { const n = lib.catchUpStageTable(w, DIR, stageNope, enrich); if (n) applied.push(`wip.stages: ${plural(n, "stage")} from the plan's stage table, caught up`); }
  if (first && (!Array.isArray(facts.stages) || !facts.stages.length) && !have.length && table.length) facts = factsWith(facts, { stages: table.map(s => ({ id: s.id, name: s.name })) });
  if (!Array.isArray(facts.stages) || !facts.stages.length) {
    if (!have.length) enrich.push("the stages of plan.md, with the rows each touches, come from plan.md");
    else if (first && !have.some(x => x.state === "current")) { const t = have.find(x => x.state !== "done"); if (t) { t.state = "current"; lib.stampItem(t, { ...t, state: "todo" }, how.now, null); applied.push(`wip.stages ${t.id} current`); } }
    if (!first) refreshStageTable(have, table, facts, enrich, applied);
    if (first && table.length) { let n = 0; have.forEach(x => { const T = lib.stageRow(table, x.id); if (T) { Object.assign(x, tableStage(T, x, enrich)); n++; } }); if (n) applied.push(`wip.stages: ${plural(n, "stage")} from the plan's stage table`); }
    return;
  }
  const out = facts.stages.map((s, i) => {
    if (!s || typeof s.id !== "string" || !s.id.trim()) refuse(`facts.stages[${i}] has no id`);
    const old = have.find(x => x && x.id === s.id) || {};
    const state = SSTATES.includes(s.state) ? s.state : first ? (i === 0 ? "current" : "todo") : null;
    if (!state) refuse(`facts.stages[${i}].state ${JSON.stringify(s.state)} is not done, current or todo`);
    const name = typeof s.name === "string" && s.name.trim() ? s.name.replace(/\s+/g, " ").trim() : old.name;
    if (!name) refuse(`facts.stages[${i}] (${s.id}) has no name`);
    let rows = Array.isArray(old.rows) ? old.rows : [], given = false;
    if (Array.isArray(s.rows)) {
      const ok = s.rows.filter(x => typeof x === "string" && (!ids || ids.has(x))), off = s.rows.filter(x => !ok.includes(x));
      if (off.length) enrich.push(`facts.stages[${i}] (${s.id}) names rows not on the board (${off.map(x => JSON.stringify(x)).join(", ")}): not written`);
      rows = [...new Set(ok)]; given = true;
    }
    const keep = {}; STAGE_KEEP.forEach(k => { if (old[k] != null) keep[k] = old[k]; });
    return { id: s.id, name, state, rows, ...keep, given };
  });
  if (first && table.length) { let n = 0; out.forEach(x => { const T = lib.stageRow(table, x.id); if (T) { Object.assign(x, tableStage(T, x, enrich)); n++; } }); if (n) applied.push(`wip.stages: ${plural(n, "stage")} from the plan's stage table`); }
  if (!first) refreshStageTable(out, table, facts, enrich, applied);
  /* the record per stage, from this event (lib.js stampItem()); a stage a board already shows done at branch-cut keeps its end unknown */
  { const ofOld = id => have.find(x => x && x.id === id);
    out.forEach(x => lib.stampItem(x, ofOld(x.id) || (first ? { state: x.state } : undefined), how.now, how.report));
    const fresh0 = out.filter(x => x.state === "done" && !(ofOld(x.id) && ofOld(x.id).state === "done"));
    out.forEach(x => { if (x.state !== "done") return; const said = (facts.stages.find(s => s && s.id === x.id) || {}).result, given = RESULT_OF(said) || (fresh0.length === 1 && fresh0[0] === x ? RESULT_OF(facts.result) : null);
      if (x.kind === "check") { if (given) x.result = given; else if (fresh0.includes(x) && !x.result) WARNINGS.push(`STAGE RESULT: ${x.id} is a check stage and its closing event names no result (facts.stages[].result, passed or failed): it reads done, neutral`); }
      else if (RESULT_OF(said)) WARNINGS.push(`STAGE RESULT: ${x.id} is not a check stage: its result was left off`); }); }
  const fresh = out.filter(x => !x.given && !have.some(y => y && y.id === x.id));
  const fr = Array.isArray(facts.rows) ? [...new Set(facts.rows.filter(x => typeof x === "string" && (!ids || ids.has(x))))] : [];
  if (remed && fresh.length === 1 && fr.length) { fresh[0].rows = fr; fresh[0].given = true; applied.push(`wip.stages ${fresh[0].id} rows from facts.rows (${fr.join(", ")})`); }
  out.forEach(x => delete x.given);
  if (out.filter(x => x.state === "current").length > 1) refuse("facts.stages names more than one current stage");
  const norows = fresh.filter(x => !x.rows.length).map(x => x.id);
  if (norows.length) enrich.push(remed
    ? `the rows remediation stage${norows.length > 1 ? "s" : ""} ${norows.join(", ")} touch: facts.rows names the rows of every finding and facts.stages[].rows none per stage, so the presenter maps them from the findings and any plan amendment`
    : `the rows stage${norows.length > 1 ? "s" : ""} ${norows.join(", ")} touch come from plan.md`);
  if (JSON.stringify(out) !== JSON.stringify(have)) { w.stages = out; applied.push(`wip.stages ${out.map(x => x.id + " " + x.state).join(", ")}`); }
}
/* wip.document from the facts (plan/RULES.md §4, the document row): {tasks: [{id, name, state}]}, merged by id: a stage the event names takes
   its state (and its name, when given; else the name it has, else lib.js DOC_TASK_NAMES), a stage it leaves out keeps its own, a new one is
   added in the order lib.js DOC_TASKS gives (another id after them, as given, the document-landing stage last of all). Several may be current:
   the stages may run in parallel. A stage with no id, or whose state is not done, current or todo, is refused, as an implementation stage's is.
   The team's own stages (lib.js TEAM_TASKS): a list that has stages takes the document-landing stage where it has none, to come, or current once
   the state boards are done, so the list never reads "every stage done" before that commit; a board with no such stage and no new event keeps
   its list. how.forward (the document event): the event moves neither back, so a run's list, written from what it knows, undoes neither.
   how.boards (the team's state-boards event): the state boards done move the commit from to come to current; the state boards raised again
   (a land that asks for them anew, the base having moved) put it back to come, since another commit follows them.
   The document event naming the document-landing stage done is refused while another stage on the list, as this event leaves it, is not done (plan/RULES.md §4,
   "document"): nothing is written, and the summary's unfinished line names those ids. A stage absent from the list does not count. closeLandingCommit() is outside this
   check: by the land the commit is made. */
const TASK_ORDER = ["todo", "current", "done"];
function mergeTasks(w, list, applied, enrich, txt, how = {}) {
  const have = w.document && typeof w.document === "object" && Array.isArray(w.document.tasks) ? w.document.tasks.filter(x => x && typeof x === "object") : [];
  const out = have.map(x => ({ ...x }));
  (Array.isArray(list) ? list : []).forEach((t, i) => {
    const id = t && typeof t.id === "string" ? t.id.trim() : "";
    if (!ID.test(id)) refuse(`facts.tasks[${i}] has no id (a kebab-case stage id, such as documentation-review)`);
    if (!SSTATES.includes(t.state)) refuse(`facts.tasks[${i}].state ${JSON.stringify(t.state)} is not done, current or todo`);
    const name = txt(t.name, `tasks[${i}].name`), x = out.find(y => y.id === id);
    if (x) { if (!(how.forward && lib.TEAM_TASKS.includes(id) && TASK_ORDER.indexOf(t.state) < TASK_ORDER.indexOf(x.state))) x.state = t.state; if (name) x.name = name; }
    else { const nm = name || lib.DOC_TASK_NAMES[id]; if (!nm) { enrich.push(`facts.tasks[${i}] (${id}) is no stage of the Document step the board knows and carries no name: written with its id as its name`); }
      out.push({ id, name: nm || id, state: t.state }); }
  });
  if (out.length) {
    const named = (Array.isArray(list) ? list : []).some(t => t && t.id === lib.DOC_LANDING_TASK), sb = out.find(x => x.id === "state-boards");
    let dl = out.find(x => x.id === lib.DOC_LANDING_TASK);
    if (!dl) { dl = { id: lib.DOC_LANDING_TASK, name: lib.DOC_TASK_NAMES[lib.DOC_LANDING_TASK], state: "todo" }; out.push(dl); }
    if (!named && sb && sb.state === "done" && dl.state === "todo") dl.state = "current";
    else if (!named && how.boards && sb && sb.state !== "done") dl.state = "todo";
  }
  const rank = id => { if (id === lib.DOC_LANDING_TASK) return Infinity; const k = lib.DOC_TASKS.findIndex(([d]) => d === id); return k < 0 ? lib.DOC_TASKS.length : k; };
  out.sort((a, b) => (rank(a.id) === rank(b.id) ? 0 : rank(a.id) - rank(b.id)));
  if (how.forward && (Array.isArray(list) ? list : []).some(t => t && t.id === lib.DOC_LANDING_TASK && t.state === "done")) {
    const open = out.filter(x => x.id !== lib.DOC_LANDING_TASK && x.state !== "done").map(x => x.id);
    if (open.length) { S.unfinished = open; refuse(`document: ${lib.DOC_LANDING_TASK} cannot be named done while another stage on the board's list is not done`); }
  }
  if (!out.length) enrich.push("document carries no facts.tasks: the step panel lists none until the stages are reported");
  /* the record per stage, from the events (lib.js stampItem()) */
  out.forEach(x => lib.stampItem(x, have.find(y => y.id === x.id), how.now, how.report));
  const next = { tasks: out };
  if (JSON.stringify(next) !== JSON.stringify(w.document || null)) { w.document = next; applied.push(`wip.document ${out.map(x => x.id + " " + x.state).join(", ") || "(no stages)"}`); }
}
/* The built milestone (plan/RULES.md §4, the landed row): the merge, from the landing's record
   alone, on the fast path: "Merged", its pull request as the ref and "merged as <sha>" as the note, dated by the merge's time (UTC) where it is
   recorded, else by asBuilt.date. Written once: a built milestone already on the board (a release's, one written before) is left as it is, so the
   same event twice changes nothing. No merge sha or no date, nothing written: the merge is the landing's (its facts, or the merge already
   recorded), never asBuilt.sha alone, which on a board in flight is its baseline. */
function builtMilestone(plan, A, merge, push) {
  const m = String(merge || "");
  if (!/^[0-9a-f]{7,40}$/.test(m)) return;
  const ms = Array.isArray(plan.milestones) ? plan.milestones : [];
  if (ms.some(x => x && x.column === "built")) return;
  const date = /^\d{4}-\d{2}-\d{2}T/.test(String(A.at || "")) ? String(A.at).slice(0, 10) : String(A.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const pr = Number.isInteger(A.pr) && A.pr > 0 ? A.pr : null;
  /* a merge into a branch other than the default names it (the route line; plan/RULES.md §3, "The units' landings") */
  const into = lib.isBranchName(A.into) ? ` into ${code(A.into)}` : "";
  plan.milestones = [...ms, { column: "built", label: "Merged", date, ...(pr ? { ref: `PR #${pr}` } : {}), note: `merged${into} as ${m.slice(0, 7)}` }];
  push(`the built milestone: merged as ${m.slice(0, 7)}`);
}
/* The land has begun, so the document-landing commit is made: a stage still open (its raise missed) closes with the land's event, in the
   view copies and the frozen Document step alike. A board with no such stage keeps its list. */
function closeLandingCommit(w, applied, now) {
  const t = ((w.document && Array.isArray(w.document.tasks)) ? w.document.tasks : []).find(x => x && x.id === lib.DOC_LANDING_TASK);
  if (t && t.state !== "done") { lib.stampItem(Object.assign(t, { state: "done" }), { ...t, state: "current" }, now, null); applied.push(`wip.document ${lib.DOC_LANDING_TASK} done (the land has begun)`); }
}
/* the note, the detail and the trail entry of a Document step event, from its stages alone (the same event twice writes the same board) */
function documentWording(w, note, detail, said) {
  const ts = ((w.document || {}).tasks || []), cur = ts.filter(x => x.state === "current"), dn = ts.filter(x => x.state === "done");
  const curWords = cur.length ? `${cur.map(x => x.name).join(", ")} ${cur.length > 1 ? "in parallel" : "current"}` : ts.length && dn.length === ts.length ? "every stage done" : null;
  const count = ts.length ? `${dn.length} of ${ts.length} stage${ts.length === 1 ? "" : "s"} done` : null;
  return { note: note || [said, count].filter(Boolean).join("; ") || "the Document step",
    detail: detail || `Document: ${[count, curWords].filter(Boolean).join("; ") || "the documents and the state boards on the branch"}.`,
    trail: { column: "built", label: `Document: ${curWords || count || "the step begins"}` } };
}
/* wip.remediation from the facts: {pass, route, steps: [{name, state}]}. */
function setRemediation(w, R, applied, enrich, txt, how = {}) {
  if (!R || !Number.isInteger(R.pass)) refuse("the remediation names no qa pass (facts.remediation.pass)");
  /* the route's neutral id, whatever the request or the board carried (routeId()) */
  R = { ...R, ...(R.route != null ? { route: routeId(R.route) } : {}) };
  if (R.route != null && !ROUTES.includes(R.route)) refuse(`facts.remediation.route ${JSON.stringify(R.route)} is not one of ${ROUTES.join(", ")}`);
  const old0 = w.remediation && w.remediation.pass === R.pass ? w.remediation : {}, old = old0.route ? { ...old0, route: routeId(old0.route) } : old0;
  /* a stage's name: a sizing in it (GUIDANCE.md §4) is elided ("…") rather than the stage dropped, and a fill is asked for */
  const stepName = (raw, i) => { const t = txt(raw, `remediation.steps[${i}].name`); if (t || typeof raw !== "string" || !raw.trim()) return t;
    let s = lib.renamePassText(raw.replace(/\s+/g, " ").trim()); s = elideSpans(s, levelSpans(s)); s = scrubNames(s).text; return elideSpans(s, nameSpans(s)); };
  const steps = Array.isArray(R.steps) ? R.steps.map((s, i) => { const raw = s && (s.name || s.what), name = stepName(raw, i);
    if (!name) refuse(`facts.remediation.steps[${i}] has no name (got ${JSON.stringify(raw === undefined ? null : raw)})`);
    if (!SSTATES.includes(s.state)) refuse(`facts.remediation.steps[${i}].state ${JSON.stringify(s.state)} is not done, current or todo`);
    return lib.stampItem({ name, state: s.state }, (Array.isArray(old.steps) ? old.steps : []).find(y => y && (y.name || y.what) === name), how.now, how.report); }) : old.steps;
  /* several stages may be current at once: a remediation's legs can run in parallel (the minor fixes beside the plan's
     ruling, WebTools #63 qa pass 1); each glows in the step panel. A stage has one state, so one done or to do is never current.
     The implementation stages keep at most one current (mergeStages). */
  const next = { pass: R.pass, ...(R.route || old.route ? { route: R.route || old.route } : {}), ...(steps ? { steps } : {}) };
  if (JSON.stringify(next) !== JSON.stringify(w.remediation || null)) { w.remediation = next; applied.push(`wip.remediation pass ${R.pass}${next.route ? " " + next.route : ""}`); }
  /* the route is recorded on the pass it answers too, so the decision outlives the loop (wip.remediation is cleared once it ends): every
     board reads the in-place mark from it (lib.js qaInPlace()). Only a pass that requested changes and records no route. */
  const qp = next.route && Array.isArray(w.qa) ? w.qa.find(p => p && p.pass === R.pass) : null;
  if (qp && qp.verdict === "changes-requested" && qp.route == null) { qp.route = next.route; applied.push(`wip.qa pass ${R.pass} route ${next.route}`); }
}
/* wip.open from facts.open ([{text, raised?, ref?, resolved?}]): a new point appended, a known one (by its text) marked resolved. `raised`
   names the event or stage that raised it (plan/RULES.md §3): a time given there is not one, and the event's own label is used; `ref` is a
   link from the board's folder, so a path from the repository root ("docs/plans/<folder>/plan.md") is made relative to the folder. */
const OPEN_TIME = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
function openRef(ref, folder) {
  let r = String(ref).trim().replace(/\\/g, "/").replace(/^\.\//, "");
  const fo = String(folder || "").replace(/\\/g, "/").replace(/\/+$/, "");
  if (fo && /^docs\//.test(r) && !/^[a-z][a-z0-9+.-]*:/i.test(r)) { const [p, h] = r.split("#"); const rel = path.posix.relative(fo, p) || path.posix.basename(p); r = rel + (h != null ? "#" + h : ""); }
  return r;
}
/* A link never points at a file that is not there (plan/RULES.md §1): a ref naming a file (or folder) that is not in the tree from the
   board's folder — a build output such as a qa report under build/, which is never committed — is kept as text naming it, not as a
   link, and a fill is asked for. Anything else (a URL, a sha, PR #n, #n, a sentence) is kept as it is. */
const FILE_REF = /^([\w./-]+\.(?:md|html|json|kt|kts|dsl|txt|xml|log)|[\w./-]+\/)(#[\w-]+)?$/;
function openRefText(ref, dir, enrich) {
  const m = FILE_REF.exec(ref); if (!m || !dir || fs.existsSync(path.resolve(dir, m[1]))) return ref;
  if (enrich) enrich.push(`an open point's ref ${ref} is not in the tree from the board's folder (a build output is never committed): written as text, not a link`);
  return "`" + m[1] + "` (not in the tree, so not linked)";
}
/* An open point's ref given as an absolute path (GUIDANCE.md §10: no machine-local path on a board): inside the worktree, made relative to
   its root (a build output, "build/reports/…"); outside it, its file name alone, as text. */
function openRefLocal(ref) {
  const r = String(ref).trim(); if (!/^(?:[a-z]:[\\/]|[\\/])/i.test(r) || !ROOT) return r;
  const rel = path.relative(ROOT, path.resolve(r)); return !rel.startsWith("..") && !path.isAbsolute(rel) ? rel.split(path.sep).join("/") : "`" + path.basename(r) + "` (outside the repository, not linked)";
}
/* The copy of an open point's report, taken when the point is raised (plan/RULES.md §3, wip.open): a ref that
   names a file outside the tree (a build output such as a test report, never committed) stays plain text on the committed board, and the
   file as it stood is copied under the git-ignored docs/plans/.live/open/<the board's folder under docs/plans>/<key>/ of the worktree and of
   the main checkout (an HTML report's index.html with its folder, a small one), so the live view links each point to the report it was
   raised against. The point records the copy's path under .live/open/ (copy); the copies are made once the event is written (OPEN_JOBS),
   a cache of this machine outside the atomic set, never committed; a later event never takes the copy again. */
const OPEN_JOBS = [];
function openCopyFor(raw, text, folder) {
  const m = FILE_REF.exec(String(raw || "").trim().replace(/\\/g, "/").replace(/^\.\//, "")); if (!m || !ROOT) return null;
  const src = [path.resolve(DIR || ROOT, m[1]), path.resolve(ROOT, m[1])].find(f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } });
  if (!src || !path.relative(path.join(ROOT, "docs", "plans"), src).startsWith("..")) return null;
  const under = String(folder || "").replace(/\\/g, "/").replace(/^docs\/plans\/?/, "").replace(/\/+$/, "");
  const key = require("crypto").createHash("sha1").update(text).digest("hex").slice(0, 8);
  const whole = /^index\.html?$/i.test(path.basename(src)), name = whole ? `${path.basename(path.dirname(src))}/${path.basename(src)}` : path.basename(src);
  const rel = [under, key, name].filter(Boolean).join("/");
  OPEN_JOBS.push({ src, whole, rel });
  return rel;
}
/* An open point's times held to bounds (plan/RULES.md §4, "The event's time", not to the 2-minute closeness, since a run reads such a time
   at the moment and reports it in a later event: KotlinBottools #23). With --arrived and no
   --at, the `raised` time of a point this event newly raises (one not on wip.open) and the `resolved` time of one it newly resolves (on the
   board unresolved, or resolved with another value, so the same event raised again finds the time it left) is: stamped at the arrival time
   when missing (`true`, for resolved); kept when it is not after the arrival plus ARRIVAL_TOLERANCE_S and not before `lower`, the last event
   that still showed the point open (lastShown()); replaced by the arrival time only outside those bounds. The summary's arrival line names
   each stamp and replacement (the point, the field, the time sent, the time used, the bound it crossed); a kept time adds nothing. A newly
   raised point has no earlier event showing it open, so only the upper bound binds it: its raised time, and its resolved time when the same
   event resolves it. `own` is the time the board holds the point resolved at: where it is this very arrival, the event's first application
   stamped it, and it stays whatever the bounds say now (the event's own record is by then the board's last event), so the same event raised
   again changes nothing. A point carried forward with what the board holds is not read; a value that is no time (a stage's label for
   raised, a sentence for resolved) is kept. A raised time is never stored (wip.open.raised names the event or stage that raised it), so
   holding it only tells the run its clock reading was off. The lines are kept once, however often the event is applied (the duplicate
   check applies it twice). */
const OPEN_HELD = new Set();
function holdOpenTime(v, field, text, lower, own) {
  if (ARRIVED == null || opt("at")) return v;
  const arrived = new Date(ARRIVED).toISOString().replace(/\.\d+Z$/, "Z"), who = `open point "${text.slice(0, 40)}"`;
  if (v == null || v === true || (typeof v === "string" && !v.trim())) { OPEN_HELD.add(`${who} ${field} missing: stamped at arrival ${arrived}`); return arrived; }
  if (typeof v !== "string" || !OPEN_TIME.test(v.trim()) || isNaN(Date.parse(v))) return v;
  const t = Date.parse(v), latest = Date.parse(arrived) + ARRIVAL_TOLERANCE_S * 1000;
  /* a last event stamped after the latest time this check keeps is no bound: no time could meet both */
  const why = t > latest ? "after the arrival" : lower && Date.parse(lower.at) <= latest && t < Date.parse(lower.at) ? `before ${lower.what}, ${lower.at}` : null;
  if (!why) return own === arrived ? arrived : v;
  OPEN_HELD.add(`${who} ${field} ${v} replaced by arrival ${arrived} (${why})`);
  return arrived;
}
/* The last event that still showed an open point open (plan/RULES.md §4, "The event's time"), the lower bound of the time it is resolved
   at: the point's own shownOpen (mergeOpen(), below), the time of the last event of the run's that raised it or listed it again
   unresolved. A point raised before the field existed stores none: its bound is the board's last event, wip.event,
   read before this event writes its own, the bound before the field (stricter: an event of the run's that did not list the point still
   bounds it). A point the board holds resolved with another value is bounded by the same time, named for what it is. No bound (null) where
   the board holds no such time: no last event, one with no time, or one the team raised (TEAM_RAISED), which is no report of the run's, so the
   run may have resolved the point before it and say so only in its next event; holdOpenTime() drops one stamped after the latest time it
   keeps as well. */
const TEAM_RAISED = ["run-restarted", "retime", "reword", "state-boards", "landing", "merge", "landed", "sub-issues-filed", "reseed", "seed", "unit-landed", "backfill-start", "steps-line"];
function lastShown(w, have) {
  /* the time the point stores (shownOpen, below): the last event of the run's that showed it open, the bound above */
  if (have && lib.isTime(have.shownOpen)) return { at: have.shownOpen, what: "the point was last shown open" };
  const e = w && w.event;
  if (!e || !lib.isTime(e.at) || TEAM_RAISED.includes(e.name)) return null;
  return { at: e.at, what: have.resolved ? "the board's last event" : "the point was last shown open" };
}
/* An open point's shownOpen (plan/RULES.md §4, "The event's time"): the
   time of the last event of the run's that showed the point open, the lower bound of the time it is resolved at. The event that raises it
   writes it (the event's own time, after its arrival is held), and every later event of the run's whose facts.open lists the point again
   unresolved moves it to that event's time, never back. A team-raised event (TEAM_RAISED) is no report of the run's and moves nothing. A
   point raised before the field existed has none until an event lists it again: its bound is then the board's last event, as before
   (lastShown()). */
const shownAt = (now, ev) => lib.isTime(now) && !TEAM_RAISED.includes(ev) ? now : null;
function mergeOpen(w, facts, applied, txt, raised, resolved, folder, dir, enrich, now, ev) {
  w.open = Array.isArray(w.open) ? w.open : [];
  const shown = shownAt(now, ev);
  facts.open.forEach((o, i) => {
    const text = txt(o && typeof o === "object" ? o.text : o, `open[${i}].text`); if (!text) return;
    let res = o && (o.resolved === true ? true : txt(o.resolved, `open[${i}].resolved`));
    let have = w.open.find(x => x && x.text === text);
    if (res && (!have || have.resolved !== res)) res = holdOpenTime(res, "resolved", text, have ? lastShown(w, have) : null, have ? have.resolved : null);
    const sent = o && typeof o === "object" ? o.raised : null;
    const said = txt(have ? sent : holdOpenTime(sent, "raised", text), `open[${i}].raised`), by = said && !OPEN_TIME.test(said) ? said : raised;
    if (!have) { const raw = o && typeof o.ref === "string" && o.ref.trim() ? openRefLocal(o.ref) : null, ref = raw ? openRefText(openRef(raw, folder), dir, enrich) : null;
      const copy = raw && ref !== openRef(raw, folder) ? openCopyFor(raw, text, folder) : null;
      have = { text, raised: by, ...(ref ? { ref } : {}), ...(copy ? { copy } : {}), ...(shown ? { shownOpen: shown } : {}) }; w.open.push(have); applied.push(`wip.open + "${text.slice(0, 40)}"${copy ? " (its report copied for the live view)" : ""}`); }
    else if (shown && !res && !have.resolved && (!lib.isTime(have.shownOpen) || Date.parse(shown) > Date.parse(have.shownOpen))) { have.shownOpen = shown; applied.push(`wip.open "${text.slice(0, 40)}" shown open at ${shown}`); }
    if (res && have.resolved !== res) { have.resolved = res; applied.push(`wip.open resolved "${text.slice(0, 40)}"`); resolved.push(have); }
  });
}

/* Take the open points' report copies (OPEN_JOBS) into each checkout's git-ignored docs/plans/.live/open/ (the worktree's, and the main
   checkout's, where the view copies of a landing resolve), each once: a copy already there is the report the point was raised against and
   is kept. An HTML report's index.html is copied with its folder when the folder is small (at most 2000 files, 50 MB), else alone. Then
   docs/plans/.live/open/index.js lists the copies on disk ((window.DASHBOARDS_LIVE||{}).open), which a board loads to link them. Returns
   one line per copy taken. */
function runOpenJobs() {
  const md = require("./mdcopy.js"), out = [], roots = [...new Set([ROOT, MAIN].filter(Boolean).map(r => path.resolve(r)))];
  const jobs = OPEN_JOBS.filter((j, i) => OPEN_JOBS.findIndex(k => k.rel === j.rel) === i);
  roots.forEach(root => {
    if (!fs.existsSync(path.join(root, "docs", "plans")) || !md.liveWritable(root)) return;
    const base = path.join(root, "docs", "plans", ".live", "open");
    jobs.forEach(j => {
      const dest = path.join(base, ...j.rel.split("/")); if (fs.existsSync(dest)) return;
      try {
        let whole = j.whole;
        if (whole) { let n = 0, size = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; size += fs.statSync(p).size; } if (n > 2000 || size > 50e6) return; } };
          walk(path.dirname(j.src)); if (n > 2000 || size > 50e6) whole = false; }
        if (whole) fs.cpSync(path.dirname(j.src), path.dirname(dest), { recursive: true });
        else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(j.src, dest); }
        out.push(path.relative(root, dest).split(path.sep).join("/"));
      } catch (e) { S.enrich.push(`an open point's report could not be copied (${j.rel}): ${e.message}`); }
    });
    const idx = path.join(base, "index.js"); let list = [];
    try { const m = /\.open=(\[[\s\S]*?\]);/.exec(fs.readFileSync(idx, "utf8")); if (m) list = JSON.parse(m[1]); } catch (e) { /* none yet */ }
    list = [...new Set([...list, ...jobs.map(j => j.rel)])].filter(r => typeof r === "string" && fs.existsSync(path.join(base, ...r.split("/")))).sort();
    if (list.length) { fs.mkdirSync(base, { recursive: true });
      const text = `/* docs/plans/.live/open/index.js: the open points' reports, copied when each point was raised (plan/scripts/apply-event.js). Never committed. */\n(window.DASHBOARDS_LIVE=window.DASHBOARDS_LIVE||{}).open=${JSON.stringify(list)};\n`;
      let old = null; try { old = fs.readFileSync(idx, "utf8"); } catch (e) { /* new */ } if (old !== text) fs.writeFileSync(idx, text); }
  });
  return out;
}

/* The merge's time (asBuilt.at) and the branch's step commits (asBuilt.commits) at landed, for the Timeline tile (plan/RULES.md §2, "The
   Timeline tile's legend"; §4, "The fast path owns the Timeline"), each from the first source that tells it: facts.mergedAt; git in the
   worktree, then in the main checkout (lib.js gitTimes(): the merge commit's time, and the step commits of a two-parent merge); the pull
   request's merge time from the tracker (lib.js ghMergeTime(); not with --no-gh), held to the board's merge commit. The step commits come
   from git alone. Where none tells the time, nothing is recorded and the summary warns: the next run's sized records it from git when it
   seeds the board (the merge is then in its branch). The tracker is asked once per run (the duplicate check applies the event twice). */
const GH_MEMO = new Map();
function mergeTimes(plan, facts, req, merge, pr) {
  const folder = typeof plan.folder === "string" ? plan.folder : null, out = {};
  let g = lib.gitTimes(ROOT, folder, merge);
  if (!g.at && MAIN && path.resolve(MAIN) !== path.resolve(ROOT)) g = lib.gitTimes(MAIN, folder, merge);
  if (Array.isArray(g.commits) && g.commits.length) out.commits = g.commits;
  if (lib.isTime(facts.mergedAt)) { out.at = facts.mergedAt; return out; }
  if (g.at) { out.at = g.at; return out; }
  const repo = REPO_SLUG || req.github || plan.repo || null, n = Number.isInteger(facts.pr) && facts.pr > 0 ? facts.pr : Number.isInteger(pr) && pr > 0 ? pr : null;
  if (!flag("no-gh") && repo && n) {
    const key = `${repo}#${n}@${merge || ""}`; if (!GH_MEMO.has(key)) GH_MEMO.set(key, lib.ghMergeTime(repo, n, merge));
    const t = GH_MEMO.get(key);
    if (t.at) { out.at = t.at; out.applied = `asBuilt.at from PR #${n}'s merge time (git here does not hold the merge yet)`; return out; }
    if (t.mismatch) { out.warn = `landed: PR #${n}'s merge commit ${String(t.mismatch).slice(0, 7)} is not the board's merge ${String(merge).slice(0, 7)}: its merge time is not taken; the next run's sized records the merge's time from git when it seeds this board`; return out; }
  }
  out.warn = `landed: the merge's time (asBuilt.at) is not recorded yet: ${merge ? "git here does not hold the merge" : "the board records no merge commit"}${flag("no-gh") ? "" : n ? " and the tracker cannot tell it" : " and the event names no pull request"}; the next run's sized records it from git when it seeds this board (or timeline.js <folder> --from-git, or facts.mergedAt)`;
  return out;
}

/* The standing rule on the parent tracking board (plan/RULES.md §3, "Next is the next one up"): a unit's start (sized), its approving
   qa pass (complete) and its landing (landed). Returns { plan, applied, enrich }. */
function applyParent(orig, sub, op, now) {
  const plan = JSON.parse(JSON.stringify(orig)), w = plan.wip = plan.wip || {}, applied = [], enrich = [];
  const row = (plan.rows || []).find(r => r && r.unit && r.unit.issue === sub.issue);
  if (!row) { enrich.push(`the tracking board #${plan.issue} has no unit row for #${sub.issue}`); return { plan, applied, enrich }; }
  const cur = Array.isArray(w.current) ? w.current.map(String) : [], cell = row.id + ".built", state = ((row.asBuilt || {}).state) || "pending";
  const live = !["built", "abandoned"].includes(plan.status) && !["landed", "cancelled"].includes(w.step);
  if (!live) { enrich.push(`the tracking board #${plan.issue} has landed or was cancelled: left alone`); return { plan, applied, enrich }; }
  if (op.kind === "start") {
    if (state === "pending" && !cur.includes(cell)) { w.current = [...cur.filter(a => /\.built$/.test(a) && (plan.rows || []).some(r => r.unit && r.id === a.split(".")[0])), cell]; applied.push(`#${plan.issue}: ${row.id} in progress`); }
    /* a summary that still reads as at the unit's filing (lib.js FILING_TIME) says the run has not started: the start's plain fact replaces it
       (plan/RULES.md §4, the sized row, "Also on the tracking board"), a unit that is itself a tracking issue at its planning run's start alike
       (§3, "A unit that is itself a tracking issue") */
    const s0 = row.asBuilt && typeof row.asBuilt.summary === "string" ? row.asBuilt.summary.trim() : "";
    if (["pending", "in-progress"].includes(state) && lib.FILING_TIME.test(s0)) {
      row.asBuilt = { ...(row.asBuilt || {}), summary: lib.startedSummary(sub.issue) }; applied.push(`#${plan.issue}: ${row.id}'s summary "${lib.startedSummary(sub.issue)}"`); }
    if (!["halted", "escalated"].includes(w.step) && w.step !== "implementation") {
      /* on the route line the first unit's start ends the sub-issues step, whose visit takes the plan's own Document stages (lib.js freezeVisit()); the
         list is cleared, so the branch's Document step after the units starts a list of its own (plan/RULES.md §3, "The units' own runs") */
      if (lib.oneBranch(plan) && lib.lineBeforeUnits(plan) && w.document != null) { w.document = null; applied.push(`#${plan.issue}: wip.document cleared (the plan's stages kept on the sub-issues visit)`); }
      w.step = "implementation"; w.since = now; applied.push(`#${plan.issue}: wip.step implementation`);
    }
    if (["planned"].includes(plan.status)) { plan.status = "building"; applied.push(`#${plan.issue}: status building`); }
  } else if (["plan-landed", "units-filed", "units-start"].includes(op.kind)) {
    /* a unit that is itself a tracking issue (plan/RULES.md §3, "A unit that is itself a tracking issue"): its plan's merge, its own units' filing
       and its first own unit's start move its Row as its own board now stands (lib.js trackingUnitMove()); its plan's merge never lands it */
    const moved = lib.trackingUnitMove(plan, row, sub);
    if (!moved.length) return { plan, applied, enrich };
    applied.push(...moved.map(x => `#${plan.issue}: ${x}`));
  } else if (op.kind === "complete") {
    if (!["complete", ...lib.UNIT_LANDED].includes(state)) {
      /* a summary that still reads as at the unit's filing (lib.js FILING_TIME) says nothing of the run, and the start's plain fact (lib.js
         startedSummary()) no more than that it began: the plain fact replaces either */
      const had = row.asBuilt && typeof row.asBuilt.summary === "string" && row.asBuilt.summary.trim() && !lib.FILING_TIME.test(row.asBuilt.summary.trim()) && !lib.STARTED_SUMMARY.test(row.asBuilt.summary.trim());
      /* a complete unit says what exists (check.js): with no summary yet, the plain fact; one written before is a fill's to update */
      row.asBuilt = { ...(row.asBuilt || {}), state: "complete", ...(had ? {} : { summary: `#${sub.issue}'s run: the ${lib.REVIEW} approved; it is not merged yet.` }) };
      applied.push(`#${plan.issue}: ${row.id} complete`);
      if (had) enrich.push(`#${plan.issue}: ${row.id}'s summary, now complete, comes from #${sub.issue}'s board`);
    }
  } else if (op.kind === "landed") {
    /* a landed unit says what exists (check.js): with no summary yet, or only the plain fact its start or its qa pass wrote, the plain fact
       of its landing from the sub-issue's asBuilt; a summary written from the documents is a fill's to update */
    const A = (sub && sub.asBuilt) || {}, m = A.merge || A.sha, s0 = row.asBuilt && typeof row.asBuilt.summary === "string" ? row.asBuilt.summary.trim() : "";
    const had = s0 && ![`#${sub.issue}'s run passed qa; it is not merged yet.`, `#${sub.issue}'s run: the ${lib.REVIEW} approved; it is not merged yet.`, lib.startedSummary(sub.issue)].includes(s0) && !lib.FILING_TIME.test(s0) && !lib.FIRST_UNIT_SUMMARY.test(s0);
    /* a unit that landed into a branch other than the default says so, and its Row keeps the branch (plan/RULES.md §3, "The units' landings"; the route line) */
    const into = lib.isBranchName(A.into) ? A.into : null;
    if (state !== "landed" || !had) { row.asBuilt = { ...(row.asBuilt || {}), state: "landed", ...(had ? {} : { summary: `#${sub.issue} landed${into ? ` into ${code(into)}` : ""}${A.pr ? ` through PR #${A.pr}` : ""}${m ? ` as ${String(m).slice(0, 7)}` : ""}.` }) }; applied.push(`#${plan.issue}: ${row.id} landed${had ? "" : ", with the plain fact of its landing as its summary"}`); }
    if (into && row.asBuilt.into !== into) { row.asBuilt = { ...row.asBuilt, into }; applied.push(`#${plan.issue}: ${row.id}'s asBuilt.into ${into}`); }
    /* a unit with no board of its own records its landing on its row (merge, pr): no board of its holds it, and the next sized seeds the tracking board's copy only into a branch that holds that merge (seedFromView()) */
    if (op.boardless && m && (row.asBuilt.merge !== m || (A.pr && row.asBuilt.pr !== A.pr))) { row.asBuilt = { ...row.asBuilt, merge: m, ...(A.pr ? { pr: A.pr } : {}) }; applied.push(`#${plan.issue}: ${row.id}'s merge ${String(m).slice(0, 7)} on its row`); }
    if (cur.includes(cell)) { w.current = cur.filter(a => a !== cell); applied.push(`#${plan.issue}: ${row.id} out of wip.current`); }
    const left = lib.unitLeft(plan, row);
    if (left.length) enrich.push(`#${plan.issue}: the landed unit's ${left.join(", ")} ${left.length === 1 ? "comes" : "come"} from ${op.boardless ? `its merge${A.pr ? ` (PR #${A.pr})` : ""}: the unit has no board or documents of its own` : "the sub-issue's board and documents"}`);
  }
  const nx = lib.nextUnit(plan), id = nx ? nx.id : null;
  if (w.next !== id) { w.next = id; applied.push(`#${plan.issue}: wip.next ${id}`); }
  /* the tracking issue's last unit (plan/RULES.md §3, "The units' own runs"; §2, Consequences): implementation spans its units' runs until the last
     unit lands, then landed. The board lands at that unit's merge, as an issue board lands at its own (the landed event): status built, asBuilt the
     last unit's merge (sha, merge, PR, date, the merge's time at), wip.step landed, nothing glowing; only once every part is resolved and the
     initiative's impact is reconciled whole (basis as-built), which is a fill's from the tracking folder's documents. Until then it stays at
     implementation, every unit landed, and the summary names what is left; unit-landed raised again for that unit lands it then. On the route line
     no unit's landing lands it: the tracking issue's own landed does (lastUnitLanding()). */
  const landing = op.kind === "landed" ? lastUnitLanding(plan, sub, now) : null;
  if (landing && landing.enrich) enrich.push(landing.enrich);
  const freezeAt = landing && landing.at ? landing.at : now;
  if (landing && landing.land) {
    const A = (sub && sub.asBuilt) || {}, m = A.merge || A.sha, pr = Number.isInteger(A.pr) ? A.pr : null;
    plan.asBuilt = { ...(plan.asBuilt && typeof plan.asBuilt === "object" ? plan.asBuilt : {}), sha: m, merge: m, ...(pr ? { pr } : {}), date: (landing.mergedAt || now).slice(0, 10), ...(landing.mergedAt ? { at: landing.mergedAt } : {}) };
    plan.status = "built"; w.step = "landed"; w.since = freezeAt; w.current = []; w.resume = null; w.waitingOn = null;
    builtMilestone(plan, plan.asBuilt, m, x => applied.push(`#${plan.issue}: ${x}`));
    w.event = { name: "landed", at: now, note: `#${sub.issue}, its last unit, landed${pr ? " in PR #" + pr : ""}` };
    applied.push(`#${plan.issue}: every unit landed: status built, asBuilt at #${sub.issue}'s merge ${String(m).slice(0, 7)}${landing.mergedAt ? "" : " (its time not recorded)"}, wip.step landed`);
    if (!landing.mergedAt) WARNINGS.push(`landed: #${plan.issue}'s merge time (asBuilt.at) is not recorded: neither the facts (mergedAt) nor git here tell #${sub.issue}'s merge ${String(m).slice(0, 7)}; the next run's sized records it from git when it seeds this board`);
  }
  /* on the route line (plan/RULES.md §3, "The units' own runs") no unit's landing lands the board: every unit landed, the tracking issue's own
     Document step, landing and merge follow */
  const into = lib.lineInto(plan), br = into ? code(into) : "the branch", prOf = Number.isInteger(((sub || {}).asBuilt || {}).pr) ? " in PR #" + sub.asBuilt.pr : "";
  const d = landing && landing.land ? `Landed: ${landing.total} of ${plural(landing.total, "unit")}, the last #${sub.issue}${prOf}.`
    : landing && landing.held ? `Every unit landed into ${br}; its Document step, landing and merge into the default branch follow.` : chainDetail(plan);
  if (w.detail !== d) { w.detail = d; applied.push(`#${plan.issue}: wip.detail`); }
  /* the tracking board's own step the unit's start ended (its plan's landing), frozen as any board's (plan/RULES.md §3, "Finished steps"); at its last
     unit's landing, its implementation visit, ended at that unit's merge where its time is known */
  const FREEZE_BY = { start: "sized", landed: "landed", "plan-landed": "landed", "units-filed": "sub-issues-filed", "units-start": "sized" };
  lib.freezeSteps(orig, plan, FREEZE_BY[op.kind] || "qa-pass", freezeAt, null).forEach(x => applied.push(`#${plan.issue}: ${x}`));
  if (applied.length) {
    w.updated = now;
    const words = { start: "started", complete: "complete: the review approved", landed: "landed" }[op.kind];
    /* a unit that is itself a tracking issue: its plan's landing and its first unit's start are said; its units' filing only in its summary */
    const first = op.kind === "units-start" ? lib.firstUnitOf(sub) : null;
    const OWN_TRAIL = { "plan-landed": `#${sub.issue}'s plan landed`, "units-start": first ? `#${sub.issue}'s first unit, #${first}, started` : null };
    const label = op.kind in OWN_TRAIL ? OWN_TRAIL[op.kind] : op.kind === "units-filed" ? null : `#${sub.issue} ${words}`;
    const t = { date: now.slice(0, 10), column: "built", label };
    plan.trail = Array.isArray(plan.trail) ? plan.trail : [];
    if (label && !plan.trail.some(x => x && x.date === t.date && x.column === t.column && x.label === t.label)) plan.trail.push(t);
    if (landing && landing.land) {
      const A = sub.asBuilt || {}, m = A.merge || A.sha, pr = Number.isInteger(A.pr) ? A.pr : null;
      const t2 = { date: now.slice(0, 10), column: "built", label: `Landed: every unit, the last #${sub.issue}${pr ? " in PR #" + pr : ""}, merge ${String(m).slice(0, 7)}`, ...(pr ? { ref: `PR #${pr}` } : {}) };
      if (!plan.trail.some(x => x && x.label === t2.label)) plan.trail.push(t2);
    }
  }
  return { plan, applied, enrich };
}
/* A tracking issue that is itself a sub-issue lands with its board (plan/RULES.md §3, "A sub-issue lands"): when applyParent() has just landed the tracking
   board in `dir` (its last unit's landing), the standing rule's landed move is made again on the tracking board of the folder it sits in, and so on up while
   each lands in turn (KotlinBottools #27 inside #2). Each board is read as the event reads its parent (viewRead(): with --view, its view copy where that is
   fresher) and written as its parent is (writeBoard(): with --view, into its view copy alone). Returns the folders written, for the caller's checks. */
function landUpward(dir, landed, now) {
  const wrote = [];
  for (let d = dir, p = landed; p && p.kind === "tracking" && p.status === "built" && p.parent && Number.isInteger(p.parent.issue);) {
    const up = lib.parentFolder(d, p); if (!up || !fs.existsSync(path.join(up, "dashboard.html"))) {
      /* the enclosing folder is the parent's own and keeps no board (a tracking issue planned without one, KotlinBottools #1 above #2): there is no
         unit Row to land, so nothing is left to write */
      const encl = path.dirname(path.resolve(d));
      if (path.basename(encl).startsWith(p.parent.issue + "-") && !["plan.json", "dashboard.html"].some(f => fs.existsSync(path.join(encl, f)))) break;
      S.enrich.push(`#${p.issue} has landed, and its parent tracking board #${p.parent.issue} is not in the enclosing folder: its unit's landing there is the presenter's`); break; }
    const text = fs.readFileSync(viewRead(up), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n";
    let pp; try { pp = JSON.parse(text); } catch (e) { throw new Error(`the tracking board above #${p.issue} does not parse: ${e.message}`); }
    if (pp.kind !== "tracking" || pp.issue !== p.parent.issue) { S.enrich.push(`#${p.issue} has landed, and the board in the folder above it is not its parent tracking board #${p.parent.issue}: its unit's landing there is the presenter's`); break; }
    const was = pp.status, P = applyParent(pp, p, { kind: "landed" }, now);
    S.applied.push(...P.applied); S.enrich.push(...P.enrich);
    if (!P.applied.length) break;
    if (VIEWING) { let tp = null; try { tp = JSON.parse(fs.readFileSync(path.join(up, "plan.json"), "utf8")); } catch (e) { /* none tracked */ }
      if (tp && !(String(lib.planStamp(P.plan)) > String(lib.planStamp(tp)))) WARNINGS.push(`VIEW COPY NOT FRESHER: the event's time ${now} is not after #${pp.issue}'s own stamp ${lib.planStamp(tp)}, so the live view drops its copy: raise it with its real time`); }
    writeBoard(up, P.plan, eol, S.enrich, `#${p.issue}'s unit on #${pp.issue}`); wrote.push(up);
    /* with --view, the landed board's copy once more, now that the copy above it exists for its parent link to open (lib.js viewLink()) */
    if (VIEWING) writeBoard(d, p, /\r\n/.test(fs.readFileSync(viewRead(d), "utf8")) ? "\r\n" : "\n", [], `#${p.issue}`);
    if (P.plan.status !== "built" || was === "built") break;
    d = up; p = P.plan;
  }
  return wrote;
}
/* A unit's start under a tracking board that is itself a unit (plan/RULES.md §3, "A unit that is itself a tracking issue"): when the standing rule has
   just started a unit on the tracking board in `dir` (`plan`, as written), that board's Row on its own parent tracking board, in the folder above, moves
   as the board now stands (lib.js trackingUnitMove(): in progress from its first unit's start, with the plain fact of it). Read and written as the
   parent is (viewRead(), writeBoard()). Nothing to move, or no tracking board above, writes nothing. Returns the folders written, for the checks. */
function startUpward(dir, plan, now) {
  if (!plan || plan.kind !== "tracking" || !plan.parent || !Number.isInteger(plan.parent.issue)) return [];
  const up = lib.parentFolder(dir, plan); if (!up || !fs.existsSync(path.join(up, "dashboard.html"))) return [];
  const text = fs.readFileSync(viewRead(up), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n";
  let pp; try { pp = JSON.parse(text); } catch (e) { throw new Error(`the tracking board above #${plan.issue} does not parse: ${e.message}`); }
  if (pp.kind !== "tracking" || pp.issue !== plan.parent.issue) return [];
  const probe = JSON.parse(JSON.stringify(pp)), row = (probe.rows || []).find(r => r && r.unit && r.unit.issue === plan.issue);
  if (!row || !lib.trackingUnitMove(probe, row, plan).length) return [];
  const P = applyParent(pp, plan, { kind: "units-start" }, now);
  S.applied.push(...P.applied); S.enrich.push(...P.enrich);
  if (!P.applied.length) return [];
  writeBoard(up, P.plan, eol, S.enrich, `#${plan.issue}'s unit on #${pp.issue}`);
  return [up];
}
/* Whether a unit's landing is its tracking issue's last (plan/RULES.md §3), and whether the tracking board lands with it: { held } on the route line,
   where it never does; { land, total, at, mergedAt }
   when every counted unit has landed, no part is open and the initiative's impact is reconciled (or the board records none); { enrich } naming what is
   left when every unit has landed but the board cannot land yet; null when a unit is still to land. The merge's time: the landing's asBuilt.at
   (facts.mergedAt on a board-less unit), else git in the tree, then the main checkout. */
function lastUnitLanding(plan, sub, now) {
  const st = r => ((r.asBuilt || {}).state) || "pending", units = (plan.rows || []).filter(r => r && r.unit);
  const counted = units.filter(r => !["dropped", "deferred"].includes(st(r)) && !lib.leftForLater(r));
  if (!counted.length || !counted.every(r => lib.UNIT_LANDED.includes(st(r)))) return null;
  if (plan.status === "built") return null;
  const A = (sub && sub.asBuilt) || {}, m = [A.merge, A.sha].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)), who = `#${plan.issue}: every unit has landed`;
  /* on the route line the board lands at the branch's merge into the default branch, in the tracking issue's own landing (plan/RULES.md §3, "The
     units' own runs"): every unit lands into the branch, the last included, and lands nothing; the board stays where it is, every unit landed, its
     own Document step, landing and merge to follow */
  if (lib.oneBranch(plan)) return { held: true };
  if (!m) return { enrich: `${who}, but #${sub.issue}'s merge is not recorded: the tracking board lands at its last unit's merge (raise the event with facts.merge)` };
  const open = (plan.rows || []).filter(r => r && ["pending", ...lib.BUILDING_STATES].includes(lib.recordedState(r)));
  if (open.length) return { enrich: `${who}, but ${open.map(r => r.id).join(", ")} ${open.length === 1 ? "is" : "are"} still open: the tracking board lands once every part is resolved` };
  const rec = lib.reconciliation(plan);
  if (rec && rec.state !== "as-built") return { enrich: `${who}: the initiative's impact is reconciled whole from the tracking folder's consequences.md (impact.md in an older folder) and final-implementation.md where it has one, basis "as-built" (plan/RULES.md §2, Consequences); then unit-landed raised again for #${sub.issue} (--view) lands the tracking board at that merge` };
  let mergedAt = lib.isTime(A.at) ? A.at : null;
  if (!mergedAt) { const g = lib.gitTimes(ROOT, null, m); mergedAt = g.at || (MAIN && path.resolve(MAIN) !== path.resolve(ROOT || "") ? lib.gitTimes(MAIN, null, m).at : null) || null; }
  const since = Date.parse(((plan.wip || {}).since) || 0) || 0, t = mergedAt ? Date.parse(mergedAt) : NaN;
  return { land: true, total: counted.length, mergedAt, at: mergedAt && t >= since && t <= Date.parse(now) ? mergedAt : null };
}
/* The chain in one line (plan/RULES.md §3, "The units' own runs": wip.detail speaks for the chain). */
function chainDetail(plan) {
  const w = plan.wip || {}, units = (plan.rows || []).filter(r => r && r.unit), st = r => ((r.asBuilt || {}).state) || "pending";
  const counted = units.filter(r => !["dropped", "deferred"].includes(st(r)) && !lib.leftForLater(r)), landed = counted.filter(r => lib.UNIT_LANDED.includes(st(r)));
  const cur = units.filter(r => lib.unitInRun(w.current, r.id)), n = r => r.unit.issue ? "#" + r.unit.issue : r.name;
  const done = cur.filter(r => st(r) === "complete"), going = cur.filter(r => st(r) !== "complete"), nx = units.find(r => r.id === w.next);
  /* on the route line every unit lands into its branch (plan/RULES.md §3, "The units' own runs") */
  const into = lib.lineInto(plan), inTo = into ? ` into ${code(into)}` : "";
  return [`${landed.length} of ${plural(counted.length, "unit")} landed${inTo}`, going.length ? `${going.map(n).join(", ")} in progress` : null,
    done.length ? `${done.map(n).join(", ")} complete, awaiting ${done.length > 1 ? "their landings" : "its landing"}` : null, nx ? `${n(nx)} up next` : null].filter(Boolean).join("; ") + ".";
}

/* The board a board is embedded into: the board itself, or the current template when the board is not the verified template plus its
   data (plan/RULES.md §4: every event re-renders the board onto the current template). A board that declares a divergence is left as it
   is, and a fill is asked for. While the template has changed since it was verified, a board with a page keeps its page, with a warning;
   a folder with no page is laid from the template's last verified version, read from its recorded history in the local cache and never
   rebuilt over the network at an event (system/scripts/history.js verifiedVersion()), with a warning naming the version; where that
   version cannot be read, the board is refused, naming why. */
const emptyBlock = (html, id) => dev.emptyData(html, "plan-board");
function pageBase(pagePath, enrich, rel, tplOf, keep) {
  const html = fs.existsSync(pagePath) ? fs.readFileSync(pagePath, "utf8") : null, tplPath = dev.templateFor(tplOf || pagePath, "plan-board"), tpl = fs.readFileSync(tplPath, "utf8");
  /* a board that closed before this event (writeBoard(): a seeding, a reseed, a retime) is kept as it closed, never re-rendered onto a later template */
  if (html != null && keep) return { html, rerendered: false };
  if (html != null && emptyBlock(html, "plan") === emptyBlock(tpl, "plan")) return { html, rerendered: false };
  if (html != null && /<meta name="template-divergence"/.test(html)) { enrich.push(`${rel} declares a divergence from the template: not re-rendered`); return { html, rerendered: false }; }
  if (!dev.verified(tplPath).ok) {
    const inSkill = !path.relative(dev.SKILL, tplPath).startsWith(".."), tplRel = path.relative(inSkill ? dev.SKILL : (ROOT || path.dirname(tplPath)), tplPath).split(path.sep).join("/");
    if (html != null) { WARNINGS.push(`TEMPLATE NOT VERIFIED: the template ${tplRel} changed since it was verified: ${rel} keeps its page, and the board's first event after the template is verified re-renders it (plan/RULES.md §4, "Every event re-renders the board onto the current template")`); return { html, rerendered: false }; }
    const H = require(path.resolve(__dirname, "..", "..", "system", "scripts", "history.js")), V = H.verifiedVersion(tplPath, { noRebuild: true });
    if (V.html == null) refuse(`${rel} has no board and the template is not verified: the template ${tplRel} changed since it was verified, and its last verified version cannot be read here, where an event reads no network (${V.why})`);
    WARNINGS.push(`TEMPLATE NOT VERIFIED: the template ${tplRel} changed since it was verified: ${rel} is laid from its last verified version ${String(V.v.sha256).slice(0, 12)}${V.v.verified ? ` (verified ${V.v.verified})` : ""}, read from ${V.from}, and the board's first event after the template is verified re-renders it (plan/RULES.md §4, "Every event re-renders the board onto the current template")`);
    return { html: V.html, rerendered: true };
  }
  return { html: tpl, rerendered: true };
}
/* Embed a board in memory and write its three files (plan/scripts/embed.js does the same on disk): the issue links, on a tracking
   board the units' mirrors, and the statements' excerpts not copied yet, resolved from the folders on disk (lib.js resolveBoard()),
   plan.json in its own line endings, the board's data block and the plan.js sidecar. */
function writeBoard(dir, data, eol, enrich, label, ropts) {
  /* with --view, the board's view copy in the main checkout (lib.js viewDirOf()), its links resolved from the tracked folder `dir` */
  const to = VIEWING ? lib.viewDirOf(dir, MAIN) : dir;
  if (VIEWING) { const made = []; for (let d = to; !fs.existsSync(d); d = path.dirname(d)) made.unshift(d); made.forEach(d => { fs.mkdirSync(d); madeDirs.push(d); }); }
  const rel = path.relative(VIEWING ? MAIN : ROOT, path.join(to, "dashboard.html")).split(path.sep).join("/");
  /* a text a sweep keeps in its warning stage (GUIDANCE.md §11, "A rule that can fail boards") is written with a warning in the summary, naming the sweep */
  lib.setViewLinks(VIEWING, MAIN); try { lib.resolveBoard(data, dir, ropts).filter(l => /, KEPT BY A SWEEP: /.test(l)).forEach(l => WARNINGS.push(l)); } finally { lib.setViewLinks(false); }
  /* the display build's mirrors (embed.js displayMirrors(): on a tracking board its units' runs, dump figures and dates), written at the event as
     embed.js writes them, so a board an event rewrites never lags its units' boards until the next embed; a view copy's read from the units'
     view copies, as embed.js reads them; one that throws is a warning, the event goes on */
  require("./embed.js").displayMirrors({ id: "plan" }, dir, data, [], to, ropts || {}).forEach(m => WARNINGS.push(`${rel}: a mirror of the board's displays failed: ${m}`));
  const json = (JSON.stringify(data, null, 2) + "\n").replace(/\n/g, eol);
  const closed = ["built", "abandoned"].includes(data.status) || ["landed", "cancelled"].includes((data.wip || {}).step);
  /* a board that closed before this event (written by a seeding, a reseed or a retime; never by the landed, cancelled or unit-landed that
     closes it) is kept as it closed (GUIDANCE.md §8, §11; the boards' "Closed work boards" rule): never re-rendered onto a later template. A
     seeding writes it from its view copy, so the page it keeps is the view copy's, as it landed (its live view's <base> line left out); with
     no view copy, the page on disk */
  const closedBefore = closed && !["landed", "cancelled", "unit-landed"].includes(EV);
  const vf = closedBefore && !VIEWING ? path.join(lib.viewDirOf(dir, MAIN || ROOT), "dashboard.html") : null;
  const asClosed = vf && fs.existsSync(vf) ? fs.readFileSync(vf, "utf8").replace(/<base [^>]*data-live-view[^>]*>\r?\n/, "") : null;
  const base = asClosed != null ? { html: asClosed, rerendered: false }
    : pageBase(fs.existsSync(path.join(to, "dashboard.html")) ? path.join(to, "dashboard.html") : path.join(dir, "dashboard.html"), enrich, rel, path.join(dir, "dashboard.html"), closedBefore);
  if (base.rerendered && fs.existsSync(path.join(to, "dashboard.html"))) S.rerendered.push(rel);
  let html = lib.writeBlock(base.html, "plan", json); const js = lib.sidecarText("plan", json);
  /* the plan's forms in the Source Tab (sourceviews.js; plan/RULES.md §1, "The Source Tab"), rendered from the tracked folder at every event, where the page has the block */
  if (lib.readBlock(html, "plandoc") != null) { const V = require("./sourceviews.js").viewsBlock(data, dir, lib.readBlock(html, "plandoc")); html = lib.writeBlock(html, "plandoc", V.text); if (V.note && !/closed board/.test(V.note)) WARNINGS.push(`${rel}: the Source Tab's forms: ${V.note}`); }
  if (VIEWING) html = lib.withViewBase(html, to, dir);
  const files = [["plan.json", json], ["dashboard.html", html], ["plan.js", js]], wrote = [];
  files.forEach(([f, t]) => { if (put(path.join(to, f), t)) wrote.push(f); });
  if (VIEWING && !S.view.includes(rel)) S.view.push(rel);
  if (wrote.length) S.wrote.push(`${label}: ${wrote.join(", ")}`);
  return wrote.length > 0;
}
/* Seeding at sized (plan/RULES.md §4, "Seeding at sized"). The post-merge refresh shows a landing in view
   copies under the main checkout's git-ignored docs/plans/.live/view/ (the issue board landed at its merge, its parent tracking board's
   unit landed and the next one up). When a run is sized in a worktree branched after that landing, the boards it shows start from those
   copies, so the new branch carries the landed state from its first commit: every view copy fresher than the worktree's tracked board
   (lib.js planStamp()) whose merge (asBuilt.merge, else sha; on a tracking board filing its units its plan's, wip.landing.merge) is in the worktree's history (git merge-base --is-ancestor), and a copy with no
   merge of its own (a tracking board past its filing, until it lands) with a seeded copy inside its folder, or one filing its units with none recorded, is written over the tracked board (plan.json, dashboard.html,
   plan.js; its links resolved from the tracked folder, never into .live/). A landed sub-issue seeded without its tracking board's copy
   marks its unit landed on the tracked tracking board by the standing rule (applyParent()): a merge that marks an issue landed on its own
   board does so for its parent too, and both are seeded together. It reads nothing of the issue's own board, so a sized on a folder with no
   board seeds too, before it lays the foundation (main()); and a run in the main checkout itself seeds its tracked boards like a worktree's: --view never
   comes here, so a sized there is a run's. Nothing is seeded from a copy whose merge the branch does not hold, nor from a copy whose land is still under way (no merge on
   record), or a tracking board's copy with such a copy inside it. A copy merged with parts still to resolve (lib.js landedPending(), the post-merge refresh under way) is
   seeded as it stands, so the run is never delayed: the summary warns and names it, board.js --live keeps the copy for the enrichment, and the team's reseed at the end of
   the refresh brings the finished state (reseed(), below). Returns the tracked folders written. */
/* The carry's base (lib.js carryMerge()): the tracked board as committed at the landing's merge, of which the copy and the tracked board both came.
   Of the merges the copy stands for (its own, those of the copies inside it, a board-less unit's), the newest one in this tree's history that holds the
   board: { sha, plan }, or { sha: null, plan: null } where none does, and the merge then lets the tracked board win on everything not the landing's. */
function carryBase(tree, rel, shas) {
  const git = (...a) => cp.spawnSync("git", ["-C", tree, ...a], { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const file = `docs/plans/${rel}/plan.json`, have = [];
  [...new Set(shas.filter(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)))].forEach(sha => {
    const r = git("show", `${sha}:${file}`); if (r.status !== 0) return;
    try { have.push({ sha, plan: JSON.parse(r.stdout) }); } catch (e) { /* not a board's data at that commit */ }
  });
  const newest = have.find(h => have.every(o => o === h || git("merge-base", "--is-ancestor", o.sha, h.sha).status === 0)) || have[0];
  return newest || { sha: null, plan: null };
}
/* The warning line of a carry that wrote the copy over the tracked board's own change since the landing to a part the landing owns (lib.js
   carryMerge() overwritten; plan/RULES.md §4, "The carry merges"): one line a carried copy, none when nothing was overwritten */
function carryOverwrote(rel, R) {
  if (!R || !Array.isArray(R.overwritten) || !R.overwritten.length) return;
  const n = R.overwritten.length, parts = R.overwritten.slice(0, 6).join(", ") + (n > 6 ? `, and ${n - 6} more` : "");
  WARNINGS.push(`VIEW COPY OVERWROTE: ${rel}: the landing's copy is written over the tracked board's own change since the landing to ${n === 1 ? "a part" : "parts"} the landing owns (${parts}); the copy wins there, so that change is gone from the tracked board (plan/RULES.md §4, "The carry merges")`);
}
function seedFromView(now) {
  if (!MAIN) return [];
  const vroot = path.join(MAIN, ...lib.VIEW); if (!fs.existsSync(vroot)) return [];
  const read = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
  const dirs = []; const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } if (fs.existsSync(path.join(d, "plan.json"))) dirs.push(d); es.filter(e => e.isDirectory()).forEach(e => walk(path.join(d, e.name))); };
  walk(vroot);
  const inHead = sha => cp.spawnSync("git", ["-C", ROOT, "merge-base", "--is-ancestor", sha, "HEAD"], { encoding: "utf8", windowsHide: true }).status === 0;
  const copies = dirs.map(vd => { const rel = path.relative(vroot, vd).split(path.sep).join("/"), tracked = path.join(ROOT, "docs", "plans", ...rel.split("/"));
    return { vd, rel, tracked, vp: read(path.join(vd, "plan.json")), tp: read(path.join(tracked, "plan.json")) }; });
  const cand = copies
    .filter(x => x.rel && x.vp && x.tp && x.vp.issue === x.tp.issue && (!DIR || path.resolve(x.tracked) !== path.resolve(DIR)) && String(lib.planStamp(x.vp)) > String(lib.planStamp(x.tp)));
  /* a copy not yet landed, and a tracking board's copy with one inside it, wait: the copy stays for the enrichment, and a later raise seeds it */
  const held = copies.filter(x => x.rel && lib.notYetLanded(x.vp) && !lib.landedPending(x.vp) && (!x.tp || String(lib.planStamp(x.vp)) > String(lib.planStamp(x.tp))));
  const waiting = cand.filter(x => held.some(y => y.rel === x.rel || y.rel.startsWith(x.rel + "/")));
  waiting.forEach(x => { const me = held.find(y => y.rel === x.rel), w0 = (x.vp.wip || {}), why = me ? `its land is under way (status ${x.vp.status}, step ${lib.shownStep(w0) || "none"})` : `a unit inside it has its land under way (${held.filter(y => y.rel.startsWith(x.rel + "/")).map(y => y.rel).join(", ")})`;
    S.applied.push(`not seeded: ${x.rel} (${why})`); WARNINGS.push(`VIEW COPY NOT YET LANDED: ${x.rel} is left: ${why}; the next sized seeds it`); });
  cand.splice(0, cand.length, ...cand.filter(x => !waiting.includes(x)));
  /* a tracking board in its units' filing records its plan's merge on wip.landing; a landed board on asBuilt */
  const mergeOf = p => { const A = (p && p.asBuilt) || {}, L = (p && p.wip && p.wip.landing) || {}, m = [A.merge, A.sha, L.merge].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)); return m || null; };
  /* a tracking copy that records no merge and is filing its units (or filed them): the plan's merge is what this tree's tracked board came from, so its filed units go on too */
  const filing = p => !!p && p.kind === "tracking" && lib.shownStep(p.wip || {}) === "sub-issues";
  /* the merge a copy is held to: an issue board's own (mergeOf()); a tracking board's own only while it files its units (its plan's merge, wip.landing) or once it
     has landed (asBuilt, its last unit's merge). Past its filing, its plan's merge gates nothing: the copy goes on with a unit copy inside it that is seeded, or with
     its board-less units' merges (a tracking board whose plan's merge a history rewrite left outside every branch would otherwise never be seeded) */
  const gateOf = p => { if (!p || p.kind !== "tracking" || filing(p)) return mergeOf(p); const A = p.asBuilt || {}; return [A.merge, A.sha].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)) || null; };
  /* a tracking copy holding a board-less unit's landing (unit-landed) that the tracked board lacks: that unit's merge, recorded on its row, is held to this branch's history too */
  const boardless = x => x.vp.kind !== "tracking" ? [] : (x.vp.rows || []).filter(r => r && r.unit && lib.UNIT_LANDED.includes((r.asBuilt || {}).state) && /^[0-9a-f]{7,40}$/.test(String((r.asBuilt || {}).merge || "")))
    .filter(r => { const t = ((x.tp.rows || []).find(y => y && y.id === r.id) || {}).asBuilt || {}; return !lib.UNIT_LANDED.includes(t.state); }).map(r => r.asBuilt.merge);
  const blOk = x => boardless(x).every(inHead);
  const ok = cand.filter(x => blOk(x) && (gateOf(x.vp) ? inHead(gateOf(x.vp)) : boardless(x).length > 0));
  cand.filter(x => !ok.includes(x) && blOk(x) && !gateOf(x.vp) && (filing(x.vp) || ok.some(y => y.rel.startsWith(x.rel + "/")))).forEach(x => ok.push(x));
  cand.filter(x => !ok.includes(x)).forEach(x => S.applied.push(`not seeded: ${x.rel} (${!blOk(x) ? "a board-less unit's merge on it is not in this branch's history" : gateOf(x.vp) ? "its merge is not in this branch's history" : "no landing inside it seeded"})`));
  /* the carry merges (plan/RULES.md §4, "The carry merges"; lib.js carryMerge()): each copy is merged into its tracked
     board on the base its landing's merge holds, never written over it. A copy the merge refuses is not carried, and neither is any copy above it or inside
     it, which stand for the same landing (both are seeded together): each is named, the copies kept, the tracked boards left as they are */
  const merged = new Map(), refusedC = [];
  ok.forEach(x => { const b = carryBase(ROOT, x.rel, [mergeOf(x.vp), ...ok.filter(y => y.rel.startsWith(x.rel + "/")).map(y => mergeOf(y.vp)), ...boardless(x)]);
    const R = lib.carryMerge(x.vp, x.tp, b.plan); if (R.plan) merged.set(x.rel, { R, base: b.sha }); else refusedC.push({ x, why: R.conflicts.join("; ") }); });
  const kin = (a, b) => a.rel === b.rel || a.rel.startsWith(b.rel + "/") || b.rel.startsWith(a.rel + "/");
  const heldC = ok.filter(x => refusedC.some(r => kin(r.x, x)));
  heldC.forEach(x => { const r = refusedC.find(y => y.x === x), by = refusedC.filter(y => y.x !== x && kin(y.x, x)).map(y => y.x.rel).join(", ");
    S.applied.push(`not seeded: ${x.rel} (${r ? `the carry's merge refuses it: ${r.why}` : `the copy of ${by}, which stands for the same landing, is refused`})`);
    WARNINGS.push(`VIEW COPY CONFLICT: ${x.rel} is not carried${r ? `: ${r.why}` : `, as ${by} beside it is refused`}; its copy is kept and its tracked board left as it is, for the presenter to resolve (plan/RULES.md §4, "The carry merges")`); });
  ok.splice(0, ok.length, ...ok.filter(x => !heldC.includes(x)));
  ok.filter(x => lib.landedPending(x.vp)).forEach(x => WARNINGS.push(`VIEW COPY NOT YET LANDED: ${x.rel} seeded as it stands (status ${x.vp.status}, step ${lib.shownStep(x.vp.wip || {}) || "none"}, parts still to resolve): the copy is kept for the post-merge refresh; raise reseed when the refresh ends`));
  const out = [];
  /* deepest first: a tracking board's embed reads its units' boards in the tree (their landings, unit.landing; their runs), so each is written after
     every copy inside it (plan/RULES.md §4, "The carry merges", the seeding order) */
  ok.slice().sort((a, b) => b.rel.split("/").length - a.rel.split("/").length).forEach(x => {
    const text = fs.readFileSync(path.join(x.tracked, "plan.json"), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n";
    const M = merged.get(x.rel), data = M.R.plan;
    if (M.R.kept.length) S.applied.push(`seeded ${x.rel}: the tracked board's own changes since the landing kept (${M.R.kept.slice(0, 6).join(", ")}${M.R.kept.length > 6 ? `, and ${M.R.kept.length - 6} more` : ""})`);
    carryOverwrote(x.rel, M.R);
    /* the Timeline's merge time and step commits, where the landing could not record them (plan/RULES.md §4, "The fast path owns the
       Timeline"): the merge is in this branch's history now, so git tells them; a time already recorded is kept */
    const A = data.asBuilt, m = mergeOf(data);
    if (A && m && (!lib.isTime(A.at) || !Array.isArray(A.commits))) {
      const g = lib.gitTimes(ROOT, typeof data.folder === "string" ? data.folder : `docs/plans/${x.rel}`, m), got = [];
      if (!lib.isTime(A.at) && g.at) { A.at = g.at; got.push("asBuilt.at"); }
      if (!Array.isArray(A.commits) && Array.isArray(g.commits) && g.commits.length) { A.commits = g.commits; got.push("asBuilt.commits"); }
      if (got.length) S.applied.push(`seeded ${x.rel}: ${got.join(" and ")} from git`);
    }
    /* the excerpts re-copied from the documents in this tree once merged (plan/RULES.md §4, "The carry merges") */
    writeBoard(x.tracked, data, eol, S.enrich, `seeded ${x.rel}`, { refresh: true }); out.push(x.tracked); S.seeded.push(`docs/plans/${x.rel}`);
  });
  /* the parent of a landed sub-issue seeded alone: its unit landed by the standing rule; and where the parent's copy holds that landing (its unit's
     row landed there) but was not seeded with it, what the landing owns is taken from the copy as reseed() takes it (takeOwned(): the row as built, its
     impact.units entry, its impact.changes entries, the copy's trail entries the board lacks), so the record is not lost once the tracked board is as
     fresh as the copy and board.js --live removes it; the run's events keep wip */
  ok.filter(x => (x.vp.status === "built" || lib.landedPending(x.vp)) && x.vp.parent && Number.isInteger(x.vp.parent.issue)).forEach(x => {
    const up = path.dirname(x.tracked); if (out.includes(up) || !fs.existsSync(path.join(up, "plan.json"))) return;
    const text = fs.readFileSync(path.join(up, "plan.json"), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n"; let pp; try { pp = JSON.parse(text); } catch (e) { return; }
    if (pp.issue !== x.vp.parent.issue || pp.kind !== "tracking") return;
    const P = applyParent(pp, x.vp, { kind: "landed" }, now); S.applied.push(...P.applied.map(a => `seeded: ${a}`)); S.enrich.push(...P.enrich);
    const live = !["built", "abandoned"].includes(P.plan.status) && !["landed", "cancelled"].includes((P.plan.wip || {}).step);
    const pc = copies.find(y => y.rel === path.posix.dirname(x.rel) && y.vp && y.vp.kind === "tracking" && y.vp.issue === pp.issue), row = (P.plan.rows || []).find(r => r && r.unit && r.unit.issue === x.vp.issue);
    const crow = pc && row && (pc.vp.rows || []).find(r => r && r.id === row.id && lib.UNIT_LANDED.includes((r.asBuilt || {}).state));
    if (live && crow && takeOwned(P.plan, pc.vp, row, crow)) { P.plan.wip = P.plan.wip || {}; P.plan.wip.updated = now; P.applied.push(`#${pp.issue}: #${x.vp.issue}'s row, its impact entries and its trail from its tracking board's copy`); S.applied.push(`seeded: #${pp.issue}: #${x.vp.issue}'s row, its impact entries and its trail from ${pc.rel}'s copy, which was not seeded; its wip left to the run's events`); }
    if (P.applied.length) { writeBoard(up, P.plan, eol, S.enrich, `seeded ${path.relative(path.join(ROOT, "docs", "plans"), up).split(path.sep).join("/")}`); out.push(up); S.seeded.push(path.relative(ROOT, up).split(path.sep).join("/") + " (its unit landed)"); }
  });
  if (out.length) S.applied.push(`seeded ${out.length} board${out.length === 1 ? "" : "s"} from the live view (the previous landing's state)`);
  return out;
}
/* The event reseed (plan/RULES.md §4, "Seeding at sized"), team-raised at the end of every post-merge refresh; it names no board and no time is needed. A sized that met the refresh seeded
   a copy as it stood; this brings the finished state to the boards seeded then, in the main checkout and every worktree. It acts only on a landing such a sized seeded: a tracked board
   holding that landing unfinished (lib.js landedPending()) whose copy has now landed takes the copy whole, as nothing but the landing writes it; a tracked board already built keeps its
   board. Its tracking board, whose wip the new run's events write, takes only what the landing owns: the unit's row as built (the unit landed, by the standing rule, and the copy's summary),
   its impact.units entry, its impact.changes entries and the copy's trail entries it lacks. A tracked board at its committed state (no sized seeded anything) is left alone, so a landing
   nothing raced does nothing. A copy still unfinished is warned on and left. board.js --live --settled then removes the copies no fresher, which the refresh no longer needs. */
/* What a unit's landing owns on its tracking board, taken from the board's finished view copy (cp0, its row crow) onto a tracked board (merged, its row
   row): the row as built, its impact.units entry, its impact.changes entries and the copy's trail entries the board lacks. Returns whether it changed. */
function takeOwned(merged, cp0, row, crow) {
  let changed = false;
  const nextB = { ...(row.asBuilt || {}), ...(crow.asBuilt || {}) }; if (JSON.stringify(nextB) !== JSON.stringify(row.asBuilt || {})) { row.asBuilt = nextB; changed = true; }
  const I = merged.impact, CI = cp0.impact;
  if (I && typeof I === "object" && CI && typeof CI === "object") {
    const cu = (Array.isArray(CI.units) ? CI.units : []).find(e => e && e.unit === row.id), us = Array.isArray(I.units) ? I.units : [];
    if (cu && JSON.stringify(us.find(e => e && e.unit === row.id) || null) !== JSON.stringify(cu)) { I.units = [...us.filter(e => !(e && e.unit === row.id)), cu]; changed = true; }
    const cs = (Array.isArray(CI.changes) ? CI.changes : []).filter(c => c && c.unit === row.id), hs = Array.isArray(I.changes) ? I.changes : [];
    cs.forEach(c => { if (!hs.some(h => JSON.stringify(h) === JSON.stringify(c))) { const { changeKey } = require("./fill.js"), at = hs.findIndex(h => h && changeKey(h) === changeKey(c)); if (at >= 0) hs[at] = c; else hs.push(c); I.changes = hs; changed = true; } });
  }
  (Array.isArray(cp0.trail) ? cp0.trail : []).forEach(t => { merged.trail = Array.isArray(merged.trail) ? merged.trail : []; if (t && !merged.trail.some(h => h && h.date === t.date && h.column === t.column && h.label === t.label)) { merged.trail.push(t); changed = true; } });
  return changed;
}
async function reseed(now, req) {
  const read = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
  const vroot = path.join(MAIN, ...lib.VIEW), dirs = []; const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } if (fs.existsSync(path.join(d, "plan.json"))) dirs.push(d); es.filter(e => e.isDirectory()).forEach(e => walk(path.join(d, e.name))); };
  walk(vroot);
  const copies = dirs.map(vd => ({ vd, rel: path.relative(vroot, vd).split(path.sep).join("/"), vp: read(path.join(vd, "plan.json")) })).filter(x => x.rel && x.vp && (!req.github || !x.vp.repo || x.vp.repo === req.github));
  const landedIssues = copies.filter(x => x.vp.kind !== "tracking");
  landedIssues.filter(x => lib.landedPending(x.vp)).forEach(x => WARNINGS.push(`VIEW COPY NOT YET LANDED: ${x.rel} still has parts to resolve: raise landed with --view once they are, then reseed again`));
  const gw = cp.spawnSync("git", ["-C", MAIN, "worktree", "list", "--porcelain"], { encoding: "utf8", windowsHide: true });
  const trees = [...new Set([path.resolve(MAIN), ...(gw.status === 0 ? gw.stdout.split(/\r?\n/).filter(l => l.startsWith("worktree ")).map(l => path.resolve(l.slice(9))) : [])])].filter(t => fs.existsSync(path.join(t, "docs", "plans")));
  const written = new Map();
  for (const tree of trees) {
    ROOT = tree;
    for (const x of landedIssues.filter(y => y.vp.status === "built")) {
      const tracked = path.join(tree, "docs", "plans", ...x.rel.split("/"));
      let tp = read(path.join(tracked, "plan.json")); if (!tp || tp.issue !== x.vp.issue || !(lib.landedPending(tp) || tp.status === "built")) continue;
      lib.lockTree(tree, "apply-event.js reseed"); tp = read(path.join(tracked, "plan.json"));
      const note = d => { if (!written.has(tree)) written.set(tree, []); written.get(tree).push(d); S.seeded.push(path.relative(tree, d).split(path.sep).join("/")); };
      if (lib.landedPending(tp)) {
        const vp = JSON.parse(JSON.stringify(x.vp)), A = vp.asBuilt || {}, m = A.merge || A.sha;
        if (m && (!lib.isTime(A.at) || !Array.isArray(A.commits))) { const g = lib.gitTimes(tree, vp.folder || `docs/plans/${x.rel}`, m); if (!lib.isTime(A.at) && g.at) A.at = g.at; if (!Array.isArray(A.commits) && Array.isArray(g.commits) && g.commits.length) A.commits = g.commits; }
        const text = fs.readFileSync(path.join(tracked, "plan.json"), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n";
        /* merged into the tracked board as the seeding merges (plan/RULES.md §4, "The carry merges"), never written over it; refused, the copy is kept */
        const R = lib.carryMerge(vp, tp, carryBase(tree, x.rel, [m]).plan);
        if (!R.plan) { S.applied.push(`not re-seeded: ${x.rel} (the carry's merge refuses it: ${R.conflicts.join("; ")})`); WARNINGS.push(`VIEW COPY CONFLICT: ${x.rel} is not carried: ${R.conflicts.join("; ")}; its copy is kept and its tracked board left as it is, for the presenter to resolve (plan/RULES.md §4, "The carry merges")`); continue; }
        if (R.kept.length) S.applied.push(`re-seeded ${x.rel}: the tracked board's own changes since the landing kept (${R.kept.slice(0, 6).join(", ")}${R.kept.length > 6 ? `, and ${R.kept.length - 6} more` : ""})`);
        carryOverwrote(x.rel, R);
        writeBoard(tracked, R.plan, eol, S.enrich, `re-seeded ${x.rel}`, { refresh: true }); note(tracked); S.applied.push(`re-seeded ${x.rel}: landed at ${String(m || "").slice(0, 7)}`);
      }
      /* its tracking board: only what the landing owns */
      const up = path.dirname(tracked), ptext = (() => { try { return fs.readFileSync(path.join(up, "plan.json"), "utf8"); } catch (e) { return null; } })(); if (!ptext || !x.vp.parent) continue;
      let pp; try { pp = JSON.parse(ptext); } catch (e) { continue; } if (pp.kind !== "tracking" || pp.issue !== x.vp.parent.issue) continue;
      const before = JSON.stringify(pp), P = applyParent(pp, x.vp, { kind: "landed" }, now), merged = P.plan, row = (merged.rows || []).find(r => r && r.unit && r.unit.issue === x.vp.issue);
      const cpy = copies.find(y => y.rel === path.dirname(x.rel).split(path.sep).join("/")), cp0 = cpy && cpy.vp, crow = cp0 && row && (cp0.rows || []).find(r => r && r.id === row.id);
      const changed = crow && row ? takeOwned(merged, cp0, row, crow) : false;
      if (changed) { merged.wip = merged.wip || {}; merged.wip.updated = now; }
      if (changed || JSON.stringify(merged) !== before) {
        const eol = /\r\n/.test(ptext) ? "\r\n" : "\n"; writeBoard(up, merged, eol, S.enrich, `re-seeded ${path.relative(path.join(tree, "docs", "plans"), up).split(path.sep).join("/")}`); note(up);
        S.applied.push(`re-seeded #${merged.issue}: #${x.vp.issue}'s row, its impact entries and its trail; its wip left to the run's events`);
      }
    }
    /* a tracking board's copy that a board-less unit's landing wrote (unit-landed): no issue board's copy stands for that landing, so the copy itself is
       read. A tracked tracking board a sized seeded with that unit landed and its record unfinished (lib.js unitLeft()) takes what the landing owns
       (takeOwned()); one a sized seeded with every unit landed but not built, while the copy has landed, takes the copy whole: no unit of it runs any more */
    for (const x of copies.filter(y => y.vp.kind === "tracking")) {
      const tracked = path.join(tree, "docs", "plans", ...x.rel.split("/")); let tp = read(path.join(tracked, "plan.json")); if (!tp || tp.issue !== x.vp.issue || tp.kind !== "tracking") continue;
      const st = r => ((r.asBuilt || {}).state) || "pending", counted = p => (p.rows || []).filter(r => r && r.unit && !["dropped", "deferred"].includes(st(r)) && !lib.leftForLater(r));
      const whole = x.vp.status === "built" && tp.status !== "built" && counted(tp).length > 0 && counted(tp).every(r => lib.UNIT_LANDED.includes(st(r)));
      const boardless = (x.vp.rows || []).filter(r => r && r.unit && lib.UNIT_LANDED.includes(st(r)) && !landedIssues.some(y => y.vp.issue === r.unit.issue) && !r.unit.board)
        .map(r => ({ crow: r, row: (tp.rows || []).find(t => t && t.id === r.id) })).filter(p => p.row && lib.UNIT_LANDED.includes(st(p.row)) && lib.unitLeft(tp, p.row).length > 0);
      if (!whole && !boardless.length) continue;
      lib.lockTree(tree, "apply-event.js reseed"); tp = read(path.join(tracked, "plan.json")); if (!tp) continue;
      const ptext = fs.readFileSync(path.join(tracked, "plan.json"), "utf8"), eol = /\r\n/.test(ptext) ? "\r\n" : "\n";
      const note = d => { if (!written.has(tree)) written.set(tree, []); written.get(tree).push(d); S.seeded.push(path.relative(tree, d).split(path.sep).join("/")); };
      if (whole) {
        /* merged as the seeding merges (plan/RULES.md §4, "The carry merges"), on the base of its last unit's merge */
        const A0 = x.vp.asBuilt || {}, R = lib.carryMerge(x.vp, tp, carryBase(tree, x.rel, [A0.merge, A0.sha]).plan);
        if (!R.plan) { S.applied.push(`not re-seeded: ${x.rel} (the carry's merge refuses it: ${R.conflicts.join("; ")})`); WARNINGS.push(`VIEW COPY CONFLICT: ${x.rel} is not carried: ${R.conflicts.join("; ")}; its copy is kept and its tracked board left as it is, for the presenter to resolve (plan/RULES.md §4, "The carry merges")`); continue; }
        if (R.kept.length) S.applied.push(`re-seeded ${x.rel}: the tracked board's own changes since the landing kept (${R.kept.slice(0, 6).join(", ")}${R.kept.length > 6 ? `, and ${R.kept.length - 6} more` : ""})`);
        carryOverwrote(x.rel, R);
        writeBoard(tracked, R.plan, eol, S.enrich, `re-seeded ${x.rel}`, { refresh: true }); note(tracked); S.applied.push(`re-seeded ${x.rel}: landed with its last unit`); continue;
      }
      let changed = false; boardless.forEach(p => { const row = (tp.rows || []).find(t => t && t.id === p.crow.id); if (row && takeOwned(tp, x.vp, row, p.crow)) changed = true; });
      if (changed) { tp.wip = tp.wip || {}; tp.wip.updated = now; writeBoard(tracked, tp, eol, S.enrich, `re-seeded ${x.rel}`); note(tracked);
        S.applied.push(`re-seeded #${tp.issue}: ${boardless.map(p => "#" + p.crow.unit.issue).join(", ")}'s row, impact entries and trail; its wip left to the run's events`); }
    }
    /* a landed tracking board's copy that is itself a sub-issue (plan/RULES.md §3, "A sub-issue lands"): once its tracked board here has landed (seeded so, or
       landed above), its parent tracking board takes what the landing owns, as an issue board's parent does: the unit landed by the standing rule, then its row
       as built, its impact entries and its trail from the parent's copy (takeOwned()); a parent that already holds that unit landed, with nothing to take, is
       left alone, so a landing nothing raced changes nothing */
    for (const x of copies.filter(y => y.vp.kind === "tracking" && y.vp.status === "built" && y.vp.parent && Number.isInteger(y.vp.parent.issue))) {
      const tracked = path.join(tree, "docs", "plans", ...x.rel.split("/")), tp = read(path.join(tracked, "plan.json")); if (!tp || tp.issue !== x.vp.issue || tp.status !== "built") continue;
      const up = path.dirname(tracked), ptext = (() => { try { return fs.readFileSync(path.join(up, "plan.json"), "utf8"); } catch (e) { return null; } })(); if (!ptext) continue;
      lib.lockTree(tree, "apply-event.js reseed");
      let pp; try { pp = JSON.parse(fs.readFileSync(path.join(up, "plan.json"), "utf8")); } catch (e) { continue; } if (pp.kind !== "tracking" || pp.issue !== x.vp.parent.issue) continue;
      if (["built", "abandoned"].includes(pp.status) || ["landed", "cancelled"].includes((pp.wip || {}).step)) continue;
      const row0 = (pp.rows || []).find(r => r && r.unit && r.unit.issue === x.vp.issue), had = !!row0 && lib.UNIT_LANDED.includes((row0.asBuilt || {}).state);
      const P = applyParent(pp, x.vp, { kind: "landed" }, now), merged = P.plan, row = (merged.rows || []).find(r => r && r.unit && r.unit.issue === x.vp.issue);
      const cpy = copies.find(y => y.rel === path.posix.dirname(x.rel)), cp0 = cpy && cpy.vp, crow = cp0 && row && (cp0.rows || []).find(r => r && r.id === row.id);
      const changed = crow && row ? takeOwned(merged, cp0, row, crow) : false;
      if (!changed && (had || !P.applied.length)) continue;
      merged.wip = merged.wip || {}; merged.wip.updated = now;
      const note = d => { if (!written.has(tree)) written.set(tree, []); written.get(tree).push(d); S.seeded.push(path.relative(tree, d).split(path.sep).join("/")); };
      writeBoard(up, merged, /\r\n/.test(ptext) ? "\r\n" : "\n", S.enrich, `re-seeded ${path.relative(path.join(tree, "docs", "plans"), up).split(path.sep).join("/")}`); note(up);
      S.applied.push(`re-seeded #${merged.issue}: #${x.vp.issue}'s unit landed${changed ? ", its row, its impact entries and its trail" : ""}; its wip left to the run's events`);
    }
  }
  /* the checks, the committed repository work board of each tree written, and the live one; nothing written, nothing regenerated, unless a copy is left to clear */
  const stale = copies.some(x => { const t = read(path.join(MAIN, "docs", "plans", ...x.rel.split("/"), "plan.json")); return t && !(String(lib.planStamp(x.vp)) > String(lib.planStamp(t))); });
  for (const [tree, ds] of written) {
    ROOT = tree;
    const cks = await Promise.all([...new Set(ds)].map(d => runCheck([d], tree)));
    if (cks.some(c => c.status !== 0)) { S.check = `FAIL: ${failText(cks, 6)}`; throw new Error("check.js failed on a board it would re-seed"); }
    ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(tree, "docs", "plans", f)));
    const wb = await run(path.join(__dirname, "board.js"), ["--refresh-template", "--root", tree, ...(flag("no-gh") ? ["--no-gh"] : [])], tree);
    if (wb.status !== 0) throw new Error(`board.js (the committed repository work board, after re-seeding) failed: ${(wb.stderr || wb.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
  }
  if ((written.size || stale) && !flag("no-live")) {
    const lv = await run(path.join(__dirname, "board.js"), ["--live", "--settled", "--refresh-template", "--root", MAIN, ...(flag("no-gh") ? ["--no-gh"] : [])], MAIN);
    if (lv.status !== 0) throw new Error(`board.js --live failed: ${(lv.stderr || lv.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
    S.live = "regenerated docs/plans/.live/";
  } else S.live = "untouched";
  S.check = written.size ? "pass" : "nothing to check";
  S.result = written.size ? "ok" : "nothing";
  if (!written.size) S.applied.push("no board holds a landing a sized seeded unfinished: nothing to re-seed");
}
/* The event seed (plan/RULES.md §4, "Seeding at sized", and the seed row), team-raised at a docs-only run's state-boards request, never with --view,
   naming no board: a docs-only run has no board and sends no sized, so its branch carries the repository's pending corrections through this event alone. It is the
   seeding half of sized and nothing else: seedFromView() into --worktree from --main's view copies (the previous landing's issue board landed at its merge, its
   tracking board's filed units, its unit landed and the next one up), then, where the facts name one, the run's own unit on its tracking board marked complete,
   the state a unit gets at its approving review, its cell in wip.current as a unit's run holds it until it lands (facts { tracking: "docs/plans/<…>/<n>-<slug>",
   unit: <issue>, state: "complete" }; its merge cannot be known yet, so the post-merge view marks it landed). Then every board written is checked and the worktree's
   committed repository work board regenerated (board.js --refresh-template), with the live one. It lays no board, so it is named for what it does: seed, as reseed is
   the refresh's follow-up to a seed. Raised again it finds nothing fresher and the unit already complete: result nothing, nothing written. */
async function seed(now, req, facts) {
  const has = k => Object.prototype.hasOwnProperty.call(facts, k) && facts[k] != null;
  let mark = null;
  if (has("tracking") || has("unit") || has("state")) {
    const tf = typeof facts.tracking === "string" ? facts.tracking.replace(/\\/g, "/").replace(/\/+$/, "") : null, tfolder = tf && !/^docs\/plans\//.test(tf) ? `docs/plans/${tf}` : tf;
    if (!tfolder || !/^docs\/plans\/(.+\/)?\d+-[a-z0-9][a-z0-9-]*$/.test(tfolder) || tfolder.split("/").includes("..")) refuse(`seed: facts.tracking ${JSON.stringify(facts.tracking || null)} is not docs/plans/[<parent>/]<issue>-<slug>, the tracking board's folder`);
    if (!Number.isInteger(facts.unit) || facts.unit < 1) refuse(`seed: facts.unit ${JSON.stringify(facts.unit === undefined ? null : facts.unit)} is not the unit's issue number`);
    const state = facts.state == null ? "complete" : facts.state;
    if (state !== "complete") refuse(`seed: facts.state ${JSON.stringify(state)}: a seed marks its unit complete, the state of its approving review; the post-merge view marks it landed (unit-landed, raised with --view after the merge)`);
    mark = { folder: tfolder, dir: path.join(ROOT, ...tfolder.split("/")), unit: facts.unit };
    if (!fs.existsSync(path.join(mark.dir, "plan.json"))) refuse(`seed: ${tfolder} holds no plan.json: there is no tracking board to mark #${facts.unit} on`);
  }
  try { lib.lockTree(ROOT, "apply-event.js seed"); } catch (e) { refuse(e.message); }
  const seeded = seedFromView(now), written = [...seeded];
  if (mark) {
    const text = fs.readFileSync(path.join(mark.dir, "plan.json"), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n"; let pp;
    try { pp = JSON.parse(text); } catch (e) { refuse(`${mark.folder}/plan.json does not parse: ${e.message}`); }
    if (pp.kind !== "tracking") refuse(`seed: ${mark.folder} is #${pp.issue}'s issue board, not a tracking board`);
    if (req.github && pp.repo && req.github !== pp.repo) refuse(`seed: the tracking board is ${pp.repo}'s, not ${req.github}'s`);
    const row = (pp.rows || []).find(r => r && r.unit && r.unit.issue === mark.unit);
    if (!row) refuse(`seed: the tracking board #${pp.issue} has no unit row for #${mark.unit}`);
    const st = (row.asBuilt || {}).state || "pending", w = pp.wip = pp.wip || {}, cur = Array.isArray(w.current) ? w.current.map(String) : [], cell = row.id + ".built";
    if (["built", "abandoned"].includes(pp.status) || ["landed", "cancelled"].includes(w.step)) refuse(`seed: the tracking board #${pp.issue} has landed or was cancelled: #${mark.unit} is not marked on it`);
    if (["dropped", "deferred"].includes(st) || lib.leftForLater(row)) refuse(`seed: #${mark.unit}'s unit ${row.id} is ${["dropped", "deferred"].includes(st) ? st : "left for later"} on #${pp.issue}'s board: a unit outside the plan is not marked complete`);
    if (lib.UNIT_LANDED.includes(st)) S.applied.push(`#${pp.issue}: ${row.id} has landed already: left`);
    else {
      /* the unit's run, as a sized would have started it: its cell in wip.current, where the approving review leaves it until it lands */
      const entered = st === "pending" && !cur.includes(cell);
      if (entered) w.current = [...cur, cell];
      const P = applyParent(pp, { issue: mark.unit }, { kind: "complete" }, now);
      if (entered) { P.applied.unshift(`#${pp.issue}: ${row.id} in wip.current, its run in progress`); P.plan.wip.updated = now; }
      S.applied.push(...P.applied); S.enrich.push(...P.enrich);
      if (P.applied.length && writeBoard(mark.dir, P.plan, eol, S.enrich, `#${mark.unit}'s unit on #${pp.issue}`) && !written.includes(mark.dir)) written.push(mark.dir);
    }
  }
  if (!written.length) {
    S.result = "nothing"; S.live = "untouched"; S.check = "nothing to check";
    S.applied.push(`nothing to seed: no view copy is fresher than its tracked board with its merge in this branch's history${mark ? `, and #${mark.unit} is marked already` : ""}`);
    return;
  }
  const cks = await Promise.all(written.map(d => runCheck([d], ROOT)));
  if (cks.some(c => c.status !== 0)) { S.check = `FAIL: ${failText(cks, 6)}`; throw new Error("check.js failed on a board the seed would write"); }
  ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(ROOT, "docs", "plans", f)));
  const wb = await run(path.join(__dirname, "board.js"), ["--refresh-template", "--root", ROOT, ...(flag("no-gh") ? ["--no-gh"] : [])], ROOT);
  if (wb.status !== 0) throw new Error(`board.js (the committed repository work board, after seeding) failed: ${(wb.stderr || wb.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
  S.wrote.push("the repository work board: docs/plans/board.json, index.html, board.js (regenerated after seeding)");
  if (flag("no-live")) S.live = "skipped (--no-live)";
  else if (fs.existsSync(path.join(MAIN, "docs", "plans"))) {
    const liveDir = path.join(MAIN, "docs", "plans", ".live");
    ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(liveDir, f)));
    [...new Set([MAIN, ROOT])].forEach(t => ["index.js", "boards.js"].forEach(f => stage(path.join(t, "docs", "plans", ".live", f))));
    [...new Set([MAIN, ROOT])].forEach(soundsMade);
    const lv = await run(path.join(__dirname, "board.js"), ["--live", "--refresh-template", "--root", MAIN, ...(flag("no-gh") ? ["--no-gh"] : [])], MAIN);
    if (lv.status !== 0) throw new Error(`board.js --live failed: ${(lv.stderr || lv.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
    S.live = "regenerated docs/plans/.live/";
  }
  const warns = cks.reduce((n, c) => n + (c.stdout.match(/^warn/gm) || []).length, 0);
  S.check = `pass (${plural(written.length, "board")}: ${plural(warns, "warning")})`;
  S.defects = [...new Set(cks.flatMap(c => c.stdout.split(/\r?\n/).map(l => (l.match(/^warn\s+(ISSUE TITLE NAMES A GRADE: #[\d?]+)/) || [])[1]).filter(Boolean)))];
  S.result = "ok";
}
/* The event unit-landed (plan/RULES.md §4, "The live view of a landing", and the unit-landed row), team-raised after the merge of a
   tracking issue's unit that has no board (a docs-only unit, marked complete at its seed), with --view, from the main checkout, naming no board: the
   standing rule's landed move on the tracking board's view copy, as a sub-issue's landed makes it (applyParent()): the unit landed with the plain fact of
   its landing as its summary, out of wip.current, wip.next the next unit in landing order or none, the chain's detail and one trail entry; and, at the
   tracking issue's last unit, the tracking board's own landing where the rules let it land (lastUnitLanding()). Facts { tracking: "docs/plans/<…>/<n>-<slug>",
   unit: <issue>, merge: <sha>, pr?: <n>, mergedAt?: <ISO time>, state?: "landed" }. It writes only the view copy and the live repository work board,
   never a tracked file. Raised again it changes nothing (result nothing), unless the board can land now that its impact is reconciled. A unit with a board
   of its own lands by its board's landed; unit-landed is refused for it until that has marked it, and then lands its tracking board only. */
async function unitLanded(now, req, facts) {
  const tf = typeof facts.tracking === "string" ? facts.tracking.replace(/\\/g, "/").replace(/\/+$/, "") : null, tfolder = tf && !/^docs\/plans\//.test(tf) ? `docs/plans/${tf}` : tf;
  if (!tfolder || !/^docs\/plans\/(.+\/)?\d+-[a-z0-9][a-z0-9-]*$/.test(tfolder) || tfolder.split("/").includes("..")) refuse(`unit-landed: facts.tracking ${JSON.stringify(facts.tracking || null)} is not docs/plans/[<parent>/]<issue>-<slug>, the tracking board's folder`);
  if (!Number.isInteger(facts.unit) || facts.unit < 1) refuse(`unit-landed: facts.unit ${JSON.stringify(facts.unit === undefined ? null : facts.unit)} is not the unit's issue number`);
  if (facts.state != null && facts.state !== "landed") refuse(`unit-landed: facts.state ${JSON.stringify(facts.state)}: unit-landed marks its unit landed (a seed marks it complete)`);
  const merge = typeof facts.merge === "string" && /^[0-9a-f]{7,40}$/.test(facts.merge) ? facts.merge : null;
  if (!merge) refuse(`unit-landed: facts.merge ${JSON.stringify(facts.merge === undefined ? null : facts.merge)} is not the merge commit's sha: a unit lands at its merge`);
  if (facts.pr != null && !(Number.isInteger(facts.pr) && facts.pr > 0)) refuse(`unit-landed: facts.pr ${JSON.stringify(facts.pr)} is not a pull request's number`);
  if (facts.mergedAt != null && !lib.isTime(facts.mergedAt)) refuse(`unit-landed: facts.mergedAt ${JSON.stringify(facts.mergedAt)} is not an ISO date-time`);
  const dir = path.join(ROOT, ...tfolder.split("/"));
  if (!fs.existsSync(path.join(dir, "plan.json"))) refuse(`unit-landed: ${tfolder} holds no plan.json: there is no tracking board to mark #${facts.unit} on`);
  try { lib.lockTree(ROOT, "apply-event.js unit-landed"); if (path.resolve(MAIN) !== path.resolve(ROOT)) lib.lockTree(MAIN, "apply-event.js unit-landed --view"); } catch (e) { refuse(e.message); }
  const text = fs.readFileSync(viewRead(dir), "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n"; let pp;
  try { pp = JSON.parse(text); } catch (e) { refuse(`${tfolder}/plan.json does not parse: ${e.message}`); }
  S.issue = pp.issue; S.board = tfolder;
  if (pp.kind !== "tracking") refuse(`unit-landed: ${tfolder} is #${pp.issue}'s issue board, not a tracking board`);
  if (req.github && pp.repo && req.github !== pp.repo) refuse(`unit-landed: the tracking board is ${pp.repo}'s, not ${req.github}'s`);
  const row = (pp.rows || []).find(r => r && r.unit && r.unit.issue === facts.unit);
  if (!row) refuse(`unit-landed: the tracking board #${pp.issue} has no unit row for #${facts.unit}`);
  const st = (row.asBuilt || {}).state || "pending", w = pp.wip || {};
  if (pp.status === "abandoned" || w.step === "cancelled") refuse(`unit-landed: the tracking board #${pp.issue} was cancelled: #${facts.unit} is not marked on it`);
  if (["dropped", "deferred"].includes(st) || lib.leftForLater(row)) refuse(`unit-landed: #${facts.unit}'s unit ${row.id} is ${["dropped", "deferred"].includes(st) ? st : "left for later"} on #${pp.issue}'s board: a unit outside the plan does not land on it`);
  const own = (() => { try { return fs.readdirSync(dir, { withFileTypes: true }).some(d => d.isDirectory() && d.name.startsWith(facts.unit + "-") && fs.existsSync(path.join(dir, d.name, "plan.json"))); } catch (e) { return false; } })();
  if (own && !lib.UNIT_LANDED.includes(st)) refuse(`unit-landed: #${facts.unit} has a board of its own: its landed (raised on its board with --view) lands its unit`);
  if (pp.status === "built" || w.step === "landed") { S.result = "nothing"; S.live = "untouched"; S.check = "nothing to check"; S.applied.push(`#${pp.issue} has landed already: nothing written`); return; }
  /* the unit's landing, as a sub-issue's asBuilt carries it: the merge, the pull request, the merge's time; and the branch it went into when that
     is not the default (plan/RULES.md §3, "The units' landings"): facts.into, else the one its Row records, else on the route line that line's
     branch, which every unit lands into (landedInto()) */
  ROUTE = lib.oneBranch(pp) ? { into: lib.lineInto(pp), parent: pp.issue } : null;
  const LI = landedInto(facts, row.asBuilt || {});
  const sub = { issue: facts.unit, asBuilt: { merge, ...(Number.isInteger(facts.pr) ? { pr: facts.pr } : {}), ...(facts.mergedAt ? { at: facts.mergedAt } : {}), ...(LI.into ? { into: LI.into } : {}) } };
  if (st === "pending") S.applied.push(`#${pp.issue}: ${row.id} was not marked complete: marked landed at its merge`);
  const P = applyParent(pp, sub, { kind: "landed", boardless: !own }, now);
  S.applied.push(...P.applied); S.enrich.push(...P.enrich);
  if (!P.applied.length) { S.result = "nothing"; S.live = "untouched"; S.check = "nothing to check"; S.applied.push(`#${facts.unit} is landed on #${pp.issue} already: nothing written`); return; }
  /* a view copy lives only while fresher than the board it stands for */
  { let tp = null; try { tp = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8")); } catch (e) { /* reported above */ }
    if (tp && !(String(lib.planStamp(P.plan)) > String(lib.planStamp(tp)))) WARNINGS.push(`VIEW COPY NOT FRESHER: the event's time ${now} is not after the board's own stamp ${lib.planStamp(tp)}, so the live view drops the copy: raise it with its real time`); }
  writeBoard(dir, P.plan, eol, S.enrich, `#${facts.unit}'s unit on #${pp.issue}`);
  /* the tracking board landed with this unit, and sits inside another: its unit landed there too (plan/RULES.md §3, "A sub-issue lands") */
  const above = P.plan.status === "built" && pp.status !== "built" ? landUpward(dir, P.plan, now) : [];
  const [ck, ...aks] = await Promise.all([dir, ...above].map(d => runCheck([lib.viewDirOf(d, MAIN), "--root", ROOT], ROOT)));
  if (ck.status !== 0) { S.check = `FAIL: ${failText([ck], 6)}`; throw new Error("check.js failed on the tracking board's view copy"); }
  if (aks.some(c => c.status !== 0)) { S.check = `FAIL (above the tracking board): ${failText(aks, 6)}`; throw new Error("check.js failed on the view copy of the tracking board above it"); }
  S.check = `pass (tracking board: ${plural((ck.stdout.match(/^warn/gm) || []).length, "warning")}${above.length ? `; above it: ${plural(aks.reduce((n, c) => n + (c.stdout.match(/^warn/gm) || []).length, 0), "warning")}` : ""})`;
  S.defects = [...new Set([ck, ...aks].flatMap(c => c.stdout.split(/\r?\n/).map(l => (l.match(/^warn\s+(ISSUE TITLE NAMES A GRADE: #[\d?]+)/) || [])[1]).filter(Boolean)))];
  if (flag("no-live")) S.live = "skipped (--no-live)";
  else {
    const liveDir = path.join(MAIN, "docs", "plans", ".live");
    ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(liveDir, f)));
    [...new Set([MAIN, ROOT])].forEach(t => ["index.js", "boards.js"].forEach(f => stage(path.join(t, "docs", "plans", ".live", f))));
    [...new Set([MAIN, ROOT])].forEach(soundsMade);
    const lv = await run(path.join(__dirname, "board.js"), ["--live", "--refresh-template", "--root", MAIN, ...(flag("no-gh") ? ["--no-gh"] : [])], MAIN);
    if (lv.status !== 0) throw new Error(`board.js --live failed: ${(lv.stderr || lv.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
    S.live = "regenerated docs/plans/.live/";
  }
  S.result = "ok";
}
/* The event backfill-start (plan/RULES.md §4, its row), team-raised on a tracking board laid
   after its units' runs started, never by a pipeline, never with --view, --arrived or --at: one unit's start recorded at its recorded time, as the standing
   rule records a unit's start at its sized (applyParent()), had the board existed then. Facts { unit: <issue>, at: <the unit's start, as its board records
   it, plan.sized> }; the request's folder is the tracking board. It writes, at that time: the unit in wip.current, wip.step implementation from it (a board
   laid not started, new.js --step none, keeps its own planning steps unrecorded; a step the board records is frozen at it), status building, wip.next the
   next unit in landing order, the chain's detail and the trail entry "#n started" on that day; where the unit's board in this tree has landed, its landing
   too, by the standing rule at its merge's time (the unit landed and out of wip.current, "#n landed", what the landing leaves named for a fill); and one
   notes.corrections entry, { what, when, backfill: { event, unit, at, landed? } }, that says the start was recorded after the fact. No wip.event and no
   event note of its own; wip.updated never moves back; the trail kept in date order. Refused, nothing written (exit 3, as a refused correction): a board
   that is no tracking board, has landed or was cancelled, or has no Row for the unit; a unit dropped, deferred, left for later or in progress already; a
   time missing, not a UTC ISO time, ahead of the clock, other than the start the unit's board in this tree records, or before any time the board records
   (its run's start, its last event, its step's start, a visit's or a wait's bound, a stretch, so an earlier unit's start too): the backfills come in the
   order the units started, before any later event. Raised again, its entry on record, a duplicate (main()). */
function backfillStart(orig, facts, T, dir) {
  let plan = JSON.parse(JSON.stringify(orig));
  const w0 = plan.wip = plan.wip && typeof plan.wip === "object" ? plan.wip : {}, applied = [], enrich = [], clock = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  if (plan.kind !== "tracking") refuse(`backfill-start: ${plan.folder || "the folder"} is #${plan.issue}'s issue board: a unit's start is backfilled on its tracking board`);
  if (["built", "abandoned"].includes(plan.status) || ["landed", "cancelled"].includes(w0.step)) refuse(`backfill-start: the tracking board #${plan.issue} has ${plan.status === "abandoned" || w0.step === "cancelled" ? "been cancelled" : "landed"}, and a closed board is kept as it closed`);
  if (!Number.isInteger(facts.unit) || facts.unit < 1) refuse(`backfill-start: facts.unit ${JSON.stringify(facts.unit === undefined ? null : facts.unit)} is not the unit's issue number`);
  const rows = Array.isArray(plan.rows) ? plan.rows : [], row = rows.find(r => r && r.unit && r.unit.issue === facts.unit);
  if (!row) refuse(`backfill-start: the tracking board #${plan.issue} has no unit row for #${facts.unit}`);
  const st = (row.asBuilt || {}).state || "pending", cell = row.id + ".built", cur = Array.isArray(w0.current) ? w0.current.map(String) : [];
  if (["dropped", "deferred"].includes(st) || lib.leftForLater(row)) refuse(`backfill-start: #${facts.unit}'s unit ${row.id} is ${["dropped", "deferred"].includes(st) ? st : "left for later"} on #${plan.issue}'s board: a unit outside the plan has no start to record`);
  if (cur.includes(cell)) refuse(`backfill-start: #${facts.unit} is in progress on #${plan.issue}'s board already: its start is recorded`);
  if (typeof facts.at !== "string" || !lib.isTime(facts.at) || !/Z$/.test(facts.at)) refuse(`backfill-start carries no facts.at, the unit's start as a UTC ISO time, as its board records it (plan.sized) (got ${JSON.stringify(facts.at === undefined ? null : facts.at)})`);
  if (Date.parse(T) > Date.parse(clock)) refuse(`backfill-start: facts.at ${T} is ahead of the clock (${clock}): a start is backfilled once it has happened`);
  /* the unit's own board in this tree, where it is: the start it records is the time, and its landing follows */
  const sub = lib.subIssuePlan(dir, row.unit);
  if (sub && lib.isTime(sub.sized) && Date.parse(sub.sized) !== Date.parse(T)) refuse(`backfill-start: #${facts.unit}'s board records its start at ${sub.sized}, not ${T}: a start is backfilled at its recorded time`);
  /* never before a time the board records: a backfill recorded after the fact never reorders the record */
  const times = [], at = (v, what) => { if (lib.isTime(v)) times.push([v, what]); };
  at(plan.sized, "its run's start (plan.sized)"); if (w0.event) at(w0.event.at, `its last event (${w0.event.name})`);
  if (w0.step) at(w0.since, `the start of its ${w0.step} step${w0.step === "implementation" ? " (an earlier unit's start)" : ""}`);
  Object.entries(w0.history && typeof w0.history === "object" ? w0.history : {}).forEach(([s, vs]) => (Array.isArray(vs) ? vs : []).forEach(v => { if (v) { at(v.since, `a visit of its ${s} step`); at(v.ended, `a visit of its ${s} step`); } }));
  (Array.isArray(w0.waits) ? w0.waits : []).forEach(v => { if (v) { at(v.since, "a wait on you"); at(v.ended, "a wait on you"); } });
  (Array.isArray(w0.outages) ? w0.outages : []).forEach(v => { if (v) { at(v.since, "a stretch when the run was not running"); at(v.ended, "a stretch when the run was not running"); } });
  const later = times.filter(([v]) => Date.parse(v) > Date.parse(T)).sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))[0];
  if (later) refuse(`backfill-start: #${facts.unit}'s start ${T} comes before ${later[1]} at ${later[0]}, which the board records: the backfills come in the order the units started, before any later event, on a tracking board laid not started (new.js --step none)`);
  /* the landing of a unit whose board in this tree has landed: at its merge's time, which the record must hold and which comes after its start */
  const SA = sub && (sub.status === "built" || ((sub.wip || {}).step === "landed")) ? (sub.asBuilt || {}) : null, sm = SA ? [SA.merge, SA.sha].find(s => typeof s === "string" && /^[0-9a-f]{7,40}$/.test(s)) : null;
  if (SA && (!sm || !lib.isTime(SA.at))) refuse(`backfill-start: #${facts.unit}'s board has landed, but ${sm ? "its merge's time (asBuilt.at)" : "its merge (asBuilt.merge)"} is not recorded there: its landing is recorded at its merge's time; record it on #${facts.unit}'s board first`);
  if (SA && Date.parse(SA.at) < Date.parse(T)) refuse(`backfill-start: #${facts.unit}'s board records its merge at ${SA.at}, before its start ${T}`);
  if (SA && Date.parse(SA.at) > Date.parse(clock)) refuse(`backfill-start: #${facts.unit}'s board records its merge at ${SA.at}, ahead of the clock`);
  const updated0 = w0.updated, trail0 = new Set(Array.isArray(plan.trail) ? plan.trail : []);
  /* the start, as the standing rule writes it at a unit's sized (applyParent()'s start), at T */
  const w = plan.wip;
  if (st === "pending") { w.current = [...cur.filter(a => /\.built$/.test(a) && rows.some(r => r && r.unit && r.id === a.split(".")[0])), cell]; applied.push(`#${plan.issue}: ${row.id} in progress from ${T}`); }
  /* the start's plain fact over a summary that still reads as at the unit's filing, as the standing rule writes it at a unit's sized; only where the
     unit's board in this tree tells what it is (lib.js unitIsTracking()): with no board here nothing tells, and it is kept */
  if (st === "pending" && lib.FILING_TIME.test(String((row.asBuilt || {}).summary || "").trim()) && lib.unitIsTracking(dir, row) !== null) {
    row.asBuilt = { ...(row.asBuilt || {}), summary: lib.startedSummary(facts.unit) }; applied.push(`#${plan.issue}: ${row.id}'s summary "${lib.startedSummary(facts.unit)}"`); }
  /* a unit that is itself a tracking issue then moves as its own board stands: pending again once its plan has landed, in progress from its first
     unit's start (lib.js trackingUnitMove(); plan/RULES.md §3, "A unit that is itself a tracking issue") */
  if (sub && sub.kind === "tracking") lib.trackingUnitMove(plan, row, sub).forEach(x => applied.push(`#${plan.issue}: ${x}`));
  if (w.step !== "implementation") {
    const was = w.step; w.step = "implementation"; w.since = T; applied.push(`#${plan.issue}: wip.step implementation from ${T}${was ? "" : " (its own steps before it laid not started: not recorded)"}`);
    if (was) lib.freezeSteps(orig, plan, "sized", T, null).forEach(x => applied.push(`#${plan.issue}: ${x}`));
  }
  if (plan.status === "planned") { plan.status = "building"; applied.push(`#${plan.issue}: status building`); }
  plan.trail = Array.isArray(plan.trail) ? plan.trail : [];
  const t0 = { date: T.slice(0, 10), column: "built", label: `#${facts.unit} started` };
  if (!plan.trail.some(x => x && x.date === t0.date && x.column === t0.column && x.label === t0.label)) { plan.trail.push(t0); applied.push(`#${plan.issue}: trail "#${facts.unit} started" on ${t0.date}`); }
  /* its landing, by the standing rule, at its merge's time (applyParent()'s landed, as the seeding records a landed sub-issue on its tracking board) */
  if (SA) { const P = applyParent(plan, sub, { kind: "landed" }, SA.at); plan = P.plan; applied.push(...P.applied.map(a => `${a} (at its merge, ${SA.at})`)); enrich.push(...P.enrich); }
  const W = plan.wip, nx = lib.nextUnit(plan), id = nx ? nx.id : null;
  if (W.next !== id) { W.next = id; applied.push(`#${plan.issue}: wip.next ${id}`); }
  const d = plan.status === "built" ? W.detail : chainDetail(plan); if (W.detail !== d) { W.detail = d; applied.push(`#${plan.issue}: wip.detail`); }
  /* the trail in date order: the entries written here go after the last entry of their day or before */
  const fresh = plan.trail.filter(x => !trail0.has(x)), old = plan.trail.filter(x => trail0.has(x));
  fresh.forEach(t => { const i = old.findIndex(o => o && typeof o.date === "string" && o.date > t.date); old.splice(i < 0 ? old.length : i, 0, t); });
  plan.trail = old;
  /* wip.updated never moves back: the board was written now */
  W.updated = [updated0, T, SA ? SA.at : null].filter(lib.isTime).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  plan.notes = plan.notes && typeof plan.notes === "object" && !Array.isArray(plan.notes) ? plan.notes : {};
  plan.notes.corrections = Array.isArray(plan.notes.corrections) ? plan.notes.corrections : [];
  plan.notes.corrections.push({ what: `#${facts.unit}'s start at ${T} recorded on ${clock.slice(0, 10)}, after the fact: this board was laid after the unit's run started${SA ? `; its landing at ${SA.at} (merge ${sm.slice(0, 7)}${Number.isInteger(SA.pr) ? `, PR #${SA.pr}` : ""}) recorded with it, as its own board records it` : ""}.`,
    when: clock.slice(0, 10), backfill: { event: "sized", unit: facts.unit, at: retimeStamp(T), ...(SA ? { landed: retimeStamp(SA.at) } : {}) } });
  applied.push(`#${plan.issue}: notes.corrections + the backfill of #${facts.unit}'s start`);
  return { plan, applied, enrich, parentOp: null };
}
/* A child process, as a promise of { status, signal, ms, stdout, stderr }; each one's whole output kept in CHILD_RUNS for keepFailure(). */
const CHILD_RUNS = [];
const run = (file, a, cwd) => new Promise(res => { const t0 = Date.now(), c = cp.spawn(process.execPath, [file, ...a], { cwd, windowsHide: true }); let o = "", e = "";
  const done = r => { CHILD_RUNS.push({ script: path.basename(file), args: a, cwd: cwd || null, ...r }); res(r); };
  c.stdout.on("data", d => { o += d; }); c.stderr.on("data", d => { e += d; }); c.on("close", (s, sig) => done({ status: s, signal: sig || null, ms: Date.now() - t0, stdout: o, stderr: e })); c.on("error", x => done({ status: 1, signal: null, ms: Date.now() - t0, stdout: o, stderr: String(x) })); });
/* A board check whose child died in a crash of the Node process itself is rerun once (plan/RULES.md §4, "The foundation", "A failure falls back
   cleanly"): a crash is an exit code of 0xC0000005 (an access violation), 0xC0000409 (a fail-fast), 0x80000003 (the runtime's fatal error) or 139 (a
   segmentation fault as a shell reports it), a fatal signal (SIGSEGV, SIGABRT, SIGBUS, SIGILL, SIGFPE), or no exit code and no signal at all, each
   with no result from the check (no ok, warn or FAIL line and no closing line on its output). Nothing else is a crash: a check that printed its
   result, an exit 1 with a JavaScript error, a spawn error, a kill (SIGTERM, SIGKILL, SIGINT). The rerun's result stands, and the summary's
   warnings name the crash and the rerun (CHECK RERUN). */
const CHECK_JS = path.join(__dirname, "check.js");
const CRASH_CODES = new Set([0xC0000005, 0xC0000409, 0x80000003, 139]), CRASH_SIGNALS = new Set(["SIGSEGV", "SIGABRT", "SIGBUS", "SIGILL", "SIGFPE"]);
const checkSaid = out => /^(?:ok|warn|FAIL)\s|^all checks pass\s*$|^\d+ failures?\s*$/m.test(String(out || ""));
const crashed = c => !!c && !checkSaid(c.stdout) && (c.status == null ? (c.signal == null || CRASH_SIGNALS.has(c.signal)) : Number.isInteger(c.status) && CRASH_CODES.has(c.status >>> 0));
const crashText = c => `${c.status == null ? (c.signal ? `signal ${c.signal}` : "no exit code") : `exit ${c.status >>> 0}${(c.status >>> 0) > 255 ? ` (0x${(c.status >>> 0).toString(16).toUpperCase()})` : ""}`}, no result`;
/* Under the verification alone (DASHBOARDS_VERIFY=1 and DASHBOARDS_VERIFY_CHECK_CRASH, a JSON { times, status, signal, stdout }): a stand-in for a
   crashing child, the first `times` board checks of this run ending so without running. No request or fact reaches it. */
let CRASH_LEFT = null;
function crashStandIn() {
  if (process.env.DASHBOARDS_VERIFY !== "1" || !process.env.DASHBOARDS_VERIFY_CHECK_CRASH) return null;
  let o; try { o = JSON.parse(process.env.DASHBOARDS_VERIFY_CHECK_CRASH); } catch (e) { return null; }
  if (CRASH_LEFT == null) CRASH_LEFT = Number.isInteger(o && o.times) ? o.times : 1;
  if (CRASH_LEFT <= 0) return null;
  CRASH_LEFT--;
  return { status: o.status === undefined ? null : o.status, signal: o.signal || null, ms: 0, stdout: typeof o.stdout === "string" ? o.stdout : "", stderr: "" };
}
const checkOnce = (a, cwd) => { const s = crashStandIn(); if (!s) return run(CHECK_JS, a, cwd); CHILD_RUNS.push({ script: "check.js (the verification's stand-in)", args: a, cwd: cwd || null, ...s }); return Promise.resolve(s); };
const runCheck = (a, cwd) => checkOnce(a, cwd).then(c => {
  if (!crashed(c)) return c;
  return checkOnce(a, cwd).then(r => {
    const where = ROOT && !path.relative(ROOT, path.resolve(a[0])).startsWith("..") ? path.relative(ROOT, path.resolve(a[0])).split(path.sep).join("/") || "." : a[0];
    WARNINGS.push(`CHECK RERUN: check.js on ${where} ended in a crash (${crashText(c)}) and was rerun once: ${r.status === 0 ? "the rerun passed" : crashed(r) ? `the rerun crashed too (${crashText(r)})` : "the rerun failed"}`);
    return { ...r, rerunAfter: crashText(c) };
  });
});
/* the line of a child's stderr that says what went wrong: an uncaught error's message, not the location Node prints first */
const errLine = t => { const L = String(t || "").trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean); return L.find(l => /^([A-Z]\w*Error|Error)\b|^[A-Z]{2,}\w*:/.test(l)) || L[0] || ""; };
/* how a child ended that printed nothing to say why: its signal, or its exit code, a Windows status (a crash, 0xC0000005 an access violation)
   also in hex, with the time it ran */
const exitText = c => `${c.script || "the child"} ${c.signal ?`ended by ${c.signal}` : `exited ${c.status}${c.status > 255 ? ` (0x${(c.status >>> 0).toString(16).toUpperCase()})` : ""}`} after ${c.ms} ms with no output`;
/* why the checks failed, for the summary's check field: the FAIL lines (at most n), else the first failed check's error line, else how it
   ended, so a check that crashed and printed nothing is named as a crash, never an empty "FAIL: " */
const failText = (cks, n) => { const bad = cks.filter(c => c.status !== 0), f = bad.flatMap(c => c.stdout.split(/\r?\n/).filter(l => /^FAIL/.test(l))).slice(0, n);
  /* a check rerun after a crash (runCheck()) says so */
  const re = bad.find(c => c.rerunAfter), after = re ? ` (rerun once after a crash, ${re.rerunAfter})` : "";
  return (f.length ? f.join(" | ") : bad.length ? errLine(bad[0].stderr) || exitText({ script: "check.js", ...bad[0] }) : "") + after; };
/* Under the verification (DASHBOARDS_VERIFY_FAILURES, which verify/scratch.js sets to its scratch's failures/ folder): a failed event that is no
   refusal keeps, before the rollback puts the files back, what tells why it failed: the command and its request, the summary with the error's
   stack, every child's whole output (check.js's FAIL lines in full, a crash's stack), and every file the event wrote as it would have stood.
   Outside the verification nothing is kept. Never fails the event's own report. */
function keepFailure(e) {
  const base = process.env.DASHBOARDS_VERIFY_FAILURES; if (!base || e instanceof Refusal) return null;
  try {
    const rq = opt("event") || "request", tag = `${path.basename(path.dirname(path.resolve(rq)))}-${path.basename(rq, ".json")}`.replace(/[^\w.-]+/g, "_");
    fs.mkdirSync(base, { recursive: true }); const d = fs.mkdtempSync(path.join(base, `apply-event-${tag}-`));
    let request = null; try { request = fs.readFileSync(path.resolve(rq), "utf8"); } catch (x) { /* unread */ }
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^DASHBOARDS_|^(TEMP|TMP|TMPDIR)$/.test(k)));
    fs.writeFileSync(path.join(d, "command.json"), JSON.stringify({ argv: [process.execPath, ...process.argv.slice(1)], cwd: process.cwd(), env, request }, null, 2) + "\n");
    fs.writeFileSync(path.join(d, "summary.json"), JSON.stringify({ ...S, stack: String(e && e.stack || e) }, null, 2) + "\n");
    fs.writeFileSync(path.join(d, "children.txt"), CHILD_RUNS.map(c => `=== node ${c.script} ${c.args.join(" ")} (cwd ${c.cwd}) → exit ${c.status}${c.status > 255 ? ` (0x${(c.status >>> 0).toString(16).toUpperCase()})` : ""}${c.signal ? `, signal ${c.signal}` : ""}, ${c.ms} ms\n--- stdout\n${c.stdout}\n--- stderr\n${c.stderr}\n`).join("\n") || "no child ran\n");
    for (const [file] of staged) {
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
      const rel = ROOT && !path.relative(ROOT, file).startsWith("..") ? path.join("tree", path.relative(ROOT, file)) : path.join("outside", file.replace(/^([A-Za-z]):/, "$1").replace(/^[\\/]+/, ""));
      fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.copyFileSync(file, path.join(d, rel));
    }
    return d;
  } catch (x) { return null; }
}

let DIR = null, ROOT = null, MAIN = null, LAY_HINT = null, EV = null, NO_FILL = null, CORRECTION = null;
/* A correction the script refuses is a refusal, not a failure (plan/RULES.md §4, "A refused correction is no failure"; PROTOCOL.md,
   the plan-board facts; the admin team's brief, the plan-board row): a retime or a reword whose request the rules refuse writes nothing, and the
   team replies rejected with the refusal as its reason, raising nothing again and asking no fix. So it is reported apart: apply-event: refused, the
   reason on the refused line (in --json, the refused field), enrich: no, and exit 3. A failure (exit 1) stays a failure: something the script
   could not do, for the presenter to fix. */
const CORRECTION_REFUSED = "a refused correction writes nothing, and no fill writes it: the refusal is the reason of the rejected reply";
/* On the route line (plan/RULES.md §3, "The units' own runs"; §4, the landing, merge and landed rows) a land the line does not give (the tracking
   board's own landing or merge before every unit has landed into its branch, a plan merge's landed) is refused the same way: exit 3, nothing written, the
   refusal the reason of the rejected reply. lineRefuse() marks it so. */
let LINE_REFUSED = false;
const LINE_REFUSED_WHY = "a land the route line does not give writes nothing, and no fill writes it: the refusal is the reason of the rejected reply";
const lineRefuse = m => { LINE_REFUSED = true; refuse(m); };
/* the parent tracking board's route line as a sub-issue's landed reads it (main(), before the event applies), or null: { into, parent } */
let ROUTE = null;
/* why a plan-accepted's facts.verdicts were not written, when the board's check failed with them and the event was applied without them
   (plan/RULES.md §4, "The verdicts at plan acceptance": never a failed event) */
let VERDICTS_DROPPED = null;
const VIEWING = flag("view");
/* the board's data where --view reads it: its view copy when one is fresher than the tracked board, else the tracked plan.json */
const HELD = new Set();
const viewRead = dir => { const v = VIEWING ? lib.viewOf(dir, MAIN) : null; return v && (v.fresh || HELD.has(path.resolve(dir))) ? path.join(v.dir, "plan.json") : path.join(dir, "plan.json"); };
/* --repo takes the GitHub slug, owner/repo; a path to the repository's main checkout is accepted too and read as --main (the
   protocol's "repo" field is that path, its "github" field the slug). Anything else is a usage error. */
const REPO_ARG = opt("repo"), REPO_SLUG = REPO_ARG && /^[\w.-]+\/[\w.-]+$/.test(REPO_ARG) && !fs.existsSync(path.resolve(REPO_ARG)) ? REPO_ARG : null;
const REPO_PATH = REPO_ARG && !REPO_SLUG && fs.existsSync(REPO_ARG) && fs.statSync(REPO_ARG).isDirectory() ? REPO_ARG : null;
if (REPO_ARG && !REPO_SLUG && !REPO_PATH) { console.error(`${USAGE}\n(--repo takes the GitHub slug owner/repo, e.g. SpartanLaboratories/WebTools, or the path of the repository's main checkout; got ${JSON.stringify(REPO_ARG)})`); process.exit(2); }
if (REPO_PATH && opt("main") && path.resolve(opt("main")) !== path.resolve(REPO_PATH)) { console.error(`${USAGE}\n(--repo ${REPO_PATH} is a path, read as the main checkout, but --main names another: ${opt("main")})`); process.exit(2); }
/* The foundation of a sized on a folder with no board (plan/RULES.md §4, "The foundation"): built in memory, not started, for the event to
   start in place, as a board laid before its run is. Each text from the first source that tells it: the event, the issue on the tracker, the
   parent's unit row, the registry, the folder's own name; every text but the issue's title (quoted verbatim, §4) as any fact's, its
   sizing and its internal names reworded, or left out for the next source. What only the documents can tell reads as being written, in
   the function's closing sentence and, from plan.foundation, on the board's columns. A fact the check requires and nothing tells (the repository, the baseline) refuses: the event falls
   back whole. Returns { plan, applied, enrich }. */
const gitAt = (...a) => { const r = cp.spawnSync("git", ["-C", ROOT, ...a], { encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
function cleanText(v) {
  if (typeof v !== "string" || !v.trim()) return null;
  let s = nameTestLevels(v.replace(/\s+/g, " ").trim()).text;
  if (levelRefs(s).length) { s = scrubLevels(s, { scope: "issue" }); if (!s || levelRefs(s).length) return null; }
  s = scrubWaits(s);
  if (nameRefs(s).length) { const n = scrubNames(s); if (n.left.some(unambiguous)) return null; s = n.text; }
  /* a template placeholder is never laid; one inside a code span is quoted text, as check.js placeholders() reads it */
  return /<(issue|slug|YYYY-MM-DD|sha|owner\/name)\b/.test(s.replace(/`[^`\n]*`/g, " ")) || /^<[^>]*>$/.test(s) ? null : s;
}
function layFoundation(req, facts, folder, now) {
  const name = path.basename(DIR), issue = parseInt(name, 10), applied = [], enrich = [];
  if (req.issue != null && req.issue !== issue) refuse(`the request names issue #${req.issue}, the folder is #${issue}'s`);
  const tplPlan = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "..", "templates", "work", "plan.json"), "utf8"));
  let reg = null; try { reg = lib.registry(ROOT); } catch (e) { enrich.push(`docs/dashboards/systems.json does not parse (${e.message}): the systems are laid as the event names them`); }
  /* the repository */
  const inGit = fs.existsSync(path.join(ROOT, ".git"));
  const remote = () => { const u = inGit ? gitAt("remote", "get-url", "origin") : null, m = u && u.match(/[:/]([^/:]+\/[^/]+?)(\.git)?$/); return m ? m[1] : null; };
  const repo = REPO_SLUG || req.github || (reg && reg.reg.repo) || remote();
  if (!repo) refuse("the foundation names no repository: the request has no github, the registry no repo, the checkout no origin");
  /* the baseline: the event's sha (a string, or {ref, sha, date}), else the tree's HEAD; its date the commit's, else the event's */
  const g0 = facts.baseline != null ? facts.baseline : req.baseline, gb = g0 && typeof g0 === "object" ? g0 : { sha: g0 };
  const isSha = v => typeof v === "string" && /^[0-9a-f]{7,40}$/.test(v), isDay = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const sha = isSha(gb.sha) ? gb.sha : inGit ? gitAt("rev-parse", "--short", "HEAD") : null;
  if (!isSha(sha)) refuse(`the foundation has no baseline: the event names no sha (facts.baseline: ${JSON.stringify(g0 == null ? null : g0)}) and ${ROOT} tells none`);
  const shaDay = inGit ? gitAt("show", "-s", "--format=%cs", sha) : null;
  const originHead = inGit ? gitAt("symbolic-ref", "--short", "refs/remotes/origin/HEAD") : null;
  const ref = typeof gb.ref === "string" && gb.ref.trim() ? gb.ref.trim() : originHead ? originHead.replace(/^origin\//, "") : inGit && gitAt("rev-parse", "--verify", "--quiet", "refs/heads/main") ? "main" : "master";
  /* the parent, from the event, else the folder the issue sits in: a tracking board's (or a folder with no board yet), its parent; another
     issue's board holds a fix of its work or a folded-in issue, which the event or a fill names */
  const up = path.dirname(DIR), upNum = parseInt(path.basename(up), 10) || null, inPlans = path.relative(path.join(ROOT, "docs", "plans"), up) !== "" && !path.relative(path.join(ROOT, "docs", "plans"), up).startsWith("..");
  let upPlan = null; try { upPlan = JSON.parse(fs.readFileSync(path.join(up, "plan.json"), "utf8")); } catch (e) { /* no board there, or none readable */ }
  const num = v => { const n = typeof v === "string" ? parseInt(v.replace(/^#/, ""), 10) : v; return Number.isInteger(n) && n > 0 ? n : null; };
  const said = num(facts.parent != null ? facts.parent : req.parent), fix = num(facts.fixOf != null ? facts.fixOf : req.fixOf);
  const within = upPlan && upPlan.issue === upNum && upPlan.kind !== "tracking" ? upNum : null;
  const parentN = said || (inPlans && upNum && !within && !fix ? upNum : null);
  if (within && !said && !fix) enrich.push(`#${issue} sits inside #${within}'s folder, and #${within} is no tracking issue: its parent and any fixOf are the presenter's to record`);
  const row = upPlan && parentN && upPlan.issue === parentN ? (upPlan.rows || []).find(r => r && r.unit && r.unit.issue === issue) || null : null, unit = row ? row.unit : null;
  /* the sizing, read for the kind and the steps line and never kept on the board (levels.js): the request's own size field, the same field in its facts, an older unit
     row's level, else the team's local state */
  const lv = [req.grade, facts.grade, unit && unit.level, lib.localLevel(repo, issue)].find(v => [1, 2, 3, 4].includes(v)), level = lv != null ? lv : null;
  const kind = facts.kind === "tracking" || facts.kind === "issue" ? facts.kind : level === 4 || facts.step === "architecture" ? "tracking" : "issue";
  /* the systems: the event's slugs, else the unit row's. A slug the registry does not know yields to the parent's unit row's system where the
     registry knows that one (WebTools #66: the run sent webtools-http-response-cache, the registry and the unit row say webtools-http-cache),
     with a warning; else it falls back to itself, in the neutral colour (lib.js systemEntry()): the check warns on it, and it is named here,
     for a fill to map it */
  const saidSlugs = (Array.isArray(facts.systems) ? facts.systems : typeof facts.systems === "string" ? [facts.systems] : row && row.system ? [row.system] : []).filter(s => typeof s === "string" && s.trim()).map(s => s.trim());
  const knownSlug = s => !!(reg && reg.info(s)), rowSlug = row && typeof row.system === "string" && knownSlug(row.system) ? row.system : null, yielded = rowSlug ? [...new Set(saidSlugs.filter(s => !knownSlug(s)))] : [];
  if (yielded.length) { WARNINGS.push(`SYSTEM UNKNOWN: ${yielded.map(s => JSON.stringify(s)).join(", ")} ${yielded.length === 1 ? "is" : "are"} not in docs/dashboards/systems.json: the parent's unit row's ${JSON.stringify(rowSlug)} laid instead`); applied.push(`systems: ${yielded.join(", ")} yielded to the unit row's ${rowSlug}`); }
  const slugs = [...new Set(saidSlugs.map(s => yielded.includes(s) ? rowSlug : s))];
  const systems = slugs.map(s => lib.systemEntry(reg, s)), unknown = slugs.filter(s => !(reg && reg.info(s)));
  if (unknown.length) { WARNINGS.push(`SYSTEM UNKNOWN: ${unknown.map(s => JSON.stringify(s)).join(", ")} ${unknown.length === 1 ? "is" : "are"} not in docs/dashboards/systems.json: laid as named, in the neutral colour, with no board`); enrich.push(`facts.systems names ${unknown.join(", ")}, which the registry does not know: laid as named, in the neutral colour, with no board; the presenter maps ${unknown.length === 1 ? "it" : "them"} to the registry's slug`); }
  /* the texts */
  const wantIssue = !cleanText(facts.function) || !(typeof facts.issueTitle === "string" && facts.issueTitle.trim());
  const G = wantIssue && !flag("no-gh") ? lib.ghIssue(repo, issue) : {};
  const shortName = name.slice(String(issue).length + 1).replace(/-/g, " "), fromSlug = shortName.charAt(0).toUpperCase() + shortName.slice(1);
  const title = cleanText(facts.title) || cleanText(row && row.name) || fromSlug;
  /* the issue's title is quoted verbatim, whatever it says (a sizing in it is a defect in the issue, which check.js flags) */
  const issueTitle = [facts.issueTitle, G.title, unit && unit.title].find(v => typeof v === "string" && v.trim()) || null;
  const given = cleanText(facts.function);
  const unitWords = unit ? `${title}, unit ${unit.n != null ? unit.n + " " : ""}of #${parentN}.` : null;
  const body = cleanText(lib.firstParagraph(G.body)), gap = row && row.gap ? cleanText(row.gap.summary) : null;
  const sys = !body && !gap && slugs.length && reg ? (reg.reg.systems || []).find(s => s.slug === slugs[0] && typeof s.function === "string") : null, sysWords = sys ? cleanText(`${sys.name}: ${sys.function}`) : null;
  const standIn = [body ? null : unitWords, body, gap, sysWords, !body && !unitWords && !gap && !sysWords ? (issueTitle && cleanText(issueTitle) ? `${cleanText(issueTitle).replace(/[.:;,]+$/, "")}.` : `Issue #${issue}, ${shortName}.`) : null, "What this run does is being written from the documents."].filter(Boolean).join(" ");
  const fn = given || standIn;
  const parent = parentN ? { issue: parentN, board: null } : null;
  const plan = lib.foundationPlan(tplPlan, { repo, issue, name, rel: folder, kind, level, title, issueTitle, function: fn, parent, fixOf: fix ? { issue: fix, board: null } : null, step: null, now,
    baseline: { ref, sha, date: isDay(gb.date) ? gb.date : isDay(shaDay) ? shaDay : now.slice(0, 10) }, systems });
  const sop = parent && kind !== "tracking" && upPlan && upPlan.issue === parentN && upPlan.kind === "tracking" && ((upPlan.milestones || []).some(m => m && m.column === "considered") || (upPlan.rows || []).some(r => r && r.unit));
  plan.foundation = { at: now, ...(given ? {} : { function: fn }), ...(sop ? { considered: true } : {}) };
  applied.push(`foundation laid: title from ${cleanText(facts.title) ? "the event" : cleanText(row && row.name) ? "the parent's unit row" : "the folder's name"}, the issue's title from ${!issueTitle ? "nothing yet" : issueTitle === facts.issueTitle ? "the event" : issueTitle === G.title ? "the tracker" : "the parent's unit row"}, the function ${given ? "from the event" : `a stand-in from ${[body ? "the tracker" : null, !body && unitWords ? "the parent's unit row" : null, gap ? "the unit row's gap" : null, sysWords ? "the registry" : null].filter(Boolean).join(" and ") || "the folder's name"}`}`);
  return { plan, applied, enrich };
}
/* A reword in a tracking board's mirror of a unit's run (main()): every string under holder[key] that the reworded board's wip no longer holds and
   that holds the passage takes the board's own string where one of the same place exists, else the passage taken out as the board took it.
   Simplest and exact: the mirror is a copy of the board's run, so each mirrored string holding the passage is replaced by the board's string
   at the same path when there is one. Returns how many strings it changed. */
function rewordStrings(holder, key, from, wip) {
  let n = 0;
  const at = (o, p) => p.reduce((x, k) => (x == null ? undefined : x[k]), o);
  const walk = (o, k, p) => { const v = o[k];
    if (typeof v === "string") { if (v.includes(from)) { const b = at(wip, p); if (typeof b === "string" && !b.includes(from)) { o[k] = b; n++; } } }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(v, i, [...p, i]));
    else if (v && typeof v === "object") Object.keys(v).forEach(j => walk(v, j, [...p, j])); };
  walk(holder, key, []);
  return n;
}
/* whether a mirror still holds one of the texts a reword changed, whole, as it read before (another event's text holding the same passage is not the reword's) */
function mirrorHolds(v, was) { return typeof v === "string" ? was.has(v) : Array.isArray(v) ? v.some(x => mirrorHolds(x, was)) : v && typeof v === "object" ? Object.keys(v).some(k => mirrorHolds(v[k], was)) : false; }
/* The event's time held to its arrival (plan/RULES.md §4, "The event's time"): with --arrived, a facts.at that is missing, or further than
   ARRIVAL_TOLERANCE_S from the arrival time, is replaced by the arrival time, in the facts every path below reads, and the summary's arrival
   line says so; one within it is kept, with no line. A facts.at that is no ISO time is left for the refusal that names it; --at still wins.
   Without --arrived (team-raised events, backfills) nothing changes. */
let LATE_SENT = null;
/* A run's event delivered late (plan/RULES.md §4, "A late delivery"): sent (its own facts.at) more than ARRIVAL_TOLERANCE_S before it
   arrived and before the board's last event, and taking the board back were it applied, so the board already holds a newer state than
   the one it reports. It writes nothing: no stage, step, status, detail, trail entry or time is taken back, and nothing it carries is
   merged into the newer state. The summary's arrival line says so (it reaches the run's reply), and a warning names what it would have
   taken back and what it carries that the board does not hold, for the team to judge. Returns whether it is one. A correction (retime,
   reword, backfill-start, steps-line) and a late update are not. */
function lateDelivery(orig, ev, facts, req) {
  if (!RUN_SENT || !LATE_SENT || CORRECTION || ev === "late-update") return false;
  const E0 = (orig.wip || {}).event || {};
  if (!lib.isTime(E0.at) || !(Date.parse(LATE_SENT) < Date.parse(E0.at))) return false;
  /* its age alone does not make it one: a time sent rounded or guessed reads as old too. Applied in memory at its own time, it is a late
     delivery only where it would take the board back: a stage (implementation or plan) to an earlier state, or the step to an earlier one.
     One that takes nothing back is applied as before, its facts.at replaced by the arrival. */
  const w0 = WARNINGS.length, o0 = new Set(OPEN_HELD), T = applyEvent(orig, ev, facts, req, LATE_SENT);
  WARNINGS.splice(w0); OPEN_HELD.clear(); o0.forEach(x => OPEN_HELD.add(x));
  const W = orig.wip || {}, W1 = (T.plan || {}).wip || {}, rank = s => SSTATES.length - 1 - SSTATES.indexOf(s), back = [];
  const cmp = (have, now, what) => (Array.isArray(have) ? have : []).forEach(h => { if (!h || typeof h.id !== "string" || !SSTATES.includes(h.state)) return;
    const x = (Array.isArray(now) ? now : []).find(y => y && y.id === h.id); if (x && SSTATES.includes(x.state) && rank(x.state) < rank(h.state)) back.push(`${what}${h.id} ${h.state} → ${x.state}`); });
  cmp(W.stages, W1.stages, ""); cmp((W.plan || {}).stages, (W1.plan || {}).stages, "plan stage ");
  const seq = STEPS.slice(0, STEPS.indexOf("landed") + 1), s0 = seq.indexOf(W.step), s1 = seq.indexOf(W1.step);
  if (s0 >= 0 && s1 >= 0 && s1 < s0) back.push(`step ${W.step} → ${W1.step}`);
  if (!back.length) return false;
  const arrived = new Date(ARRIVED).toISOString().replace(/\.\d+Z$/, "Z");
  S.result = "late"; S.live = "untouched"; S.check = "nothing to check";
  S.arrival = `delivered late: facts.at ${LATE_SENT} kept as its age, arrived ${arrived}, older than the board's last event (${E0.name}, ${E0.at}): nothing written, the board's newer state kept`;
  S.applied.push(`${ev} at ${LATE_SENT} is older than ${E0.name} at ${E0.at} and would take the board back: nothing written`);
  const parts = [`it would have taken back ${back.join(", ")}`, ...carriedAhead(W, facts)];
  S.warnings.push(`LATE EVENT: ${ev} sent at ${LATE_SENT} arrived at ${arrived}, after ${E0.name} at ${E0.at}; nothing written; ${parts.join("; ")}`);
  return true;
}
/* What a report the board does not take carries that the board does not hold (lateDelivery(), staleReport()): named, never merged, as an
   older report's fact has no place in a newer state without the later events' say. */
function carriedAhead(W, facts) {
  const rank = s => SSTATES.length - 1 - SSTATES.indexOf(s), have = Array.isArray(W.stages) ? W.stages : [], ahead = [];
  (Array.isArray(facts.stages) ? facts.stages : []).forEach(s => { if (!s || typeof s.id !== "string") return; const h = have.find(x => x && x.id === s.id);
    if (!h) ahead.push(`${s.id} (not on the board)`); else if (SSTATES.includes(s.state) && SSTATES.includes(h.state) && rank(s.state) > rank(h.state)) ahead.push(`${s.id} ${h.state} → ${s.state}`); });
  const known = new Set((Array.isArray(W.open) ? W.open : []).map(x => x && x.text)), newOpen = (Array.isArray(facts.open) ? facts.open : []).filter(x => x && typeof x.text === "string" && !known.has(x.text)).map(x => JSON.stringify(x.text.slice(0, 40)));
  return [...(ahead.length ? [`it carries stage states the board does not hold: ${ahead.join(", ")}`] : []), ...(newOpen.length ? [`open points the board does not hold: ${newOpen.join(", ")}`] : [])];
}
/* A run's report that would take the board back, whatever its time (plan/RULES.md §4, "A stale report"; the resent form of a
   stale stage report: a stage report sent again with the stage states as they stood, its facts.at fresh, reopened a later stage and lost its end, its report
   and its result). Applied in memory at the time it would be applied, it takes the board back where it moves an implementation stage to an
   earlier state, the step to an earlier one on the board's steps line (qa and remediation, the review loop, one place on it), or a Quality
   Review with its verdict back to running. Each such move needs a way back the rules give, one the event itself says:
   - a stage: branch-cut laying the build's stages on a board not yet at its implementation step, or out of a stop (a re-plan after an
     escalation); a remediation's report, while the board holds that remediation, reopening a stage whose record lies before the remediation
     began (the Quality Review's verdict that opened it: KotlinBottools #24, the revised plan's stages run again), never one it moved since; a
     report after the run's own check stage failed, the last stage the board records done, or with the report that closes it failed;
   - the step: an event that takes the board out of a stop (halted or escalated: the escalation's re-sizing, a resume), a resumed, a
     Quality Review's returned verdict naming the step it sends the run to, a research event while the board stands at its plan or
     architecture step (the research between two of its visits), and a sized while the board records no event but a sized (a corrected
     sizing);
   - a Quality Review: none, a new review being a new pass.
   One with a move no way back gives is stale: it writes nothing, result "stale", enrich no; the summary's applied line and a STALE REPORT
   warning name what it would have taken back and what it carries that the board does not hold, for the team to judge. Not read here: a
   team-raised event (no --arrived: a repair's replay is applied as sent), a correction, a plan-stage and a plan or architecture stage's
   late-update (their ways back are their own, plan/RULES.md §3, "Going back": a move back by none of them is recorded and warned on,
   PLAN STAGE ORDER), and a step-complete, which moves nothing back. Returns whether it is one. */
const RESEARCH_EVENTS = ["research-planning", "research-started", "research-returned", "verification-started"];
function staleReport(orig, ev, facts, req, at) {
  if (!RUN_SENT || CORRECTION || ["plan-stage", "step-complete"].includes(ev)) return false;
  if (ev === "late-update" && !(typeof facts.event === "string" && facts.event.trim() === "implementation-stage")) return false;
  const w0 = WARNINGS.length, o0 = new Set(OPEN_HELD), j0 = OPEN_JOBS.length, u0 = S.unfinished;
  const restore = () => { WARNINGS.splice(w0); OPEN_HELD.clear(); o0.forEach(x => OPEN_HELD.add(x)); OPEN_JOBS.splice(j0); S.unfinished = u0; };
  /* one the rules refuse is refused by its own application, below, as ever */
  let T; try { T = applyEvent(orig, ev, facts, req, at); } catch (e) { restore(); if (e instanceof Refusal) return false; throw e; }
  restore();
  if (T.nothing || T.unchanged) return false;
  const W = orig.wip || {}, W1 = (T.plan || {}).wip || {}, rank = s => SSTATES.length - 1 - SSTATES.indexOf(s), stop = s => s === "halted" || s === "escalated";
  const stages0 = Array.isArray(W.stages) ? W.stages.filter(x => x && typeof x === "object") : [], stages1 = Array.isArray(W1.stages) ? W1.stages.filter(x => x && typeof x === "object") : [];
  const from = stop(W.step) ? W.resume : W.step, to = stop(W1.step) ? W1.resume : W1.step;
  const line = Array.isArray(W.steps) && W.steps.length ? W.steps : STEPS, place = s => line.indexOf(s === "remediation" && line.includes("qa") ? "qa" : s);
  const back = [];
  /* the implementation stages */
  const moved = stages0.map(h => { const x = stages1.find(y => y.id === h.id); return SSTATES.includes(h.state) && x && SSTATES.includes(x.state) && rank(x.state) < rank(h.state) ? { h, x } : null; }).filter(Boolean);
  if (moved.length) {
    let way = null;
    if (ev === "branch-cut" && (place(from) < place("implementation") || !from || stop(W.step))) way = "branch-cut";
    if (!way && ev === "implementation-stage" && to === "remediation" && (facts.remediation || from === "remediation")) {
      const pass = facts.remediation && Number.isInteger(facts.remediation.pass) ? facts.remediation.pass : (W.remediation || {}).pass;
      const qp = (Array.isArray(W.qa) ? W.qa : []).find(p => p && p.pass === pass && p.verdict === "changes-requested"), began = qp && lib.isTime(qp.at) ? Date.parse(qp.at) : null;
      const since = m => [m.h.finished, m.h.started].filter(t => lib.isTime(t)).map(Date.parse);
      if (began == null || moved.every(m => since(m).every(t => t < began))) way = "remediation";
    }
    if (!way && ["implementation-stage", "late-update"].includes(ev)) {
      const failed = x => x && x.kind === "check" && x.state === "done" && x.result === "failed";
      const lastDone = stages0.map(x => x.state).lastIndexOf("done");
      if ((lastDone >= 0 && failed(stages0[lastDone])) || stages1.some(x => failed(x) && !failed(stages0.find(y => y.id === x.id)))) way = "failed check";
    }
    if (!way) back.push(...moved.map(m => `${m.h.id} ${m.h.state} → ${m.x.state}`));
  }
  /* the step */
  if (place(from) >= 0 && place(to) >= 0 && place(to) < place(from)) {
    const verdict = ev === "qa-pass" && facts.qa ? qaVerdict(facts.qa.verdict) : null;
    const way = stop(W.step) || ev === "resumed" || (verdict && verdict !== "running") || (RESEARCH_EVENTS.includes(ev) && ["plan", "architecture"].includes(from))
      || (ev === "sized" && (!W.event || W.event.name === "sized"));
    if (!way) back.push(`step ${from} → ${to}`);
  }
  /* a Quality Review back to running */
  (Array.isArray(W.qa) ? W.qa : []).forEach(p => { if (!p || !["approved", "changes-requested"].includes(p.verdict)) return;
    const q = (Array.isArray(W1.qa) ? W1.qa : []).find(y => y && y.pass === p.pass); if (q && q.verdict === "running") back.push(`${lib.passName(p.pass)} ${p.verdict} → running`); });
  if (!back.length) return false;
  const E0 = W.event || {}, last = E0.name && lib.isTime(E0.at) ? `, after the board's last event (${E0.name}, ${E0.at})` : "";
  S.result = "stale"; S.live = "untouched"; S.check = "nothing to check";
  S.applied.push(`${ev} would take the board back (${back.join(", ")}) by no way back the rules give: nothing written`);
  S.warnings.push(`STALE REPORT: ${ev} at ${at}${last} would take back ${back.join(", ")}; nothing written; ${["the board's newer state kept", ...carriedAhead(W, facts)].join("; ")}`);
  return true;
}
function holdToArrival(facts) {
  if (ARRIVED == null) return;
  const arrived = new Date(ARRIVED).toISOString().replace(/\.\d+Z$/, "Z");
  if (opt("at")) { S.arrival = `not held: --at ${opt("at")} given (arrival ${arrived})`; return; }
  const sent = facts.at;
  if (sent == null || (typeof sent === "string" && !sent.trim())) { facts.at = arrived; S.arrival = `facts.at missing: stamped at arrival ${arrived}`; return; }
  if (typeof sent !== "string" || isNaN(Date.parse(sent))) return;
  const off = Math.abs(Date.parse(sent) - Date.parse(arrived)) / 1000;
  if (off <= ARRIVAL_TOLERANCE_S) return;
  /* sent well before it arrived: its own time is what tells its age against the board's last event (lateDelivery(), below) */
  if (Date.parse(sent) < Date.parse(arrived)) LATE_SENT = new Date(sent).toISOString().replace(/\.\d+Z$/, "Z");
  facts.at = arrived;
  S.arrival = `facts.at ${sent} replaced by arrival ${arrived} (off by ${Math.ceil(off)} s, over ${ARRIVAL_TOLERANCE_S / 60} min)`;
}
async function main() {
  const evFile = opt("event"), wt = opt("worktree");
  if (!evFile || !wt) { console.error(`${USAGE}\n(--event and --worktree are required)`); process.exit(2); }
  const req = readRequest(evFile), raw = req.facts && typeof req.facts === "object" && !Array.isArray(req.facts) ? req.facts : {};
  FACTS_KEYS = Object.keys(raw);
  const facts = trackFacts(raw);
  /* a late update carries no time and is given none (plan/RULES.md §4, "The event's time", "A late update is the one exception"): its missing facts.at
     is not stamped at the arrival, and no arrival line is written for it; one sent, or an --at, refuses it (below) */
  if (req.event !== "late-update") holdToArrival(facts);
  if (req.action && req.action !== "plan-board") refuse(`the request's action is ${JSON.stringify(req.action)}, not plan-board`);
  /* a retime's facts.event is the event it retimes, never the request's: a request that names none, with a retime's facts, is not read as that event */
  if (!req.event && (facts.from != null || facts.to != null)) refuse(`the request names no event: a retime is "event": "retime" (a reword "event": "reword"), and its facts.event (${JSON.stringify(facts.event || null)}) the event it corrects`);
  const ev = req.event || facts.event; S.event = ev || null; EV = ev;
  /* retired: no unit's board is laid ahead of its run (plan/RULES.md §4); an older board's record of it is still read */
  if (lib.RETIRED_EVENTS.includes(ev)) refuse(`${ev} is retired: a unit's board is laid at its own sized, never ahead of its run`);
  if (!lib.EVENTS.includes(ev)) refuse(`the request names no plan-board event (got ${JSON.stringify(ev || null)}; one of ${lib.EVENTS.join(", ")})`);
  /* a refused plan-stage or late-update leaves the board as it was, and no fill writes the stages either (plan/RULES.md §3: apply-event.js alone) */
  if (["retime", "reword", "backfill-start", "steps-line"].includes(ev)) CORRECTION = ev;
  /* a unit's start backfilled (plan/RULES.md §4, the backfill-start row): the team's, on the tracked tracking board, at the time its facts give */
  if (ev === "backfill-start") {
    if (RUN_SENT) refuse("backfill-start is the team's: it is raised without --arrived, never as a run's event");
    if (VIEWING) refuse("backfill-start writes the tracked tracking board in the worktree, never a view copy: raise it without --view");
    if (opt("at")) refuse(`backfill-start takes its time from facts.at, the unit's recorded start: raised with --at ${opt("at")}, it is refused`);
  }
  if (["plan-stage", "late-update"].includes(ev)) NO_FILL = `a ${ev} the fast path refuses writes nothing, and no fill writes the ${ev === "late-update" && typeof raw.event === "string" && raw.event.trim() === "implementation-stage" ? "implementation" : "plan"} stages: the refusal is the run's to read`;
  if (ev === "late-update" && opt("at")) refuse(`late-update carries no time and is given none: raised with --at ${opt("at")}, it is refused (raise it with --arrived alone, as every event of the run's)`);
  if (ev === "late-update" && raw.at != null) refuse(`late-update carries no facts.at (got ${JSON.stringify(raw.at)}): a stage passed over is recorded with no time; a stage the run can time is sent as a plan-stage`);
  if (ev === "reseed") {
    if (VIEWING) refuse("reseed writes the tracked boards a sized seeded, never the view copies: raise it without --view");
    if (REPO_SLUG && req.github && REPO_SLUG !== req.github) refuse(`--repo ${REPO_SLUG} is not the request's github ${req.github}`);
    ROOT = path.resolve(wt); MAIN = path.resolve(opt("main") || REPO_PATH || req.repo || ROOT);
    if (!fs.existsSync(path.join(MAIN, "docs", "plans"))) refuse(`reseed: the main checkout ${MAIN} has no docs/plans/`);
    const at0 = opt("at") || facts.at || null; if (at0 && isNaN(Date.parse(at0))) refuse(`the event's time ${JSON.stringify(at0)} is not an ISO time`);
    return reseed((at0 ? new Date(at0) : new Date()).toISOString().replace(/\.\d+Z$/, "Z"), req);
  }
  if (ev === "seed") {
    if (VIEWING) refuse("seed writes a run's tracked boards from the view copies, never the view copies: raise it without --view");
    if (req.folder != null) refuse(`seed names no board: the run's unit on its tracking board is facts.tracking and facts.unit, not the request's folder ${JSON.stringify(req.folder)}`);
    if (REPO_SLUG && req.github && REPO_SLUG !== req.github) refuse(`--repo ${REPO_SLUG} is not the request's github ${req.github}`);
    ROOT = path.resolve(wt); MAIN = path.resolve(opt("main") || REPO_PATH || req.repo || ROOT);
    if (!fs.existsSync(path.join(ROOT, "docs", "plans"))) refuse(`seed: the worktree ${ROOT} has no docs/plans/`);
    if (!fs.existsSync(path.join(MAIN, "docs", "plans"))) refuse(`seed: the main checkout ${MAIN} has no docs/plans/`);
    const at0 = opt("at") || facts.at || null; if (at0 && isNaN(Date.parse(at0))) refuse(`the event's time ${JSON.stringify(at0)} is not an ISO time`);
    return seed((at0 ? new Date(at0) : new Date()).toISOString().replace(/\.\d+Z$/, "Z"), req, facts);
  }
  if (ev === "unit-landed") {
    if (!VIEWING) refuse("unit-landed writes the tracking board's view copy, never a tracked file: raise it with --view, from the main checkout, after the merge");
    if (req.folder != null) refuse(`unit-landed names no board: the unit on its tracking board is facts.tracking and facts.unit, not the request's folder ${JSON.stringify(req.folder)}`);
    if (REPO_SLUG && req.github && REPO_SLUG !== req.github) refuse(`--repo ${REPO_SLUG} is not the request's github ${req.github}`);
    ROOT = path.resolve(wt); MAIN = path.resolve(opt("main") || REPO_PATH || req.repo || ROOT);
    if (!fs.existsSync(path.join(MAIN, "docs", "plans"))) refuse(`--view: the main checkout ${MAIN} has no docs/plans/`);
    if (!require("./mdcopy.js").liveWritable(MAIN)) refuse(`--view: docs/plans/.live/ is not git-ignored in ${MAIN} (add it to the main checkout's .git/info/exclude): no view copy written`);
    const at0 = opt("at") || facts.at || req.at || null; if (at0 && isNaN(Date.parse(at0))) refuse(`the event's time ${JSON.stringify(at0)} is not an ISO time`);
    return unitLanded((at0 ? new Date(at0) : new Date()).toISOString().replace(/\.\d+Z$/, "Z"), req, facts);
  }
  const folder = typeof req.folder === "string" ? req.folder.replace(/\\/g, "/").replace(/\/+$/, "") : null;
  if (!folder || !/^docs\/plans\/(.+\/)?\d+-[a-z0-9][a-z0-9-]*$/.test(folder) || folder.split("/").includes("..")) refuse(`the request's folder ${JSON.stringify(req.folder || null)} is not docs/plans/[<parent>/]<issue>-<slug>`);
  ROOT = path.resolve(wt); DIR = path.join(ROOT, ...folder.split("/")); S.board = folder;
  MAIN = path.resolve(opt("main") || REPO_PATH || req.repo || ROOT);
  if (VIEWING && !fs.existsSync(path.join(MAIN, "docs", "plans"))) refuse(`--view: the main checkout ${MAIN} has no docs/plans/`);
  if (VIEWING && !require("./mdcopy.js").liveWritable(MAIN)) refuse(`--view: docs/plans/.live/ is not git-ignored in ${MAIN} (add it to the main checkout's .git/info/exclude): no view copy written`);
  /* a repository's first board: a sized with no board in a worktree with no docs/ (one holding only a README: SpartanLabsBuildFramework #1) makes
     docs/plans/ below, never refused; every other event, and a sized with --view, needs the folder */
  const FIRST_BOARD = ev === "sized" && !VIEWING;
  if (FIRST_BOARD && !(fs.existsSync(ROOT) && fs.statSync(ROOT).isDirectory())) refuse(`the worktree ${ROOT} is not a folder`);
  if (!FIRST_BOARD && !fs.existsSync(path.join(ROOT, "docs"))) refuse(`the worktree ${ROOT} has no docs/ folder`);
  /* a late update's time is its arrival (--arrived), else the time it is applied: it moves wip.updated alone, never back */
  const at = ev === "late-update" ? ARRIVED : opt("at") || facts.at || req.at || null;
  if (at && isNaN(Date.parse(at))) refuse(`the event's time ${JSON.stringify(at)} is not an ISO time`);
  const now = (at ? new Date(at) : new Date()).toISOString().replace(/\.\d+Z$/, "Z");
  const planFile = path.join(DIR, "plan.json");
  /* the first board's docs/ and docs/plans/, made before the lock (which lives in docs/plans/.live/) and removed at exit where they are still empty, so a
     failure leaves nothing (after the lock's own release, whose exit handler is registered first) and a board laid keeps them */
  const madeDocs = [], unmakeDocs = () => madeDocs.slice().reverse().forEach(d => { try { fs.rmdirSync(d); } catch (e) { /* holds the board */ } });
  if (FIRST_BOARD) for (const d of [path.join(ROOT, "docs"), path.join(ROOT, "docs", "plans")]) if (!fs.existsSync(d)) { fs.mkdirSync(d); madeDocs.push(d); }
  /* the boards' short lock, held for this run (lib.js lockTree()): a fill behind this event merges onto what it writes, and waits at most this run's second or two; with --view the view copies' tree too */
  try { lib.lockTree(ROOT, `apply-event.js ${ev}`); if (VIEWING && path.resolve(MAIN) !== path.resolve(ROOT)) lib.lockTree(MAIN, `apply-event.js ${ev} --view`); } catch (e) { unmakeDocs(); refuse(e.message); }
  if (madeDocs.length) { process.on("exit", unmakeDocs); S.applied.push(`${madeDocs.map(d => path.relative(ROOT, d).split(path.sep).join("/") + "/").join(" and ")} made: the repository's first board`); }
  /* a sized on a folder with no board lays the foundation first (plan/RULES.md §4, "The foundation"), after the seed, so it reads its parent's
     unit row as the previous landing left it, and the event then starts it in place; a failure on the way leaves it to a fill */
  let laid = null, seededFirst = [];
  if (!fs.existsSync(planFile)) {
    if (ev !== "sized") refuse(`${folder} holds no plan.json: there is no board to apply ${ev} to`);
    /* the view shows a landing, never a run's start: nothing to do */
    if (VIEWING) { S.result = "no-board"; S.issue = req.issue || null; S.enrich.push("sized with --view: no board to show; the event is raised without it"); return; }
    LAY_HINT = `sized: no foundation was laid, so the presenter lays it (new.js ... --at ${now}, the event's time, the Timeline's run start) from the documents, then raises the event again, which starts the unit on its tracking board`;
    seededFirst = seedFromView(now);
    laid = layFoundation(req, facts, folder, now);
  }
  /* a copy a sized seeded as it stood ties its tracked board, or falls behind it on the tracking board: the refresh's fills are in the copy, so the refresh's own events read it (reseed() then brings it to the tracked boards) */
  if (VIEWING) { const v0 = lib.viewOf(DIR, MAIN); let vp0 = null; try { vp0 = v0 && JSON.parse(fs.readFileSync(path.join(v0.dir, "plan.json"), "utf8")); } catch (e) { /* no copy */ }
    if (lib.landedPending(vp0)) { HELD.add(path.resolve(DIR)); HELD.add(path.resolve(path.dirname(DIR))); } }
  const text = laid ? null : fs.readFileSync(viewRead(DIR), "utf8"), eol = text && /\r\n/.test(text) ? "\r\n" : "\n";
  let orig = laid ? laid.plan : null; if (!laid) { try { orig = JSON.parse(text); } catch (e) { refuse(`${folder}/plan.json does not parse: ${e.message}`); } }
  /* the board as read names its qa passes "Quality Review N" before the event applies (passnames.js renamePasses()), so an open point or an
     entry the facts name again in the new wording matches the one it already holds, and the same event twice still changes nothing */
  const renamed = lib.renamePasses(orig);
  S.issue = orig.issue;
  if (req.issue != null && req.issue !== orig.issue) refuse(`the request names issue #${req.issue}, the board is #${orig.issue}'s`);
  const repo = REPO_SLUG || req.github || null;
  if (REPO_SLUG && req.github && REPO_SLUG !== req.github) refuse(`--repo ${REPO_SLUG} is not the request's github ${req.github}`);
  if (repo && orig.repo && repo !== orig.repo) refuse(`the board is ${orig.repo}'s, not ${repo}'s`);
  /* a sub-issue's landing under a tracking board on the route line (plan/RULES.md §3, "The units' own runs"): the parent read as the event reads
     it (viewRead(): with --view its fresher copy), for the branch every unit lands into, the last included. A unit that is itself a tracking
     issue, and a parent on no such line, read nothing more */
  if (orig.parent && orig.kind !== "tracking" && ev === "landed") {
    const up0 = lib.parentFolder(DIR, orig); let pp0 = null;
    if (up0 && fs.existsSync(path.join(up0, "dashboard.html"))) { try { pp0 = JSON.parse(fs.readFileSync(viewRead(up0), "utf8")); } catch (e) { pp0 = null; } }
    if (pp0 && lib.oneBranch(pp0)) ROUTE = { into: lib.lineInto(pp0), parent: pp0.issue };
  }

  /* a land step is known by its visit: raised again, whatever events came since (the merge, landed), it changes nothing (plan/RULES.md §4,
     "The live view of a landing"), with its own time, or with none on a board that has landed; with --view, one older than the board's last event
     cannot be placed: the view's Timeline would run backwards */
  if (["landing", "merge"].includes(ev)) {
    const W0 = orig.wip || {}, gone = orig.status === "built" || W0.step === "landed";
    if (at ? lib.landVisit(W0, ev, now) : gone && lib.landVisit(W0, ev, null)) { S.result = "duplicate"; S.applied.push(`${ev} is already recorded${at ? ` at ${now}` : ""}: nothing written`); return; }
    if (VIEWING && W0.event && lib.isTime(W0.event.at) && Date.parse(now) < Date.parse(W0.event.at)) refuse(`--view: ${ev} at ${now} is older than the board's last event (${W0.event.name}, ${W0.event.at}): raise landing, merge and landed in order (remove the view copies under docs/plans/.live/view/ to start them again)`);
  }
  /* a stretch when the run was not running is known by its bounds: raised again, whatever events came since, it changes nothing */
  if (ev === "run-restarted" && lib.hasOutage(orig.wip, facts.since, facts.ended)) { S.result = "duplicate"; S.applied.push(`${facts.since} → ${facts.ended} is already recorded: nothing written`); return; }
  /* a retime is known by its correction's entry: raised again, whatever events came since, it changes nothing */
  if (ev === "retime" && lib.isTime(facts.from) && lib.isTime(facts.to)) {
    const k = { event: typeof facts.event === "string" ? facts.event.trim() : facts.event, from: retimeStamp(facts.from), to: retimeStamp(facts.to), question: typeof facts.question === "string" && facts.question.trim() ? facts.question.trim() : null };
    if ((((orig.notes || {}).corrections) || []).some(x => x && x.retime && x.retime.event === k.event && x.retime.from === k.from && x.retime.to === k.to && (x.retime.question || null) === k.question)) { S.result = "duplicate"; S.applied.push(`${k.event} ${k.from} → ${k.to} is already corrected: nothing written`); return; }
  }
  /* a reword is known by its correction's entry (its event, its recorded time and the digests of its two passages): raised again, a duplicate */
  if (ev === "reword" && typeof facts.event === "string" && lib.isTime(facts.recordedAt) && typeof facts.from === "string" && typeof facts.to === "string") {
    const k = { event: facts.event.trim(), at: retimeStamp(facts.recordedAt), from: lib.rewordDigest(facts.from), to: lib.rewordDigest(facts.to) };
    if ((((orig.notes || {}).corrections) || []).some(x => x && x.reword && x.reword.event === k.event && x.reword.at === k.at && x.reword.from === k.from && x.reword.to === k.to)) { S.result = "duplicate"; S.applied.push(`${k.event} at ${k.at}: the reword is already on record: nothing written`); return; }
  }
  /* a backfill is known by its entry (its unit and its time): raised again, a duplicate */
  if (ev === "backfill-start" && Number.isInteger(facts.unit) && lib.isTime(facts.at)) {
    if ((((orig.notes || {}).corrections) || []).some(x => x && x.backfill && x.backfill.unit === facts.unit && Date.parse(x.backfill.at) === Date.parse(facts.at))) { S.result = "duplicate"; S.applied.push(`#${facts.unit}'s start at ${retimeStamp(facts.at)} is backfilled already: nothing written`); return; }
  }
  /* a returned qa verdict sent again for a pass that holds it (plan/RULES.md §4, the qa-pass row): with an event recorded since, it is a
     duplicate, so a resend never takes the board back past what came after it (GeneralTools #25: Quality Review 1's verdict, resent after a
     Resolution report, had been applied again, its time, detail, glow and tests taken back); facts it carries that the record does not hold
     are named in the warnings, for the team. With nothing since, it applies at the verdict's recorded time, correcting that record in place. */
  let resentAt = null;
  if (ev === "qa-pass" && facts.qa && Number.isInteger(facts.qa.pass)) {
    const vq = qaVerdict(facts.qa.verdict), had = vq && vq !== "running" ? ((orig.wip || {}).qa || []).find(x => x && x.pass === facts.qa.pass && x.verdict === vq) : null, E0 = (orig.wip || {}).event || {};
    if (had && !(E0.name === "qa-pass" && lib.isTime(had.at) && E0.at === had.at)) {
      S.result = "duplicate"; S.applied.push(`${lib.passName(facts.qa.pass)} ${vq} is already recorded${had.at ? " at " + had.at : ""}, with events since: nothing written`);
      const C = qaCounts(facts.qa), same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b || {}).sort());
      const differs = [...(Object.keys(C.findings).length && !same(C.findings, had.findings) ? ["counts by kind"] : []), ...(Object.keys(C.severity).length && !same(C.severity, had.severity) ? ["severities"] : [])];
      if (differs.length) S.warnings.push(`QA VERDICT RESENT: ${lib.passName(facts.qa.pass)}'s ${vq} was sent again with ${differs.join(", ")} other than the record holds; the record is kept as it stands`);
      return;
    }
    if (had && lib.isTime(had.at)) resentAt = had.at;
  }
  /* a run's event delivered after a newer one (lateDelivery()): after the resent verdict's own check, so a resend stays a duplicate */
  if (lateDelivery(orig, ev, facts, req)) return;
  /* the same event twice changes nothing: applied again at its own recorded time, it gives the board it left */
  const last = (orig.wip || {}).event;
  if (!["run-restarted", "retime", "reword"].includes(ev) && last && last.name === ev && last.at) {
    const again = applyEvent(orig, ev, facts, req, last.at), a = JSON.parse(JSON.stringify(again.plan)), b = JSON.parse(JSON.stringify(orig));
    a.wip.updated = b.wip.updated = null;
    /* a step-complete that writes nothing (a stage or step the board does not hold) is said as such below, never as a duplicate */
    if (!again.nothing && JSON.stringify(a) === JSON.stringify(b)) { S.result = "duplicate"; S.applied.push(`already applied at ${last.at}: nothing written`); return; }
  }
  /* a run's report that would take the board back by no way back the rules give (staleReport()): before the seeding, so it writes nothing at all */
  if (!laid && staleReport(orig, ev, facts, req, resentAt || now)) return;
  /* seeding at sized (plan/RULES.md §4, "Seeding at sized"): a run sized in a worktree branched after a
     landing starts from the landed state the main checkout's live view shows, so the branch carries it from its first commit */
  const seeded = laid ? seededFirst : ev === "sized" && !VIEWING ? seedFromView(now) : [];
  const R = ev === "backfill-start" ? backfillStart(orig, facts, now, DIR) : applyEvent(orig, ev, facts, req, resentAt || now);
  /* a step-complete that names what the board does not hold writes nothing (a warning, not a refusal); one already recorded keeps its first time */
  /* a plan-stage naming the stage already open writes nothing either, and says so (plan/RULES.md §3, "The stage already open") */
  if (R.nothing) { S.result = "nothing"; S.live = "untouched"; S.check = "nothing to check"; S.applied.push(...(ev === "plan-stage" ? R.applied : []), "nothing written"); return; }
  if (R.unchanged) { S.result = "duplicate"; S.applied.push(R.said || `${facts.stepId} is recorded done already: its first time kept, nothing written`); return; }
  if (laid) { S.laid = folder; S.applied.push(...laid.applied); S.enrich.push(...laid.enrich); }
  /* the summary as it stood before this event's own lines: a plan-accepted applied again without its verdicts starts from it (below) */
  const mark = { applied: S.applied.length, enrich: S.enrich.length, wrote: S.wrote.length, warnings: S.warnings.length };
  S.applied.push(...renamed, ...R.applied); S.enrich.push(...R.enrich);
  if (R.verdicts) S.verdicts = R.verdicts;
  /* a sub-issue's retime: its tracking board's record of the same time moves with it (the unit's start, its review, its landing, which the
     standing rule stamped there), under the same refusals; the one correction entry, on the sub-issue's board, says so */
  let retimedParent = null;
  if (R.parentOp && R.parentOp.kind === "retime") {
    const up0 = lib.parentFolder(DIR, R.plan);
    if (up0 && fs.existsSync(path.join(up0, "dashboard.html"))) {
      let pp; try { pp = JSON.parse(fs.readFileSync(viewRead(up0), "utf8")); } catch (e) { refuse(`the parent tracking board's plan.json does not parse: ${e.message}`); }
      const O = R.parentOp, P = lib.retimePlan(pp, { event: O.event, from: O.from, to: O.to, question: O.question, parentOf: R.plan.issue });
      if (P.refused) refuse(`retime: ${P.refused}`);
      if (P.moved.length) { const W = pp.wip = pp.wip || {}; if (!(lib.isTime(W.updated) && Date.parse(W.updated) > Date.parse(now))) W.updated = now;
        R.plan.notes.corrections[O.entry].what = lib.retimeWhat(O.head, [...O.words, `#${pp.issue}'s record of it`]); }
      S.applied.push(...P.lines.map(l => /^the tracking board/.test(l) ? l : `#${pp.issue}: ${l}`));
      retimedParent = pp;
    }
  }
  /* a sub-issue's reword: its tracking board's mirror of the run (unit.live) is rebuilt from the reworded board at the re-embed below; the
     passage is taken out of the mirror here too, so it follows even where the mirror is not rebuilt, and the one entry says so. After the
     write, a mirror that still holds the passage fails the event (nothing written) */
  let rewordMirror = null;
  if (R.parentOp && R.parentOp.kind === "reword") {
    const up0 = lib.parentFolder(DIR, R.plan);
    if (up0 && fs.existsSync(path.join(up0, "dashboard.html"))) {
      let pp; try { pp = JSON.parse(fs.readFileSync(viewRead(up0), "utf8")); } catch (e) { refuse(`the parent tracking board's plan.json does not parse: ${e.message}`); }
      const O = R.parentOp, units = (pp.rows || []).filter(r => r && r.unit && r.unit.issue === R.plan.issue && r.unit.live);
      const sub = O.to === "" ? null : O.to, n = units.reduce((a, r) => a + rewordStrings(r.unit, "live", O.from, R.plan.wip), 0);
      if (n) { R.plan.notes.corrections[O.entry].what = lib.rewordWhat(O.event, R.plan.kind === "tracking", O.at, [...O.words, `#${pp.issue}'s mirror of it`], O.reason, sub || "");
        S.applied.push(`#${pp.issue}: the mirror of the run: ${n} place${n === 1 ? "" : "s"} reworded (rebuilt from the board at its re-embed)`); }
      rewordMirror = { pp, was: new Set(O.was) };
    }
  }
  /* a view copy lives only while fresher than the board it stands for (board.js --live removes it otherwise): said, never lost in silence */
  if (VIEWING) { let tp = null; try { tp = JSON.parse(fs.readFileSync(planFile, "utf8")); } catch (e) { /* reported above */ } if (tp && !(String(lib.planStamp(R.plan)) > String(lib.planStamp(tp)))) WARNINGS.push(`VIEW COPY NOT FRESHER: the event's time ${now} is not after the board's own stamp ${lib.planStamp(tp)}, so the live view drops the copy: raise it with its real time`); }

  /* the board, its parent, the seeded boards and the live repository work board written and checked, for one application of the event */
  const writeAll = async R => {
    if (laid) { const made = []; for (let d = DIR; !fs.existsSync(d); d = path.dirname(d)) made.unshift(d); made.forEach(d => { fs.mkdirSync(d); madeDirs.push(d); }); }
    if (laid && !flag("no-live")) { const lv = path.join(ROOT, "docs", "plans", ".live"); if (!fs.existsSync(lv)) { fs.mkdirSync(lv, { recursive: true }); madeDirs.push(lv); } }
    writeBoard(DIR, R.plan, eol, S.enrich, "board");
    /* the parent tracking board: the standing rule's move, then a re-embed that mirrors this unit's run (lib.js mirrorUnitRuns); the boards above it
       that its own landing moves (landUpward()) */
    const up = lib.parentFolder(DIR, R.plan), above = [];
    if (up && fs.existsSync(path.join(up, "dashboard.html"))) {
      const ptext = fs.readFileSync(viewRead(up), "utf8"), peol = /\r\n/.test(ptext) ? "\r\n" : "\n";
      let pplan; try { pplan = JSON.parse(ptext); } catch (e) { throw new Error(`the parent tracking board's plan.json does not parse: ${e.message}`); }
      const pwas = pplan.status;
      if (retimedParent) pplan = retimedParent;
      else if (rewordMirror) pplan = rewordMirror.pp;
      else if (R.parentOp) { const P = applyParent(pplan, R.plan, R.parentOp, now); pplan = P.plan; S.applied.push(...P.applied); S.enrich.push(...P.enrich);
        /* the standing rule's move is an event of the tracking board too: its other units in progress still reading as at their filing catch up (lib.js startedSummaries()) */
        const caught = ["start", "complete", "landed"].includes(R.parentOp.kind) ? lib.startedSummaries(pplan, up) : [];
        /* its units that are themselves tracking issues move as their own boards stand (lib.js trackingUnitStates()); a chain's detail the move
           wrote follows them */
        if (["start", "complete", "landed"].includes(R.parentOp.kind)) { const d0 = chainDetail(pplan), t = lib.trackingUnitStates(pplan, up); caught.push(...t);
          if (t.length && pplan.wip.detail === d0 && chainDetail(pplan) !== d0) { pplan.wip.detail = chainDetail(pplan); caught.push("wip.detail"); } }
        if (caught.length) { pplan.wip = pplan.wip || {}; pplan.wip.updated = now; S.applied.push(...caught.map(a => `#${pplan.issue}: ${a}`)); } }
      const prel = path.relative(ROOT, up).split(path.sep).join("/");
      const wroteParent = writeBoard(up, pplan, peol, S.enrich, "parent");
      /* a unit's start under a tracking board that is itself a unit: that board's Row on its own parent moves too, in progress from its first unit's start
         (plan/RULES.md §3, "A unit that is itself a tracking issue") */
      if (R.parentOp && R.parentOp.kind === "start" && !retimedParent && !rewordMirror) above.push(...startUpward(up, pplan, now));
      /* the tracking board landed with this unit, and sits inside another: its unit landed there too (plan/RULES.md §3, "A sub-issue lands") */
      if (R.parentOp && R.parentOp.kind === "landed" && !retimedParent && !rewordMirror && pplan.status === "built" && pwas !== "built") above.push(...landUpward(up, pplan, now));
      if (rewordMirror && (pplan.rows || []).some(r => r && r.unit && r.unit.issue === R.plan.issue && mirrorHolds(r.unit.live, rewordMirror.was)))
        throw new Error(`reword: the tracking board #${pplan.issue}'s mirror of the run still holds a reworded text as it read before, after its re-embed`);
      S.parent = `${prel} (${wroteParent ? "re-embedded" : "unchanged"})`;
      /* with --view, the issue's copy once more, now that its parent's copy exists for its link to open (lib.js viewLink()) */
      if (VIEWING) writeBoard(DIR, R.plan, eol, [], "board");
    } else if (R.plan.parent && R.parentOp && !["retime", "reword", "plan-landed", "units-filed"].includes(R.parentOp.kind)) S.enrich.push(`the parent tracking board #${R.plan.parent.issue} is not in the enclosing folder: the standing rule is the presenter's`);

    /* check.js on every board written, and the live repository work board, at once */
    const at = d => VIEWING ? [lib.viewDirOf(d, MAIN), "--root", ROOT] : [d];
    const checks = [runCheck(at(DIR), ROOT)];
    if (up) checks.push(runCheck(at(up), ROOT));
    above.forEach(d => checks.push(runCheck(at(d), ROOT)));
    /* the boards seeded from the live view, and the worktree's committed repository work board regenerated from them (board.js
       --refresh-template), so the branch carries the previous landing's state from its first commit */
    const seededChecks = seeded.filter(d => d !== DIR && d !== up && !above.includes(d)).map(d => runCheck([d], ROOT));
    let wbRun = null;
    if (seeded.length) { ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(ROOT, "docs", "plans", f)));
      wbRun = run(path.join(__dirname, "board.js"), ["--refresh-template", "--root", ROOT, ...(flag("no-gh") ? ["--no-gh"] : [])], ROOT); }
    let liveStart = null, liveDir = null;
    const main = path.resolve(opt("main") || REPO_PATH || req.repo || ROOT);
    if (flag("no-live")) S.live = "skipped (--no-live)";
    else if (!fs.existsSync(path.join(main, "docs", "plans"))) { S.live = `skipped (${main} has no docs/plans/)`; S.enrich.push("the live repository work board: the main checkout was not found"); }
    else {
      liveDir = path.join(main, "docs", "plans", ".live");
      if (!fs.existsSync(liveDir)) { fs.mkdirSync(liveDir, { recursive: true }); madeDirs.push(liveDir); }
      ["board.json", "index.html", "board.js"].forEach(f => stage(path.join(liveDir, f)));
      /* the markers board.js writes in every tree it reads: put back too, or a failed event's marker names a board that is gone */
      [...new Set([main, ROOT])].forEach(t => ["index.js", "boards.js"].forEach(f => stage(path.join(t, "docs", "plans", ".live", f))));
      [...new Set([main, ROOT])].forEach(soundsMade);
      /* the view copies board.js --live removes once a seeded board ties them: put back too, or a failed event loses the pending landing it was to
         seed (GeneralTools #26's sized, 2026-12-04: #7's copy removed while the board it seeded failed its check and was put back) */
      viewCopyFiles(main).forEach(stage);
      const ex = path.join(main, ".git", "info", "exclude");
      if (fs.existsSync(path.join(main, ".git")) && fs.statSync(path.join(main, ".git")).isDirectory() && !(fs.existsSync(ex) && /^\/?docs\/plans\/\.live\/?\s*$/m.test(fs.readFileSync(ex, "utf8"))))
        S.enrich.push("docs/plans/.live/ is not in the main checkout's .git/info/exclude: the presenter adds the line");
      liveStart = () => run(path.join(__dirname, "board.js"), ["--live", "--refresh-template", "--root", main, ...(flag("no-gh") ? ["--no-gh"] : [])], main);
    }
    /* with --view the checks read the copies before board.js --live runs: it removes a copy no fresher than its tracked board, never under a check reading it */
    const viewCks = VIEWING ? await Promise.all(checks) : null;
    const [cks, lv, sks, wb] = await Promise.all([viewCks || Promise.all(checks), liveStart && !(viewCks && viewCks.some(c => c.status !== 0)) ? liveStart() : null, Promise.all(seededChecks), wbRun]);
    const warns = cks.map(c => (c.stdout.match(/^warn/gm) || []).length), fails = cks.flatMap(c => c.stdout.split(/\r?\n/).filter(l => /^FAIL/.test(l)));
    /* no open point is committed open (plan/RULES.md §3, wip.open): at the landing every open point is resolved, and check.js fails a board at the
       land with one still open; the summary says what to do */
    if (fails.some(l => /OPEN POINT AT THE LAND/.test(l))) S.enrich.push("an open point is still open at the land: resolve it (facts.open, each with resolved) and raise the event again; nothing is committed open");
    if (fails.some(l => /GAP UNWRITTEN|FOUNDATION NOT FILLED/.test(l))) S.enrich.push("the board's foundation is not filled: write what it reads as being written from the documents (the function, the rows with their Gap) and raise the event again");
    if (cks.some(c => c.status !== 0)) { S.check = `FAIL: ${failText(cks, 6)}`; throw new Error("check.js failed on the board it would write"); }
    if (sks.some(c => c.status !== 0)) { S.check = `FAIL (a seeded board): ${failText(sks, 4)}`; throw new Error("check.js failed on a board seeded from the live view"); }
    if (wb && wb.status !== 0) throw new Error(`board.js (the committed repository work board, after seeding) failed: ${(wb.stderr || wb.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
    if (wb) S.wrote.push("the repository work board: docs/plans/board.json, index.html, board.js (regenerated after seeding)");
    S.check = `pass (board: ${plural(warns[0], "warning")}${up ? `; parent: ${plural(warns[1], "warning")}` : ""}${above.length ? `; above the parent: ${plural(warns.slice(2).reduce((a, b) => a + b, 0), "warning")}` : ""})`;
    /* an issue title that names a sizing is a defect in the issue (levelrefs.js issueTitleRefs()): quoted verbatim,
       never failing the board; named here so the team retitles it on GitHub */
    S.defects = [...new Set(cks.flatMap(c => c.stdout.split(/\r?\n/).map(l => (l.match(/^warn\s+(ISSUE TITLE NAMES A GRADE: #[\d?]+)/) || [])[1]).filter(Boolean)))];
    if (lv) {
      if (lv.status !== 0) throw new Error(`board.js --live failed: ${(lv.stderr || lv.stdout).trim().split(/\r?\n/).slice(-1)[0]}`);
      S.live = `regenerated ${path.relative(main, liveDir).split(path.sep).join("/")}/`;
    }
    /* the rendered copies of the Markdown the board links (mdcopy.js): a cache of this machine, outside the atomic set */
    try { const md = require("./mdcopy.js"), c = md.copyBoardDocs(R.plan, DIR); if (c.skipped) S.enrich.push(c.skipped); else if (c.wrote.length) S.wrote.push(`rendered copies: ${c.wrote.length}`); } catch (e) { S.enrich.push("the rendered Markdown copies failed: " + e.message); }
    /* the open points' reports, copied when each point is raised (plan/RULES.md §3, wip.open): a cache of this machine, outside the atomic set */
    if (OPEN_JOBS.length) { try { const c = runOpenJobs(); if (c.length) S.wrote.push(`open points' reports copied: ${c.join(", ")}`); } catch (e) { S.enrich.push("the open points' report copies failed: " + e.message); } }
    /* the progress notes' index and its watcher (progress-index.js): a note needs no event, and a board cannot list a folder. A cache of this machine, outside the atomic set */
    if (!VIEWING && !["landed", "cancelled"].includes(((R.plan || {}).wip || {}).step)) { try { require("./progress-index.js").ensureWatcher(ROOT); } catch (e) { S.enrich.push("the progress notes' index failed: " + e.message); } }
    S.result = "ok";
  };
  try { await writeAll(R); }
  catch (e) {
    /* the verdicts never make a plan-accepted fail (plan/RULES.md §4, "The verdicts at plan acceptance"): where the board's check fails with what
       facts.verdicts wrote, every file is put back and the event is applied again without them, every row left to the fill */
    if (!(ev === "plan-accepted" && R.verdicts && R.verdicts.written.length && /^check\.js failed on the board it would write/.test(e.message))) throw e;
    const failedWith = String(S.check || "").replace(/^FAIL: /, "");
    rollback(); madeDirs.length = 0;
    ["applied", "enrich", "wrote", "warnings"].forEach(k => S[k].splice(mark[k]));
    S.parent = null; S.live = null; S.check = null;
    VERDICTS_DROPPED = `the board's check failed with them (${failedWith.slice(0, 300)})`;
    const R2 = applyEvent(orig, ev, factsWith(facts, null, ["verdicts"]), req, now);
    S.applied.push(...renamed, ...R2.applied); S.enrich.push(...R2.enrich); S.verdicts = R2.verdicts;
    WARNINGS.push(`VERDICTS NOT WRITTEN: ${VERDICTS_DROPPED}: the event is applied without them, every row left to the fill`);
    await writeAll(R2);
  }
}

main().then(() => { say(); process.exit(0); }, e => {
  /* a retime, a reword, a backfill-start or a steps-line the rules refuse, or a land the route line does not give: a refusal, exit 3, nothing
     written (CORRECTION_REFUSED, LINE_REFUSED_WHY, above) */
  if ((CORRECTION || LINE_REFUSED) && e instanceof Refusal) {
    S.result = "refused"; S.refused = e.message;
    try { rollback(); } catch (x) { S.result = "failed"; S.refused = null; S.error = `${e.message}; the rollback failed: ${x.message}`; S.enrich.splice(0, S.enrich.length, "the event was not applied: the presenter applies it"); say(); process.exit(1); }
    S.enrich.splice(0, S.enrich.length); say(); process.exit(3);
  }
  S.result = "failed"; S.error = e.message;
  const kept = keepFailure(e); if (kept) S.kept = kept;
  try { S.restored = rollback(); } catch (x) { S.error += `; the rollback failed too: ${x.message}`; }
  /* an unfinished Document step is the run's to report, not a defect for a fill (mergeTasks()) */
  /* a refused plan-stage or late-update leaves nothing for a fill to write (NO_FILL): enrich is emptied and the refusal is the whole message; any other
     failure asks for the event to be applied by hand */
  if (NO_FILL && e instanceof Refusal) S.enrich.splice(0, S.enrich.length);
  else if (!S.unfinished && !S.enrich.includes("the event was not applied: the presenter applies it")) S.enrich.unshift("the event was not applied: the presenter applies it");
  if (LAY_HINT) { S.laid = null; [S.applied, S.enrich].forEach(l => l.splice(0, l.length, ...l.filter(x => !/^foundation laid|^sized: the foundation is laid/.test(x)))); S.enrich.push(LAY_HINT); }
  say(); process.exit(1);
});
