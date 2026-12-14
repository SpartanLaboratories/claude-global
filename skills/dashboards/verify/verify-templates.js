#!/usr/bin/env node
// Verify the dashboard templates once, so boards made from them need not be (GUIDANCE.md §8).
//   node verify/verify-templates.js [--root <repo>] [--out <dir>] [--history-repo <clone of SpartanLaboratories/claude-global or SpartanLaboratories/.github>] [--browser] [--keep]
//   node verify/verify-templates.js --part <k>/<n> --parts <dir> [--root <repo>] [--history-repo <clone>] [--keep]   (each k from 1 to n)
//   node verify/verify-templates.js --parts <dir> [--root <repo>]                                                      (then: the record)
// Each run works in a private scratch of its own (verify/scratch.js): its output, its temp root and its stand-in for the team's state, removed
// at exit unless a check failed or --keep (or --browser) keeps it, so runs at the same time share no file.
// In parts, so that no one command runs longer than a caller may wait on it (~/.claude/shared/background-commands.md): --part k/n runs the
// k-th of n shares of the checks below (the sections in order, the k-th, the (k+n)-th, …), renders and records nothing, and writes its result
// to <dir>/part-<k>of<n>.json with the fingerprint of the skill's files and the templates under test it ran on. The record, --parts <dir> with
// no --part, runs no case and records a template exactly as a whole run does (its renderings checked, then its hash and history), and only
// when all n parts are there, each passed, on the fingerprint the files have now; otherwise it records nothing and says why. A part that
// fails keeps its scratch and output as a whole run does, and is run again on its own; parts never run with --browser.
// How many parts is the caller's: n such that every part ends under two minutes; one section a part (n the number of sections, which each
// part's summary line gives, "… of <sections> sections") is the safe choice on a slow machine. A copy of the skill verified outside
// ~/.claude keeps the finding tool beside its skills/ folder (<copy>/skills/dashboards and <copy>/tools/finding, as in ~/.claude and in the
// .github mirror's claude/), since the scripts and cases that find words read ../../../../tools/finding/ from their own folders; and it
// keeps verify/history/ (copied with it, or rebuilt from --history-repo by system/scripts/history.js) for the cases that splice an older
// recorded version.
// By default it runs only the checks that need no browser, and opens none (GUIDANCE.md §8: a skill or template change gets no browser
// pass from the skill's own runs; the user checks it in a browser from what the report lists). It renders each template with its fixtures
// into a scratch folder and runs system/scripts/check-board.js --auto --no-browser on every rendering, and runs the case groups below
// with DASHBOARDS_NO_BROWSER=1 set, so neither check-board.js nor plan/scripts/check.js opens a browser; a case that needs one (a
// rendered DOM, a browser pass) is reported as not run, never as passed or failed. When every check of a template that needs no
// browser passes, it records the template's sha256 in verify/verified.json (the skill's templates) or in
// <repo>/docs/{plans,dashboards}/_template/verified.json (a repository's own templates, with --root). check-board.js --auto and
// plan/scripts/check.js --auto then give no browser pass to a board that is a verified template plus its data, a state board
// included. Run it after every change to a template; until then, every board made from that template gets the full pass.
// --browser (only when a person asks for it) adds what needs a browser: the rendered-DOM cases (headless Chrome, --dump-dom) and the
// browser passes of check-board.js on every rendering, in light, dark, 520 px, a 390 px frame and a 1920 x 1080 desktop window.
// The fixtures cover each template's states: the issue board example (landed, every option verdict and as-built state), the
// tracking fixture (a landed, a complete and an in-progress unit, the unit up next and blocked), the sub-issue fixture (a board
// inside its parent's folder, its parent and a sibling with boards, a part deferred to an issue), the repository work board fixture (landed,
// complete, building, next, not started; a sub-issue with a board, linked from its row, the roadmap and a waits-on; and its
// live variant from board.js --live) and each template's own placeholder content.
// First it tests deviation.js on each system template, without a browser: board-filled lines are no difference, and the board is
// the verified template plus its data, with no browser pass (check-board.js --auto opens none); an undeclared change to the script
// before MODEL is reported, with its warning, and gets the full pass (named and not run without --browser). It also
// tests the links to an issue's board (plan/RULES.md §1) on the plan-board and work-board templates: embed.js links a unit, the
// parent and every other issue a board names to that issue's board only when the board exists, and clears a link whose board is
// gone; check.js warns on a board older than the rule and fails a dead link; and the rendered pages (headless Chrome, --dump-dom)
// open the boards from the "part of" chip, the breadcrumb, the WIP strip's unit lines, the "blocked by" tags and the roadmap. And it
// tests the units' runs (plan/RULES.md §3): embed.js mirrors a unit's run from its own board into the tracking board, every embed of
// the sub-issue's board re-embeds the tracking board, check.js warns on a mirror older than the board, and the rendered tracking
// board shows the run on the WIP strip and in the unit's as-built cell, its mark paused while the run waits on the user. And it
// tests the conventions carried across every dashboard type (GUIDANCE.md §11) on the system templates and the repository work board: one-line
// ledes, the wide desktop layout, the board links of a system board (BOARDS, data-board, data-issue) and check-board.js's failure
// on a dead one. And it tests the impact's reconciliation state (plan/RULES.md §2, Impact): derived, never stored, the same in lib.js,
// the plan-board template's chip, check.js and board.json, and the per-unit "no change" entry. And a sub-issue's board born at "sized" under a
// signed-off tracking plan, its Gap and Considered filled from the parent's documents (plan/RULES.md §4). And the Verdicts tile and column,
// which count and label only written verdicts (a board with rows and none, a board with mixed, a tracking board), and the footer on
// every dashboard type (GUIDANCE.md §3), with check-board.js failing the old form. And that dashed means only planned or pending on
// every type (the verdict's kind chip, the model chip, the Source legend, the link button: solid), the As built tile's count of built
// rows (dropped and deferred out of both figures), and a work-board entry's recorded "no system" (plan/RULES.md §2, §5). And
// no dash but planned or pending (lifelines, returns and C4 frames solid; check-board.js's DASHED NOT PLANNED, every C4
// view included), rows left for later out of the As built count, and boardless work-board rows taking their state from the tracker. And
// the step panel beside the WIP strip, research-state rings, the charging arrow, the strip's open research questions, the
// work board's still ring, live updates through the plan.js and board.js sidecars, and the theme switch on every type. And
// no glow cap (the exact cells; the returned questions' rows before the verification), "closed · not planned" on the work
// board, wip.next skipping units left for later, release.unreleased, the plan verification re-pass, the richer event facts (interview options,
// qa severity and route, the remediation's route), the as-built states before the outcome (in progress, partially built) and open points
// (wip.open). And the fast path (plan/scripts/apply-event.js; plan/RULES.md §4, "The fast path"): each event kind applied to a fixture, the same
// event twice changing nothing, the enrich flag, atomic failure, the re-render of an older-template board by an ordinary event, a stage
// that touches no rows glowing the whole As built column, and its time. And statements in the
// Verdict and As built cells with their plan excerpts, "closed · duplicate", the column glow, the KPI bars, and the real #62 events the
// fast path misapplied (a remediation step naming a test level; a remediation report carrying the stages). And
// the header's two halves and its labelled tags on every type, a tracking board's WIP row in fixed shares (35 / 25 / 40),
// and the step panel's title alone with its facts as info cards, each a small card. And the state boards on a branch, data only
// (system/RULES.md §10): system/scripts/apply-state.js, the state block, planned from the data, check-board.js --no-browser. And
// (verify/cases-26.js) the feature probes, the splice and the template history it reads (verified.json "history",
// verify/history/), the legends of Guarantees and Context, links only to files that exist and the live views first, the tablists' keys, the
// theme remembered across boards, no issue above Context, the Markdown copies, the unit boards and a tracking board's two steps, the
// progress notes, built or planned from the code. And (verify/cases-22.js) the KPI tiles' legends
// inside each tile, the larger charging arrow, the landing event, the header, "unassigned" kept from every checkout, the research-planning
// glow, the Tests tab and their feature probes. And (verify/cases-23.js) the Timeline tile's
// phases, the run's start and the qa passes' times, a reference's section number before its excerpt, a sizing in the facts reworded
// and their feature probes. And (verify/cases-24.js) the finished steps on an issue board's progress
// strip clickable, each step's snapshot frozen into wip.history by the fast path (each remediation loop and each qa pass apart), check.js on
// it, a step with no snapshot reconstructed, a tracking board's unit through its mirror and its own steps, and their feature probe. And
// verify/history/ as a local cache, kept out of the .github mirror (verify/cases-27.js): a recorded version missing from
// it rebuilt on demand from the git history of claude-global or the mirror (system/scripts/history.js; the case groups read the old versions through it too, from a
// local clone with --history-repo, else through gh api), and the splice's warning and two-way fallback when nothing matches. And
// (verify/cases-28.js) the Timeline tile's figure the sum of its phases, an issue's title quoted verbatim and one naming
// a sizing flagged (the issue-title flag, levelrefs.js titleDefect()) on every type, NO ROWS AT RESEARCH, each unit row's label glowing on its own while
// it is filed and its board created, and their feature probes. And the defects of verify/cases-29.js: splice.js
// onto the recorded verified version (--verified) and a cached version as --template keeping its template's history, apply-state.js keeping
// a verbatim lastAmended.title, and a planned supersystem's card linking its built parts' board. And the repository work board's columns
// (verify/cases-30.js): every qa pass and the one running as ordinals, no branch or board column, "Depends on" with
// each dependency's build state and locality, "Blocks · enables", and their spread to the issue and tracking boards. And the
// Timeline tile's visits (verify/cases-32.js): one legend entry per visit of a run step, its times from the record only. And
// (verify/cases-33.js) the element vocabulary, boards never pages, no internal names, the landing flow's
// pre-merge stamp, the open points on every event. And (verify/cases-34.js) the Timeline tile coloured
// by kind of work, approximate bounds, the landing in three steps, a sub-issue's roadmap, the Design tab. The live view of a landing
// (verify/cases-live-view.js): apply-event.js --view (landed, and the land's landing and merge, before the merge and after it), the view copies and their <base> line, board.js --live opening them. The waits on
// the user (verify/cases-timeline-waits.js): not active time and not mentioned, the step split into visits around each wait, the signals on the fast path. A
// stretch when the run was not running (verify/cases-timeline-outages.js): not counted and not mentioned, the run-restarted event on the fast path. The
// team-raised retime (verify/cases-retime.js): one event's recorded time corrected wherever the record holds it, one notes.corrections entry. Reword
// (verify/cases-reword.js): one event's recorded text reworded wherever the record holds it, one entry; a run's own retime and reword held to its limits. The
// event's time held to its arrival (verify/cases-arrival.js): apply-event.js --arrived replacing a facts.at missing or more than 2 minutes off, and holding a newly raised or
// resolved open point's time to bounds (not after the arrival plus the tolerance, not before the last event that still showed the point open; a missing one stamped). The
// header's switches (verify/cases-switches.js): the theme switch drawn as a switch, the inspector switch where there is an inspector, the decision path's legend. The
// inspector's Hide button (verify/cases-inspector-hide.js): one state with the inspector switch, the focus moved to the switch. The C4 DSL
// reader (verify/cases-dsl-keyword-id.js): a block keyword as an element's identifier read as the element, and check-board.js failing a DSL
// its C4 views would trip on (DSL KEYWORD ID, DSL UNKNOWN ELEMENT). The internal-names list's one home (verify/cases-internal-names.js):
// nomenclature/internal-names.md read by the finding tool (tools/finding/), and namerefs.js's finds on it, each at its strength. The marks' classes
// (verify/cases-mark-classes.js): .fullpulse, .col-fullpulse, .colcell-fullpulse, .upnext-ring and .fillpulse, never the older .glow,
// .glow-soft, .colglow, .upnext and .pulse, the mark-classes probe and check-board.js's count; no "glow" a reader sees on any template or
// the worked example (the Legend entries name the FullPulse and the Ring); the mark-class browser fixture, verify/fixtures/mark-classes/,
// current with the templates. The StepBar (verify/cases-stepbar.js): the progress strip, the WIP strip and a tracking
// issue's chain on the state boards' roadmap and the repository work board's rows, each labelled chevrons in order, done, current or to
// come. The
// private repositories (verify/cases-private-names.js, plan/RULES.md §1): one rule, quoted names cut to "…", other text refused, the checks failing. The
// sweep of a rule that can fail boards (verify/cases-sweep.js, GUIDANCE.md §11): the sweep, its record, and its warning stage, in which the checks warn
// on a text already on a board and the writers refuse only a text newly written, until the fixes land, a halted row's composed detail on the repository work
// board kept by its board's own text. The carry merges (verify/cases-carry-merge.js, plan/RULES.md §4): a landing's view copy merged into its tracked board,
// never written over it, with the seeding order and writeBlock()'s line endings. The team-raised backfill-start (verify/cases-backfill-start.js, plan/RULES.md
// §4): a unit's start recorded at its recorded time on a tracking board laid after it. A
// template is recorded only when every check it runs passes: by default those that need no browser; with --browser its browser
// passes and the rendered cases too.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
/* every node child a case spawns that ends abnormally (no exit code, an exit code past 255, a signal) is kept with its exit (verify/childexit.js),
   printed under the group that spawned it and written into a part's result, so no group fails, or passes, with a child's end unrecorded */
const CHILD = require(path.join(__dirname, "childexit.js")); CHILD.install(cp);
const { recordFile, sha, norm } = require(path.join(__dirname, "..", "system", "scripts", "deviation.js"));
const SKILL = path.resolve(__dirname, "..");
const USAGE = "usage: node verify/verify-templates.js [--root <repo>] [--out <dir>] [--history-repo <clone of SpartanLaboratories/claude-global or SpartanLaboratories/.github>] [--browser] [--keep] [--part <k>/<n>] [--parts <dir>]";
require(path.join(__dirname, "..", "system", "scripts", "cliargs.js")).strict(process.argv.slice(2), { usage: USAGE, valued: ["root", "out", "history-repo", "part", "parts"], flags: ["browser", "keep"], max: 0 });
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
/* No browser unless asked for (GUIDANCE.md §8): DASHBOARDS_NO_BROWSER=1 reaches every script the checks and cases spawn, so
   check-board.js and check.js open none (exit 3, "NOT RUN") and dumpDom() below renders nothing. */
const BROWSER = args.includes("--browser");
/* In parts (the header): PART is { k, n } for one share of the checks, PARTS the folder their results go to; --parts alone is the record */
const PARTS = opt("parts", null) ? path.resolve(opt("parts")) : null;
const PART = (() => { const v = opt("part", null); if (v == null) return null; const m = /^(\d+)\/(\d+)$/.exec(v), k = m ? +m[1] : 0, n = m ? +m[2] : 0;
  if (!m || n < 2 || k < 1 || k > n) { console.error(`--part takes k/n, n at least 2 and k from 1 to n, not ${JSON.stringify(v)}\n${USAGE}`); process.exit(2); }
  return { k, n }; })();
if (PART && !PARTS) { console.error(`--part needs --parts <dir>, the folder each part's result goes to and the record reads\n${USAGE}`); process.exit(2); }
if (PARTS && BROWSER) { console.error(`parts run without a browser: --browser is one whole run\n${USAGE}`); process.exit(2); }
/* the sections in order: each top-level group of checks below asks runs() once, whatever the part, so a section's number is the same in
   every part; a whole run runs every one, a part the k-th of every n, the record none */
let SECTION = 0;
const runs = () => { const i = SECTION++; return !PARTS ? true : PART ? i % PART.n === PART.k - 1 : false; };
const T0 = Date.now();
if (!BROWSER) process.env.DASHBOARDS_NO_BROWSER = "1"; else delete process.env.DASHBOARDS_NO_BROWSER;
/* a private scratch per run (verify/scratch.js), so two runs at the same time share nothing: a fresh <temp root>/dashboards-verify-XXXXXX
   holding the default output folder (an explicit --out wins), the temp root of this run and of every process it spawns, and the stand-in
   for the team's state below; removed at exit, kept when a check failed, with --keep, or with --browser (its screenshots are its result) */
const SCR = require("./scratch.js").open("dashboards-verify", { keep: BROWSER });
const out = path.resolve(opt("out", SCR.out));
/* the cases read no team's local state (plan/scripts/levels.js localLevel()): a case that wants a level gives it, or points this elsewhere;
   the stand-in is the scratch's no-state.json, never written, unless the caller set DASHBOARDS_ADMIN_STATE (scratch.js) */
/* the progress notes' watcher (plan/scripts/progress-index.js): no fixture starts one; the cases that test it turn it on for their own runs */
process.env.DASHBOARDS_NO_WATCHER = "1";
/* the private repositories (system/scripts/privaterefs.js; plan/RULES.md §1, "Private repositories"): a fixture list of invented names, so no case reads
   GitHub or this machine's cache; DASHBOARDS_VERIFY=1 makes a reading that would go to either fail, saying why */
process.env.DASHBOARDS_VERIFY = "1";
process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
/* a local clone of the .github mirror, for the case groups that read an old template version missing from verify/history/ (history.js) */
const historyRepo = opt("history-repo", null);
const checker = path.join(SKILL, "system", "scripts", "check-board.js");
/* with --browser: light, dark, the narrowest window headless Chrome lays out, a phone-width frame, and a 16:9 desktop (the wide layout);
   without: one run of the checks that need no browser */
const MODES = BROWSER ? [[], ["--theme", "dark"], ["--width", "520"], ["--frame", "390"], ["--width", "1920", "--height", "1080"]] : [["--auto", "--no-browser"]];
const sk = p => path.join(SKILL, ...p.split("/"));

/* Each template, the block its data goes in (none for system templates, which carry their own sample content), and its fixtures. */
const PLAN_FIX = [sk("plan/examples/38-handshake-empty-name/plan.json"), sk("verify/fixtures/tracking.plan.json"), sk("verify/fixtures/sub-issue.plan.json"), sk("verify/fixtures/live-issue.plan.json"), null];
const BOARD_FIX = [sk("verify/fixtures/work-board.json"), sk("verify/fixtures/work-board-live.json"), null];
const ORG_FIX = [sk("verify/fixtures/org-work-board.json"), null];
const SETS = [
  { name: "templates/work/dashboard.html", file: "dashboard.html", dir: "docs/plans/_template", block: "plan", fixtures: PLAN_FIX },
  { name: "templates/work/board.html", file: "board.html", dir: "docs/plans/_template", block: "board", fixtures: BOARD_FIX },
  { name: "templates/work/org-board.html", file: "org-board.html", dir: "docs/plans/_template", block: "board", fixtures: ORG_FIX },
  { name: "templates/state/system.html", file: "system.html", dir: "docs/dashboards/_template", block: null, fixtures: [null] },
  { name: "templates/state/supersystem.html", file: "supersystem.html", dir: "docs/dashboards/_template", block: null, fixtures: [null] },
];
const root = opt("root", null);
const targets = SETS.map(s => ({ ...s, path: root ? path.join(path.resolve(root), ...s.dir.split("/"), s.file) : sk(s.name) })).filter(t => fs.existsSync(t.path));
if (!targets.length) { console.error(root ? `${root} keeps no templates under docs/plans/_template/ or docs/dashboards/_template/` : "no templates found"); process.exit(2); }
/* The templates under test count as verified for the scripts the cases run (deviation.js verified()), so a changed template can be
   verified at all: a case that re-renders a board onto "the verified template" would otherwise fail until the template is recorded,
   and it is recorded only once every case passes. */
process.env.DASHBOARDS_TEMPLATES_UNDER_TEST = JSON.stringify(targets.map(t => sha(fs.readFileSync(t.path, "utf8"))));
/* What the parts ran on (the header): every file of the skill but the record a run writes (verify/verified.json, verify/history/), and the
   templates under test, by path and content; the parts and the record must agree on it, so no part counts toward a record of other files */
const fingerprint = () => {
  const h = require("crypto").createHash("sha256"), skip = rel => rel === "verify/verified.json" || rel.startsWith("verify/history/");
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).forEach(e => {
    const p = path.join(dir, e.name), rel = path.relative(SKILL, p).split(path.sep).join("/");
    if (skip(rel + (e.isDirectory() ? "/" : ""))) return;
    if (e.isDirectory()) walk(p); else if (e.isFile()) h.update(`${rel}\0`).update(fs.readFileSync(p)).update("\0");
  });
  walk(SKILL);
  targets.forEach(t => h.update(`template ${t.name}\0${sha(fs.readFileSync(t.path, "utf8"))}\0`));
  return h.digest("hex");
};
const FP_START = PARTS ? fingerprint() : null;

const withData = (html, id, json) => {
  const open = `<script type="application/json" id="${id}">`, a = html.indexOf(open), b = html.indexOf("</script>", a + open.length);
  return html.slice(0, a + open.length) + "\n" + json.replace(/<\/script/gi, "<\\/script").trim() + "\n" + html.slice(b);
};
/* The comparison check-board.js --auto makes (deviation.js), tested on each system template with no browser: a copy whose
   board-filled lines (REPO, SRC) carry a board's own values must not differ, and gets no browser pass; a copy with one undeclared line
   added to the script before MODEL (where a supersystem or repository state board keeps its Systems renderer) must differ there, be
   reported undeclared and get the full pass; the same copy declaring it must not be reported undeclared. Each copy sits in a
   scratch repository whose docs/dashboards/_template/ holds the template under test, so deviation.js holds it to that template. */
const { deviation } = require(path.join(SKILL, "system", "scripts", "deviation.js"));
let failures = 0, devFailures = 0;
if (runs()) targets.filter(t => !t.block).forEach(t => {
  const tpl = norm(fs.readFileSync(t.path, "utf8")), scratch = path.join(out, "deviation-" + path.basename(t.file, ".html"));
  const tdir = path.join(scratch, "docs", "dashboards", "_template"), pdir = path.join(scratch, "docs", "dashboards", "page");
  fs.mkdirSync(tdir, { recursive: true }); fs.mkdirSync(pdir, { recursive: true });
  fs.writeFileSync(path.join(tdir, t.file), tpl);
  const pre = tpl.lastIndexOf("<script>", tpl.indexOf("const MODEL = {"));
  const filled = tpl.replace(/^const REPO=.*$/m, 'const REPO="https://github.com/acme/widgets";').replace(/^const SRC=.*$/m, 'const SRC=REPO+"/blob/master/src/";');
  const added = tpl.slice(0, pre + "<script>".length) + "\nconst UNDECLARED_HELPER=()=>0;" + tpl.slice(pre + "<script>".length);
  const declared = added.replace("<head>", '<head>\n<meta name="template-divergence" content="a helper before MODEL (deviation self-test)">');
  const run = (name, html) => { const p = path.join(pdir, name + ".html"); fs.writeFileSync(p, html); return deviation(p); };
  const f = run("filled", filled), u = run("undeclared", added), d = run("declared", declared), before = x => x.differs.some(s => /script before MODEL/.test(s));
  const cases = [
    ["board-filled REPO and SRC are no difference", !f.differs.length, f.differs.join("; ")],
    ["an undeclared line before MODEL differs there", before(u), u.differs.join("; ") || "no difference found"],
    ["an undeclared line before MODEL is reported undeclared, with the warning", u.undeclared && u.notes.some(n => /no divergence is declared/.test(n)), u.notes.join(" | ")],
    ["an undeclared line before MODEL gets the full pass", u.passes === "full", u.passes],
    ["the same line declared is not reported undeclared", before(d) && !d.undeclared && d.passes === "full", d.notes.join(" | ")],
    /* a state board that is the verified template plus its data gets no browser pass (GUIDANCE.md §8), and check-board.js --auto opens none */
    ["the board-filled copy is the verified template plus its data: no browser pass", f.verdict === "structure" && f.passes === "none", `${f.verdict} · ${f.passes}`],
    ...(() => { const auto = name => cp.spawnSync(process.execPath, [checker, path.join(pdir, name + ".html"), "--auto"], { encoding: "utf8" }), tl = r => (r.stdout || "").split(/\r?\n/).filter(l => /CHECK template: \w+ board|CHECK pass |CHECK browser|^FAIL|^PASS|^NOT RUN/.test(l)).join(" | ");
      const rf = auto("filled"), out = [["check-board.js --auto runs no browser pass on it", /CHECK template: \w+ board · structure · no browser pass/.test(rf.stdout || "") && !/CHECK pass |CHECK browser: NOT RUN/.test(rf.stdout || ""), tl(rf)]];
      /* without --browser, DASHBOARDS_NO_BROWSER=1: the diverging copy's full pass is named and not run (exit 3, or 1 beside a failure found without one) */
      if (!BROWSER) { const ru = auto("undeclared"); out.push(["without a browser, check-board.js --auto names the diverging copy's full pass and opens no browser", /CHECK template: \w+ board · diverges · full pass/.test(ru.stdout || "") && /^CHECK browser: NOT RUN/m.test(ru.stdout || "") && !/CHECK pass /.test(ru.stdout || "") && (ru.status === 3 || ru.status === 1), `exit ${ru.status} · ${tl(ru)}`]); }
      return out; })(),
  ];
  const bad = cases.filter(c => !c[1]);
  console.log(`${bad.length ? "FAILED  " : "checked "} deviation.js on ${t.name}: ${cases.length - bad.length}/${cases.length} cases`);
  bad.forEach(c => console.log(`  ${c[0]}: ${c[2]}`));
  if (bad.length) devFailures++;
});

/* Links to an issue's board (plan/RULES.md §1), tested on the plan-board and work-board templates in scratch repositories that hold
   stub boards, so every relative link has a file behind it:
   - a tracking board (the tracking fixture; stubs for units #61 and #47): embed.js links a unit to the board that exists and
     unlinks one that does not; check.js passes the template plus its data without the warning, warns on a board older than the
     rule and names the places, and fails a link to a board that is not there;
   - a sub-issue's board (the sub-issue fixture, in its parent #36's folder; stubs for #36 and the sibling #52): embed.js sets
     parent.board and issueBoards from the folders on disk; check.js passes it without the warning, warns on a template of the
     sub-issue rule alone (SUB_BOARDS, no ISSUE_BOARDS) and names the "part of" chip, fails a parent.board whose board is gone, and
     embed.js clears it;
   - the rendered boards, through headless Chrome's --dump-dom: on the sub-issue board the "part of" chip opens the parent's board
     with GitHub ↗ beside it and no separate board link, the breadcrumb, a follow-up and a roadmap item open their boards, and the
     deferred badge links its issue; on the tracking board the WIP strip's "In progress" and "Up next" lines and the "blocked by"
     tag are links, each to the board when it exists and to GitHub when not; on the repository work board the group heading, the "part of"
     line, the Up next count and the "blocked by" tag are links;
   - the repository work board: check.js is silent on the current template and warns on one of the sub-issue rule alone. */
let linkFailures = 0;
const browsers = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
/* no browser unless --browser: every case reads a null chrome and dumpDom() as "no browser", and is reported as not run */
const chrome = !BROWSER ? null : process.env.CHROME && fs.existsSync(process.env.CHROME) ? process.env.CHROME : browsers.find(b => fs.existsSync(b));
/* The DOM of a board after its scripts ran (in a window of `size`, "w,h", when given), or null without a browser. */
let domSkips = 0;
const dumpDom = (page, hash, size, budget) => { if (!chrome) { if (!BROWSER) domSkips++; return null; } const r = cp.spawnSync(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", ...(size ? [`--window-size=${size}`] : []),
  "--allow-file-access-from-files", `--virtual-time-budget=${budget || 4000}`, "--dump-dom", "file:///" + path.resolve(page).replace(/\\/g, "/") + (hash ? "#" + hash : "")], { encoding: "utf8", timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  return r.stdout || ""; };
/* The inner HTML of the first element of a DOM dump whose opening tag matches `open` (a regex source), up to its closing tag. */
const inner = (dom, open, tag) => { const m = new RegExp(open).exec(dom || ""); if (!m) return ""; let depth = 1, i = m.index + m[0].length; const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "g"); re.lastIndex = i;
  let t; while ((t = re.exec(dom))) { depth += t[1] ? -1 : 1; if (!depth) return dom.slice(i, t.index); } return dom.slice(i); };
const embedJs = path.join(SKILL, "plan", "scripts", "embed.js"), checkJs = path.join(SKILL, "plan", "scripts", "check.js");
const node = (js, folder, ...a) => cp.spawnSync(process.execPath, [js, folder, ...a], { encoding: "utf8" });
const lines = (r, re) => (r.stdout || "").split(/\r?\n/).filter(l => re.test(l)).join(" | ");
const warned = r => /has a board .* links #\d+ to its GitHub issue/.test(r.stdout || "");
const stub = dir => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "dashboard.html"), "<!doctype html><title>stub</title>"); };
/* A case that needs a browser, in a run without one (no --browser): its detail says so ("no Chrome or Edge", "skipped: no browser", or
   NEEDS_BROWSER), or it is a check-board.js / check.js run that answered NOT RUN. It is reported as not run, never as passed or failed;
   with --browser the same case is an ordinary one, and a missing browser fails it. */
const NEEDS_BROWSER = "needs a browser: not run (verify-templates.js --browser runs it)";
/* a check-board.js run that stopped at its browser pass with every check that needs none passing (exit 3), or a check.js run whose only
   failures are the browser passes it did not run: a static failure beside them still fails the case */
const notRun = r => { if (!r || BROWSER) return false; const o = r.stdout || "", f = o.split(/\r?\n/).filter(l => /^FAIL /.test(l));
  return (r.status === 3 && /^CHECK browser: NOT RUN/m.test(o)) || (r.status === 1 && f.length > 0 && f.every(l => /^FAIL +browser: NOT RUN/.test(l))); };
const needsBrowser = c => !BROWSER && (/^(no Chrome or Edge|skipped: no browser)/.test(String(c[2])) || c[2] === NEEDS_BROWSER);
let notRunTotal = 0, domSkipsSeen = 0;
/* the groups that failed, by name, for a part's result */
const FAILED_GROUPS = [];
/* the node children that ended abnormally while the run went on, each with the group it was reported under, for a part's result */
const CHILD_ENDS = [];
const report = (what, cases) => { const skip = cases.filter(needsBrowser), run = cases.filter(c => !needsBrowser(c)), bad = run.filter(c => !c[1]);
  const doms = domSkips - domSkipsSeen; domSkipsSeen = domSkips; notRunTotal += skip.length;
  const nr = !BROWSER && (skip.length || doms) ? ` · not run without a browser: ${skip.length} case${skip.length === 1 ? "" : "s"}${doms ? `, ${doms} rendering${doms === 1 ? "" : "s"}` : ""}` : "";
  console.log(`${bad.length ? "FAILED  " : "checked "} ${what}: ${run.length - bad.length}/${run.length} cases${nr}`);
  bad.forEach(c => console.log(`  ${c[0]}: ${c[2]}`)); if (bad.length) { linkFailures++; FAILED_GROUPS.push(what); }
  CHILD.take().forEach(e => { CHILD_ENDS.push({ group: what, child: e }); console.log(`  note: a child ended abnormally in this group: ${e}`); }); };

if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), oldSub = tpl.replace("const ISSUE_BOARDS=", "const SUB_BOARDS="), none = tpl.replace("const ISSUE_BOARDS=", "const ISSUE_BOARDS_OFF=");
  /* the tracking board */
  const fx = JSON.parse(fs.readFileSync(sk("verify/fixtures/tracking.plan.json"), "utf8"));
  const unit = (fx.rows || []).find(r => r.unit && r.unit.board), plain = (fx.rows || []).find(r => r.unit && !r.unit.board && r.unit.folder);
  if (!unit || !plain) { console.log(`FAILED   issue links on ${t.name}: the tracking fixture needs a unit with a board and one with a folder but no board`); linkFailures++; return; }
  const scratch = path.join(out, "issue-links-tracking"), folder = path.join(scratch, ...fx.folder.split("/"));
  const setup = (data, html, stubs) => {
    fs.rmSync(scratch, { recursive: true, force: true }); fs.mkdirSync(folder, { recursive: true });
    (stubs || []).forEach(r => stub(path.join(folder, r.unit.folder || path.dirname(r.unit.board))));
    fs.writeFileSync(path.join(folder, "plan.json"), JSON.stringify(data, null, 2) + "\n"); fs.writeFileSync(path.join(folder, "dashboard.html"), html);
  };
  const data = () => JSON.parse(fs.readFileSync(path.join(folder, "plan.json"), "utf8"));
  const boardOf = (d, r) => d.rows.find(x => x.id === r.id).unit.board;
  const cases = [];
  { const d = JSON.parse(JSON.stringify(fx)); delete d.rows.find(x => x.id === unit.id).unit.board; setup(d, tpl, [unit]); node(embedJs, folder);
    const c = node(checkJs, folder, "--root", scratch);
    cases.push(["embed.js links a unit to its sub-issue's board when the board exists", boardOf(data(), unit) === unit.unit.board, String(boardOf(data(), unit))]);
    cases.push(["check.js passes the template plus its data without the warning", c.status === 0 && !warned(c), lines(c, /^(FAIL|warn)/)]); }
  { setup(fx, none, [unit]); node(embedJs, folder); const c = node(checkJs, folder, "--root", scratch);
    cases.push(["check.js warns on a board older than the rule and names the places", warned(c) && /the unit row's label/.test(c.stdout), lines(c, /^warn/) || "no warning"]); }
  { setup(fx, oldSub, [unit]); node(embedJs, folder); const c = node(checkJs, folder, "--root", scratch);
    cases.push(["check.js names the WIP strip's plain-text unit lines on a template of the sub-issue rule alone", /older than the widened link rule/.test(c.stdout) && /"Up next" line/.test(c.stdout), lines(c, /^warn/) || "no warning"]); }
  { setup(fx, tpl, []); const c0 = node(checkJs, folder, "--root", scratch);
    cases.push(["check.js fails a unit linked to a board that does not exist", c0.status === 1 && /names no board in this tree/.test(c0.stdout), lines(c0, /^FAIL/) || "no failure"]);
    node(embedJs, folder); const c = node(checkJs, folder, "--root", scratch);
    cases.push(["embed.js unlinks it, and the board keeps the GitHub link", boardOf(data(), unit) === null && c.status === 0, `unit.board ${JSON.stringify(boardOf(data(), unit))}, check exit ${c.status}`]); }
  { setup(fx, tpl, [unit, plain]); node(embedJs, folder); const d = data();
    cases.push(["a second unit's board is linked once it exists", boardOf(d, plain) === plain.unit.folder + "dashboard.html", String(boardOf(d, plain))]);
    const dom = dumpDom(path.join(folder, "dashboard.html"));
    if (dom != null) {
      const wip = inner(dom, '<section class="wip[^"]*"[^>]*>', "section"), inProg = (wip.match(/In progress · unit[\s\S]*?<\/div>/) || [""])[0];
      const nx = d.rows.find(r => r.id === d.wip.next);
      cases.push([`the "In progress" line links #${plain.unit.issue}'s number to GitHub and its name to its board, with no GitHub ↗`, inProg.includes(`/issues/${plain.unit.issue}"`) && inProg.includes(`href="${plain.unit.folder}dashboard.html"`) && !/class="gh"/.test(inProg), inProg.slice(0, 400) || "no In progress line"]);
      /* the unit row (plan/RULES.md §1, "Number and title"): "n. #N Title", the number to GitHub, the title to the board (plain
         text while there is none), and no link line under the system */
      const lab = id => inner(dom, `<div class="rowlab"[^>]*id="row-${id}"[^>]*>`, "div"), nm = id => (lab(id).match(/<div class="nm">([\s\S]*?)<\/div>/) || ["", ""])[1];
      const withB = nm(plain.id), noB = nm(nx.id), reEsc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      cases.push([`the unit row reads "${plain.unit.n}. #${plain.unit.issue} ${plain.name}": the number opens GitHub, the title the board`, new RegExp(`^${plain.unit.n}\\. <a href="https://github\\.com/[^"]+/issues/${plain.unit.issue}"[^>]*>#${plain.unit.issue}</a> <a href="${reEsc(plain.unit.folder)}dashboard\\.html"[^>]*>`).test(withB) && !/class="un"/.test(lab(plain.id)), withB.slice(0, 300) || "no unit row"]);
      cases.push([`a unit with no board keeps its title as plain text ("${nx.unit.n}. #${nx.unit.issue} ${nx.name}")`, new RegExp(`^${nx.unit.n}\\. <a href="https://github\\.com/[^"]+/issues/${nx.unit.issue}"[^>]*>#${nx.unit.issue}</a> [^<]`).test(noB), noB.slice(0, 300) || "no unit row"]);
      /* the unit up next stays on the chain chip and the unit row (the step panel of the unit in progress takes its bubble): the chip
         links #${nx} to GitHub (no board) and its "blocked by" to the blocker's board */
      const chip = inner(dom, '<div class="chip status progress[^"]*">', "div");
      cases.push([`the chain chip's "up next" links #${nx.unit.issue} to GitHub (no board) and its "blocked by" opens #${plain.unit.issue}'s board`, chip.includes(`/issues/${nx.unit.issue}"`) && /up next, blocked by/.test(chip) && chip.includes(`href="${plain.unit.folder}dashboard.html"`), chip.slice(0, 500) || "no chain chip"]);
    } else cases.push(["the rendered tracking board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  }
  report(`issue links on ${t.name} (tracking board)`, cases);

  /* The units' own runs (plan/RULES.md §3), in the same scratch tracking tree: the unit in progress gets a real board of its own (the
     template plus a plan.json whose run is at "plan"); embed.js on the tracking board mirrors that run into unit.live; a later event
     on the sub-issue's board leaves the mirror older, which check.js warns on, on both boards; embed.js on the sub-issue's board
     re-embeds the tracking board, which then mirrors the new state; the rendered tracking board shows the run under the WIP strip's
     "In progress" line and in the unit's as-built cell, its mark paused while the run waits on the user; and a mirror on a unit
     that is no longer in progress is cleared. */
  { const rc = [], live = () => data().rows.find(x => x.id === plain.id).unit.live;
    setup(fx, tpl, [unit]);
    const subDir = path.join(folder, plain.unit.folder), subName = path.basename(subDir);
    const sub = { schema: "plan-board/1", repo: fx.repo, issue: plain.unit.issue, slug: subName, folder: `${fx.folder}/${subName}`, kind: "issue", level: plain.unit.level,
      title: plain.name, function: "Verification stub: a unit's own board.", status: "planned", parent: { issue: fx.issue, board: null }, branch: null,
      baseline: fx.baseline, asBuilt: null, systems: (fx.systems || []).filter(s => s.slug === plain.system),
      wip: { step: "plan", since: "2026-10-23T00:27:57Z", updated: "2026-10-23T00:27:57Z", detail: "Verification stub: `plan.md` is being written now.",
        steps: ["sizing", "research", "plan", "branch", "implementation", "qa", "remediation", "landing", "landed"], current: ["considered", "verdict"], next: null,
        qa: [], qaMax: 3, waitingOn: null, resume: null, blockers: { waitsOn: [], blocks: [] }, landing: null },
      milestones: [], trail: [], rows: [], roadmap: null, followUps: [], documents: [], notes: {} };
    const writeSub = () => fs.writeFileSync(path.join(subDir, "plan.json"), JSON.stringify(sub, null, 2) + "\n");
    fs.mkdirSync(subDir, { recursive: true }); writeSub(); fs.writeFileSync(path.join(subDir, "dashboard.html"), tpl);
    node(embedJs, folder); let L = live();
    rc.push(["embed.js on the tracking board mirrors the unit's run from its board", !!L && L.step === "plan" && L.updated === sub.wip.updated, JSON.stringify(L)]);
    let c = node(checkJs, folder, "--root", scratch);
    rc.push(["check.js is silent on a fresh mirror", c.status === 0 && !/unit\.live/.test(c.stdout), lines(c, /unit\.live|^FAIL/)]);
    Object.assign(sub.wip, { step: "halted", resume: "plan", updated: "2026-10-23T01:10:00Z", waitingOn: "Verification stub: a choice between two designs." }); writeSub();
    c = node(checkJs, folder, "--root", scratch);
    rc.push(["check.js warns when the mirror is older than the sub-issue board's wip.updated", /unit\.live .*older than the board's wip\.updated/.test(c.stdout), lines(c, /^warn/) || "no warning"]);
    const cs = node(checkJs, subDir, "--root", scratch);
    rc.push(["check.js on the sub-issue's board warns that its parent's mirror lags", /tracking board mirrors this run as of/.test(cs.stdout), lines(cs, /^warn/) || "no warning"]);
    node(embedJs, subDir); L = live();
    rc.push(["embed.js on the sub-issue's board re-embeds the tracking board, which mirrors the new state", !!L && L.step === "halted" && L.waitingOn === sub.wip.waitingOn, JSON.stringify(L)]);
    c = node(checkJs, folder, "--root", scratch);
    rc.push(["check.js passes the re-embedded tracking board without the warning", c.status === 0 && !/unit\.live/.test(c.stdout), lines(c, /unit\.live|^FAIL/)]);
    const dom = dumpDom(path.join(folder, "dashboard.html"));
    if (dom != null) {
      const wip = inner(dom, '<section class="wip[^"]*"[^>]*>', "section"), run = inner(wip, `<div class="wipcard unit[^"]*" data-row="${plain.id}"[^>]*>`, "div"), wait = inner(wip, '<div class="wipcard wait"[^>]*>', "div");
      const cell = (dom.match(new RegExp(`<div class="cell built[^"]*"[^>]*data-row="${plain.id}"[\\s\\S]*?<div class="meta">`)) || [""])[0];
      rc.push(["the WIP strip shows the unit's run in its own card, halted, and what it waits on in the \"Waiting on you\" card", new RegExp(`class="wipcard unit halted" data-row="${plain.id}"`).test(wip) && /waiting on you/.test(run) && /Verification stub: a choice between two designs/.test(wait), (run || wip).slice(0, 400) || "no run bubble"]);
      rc.push(["the unit's as-built cell carries the run line, its mark paused", /class="run"/.test(cell) && /waiting on you/.test(cell) && / held"/.test(cell.slice(0, 200)), cell.slice(0, 500) || "no cell"]);
      /* an escalated unit run waits on the user too: its mark pauses to the ring alone, as a halt's does (GUIDANCE.md §1; plan/RULES.md
         §3, the FullPulse follows the step), on its as-built cell and on its bubble's current step */
      Object.assign(sub.wip, { step: "escalated", resume: "plan", updated: "2026-10-23T01:20:00Z", waitingOn: null }); writeSub(); node(embedJs, subDir);
      const domE = dumpDom(path.join(folder, "dashboard.html")) || "", wipE = inner(domE, '<section class="wip[^"]*"[^>]*>', "section"), runE = inner(wipE, `<div class="wipcard unit[^"]*" data-row="${plain.id}"[^>]*>`, "div");
      const cellE = ((domE.match(new RegExp(`<div class="cell built[^"]*"[^>]*data-row="${plain.id}"`)) || [""])[0]);
      rc.push(["an escalated unit run pauses its mark too: the ring alone on its as-built cell and on its current step", / held"/.test(cellE) && !/ fullpulse"/.test(cellE) && /class="cur held"/.test(runE) && !/class="cur fullpulse"/.test(runE), `${cellE} · ${(runE.match(/<li class="cur[^"]*"/) || ["no current step"])[0]}`]);
    } else rc.push(["the rendered tracking board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    const d = data(); d.wip.current = d.wip.current.filter(a => a.split(".")[0] !== plain.id);
    fs.writeFileSync(path.join(folder, "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, folder);
    rc.push(["embed.js clears the mirror of a unit that is no longer in progress", live() === undefined, JSON.stringify(live())]);
    report(`the units' runs on ${t.name} (tracking board)`, rc);
  }

  /* a sub-issue's board inside its parent's folder */
  const sx = JSON.parse(fs.readFileSync(sk("verify/fixtures/sub-issue.plan.json"), "utf8"));
  const sScratch = path.join(out, "issue-links-sub-issue"), sFolder = path.join(sScratch, ...sx.folder.split("/")), parentDir = path.dirname(sFolder);
  const sibling = Object.entries(sx.issueBoards || {})[0];
  if (!sx.parent || !sibling) { console.log(`FAILED   issue links on ${t.name}: the sub-issue fixture needs a parent and an issueBoards entry`); linkFailures++; return; }
  const sSetup = (d, html, parentStub) => {
    fs.rmSync(sScratch, { recursive: true, force: true }); fs.mkdirSync(sFolder, { recursive: true });
    if (parentStub) stub(parentDir); stub(path.join(sFolder, path.dirname(sibling[1])));
    fs.writeFileSync(path.join(sFolder, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(sFolder, "dashboard.html"), html);
  };
  const sData = () => JSON.parse(fs.readFileSync(path.join(sFolder, "plan.json"), "utf8"));
  const sc = [];
  { const d = JSON.parse(JSON.stringify(sx)); delete d.parent.board; delete d.issueBoards; sSetup(d, tpl, true); node(embedJs, sFolder); const e = sData();
    sc.push(["embed.js links the parent's board when the enclosing folder holds it", e.parent.board === "../dashboard.html", JSON.stringify(e.parent)]);
    sc.push([`embed.js links #${sibling[0]}, which the board names, to its board`, (e.issueBoards || {})[sibling[0]] === sibling[1], JSON.stringify(e.issueBoards)]);
    const c = node(checkJs, sFolder, "--root", sScratch);
    sc.push(["check.js passes the sub-issue board without the warning", c.status === 0 && !warned(c), lines(c, /^(FAIL|warn)/)]);
    const dom = dumpDom(path.join(sFolder, "dashboard.html"));
    if (dom != null) {
      const chip = (inner(dom, '<div class="chips" id="chips">', "div").match(/<span class="chip"><span class="ck">part of<\/span>[\s\S]*?GitHub ↗<\/a><\/span>/) || [""])[0];
      const crumbs = inner(dom, '<div class="crumbs" id="crumbs">', "div"), ctx = inner(dom, '<div class="cards" id="context">', "div");
      sc.push([`the "part of" chip opens #${sx.parent.issue}'s board, with GitHub ↗ beside it and no separate board link`, chip.includes('href="../dashboard.html"') && /class="gh"[^>]*>GitHub ↗/.test(chip) && !/>board<\/a>/.test(chip), chip || "no chip"]);
      sc.push(["the breadcrumb opens the parent's board", new RegExp(`href="\\.\\./dashboard\\.html">${path.basename(parentDir)}<`).test(crumbs), crumbs.slice(0, 400)]);
      sc.push([`the roadmap and the follow-ups open #${sibling[0]}'s board`, (ctx.split(`href="${sibling[1]}"`).length - 1) >= 2, `${ctx.split(`href="${sibling[1]}"`).length - 1} links`]);
      const def = sx.rows.find(r => (r.asBuilt || {}).state === "deferred");
      sc.push([`the deferred badge links #${def.asBuilt.issue}`, new RegExp(`→ <a href="https://github\\.com/${sx.repo}/issues/${def.asBuilt.issue}"`).test(dom), "no link in the badge"]);
    } else sc.push(["the rendered sub-issue board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  }
  { sSetup(sx, oldSub, true); node(embedJs, sFolder); const c = node(checkJs, sFolder, "--root", sScratch);
    sc.push(['check.js warns on a template of the sub-issue rule alone and names the "part of" chip', /\(the parent\) has a board/.test(c.stdout) && /"part of" chip/.test(c.stdout), lines(c, /^warn/) || "no warning"]); }
  { sSetup(sx, tpl, false); const c0 = node(checkJs, sFolder, "--root", sScratch);
    sc.push(["check.js fails a parent.board whose board is not there", c0.status === 1 && /parent\.board .* names no board/.test(c0.stdout), lines(c0, /^FAIL/) || "no failure"]);
    node(embedJs, sFolder); const c = node(checkJs, sFolder, "--root", sScratch);
    sc.push(["embed.js clears it, and the chip keeps the GitHub link", sData().parent.board === null && c.status === 0, `parent.board ${JSON.stringify(sData().parent.board)}, check exit ${c.status}`]); }
  report(`issue links on ${t.name} (sub-issue board)`, sc);

  /* The Impact tab (plan/RULES.md §2, "Impact") and the sizing guard (GUIDANCE.md §4), on the rendered pages and in check.js:
     the example's four sections, with no planning information (no standing pill, no dashed card, no changes list); the tracking
     fixture's initiative impact, planned in the data but drawn as solid cards like any other, and one entry per unit whose title
     opens the unit's board; a board with no impact recorded says so with its source; a board with no version bump
     and nothing downstream says so explicitly; check.js warns when impact.md exists but the tab is empty, and fails a board whose
     text names a sizing; check-board.js reports a sizing the board shows. */
  const ic = [], iScratch = path.join(out, "impact"), ex = JSON.parse(fs.readFileSync(sk("plan/examples/38-handshake-empty-name/plan.json"), "utf8"));
  const page = (name, data) => { const dir = path.join(iScratch, "docs", "plans", name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const d = { ...data, slug: name, folder: `docs/plans/${name}` }; fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir); return dir; };
  const panel = dom => inner(dom, '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
  { const dir = page("38-handshake-empty-name", ex), dom = dumpDom(path.join(dir, "dashboard.html"), "impact");
    if (dom != null) { const p = panel(dom);
      ic.push(["the example's Impact tab shows its four sections and no planning information", ["Downstream effects", "Adaptation requirements", "API changes", "Conversion steps"].every(h => p.includes(h)) && !/(planned impact|as built(, amended)?)<\/span>/.test(p) && !/icard[^"]*planned/.test(p) && !/Changes from the planned impact/.test(p) && /id="impact-key"[^>]*><span/.test(p), p.slice(0, 300) || "no Impact panel"]);
    } else ic.push(["the rendered Impact tab (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    fs.writeFileSync(path.join(dir, "impact.md"), "# Impact\n");
    const d = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8")); d.impact = null; fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, dir);
    const c = node(checkJs, dir, "--root", iScratch);
    ic.push(["check.js warns when impact.md exists but the Consequences tab is empty (an older folder's impact.md, read as consequences.md is)", /impact\.md exists in this folder, but the Consequences tab is empty/.test(c.stdout), lines(c, /^warn/) || "no warning"]);
    const dom2 = dumpDom(path.join(dir, "dashboard.html"), "impact");
    if (dom2 != null) ic.push(["a board with no impact recorded shows the tab with the statement and its source", /No downstream impact recorded yet/.test(panel(dom2)) && /Source:/.test(panel(dom2)), panel(dom2).slice(0, 300)]); }
  { const d = JSON.parse(JSON.stringify(ex)); d.impact = { basis: "as-built", summary: "", none: "Verification case: a change inside one system with no consumer-visible difference.", release: { bump: "none", version: null }, downstream: [], adaptation: [], api: [], conversion: [], changes: [], source: "plan.md" };
    const dir = page("38-no-bump", d), dom = dumpDom(path.join(dir, "dashboard.html"), "impact");
    if (dom != null) ic.push(["no version bump and nothing downstream is said explicitly", /No downstream impact recorded\./.test(panel(dom)) && /no version moves/.test(panel(dom)) && !/\blevel\b/i.test(panel(dom).replace(/<[^>]+>/g, "")), panel(dom).slice(0, 400)]); }
  { const fxT = JSON.parse(fs.readFileSync(sk("verify/fixtures/tracking.plan.json"), "utf8")), dir = path.join(iScratch, ...fxT.folder.split("/")), bu = fxT.rows.find(r => r.unit && r.unit.board);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); stub(path.join(dir, bu.unit.folder));
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(fxT, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir);
    const dom = dumpDom(path.join(dir, "dashboard.html"), "impact");
    if (dom != null) { const p = panel(dom);
      ic.push(["a tracking board shows the initiative's planned impact as solid cards with no standing pill, and a unit entry whose title opens the unit's board", !/planned impact/.test(p) && !/icard[^"]*planned/.test(p) && /class="bcard icard"/.test(p) && /<h3>Units/.test(p) && p.includes(`/issues/${bu.unit.issue}"`) && p.includes(`href="${bu.unit.board}"`), p.slice(0, 300)]); } }
  { const d = JSON.parse(JSON.stringify(ex)); d.notes = { ...d.notes, sizing: "Verification case: a grade-3 change (#61, grade 3), graded." };
    const dir = page("38-levels", d), c = node(checkJs, dir, "--root", iScratch);
    ic.push(["check.js fails a board whose text names a grade", c.status === 1 && /shows a grade/.test(c.stdout), lines(c, /^FAIL/) || "no failure"]);
    const r = cp.spawnSync(process.execPath, [checker, path.join(dir, "dashboard.html"), "--out", iScratch], { encoding: "utf8" });
    ic.push(["check-board.js reports a grade the board shows", r.status === 1 && /GRADE REFERENCE/.test(r.stdout || ""), notRun(r) ? NEEDS_BROWSER : (r.stdout || "").split(/\r?\n/).filter(l => /grades|FAIL/.test(l)).join(" | ")]); }
  report(`the Impact tab and the grade guard on ${t.name}`, ic);

  /* The chain's progress (plan/RULES.md §3): a tracking board's status chip reads the chain, not "building". Rendered from the
     tracking fixture as it stands (unit 1 landed, unit 2 in progress with its run halted, unit 3 up next and blocked by #47), then
     with the run at "plan", with no unit started, and with every unit landed; an issue board keeps its status chip. */
  const cc = [], cScratch = path.join(out, "chain-progress"); fs.mkdirSync(cScratch, { recursive: true });
  const fxC = JSON.parse(fs.readFileSync(sk("verify/fixtures/tracking.plan.json"), "utf8"));
  const text = h => (h || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const chipOf = (name, d) => { const f = path.join(cScratch, name + ".html"); fs.writeFileSync(f, withData(tpl, "plan", JSON.stringify(d, null, 2))); const dom = dumpDom(f); if (dom == null) return null;
    const m = /<(span|div) class="chip status[^"]*">/.exec(dom); return m ? m[0] + inner(dom, m[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), m[1]) : ""; };
  const chipText = c => text(String(c || "").replace(/<ol class="stepbar"[\s\S]*?<\/ol>/, ""));
  const variant = f => { const d = JSON.parse(JSON.stringify(fxC)); f(d); return d; };
  const c0 = chipOf("as-is", fxC);
  if (c0 == null) cc.push(["the rendered chain chip (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else {
    cc.push(["a tracking board's chip reads the chain: landed of all, the unit waiting on you, the unit up next and its blocker", /^tracking issue · chain 1 of 11 landed · #47 waiting on you · #62 up next, blocked by #47$/.test(chipText(c0)) && /<ol class="stepbar" aria-label="#55: its units in landing order">/.test(c0) && !/building/.test(chipText(c0)), chipText(c0) || "no chip"]);
    const c1 = chipOf("run-at-plan", variant(d => { d.rows.find(r => r.id === "java-floor").unit.live.step = "plan"; d.rows.find(r => r.id === "java-floor").unit.live.resume = null; }));
    cc.push(["a unit whose run goes on reads its step from its mirror", /#47 in progress \(plan\)/.test(chipText(c1)), chipText(c1)]);
    const c2 = chipOf("planned", variant(d => { d.status = "planned"; d.rows.forEach(r => { r.asBuilt = { state: "pending", summary: "" }; delete r.unit.live; }); d.wip.step = "landing"; d.wip.current = []; d.wip.next = d.rows[0].id; }));
    cc.push(["before any unit starts it reads \"planned · M units\"", chipText(c2) === "tracking issue · chain planned · 11 units", chipText(c2)]);
    const c3 = chipOf("all-landed", variant(d => { d.status = "built"; d.asBuilt = { ref: "master", sha: "abcdef1", date: "2026-10-23" }; d.rows.forEach(r => { r.asBuilt = { state: "landed", summary: "Landed." }; delete r.unit.live; }); d.wip.step = "landed"; d.wip.current = []; d.wip.next = null; }));
    cc.push(["once every unit has landed it reads \"landed · M of M\"", chipText(c3) === "tracking issue · chain landed · 11 of 11" && !/<li class="(?:cur|todo)/.test(c3), chipText(c3)]);
    const c4 = chipOf("issue-board", JSON.parse(fs.readFileSync(sk("plan/examples/38-handshake-empty-name/plan.json"), "utf8")));
    cc.push(["an issue board keeps its status chip", /^status built$/.test(text(c4)), text(c4)]);
  }
  report(`the chain's progress on ${t.name}`, cc);
});

/* Conventions on the plan-board template, rendered through headless Chrome where a board is involved:
   - test levels are no sizing (GUIDANCE.md §4): levelrefs.js passes "L1 gating" … "L5 UAT", "Level 2 — component" and the C4
     levels, and finds none of the sizing's old forms, the work level's;
   - Impact colours are compatibility first (GUIDANCE.md §1; plan/RULES.md §2): breaking entries red, deprecations and other
     non-breaking changes worth noting yellow, the rest in their system's colour, the badges alike; the tab shows no planning
     information: every card solid whatever the basis, no standing pill, no changes-from-the-plan list, and check-board.js fails a
     copy that draws an Impact card dashed; check.js fails a "compat" that lowers an entry;
   - the As built tab shows how the impact differed from the plan (plan/RULES.md §2, Impact): impact.changes as solid cards in their
     system's colour, never red or yellow, each linking the Impact card it changed (a deep link opens it selected), a tracking
     board's unit changes under the unit's number and title, "None" once reconciled unchanged, nothing while still the plan's;
     while partly reconciled (basis "plan", changes accumulating as the work lands, a tracking board's as each unit lands) the
     changes so far with a line saying how far, "None so far" on a tracking board whose landed units changed nothing;
     check.js fails a change whose "entry" names no Impact entry and does not warn on changes under basis "plan";
   - system colours stay out of the status spectra (GUIDANCE.md §1; system/scripts/palette.js): every template's slots are the
     shared palette's and none is green, yellow, orange, amber, red or pink; check.js and check-board.js fail a copy with an orange
     slot, check-board.js from the CSS and from the computed colours alike;
   - the plan-board ledes are one short line;
   - a tracking board's WIP strip is bubbles (plan/RULES.md §3): the phase, a unit in progress, up next, and "waiting on you" only
     while something is halted;
   - merged branches are not shown (§3, "Branches"): a tracking board whose plan has landed and a landed issue board show no
     branch chip; a tracking board still planning does; a unit's live branch shows;
   - times show in the viewer's local time (GUIDANCE.md §6): every stamp is a <time> with its UTC value as datetime and title,
     checked against the UTC source so the result never depends on the machine's zone; check-board.js fails a raw stamp;
   - the timeline's four columns sit on bands on a desktop window and on none in the narrow layout;
   - every script refuses an unknown option, and --help prints the usage without touching a file. */
if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), nc = [], sc = path.join(out, "conventions"); fs.mkdirSync(sc, { recursive: true });
  const render = (name, d, hash, size) => { const f = path.join(sc, name + ".html"); fs.writeFileSync(f, withData(tpl, "plan", JSON.stringify(d, null, 2))); return dumpDom(f, hash, size); };
  const fx = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const sub = fx("verify/fixtures/sub-issue.plan.json"), trk = fx("verify/fixtures/tracking.plan.json"), ex = fx("plan/examples/38-handshake-empty-name/plan.json");
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

  const { levelRefs } = require(path.join(SKILL, "system", "scripts", "levelrefs.js"));
  const testLabels = ["L1 gating", "L2 component", "L3 integration", "L4a deterministic", "L4b e2e", "L4c non-functional", "L5 UAT", "L3 · integration", "L1 GATING", "L4C NON-FUNCTIONAL", "Level 2 — component", "Level 1 · System Context", "the Level-4c suite", "tests at levels 1 to 4c"];
  const workForms = ["L3", "a level-3 change", "level: 2", "(#61, level 3)", "escalated to level 4", "the work level"];
  nc.push(["levelrefs.js passes every test level's and C4 level's label", testLabels.every(s => !levelRefs(s).length), testLabels.filter(s => levelRefs(s).length).join(", ")]);
  nc.push(["levelrefs.js finds none of the grade's old forms, the work level's", workForms.every(s => !levelRefs(s).length), workForms.filter(s => levelRefs(s).length).join(", ")]);

  /* check.js on compat: a "compat" that lowers an entry fails; one that raises it passes */
  { const dir = path.join(sc, "docs", "plans", ex.slug); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const d = copy(ex); d.folder = `docs/plans/${ex.slug}`; d.impact.api[0] = { ...d.impact.api[0], change: "removed", compat: "notable" };
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir);
    const c = node(checkJs, dir, "--root", sc);
    nc.push(["check.js fails a \"compat\" that lowers a removed surface", c.status === 1 && /compat "notable" lowers an entry that is breaking/.test(c.stdout), lines(c, /^FAIL/) || "no failure"]);
    d.impact.api[0] = { ...ex.impact.api[0], compat: "breaking" }; fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, dir);
    const c2 = node(checkJs, dir, "--root", sc);
    nc.push(["check.js takes a \"compat\" that raises an entry, and warns that a breaking entry rides in a major release", c2.status === 0 && /a breaking entry .* rides in a major release/.test(c2.stdout), lines(c2, /^(FAIL|warn)/)]); }
  /* check.js on impact changes: an "entry" that names no Impact entry fails (the As built card would link nothing); one that names
     an entry passes; a unit's change carries no entry */
  { const dir = path.join(sc, "docs", "plans", ex.slug); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const d = copy(ex); d.folder = `docs/plans/${ex.slug}`; d.impact.changes = [{ what: "Verification case: a change from the planned impact.", why: "Verification case.", when: "landing", entry: `api.${ex.impact.api.length + 5}` }];
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir);
    const c = node(checkJs, dir, "--root", sc);
    nc.push(["check.js fails an impact change whose entry names no Impact entry", c.status === 1 && /entry "api\.\d+" names no entry/.test(c.stdout), lines(c, /^FAIL/) || "no failure"]);
    d.impact.changes[0].entry = "api.0"; d.impact.changes[0].system = d.systems[0].slug; fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, dir);
    const c2 = node(checkJs, dir, "--root", sc);
    nc.push(["check.js takes an impact change that names its entry and system", c2.status === 0, lines(c2, /^FAIL/)]);
    /* partly reconciled (plan/RULES.md §2, Impact): changes accumulate while basis is still "plan", and check.js does not warn */
    d.status = "building"; d.impact.basis = "plan"; fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, dir);
    const c3 = node(checkJs, dir, "--root", sc);
    nc.push(["check.js takes impact changes while the basis is still the plan's (partly reconciled), with no warning", !/impact\.changes records differences/.test(c3.stdout) && !/^FAIL.*impact/m.test(c3.stdout), lines(c3, /^(FAIL|warn).*impact/) || "no impact warning"]); }

  const dSub = render("sub-impact", sub, "impact");
  if (dSub == null) nc.push(["the rendered pages (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else {
    const p = inner(dSub, '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
    const cards = c => p.match(new RegExp(`<div class="bcard icard[^"]*"[^>]*data-compat="${c}"`, "g")) || [];
    nc.push(["Impact: the breaking entries are red cards (a breaking effect, a required adaptation that breaks, a removed surface, a raised step)", cards("breaking").length === 4 && cards("breaking").every(c => / cmp critical"/.test(c)), cards("breaking").join(" | ") || p.slice(0, 300)]);
    nc.push(["Impact: deprecations and other non-breaking changes worth noting are yellow cards", cards("notable").length === 3 && cards("notable").every(c => / cmp warning"/.test(c)), cards("notable").join(" | ")]);
    nc.push(["Impact: every other entry keeps its system's colour", cards("compatible").length === 3 && cards("compatible").every(c => !/ cmp /.test(c)), cards("compatible").join(" | ")]);
    nc.push(["Impact: the badges take the same colours, with their glyph and word", /class="badge critical"><b aria-hidden="true">!<\/b>breaking/.test(p) && /class="badge critical"><b aria-hidden="true">✕<\/b>removed/.test(p) && /class="badge warning"><b aria-hidden="true">⚠<\/b>deprecated/.test(p) && /class="badge critical"><b aria-hidden="true">!<\/b>required change/.test(p), "badge colours missing"]);
    nc.push(["Impact: a raised card says why in a pill, and the legend reads red and yellow as compatibility", /<span class="verdict-pill warning"><i aria-hidden="true">⚠<\/i>worth noting/.test(p) && /red: breaking/.test(p) && /yellow: worth noting/.test(p), text(inner(p, '<div class="legend" id="impact-key">', "div")).slice(0, 300)]);
    const dT = render("tracking-impact", trk, "impact"), pT = inner(dT, '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
    nc.push(["Impact: a red or yellow card on a planned impact is solid, like every card", /class="bcard icard cmp critical"/.test(pT) && /class="bcard icard cmp warning"/.test(pT) && !/icard[^"]*planned/.test(pT), (pT.match(/class="bcard icard[^"]*"/g) || ["no card"]).slice(0, 4).join(" | ")]);
    const am = copy(ex); am.impact.changes = [{ what: "Verification case: a change from the planned impact.", why: "Verification case.", when: "landing" }];
    const pA = inner(render("amended-impact", am, "impact"), '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
    nc.push(["Impact: an amended impact shows no standing pill and no list of changes from the plan", !/as built, amended/.test(pA) && !/Changes from the planned impact/.test(pA) && !/Verification case: a change from the planned impact/.test(pA) && /Downstream effects/.test(pA), text(pA).slice(0, 300)]);
    /* the As built tab shows how the impact differed from the plan (plan/RULES.md §2, Impact; GUIDANCE.md §1): impact.changes as
       solid cards in their system's colour (muted where none), never in the Impact tab's red or yellow, each linking the Impact card
       it changed; on a tracking board each unit's own changes under its number and title; "None" once reconciled with no change;
       nothing while the impact is still the plan's and unchanged. A deep link "#impact.<entry>" opens that card, selected. */
    const builtImp = dom => inner(dom, '<div id="built-impact">', "div");
    const bS = builtImp(render("sub-built", sub, "built")), chg = bS.match(/<div class="bcard ichg"[^>]*>/g) || [];
    nc.push(["As built: the impact's changes from the plan are cards, each linking the Impact card it changed", /Consequences: changes from the plan/.test(bS) && chg.length === sub.impact.changes.length && /href="#impact\.api\.0"/.test(bS) && /href="#impact\.downstream\.2"/.test(bS), `${chg.length} cards · ${text(bS).slice(0, 200)}`]);
    nc.push(["As built: an impact change takes its system's colour (its own, else its entry's; muted for none), solid, never red or yellow", chg[0] && chg[0].includes(`data-sys="${sub.impact.api[0].system}"`) && chg.slice(1).every(c => c.includes('data-sys=""')) && !/\b(cmp|badge|vp) (critical|warning|serious)\b/.test(bS) && !/planned/.test(chg.join(" ")), chg.join(" | ")]);
    const kS = inner(render("sub-built", sub, "built"), '<div class="legend" id="built-key">', "div");
    nc.push(["As built: the legend lists the muted bar for an impact change of no single system", /an impact change of no single system/.test(kS), text(kS).slice(0, 300)]);
    const bA = builtImp(render("amended-built", am, "built"));
    nc.push(["As built: an amended impact's change from the plan is listed there", /Verification case: a change from the planned impact/.test(bA), text(bA).slice(0, 200)]);
    const bE = builtImp(render("example-built", ex, "built"));
    nc.push(["As built: an impact reconciled with no change says so", /None: the impact as built is the impact the plan recorded/.test(bE) && !/class="bcard ichg"/.test(bE), text(bE).slice(0, 200)]);
    const pl = copy(ex); pl.status = "building"; pl.impact.basis = "plan"; pl.impact.changes = [];
    const bP = builtImp(render("planned-built", pl, "built"));
    nc.push(["As built: an impact still the plan's and unchanged shows the planned chip, dashed, and no change card", /class="verdict-pill neutral dashed"><i aria-hidden="true">…<\/i>planned/.test(bP) && /Nothing reconciled yet/.test(bP) && !/class="bcard ichg"/.test(bP), text(bP).slice(0, 200)]);
    const bu = trk.rows.find(r => r.unit && trk.impact.units.some(e => e.unit === r.id && (e.changes || []).length)), bT = builtImp(render("tracking-built", trk, "built"));
    nc.push(["As built: a tracking board lists each unit's own impact changes under its number and title, linking its unit card", !!bu && /<h4>Units<\/h4>/.test(bT) && bT.includes(`/issues/${bu.unit.issue}"`) && bT.includes(`href="${bu.unit.board}"`) && bT.includes(`href="#impact.unit.${bu.id}"`), text(bT).slice(0, 300)]);
    /* partly reconciled (plan/RULES.md §2, Impact): a tracking board's initiative impact accumulates changes as its units land, basis
       still "plan", and one line says how far it has got; with units landed and no change yet it says "None so far"; an issue
       board's changes recorded during implementation say so too */
    const landedN = trk.rows.filter(r => r.unit && ["landed", "as-planned", "amended", "deviated"].includes((r.asBuilt || {}).state)).length, unitsN = trk.rows.filter(r => r.unit && !["dropped", "deferred"].includes((r.asBuilt || {}).state)).length;
    nc.push(["As built: a tracking board's partly reconciled initiative impact shows its changes so far and how many units have landed", trk.impact.basis === "plan" && trk.impact.changes.length > 0 && /<h4>The initiative<\/h4>/.test(bT) && text(bT).includes(`So far, with ${landedN} of ${unitsN} units landed`) && /href="#impact\.downstream\.1"/.test(bT), text(bT).slice(0, 300)]);
    /* "None so far" only from recorded "no change" entries, never inferred from absence: a landed unit with no entry is named as not
       recorded yet, dashed, with its legend entry */
    const lu = trk.rows.find(r => r.unit && ["landed", "as-planned", "amended", "deviated"].includes((r.asBuilt || {}).state));
    const tn = copy(trk); tn.impact.changes = []; const dTn = render("tracking-unrecorded", tn, "built"), bTn = builtImp(dTn);
    nc.push(["As built: a tracking board whose landed unit recorded nothing does not say \"None so far\"; it names the unit as not recorded yet, dashed", !/None so far/.test(bTn) && /class="empty pend">Not recorded yet: /.test(bTn) && bTn.includes(`/issues/${lu.unit.issue}"`) && /dashed line: a landed unit whose effect on the impact is not recorded yet/.test(inner(dTn, '<div class="legend" id="built-key">', "div")), text(bTn).slice(0, 300)]);
    const ts = copy(trk); ts.impact.changes = [{ unit: lu.id, when: `#${lu.unit.issue} landing`, none: true }]; const bTs = builtImp(render("tracking-none-so-far", ts, "built"));
    nc.push(["As built: a tracking board whose landed units recorded \"no change\" says \"None so far\", naming them", /None so far: /.test(bTs) && text(bTs).includes(`recorded no change to the initiative's impact`) && !/Not recorded yet/.test(bTs), text(bTs).slice(0, 300)]);
    const pp = copy(am); pp.status = "building"; pp.impact.basis = "plan"; const bPp = builtImp(render("issue-partly", pp, "built"));
    nc.push(["As built: an issue board's impact changes recorded during implementation are shown, marked as so far", /So far, as implementation recorded them/.test(bPp) && /Verification case: a change from the planned impact/.test(bPp), text(bPp).slice(0, 300)]);
    /* a halted issue board keeps its detail beside the question it waits on (the tracking strip's rule); with no waitingOn the wait
       line falls back to the detail, which is then not drawn twice */
    const strip = dom => inner(dom, '<section class="wip[^"]*" id="wip"[^>]*>', "section");
    const hb = copy(ex); hb.status = "building"; hb.impact.basis = "plan"; Object.assign(hb.wip, { step: "halted", current: [], landing: null, detail: "Verification case: stage C is written; the reply text is open.", waitingOn: "Verification case: which refusal reply text to send.", resume: "implementation" });
    const sH = strip(render("issue-halted", hb, ""));
    nc.push(["WIP: a halted issue board shows its detail beside the question it waits on", /class="wip-wait"[^>]*>Waiting on the user: Verification case: which refusal reply text/.test(sH) && /class="wip-detail"[^>]*>Verification case: stage C is written/.test(sH), text(sH).slice(0, 300)]);
    const hn = copy(hb); hn.wip.waitingOn = null; const sN = strip(render("issue-halted-nowait", hn, ""));
    nc.push(["WIP: a halted issue board with no question stated shows its detail once, as the wait line", /Waiting on the user: Verification case: stage C is written/.test(sN) && !/class="wip-detail"/.test(sN), text(sN).slice(0, 300)]);
    const dDeep = inner(render("sub-deep", sub, "impact.api.0"), '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
    nc.push(["a deep link to an Impact entry opens the Impact tab with that card selected", /class="bcard icard[^"]*\bsel\b[^"]*"[^>]*data-imp="api\.0"/.test(dDeep), (dDeep.match(/class="bcard icard[^"]*"[^>]*data-imp="api\.0"/) || ["no card"])[0]]);

    /* check-board.js fails an Impact tab that shows planning: a copy of the tracking board whose Impact cards are drawn dashed */
    const fd = path.join(sc, "impact-dashed.html"); fs.writeFileSync(fd, withData(tpl, "plan", JSON.stringify(trk, null, 2)).replace("</style>", ".icard{border-style:dashed}</style>"));
    const rd = cp.spawnSync(process.execPath, [checker, fd, "--out", sc], { encoding: "utf8" });
    nc.push(["check-board.js fails an Impact tab that draws a card dashed", rd.status === 1 && /IMPACT SHOWS PLANNING/.test(rd.stdout || ""), (rd.stdout || "").split(/\r?\n/).filter(l => /impact|FAIL/.test(l)).join(" | ")]);

    /* the ledes */
    const lede = (dom, id) => text((dom.match(new RegExp(`<p class="lede" id="${id}">([\\s\\S]*?)</p>`)) || ["", ""])[1]);
    const dTl = render("tracking-timeline", trk), dEx = render("example-timeline", ex);
    nc.push(["the Timeline lede is one short line on both kinds of board", lede(dTl, "design-lede").length > 0 && lede(dTl, "design-lede").length <= 120 && lede(dEx, "design-lede").length <= 120, `${lede(dTl, "design-lede").length} / ${lede(dEx, "design-lede").length} characters`]);
    const ledes = (dEx.replace(/<script[\s\S]*?<\/script>/g, "").match(/<p class="lede"[^>]*>[\s\S]*?<\/p>/g) || []).map(text).filter(Boolean);
    nc.push(["every tab's lede is at most one short line", ledes.every(l => l.length <= 130), ledes.filter(l => l.length > 130).join(" | ")]);

    /* the bubbles and the branches */
    const wip = inner(dTl, '<section class="wip[^"]*"[^>]*>', "section"), chips = inner(dTl, '<div class="chips" id="chips">', "div");
    nc.push(["a tracking board's WIP strip is bubbles: the phase, the unit in progress, that unit's step panel in place of up next, and waiting on you while halted", /class="wipcard phase"/.test(wip) && /class="wipcard unit halted"/.test(wip) && /class="sp sp-held" data-step="landing"/.test(wip) && !/class="wipcard next upnext-ring"/.test(wip) && /class="wipcard wait"/.test(wip) && /UP NEXT/.test(wip), wip.slice(0, 300)]);
    const nm = copy(trk); nm.rows.forEach(r => { if (r.unit) delete r.unit.live; });
    const wipNm = inner(render("tracking-no-mirror", nm), '<section class="wip[^"]*"[^>]*>', "section");
    nc.push(["with no unit's run mirrored, the up-next card stays, with its blocker", /class="wipcard next upnext-ring beside"/.test(wipNm) && /blocked by/.test(inner(wipNm, '<div class="wipcard next upnext-ring[^"]*"[^>]*>', "div")) && !/class="sp[ "]/.test(wipNm), wipNm.slice(0, 300)]);
    const run = copy(trk), jf = run.rows.find(r => r.unit && r.unit.live); Object.assign(jf.unit.live, { step: "landing", resume: null, waitingOn: null });
    const wipRun = inner(render("tracking-running", run), '<section class="wip[^"]*"[^>]*>', "section");
    nc.push(["no \"waiting on you\" bubble while nothing is halted", !/class="wipcard wait"/.test(wipRun) && /class="wipcard unit"/.test(wipRun), wipRun.slice(0, 300)]);
    nc.push(["a tracking board whose plan has landed shows no branch chip; its unit's live branch still shows", !/<span class="ck">branch<\/span>/.test(chips) && wip.includes(jf.unit.live.branch), text(chips).slice(0, 300)]);
    const early = copy(trk); Object.assign(early, { status: "planned" }); early.wip = { ...early.wip, step: "architecture", current: ["considered"], next: null }; early.rows.forEach(r => { r.asBuilt = { state: "pending", summary: "" }; delete r.unit.live; });
    const chipsEarly = inner(render("tracking-planning", early), '<div class="chips" id="chips">', "div");
    nc.push(["a tracking board still planning shows its branch", chipsEarly.includes(`<span class="ck">branch</span> <b>${early.branch}</b>`), text(chipsEarly).slice(0, 300)]);
    const exB = copy(ex); exB.branch = exB.branch || "fix/issue-38-verification";
    const chipsEx = inner(render("example-branch", exB), '<div class="chips" id="chips">', "div");
    nc.push(["a landed issue board shows no branch chip", !/<span class="ck">branch<\/span>/.test(chipsEx), text(chipsEx).slice(0, 300)]);

    /* local times, checked against the UTC source */
    const stamp = trk.wip.updated, tm = new RegExp(`<time datetime="${stamp}" title="${stamp} \\(UTC\\)">([^<]+)</time>`).exec(wip);
    nc.push(["a stamp is shown as a <time> in local time, its UTC value as datetime and title", !!tm && !/\d{4}-\d{2}-\d{2}T/.test(tm[1]), tm ? tm[0] : "no <time> for wip.updated"]);
    const rawD = copy(trk); rawD.wip.detail = `Verification case: written at ${stamp}.`;
    const fr = path.join(sc, "raw-stamp.html"); fs.writeFileSync(fr, withData(tpl, "plan", JSON.stringify(rawD, null, 2)));
    const cr = cp.spawnSync(process.execPath, [checker, fr, "--out", sc], { encoding: "utf8" });
    nc.push(["check-board.js fails a stamp left raw in the text", cr.status === 1 && /RAW UTC STAMP shown as text/.test(cr.stdout || ""), (cr.stdout || "").split(/\r?\n/).filter(l => /times|FAIL/.test(l)).join(" | ")]);

    /* the column bands */
    const wide = render("example-wide", ex, "", "1920,1080"), narrow = render("example-narrow", ex, "", "520,900");
    const bands = dom => (dom.match(/<div class="band"/g) || []).length;
    nc.push(["the timeline's four columns sit on bands on a desktop window, and on none in the narrow layout", bands(wide) === 4 && bands(narrow) === 0, `${bands(wide)} wide, ${bands(narrow)} narrow`]);

    /* Landing Order (the tab once called Chain): its label, the old #chain link, the graph across the full width, and the inspector
       under it as bubbles once a unit is selected (a click injected into a scratch copy) */
    const pick = `<script>window.addEventListener("load",()=>setTimeout(()=>{const g=document.querySelector(".chainsvg .unit[data-row=\\"${jf.id}\\"]");if(g)g.dispatchEvent(new MouseEvent("click",{bubbles:true}));},600));</script>`;
    const fo = path.join(sc, "landing-order.html"); fs.writeFileSync(fo, withData(tpl, "plan", JSON.stringify(trk, null, 2)).replace("</body>", pick + "</body>"));
    const dO = dumpDom(fo, "chain", "1920,1080"), tabLabel = (dO.match(/<button class="tab"[^>]*id="t-landing-order"[^>]*>([^<]*)</) || ["", ""])[1];
    const svgW = +((dO.match(/<svg class="chainsvg" width="(\d+(?:\.\d+)?)"/) || [])[1] || 0), insp = inner(dO, '<aside class="inspector"[^>]*>', "aside");
    nc.push(["the tab reads \"Landing Order\", and a link to #chain still opens it", tabLabel === "Landing Order" && /<section class="view" role="tabpanel" id="p-landing-order"[^>]*>/.test(dO) && !/id="p-landing-order"[^>]*hidden/.test(dO), `label "${tabLabel}"`]);
    nc.push(["on a 1920 window the graph spans the content width and the inspector sits under it", svgW > 1500 && /<div class="stage below">/.test(dO), `svg ${svgW}px, stage ${(dO.match(/<div class="stage[^"]*">/) || ["?"])[0]}`]);
    nc.push(["a selected unit's inspector is cards in the inspector's order: what was selected, then each section", /<div class="icards"><div class="icard icard-head">/.test(insp) && (insp.match(/<div class="icard">/g) || []).length >= 2 && /Its run now/.test(insp), insp.slice(0, 300)]);
  }

  /* the palette (GUIDANCE.md §1; system/scripts/palette.js): every template's system colours are the shared palette's and none is in a
     status spectrum; a copy of the plan template with an orange slot fails check.js and check-board.js (its CSS, and the colour the
     browser computes) */
  { const P = require(path.join(SKILL, "system", "scripts", "palette.js"));
    const res = SETS.map(x => [x.name, P.paletteCheck(fs.readFileSync(sk(x.name), "utf8"))]);
    nc.push(["every template's system colours are the shared palette's, none in a status spectrum", res.every(([, r]) => r.tokens >= 6 && !r.problems.length && !r.warnings.length), res.filter(([, r]) => r.tokens < 6 || r.problems.length || r.warnings.length).map(([n, r]) => `${n}: ${r.tokens} tokens; ${[...r.problems, ...r.warnings].slice(0, 2).join("; ")}`).join(" | ")]);
    const allPal = [...P.PALETTE.light, ...P.PALETTE.dark];
    nc.push(["no slot of the shared palette is in a status spectrum, and every one is distinct", allPal.every(c => !P.inStatusHue(c)) && new Set(P.PALETTE.light).size === P.PALETTE.light.length && new Set(P.PALETTE.dark).size === P.PALETTE.dark.length, allPal.filter(c => P.inStatusHue(c)).join(", ")]);
    nc.push(["palette.js finds the status hues: orange, amber, green, red, pink", ["#eb6834", "#eda100", "#1baf7a", "#d03b3b", "#e87ba4"].every(c => P.inStatusHue(c)) && !P.inStatusHue("#7d879a"), ["#eb6834", "#eda100", "#1baf7a", "#d03b3b", "#e87ba4"].filter(c => !P.inStatusHue(c)).join(", ")]);
    const orange = tpl.replace("--sys-2:#653184;", "--sys-2:#eb6834;");
    const dir = path.join(sc, "docs", "plans", "38-orange-slot"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify({ ...ex, slug: "38-orange-slot", folder: "docs/plans/38-orange-slot" }, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), orange); node(embedJs, dir);
    const c = node(checkJs, dir, "--root", sc);
    nc.push(["check.js fails a board whose system slot is orange", orange !== tpl && c.status === 1 && /palette: --sys-2: #eb6834 is in a status spectrum/.test(c.stdout), lines(c, /palette/) || "no failure"]);
    const r = cp.spawnSync(process.execPath, [checker, path.join(dir, "dashboard.html"), "--out", sc], { encoding: "utf8" });
    /* without a browser (no --browser) the CSS half is checked and the computed colour, which needs one, is not run */
    if (/^CHECK browser: NOT RUN/m.test(r.stdout || "")) {
      nc.push(["check-board.js fails it from the CSS, without a browser", r.status === 1 && /CHECK palette: PALETTE IN STATUS HUE --sys-2/.test(r.stdout || ""), (r.stdout || "").split(/\r?\n/).filter(l => /palette/.test(l)).join(" | ")]);
      nc.push(["…and from the colour the browser computes", false, NEEDS_BROWSER]); }
    else nc.push(["check-board.js fails it, from the CSS and from the computed colour", r.status === 1 && /CHECK palette: PALETTE IN STATUS HUE --sys-2/.test(r.stdout || "") && /palette \(computed\).*PALETTE IN STATUS HUE --sys-2/.test(r.stdout || ""), (r.stdout || "").split(/\r?\n/).filter(l => /palette/.test(l)).join(" | ")]); }

  /* strict options: an unknown one fails before any file is touched; --help prints the usage */
  { const repo = path.join(sc, "cli"), bj = path.join(repo, "docs", "plans", "board.json"); fs.rmSync(repo, { recursive: true, force: true }); fs.mkdirSync(path.dirname(bj), { recursive: true });
    const sentinel = '{"sentinel":true}\n'; fs.writeFileSync(bj, sentinel);
    const run = (js, ...a) => cp.spawnSync(process.execPath, [path.join(SKILL, ...js.split("/")), ...a], { encoding: "utf8", cwd: repo });
    const h = run("plan/scripts/board.js", "--root", repo, "--help"), u = run("plan/scripts/board.js", "--root", repo, "--hepl");
    nc.push(["board.js --help prints the usage and leaves board.json alone", h.status === 0 && /usage: node board\.js/.test(h.stdout) && fs.readFileSync(bj, "utf8") === sentinel, `exit ${h.status}`]);
    nc.push(["board.js refuses an unknown option, exit 2, board.json untouched", u.status === 2 && /unknown option --hepl/.test(u.stderr) && fs.readFileSync(bj, "utf8") === sentinel, `exit ${u.status}: ${(u.stderr || "").split(/\r?\n/)[0]}`]);
    const others = [["plan/scripts/check.js", "x", "--bogus"], ["plan/scripts/embed.js", "x", "--bogus"], ["plan/scripts/new.js", "1", "x", "--bogus"], ["system/scripts/check-board.js", "x.html", "--bogus"], ["system/scripts/embed.js", "a", "b", "--bogus"], ["verify/verify-templates.js", "--bogus"]];
    const bad = others.filter(([js, ...a]) => { const r = run(js, ...a); return r.status !== 2 || !/unknown option --bogus/.test(r.stderr); });
    nc.push(["every other script refuses an unknown option with its usage, exit 2", !bad.length, bad.map(b => b[0]).join(", ")]);
    const helps = ["plan/scripts/check.js", "plan/scripts/embed.js", "plan/scripts/new.js", "system/scripts/check-board.js", "system/scripts/embed.js"].filter(js => { const r = run(js, "-h"); return r.status !== 0 || !/usage:/.test(r.stdout); });
    nc.push(["every script prints its usage for -h and exits 0", !helps.length, helps.join(", ")]); }
  report(`this run's conventions on ${t.name}`, nc);
});

/* A sub-issue of a signed-off tracking plan at "sized" (plan/RULES.md §2, columns 1-2; §4, sized): its board is born with the Gap
   and Considered columns filled from the parent's documents, with the gap and considered milestones, and no Verdict yet. In a
   scratch tree holding the tracking fixture (signed off: it has unit rows) and the unit's folder inside it: check.js passes such a
   board with no milestone warning and says so; it warns on one born empty; new.js --parent prints what to fill; the board renders
   the filled columns (the options in Considered) with no verdict and passes a light browser pass. */
if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), zc = [], scratch = path.join(out, "sized-sub-issue"); fs.rmSync(scratch, { recursive: true, force: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const trk = J("verify/fixtures/tracking.plan.json"), ex = J("plan/examples/38-handshake-empty-name/plan.json");
  const tdir = path.join(scratch, ...trk.folder.split("/")); fs.mkdirSync(tdir, { recursive: true });
  fs.writeFileSync(path.join(tdir, "plan.json"), JSON.stringify(trk, null, 2) + "\n"); fs.writeFileSync(path.join(tdir, "dashboard.html"), tpl);
  const u = trk.rows.find(r => r.unit && r.unit.issue && ((r.asBuilt || {}).state || "pending") === "pending"), name = `${u.unit.issue}-verification-unit`, sdir = path.join(tdir, name);
  const born = (rows, milestones) => ({ schema: "plan-board/1", repo: trk.repo, issue: u.unit.issue, slug: name, folder: `${trk.folder}/${name}`, kind: "issue",
    title: u.name, function: "Verification case: a unit's board at sized, its research and architecture done in the parent's run.", status: "planned",
    parent: { issue: trk.issue, board: null }, branch: null, baseline: trk.baseline, asBuilt: null, systems: (trk.systems || []).filter(s => s.slug === u.system),
    wip: { step: "plan", since: "2026-10-25T07:00:00Z", updated: "2026-10-25T07:00:00Z", detail: "Verification case: `plan.md` is being written now.", steps: ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "landing", "landed"],
      current: ["considered", "verdict"], next: null, qa: [], qaMax: 3, waitingOn: null, resume: null, blockers: { waitsOn: [], blocks: [] }, landing: null },
    milestones, trail: [], rows, impact: null, roadmap: null, followUps: [], documents: [], notes: {} });
  const filledRows = ex.rows.slice(0, 2).map(r => ({ id: r.id, name: r.name, group: r.group, system: u.system, where: r.where, gap: { ...r.gap, link: null, source: null },
    options: r.options.map(o => ({ ...o, link: null, source: null })), verdict: {}, asBuilt: { state: "pending", summary: "" } }));
  const ms = [{ column: "gap", label: "gap · from #" + trk.issue + "'s research", date: "2026-10-25" }, { column: "considered", label: "considered · from #" + trk.issue + "'s architecture", date: "2026-10-25" }];
  const write = d => { fs.rmSync(sdir, { recursive: true, force: true }); fs.mkdirSync(sdir, { recursive: true }); fs.writeFileSync(path.join(sdir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(sdir, "dashboard.html"), tpl); node(embedJs, sdir); return node(checkJs, sdir, "--root", scratch); };
  const c1 = write(born(filledRows, ms));
  zc.push(["check.js passes a sub-issue board born at sized with Gap and Considered filled, no Verdict, and no milestone warning", c1.status === 0 && /Gap and Considered filled from the parent's documents/.test(c1.stdout) && !/no "(gap|considered|verdict)" milestone/.test(c1.stdout) && !/signed off: its Gap and Considered/.test(c1.stdout), lines(c1, /^(FAIL|warn).*(milestone|options|signed off)/) || "clean"]);
  const dom = dumpDom(path.join(sdir, "dashboard.html"));
  if (dom != null) { const id = filledRows[0].id, cell = col => inner(dom, `<div class="cell ${col}[^"]*"[^>]*data-row="${id}"[^>]*>`, "div");
    const g = cell("gap"), c = cell("considered"), v = cell("verdict");
    zc.push(["the board renders the filled Gap and Considered columns with no verdict", !!g && !/Not yet written/.test(g) && (c.match(/<li>/g) || []).length === filledRows[0].options.length && /Not yet written/.test(v), `gap ${g ? "drawn" : "missing"} · ${(c.match(/<li>/g) || []).length} options · verdict ${/Not yet written/.test(v) ? "empty" : "written or missing"}`]);
    const r = cp.spawnSync(process.execPath, [checker, path.join(sdir, "dashboard.html"), "--out", scratch], { encoding: "utf8" });
    zc.push(["it passes a light browser pass", r.status === 0, (r.stdout || "").split(/\r?\n/).filter(l => /FAIL|ERROR|MISSING|NO LEGEND/.test(l)).join(" | ")]);
  } else zc.push(["the rendered sub-issue board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  const c2 = write(born([], []));
  zc.push(["check.js warns on a sub-issue board of a signed-off plan born with empty columns", /sub-issue of #\d+, whose tracking plan is signed off: its Gap and Considered columns/.test(c2.stdout) && /no rows/.test(c2.stdout), lines(c2, /signed off/) || "no warning"]);
  fs.rmSync(sdir, { recursive: true, force: true });
  const n = cp.spawnSync(process.execPath, [path.join(SKILL, "plan", "scripts", "new.js"), String(u.unit.issue), "verification-unit", "--root", scratch, "--parent", trk.folder.split("/").slice(2).join("/"), "--grade", "3", "--repo", trk.repo], { encoding: "utf8", cwd: scratch });
  zc.push(["new.js --parent under a signed-off tracking plan says to fill Gap and Considered from the parent's documents", n.status === 0 && /is a signed-off tracking plan: fill the Gap and Considered columns now/.test(n.stdout), (n.stdout || n.stderr || "").split(/\r?\n/).slice(0, 3).join(" | ")]);
  report(`a sub-issue born at sized under a signed-off tracking plan, on ${t.name}`, zc);
});

/* The FullPulse follows the step (plan/RULES.md §3, the step-to-column map; lib.js GLOW_MAP). check.js keeps quiet on a board whose
   wip.current is its step's row of the map and warns, naming the step's columns, on one that is not: an issue board at every step,
   a halted and an escalated board judged by wip.resume, a landed board not at all, and a tracking board in implementation (its
   units in progress, or nothing between units). new.js lays the foundation's wip.current from the map. The rendered page holds an
   escalated board's glow still, the ring alone, as a halted one's, and lets a running one breathe. */
if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), gc = [], scratch = path.join(out, "glow-map"); fs.rmSync(scratch, { recursive: true, force: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const ex = J("plan/examples/38-handshake-empty-name/plan.json"), trk = J("verify/fixtures/tracking.plan.json");
  const GW = /^warn {2}wip\.current .* does not match wip\.step/m, gwLine = r => lines(r, /does not match wip\.step|keeps the step-to-column map/) || "no glow line";
  const put = (d, dir) => { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir); return node(checkJs, dir, "--root", scratch); };
  const edir = path.join(scratch, "docs", "plans", ex.slug);
  const at = (step, current, resume) => { const d = copy(ex); d.folder = `docs/plans/${ex.slug}`; d.status = "building"; Object.assign(d.wip, { step, current, resume: resume || null, landing: null, waitingOn: step === "halted" ? "Verification case: a question for the user." : null }); return d; };
  const [r0, r1, r2] = ex.rows.map(r => r.id), C = id => id + ".considered";
  /* research: the rows being researched (wip.questions; lib.js researchGlow()), with the fallback to the whole Considered column */
  const Q = (question, rows, findings, state) => ({ question, rows, findings: findings || null, ...(state ? { state } : {}) });
  const rq = (cur, questions, o) => { o = o || {}; const d = at(o.step || "research", cur, o.resume); d.wip.questions = questions;
    d.trail = [...(d.trail || []), ...questions.filter(q => q.findings && !o.noTrail).map(q => ({ date: "2026-10-25", column: "gap", label: `Verification case: research returned, ${q.question}`, ref: q.findings }))]; return d; };
  [ // [what, board, warns? (true: the glow warning; a word: another warning, the glow quiet), what the warning must name]
    ["research with open questions glows their rows' Considered cells: quiet", rq([C(r0), C(r1)], [Q("q-one", [r0, r1]), Q("q-two", [r1])]), false],
    ["research with open questions glowing the whole column: warns", rq(["considered"], [Q("q-one", [r0, r1])]), true, /Considered cells of the rows the questions being researched or verified name/],
    ["research glowing a row no open question names: warns, naming it", rq([C(r0), C(r2)], [Q("q-one", [r0])]), true, /\.considered \(no question being researched or verified names its row\)/],
    ["a returned question's rows stop glowing, a row another open question names keeps glowing: quiet", rq([C(r1), C(r2)], [Q("q-one", [r0, r1], "research/q-one.md"), Q("q-two", [r1, r2])]), false],
    ["a returned question's row left glowing: warns", rq([C(r0), C(r1), C(r2)], [Q("q-one", [r0, r1], "research/q-one.md"), Q("q-two", [r1, r2])]), true, /no question being researched or verified names its row/],
    ["the verification (verification-started: every question verifying) glows every question's rows again: quiet", rq([C(r0), C(r1), C(r2)], [Q("q-one", [r0, r1], "research/q-one.md", "verifying"), Q("q-two", [r2], "research/q-two.md", "verifying")]), false],
    ["every question returned, the verification not started: the returned questions' rows glow: quiet", rq([C(r0), C(r1), C(r2)], [Q("q-one", [r0, r1], "research/q-one.md", "returned"), Q("q-two", [r2], "research/q-two.md", "returned")]), false],
    ["every question returned, the whole Considered column glowing instead: warns", rq(["considered"], [Q("q-one", [r0, r1], "research/q-one.md", "returned"), Q("q-two", [r2], "research/q-two.md", "returned")]), true, /Considered cells of the rows the returned questions awaiting verification name/],
    ["a question naming no row falls back to the whole Considered column: quiet", rq(["considered"], [Q("q-one", [r0]), Q("q-none", [])]), false],
    ["seven cells glow exactly, with no count limit and no fallback: quiet", rq(ex.rows.slice(0, 7).map(r => C(r.id)), [Q("q-wide", ex.rows.slice(0, 7).map(r => r.id), null, "researching")]), false],
    ["seven cells collapsed to the whole Considered column: warns", rq(["considered"], [Q("q-wide", ex.rows.slice(0, 7).map(r => r.id), null, "researching")]), true, /Considered cells of the rows the questions being researched or verified name/],
    ["a halt during research keeps the research glow: quiet", rq([C(r0)], [Q("q-one", [r0])], { step: "halted", resume: "research" }), false],
    ["a returned question whose findings the trail does not record: warns", rq([C(r1)], [Q("q-one", [r0], "research/q-one.md"), Q("q-two", [r1])], { noTrail: true }), "trail", /the trail records no entry with that ref/],
    ["questions not complete once the run is past research: warns", rq(["considered", "verdict"], [Q("q-one", [r0], "research/q-one.md")], { step: "plan" }), "past", /researched sets every question complete/],
    ["complete questions kept at the plan step (the green ring until plan-accepted): no question warning", rq(["considered", "verdict"], [Q("q-one", [r0], "research/q-one.md", "complete")], { step: "plan" }), "kept", /^(?![\s\S]*wip\.questions (records|at "plan"))/],
    ["questions left once the plan is accepted: warns", rq([], [Q("q-one", [r0], "research/q-one.md", "complete")], { step: "branch" }), "accepted", /plan-accepted clears them/],
    ["a question naming an id that is not a row: warns", rq([C(r0)], [Q("q-one", [r0, "no-such-row"])]), "row", /names "no-such-row", which is not a row of this board/]
  ].forEach(([what, d, warns, names]) => {
    const c = put(d, edir), w = GW.test(c.stdout);
    gc.push([what, warns === true ? w && names.test(c.stdout) : warns ? !w && names.test(c.stdout) : !w && /keeps the step-to-column map/.test(c.stdout), lines(c, /does not match wip\.step|keeps the step-to-column map|wip\.questions/) || "no glow line"]);
  });
  { const c = put(rq([C(r0)], [Q("q-one", [r0]), Q("q-one", "r0")]), edir);
    gc.push(["check.js fails a malformed wip.questions (a question twice, rows not an array)", c.status === 1 && /a second entry for question "q-one"/.test(c.stdout) && /rows must be an array of row ids/.test(c.stdout), lines(c, /^FAIL/) || "no failure"]); }
  { const c = put(rq([C(r0)], [Q("q-one", [r0], null, "researched"), Q("q-two", [r1], null, "verifying"), Q("q-three", [r2], "research/q-three.md", "researching")]), edir);
    gc.push(["check.js fails a question state that is not one of the five, a verifying question with no findings, a researching one with findings", c.status === 1 && /\.state must be one of planning, researching, returned, verifying, complete/.test(c.stdout) && /"q-two"\) is "verifying" but records no findings/.test(c.stdout) && /"q-three"\) is "researching" but records findings/.test(c.stdout), lines(c, /^FAIL/) || "no failure"]); }
  { const c = put(rq([C(r0)], [Q("q-one", [r0])]), edir);
    gc.push(["check.js warns on a question that records no state (written before the states), naming what it reads as", /\("q-one"\) records no state: it reads "researching"/.test(c.stdout), lines(c, /records no state/) || "no warning"]); }
  [ // [step, wip.current, wip.resume, warns?, what the warning must name]
    ["sizing", [], null, false], ["sizing", ["gap"], null, true, /map glows nothing/],
    ["interview", [], null, false], ["interview", [`${r0}.gap`], null, false], ["interview", ["verdict"], null, true, /the cell the question concerns/],
    ["research", ["considered"], null, false], ["research", ["gap"], null, true, /whole Considered column, as \["considered"\] \(the fallback: no research question is recorded yet\)/],
    ["architecture", ["considered"], null, false],
    ["plan", ["considered", "verdict"], null, false], ["plan", ["verdict"], null, true, /considered missing/],
    ["branch", [], null, false], ["branch", ["verdict"], null, true, /map glows nothing/],
    ["implementation", [`${r0}.built`, `${r1}.built`], null, false], ["implementation", [`${r0}.verdict`], null, true, /off the map: [^ ]*\.verdict/],
    // no stage is current (none recorded): the whole As built column glows, and an empty glow is off the map
    ["implementation", ["built"], null, false], ["implementation", [], null, true, /nothing named \(the whole column, \["built"\], glows\)/],
    ["qa", ["built"], null, false], ["qa", [`${r1}.built`], null, true, /As built \("built"\) column/],
    ["remediation", [`${r1}.built`], null, false], ["remediation", ["built"], null, false], ["remediation", [`${r1}.verdict`], null, true, /qa findings touch/],
    ["landing", [], null, false], ["landing", ["built"], null, true, /map glows nothing/],
    ["halted", ["considered", "verdict"], "plan", false], ["halted", ["built"], "plan", true, /stopped in "plan", wip\.resume/],
    ["escalated", [`${r0}.built`], "implementation", false], ["escalated", ["considered"], "implementation", true, /stopped in "implementation"/]
  ].forEach(([step, cur, resume, warns, names]) => {
    const c = put(at(step, cur, resume), edir), w = GW.test(c.stdout);
    gc.push([`${step}${resume ? ` (resume ${resume})` : ""} with ${JSON.stringify(cur)}: check.js ${warns ? "warns" : "keeps quiet"}`, warns ? w && names.test(c.stdout) : !w && /keeps the step-to-column map/.test(c.stdout), gwLine(c)]);
  });
  { const c = put(copy(ex), edir); gc.push(["a landed board: no glow warning (its glow is off)", !GW.test(c.stdout), gwLine(c)]); }
  /* the rendered page: an escalated board holds its glow still, as a halted one does; a running one breathes */
  const cellCls = dom => ((dom || "").match(new RegExp(`<div class="cell built[^"]*"[^>]*data-row="${r0}"`)) || [""])[0];
  const stepCls = dom => ((inner(dom || "", '<section class="wip[^"]*"[^>]*>', "section").match(/<li class="cur[^"]*"/)) || [""])[0];
  if (chrome) {
    put(at("escalated", [`${r0}.built`], "implementation"), edir); const dE = dumpDom(path.join(edir, "dashboard.html"));
    gc.push(["an escalated board's FullPulse is the Ring alone, on its cell and its current step", / held"/.test(cellCls(dE)) && !/ fullpulse"/.test(cellCls(dE)) && /cur held"/.test(stepCls(dE)), `${cellCls(dE)} · ${stepCls(dE)}`]);
    put(at("implementation", [`${r0}.built`]), edir); const dI = dumpDom(path.join(edir, "dashboard.html"));
    gc.push(["a running board's FullPulse breathes, on its cell and its current step", / fullpulse"/.test(cellCls(dI)) && /cur fullpulse"/.test(stepCls(dI)), `${cellCls(dI)} · ${stepCls(dI)}`]);
  } else gc.push(["the rendered glow (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  /* a tracking board: its units in progress, or nothing between units; never a unit's other cell */
  const tdir = path.join(scratch, ...trk.folder.split("/")), unitCur = (trk.wip.current || [])[0];
  { const c = put(copy(trk), tdir); gc.push([`a tracking board in implementation with its unit in progress (${JSON.stringify(trk.wip.current)}): check.js keeps quiet`, !GW.test(c.stdout) && /keeps the step-to-column map/.test(c.stdout), gwLine(c)]); }
  { const d = copy(trk); d.wip.current = []; const c = put(d, tdir); gc.push(["a tracking board in implementation between units (nothing in progress): check.js keeps quiet", !GW.test(c.stdout), gwLine(c)]); }
  { const d = copy(trk); d.wip.current = [String(unitCur).split(".")[0] + ".verdict"]; const c = put(d, tdir); gc.push(["a tracking board glowing a unit's Verdict in implementation: check.js warns, naming the units in progress", GW.test(c.stdout) && /As built cells of the units in progress/.test(c.stdout), gwLine(c)]); }
  /* new.js: the foundation's wip.current is its step's columns */
  const nroot = path.join(scratch, "new"); fs.mkdirSync(path.join(nroot, "docs", "plans"), { recursive: true });
  /* research: nothing, since a new board has no rows (research planning on a rowless board glows nothing) */
  const born = [["research", []], ["plan", ["considered", "verdict"]], ["interview", []]].map(([step, want], i) => {
    const r = cp.spawnSync(process.execPath, [path.join(SKILL, "plan", "scripts", "new.js"), String(900 + i), `glow-${step}`, "--root", nroot, "--step", step, "--grade", "3", "--repo", "owner/name"], { encoding: "utf8", cwd: nroot });
    let got = null; try { const pw = JSON.parse(fs.readFileSync(path.join(nroot, "docs", "plans", `${900 + i}-glow-${step}`, "plan.json"), "utf8")).wip; got = Array.isArray(pw.questions) && !pw.questions.length ? pw.current : "no empty wip.questions"; } catch (e) { /* reported below */ }
    return [step, want, got, r.status];
  });
  gc.push(["new.js lays wip.current from the map (research nothing on its rowless board, plan considered and verdict, interview nothing) and wip.questions empty", born.every(([, want, got, s]) => s === 0 && JSON.stringify(got) === JSON.stringify(want)), born.map(([st, w, g, s]) => `${st}: ${JSON.stringify(g)} (want ${JSON.stringify(w)}, exit ${s})`).join("; ")]);
  report(`the FullPulse follows the step on ${t.name}`, gc);
});

/* The impact's reconciliation state (plan/RULES.md §2, Impact; §5; §8), derived and never stored, in each runtime that derives or
   shows it:
   - lib.js reconciliation(), the scripts' one derivation: planned, partial and as-built on an issue board and a tracking board (a
     unit landed with nothing recorded is partial too), null while no impact is recorded;
   - the plan-board template (reconciliationOf()): the chip on the As built tab in all three states, on an issue board and a tracking
     board, with its legend entry: planned dashed and neutral, partly reconciled yellow (n of M units on a tracking board), as built
     green; nothing on the Impact tab;
   - check.js prints the derived state; warns on a landed unit with no impact.changes entry, and not once it records "no change";
     names a change whose "when" names the unit but carries no "unit"; warns on an as-built impact with a landed unit unrecorded;
     fails a "no change" entry on an issue board;
   - board.js writes each row's "reconciliation" into board.json (planned, partial with n of M on the tracking issue, as-built, null
     for a row with no board of its own), check.js takes it, and the repository work board shows it in the State cell with its legend. */
if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), rc = [], sc = path.join(out, "reconciliation"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const { reconciliation } = require(path.join(SKILL, "plan", "scripts", "lib.js"));
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const trk = J("verify/fixtures/tracking.plan.json"), ex = J("plan/examples/38-handshake-empty-name/plan.json");
  const LANDED = ["landed", "as-planned", "amended", "deviated"], lu = trk.rows.find(r => r.unit && LANDED.includes((r.asBuilt || {}).state));
  /* the six boards: an issue board and a tracking board in each state */
  const iPlanned = copy(ex); iPlanned.status = "building"; iPlanned.impact.basis = "plan"; iPlanned.impact.changes = [];
  const iPartial = copy(iPlanned); iPartial.impact.changes = [{ what: "Verification case: a deviation that changed the impact.", why: "Verification case.", when: "Stage B", entry: "api.0" }];
  const iBuilt = copy(ex);
  const tPlanned = copy(trk); Object.assign(tPlanned, { status: "planned" }); tPlanned.rows.forEach(r => { r.asBuilt = { state: "pending", summary: "" }; delete r.unit.live; });
  tPlanned.wip = { ...tPlanned.wip, step: "landing", current: [], next: tPlanned.rows[0].id }; tPlanned.impact.changes = []; tPlanned.impact.units = [];
  const tPartial = copy(trk);
  const tBuilt = copy(trk); Object.assign(tBuilt, { status: "built", asBuilt: { ref: "master", sha: "abcdef1", date: "2026-10-25" } });
  tBuilt.rows.forEach(r => { r.asBuilt = { state: "landed", summary: "Landed." }; delete r.unit.live; }); tBuilt.wip = { ...tBuilt.wip, step: "landed", current: [], next: null };
  tBuilt.impact.basis = "as-built"; tBuilt.impact.units.forEach(e => { e.basis = "as-built"; });
  tBuilt.impact.changes = [...tBuilt.impact.changes, ...tBuilt.rows.filter(r => r.unit && r.id !== lu.id).map(r => ({ unit: r.id, when: `#${r.unit.issue} landing`, none: true }))];
  const B = { "issue · planned": [iPlanned, "planned"], "issue · partial": [iPartial, "partial"], "issue · as-built": [iBuilt, "as-built"],
    "tracking · planned": [tPlanned, "planned"], "tracking · partial": [tPartial, "partial"], "tracking · as-built": [tBuilt, "as-built"] };
  const landedOnly = copy(trk); landedOnly.impact.changes = [];
  const derived = Object.entries(B).map(([k, [d, want]]) => [k, (reconciliation(d) || {}).state, want]);
  rc.push(["lib.js reconciliation() derives planned, partial and as-built on an issue board and a tracking board", derived.every(([, got, want]) => got === want), derived.map(([k, g, w]) => `${k}: ${g} (want ${w})`).join("; ")]);
  const lo = reconciliation(landedOnly);
  rc.push(["a tracking board with a unit landed and nothing recorded is partial, with that unit unrecorded; no impact is null", lo.state === "partial" && lo.landed === 1 && lo.total === 11 && lo.unrecorded.join() === lu.id && reconciliation({ ...ex, impact: null }) === null, JSON.stringify(lo)]);
  /* the chip, rendered */
  const render = (name, d, hash) => { const f = path.join(sc, name + ".html"); fs.writeFileSync(f, withData(tpl, "plan", JSON.stringify(d, null, 2))); return dumpDom(f, hash); };
  const CHIP = { planned: /<p class="q recon"><span class="verdict-pill neutral dashed"><i aria-hidden="true">…<\/i>planned<\/span>/, partial: /<p class="q recon"><span class="verdict-pill warning"><i aria-hidden="true">◐<\/i>partly reconciled( · \d+ of \d+ units?)?<\/span>/, "as-built": /<p class="q recon"><span class="verdict-pill good"><i aria-hidden="true">✓<\/i>as built<\/span>/ };
  const KEY = { planned: /impact planned: the plan's/, partial: /impact partly reconciled: changes recorded/, "as-built": /impact as built: reconciled with the build/ };
  const seen = [];
  Object.entries(B).forEach(([k, [d, want]], i) => {
    const dom = render("chip-" + i, d, "built"); if (dom == null) return;
    const bi = inner(dom, '<div id="built-impact">', "div"), key = inner(dom, '<div class="legend" id="built-key">', "div"), imp = inner(dom, '<section class="bsub" role="tabpanel" id="p-impact"[^>]*>', "section");
    const others = Object.keys(CHIP).filter(s => s !== want);
    seen.push([k, CHIP[want].test(bi) && others.every(s => !CHIP[s].test(bi)) && KEY[want].test(key) && others.every(s => !KEY[s].test(key)) && !/class="q recon"/.test(imp), (bi.match(/<p class="q recon">[\s\S]*?<\/p>/) || ["no chip"])[0].slice(0, 200)]);
  });
  if (!seen.length) rc.push(["the rendered chip (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else seen.forEach(([k, okv, got]) => rc.push([`the As built tab's chip reads the derived state, with its legend entry, and the Impact tab has none: ${k}`, okv, got]));
  const dT = render("chip-trk-n", tPartial, "built");
  if (dT != null) rc.push(["a tracking board's partly reconciled chip says how many units have landed", /partly reconciled · 1 of 11 units<\/span>/.test(inner(dT, '<div id="built-impact">', "div")), (inner(dT, '<div id="built-impact">', "div").match(/<p class="q recon">[\s\S]*?<\/p>/) || ["no chip"])[0]]);
  /* check.js: the derived state, the per-unit entry, the inconsistencies */
  const chk = (name, d) => { const dir = path.join(sc, "tree", "docs", "plans", ...(d.folder.split("/").slice(2))); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl); node(embedJs, dir); return node(checkJs, dir, "--root", path.join(sc, "tree")); };
  const stateLine = r => ((r.stdout || "").match(/^ok {4}impact: reconciliation (\S+)/m) || [])[1];
  const printed = Object.entries(B).map(([k, [d, want]]) => { const dd = copy(d); if (!dd.folder.startsWith("docs/plans/")) dd.folder = "docs/plans/" + dd.slug; return [k, stateLine(chk("p-" + k.replace(/\W+/g, "-"), dd)), want]; });
  rc.push(["check.js prints the derived state on every board", printed.every(([, g, w]) => g === w), printed.map(([k, g, w]) => `${k}: ${g} (want ${w})`).join("; ")]);
  const per = new RegExp(`unit "${lu.id}" \\(#${lu.unit.issue}\\) has landed and impact\\.changes records nothing for it`);
  const c1 = chk("u-none", landedOnly);
  rc.push(["check.js warns on a landed unit with no impact.changes entry", per.test(c1.stdout) && c1.status === 0, lines(c1, /impact\.changes records nothing/) || "no warning"]);
  const named = copy(landedOnly); named.impact.changes = [{ what: "Verification case: a change.", why: "Verification case.", when: `#${lu.unit.issue} landing` }];
  const c2 = chk("u-when", named);
  rc.push(["the warning names a change whose \"when\" names the unit's landing but carries no \"unit\"", per.test(c2.stdout) && /impact\.changes\[0\] names #\d+ in "when" but carries no unit/.test(c2.stdout), lines(c2, /records nothing/) || "no warning"]);
  const noneE = copy(landedOnly); noneE.impact.changes = [{ unit: lu.id, when: `#${lu.unit.issue} landing`, none: true }];
  const c3 = chk("u-recorded", noneE);
  rc.push(["check.js takes a landed unit's \"no change\" entry, with no warning", c3.status === 0 && !per.test(c3.stdout) && !/no change/.test(lines(c3, /^warn/)), lines(c3, /^(FAIL|warn).*(no change|records nothing)/) || "no warning"]);
  const c4 = chk("u-tracking-fixture", copy(trk));
  rc.push(["the tracking fixture records its landed unit's change with its unit, and check.js does not warn", c4.status === 0 && !per.test(c4.stdout), lines(c4, /records nothing|^FAIL/) || "no warning"]);
  const inc = copy(landedOnly); inc.impact.basis = "as-built";
  const c5 = chk("u-inconsistent", inc);
  rc.push(["check.js warns that an as-built impact with a landed unit unrecorded, and units still to land, is inconsistent", /inconsistent: the impact is reconciled \(basis as-built\), but unit/.test(c5.stdout) && /inconsistent: the initiative's impact is reconciled \(basis as-built\), but 10 of 11 units have not landed/.test(c5.stdout), lines(c5, /inconsistent/) || "no warning"]);
  const iss = copy(ex); iss.folder = "docs/plans/" + iss.slug; iss.impact.changes = [{ unit: "x", when: "#1 landing", none: true }];
  const c6 = chk("u-issue", iss);
  rc.push(["check.js fails a \"no change\" entry on an issue board", c6.status === 1 && /a "no change" entry \(none: true\) records a unit's landing, and an issue board has no units/.test(c6.stdout), lines(c6, /^FAIL/) || "no failure"]);
  const c7 = chk("u-built", tBuilt);
  rc.push(["check.js passes a tracking board reconciled whole, every landed unit's effect recorded", c7.status === 0 && stateLine(c7) === "as-built" && !/records nothing|inconsistent/.test(c7.stdout), lines(c7, /^(FAIL|warn).*(impact|inconsistent)/) || "clean"]);
  report(`the derived reconciliation state on ${t.name}`, rc);
});
/* board.js writes the derived state into board.json, and the repository work board shows it */
if (runs()) targets.filter(t => t.block === "board" && t.file === "board.html").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), wc = [], repo = path.join(out, "reconciliation-board"); fs.rmSync(repo, { recursive: true, force: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const ex = J("plan/examples/38-handshake-empty-name/plan.json"), trk = J("verify/fixtures/tracking.plan.json"), ptpl = fs.readFileSync(sk("templates/work/dashboard.html"), "utf8");
  const put = (d, issue, slug, f) => { const x = copy(d); Object.assign(x, { issue, slug, folder: `docs/plans/${slug}` }); f(x); const dir = path.join(repo, "docs", "plans", slug); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(x, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), ptpl); node(embedJs, dir); };
  put(ex, 101, "101-planned", x => { x.status = "building"; x.impact.basis = "plan"; x.impact.changes = []; });
  put(ex, 102, "102-partial", x => { x.status = "building"; x.impact.basis = "plan"; x.impact.changes = [{ what: "Verification case.", why: "Verification case.", when: "Stage B" }]; });
  put(ex, 103, "103-built", () => {});
  put(ex, 104, "104-no-impact", x => { x.status = "building"; x.impact = null; });
  put(trk, 155, "155-tracking", () => {});
  const r = cp.spawnSync(process.execPath, [path.join(SKILL, "plan", "scripts", "board.js"), "--root", repo, "--no-gh"], { encoding: "utf8", cwd: repo });
  let b = null; try { b = JSON.parse(fs.readFileSync(path.join(repo, "docs", "plans", "board.json"), "utf8")); } catch (e) { /* none written */ }
  const rowOf = n => ((b && b.rows) || []).find(x => x.issue === n) || {}, rcOf = n => JSON.stringify(rowOf(n).reconciliation);
  const unit = trk.rows.find(x => x.unit && x.unit.issue && !x.unit.board);
  wc.push(["board.js writes each row's reconciliation into board.json: planned, partial, as-built, null with no impact, n of M on a tracking issue, null on a unit with no board", r.status === 0 && rcOf(101) === '{"state":"planned","landed":null,"total":null}' && rcOf(102) === '{"state":"partial","landed":null,"total":null}' && rcOf(103) === '{"state":"as-built","landed":null,"total":null}' && rcOf(104) === "null" && rcOf(155) === '{"state":"partial","landed":1,"total":11}' && rcOf(unit.unit.issue) === "null",
    r.status ? (r.stderr || r.stdout).slice(0, 300) : [101, 102, 103, 104, 155, unit.unit.issue].map(n => `#${n} ${rcOf(n)}`).join("; ")]);
  const c = node(checkJs, path.join(repo, "docs", "plans"), "--root", repo);
  wc.push(["check.js takes board.json's reconciliation and prints the count", c.status === 0 && /impact reconciliation 1 planned, 2 partly reconciled, 1 as built/.test(c.stdout), lines(c, /reconciliation|^FAIL/) || "nothing printed"]);
  if (b) { const bad = copy(b); bad.rows[0].reconciliation = { state: "partly" }; fs.writeFileSync(path.join(repo, "docs", "plans", "board.json"), JSON.stringify(bad, null, 2) + "\n"); node(embedJs, path.join(repo, "docs", "plans"));
    const c2 = node(checkJs, path.join(repo, "docs", "plans"), "--root", repo);
    wc.push(["check.js fails a reconciliation state that is not one of the three", c2.status === 1 && /reconciliation must be null or/.test(c2.stdout), lines(c2, /^FAIL/) || "no failure"]); }
  const f = path.join(out, "reconciliation-board-fixture.html"); fs.writeFileSync(f, withData(tpl, "board", fs.readFileSync(sk("verify/fixtures/work-board.json"), "utf8")));
  const dom = dumpDom(f);
  if (dom == null) wc.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else { const key = inner(dom, '<div class="legend" id="runs-key">', "div");
    wc.push(["the repository work board shows the derived state in the State cell, with its legend: the tracking issue partly reconciled with n of M, a landed issue as built", /<span class="verdict-pill warning"><i aria-hidden="true">◐<\/i>impact partly reconciled · 1 of 11<\/span>/.test(dom) && /<span class="verdict-pill good"><i aria-hidden="true">✓<\/i>impact as built<\/span>/.test(dom) && /impact partly reconciled<\/span> changes recorded as the work lands/.test(key) && /impact as built<\/span> reconciled with the build/.test(key) && !/impact planned<\/span>/.test(key), key.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(-260)]); }
  report(`the derived reconciliation state on ${t.name}`, wc);
});

if (runs()) targets.filter(t => t.block === "board" && t.file === "board.html").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), b = JSON.parse(fs.readFileSync(sk("verify/fixtures/work-board.json"), "utf8"));
  const scratch = path.join(out, "issue-links-work-board"), dir = path.join(scratch, "docs", "plans");
  const setup = html => { fs.rmSync(scratch, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    (b.rows || []).filter(r => r.board).forEach(r => stub(path.join(dir, path.dirname(r.board))));
    fs.writeFileSync(path.join(dir, "board.json"), JSON.stringify(b, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "index.html"), html); node(embedJs, dir); };
  const track = (b.rows || []).find(r => r.board && !r.parent), next = (b.rows || []).find(r => r.status === "next" && (r.blockedBy || []).length);
  const cases = [];
  if (!track || !next) { console.log(`FAILED   issue links on ${t.name}: the work-board fixture needs a tracking row with a board and a blocked next unit`); linkFailures++; return; }
  setup(tpl); let c = node(checkJs, dir, "--root", scratch);
  cases.push(["check.js is silent on the current template", c.status === 0 && !warned(c), lines(c, /^(FAIL|warn)/)]);
  const dom = dumpDom(path.join(dir, "index.html"));
  if (dom != null) {
    const kpis = inner(dom, '<div class="kpis" id="kpis">', "div");
    const row = (dom.match(new RegExp(`<tr class="run[^"]*"[^>]*><td>(?:<button[^>]*></button>)?<span class="t"><a [^>]*>#${next.issue}<[\\s\\S]*?</tr>`)) || [""])[0];
    const trow0 = (dom.match(new RegExp(`<tr class="run[^"]*"[^>]*><td>(?:<button[^>]*></button>)?<span class="t"><a [^>]*>#${track.issue}</a>[\\s\\S]*?</tr>`)) || [""])[0];
    cases.push([`#${track.issue}'s number links GitHub and its title its board, as the first line of its own tree, with no GitHub ↗ and no group heading for it`, trow0.includes(`/issues/${track.issue}"`) && trow0.includes(`href="${track.board}"`) && !/class="gh"/.test(trow0), trow0.slice(0, 400)]);
    cases.push([`#${next.issue}, a unit of #${track.issue}, is its tree child, so no "part of" line; "part of" stays only where the parent is not drawn`, !/part of </.test(row) && /data-up="${track.issue}"/.test(row), row.slice(0, 600)]);
    cases.push([`the "blocked by" tag of #${next.issue} links #${next.blockedBy[0].issue}`, /blocked by <a /.test(row), row.slice(0, 600)]);
    cases.push(["the Up next count links its units", new RegExp(`<a [^>]*>#${next.issue}</a> · not started`).test(kpis), kpis.slice(0, 400)]);
    /* the tracking issue's state cell shows its chain's progress in place of a bare "building" (plan/RULES.md §3) */
    const trow = trow0, cell = (trow.match(/<div class="chainsum">[\s\S]*?<\/div>/) || [""])[0];
    cases.push([`#${track.issue}'s state cell reads its chain, not "building"`, /1 of 11 landed/.test(cell) && /#47<\/a> in progress \(implementation\)/.test(cell) && /#62<\/a> up next, blocked by <a /.test(cell) && !/>building</.test(trow), cell.slice(0, 500) || trow.slice(0, 500)]);
    /* …and its units as a StepBar on a row of their own under it, in place of the thin bar */
    cases.push([`#${track.issue}'s units drawn as a StepBar on a row of their own under its row, no thin bar`, !/class="cbar"/.test(cell) && dom.includes(trow + '<tr class="chainrow"><td colspan="6"><ol class="stepbar"'), (dom.slice(dom.indexOf(trow) + trow.length, dom.indexOf(trow) + trow.length + 200)) || "no row"]);
  } else cases.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  setup(tpl.replace("const ISSUE_BOARDS=", "const SUB_BOARDS=")); c = node(checkJs, dir, "--root", scratch);
  cases.push([`check.js warns on a template of the sub-issue rule alone and names #${track.issue}'s group heading`, new RegExp(`#${track.issue} has a board .*its group heading`).test(c.stdout), lines(c, /^warn/) || "no warning"]);
  report(`issue links on ${t.name}`, cases);
});

/* The plan-board improvements carried to the other dashboard types (GUIDANCE.md §11), rendered through headless
   Chrome:
   - every tab's lede is at most one short line (GUIDANCE.md §2), on both system templates and on the repository work board, committed and live;
   - the wide desktop layout (GUIDANCE.md §6): on a 1920 x 1080 window a system and a supersystem board use most of the window, the
     inspector widens to 360 px and a fixed-aspect diagram stops at 1280 px; at 1400 px the board keeps its 1280 px measure;
   - board links on a system or supersystem board (GUIDANCE.md §5; system/RULES.md §2, §6): with a board for #7 in BOARDS, a title
     written <a data-board="7"> opens it and a lone <a data-issue="7"> opens it; with none, the title is plain text and a lone #n opens
     the GitHub issue; the supersystem's planned card and inspector link "planned by #7" through ilink(); check-board.js fails a BOARDS
     entry whose file is not there, and passes the one that is. */
if (runs()) targets.filter(t => !t.block || (t.block === "board" && t.file === "board.html")).forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), cc = [], sc = path.join(out, "conventions-" + path.basename(t.file, ".html"));
  fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
  const write = (name, html) => { const f = path.join(sc, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); return f; };
  const ledesOf = dom => (dom.match(/<p class="lede"[^>]*>[\s\S]*?<\/p>/g) || []).map(text).filter(Boolean);
  if (t.block === "board") {
    const b = fs.readFileSync(sk("verify/fixtures/work-board.json"), "utf8"), bl = fs.readFileSync(sk("verify/fixtures/work-board-live.json"), "utf8");
    const d1 = dumpDom(write("board/index.html", withData(tpl, "board", b))), d2 = dumpDom(write("board-live/index.html", withData(tpl, "board", bl)));
    if (d1 == null) cc.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    else {
      const l = [...ledesOf(d1), ...ledesOf(d2)].filter(x => !/^(No tracking issue is open|Every open issue sits)/.test(x));
      cc.push(["the repository work board's Runs lede is one short line, committed and live", l.length >= 2 && l.every(x => x.length <= 130), l.map(x => x.length + ": " + x).join(" | ")]);
      const docs = inner(d1, '<div class="card"><h3>Plans and documents</h3>', "div"), r = JSON.parse(b).rows.find(x => x.board);
      cc.push([`the Plans card pairs #${r.issue}: its number opens GitHub, its title its board`, new RegExp(`/issues/${r.issue}"[^>]*>#${r.issue}</a> <a href="${r.board.replace(/[.]/g, "\\.")}"`).test(docs), text(docs).slice(0, 300)]);
    }
  } else {
    const sup = /supersystem/.test(t.file);
    const probe = `<script>window.addEventListener("load",()=>setTimeout(()=>{const w=s=>{const e=document.querySelector(s);return e?Math.round(e.getBoundingClientRect().width):0;};document.body.dataset.widths=[w(".page"),w("#inspector"),w(".view:not([hidden])>svg")].join(",");},500));</script>`;
    const pl = dumpDom(write("placeholder/index.html", tpl));
    if (pl == null) { cc.push(["the rendered template (no browser found: set CHROME)", false, "no Chrome or Edge"]); }
    else {
      const l = ledesOf(pl);
      cc.push(["every tab's lede is at most one short line", l.length >= 6 && l.every(x => x.length <= 130), l.filter(x => x.length > 130).join(" | ") || `${l.length} ledes`]);
      const tab = sup ? "t-structure" : null, pick = tab ? `<script>window.addEventListener("load",()=>document.getElementById("${tab}").click());</script>` : "";
      const widths = size => { const d = dumpDom(write(`wide-${size}/index.html`, tpl.replace("</body>", pick + probe + "</body>")), "", size); return ((d || "").match(/data-widths="([\d,]+)"/) || ["", "0,0,0"])[1].split(",").map(Number); };
      const [pw, iw, sw] = widths("1920,1080"), [pn] = widths("1400,1000");
      cc.push(["on a 1920 window the board uses most of it, the inspector is 360 px and a fixed-aspect diagram stops at 1280 px", pw > 1800 && iw === 360 && sw > 0 && sw <= 1280, `page ${pw}px, inspector ${iw}px, diagram ${sw}px`]);
      cc.push(["at 1400 px the board keeps its 1280 px measure", pn > 0 && pn <= 1280, `page ${pn}px`]);
      /* board links: a stub board for #7 beside the board */
      const withBoards = tpl.replace(/^const BOARDS=\{\};/m, 'const BOARDS={"7":"boards/7/dashboard.html"};')
        .replace('<span><a data-board="N">Issue title</a></span>', '<span><a data-board="7">Issue with a board</a></span>')
        .replace(/(Plans[^<]*<a data-issue=")N(">)#N</, "$17$2#7<")
        .replace(/("slug": "system-gamma"[\s\S]*?"plannedBy": \{"issue": )0/, "$17");
      const f = write("links/index.html", withBoards); stub(path.join(sc, "links", "boards", "7"));
      const noComments = x => (x || "").replace(/<!--[\s\S]*?-->/g, ""), dl = dumpDom(f), ctx = noComments(inner(dl, '<section class="context">', "section"));
      cc.push(["with a board in BOARDS, the title <a data-board> opens it", /<a data-board="7" href="boards\/7\/dashboard\.html"[^>]*>Issue with a board<\/a>/.test(ctx), (ctx.match(/.{0,120}Issue with a board.{0,20}/) || ["no title"])[0]]);
      cc.push(["with a board in BOARDS, a lone <a data-issue> opens the board", /<a data-issue="7" href="boards\/7\/dashboard\.html"/.test(ctx), (ctx.match(/<a data-issue="7"[^>]*>/) || ["no lone #7"])[0]]);
      cc.push(["with no board, a title stays plain text and a lone #n opens the GitHub issue", !/data-board="N"/.test(ctx) && /Issue mapped to the item/.test(ctx) && /<a data-issue="N" href="https:\/\/github\.com\/ORG\/REPO\/issues\/N"/.test(inner(pl, '<section class="context">', "section")), (ctx.match(/.{0,80}Issue mapped to the item.{0,10}/) || ["no title"])[0]]);
      /* no issue number above Context: the planned card links its issue board by that name */
      if (sup) cc.push(["the Systems tab's planned card links its issue board, naming no issue", /planned · <a href="boards\/7\/dashboard\.html">its plan<\/a>/.test(inner(dl, '<div id="syscards">', "div")) && !/#7/.test(text(inner(dl, '<div id="syscards">', "div"))), text(inner(dl, '<div id="syscards">', "div")).slice(0, 200)]);
      const ok = cp.spawnSync(process.execPath, [checker, f, "--out", sc], { encoding: "utf8" });
      cc.push(["check-board.js passes a BOARDS entry whose board is there", ok.status === 0 && /board links: 1 in BOARDS, 0 dead/.test(ok.stdout || ""), (ok.stdout || "").split(/\r?\n/).filter(x => /board links|FAIL/.test(x)).join(" | ")]);
      const dead = write("dead/index.html", withBoards);
      const bad = cp.spawnSync(process.execPath, [checker, dead, "--out", sc], { encoding: "utf8" });
      cc.push(["check-board.js fails a BOARDS entry whose board is not there", bad.status === 1 && /DEAD BOARD LINK: BOARDS\["7"\]/.test(bad.stdout || ""), (bad.stdout || "").split(/\r?\n/).filter(x => /board links|DEAD|FAIL/.test(x)).join(" | ")]);
    }
  }
  report(`the cross-type conventions on ${t.name}`, cc);
});

/* The Verdicts tile and the Verdict column count only verdicts that are written (plan/RULES.md §2: column 3 is written once, at
   plan acceptance; a verdict is written once it has a summary, as check.js reads it). Rendered through headless Chrome:
   - a board with rows and no verdict yet (rows whose verdict is {} and rows that carry only a kind, the WebTools #62 shape): the
     tile reads "0 of N · none written yet" and never "build"; no verdict cell shows a kind; the inspector names no kind;
   - a board with mixed verdicts (written build and leave, unwritten build and leave kinds): the tile counts the written ones and
     says how many are not yet written; written cells keep their kind, unwritten ones show none;
   - a tracking board with some unit verdicts unwritten counts the same way;
   - the example, every verdict written, names no unwritten count. */
if (runs()) targets.filter(t => t.block === "plan").forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), vc = [], sc = path.join(out, "verdicts"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const ex = J("plan/examples/38-handshake-empty-name/plan.json"), trk = J("verify/fixtures/tracking.plan.json");
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const click = id => `<script>window.addEventListener("load",()=>setTimeout(()=>{const c=document.querySelector('.cell.verdict[data-row="${id}"]');if(c)c.click();},600));</script>`;
  const render = (name, d, id) => { const f = path.join(sc, name + ".html"); fs.writeFileSync(f, withData(tpl, "plan", JSON.stringify(d, null, 2)).replace("</body>", (id ? click(id) : "") + "</body>")); return dumpDom(f); };
  /* the tile's figures, its own legend left out (each tile carries one) */
  const tile = dom => (text(inner(dom, '<div class="kpis" id="kpis">', "div").replace(/<div class="tracer-lab[^"]*"[^>]*>[\s\S]*?<\/div>/g, "").replace(/<div class="legend">[\s\S]*?<\/div>/g, "")).match(/Verdicts (.*?) As built/) || ["", "no Verdicts tile"])[1];
  const vcell = (dom, id) => (dom.match(new RegExp(`<div class="cell verdict[^"]*"[^>]*data-row="${id}"[^>]*><div class="kick">[\\s\\S]*?</div><div class="sum">[\\s\\S]*?</div>`)) || [""])[0];
  const kicker = dom => text((inner(dom, '<aside class="inspector"[^>]*>', "aside").match(/<div class="kicker">([\s\S]*?)<\/div>/) || ["", ""])[1]);
  const unbuilt = d => { d.status = "planned"; d.asBuilt = null; d.impact = null; d.rows.forEach(r => { r.asBuilt = { state: "pending", summary: "" }; delete (r.unit || {}).live; }); d.milestones = (d.milestones || []).filter(m => ["gap", "considered"].includes(m.column)); d.wip = { ...d.wip, step: "plan", current: ["verdict"], landing: null, qa: [] }; return d; };
  /* no verdict yet: half the rows carry an empty verdict, half a bare kind */
  const none = unbuilt(copy(ex)); none.rows.forEach((r, i) => { r.verdict = i % 2 ? { kind: i % 4 === 1 ? "leave" : "build" } : {}; });
  const dN = render("no-verdicts", none, none.rows[1].id);
  if (dN == null) vc.push(["the rendered Verdicts tile (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else {
    vc.push([`a board with ${none.rows.length} rows and no verdict yet reads "0 of ${none.rows.length} · none written yet", never "build"`, tile(dN) === `0 of ${none.rows.length} none written yet`, tile(dN)]);
    const cells = none.rows.map(r => vcell(dN, r.id));
    vc.push(["no unwritten verdict cell shows a kind, and each says it is not yet written", cells.every(c => c && !/class="kind"/.test(c) && /Not yet written\./.test(c)), cells.filter(c => !c || /class="kind"/.test(c)).map(c => text(c).slice(0, 80)).join(" | ") || "cells missing"]);
    vc.push(["the inspector of an unwritten verdict (a bare kind) names no kind", kicker(dN) === "3 · VERDICT" && /Not yet written\./.test(inner(dN, '<aside class="inspector"[^>]*>', "aside")), kicker(dN) || "no inspector"]);
    /* mixed: the first row's verdict emptied, the second a bare build kind, the last a bare leave kind (an unwritten leave) */
    const mix = unbuilt(copy(ex)), last = mix.rows.length - 1;
    mix.rows[0].verdict = {}; mix.rows[1].verdict = { kind: "build", summary: "" }; mix.rows[last].verdict = { kind: "leave", summary: " " };
    const W = r => ((r.verdict || {}).statements || []).some(x => x && typeof x.text === "string" && x.text.trim()) || (typeof (r.verdict || {}).summary === "string" && r.verdict.summary.trim()), wb = mix.rows.filter(r => W(r) && r.verdict.kind !== "leave").length, wl = mix.rows.filter(r => W(r) && r.verdict.kind === "leave").length, wo = mix.rows.length - wb - wl;
    const dM = render("mixed-verdicts", mix, mix.rows[0].id), leaveRow = mix.rows.find(r => W(r) && r.verdict.kind === "leave");
    vc.push([`a board with mixed verdicts counts the written ones: "${wb} build · ${wl} left for later · ${wo} not yet written"`, tile(dM) === `${wb} build ${wl} left for later · ${wo} not yet written`, tile(dM)]);
    vc.push(["written cells keep their kind (build, leave as is); unwritten ones, a bare leave kind included, show none", /class="kind">build</.test(vcell(dM, mix.rows[2].id)) && /class="kind">leave as is</.test(vcell(dM, leaveRow.id)) && [0, 1, last].every(i => !/class="kind"/.test(vcell(dM, mix.rows[i].id))) && !/cell verdict leave/.test(vcell(dM, mix.rows[last].id)), [0, 1, 2, last].map(i => `${mix.rows[i].id}: ${text(vcell(dM, mix.rows[i].id)).slice(0, 40)}`).join(" | ")]);
    vc.push(["the inspector of an emptied verdict names no kind", kicker(dM) === "3 · VERDICT", kicker(dM) || "no inspector"]);
    const tm = unbuilt(copy(trk)); tm.rows.slice(0, 5).forEach(r => { r.verdict = {}; });
    const tb = tm.rows.filter(r => (r.verdict || {}).summary).length, tT = tile(render("tracking-verdicts", tm));
    vc.push([`a tracking board with five unit verdicts unwritten reads "${tb} build · 0 left for later · 5 not yet written"`, tT === `${tb} build 0 left for later · 5 not yet written`, tT]);
    const tE = tile(render("example-verdicts", ex));
    vc.push(["the example, every verdict written, names no unwritten count", tE === "9 build 2 left for later", tE]);
  }
  report(`the Verdicts tile and column on ${t.name}`, vc);
});

/* The footer (GUIDANCE.md §3), on every dashboard type: "Corresponds to <source>." and the authority sentence, a plan or tracking
   board's columns sentence after it, and nothing more — read from the rendered issue boards and work boards and from the system
   templates and example; check-board.js fails a footer in the old form on a system board and on an issue board. */
if (runs()) { const fc = [], sc = path.join(out, "footer"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), tp = name => (targets.find(t => t.name === name) || {}).path;
  const ftext = html => (inner(html, "<footer[^>]*>", "footer") || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  const MD = "Code and the Markdown beside this board are authoritative on any conflict.", CODE = "Code is authoritative on any conflict.", COLS = "Columns 1 to 3 are written once; column 4 records every difference.";
  const put = (name, html) => { const f = path.join(sc, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); return f; };
  /* [failed as it should, detail]: the detail keeps the child's exit whenever it did not fail as it should, so a silent end is never "no failure" */
  const checkFails = f => { const r = cp.spawnSync(process.execPath, [checker, f, "--out", sc], { encoding: "utf8" }), ok = r.status === 1 && /FOOTER NOT IN ITS FORM/.test(r.stdout || "");
    return [ok, notRun(r) ? NEEDS_BROWSER : CHILD.withExit((r.stdout || "").split(/\r?\n/).filter(l => /footer|FAIL/.test(l)).join(" | ") || (ok ? "" : "no failure"), r, ok)]; };
  const ptpl = tp("templates/work/dashboard.html");
  if (ptpl) { const tpl = fs.readFileSync(ptpl, "utf8");
    [["an issue board", J("plan/examples/38-handshake-empty-name/plan.json")], ["a tracking board", J("verify/fixtures/tracking.plan.json")], ["a sub-issue board", J("verify/fixtures/sub-issue.plan.json")]].forEach(([what, d], i) => {
      const dom = dumpDom(put(`plan-${i}.html`, withData(tpl, "plan", JSON.stringify(d, null, 2)))), want = `Corresponds to ${d.folder}/plan.json. ${MD} ${COLS}`;
      fc.push([`${what}'s footer reads "${want}"`, dom != null && ftext(dom) === want, dom == null ? "no Chrome or Edge" : ftext(dom)]); });
    const old = tpl.replace(/\$\("#footer"\)\.innerHTML=`Corresponds to [^`]*`;/, () => '$("#footer").innerHTML=`Built from <code>${esc(FOLDER)}/plan.json</code>, embedded verbatim, against the baseline <code>master</code>. Nothing has landed yet. ' + MD + " " + COLS + ' Maintained by the presenter agent.`;');
    const [okP, outP] = checkFails(put("plan-old.html", withData(old, "plan", fs.readFileSync(sk("plan/examples/38-handshake-empty-name/plan.json"), "utf8"))));
    fc.push(["check-board.js fails an issue board whose footer is the old form", old !== tpl && okP, outP || "no failure"]); }
  const btpl = tp("templates/work/board.html");
  if (btpl) { const tpl = fs.readFileSync(btpl, "utf8");
    [["the repository work board", "verify/fixtures/work-board.json", "docs/plans/board.json"], ["the live repository work board", "verify/fixtures/work-board-live.json", "docs/plans/.live/board.json"]].forEach(([what, fx, src], i) => {
      const dom = dumpDom(put(`board-${i}/index.html`, withData(tpl, "board", fs.readFileSync(sk(fx), "utf8")))), want = `Corresponds to ${src}. ${MD}`;
      fc.push([`${what}'s footer reads "${want}"`, dom != null && ftext(dom) === want, dom == null ? "no Chrome or Edge" : ftext(dom)]); }); }
  [["templates/state/system.html", "a system board", `Corresponds to workspace.dsl. ${CODE}`], ["templates/state/supersystem.html", "a supersystem or repository state board", `Corresponds to docs/dashboards/systems.json and workspace.dsl. ${CODE}`]].forEach(([name, what, want]) => {
    const p = tp(name); if (!p) return; const html = fs.readFileSync(p, "utf8");
    fc.push([`${what}'s footer reads "${want}", its divergence comment kept`, ftext(html) === want && /<footer>[\s\S]*?<!-- (?:fill|presenter): list each divergence/.test(html), ftext(html)]);
    if (name === "templates/state/system.html") {
      const old = html.replace("<footer>Corresponds to <code>workspace.dsl</code>. ", "<footer>Drawn from <code>workspace.dsl</code> and the code at <code>master abc1234</code>. ").replace(`${CODE}<!--`, () => `${CODE} Maintained by the presenter agent.<!--`);
      const [okS, outS] = checkFails(put("system-old/index.html", old));
      fc.push(["check-board.js fails a system board whose footer is the old form", old !== html && okS, outS || "no failure"]); } });
  if (!root) { const exs = fs.readFileSync(sk("system/examples/webtools-udp/index.html"), "utf8");
    fc.push(["the system example's footer is the trimmed form", ftext(exs) === `Corresponds to workspace.dsl. ${CODE}`, ftext(exs)]); }
  report("the footer on every dashboard type", fc);
}

/* Dashed means only planned or pending (GUIDANCE.md §1), the As built tile counts what is built, and "no system" is a recorded
   decision (plan/RULES.md §2, §5), on every dashboard type, rendered through headless Chrome with a probe that reads computed styles:
   - the issue board: the verdict's kind chip, "leave as is" included, is solid, and the Timeline legend names the kind chips it drew
     (the verdict's and the gap's) as the same solid chip; the header's model chip is solid; the Source legend draws no dashed swatch;
   - the As built tile reads "N / M rows built": N the rows as-planned, amended or deviated, M every row less the dropped and deferred
     ones and those left for later, which the line under it still names; a tracking board's "N / M units landed" is counted the same way, as its chain chip;
   - the repository work board: the model chip solid, no dashed swatch in the Source legend; a row recorded "unassigned": true reads "no system"
     (not "no system recorded"); check.js passes "unassigned": true with system null and fails one that is not true or sits beside
     a system;
   - the system and supersystem templates: the model chip and the inspector's link button are solid. */
if (runs()) { const dc = [], sc = path.join(out, "dashed-and-counts"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const put = (name, html) => { const f = path.join(sc, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); return f; };
  /* the probe: each selector's computed top border style, "sel=style" joined by "|", on body[data-borders]; a .linkbtn is made */
  const probe = sels => `<script>window.addEventListener("load",()=>setTimeout(()=>{const b=document.createElement("button");b.className="linkbtn";document.body.append(b);document.body.dataset.borders=${JSON.stringify(sels)}.map(s=>s+"="+[...document.querySelectorAll(s)].map(e=>getComputedStyle(e).borderTopStyle).join(",")).join("|");},700));</script>`;
  const borders = dom => Object.fromEntries(((dom || "").match(/data-borders="([^"]*)"/) || ["", ""])[1].split("|").filter(Boolean).map(x => { const i = x.lastIndexOf("="); return [x.slice(0, i).replace(/&gt;/g, ">"), x.slice(i + 1).split(",").filter(Boolean)]; }));
  const solid = xs => !!xs && xs.length > 0 && xs.every(s => s === "solid");
  const ptpl = tp("templates/work/dashboard.html");
  if (ptpl) { const tpl = fs.readFileSync(ptpl, "utf8"), ex = J("plan/examples/38-handshake-empty-name/plan.json"), trk = J("verify/fixtures/tracking.plan.json");
    const render = (name, d) => dumpDom(put(name + ".html", withData(tpl, "plan", JSON.stringify(d, null, 2)).replace("</body>", probe([".cell.verdict .kick .kind", ".cell.verdict.leave .kick .kind", "#design-key .kind", ".chip.model"]) + "</body>")));
    const tile = dom => (text(inner(dom, '<div class="kpis" id="kpis">', "div").replace(/<div class="tracer-lab[^"]*"[^>]*>[\s\S]*?<\/div>/g, "").replace(/<div class="legend">[\s\S]*?<\/div>/g, "")).match(/As built (.*?) (QA passes|Timeline)/) || ["", "no As built tile"])[1];
    const BUILT = ["as-planned", "amended", "deviated"], LANDED = ["landed", ...BUILT], st = r => (r.asBuilt || {}).state || "pending", { leftForLater } = require(path.join(SKILL, "plan", "scripts", "lib.js"));
    const dE = render("example", ex);
    if (dE == null) dc.push(["the rendered issue board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    else { const b = borders(dE), key = inner(dE, '<div class="legend" id="design-key">', "div"), src = inner(dumpDom(path.join(sc, "example.html"), "source"), '<div class="legend" id="source-key">', "div");
      dc.push(["the verdict's kind chip is solid, \"leave as is\" included", solid(b[".cell.verdict .kick .kind"]) && solid(b[".cell.verdict.leave .kick .kind"]) && /class="kind">leave as is</.test(dE), JSON.stringify(b)]);
      dc.push(["the Timeline legend names the kind chips it drew, solid: the verdict's (build, leave as is) and the gap's", /<b class="kind">build<\/b> <b class="kind">leave as is<\/b> the verdict's kind: build it, or leave it as is/.test(key) && /<b class="kind">bug<\/b>[\s\S]*? the gap's kind/.test(key) && solid(b["#design-key .kind"]), text(key).slice(0, 300)]);
      dc.push(["the header draws no \"board\" tag (it would repeat the tiles), and the Source legend draws no dashed swatch", !(b[".chip.model"] || []).length && !/<span class="ck">board<\/span>/.test(dE) && /this copy is replaced on every/.test(src) && !/class="pln"/.test(src), `${JSON.stringify(b[".chip.model"])} · ${src.slice(0, 160)}`]);
      dc.push(["the example's As built tile reads \"9 / 9 rows built\", its two rows left for later named under it, not counted", tile(dE).startsWith("9 / 9 rows built") && /4 as planned · 5 amended · 2 left for later/.test(tile(dE)) && ex.rows.length === 11, tile(dE)]);
      const v = copy(ex); v.rows[0].asBuilt = { state: "dropped", summary: "Verification case.", reason: "Verification case." }; v.rows[1].asBuilt = { state: "deferred", summary: "Verification case.", issue: 999 };
      const n = v.rows.filter(r => BUILT.includes(st(r)) && !leftForLater(r)).length, m = v.rows.filter(r => !["dropped", "deferred"].includes(st(r)) && !leftForLater(r)).length, tv = tile(render("dropped", v));
      dc.push([`with a row dropped and one deferred the tile reads "${n} / ${m} rows built", both still named under it`, tv.startsWith(`${n} / ${m} rows built`) && /1 dropped/.test(tv) && /1 deferred/.test(tv), tv]);
      const tk = copy(trk), pend = tk.rows.filter(r => r.unit && st(r) === "pending" && r.id !== (tk.wip || {}).next && !((tk.wip || {}).current || []).some(a => a.split(".")[0] === r.id));
      pend[pend.length - 1].asBuilt = { state: "dropped", summary: "Verification case.", reason: "Verification case." };
      const units = tk.rows.filter(r => r.unit), tn = units.filter(r => LANDED.includes(st(r))).length, tm = units.filter(r => !["dropped", "deferred"].includes(st(r))).length, dT = render("tracking-dropped", tk), tt = tile(dT);
      dc.push([`a tracking board with a unit dropped reads "${tn} / ${tm} units landed", as its chain chip counts`, tt.startsWith(`${tn} / ${tm} units landed`) && /1 dropped/.test(tt) && new RegExp(`${tn} of ${tm} landed`).test(text(dT)), tt]); } }
  const btpl = tp("templates/work/board.html");
  if (btpl) { const tpl = fs.readFileSync(btpl, "utf8"), b = J("verify/fixtures/work-board.json");
    const un = copy(b); un.groups.push({ key: "other", issue: null, title: "Other runs, oldest first", board: null });
    un.rows.push({ issue: 71, title: "Verification case: a planning record only", state: "OPEN", created: "2026-10-01", parent: null, waitsOn: [], blocks: [], board: null, folder: null, branch: null, system: null, unassigned: true, step: null, detail: "", qa: [], qaMax: null, status: "no-board", landed: null, reconciliation: null, active: false, systemName: "no system", group: "other", order: 0 });
    un.unscheduled = [{ issue: 72, title: "Verification case: an unscheduled planning record", labels: [], created: "2026-10-02", system: null, unassigned: true }];
    const dW = dumpDom(put("work-board/index.html", withData(tpl, "board", JSON.stringify(un, null, 2)).replace("</body>", probe([".chip.model"]) + "</body>")));
    if (dW == null) dc.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    else { const bw = borders(dW), src = inner(dW, '<div class="legend" id="source-key">', "div"), row = (dW.match(/<tr class="run[^"]*"[^>]*><td><span class="t"><a [^>]*>#71<[\s\S]*?<\/tr>/) || [""])[0];
      dc.push(["the repository work board's header draws no \"board\" tag, and its Source legend draws no dashed swatch", !(bw[".chip.model"] || []).length && !/<span class="ck">board<\/span>/.test(dW) && /this copy is replaced on every/.test(src) && !/class="pln"/.test(src), `${JSON.stringify(bw[".chip.model"])} · ${src.slice(0, 160)}`]);
      dc.push(["a row recorded \"unassigned\": true reads \"no system\", not \"no system recorded\"", /<\/span>no system<\/div>/.test(row) && !/no system recorded/.test(row), text(row).slice(0, 200)]); }
    const dir = path.join(sc, "tree", "docs", "plans"), chk = d => { fs.rmSync(path.join(sc, "tree"), { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      (d.rows || []).filter(r => r.board).forEach(r => stub(path.join(dir, path.dirname(r.board))));
      fs.writeFileSync(path.join(dir, "board.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "index.html"), tpl); node(embedJs, dir); return node(checkJs, dir, "--root", path.join(sc, "tree")); };
    const c1 = chk(un);
    dc.push(["check.js passes \"unassigned\": true with system null, on a row and an unscheduled issue", c1.status === 0 && !/unassigned/.test(lines(c1, /^(FAIL|warn)/)), lines(c1, /^(FAIL|warn)/) || "clean"]);
    const bad1 = copy(un); bad1.rows[bad1.rows.length - 1].unassigned = "yes"; const c2 = chk(bad1);
    const bad2 = copy(un); bad2.unscheduled[0].system = "gradle-build"; const c3 = chk(bad2);
    dc.push(["check.js fails an \"unassigned\" that is not true, and one beside a system", c2.status === 1 && /rows\[\d+\]\.unassigned must be true/.test(c2.stdout) && c3.status === 1 && /unscheduled\[0\]\.unassigned must be true/.test(c3.stdout), `${lines(c2, /^FAIL/)} || ${lines(c3, /^FAIL/)}`]); }
  ["templates/state/system.html", "templates/state/supersystem.html"].forEach(name => { const p = tp(name); if (!p) return;
    const d = dumpDom(put(path.basename(name, ".html") + "/index.html", fs.readFileSync(p, "utf8").replace("</body>", probe([".chip.model", ".linkbtn"]) + "</body>")));
    if (d == null) { dc.push([`the rendered ${name} (no browser found: set CHROME)`, false, "no Chrome or Edge"]); return; }
    const bs = borders(d); dc.push([`${name}: the model chip and the inspector's link button are solid`, solid(bs[".chip.model"]) && solid(bs[".linkbtn"]), JSON.stringify(bs)]); });
  report("dashed means planned, the As built count and \"no system\" on every dashboard type", dc);
}

/* Dashes, rows left for later and boardless work-board rows, on every dashboard type they fit (GUIDANCE.md §11):
   - dashed means only planned or pending, no exception (GUIDANCE.md §1; system/RULES.md §4, §9): the system and supersystem
     templates draw their lifelines, returns and C4 frames solid, so check-board.js's dash scan (every tab, every C4 view) passes them;
     the same template with a dashed lifeline, a dashed boundary frame or a DSL style dashing a tag other than Planned fails
     (DASHED NOT PLANNED), and a board from the template before the change fails too; the issue board and work board fixtures pass;
   - rows left for later (plan/RULES.md §2): lib.js leftForLater() and the template agree; a leave row built after all (deviated)
     counts as built again; a tracking board's unit with a leave verdict, not landed, is out of the tile, the chain and the
     reconciliation's total, and named;
   - boardless work-board rows take their state from the tracker (plan/RULES.md §5): lib.js boardlessState() over every case,
     namesIssue() over branch names, check.js on the fixture's five boardless rows and on rows that contradict their tracker, and
     the rendered work board: "not started" dashed, "in progress" and "merged · awaiting close" solid, no glow, legend entries. */
if (runs()) { const xc = [], sc = path.join(out, "decisions-16"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const put = (name, html) => { const f = path.join(sc, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); return f; };
  const pageCheck = (file, ...a) => cp.spawnSync(process.execPath, [checker, file, "--out", sc, ...a], { encoding: "utf8" });
  const lib = require(path.join(SKILL, "plan", "scripts", "lib.js"));
  /* 1. dashed means only planned or pending */
  ["templates/state/system.html", "templates/state/supersystem.html"].forEach(name => { const p = tp(name); if (!p) return; const base = path.basename(name, ".html"), tpl = fs.readFileSync(p, "utf8");
    if (!chrome) { xc.push([`${name}: the dash scan (no browser found: set CHROME)`, false, "no Chrome or Edge"]); return; }
    const ok = pageCheck(put(base + "-solid/index.html", tpl));
    xc.push([`${name}: lifelines, returns and C4 frames are solid; every dash marks something planned, on every tab and C4 view`, ok.status === 0 && /CHECK dashes: every dashed element is planned or pending/.test(ok.stdout), lines(ok, /CHECK dashes|FAIL/)]);
    const life = tpl.replace(".life{stroke:var(--line);stroke-width:1.2}", ".life{stroke:var(--line);stroke-dasharray:3 4}"), bound = tpl.replace(".c4bound{fill:var(--surface-2);fill-opacity:.45;stroke:var(--line);stroke-width:1.5}", ".c4bound{fill:var(--surface-2);fill-opacity:.45;stroke:var(--line);stroke-dasharray:8 5}");
    const r1 = pageCheck(put(base + "-dashed-life/index.html", life)), r2 = pageCheck(put(base + "-dashed-frame/index.html", bound));
    xc.push([`${name}: a dashed lifeline and a dashed boundary frame fail (DASHED NOT PLANNED)`, life !== tpl && bound !== tpl && r1.status === 1 && /DASHED NOT PLANNED: line\.life/.test(r1.stdout) && r2.status === 1 && /DASHED NOT PLANNED: rect\.c4bound/.test(r2.stdout), `${lines(r1, /CHECK dashes/)} || ${lines(r2, /CHECK dashes/)}`]);
    const dsl = tpl.replace(/element "Internal"(\s*)\{([^}]*)\}/, (m, sp, body) => `element "Internal"${sp}{${body.replace(/\s+$/, "")} border dashed }`), r3 = pageCheck(put(base + "-dashed-dsl/index.html", dsl));
    /* the C4 legend is drawn with each view: the frame entry exactly where the view draws a frame, the planned arrow exactly where it
       draws one, and the Planned swatch exactly where it shows a Planned element */
    const kp = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const t=document.getElementById("t-c4"); if(t) t.click(); const out=[];
      document.querySelectorAll("#c4-ladder .rung").forEach(r=>{ if(r.dataset.v==="dsl") return; r.click(); const k=document.getElementById("c4-key").innerHTML, s=document.getElementById("svg-c4");
        out.push([!!s.querySelector(".c4bound")===/boundary: the view/.test(k), !!s.querySelector(".c4rel.dashed,.c4rel.planned")===/to or from a Planned element/.test(k), !!s.querySelector(".c4el.planned")===/class="pln"/.test(k)].map(Number).join("")); });
      document.body.dataset.c4keys=out.join(","); },700));</script>`;
    const kd = dumpDom(put(base + "-c4key/index.html", tpl.replace("</body>", kp + "</body>"))), keys = ((kd || "").match(/data-c4keys="([^"]*)"/) || ["", ""])[1];
    xc.push([`${name}: each C4 view's legend names the frame, the planned arrow and the Planned swatch exactly where the view draws them`, keys !== "" && keys.split(",").every(x => x === "111"), keys || "no views read"]);
    xc.push([`${name}: a workspace.dsl style dashing a tag other than Planned fails, without a browser too`, dsl !== tpl && r3.status === 1 && /CHECK dsl: DASHED NOT PLANNED: workspace\.dsl styles element "Internal"/.test(r3.stdout), lines(r3, /CHECK dsl|FAIL/)]); });
  if (chrome) [["templates/work/dashboard.html", "plan", "plan/examples/38-handshake-empty-name/plan.json"], ["templates/work/dashboard.html", "plan", "verify/fixtures/tracking.plan.json"], ["templates/work/board.html", "board", "verify/fixtures/work-board.json"]].forEach(([name, block, fx]) => { const p = tp(name); if (!p) return;
    const r = pageCheck(put(`dash-${path.basename(fx, ".json")}/index.html`, withData(fs.readFileSync(p, "utf8"), block, fs.readFileSync(sk(fx), "utf8"))));
    xc.push([`${name} with ${path.basename(fx)}: every dash is planned or pending`, /CHECK dashes: every dashed element is planned or pending/.test(r.stdout), lines(r, /CHECK dashes/)]); });
  /* 2. rows left for later */
  const ptpl = tp("templates/work/dashboard.html");
  if (ptpl) { const tpl = fs.readFileSync(ptpl, "utf8"), ex = J("plan/examples/38-handshake-empty-name/plan.json"), trk = J("verify/fixtures/tracking.plan.json"), st = r => (r.asBuilt || {}).state || "pending";
    const tile = d => (text(inner(d, '<div class="kpis" id="kpis">', "div").replace(/<div class="tracer-lab[^"]*"[^>]*>[\s\S]*?<\/div>/g, "")).match(/As built (.*?) (QA passes|Timeline)/) || ["", "no As built tile"])[1];
    const render = (name, d) => dumpDom(put(name + ".html", withData(tpl, "plan", JSON.stringify(d, null, 2))));
    xc.push(["lib.js leftForLater(): the example's two leave rows (as planned, amended) are left for later, no build row is", ex.rows.filter(lib.leftForLater).map(r => r.id).join(",") === "whitespace-in-tokens,client-validation", ex.rows.filter(lib.leftForLater).map(r => r.id).join(",")]);
    const dv = copy(ex), lr = dv.rows.find(r => r.id === "client-validation"); lr.asBuilt.state = "deviated"; (lr.asBuilt.statements || []).forEach(x => { x.state = "deviated"; }); /* its statements give the outcome (plan/RULES.md §2, "Statements") */
    xc.push(["lib.js leftForLater(): a leave row built after all (deviated) and a deferred one are not left for later", !lib.leftForLater(lr) && !lib.leftForLater({ verdict: { kind: "leave", summary: "x" }, asBuilt: { state: "deferred" } }) && lib.leftForLater({ verdict: { kind: "leave", summary: "x" } }) && !lib.leftForLater({ verdict: { kind: "leave", summary: " " } }), "rule"]);
    const tk = copy(trk), pend = tk.rows.filter(r => r.unit && st(r) === "pending" && r.id !== (tk.wip || {}).next && !((tk.wip || {}).current || []).some(a => a.split(".")[0] === r.id));
    const lu = pend[pend.length - 1]; lu.verdict = { ...(lu.verdict || {}), kind: "leave", summary: "Verification case: this unit is left as is." };
    const units = tk.rows.filter(r => r.unit), tn = units.filter(r => ["landed", "as-planned", "amended", "deviated"].includes(st(r))).length, tm = units.filter(r => !["dropped", "deferred"].includes(st(r)) && !lib.leftForLater(r)).length, rc = lib.reconciliation(tk);
    xc.push([`lib.js reconciliation(): a tracking board's unit left for later is out of the total (${tm})`, !rc || rc.total === tm, JSON.stringify(rc && { landed: rc.landed, total: rc.total })]);
    const dD = render("left-deviated", dv), dT = render("left-tracking", tk);
    if (dD == null) xc.push(["the rendered tiles (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    else { xc.push(["a leave row built after all (deviated) counts as built again: \"10 / 10 rows built\", \"1 left for later\"", tile(dD).startsWith("10 / 10 rows built") && /1 left for later/.test(tile(dD)) && /1 deviated/.test(tile(dD)), tile(dD)]);
      xc.push([`a tracking board's unit left for later: "${tn} / ${tm} units landed" and named, as its chain chip counts`, tile(dT).startsWith(`${tn} / ${tm} units landed`) && /1 left for later/.test(tile(dT)) && new RegExp(`${tn} of ${tm} landed`).test(text(dT)), tile(dT)]); } }
  /* 3. boardless rows: state from the tracker */
  const B = lib.boardlessState, pr = (number, state, headRefName) => ({ number, state, headRefName });
  const cases = [
    ["open, nothing refers to it: not started", B(80, "OPEN", [], [], [], ["master", "fix/180-x", "v80", "release-1.80"]), "not-started", null, null],
    ["open, a branch names it: in progress", B(81, "OPEN", [], [], [], ["fix/81-port-lock"]), "in-progress", "fix/81-port-lock", null],
    ["open, GitHub links a branch: in progress", B(81, "OPEN", [], ["any-name"], [], []), "in-progress", "any-name", null],
    ["open, an open pull request's head names it: in progress, with the pull request", B(82, "OPEN", [], [], [pr(91, "OPEN", "docs/issue-82-readme")], []), "in-progress", "docs/issue-82-readme", 91],
    ["open, a closing pull request merged: merged, branch hidden", B(83, "OPEN", [pr(92, "MERGED", "x")], [], [], ["x"]), "merged", null, 92],
    ["open, merged and another open pull request: in progress", B(83, "OPEN", [pr(92, "MERGED", "x")], [], [pr(94, "OPEN", "fix/83-more")], []), "in-progress", "fix/83-more", 94],
    ["closed: landed", B(84, "CLOSED", [pr(93, "MERGED", "y")], [], [], ["y"]), "landed", null, 93],
    ["a closed, unmerged pull request alone: not started", B(85, "OPEN", [pr(95, "CLOSED", "z")], [], [], []), "not-started", null, null]];
  cases.forEach(([what, got, status, branch, n]) => xc.push([`boardlessState(): ${what}`, got.status === status && got.tracker.branch === branch && ((got.tracker.pr || {}).number || null) === n, JSON.stringify(got)]));
  const N = lib.namesIssue;
  xc.push(["namesIssue(): issue-62, 62-slug, fix/62, add-issue-62 name #62; after-62, v62, 1.62, 620-x and g1 do not", ["feat/issue-62-http-core", "62-http", "fix/62", "add-issue-62"].every(b => N(b, 62)) && !["docs/dashboards-after-62", "v62", "release-1.62", "620-x"].some(b => N(b, 62)) && N("feature/3-g1-build-skeleton", 3) && !N("feature/3-g1-build-skeleton", 1), "names"]);
  const btpl = tp("templates/work/board.html");
  if (btpl) { const tpl = fs.readFileSync(btpl, "utf8"), wb = J("verify/fixtures/work-board.json"), dir = path.join(sc, "tree", "docs", "plans");
    const chk = d => { fs.rmSync(path.join(sc, "tree"), { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); (d.rows || []).filter(r => r.board).forEach(r => stub(path.join(dir, path.dirname(r.board))));
      fs.writeFileSync(path.join(dir, "board.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "index.html"), tpl); node(embedJs, dir); return node(checkJs, dir, "--root", path.join(sc, "tree")); };
    const c0 = chk(wb);
    xc.push(["check.js passes the fixture's seven boardless rows, one per state", c0.status === 0 && /7 boardless rows, state from the tracker: 1 not-started, 2 in-progress, 1 merged, 1 landed, 1 not-planned, 1 duplicate/.test(c0.stdout), lines(c0, /boardless|FAIL/)]);
    const bad = (what, f, re) => { const d = copy(wb); f(d.rows.find(r => r.issue === 80), d.rows.find(r => r.issue === 83), d); const r = chk(d); xc.push([`check.js fails ${what}`, r.status === 1 && re.test(r.stdout), lines(r, /^FAIL/)]); };
    bad("a not-started row a branch refers to", r => { r.tracker.branch = "fix/80-x"; }, /status "not-started" does not match/);
    bad("a landed row whose issue is open", r => { r.status = "landed"; }, /landed means the issue is closed/);
    bad("a boardless row that glows", (r, m) => { m.active = true; }, /a boardless row never glows/);
    bad("a tracker state on a row without tracker", (r, m) => { delete m.tracker; }, /is a boardless row's state, read from the tracker/);
    bad("a status the board does not draw", r => { r.status = "started"; }, /status must be one of/);
    const old = copy(wb), o = old.rows.find(r => r.issue === 80); delete o.tracker; o.status = "no-board"; const cw = chk(old);
    xc.push(["check.js warns on a row from a board.js older than the boardless rows (\"no-board\")", cw.status === 0 && /"no-board" is the state of a board\.js older/.test(cw.stdout), lines(cw, /no-board/)]);
    const dW = dumpDom(put("work-board/index.html", withData(tpl, "board", JSON.stringify(wb, null, 2))));
    if (dW == null) xc.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    else { const row = n => (dW.match(new RegExp(`<tr class="run[^"]*"[^>]*><td><span class="t"><a [^>]*>#${n}<[\\s\\S]*?</tr>`)) || [""])[0], key = inner(dW, '<div class="legend" id="runs-key">', "div");
      xc.push(["the repository work board: not started dashed, in progress and merged solid, none glowing", /^<tr class="run nob"/.test(row(80)) && [81, 82, 83, 84].every(n => /^<tr class="run"/.test(row(n)) && !/fullpulse/.test(row(n))) && /vp neutral dashed[^>]*><i aria-hidden="true">…<\/i>not started/.test(row(80)) && /vp neutral"><i aria-hidden="true">▸<\/i>in progress/.test(row(81)) && /vp good"><i aria-hidden="true">✓<\/i>merged · awaiting close/.test(row(83)), [80, 81, 83].map(n => text(row(n)).slice(0, 90)).join(" | ")]);
      xc.push(["the repository work board: a boardless row shows its pull request and, in progress, its branch; a merged one no branch", /PR #91<\/a> open/.test(row(82)) && /<code>docs\/issue-82-readme<\/code>/.test(row(82)) && /PR #92<\/a> merged/.test(row(83)) && !/<code>/.test(row(83)), text(row(82)).slice(0, 160)]);
      xc.push(["the legend names in progress and merged · awaiting close with where they came from", /in progress<\/span> no board: a branch or an open pull request refers to it/.test(key) && /merged · awaiting close<\/span> no board: its pull request merged, the issue still open/.test(key), text(key).slice(0, 400)]); } }
  report("dashed means only planned (solid furniture), rows left for later, boardless rows from the tracker", xc);
}

/* The step panel, the research rings, the charging arrow, live updates and the theme switch, on every dashboard type they fit
   (GUIDANCE.md §11), rendered from the
   live issue fixture (verify/fixtures/live-issue.plan.json, a run mid-research) and its variants at each step:
   A. the step panel beside the half-width WIP strip: interview (answered, waiting), research (the planning → research → verification
      timeline, each question's state, the returned count), plan (writing, re-pass, verdicts written), implementation (stages done,
      current, to come), qa (each pass apart, by kind and by severity), remediation (its sub-steps), halted and escalated (what it waits
      on, held still); none on a landed board; on a tracking board, the unit's step panel in place of the up-next card;
   B. research-state rings on the Considered cells (red planning, orange researching and returned, yellow verifying, green complete),
      with their legend entry; none while the questions are only drafted; check.js on the question states and the research phase;
   C. the charging arrow into each unwritten Verdict cell during the plan step, still while halted, gone once written or past the plan;
   D. the strip's research line: the open questions and how many have returned;
   E. the repository work board: a halted or escalated row keeps the still ring;
   F. live updates: embed.js writes plan.js (board.js on the repository work board), check.js holds it to the data file, and the board re-loads it
      while the run is live, redraws in place keeping the tab and the inspector, and says so in its live indicator;
   G. the theme switch on every dashboard type: it follows the system setting until clicked, then remembers the choice. */
if (runs()) { const lc = [], sc = path.join(out, "decisions-17"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
  const lib = require(path.join(SKILL, "plan", "scripts", "lib.js"));
  const ptpl = tp("templates/work/dashboard.html"), btpl = tp("templates/work/board.html"), PT = ptpl ? fs.readFileSync(ptpl, "utf8") : "", BT = btpl ? fs.readFileSync(btpl, "utf8") : "";
  const LIVE = J("verify/fixtures/live-issue.plan.json"), ids = LIVE.rows.map(r => r.id);
  /* the variants of the live fixture, one per step the panel breaks down */
  const at = (f) => { const d = copy(LIVE); f(d, d.wip); return d; };
  const complete = w => { w.questions.forEach(q => { q.state = "complete"; q.findings = q.findings || `research/${q.question}.md`; }); w.research = { ...w.research, phase: "complete" }; };
  const V = {
    research: at(() => {}),
    planning: at((d, w) => { w.questions = []; w.research = { phase: "planning", drafted: 2, since: { planning: "2026-10-25T08:05:00Z" } }; w.current = ["considered"]; w.event = { name: "research-planning", at: "2026-10-25T08:10:00Z" }; }),
    verifying: at((d, w) => { w.questions.forEach(q => { q.state = "verifying"; q.findings = q.findings || `research/${q.question}.md`; }); w.research.phase = "verification"; w.current = ["considered"]; /* a verifying question names no row: the fallback */ }),
    interview: at((d, w) => { w.step = "interview"; w.current = []; w.questions = []; w.research = null; w.interview[1].answer = null; w.interview[1].answered = null; }),
    plan: at((d, w) => { w.step = "plan"; w.current = ["considered", "verdict"]; complete(w); w.plan = { state: "re-pass", from: "qa", pass: 1 }; d.rows.slice(1, 4).forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written." }; }); }),
    halted: at((d, w) => { w.step = "halted"; w.resume = "plan"; w.current = ["considered", "verdict"]; complete(w); w.plan = { state: "writing" }; w.waitingOn = "Verification case: which refusal reply text to send."; }),
    escalated: at((d, w) => { w.step = "escalated"; w.resume = "plan"; w.current = ["considered", "verdict"]; complete(w); }),
    implementation: at((d, w) => { d.status = "building"; w.step = "implementation"; w.questions = []; w.research = null; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written.", steps: [{ id: "A", what: "x" }] }; });
      w.stages = [{ id: "A", name: "The validity rule", state: "done", rows: [ids[0]] }, { id: "B", name: "Routing and the reply", state: "current", rows: [ids[1], ids[2]] }, { id: "C", name: "Documents", state: "todo", rows: [ids[6]] }]; w.current = [ids[1] + ".built", ids[2] + ".built"]; }),
    qa: at((d, w) => { d.status = "building"; w.step = "qa"; w.questions = []; w.research = null; w.current = ["built"]; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written." }; });
      w.qa = [{ pass: 1, verdict: "changes-requested", date: "2026-10-25", findings: { documentation: 4, test: 2, code: 1 }, severity: { major: 2, minor: 5 } }]; }),
    remediation: at((d, w) => { d.status = "building"; w.step = "remediation"; w.questions = []; w.research = null; w.current = [ids[0] + ".built"]; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written." }; });
      w.qa = [{ pass: 1, verdict: "changes-requested", findings: { documentation: 1, test: 0, code: 2 } }]; w.remediation = { pass: 1, steps: [{ what: "Planner re-pass of stage B", state: "done" }, { what: "Implementer fixes for pass 1", state: "current" }, { what: "Quality Review 2", state: "todo" }] }; }),
    branch: at((d, w) => { w.step = "branch"; w.current = []; w.questions = []; w.research = null; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written." }; }); })
  };
  const render = (name, d, o) => { o = o || {}; const dir = path.join(sc, name); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, "dashboard.html");
    fs.writeFileSync(f, withData(PT, "plan", JSON.stringify(d, null, 2)).replace("</body>", (o.inject || "") + "</body>"));
    if (o.side !== false) fs.writeFileSync(path.join(dir, "plan.js"), lib.sidecarText("plan", JSON.stringify(o.side || d, null, 2)));
    return dumpDom(f, o.hash || "", o.size, o.budget); };
  const strip = dom => inner(dom, '<section class="wip[^"]*" id="wip"[^>]*>', "section");
  const panel = dom => inner(strip(dom), '<div class="sp[^"]*"[^>]*>', "div");
  const cellOf = (dom, col, id) => ((dom || "").match(new RegExp(`<div class="cell ${col}[^"]*"[^>]*data-row="${id}"`)) || [""])[0];
  if (!ptpl || !chrome) lc.push(["the rendered issue boards (no browser found: set CHROME)", !!ptpl && !!chrome, "no Chrome or Edge"]);
  else {
    const D = {}; Object.keys(V).forEach(k => { D[k] = render("v-" + k, V[k]); });
    /* A. the step panel */
    const sR = strip(D.research), pR = panel(D.research);
    lc.push(["A: an issue board's strip sits beside its step panel, half and half, the legend under both", /class="wip split"/.test(D.research) && /<div class="wiprow"><div class="wipmain">/.test(sR) && /class="sp" data-step="research"/.test(sR) && /<\/div><div class="legend">/.test(sR), sR.slice(0, 200)]);
    lc.push(["A: research: the research StepBar, planning → research → verification, research current", /aria-label="The research StepBar"/.test(pR) && /<ol class="stepbar" aria-label="The research StepBar"><li class="done">planning<span class="sb-st">, done<\/span><\/li><li class="cur fullpulse" aria-current="step">research<span class="sb-st">, current<\/span><\/li><li class="todo">verification<span class="sb-st">, to come<\/span><\/li><\/ol>/.test(pR), text(pR).slice(0, 200)]);
    lc.push(["A: research: each question with its state and the count returned", /2 of 4 questions returned/.test(text(pR)) && (pR.match(/vp serious"><i aria-hidden="true">↻<\/i>researching/g) || []).length === 2 && (pR.match(/vp serious"><i aria-hidden="true">✓<\/i>returned/g) || []).length === 2 && /bears on no row/.test(pR), text(pR).slice(0, 300)]);
    lc.push(["A: research-planning: the panel says planning and how many questions are drafted; no row rings", /Planning the research questions: 2 drafted so far/.test(text(panel(D.planning))) && /<li class="cur fullpulse" aria-current="step">planning<span class="sb-st">, current<\/span><\/li>/.test(panel(D.planning)) && !/class="cell considered[^"$]* rs /.test(D.planning), text(panel(D.planning)).slice(0, 200)]);
    lc.push(["A: interview: the questions, answered or waiting, counted", /1 of 2 questions answered · 1 waiting/.test(text(panel(D.interview))) && /vp warning"><i aria-hidden="true">\?<\/i>waiting on you/.test(panel(D.interview)) && /answer: Refused/.test(text(panel(D.interview))), text(panel(D.interview)).slice(0, 300)]);
    const pP = panel(D.plan);
    lc.push(["A: plan: a re-pass after a qa pass, plan accepted to come, the verdicts written and those still to write", /re-pass after Quality Review 1/.test(text(pP)) && /<li class="todo">plan accepted/.test(pP) && /3 of 11 verdicts written/.test(text(pP)) && /Still to write: /.test(text(pP)), text(pP).slice(0, 300)]);
    const pI = panel(D.implementation);
    lc.push(["A: implementation: the stages done, current and to come, with the rows each touches", /Stage B of 3 · 1 done/.test(text(pI)) && /<li class="done" data-stage="A">/.test(pI) && /<li class="cur" data-stage="B">/.test(pI) && /<li class="todo" data-stage="C">/.test(pI) && /Touches 2 Rows/.test(pI), text(pI).slice(0, 300)]);
    const pQ = panel(D.qa);
    lc.push(["A: qa: each pass apart, its verdict, its findings line, the count, the severities, then the kinds (call-5), the running pass", (pQ.match(/<div class="sp-pass /g) || []).length === 2 && /Quality Review 1 <span class="verdict-pill critical">/.test(pQ) && /7 findings \(5 minor, 2 major; 4 documentation, 2 test, 1 code\)/.test(pQ) && /sp-pass run pend/.test(pQ) && /Quality Review 2 running · at most 3 passes/.test(text(pQ)), text(pQ).slice(0, 300)]);
    lc.push(["A: remediation: the qa pass it answers and its sub-steps, done, current, to come", /Answering Quality Review 1/.test(text(panel(D.remediation))) && /<li class="done">[\s\S]*?Planner re-pass of stage B/.test(panel(D.remediation)) && /<li class="cur">[\s\S]*?Implementer fixes/.test(panel(D.remediation)) && /<li class="todo">[\s\S]*?Quality Review 2/.test(panel(D.remediation)), text(panel(D.remediation)).slice(0, 300)]);
    const pH = panel(D.halted), pE = panel(D.escalated);
    lc.push(["A: halted and escalated: what it waits on, the panel held still (no breathing dot)", /class="sp sp-held" data-step="plan"/.test(strip(D.halted)) && /Held still at plan: it waits on the user for Verification case: which refusal reply/.test(text(pH)) && /class="cur held"/.test(pH) && !/class="cur fullpulse"/.test(pH) && /Escalated from plan: held still/.test(text(pE)) && /class="cur held"/.test(pE), text(pH).slice(0, 200)]);
    const dEx = render("v-landed", J("plan/examples/38-handshake-empty-name/plan.json"));
    lc.push(["A: a landed board has no current step: its strip runs across the row, no panel", !/class="wip split"/.test(dEx) && !/class="sp[ "]/.test(strip(dEx)), strip(dEx).slice(0, 160)]);
    /* the unit's step panel on a tracking board, from its mirror, which carries the panel's facts (lib.js panelFacts()) */
    const trk = J("verify/fixtures/tracking.plan.json"), u = trk.rows.find(r => r.unit && r.unit.live), tq = copy(trk), uq = tq.rows.find(r => r.id === u.id);
    Object.assign(uq.unit.live, { step: "research", resume: null, waitingOn: null, questions: [{ question: "unit-question", rows: [], findings: null, state: "researching" }], research: { phase: "research" } });
    const run = lib.unitRun({ status: "planned", wip: { step: "research", questions: [{ question: "q", rows: [], findings: null, state: "researching" }], research: { phase: "research" }, stages: [], plan: null }, rows: [] });
    lc.push(["A: lib.js unitRun() mirrors the step panel's facts a unit's board records, and only those", Array.isArray(run.questions) && run.research && run.research.phase === "research" && !("stages" in run) && !("plan" in run), JSON.stringify(run).slice(0, 200)]);
    const run2 = lib.unitRun({ status: "building", wip: { step: "implementation", stages: [{ id: "A", state: "current", rows: ["r1"] }] }, rows: [{ id: "r1", name: "Row one", asBuilt: { state: "amended", changes: [{ what: "x", why: "y" }] } }, { id: "r2", name: "Row two" }] });
    lc.push(["A: the mirror names the rows its stages touch and counts the deviations, so the unit's panel reads as on its own board", JSON.stringify(run2.rowNames) === JSON.stringify({ r1: "Row one" }) && run2.deviations === 1, JSON.stringify({ rowNames: run2.rowNames, deviations: run2.deviations })]);
    const fT = path.join(sc, "trk"); fs.mkdirSync(fT, { recursive: true }); fs.writeFileSync(path.join(fT, "dashboard.html"), withData(PT, "plan", JSON.stringify(tq, null, 2)));
    const dT = dumpDom(path.join(fT, "dashboard.html")), sT = strip(dT);
    lc.push(["A: a tracking board's unit step panel shows the unit's own research, and its card the open questions", /class="sp" data-step="research"/.test(sT) && new RegExp(`aria-label="Unit ${u.unit.n} · #${u.unit.issue}: its step: research"`).test(sT) && /<h3 class="sp-t">Research<\/h3>/.test(sT) && !/in detail/.test(text(sT)) && /unit-question/.test(inner(sT, '<div class="sp[^"]*"[^>]*>', "div")) && /RESEARCH<\/span>0 of 1 returned · open: <code>unit-question<\/code>/i.test(sT), text(inner(sT, '<div class="sp[^"]*"[^>]*>', "div")).slice(0, 200)]);
    /* B. the rings */
    const ring = (dom, id) => (cellOf(dom, "considered", id).match(/ rs rs-(\w+)/) || [])[1] || null;
    lc.push(["B: rings on the Considered cells by the least advanced state of their questions: researching orange, returned orange, none for an unnamed row", ring(D.research, ids[0]) === "researching" && ring(D.research, ids[1]) === "returned" && ring(D.research, ids[3]) === "researching" && ring(D.research, ids[5]) === null && /vp serious"><i aria-hidden="true">✓<\/i>returned/.test(inner(D.research, `<div class="cell considered[^"]*"[^>]*data-row="${ids[1]}"[^>]*>`, "div")), ids.slice(0, 6).map(id => ring(D.research, id)).join(",")]);
    lc.push(["B: verifying yellow, complete green (kept at the plan step), and the ring is the border, never a fill", ring(D.verifying, ids[0]) === "verifying" && ring(D.plan, ids[0]) === "complete" && /\.cell\.rs\{border:2px solid var\(--rc\)/.test(ptpl ? fs.readFileSync(ptpl, "utf8") : "") && /\.rs-planning\{--rc:var\(--critical\)\}\.rs-researching,\.rs-returned\{--rc:var\(--serious\)\}\.rs-verifying\{--rc:var\(--warning\)\}\.rs-complete\{--rc:var\(--good\)\}/.test(fs.readFileSync(ptpl, "utf8")), [ring(D.verifying, ids[0]), ring(D.plan, ids[0])].join(",")]);
    const kR = inner(D.research, '<div class="legend" id="design-key">', "div");
    lc.push(["B: the Timeline legend names each research state it drew, as a ring with its pill", /<i class="ring rs-researching"><\/i>[\s\S]*?research state: being researched/.test(kR) && /<i class="ring rs-returned"><\/i>/.test(kR) && !/rs-verifying/.test(kR), text(kR).slice(-300)]);
    lc.push(["B: no ring once the plan is accepted (the questions cleared) or on a landed board", ids.every(id => ring(D.branch, id) === null) && ids.every(id => ring(dEx, id) === null), "rings at branch: " + ids.map(id => ring(D.branch, id)).filter(Boolean).length]);
    /* C. the charging arrow */
    const chg = (dom, id) => /\bcharging\b/.test(cellOf(dom, "verdict", id)), still = (dom, id) => / charging still/.test(cellOf(dom, "verdict", id));
    lc.push(["C: during the plan step an unwritten verdict's connector charges; a written one is the plain line", chg(D.plan, ids[0]) && !still(D.plan, ids[0]) && !chg(D.plan, ids[1]) && /charging arrow: its verdict being written/.test(inner(D.plan, '<div class="legend" id="design-key">', "div")), cellOf(D.plan, "verdict", ids[0])]);
    lc.push(["C: it holds still while halted or escalated, and is gone outside the plan step", still(D.halted, ids[0]) && still(D.escalated, ids[0]) && !chg(D.research, ids[0]) && !chg(D.branch, ids[0]) && !chg(D.implementation, ids[0]), [cellOf(D.halted, "verdict", ids[0]), cellOf(D.research, "verdict", ids[0])].join(" | ").slice(0, 300)]);
    const tplCss = fs.readFileSync(ptpl, "utf8");
    lc.push(["C: the arrow's segments fill left to right as an animation, and hold still under reduced motion", /@keyframes charge\{0%\{background-size:0 100%,100% 100%\}100%\{background-size:100% 100%,100% 100%\}\}/.test(tplCss) && /prefers-reduced-motion:reduce\)\{\.cell\.verdict\.charging::before\{animation:none!important\}\}/.test(tplCss), "css"]);
    /* D. the strip lists the open questions with the count returned */
    lc.push(["D: the strip lists the open research questions and how many have returned", /<span class="l">research<\/span>2 of 4 returned · open: <code>blast-radius<\/code>, <code>token-splitting<\/code>/.test(inner(sR, '<div class="wipmain">', "div")), text(inner(sR, '<div class="wip-facts">', "div"))]);
    /* the check: every pass of the variants (dashes only planned, a legend everywhere, no script error) */
    ["plan", "halted", "qa"].forEach(k => { const r = cp.spawnSync(process.execPath, [checker, path.join(sc, "v-" + k, "dashboard.html"), "--out", path.join(sc, "v-" + k)], { encoding: "utf8" });
      lc.push([`the ${k} variant passes check-board.js (no dash that is not planned, every legend, no error)`, r.status === 0, (r.stdout || "").split(/\r?\n/).filter(l => /FAIL|DASHED|ERROR|NO LEGEND/.test(l)).join(" | ")]); });
    /* F. live updates: the sidecar, the poll, the redraw, the indicator */
    const chipOf = dom => inner(dom || "", '<span class="livechip[^"]*" id="live"[^>]*>', "span"), chipCls = dom => ((dom || "").match(/<span class="(livechip[^"]*)" id="live"/) || [])[1] || "";
    const B2 = copy(LIVE); B2.wip.detail = "Verification case: the run moved on."; B2.wip.updated = "2026-10-25T09:20:00Z"; B2.wip.questions[0] = { ...B2.wip.questions[0], state: "returned", findings: "research/blast-radius.md" };
    const pick = `<script>window.addEventListener("load",()=>setTimeout(()=>{ document.getElementById("t-decisions").click(); const tr=document.querySelector("#dec-table tbody tr"); if(tr) tr.click(); },300));</script>`;
    const dL = render("live-redraw", LIVE, { side: B2, inject: pick, budget: 9000 });
    lc.push(["F: the board re-loads plan.js while the run is live and redraws in place: the new detail, the question returned", /Verification case: the run moved on\./.test(strip(dL)) && /3 of 4 returned/.test(strip(dL)), text(inner(strip(dL), '<div class="wipmain">', "div")).slice(0, 200)]);
    lc.push(["F: the redraw keeps the tab and what the inspector shows", /<button class="tab"[^>]*id="t-decisions"[^>]*aria-selected="true"/.test(dL) && /<div class="kicker">2 · CONSIDERED<\/div>/.test(inner(dL, '<aside class="inspector"[^>]*>', "aside")), text(inner(dL, '<aside class="inspector"[^>]*>', "aside")).slice(0, 120)]);
    lc.push(["F: the live indicator: LIVE · updated n s ago, its dot pulsing, the counter restarted at the change", /livechip on fillpulse/.test(chipCls(dL)) && /LIVE · updated \d+ s ago/.test(text(chipOf(dL))), chipCls(dL) + " · " + text(chipOf(dL))]);
    const QL = copy(LIVE); QL.wip.updated = "2026-01-01T00:00:00Z"; QL.wip.since = "2026-01-01T00:00:00Z"; const dQ = render("live-quiet", QL, { budget: 6500 });
    lc.push(["F: with no change for a quiet spell it reads LIVE · no change for n min, the dot still", /^livechip on$/.test(chipCls(dQ)) && /LIVE · no change for \d+ (min|h)/.test(text(chipOf(dQ))), chipCls(dQ) + " · " + text(chipOf(dQ))]);
    const dU = render("live-unavailable", LIVE, { side: false, budget: 6500 });
    lc.push(["F: with plan.js unreadable it reads LIVE · data unavailable", /livechip on na/.test(chipCls(dU)) && /LIVE · data unavailable/.test(text(chipOf(dU))), chipCls(dU) + " · " + text(chipOf(dU))]);
    const hL = copy(V.halted); hL.wip.updated = new Date().toISOString().replace(/\.\d+Z$/, "Z"); const dH = render("live-halted", hL, { budget: 6500 });
    lc.push(["F: while the run waits on the user the dot holds still", /^livechip on$/.test(chipCls(dH)) && /LIVE · updated/.test(text(chipOf(dH))), chipCls(dH) + " · " + text(chipOf(dH))]);
    lc.push(["F: a landed board does not poll: not live · as of its local time", /livechip off/.test(chipCls(dEx)) && /not live · as of/.test(text(chipOf(dEx))) && /<time datetime=/.test(chipOf(dEx)), chipCls(dEx) + " · " + text(chipOf(dEx))]);
    /* embed.js writes the sidecar; check.js holds it to plan.json; embed.js --check too */
    const tree = path.join(sc, "tree"), dir = path.join(tree, "docs", "plans", LIVE.slug); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(LIVE, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), PT); node(embedJs, dir);
    const side = lib.readSidecar(path.join(dir, "plan.js"), "plan"), c1 = node(checkJs, dir, "--root", tree);
    lc.push(["F: embed.js writes plan.js beside the board, carrying plan.json; check.js says so", !side.error && JSON.stringify(side.data) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"))) && side.data.issue === LIVE.issue && /ok {4}plan\.js carries plan\.json/.test(c1.stdout) && c1.status === 0, side.error || lines(c1, /plan\.js|^FAIL/)]);
    fs.writeFileSync(path.join(dir, "plan.js"), lib.sidecarText("plan", JSON.stringify(B2, null, 2)));
    const c2 = node(checkJs, dir, "--root", tree), e2 = node(embedJs, dir, "--check");
    lc.push(["F: check.js and embed.js --check fail a plan.js that differs from plan.json", c2.status === 1 && /plan\.js differs from plan\.json: run embed\.js/.test(c2.stdout) && e2.status === 1 && /sidecar plan\.js differs/.test(e2.stdout), lines(c2, /plan\.js/) + " · " + (e2.stdout || "").trim()]);
    fs.unlinkSync(path.join(dir, "plan.js")); const c3 = node(checkJs, dir, "--root", tree);
    lc.push(["F: check.js warns when plan.js is missing", c3.status === 0 && /plan\.js is missing beside the board/.test(c3.stdout), lines(c3, /plan\.js/)]);
    /* check.js on the step panel's facts */
    const bad = copy(LIVE); Object.assign(bad.wip, { event: { name: "research-finished" }, research: { phase: "drafting" }, interview: [{ answer: "x" }], plan: { state: "re-pass" }, stages: [{ id: "A", state: "current" }, { id: "B", state: "current" }] });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(bad, null, 2) + "\n"); node(embedJs, dir); const c4 = node(checkJs, dir, "--root", tree);
    lc.push(["check.js fails an unknown event, research phase, an interview question with no text, a re-pass with no source, two current stages", c4.status === 1 && /wip\.event must be/.test(c4.stdout) && /wip\.research must be/.test(c4.stdout) && /wip\.interview\[0\] needs its text/.test(c4.stdout) && /a re-pass names where it comes from/.test(c4.stdout) && /more than one "current" stage/.test(c4.stdout), lines(c4, /^FAIL/)]);
    const ok = copy(V.verifying); ok.wip.event = { name: "verification-started", at: "2026-10-25T09:35:00Z" };
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(ok, null, 2) + "\n"); node(embedJs, dir); const c5 = node(checkJs, dir, "--root", tree);
    lc.push(["check.js takes the new events (research-planning, verification-started) and a verification with its questions verifying", c5.status === 0 && lib.EVENTS.includes("research-planning") && lib.EVENTS.includes("verification-started") && !/wip\.(event|research)/.test(lines(c5, /^(FAIL|warn)/)), lines(c5, /^(FAIL|warn).*wip/) || "clean"]);
    /* new.js lays the new fields */
    const nroot = path.join(sc, "new"); fs.mkdirSync(path.join(nroot, "docs", "plans"), { recursive: true });
    const nr = cp.spawnSync(process.execPath, [path.join(SKILL, "plan", "scripts", "new.js"), "901", "panel", "--root", nroot, "--grade", "3", "--repo", "owner/name"], { encoding: "utf8", cwd: nroot });
    let nw = null; try { nw = JSON.parse(fs.readFileSync(path.join(nroot, "docs", "plans", "901-panel", "plan.json"), "utf8")).wip; } catch (e) { /* below */ }
    lc.push(["new.js lays the step panel's fields (research, interview, plan, stages, remediation, the sized event) and writes plan.js", nr.status === 0 && !!nw && nw.research === null && Array.isArray(nw.interview) && Array.isArray(nw.stages) && nw.event && nw.event.name === "sized" && fs.existsSync(path.join(nroot, "docs", "plans", "901-panel", "plan.js")), (nr.stdout || nr.stderr || "").split(/\r?\n/)[0]]);
  }
  /* E and F on the repository work board */
  if (btpl && chrome) {
    const wb = J("verify/fixtures/work-board-live.json"), h = copy(wb), r47 = h.rows.find(r => r.issue === 47); Object.assign(r47, { status: "halted", active: false, step: "halted" });
    const wdir = path.join(sc, "wb"); fs.mkdirSync(wdir, { recursive: true }); const wf = path.join(wdir, "index.html");
    const h2 = copy(h); h2.generated = "2026-10-25T09:00:00Z"; h2.rows.find(r => r.issue === 62).detail = "Verification case: the live repository work board moved on.";
    fs.writeFileSync(wf, withData(BT, "board", JSON.stringify(h, null, 2))); fs.writeFileSync(path.join(wdir, "board.js"), lib.sidecarText("board", JSON.stringify(h2, null, 2)));
    const dW = dumpDom(wf, "", null, 9000), row = (dW.match(/<tr class="run[^"]*"[^>]*><td><span class="t"><a [^>]*>#47<[\s\S]*?<\/tr>/) || [""])[0];
    lc.push(["E: a halted run's row on the repository work board keeps the still ring, with its legend entry", /class="verdict-pill warning held"><i aria-hidden="true">⏸<\/i>waiting on you/.test(row) && /Ring alone, still: being worked on, paused while the run waits on you/.test(inner(dW, '<div class="legend" id="runs-key">', "div")), row.slice(0, 300)]);
    lc.push(["F: the live repository work board re-loads board.js and redraws in place, LIVE · updated", /Verification case: the live repository work board moved on\./.test(dW) && /LIVE · updated \d+ s ago/.test(text(inner(dW, '<span class="livechip[^"]*" id="live"[^>]*>', "span"))), text(inner(dW, '<span class="livechip[^"]*" id="live"[^>]*>', "span"))]);
    const cf = path.join(sc, "wb-committed", "index.html"); fs.mkdirSync(path.dirname(cf), { recursive: true }); fs.writeFileSync(cf, withData(BT, "board", fs.readFileSync(sk("verify/fixtures/work-board.json"), "utf8")));
    const dC = dumpDom(cf);
    lc.push(["F: the committed repository work board does not poll: not live · as of its generated time", /not live · as of/.test(text(inner(dC, '<span class="livechip[^"]*" id="live"[^>]*>', "span"))), text(inner(dC, '<span class="livechip[^"]*" id="live"[^>]*>', "span"))]);
  } else lc.push(["the rendered work board (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  /* G. the theme switch on every dashboard type: a click picks the other palette and remembers it; a later page applies the choice before
     its first paint; before any click the board follows the system setting (the switch says which: a switch,
     role=switch, its knob at the palette shown and aria-checked while night) */
  if (chrome) {
    const probe = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const b=document.getElementById("theme"), r=document.documentElement; const st=()=>b.getAttribute("role")+":"+b.getAttribute("aria-checked")+(b.querySelector(".switch-track .switch-knob")?"":"(no knob)"); const before=(r.dataset.theme||"none")+"/"+(b?st():"no switch"); if(b) b.click(); const after=r.dataset.theme+"/"+localStorage.getItem("dashboards-theme")+"/"+st(); if(b) b.click(); document.body.dataset.theme=[before,after,r.dataset.theme+"/"+localStorage.getItem("dashboards-theme")].join("|"); },500));</script>`;
    const pages = [["an issue board", ptpl, "plan", "plan/examples/38-handshake-empty-name/plan.json"], ["a tracking board", ptpl, "plan", "verify/fixtures/tracking.plan.json"], ["the repository work board", btpl, "board", "verify/fixtures/work-board.json"], ["a system board", tp("templates/state/system.html"), null, null], ["a supersystem or repository state board", tp("templates/state/supersystem.html"), null, null]];
    pages.forEach(([what, tpath, block, fx], i) => { if (!tpath) return; const html = fs.readFileSync(tpath, "utf8"), f = path.join(sc, "theme-" + i, block === "board" ? "index.html" : block ? "dashboard.html" : "index.html");
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, (block ? withData(html, block, fs.readFileSync(sk(fx), "utf8")) : html).replace("</body>", probe + "</body>"));
      const d = dumpDom(f), got = ((d || "").match(/data-theme="([^"]*)"/g) || []).map(x => x.slice(12, -1)).pop() || "";
      lc.push([`G: ${what}: the theme switch follows the system setting until clicked, then picks the other palette and remembers it`, /^none\/switch:false\|dark\/dark\/switch:true\|light\/light$/.test(got) && /<head>[\s\S]*?localStorage\.getItem\("dashboards-theme"\)[\s\S]*?<\/head>/.test(html), got || "no probe result"]); });
  } else lc.push(["the theme switch (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  report("the step panel, research rings, the charging arrow, live updates and the theme switch", lc);
}

/* No glow cap, closed as not planned, next skips left for later, unreleased artifacts, the plan verification, the richer event facts,
   the as-built states before the outcome and open points, on every dashboard type they fit (GUIDANCE.md §11):
   1. no glow cap: the exact cells being worked on glow however many (check.js and check-board.js set no count limit); between the last
      research-returned and verification-started the returned questions' rows glow (the glow-map cases above);
   2. a boardless work-board row closed as not planned reads "closed · not planned", never landed (lib.js boardlessState(), check.js,
      the rendered row, its legend entry, the Landed count, a roadmap item and a waits-on entry);
   3. a tracking board's wip.next skips a unit left for later (lib.js nextUnit(), check.js, the board);
   4. release.unreleased: a new artifact with no release quiets check.js's two release warnings, is held to its form, and the Impact
      tab says "new, unreleased";
   5. the plan step's re-pass verifying an existing plan (from "existing", against a ref) in the step panel, and check.js on it;
   6. the richer event facts: an interview question's options, a qa pass's severity (minor, other) and route, a remediation's route and
      its sub-steps by name, each in the step panel, and check.js on their forms;
   7. the as-built states before the outcome: in progress (a current stage) and partially built (a done stage, a later one to come),
      derived from wip.stages, solid, each with its legend entry; a unit whose run is under way reads in progress; check.js on them;
   8. open points (wip.open): listed in the step panel until resolved, mirrored for a unit, and check.js on their form. */
if (runs()) { const yc = [], sc = path.join(out, "decisions-18"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
  const lib = require(path.join(SKILL, "plan", "scripts", "lib.js"));
  const ptpl = tp("templates/work/dashboard.html"), btpl = tp("templates/work/board.html"), PT = ptpl ? fs.readFileSync(ptpl, "utf8") : "", BT = btpl ? fs.readFileSync(btpl, "utf8") : "";
  const LIVE = J("verify/fixtures/live-issue.plan.json"), EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json"), ids = LIVE.rows.map(r => r.id);
  const tree = path.join(sc, "tree");
  /* check.js on a board written into a scratch repository (embed.js first, as at every event) */
  const chk = d => { const dir = path.join(tree, ...String(d.folder || `docs/plans/${d.slug}`).split("/")); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), PT); node(embedJs, dir); return node(checkJs, dir, "--root", tree); };
  const render = (name, d, hash) => { const dir = path.join(sc, name); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, "dashboard.html");
    fs.writeFileSync(f, withData(PT, "plan", JSON.stringify(d, null, 2))); fs.writeFileSync(path.join(dir, "plan.js"), lib.sidecarText("plan", JSON.stringify(d, null, 2))); return dumpDom(f, hash || ""); };
  const light = name => cp.spawnSync(process.execPath, [checker, path.join(sc, name, "dashboard.html"), "--out", path.join(sc, name)], { encoding: "utf8" });
  const strip = dom => inner(dom, '<section class="wip[^"]*" id="wip"[^>]*>', "section"), panel = dom => inner(strip(dom), '<div class="sp[^"]*"[^>]*>', "div");
  const cellOf = (dom, col, id) => inner(dom || "", `<div class="cell ${col}[^"]*"[^>]*data-row="${id}"[^>]*>`, "div"), cellTag = (dom, col, id) => ((dom || "").match(new RegExp(`<div class="cell ${col}[^"]*"[^>]*data-row="${id}"`)) || [""])[0];
  const live = f => { const d = copy(LIVE); f(d, d.wip); return d; };
  const built = d => { d.status = "building"; d.wip.questions = []; d.wip.research = null; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written.", steps: [{ id: "A", what: "x" }] }; }); };
  /* 1. no glow cap */
  { const d = live((d, w) => { built(d); w.step = "implementation"; w.current = ids.map(id => id + ".built"); w.stages = [{ id: "A", name: "Everything at once", state: "current", rows: ids.slice() }]; });
    const c = chk(d);
    yc.push([`1: ${ids.length} exact As built cells glowing: check.js passes, quiet on the glow, no count limit`, c.status === 0 && /keeps the step-to-column map at "implementation"/.test(c.stdout) && !/glow at once|rows glow/.test(c.stdout), lines(c, /glow|^FAIL/) || "nothing"]);
    if (chrome) { const dom = render("glow-all", d), n = (dom.match(/<div class="cell built[^"]* fullpulse[ "]/g) || []).length, r = light("glow-all");
      yc.push([`1: the board draws all ${ids.length} glowing cells, and check-board.js counts them with no limit`, n === ids.length && r.status === 0 && new RegExp(`CHECK fullpulse: \\d+$`, "m").test(r.stdout) && !/TOO MANY/.test(r.stdout), `${n} drawn · ${lines(r, /CHECK fullpulse|FAIL/)}`]); } }
  { const g = lib.researchGlow(live((d, w) => { w.questions = [{ question: "q-one", rows: [ids[0], ids[1]], findings: "research/q-one.md", state: "returned" }, { question: "q-two", rows: [ids[2]], findings: "research/q-two.md", state: "returned" }]; }));
    yc.push(["1: lib.js researchGlow(): every question returned, the verification not started: the returned questions' rows, no fallback", !g.fallback && g.phase === "waiting" && JSON.stringify(g.current) === JSON.stringify(ids.slice(0, 3).map(id => id + ".considered")), JSON.stringify(g)]); }
  /* 2. closed as not planned */
  const B = lib.boardlessState;
  yc.push(["2: boardlessState(): closed as not planned reads not-planned; closed as completed, landed", B(86, "CLOSED", [], [], [], [], "NOT_PLANNED").status === "not-planned" && B(86, "CLOSED", [], [], [], [], "COMPLETED").status === "landed" && B(86, "OPEN", [], [], [], [], null).status === "not-started", "rule"]);
  if (btpl) { const wb = J("verify/fixtures/work-board.json"), dir = path.join(sc, "wtree", "docs", "plans");
    const wchk = d => { fs.rmSync(path.join(sc, "wtree"), { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); (d.rows || []).filter(r => r.board).forEach(r => stub(path.join(dir, path.dirname(r.board))));
      fs.writeFileSync(path.join(dir, "board.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "index.html"), BT); node(embedJs, dir); return node(checkJs, dir, "--root", path.join(sc, "wtree")); };
    const bad = (what, f, re) => { const d = copy(wb); f(d.rows.find(r => r.issue === 85), d.rows.find(r => r.issue === 84)); const r = wchk(d); yc.push([`2: check.js fails ${what}`, r.status === 1 && re.test(r.stdout), lines(r, /^FAIL/)]); };
    bad("a row closed as not planned that reads landed", r => { r.status = "landed"; }, /closed as not planned: the row reads "not-planned"/);
    bad("a not-planned row without the tracker's NOT_PLANNED", r => { delete r.stateReason; }, /not-planned needs the tracker's stateReason NOT_PLANNED/);
    bad("a not-planned row whose issue is open", r => { r.state = "OPEN"; delete r.stateReason; }, /not-planned means the issue is closed as not planned/);
    if (chrome) { const w2 = copy(wb), it = (w2.roadmap[0].items || [])[3]; it.state = "CLOSED"; it.stateReason = "NOT_PLANNED"; const r80 = w2.rows.find(r => r.issue === 80); r80.waitsOn = [{ issue: 85, state: "CLOSED", stateReason: "NOT_PLANNED" }];
      const f = path.join(sc, "wb", "index.html"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, withData(BT, "board", JSON.stringify(w2, null, 2)));
      const dW = dumpDom(f), row = n => (dW.match(new RegExp(`<tr class="run[^"]*"[^>]*><td><span class="t"><a [^>]*>#${n}<[\\s\\S]*?</tr>`)) || [""])[0], key = inner(dW, '<div class="legend" id="runs-key">', "div");
      yc.push(["2: the repository work board: the row closed as not planned reads \"closed · not planned\", solid and neutral, not glowing", /^<tr class="run"/.test(row(85)) && /vp neutral"><i aria-hidden="true">⊖<\/i>closed · not planned/.test(row(85)) && !/fullpulse|landed/.test(row(85).replace(/<a [^>]*>[^<]*<\/a>/g, "")), text(row(85)).slice(0, 120)]);
      yc.push(["2: its legend entry, and the Landed tile counts it apart", /closed · not planned<\/span> no board: closed on the tracker as not planned/.test(key) && /1 closed as not planned, not counted/.test(text(inner(dW, '<div class="kpis" id="kpis">', "div"))), text(key).slice(0, 300)]);
      yc.push(["2: a roadmap item and a waits-on entry closed as not planned say so", /<small>closed · not planned<\/small>/.test(dW) && /#85<\/a> (?:<span class="dep-pill"[^>]*>[\s\S]*?<\/span><\/span>)?<small>closed · not planned<\/small>/.test(row(80)), text(row(80)).slice(0, 160)]);
      const r = cp.spawnSync(process.execPath, [checker, f, "--out", path.dirname(f)], { encoding: "utf8" });
      yc.push(["2: the repository work board with the row passes check-board.js", r.status === 0, lines(r, /FAIL|ERROR|DASHED|NO LEGEND/)]); } }
  if (chrome) { const s = copy(J("verify/fixtures/sub-issue.plan.json")); const it = s.roadmap.items[2]; it.state = "closed"; it.stateReason = "NOT_PLANNED";
    const dom = render("roadmap-np", s); yc.push(["2: an issue board's roadmap item closed as not planned reads \"closed · not planned\"", /closed · not planned/.test(text(dom)), "context"]); }
  /* 3. wip.next skips a unit left for later */
  { const tk = copy(TRK), nx = tk.rows.find(r => r.id === tk.wip.next); nx.verdict = { ...(nx.verdict || {}), kind: "leave", summary: "Verification case: this unit is left as is." };
    const want = lib.nextUnit(tk), c1 = chk(tk);
    yc.push(["3: lib.js nextUnit() skips the unit left for later", !!want && want.id !== nx.id && !lib.leftForLater(want), want ? want.id : "null"]);
    yc.push(["3: check.js fails a wip.next that names a unit left for later, naming the next one", c1.status === 1 && /names a unit left for later/.test(c1.stdout) && new RegExp(`next unit in landing order is "${want.id}"`).test(c1.stdout), lines(c1, /wip\.next/)]);
    const tk2 = copy(tk); tk2.wip.next = want.id; const c2 = chk(tk2);
    yc.push(["3: with wip.next on the following unit check.js says nothing about it", !/wip\.next/.test(lines(c2, /^(FAIL|warn)/)), lines(c2, /wip\.next/) || "quiet"]);
    if (chrome) { const dom = render("next-leave", tk); yc.push(["3: the board never tags a unit left for later UP NEXT", !/UP NEXT/.test(cellOf(dom, "built", nx.id)), text(cellOf(dom, "built", nx.id)).slice(0, 120)]); } }
  /* 4. release.unreleased */
  { const base = m => { const d = copy(EX); d.wip.steps = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"]; /* a small feature's line */ d.impact = { basis: "as-built", summary: "Verification case: a new module.", none: null, release: { bump: "none", version: null, ...(m || {}) },
      downstream: [{ who: "`acme:widgets-new` (new artifact)", kind: "artifact", effect: "additive", summary: "Verification case: a new artifact with no release yet.", system: d.systems[0].slug }], adaptation: [], api: [], conversion: [], changes: [], source: "impact.md" }; return d; };
    const c0 = chk(base()), c1 = chk(base({ unreleased: true })), c2 = chk(base({ unreleased: true, bump: "feat" })), d3 = base({ unreleased: true }); d3.impact.downstream[0].kind = "consumer"; const c3 = chk(d3), c4 = chk(base({ unreleased: "yes" }));
    yc.push(["4: without the mark a new artifact with no bump draws both release warnings", /takes a feat: release/.test(c0.stdout) && /says explicitly that it has no downstream effect/.test(c0.stdout), lines(c0, /release|feat/)]);
    yc.push(["4: release.unreleased: true quiets both, and check.js says why", !/takes a feat: release|says explicitly that it has no downstream effect/.test(c1.stdout) && /release\.unreleased — the artifact is new and unreleased/.test(c1.stdout), lines(c1, /release|feat/)]);
    yc.push(["4: the mark with a bump, or with no artifact entry, warns; a mark that is not true fails", /keep bump "none"/.test(c2.stdout) && /no downstream entry of kind artifact/.test(c3.stdout) && c4.status === 1 && /release\.unreleased is true/.test(c4.stdout), [lines(c2, /unreleased/), lines(c3, /unreleased/), lines(c4, /^FAIL/)].join(" || ")]);
    if (chrome) { const dom = render("unreleased", base({ unreleased: true }), "impact"), body = inner(dom, '<div[^>]*id="impact-body"[^>]*>', "div"), r = light("unreleased");
      yc.push(["4: the Impact tab's version badge says new, unreleased, and its legend says what it means; check-board.js passes it", /version · no version moves · new, unreleased: its first release is its own/.test(text(body)) && /new, unreleased: the artifact has no release yet/.test(text(inner(dom, '<div class="legend" id="impact-key">', "div"))) && r.status === 0, text(body).slice(0, 200) + " · " + lines(r, /FAIL|IMPACT/)]); } }
  /* 5-8. the step panel's new facts */
  const V = {
    existing: live((d, w) => { w.step = "halted"; w.resume = "plan"; w.waitingOn = "Verification case: accept the verification's deltas."; w.current = ["considered", "verdict"]; w.questions = []; w.research = null; w.plan = { state: "re-pass", from: "existing", against: "main" }; }),
    interview: live((d, w) => { w.step = "interview"; w.current = []; w.questions = []; w.research = null; w.interview[1] = { text: "Verification case: which reply?", options: ["Refuse with a reason", "Trim and accept"], answer: null, asked: "2026-10-25T07:31:00Z" }; }),
    qa: live((d, w) => { built(d); w.step = "remediation"; w.current = [ids[0] + ".built"]; w.qa = [{ pass: 1, verdict: "changes-requested", findings: { documentation: 2, test: 1, code: 1 }, severity: { minor: 3, other: 1 }, route: "planner-then-rookie-dev" }]; w.remediation = { pass: 1, route: "planner-then-rookie-dev" }; }),
    spot: live((d, w) => { built(d); w.step = "remediation"; w.current = [ids[0] + ".built"]; w.qa = [{ pass: 1, verdict: "changes-requested", findings: { documentation: 2 }, severity: { minor: 2 }, route: "on-the-spot" }]; w.remediation = { pass: 1, route: "on-the-spot", steps: [{ name: "Verification case: the wording fixes", state: "current" }] }; }),
    staged: live((d, w) => { built(d); w.step = "implementation"; d.rows[0].asBuilt = { state: "as-planned", summary: "Verification case: built in A." }; d.rows[1].asBuilt = { state: "pending", summary: "Verification case: A built the rule; C builds the reply." };
      w.stages = [{ id: "A", name: "The rule", state: "done", rows: [ids[0], ids[1]] }, { id: "B", name: "Routing", state: "current", rows: [ids[2]] }, { id: "C", name: "The reply", state: "todo", rows: [ids[1], ids[3]] }]; w.current = [ids[2] + ".built"];
      w.open = [{ text: "Verification case: the plan's media-type rows disagree with its grammar.", raised: "implementation-stage A", ref: "plan.md" }, { text: "Verification case: settled earlier.", raised: "implementation-stage A", resolved: "The planner corrected plan.md." }]; })
  };
  const D = chrome ? Object.fromEntries(Object.keys(V).map(k => [k, render("v-" + k, V[k])])) : {};
  if (chrome) {
    const pE = panel(D.existing);
    yc.push(["5: a plan verification: the re-pass verifying the existing plan against main, held still while halted", /re-pass verifying the existing plan against main/.test(text(pE)) && /The plan already written is verified against main as it stands now/.test(text(pE)) && /class="cur held"/.test(pE), text(pE).slice(0, 260)]);
    const pI = panel(D.interview);
    yc.push(["6: an interview question lists its options", /<ul class="sp-opts"><li>Refuse with a reason<\/li><li>Trim and accept<\/li><\/ul>/.test(pI), text(pI).slice(0, 260)]);
    const pQ = panel(D.qa), pS = panel(D.spot);
    yc.push(["6: a qa pass shows its severity (minor, other) and its route; a re-plan-then-remediation remediation (its older id read alike) lists its loop", /4 findings \(3 minor, 1 other; 2 documentation, 1 test, 1 code\)/.test(pQ) && /route: a remediation pass: a plan re-pass, then the fixes, then the next qa pass/.test(text(pQ)) && /Plan re-pass for qa pass 1/.test(pQ) && /Fixes · to come/.test(text(pQ)) && !/rookie-dev|[Pp]lanner/.test(text(pQ)) && /qa pass 2/.test(pQ), text(pQ).slice(0, 400)]);
    yc.push(["6: an on-the-spot remediation: its sub-steps by name, next the Document step with no new qa pass", /Verification case: the wording fixes · in progress/.test(text(pS)) && /<span class="l">next<\/span>document \(no new qa pass\)/.test(pS) && /fixed on the spot, no new qa pass/.test(text(pS)), text(pS).slice(0, 300)]);
    const dS = D.staged, st = id => (cellOf(dS, "built", id).match(/<span class="verdict-pill ([^"]*)"><i aria-hidden="true">([^<]*)<\/i>([^<]*)/) || []).slice(1).join("|");
    yc.push(["7: the stages decide the state: a done row as planned, one with a stage to come partially built, the current one in progress, one only to come pending", st(ids[0]) === "good|✓|as planned" && st(ids[1]) === "ink|◑|partially built" && st(ids[2]) === "accent|▶|in progress" && st(ids[3]) === "neutral dashed|…|pending", [0, 1, 2, 3].map(i => st(ids[i])).join(" ; ")]);
    yc.push(["7: in progress and partially built are solid, each with its legend entry; the tile does not count them built", !/dashed/.test(cellTag(dS, "built", ids[1])) && !/dashed/.test(cellTag(dS, "built", ids[2])) && /in progress<\/span> being built: a current stage works on it/.test(inner(dS, '<div class="legend" id="design-key">', "div")) && /partially built<\/span> a finished stage built part of it/.test(inner(dS, '<div class="legend" id="design-key">', "div")) && /^1 \/ /.test((text(inner(dS, '<div class="kpis" id="kpis">', "div")).match(/As built (.*?) (QA passes|Timeline)/) || ["", ""])[1]), text(inner(dS, '<div class="kpis" id="kpis">', "div")).slice(0, 200)]);
    yc.push(["7: lib.js builtState() agrees with the board", lib.builtState(V.staged, V.staged.rows[1]) === "partially-built" && lib.builtState(V.staged, V.staged.rows[2]) === "in-progress" && lib.builtState(V.staged, V.staged.rows[3]) === "pending" && lib.builtState(V.staged, V.staged.rows[0]) === "as-planned", "rule"]);
    const pO = panel(dS);
    yc.push(["8: the open points still open are listed in the step panel with where they were raised; a resolved one is not", /1 open point/.test(text(pO)) && /the plan's media-type rows disagree/.test(text(pO)) && /raised at implementation-stage A/.test(text(pO)) && !/settled earlier/.test(pO) && /an open point raised during the run/.test(strip(dS)), text(inner(pO, '<div class="sp-open">', "div")).slice(0, 200)]);
    ["existing", "qa", "staged"].forEach(k => { const r = light("v-" + k); yc.push([`the ${k} variant passes check-board.js`, r.status === 0, lines(r, /FAIL|DASHED|ERROR|NO LEGEND/)]); });
    const tk = copy(TRK); tk.wip.current = [...tk.wip.current, "http-core.built"]; tk.wip.next = lib.nextUnit(tk).id; const dT = render("unit-running", tk), hc = tk.rows.find(r => r.id === "http-core");
    yc.push(["7: a tracking board's unit whose run is under way reads in progress; lib.js agrees", /▶<\/i>in progress/.test(cellOf(dT, "built", "http-core")) && lib.builtState(tk, hc) === "in-progress", text(cellOf(dT, "built", "http-core")).slice(0, 120)]);
  } else yc.push(["the rendered boards (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  /* check.js on the new facts' forms */
  { const bad = copy(V.qa); bad.wip.qa[0].route = "fast"; bad.wip.remediation.route = "later"; bad.wip.interview = [{ text: "x", options: [""] }]; bad.wip.plan = { state: "writing", against: "main" }; bad.wip.open = [{ text: "an open point" }];
    const c = chk(bad);
    yc.push(["6, 8: check.js fails a bad route, an empty option, against on a writing pass, an open point without raised", c.status === 1 && /wip\.qa\[0\]\.route must be one of/.test(c.stdout) && /wip\.remediation\.route must be one of/.test(c.stdout) && /options must be an array/.test(c.stdout) && /wip\.plan\.against names the ref/.test(c.stdout) && /wip\.open\[0\]\.raised names the event or stage/.test(c.stdout), lines(c, /^FAIL/)]);
    const okc = chk(V.qa); yc.push(["6: check.js takes the qa pass's severity and route and the remediation's route (the older ids too: an INTERNAL NAME warning only)", !/route|severity/.test(lines(okc, /^(FAIL|warn)(?!.*INTERNAL NAME)/)), lines(okc, /^(FAIL|warn)/) || "clean"]);
    const ex2 = chk(V.existing); yc.push(["5: check.js takes a re-pass from existing against main", !/wip\.plan/.test(lines(ex2, /^(FAIL|warn)/)), lines(ex2, /wip\.plan/) || "clean"]); }
  { const s1 = copy(V.staged); s1.rows[1].asBuilt = { state: "as-planned", summary: "x" }; s1.rows[2].asBuilt = { state: "partially-built", summary: "" }; s1.rows[4].asBuilt = { state: "in-progress" };
    const c = chk(s1);
    yc.push(["7: check.js fails a partially built row with no summary, and warns on an outcome a later stage contradicts and an in-progress no stage bears out", c.status === 1 && /says in asBuilt\.summary what is built and what is left/.test(c.stdout) && /its outcome applies once its last stage is done/.test(c.stdout) && /no stage of wip\.stages that touches the row is current or still to come/.test(c.stdout), lines(c, /asBuilt|FAIL/)]);
    const tk = copy(TRK), u = tk.rows.find(r => r.id === "http-core"); u.asBuilt = { state: "partially-built", summary: "x" }; const ct = chk(tk);
    yc.push(["7: check.js fails a partially built unit row: a unit lands whole", ct.status === 1 && /a unit lands whole/.test(ct.stdout), lines(ct, /^FAIL/)]);
    const s2 = copy(V.staged); s2.wip.open[1].resolved = "settled"; const c2 = chk(s2);
    yc.push(["8: check.js warns on a resolved open point the trail does not record", /is resolved, but the trail records no entry for it/.test(c2.stdout), lines(c2, /open/)]);
    const run = lib.unitRun({ status: "building", wip: { step: "implementation", open: V.staged.wip.open }, rows: [] });
    yc.push(["8: a unit's mirror carries its open points (lib.js panelFacts())", Array.isArray(run.open) && run.open.length === 2, JSON.stringify(run.open || null).slice(0, 80)]); }
  report("no glow cap, closed as not planned, next skips left for later, unreleased artifacts, plan verification, the richer event facts, the as-built states before the outcome, open points", yc);
}

/* The fast path (plan/scripts/apply-event.js; plan/RULES.md §4, "The fast path"), in a scratch repository holding an issue board (the
   live-issue fixture), a tracking board (the tracking fixture) and a sub-issue board inside it, every board the current template plus
   its data, and the live repository work board built from them (board.js --live --no-gh):
   - each event kind applied to a fixture: its step, glow, questions, stages and derived states, halt and resume, qa passes,
     remediation, open points, detail, wip.event, trail and branch, check.js passing every board it wrote; on the sub-issue the
     standing rule on the tracking board (a unit's start at sized, complete at an approving qa pass) and the unit's mirror;
   - idempotence: every event applied twice, the second run "duplicate" and every file byte for byte as the first left it;
   - the enrich flag: no for the events the facts decide, yes (with why) for those that need the documents;
   - atomic failure: a refused request, a parent page with no data block, a board that check.js fails, each exit 1 with every
     file as it was;
   - the re-render: a board on an older template brought onto the current one by an ordinary event, and a board that declares a
     divergence left alone;
   - timing: one event, live repository work board included, well under five seconds. */
if (runs()) { const ac = [], sc = path.join(out, "apply-event"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x));
  const ptpl = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path, PT = ptpl ? fs.readFileSync(ptpl, "utf8") : null;
  const apply = sk("plan/scripts/apply-event.js"), tree = path.join(sc, "tree"), plans = path.join(tree, "docs", "plans");
  const ISSUE = "docs/plans/70-live-verification", TRACK = "docs/plans/55-http-client-stack", SUB = TRACK + "/62-http-core";
  const at = k => `2026-10-25T${String(10 + Math.floor(k / 60)).padStart(2, "0")}:${String(k % 60).padStart(2, "0")}:00Z`;
  const fdir = folder => path.join(tree, ...folder.split("/"));
  const board = (folder, d) => { const dir = fdir(folder); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), PT); node(embedJs, dir); return dir; };
  const read = folder => JSON.parse(fs.readFileSync(path.join(fdir(folder), "plan.json"), "utf8"));
  const edit = (folder, f) => { const d = read(folder); f(d); fs.writeFileSync(path.join(fdir(folder), "plan.json"), JSON.stringify(d, null, 2) + "\n"); node(embedJs, fdir(folder)); };
  const files = () => { const m = {}; const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else m[path.relative(tree, p)] = fs.readFileSync(p, "utf8"); }); walk(plans); return m; };
  const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(f => a[f] !== b[f]);
  const parse = r => { try { return JSON.parse((r.stdout || "").trim().split(/\r?\n/).pop()); } catch (e) { return { result: "unparsed", error: (r.stdout || "") + (r.stderr || "") }; } };
  let n = 0;
  /* one event: the request (the protocol's message, its fenced json block), the run, its summary as JSON */
  const ev = (folder, event, facts, o) => { o = o || {}; const f = path.join(sc, `req-${++n}.json`), issue = parseInt(path.basename(folder), 10), stamp = at(n);
    fs.writeFileSync(f, "plan-board " + event + "\n\n```json\n" + JSON.stringify({ v: 1, id: `verify/${issue}/${n}`, attempt: 1, from: "verify", repo: tree, github: "SpartanLaboratories/WebTools", action: "plan-board", issue, event, folder, facts: facts || {} }, null, 2) + "\n```\n");
    const argv = s => [apply, "--event", f, "--worktree", tree, "--at", s, "--json", ...(o.live === false ? ["--no-live"] : ["--no-gh"])];
    const t = Date.now(), r = cp.spawnSync(process.execPath, argv(stamp), { encoding: "utf8", cwd: tree });
    return { status: r.status, s: parse(r), ms: Date.now() - t, again: () => { const r2 = cp.spawnSync(process.execPath, argv(at(n + 300)), { encoding: "utf8", cwd: tree }); return { status: r2.status, s: parse(r2) }; } }; };
  /* an event that must apply, then the same event again: a duplicate, and no file changes */
  const step = (label, folder, event, facts, wantEnrich, test) => {
    const r = ev(folder, event, facts), d = read(folder), why = (r.s.why || []).join("; ");
    let okTest = false; try { okTest = test ? !!test(d) : true; } catch (e) { okTest = false; }
    ac.push([`${label}: ${event} applies and check.js passes every board it wrote`, r.status === 0 && r.s.result === "ok" && /^pass/.test(r.s.check || "") && okTest, `exit ${r.status} · ${r.s.result} · test ${okTest} · ${r.s.error || ""} · ${r.s.check || ""} ·${(r.s.applied || []).join("; ").slice(0, 300)}`]);
    ac.push([`${label}: ${event} says enrich ${wantEnrich ? "yes" : "no"}`, r.s.enrich === (wantEnrich ? "yes" : "no"), `enrich ${r.s.enrich}: ${why.slice(0, 300)}`]);
    const before = files(), r2 = r.again(), diff = changed(before, files());
    ac.push([`${label}: ${event} twice: the second run is a duplicate and changes no file`, r2.status === 0 && r2.s.result === "duplicate" && !diff.length, `exit ${r2.status} · ${r2.s.result} · changed: ${diff.join(", ") || "none"}`]);
    return r;
  };
  if (!PT) ac.push(["the plan-board template", false, "not found"]);
  else try {
    const LIVE = J("verify/fixtures/live-issue.plan.json"), TRK = J("verify/fixtures/tracking.plan.json");
    board(ISSUE, LIVE); board(TRACK, TRK);
    const subD = copy(LIVE); Object.assign(subD, { issue: 62, slug: "62-http-core", folder: SUB, parent: { issue: 55, board: null }, title: "Verification sub-issue", issueTitle: "Verification sub-issue" });
    board(SUB, subD); node(embedJs, fdir(TRACK));
    ["blast-radius", "token-splitting", "wire-compat", "refusal-wording", "prior-art"].forEach(q => [ISSUE, SUB].forEach(F => { const p = path.join(fdir(F), "research"); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(path.join(p, q + ".md"), "# Findings\n"); }));
    ["plan.md", "research/README.md"].forEach(f => fs.writeFileSync(path.join(fdir(ISSUE), f), "# Verification\n"));
    cp.spawnSync(process.execPath, [sk("plan/scripts/board.js"), "--live", "--no-gh", "--root", tree], { encoding: "utf8", cwd: tree });
    const has = (d, a) => (d.wip.current || []).includes(a), cur = d => JSON.stringify(d.wip.current);
    /* the research events, the halt and the resume */
    step("issue board", ISSUE, "research-returned", { returned: { question: "blast-radius", findings: "research/blast-radius.md" } }, false,
      d => d.wip.questions.find(q => q.question === "blast-radius").state === "returned" && !has(d, "validity-rule.considered") && has(d, "public-kdoc.considered") && d.trail.some(t => t.ref === "research/blast-radius.md") && d.wip.event.note === "returned: blast-radius");
    step("issue board", ISSUE, "research-started", { researching: [{ question: "wire-compat", rows: ["protocol-doc"] }] }, false,
      d => d.wip.questions.find(q => q.question === "wire-compat").state === "researching" && has(d, "protocol-doc.considered") && d.wip.research.phase === "research");
    step("issue board", ISSUE, "halted", { waitingOn: "Verification case: the user picks the refusal wording." }, false,
      d => d.wip.step === "halted" && d.wip.resume === "research" && /refusal wording/.test(d.wip.waitingOn) && has(d, "protocol-doc.considered"));
    step("issue board", ISSUE, "resumed", {}, false, d => d.wip.step === "research" && d.wip.resume === null && d.wip.waitingOn === null);
    step("issue board", ISSUE, "research-returned", { returned: { question: "token-splitting", findings: `${ISSUE}/research/token-splitting.md` } }, false, d => d.wip.questions.find(q => q.question === "token-splitting").findings === "research/token-splitting.md");
    step("issue board", ISSUE, "research-returned", { returned: { question: "wire-compat", findings: "research/wire-compat.md" } }, false, d => d.wip.questions.every(q => q.findings));
    step("issue board", ISSUE, "verification-started", {}, false, d => d.wip.questions.every(q => q.state === "verifying") && d.wip.research.phase === "verification");
    step("issue board", ISSUE, "researched", {}, true, d => d.wip.step === "plan" && d.wip.plan.state === "writing" && cur(d) === '["considered","verdict"]' && d.wip.questions.every(q => q.state === "complete"));
    step("issue board", ISSUE, "plan-accepted", {}, true, d => d.wip.step === "branch" && !d.wip.current.length && !d.wip.questions.length && d.wip.research === null && d.wip.plan === null);
    step("issue board", ISSUE, "branch-cut", { branch: "fix/issue-70-live-verification", stages: [{ id: "A", name: "The rule" }, { id: "B", name: "The reply" }] }, true,
      d => d.branch === "fix/issue-70-live-verification" && d.wip.step === "implementation" && d.wip.stages.map(s => s.state).join() === "current,todo");
    /* the enrichment between events: the rows each stage touches (plan.md), the verdicts */
    edit(ISSUE, d => { d.wip.stages[0].rows = ["validity-rule", "routing"]; d.wip.stages[1].rows = ["routing", "refusal-reply"]; d.wip.stages.push({ id: "C", name: "The as-built record", state: "todo", rows: [] }); d.wip.current = ["validity-rule.built", "routing.built"]; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written.", steps: [{ id: "A", what: "x" }] }; }); });
    const SG = (a, b, c) => [{ id: "A", name: "The rule", state: a }, { id: "B", name: "The reply", state: b }, { id: "C", name: "The as-built record", state: c }];
    step("issue board", ISSUE, "implementation-stage", { stage: "A", stages: SG("done", "current", "todo"), open: [{ text: "Verification case: the plan's two stages disagree on the reply's wording.", ref: "plan.md" }] }, true,
      d => d.status === "building" && d.rows.find(r => r.id === "routing").asBuilt.state === "in-progress" && d.rows.find(r => r.id === "refusal-reply").asBuilt.state === "in-progress" && cur(d) === '["routing.built","refusal-reply.built"]' && d.wip.open.length === 1 && d.wip.open[0].raised === "implementation-stage A" && d.wip.event.note === "A reported done; B current");
    { const d = read(ISSUE); d.wip.current = ["built"]; const g = require(sk("plan/scripts/lib.js")).glowMismatch(d);
      ac.push(["a stage that names its rows: the whole As built column is off the map (lib.js glowMismatch)", !!g && /their cells glow, not the whole column/.test(g.bad.join(" ")), JSON.stringify(g)]); }
    step("stage with no rows", ISSUE, "implementation-stage", { stage: "B", stages: SG("done", "done", "current") }, true,
      d => d.wip.step === "implementation" && cur(d) === '["built"]' && !require(sk("plan/scripts/lib.js")).glowMismatch(d));
    { const c = node(checkJs, fdir(ISSUE), "--root", tree);
      ac.push(["a stage that touches no rows glows the whole As built column, [\"built\"], and check.js keeps quiet on the glow", c.status === 0 && /keeps the step-to-column map at "implementation"/.test(c.stdout) && !/does not match wip\.step/.test(c.stdout), lines(c, /glow|step-to-column|does not match/)]); }
    step("issue board", ISSUE, "implementation-stage", { stage: "C", stages: SG("done", "done", "done"), open: [{ text: "Verification case: the plan's two stages disagree on the reply's wording.", resolved: "plan.md amended to one wording." }] }, true,
      d => d.wip.step === "implementation" && cur(d) === '["built"]' && d.wip.open[0].resolved && d.trail.some(t => /^Open point resolved/.test(t.label))); /* every stage done moves no step: only an explicit signal from the run does (verify/cases-explicit-step.js) */
    step("issue board", ISSUE, "qa-pass", { qa: { pass: 1, verdict: "running" } }, false,
      d => d.wip.step === "qa" && cur(d) === '["built"]' && d.wip.qa[0].verdict === "running");
    step("issue board", ISSUE, "qa-pass", { qa: { pass: 1, verdict: "changes-requested", doc: 2, test: 1, code: 0, severity: { minor: 2, other: 1 }, route: "rookie-dev" }, rows: ["routing"] }, true,
      d => d.wip.step === "remediation" && cur(d) === '["routing.built"]' && d.wip.qa[0].route === "remediation" && d.wip.qa[0].severity.other === 1 && d.wip.qa[0].findings.documentation === 2 && d.wip.remediation.pass === 1 && d.wip.qaMax === 3);
    step("issue board", ISSUE, "implementation-stage", { remediation: { pass: 1, route: "rookie-dev", steps: [{ name: "Verification case: the fixes", state: "current" }] } }, false,
      d => d.wip.step === "remediation" && d.wip.remediation.steps[0].state === "current" && cur(d) === '["routing.built"]');
    /* an approving pass carries no facts.tests here: the Tests tab's results are a fill's, so it enriches */
    step("issue board", ISSUE, "qa-pass", { qa: { pass: 2, verdict: "approved", doc: 0, test: 0, code: 0 } }, true,
      d => d.wip.step === "document" && JSON.stringify(d.wip.current) === '["built"]' && d.wip.remediation === null && d.wip.qa.length === 2 && !d.wip.qa[1].route); /* the Document step follows an approving pass */
    step("issue board, parts unresolved", ISSUE, "landed", { merge: "abcdef1", pr: 99, date: "2026-10-25" }, true, d => d.wip.step === "merge" && d.status === "building" && d.asBuilt.sha === "abcdef1" && d.asBuilt.pr === 99); /* at the merge: its steps line brought up to the three landing steps */
    edit(ISSUE, d => { d.rows.forEach(r => { r.asBuilt = { state: "as-planned", summary: "Verification case: built as decided." }; }); });
    step("issue board, every part resolved", ISSUE, "landed", { merge: "abcdef2", pr: 99, date: "2026-10-25" }, false, d => d.wip.step === "landed" && d.status === "built" && !d.wip.current.length && d.asBuilt.sha === "abcdef2");
    /* the other kinds, each on a fresh copy of the fixture */
    const fresh = f => { const d = copy(LIVE); if (f) f(d); board(ISSUE, d); };
    fresh(d => { d.wip.questions = []; d.wip.research = null; d.wip.current = ["considered"]; });
    step("research planning", ISSUE, "research-planning", { drafted: 3 }, false, d => d.wip.research.phase === "planning" && d.wip.research.drafted === 3 && cur(d) === '["considered"]');
    fresh(d => { d.wip.step = "interview"; d.wip.questions = []; d.wip.research = null; d.wip.current = []; });
    step("interview", ISSUE, "halted", { waitingOn: "Verification case: two interview questions.", questions: [{ text: "Verification case: refuse or trim?", options: ["Refuse", "Trim"] }] }, false,
      d => d.wip.resume === "interview" && d.wip.interview.some(q => q.text === "Verification case: refuse or trim?" && q.options.length === 2 && q.answer === null));
    fresh();
    step("escalation", ISSUE, "escalated", { proposedGrade: 4 }, true, d => d.wip.step === "escalated" && d.wip.resume === "research" && d.wip.proposedGrade === undefined && d.wip.proposedLevel === undefined && !/level/i.test(d.wip.detail + d.wip.waitingOn));
    fresh();
    step("cancellation", ISSUE, "cancelled", { reason: "Verification case: superseded." }, true, d => d.status === "abandoned" && d.wip.step === "cancelled" && !d.wip.current.length && d.notes.cancelled);
    fresh();
    { const r = ev(ISSUE, "halted", { waitingOn: "Verification case: this is grade 3 work, a grade-3 change." }), d = read(ISSUE);
      ac.push(["a grade in the facts is never written: the halt applies without that text, enrich yes", r.status === 0 && !/grade/i.test(JSON.stringify(d.wip)) && r.s.enrich === "yes", `${r.s.result} · ${r.s.error || ""} · ${(r.s.why || []).join("; ").slice(0, 200)}`]); }
    /* a tracking board at its architecture */
    edit(TRACK, d => { d.wip.step = "architecture"; d.wip.current = ["considered"]; });
    /* a tracking plan lands, then files (verify/cases-option-d.js): its plan's document step next, its whole As built column glowing, sub-issues after its merge */
    step("tracking board", TRACK, "architecture-signed-off", {}, true, d => d.wip.step === "document" && JSON.stringify(d.wip.current) === '["built"]' && d.wip.next === "http-core" && d.wip.steps.indexOf("sub-issues") === d.wip.steps.indexOf("merge") + 1);
    edit(TRACK, d => { d.wip.step = "implementation"; d.wip.current = ["java-floor.built"]; d.wip.next = "http-core"; });
    /* the sub-issue: the standing rule on its tracking board */
    step("sub-issue", SUB, "sized", { step: "research" }, true, () => { const t = read(TRACK), r = t.rows.find(x => x.id === "http-core");
      return t.wip.current.includes("http-core.built") && t.wip.next === "test-support" && r.unit.live && r.unit.live.step === "research" && /#62 in progress/.test(t.wip.detail); });
    step("sub-issue", SUB, "research-started", { researching: [{ question: "blast-radius", rows: ["validity-rule"] }] }, false, () => read(TRACK).rows.find(x => x.id === "http-core").unit.live.event.name === "research-started");
    edit(SUB, d => { d.wip.step = "qa"; d.wip.current = ["built"]; d.wip.questions = []; d.wip.research = null; d.status = "building"; d.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written.", steps: [{ id: "A", what: "x" }] }; r.asBuilt = { state: "as-planned", summary: "Verification case: built." }; }); });
    step("sub-issue", SUB, "qa-pass", { qa: { pass: 1, verdict: "approved", doc: 0, test: 0, code: 0 } }, true, () => { const t = read(TRACK); return t.rows.find(x => x.id === "http-core").asBuilt.state === "complete" && t.wip.current.includes("http-core.built") && /#62 complete/.test(t.wip.detail); });
    /* sized with no board: the foundation laid and the event applied (plan/RULES.md §4, "The foundation"; verify/cases-foundation.js), and a fill writes it behind the event */
    { const r = ev("docs/plans/71-not-yet", "sized", { step: "research", baseline: "abc1234" });
      ac.push(["sized with no board: exit 0, the foundation laid, enrich yes", r.status === 0 && r.s.result === "ok" && r.s.laid === "docs/plans/71-not-yet" && r.s.enrich === "yes" && fs.existsSync(path.join(plans, "71-not-yet", "plan.json")), `${r.status} · ${r.s.result} · ${r.s.error}`]);
      fs.rmSync(path.join(plans, "71-not-yet"), { recursive: true, force: true }); }
    /* atomic failure */
    const fail = (label, folder, event, facts, prep, re) => { if (prep) prep(); const before = files(), r = ev(folder, event, facts), diff = changed(before, files());
      ac.push([`atomic failure, ${label}: exit 1, every file as it was`, r.status === 1 && r.s.result === "failed" && r.s.enrich === "yes" && !diff.length && (!re || re.test(r.s.error || "")), `exit ${r.status} · ${r.s.error} · restored ${r.s.restored} · changed: ${diff.join(", ") || "none"}`]); };
    fresh();
    fail("a refused request (a question that is not a slug)", ISSUE, "research-started", { researching: [{ question: "Not A Slug", rows: [] }] }, null, /not a kebab-case slug/);
    fail("a halt with nothing waiting", ISSUE, "halted", {}, null, /waitingOn/);
    { const tp = path.join(fdir(TRACK), "plan.json"), keep = fs.readFileSync(tp, "utf8");
      fail("the parent's plan.json does not parse (found after the issue's files were written)", SUB, "research-returned", { returned: { question: "blast-radius", findings: "research/blast-radius.md" } },
        () => fs.writeFileSync(tp, keep.replace(/\}\s*$/, "")), /parent tracking board's plan\.json does not parse/);
      fs.writeFileSync(tp, keep); }
    fail("check.js fails the board", ISSUE, "research-returned", { returned: { question: "blast-radius", findings: "research/blast-radius.md" } }, () => edit(ISSUE, d => { delete d.rows[0].name; }), /check\.js failed/);
    /* every event re-renders the board onto the current template */
    fresh();
    { const p = path.join(fdir(ISSUE), "dashboard.html"); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("</head>", "<!-- verification case: an older template -->\n</head>"));
      const r = ev(ISSUE, "research-returned", { returned: { question: "blast-radius", findings: "research/blast-radius.md" } }), html = fs.readFileSync(p, "utf8");
      const tplOnly = h => h.replace(/(<script type="application\/json" id="(?:plan|plandoc)">)[\s\S]*?(<\/script>)/g, "$1$2").replace(/\r\n/g, "\n");
      ac.push(["re-render: a board on an older template is brought onto the current one by an ordinary event", r.status === 0 && (r.s.rerendered || []).length === 1 && tplOnly(html) === tplOnly(PT), `${r.s.result} · rerendered ${JSON.stringify(r.s.rerendered)}`]);
      const c1 = cp.spawnSync(process.execPath, [checkJs, fdir(ISSUE), "--root", tree, "--auto"], { encoding: "utf8" });
      ac.push(["re-render: check.js --auto then reads the board as the verified template plus its data", /is the verified template plus its data/.test(c1.stdout || ""), lines(c1, /template:/)]);
      fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("</head>", '<meta name="template-divergence" content="Verification case: a declared divergence.">\n</head>'));
      const r2 = ev(ISSUE, "verification-started", {}), h2 = fs.readFileSync(p, "utf8");
      ac.push(["re-render: a board that declares a divergence is left as it is, and the presenter is told", r2.status === 0 && !(r2.s.rerendered || []).length && /template-divergence/.test(h2) && r2.s.enrich === "yes" && /declares a divergence/.test((r2.s.why || []).join(" ")), `${r2.s.result} · ${(r2.s.why || []).join("; ").slice(0, 200)}`]); }
    /* timing */
    fresh();
    { const r = ev(ISSUE, "research-returned", { returned: { question: "blast-radius", findings: "research/blast-radius.md" } });
      const r2 = ev(ISSUE, "research-started", { researching: [{ question: "wire-compat", rows: ["protocol-doc"] }] }, { live: false });
      ac.push([`timing: one event with the live repository work board in ${r.ms} ms, without it in ${r2.ms} ms (limits 5000 and 2500)`, r.status === 0 && r2.status === 0 && r.ms < 5000 && r2.ms < 2500, `${r.ms} ms · ${r2.ms} ms`]); }
  } catch (e) { ac.push(["the cases run to the end", false, String(e.stack).split(String.fromCharCode(10)).slice(0, 3).join(" ")]); }
  report("the fast path, apply-event.js: each event kind, idempotence, the enrich flag, atomic failure, the re-render onto the current template, timing", ac);
}

/* Statements, closed as a duplicate, the column glow and the KPI bars (plan/RULES.md §2 "Statements" and "The KPI tiles", §3, §5;
   GUIDANCE.md §1, §2), and a defect of the fast path:
   A. statements: lib.js's rules (written, the derived outcome, the recorded state), sectionOf() and its elided sizing, embed.js
      copying each excerpt once and --refresh-excerpts, check.js's failures and warnings (the section changed since the copy, a board
      still in one paragraph), the rendered list (bullets, numbered, the as-built marks), the reference opening its excerpt in the
      inspector, a board in the older form still drawn, and apply-event.js landing a board whose outcomes are its statements;
   D. "closed · duplicate": lib.js boardlessState(), check.js on the row and the stateReason, the repository work board's row, legend, Landed tile,
      roadmap item and waits-on entry, and an issue board's roadmap item;
   E. a column address glows the column (its band and head; on the As built tab round the cards), never each cell; held while halted;
      its own legend entry;
   F. a segmented bar on every KPI tile but a landed board's Timeline, with the tiles' legend: groups in their systems' colours, the
      options, the verdicts, the qa slots by result;
   G. the template plan.json's comment on the implementation glow;
   and the real qa-pass event (WebTools #62, pass 1) the fast path refused: a remediation step naming "L1 per-type gating" is
   applied, its open point kept, and --repo takes the slug or the main checkout's path, anything else a usage error; and the real
   qa-pass event (WebTools #63, pass 1) it refused next: two remediation sub-steps current at once, each shown in progress in the step
   panel, the stages still at most one current, and an open point's ref to a build output kept as text, never a dead link. */
if (runs()) { const kc = [], sc = path.join(out, "decisions-19"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const lib = require(path.join(SKILL, "plan", "scripts", "lib.js")), { levelRefs } = require(path.join(SKILL, "system", "scripts", "levelrefs.js"));
  const ptpl = tp("templates/work/dashboard.html"), btpl = tp("templates/work/board.html"), PT = ptpl ? fs.readFileSync(ptpl, "utf8") : "", BT = btpl ? fs.readFileSync(btpl, "utf8") : "";
  const EXD = sk("plan/examples/38-handshake-empty-name"), EX = J("plan/examples/38-handshake-empty-name/plan.json"), LIVE = J("verify/fixtures/live-issue.plan.json"), SUB = J("verify/fixtures/sub-issue.plan.json"), TRK = J("verify/fixtures/tracking.plan.json");
  const render = (name, d, hash, size) => { const dir = path.join(sc, name); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, "dashboard.html");
    fs.writeFileSync(f, withData(PT, "plan", JSON.stringify(d, null, 2))); fs.writeFileSync(path.join(dir, "plan.js"), lib.sidecarText("plan", JSON.stringify(d, null, 2))); return dumpDom(f, hash || "", size); };
  const light = name => cp.spawnSync(process.execPath, [checker, path.join(sc, name, "dashboard.html"), "--out", path.join(sc, name)], { encoding: "utf8" });
  const cellOf = (dom, col, id) => inner(dom || "", `<div class="cell ${col}[^"]*"[^>]*data-row="${id}"[^>]*>`, "div"), cellTag = (dom, col, id) => ((dom || "").match(new RegExp(`<div class="cell ${col}[^"]*"[^>]*data-row="${id}"`)) || [""])[0];
  const kpis = dom => inner(dom, '<div class="kpis" id="kpis">', "div"), insp = dom => inner(dom, '<div id="insp-body">', "div");
  /* a scratch repository holding a copy of the worked example, its Markdown beside it */
  const tree = path.join(sc, "tree"), exDir = path.join(tree, "docs", "plans", "38-handshake-empty-name");
  fs.mkdirSync(path.dirname(exDir), { recursive: true }); fs.cpSync(EXD, exDir, { recursive: true });
  const rd = () => JSON.parse(fs.readFileSync(path.join(exDir, "plan.json"), "utf8")), wr = d => fs.writeFileSync(path.join(exDir, "plan.json"), JSON.stringify(d, null, 2) + "\n");
  const chkEx = () => { node(embedJs, exDir); return node(checkJs, exDir, "--root", tree); };
  try {
    /* A. the rules */
    const ab = (...st) => ({ asBuilt: { state: "pending", statements: st.map(s => ({ text: "x", state: s })) } });
    kc.push(["A: lib.js statementOutcome(): deviated if any deviated, else amended if any amended, else as planned; none for a unit row or a bad state",
      lib.statementOutcome(ab("as-planned", "amended", "deviated")) === "deviated" && lib.statementOutcome(ab("as-planned", "amended")) === "amended" && lib.statementOutcome(ab("as-planned")) === "as-planned"
        && lib.statementOutcome({ unit: { issue: 1 }, ...ab("amended") }) === null && lib.statementOutcome(ab("as-planned", "built")) === null, "rule"]);
    kc.push(["A: lib.js recordedState() takes the statements' outcome over a stored pending, never over dropped or deferred; verdictWritten() takes statements or a summary",
      lib.recordedState(ab("amended")) === "amended" && lib.recordedState({ asBuilt: { state: "dropped", statements: [{ text: "x", state: "amended" }] } }) === "dropped"
        && lib.verdictWritten({ statements: [{ text: "x", ref: "plan.md#a" }] }) && lib.verdictWritten({ summary: "x" }) && !lib.verdictWritten({ statements: [] }), "rule"]);
    const sec = lib.sectionOf(fs.readFileSync(path.join(EXD, "plan.md"), "utf8"), "5-design"), lv = lib.sectionOf("## 2. Fix\n\nThis is a grade-3 change, one system.\n", "2-fix");
    kc.push(["A: lib.js sectionOf() reads a section's heading, first paragraph and hash, and elides a grade in the paragraph",
      sec && sec.heading === "5. Design" && /^Two internal systems change shape/.test(sec.paragraph) && /^[0-9a-f]{12}$/.test(sec.hash) && lv && !levelRefs(lv.paragraph).length && /…/.test(lv.paragraph) && lib.refLabel({ excerpt: sec }) === "§5",
      JSON.stringify(sec).slice(0, 160) + " · " + JSON.stringify(lv)]);
    /* A. embed.js and the excerpts */
    { const d = rd(); lib.statementRefs(d).forEach(x => { delete x.s.excerpt; }); wr(d); const r = node(embedJs, exDir), d2 = rd(), refs = lib.statementRefs(d2);
      kc.push(["A: embed.js copies every statement's excerpt from the section its reference names", r.status === 0 && refs.length > 20 && refs.every(x => x.s.excerpt && x.s.excerpt.ref === x.s.ref && /^[0-9a-f]{12}$/.test(x.s.excerpt.hash)), `${refs.filter(x => x.s.excerpt).length} of ${refs.length} copied`]);
      const before = fs.readFileSync(path.join(exDir, "plan.json"), "utf8"); node(embedJs, exDir);
      kc.push(["A: a second embed changes nothing (an excerpt is copied once per reference)", fs.readFileSync(path.join(exDir, "plan.json"), "utf8") === before, "plan.json"]);
      /* the statement checks only: the element-name scan (TERM) names a data path too, an excerpt's among them, and is held by verify/cases-termrefs.js */
      const c0 = chkEx(), own = /^(warn|FAIL)(?! +TERM )/; kc.push(["A: check.js passes the split example without a statement warning", c0.status === 0 && !/statement|excerpt|one paragraph/.test(lines(c0, own)), lines(c0, own) || "clean"]);
      const pm = path.join(exDir, "plan.md"); fs.writeFileSync(pm, fs.readFileSync(pm, "utf8").replace("Two internal systems change shape;", "Two internal systems change shape (verification case);"));
      const c1 = chkEx(); kc.push(["A: check.js warns when a plan section has changed since its excerpt was copied", c1.status === 0 && /the plan section plan\.md#5-design \("5\. Design"\) has changed since its excerpt was copied/.test(c1.stdout), lines(c1, /changed since/).slice(0, 300)]);
      node(embedJs, exDir); kc.push(["A: embed.js keeps an excerpt already copied: the warning stays until the presenter re-copies it", /has changed since its excerpt was copied/.test(chkEx().stdout), "kept"]);
      const rr = node(embedJs, exDir, "--refresh-excerpts"), c2 = chkEx(), e = lib.statementRefs(rd()).find(x => x.s.ref === "plan.md#5-design").s.excerpt;
      kc.push(["A: embed.js --refresh-excerpts re-copies it, and the warning is gone", rr.status === 0 && /verification case/.test(e.paragraph) && !/has changed since its excerpt was copied/.test(c2.stdout), e.paragraph.slice(0, 80)]); }
    /* A. check.js's failures and warnings */
    { const bad = (what, f, re) => { const d = copy(EX); f(d); wr(d); const r = chkEx(); kc.push([`A: check.js fails ${what}`, r.status === 1 && re.test(r.stdout), lines(r, /^FAIL/).slice(0, 300)]); };
      const row = (d, id) => d.rows.find(r => r.id === id);
      bad("a verdict statement with no reference", d => { delete row(d, "routing").verdict.statements[0].ref; }, /verdict\.statements\[0\]\.ref is required/);
      bad("a reference that is not a Markdown section link", d => { row(d, "routing").verdict.statements[0].ref = "see the plan"; }, /is not a relative link to a Markdown section/);
      bad("as-built statements that do not number one per verdict statement", d => { row(d, "routing").asBuilt.statements.pop(); }, /3 as-built statements for 4 verdict statements/);
      bad("a stored outcome its statements disagree with", d => { row(d, "refusal-reply").asBuilt.state = "amended"; }, /asBuilt\.state "amended" disagrees with its statements, which make it "as-planned"/);
      bad("an adaptation that is not as-planned, amended or deviated", d => { row(d, "release").asBuilt.statements[0].state = "built"; }, /state is its adaptation, one of as-planned, amended, deviated/);
      bad("a list that is neither bullets nor numbered", d => { row(d, "routing").verdict.list = "steps"; }, /verdict\.list must be bullets or numbered/);
      const old = copy(SUB); wr({ ...copy(EX), rows: EX.rows.map(r => ({ ...r, verdict: { ...r.verdict, statements: undefined, summary: "Verification case: one paragraph." }, asBuilt: { ...r.asBuilt, statements: undefined, summary: "Verification case: built." } })) });
      const cl = chkEx(); kc.push(["A: a board still in one paragraph per verdict passes, with one warning naming its rows", cl.status === 0 && (cl.stdout.match(/one paragraph \(verdict\.summary\)/g) || []).length === 1 && /every verdict is one paragraph/.test(cl.stdout), lines(cl, /one paragraph/).slice(0, 200)]);
      const tk = copy(TRK); tk.rows.find(r => r.id === "build-logic").asBuilt.statements = [{ text: "x", state: "as-planned" }];
      const tdir = path.join(tree, "docs", "plans", "55-http-client-stack"); fs.mkdirSync(tdir, { recursive: true }); fs.writeFileSync(path.join(tdir, "plan.json"), JSON.stringify(tk, null, 2) + "\n"); fs.writeFileSync(path.join(tdir, "dashboard.html"), PT); node(embedJs, tdir);
      const ct = node(checkJs, tdir, "--root", tree); kc.push(["A: check.js fails as-built statements on a unit row", ct.status === 1 && /a unit row carries no as-built statements/.test(ct.stdout), lines(ct, /^FAIL/).slice(0, 200)]);
      wr(EX); node(embedJs, exDir); }
    /* A. apply-event.js: a board whose outcomes are its statements lands */
    { const d = copy(EX); Object.assign(d, { status: "building", asBuilt: { ref: "master", sha: d.baseline.sha, date: d.baseline.date } }); d.wip = { ...d.wip, step: "landing", current: [], event: { name: "qa-pass", at: "2026-10-25T09:00:00Z" } };
      d.rows.forEach(r => { r.asBuilt.state = "pending"; }); d.milestones = d.milestones.filter(m => m.column !== "built"); wr(d); node(embedJs, exDir);
      const rq = path.join(sc, "landed.json"); fs.writeFileSync(rq, JSON.stringify({ v: 1, action: "plan-board", github: d.repo, issue: 38, event: "landed", folder: "docs/plans/38-handshake-empty-name", facts: { merge: "abcdef9", pr: 59, date: "2026-10-25" } }));
      const r = cp.spawnSync(process.execPath, [sk("plan/scripts/apply-event.js"), "--event", rq, "--worktree", tree, "--no-live", "--at", "2026-10-25T10:00:00Z", "--json"], { encoding: "utf8" }), s = JSON.parse((r.stdout || "{}").trim().split(/\r?\n/).pop() || "{}"), d2 = rd();
      kc.push(["A: apply-event.js lands a board whose rows' outcomes are their statements (stored pending): status built, step landed", r.status === 0 && d2.status === "built" && d2.wip.step === "landed", `${s.result} · ${s.error || ""} · ${(s.applied || []).join("; ").slice(0, 160)}`]);
      wr(EX); node(embedJs, exDir); }
    /* A. the rendered statements */
    if (chrome) {
      const dE = render("ex", EX), dR = render("ex-ref", EX, "routing.verdict.s1"), dS = render("sub", SUB);
      const v = cellOf(dE, "verdict", "validity-rule"), b = cellOf(dE, "built", "validity-rule"), n = cellOf(dE, "verdict", "test-housekeeping");
      kc.push(["A: a Verdict cell lists its statements, each ending with its section chip, a link to the plan section", /<ul class="stmts">/.test(v) && (v.match(/<li>/g) || []).length === 4 && /<a class="section-chip" href="plan\.md#5-design"[^>]*>§5<\/a>/.test(v), text(v).slice(0, 240)]);
      kc.push(["A: a verdict whose order matters is numbered", /<ol class="stmts">/.test(n), text(n).slice(0, 160)]);
      kc.push(["A: the As built cell answers each statement, marked with the as-built titles' glyph and word", /<ol class="stmts marked">/.test(b) && /vp warning"><i aria-hidden="true">\+<\/i>amended/.test(b) && /vp good"><i aria-hidden="true">✓<\/i>as planned/.test(b) && /final-implementation\.md#code/.test(b), text(b).slice(0, 240)]);
      kc.push(["A: the timeline legend names the adaptation marks drawn", /amended<\/span> built as decided, plus changes/.test(inner(dE, '<div class="legend" id="design-key">', "div")), "legend"]);
      const iR = insp(dR);
      kc.push(["A: the reference opens the section's excerpt in the inspector, beside the link to the section", /STATEMENT 2 · §5/.test(text(iR)) && /<blockquote class="excerpt"><b>5\. Design<\/b><p>Two internal systems change shape/.test(iR) && /<a href="plan\.md#5-design">plan\.md › 5\. Design<\/a>/.test(iR), text(iR).slice(0, 300)]);
      kc.push(["A: a board in the older form (the sub-issue fixture's release row) still shows its paragraph", /set after Commit 5/.test(text(cellOf(dS, "verdict", "release"))) && !/stmts/.test(cellOf(dS, "verdict", "release")) && /stmts/.test(cellOf(dS, "verdict", "routing")), text(cellOf(dS, "verdict", "release")).slice(0, 120)]);
      ["ex", "sub"].forEach(k => { const r = light(k); kc.push([`A: the ${k} rendering passes check-board.js`, r.status === 0, lines(r, /FAIL|DASHED|ERROR|NO LEGEND/)]); });
      /* F. the KPI bars and their legend */
      const K = kpis(dE), bars = K.match(/<div class="seg-bar"/g) || [];
      /* the five KPI tiles stand under the Timeline tile, in the Timeline tab; each opens with its tracer label */
      const tiles = K.split(/<div class="kpi-tile"[^>]*>/).slice(1), keyed = tiles.filter(t => /<div class="seg-bar"/.test(t) && /<\/div><div class="legend">/.test(t));
      /* a landed board's Timeline carries a bar of its timed step visits, its legend one entry per visit; the example
         records no time (its trail and qa passes are dated only), so its Timeline draws no bar, and its legend lists every visit with "—"
         (verify/cases-32.js covers a timed run) */
      const tlTile = inner(dE, '<div class="tl-tile" id="tl-tile">', "div");
      kc.push(["F: every tile that counts carries a segmented bar and, inside the tile, its legend; the example's Timeline, with no time recorded, no bar and a legend of its visits, each \"—\" (no shared legend row; the Timeline's legend its step visits)", bars.length === 5 && keyed.length === 5 && /<div class="v">—<\/div>/.test(tlTile) && /<div class="legend tl-steps">/.test(tlTile) && !/<div class="seg-bar"/.test(tlTile) && !/same day/.test(tlTile) && !/kpi-key|kpikey/.test(K), `${bars.length} bars · ${keyed.length} tile legends · ${text(tlTile).slice(0, 160)}`]);
      const rowsBar = inner(K, '<div class="seg-bar" role="img" aria-label="Rows by group', "div");
      kc.push(["F: Rows: one segment per group, in its system's colour", (rowsBar.match(/<i /g) || []).length === 5 && /background:var\(--sys-1\)/.test(rowsBar), (rowsBar.match(/<i /g) || []).length + " segments"]);
      const optBar = inner(K, '<div class="seg-bar" role="img" aria-label="Options weighed', "div");
      kc.push(["F: Options weighed: accepted green, declined red, a deferred option settled in column 4 in its settled colour", /class="good"/.test(optBar) && /class="critical"/.test(optBar) && /deferred → accepted/.test(text((K.split('<div class="kpi-tile">').find(t => /Options weighed/.test(t)) || ""))), optBar.slice(0, 200)]);
      const V = copy(LIVE); V.status = "building"; Object.assign(V.wip, { step: "qa", current: ["built"], questions: [], research: null, qa: [{ pass: 1, verdict: "changes-requested", findings: { documentation: 2 }, severity: { minor: 2 }, route: "on-the-spot" }, { pass: 2, verdict: "running" }] });
      V.rows.forEach((r, i) => { if (i < 3) r.verdict = { kind: i === 2 ? "leave" : "build", statements: [{ text: "Verification case: one decision.", ref: "plan.md#5-design" }], steps: [{ id: "A", what: "x" }] }; });
      const dV = render("qa-col", V, "", "1400,1400"), KV = kpis(dV), qaBar = inner(KV, '<div class="seg-bar" role="img" aria-label="QA passes', "div");
      kc.push(["F: QA passes: one slot per pass allowed, filled by result: minor findings only yellow, the running pass accent, the unused slot empty", (qaBar.match(/<i /g) || []).length === 3 && /class="warning"[\s\S]*class="accent"[\s\S]*class="slot"/.test(qaBar) && /minor findings only/.test(KV) && /a pass not used/.test(KV), qaBar.slice(0, 260)]);
      kc.push(["F: Verdicts: build solid, left for later faded, not yet written dashed", /aria-label="Verdicts: 2 build, 1 left for later, 8 not yet written"[^>]*><i class="ink"[^>]*><\/i><i class="left"[^>]*><\/i><i class="dash"/.test(KV), text((KV.split('<div class="kpi-tile">').find(t => /Verdicts/.test(t)) || "")).slice(0, 200)]);
      const V2 = copy(V); V2.wip.qa = [{ pass: 1, verdict: "changes-requested", findings: { code: 1 }, severity: { minor: 1, other: 1 }, route: "rookie-dev" }, { pass: 2, verdict: "approved" }]; V2.wip.step = "landing"; V2.wip.current = [];
      const qb2 = inner(kpis(render("qa-other", V2)), '<div class="seg-bar" role="img" aria-label="QA passes', "div");
      kc.push(["F: QA passes: other findings red, a passed pass green", /class="critical"[\s\S]*class="good"[\s\S]*class="slot"/.test(qb2), qb2.slice(0, 200)]);
      const dT = render("trk", TRK), KT = kpis(dT);
      const uTile = KT.split('<div class="kpi-tile">').find(t => /Units by group/.test(t)) || "";
      kc.push(["F: a tracking board's Units bar names the top-level systems in its legend", /aria-label="Units by group/.test(uTile) && /webtools-http<\/span>/.test(uTile) && !/published test fixtures/.test(text(uTile)), text(uTile).slice(0, 220)]);
      /* E. the column glow */
      const bands = (dV.match(/<div class="band[^"]*"/g) || []);
      kc.push(["E: a column address glows the column itself: its band glows and its head is washed, no cell of it glows", bands.filter(x => / col-fullpulse/.test(x)).length === 1 && /<div class="colhead phase colon" data-col="built">/.test(dV) && !/<div class="cell built[^"]*(?<![-\w])(fullpulse|col-fullpulse|held)(?![-\w])/.test(dV) && /<div class="cell built[^"]* colcell-fullpulse"/.test(dV), bands.join(" ")]);
      kc.push(["E: its legend entry names the column's FullPulse", /FullPulse around a whole column/.test(inner(dV, '<div class="legend" id="design-key">', "div")), "legend"]);
      const dVb = render("qa-col-built", V, "built", "1400,1400");
      kc.push(["E: on the As built tab the glow goes round the cards, never each card", /<div class="bcards colbox col-fullpulse" id="built-list">/.test(dVb) && !/<div class="bcard [^"]*(?<![-\w])(fullpulse|col-fullpulse)(?![-\w])/.test(dVb), (dVb.match(/<div class="bcards[^"]*" id="built-list">/) || [""])[0]]);
      const H = copy(V); H.wip.step = "halted"; H.wip.resume = "qa"; H.wip.waitingOn = "Verification case: a question.";
      const dH = render("qa-col-held", H, "", "1400,1400");
      kc.push(["E: halted, the column's FullPulse holds still as the Ring alone, with its legend entry", (dH.match(/<div class="band held"/g) || []).length === 1 && !/<div class="band[^"]* col-fullpulse/.test(dH) && /Ring around a whole column/.test(inner(dH, '<div class="legend" id="design-key">', "div")), (dH.match(/<div class="band[^"]*"/g) || []).join(" ")]);
      const dN = render("qa-col-narrow", V, "", "520,1400");
      kc.push(["E: at phone width no column is drawn: no band, the column's cells carry the mark (colcell-fullpulse)", !/<div class="band/.test(dN) && /<div class="cell built[^"]* colcell-fullpulse"/.test(dN), "narrow"]);
      ["qa-col", "qa-col-held"].forEach(k => { const r = light(k); kc.push([`E: the ${k} rendering passes check-board.js`, r.status === 0, lines(r, /FAIL|DASHED|ERROR|NO LEGEND/)]); });
      /* D. an issue board's roadmap item closed as a duplicate */
      const s2 = copy(SUB); const it = s2.roadmap.items[2]; it.state = "closed"; it.stateReason = "DUPLICATE";
      kc.push(["D: an issue board's roadmap item closed as a duplicate reads \"closed · duplicate\"", /closed · duplicate/.test(text(render("roadmap-dup", s2))), "context"]);
    } else kc.push(["the rendered boards (no browser found: set CHROME)", false, "no Chrome or Edge"]);
    /* D. closed as a duplicate on the repository work board */
    kc.push(["D: lib.js boardlessState(): closed as a duplicate reads duplicate, never landed", lib.boardlessState(86, "CLOSED", [], [], [], [], "DUPLICATE").status === "duplicate" && lib.boardlessState(86, "CLOSED", [], [], [], [], "COMPLETED").status === "landed", "rule"]);
    if (btpl) { const wb = J("verify/fixtures/work-board.json"), wtree = path.join(sc, "wtree"), dir = path.join(wtree, "docs", "plans");
      const wchk = d => { fs.rmSync(wtree, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); (d.rows || []).filter(r => r.board).forEach(r => stub(path.join(dir, path.dirname(r.board))));
        fs.writeFileSync(path.join(dir, "board.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "index.html"), BT); node(embedJs, dir); return node(checkJs, dir, "--root", wtree); };
      const c0 = wchk(copy(wb)); kc.push(["D: check.js passes the work-board fixture with its duplicate row", c0.status === 0 && /1 duplicate/.test(c0.stdout), lines(c0, /^FAIL|boardless/)]);
      const bad = (what, f, re) => { const d = copy(wb); f(d.rows.find(r => r.issue === 86), d); const r = wchk(d); kc.push([`D: check.js fails ${what}`, r.status === 1 && re.test(r.stdout), lines(r, /^FAIL/).slice(0, 240)]); };
      bad("a row closed as a duplicate that reads landed", r => { r.status = "landed"; }, /closed as a duplicate: the row reads "duplicate"/);
      bad("a duplicate row without the tracker's DUPLICATE", r => { r.stateReason = "COMPLETED"; }, /duplicate needs the tracker's stateReason DUPLICATE/);
      bad("a stateReason the tracker never records", (r, d) => { d.roadmap[0].items[3].state = "CLOSED"; d.roadmap[0].items[3].stateReason = "WONTFIX"; }, /stateReason must be one of COMPLETED, NOT_PLANNED, DUPLICATE, REOPENED/);
      bad("a stateReason on an open issue", (r, d) => { d.rows.find(x => x.issue === 80).waitsOn = [{ issue: 86, state: "OPEN", stateReason: "DUPLICATE" }]; }, /is the reason a closed issue was closed/);
      if (chrome) { const w2 = copy(wb), it = w2.roadmap[0].items[4]; it.state = "CLOSED"; it.stateReason = "DUPLICATE"; w2.rows.find(r => r.issue === 80).waitsOn = [{ issue: 86, state: "CLOSED", stateReason: "DUPLICATE" }];
        const f = path.join(sc, "wb", "index.html"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, withData(BT, "board", JSON.stringify(w2, null, 2)));
        const dW = dumpDom(f), row = n => (dW.match(new RegExp(`<tr class="run[^"]*"[^>]*><td><span class="t"><a [^>]*>#${n}<[\\s\\S]*?</tr>`)) || [""])[0], key = inner(dW, '<div class="legend" id="runs-key">', "div");
        kc.push(["D: the repository work board: the row closed as a duplicate reads \"closed · duplicate\", solid and neutral, not glowing", /vp neutral"><i aria-hidden="true">⊜<\/i>closed · duplicate/.test(row(86)) && !/glow|dashed/.test(row(86).replace(/<a [^>]*>[^<]*<\/a>/g, "")), text(row(86)).slice(0, 140)]);
        kc.push(["D: its own legend entry, and the Landed tile counts it apart", /closed · duplicate<\/span> no board: closed on the tracker as a duplicate/.test(key) && /1 closed as duplicates, not counted/.test(text(inner(dW, '<div class="kpis" id="kpis">', "div"))), text(key).slice(0, 200)]);
        kc.push(["D: a roadmap item and a waits-on entry closed as a duplicate say so", /<small>closed · duplicate<\/small>/.test(dW) && /#86<\/a> (?:<span class="dep-pill"[^>]*>[\s\S]*?<\/span><\/span>)?<small>closed · duplicate<\/small>/.test(row(80)), text(row(80)).slice(0, 160)]);
        const r = cp.spawnSync(process.execPath, [checker, f, "--out", path.dirname(f)], { encoding: "utf8" }); kc.push(["D: that work board passes check-board.js", r.status === 0, lines(r, /FAIL|ERROR|DASHED|NO LEGEND/)]); } }
    /* G. the template plan.json's comment on the implementation glow */
    { const t = J("templates/work/plan.json"); kc.push(["G: the template plan.json says an implementation stage with no rows glows the As built column, drawn as one glow on the column", /an implementation stage that touches no rows/.test(t.wip.$comment) && /drawn as one glow on the column itself/.test(t.wip.$comment) && Array.isArray(t.rows[0].verdict.statements) && Array.isArray(t.rows[0].asBuilt.statements), "template"]); }
    /* the real qa-pass event the fast path refused (WebTools #62, pass 1) */
    { kc.push(["levelrefs.js: a test level qualified by a word or two (\"L1 per-type gating\") is not a grade, nor is \"L3\" alone", !levelRefs("L1 per-type gating").length && !levelRefs("L2 value-type component").length && !levelRefs("an L3 change").length, "rule"]);
      const req = J("verify/fixtures/qa-pass-62.request.json"), qdir = path.join(sc, "qtree"), folder = "docs/plans/70-live-verification", bdir = path.join(qdir, ...folder.split("/"));
      fs.mkdirSync(bdir, { recursive: true }); const L = copy(LIVE); L.status = "building"; Object.assign(L.wip, { step: "qa", current: ["built"], questions: [], research: null, qa: [], event: { name: "implementation-stage", at: "2026-10-25T11:00:00Z" } });
      L.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written.", steps: [{ id: "A", what: "x" }] }; });
      fs.writeFileSync(path.join(bdir, "plan.json"), JSON.stringify(L, null, 2) + "\n"); fs.writeFileSync(path.join(bdir, "dashboard.html"), PT); node(embedJs, bdir);
      const rq = path.join(sc, "qa62.json"); fs.writeFileSync(rq, JSON.stringify({ ...req, issue: 70, folder, $comment: undefined }));
      const run = (...a) => cp.spawnSync(process.execPath, [sk("plan/scripts/apply-event.js"), "--event", rq, "--worktree", qdir, "--no-live", "--json", ...a], { encoding: "utf8" });
      const r = run("--repo", "SpartanLaboratories/WebTools"), s = JSON.parse((r.stdout || "{}").trim().split(/\r?\n/).pop() || "{}"), d = JSON.parse(fs.readFileSync(path.join(bdir, "plan.json"), "utf8")), M = d.wip.remediation || {};
      kc.push(["the WebTools #62 qa-pass event applies: its remediation steps kept by name (\"L1 per-type gating\" written by its set's name, \"per-type gating\"), its open point kept", r.status === 0 && s.result === "ok" && (M.steps || []).length === 2 && /\(per-type gating, e2e composite\)/.test(M.steps[1].name) && !/L1 per-type/.test(M.steps[1].name) && M.route === "on-the-spot" && (d.wip.open || []).some(o => /test-scope exclusions/.test(o.text)) && d.wip.step === "remediation",
        `${s.result} · ${s.error || ""} · ${JSON.stringify(M).slice(0, 200)}`]);
      kc.push(["the same event's detail and qa pass are written from its facts (changes requested, 27 minor and 2 other, on the spot)", /^Code review PASS/.test(d.wip.detail || "") && d.wip.qa[0].verdict === "changes-requested" && d.wip.qa[0].severity.other === 2 && d.wip.qa[0].route === "on-the-spot", (d.wip.detail || "").slice(0, 80)]);
      const r2 = run("--repo", qdir), s2 = JSON.parse((r2.stdout || "{}").trim().split(/\r?\n/).pop() || "{}");
      kc.push(["--repo takes the main checkout's path too (read as --main)", r2.status === 0 && s2.result === "duplicate", `${r2.status} · ${s2.result} · ${s2.error || ""}`]);
      const r3 = run("--repo", "not a slug");
      kc.push(["--repo with neither a slug nor a path is a usage error that says what it takes", r3.status === 2 && /--repo takes the GitHub slug owner\/repo/.test(r3.stderr || ""), (r3.stderr || "").trim().split(/\r?\n/).pop()]);
      /* the next real event of the same run (WebTools #62): an implementation-stage during remediation carrying both the stages (every
         one done) and the remediation */
      const req2 = J("verify/fixtures/remediation-62.request.json"), rq2 = path.join(sc, "rem62.json"); fs.writeFileSync(rq2, JSON.stringify({ ...req2, issue: 70, folder, $comment: undefined }));
      const run2 = () => cp.spawnSync(process.execPath, [sk("plan/scripts/apply-event.js"), "--event", rq2, "--worktree", qdir, "--no-live", "--json"], { encoding: "utf8" });
      const r4 = run2(), s4 = JSON.parse((r4.stdout || "{}").trim().split(/\r?\n/).pop() || "{}"), d4 = JSON.parse(fs.readFileSync(path.join(bdir, "plan.json"), "utf8")), M4 = d4.wip.remediation || {}, last = (d4.trail || []).slice(-1)[0] || {};
      kc.push(["a remediation report carrying the stages too: both apply, the sub-steps' states written (done, current), every stage done, the step remediation", r4.status === 0 && s4.result === "ok" && (M4.steps || []).map(x => x.state).join() === "done,current" && (d4.wip.stages || []).length === 7 && d4.wip.stages.every(x => x.state === "done") && d4.wip.step === "remediation",
        `${s4.result} · ${s4.error || ""} · ${JSON.stringify(M4.steps && M4.steps.map(x => x.state))} · ${d4.wip.step}`]);
      kc.push(["its trail entry and event note follow the remediation (facts.stage), never \"qa next\"", last.label === "Correction: Quality Review 1 fixes done; reconciliation current" && d4.wip.event.note === "Quality Review 1 fixes done; reconciliation current" && !/qa next/.test(JSON.stringify(d4.trail) + d4.wip.event.note),
        `${last.label} · ${d4.wip.event.note}`]);
      const r5 = run2(), s5 = JSON.parse((r5.stdout || "{}").trim().split(/\r?\n/).pop() || "{}");
      kc.push(["the same remediation report twice is a duplicate", r5.status === 0 && s5.result === "duplicate", `${s5.result} · ${s5.error || ""}`]);
      const req3 = { ...req2, issue: 70, folder, $comment: undefined, facts: { ...req2.facts, stage: undefined, at: "2026-10-25T12:40:00Z", remediation: { ...req2.facts.remediation, steps: [{ name: "rookie-dev fixes", state: "done" }, { name: "planner reconciles", state: "current" }] } } }, rq3 = path.join(sc, "rem62b.json");
      fs.writeFileSync(rq3, JSON.stringify(req3)); const r6 = cp.spawnSync(process.execPath, [sk("plan/scripts/apply-event.js"), "--event", rq3, "--worktree", qdir, "--no-live", "--json"], { encoding: "utf8" }), d6 = JSON.parse(fs.readFileSync(path.join(bdir, "plan.json"), "utf8"));
      kc.push(["with no facts.stage, the wording names the step by its route (\"Correction\") and the sub-steps done and current, a barred name in a sub-step's name elided and named", r6.status === 0 && (d6.trail || []).slice(-1)[0].label === "Correction: 1 stage done; … reconciles current" && (s6r => (s6r.why || []).some(x => /"planner reconciles"|planner/.test(x)))(JSON.parse((r6.stdout || "{}").trim().split(/\r?\n/).pop() || "{}")), ((d6.trail || []).slice(-1)[0] || {}).label]);
      /* the real qa-pass event the fast path refused (WebTools #63, pass 1): two remediation sub-steps current at once, run in parallel
         (the minor fixes and the plan's ruling), and an open point whose ref is a build output that is never committed */
      fs.writeFileSync(path.join(bdir, "plan.json"), JSON.stringify(L, null, 2) + "\n"); fs.writeFileSync(path.join(bdir, "dashboard.html"), PT); node(embedJs, bdir);
      const req63 = J("verify/fixtures/qa-pass-63.request.json"), rq63 = path.join(sc, "qa63.json"); fs.writeFileSync(rq63, JSON.stringify({ ...req63, issue: 70, folder, $comment: undefined }));
      const run63 = () => cp.spawnSync(process.execPath, [sk("plan/scripts/apply-event.js"), "--event", rq63, "--worktree", qdir, "--no-live", "--json"], { encoding: "utf8" });
      const r7 = run63(), s7 = JSON.parse((r7.stdout || "{}").trim().split(/\r?\n/).pop() || "{}"), d7 = JSON.parse(fs.readFileSync(path.join(bdir, "plan.json"), "utf8")), M7 = d7.wip.remediation || {}, op7 = (d7.wip.open || []).find(o => /Nine test gaps/.test(o.text)) || {};
      kc.push(["the WebTools #63 qa-pass event applies: two remediation sub-steps current at once, the two to come kept to do, check.js passing", r7.status === 0 && s7.result === "ok" && /^pass/.test(s7.check || "") && (M7.steps || []).map(x => x.state).join() === "current,current,todo,todo" && M7.route === "re-plan-then-remediation" && d7.wip.step === "remediation" && !/rookie-dev/.test(JSON.stringify(M7.steps)) && !!d7.wip.plan && d7.wip.plan.from === "qa",
        `${s7.result} · ${s7.error || ""} · ${s7.check || ""} · ${JSON.stringify(M7.steps && M7.steps.map(x => x.state))}`]);
      kc.push(["its open point's ref, a build output not in the tree, is kept as text naming it, never a dead link, and the presenter is told", typeof op7.ref === "string" && /^`build\/reports\/tests\/index\.html` \(not in the tree/.test(op7.ref) && (s7.why || []).some(x => /not in the tree from the board's folder/.test(x)), `${op7.ref} · ${(s7.why || []).filter(x => /ref/.test(x)).join("; ").slice(0, 160)}`]);
      const r8 = run63(), s8 = JSON.parse((r8.stdout || "{}").trim().split(/\r?\n/).pop() || "{}");
      kc.push(["the same #63 event twice is a duplicate", r8.status === 0 && s8.result === "duplicate", `${s8.result} · ${s8.error || ""}`]);
      { const q2 = path.join(sc, "qtree2"), td = path.join(q2, ...folder.split("/")); fs.mkdirSync(td, { recursive: true });
        const chk = d => { fs.writeFileSync(path.join(td, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(td, "dashboard.html"), PT); node(embedJs, td); return cp.spawnSync(process.execPath, [checkJs, td], { encoding: "utf8", cwd: q2 }); };
        const two = copy(d7); two.wip.remediation.steps[0].state = "done"; two.wip.remediation.steps[2].state = "current";
        const c = chk(two);
        kc.push(["check.js passes several current remediation sub-steps, each with one state (done, current or to do)", c.status === 0 && !/remediation\.steps has more than one/.test(c.stdout), lines(c, /^FAIL/) || "no FAIL"]);
        const bad = copy(two); bad.wip.remediation.steps[1].state = "doing"; const c2 = chk(bad);
        kc.push(["a sub-step's state is one of done, current or to do: any other fails", c2.status === 1 && /wip\.remediation\.steps\[1\]\.state must be one of/.test(c2.stdout), lines(c2, /^FAIL/)]);
        const st = copy(two); st.wip.stages = [{ id: "A", name: "one", state: "current", rows: [] }, { id: "B", name: "two", state: "current", rows: [] }]; const c3 = chk(st);
        kc.push(["the implementation stages still keep at most one current: two fail", c3.status === 1 && /more than one "current" stage/.test(c3.stdout), lines(c3, /^FAIL/)]); }
      if (chrome) { const dom = dumpDom(path.join(bdir, "dashboard.html")), sp = inner(dom || "", '<div class="sp[ "]', "div"), curLis = (sp.match(/<li class="cur"/g) || []).length;
        kc.push(["the step panel shows both current sub-steps, each in progress with its breathing dot, and the two to come", curLis === 2 && (sp.match(/<span class="verdict-pill accent">/g) || []).length === 2 && (sp.match(/<li class="todo"/g) || []).length === 2 && /the 27 minor fixes/.test(sp) && /Amendment 3/.test(sp), `${curLis} current · ${(sp.match(/<li class="todo"/g) || []).length} to come`]); } }
  } catch (e) { kc.push(["the cases run to the end", false, String(e.stack).split(String.fromCharCode(10)).slice(0, 3).join(" ")]); }
  report("statements with their plan excerpts, closed as a duplicate, the column glow, the KPI bars, the implementation glow's comment, the #62 qa-pass event, the #63 qa-pass event with its parallel remediation sub-steps", kc);
}

/* The header's two halves and its tags, the tracking strip's fixed shares, the step panel's title and info cards (GUIDANCE.md §6,
   "The header"; plan/RULES.md §3, "The step panel" and the tracking strip), on
   every dashboard type they fit (GUIDANCE.md §11), measured in headless Chrome at 1920 x 1080 and at 520 px:
   A. the header's two halves: the intro (title, issue line, function) in the left half and the tags in the right half beside it, on
      an issue board, a tracking board, the repository work board, the system and supersystem templates and the system example; stacked under
      940 px, the tags under the intro;
   B. the tags: each a label and its value; the board's own #n in the intro's issue line, opening its GitHub issue beside the issue's
      title; no "issue" or separate "tracking issue" chip; the systems one tag; the chain tag across the half; the repository work board's
      generated time and commit one tag;
   C. a tracking board's WIP row in fixed shares, the phase 35 %, the unit in progress 25 %, its step panel 40 %, the phase running
      down beside "waiting on you"; the up-next card in the unit's and the panel's shares; a landed phase alone across the row;
      stacked under 940 px, each unit followed by its panel;
   D. the step panel's heading is the step's title alone, on an issue board and on a tracking board;
   E. its facts are info cards at its bottom (last event, since, next; the branch at the branch step), and every info card, in the
      step panel, a unit card and the issue board's strip, is a small card of its own. */
if (runs()) { const hc = [], sc = path.join(out, "decisions-21"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const J = n => JSON.parse(fs.readFileSync(sk(n), "utf8")), copy = x => JSON.parse(JSON.stringify(x)), tp = name => (targets.find(t => t.name === name) || {}).path;
  const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const lib = require(path.join(SKILL, "plan", "scripts", "lib.js"));
  /* the probe: each selector's first element's box [left, top, right, bottom, width], and each group selector's every element's border
     style and radius, as JSON on body[data-rects] */
  const SELS = ["header", "header>h1", "#issueline", "header .function", "header .chips", "#theme", ".wipgrid", ".wipgrid>.wipcard.phase", ".wipgrid>.wipcard.unit", ".wipgrid>.sp", ".wipgrid>.wipcard.wait", ".wipgrid>.wipcard.next", ".chip.progress", ".wiprow .sp"];
  const probe = `<script>window.addEventListener("load",()=>setTimeout(()=>{const box=e=>{const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom),Math.round(b.width)];};const o={};${JSON.stringify(SELS)}.forEach(s=>{const e=document.querySelector(s);o[s]=e?box(e):null;});o.groups=[...document.querySelectorAll(".wip-facts>span")].map(e=>{const c=getComputedStyle(e);return c.borderTopStyle+"/"+parseFloat(c.borderTopLeftRadius)+"/"+c.paddingLeft;});o.chips=[...document.querySelectorAll("header .chips>.chip")].map(e=>box(e));document.body.dataset.rects=JSON.stringify(o);},900));</script>`;
  const rects = dom => { const m = (dom || "").match(/data-rects="([^"]*)"/); try { return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&")) : null; } catch (e) { return null; } };
  const put = (name, html, side) => { const dir = path.join(sc, name); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, "index.html"); fs.writeFileSync(f, html.replace("</body>", probe + "</body>"));
    if (side) fs.writeFileSync(path.join(dir, side[0]), lib.sidecarText(side[1], side[2])); return f; };
  const wide = f => dumpDom(f, "", "1920,1080", 6000), narrow = f => dumpDom(f, "", "520,2400", 6000);
  /* the two halves: the intro's boxes end left of the header's middle, the tags start right of it, beside the title (wide); the tags
     under the function (narrow) */
  const halves = (R, intro) => { if (!R || !R.header || !R["header .chips"]) return false; const mid = (R.header[0] + R.header[2]) / 2, ch = R["header .chips"];
    return intro.every(s => R[s] && R[s][2] <= mid + 1) && ch[0] >= mid - 1 && ch[1] < R["header>h1"][3] && R.chips.every(b => b[0] >= mid - 1); };
  const stacked = (R, last) => !!R && !!R["header .chips"] && !!R[last] && R["header .chips"][1] >= R[last][3] - 1 && R["header .chips"][0] - R.header[0] < 2;
  const PT = fs.readFileSync(tp("templates/work/dashboard.html") || sk("templates/work/dashboard.html"), "utf8"), BT = fs.readFileSync(tp("templates/work/board.html") || sk("templates/work/board.html"), "utf8");
  const LIVE = J("verify/fixtures/live-issue.plan.json"), TRK = J("verify/fixtures/tracking.plan.json"), WB = J("verify/fixtures/work-board.json");
  const plan = (name, d) => put(name, withData(PT, "plan", JSON.stringify(d, null, 2)), ["plan.js", "plan", JSON.stringify(d, null, 2)]);
  if (!chrome) hc.push(["the rendered pages (no browser found: set CHROME)", false, "no Chrome or Edge"]);
  else try {
    const INTRO = ["header>h1", "#issueline", "header .function"];
    /* A, B: an issue board */
    const fI = plan("issue", LIVE), dI = wide(fI), RI = rects(dI), nI = rects(narrow(fI));
    hc.push(["A: an issue board's intro fills the left half and its tags stand in the right half beside it (1920 x 1080)", halves(RI, INTRO), JSON.stringify(RI && { header: RI.header, h1: RI["header>h1"], fn: RI["header .function"], chips: RI["header .chips"] })]);
    hc.push(["A: under 940 px the tags stack under the intro (520 px)", stacked(nI, "header .function"), JSON.stringify(nI && { fn: nI["header .function"], chips: nI["header .chips"] })]);
    hc.push(["A: the function stretches across the left half, not held to a prose measure", !!RI && RI["header .function"][4] >= (RI.header[4] / 2) - 60, JSON.stringify(RI && [RI["header .function"], RI.header])]);
    hc.push(["A: the theme switch stays in the topbar, top right, above the tags", !!RI && !!RI["#theme"] && RI["#theme"][3] <= RI["header .chips"][1] + 1 && RI["#theme"][2] >= RI.header[2] - 2, JSON.stringify(RI && RI["#theme"])]);
    const chipsI = inner(dI, '<div class="chips" id="chips">', "div"), il = inner(dI, '<p class="issueline" id="issueline">', "p");
    const tagsI = chipsI.match(/<span class="chip[^"]*">/g) || [], cksI = chipsI.match(/<span class="chip[^"]*"><span class="ck">/g) || [];
    hc.push(["B: every tag is its label and its value", tagsI.length > 0 && tagsI.length === cksI.length, `${cksI.length} of ${tagsI.length} labelled`]);
    const h1I = inner(dI, '<h1 id="h1">', "h1");
    hc.push(["B: the board's own #n is the title's link to its GitHub issue, the issue line the issue's GitHub title alone; no issue chip", h1I.includes(`href="https://github.com/${LIVE.repo}/issues/${LIVE.issue}"`) && text(il) === LIVE.issueTitle && !/github\.com/.test(il) && !/<span class="ck">issue<\/span>/.test(chipsI) && !/<span class="chip">issue /.test(chipsI), text(h1I) + " | " + text(il)]);
    hc.push(["B: the systems are one tag, each system with its swatch", (chipsI.match(/<span class="ck">systems?<\/span>/g) || []).length === 1 && /<span class="sysl"><span class="sw" data-sys=/.test(chipsI) && !/<span class="chip" data-sys=/.test(chipsI), text(chipsI).slice(0, 300)]);
    /* A, B, C, E: a tracking board, its unit halted (phase, unit, its panel, waiting on you) */
    const fT = plan("tracking", TRK), dT = wide(fT), RT = rects(dT), nT = rects(narrow(fT)), chipsT = inner(dT, '<div class="chips" id="chips">', "div");
    hc.push(["A: a tracking board's header in two halves, stacked under 940 px", halves(RT, ["header>h1", "#issueline", "header .function"]) && stacked(nT, "header .function"), JSON.stringify(RT && RT["header .chips"])]);
    hc.push(["B: the chain tag names the tracking issue and runs across the half; no separate \"tracking issue\" chip", /<div class="chip status progress wide[^"]*"><span class="ck">tracking issue · chain<\/span>/.test(chipsT) && !/<span class="chip"><b>tracking issue<\/b><\/span>/.test(chipsT) && !!RT && Math.abs(RT[".chip.progress"][4] - RT["header .chips"][4]) <= 2, JSON.stringify(RT && [RT[".chip.progress"], RT["header .chips"]])]);
    const G = RT && RT[".wipgrid"], share = b => G && b ? (b[4] + 10 * 2 / 3) / G[4] : 0;
    hc.push(["C: the WIP row in fixed shares: the phase 35 %, the unit in progress 25 %, its step panel 40 %", !!G && Math.abs(share(RT[".wipgrid>.wipcard.phase"]) - 0.35) < 0.02 && Math.abs(share(RT[".wipgrid>.wipcard.unit"]) - 0.25) < 0.02 && Math.abs(share(RT[".wipgrid>.sp"]) - 0.40) < 0.02 && RT[".wipgrid>.wipcard.unit"][1] === RT[".wipgrid>.wipcard.phase"][1] && RT[".wipgrid>.sp"][1] === RT[".wipgrid>.wipcard.phase"][1], JSON.stringify(RT && [G, RT[".wipgrid>.wipcard.phase"], RT[".wipgrid>.wipcard.unit"], RT[".wipgrid>.sp"]])]);
    hc.push(["C: the phase runs down beside \"waiting on you\", which takes the unit's and the panel's shares under them", !!RT && !!RT[".wipgrid>.wipcard.wait"] && Math.abs(RT[".wipgrid>.wipcard.wait"][3] - RT[".wipgrid>.wipcard.phase"][3]) <= 1 && RT[".wipgrid>.wipcard.wait"][0] === RT[".wipgrid>.wipcard.unit"][0] && Math.abs(RT[".wipgrid>.wipcard.wait"][2] - RT[".wipgrid>.sp"][2]) <= 1, JSON.stringify(RT && [RT[".wipgrid>.wipcard.phase"], RT[".wipgrid>.wipcard.wait"]])]);
    const ord = nT && [".wipgrid>.wipcard.phase", ".wipgrid>.wipcard.unit", ".wipgrid>.sp", ".wipgrid>.wipcard.wait"].map(s => nT[s]);
    hc.push(["C: under 940 px they stack, the phase, the unit, its panel, waiting on you, each across the row", !!ord && ord.every(Boolean) && ord.every((b, i) => i === 0 || b[1] >= ord[i - 1][3]) && ord.every(b => Math.abs(b[4] - nT[".wipgrid"][4]) <= 1), JSON.stringify(ord)]);
    const upn = copy(TRK); upn.status = "planned"; upn.rows.forEach(r => { r.asBuilt = { state: "pending", summary: "" }; delete r.unit.live; }); upn.wip = { ...upn.wip, step: "landing", current: [], next: upn.rows[0].id, resume: null, waitingOn: null };
    const RU = rects(wide(plan("tracking-upnext", upn)));
    hc.push(["C: with no unit in progress the up-next card takes the unit's and the panel's shares beside the phase", !!RU && !!RU[".wipgrid>.wipcard.next"] && Math.abs((RU[".wipgrid>.wipcard.next"][4] + 10 / 3) / RU[".wipgrid"][4] - 0.65) < 0.02 && RU[".wipgrid>.wipcard.next"][1] === RU[".wipgrid>.wipcard.phase"][1], JSON.stringify(RU && [RU[".wipgrid"], RU[".wipgrid>.wipcard.next"]])]);
    const lnd = copy(TRK); lnd.status = "built"; lnd.asBuilt = { ref: "master", sha: "abcdef1", date: "2026-10-23" }; lnd.rows.forEach(r => { r.asBuilt = { state: "landed", summary: "Landed." }; delete r.unit.live; }); lnd.wip = { ...lnd.wip, step: "landed", current: [], next: null, resume: null, waitingOn: null };
    const RL = rects(wide(plan("tracking-landed", lnd)));
    hc.push(["C: a landed tracking board's phase, alone, takes the whole row", !!RL && !!RL[".wipgrid>.wipcard.phase"] && Math.abs(RL[".wipgrid>.wipcard.phase"][4] - RL[".wipgrid"][4]) <= 1, JSON.stringify(RL && [RL[".wipgrid"], RL[".wipgrid>.wipcard.phase"]])]);
    /* D, E: the step panel */
    const pI = inner(dI, '<div class="sp[^"]*"[^>]*>', "div"), pT = inner(dT, '<div class="sp[^"]*"[^>]*>', "div");
    hc.push(["D: the step panel's heading is the step's title alone, on an issue board and a tracking board", /^<h3 class="sp-t">Research<\/h3>/.test(pI) && /^<h3 class="sp-t">Landing<\/h3>/.test(pT) && !/in detail/i.test(text(dI)) && !/in detail/i.test(text(inner(dT, '<section class="wip[^"]*" id="wip"[^>]*>', "section"))), [pI.slice(0, 60), pT.slice(0, 60)].join(" | ")]);
    const facts = p => inner(p, '<div class="wip-facts sp-facts">', "div"), fI2 = facts(pI), fT2 = facts(pT);
    hc.push(["E: the panel's facts are info cards at its bottom: the last event with its time, since, next", /<span class="l">last event<\/span><code>research-returned<\/code>/.test(fI2) && /<span class="l">since<\/span>/.test(fI2) && /<span class="l">next<\/span>plan/.test(fI2) && /<\/div>$/.test(pI) && pI.trim().endsWith(`${fI2}</div>`) && !/sp-foot|sp-ev/.test(dI), text(fI2)]);
    hc.push(["E: while the run waits, the unit's panel says \"waiting since\", and names the next step", /<span class="l">waiting since<\/span>/.test(fT2) && /<span class="l">next<\/span>landed/.test(fT2), text(fT2)]);
    const qa = copy(LIVE); Object.assign(qa, { status: "building" }); qa.wip = { ...qa.wip, step: "qa", current: ["built"], questions: [], research: null, qa: [], event: { name: "implementation-stage", at: "2026-10-25T11:00:00Z" } };
    const br = copy(LIVE); br.branch = "fix/issue-70-live"; br.wip = { ...br.wip, step: "branch", current: [], questions: [], research: null, event: { name: "plan-accepted", at: "2026-10-25T10:00:00Z" } }; br.rows.forEach(r => { r.verdict = { kind: "build", summary: "Verification case: written." }; });
    const pQ = inner(wide(plan("issue-qa", qa)), '<div class="sp[^"]*"[^>]*>', "div"), pB = inner(wide(plan("issue-branch", br)), '<div class="sp[^"]*"[^>]*>', "div");
    hc.push(["D, E: the qa step's heading reads \"QA\"; the branch step's panel shows the branch as an info card", /^<h3 class="sp-t">QA<\/h3>/.test(pQ) && /<span class="l">branch<\/span><code>fix\/issue-70-live<\/code>/.test(facts(pB)) && !/<p>branch /.test(pB), [pQ.slice(0, 40), text(facts(pB))].join(" | ")]);
    const bub = R => !!R && R.groups.length > 0 && R.groups.every(g => { const [st, rad, pad] = g.split("/"); return st === "solid" && +rad > 0 && parseFloat(pad) > 0; });
    hc.push(["E: every info card is a small card of its own, in the step panel, the unit card and the issue board's strip", bub(RI) && bub(RT) && RI.groups.length >= 4 && RT.groups.length >= 6, JSON.stringify([RI && RI.groups, RT && RT.groups])]);
    /* A, B: the repository work board */
    const wb = copy(WB); wb.tree = { ref: "master", sha: "abc1234" };
    const fW = put("work-board", withData(BT, "board", JSON.stringify(wb, null, 2)), ["board.js", "board", JSON.stringify(wb, null, 2)]), dW = wide(fW), RW = rects(dW), nW = rects(narrow(fW)), chipsW = inner(dW, '<div class="chips" id="chips">', "div");
    hc.push(["A: the repository work board's header in two halves, stacked under 940 px", halves(RW, ["header>h1", "header .function"]) && stacked(nW, "header .function"), JSON.stringify(RW && RW["header .chips"])]);
    const tW = chipsW.match(/<span class="chip[^"]*">/g) || [];
    hc.push(["B: the repository work board's tags are labelled, its generated time and commit one tag", tW.length > 0 && tW.length === (chipsW.match(/<span class="chip[^"]*"><span class="ck">/g) || []).length && /<span class="ck">generated<\/span> <b>[\s\S]*?<\/b> · from <b>master abc1234<\/b>/.test(chipsW), text(chipsW)]);
    /* A, B: the system and supersystem templates, and the system example (made from the system template, its header in the tag form) */
    [["templates/state/system.html", "the system template"], ["templates/state/supersystem.html", "the supersystem template"], ["system/examples/webtools-udp/index.html", "the system example"]].forEach(([n, what], i) => {
      const p = n.includes("template") ? tp(n) : (root ? null : sk(n)); if (!p) return;
      const f = put("system-" + i, fs.readFileSync(p, "utf8")), d = wide(f), R = rects(d), N = rects(narrow(f)), ch = inner(d, '<div class="chips">', "div");
      hc.push([`A: ${what}'s header in two halves, the theme switch top right, stacked under 940 px`, halves(R, ["header>h1", "header .function"]) && !!R["#theme"] && R["#theme"][3] <= R["header .chips"][1] + 1 && stacked(N, "header .function"), JSON.stringify(R && [R["header .chips"], R["#theme"]])]);
      const t = ch.match(/<span class="chip[^"]*">/g) || [];
      hc.push([`B: ${what}'s tags are each a label and its value`, t.length > 0 && t.length === (ch.match(/<span class="chip[^"]*"><span class="ck">/g) || []).length, text(ch).slice(0, 200)]); });
  } catch (e) { hc.push(["the cases run to the end", false, String(e.stack).split(String.fromCharCode(10)).slice(0, 3).join(" ")]); }
  report("the header's two halves and its tags, the tracking strip's fixed shares, the step panel's title and info cards", hc);
}

/* State boards on a branch, data only (system/RULES.md §2 and §10; system/scripts/apply-state.js), in a scratch repository holding a
   repository state board (the supersystem template) and one system board (the system template), each with its state.json and workspace.dsl,
   and the registry, every board its template plus its data:
   - the templates: the header's stamp chips are drawn from the state block, the "written at" chip only while the panels lag the stamp;
     a part tied to a DSL element (MODEL.c4, data-part) or to a planned system (sys, data-part="sys:<slug>") is drawn planned from the
     data alone, and solid once the data says built;
   - a state-boards request that marks a DSL part built: systems.json, state.json, the DSL's as-is line and views, the embedded copies
     restamped "<branch> @ <sha>", the issue as the last amendment, enrich yes; check-board.js --auto --no-browser
     passing every board; the rendered page showing the stamp and the part solid;
   - a request that marks nothing: enrich no; the same request twice: "duplicate", every file byte for byte as the first left it;
   - "#9" marking the system planned by that issue alone built: its registry status, its DSL element, the Systems card and the rows
     tied to it solid, enrich yes; a version moved through facts.version; the registry's own layout kept;
   - the landing restamp: every entry the branch stamped now "<ref> @ <merge>";
   - a stale stamp from before (asIs.landed false, the DSL's ", not yet landed") overwritten at the Document step, on an entry the request
     does not name too, and on the default branch no entry swept in for carrying the ref;
   - refusals and rollback: an unknown system (BLOCKED — system unresolved) and a board the check fails, each exit 1 with every file as
     it was; a plan-board event other than landed skipped (implementation-stage among them); a board on an older template left alone, enrich yes;
   - check-board.js --no-browser failing a state that disagrees with its registry, a state block that is not its state.json and a part
     reference that names nothing, and needing --auto;
   - timing: one request well under five seconds. */
if (runs()) { const vc = [], sc = path.join(out, "apply-state"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const tp = name => (targets.find(t => t.name === name) || {}).path, SYS = tp("templates/state/system.html"), SUP = tp("templates/state/supersystem.html");
  if (!SYS || !SUP) vc.push(["both system templates are under test", !root, "a repository template set without both system templates skips this group"]);
  else try {
    const L = require(path.join(SKILL, "system", "scripts", "statelib.js")), AS = path.join(SKILL, "system", "scripts", "apply-state.js");
    const sup = fs.readFileSync(SUP, "utf8"), sys = fs.readFileSync(SYS, "utf8"), text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    const tree = path.join(sc, "tree"), D = path.join(tree, "docs", "dashboards"), A = path.join(D, "system-alpha");
    const rd = f => fs.readFileSync(path.join(D, f), "utf8"), J = f => JSON.parse(rd(f));
    const snap = () => { const m = {}; const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else m[path.relative(tree, p)] = fs.readFileSync(p, "utf8"); }); walk(tree); return m; };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const stamp = { ref: "main", sha: "1111111", date: "2026-10-20" };
    const stTxt = (slug, version) => L.stateText({ slug, version, asIs: { ...stamp }, lastAmended: { issue: 5, title: "five", sha: "1111111" }, written: { sha: "1111111" } });
    const build = () => {
      fs.rmSync(tree, { recursive: true, force: true }); fs.mkdirSync(A, { recursive: true }); fs.mkdirSync(path.join(tree, "docs", "plans", "9-next-part"), { recursive: true });
      /* the code the registry's paths name (built or planned is the code's): the two built systems are there */
      ["system-alpha", "system-beta"].forEach(d => fs.mkdirSync(path.join(tree, d), { recursive: true }));
      const reg = JSON.parse(L.blockText(sup, "systems")); reg.repo = "acme/widgets";
      reg.systems.forEach(e => { if (e.status === "built") { e.asIs = { ...stamp }; e.lastAmended = { issue: 5, sha: "1111111" }; } });
      Object.assign(reg.systems.find(e => e.slug === "system-alpha"), { version: "1.0.0" });
      Object.assign(reg.systems.find(e => e.slug === "system-beta"), { page: null, dsl: null, version: "2.0.0" });
      reg.systems.find(e => e.slug === "system-gamma").plannedBy.issue = 9;
      const regText = "{\n  \"repo\": \"acme/widgets\",\n  \"updated\": \"2026-10-20\",\n  \"systems\": [\n" + reg.systems.map(e => "    " + L.inline(e)).join(",\n") + "\n  ]\n}\n";
      fs.writeFileSync(path.join(D, "systems.json"), regText);
      const dsl = L.blockText(sup, "dsl").replace("// As-is at <repo> <branch> <sha> (<date>), <system> <version>.", "// As-is at widgets main 1111111 (2026-10-20), alpha 1.0.0.");
      fs.writeFileSync(path.join(D, "workspace.dsl"), dsl + "\n"); fs.writeFileSync(path.join(D, "state.json"), stTxt("repo", null));
      fs.writeFileSync(path.join(D, "index.html"), L.embedInto(L.embedInto(L.embedInto(sup, "systems", regText), "dsl", dsl), "state", stTxt("repo", null)));
      const sd = L.blockText(sys, "dsl").replace("// As-is at <repo> <branch> <sha> (<date>), <system> <version>.", "// As-is at widgets main 1111111 (2026-10-20), alpha 1.0.0.")
        .replace(/^\s*\/\/ next = component .*$/m, '                next = component "Planned part" "Issue #9: the next part." "proposed" "Internal,Planned"').replace('"system-slug as built at <sha>."', '"system-alpha as built at main 1111111."');
      fs.writeFileSync(path.join(A, "workspace.dsl"), sd + "\n"); fs.writeFileSync(path.join(A, "state.json"), stTxt("system-alpha", "1.0.0"));
      const sh = L.embedInto(L.embedInto(sys, "dsl", sd), "state", stTxt("system-alpha", "1.0.0"))
        .replace(/c4:\{sys:"repo\.sys\.facade",core:"repo\.sys\.core"\},/, 'c4:{sys:"repo.sys.facade",core:"repo.sys.core",next:"repo.sys.next"},')
        .replace('d:{role:"What this internal type does.",vis:"internal",files:["CoreEngine.kt"],threads:["main-worker"]}}\n', () => 'd:{role:"What this internal type does.",vis:"internal",files:["CoreEngine.kt"],threads:["main-worker"]}},\n      {id:"next",side:"server",vis:"int",x:300,y:110,w:200,h:50,t:"Planned part",s:"issue #9",d:{role:"The next part.",vis:"internal"}}\n')
        .replace("<li>second</li></ol></div>", '<li data-part="repo.sys.next">second</li></ol></div>');
      fs.writeFileSync(path.join(A, "index.html"), sh);
      fs.writeFileSync(path.join(tree, "docs", "plans", "9-next-part", "plan.json"), JSON.stringify({ issue: 9, systems: ["system-alpha"] }, null, 2) + "\n");
    };
    let n = 0;
    const req = (o, facts) => { const f = path.join(sc, `req-${++n}.json`); fs.writeFileSync(f, "state\n\n```json\n" + JSON.stringify({ v: 1, github: "acme/widgets", issue: 9, branch: "feat/issue-9-next-part", folder: "docs/plans/9-next-part", ...o, facts }, null, 2) + "\n```\n"); return f; };
    const apply = f => { const t = Date.now(), r = cp.spawnSync(process.execPath, [AS, "--event", f, "--worktree", tree, "--json"], { encoding: "utf8" }); let s; try { s = JSON.parse((r.stdout || "").trim().split(/\r?\n/).pop()); } catch (e) { s = { result: "unparsed", error: (r.stdout || "") + (r.stderr || "") }; } s.status = r.status; s.ms = Date.now() - t; return s; };
    const nb = p => cp.spawnSync(process.execPath, [checker, p, "--auto", "--no-browser"], { encoding: "utf8" });
    const stage = (sha, extra) => req({ action: "state-boards" }, { at: "2026-10-25T12:00:00Z", sha, ...extra });
    build();
    vc.push(["a browser renders the boards (set CHROME)", !!chrome, "no Chrome or Edge found"]);
    const before = snap(), d0 = dumpDom(path.join(A, "index.html"));
    vc.push(d0 == null ? ["the system template draws its stamp chips from the state block, and removes the one with nothing to say", false, NEEDS_BROWSER] : ["the system template draws its stamp chips from the state block, and removes the one with nothing to say", d0 == null || /<span class="chip" id="chip-asis">.*?main @ 1111111/.test(d0) && /id="ctx-amended"[^>]*>.*?#5<\/a> <span data-issue-title="5">five<\/span>/.test(d0) && !/id="chip-amended"/.test(d0) && !/id="chip-written"/.test(d0), text(inner(d0, '<div class="chips">', "div")).slice(0, 220)]);
    vc.push(d0 == null ? ["a structure node mapped to a Planned DSL element, and a data-part, are drawn planned", false, NEEDS_BROWSER] : ["a structure node mapped to a Planned DSL element, and a data-part, are drawn planned", d0 == null || /<g class="node server int planned"[^>]*data-id="next"/.test(d0) && /<li data-part="repo\.sys\.next" class="planned">/.test(d0), (d0 || "").match(/<g class="node[^"]*"[^>]*data-id="next"/) + ""]);
    [["the repository state board", path.join(D, "index.html")], ["the system board", path.join(A, "index.html")]].forEach(([w, p]) => { const r = nb(p); vc.push([`check-board.js --auto --no-browser passes ${w} as written`, r.status === 0 && /PASS \(no browser\)/.test(r.stdout) && /browser pass deferred/.test(r.stdout), (r.stdout || "").split(/\r?\n/).filter(l => /state|FAIL|PASS/.test(l)).join(" | ")]); });

    /* a state-boards request marking the DSL part built */
    const s1 = apply(stage("2222222abcdef0", { built: ["system-alpha/workspace.dsl:repo.sys.next"] }));
    const R1 = J("systems.json"), a1 = R1.systems.find(e => e.slug === "system-alpha"), st1 = J("system-alpha/state.json");
    const branchStamp = { ref: "feat/issue-9-next-part", sha: "2222222", date: "2026-10-25T12:00:00Z" };
    vc.push(["a request that builds a part: applied, enrich yes (the part's prose is the presenter's)", s1.status === 0 && s1.result === "ok" && s1.enrich === "yes" && s1.why.some(x => /repo\.sys\.next marked built/.test(x)), JSON.stringify([s1.result, s1.enrich, s1.why, s1.error])]);
    vc.push(["the registry, the state and the repository's own entry are stamped with the branch, the issue as last amendment", same(a1.asIs, branchStamp) && same(R1.systems.find(e => e.slug === "repo").asIs, branchStamp) && same(st1.asIs, branchStamp) && st1.lastAmended.issue === 9 && st1.lastAmended.title === "next-part" && same(st1.written, { sha: "1111111" }) && same(R1.systems.find(e => e.slug === "system-beta").asIs, stamp), JSON.stringify([a1.asIs, st1])]);
    vc.push(["the registry keeps its own layout: one entry per line", rd("systems.json").split("\n").length === before[path.join("docs", "dashboards", "systems.json")].split("\n").length, rd("systems.json").slice(0, 200)]);
    vc.push(["the DSL part loses its Planned tag and keeps its built tag; the as-is line and the views name the branch", /next = component "Planned part" "Issue #9: the next part\." "proposed" "Internal"$/m.test(rd("system-alpha/workspace.dsl")) && /^\/\/ As-is at widgets feat\/issue-9-next-part 2222222 \(2026-10-25\)/m.test(rd("system-alpha/workspace.dsl")) && /as built at feat\/issue-9-next-part 2222222\./.test(rd("system-alpha/workspace.dsl")), rd("system-alpha/workspace.dsl").split("\n").filter(l => /next =|As-is|as built/.test(l)).join(" | ")]);
    vc.push(["every board carries its files verbatim: state, DSL, registry", L.blockText(rd("system-alpha/index.html"), "state") === rd("system-alpha/state.json").trim() && L.blockText(rd("system-alpha/index.html"), "dsl") === rd("system-alpha/workspace.dsl").trim() && L.blockText(rd("index.html"), "systems") === rd("systems.json").trim() && L.blockText(rd("index.html"), "state") === rd("state.json").trim(), "embedded copies"]);
    vc.push(["its check ran without a browser and passed", /^pass, no browser \(2 boards/.test(s1.check || ""), s1.check]);
    const d1 = dumpDom(path.join(A, "index.html"));
    vc.push(d1 == null ? ["the rendered page: \"as-is at <branch> @ <sha>\" and its date, \"written at\" the old commit, the part solid", false, NEEDS_BROWSER] : ["the rendered page: \"as-is at <branch> @ <sha>\" and its date, \"written at\" the old commit, the part solid", d1 == null || /id="chip-asis"><span class="ck">as-is at<\/span> <b>feat\/issue-9-next-part @ 2222222<\/b> · (?!not yet landed)<time /.test(d1) && /id="chip-written"><span class="ck">written at<\/span> <b>1111111<\/b>/.test(d1) && /<g class="node server int"[^>]*data-id="next"/.test(d1) && /<li data-part="repo\.sys\.next"( class="")?>/.test(d1), text(inner(d1, '<div class="chips">', "div")).slice(0, 260)]);
    const dr = dumpDom(path.join(D, "index.html"));
    vc.push(dr == null ? ["the repository state board: its own stamp, and the Systems card of the touched system", false, NEEDS_BROWSER] : ["the repository state board: its own stamp, and the Systems card of the touched system", dr == null || /id="chip-asis"><span class="ck">as-is at<\/span> <b>feat\/issue-9-next-part @ 2222222<\/b> · (?!not yet landed)<time /.test(dr) && /data-slug="system-alpha"[\s\S]{0,700}as-is feat\/issue-9-next-part @ 2222222 · (?!not yet landed)<time /.test(dr), text(inner(dr, '<div class="syscards" id="syscards">', "div")).slice(0, 260)]);

    /* the same request twice; a request that marks nothing */
    const k1 = snap(), s1b = apply(path.join(sc, `req-${n}.json`));
    vc.push(["the same request twice: duplicate, every file as the first run left it", s1b.status === 0 && s1b.result === "duplicate" && same(snap(), k1), JSON.stringify([s1b.result, s1b.wrote])]);
    const s2 = apply(stage("3333333", { systems: ["system-alpha"] }));
    vc.push(["a request that marks nothing: restamped, enrich no", s2.status === 0 && s2.result === "ok" && s2.enrich === "no" && J("system-alpha/state.json").asIs.sha === "3333333", JSON.stringify([s2.result, s2.enrich, s2.why])]);
    vc.push(["one request is well under five seconds", s1.ms < 5000 && s2.ms < 5000, `${s1.ms} ms, ${s2.ms} ms`]);

    /* "#9": the system that issue alone plans, and a version */
    const s3 = apply(req({ action: "state-boards" }, { at: "2026-10-25T14:00:00Z", sha: "4444444", systems: ["system-alpha"], built: ["#9"], version: { "system-alpha": "1.1.0" } }));
    const R3 = J("systems.json"), g3 = R3.systems.find(e => e.slug === "system-gamma");
    vc.push(["\"#9\" marks the system it alone plans built, in the registry and in the DSL, enrich yes", s3.status === 0 && g3.status === "built" && g3.asIs && g3.asIs.sha === "4444444" && /gamma = container "system-gamma" "What it will do\." "proposed"$/m.test(rd("workspace.dsl")) && s3.enrich === "yes" && s3.why.some(x => /system-gamma marked built/.test(x)), JSON.stringify([s3.result, s3.applied, s3.error])]);
    vc.push(["a version moved through facts.version: registry and state, enrich naming the card", R3.systems.find(e => e.slug === "system-alpha").version === "1.1.0" && J("system-alpha/state.json").version === "1.1.0" && s3.why.some(x => /system-alpha moved to 1.1.0/.test(x)), JSON.stringify([J("system-alpha/state.json").version, s3.why])]);
    const d3 = dumpDom(path.join(D, "index.html"));
    vc.push(d3 == null ? ["the repository state board draws the system solid: its card and every row tied to it", false, NEEDS_BROWSER] : ["the repository state board draws the system solid: its card and every row tied to it", d3 == null || /class="syscard built"[^>]*data-slug="system-gamma"/.test(d3) && !/<tr data-part="sys:system-gamma" class="planned">/.test(d3) && /<tr data-part="sys:system-gamma"/.test(d3), ((d3 || "").match(/<tr data-part="sys:system-gamma"[^>]*>/g) || []).join(" ")]);

    /* the landing */
    const s4 = apply(req({ action: "plan-board", event: "landed" }, { at: "2026-10-26T09:00:00Z", merge: "5555555", ref: "main", pr: 12 }));
    const R4 = J("systems.json"), landedStamp = { ref: "main", sha: "5555555", date: "2026-10-26T09:00:00Z" };
    vc.push(["the landing restamps every entry the branch stamped at the merge", s4.status === 0 && ["repo", "system-alpha", "system-gamma"].every(s => same(R4.systems.find(e => e.slug === s).asIs, landedStamp)) && same(J("system-alpha/state.json").asIs, landedStamp) && same(R4.systems.find(e => e.slug === "system-beta").asIs, stamp), JSON.stringify([s4.result, s4.error, R4.systems.map(e => e.asIs)])]);
    vc.push(["the landed DSL line names the merge", /^\/\/ As-is at widgets main 5555555 \(2026-10-26\),/m.test(rd("system-alpha/workspace.dsl")) && /as built at main 5555555\./.test(rd("system-alpha/workspace.dsl")), rd("system-alpha/workspace.dsl").split("\n")[1]]);
    vc.push(["at the landing, panels written before the branch's last stamp ask for the presenter", s4.enrich === "yes" && s4.why.some(x => /written at 1111111/.test(x)), JSON.stringify(s4.why)]);

    /* a stale stamp from before the code went (asIs.landed false, the DSL's ", not yet landed"): overwritten whole at the Document step, on the
       registry, every state.json, the DSLs and the embedded copies, on entries the request does not name too; no code reads the field now */
    vc.push(["no template reads the old stamp any more", [sup, sys].every(h => !/not yet landed|landed===false/.test(h)), "templates"]);
    build();
    { const BR = "feat/issue-9-next-part", old = 'As-is at widgets main 1111111 (2026-10-20)', neu = `As-is at widgets ${BR} 2222222 (2026-10-25, not yet landed)`, staleSt = t => t.replace('"asIs": {"ref": "main", "sha": "1111111", "date": "2026-10-20"}', `"asIs": {"ref": "${BR}", "sha": "2222222", "date": "2026-10-25T12:00:00Z", "landed": false}`);
      fs.writeFileSync(path.join(D, "systems.json"), rd("systems.json").replace(/"asIs": \{"ref": "main", "sha": "1111111", "date": "2026-10-20"\}/g, `"asIs": {"ref": "${BR}", "sha": "2222222", "date": "2026-10-25T12:00:00Z", "landed": false}`));
      [["state.json", "workspace.dsl", "index.html"], ["system-alpha/state.json", "system-alpha/workspace.dsl", "system-alpha/index.html"]].forEach(([sf, df, bf]) => {
        const st = staleSt(rd(sf)), dsl = rd(df).replace(old, neu); fs.writeFileSync(path.join(D, sf), st); fs.writeFileSync(path.join(D, df), dsl);
        fs.writeFileSync(path.join(D, bf), L.embedInto(L.embedInto(rd(bf), "state", st), "dsl", dsl)); }); }
    const staleBefore = rd("systems.json"), sDoc = apply(req({ action: "state-boards" }, { document: true, at: "2026-10-26T08:00:00Z", sha: "6666666", systems: ["repo"] }));
    const RD = J("systems.json"), docStamp = { ref: "feat/issue-9-next-part", sha: "6666666", date: "2026-10-26T08:00:00Z" };
    const staleLeft = ["systems.json", "state.json", "workspace.dsl", "index.html", "system-alpha/state.json", "system-alpha/workspace.dsl", "system-alpha/index.html"].filter(f => /"landed": *false|not yet landed/.test(rd(f)));
    vc.push(["the fixture holds the stale stamps (three entries in the registry)", (staleBefore.match(/"landed": false/g) || []).length === 3, String((staleBefore.match(/"landed": false/g) || []).length)]);
    vc.push(["the Document step overwrites a stale stamp whole, on an entry the request does not name too (registry, state.json)", sDoc.status === 0 && ["repo", "system-alpha", "system-beta"].every(s => same(RD.systems.find(e => e.slug === s).asIs, docStamp)) && same(J("system-alpha/state.json").asIs, docStamp) && same(J("state.json").asIs, docStamp), JSON.stringify([sDoc.status, sDoc.result, sDoc.error, sDoc.systems, RD.systems.map(e => e.asIs)])]);
    vc.push(["nothing of the stale stamp survives in any file: registry, state, DSL, the embedded copies", staleLeft.length === 0, staleLeft.join(", ")]);
    vc.push(["the DSL's as-is line takes the plain stamp", /^\/\/ As-is at widgets feat\/issue-9-next-part 6666666 \(2026-10-26\), alpha/m.test(rd("system-alpha/workspace.dsl")), rd("system-alpha/workspace.dsl").split("\n")[1]]);
    /* on the default branch every entry carries the ref: none is swept in for that, at the Document step or after a merge in the main checkout */
    build();
    const sMain = apply(req({ action: "state-boards", branch: "main", base: "main" }, { document: true, at: "2026-10-26T08:00:00Z", sha: "7777777", systems: ["repo"] }));
    vc.push(["on the default branch the Document step stamps what it names, and sweeps no other entry in", sMain.status === 0 && J("systems.json").systems.find(e => e.slug === "repo").asIs.sha === "7777777" && same(J("systems.json").systems.find(e => e.slug === "system-alpha").asIs, stamp), JSON.stringify([sMain.result, sMain.systems, sMain.error])]);
    build();
    const sLand = apply(req({ action: "plan-board", event: "landed", branch: "main" }, { at: "2026-10-26T09:00:00Z", merge: "8888888", ref: "main", systems: ["repo"] }));
    vc.push(["a landed restamp from the main checkout sweeps no other entry in", sLand.status === 0 && J("systems.json").systems.find(e => e.slug === "repo").asIs.sha === "8888888" && same(J("systems.json").systems.find(e => e.slug === "system-alpha").asIs, stamp), JSON.stringify([sLand.result, sLand.systems, sLand.error])]);

    /* refusals, rollback, skips */
    build(); const b0 = snap();
    const s5 = apply(stage("2222222", { systems: ["nope"] }));
    vc.push(["an unknown system: BLOCKED — system unresolved, exit 1, nothing changed", s5.status === 1 && /BLOCKED — system unresolved: nope/.test(s5.error || "") && same(snap(), b0), s5.error]);
    fs.writeFileSync(path.join(D, "index.html"), rd("index.html").replace('<tr data-part="sys:system-gamma"><th>', '<tr data-part="sys:nope"><th>')); const b1 = snap();
    const s6 = apply(stage("2222222", { systems: ["system-alpha"] }));
    vc.push(["a board the check fails: exit 1, every file put back", s6.status === 1 && /check-board\.js failed/.test(s6.error || "") && /PART UNKNOWN: sys:nope/.test(s6.check || "") && same(snap(), b1), JSON.stringify([s6.error, s6.check, s6.restored])]);
    build(); const b2 = snap();
    const s7 = apply(req({ action: "plan-board", event: "qa-pass" }, { at: "2026-10-25T12:00:00Z" }));
    vc.push(["a plan-board event other than landed is skipped, nothing written", s7.status === 0 && s7.result === "skipped" && same(snap(), b2), JSON.stringify([s7.result, s7.applied])]);
    const s7b = apply(req({ action: "plan-board", event: "implementation-stage" }, { at: "2026-10-25T12:00:00Z", sha: "2222222", systems: ["system-alpha"] }));
    vc.push(["an implementation stage stamps nothing any more: skipped, nothing written", s7b.status === 0 && s7b.result === "skipped" && same(snap(), b2), JSON.stringify([s7b.result, s7b.applied])]);
    const oldPage = fs.readFileSync(path.join(A, "index.html"), "utf8").replace(/<!-- The board's state\.[\s\S]*?<script type="application\/json" id="state">[\s\S]*?<\/script>\n\n/, "");
    fs.writeFileSync(path.join(A, "index.html"), oldPage);
    const s8 = apply(stage("2222222", { systems: ["system-alpha"] }));
    vc.push(["a board on a template older than the state block is left alone, enrich yes", s8.status === 0 && fs.readFileSync(path.join(A, "index.html"), "utf8") === oldPage && s8.why.some(x => /older than the state block/.test(x)), JSON.stringify([s8.result, s8.why])]);

    /* check-board.js --no-browser on the data */
    build();
    const regBad = rd("systems.json").replace('"version": "1.0.0"', '"version": "9.9.9"'); fs.writeFileSync(path.join(D, "systems.json"), regBad);
    let r = nb(path.join(A, "index.html"));
    vc.push(["--no-browser fails a state that disagrees with its registry", r.status === 1 && /STATE DISAGREES WITH REGISTRY: version is "1\.0\.0" on the board and "9\.9\.9" in systems\.json/.test(r.stdout), (r.stdout || "").split(/\r?\n/).filter(l => /STATE|FAIL/.test(l)).join(" | ")]);
    build(); fs.writeFileSync(path.join(A, "state.json"), stTxt("system-alpha", "1.0.0").replace("1111111", "1212121"));
    r = nb(path.join(A, "index.html"));
    vc.push(["--no-browser fails a state block that is not its state.json", r.status === 1 && /STATE EMBED DIFFERS/.test(r.stdout), (r.stdout || "").split(/\r?\n/).filter(l => /STATE|FAIL/.test(l)).join(" | ")]);
    build(); fs.writeFileSync(path.join(A, "index.html"), rd("system-alpha/index.html").replace('data-part="repo.sys.next"', 'data-part="repo.sys.gone"'));
    r = nb(path.join(A, "index.html"));
    vc.push(["--no-browser fails a part reference that names nothing", r.status === 1 && /PART UNKNOWN: repo\.sys\.gone/.test(r.stdout), (r.stdout || "").split(/\r?\n/).filter(l => /PART|FAIL/.test(l)).join(" | ")]);
    r = cp.spawnSync(process.execPath, [checker, path.join(A, "index.html"), "--no-browser"], { encoding: "utf8" });
    vc.push(["--no-browser needs --auto (exit 2)", r.status === 2, (r.stderr || "").trim().split(/\r?\n/).pop()]);
    /* the title is the issue's, quoted verbatim, never reworded: one that names a
       sizing is a defect in the issue, written as it stands and flagged in the summary, and the boards still pass */
    build(); const sT = apply(stage("3333333abcdef0", { systems: ["system-alpha"], title: "Next part, inside grade 3 (grade 3)" })), stT = J("system-alpha/state.json");
    vc.push(["a title that names a grade is quoted verbatim as the last amendment, flagged as a defect in the issue", sT.status === 0 && stT.lastAmended.title === "Next part, inside grade 3 (grade 3)" && (sT.notes || []).some(x => /^ISSUE TITLE NAMES A GRADE: #\d+ \(facts\.title: /.test(x)) && (sT.defects || []).length === 1 && /pass/.test(String(sT.check)), JSON.stringify([sT.result, stT.lastAmended, sT.notes, sT.defects, sT.check, sT.error])]);
    build(); const sU = apply(stage("4444444abcdef0", { systems: ["system-alpha"], title: "Label grade: 3" })), stU = J("system-alpha/state.json");
    vc.push(["a title that is nothing but a grade is quoted as it stands too, never replaced by the folder's slug", sU.status === 0 && stU.lastAmended.title === "Label grade: 3" && (sU.defects || []).length === 1, JSON.stringify([sU.result, stU.lastAmended, sU.error])]);
  } catch (e) { vc.push(["the cases run to the end", false, String(e.stack).split(String.fromCharCode(10)).slice(0, 3).join(" ")]); }
  report("state boards on a branch, data only: apply-state.js, the state block, planned from the data, check-board.js --no-browser", vc);
}

/* The feature probes and the splice (verify/cases-26.js), the legends of Guarantees and Context,
   links only to files that exist and the live view first, the work-board link on the state boards, the tablists' keys, the clean-ups, the
   theme remembered across boards, no issue above Context, the rendered Markdown copies, the tracking issue's unit boards and its two steps,
   the agents' progress notes, built or planned from the code. */
if (runs()) try { require("./cases-26.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the feature probes, the splice, the legends, the links and the unit boards cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The KPI tiles' legends inside each tile (verify/cases-22.js), the larger charging arrow, the
   team-raised landing event, the header (no "board" tag, the title's #n, the issue line, "since" said once), board.js keeping "unassigned"
   from every checkout, the research-planning glow with and without rows, the Tests tab, and their feature probes. */
if (runs()) try { require("./cases-22.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the KPI tiles, the header, the landing event and the Tests tab cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The Timeline tile's bar on a landed board (verify/cases-23.js; the time per phase in
   neutral ink shades, a phase with no bound named; a tracking board's own phases), the run's start and the qa passes' times stamped, a
   reference's section number before its excerpt, a sizing in the pipeline's facts reworded, and their feature probes. */
if (runs()) try { require("./cases-23.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the Timeline tile's phases, the run's times and the section numbers cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The finished steps on an issue board's progress strip clickable (verify/cases-24.js): the
   snapshots apply-event.js freezes into wip.history (each remediation loop and each qa pass apart; deterministic, idempotent), new.js's sizing,
   the standing rule's on a tracking board, check.js on wip.history, the reconstruction of a step with no snapshot, the template's buttons,
   panel, viewing line and selection across the live redraw, a tracking board's unit and own steps, and their feature probe; beside
   them, an entry picked on Who feels it or Consequences across the live redraw, a numbered As built statement's number set apart, and a
   long version in the release line's .badge wrapping on a narrow page. */
if (runs()) try { require("./cases-24.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the finished steps' snapshots on the progress strip cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The template history as a local cache (verify/cases-27.js): verify/history/ is a local cache, kept out of the .github mirror; a
   recorded version missing from it is rebuilt on demand from the git history of claude-global or the mirror (history.js; a fixture clone, and gh api through a
   stand-in), a damaged copy rebuilt over, and a version nothing matches warned on, the splice two-way when none is left. */
if (runs()) try { require("./cases-27.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the template history's local cache cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The Timeline tile's figure the sum of the phases its bar draws (verify/cases-28.js); an
   issue's title quoted verbatim, one that names a sizing flagged as the issue's defect on every type, never a failure; an issue board at
   research with no rows a defect (NO ROWS AT RESEARCH); each unit row's label glowing on its own while it is filed, then while its board is
   created (per-unit events, a final one closing each step); and their feature probes. */
if (runs()) try { require("./cases-28.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the Timeline's sum, the issue's title quoted verbatim and the unit rows' labels cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* Defects of the splice, apply-state.js and the supersystem's card (verify/cases-29.js): splice.js onto the recorded verified version (--verified), a
   cached version as --template spliced with its template's history; apply-state.js keeping a verbatim lastAmended.title for the same
   issue, taking facts.title, the folder's name only when neither exists; a planned supersystem's card linking its built parts' board. */
if (runs()) try { require("./cases-29.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the splice onto the verified version, the verbatim lastAmended.title and the planned card's link cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The repository work board's columns (verify/cases-30.js): every qa pass and the one running, as ordinals (the
   defect: a pass in progress shown nowhere, a unit's passes read from the tracking board's own wip); no branch or board column, the branch in
   the state cell; "Depends on" with each dependency's build state and locality, none where no rule fits; "Blocks · enables"; check.js on
   the new fields; the issue board's QA tile and WIP strip and a tracking unit's inspector; and their feature probes. */
if (runs()) try { require("./cases-30.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the repository work board's columns cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A qa pass fixed in place (verify/cases-31.js): the decision not to run another qa pass shown, a neutral mark beside
   the pass fixed in place (lib.js qaShown(), qaInPlace(), from the recorded route only), on the repository work board, an issue board's WIP strip and QA
   tile and a tracking unit's run; apply-event.js recording the route on the pass; check.js refusing a stored inPlace; the repository work board's Runs
   tab larger but Now, a labelled card per run under 880 px; and their feature probes. */
if (runs()) try { require("./cases-31.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a qa pass fixed in place and the Runs tab cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The Timeline's step visits (verify/cases-32.js): the Timeline tile of a landed board as one legend entry per visit
   of a run step (start → end, duration), in place of the four phases in calendar days; its bounds from the record only (the snapshots,
   plan.sized, the qa passes, the merge's time and the step commits from git, a neighbour's bound), "—" where none; spans in minutes, hours
   and minutes, or days and hours; the bar and its neutral ramp; a landed board's Timeline across the KPI row; gitTimes(), timeline.js
   --from-git and apply-event.js at landed; check.js; and their feature probe. */
if (runs()) try { require("./cases-32.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the Timeline's step visits cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The element vocabulary and the global conventions (verify/cases-33.js; boards never pages, no internal names in committed content, the pre-merge landing flow): the
   element vocabulary of GUIDANCE.md §12 ("bubble" retired), boards never pages (check-board.js, the labels, the data keys read beside their
   older names), no internal names on a board (namerefs.js, apply-event.js's scrub, the neutral route ids, the progress notes, the
   INTERNAL NAME warnings, the splice's migration), an unnumbered mention of a sizing, the open points on every event, the pre-merge stamp
   and the state-boards action, and the probes reading the older wording alike. */
if (runs()) try { require("./cases-33.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the element vocabulary, boards never pages and no internal names cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The Timeline tile coloured by kind of work (verify/cases-34.js; planning, build, checking,
   landing), approximate bounds (asBuilt.approx, "≈"), the landing in three steps (landing, state-boards, merge), a sub-issue's roadmap filled
   from the repository roadmap and its card naming the parent while unset, the four columns' tab named Design, and their feature probes. */
if (runs()) try { require("./cases-34.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the Timeline by kind of work, the landing in three steps and the Design tab cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A dependency's build state from its code (verify/cases-35.js; dropped, a duplicate's
   canonical state), remediation sub-steps in parallel, an open point's report copied for the live view and none committed open, a bare "Ln",
   consequences.md, a fix to an earlier plan's work, the Document step, the state boards stamped in it, seeding at sized, the test report's
   neutral path, the structure map's recorded height, and their feature probes. */
if (runs()) try { require("./cases-35.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the dependencies' build state, the Document step and seeding at sized cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The live view of a landing (verify/cases-live-view.js; plan/RULES.md §4): the post-merge refresh's landed raised with apply-event.js --view
   into view copies under docs/plans/.live/view/, no tracked file written; a copy's <base> line, no difference to deviation.js; embed.js and
   check.js on a copy, its links from the tracked folder and its neighbours' copies; board.js --live opening the copies and removing a stale
   one; the landed unit's plain-fact summary on the fast path. */
if (runs()) try { require("./cases-live-view.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the live view cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The fast path owning the Timeline (verify/cases-timeline-fast-path.js; plan/RULES.md §4, "The fast path owns the Timeline"): the merge's
   time at landed from the facts, git in the worktree or the main checkout, or the pull request (lib.js ghMergeTime()), a warning and no
   enrichment where none tells it; the seeding at sized recording it from git; new.js --at; a board in flight's Timeline from the plan.js an
   event writes, and the template's tick. It needs no browser, and runs on its own too (node verify/cases-timeline-fast-path.js). */
if (runs()) try { require("./cases-timeline-fast-path.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the Timeline's fast path cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The waits on the user (verify/cases-timeline-waits.js; plan/RULES.md §2, "Waits on the user are not active time"): the time from a blocking question to its answer
   counted by no visit and no figure and mentioned nowhere on the Timeline, the step split into visits around it; the signals on the fast path (a stop until the event that ends
   it, a resumed answering the open points of the event before it), "implement" read as the implementation step, check.js on wip.waits,
   and the template's copy of the rule. It needs no browser, and runs on its own too (node verify/cases-timeline-waits.js). */
if (runs()) try { require("./cases-timeline-waits.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the waits on the user cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A qa verdict's step (verify/cases-qa-step.js; plan/RULES.md §4, the qa-pass row): a returned verdict sent with facts.step "qa", the step the pass
   ran in, moves the board on to remediation (its glow the rows the findings touch, the qa visit frozen) or the Document step, a running
   pass stays at qa; the pass's test report is read from facts.documents. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-qa-step.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a qa verdict's step cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A row a remediation stage reopens (verify/cases-remediation-row.js; plan/RULES.md §4, "facts.tests"; §2, "Before the outcome"): facts.tests.drop of a class on no
   list named in the summary, a run named with its module one entry with its own count, and a partially built row's summary drawn above
   the as-built statements it already has. Its rendering needs a browser; the rest runs on its own too. */
if (runs()) try { require("./cases-remediation-row.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a row a remediation stage reopens cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A stretch when the run was not running (verify/cases-timeline-outages.js; plan/RULES.md §2, "A run not running is not active time"): mentioned nowhere (no line, mark, note or trail entry), never a bar
   segment, never summed, never a wait on the user; the team-raised run-restarted event, its bounds from the facts alone, idempotent, in the
   running visit, a closed one, a wait or a gap; check.js on wip.outages, the template's copy of the rule, and a step's bar segment floor (a quarter
   of the old: 0.75 % of the figure, 1 px); the first part of a closed visit a stretch cuts keeping what names its pass, a qa visit's
   included, and the parts of a split qa or remediation visit named "Quality Review 1 · visit 1", "· visit 2" (dated 59).
   It needs no browser, and runs on its own too (node verify/cases-timeline-outages.js). */
if (runs()) try { require("./cases-timeline-outages.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a stretch when the run was not running cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* Only an explicit signal from the run moves the board's step (verify/cases-explicit-step.js): an
   implementation-stage's facts.step has no effect and every stage done implies nothing; remediation alone stays recognised, a "qa" after one
   ignored; qa-pass with verdict "running" opens the qa visit at its time and the verdict closes that same visit; a returned verdict with no
   running before it applies as it stands, and says so. It needs no browser, and runs on its own too (node verify/cases-explicit-step.js). */
if (runs()) try { require("./cases-explicit-step.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("an explicit signal moves the step cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* Two defects of KotlinBottools #24's run (verify/cases-stage-revision.js; plan/RULES.md §3, "The stage table"): every stage event after
   branch-cut brings the stages to the plan's stage table as it stands, or to the event's steps where the table names no such stage, so a plan
   revised during a Correction reaches them, a finished visit's record keeping what it ran to; and a late report on a board already at qa or past
   it moves nothing back, a remediation's included. It needs no browser, and runs on its own too (node verify/cases-stage-revision.js). */
if (runs()) try { require("./cases-stage-revision.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the stage table after a plan revision; a late report at Quality Review cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A board file's atomic write while a reader holds it (verify/cases-atomic-write.js; KotlinBottools #24): the rename a Windows reader refuses
   is retried with a growing, jittered pause for up to 15 s, the write still atomic, and fails as before once that is spent. It needs no browser,
   and runs on its own too (node verify/cases-atomic-write.js). */
if (runs()) try { require("./cases-atomic-write.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a board file's atomic write while a reader holds it cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* An event's facts.tests read as sent, and a remediation halted and resumed (verify/cases-tests-facts.js; KotlinBottools #24): a testSet
   stored by its name, one not read named, a testLevel sent in its place no longer read; an event reporting several stages done at once
   stamping no class with the last one; a recorded test set another event changes said with the set held and sent; check.js counting a
   visit ended by a halt with the visit that resumes it; an open board's old numbers written by name at its next rewrite, a closed one's kept. It needs no browser, and runs on its own too (node verify/cases-tests-facts.js). */
if (runs()) try { require("./cases-tests-facts.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("an event's facts.tests read as sent cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A tracking issue's run sending plan-accepted and branch-cut (verify/cases-tracking-plan-events.js; plan/RULES.md §4, the plan-accepted and branch-cut rows;
   KotlinBottools #2): both keep a tracking board in its own line, its units not yet filed passing the check; branch-cut records the branch and
   writes no stages. It needs no browser, and runs on its own too (node verify/cases-tracking-plan-events.js). */
if (runs()) try { require("./cases-tracking-plan-events.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a tracking issue's plan-accepted and branch-cut cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A tracking board's unit dependencies before its units are filed (verify/cases-unit-blockers.js; plan/RULES.md §3, unit.blockedBy;
   dated 49, KotlinBottools #2): unit.blockedBy names a unit not filed yet by its number ({ unit: k }), check.js accepts it, sub-issues-filed and
   fill.js write it as the issue number once that unit is filed, the template draws it (the Landing Order's arrows, "depends on", "blocked by")
   and the repository work board names it by its slug. It needs no browser, and runs on its own too (node verify/cases-unit-blockers.js). */
if (runs()) try { require("./cases-unit-blockers.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a tracking board's unit dependencies before filing cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A tracking board's "plan" step and a nested tracking board's roadmap item (verify/cases-tracking-step-plan.js;
   KotlinBottools #2): facts.step "plan" or "planning" on a tracking board reads as its architecture step (or the step it stands at past it) and opens no
   plan pass, an issue board unchanged; a tracking board with a parent takes plan.roadmap, the item carrying its section of the parent's roadmap.md,
   nothing invented where no source names it. Its rendered Card needs a browser; it runs on its own too (node verify/cases-tracking-step-plan.js). */
if (runs()) try { require("./cases-tracking-step-plan.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a tracking board's plan step and its parent's roadmap item cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The team-raised retime (verify/cases-retime.js; plan/RULES.md §4, the retime row; KotlinBottools #2's sizing sent as midnight): one event's recorded time
   corrected in every place the record holds it, with one notes.corrections entry; refused, nothing written, where the old time is not on record, another
   event is named at it, it bounds a stretch when the run was not running, or the new one crosses a neighbouring bound; a day change moving its trail
   entry; a landed board kept as it closed; a sub-issue's tracking board moving with it; --view; raised again, a duplicate. It needs no browser, and runs
   on its own too (node verify/cases-retime.js). */
if (runs()) try { require("./cases-retime.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the retime cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }
/* reword, one event's recorded text reworded, and a run's own retime and reword (verify/cases-reword.js;
   KotlinBottools #25's four texts): every place the event's record holds the passage reworded, one notes.corrections
   entry, the refusals, the duplicate, the tracking board's mirror, --view, and the run's limits. Runs on its own too (node verify/cases-reword.js). */
if (runs()) try { require("./cases-reword.js")({ sk, out, targets }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the reword cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The event's time held to its arrival (verify/cases-arrival.js; plan/RULES.md §4, "The event's time"; runs sent facts.at guessed or rounded): with
   apply-event.js --arrived, a facts.at that is missing or more than 2 minutes from the arrival time is replaced by it and the summary's arrival line
   says so, one within it kept. A newly raised or resolved open point's time is held to bounds instead: kept when it is not after the arrival plus
   the tolerance and, for a resolved time, not before the last event that still showed the point open (the board's last event, where it is a report of the run's),
   replaced by the arrival time only outside them, the line naming the bound it crossed, and stamped when missing (a carried point not read; a newly raised one bound
   from above alone). Without --arrived nothing changes; --at still wins; a bad --arrived a usage error. It needs no browser, and runs on
   its own too (node verify/cases-arrival.js). */
if (runs()) try { require("./cases-arrival.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the event's time held to its arrival cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The progress notes' index (verify/cases-progress-index.js; plan/RULES.md §3, "Progress notes"): every note a run writes reaches the step panel, its slug
   its writer's own; the watcher needs no event, runs only where .live is git-ignored and stops by itself. It needs no browser. */
if (runs()) try { require("./cases-progress-index.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the progress notes' index cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The Document step's last task, a view copy followed and left until it has landed, the fill's impact lists, the landed summary's enrich (verify/cases-doc-landing.js).
   It needs no browser, and runs on its own too (node verify/cases-doc-landing.js); the follow in a browser is
   verify/browser-view-follow.js, run only when a person asks for it. */
if (runs()) try { require("./cases-doc-landing.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the document-landing and view-copy cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The team-raised seed (verify/cases-seed.js): the seeding of a sized alone, board-less, so a level-1 branch carries the
   repository's pending corrections, its unit on its tracking board marked complete; no board laid; raised again, nothing; its refusals. It needs no browser, and runs
   on its own too (node verify/cases-seed.js). */
if (runs()) try { require("./cases-seed.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the seed cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The team-raised unit-landed (verify/cases-unit-landed.js): after the merge of a unit with no board, with --view, the
   standing rule's landed move on its tracking board's view copy alone; at the tracking issue's last unit (by unit-landed or a sub-issue's landed) the tracking board
   lands once its impact is reconciled; the seeding gate on the unit's merge, the copy kept for its enrichment, reseed; its refusals. It needs no browser, and runs on
   its own too (node verify/cases-unit-landed.js). */
if (runs()) try { require("./cases-unit-landed.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the unit-landed cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The built milestone on the fast path (verify/cases-built-milestone.js): landed writes it from the landing's
   record, once, a built milestone already there kept, none without a merge sha; the tracking board's own landing at its last unit is in verify/cases-unit-landed.js.
   It needs no browser, and runs on its own too (node verify/cases-built-milestone.js). */
if (runs()) try { require("./cases-built-milestone.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the built-milestone cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A foundation on the fast path (verify/cases-foundation.js; plan/RULES.md §4, "The foundation"): a sized with no board lays it, applies the
   event, re-embeds the parent tracking board and regenerates the live repository work board; its facts each from the first source that tells
   it; a slug the registry does not know; a failure leaves nothing; the fill read from the data, a board past its plan's acceptance with its Gap
   unwritten refused. It needs no browser, and runs on its own too (node verify/cases-foundation.js). */
if (runs()) try { require("./cases-foundation.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("a foundation on the fast path cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* A tracking plan lands, then files (verify/cases-option-d.js); a fill merges onto the latest board, event and
   fill at once losing neither (verify/cases-fill.js); a board keeps no sizing, the "waiting on you" labels and the event notes (verify/cases-work-levels.js); an archived system
   holds no colour (verify/cases-archived-colours.js); a qa pass is named "Quality Review N" by the scripts and the template, never by free text
   (verify/cases-quality-review.js); every name a board shows from passnames.js and the templates' names block, the older wording reworded
   and failed in flight (BOARD WORDING), the classes that carry their element's type, the worked example's state-only record
   (verify/cases-board-wording.js, dated 41). The defects found in the Design tab's review
   (verify/cases-design-tab-defects.js): a row's name through codeOnly() at every site and nameText() in its attributes, a letter-prefixed
   section number ("§R2"), a count and its noun agreeing on every template, a step's file list one path per line, and the scripts' messages in
   the current vocabulary. The code label on every template and an option's signature drawn beneath its short name (verify/cases-code-label.js,
   dated 42). A step's files, and the As built inspector's Files, nested by their folders, every folder line a
   toggle (verify/cases-file-tree.js, dated 43). The Gap cell's marks, the evidence count label, the bold
   lead, the where chip and the baseline chip, and a row's where drawing its code spans as code (verify/cases-gap-marks.js,
   dated 44). The questions a halt puts to the user in any step, with their options, on the visit the halt
   ended and answered when it ends (verify/cases-halt-questions.js, dated 45). A halt during a fix step
   named by its route alone, "Halted at Correction", "Halted at Resolution", never its pass (verify/cases-halt-fix-step.js,
   dated 50). The internal-names list's one home: nomenclature/internal-names.md read by the finding
   tool, and namerefs.js's finds on it, each name at its strength and each approval-flow form (verify/cases-internal-names.js).
   A Quality Review's findings line, the count, then the severities, then the kinds ("18 findings (2 minor, 16 other; 3
   documentation, 15 code)"), and a run's step by its name in the waiting card's "resumes at" and the chain summaries
   (verify/cases-findings-line.js, dated 51). A Quality Review's checks labelled "documentation check", "code
   check", "test check", the older "documentation review" reworded and failed in flight (verify/cases-check-labels.js).
   The Design tab's changes: a Verdict statement's section chip, the Verdict cell's count labels, a unit's PR and merge chips copied
   from its own board (unit.landing), and check.js's UNQUOTED PATH warning (verify/cases-design-tab-proposals.js).
   A change that touches no published artifact, release.nothingPublished: check.js's fails and warnings on an issue board and on a
   tracking board's unit entries, the Consequences Tab's version Badge reading "nothing published", its probe and the fixture boards for a
   browser check (verify/cases-nothing-published.js, dated 59). A change that lands into a version already set and not yet released,
   release.rides: check.js's fails and warnings on an issue board and on a tracking board's unit entries, the version Badge reading "rides
   <version>, unreleased" in place of the version, its probe and the fixture boards for a browser check (verify/cases-release-rides.js,
   dated 67). A halt in the Document step applying the
   tasks it carries, as a document event does, a halt raised again with them bringing its visit's snapshot to them, and the facts an event
   carries and does not read named in the fast path's summary (verify/cases-halt-tasks.js,
   KotlinBottools #24). A Document task's recorded start or finish corrected by a fill (fill.js wip.document), on the board and the
   saved visit copies holding it, with one notes.corrections entry, and refused, nothing written, where it would move a state, cross a bound or
   name what it may not (verify/cases-task-times.js, KotlinBottools #24).
   A stage's steps nested to any depth (verify/cases-nested-steps.js; dated 61): the plan's
   "below" list, the step-complete event on the fast path, the records through a revised table, the numbers, marks and count Labels.
   A researched that names no documents read as nothing to research, a small fix's line with
   no research step, and the defects that came with them: a re-pass kept by researched, the placeholder check and quoted text, the filed units'
   summaries, the template classes' type words, a fill's new rows pending (verify/cases-researched-nothing.js, the researched-no-research change).
   The plan stages on the issue board (verify/cases-plan-stages.js; plan/RULES.md §3, "The plan stages", "The late update"): seeded with the pass,
   moved by plan-stage, a stage passed over recorded by late-update with no time, closed by plan-accepted; the refusals; check.js; the mirror; the
   template's plan-stage list, Disclosures, Pills and reconstruction, run in a vm with no browser.
   The architecture stages on the tracking board (verify/cases-arch-stages.js; plan/RULES.md §3, "A multi-system run's architecture step"): seeded
   at researched, moved by plan-stage and late-update, report closed and write consequences opened by the sign-off with the board kept at its
   architecture step, closed by plan-accepted; the refusals; check.js; the template's architecture-stage list, Disclosures and reconstruction.
   The verdicts at plan acceptance (verify/cases-verdicts.js; plan/RULES.md §4, "The verdicts at plan acceptance"): plan-accepted's facts.verdicts
   written on the fast path, a row's entry whole or not at all, the rows left to the fill named, the stage's end after it applying at once, written
   once, never a failed event, a tracking board's unit rows, and a fill that replaces the statements named.
   The wait rule, the late update of an implementation stage and a fix pass the user finished (verify/cases-late-implementation.js; plan/RULES.md §2,
   "Waits on the user are not active time", §3, "The late update of an implementation stage"): a wait opened and ended by
   whatever event leaves the board recording what the run waits on, by that event; a stage built while the run was halted recorded done with no
   time, the stage made current unstamped, the step unmoved, the refusals; the fixes' sub-step closed by the run's report after the wait; the
   template's Pill and finish chip, run in a vm with no browser.
   The stage list's id column (verify/cases-stage-id-column.js; a defect): an id of any length never over its name, in the WIP Panel's list
   and in the step Panel's Disclosures, the CSS, the sites and the markup checked with no browser, and the fixture boards for a browser check.
   The Source Tab (verify/cases-source-tab.js; plan/RULES.md §1, "The Source Tab"): an issue board's plan forms, Plan, Annotated plan and
   Redline, rendered into the plandoc block at every embed and event, elided, checked by check.js, kept by splice, the board still the
   template plus its data; the Tab's sub-Tabs, remembered form and links to plan.md; the plan views and copies at twice their measure, in a
   browser at 1920 and 390 px.
   The work boards' sound (verify/cases-sound.js; GUIDANCE.md §6, "Sound"; dated 68): one module, its one source written into the three work-board
   templates, what a run completed between two of its states, announced once across the boards of one machine and only once the page was
   clicked, the switch, the clips' words against sounds.json, sounds.js copying the clips into a checkout's live view, its probe; run in a vm with no browser.
   The system types and the adoption state (verify/cases-system-types.js; system/RULES.md §7; dated 69): the registry's three fields and their
   checks, a part taking its parent's values, delinquent worked out, the copy at the stamp and its checks, the state templates' one block and
   their glue, the names against R-151's terms where that checkout is at hand, its probe; no browser.
   Each runs on its own too. */
[["./cases-sound.js", "the work boards' sound"], ["./cases-system-types.js", "the system types and the adoption state"], ["./cases-design-tab-defects.js", "the Design tab's defects"],["./cases-design-tab-proposals.js", "the Design tab's approved proposals"], ["./cases-option-d.js", "a tracking plan lands, then files"], ["./cases-fill.js", "a fill merges onto the latest board"], ["./cases-work-levels.js", "a board keeps no work level"], ["./cases-archived-colours.js", "an archived system holds no colour"], ["./cases-quality-review.js", "a qa pass is named Quality Review N"], ["./cases-board-wording.js", "the board's names and classes"], ["./cases-code-label.js", "the code label and an option's signature"], ["./cases-file-tree.js", "a step's files nested by their folders"], ["./cases-gap-marks.js", "the Gap cell's marks"], ["./cases-halt-questions.js", "the questions a halt puts to you"], ["./cases-halt-fix-step.js", "a halt during a fix step named by its route alone"], ["./cases-internal-names.js", "the internal-names list read by the finding tool, and namerefs.js's finds on it"], ["./cases-findings-line.js", "a Quality Review's findings line and the run's step names"], ["./cases-check-labels.js", "a Quality Review's checks by their labels"], ["./cases-wip-stages.js", "the stage view, the plain system and the carried entries"], ["./cases-nested-steps.js", "a stage's nested steps: the table, step-complete, the records, the numbers and marks"], ["./cases-termrefs.js", "the element names, read from the glossary and warned on"], ["./cases-nothing-published.js", "release.nothingPublished: the checks and the version Badge"], ["./cases-release-rides.js", "release.rides: the checks and the version Badge"], ["./cases-halt-tasks.js", "a halt's Document tasks and the unread facts"], ["./cases-task-times.js", "a Document task's times corrected by a fill"], ["./cases-researched-nothing.js", "a researched with nothing to research, a small fix's line and the defects that came with them"], ["./cases-plan-stages.js", "the plan stages on the issue board: plan-stage, late-update, the WIP Panel and the step Panel"], ["./cases-arch-stages.js", "the architecture stages on the tracking board: plan-stage, late-update, the sign-off, the phase Card and the step Panel"], ["./cases-verdicts.js", "the verdicts at plan acceptance: facts.verdicts on the fast path"], ["./cases-late-implementation.js", "the wait rule, the late update of an implementation stage and a fix pass the user finished"], ["./cases-stage-id-column.js", "the stage list's id column"], ["./cases-source-tab.js", "the Source Tab's plan forms"], ["./cases-childexit.js", "a child's exit kept wherever it did not answer as a case expects"]].forEach(([file, what0]) => {
  if (!runs()) return;
  try { require(file)({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
  catch (e) { report(`${what0} cases`, [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); } });

/* The header's switches (verify/cases-switches.js; dated 39): the theme switch drawn as a
   switch on every type and on the Markdown copies, the inspector switch where there is an inspector, both run against a stand-in for the DOM, the splice
   carrying the head's script, and the decision path's legend naming planned only where drawn. Its rendered cases need --browser; it runs on its own too. */
if (runs()) try { require("./cases-switches.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the header's switches cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The inspector's Hide button (verify/cases-inspector-hide.js; dated 46): in each template's
   inspector, one state with the inspector switch, the focus moved to the switch, added to an inspector drawn before it, its probe and the
   splice. Its rendered cases need --browser; it runs on its own too. */
if (runs()) try { require("./cases-inspector-hide.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the inspector's Hide button cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The C4 DSL reader's keyword identifiers (verify/cases-dsl-keyword-id.js; a defect, dated 47): each
   board's parseDsl() and statelib.js dslElements() read "model = component …" as the element, and check-board.js fails, without a browser,
   an element named by a block keyword and a reference to an element the model does not define. It runs on its own too. */
if (runs()) try { require("./cases-dsl-keyword-id.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the C4 DSL reader's keyword identifiers cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The marks' classes (verify/cases-mark-classes.js; dated 48): the in-progress FullPulse,
   the column's, the up-next Ring and the live dot's FillPulse each a class carrying its type word, on the issue board and repository work
   board templates, the mark-classes probe failing a board drawn before, and check-board.js counting the marks; the visible wording (no
   "glow" a reader sees) and the mark-class browser fixture current with the templates. It runs on its own too. */
if (runs()) try { require("./cases-mark-classes.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the marks' classes cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The StepBar (verify/cases-stepbar.js): the issue board's progress
   strip and the tracking board's WIP strip, a tracking issue's chain on the state boards' roadmap and on the repository work board's rows,
   each a StepBar of labelled chevrons, done, current or to come, the current step's marks where it carried them; one CSS block in the four
   templates, board.js writing chain.units, the stepbar probe, and the fixture boards for a browser check. It runs on its own too. */
if (runs()) try { require("./cases-stepbar.js")({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { report("the StepBar cases", [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); }

/* The org work board (verify/cases-org-board.js): the generator's two forms, a private repository named nowhere, a board linked on its default branch or its run's branch or
   not at all, the links' form by where the board is opened, check.js's kind and the writers' one path for internal names. It needs no browser, and runs on its own too (node verify/cases-org-board.js). */
if (runs()) try { require("./cases-org-board.js")({ sk, out, node, stub, withData, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the org work board's cases: ${e.message}`); linkFailures++; }


/* The private repositories (verify/cases-private-names.js; plan/RULES.md §1, "Private repositories"): the one rule
   (system/scripts/privaterefs.js) and its list, every board writer cutting a quoted name to "…" and refusing any other text that names one, both
   checkers failing a board that still names one, the verification reading no live GitHub. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-private-names.js")({ sk, out, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the private repositories' cases: ${e.message}`); linkFailures++; }

/* The sweep of a rule that can fail boards and its warning stage (verify/cases-sweep.js; GUIDANCE.md §11, "A rule that can fail boards: the sweep and
   its warning stage"): the record and the stage (system/scripts/sweeplib.js), the sweep (system/scripts/sweep.js), the
   checks warning and the writers refusing only a text newly written while the stage stands, a seeding carrying a view copy's kept text, and the
   stage's end at the fixes' landing. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-sweep.js")({ sk, out, targets, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the sweep's cases: ${e.message}`); linkFailures++; }

/* The carry merges (verify/cases-carry-merge.js; plan/RULES.md §4, "The carry merges"): lib.js carryMerge() (what the landing
   owns the copy's, what the tracked board changed since the landing its own, any other conflict refused), the seeding keeping a later docs landing's changes and
   re-copying the excerpts, a conflict carrying neither copy of the landing, the seeding order (a tracking board written after the copies inside it, so its unit
   keeps unit.landing), and lib.js writeBlock() in the page's line endings. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-carry-merge.js")({ sk, out, targets, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the carry merge cases: ${e.message}`); linkFailures++; }

/* The team-raised backfill-start (verify/cases-backfill-start.js; plan/RULES.md §4, its row): a tracking board laid after its units
   started, not started (new.js --step none), each unit's start recorded at its recorded time in the order the units started, a unit whose board has landed landed
   at its merge by the standing rule, one correction entry each, a duplicate raised again, its refusals. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-backfill-start.js")({ sk, out, targets, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the backfill-start cases: ${e.message}`); linkFailures++; }

/* The mark of a board being updated (verify/cases-updating.js; plan/RULES.md §3, "Live updates"; GUIDANCE.md §11, "A board being updated"):
   plan/scripts/updating.js sets wip.updating { since } and clears it, embedded; check.js warns while it stands; the issue-board template's live indicator
   reads "LIVE · updating", its dot still. It needs no browser, and runs on its own too. */
if (runs()) try { require("./cases-updating.js")({ sk, out, targets, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
catch (e) { console.log(`FAILED   the updating mark's cases: ${e.message}`); linkFailures++; }

/* The display build's case files (verify/cases-prp-*.js; verify/slots.json): each its own section, in name order, so every part counts the same
   sections wherever the tree holds the same files; each is given the helpers every case group is given, and runs on its own too. */
fs.readdirSync(__dirname).filter(f => /^cases-prp-[\w-]+\.js$/.test(f)).sort().forEach(f => {
  if (!runs()) return;
  try { require("./" + f)({ sk, out, targets, dumpDom, inner, chrome, checker, embedJs, checkJs, node, stub, withData, historyRepo, NEEDS_BROWSER, notRun }).forEach(([what, cases]) => report(what, cases)); }
  catch (e) { report(`${f} cases`, [["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]]); } });

/* A part (the header): its result, written whole (beside it, then renamed), and no rendering or record; the files it ran on must not have
   changed while it ran */
if (PART) {
  const fp = fingerprint(), pass = !failures && !devFailures && !linkFailures && fp === FP_START, s = Math.round((Date.now() - T0) / 1000);
  const res = { part: `${PART.k}/${PART.n}`, k: PART.k, n: PART.n, sections: SECTION, ran: Array.from({ length: SECTION }, (x, i) => i).filter(i => i % PART.n === PART.k - 1).length,
    fingerprint: FP_START, pass, failed: FAILED_GROUPS.concat(devFailures ? [`deviation.js on ${devFailures} template(s)`] : [], fp !== FP_START ? ["the skill's files changed while the part ran"] : []),
    notRun: notRunTotal, renderingsNotRun: domSkips, childEnds: CHILD_ENDS.concat(CHILD.take().map(e => ({ group: null, child: e }))), seconds: s, node: process.version, finished: new Date().toISOString() };
  fs.mkdirSync(PARTS, { recursive: true });
  const file = path.join(PARTS, `part-${PART.k}of${PART.n}.json`), tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(res, null, 2) + "\n"); fs.renameSync(tmp, file);
  console.log(`\npart ${res.part}: ${res.ran} of ${SECTION} sections, ${pass ? "passed" : "FAILED (" + (res.failed.join("; ") || "a group above") + ")"}, ${s} s; result in ${file}`);
  if (res.childEnds.length) console.log(`  ${res.childEnds.length} child process${res.childEnds.length === 1 ? "" : "es"} ended abnormally in this part (kept in its result): ${res.childEnds.map(e => e.child).join(" | ")}`);
  console.log(pass ? `record once every part has passed: node verify/verify-templates.js --parts ${PARTS}${root ? ` --root ${root}` : ""}` : "run this part again once its cause is fixed; the other parts' results stand while the files are unchanged");
  process.exit(pass ? 0 : 1);
}
/* The record after parts: every part of one count there, each passed, on the files as they are now; otherwise nothing is recorded */
const partsProblem = !PARTS ? null : (() => {
  let got; try { got = fs.readdirSync(PARTS).filter(f => /^part-\d+of\d+\.json$/.test(f)).map(f => { try { return JSON.parse(fs.readFileSync(path.join(PARTS, f), "utf8")); } catch (e) { return { bad: f }; } }); }
  catch (e) { return `no parts in ${PARTS} (${e.code || e.message})`; }
  if (got.some(p => p.bad)) return `a part's result does not read: ${got.filter(p => p.bad).map(p => p.bad).join(", ")}`;
  const ns = [...new Set(got.map(p => p.n))];
  if (ns.length !== 1) return ns.length ? `parts of more than one count in ${PARTS} (${ns.join(", ")}): keep one count` : `no parts in ${PARTS}`;
  const n = ns[0], fp = fingerprint(), missing = [], failed = [], stale = [];
  for (let k = 1; k <= n; k++) { const p = got.find(x => x.k === k);
    if (!p) missing.push(`${k}/${n}`); else if (p.fingerprint !== fp || p.sections !== SECTION) stale.push(`${k}/${n}`); else if (!p.pass) failed.push(`${k}/${n}`); }
  return missing.length ? `part${missing.length > 1 ? "s" : ""} ${missing.join(", ")} not run` : stale.length ? `part${stale.length > 1 ? "s" : ""} ${stale.join(", ")} ran on other files than these: run ${stale.length > 1 ? "them" : "it"} again`
    : failed.length ? `part${failed.length > 1 ? "s" : ""} ${failed.join(", ")} failed` : null;
})();
if (PARTS) console.log(partsProblem ? `parts: ${partsProblem}` : `parts: all ${SECTION} sections passed in their parts, on these files`);
/* the record's closing line counts the cases and renderings the parts did not run without a browser */
if (PARTS && !partsProblem) fs.readdirSync(PARTS).filter(f => /^part-\d+of\d+\.json$/.test(f)).forEach(f => { const p = JSON.parse(fs.readFileSync(path.join(PARTS, f), "utf8")); notRunTotal += p.notRun || 0; domSkips += p.renderingsNotRun || 0; });
const today = new Date().toISOString().slice(0, 10);
const COMMENT ="Written by verify/verify-templates.js: each template's sha256 (line endings normalised to LF) at its last verification, when every check that needs no browser passed (its modes: \"--auto --no-browser\"; a run with --browser, made only when a person asks for it, lists the browser passes instead). check-board.js --auto and check.js --auto trust a template only while its hash matches. Each template's history lists every verified version, its text kept in verify/history/<file> for system/scripts/splice.js's three-way merge. verify/history/ is a local cache, kept out of the .github mirror: a version whose file is missing (or no longer hashes to its sha256) is rebuilt on demand by system/scripts/history.js from the git history of SpartanLaboratories/claude-global (skills/dashboards/<template path>), then of the mirror (SpartanLaboratories/.github, claude/skills/dashboards/<template path>, and for a version still missing the path its cached copy once had there, claude/skills/dashboards/verify/history/<its file>), from a local clone of either with --history-repo, else through gh api, matched by this sha256 and written back; a version nothing matches is warned on, and with none left the splice is two-way.";
targets.forEach(t => {
  const tpl = fs.readFileSync(t.path, "utf8"), results = [];
  t.fixtures.forEach(fx => {
    const label = fx ? path.basename(fx, ".json").replace(/\.plan$/, "") : "placeholder";
    const dir = path.join(out, path.basename(t.file, ".html") + "-" + label);
    fs.mkdirSync(dir, { recursive: true });
    const page = path.join(dir, t.block === "board" ? "index.html" : t.block ? "dashboard.html" : "index.html");
    fs.writeFileSync(page, fx ? withData(tpl, t.block, fs.readFileSync(fx, "utf8")) : tpl);
    if (t.block) fs.writeFileSync(path.join(dir, t.block === "board" ? "board.js" : "plan.js"), require(path.join(SKILL, "plan", "scripts", "lib.js")).sidecarText(t.block, fx ? fs.readFileSync(fx, "utf8") : "{}"));
    MODES.forEach(m => {
      /* without --browser: check-board.js --auto --no-browser (the palette, the DSL's dashes, the links, the features, the state block, the
         names); the rendering is the template plus its fixture, so it needs no browser pass either */
      const r = cp.spawnSync(process.execPath, [checker, page, ...(BROWSER ? ["--out", dir] : []), ...m], { encoding: "utf8" });
      const lines = (r.stdout || "").split(/\r?\n/);
      results.push({ fixture: label, mode: m.join(" ") || "light", pass: r.status === 0, bad: lines.filter(l => !/^CHECK note:/.test(l) && /FAIL|ERROR|NOT VISIBLE|NO LEGEND|MISSING|WRONG|DEAD|TOO MANY|HORIZONTAL|GRADE REFERENCE|LEVEL REFERENCE|RAW UTC STAMP|PALETTE IN STATUS HUE|IMPACT SHOWS PLANNING|DASHED NOT PLANNED|FOOTER NOT IN ITS FORM|STATE |EMBED DIFFERS|PART UNKNOWN|DSL KEYWORD ID|DSL UNKNOWN ELEMENT|NOT RUN/.test(l)) });
    });
  });
  const ok = results.every(r => r.pass);
  console.log(`${ok ? "verified" : "FAILED  "} ${t.name}${root ? " (" + path.relative(path.resolve(root), t.path).split(path.sep).join("/") + ")" : ""}: ${results.filter(r => r.pass).length}/${results.length} ${BROWSER ? "passes" : "renderings checked without a browser"}`);
  results.filter(r => !r.pass).forEach(r => console.log(`  ${r.fixture} · ${r.mode}: ${r.bad.join(" | ")}`));
  if (!ok) { failures++; return; }
  if (linkFailures) { console.log(`  not recorded: a case group above failed`); failures++; return; }
  if (partsProblem) { console.log(`  not recorded: ${partsProblem}`); failures++; return; }
  /* a Tab label still a placeholder (the template's labels block; verify/slots.js labels): never recorded, so never placed */
  const labelsLeft = require("./slots.js").labelProblems(tpl);
  if (labelsLeft.length) { console.log(`  not recorded: ${labelsLeft.join("; ")}`); failures++; return; }
  const { file, key } = recordFile(t.path);
  let rec = {}; try { rec = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { /* first record */ }
  rec.$comment = COMMENT;
  rec.templates = rec.templates || {};
  /* the history (system/scripts/splice.js reads it): every verified version of the template, its text kept in history/ beside verified.json,
     so a board made from an older version is spliced three ways from the version it was made from */
  const prevRec = rec.templates[key] || {}, hist = Array.isArray(prevRec.history) ? prevRec.history.slice() : [];
  if (!hist.some(v => v.sha256 === sha(tpl))) { const hb = path.basename(t.file, ".html"), hf = `${hb}/${sha(tpl).slice(0, 12)}.html`; fs.mkdirSync(path.join(path.dirname(file), "history", hb), { recursive: true }); fs.writeFileSync(path.join(path.dirname(file), "history", ...hf.split("/")), norm(tpl)); hist.push({ sha256: sha(tpl), verified: today, file: hf }); }
  rec.templates[key] = { sha256: sha(tpl), verified: today, fixtures: [...new Set(results.map(r => r.fixture))], modes: MODES.map(m => m.join(" ") || "light"), history: hist };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  /* through a temporary file and a rename (lib.js atomicWrite()): an event or a check reading the record meanwhile (deviation.js verified())
     never reads half of it and takes the template for unverified */
  require(path.join(SKILL, "plan", "scripts", "lib.js")).atomicWrite(file, JSON.stringify(rec, null, 2) + "\n");
});
if (devFailures) console.log(`\ndeviation.js failed its cases on ${devFailures} template(s): fix system/scripts/deviation.js`);
console.log(failures ? `\n${failures} template(s) failed: not recorded; fix them and run again` : BROWSER ? `\nall templates verified; screenshots in ${out}`
  : `\nall templates verified by the checks that need no browser (${notRunTotal} case(s) and ${domSkips} rendering(s) that need one not run: the user checks the change in a browser)`);
process.exit(failures || devFailures || linkFailures ? 1 : 0);
