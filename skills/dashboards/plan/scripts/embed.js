#!/usr/bin/env node
// Embed a board's data file into its board, verbatim, so the board renders from one committed file (GUIDANCE.md §3).
//   node embed.js <folder>            a plan folder (plan.json → dashboard.html, block "plan")
//                                     or docs/plans itself (board.json → index.html, block "board")
//   node embed.js <folder> --check    exit 1 if the embedded copy differs from the data file
//   node embed.js <folder> --refresh-excerpts   re-copy every statement's excerpt from the plan section it names (plan/RULES.md §2,
//                                     "Statements"), once a fill has judged that every statement still rests on its changed section
//   node embed.js <folder> --refresh-excerpt <statement> [--refresh-excerpt <statement> …]   re-copy the named statements' excerpts
//                                     alone, each judged to rest still on its changed section, the others kept as copied; a statement
//                                     is "<row id>.verdict.statements[<n>]" or ".asBuilt.statements[<n>]", or with "rows[<i>]" for the row
//                                     id, or as check.js names it; one that is not on the board, or whose section is gone, refuses the
//                                     embed, nothing written
// Every file goes through a temporary file and a rename (lib.js atomicWrite()), so no reader sees half of one.
// On an issue board it first links every issue the board names to that issue's board where its dashboard.html exists in this tree,
// and clears a link to one that does not (plan/RULES.md §1): a tracking board's units (unit.board), the parent tracking issue
// (parent.board) and every other issue (issueBoards); on a board in flight it takes each system's status and board from the registry
// (lib.js refreshSystems()). On a tracking board it also mirrors the live run of each unit in progress
// from that sub-issue's own plan.json (unit.live, plan/RULES.md §3). It copies the excerpt of every statement's reference (verdict
// and as-built statements: the referenced Markdown section's heading, first paragraph and hash) where none is copied yet for that
// reference, and keeps one already copied (plan/RULES.md §2, "Statements"). plan.json is rewritten only when a link, a mirror or an
// excerpt changed. An excerpt, as every quoted text, has a private repository's name cut to "…"; any other text of a board that names one,
// an issue board's or a work board's, refuses the embed, nothing written (plan/RULES.md §1, "Private repositories"; privaterefs.js).
// A sub-issue's board then re-embeds its parent's tracking board (the enclosing folder, when it holds the parent's plan.json and
// dashboard.html), so every event of a unit's run reaches the tracking board, not only the first.
// Beside the board it writes the live sidecar (plan/RULES.md §1, "plan.js"): plan.json → plan.js, board.json → board.js, the data
// file verbatim as a script the board re-loads while its run is live and redraws from. --check also holds the sidecar to the file.
// For an issue board it then renders the Markdown the board links into self-contained HTML copies under the tree's git-ignored
// docs/plans/.live/docs/ (mdcopy.js), which the board opens in place of the .md when they are on disk; never where .live/ is not ignored.
// A view copy's folder (docs/plans/.live/view/<folder>/, plan/RULES.md §4, "The live view of a landing") embeds like any board's: its links,
// units' runs, excerpts and copies resolved from the tracked folder it stands for, its <base> line kept, and its parent re-embedded only as
// the parent's own view copy, never the tracked board.
// The display build's slots (verify/slots.json) mirror more of each unit's own board onto its tracking board's row at every embed, as unit.tests
// is: its dump figure (rows[].unit.dump), its dates as the repository work board holds them (rows[].unit.dates) and its run (rows[].unit.run);
// one that throws is named in the result and on stderr, and the embed goes on.
"use strict";
const fs = require("fs"), path = require("path");
const { readBlock, writeBlock, resolveBoard, parentFolder, SIDECAR, sidecarText, readSidecar, viewSource, viewOf, withViewBase, setViewLinks, atomicWrite, lockTree, treeRoot } = require("./lib.js");

function target(dir) {
  if (fs.existsSync(path.join(dir, "plan.json"))) return { json: path.join(dir, "plan.json"), html: path.join(dir, "dashboard.html"), js: path.join(dir, SIDECAR.plan), id: "plan" };
  if (fs.existsSync(path.join(dir, "board.json"))) return { json: path.join(dir, "board.json"), html: path.join(dir, "index.html"), js: path.join(dir, SIDECAR.board), id: "board" };
  throw new Error(`${dir} holds neither plan.json nor board.json`);
}
function same(dir) {
  const t = target(dir), html = fs.readFileSync(t.html, "utf8"), body = readBlock(html, t.id);
  if (body == null) return { t, same: false, reason: `no ${t.id} block` };
  let embedded; try { embedded = JSON.parse(body); } catch (e) { return { t, same: false, reason: "the embedded copy does not parse: " + e.message }; }
  const file = JSON.parse(fs.readFileSync(t.json, "utf8"));
  if (JSON.stringify(embedded) !== JSON.stringify(file)) return { t, same: false };
  const side = readSidecar(t.js, t.id);
  if (side.error) return { t, same: false, reason: `the sidecar ${path.basename(t.js)} is ${side.error}` };
  return { t, same: JSON.stringify(side.data) === JSON.stringify(file), reason: `the sidecar ${path.basename(t.js)} differs` };
}
/* An issue board's issue links and its units' runs are resolved from the folders on disk before it is embedded (lib.js
   linkIssueBoards); plan.json is rewritten first, keeping its line endings, so the board still embeds the committed file verbatim. */
/* The display build's mirrors on a board (verify/slots.json), each owned by one job: t the board's kind (target()), src the folder its
   units' boards are read from, data its plan, read and rewritten in place, linked the list each change pushes its line to, dir the folder
   written (a view copy's, or src), opts embedOne()'s. Run by embedOne() and by apply-event.js writeBoard(), so an event that rewrites a
   tracking board leaves its units' mirrors as embed.js would (plan/RULES.md §3). Returns the messages of the mirrors that threw. */
function displayMirrors(t, src, data, linked, dir, opts) {
  const slotErrors = [];
  try {
  /* slot s103 begin */
  /* Each unit's dump figure on a tracking board (rows[].unit.dump; verify/fixtures/prp-contracts/unit.dump.json): its own board's impact.dump,
     recorded at its landing, summed over the dumps it lists ({ merge, dumps, changed, lines, classes, members as [at the base, after the merge],
     added and removed as { classes, members } counts }), mirrored at every embed as unit.tests is: written where the unit's board in this tree
     records one, cleared where it does not. A closed tracking board keeps the figures it closed with: one is written where its unit's board
     records it, none is cleared. No path is mirrored, only counts and the merge commit. */
  if (t.id === "plan" && data && data.kind === "tracking" && Array.isArray(data.rows)) {
    const L = require("./lib.js"), closed = require("./levels.js").boardClosed(data);
    const nat = v => Number.isInteger(v) && v >= 0 ? v : 0, len = v => Array.isArray(v) ? v.length : 0;
    const figure = sub => {
      const X = sub && sub.impact && typeof sub.impact === "object" ? sub.impact.dump : null, C = X && X.computed;
      if (!X || typeof X !== "object" || !Array.isArray(X.dumps) || !C || typeof C.merge !== "string" || !/^[0-9a-f]{7,40}$/i.test(C.merge)) return null;
      const ds = X.dumps.filter(d => d && typeof d === "object"), sum = f => ds.reduce((n, d) => n + f(d), 0);
      const side = (s, k) => sum(d => nat(d[s] && d[s][k]));
      return { merge: C.merge, dumps: ds.length, changed: ds.some(d => d.changed === true),
        lines: [side("before", "lines"), side("after", "lines")], classes: [side("before", "classes"), side("after", "classes")], members: [side("before", "members"), side("after", "members")],
        added: { classes: sum(d => len(d.classes && d.classes.added)), members: sum(d => nat(d.members && d.members.added)) },
        removed: { classes: sum(d => len(d.classes && d.classes.removed)), members: sum(d => len(d.members && d.members.removed)) } };
    };
    /* a view copy reads each unit's figure from the unit's fresh view copy (lib.js viewedFolder()), as check.js reads it: the dump is recorded at the landing, in the copy */
    setViewLinks(src !== dir, src !== dir ? L.viewParts(dir).root : null);
    try { data.rows.forEach(r => {
      if (!r || !r.unit || !Number.isInteger(r.unit.issue)) return;
      const want = figure(L.subIssuePlan(src, r.unit)), have = r.unit.dump == null ? null : r.unit.dump;
      if (JSON.stringify(have) === JSON.stringify(want)) return;
      if (want) { r.unit.dump = want; linked.push(`#${r.unit.issue}: dump figure mirrored from its board (${want.dumps ? (want.changed ? `classes ${want.classes[0]} → ${want.classes[1]}` : "the dumps did not change") : "no ABI dump"}, merge ${want.merge.slice(0, 7)})`); }
      else if ("dump" in r.unit && !closed) { delete r.unit.dump; linked.push(`#${r.unit.issue}: dump figure mirror cleared (no board of its own in this tree, or it records no dump figure)`); }
    }); } finally { setViewLinks(false); }
  }
  /* slot s103 end */
  } catch (e) { slotErrors.push(e.message); }
  try {
  /* slot s104 begin */
  /* The units' dates (a tracking board's rows[].unit.dates { created, landed }, drawn as its units' cumulative flow): each unit's row of the
     repository work board in this tree (docs/plans/board.json), its created and, once it has landed, its landed.date, each as a calendar day,
     copied at every embed of an open tracking board. A date the work board does not record keeps the one already mirrored (a work board written
     without the tracker records no filing date, and a date once recorded does not change); nothing is written while the tree holds no work
     board; a closed tracking board is kept as it closed. */
  if (t.id === "plan" && data && data.kind === "tracking" && !require("./levels.js").boardClosed(data)) {
    const root = treeRoot(path.resolve(src)), wbf = root ? path.join(root, "docs", "plans", "board.json") : null;
    if (wbf && fs.existsSync(wbf)) {
      const wb = JSON.parse(fs.readFileSync(wbf, "utf8")), byIssue = new Map(((wb && wb.rows) || []).filter(w => w && Number.isInteger(w.issue)).map(w => [w.issue, w]));
      const dayOf = v => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v == null ? "" : v).trim()); return m && !isNaN(Date.parse(m[1] + "T00:00:00Z")) ? m[1] : null; };
      (data.rows || []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)).forEach(r => {
        const w = byIssue.get(r.unit.issue); if (!w) return;
        const had = r.unit.dates && typeof r.unit.dates === "object" && !Array.isArray(r.unit.dates) ? r.unit.dates : {};
        const want = { created: dayOf(w.created) || dayOf(had.created), landed: (w.status === "landed" && w.landed ? dayOf(w.landed.date) : null) || dayOf(had.landed) };
        if (!want.created && !want.landed) return;
        if (Object.keys(had).sort().join() === "created,landed" && had.created === want.created && had.landed === want.landed) return;
        r.unit.dates = want;
        linked.push(`#${r.unit.issue}: dates mirrored from the repository work board (filed ${want.created || "not recorded"}, landed ${want.landed || "not recorded"})`);
      });
    }
  }
  /* slot s104 end */
  } catch (e) { slotErrors.push(e.message); }
  try {
  /* slot s105 begin */
  /* each unit's run record on an open tracking board (verify/fixtures/prp-contracts/unit.run.json; runrecord.js mirrorUnitRecords()):
     unit.run, mirrored from the unit's own board in this tree at every embed, landed units included, as unit.tests is; for a unit that is
     itself a tracking board, unit.runs, its units' runs two levels down, each read from that unit's own board (a closed one read as it
     closed, never written); cleared where no board is in the tree. A closed tracking board keeps what it closed with: nothing is backfilled.
     A view copy reads the units' boards as resolveBoard() does (its view links on). */
  if (t.id === "plan") {
    setViewLinks(src !== dir, src !== dir ? require("./lib.js").viewParts(dir).root : null);
    try { linked.push(...require("./runrecord.js").mirrorUnitRecords(data, src)); } finally { setViewLinks(false); }
  }
  /* slot s105 end */
  } catch (e) { slotErrors.push(e.message); }
  return slotErrors;
}
function embedOne(dir, opts) {
  const t = target(dir);
  /* a view copy (docs/plans/.live/view/, lib.js viewSource(); plan/RULES.md §4, "The live view of a landing") resolves its links, its
     units' runs, its excerpts and its rendered copies from the tracked folder it stands for, and keeps its <base> line */
  const src = (t.id === "plan" && viewSource(dir)) || dir;
  let json = fs.readFileSync(t.json, "utf8");
  const data = JSON.parse(json); // refuse to embed a file that does not parse
  setViewLinks(src !== dir, src !== dir ? require("./lib.js").viewParts(dir).root : null);
  /* opts.refresh: true re-copies every excerpt, a list of statements theirs alone (lib.js copyExcerpts()) */
  const refresh = opts && Array.isArray(opts.refresh) ? opts.refresh : !!(opts && opts.refresh);
  let linked; try { linked = t.id === "plan" ? resolveBoard(data, src, { refresh }) : []; } finally { setViewLinks(false); }
  /* the repository work board and the org work board name no private repository either (plan/RULES.md §1, "Private repositories"): an issue's
     title has the name cut to "…", any other text that names one throws, nothing written (privaterefs.js; an issue board's is resolveBoard()'s) */
  if (t.id === "board") linked.push(...require("../../system/scripts/privaterefs.js").guardBoard(data, undefined, "board.json"));
  /* the display build's mirrors (displayMirrors()); one that throws is named in the result, the embed goes on */
  const slotErrors = displayMirrors(t, src, data, linked, dir, opts);
  if (linked.length) { const eol = /\r\n/.test(json) ? "\r\n" : "\n"; json = (JSON.stringify(data, null, 2) + "\n").replace(/\n/g, eol); atomicWrite(t.json, json); }
  let html = writeBlock(fs.readFileSync(t.html, "utf8"), t.id, json);
  /* an issue board's plan in its Source Tab (sourceviews.js; plan/RULES.md §1, "The Source Tab"): its forms rendered from the folder's plan.md at
     every embed, into the board's second data block, where the page has one (a board on a template older than the Tab has none) */
  let views = null;
  if (t.id === "plan" && readBlock(html, "plandoc") != null) { const V = require("./sourceviews.js").viewsBlock(data, src, readBlock(html, "plandoc")); html = writeBlock(html, "plandoc", V.text); views = V.note; }
  if (src !== dir) html = withViewBase(html, dir, src);
  atomicWrite(t.html, html);
  atomicWrite(t.js, sidecarText(t.id, json));
  /* the rendered copies of the Markdown the board links, in the tree's git-ignored docs/plans/.live/docs/ (mdcopy.js; plan/RULES.md §1):
     a cache of this machine, so a failure here never fails the embed */
  let copies = null;
  if (t.id === "plan" && !(opts && opts.copies === false)) { try { copies = require("./mdcopy.js").copyBoardDocs(data, src); } catch (e) { copies = { wrote: [], skipped: "the copies failed: " + e.message }; } }
  return { ...t, bytes: Buffer.byteLength(json), linked, data, copies, views, ...(slotErrors.length ? { slotErrors } : {}) };
}
/* Embed a folder; for a sub-issue's board, then re-embed its parent's tracking board, which mirrors this unit's run from the
   plan.json just written (plan/RULES.md §3-§4). opts.parent === false embeds the folder alone. The result carries parent:
   { dir, linked } when a parent was re-embedded, or { dir, error } when it could not be. */
function embed(dir, opts) {
  const r = embedOne(dir, opts), src = (r.id === "plan" && viewSource(dir)) || dir;
  let up = r.id === "plan" && !(opts && opts.parent === false) ? parentFolder(src, r.data) : null;
  /* a view copy's parent is re-embedded only as its own view copy, never the tracked board (the view writes no tracked file) */
  if (up && src !== dir) { const v = viewOf(up, require("./lib.js").viewParts(dir).root); up = v ? v.dir : null; }
  if (up && fs.existsSync(path.join(up, "dashboard.html"))) {
    try { const p = embedOne(up); r.parent = { dir: up, linked: p.linked }; }
    catch (e) { r.parent = { dir: up, error: e.message }; }
  }
  delete r.data;
  return r;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const USAGE = "usage: node embed.js <folder> [--check | --refresh-excerpts | --refresh-excerpt <statement> …]";
  const dir = require("../../system/scripts/cliargs.js").strict(args, { usage: USAGE, valued: ["refresh-excerpt"], flags: ["check", "refresh-excerpts"], min: 1, max: 1 })[0];
  if (!dir) { console.error(USAGE); process.exit(2); }
  /* the statements named one at a time (lib.js statementPick()); never with --refresh-excerpts, which takes them all, or --check */
  const picks = args.map((a, i) => a === "--refresh-excerpt" ? args[i + 1] : null).filter(v => v != null);
  if (picks.length && (args.includes("--refresh-excerpts") || args.includes("--check"))) { console.error(`--refresh-excerpt names statements one at a time: not with --refresh-excerpts or --check\n${USAGE}`); process.exit(2); }
  try {
    if (args.includes("--check")) { const r = same(dir); console.log(r.same ? `${r.t.html} embeds ${path.basename(r.t.json)} verbatim, and ${path.basename(r.t.js)} carries it` : `${r.t.html}: embedded copy DIFFERS from ${path.basename(r.t.json)}${r.reason ? " (" + r.reason + ")" : ""}`); process.exit(r.same ? 0 : 1); }
    /* the command takes the boards' short lock (lib.js lockTree()): it reads and rewrites plan.json, and an event may be running; embed(), a function, runs under its caller's */
    { const root = treeRoot(path.resolve(dir)) || null; if (root && fs.existsSync(path.join(root, "docs", "plans"))) lockTree(root, "embed.js"); }
    const r = embed(dir, { refresh: picks.length ? picks : args.includes("--refresh-excerpts") });
    r.linked.forEach(l => console.log(`${/: excerpt of /.test(l) ? "" : "linked "}${l}`));
    (r.slotErrors || []).forEach(m => console.error(`a mirror of the board's displays failed: ${m}`));
    console.log(`embedded ${r.json} into ${r.html} (${r.bytes} bytes) and wrote ${path.basename(r.js)} beside it`);
    if (r.views) console.log(`the Source Tab's forms: ${r.views}`);
    if (r.copies) console.log(r.copies.skipped ? `rendered copies: ${r.copies.skipped}` : `rendered copies: ${r.copies.wrote.length ? r.copies.wrote.length + " written (docs/plans/.live/docs/)" : "current"}`);
    if (r.parent && r.parent.error) { console.error(`could not re-embed the parent's tracking board in ${r.parent.dir}: ${r.parent.error}`); process.exit(1); }
    if (r.parent) { r.parent.linked.forEach(l => console.log(`tracking board ${r.parent.dir}: ${l}`)); console.log(`re-embedded the parent's tracking board in ${r.parent.dir}${r.parent.linked.length ? "" : " (unchanged)"}`); }
  } catch (e) { console.error("embed failed: " + e.message); process.exit(1); }
}
module.exports = { embed, embedOne, same, target, displayMirrors };
