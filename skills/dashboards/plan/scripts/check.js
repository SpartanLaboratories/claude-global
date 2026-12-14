#!/usr/bin/env node
// Check an issue board or the repository work board against plan/RULES.md §8, then (with --browser) in headless Chrome.
//   node check.js <plan-folder>          plan.json keeps the rules and dashboard.html embeds it verbatim
//   node check.js docs/plans             the repository work board: board.json and index.html
//   node check.js docs/plans/org-work-board   the org work board (schema org-work-board/2, an older /1 read alike; docs/plans/.live/org-work-board/ too): board.json, index.html, no sidecar
//   options: --root <repo> (default: found above the folder, the first one holding docs/plans)
//            --browser [--out <dir>]     also run system/scripts/check-board.js: light, dark, 520 px, a 390 px frame and 1920 x 1080
//            --auto [--out <dir>]        the usual mode (GUIDANCE.md §8): the data and the embed as always, then the browser pass
//                                        only if the board deviates from its template, declared or not, or the template changed
//                                        since verify/verify-templates.js verified it; a board that is the verified template plus
//                                        its data gets none
// A view copy's folder (docs/plans/.live/view/<folder>/) is checked as the board it stands for: its links from the tracked folder, its
// <base> line held to that folder (plan/RULES.md §4, "The live view of a landing").
// DASHBOARDS_NO_BROWSER=1 in the environment (verify/verify-templates.js sets it unless run with --browser) opens no browser: a browser
// pass the run would make fails as "browser: NOT RUN".
// A foundation laid on the fast path passes while it is being written (plan/RULES.md §4, "The foundation"); past its plan's acceptance it fails.
// No text of a board names a private repository, and neither does its page (plan/RULES.md §1, "Private repositories"; privaterefs.js): a failure;
// while a sweep of the rule is in its warning stage, a text the sweep lists as already on a board is a warning naming the sweep (GUIDANCE.md §11).
// Exit 0 when every rule holds, 1 otherwise. Warnings never fail the run.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const { levelRefsIn, titleSkip, issueTitleRefs, titleDefect, nameTestLevels } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "levelrefs.js"));
const { nameRefsIn, commentRefs, nameWarning } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "namerefs.js"));
const { boardWarnings: termWarnings } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "termrefs.js"));
const { paletteCheck, PALETTE } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "palette.js"));
const SLOTS = PALETTE.light.length;
const { boardLanded, boardClosed, workLevelFields, featureRun } = require("./levels.js");
const { passRefsIn, PASS_NAME } = require("./passnames.js");
const { unitTests, unitLandings, DEP_STATES, HOLD_STATES, isUnitRef, unitFiled, planPassIds, STAGE_ROUND, CHECK_RESULTS, ARCH_STAGES } = require("./lib.js");
const { foundationFilling, waitsOnUser, waitByOk, HISTORY_FIELDS, HISTORY_STEPS, finishedSteps, statementRefs: statementRefsOf, okStamp, isTime, APPROX_SOURCES, timelineApproxNote, timelineSteps, tlSpan, timelineLines, timelineLeftOut, timelineTotal, unitInRun, STMT_STATES, stmtList, verdictWritten, statementOutcome, recordedState, parseRef, excerptDrift, closedDuplicate, BUILDING_STATES, stagedState, nextUnit, leftForLater, BOARDLESS_STATES, Q_STATES, Q_NEEDS_FINDINGS, qState, R_PHASES, EVENTS, SIDECAR, readSidecar, glowMismatch, reconciliation, isNoChange, RECON_WORDS, signedOffParent, registry, headingSlugs, readBlock, findPlans, subIssueBoard, subIssuePlan,parentBoard, fixOfBoard, foldedIn, parentFolder, staleUnitRuns, otherBoards, issueRefs, treeRoot, boardFolders, boardLink, linkRule, viewSource, viewParts, viewBaseHref, viewedFolder, setViewLinks, opt, flag } = require("./lib.js");

const STATUS = ["planned", "building", "built", "abandoned"];
const STATES = ["pending", "in-progress", "partially-built", "as-planned", "amended", "deviated", "dropped", "deferred", "complete", "landed"];
const VERDICTS = ["accepted", "declined", "partial", "deferred"];
const GAP_KINDS = ["bug", "missing", "debt", "risk"];
const COLUMNS = ["gap", "considered", "verdict", "built"];
const STEPS = ["sizing", "interview", "research", "architecture", "sub-issues", "boards", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "state-boards", "merge", "landed", "halted", "escalated", "cancelled"];
const QA = ["approved", "changes-requested", "running"];
const DATE = /^\d{4}-\d{2}-\d{2}$/, STAMP = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const ID = /^[a-z0-9][a-z0-9-]*$/, SHA = /^[0-9a-f]{7,40}$/;

const out = { fail: [], warn: [], ok: [] };
const fail = m => out.fail.push(m), warn = m => out.warn.push(m), ok = m => out.ok.push(m);
const str = v => typeof v === "string" && v.trim().length > 0;
const posInt = v => Number.isInteger(v) && v > 0;

/* Template leftovers: a value written <like this>, an <issue>/<slug>/<sha>/<YYYY-MM-DD> token, or a $comment key. */
/* A template placeholder left in the data: a whole value in angle brackets, or a named one (<issue>, <slug>, <sha>, …) as a word of its own, so a
   quoted "<shape>" is no placeholder (KotlinBottools #23: an excerpt of a plan section that prints `ok    <shape>`). Quoted text is never a
   placeholder: a statement's excerpt (embed.js copies it from the documents; the template holds none), nor a code span, so a path pattern a
   document or a writer quotes, `docs/plans/<number>-<slug>/`, is no leftover (KotlinBottools #27's Verdict excerpts). */
function placeholders(v, at, found) {
  if (typeof v === "string") { const t = v.replace(/`[^`\n]*`/g, " "); if (/^<[^>]*>$/.test(v.trim()) || /<(issue|slug|YYYY-MM-DD|sha|owner\/name)\b[^>]*>/.test(t)) found.push(at); }
  else if (Array.isArray(v)) v.forEach((x, i) => placeholders(x, `${at}[${i}]`, found));
  else if (v && typeof v === "object") Object.keys(v).forEach(k => { if (k === "$comment") found.push(`${at ? at + "." : ""}$comment`); else if (k !== "excerpt") placeholders(v[k], at ? `${at}.${k}` : k, found); });
  return found;
}
/* Paths in code spans (RULES §7): a path-shaped token written outside a `code` span in a row's evidence, statements or
   summaries draws as prose. check.js warns on it (UNQUOTED PATH), never fails, so a landed board's data stands as it landed; the writer sets
   it in backticks. A token is path-shaped when it ends in a file extension, with an optional ":line" or ":line-line", and holds a "/" or a
   line suffix, or ends in an extension no word of prose ends in (.kt, .kts, .gradle, .md, .json, .toml, .properties, .yml, .yaml, .xml): so
   "Node.js" or a version is no path. A token that runs on into a longer dotted name, its extension followed by "." and a word character, is
   part of that name and no path: "org.gradle" in the attribute org.gradle.jvm.version, or a package such as com.acme.json.Parser (KotlinBottools #3's
   verdict statements); a sentence's full stop after a path still ends it. A code span, a URL and a Markdown link's target are left alone. Returns the
   tokens, in order. */
const PATH_EXT = "kt|kts|java|scala|groovy|gradle|js|mjs|cjs|ts|tsx|jsx|json|md|xml|ya?ml|toml|properties|html|css|sh|py|txt|sql|proto|cfg|conf|ini|dsl";
const PATH_TOKEN = new RegExp(String.raw`(?<![\w./@-])((?:[\w.-]+/)*[\w-][\w.-]*\.(?:${PATH_EXT}))(:\d+(?:-\d+)?)?(?![\w/-]|\.\w)`, "g");
const PATH_PLAIN_EXT = /\.(?:kt|kts|gradle|md|json|toml|properties|ya?ml|xml)$/i;
function unquotedPaths(s) {
  if (typeof s !== "string" || !s) return [];
  const t = s.replace(/`[^`]*`/g, " ").replace(/\]\([^)]*\)/g, "] ").replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, " ");
  const out = []; let m; PATH_TOKEN.lastIndex = 0;
  while ((m = PATH_TOKEN.exec(t))) if (m[1].includes("/") || m[2] || PATH_PLAIN_EXT.test(m[1])) out.push(m[1] + (m[2] || ""));
  return out;
}
/* every row text the rule covers: the gap's summary and evidence, each option's summary, the verdict's and the as-built statements and summaries */
function rowPathTexts(r, at) {
  const g = (r && r.gap) || {}, v = (r && r.verdict) || {}, b = (r && r.asBuilt) || {}, out = [];
  const add = (s, w) => { if (typeof s === "string") out.push([s, w]); };
  add(g.summary, `${at}.gap.summary`); (Array.isArray(g.evidence) ? g.evidence : []).forEach((e, j) => add(e, `${at}.gap.evidence[${j}]`));
  (Array.isArray(r && r.options) ? r.options : []).forEach((o, j) => add(o && o.summary, `${at}.options[${j}].summary`));
  [["verdict", v], ["asBuilt", b]].forEach(([k, x]) => { add(x.summary, `${at}.${k}.summary`); (Array.isArray(x.statements) ? x.statements : []).forEach((s, j) => add(s && s.text, `${at}.${k}.statements[${j}].text`)); });
  return out;
}
/* An option's signature (RULES §2, "An option's signature"): an option keeps a short name and its
   signature is a field of its own, the code as written, which the board draws verbatim beneath the name, set as a block. A signature that is
   not a non-empty string fails; one wrapped in backticks, or one the name still repeats, is warned on. An option written before the field
   keeps its name as it is (its data stays as it was written), so a name that carries a signature is not checked. */
function checkSignature(o, oat) {
  if (o.signature != null && !str(o.signature)) { fail(`${oat}.signature must be a non-empty string: the option's signature as written in the code (or leave it out)`); return; }
  if (!str(o.signature)) return;
  const s = o.signature.trim(), bare = s.split("(")[0].trim();
  if (/^`[\s\S]*`$/.test(s)) warn(`${oat}.signature is wrapped in backticks; it is code already, drawn verbatim: write it without them`);
  else if (str(o.name) && o.name.replace(/`/g, "").includes(s)) warn(`${oat}: the name repeats its signature; keep a short name (the bare \`${bare}\`) and the signature in signature alone`);
}
/* No listings (RULES §7): a string over five lines, or a fenced block over five lines, is a code block too long for a board. */
function listings(v, at, found) {
  if (typeof v === "string") {
    const lines = v.split(/\r?\n/);
    if (lines.length > 5) found.push(`${at} (${lines.length} lines)`);
    else (v.match(/```[\s\S]*?```/g) || []).forEach(f => { if (f.split(/\r?\n/).length - 2 > 5) found.push(`${at} (fenced block)`); });
  } else if (Array.isArray(v)) v.forEach((x, i) => listings(x, `${at}[${i}]`, found));
  else if (v && typeof v === "object") Object.keys(v).forEach(k => listings(v[k], at ? `${at}.${k}` : k, found));
  return found;
}

/* A relative link on the board: its file must exist, and its #anchor must be a heading of that Markdown file. */
function checkLink(dir, ref, at) {
  if (!str(ref) || /^https?:/.test(ref) || SHA.test(ref) || /^(PR )?#\d+$/i.test(ref) || /^[\w.-]+\/[\w.-]+#\d+$/.test(ref)) return;
  const m = ref.match(/^([\w./-]+\.(?:md|html|json|kt|kts|dsl|txt|xml|log)|[\w./-]+\/)(#[\w-]+)?/); if (!m) return;
  const file = path.resolve(dir, m[1]);
  if (!fs.existsSync(file)) { warn(`${at}: links ${m[1]}, which does not exist from this folder`); return; }
  if (m[2] && /\.md$/.test(m[1]) && !headingSlugs(fs.readFileSync(file, "utf8")).has(m[2].slice(1))) warn(`${at}: ${m[1]} has no heading ${m[2]}`);
}

/* No sizing on a dashboard (GUIDANCE.md §4): every string the board renders is free of a sizing reference (system/scripts/levelrefs.js).
   The numeric fields an older closed board may keep (level, unit.level, proposedLevel; levels.js) are not text. An issue's
   title is quoted verbatim (GUIDANCE.md §4): one that names a sizing is a defect in the issue, flagged by
   the issue-title flag (levelrefs.js titleDefect(), the issue by number) as a warning, never a failure of the board (levelrefs.js issueTitleRefs()). */
function levelFail(data, file) {
  issueTitleRefs(data).forEach(x => warn(titleDefect(x)));
  /* No internal names (GUIDANCE.md §4; namerefs.js): every string the board carries is free of the pipeline's agents,
     sessions and roles and of the approval flow; an issue's title, quoted verbatim, is left out. A warning, never a failure: text a board
     already stores is corrected through fill.js (GUIDANCE.md §4; apply-event.js scrubs the facts it writes) */
  const tSkip = titleSkip(data), names = nameRefsIn(data, "", [], at => tSkip(at) || /^rows\[\d+\]\.options\[\d+\]\.signature$/.test(at));   // a signature is code, never prose
  if (names.length) warn(nameWarning(`${file} (${[...new Set(names.map(h => h.at))].slice(0, 4).join(", ")}${names.length > 4 ? ", …" : ""})`, names.map(h => h.hit)));
  const hits = levelRefsIn(data, "", [], titleSkip(data));
  /* a test set written by its old number ("L2 test", "L2 component") is no sizing, but a board calls
     a set by its name, never by a number: warned, naming the set's name to write (levelrefs.js nameTestLevels()) */
  const bare = []; const walkB = (v, at) => { if (typeof v === "string") { const n = nameTestLevels(v); if (n.named.length) bare.push(`${at} ("${n.named.join(", ")}" → "${n.as.join(", ")}")`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walkB(x, `${at}[${i}]`)); else if (v && typeof v === "object") Object.keys(v).forEach(k => { if (k !== "$comment") walkB(v[k], at ? `${at}.${k}` : k); }); };
  walkB(data, "");
  if (bare.length) warn(`TEST SET BY NUMBER: ${file} writes a test set by its number: ${bare.slice(0, 4).join(", ")}${bare.length > 4 ? ", …" : ""}; write the set's name (GUIDANCE.md §4)`);
  if (hits.length) fail(`${file} shows a grade, which a dashboard never does: ${hits.slice(0, 6).map(h => `${h.at} ("${h.hit}")`).join(", ")}${hits.length > 6 ? ` and ${hits.length - 6} more` : ""}; say what the work is instead (one system, a bug fix, docs only)`);
}

/* No private repository (plan/RULES.md §1, "Private repositories"; system/scripts/privaterefs.js): no text of the board's data names one, an issue's
   title or an excerpt included (the writers cut a quoted name to "…" and refuse any other text that names one), and neither does its page, read
   whole as a last look; a failure, landed or not. The list is this machine's (GitHub, cached); where it cannot be had the check fails, saying why.
   While a sweep of the rule is in its warning stage (GUIDANCE.md §11, "A rule that can fail boards"; system/scripts/sweeplib.js), a text the sweep
   lists as already on a board is a warning that names the sweep, and only a text it does not list fails; the page is then read with its data block
   emptied, line by line, each line held to the sweep's list the same way. */
const PR = require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js"));
const SWEEPS = require(path.resolve(__dirname, "..", "..", "system", "scripts", "sweeplib.js"));
let PRIVATES = null, PRIVATE_SEEN = false;
function privateList() {
  if (PRIVATES) return PRIVATES;
  try { PRIVATES = PR.privatesOf(); } catch (e) { PRIVATES = { error: e.message }; fail(`PRIVATE REPOSITORIES UNREAD: ${e.message}`); }
  return PRIVATES;
}
function privateFail(data, file) {
  const P = privateList(); if (P.error) return;
  const { kept, fresh } = SWEEPS.split(PR.RULE, PR.refsIn(data, P));
  if (kept.length) warn(PR.keptLine(file, kept));
  if (fresh.length) { PRIVATE_SEEN = true; fail(PR.privateLine(file, fresh)); }
  else if (!kept.length) ok(`private repositories: ${file} names none`);
}
function privateHtml(html, name) {
  const P = privateList(); if (P.error || PRIVATE_SEEN) return;
  const { kept, fresh } = SWEEPS.split(PR.RULE, PR.pageRefs(SWEEPS.stripBlocks(html), P));
  if (kept.length) warn(PR.keptLine(name, kept));
  if (fresh.length) fail(PR.privateLine(name, [{ at: "its page", keys: [...new Set(fresh.flatMap(x => x.keys))] }]));
}

/* The plan's forms in an issue board's Source Tab (plan/RULES.md §1, "The Source Tab"; plan/scripts/sourceviews.js): the plandoc block parses
   and holds only the three forms, each a string of HTML; no form names a private repository (a failure, as the page's own text); none names
   an internal name (a warning, as the data's); and on a board in flight they are the forms its plan.md gives now, else a warning to re-embed.
   A board on a template older than the Tab has no block, and a closed board keeps the forms it closed with. */
function planForms(html, data, dir) {
  const body = readBlock(html, "plandoc"); if (body == null) return;
  let V; try { V = JSON.parse(body); } catch (e) { fail(`PLAN FORMS: the plandoc block does not parse (${e.message}): run embed.js`); return; }
  if (!V || typeof V !== "object" || Array.isArray(V)) { fail("PLAN FORMS: the plandoc block is not an object: run embed.js"); return; }
  const forms = V.forms == null ? [] : V.forms;
  if (!Array.isArray(forms) || forms.some(x => !x || !["plain", "annotated", "redline"].includes(x.form) || typeof x.label !== "string" || typeof x.html !== "string")) { fail("PLAN FORMS: the plandoc block's forms are not each { form: plain | annotated | redline, label, html }: run embed.js"); return; }
  if (!forms.length) return;
  if (data && data.kind === "tracking") fail("PLAN FORMS: a tracking board carries no plan forms (its decision document is its architecture): run embed.js");
  const text = forms.map(x => x.html).join("\n"), P = privateList();
  if (!P.error) { const fresh = PR.pageRefs(text, P); if (fresh.length) fail(PR.privateLine("its plan's forms", [{ at: "the plandoc block", keys: [...new Set(fresh.flatMap(x => x.keys))] }])); else ok(`plan forms: ${forms.map(x => x.label).join(", ")}, naming no private repository`); }
  const names = nameRefsIn(forms.map(x => x.html.replace(/<[^>]+>/g, " ")), "plandoc.forms", []);
  if (names.length) warn(`INTERNAL NAME: its plan's forms, plan.md rendered in the Source Tab, name ${[...new Set(names.map(h => `"${h.hit}"`))].join(", ")}: a board never names the pipeline's agents, sessions or roles, nor the approval flow (GUIDANCE.md §4); correct plan.md, then re-embed`);
  if (!require("./levels.js").boardClosed(data) && fs.existsSync(path.join(dir, "plan.md"))) {
    let want = null; try { want = require("./sourceviews.js").viewsBlock(data, dir, body).text; } catch (e) { /* the forms cannot be drawn here: nothing to compare */ }
    if (want != null && want.trim() !== body.trim()) warn("PLAN FORMS STALE: the Source Tab's plan forms are not the ones plan.md gives now: run embed.js");
  }
}

/* A board's names come from passnames.js: a pass "Quality Review N", one not numbered "review", the qa step
   "Quality Review", the remediation step "Correction" or "Resolution" by its route, the Document step's commit "Document commit". A board
   not landed, or the repository work board (board.js generates it), that still holds an older wording ("qa pass N", "no new qa pass",
   "qa next", "Halted at qa", "Remediation for …", "the remediation loop", "Halted at the Correction of Quality Review 2" (a halt names its
   fix step by its route alone; RULES §3, "The step Panel"), "Document-landing commit", the documentation check's older label "the
   documentation review pass" (a Quality Review's checks read "documentation check", "code check", "test check")) fails; every rewrite of a board
   rewords it (lib.js resolveBoard()), so embed.js clears the failure. A landed board nothing has rewritten since keeps the wording it
   landed with: warned, never failed. An issue's title, quoted verbatim, is left out. */
function passWording(data, file, landed) {
  const hits = passRefsIn(data, "", [], titleSkip(data));
  if (!hits.length) return;
  const msg = `BOARD WORDING: ${file} holds an older wording: ${hits.slice(0, 6).map(h => `${h.at} ("${h.hit}")`).join(", ")}${hits.length > 6 ? ` and ${hits.length - 6} more` : ""}; a board names a pass "${PASS_NAME} N", one not numbered "review", each step by its name, and a Quality Review's checks "documentation check", "code check", "test check" (plan/scripts/passnames.js)`;
  if (landed) warn(`${msg} (kept as it landed; any rewrite rewords it)`); else fail(`${msg} (run embed.js, which rewords it)`);
}

function checkPlan(plan, dir, root) {
  LEGACY.length = 0;
  const folderName = path.basename(path.resolve(dir));
  if (plan.schema !== "plan-board/1") fail(`schema must be "plan-board/1" (got ${JSON.stringify(plan.schema)})`);
  if (!str(plan.repo) || !/^[^/\s<]+\/[^/\s>]+$/.test(plan.repo)) fail("repo must be owner/name");
  if (!posInt(plan.issue)) fail("issue must be a positive integer");
  if (!str(plan.slug)) fail("slug is required"); else if (plan.slug !== folderName) fail(`slug "${plan.slug}" must equal the folder name "${folderName}"`);
  if (posInt(plan.issue) && str(plan.slug) && !plan.slug.startsWith(plan.issue + "-")) fail(`slug must start with "${plan.issue}-"`);
  if (!str(plan.folder)) warn("folder is not set: the board assumes docs/plans/<slug> for its links to the shared boards");
  else if (root && plan.folder !== path.relative(root, path.resolve(dir)).replace(/\\/g, "/")) warn(`folder "${plan.folder}" is not this folder's path from the repository root; the board's links to the shared boards will be wrong`);
  ["title", "function"].forEach(k => { if (!str(plan[k])) fail(`${k} is required`); });
  if (!STATUS.includes(plan.status)) fail(`status must be one of ${STATUS.join(", ")}`);
  if (plan.kind != null && !["issue", "tracking"].includes(plan.kind)) fail(`kind must be issue or tracking (got ${JSON.stringify(plan.kind)})`);
  /* a sizing is never kept on an open board (levels.js; every rewrite drops it); a closed work board, landed or cancelled, keeps what it holds */
  { const lv = workLevelFields(plan); if (lv.length && !boardClosed(plan)) fail(`GRADE ON THE BOARD: ${lv.join(", ")}: an open board keeps no grade; the request and the team's local state hold it (run embed.js, which drops it)`); else if (lv.length) ok(`a closed board keeps the grade it holds (${lv.join(", ")}), never shown`); }
  const b = plan.baseline || {};
  if (!str(b.ref) || !str(b.sha) || !str(b.date)) fail("baseline needs ref, sha and date");
  if (str(b.sha) && !SHA.test(b.sha)) fail(`baseline.sha "${b.sha}" is not a commit sha`);
  if (str(b.date) && !DATE.test(b.date)) fail(`baseline.date "${b.date}" is not YYYY-MM-DD`);
  if (plan.status === "built") {
    const a = plan.asBuilt || {};
    if (!str(a.sha) || !str(a.date)) fail("a built plan needs asBuilt.sha and asBuilt.date");
    if (str(a.sha) && !SHA.test(a.sha)) fail(`asBuilt.sha "${a.sha}" is not a commit sha`);
    if (str(a.date) && !DATE.test(a.date)) fail(`asBuilt.date "${a.date}" is not YYYY-MM-DD`);
    if (a.merge && !SHA.test(String(a.merge))) fail(`asBuilt.merge "${a.merge}" is not a commit sha`);
    /* the merge's time and the branch's step commits, from git, for the Timeline tile (RULES §2, "The KPI tiles") */
    if (a.at != null && !isTime(a.at)) fail(`asBuilt.at ${JSON.stringify(a.at)} is not an ISO date-time (the merge commit's time, from git)`);
    if (a.commits != null && !Array.isArray(a.commits)) fail("asBuilt.commits is not a list");
    (Array.isArray(a.commits) ? a.commits : []).forEach((c, i) => { if (!c || !SHA.test(String(c.sha || "")) || !isTime(c.at) || !["research", "architecture", "plan"].includes(c.step)) fail(`asBuilt.commits[${i}] is not {sha, at (an ISO date-time), step (research, architecture or plan)}`); });
    /* an approximate bound (RULES §2, "The KPI tiles", "Its times come from the record only"), on a board backfilled at the user's request only: each entry
       names a step of the steps line, a visit (1 when unnamed), a since or an ended that is an ISO date-time, and its source */
    if (a.approx != null && !Array.isArray(a.approx)) fail("asBuilt.approx is not a list");
    const stepsLine = Array.isArray((plan.wip || {}).steps) ? plan.wip.steps : STEPS;
    (Array.isArray(a.approx) ? a.approx : []).forEach((x, i) => { if (!x || typeof x !== "object" || !stepsLine.includes(x.step) || !APPROX_SOURCES[x.source] || (x.visit != null && !(Number.isInteger(x.visit) && x.visit > 0)) || (x.since == null && x.ended == null) || (x.since != null && !isTime(x.since)) || (x.ended != null && !isTime(x.ended)))
      fail(`asBuilt.approx[${i}] is not {step (in the steps line), visit?, since and/or ended (ISO date-times), source (${Object.keys(APPROX_SOURCES).join(" or ")})}`); });
  } else if (plan.status === "planned" && plan.asBuilt) fail("a planned plan has asBuilt: null");
  /* The run's start and the Timeline tile (RULES §2, "The KPI tiles"): sized is a date or an ISO date-time when set
     (new.js and apply-event.js stamp it); on a landed board the tile's step lines are reported with the figure, the sum of the visits
     drawn, and a visit whose bounds are out of order is a warning: one of its times is wrong */
  if (plan.sized != null && !(typeof plan.sized === "string" && /^</.test(plan.sized)) && !okStamp(plan.sized)) fail(`sized ${JSON.stringify(plan.sized)} is not a date or an ISO date-time (the run's start; new.js and apply-event.js stamp it)`);
  ((plan.wip || {}).qa || []).forEach((q, i) => { if (q && q.at != null && !okStamp(q.at)) fail(`wip.qa[${i}].at ${JSON.stringify(q.at)} is not an ISO date-time`); });
  if (plan.status === "built" || (plan.wip || {}).step === "landed") {
    const T = timelineSteps(plan), tot = timelineTotal(T), lo = timelineLeftOut(T);
    /* the tile's figure is the sum of the visits its bar draws, a visit with a bound not recorded not summed */
    const an = timelineApproxNote(T);
    ok(`timeline: ${T.visits.length ? timelineLines(T).join(" · ") : "no step recorded"}; the figure: ${tot != null ? `${T.visits.some(v => v.ms != null && v.approx) ? "≈ " : ""}${tlSpan(tot)}, the sum of the visits drawn` : "—, no visit drawn"}${lo ? ` (${lo})` : ""}${an ? ` (${an})` : ""}`);
    T.visits.filter(v => v.order).forEach(v => warn(`the Timeline tile leaves out ${v.label}: its bounds are out of order (check wip.history's since and ended, plan.sized, wip.qa[].at and asBuilt.at)`));
  }

  const systems = Array.isArray(plan.systems) ? plan.systems : [];
  systems.forEach((s, i) => { if (!str(s.slug) || !str(s.name)) fail(`systems[${i}] needs slug and name`); if (s.slot != null && !(Number.isInteger(s.slot) && s.slot >= 0 && s.slot <= SLOTS)) fail(`systems[${i}].slot must be 0 to ${SLOTS}`); });
  // Colour groups, not rows (plan/RULES.md §8): a system's parts share their top-level system's slot.
  const groups = new Set(systems.filter(s => s.status !== "archived" && !require(path.resolve(__dirname, "..", "..", "system", "scripts", "palette.js")).isPlainName(s.top || s.name)).map(s => s.top || s.name || s.slug)); // an archived or a plain system holds no slot
  if (groups.size > SLOTS) warn(`more than ${SLOTS} colour groups on one board (${groups.size} top-level systems)`);
  const reg = root ? registry(root) : null;
  if (reg) systems.forEach((s, i) => { const r = reg.info(s.slug); if (!r) warn(`systems[${i}] "${s.slug}" is not in docs/dashboards/systems.json`); else if (r.slot !== (s.slot || 0) && !(r.status === "archived" && boardLanded(plan))) warn(`systems[${i}] "${s.slug}" has slot ${s.slot}, the registry gives ${r.slot}: its colour would differ from the system boards'`); });

  const ms = plan.milestones || [];
  ms.forEach((m, i) => {
    if (!COLUMNS.includes(m.column)) fail(`milestones[${i}].column must be one of ${COLUMNS.join(", ")}`);
    if (!str(m.label)) fail(`milestones[${i}] needs a label`);
    if (m.date && !DATE.test(m.date)) fail(`milestones[${i}].date "${m.date}" is not YYYY-MM-DD`);
    checkLink(dir, m.ref, `milestones[${i}].ref`);
  });
  const has = c => ms.some(m => m.column === c);
  (plan.trail || []).forEach((t, i) => { if (t.date && !DATE.test(t.date)) fail(`trail[${i}].date "${t.date}" is not YYYY-MM-DD`); if (t.column && !COLUMNS.includes(t.column)) fail(`trail[${i}].column must be one of ${COLUMNS.join(", ")}`); checkLink(dir, t.ref, `trail[${i}].ref`); });

  const rows = Array.isArray(plan.rows) ? plan.rows : [];
  const tracking = plan.kind === "tracking";
  /* A cancelled board (abandoned) stops where its run stopped: before plan acceptance it holds the columns written so far, like a
     planned board, and its milestones say which. */
  const early = ["planned", "abandoned"].includes(plan.status);
  if (!rows.length && !early) fail("rows is empty: a board past planning has at least one row");
  /* The columns are written in order (RULES §4): options are required once the Considered column is written, the verdict once
     the Verdict column is. A planned board between "researched" and "plan-accepted" may hold rows with a gap only. */
  const wantOptions = !early || has("considered") || has("verdict");
  const wantVerdict = !early || has("verdict");
  if (rows.length) ["gap", "considered", "verdict"].forEach(c => { if (!has(c) && (c === "gap" || (c === "considered" ? wantOptions : wantVerdict))) warn(`no "${c}" milestone: the column header carries no date`); });
  if (plan.status === "built" && !has("built")) warn('a built plan usually carries a "built" milestone (the merge or the release)');
  /* A sub-issue of a signed-off tracking plan is never born with empty columns (RULES §2, columns 1-2; §4, sized): its Gap and
     Considered columns, with their milestones, are filled at "sized" from the parent's research and architecture. */
  const sop = plan.kind !== "tracking" && plan.parent ? signedOffParent(dir, plan) : null;
  /* A foundation laid on the fast path (RULES §4, "The foundation"): its function a stand-in that says it is being written, no rows, while the
     fill writes it behind the event, which is a board's honest state until its plan is accepted. Past that, a board with its Gap (or its
     function) unwritten says something untrue, so the plan's acceptance is refused on it, and the event falls back whole. */
  const filling = foundationFilling(plan);
  if (plan.foundation != null) {
    const F = plan.foundation;
    if (typeof F !== "object" || Array.isArray(F) || !isTime(F.at) || (F.function != null && !str(F.function)) || (F.considered != null && typeof F.considered !== "boolean")) fail("foundation is {at (the sized event's ISO date-time), function? (the stand-in the function was laid with), considered? (true: the Considered column comes at sized too)}");
    else ok(`a foundation laid ${F.at}${filling.function || filling.columns.length ? `, still being written: ${[filling.function ? "the function" : "", ...filling.columns.map(c => `the ${c === "gap" ? "Gap" : "Considered"} column`)].filter(Boolean).join(", ")}` : ""}`);
  }
  { const W = plan.wip || {}, shown = ["halted", "escalated"].includes(W.step) ? W.resume : W.step;
    if (plan.status !== "abandoned" && !tracking && ["branch", "implementation", "qa", "remediation", "document", "landing", "state-boards", "merge", "landed"].includes(shown)) {
      if (!rows.length) fail(`GAP UNWRITTEN: the run is at ${shown}, past its plan's acceptance, and the board has no rows: write them, each with its gap, from the documents; then raise the event again`);
      if (filling.function) fail(`FOUNDATION NOT FILLED: the run is at ${shown}, past its plan's acceptance, and the function is still the stand-in it was laid with: write it from the documents; then raise the event again`);
    } }
  if (sop) {
    const miss = [!rows.length ? "no rows" : "", rows.length && !has("gap") ? 'no "gap" milestone' : "", rows.length && !has("considered") ? 'no "considered" milestone' : "",
      rows.length && rows.some(r => !Array.isArray(r.options) || !r.options.length) ? `rows without options (${rows.filter(r => !Array.isArray(r.options) || !r.options.length).map(r => r.id).slice(0, 4).join(", ")})` : ""].filter(Boolean);
    /* a foundation still being filled says so on the board, so nothing is missing yet */
    if (miss.length && filling.columns.length) ok(`sub-issue of the signed-off #${plan.parent.issue}: its Gap and Considered columns are being written from the parent's documents`);
    else if (miss.length) warn(`this is a sub-issue of #${plan.parent.issue}, whose tracking plan is signed off: its Gap and Considered columns, with the "gap" and "considered" milestones, are filled at "sized" from the parent's research README and architecture (the unit's row in the decomposition, the alternatives weighed for it), but the board has ${miss.join(", ")}`);
    else ok(`sub-issue of the signed-off #${plan.parent.issue}: Gap and Considered filled from the parent's documents`);
  }
  const ids = new Set();
  const plans = root ? findPlans(root) : [];
  rows.forEach((r, i) => {
    const at = `rows[${i}]${r.id ? ` (${r.id})` : ""}`;
    if (!str(r.id) || !ID.test(r.id)) fail(`${at}: id must be kebab-case`); else if (ids.has(r.id)) fail(`${at}: duplicate id`); else ids.add(r.id);
    if (!str(r.name)) fail(`${at}: name is required`);
    if (!str(r.system)) fail(`${at}: system is required`); else if (systems.length && !systems.some(s => s.slug === r.system)) warn(`${at}: system "${r.system}" is not in plan.systems; it falls to the neutral colour`);
    const g = r.gap || {};
    if (!str(g.summary)) fail(`${at}: gap.summary is required (the hole, never the fix)`);
    if (g.kind && !GAP_KINDS.includes(g.kind)) fail(`${at}: gap.kind must be one of ${GAP_KINDS.join(", ")}`);
    if (!Array.isArray(g.evidence) || !g.evidence.length) warn(`${at}: gap.evidence is empty; cite path:line at the baseline`);
    checkLink(dir, g.link, `${at}.gap.link`); checkLink(dir, g.source, `${at}.gap.source`);
    const opts = Array.isArray(r.options) ? r.options : [];
    if (!opts.length && wantOptions) fail(`${at}: options is empty; record every option weighed, the one taken included`);
    const oids = new Set(); let chosen = 0;
    opts.forEach((o, j) => {
      const oat = `${at}.options[${j}]`;
      if (!str(o.id) || !ID.test(o.id)) fail(`${oat}: id must be kebab-case`); else if (oids.has(o.id)) fail(`${oat}: duplicate option id`); else oids.add(o.id);
      if (!str(o.name)) fail(`${oat}: name is required`);
      checkSignature(o, oat);
      if (!VERDICTS.includes(o.verdict)) fail(`${oat}: verdict must be one of ${VERDICTS.join(", ")}`);
      if (o.verdict === "accepted" || (o.verdict === "partial" && o.chosen === true)) chosen++;
      if (["declined", "partial", "deferred"].includes(o.verdict) && !str(o.why)) fail(`${oat}: a ${o.verdict} option needs "why"`);
      checkLink(dir, o.link, `${oat}.link`);
    });
    if (opts.length && chosen !== 1) fail(`${at}: exactly one option must be accepted, or partial with "chosen": true (found ${chosen}); for a part left alone, the accepted option is the one that leaves it`);
    const v = r.verdict || {};
    if (!verdictWritten(v) && wantVerdict) fail(`${at}: the verdict is required: its statements (verdict.statements), each ending with the plan reference it rests on`);
    checkStatements(r, at, v, wantVerdict);
    if (v.kind && !["build", "leave"].includes(v.kind)) fail(`${at}: verdict.kind must be build or leave`);
    (v.steps || []).forEach((s, j) => { if (!str(s.what)) fail(`${at}.verdict.steps[${j}]: "what" is required`); checkLink(dir, s.link, `${at}.verdict.steps[${j}].link`); });
    // A unit row's steps are its sub-issue's plan, not the tracking board's: no warning there.
    if (verdictWritten(v) && (v.kind || "build") === "build" && !(v.steps || []).length && !r.unit) warn(`${at}: a build verdict names no steps`);
    checkLink(dir, v.link, `${at}.verdict.link`);
    const bld = r.asBuilt || {}, stored = bld.state;
    if (!STATES.includes(stored)) fail(`${at}: asBuilt.state must be one of ${STATES.join(", ")}`);
    /* the row's recorded state: the outcome its as-built statements derive, else the stored one (RULES §2, "Statements") */
    const st = STATES.includes(stored) ? recordedState(r) : stored, said = stmtList(bld).length > 0;
    checkBuiltStatements(r, at, v, bld, stored, stagedState(plan, r));
    // complete and landed are a tracking board's unit-row states (RULES §2); an issue board's rows keep as-planned, amended, deviated.
    if (["complete", "landed"].includes(st) && !r.unit) fail(`${at}: "${st}" is a unit-row state on a tracking board; an issue board's row is as-planned, amended or deviated`);
    if (plan.status === "planned" && st !== "pending" && !BUILDING_STATES.includes(st)) fail(`${at}: a planned plan has every part pending, or being built (found ${st})`);
    if (plan.status === "built" && (st === "pending" || BUILDING_STATES.includes(st))) fail(`${at}: a built plan has no ${st === "pending" ? "pending" : st} part`);
    /* before the outcome (RULES §2): in progress while a current stage works on the row, partially built while a later stage is still to
       come; a unit lands whole, so it is never partially built */
    if (st === "partially-built" && r.unit) fail(`${at}: a unit lands whole, in one merge: it is never partially built (its own board's rows say what is built)`);
    if (st === "partially-built" && !str(bld.summary) && !said) fail(`${at}: a partially built part says in asBuilt.summary what is built and what is left`);
    { const want = stagedState(plan, r), shown = want || st;
      if (BUILDING_STATES.includes(st) && !want && !["built", "abandoned"].includes(plan.status)) warn(`${at}: asBuilt.state is "${st}", but ${r.unit ? "the unit is not in wip.current" : "no stage of wip.stages that touches the row is current or still to come"}: once its last stage is done its outcome applies (as-planned, amended or deviated)`);
      /* a row a later stage reopens (a remediation stage after its outcome) stores the staged state beside its statements: no warning then */
      else if (want && st !== "pending" && want !== st && stored !== want) warn(`${at}: asBuilt.state is "${st}", but ${r.unit ? "the unit's run is under way (it is in wip.current)" : "wip.stages make it"} "${want}"${["as-planned", "amended", "deviated"].includes(st) ? ": its outcome applies once its last stage is done" : ""}; the board shows "${shown}"`);
      if (shown === "partially-built" && st !== "partially-built" && !str(bld.summary)) warn(`${at} is partially built (wip.stages: a done stage touched it, a later one is still to come), but asBuilt.summary is empty: say what is built and what is left`); }
    if (["amended", "deviated"].includes(st) && (!Array.isArray(bld.changes) || !bld.changes.length)) fail(`${at}: ${/^[aeiou]/.test(st) ? "an" : "a"} ${st} part lists its changes`);
    (bld.changes || []).forEach((c, j) => {
      const cat = `${at}.asBuilt.changes[${j}]`;
      if (!str(c.what) || !str(c.why)) fail(`${cat}: "what" and "why" are required`);
      /* the research finding or architecture section behind the deviation, final-implementation.md's secondary link (RULES §2, column 4) */
      if (c.link != null) { if (!str(c.link)) fail(`${cat}.link is the research finding or architecture section behind the deviation, or left out`); else checkLink(dir, c.link, `${cat}.link`); }
      if (c.settles) {
        const sid = typeof c.settles === "string" ? c.settles : c.settles.option, sv = typeof c.settles === "object" ? (c.settles.verdict || "accepted") : "accepted";
        const o = opts.find(x => x.id === sid);
        if (!o) fail(`${cat}.settles names no option "${sid}"`); else if (o.verdict !== "deferred") fail(`${cat}.settles "${sid}", which was not deferred`);
        if (!["accepted", "declined", "partial"].includes(sv)) fail(`${cat}.settles.verdict must be accepted, declined or partial`);
      }
      if (c.ref && /^[0-9a-f]+$/.test(c.ref) && !SHA.test(c.ref)) fail(`${cat}.ref "${c.ref}" is not a commit sha`);
    });
    if (st === "dropped" && !str(bld.summary)) fail(`${at}: a dropped part states why in asBuilt.summary`);
    if (st === "deferred" && !posInt(bld.issue)) fail(`${at}: a deferred part names the issue it moved to (asBuilt.issue)`);
    if (st && st !== "pending" && st !== "in-progress" && !str(bld.summary) && !said) fail(`${at}: a ${st} part describes what exists in asBuilt.summary${["as-planned", "amended", "deviated"].includes(st) ? " or its statements (asBuilt.statements)" : ""}`);
    (bld.commits || []).forEach((c, j) => { if (!SHA.test(String(c))) fail(`${at}.asBuilt.commits[${j}] "${c}" is not a commit sha`); });
    checkLink(dir, bld.link, `${at}.asBuilt.link`);
    if (r.unit) {
      const u = r.unit;
      if (!tracking) warn(`${at}: a unit row on a board whose kind is not tracking`);
      /* a unit has no issue yet up to its tracking board's "sub-issues" step, by its place in the board's own line (RULES §3): a plan lands, then its units are filed.
         A step outside a line that files after the merge (a run's plan-accepted or branch-cut once put one there) says nothing of the filing: the unit
         stays unfiled until the sub-issues-filed events have filed it, so it fails only once the filing step has been visited (KotlinBottools #2).
         A line with no "sub-issues" step (an older board, filed at its sign-off) keeps its rule. */
      const own = ["halted", "escalated"].includes((plan.wip || {}).step) ? (plan.wip || {}).resume : (plan.wip || {}).step, line = Array.isArray((plan.wip || {}).steps) ? plan.wip.steps : [];
      const histU = (plan.wip || {}).history && typeof plan.wip.history === "object" && !Array.isArray(plan.wip.history) ? plan.wip.history : {}, filingSeen = (Array.isArray(histU["sub-issues"]) && histU["sub-issues"].length > 0) || ((plan.wip || {}).event || {}).name === "sub-issues-filed";
      const unfiledYet = line.includes("sub-issues") ? (line.includes(own) ? line.indexOf(own) <= line.indexOf("sub-issues") : !filingSeen) : ["architecture", "sub-issues"].includes(own);
      if (u.issue == null && unfiledYet && (((r.asBuilt || {}).state) || "pending") === "pending") { /* not filed yet */ }
      else if (!posInt(u.issue)) fail(`${at}.unit.issue must be the sub-issue's number${u.issue == null ? " (a unit is filed as a sub-issue before the tracking board leaves its \"sub-issues\" step)" : ""}`);
      /* a filed unit's summary says it is filed (RULES §4, the sub-issues-filed row; lib.js filedSummaries()): one still reading "Not filed yet" is stale */
      if (posInt(u.issue) && !["built", "abandoned"].includes(plan.status) && /^\s*not filed yet\b/i.test(String((r.asBuilt || {}).summary || ""))) warn(`UNIT SUMMARY STALE: ${at} is filed as #${u.issue}, but its summary still says it is not filed: sub-issues-filed writes "Filed as #${u.issue}; its run has not started." (raise it again), or write the summary`);
      /* a unit complete or landed whose summary still reads as at its filing says nothing of its run (lib.js FILING_TIME, unitLeft()): the summary is a fill's to write */
      else if (!["built", "abandoned"].includes(plan.status) && ["complete", ...require("./lib.js").UNIT_LANDED].includes(((r.asBuilt || {}).state) || "pending") && require("./lib.js").FILING_TIME.test(String((r.asBuilt || {}).summary || "").trim())) warn(`UNIT SUMMARY STALE: ${at} is ${r.asBuilt.state}, but its summary still reads as at its filing: write what ${posInt(u.issue) ? `#${u.issue}'s` : "the unit's"} run built`);
      /* a unit in progress whose summary still reads as at its filing says its run has not started (RULES §4, the sized row; lib.js startedSummaries()):
         only where its board in this tree shows it is not itself a tracking issue (lib.js unitIsTracking()); where nothing tells, no warning */
      else if (posInt(u.issue) && require("./lib.js").trackingLive(plan) && ["pending", "in-progress"].includes(((r.asBuilt || {}).state) || "pending") && require("./lib.js").unitInRun((plan.wip || {}).current, r.id)
        && require("./lib.js").FILING_TIME.test(String((r.asBuilt || {}).summary || "").trim()) && require("./lib.js").unitIsTracking(dir, r) === false)
        warn(`UNIT SUMMARY STALE: ${at} is in progress, but its summary still reads as at its filing: the tracking board's next event writes "${require("./lib.js").startedSummary(u.issue)}" (or write the summary)`);
      /* a unit that is itself a tracking issue, its Row not moved as its own board in this tree stands (RULES §3, "A unit that is itself a tracking issue";
         lib.js trackingUnitStale()): pending once its plan has landed, in progress from its first unit's start; where nothing tells, no warning */
      else if (posInt(u.issue) && require("./lib.js").trackingUnitStale(dir, plan, r)) warn(`UNIT SUMMARY STALE: ${at} ${require("./lib.js").trackingUnitStale(dir, plan, r)}`);
      /* a blocker is an issue number, or { unit: k }, a unit of this board by its number while that unit has no issue yet (RULES §3, unit.blockedBy):
         the dependencies between a plan's units are on the board before they are filed, and
         sub-issues-filed writes each as its issue number once that unit is filed */
      if (u.blockedBy != null && !Array.isArray(u.blockedBy)) fail(`${at}.unit.blockedBy must be a list`);
      (Array.isArray(u.blockedBy) ? u.blockedBy : []).forEach((n, j) => { const bat = `${at}.unit.blockedBy[${j}]`;
        if (isUnitRef(n)) {
          const hits = rows.filter(y => y && y.unit && y.unit.n === n.unit);
          if (Object.keys(n).length !== 1) fail(`${bat} is { "unit": n } and nothing else`);
          if (!hits.length) fail(`${bat} names unit ${n.unit}, which no unit row of the board numbers (unit.n)`);
          else if (hits.length > 1) fail(`${bat} names unit ${n.unit}, which ${hits.length} unit rows number (${hits.map(y => y.id).join(", ")}): unit.n tells the units apart`);
          else if (hits[0] === r) fail(`${bat}: unit ${n.unit} names itself as its own blocker`);
          else if (unitFiled(hits[0])) fail(`${bat} names unit ${n.unit}, filed as #${hits[0].unit.issue}: a filed unit is named by its issue number (sub-issues-filed writes it, and so does fill.js)`);
        } else if (!posInt(n)) fail(`${bat} must be an issue number, or { "unit": n } for a unit of this board not filed yet`);
        else if (n === u.issue) fail(`${bat}: #${n} names the unit itself as its own blocker`); });
      // The sub-issue's board (RULES §1): when its file exists in this tree the row links it, relative to this folder; a link to
      // a board that does not exist is dead. embed.js sets both from the folders on disk.
      const hit = subIssueBoard(dir, u);
      if (hit && u.board !== hit.board) fail(`${at}: #${u.issue} has a board (${hit.board}) that this unit row does not link (unit.board is ${u.board ? JSON.stringify(u.board) : "unset"}): run embed.js, which links it`);
      if (!hit && u.board) fail(`${at}: unit.board ${JSON.stringify(u.board)} names no board in this tree, a dead link: run embed.js, which clears it`);
      if (!hit && posInt(u.issue)) {
        const away = plans.filter(p => path.basename(p.dir).startsWith(u.issue + "-") && fs.existsSync(path.join(p.dir, "dashboard.html")));
        if (away.length) warn(`${at}: #${u.issue}'s board is at ${away[0].folder}/dashboard.html, outside this tracking board's folder: the board keeps linking the GitHub issue until the sub-issue's folder sits inside this one`);
      }
      if (str(u.folder)) checkLink(dir, u.folder, `${at}.unit.folder`);
      // The unit's run, mirrored from its own board by embed.js (RULES §3); its freshness is the warning further down.
      if (u.live != null) {
        const L = u.live;
        if (typeof L !== "object" || Array.isArray(L)) fail(`${at}.unit.live must be the mirror of the sub-issue board's run (embed.js writes it)`);
        else {
          if (!STEPS.includes(L.step)) fail(`${at}.unit.live.step must be one of ${STEPS.join(", ")} (got ${JSON.stringify(L.step)})`);
          ["since", "updated"].forEach(k => { if (L[k] != null && !STAMP.test(String(L[k]))) fail(`${at}.unit.live.${k} "${L[k]}" is not a date or an ISO date-time`); });
          if (L.resume != null && !STEPS.includes(L.resume)) fail(`${at}.unit.live.resume "${L.resume}" is not a step`);
        }
      }
      // The unit's landing, mirrored from its own board by embed.js (RULES §3, "The units' landings"): { pr?, merge? }
      if (u.landing != null) {
        const L = u.landing;
        if (typeof L !== "object" || Array.isArray(L) || (L.pr == null && L.merge == null)) fail(`${at}.unit.landing must be the mirror of the sub-issue board's landing, { pr?, merge? } (embed.js writes it)`);
        else {
          if (L.pr != null && !posInt(L.pr)) fail(`${at}.unit.landing.pr ${JSON.stringify(L.pr)} is not a pull request's number`);
          if (L.merge != null && !SHA.test(String(L.merge))) fail(`${at}.unit.landing.merge ${JSON.stringify(L.merge)} is not a commit sha`);
        }
      }
    }
  });

  if (LEGACY.length) warn(`${LEGACY.length === rows.length ? "every verdict is" : `${LEGACY.length} of ${rows.length} verdicts are`} one paragraph (verdict.summary), written before the statements (${LEGACY.slice(0, 6).join(", ")}${LEGACY.length > 6 ? ", …" : ""}): split each into verdict.statements, one decision each with the plan reference it rests on, and the As built cell into one statement per verdict statement (RULES §2, "Statements"; §9)`);
  /* The statements' references (RULES §2, "Statements"): each excerpt copied from the plan section it names, and that section unchanged
     since; a reference to a section that is gone is a warning too (correct the reference, or record it). */
  /* a reference's section number before its excerpt (RULES §2, "Statements"): embed.js writes it, { ref, label, from } */
  statementRefsOf(plan).forEach(x => { const n = x.s.refNumber; if (n == null) return;
    if (typeof n !== "object" || typeof n.label !== "string" || !/^§\S/.test(n.label) || !["headings", "anchor"].includes(n.from) || typeof n.ref !== "string") fail(`${x.at}.refNumber must be { ref, label: "§n", from: headings | anchor }, written by embed.js (got ${JSON.stringify(n)})`);
    else if (n.from === "anchor" && n.ref === String(x.s.ref).trim()) warn(`${x.at}: its reference ${n.ref} shows "${n.label}?": the number is read from the anchor alone (${n.label.slice(1)} may be a dotted number, such as ${n.label.slice(1).split("").join(".")}), as its file's headings could not decide it`); });
  excerptDrift(plan, dir).forEach(x => {
    if (x.kind === "gone") warn(`${x.at}: its reference ${x.ref} names no section: ${x.why}; correct the reference (a factual error is corrected in place, under notes.corrections)`);
    else if (x.kind === "missing") warn(`${x.at}: no excerpt of ${x.ref} is copied yet: run embed.js, which copies the section's heading and first paragraph`);
    else warn(`${x.at}: the plan section ${x.ref} ("${x.heading}") has changed since its excerpt was copied (${x.have} → ${x.want}): read it again; if the statement still rests on it, re-copy its excerpt alone (embed.js <folder> --refresh-excerpt '${x.pick}'); if not, a factual error is corrected in place under notes.corrections, and a change of mind goes in column 4`);
  });
  /* The parent's board and the other issues' boards (RULES §1): a link names a board that exists in this tree, or it is dead;
     embed.js sets and clears both from the folders on disk. A missing link where a board exists is the warning below. */
  const p = plan.parent;
  if (p && p.issue != null && !posInt(p.issue)) fail("parent.issue must be the tracking issue's number");
  if (p && posInt(p.issue)) {
    const hit = parentBoard(dir, p);
    if (p.board && !hit) fail(`parent.board ${JSON.stringify(p.board)} names no board of #${p.issue} in this tree (the enclosing folder is not #${p.issue}'s, or holds no dashboard.html), a dead link: run embed.js, which clears it`);
    else if (p.board && hit && p.board !== hit.board) fail(`parent.board ${JSON.stringify(p.board)} is not #${p.issue}'s board (${hit.board}): run embed.js, which links it`);
    if (!hit) {
      const away = plans.filter(x => path.basename(x.dir).startsWith(p.issue + "-") && path.resolve(x.dir) !== path.resolve(dir) && fs.existsSync(path.join(x.dir, "dashboard.html")));
      if (away.length) warn(`the parent #${p.issue}'s board is at ${away[0].folder}/dashboard.html, but this board's folder is not inside it: the "part of" chip keeps linking the GitHub issue until this folder sits inside #${p.issue}'s`);
    }
  }
  /* A fix to an earlier plan's work (RULES §1, "A fix to an earlier plan's work"): fixOf names the landed
     issue it fixes, { issue, title?, board }; its folder sits inside that issue's folder (a folded-in fix) or under its own GitHub parent;
     embed.js sets fixOf.board from the folders on disk */
  const fx = plan.fixOf;
  if (fx != null) {
    if (typeof fx !== "object" || Array.isArray(fx) || !posInt(fx.issue)) fail('fixOf must be { "issue": <the landed issue this fixes>, "title": "…", "board": <set by embed.js> }');
    else {
      if (fx.issue === plan.issue) fail("fixOf names the board's own issue: it names the landed issue whose work this fixes");
      if (fx.title != null && !str(fx.title)) fail("fixOf.title is that issue's title, quoted verbatim, or left out");
      const want = fixOfBoard(dir, fx);
      if (fx.board && (!str(fx.board) || !fs.existsSync(path.resolve(dir, fx.board)))) fail(`fixOf.board ${JSON.stringify(fx.board)} names no board in this tree, a dead link: run embed.js, which clears it`);
      else if ((fx.board || null) !== want) warn(`fixOf.board is ${JSON.stringify(fx.board || null)}, but the folders on disk give ${JSON.stringify(want)}: run embed.js`);
      if (!plan.parent && !foldedIn(dir, plan)) warn(`this fix to #${fx.issue} has no GitHub parent and its folder is not inside #${fx.issue}'s: a folded-in fix sits in the folder of the issue it fixes (RULES §1)`);
    }
  }
  if (plan.issueBoards != null) {
    if (typeof plan.issueBoards !== "object" || Array.isArray(plan.issueBoards)) fail('issueBoards must be an object { "<issue>": "<path to its dashboard.html>" } (embed.js writes it)');
    else {
      const want = otherBoards(plan, dir);
      Object.keys(plan.issueBoards).forEach(n => {
        const b = plan.issueBoards[n];
        if (!/^\d+$/.test(n)) fail(`issueBoards key "${n}" is not an issue number`);
        else if (!str(b) || !fs.existsSync(path.resolve(dir, b))) fail(`issueBoards["${n}"] ${JSON.stringify(b)} names no board in this tree, a dead link: run embed.js, which clears it`);
        else if (want[n] !== b) warn(`issueBoards["${n}"] is ${JSON.stringify(b)}, but embed.js would write ${want[n] ? JSON.stringify(want[n]) : "nothing (#" + n + " is not named on this board, or is its parent or a unit)"}: run embed.js`);
      });
    }
  }

  /* The shared boards (GUIDANCE.md §5; RULES §1, "Links"): plan.links, set by embed.js from the files on disk; a link never points at a
     file that is not there. */
  if (plan.links === undefined) warn("links is missing: the board was embedded before the shared-links rule (the repository work board, the repository state board and the system boards linked only where their files exist): run embed.js");
  else if (!plan.links || typeof plan.links !== "object" || Array.isArray(plan.links)) fail("links must be an object { workBoard, repoBoard, boards: { <slug>: path } } (embed.js writes it; repoPage and pages on a board whose template is older)");
  else {
    const dead = (k, p) => { if (typeof p !== "string" || !p.trim() || /^[a-z]+:/i.test(p) || !fs.existsSync(path.resolve(dir, p))) fail(`DEAD LINK: links.${k} ${JSON.stringify(p)} names no file from this folder: run embed.js, which sets it from the files on disk`); };
    ["workBoard", "repoBoard", "repoPage"].forEach(k => { if (plan.links[k] !== undefined) dead(k, plan.links[k]); });
    ["boards", "pages"].forEach(g => Object.entries(plan.links[g] && typeof plan.links[g] === "object" ? plan.links[g] : {}).forEach(([s, p]) => dead(`${g}.${s}`, p)));
    const want = require("./lib.js").sharedLinks(plan, dir);
    if (JSON.stringify(want) !== JSON.stringify(plan.links)) warn(`links is ${JSON.stringify(plan.links)}, but the files on disk give ${JSON.stringify(want)}: run embed.js`);
  }
  const w = plan.wip;
  if (!w || typeof w !== "object") warn("wip is missing: the WIP strip has nothing to show");
  else {
    /* an older board laid before its run starts (a tracking issue's unit; a board is laid at its run's sized now, RULES §4) has no step yet: status planned, nothing glows */
    if (w.step == null && plan.status === "planned") { if ((w.current || []).length) fail("a board whose run has not started (no wip.step) glows nothing: wip.current is empty"); }
    else if (!STEPS.includes(w.step)) fail(`wip.step must be one of ${STEPS.join(", ")} (got ${JSON.stringify(w.step)})`);
    if (["sub-issues", "boards"].includes(w.step) && plan.kind !== "tracking") fail(`wip.step "${w.step}" is a tracking board's own step (filing its units; on an older board, creating their boards)`);
    /* rows before research (RULES §3, "Research: the rows being researched"): the rows are filled from the
       gaps and named before the research starts, so an issue board at research whose research has started (a question recorded, or the
       phase past planning) with no rows is a defect. Research planning on a rowless board is not (nothing glows, the panel shows the
       planning), and neither is a tracking board, whose rows are its units, written at the architecture's sign-off, after its research. */
    { const rs = ["halted", "escalated"].includes(w.step) ? w.resume : w.step, qn = Array.isArray(w.questions) ? w.questions.length : 0, ph = w.research && typeof w.research === "object" ? w.research.phase : null;
      /* a foundation whose Gap column is still being written (RULES §4, "The foundation") is honest: events keep applying while its fill is composed, and the fill names the rows */
      if (rs === "research" && plan.kind !== "tracking" && !(Array.isArray(plan.rows) && plan.rows.length) && (qn || ["research", "verification", "complete"].includes(ph)) && filling.columns.includes("gap"))
        warn(`no rows at research yet: the board's Gap column is still being written (plan.foundation)`);
      else if (rs === "research" && plan.kind !== "tracking" && !(Array.isArray(plan.rows) && plan.rows.length) && (qn || ["research", "verification", "complete"].includes(ph)))
        fail(`NO ROWS AT RESEARCH: the board is at research${w.step !== rs ? ` (${w.step}, resuming there)` : ""} with ${qn ? `${qn} research question${qn === 1 ? "" : "s"} recorded` : `its research phase at ${ph}`} and no rows: the rows are named from the gaps before the research starts; write them (each with its gap) and name them in the questions`); }
    (w.steps || []).forEach((s, j) => { if (!STEPS.includes(s)) fail(`wip.steps[${j}] "${s}" is not a step`); });
    /* the mark of a board being updated (RULES §3, "Live updates"; plan/scripts/updating.js): set while a template or convention is applied, cleared
       when that is done, so a board that holds it is either being updated now or was left marked; a warning only */
    if (w.updating != null) {
      if (typeof w.updating !== "object" || Array.isArray(w.updating) || !isTime(w.updating.since)) warn(`BOARD MARKED UPDATING: wip.updating is not in its form ({ since: <time> }): updating.js --off clears it`);
      else warn(`BOARD MARKED UPDATING: the board has been marked as being updated since ${w.updating.since}; its live indicator reads "LIVE · updating" until updating.js --off clears the mark`);
    }
    /* the route line (RULES §3, "The units' own runs"; §8): wip.line and wip.steps written together by steps-line, on a tracking board; warnings only */
    { const LB = require("./lib.js"), L = w.line, onRoute = JSON.stringify(w.steps) === JSON.stringify(LB.ONE_BRANCH_STEPS);
      if (L != null) {
        if (!L || typeof L !== "object" || Array.isArray(L) || !LB.STEPS_LINES[L.name] || !LB.isBranchName(L.into) || !isTime(L.at)) warn(`STEPS LINE MISMATCH: wip.line ${JSON.stringify(L)} is not { name: "one-branch", into: <a branch name>, at: <an ISO date-time> }, as steps-line writes it`);
        else if (plan.kind !== "tracking") warn(`STEPS LINE MISMATCH: wip.line names the ${L.name} line on a board whose kind is not tracking: only a tracking board takes a steps line`);
        else if (JSON.stringify(w.steps) !== JSON.stringify(LB.STEPS_LINES[L.name])) warn(`STEPS LINE MISMATCH: wip.line names the ${L.name} line, but wip.steps is ${JSON.stringify(w.steps || null)}, not ${LB.STEPS_LINES[L.name].join(" · ")}: the board reads as on its standard line`);
      } else if (onRoute && plan.kind === "tracking") warn(`STEPS LINE MISMATCH: wip.steps is the route line (${LB.ONE_BRANCH_STEPS.join(" · ")}), but the board records no wip.line: steps-line writes both, and the board reads as on its standard line`); }
    ["since", "updated"].forEach(k => { if (w[k] != null && !STAMP.test(String(w[k]))) fail(`wip.${k} "${w[k]}" is not a date or an ISO date-time`); });
    if (w.step === "halted") {
      if (!str(w.waitingOn) && !str(w.detail)) fail("a halted board says what waits on the user (wip.waitingOn)");
      const since = Date.parse(w.since || w.updated || "");
      if (since && Date.now() - since > 86400000) warn(`halted since ${w.since || w.updated}: more than a day`);
    }
    /* the waits on the user (RULES §2, "Waits on the user are not active time"): wip.waits, oldest first, each { step, since, ended, by }, written by
       apply-event.js (lib.js waitSteps()); at most the last one open, and an open one only while the board records the run waiting on the
       user (lib.js waitsOnUser()); by the event that marked it, never held to a list of event types */
    if (w.waits != null) {
      if (!Array.isArray(w.waits)) fail("wip.waits is the waits on the user, oldest first: [{ step, since, ended, by }]");
      else { let prev = null; const waiting = waitsOnUser(w);
        w.waits.forEach((x, j) => { const a = `wip.waits[${j}]`;
          if (!x || typeof x !== "object" || Array.isArray(x)) { fail(`${a} must be one wait, { step, since, ended, by }`); return; }
          if (!isTime(x.since)) fail(`${a}.since is the ISO date-time the question was put (got ${JSON.stringify(x.since)})`);
          if (x.ended != null && !isTime(x.ended)) fail(`${a}.ended is the ISO date-time the answer came, or null while it waits (got ${JSON.stringify(x.ended)})`);
          if (isTime(x.since) && isTime(x.ended) && Date.parse(x.since) > Date.parse(x.ended)) fail(`${a}: since ${x.since} is after ended ${x.ended}`);
          if (x.step != null && (!STEPS.includes(x.step) || ["halted", "escalated", "cancelled", "landed"].includes(x.step))) fail(`${a}.step is the step the run waited in (got ${JSON.stringify(x.step)})`);
          if (!waitByOk(x.by)) fail(`${a}.by is the event that marked the wait (an event's name, or open-points) (got ${JSON.stringify(x.by)})`);
          if (prev && isTime(x.since) && Date.parse(x.since) < Date.parse(prev)) fail(`${a} began ${x.since}, before the wait ahead of it ended (${prev}): the waits run oldest first and never overlap`);
          if (x.ended == null && j < w.waits.length - 1) fail(`${a} is open (no ended) with a wait after it: only the last wait may be open`);
          if (x.ended == null && !waiting) warn(`${a} is open while the board records no wait on the user (wip.step ${w.step}): the event that took it out of its wait ends the wait`);
          prev = isTime(x.ended) ? x.ended : x.since; });
        if (waiting && !w.waits.some(x => x && x.ended == null)) warn(`the board is ${w.step} with no open wait in wip.waits: the stop was raised before the waits were recorded; the Timeline takes wip.since as its start`); }
    }
    /* the stretches when the run was not running (RULES §2, "A run not running is not active time"): wip.outages, oldest first, each { step, since, ended,
       reason }, written by apply-event.js (lib.js outageSteps()): closed, in order, overlapping no other, no wait and no visit */
    if (w.outages != null) {
      if (!Array.isArray(w.outages)) fail("wip.outages is the stretches when the run was not running, oldest first: [{ step, since, ended, reason }]");
      else { let prev = null; const ms = x => Date.parse(x), overlap = (a, b, c, d) => ms(a) < ms(d) && ms(c) < ms(b);
        w.outages.forEach((x, j) => { const a = `wip.outages[${j}]`;
          if (!x || typeof x !== "object" || Array.isArray(x)) { fail(`${a} must be one stretch, { step, since, ended, reason }`); return; }
          if (!isTime(x.since)) fail(`${a}.since is the ISO date-time the run stopped (got ${JSON.stringify(x.since)})`);
          if (!isTime(x.ended)) fail(`${a}.ended is the ISO date-time the run came back: a stretch is recorded only once a restart is known (got ${JSON.stringify(x.ended)})`);
          if (x.step != null && (!STEPS.includes(x.step) || ["halted", "escalated", "cancelled", "landed"].includes(x.step))) fail(`${a}.step is the step the run was in (got ${JSON.stringify(x.step)})`);
          if (x.reason != null && !str(x.reason)) fail(`${a}.reason is why, in plain words, or null`);
          if (!isTime(x.since) || !isTime(x.ended)) return;
          if (ms(x.since) >= ms(x.ended)) fail(`${a}: since ${x.since} is not before ended ${x.ended}`);
          if (prev && ms(x.since) < ms(prev)) fail(`${a} began ${x.since}, before the stretch ahead of it ended (${prev}): the stretches run oldest first and never overlap`);
          prev = x.ended;
          (Array.isArray(w.waits) ? w.waits : []).filter(y => y && isTime(y.since)).forEach(y => { if (overlap(x.since, x.ended, y.since, isTime(y.ended) ? y.ended : "9999-12-31T00:00:00Z")) fail(`${a} overlaps the wait on the user from ${y.since}: a time is one or the other`); });
          Object.entries(w.history && typeof w.history === "object" && !Array.isArray(w.history) ? w.history : {}).forEach(([s, vs]) => (Array.isArray(vs) ? vs : []).filter(V => V && isTime(V.since) && isTime(V.ended)).forEach(V => { if (overlap(x.since, x.ended, V.since, V.ended)) fail(`${a} overlaps a visit of ${s} (${V.since} → ${V.ended}): a visit never counts it`); }));
          if (!["built", "abandoned"].includes(plan.status) && !["halted", "escalated", "landed", "cancelled"].includes(w.step) && isTime(w.since) && ms(w.since) < ms(x.ended)) fail(`${a}: the running visit began ${w.since}, before the stretch ended: it would count it`); }); }
    }
    if (w.resume != null && !STEPS.includes(w.resume)) fail(`wip.resume "${w.resume}" is not a step`);
    (w.qa || []).forEach((p, j) => { if (!posInt(p.pass)) fail(`wip.qa[${j}].pass must be a pass number`); if (!QA.includes(p.verdict)) fail(`wip.qa[${j}].verdict must be one of ${QA.join(", ")}`); if (p.date && !DATE.test(p.date)) fail(`wip.qa[${j}].date "${p.date}" is not YYYY-MM-DD`);
      /* finding counts: by kind (findings: documentation, test, code) and, where the qa report states it, by severity (severity: {"<word>": n}) */
      /* the in-place mark is derived (lib.js qaInPlace()) from the recorded route, never stored */
      /* the pass's test report (RULES §4, the qa-pass row): its path, plain text (a build output, never committed), and the live view's copy */
      if (p.report != null && (!str(p.report) || /^(?:[a-z]:[\\/]|[\\/])/i.test(p.report))) fail(`wip.qa[${j}].report is the test report's path from the repository root (build/reports/tests/index.html), never a machine-local path (got ${JSON.stringify(p.report)})`);
      if (p.reportCopy != null && (!str(p.reportCopy) || !/^[\w.-]+(\/[\w.-]+)*$/.test(p.reportCopy) || p.reportCopy.split("/").includes(".."))) fail(`wip.qa[${j}].reportCopy is the path of its copy under docs/plans/.live/open/ (apply-event.js takes it), or left out`);
      /* the mark of a returned verdict with no running before it (apply-event.js at qa-pass; RULES §4, the qa-pass row): warned on, so it is never silent */
      if (p.startUnrecorded != null && p.startUnrecorded !== true) fail(`wip.qa[${j}].startUnrecorded is true, set by apply-event.js, or left out (got ${JSON.stringify(p.startUnrecorded)})`);
      else if (p.startUnrecorded) warn(`QA START NOT RECORDED: wip.qa[${j}] (pass ${p.pass}) returned with no qa-pass verdict "running" before it, so the pass's start is not on the record: its qa visit has no start of its own`);
      if (p.inPlace != null) fail(`wip.qa[${j}].inPlace is derived from the pass's route (lib.js qaInPlace()), never stored: record route "on-the-spot" instead`);
      if (p.route != null && !ROUTES.includes(p.route)) fail(`wip.qa[${j}].route must be one of ${ROUTES.join(", ")} (got ${JSON.stringify(p.route)})`);
      else if (p.route != null && p.verdict !== "changes-requested") warn(`wip.qa[${j}] (pass ${p.pass}) records a route (${p.route}) but its verdict is ${p.verdict}: a route answers requested changes`);
      ["findings", "severity"].forEach(k => { const f = p[k]; if (f == null) return; if (typeof f !== "object" || Array.isArray(f) || Object.entries(f).some(([n, c]) => !/^[a-z][a-z-]*$/.test(n) || !(Number.isInteger(c) && c >= 0))) fail(`wip.qa[${j}].${k} must map a lower-case word to a count, e.g. {"major": 2, "minor": 3} (got ${JSON.stringify(f)})`); }); });
    const cur = Array.isArray(w.current) ? w.current : [];
    cur.forEach(a => {
      const parts = String(a).split(".");
      if (parts.length === 1) { if (parts[0] === "units") { if (plan.kind !== "tracking") fail('wip.current "units" (the label column of the unit rows) is a tracking board\'s'); } else if (!COLUMNS.includes(parts[0])) fail(`wip.current "${a}" is neither a column nor a <row-id>.<column> address`); }
      /* a unit row's label cell, <unit-id>.units: the unit being filed as a sub-issue, then its board created (RULES §3) */
      else if (parts.length === 2 && parts[1] === "units") { if (plan.kind !== "tracking") fail(`wip.current "${a}" (a unit row's label, glowing while the unit is filed or its board created) is a tracking board's`); else if (!rows.some(r => r.id === parts[0] && r.unit)) fail(`wip.current "${a}" names no unit row`); }
      else if (parts.length !== 2 || !ids.has(parts[0]) || !COLUMNS.includes(parts[1])) fail(`wip.current "${a}" names no cell`);
    });
    // The standing rule (RULES §3): a unit that has landed leaves wip.current in the same pre-merge refresh.
    cur.forEach(a => { const r = rows.find(x => x.id === String(a).split(".")[0]); if (r && r.unit && (r.asBuilt || {}).state === "landed") fail(`wip.current "${a}" names a landed unit; the pre-merge refresh removes it from wip.current`); });
    /* no count limit (plan/RULES.md §3): the glow names exactly the cells being worked on, however many; the step-to-column map below
       is the only check on what glows */
    if ((w.step === "landed" || plan.status === "built") && cur.length) warn("a landed board has wip.current set; nothing glows once it has landed");
    if (w.step === "landed" && plan.status !== "built") fail('wip.step is "landed" but status is not "built"');
    /* The FullPulse follows the step (RULES §3, the step-to-column map; lib.js GLOW_MAP): wip.current holds what wip.step's row of the
       map gives it, a halted or escalated board what the step it stopped in gives (wip.resume), held still as a ring. */
    const gm = glowMismatch(plan);
    /* The research questions (RULES §3, "Research: the rows being researched"; §4, research-started and research-returned): each
       { question, rows, findings }, findings null while it is open; researched clears them, and the trail keeps each findings file. */
    if (w.questions != null) {
      if (!Array.isArray(w.questions)) fail('wip.questions must be an array of research questions, each { "question": "<slug>", "rows": ["<row-id>", …], "findings": null | "<path>" }');
      else {
        const seen = new Set();
        w.questions.forEach((q, j) => {
          const qat = `wip.questions[${j}]`;
          if (!q || typeof q !== "object" || Array.isArray(q)) { fail(`${qat} must be an object { question, rows, findings }`); return; }
          if (!str(q.question) || !ID.test(q.question)) fail(`${qat}.question must be the research question's kebab-case slug`);
          else if (seen.has(q.question)) fail(`${qat}: a second entry for question "${q.question}"`); else seen.add(q.question);
          if (!Array.isArray(q.rows) || q.rows.some(x => !str(x))) fail(`${qat}.rows must be an array of row ids (empty when the question names no row)`);
          else q.rows.filter(x => !ids.has(x)).forEach(x => warn(`${qat} ("${q.question}") names "${x}", which is not a row of this board: while none of its rows is, the question glows the whole Considered column`));
          if (q.findings != null && !str(q.findings)) fail(`${qat}.findings is the path of the question's findings once it has returned, or null while it is open`);
          else if (str(q.findings)) { checkLink(dir, q.findings, `${qat}.findings`); if (!(plan.trail || []).some(t => t && t.ref === q.findings)) warn(`${qat} ("${q.question}") has returned (${q.findings}), but the trail records no entry with that ref: research-returned records the findings in the trail`); }
          ["started", "returned"].forEach(k => { if (q[k] != null && !STAMP.test(String(q[k]))) fail(`${qat}.${k} "${q[k]}" is not a date or an ISO date-time`); });
          /* the question's state (RULES §3, "Research: the questions and their states"): one of Q_STATES, and its findings recorded
             exactly when it has returned; a question with no state reads from its findings (written before the states) */
          if (q.state == null) warn(`${qat} ("${q.question}") records no state: it reads "${qState(q)}" from its findings; the research events write it (${Q_STATES.join(", ")})`);
          else if (!Q_STATES.includes(q.state)) fail(`${qat}.state must be one of ${Q_STATES.join(", ")} (got ${JSON.stringify(q.state)})`);
          else if (Q_NEEDS_FINDINGS.includes(q.state) && !str(q.findings)) fail(`${qat} ("${q.question}") is "${q.state}" but records no findings: a question has returned, its findings path recorded, before it is ${q.state}`);
          else if (!Q_NEEDS_FINDINGS.includes(q.state) && q.findings != null) fail(`${qat} ("${q.question}") is "${q.state}" but records findings (${q.findings}): research-returned sets it "returned"`);
        });
        const rs = ["halted", "escalated"].includes(w.step) ? w.resume : w.step, qsAll = w.questions.filter(q => q && typeof q === "object");
        /* the questions stay, complete, until the plan is accepted (on a tracking board, the architecture signed off), so the rows keep
           their green ring; at research a question is anything but complete; past the plan they are cleared */
        const keeps = tracking ? ["research", "architecture"] : ["research", "architecture", "plan"];
        if (qsAll.length && !["built", "abandoned"].includes(plan.status) && rs) {
          if (!keeps.includes(rs)) warn(`wip.questions records ${qsAll.length} research question${qsAll.length === 1 ? "" : "s"} while the run is at "${rs}": ${tracking ? "architecture-signed-off" : "plan-accepted"} clears them (the trail keeps each question's findings)`);
          else if (rs !== "research" && qsAll.some(q => qState(q) !== "complete")) warn(`wip.questions at "${rs}" holds questions that are not complete (${qsAll.filter(q => qState(q) !== "complete").map(q => q.question).slice(0, 4).join(", ")}): researched sets every question complete`);
          else if (rs === "research" && qsAll.every(q => qState(q) === "complete")) warn("every research question is complete while the run is still at research: researched moves the step on");
        }
      }
    }
    /* The step panel's facts (RULES §3, "The step panel"): each optional, each written from an event's facts or the folder's documents. */
    checkPanel(plan, w, ids, tracking, dir);
    if (gm) warn(`wip.current ${JSON.stringify(cur)} does not match wip.step "${w.step}"${gm.via ? ` (it stopped in "${gm.step}", wip.resume, and keeps that step's glow as a still ring)` : ""}: at "${gm.step}" the map glows ${gm.want}; off the map: ${gm.bad.join(", ")} (plan/RULES.md §3, the FullPulse follows the step)`);
    else if (!["built", "abandoned"].includes(plan.status) && w.step !== "landed" && !(["halted", "escalated"].includes(w.step) && !w.resume)) ok(`wip.current keeps the step-to-column map at "${w.step}"${["halted", "escalated"].includes(w.step) ? ` (the glow of "${w.resume}", the step it stopped in, held still)` : ""}`);
    /* wip.next (RULES §3): on a tracking board, always the next unit in landing order — the first unit row, in row order, that is
       pending, not in wip.current and not left for later (lib.js nextUnit()) — or null when none is left. It is never also current,
       never a unit already done and never one whose verdict leaves it as is. A board written before wip.next existed (no key at all)
       only warns. */
    if (!tracking && w.next != null) fail(`wip.next "${w.next}" is set on a board whose kind is not tracking; only a tracking board names a next unit`);
    if (tracking) {
      const units = rows.filter(r => r.unit), inCur = r => unitInRun(cur, r.id);
      const want = nextUnit(plan);
      if (w.next != null) {
        const nx = units.find(r => r.id === w.next);
        if (typeof w.next !== "string" || !nx) fail(`wip.next ${JSON.stringify(w.next)} names no unit row (it takes a unit row's id)`);
        else {
          const st = (nx.asBuilt || {}).state;
          if (st !== "pending") fail(`wip.next "${w.next}" names a unit whose state is ${st}; the next unit has not started`);
          if (inCur(nx)) fail(`wip.next "${w.next}" is also in wip.current; when its run starts it moves to wip.current and the following unit becomes next`);
          if (st === "pending" && leftForLater(nx)) fail(`wip.next "${w.next}" names a unit left for later (its verdict leaves it as is): the next unit skips it`);
        }
      }
      if (!("next" in w)) { if (want) warn(`wip.next is not recorded; the next unit in landing order is "${want.id}" (#${want.unit.issue})`); }
      else if ((w.next || null) !== (want ? want.id : null)) fail(want
        ? `wip.next is ${JSON.stringify(w.next)}, but the next unit in landing order is "${want.id}" (#${want.unit.issue}): the first pending unit not in wip.current and not left for later`
        : `wip.next is "${w.next}", but no unit is left that is pending, not in wip.current and not left for later: it is null`);
    }
    if (plan.status === "built" && w.step !== "landed") fail('a built plan has wip.step "landed"');
    /* A tracking board's wip.step is the tracking issue's own phase (RULES §3): "implementation" while its units run, never a
       unit's step, which its unit line shows from the mirror. */
    if (tracking && ["plan", "branch", "qa", "remediation"].includes(w.step)) warn(`wip.step "${w.step}" is a unit's step; a tracking board's wip.step is its own phase ("implementation" while its units run), and each unit in progress shows its own step from its mirror (unit.live)`);
    ["waitsOn", "blocks"].forEach(k => ((w.blockers || {})[k] || []).forEach((x, j) => { if (!posInt(x.issue)) fail(`wip.blockers.${k}[${j}].issue must be an issue number`); }));
  }
  /* The units' runs (RULES §3): each unit in progress mirrors its sub-issue board's run; a mirror that lags that board is a warning,
     fixed by re-embedding (embed.js on the tracking board, or on the sub-issue's board, which re-embeds its parent). */
  if (tracking) staleUnitRuns(plan, dir).forEach(x => {
    const at = `rows(${x.row.id}).unit.live (#${x.unit.issue})`, fix = "run embed.js on this folder, or on the sub-issue's, which re-embeds this one";
    if (x.kind === "older") warn(`${at} mirrors its board's run as of ${x.have.updated}, older than the board's wip.updated ${x.want.updated} (now step ${x.want.step}): ${fix}`);
    else if (x.kind === "missing") warn(`${at}: the unit is in progress and its board exists, but this board does not mirror its run (now step ${x.want.step}, updated ${x.want.updated}): ${fix}`);
    else if (x.kind === "differs") warn(`${at} differs from its board's run (step ${x.want.step}, updated ${x.want.updated}) although it is not older: the board changed without a new wip.updated; ${fix}`);
    else warn(`${at}: a mirror embed.js would clear (${x.inCur ? "no board of the unit in this tree, or this board is not live" : "the unit is not in progress"}): run embed.js on this folder`);
  });
  /* On a sub-issue's board: its parent's tracking board, in the enclosing folder, mirrors this run; it lags until re-embedded. */
  if (!tracking && posInt(plan.issue)) {
    const up = parentFolder(dir, plan);
    if (up) { let tp = null; try { tp = JSON.parse(fs.readFileSync(path.join(viewedFolder(up), "plan.json"), "utf8")); } catch (e) { /* the parent's own check reports it */ }
      if (tp) staleUnitRuns(tp, up).filter(x => x.unit.issue === plan.issue && x.kind !== "orphan").forEach(x => warn(`the parent #${tp.issue}'s tracking board mirrors this run ${x.kind === "missing" ? "not at all" : x.kind === "older" ? `as of ${x.have.updated}, older than this board's ${x.want.updated}` : "with other content"}: run embed.js on this folder, which re-embeds it`)); }
  }
  /* paths outside a code span in the rows' texts (RULES §7): one warning, its first sites named */
  { const hits = []; rows.forEach((r, i) => rowPathTexts(r, `rows[${i}]${r && r.id ? ` (${r.id})` : ""}`).forEach(([s, w]) => unquotedPaths(s).forEach(p => hits.push(`${w} "${p}"`))));
    if (hits.length) warn(`UNQUOTED PATH: ${hits.length} path${hits.length === 1 ? "" : "s"} outside a code span (RULES §7: file paths in \`code\` spans, so the board draws them as code): ${hits.slice(0, 6).join(", ")}${hits.length > 6 ? `, and ${hits.length - 6} more` : ""}; write each in backticks${boardLanded(plan) ? " (a landed board keeps its data as it landed)" : ""}`); }
  checkImpact(plan, dir, systems, rows, tracking);
  /* The Tests tab (RULES §2, "The Tests tab"): the board's tests block (testslib.js testsProblems()), a unit row's mirror of its board's
     (unit.tests, tracking boards only, written by embed.js), and a mirror that differs from the unit's board (fixed by embed.js). */
  { const TL = require("./testslib.js"), p = TL.testsProblems(plan); p.fail.forEach(fail); p.warn.forEach(warn);
    rows.forEach((r, i) => { if (!r || !r.unit || r.unit.tests == null) return; const at = `rows[${i}] (${r.id})`;
      if (!tracking) fail(`${at}.unit.tests on a board that is not a tracking board`); TL.mirrorProblems(r.unit.tests, at).forEach(fail); });
    if (tracking) unitTests(plan, dir).forEach(x => { if (JSON.stringify(x.have) !== JSON.stringify(x.want)) warn(`rows(${x.row.id}).unit.tests (#${x.unit.issue}) ${x.want ? (x.have ? "differs from its board's tests" : "is missing: its board records tests") : "is a mirror embed.js would clear (no board of the unit in this tree, or it records no tests)"}: run embed.js on this folder, or on the sub-issue's, which re-embeds this one`); }); }
  /* The units' landings (RULES §3, "The units' landings"): unit.landing on a tracking board only, and a mirror that differs
     from the unit's board (fixed by embed.js) */
  rows.forEach((r, i) => { if (r && r.unit && r.unit.landing != null && !tracking) fail(`rows[${i}] (${r.id}).unit.landing on a board that is not a tracking board`); });
  if (tracking) unitLandings(plan, dir).forEach(x => { if (JSON.stringify(x.have) !== JSON.stringify(x.want)) warn(`rows(${x.row.id}).unit.landing (#${x.unit.issue}) ${x.want ? (x.have ? "differs from its board's landing" : "is missing: its board has landed") : "is a mirror embed.js would clear (no board of the unit in this tree, or it has not landed)"}: run embed.js on this folder, or on the sub-issue's, which re-embeds this one`); });
  /* the branch a merge went into where it is not the default (RULES §3, "The units' landings"; §8): a branch's name; and a route-line board lands
     at the merge into the default branch, never at a unit's merge into its branch; warnings only */
  { const LB = require("./lib.js"), notB = (v, at) => { if (v !== undefined && !LB.isBranchName(v)) warn(`INTO NOT A BRANCH: ${at} ${JSON.stringify(v)} is not a branch's name`); };
    notB((plan.asBuilt || {}).into, "asBuilt.into");
    rows.forEach((r, i) => { if (!r) return; notB((r.asBuilt || {}).into, `rows[${i}] (${r.id}).asBuilt.into`); if (r.unit) notB((r.unit.landing || {}).into, `rows[${i}] (${r.id}).unit.landing.into`); });
    if (LB.oneBranch(plan) && plan.status === "built") {
      const m = String((plan.asBuilt || {}).merge || ""), same = x => !!x && m.length >= 7 && (String(x).startsWith(m) || m.startsWith(String(x)));
      rows.filter(r => r && r.unit && ((r.asBuilt || {}).into || (r.unit.landing || {}).into) && same((r.unit.landing || {}).merge || (r.asBuilt || {}).merge))
        .forEach(r => warn(`BUILT AT A BRANCH MERGE: the board is built at ${m.slice(0, 7)}, the merge of ${posInt(r.unit.issue) ? "#" + r.unit.issue : r.id} into ${(r.asBuilt || {}).into || r.unit.landing.into}: on the route line the board lands at the merge of its branch into the default branch, the tracking issue's own landing`)); } }
  if (plan.roadmap && typeof plan.roadmap === "object") (plan.roadmap.items || []).forEach((x, i) => reasonCheck(x, `roadmap.items[${i}]`));
  (plan.followUps || []).forEach((f, i) => { if (!posInt(f.issue) && !str(f.name)) fail(`followUps[${i}] needs an issue number or, for an unfiled follow-up, a name`); });
  (plan.documents || []).forEach((d, i) => { if (!str(d.label) && !str(d.path)) fail(`documents[${i}] needs a label or a path`); checkLink(dir, d.path, `documents[${i}].path`); });

  /* the display build's checks of plan.json (verify/slots.json), each owned by one job; one that throws is a warning, never a failure */
  try {
  /* slot s69 begin */
  /* the ABI dumps' change at the landing, impact.dump (plan/scripts/dumpchange.js): its form fails (only the landing writes it); an unrecorded
     removal and the new top-level types no API entry names are warnings, never failures */
  { const dp = require("./dumpchange.js").problems(plan); dp.fail.forEach(x => fail(x)); dp.warn.forEach(x => warn(x)); dp.ok.forEach(x => ok(x)); }
  /* slot s69 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  try {
  /* slot s70 begin */
  /* impact.api[].extendTier, the tier to implement or subclass an API entry (its Card's "implement · …" Badge; tier is the one to call it): a
     tier of IMP_TIERS or closed (nothing can implement it: a final, sealed, enum, object or annotation type), or null or absent when not stated.
     A malformed one fails, the field being new; closed on a type the ABI dump holds as a new interface or abstract class is warned on. */
  { const I = plan.impact && typeof plan.impact === "object" && !Array.isArray(plan.impact) ? plan.impact : null, xs = I && Array.isArray(I.api) ? I.api : [], EXT = [...IMP_TIERS, "closed"];
    const seams = new Set(); (I && I.dump && Array.isArray(I.dump.dumps) ? I.dump.dumps : []).forEach(d => (d && Array.isArray(d.seams) ? d.seams : []).forEach(s => { if (s && typeof s.name === "string") seams.add(s.name); }));
    const names = x => String(x.surface == null ? "" : x.surface).split("`").filter((c, i) => i % 2 === 1).map(c => (/^([A-Z][A-Za-z0-9_]*)/.exec(c.trim()) || [])[1]).filter(Boolean);
    xs.forEach((x, i) => { if (!x || typeof x !== "object" || x.extendTier == null) return; const at = `impact.api[${i}].extendTier`;
      if (!EXT.includes(x.extendTier)) { fail(`${at} must be one of ${EXT.join(", ")}, or null when not stated (got ${JSON.stringify(x.extendTier)})`); return; }
      const open = x.extendTier === "closed" ? [...new Set(names(x).filter(n => seams.has(n)))] : [];
      if (open.length) warn(`${at} is closed, but the ABI dump holds ${open.join(", ")} as a new interface or abstract class, which can be implemented: record the tier to implement it`); }); }
  /* slot s70 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  try {
  /* slot s71 begin */
  /* The units' dump figures (rows[].unit.dump; verify/fixtures/prp-contracts/unit.dump.json): on a tracking board only, in the mirror's form (a
     failure: only embed.js writes the field), and a mirror that differs from its unit's board (a warning: embed.js fixes it). A closed tracking
     board keeps the figures it closed with, so a figure whose unit's board is not in the tree is not warned there. The figure is the one
     embed.js computes (its slot s103): the unit's own impact.dump summed over its dumps. */
  { const isN = v => Number.isInteger(v) && v >= 0, pair = v => Array.isArray(v) && v.length === 2 && v.every(isN);
    const cnt = v => !!v && typeof v === "object" && !Array.isArray(v) && isN(v.classes) && isN(v.members) && Object.keys(v).length === 2;
    const KEYS = ["merge", "dumps", "changed", "lines", "classes", "members", "added", "removed"];
    const form = m => {
      if (!m || typeof m !== "object" || Array.isArray(m)) return "must be the unit's dump figure, an object (embed.js writes it)";
      const extra = Object.keys(m).filter(k => !KEYS.includes(k)); if (extra.length) return `carries ${extra.join(", ")}: the figure holds ${KEYS.join(", ")}`;
      if (typeof m.merge !== "string" || !/^[0-9a-f]{7,40}$/i.test(m.merge) || !isN(m.dumps) || typeof m.changed !== "boolean" || !pair(m.lines) || !pair(m.classes) || !pair(m.members) || !cnt(m.added) || !cnt(m.removed))
        return "needs merge (a commit), dumps (a count), changed (true or false), lines, classes and members (each [at the base, after the merge]), added and removed (each { classes, members })";
      const moved = m.added.classes + m.added.members + m.removed.classes + m.removed.members;
      if (!m.dumps && (m.changed || moved || [...m.lines, ...m.classes, ...m.members].some(n => n))) return "counts a figure with no dump (dumps 0)";
      if (m.changed !== moved > 0) return `changed is ${m.changed}, but it counts ${moved ? "classes or members added or removed" : "nothing added or removed"}`;
      if (m.classes[0] + m.added.classes - m.removed.classes !== m.classes[1]) return `${m.classes[0]} classes at the base, +${m.added.classes} −${m.removed.classes}, do not make the ${m.classes[1]} after the merge`;
      return null; };
    rows.forEach((r, i) => { if (!r || !r.unit || r.unit.dump == null) return; const at = `rows[${i}] (${r.id}).unit.dump`;
      if (!tracking) { fail(`DUMP MIRROR MALFORMED: ${at} on a board that is not a tracking board (a unit's figure is mirrored onto its tracking board only)`); return; }
      const p = form(r.unit.dump); if (p) fail(`DUMP MIRROR MALFORMED: ${at} ${p}`); });
    if (tracking) {
      const L = require("./lib.js"), closed = require("./levels.js").boardClosed(plan);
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
      rows.forEach(r => { if (!r || !r.unit || !Number.isInteger(r.unit.issue)) return;
        const want = figure(L.subIssuePlan(dir, r.unit)), have = r.unit.dump == null ? null : r.unit.dump;
        if (JSON.stringify(have) === JSON.stringify(want) || (!want && closed)) return;
        warn(`DUMP MIRROR STALE: rows(${r.id}).unit.dump (#${r.unit.issue}) ${want ? (have ? "differs from its board's dump figure" : "is missing: its board records a dump figure") : "is a mirror embed.js would clear (no board of the unit in this tree, or it records no dump figure)"}: run embed.js on this folder, or on the sub-issue's, which re-embeds this one`); });
    } }
  /* slot s71 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  try {
  /* slot s72 begin */
  /* the change's footprint at the landing, asBuilt.footprint (plan/scripts/footprint.js): its form fails (only the landing writes it), and so
     does one on a tracking board; one read at another merge than the board's is a warning */
  { const fq = require("./footprint.js").problems(plan); fq.fail.forEach(x => fail(x)); fq.warn.forEach(x => warn(x)); fq.ok.forEach(x => ok(x)); }
  /* slot s72 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  try {
  /* slot s73 begin */
  /* a unit's run record (verify/fixtures/prp-contracts/unit.run.json; runrecord.js unitRecordProblems()): rows[].unit.run, or for a unit that
     is itself a tracking board rows[].unit.runs (its units' runs, [{issue, run}]), on a tracking board only, in the form embed.js mirrors. A
     malformed one fails, as embed.js alone writes it; on an open tracking board a mirror missing, differing from its board, or one embed.js
     would clear warns (embed.js fixes each). A board embedded before the record, or a closed one, carries none: no fault. */
  { const p = require("./runrecord.js").unitRecordProblems(plan, dir); p.fail.forEach(fail); p.warn.forEach(warn); }
  /* slot s73 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }

  try {
  /* slot s113 begin */
  /* The units' dates (rows[].unit.dates { created, landed }, written by embed.js from the repository work board): a malformed one fails (only
     that mirror writes the field); a landing dated before its filing, a unit's dates on a board that is no tracking board, and dates that differ
     from the repository work board in this tree (an open tracking board, the work board read where it parses) warn, with the fix */
  {
    const DAY = /^\d{4}-\d{2}-\d{2}$/, isDay = v => typeof v === "string" && DAY.test(v) && !isNaN(Date.parse(v + "T00:00:00Z"));
    const withDates = rows.filter(r => r && r.unit && typeof r.unit === "object" && "dates" in r.unit);
    withDates.forEach(r => { const d = r.unit.dates, at = `rows(${r.id}).unit.dates${Number.isInteger(r.unit.issue) ? ` (#${r.unit.issue})` : ""}`;
      if (!d || typeof d !== "object" || Array.isArray(d) || Object.keys(d).some(k => !["created", "landed"].includes(k)) || !["created", "landed"].every(k => d[k] == null || isDay(d[k])) || (d.created == null && d.landed == null))
        { fail(`${at} must be the units' dates mirror, { created, landed }, each a calendar day (YYYY-MM-DD) or null, one at least a day (embed.js writes it; got ${JSON.stringify(d)})`); return; }
      if (d.created && d.landed && d.landed < d.created) warn(`${at}: landed ${d.landed} before it was filed ${d.created}: the repository work board records them so; its figure of units filed and landed leaves that landing out`); });
    if (withDates.length && !tracking) warn(`${withDates.length} unit Row${withDates.length === 1 ? "" : "s"} carry unit.dates on a board that is no tracking board: only a tracking board draws its units' dates`);
    const tree = root || treeRoot(dir), wbf = tree ? path.join(tree, "docs", "plans", "board.json") : null;
    if (tracking && !boardClosed(plan) && wbf && fs.existsSync(wbf)) {
      let wb = null; try { wb = JSON.parse(fs.readFileSync(wbf, "utf8")); } catch (e) { warn(`the units' dates not compared: docs/plans/board.json does not parse (${e.message})`); }
      if (wb) { const day = v => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v == null ? "" : v).trim()); return m && isDay(m[1]) ? m[1] : null; }, byIssue = new Map((Array.isArray(wb.rows) ? wb.rows : []).filter(w => w && Number.isInteger(w.issue)).map(w => [w.issue, w]));
        const stale = rows.filter(r => r && r.unit && Number.isInteger(r.unit.issue) && byIssue.has(r.unit.issue)).map(r => { const w = byIssue.get(r.unit.issue), had = r.unit.dates && typeof r.unit.dates === "object" ? r.unit.dates : {};
          const want = { created: day(w.created) || day(had.created), landed: (w.status === "landed" && w.landed ? day(w.landed.date) : null) || day(had.landed) };
          return (want.created || want.landed) && (want.created !== (had.created || null) || want.landed !== (had.landed || null)) ? `#${r.unit.issue} (the work board: filed ${want.created || "not recorded"}, landed ${want.landed || "not recorded"})` : null; }).filter(Boolean);
        if (stale.length) warn(`the units' dates differ from the repository work board for ${stale.join(", ")}: run embed.js on this folder, which mirrors them`);
        else ok(`the units' dates: as the repository work board records them`); }
    }
  }
  /* slot s113 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  const left = placeholders(plan, "", []);
  if (left.length) fail(`placeholders left from the template: ${left.slice(0, 8).join(", ")}${left.length > 8 ? ` and ${left.length - 8} more` : ""}`);
  levelFail(plan, "plan.json"); privateFail(plan, "plan.json");
  passWording(plan, "plan.json", boardLanded(plan));
  const lists = listings(plan, "", []);
  if (lists.length) fail(`code blocks over five lines in the data (the detail belongs in the Markdown, linked): ${lists.slice(0, 6).join(", ")}`);
  if (!out.fail.length) ok(`plan.json: ${tracking ? "tracking board, " : ""}${rows.length} rows, ${rows.reduce((n, r) => n + (r.options || []).length, 0)} options, status ${plan.status}, step ${(w || {}).step || "—"}`);
}

/* Statements (RULES §2, "Statements"). A Verdict cell holds a list of statements, verdict.statements, each { text, ref, label?, excerpt }:
   one decision per statement, each ending with a reference to the plan paragraph it rests on (ref, a relative link <file>.md#<heading
   anchor>), the list bullets or numbered (verdict.list). A verdict written before the statements is one paragraph in verdict.summary:
   it still reads as written, and check.js warns that it is to be split. The As built cell carries one statement per verdict statement,
   in the same order, each { text, state, ref? }, state its adaptation: as-planned, amended or deviated; the row's outcome is derived
   from them, so a stored outcome that disagrees fails. A tracking board's unit row has no as-built statements (its sub-issue's board
   holds them), nor does a dropped or deferred row. */
const LISTS = ["bullets", "numbered"], LEGACY = [];
/* A closed issue's reason, as the tracker records it (stateReason; RULES §5): "NOT_PLANNED" reads "closed · not planned", "DUPLICATE"
   "closed · duplicate", on a work-board row, a roadmap item and a waits-on or blocks entry, and on an issue board's roadmap item. */
const REASONS = ["COMPLETED", "NOT_PLANNED", "DUPLICATE", "REOPENED"];
const reasonCheck = (x, at) => { if (!x || x.stateReason == null) return; if (!REASONS.includes(x.stateReason)) fail(`${at}.stateReason must be one of ${REASONS.join(", ")}, as the tracker records it (got ${JSON.stringify(x.stateReason)})`); else if (String(x.state || "").toUpperCase() !== "CLOSED" && x.stateReason !== "REOPENED") fail(`${at}.stateReason ${x.stateReason} is the reason a closed issue was closed, but its state is ${JSON.stringify(x.state)}`); };
function checkStatementForm(s, at, needRef) {
  if (!s || typeof s !== "object" || Array.isArray(s)) { fail(`${at} must be an object { text, ref }`); return; }
  if (!str(s.text)) fail(`${at}.text is required: the statement, one decision in a sentence`);
  else if (/\(\s*§[^)]*\)\s*\.?$/.test(s.text)) warn(`${at}.text ends with its own "(§…)": the board appends the reference from ref; leave it out of the text`);
  if (s.ref == null) { if (needRef) fail(`${at}.ref is required: the plan paragraph the statement rests on, as a relative link <file>.md#<heading-anchor> (e.g. "plan.md#5-design")`); }
  else if (!parseRef(s.ref)) fail(`${at}.ref ${JSON.stringify(s.ref)} is not a relative link to a Markdown section (<file>.md#<heading-anchor>, GitHub's anchor)`);
  if (s.label != null && !str(s.label)) fail(`${at}.label is the reference's label ("§4.2"), or left out (derived from the heading)`);
  if (s.excerpt != null && (typeof s.excerpt !== "object" || Array.isArray(s.excerpt) || !str(s.excerpt.heading) || typeof s.excerpt.paragraph !== "string" || !/^[0-9a-f]{12}$/.test(String(s.excerpt.hash || ""))))
    fail(`${at}.excerpt is written by embed.js: { ref, heading, paragraph, hash } (got ${JSON.stringify(s.excerpt).slice(0, 80)}): delete it and re-embed`);
}
function checkStatements(r, at, v, wanted) {
  if (v.list != null && !LISTS.includes(v.list)) fail(`${at}.verdict.list must be ${LISTS.join(" or ")} (numbered when the order matters), or left out (got ${JSON.stringify(v.list)})`);
  if (v.statements == null) { if (str(v.summary) && wanted) LEGACY.push(r.id || at); return; }
  if (!Array.isArray(v.statements)) { fail(`${at}.verdict.statements must be an array of statements, each { text, ref }`); return; }
  v.statements.forEach((s, j) => checkStatementForm(s, `${at}.verdict.statements[${j}]`, true));
  if (!v.statements.length && wanted) fail(`${at}.verdict.statements is empty: the verdict is its statements`);
  if (v.statements.length && str(v.summary)) warn(`${at}: the verdict carries statements and a summary; the board shows the statements only: leave verdict.summary out`);
}
function checkBuiltStatements(r, at, v, b, stored, staged) {
  if (b.statements == null) {
    if (["as-planned", "amended", "deviated"].includes(stored) && stmtList(v).length && !r.unit) warn(`${at}: its outcome is recorded, but the As built cell has no statements: write asBuilt.statements, one per verdict statement with its adaptation (as-planned, amended, deviated), from final-implementation.md`);
    return;
  }
  if (!Array.isArray(b.statements)) { fail(`${at}.asBuilt.statements must be an array, one statement per verdict statement`); return; }
  if (r.unit) { fail(`${at}: a unit row carries no as-built statements: its sub-issue's board holds them; the unit is pending, complete or landed`); return; }
  if (["dropped", "deferred"].includes(stored)) { fail(`${at}: a ${stored} part has no as-built statements: its summary says ${stored === "dropped" ? "why it was dropped" : "where it went"}`); return; }
  b.statements.forEach((s, j) => { const sat = `${at}.asBuilt.statements[${j}]`; checkStatementForm(s, sat, false);
    if (s && typeof s === "object" && !STMT_STATES.includes(s.state)) fail(`${sat}.state is its adaptation, one of ${STMT_STATES.join(", ")} (got ${JSON.stringify(s.state)})`); });
  const vs = stmtList(v);
  if (!vs.length) warn(`${at}: the As built cell has statements, but the verdict has none: split the verdict into statements first; each as-built statement answers one`);
  else if (b.statements.length !== vs.length) fail(`${at}: ${b.statements.length} as-built statement${b.statements.length === 1 ? "" : "s"} for ${vs.length} verdict statement${vs.length === 1 ? "" : "s"}: one per verdict statement, in the same order`);
  const derived = statementOutcome(r);
  if (derived && ["as-planned", "amended", "deviated"].includes(stored) && stored !== derived) fail(`${at}: asBuilt.state "${stored}" disagrees with its statements, which make it "${derived}" (deviated if any deviated, else amended if any amended, else as planned): write "${derived}", or leave the outcome to the statements`);
  /* a row before its outcome shows its summary above its statements (the template's buildingLead()): stored so, or reopened by a current or
     later stage (stagedState()), which a fill does not store while the stage makes it in progress */
  if (str(b.summary) && derived && !BUILDING_STATES.includes(stored) && !BUILDING_STATES.includes(staged)) warn(`${at}: the As built cell shows its statements; asBuilt.summary is no longer shown beside them: leave it out`);
}

/* The step panel's facts (RULES §3, "The step panel"; §4): the last event (wip.event), the interview's questions, the research phase,
   the plan's pass, the implementation stages and the remediation's stages. Each is optional; a value written is held to its form. */
const STAGE_STATES = ["done", "current", "todo"], PLAN_PASSES = ["writing", "re-pass"], REPASS_FROM = ["parent", "qa", "existing"];
/* the route /resolve-issue step 5 takes from a qa pass's findings (wip.qa[].route, wip.remediation.route): minor fixes on the spot with
   no new qa pass, a remediation pass, or a plan re-pass then a remediation pass. The ids name no role; a board
   written before keeps its older ids, each named for a role, which are read alike (and warned as internal names) */
const ROUTES = ["on-the-spot", "remediation", "re-plan-then-remediation", "rookie-dev", "planner-then-rookie-dev"];
/* The plan stages (plan/RULES.md §3, "The plan stages"; §8), live on wip.plan or frozen on a plan visit: the pass's ids in order, each once (a re-pass
   from the parent all five, a writing pass from write, re-pass never), at most one current, each stage { id, state, started, finished, report, result,
   late, rounds } and each earlier round { started, finished, report, result, late }: times UTC ISO and in order, a result "accepted" or "sent back"
   on check alone, late only true and never beside a time; a pass that has none (a re-pass after qa, an existing plan's verification) holds none. A
   stage run again with no earlier stage going back with it, which no way back the step gives does, is warned on (PLAN STAGE ORDER; the fast path
   warns on the move itself). */
/* arch: a tracking board's architecture stages (wip.architecture, or a frozen architecture visit's; plan/RULES.md §3, "A multi-system run's
   architecture step"): the four ids write, check, report, consequences in that order, re-pass never, held to the same form; their ways back are write
   after check/accept and write after report */
function checkPlanStages(P, at, arch) {
  if (P.stages == null) { if (arch) fail(`${at} is { stages }, the four architecture stages`); return; }
  const S = P.stages, ids = arch ? ARCH_STAGES : planPassIds(P), keys = ["id", "state", "rounds", ...STAGE_ROUND];
  if (!Array.isArray(S)) { fail(`${at}.stages must be the ${arch ? "architecture" : "plan"} stages, each { id, state, started, finished, report, result, late, rounds }`); return; }
  if (arch) { const ex = Object.keys(P).filter(k => k !== "stages"); if (ex.length) fail(`${at} holds ${ex.map(k => `"${k}"`).join(", ")}: it keeps its stages alone`); }
  if (!ids) { fail(`${at}.stages: a ${P.state === "re-pass" ? `re-pass from ${P.from || "nowhere"}` : P.state} has no plan stages (a small fix's plan, an existing plan's verification and a re-pass after a Quality Review keep the plan step without them; plan/RULES.md §3)`); return; }
  const got = S.map(x => x && typeof x === "object" ? x.id : x);
  if (P.state === "writing" && got.includes("re-pass")) fail(`${at}.stages: re-pass on a writing pass, which runs from write (re-pass is a sub-issue's)`);
  else if (got.join("|") !== ids.join("|")) fail(`${at}.stages must be ${ids.join(", ")}, in that order, each once (got ${got.map(x => JSON.stringify(x)).join(", ")})`);
  const round = (r, p, id) => {
    ["started", "finished"].forEach(k => { if (r[k] != null && !isTime(r[k])) fail(`${p}.${k} is a UTC ISO time (got ${JSON.stringify(r[k])})`); });
    if (isTime(r.started) && isTime(r.finished) && Date.parse(r.started) > Date.parse(r.finished)) fail(`${p}: started ${r.started} is after finished ${r.finished}`);
    if (r.report != null && !str(r.report)) fail(`${p}.report is the stage's result in one plain sentence, or left out`);
    if (r.result != null && (id !== "check" || !CHECK_RESULTS.includes(r.result))) fail(`${p}.result is "accepted" or "sent back", on the check/accept stage alone (got ${JSON.stringify(r.result)} on ${JSON.stringify(id)})`);
    if (r.late != null && r.late !== true) fail(`${p}.late is true, on a stage a late update recorded, or left out (got ${JSON.stringify(r.late)})`);
    if (r.late === true && (r.started != null || r.finished != null)) fail(`${p}: a stage recorded late has no time, and this one has ${r.started != null ? "started" : "finished"}`);
  };
  let cur = 0;
  S.forEach((x, j) => { const p = `${at}.stages[${j}]`;
    if (!x || typeof x !== "object" || Array.isArray(x)) { fail(`${p} must be a plan stage, { id, state, … }`); return; }
    if (!STAGE_STATES.includes(x.state)) fail(`${p}.state must be one of ${STAGE_STATES.join(", ")} (got ${JSON.stringify(x.state)})`);
    if (x.state === "current") cur++;
    const extra = Object.keys(x).filter(k => !keys.includes(k)); if (extra.length) fail(`${p} holds ${extra.map(k => `"${k}"`).join(", ")}, which a plan stage does not keep (its name and brief are drawn from its id)`);
    round(x, p, x.id);
    const rec = STAGE_ROUND.filter(k => x[k] != null);
    if (x.state === "todo" && rec.length) fail(`${p} is to come and records ${rec.join(", ")}: a stage to come records nothing of its latest round (its earlier rounds are in rounds)`);
    if (x.state === "current" && ["finished", "result", "late"].some(k => x[k] != null)) fail(`${p} is current and records its end (${["finished", "result", "late"].filter(k => x[k] != null).join(", ")})`);
    if (x.late === true && x.state !== "done") fail(`${p}: a stage recorded late is done`);
    if (x.rounds != null) { if (!Array.isArray(x.rounds)) fail(`${p}.rounds must be the stage's earlier rounds, oldest first`);
      else x.rounds.forEach((r, k) => { const q = `${p}.rounds[${k}]`; if (!r || typeof r !== "object" || Array.isArray(r)) { fail(`${q} must be one round, { started, finished, report, result, late }`); return; }
        const ex = Object.keys(r).filter(y => !STAGE_ROUND.includes(y)); if (ex.length) fail(`${q} holds ${ex.map(y => `"${y}"`).join(", ")}, which a round does not keep`); round(r, q, x.id); }); }
  });
  if (cur > 1) fail(`${at}.stages has more than one current stage (the plan stages run one after another)`);
  const again = S.findIndex(x => x && typeof x === "object" && Array.isArray(x.rounds) && x.rounds.length);
  if (again >= 0 && !["write", S[0] && S[0].id].includes(S[again].id)) warn(`PLAN STAGE ORDER: ${at}.stages: ${S[again].id} ran again with no earlier stage going back with it, a way back the ${arch ? "architecture step does not give (write after check/accept or report)" : "plan step does not give (write after check/accept, the pass's first stage after check/accept or report)"}`);
}
function checkPanel(plan, w, ids, tracking, dir) {
  const stampOk = (v, at) => { if (v != null && !STAMP.test(String(v))) fail(`${at} "${v}" is not a date or an ISO date-time`); };
  const ev = w.event;
  if (ev != null) { if (typeof ev !== "object" || Array.isArray(ev) || !EVENTS.includes(ev.name)) fail(`wip.event must be { name, at, note }, name one of ${EVENTS.join(", ")} (got ${JSON.stringify(ev)})`); else stampOk(ev.at, "wip.event.at"); }
  if (w.interview != null) {
    if (!Array.isArray(w.interview)) fail("wip.interview must be an array of the interview's questions, each { \"text\": \"…\", \"answer\": null | \"…\" }");
    else w.interview.forEach((q, j) => { const at = `wip.interview[${j}]`;
      if (!q || typeof q !== "object" || !str(q.text)) fail(`${at} needs its text (the question asked)`);
      else { if (q.answer != null && !str(q.answer)) fail(`${at}.answer is the answer's gist, or null while the question waits`); stampOk(q.asked, at + ".asked"); stampOk(q.answered, at + ".answered");
        /* the options the question offers, from the halted event's facts.questions, each a short statement */
        if (q.options != null && (!Array.isArray(q.options) || q.options.some(o => !str(o)))) fail(`${at}.options must be an array of the options the question offers, each a non-empty string (got ${JSON.stringify(q.options)})`); } });
  }
  /* the questions a halt in any other step put to the user (RULES §3, wip.asked): each { step, text,
     options, answer, asked, answered }, the step one the run halted in, put at a time; while the board is not stopped none waits (the event
     that ended the halt answered them, lib.js answerQuestions()) */
  if (w.asked != null) {
    if (!Array.isArray(w.asked)) fail("wip.asked must be an array of the questions a halt put to the user, each { step, text, options, answer, asked, answered }");
    else w.asked.forEach((q, j) => { const at = `wip.asked[${j}]`;
      if (!q || typeof q !== "object" || !str(q.text)) { fail(`${at} needs its text (the question put)`); return; }
      if (!STEPS.includes(q.step) || ["halted", "escalated", "cancelled", "landed"].includes(q.step)) fail(`${at}.step is the step the run halted in (got ${JSON.stringify(q.step)})`);
      if (q.answer != null && !str(q.answer)) fail(`${at}.answer is the answer's gist, or null while it waits`);
      if (!STAMP.test(String(q.asked))) fail(`${at}.asked is when the question was put, an ISO date-time (got ${JSON.stringify(q.asked)})`);
      stampOk(q.answered, at + ".answered");
      if (q.options != null && (!Array.isArray(q.options) || q.options.some(o => !str(o)))) fail(`${at}.options must be an array of the options the question offers, each a non-empty string (got ${JSON.stringify(q.options)})`);
      if (!["halted", "escalated"].includes(w.step) && !require("./lib.js").qAnswered(q) && !["built", "abandoned"].includes(plan.status) && !["landed", "cancelled"].includes(w.step)) warn(`${at} still waits while the run is not stopped: the event that ended its halt marks it answered`); });
  }
  const R = w.research;
  if (R != null) {
    if (typeof R !== "object" || Array.isArray(R) || !R_PHASES.includes(R.phase)) fail(`wip.research must be { phase, drafted, since }, phase one of ${R_PHASES.join(", ")} (got ${JSON.stringify(R)})`);
    else {
      if (R.drafted != null && !(Number.isInteger(R.drafted) && R.drafted >= 0)) fail(`wip.research.drafted is the number of questions drafted so far (got ${JSON.stringify(R.drafted)})`);
      if (R.since != null) { if (typeof R.since !== "object" || Array.isArray(R.since)) fail("wip.research.since maps each phase to the time it began"); else Object.entries(R.since).forEach(([k, v]) => { if (!R_PHASES.includes(k)) fail(`wip.research.since names "${k}", which is not a research phase`); stampOk(v, "wip.research.since." + k); }); }
      const qs = (Array.isArray(w.questions) ? w.questions : []).filter(q => q && typeof q === "object"), st = qs.map(qState);
      if (R.phase === "planning" && st.some(x => x !== "planning")) warn(`wip.research is at "planning", but a question is ${st.find(x => x !== "planning")}: research-started moves the phase to "research"`);
      if (R.phase === "verification" && !st.includes("verifying") && !st.includes("researching")) warn("wip.research is at \"verification\", but no question is verifying: verification-started sets the returned questions \"verifying\"");
      if (R.phase === "complete" && st.some(x => x !== "complete")) warn("wip.research is \"complete\", but a question is not: researched sets every question complete");
      if (["research", "verification"].includes(R.phase) && !qs.length) warn(`wip.research is at "${R.phase}", but no question is recorded: research-started records them`);
      /* nothing to research (RULES §4, the researched row): a researched that names no documents on a board with no question records it */
      if (R.nothing != null && R.nothing !== true) fail(`wip.research.nothing is true (a researched with nothing to research), or absent (got ${JSON.stringify(R.nothing)})`);
      else if (R.nothing === true && (R.phase !== "complete" || qs.length)) warn(`wip.research says there was nothing to research, but ${qs.length ? `${qs.length} research question${qs.length === 1 ? " is" : "s are"} recorded` : `its phase is "${R.phase}"`}: researched records nothing to research only where no question was recorded, and completes the phase`);
    }
  }
  if (w.plan != null) {
    const P = w.plan;
    if (typeof P !== "object" || Array.isArray(P) || !PLAN_PASSES.includes(P.state)) fail(`wip.plan must be { state, from, pass }, state one of ${PLAN_PASSES.join(", ")} (got ${JSON.stringify(P)})`);
    else { if (P.state === "re-pass" && !REPASS_FROM.includes(P.from)) fail(`a re-pass names where it comes from: wip.plan.from is ${REPASS_FROM.join(", ")} (the parent's plan, a qa pass, or an existing plan verified against the base)`);
      if (P.against != null && (!str(P.against) || P.from !== "existing")) fail(`wip.plan.against names the ref an existing plan is verified against (a re-pass from "existing"), e.g. "main" (got ${JSON.stringify(P.against)} on a ${P.state}${P.from ? " from " + P.from : ""})`);
      if (P.from === "qa" && !posInt(P.pass)) fail("a re-pass after qa names the qa pass it answers: wip.plan.pass"); stampOk(P.since, "wip.plan.since");
      checkPlanStages(P, "wip.plan"); }
  }
  /* a tracking board's architecture stages (plan/RULES.md §3, "A multi-system run's architecture step"; §8): in the plan stages' form, its four ids in
     their order; never on an issue board */
  if (w.architecture != null) {
    if (!tracking) fail("wip.architecture holds a tracking board's architecture stages: an issue board keeps none (its plan stages are wip.plan.stages)");
    else if (typeof w.architecture !== "object" || Array.isArray(w.architecture)) fail(`wip.architecture must be { stages }, the four architecture stages (got ${JSON.stringify(w.architecture)})`);
    else checkPlanStages(w.architecture, "wip.architecture", true);
  }
  if (w.stages != null) {
    if (!Array.isArray(w.stages)) fail("wip.stages must be an array of the implementation stages, each { id, name, state, rows }");
    else { w.stages.forEach((x, j) => { const at = `wip.stages[${j}]`;
        if (!x || typeof x !== "object") { fail(`${at} must be an object`); return; }
        if (!str(x.id) && !str(x.name)) fail(`${at} needs its id or name (the stage of plan.md)`);
        if (!STAGE_STATES.includes(x.state)) fail(`${at}.state must be one of ${STAGE_STATES.join(", ")}`);
        (Array.isArray(x.rows) ? x.rows : []).forEach(r => { if (!ids.has(r)) warn(`${at} names row "${r}", which is not a row of this board`); }); });
      if (w.stages.filter(x => x && x.state === "current").length > 1) fail("wip.stages has more than one \"current\" stage");
      /* what the plan's stage table and the events wrote on a stage (plan/RULES.md §3): each held to its form */
      w.stages.forEach((x, j) => { if (!x || typeof x !== "object") return; const at = `wip.stages[${j}]`;
        if (x.brief != null && !str(x.brief)) fail(`${at}.brief is the plan's stage table's text`);
        if (x.kind != null && !["work", "check"].includes(x.kind)) fail(`${at}.kind must be work or check`);
        /* the stage table's substages, nested to any depth, each with its record once it completed (plan/RULES.md §3, "The record of a substage") */
        if (x.steps != null) { if (!Array.isArray(x.steps)) fail(`${at}.steps must be the stage table's substages, each { id, name }`); else { const seen = new Set();
          const one = (s, p) => { if (!s || typeof s !== "object" || Array.isArray(s) || !str(s.id) || !str(s.name)) { fail(`${at}.steps must be the stage table's substages, each { id, name } (with substages of its own in the same form where it has any): ${p} is not`); return; }
            const k = s.id.replace(/`/g, "").trim().toLowerCase(); if (seen.has(k)) warn(`${p}: the substage ${s.id} twice in the stage: a step-complete records the first`); seen.add(k);
            if (s.state != null && s.state !== "done") fail(`${p}.state is only "done", once a step-complete recorded it (got ${JSON.stringify(s.state)}): a substage at work or to come is derived, never stored`);
            if (s.state === "done" && !isTime(s.finished)) fail(`${p} is done and records no finished time (a UTC ISO time, the step-complete's)`);
            if (s.finished != null && s.state !== "done") fail(`${p}.finished is recorded on a substage that is not done`);
            if (s.finished != null && s.state === "done" && !isTime(s.finished)) fail(`${p}.finished must be a UTC ISO time`);
            if (s.steps != null) { if (!Array.isArray(s.steps)) fail(`${p}.steps must be its substages, each { id, name }`); else s.steps.forEach((y, i) => one(y, `${p}.steps[${i}]`)); } };
          x.steps.forEach((s, i) => one(s, `${at}.steps[${i}]`)); } }
        if (x.result != null && !["passed", "failed"].includes(x.result)) fail(`${at}.result must be passed or failed`);
        if (x.result != null && x.kind !== "check") fail(`${at}.result is recorded on a stage that is not a check`);
        ["started", "finished"].forEach(k => { if (x[k] != null && !isTime(x[k])) fail(`${at}.${k} must be a UTC ISO time`); });
        /* a stage built while the run was halted, recorded late (RULES §3, "The late update of an implementation stage"): done, with no finished */
        if (x.late != null && x.late !== true) fail(`${at}.late is true on a stage recorded late, or left out (got ${JSON.stringify(x.late)})`);
        if (x.late === true && x.state !== "done") fail(`${at} is recorded late and is ${x.state}: a stage recorded late is done`);
        if (x.late === true && x.finished != null) fail(`${at} is recorded late, with no time, and records finished ${x.finished}`);
        if (x.report != null && !str(x.report)) fail(`${at}.report must be the stage's closing report`); });
    }
  }
  /* wip.open (RULES §3): the open points raised during the run, each { text, raised, ref, resolved, shownOpen }: shown in the step panel until
     resolved, then kept in the trail */
  if (w.open != null) {
    if (!Array.isArray(w.open)) fail('wip.open must be an array of open points, each { "text": "…", "raised": "<event or stage>", "ref": "<link>", "resolved": "<how>" }');
    else w.open.forEach((x, j) => { const at = `wip.open[${j}]`;
      if (!x || typeof x !== "object" || Array.isArray(x) || !str(x.text)) { fail(`${at} needs its text (the open point)`); return; }
      if (!str(x.raised)) fail(`${at}.raised names the event or stage that raised it (e.g. "implementation-stage S2")`);
      if (x.ref != null) { if (!str(x.ref)) fail(`${at}.ref is a link to where the point is recorded, or left out`); else checkLink(dir, x.ref, `${at}.ref`); }
      if (x.resolved != null && x.resolved !== true && !str(x.resolved)) fail(`${at}.resolved is how it was resolved (a sentence, or true), or left out while it is open`);
      /* shownOpen: the time of the last event of the run's that showed the point open, the lower bound of its
         resolved time at the arrival check (apply-event.js mergeOpen()); a UTC ISO time (an event's, so not held to the board's other times,
         which a run's events may give out of order); left out on a point raised before the field */
      if (x.shownOpen != null && !(isTime(x.shownOpen) && /Z$/.test(x.shownOpen))) fail(`${at}.shownOpen is the UTC ISO time of the last event that showed the point open (apply-event.js writes it), or left out (got ${JSON.stringify(x.shownOpen)})`);
      /* the copy of the report the point was raised against (RULES §3, wip.open): a path under docs/plans/.live/open/, which the live view links */
      if (x.copy != null && (!str(x.copy) || !/^[\w.-]+(\/[\w.-]+)*$/.test(x.copy) || x.copy.split("/").includes(".."))) fail(`${at}.copy is the path of its report's copy under docs/plans/.live/open/ (apply-event.js takes it), or left out (got ${JSON.stringify(x.copy)})`);
      /* no open point is committed open (RULES §3, wip.open): from the landing on (landing, state-boards,
         merge, or a halt there) every open point is resolved; a landed board that kept one, from before the rule, is warned on */
      { const rs = ["halted", "escalated"].includes(w.step) ? w.resume : w.step;
        if (!x.resolved && ["landing", "state-boards", "merge"].includes(rs)) fail(`OPEN POINT AT THE LAND: ${at} ("${x.text.slice(0, 60)}") is still open at "${rs}": every open point is resolved at the landing (facts.open with resolved), so none is committed open`);
        else if (!x.resolved && (w.step === "landed" || plan.status === "built")) warn(`${at} ("${x.text.slice(0, 60)}") is still open on a landed board: since dashboards-skill/35 every open point is resolved at the landing`); }
      if (x.resolved && !(plan.trail || []).some(t => t && typeof t.label === "string" && (t.label.includes(x.text.slice(0, 40)) || (x.ref && t.ref === x.ref)))) warn(`${at} is resolved, but the trail records no entry for it (a label quoting its text, or its ref): the trail keeps a resolved open point`); });
  }
  if (w.remediation != null) {
    const M = w.remediation;
    if (typeof M !== "object" || Array.isArray(M)) fail("wip.remediation must be { pass, steps: [{ what, state }] }");
    else { if (M.pass != null && !posInt(M.pass)) fail("wip.remediation.pass is the qa pass whose findings it answers");
      if (M.route != null && !ROUTES.includes(M.route)) fail(`wip.remediation.route must be one of ${ROUTES.join(", ")} (got ${JSON.stringify(M.route)})`);
      const v = M.steps == null ? [] : Array.isArray(M.steps) ? M.steps : (fail("wip.remediation.steps must be an array"), []);
      /* each remediation stage has one state (a stage done or to do is never current); several may be current at once, a remediation's legs
         running in parallel (WebTools #63 qa pass 1), unlike the implementation stages, which keep at most one */
      v.forEach((x, j) => { const at = `wip.remediation.steps[${j}]`; if (!x || typeof x !== "object" || !(str(x.what) || str(x.name))) fail(`${at} needs "name" (or "what")`); else if (!STAGE_STATES.includes(x.state)) fail(`${at}.state must be one of ${STAGE_STATES.join(", ")}`); }); }
  }
  /* wip.document (RULES §3): the Document step's stages, { tasks: [{ id, name, state }] }, each state done,
     current or todo; several may be current (the stages may run in parallel) */
  if (w.document != null) {
    const D = w.document;
    if (typeof D !== "object" || Array.isArray(D) || !Array.isArray(D.tasks)) fail('wip.document must be { "tasks": [{ "id", "name", "state" }] }');
    else { const seen = new Set(); D.tasks.forEach((x, j) => { const at = `wip.document.tasks[${j}]`;
      if (!x || typeof x !== "object" || !str(x.id) || !ID.test(x.id)) { fail(`${at} needs its id (a kebab-case stage id, such as documentation-review)`); return; }
      if (seen.has(x.id)) fail(`${at}: a second entry for stage "${x.id}"`); seen.add(x.id);
      if (!str(x.name)) fail(`${at} (${x.id}) needs its name`);
      if (!STAGE_STATES.includes(x.state)) fail(`${at}.state must be one of ${STAGE_STATES.join(", ")}`); }); }
  }
  checkHistory(plan, w, stampOk);
  if (tracking &&((Array.isArray(w.stages) && w.stages.length) || w.remediation || w.plan)) warn("a tracking board records implementation stages, a plan pass or a remediation: those are its units' runs, each on its own board, not the tracking issue's");
}

/* wip.history (RULES §3, "Finished steps"): the finished steps' snapshots, each step an array of its
   visits, oldest first, as apply-event.js froze them: { since, ended, endedBy, to, held, event, detail, open, …the step's own facts
   (lib.js HISTORY_FIELDS) }. Held to its form: a step a snapshot is kept of, ISO stamps in order, the event that ended it, the step it
   moved to, each frozen fact in its live field's form. The steps the strip draws finished with no snapshot are reported: the board
   reconstructs them from the trail, the milestones, the stages and the qa passes. */
const HIST_COMMON = ["since", "ended", "endedBy", "to", "held", "outage", "event", "detail", "open", "asked"];
function checkHistory(plan, w, stampOk) {
  const H = w.history, posI = v => Number.isInteger(v) && v > 0;
  if (H != null) {
    if (typeof H !== "object" || Array.isArray(H)) { fail('wip.history must map each finished step to its visits, { "<step>": [{ "since", "ended", "endedBy", "to", … }] }'); return; }
    Object.entries(H).forEach(([s, vs]) => { const at = `wip.history.${s}`;
      if (!HISTORY_STEPS.includes(s)) { fail(`${at}: "${s}" is not a step a snapshot is kept of (${HISTORY_STEPS.join(", ")})`); return; }
      if (!Array.isArray(vs)) { fail(`${at} must be an array of the step's visits, oldest first`); return; }
      let prev = null;
      vs.forEach((V, j) => { const a = `${at}[${j}]`;
        if (!V || typeof V !== "object" || Array.isArray(V)) { fail(`${a} must be one visit of the step, { since, ended, endedBy, to, … }`); return; }
        if (!okStamp(V.ended)) fail(`${a}.ended is the ISO date-time the step ended (got ${JSON.stringify(V.ended)})`);
        if (V.since != null && !okStamp(V.since)) fail(`${a}.since is the ISO date-time the panel's "since" read when it ended, or null (got ${JSON.stringify(V.since)})`);
        if (okStamp(V.since) && okStamp(V.ended) && Date.parse(V.since) > Date.parse(V.ended)) fail(`${a}: since ${V.since} is after ended ${V.ended}`);
        if (prev && okStamp(V.ended) && Date.parse(V.ended) < Date.parse(prev)) fail(`${a} ended ${V.ended}, before the visit ahead of it (${prev}): the visits run oldest first`);
        if (okStamp(V.ended)) prev = V.ended;
        if (V.endedBy != null && !EVENTS.includes(V.endedBy)) fail(`${a}.endedBy is the event that ended the step, one of ${EVENTS.join(", ")} (got ${JSON.stringify(V.endedBy)})`);
        if (V.to != null && !STEPS.includes(V.to)) fail(`${a}.to is the step the run moved to (got ${JSON.stringify(V.to)})`);
        if (V.held != null && typeof V.held !== "boolean") fail(`${a}.held is true when the step ended while the run waited on the user`);
        if (V.outage != null && V.outage !== true && !str(V.outage)) fail(`${a}.outage is why the run stopped running when this visit ended (its reason), or true`);
        if (V.event != null && (typeof V.event !== "object" || !EVENTS.includes(V.event.name))) fail(`${a}.event is the step's last event, { name, at, note } (got ${JSON.stringify(V.event)})`);
        else if (V.event) stampOk(V.event.at, `${a}.event.at`);
        if (V.detail != null && !str(V.detail)) fail(`${a}.detail is the step's last detail line, or left out`);
        if (V.open != null && (!Array.isArray(V.open) || V.open.some(x => !x || !str(x.text)))) fail(`${a}.open is the open points still open when the step ended, each { text, raised, ref }`);
        const extra = Object.keys(V).filter(k => !HIST_COMMON.includes(k) && !(HISTORY_FIELDS[s] || []).includes(k));
        if (extra.length) warn(`${a} holds ${extra.map(k => `"${k}"`).join(", ")}, which a snapshot of ${s} does not keep (lib.js HISTORY_FIELDS: ${(HISTORY_FIELDS[s] || []).join(", ") || "none of its own"})`);
        if (V.interview != null && (!Array.isArray(V.interview) || V.interview.some(q => !q || !str(q.text)))) fail(`${a}.interview is the interview's questions as they stood, each { text, options, answer }`);
        if (V.asked != null && (!Array.isArray(V.asked) || V.asked.some(q => !q || !str(q.text) || (q.options != null && (!Array.isArray(q.options) || q.options.some(o => !str(o))))))) fail(`${a}.asked is the questions the halt that ended the visit put to the user, each { text, options, answer, asked, answered }`);
        else if (V.asked != null && !V.held) warn(`${a} holds the questions of a halt, but did not end at one (held)`);
        if (V.research != null && (typeof V.research !== "object" || !R_PHASES.includes(V.research.phase))) fail(`${a}.research is the research phase as it stood, { phase, drafted, since }`);
        if (V.questions != null && (!Array.isArray(V.questions) || V.questions.some(q => !q || !str(q.question)))) fail(`${a}.questions is the research questions as they stood, each { question, rows, findings, state }`);
        if (V.plan != null && (typeof V.plan !== "object" || !PLAN_PASSES.includes(V.plan.state))) fail(`${a}.plan is the plan's pass as it stood, { state, from, pass }`);
        else if (V.plan != null) checkPlanStages(V.plan, `${a}.plan`);
        if (V.architecture != null && (typeof V.architecture !== "object" || Array.isArray(V.architecture))) fail(`${a}.architecture is the architecture stages as they stood, { stages }`);
        else if (V.architecture != null) checkPlanStages(V.architecture, `${a}.architecture`, true);
        if (V.branch != null && !str(V.branch)) fail(`${a}.branch is the branch the step cut`);
        if (V.stages != null && (!Array.isArray(V.stages) || V.stages.some(x => !x || !(str(x.id) || str(x.name)) || !STAGE_STATES.includes(x.state)))) fail(`${a}.stages is the stage list as it stood, each { id, name, state, rows }`);
        if (V.qa != null && (!Array.isArray(V.qa) || V.qa.some(p => !p || !posI(p.pass)))) fail(`${a}.qa is the qa passes of the visit, each { pass, verdict, findings, … }`);
        if (V.remediation != null && (typeof V.remediation !== "object" || (V.remediation.pass != null && !posI(V.remediation.pass)))) fail(`${a}.remediation is the remediation loop as it stood, { pass, route, steps }`);
        if (V.units != null && (typeof V.units !== "object" || !Number.isInteger(V.units.done) || !Number.isInteger(V.units.total))) fail(`${a}.units is { done, total }, the units filed (or with a board) when the step ended`);
      });
      /* one loop per qa pass: a visit ended by a halt (endedBy halted, or held: the run waited on the user) and the visit that resumes the
         same pass after it are one loop, cut by the wait (KotlinBottools #24: Quality Review 1's remediation halted on a question, answered,
         then resumed; the two visits read as two loops) */
      if (s === "remediation") { const live = vs.filter(V => V && !V.outage), passOf = V => V && V.remediation && V.remediation.pass;
        const loops = live.filter((V, j) => passOf(V) && !(j > 0 && passOf(live[j - 1]) === passOf(V) && (live[j - 1].endedBy === "halted" || live[j - 1].held === true)));
        const ps = loops.map(passOf); if (new Set(ps).size !== ps.length) warn(`${at}: two visits answer the same qa pass (${live.map(passOf).filter(Boolean).join(", ")}): each remediation loop answers a pass of its own`); }
    });
  }
  const fin = finishedSteps(w, plan.status), Hs = H && typeof H === "object" && !Array.isArray(H) ? H : {};
  const kept = fin.filter(s => Array.isArray(Hs[s]) && Hs[s].length), recon = fin.filter(s => !kept.includes(s));
  if (fin.length) ok(`history: ${kept.length ? kept.map(s => `${s} ${Hs[s].length}`).join(" · ") : "no snapshot"}${recon.length ? ` (reconstructed from the history: ${recon.join(", ")})` : ""}`);
}

/* The Impact tab's data (RULES §2, Impact; §8). impact is null until plan acceptance, then an object with basis "plan" (the plan's
   impact, from impact.md, partly reconciled while its changes[] accumulate as the work lands: an implementation stage's deviation,
   on a tracking board each unit's landing) and, from the landing on (a tracking board's last unit's), "as-built" (reconciled, each
   difference from the plan in changes[]). The
   vocabularies are checked; a built board's impact is the as-built one and a planned board's the plan's. Warnings: impact.md in
   the folder while the tab is empty; a release that does not fit the sizing (a feature bump needs a downstream effect, and a
   feature change with none says so; neither counts an effect where release.nothingPublished records that the change touches no
   published artifact); a breaking effect or a removed surface without a major release; on a tracking board, a unit
   whose own board records its impact while this board has no entry for it, or an entry still the plan's once the unit landed. */
const IMP_BASES = ["plan", "as-built"], IMP_BUMPS = ["none", "fix", "feat", "major"], IMP_KINDS = ["consumer", "system", "repository", "artifact", "operator"];
const IMP_EFFECTS = ["none", "additive", "behaviour", "breaking"], IMP_NEEDS = ["none", "optional", "required"], IMP_CHANGES = ["added", "changed", "deprecated", "removed"];
const IMP_TIERS = ["stable-core", "supported-extension", "experimental", "internal"];
const IMP_LISTS = ["downstream", "adaptation", "api", "conversion"];
/* Compatibility (GUIDANCE.md §1, the Impact tab's exception): an entry's colour is derived from it (a breaking effect or a removed
   surface is breaking; a behaviour change, a deprecated or changed surface and a required adaptation are worth noting) and may be
   raised, never lowered, by "compat". The template's compatOf() is the same rule. */
const IMP_COMPAT = ["compatible", "notable", "breaking"];
const compatFloor = (k, x) => k === "downstream" ? (x.effect === "breaking" ? "breaking" : x.effect === "behaviour" ? "notable" : "compatible")
  : k === "api" ? (x.change === "removed" ? "breaking" : ["deprecated", "changed"].includes(x.change) ? "notable" : "compatible")
  : k === "adaptation" ? (x.need === "required" ? "notable" : "compatible") : "compatible";
function compatCheck(k, x, at) {
  const f = compatFloor(k, x);
  if (x.compat == null) return f;
  if (!IMP_COMPAT.includes(x.compat)) { fail(`${at}.compat must be one of ${IMP_COMPAT.join(", ")} (got ${JSON.stringify(x.compat)})`); return f; }
  if (IMP_COMPAT.indexOf(x.compat) < IMP_COMPAT.indexOf(f)) fail(`${at}.compat "${x.compat}" lowers an entry that is ${f === "breaking" ? "breaking" : "worth noting"} by its ${k === "downstream" ? "effect" : k === "api" ? "change" : "need"}: compat may raise an entry's colour, never lower it`);
  return IMP_COMPAT.indexOf(x.compat) > IMP_COMPAT.indexOf(f) ? x.compat : f;
}
/* release.rides (RULES §2, Consequences): the version a change rides, already set and not yet released on the branch it lands into; a
   version such as "3.0.0" or "3.0.0-rc.1" */
const RIDES_FORM = /^\d+(?:\.\d+){1,2}(?:[-+][0-9A-Za-z.-]+)?$/;
const ridesOf = rel => !!rel && typeof rel === "object" && typeof rel.rides === "string" && RIDES_FORM.test(rel.rides);
/* the warnings of a release that rides a version (the change's, or a unit entry's): a bump other than none, release.version beside it (the
   mark stands in its place), and release.unreleased or release.nothingPublished beside it */
function ridesWarnings(R, at, who, bump) {
  if (bump && bump !== "none") warn(`${at}.rides says ${who} rides ${R.rides}, already set and not yet released, so no version moves, but its bump is ${bump}: keep bump "none", or drop the mark`);
  if (R.version != null && R.version !== "") warn(`${at}.rides stands in place of ${at}.version: ${who} rides ${R.rides}; drop ${at}.version (got ${JSON.stringify(R.version)}), or drop the mark`);
  if (R.unreleased === true) warn(`${at}.rides says ${who} rides ${R.rides}, but release.unreleased marks a new artifact whose first release is its own: keep one of the two`);
  if (R.nothingPublished === true) warn(`${at}.rides says ${who} rides ${R.rides}, a version to be released, but release.nothingPublished says it touches no published artifact: keep one of the two`);
}
function checkImpact(plan, dir, systems, rows, tracking) {
  /* the folder's consequences document (RULES §2, Consequences): consequences.md, or impact.md in a folder older than the rename,
     read the same; consequences.md wins where both are there */
  const doc = ["consequences.md", "impact.md"].find(f => fs.existsSync(path.join(dir, f))) || null, hasDoc = !!doc;
  const I = plan.impact;
  /* impact is null until plan acceptance (RULES §2, Consequences, "When"): a consequences document drafted while the plan is written
     is not on the board yet, so the warning waits for the plan's acceptance — a Verdict written (a row's verdict or the verdict
     milestone; on a tracking board its units' verdicts, from the architecture's sign-off) or the run past the plan */
  const accepted = plan.status !== "planned" || (plan.milestones || []).some(m => m && m.column === "verdict") || (rows || []).some(r => r && r.verdict);
  if (I == null) {
    if (hasDoc && accepted) warn(`${doc} exists in this folder, but the Consequences tab is empty (impact is null): fill plan.json impact from it (RULES §2, Consequences)`);
    else if (hasDoc) ok(`${doc} drafted in this folder; the Consequences tab is filled from it at plan acceptance (RULES §2, Consequences)`);
    return;
  }
  if (typeof I !== "object" || Array.isArray(I)) { fail("impact must be an object (or null until plan acceptance)"); return; }
  if (!IMP_BASES.includes(I.basis)) fail(`impact.basis must be one of ${IMP_BASES.join(", ")} (got ${JSON.stringify(I.basis)})`);
  if (plan.status === "built" && I.basis === "plan") fail('a built board\'s impact is the as-built one: the landing reconciles it from final-implementation.md and sets impact.basis "as-built"');
  if (plan.status === "planned" && I.basis === "as-built") fail('a planned board has nothing built: impact.basis is "plan"');
  if (I.none != null && !str(I.none)) fail("impact.none is a plain statement of why no downstream impact is recorded, or null");
  const sysOk = (s, at) => { if (s != null && (!str(s) || (systems.length && !systems.some(x => x.slug === s)))) warn(`${at}.system "${s}" is not in plan.systems; it is drawn as outside the repository's systems (use null for a party outside them)`); };
  const each = (k, f) => { const v = I[k]; if (v == null) return []; if (!Array.isArray(v)) { fail(`impact.${k} must be an array`); return []; } v.forEach((x, i) => { const at = `impact.${k}[${i}]`; if (!x || typeof x !== "object") fail(`${at} must be an object`); else { f(x, at); checkLink(dir, x.link, `${at}.link`); } }); return v; };
  const breaking = [];
  const ds = each("downstream", (x, at) => { if (compatCheck("downstream", x, at) === "breaking") breaking.push(at); if (!str(x.who) || !str(x.summary)) fail(`${at}: "who" and "summary" are required`); if (x.kind != null && !IMP_KINDS.includes(x.kind)) fail(`${at}.kind must be one of ${IMP_KINDS.join(", ")}`); if (!IMP_EFFECTS.includes(x.effect)) fail(`${at}.effect must be one of ${IMP_EFFECTS.join(", ")}`); sysOk(x.system, at); });
  const ad = each("adaptation", (x, at) => { if (compatCheck("adaptation", x, at) === "breaking") breaking.push(at); if (!str(x.who) || !str(x.summary)) fail(`${at}: "who" and "summary" are required`); if (!IMP_NEEDS.includes(x.need)) fail(`${at}.need must be one of ${IMP_NEEDS.join(", ")}`); sysOk(x.system, at); });
  const api = each("api", (x, at) => { if (compatCheck("api", x, at) === "breaking") breaking.push(at); if (!str(x.surface) || !str(x.summary)) fail(`${at}: "surface" and "summary" are required`); if (!IMP_CHANGES.includes(x.change)) fail(`${at}.change must be one of ${IMP_CHANGES.join(", ")}`); if (x.tier != null && !IMP_TIERS.includes(x.tier)) fail(`${at}.tier must be one of ${IMP_TIERS.join(", ")}, or null when not stated`); sysOk(x.system, at); });
  const cv = each("conversion", (x, at) => { if (compatCheck("conversion", x, at) === "breaking") breaking.push(at); if (!str(x.what)) fail(`${at}: "what" (the step) is required`); });
  /* impact.changes and impact.units[].changes: the differences from the planned impact, which the As built tab shows (RULES §2,
     Impact). Each needs what and why; "entry" (optional) names the Impact entry it changed as <section>.<index>, and the As built
     card links that card, so an entry that names none fails; "system" (optional) is a registry slug, as on the entries. */
  const lists = { downstream: ds, adaptation: ad, api, conversion: cv };
  const unitRow = id => rows.find(r => r.unit && r.id === id);
  const checkChange = (x, at) => {
    /* unit (tracking boards): the unit row whose landing recorded the entry; none: true marks that unit's explicit "no change" to
       the initiative's impact, which needs its unit and names no entry (RULES §2, Impact; §8) */
    if (x.none != null && x.none !== true) fail(`${at}.none is true (a unit's "no change" entry) or left out (got ${JSON.stringify(x.none)})`);
    if (x.unit != null) { if (!tracking) fail(`${at}.unit: an issue board has no units; leave unit out`); else if (!unitRow(x.unit)) fail(`${at}.unit ${JSON.stringify(x.unit)} names no unit row`); }
    if (x.none === true) {
      if (!tracking) fail(`${at}: a "no change" entry (none: true) records a unit's landing, and an issue board has no units: an issue board reconciled with no change keeps impact.changes empty, and its basis "as-built" says "None"`);
      else if (x.unit == null) fail(`${at}: a "no change" entry (none: true) names its unit (the unit row id)`);
      if (x.entry != null) fail(`${at}.entry: a "no change" entry changed no entry; leave entry out`);
      if (!str(x.when)) warn(`${at}: a "no change" entry says when it was recorded ("#<n> landing")`);
      if (x.what != null && !str(x.what)) fail(`${at}.what is a statement, or left out`);
      if (x.ref && /^[0-9a-f]+$/.test(x.ref) && !SHA.test(x.ref)) fail(`${at}.ref "${x.ref}" is not a commit sha`);
      return;
    }
    if (!str(x.what) || !str(x.why)) fail(`${at}: "what" and "why" are required`);
    if (x.ref && /^[0-9a-f]+$/.test(x.ref) && !SHA.test(x.ref)) fail(`${at}.ref "${x.ref}" is not a commit sha`);
    if (x.entry != null) { const m = /^(downstream|adaptation|api|conversion)\.(\d+)$/.exec(String(x.entry));
      if (!m) fail(`${at}.entry ${JSON.stringify(x.entry)} must name an Impact entry as <section>.<index> (${IMP_LISTS.join(", ")}), or be left out`);
      else if (!lists[m[1]][+m[2]]) fail(`${at}.entry "${x.entry}" names no entry: impact.${m[1]} has ${lists[m[1]].length}; the As built tab would link a card that is not there`); }
    sysOk(x.system, at);
  };
  /* changes[] under basis "plan" are expected, not warned about: the impact is partly reconciled while they accumulate (RULES §2). */
  each("changes", checkChange);
  const rel = I.release;
  if (rel != null && (typeof rel !== "object" || !IMP_BUMPS.includes(rel.bump))) fail(`impact.release.bump must be one of ${IMP_BUMPS.join(", ")}`);
  checkLink(dir, I.link, "impact.link"); checkLink(dir, I.source, "impact.source");
  const items = ds.length + ad.length + api.length + cv.length, effect = ds.some(x => x.effect && x.effect !== "none") || api.length || ad.some(x => x.need === "required");
  if (!items && !str(I.none) && !str(I.summary) && !(I.units || []).length) warn(`the Consequences tab is empty: impact records no entry, no summary and no "none" statement${hasDoc ? `, although ${doc} exists in this folder: fill it from there` : ""}`);
  if (str(I.none) && effect) warn("impact.none says no downstream impact is recorded, but the entries record one: keep one of the two");
  const bump = rel && rel.bump;
  /* release.unreleased (RULES §2, Impact): the change's downstream effect lands on a new artifact that has never been released, so no
     existing version moves and its first release is its own. It quiets the two release warnings below for that case, and is held to
     its form: true, with no bump, and the new artifact recorded as a downstream entry of kind artifact. */
  const unrel = !!rel && typeof rel === "object" && rel.unreleased === true;
  if (rel && typeof rel === "object" && rel.unreleased != null && rel.unreleased !== true) fail(`impact.release.unreleased is true (the artifact is new and unreleased) or left out (got ${JSON.stringify(rel.unreleased)})`);
  if (unrel && bump && bump !== "none") warn(`impact.release.unreleased says the artifact is new and unreleased, so no existing version moves, but release.bump is ${bump}: keep bump "none" (its first release is its own), or drop the mark`);
  if (unrel && !ds.some(x => x.kind === "artifact")) warn("impact.release.unreleased marks a new, unreleased artifact, but no downstream entry of kind artifact records it: add one (who: the artifact, effect additive)");
  if (unrel) ok("impact: release.unreleased — the artifact is new and unreleased; no existing version moves (the release warnings are quiet)");
  /* release.nothingPublished (RULES §2, Consequences): the change touches no published artifact (no module it changes is a published
     module, as consequences.md's published-artifacts section records), so no consumer of a published artifact can see a difference
     and no version moves. It quiets the two release warnings below, whatever the downstream entries record, and is held to its form:
     true, with no bump, and not beside release.unreleased, which says an artifact will be published. */
  const unpub = !!rel && typeof rel === "object" && rel.nothingPublished === true;
  if (rel && typeof rel === "object" && rel.nothingPublished != null && rel.nothingPublished !== true) fail(`impact.release.nothingPublished is true (the change touches no published artifact) or left out (got ${JSON.stringify(rel.nothingPublished)})`);
  if (unpub && bump && bump !== "none") warn(`impact.release.nothingPublished says the change touches no published artifact, so no version moves, but release.bump is ${bump}: keep bump "none", or drop the mark`);
  if (unpub && unrel) warn("impact.release.nothingPublished says the change touches no published artifact, but release.unreleased marks a new artifact to be released: keep one of the two");
  if (unpub) ok("impact: release.nothingPublished — the change touches no published artifact; no version moves (the release warnings are quiet)");
  /* release.rides (RULES §2, Consequences): the change lands into a version already set and not yet released on the branch it lands
     into, and is released with it, so no version moves. The mark is that version, standing in place of release.version. It quiets the two
     release warnings below, and is held to its form: a version, with no bump, not beside release.version, and not beside release.unreleased
     or release.nothingPublished. */
  const rides = ridesOf(rel);
  if (rel && typeof rel === "object" && rel.rides != null && !rides) fail(`impact.release.rides is the version the change rides, a version such as "3.0.0", or left out (got ${JSON.stringify(rel.rides)})`);
  if (rides) ridesWarnings(rel, "impact.release", "the change", bump);
  if (rides) ok(`impact: release.rides — the change rides ${rel.rides}, already set and not yet released; no version moves (the release warnings are quiet)`);
  /* the board's kind and steps line tell its run (levels.js featureRun()): a small feature's release rules */
  const feature = featureRun(plan);
  if (feature && bump === "none" && effect && !unrel && !unpub && !rides) warn("a grade-3 change with a downstream effect takes a feat: release; release.bump is none (a new artifact that has never been released: mark it with impact.release.unreleased: true; a change landing into a version already set and not yet released: impact.release.rides)");
  if (feature && bump === "none" && !str(I.none) && !unrel && !unpub && !rides) warn("a grade-3 change with no version bump says explicitly that it has no downstream effect (impact.none), or marks a new, unreleased artifact (impact.release.unreleased: true), or the version it rides (impact.release.rides)");
  if (feature && bump === "feat" && !effect && str(I.none)) warn("a grade-3 change bumps only with a downstream effect, but impact.none says it has none");
  if (breaking.length && !tracking && bump && bump !== "major") warn(`a breaking entry (${breaking.slice(0, 3).join(", ")}) rides in a major release; release.bump is ${bump}`);
  if (tracking && bump && bump !== "none") warn("a grade-4 plan moves no version itself (docs only): its units' releases go in impact.units");
  /* units: tracking boards only, one entry per unit row */
  const us = I.units == null ? [] : Array.isArray(I.units) ? I.units : (fail("impact.units must be an array"), []);
  if (us.length && !tracking) fail("impact.units is for a tracking board's units; an issue board has none");
  const seen = new Set();
  us.forEach((e, i) => {
    const at = `impact.units[${i}]`, r = rows.find(x => x.unit && x.id === (e || {}).unit);
    if (!r) { fail(`${at}.unit ${JSON.stringify((e || {}).unit)} names no unit row`); return; }
    if (seen.has(e.unit)) fail(`${at}: a second entry for unit "${e.unit}"`); seen.add(e.unit);
    if (!str(e.summary)) fail(`${at}: summary is required`);
    compatCheck("unit", e, at);
    if (!IMP_BASES.includes(e.basis)) fail(`${at}.basis must be one of ${IMP_BASES.join(", ")}`);
    if (e.release != null && (typeof e.release !== "object" || !IMP_BUMPS.includes(e.release.bump))) fail(`${at}.release.bump must be one of ${IMP_BUMPS.join(", ")}`);
    else if (e.release != null && e.release.unreleased != null && e.release.unreleased !== true) fail(`${at}.release.unreleased is true (the unit's artifact is new and unreleased) or left out`);
    else if (e.release != null && e.release.unreleased === true && e.release.bump !== "none") warn(`${at}.release.unreleased marks a new, unreleased artifact, but its bump is ${e.release.bump}: keep bump "none"`);
    /* a unit entry's release takes release.nothingPublished as the change's does (RULES §2, Consequences): true or left out, with no bump, and
       not beside release.unreleased; an entry of kind artifact beside it is no contradiction (an artifact may be deployed and never
       published), so nothing is said of one */
    if (e.release && typeof e.release === "object" && IMP_BUMPS.includes(e.release.bump)) { const R = e.release;
      if (R.nothingPublished != null && R.nothingPublished !== true) fail(`${at}.release.nothingPublished is true (the unit touches no published artifact) or left out (got ${JSON.stringify(R.nothingPublished)})`);
      else if (R.nothingPublished === true) {
        if (R.bump !== "none") warn(`${at}.release.nothingPublished says the unit touches no published artifact, so no version moves, but its bump is ${R.bump}: keep bump "none", or drop the mark`);
        if (R.unreleased === true) warn(`${at}.release.nothingPublished says the unit touches no published artifact, but release.unreleased marks a new artifact to be released: keep one of the two`);
      }
      /* and release.rides, held to the same form as the change's own */
      if (R.rides != null && !ridesOf(R)) fail(`${at}.release.rides is the version the unit rides, a version such as "3.0.0", or left out (got ${JSON.stringify(R.rides)})`);
      else if (ridesOf(R)) ridesWarnings(R, `${at}.release`, "the unit", R.bump); }
    if (e.changes != null) { if (!Array.isArray(e.changes)) fail(`${at}.changes must be an array`);
      else { e.changes.forEach((c, j) => { const cat = `${at}.changes[${j}]`; if (!c || typeof c !== "object") fail(`${cat} must be an object`);
        else { if (!str(c.what) || !str(c.why)) fail(`${cat}: "what" and "why" are required`); if (c.ref && /^[0-9a-f]+$/.test(c.ref) && !SHA.test(c.ref)) fail(`${cat}.ref "${c.ref}" is not a commit sha`);
          if (c.entry != null) fail(`${cat}.entry: a unit's change links its unit card, not an entry of the initiative's impact; leave entry out`); } });
        if (e.changes.length && e.basis !== "as-built") warn(`${at}.changes records differences from unit "${e.unit}"'s planned impact, which exist only once its entry is reconciled (basis as-built)`); } }
    if (e.basis === "plan" && UNIT_DONE.includes((r.asBuilt || {}).state)) warn(`${at}: unit "${e.unit}" has landed, but its impact entry is still the plan's: reconcile it from the unit's board (basis as-built)`);
    checkLink(dir, e.link, `${at}.link`); checkLink(dir, e.source, `${at}.source`);
  });
  if (tracking) rows.filter(r => r.unit && !seen.has(r.id)).forEach(r => {
    const sp = subIssuePlan(dir, r.unit), si = sp && sp.impact;
    if (si && typeof si === "object" && (str(si.summary) || str(si.none))) warn(`impact.units has no entry for unit "${r.id}" (#${r.unit.issue}), whose own board records its impact: summarise it here`);
  });
  reconciliationCheck(plan, rows, tracking);
}
/* The derived reconciliation state (RULES §2, Impact; lib.js reconciliation(), the one derivation the scripts share): printed, and
   the stored data warned on where it contradicts itself. Every landed unit of a tracking board records its effect on the
   initiative's impact in impact.changes: the changes it made (each naming the unit) or one "no change" entry (none: true). */
function reconciliationCheck(plan, rows, tracking) {
  const R = reconciliation(plan); if (!R) return;
  const I = plan.impact, changes = Array.isArray(I.changes) ? I.changes : [];
  const label = r => { const x = rows.find(y => y.id === r); return x && x.unit && x.unit.issue ? `"${r}" (#${x.unit.issue})` : `"${r}"`; };
  const st = r => (r.asBuilt || {}).state || "pending";
  ok(`impact: reconciliation ${R.state} (${RECON_WORDS[R.state]}; derived: basis ${JSON.stringify(R.basis)}, ${R.changes} change${R.changes === 1 ? "" : "s"} recorded${tracking ? `, ${R.noChange.length} "no change" entr${R.noChange.length === 1 ? "y" : "ies"}, ${R.landed} of ${R.total} unit${R.total === 1 ? "" : "s"} landed` : ""})`);
  if (!tracking) return;
  R.unrecorded.forEach(id => {
    const r = rows.find(x => x.id === id), n = r.unit.issue;
    const hint = n ? changes.map((c, i) => c && c.unit == null && new RegExp(`#${n}\\b`).test(String(c.when || "")) ? `impact.changes[${i}]` : null).filter(Boolean) : [];
    warn(`${R.state === "as-built" ? "inconsistent: the impact is reconciled (basis as-built), but " : ""}unit ${label(id)} has landed and impact.changes records nothing for it: the pre-merge refresh that records its landing records its effect on the initiative's impact, either the changes it made, each with unit "${id}", or one entry {"unit": "${id}", "when": "${n ? `#${n} ` : ""}landing", "none": true}${hint.length ? `; ${hint.join(", ")} name${hint.length === 1 ? "s" : ""} #${n} in "when" but carr${hint.length === 1 ? "ies" : "y"} no unit: add "unit": "${id}"` : ""}`);
  });
  const ids = [...new Set(changes.filter(c => c && c.unit != null).map(c => c.unit))];
  ids.forEach(id => {
    const r = rows.find(x => x.unit && x.id === id); if (!r) return;
    const mine = changes.filter(c => c && c.unit === id), none = mine.filter(isNoChange);
    if (none.length && none.length < mine.length) warn(`impact.changes records both changes and a "no change" entry for unit ${label(id)}: keep the changes, or the one "no change" entry`);
    else if (none.length > 1) warn(`impact.changes records ${none.length} "no change" entries for unit ${label(id)}: one is enough`);
    if (!UNIT_DONE.includes(st(r)) && none.length) warn(`impact.changes records "no change" for unit ${label(id)}, which has not landed (${st(r)}): a unit's effect is recorded in the pre-merge refresh that records its landing`);
  });
  const open = rows.filter(r => r.unit && !["dropped", "deferred"].includes(st(r)) && !UNIT_DONE.includes(st(r)));
  if (R.state === "as-built" && open.length && plan.status !== "abandoned") warn(`inconsistent: the initiative's impact is reconciled (basis as-built), but ${open.length} of ${R.total} units have not landed (${open.slice(0, 4).map(r => label(r.id)).join(", ")}${open.length > 4 ? ", …" : ""}): it is reconciled whole at ${require("./lib.js").oneBranch(plan) ? "the tracking issue's own landing" : "the last unit's landing"}; keep basis "plan" until then`);
  if (R.state !== "as-built" && R.total && R.landed === R.total && plan.status !== "built") warn(`every unit has landed, but the initiative's impact is still ${RECON_WORDS[R.state]} (basis plan): ${require("./lib.js").oneBranch(plan) ? "the tracking issue's own landing" : "the last unit's landing"} reconciles it whole and sets basis "as-built"`);
}
const UNIT_DONE = ["landed", "as-planned", "amended", "deviated"];

/* The warning (RULES §1, §8): an issue the board names has a board in this tree, but the board does not open that board from
   every place it names the issue. The issue's board is a unit's in this tracking board's folder (unit.board), the parent's in the
   enclosing folder (parent.board), or any other issue's anywhere under docs/plans/ (issueBoards); the places are lib.js
   issueRefs'. A place misses the board when the board's template is older than the rule that links it (no ISSUE_BOARDS map: only a
   unit's row, chain, inspector, roadmap and #n in the text were linked, through SUB_BOARDS; neither map: nothing), when the data
   field is not the board on disk (embed.js not re-run), or when the data writes the issue as a GitHub URL. One warning per issue,
   naming each place and the fix. On a template older than the widened rule a second warning names the issue references it leaves
   as plain text, or links to a board that does not exist, for issues that have no board. */
function issueLinkWarnings(plan, dir, html) {
  const rule = linkRule(html), tracking = plan.kind === "tracking", self = path.resolve(dir);
  const refs = issueRefs(plan).filter(r => r.n !== plan.issue);
  const units = new Map(tracking ? (plan.rows || []).filter(r => r.unit && posInt(r.unit.issue)).map(r => [r.unit.issue, r]) : []);
  const par = plan.parent && posInt(plan.parent.issue) ? plan.parent.issue : null;
  const root = treeRoot(dir), all = root ? boardFolders(root) : [], others = plan.issueBoards && typeof plan.issueBoards === "object" ? plan.issueBoards : {};
  const plainOld = [];
  [...new Set(refs.map(r => r.n))].sort((a, b) => a - b).forEach(n => {
    const mine = refs.filter(r => r.n === n);
    let kind, hit, has;
    if (units.has(n)) { kind = "unit"; const h = subIssueBoard(dir, units.get(n).unit); hit = h && h.board; has = units.get(n).unit.board; }
    else if (n === par) { kind = "parent"; const h = parentBoard(dir, plan.parent); hit = h && h.board; has = plan.parent.board; }
    else { kind = "other"; const h = all.find(b => b.issue === n && path.resolve(b.dir) !== self); hit = h ? boardLink(dir, h.dir) : null; has = others[String(n)]; }
    if (!hit) {
      if (rule < 2) mine.forEach(r => { if (r.plain) plainOld.push(`#${n} in ${r.place} (plain text)`); else if (r.crumb) plainOld.push(`#${n} in the breadcrumb (a link to a board that does not exist)`); });
      return;
    }
    const dataOk = (has || null) === hit, need = r => kind === "unit" && r.since === "sub" ? 1 : 2, places = [];
    // the breadcrumb of a template older than the widened rule links every ancestor folder's board by its path, which is right
    // whenever that board exists; on the current template it follows the data like every other place
    mine.forEach(r => { if (r.crumb ? rule === 2 && !dataOk : r.how === "url" || !dataOk || rule < need(r)) places.push(r.place); });
    if (kind === "unit" && !dataOk) places.push("the chain in the WIP strip");
    const uniq = [...new Set(places)];
    if (!uniq.length) return;
    const field = kind === "unit" ? "unit.board" : kind === "parent" ? "parent.board" : `issueBoards["${n}"]`;
    const fixes = [];
    if (mine.some(r => !r.crumb && rule < need(r))) fixes.push("the board is on a template older than the rule: re-render it (copy templates/work/dashboard.html over it, then embed.js)");
    if (!dataOk) fixes.push(`${field} is ${has ? JSON.stringify(has) : "unset"}: run embed.js, which links it`);
    if (mine.some(r => r.how === "url")) fixes.push(`write the issue as #${n} in the data, and the board links it to the board`);
    warn(`#${n}${kind === "parent" ? " (the parent)" : ""} has a board (${hit}), but this board links #${n} to its GitHub issue, or leaves it as plain text, in ${uniq.length} place${uniq.length === 1 ? "" : "s"}: ${uniq.join("; ")}. Fix: ${fixes.join("; ")}`);
  });
  if (plainOld.length) { const u = [...new Set(plainOld)]; warn(`this board is on a template older than the widened link rule (plan/RULES.md §1): ${u.length} issue reference${u.length === 1 ? " is" : "s are"} not linked to the issue's GitHub page: ${u.join("; ")}. Fix: re-render it (copy templates/work/dashboard.html over it, then embed.js)`); }
}
/* The same on the repository work board: an issue with a board (a row with "board"), on a board whose template does not link it there. A
   template with the SUB_BOARDS map linked a sub-issue's row, roadmap entry, waits-on and blocks, but left the "part of" line,
   the "blocked by" tags and the Up next count as plain text, and linked a tracking issue to GitHub; one with neither map linked
   every #n to GitHub. */
function workBoardLinkWarnings(b, html) {
  const rule = linkRule(html); if (rule === 2) return;
  const rows = b.rows || [], same = w => !w.repo || w.repo === b.repo;
  rows.filter(r => r.board).forEach(r => {
    const n = r.issue, old = rule === 1 && !!r.parent, places = [];
    if (!old) {
      places.push("its row in the Issue column");
      (b.groups || []).forEach(g => { if (g.issue === n) places.push("its group heading"); });
      (b.roadmap || []).forEach(m => { if (m.issue === n) places.push("the roadmap"); if ((m.items || []).some(i => i.issue === n)) places.push(`the roadmap under #${m.issue}`); });
      rows.forEach(x => {
        if ((x.waitsOn || []).some(w => w.issue === n && same(w))) places.push(`"waits on" in #${x.issue}'s row`);
        if ((x.blocks || []).some(w => w.issue === n && same(w))) places.push(`"blocks" in #${x.issue}'s row`);
      });
    }
    rows.forEach(x => {
      if (x.parent === n) places.push(`"part of" in #${x.issue}'s row`);
      if ((x.blockedBy || []).some(w => w.issue === n && same(w))) places.push(`the "blocked by" tag of #${x.issue}`);
    });
    if (r.status === "next") places.push("the Up next count");
    const uniq = [...new Set(places)];
    if (uniq.length) warn(`#${n} has a board (${r.board}), but the repository work board links #${n} to its GitHub issue, or leaves it as plain text, in ${uniq.length} place${uniq.length === 1 ? "" : "s"}: ${uniq.join("; ")}. Fix: the board is on a template older than the rule; regenerate it with board.js --refresh-template`);
  });
}

function checkHtml(htmlPath, id, data, kindMeta) {
  if (!fs.existsSync(htmlPath)) { fail(`${path.basename(htmlPath)} is missing (scaffold it from the template)`); return; }
  const html = fs.readFileSync(htmlPath, "utf8"), body = readBlock(html, id);
  if (body == null) { fail(`${path.basename(htmlPath)} has no <script type="application/json" id="${id}"> block`); return; }
  let embedded; try { embedded = JSON.parse(body); } catch (e) { fail("the embedded copy does not parse: " + e.message); return; }
  if (JSON.stringify(embedded) !== JSON.stringify(data)) fail(`the embedded copy differs from ${id}.json: run embed.js`); else ok(`${path.basename(htmlPath)} embeds ${id}.json verbatim`);
  /* the live sidecar (RULES §1, "plan.js"): the data file as a script beside the board, which the board re-loads while its run is live */
  if (kindMeta !== "org-work-board") {
    const side = readSidecar(path.join(path.dirname(htmlPath), SIDECAR[id]), id);
    if (side.error === "missing") warn(`${SIDECAR[id]} is missing beside the board: its live view has nothing to re-load (run embed.js, which writes it)`);
    else if (side.error) fail(`${SIDECAR[id]} is ${side.error}: run embed.js`);
    else if (JSON.stringify(side.data) !== JSON.stringify(data)) fail(`${SIDECAR[id]} differs from ${id}.json: run embed.js`);
    else ok(`${SIDECAR[id]} carries ${id}.json`);
  }
  if (!html.includes(`<meta name="dashboard" content="${kindMeta}">`)) fail(`${path.basename(htmlPath)} does not declare <meta name="dashboard" content="${kindMeta}">`);
  const panels = html.match(/<section[^>]*role="tabpanel"[\s\S]*?<\/section>/g) || [];
  if (!panels.length) fail(`${path.basename(htmlPath)} has no tab panels`);
  let missing = 0; panels.forEach(p => { const pid = (p.match(/id="([^"]+)"/) || [])[1]; if (!/class="(?:legend|key)"/.test(p)) { fail(`tab panel ${pid} has no legend (.legend)`); missing++; } });
  if (panels.length && !missing) ok(`${panels.length} tab panels, each with a legend`);
  if (kindMeta === "plan-board" && !/<section class="wip[ "]/.test(html)) fail('the board has no WIP strip (<section class="wip wip-panel">)');
  if (kindMeta === "plan-board" && !/id="p-impact"/.test(html)) warn("the board has no Impact tab: it is on a template older than the tab (plan/RULES.md §2, Impact); re-render it (copy templates/work/dashboard.html over it, then embed.js)");
  if (!/<title>/.test(html)) fail("the board has no <title>");
  if (/href="#"/.test(html)) fail('the board has a dead href="#" link');
  if (!/prefers-color-scheme:dark/.test(html)) fail("the board has no dark-mode block");
  if (/<(script|link|img)[^>]+(src|href)="https?:/i.test(html)) fail("the board loads an external resource");
  if (Buffer.byteLength(html) > 16 * 1024 * 1024) fail("the board is over 16 MB");
  if (kindMeta === "plan-board") planForms(html, data, path.dirname(htmlPath));
  /* System colours (GUIDANCE.md §1; system/scripts/palette.js): none in a status spectrum, and each slot the shared palette's */
  const pal = paletteCheck(html);
  pal.problems.forEach(p => fail(`palette: ${p}`)); pal.warnings.forEach(w => warn(`palette: ${w}`));
  if (!pal.problems.length) ok(`palette: ${pal.tokens} system-colour tokens, none in a status spectrum`);
  { const c = commentRefs(html); if (c.length) warn(nameWarning(`the comments of ${path.basename(htmlPath)}`, c)); }
  privateHtml(html, path.basename(htmlPath));
  /* The element names (GUIDANCE.md §12, "The names, checked"; system/scripts/termrefs.js): a banned word, a capitalised element name in neither glossary list, a class that
     names an element's kind without its type word, read from the glossary and warned on, never failed */
  termWarnings(path.basename(htmlPath), data, html).forEach(warn);
  if (kindMeta === "plan-board") issueLinkWarnings(data, viewSource(path.dirname(htmlPath)) || path.dirname(htmlPath), html);
  if (kindMeta === "work-board") workBoardLinkWarnings(data, html);
}

function checkBoard(dir) {
  const b = JSON.parse(fs.readFileSync(path.join(dir, "board.json"), "utf8"));
  if (b.schema !== "work-board/1") fail(`board.json schema must be "work-board/1" (got ${JSON.stringify(b.schema)})`);
  if (!str(b.repo)) fail("board.json needs repo");
  /* the shared boards (GUIDANCE.md §5; RULES §5): board.json links, set by board.js from the files on disk, relative to the board */
  if (b.links === undefined) warn("board.json has no links: written before the shared-links rule (the repository state board and docs/plans/README.md linked only where they exist): regenerate it with board.js");
  else if (!b.links || typeof b.links !== "object" || Array.isArray(b.links)) fail("board.json links must be an object { repoBoard, readme } (board.js writes it; repoPage on a board whose template is older)");
  else ["repoBoard", "repoPage", "readme"].forEach(k => { const p = b.links[k]; if (p === undefined) return; if (typeof p !== "string" || !p.trim() || /^[a-z]+:/i.test(p) || !fs.existsSync(path.resolve(dir, p))) fail(`DEAD LINK: board.json links.${k} ${JSON.stringify(p)} names no file from ${dir}: regenerate the board with board.js`); });
  (b.rows || []).forEach((r, i) => { if (!posInt(r.issue) || !str(r.title)) fail(`rows[${i}] needs issue and title`); if (r.board) checkLink(dir, r.board, `rows[${i}].board`);
    /* the impact's reconciliation state, derived by board.js from the row's board (lib.js reconciliation()): null, or { state, landed, total } */
    const rc = r.reconciliation; if (rc != null && (typeof rc !== "object" || !Object.keys(RECON_WORDS).includes(rc.state))) fail(`rows[${i}].reconciliation must be null or { state: ${Object.keys(RECON_WORDS).join(" | ")}, landed, total } (got ${JSON.stringify(rc)}): regenerate it with board.js`); });
  /* A row's state (plan/RULES.md §5): one the repository work board draws. A boardless row (board.js writes "tracker" on it) takes its state from
     the tracker, one of BOARDLESS_STATES, and holds to what it read: landed when the issue is closed; merged with a merged pull
     request; in progress with an open pull request or a branch (never active: no run board to mirror); not started with neither. */
  const ROW_STATES = ["landed", "complete", "building", "planning", "halted", "escalated", "abandoned", "next", "no-board", ...BOARDLESS_STATES];
  (b.rows || []).forEach((r, i) => { const at = "rows[" + i + "] (#" + r.issue + ")";
    if (r.status != null && !ROW_STATES.includes(r.status)) fail(at + ".status must be one of " + [...new Set(ROW_STATES)].join(", ") + " (got " + JSON.stringify(r.status) + ")");
    if (r.tracker === undefined) {
      if (["in-progress", "merged"].includes(r.status)) fail(at + ': "' + r.status + '" is a boardless row\'s state, read from the tracker, but the row records no "tracker": regenerate it with board.js');
      if (r.status === "no-board") warn(at + ': "no-board" is the state of a board.js older than the boardless rows (plan/RULES.md §5): regenerate the repository work board with board.js, which reads its state from the tracker');
      return; }
    const t = r.tracker, pr = t && t.pr;
    if (!t || typeof t !== "object" || Array.isArray(t) || !(t.branch === null || (typeof t.branch === "string" && t.branch.trim())) || !(pr === null || (pr && typeof pr === "object" && posInt(pr.number) && ["OPEN", "MERGED"].includes(pr.state)))) { fail(at + ".tracker must be { branch: a branch name or null, pr: { number, state: OPEN | MERGED } or null } (got " + JSON.stringify(t) + "): regenerate it with board.js"); return; }
    if (r.board) fail(at + ': a row with a board takes its state from the board, not the tracker; leave "tracker" out');
    if (!BOARDLESS_STATES.includes(r.status)) { fail(at + ": a boardless row is " + BOARDLESS_STATES.join(", ") + " (got " + JSON.stringify(r.status) + ")"); return; }
    if (r.active) fail(at + ": a boardless row never glows: it has no run board to mirror");
    const closed = r.state === "CLOSED", np = closed && r.stateReason === "NOT_PLANNED", dup = closedDuplicate(r.state, r.stateReason), why = {
      landed: !closed ? "landed means the issue is closed" : np ? 'the issue was closed as not planned: the row reads "not-planned" (closed · not planned), never landed' : dup ? 'the issue was closed as a duplicate: the row reads "duplicate" (closed · duplicate), never landed' : null,
      "not-planned": !closed ? "not-planned means the issue is closed as not planned" : !np ? `not-planned needs the tracker's stateReason NOT_PLANNED (got ${JSON.stringify(r.stateReason == null ? null : r.stateReason)})` : null,
      duplicate: !closed ? "duplicate means the issue is closed as a duplicate" : !dup ? `duplicate needs the tracker's stateReason DUPLICATE (got ${JSON.stringify(r.stateReason == null ? null : r.stateReason)})` : null,
      merged: closed ? "a closed issue has landed" : !pr || pr.state !== "MERGED" ? "merged needs the merged pull request (tracker.pr, state MERGED)" : null,
      "in-progress": closed ? "a closed issue has landed" : pr ? (pr.state !== "OPEN" ? "in progress with a pull request needs an open one" : null) : !t.branch ? "in progress needs a branch or an open pull request that refers to the issue" : null,
      "not-started": closed ? "a closed issue has landed" : pr || t.branch ? "not started means no branch or pull request refers to the issue" : null }[r.status];
    if (why) fail(at + ': status "' + r.status + '" does not match what the tracker recorded (state ' + r.state + (r.stateReason ? " " + r.stateReason : "") + ", branch " + JSON.stringify(t.branch) + ", pr " + JSON.stringify(pr) + "): " + why);
    if (["merged", "landed", "not-planned", "duplicate"].includes(r.status) && r.branch) fail(at + ': a merged branch is not shown (plan/RULES.md §3, "Branches"): branch is null once the row is ' + r.status);
  });
  /* A closed issue's reason (RULES §5): on every row, roadmap item and waits-on or blocks entry it is the tracker's stateReason of a
     closed issue, one GitHub records; "NOT_PLANNED" reads "closed · not planned" and "DUPLICATE" "closed · duplicate" on the board. */
  (b.rows || []).forEach((r, i) => { reasonCheck(r, `rows[${i}] (#${r.issue})`); ["waitsOn", "blocks"].forEach(k => (r[k] || []).forEach((x, j) => reasonCheck(x, `rows[${i}] (#${r.issue}).${k}[${j}]`))); });
  (b.roadmap || []).forEach((m, i) => { reasonCheck(m, `roadmap[${i}]`); (m.items || []).forEach((x, j) => reasonCheck(x, `roadmap[${i}].items[${j}]`)); });
  /* Depends on, and Blocks · enables (RULES §5, "Its columns"): a dependency's build state and locality, and what a row does to the
     issues it holds up, are board.js's (lib.js depBuild(), depLocality(), holdState()), never written by hand; a dependency with neither a
     build state nor a locality says why (no rule fits) */
  const LOCS = ["local-repository", "local-organization", "local-parent-org"];
  (b.rows || []).forEach((r, i) => {
    (r.waitsOn || []).forEach((x, j) => { const at = `rows[${i}] (#${r.issue}).waitsOn[${j}]`;
      if (x.build !== undefined && x.build !== null && !DEP_STATES.includes(x.build)) fail(`${at}.build must be ${DEP_STATES.join(" | ")} or null (got ${JSON.stringify(x.build)}): regenerate it with board.js`);
      if (x.locality !== undefined && x.locality !== null && !(LOCS.includes(x.locality) || /^external-\S+$/.test(String(x.locality)))) fail(`${at}.locality must be ${LOCS.join(" | ")}, external-<name> or null (got ${JSON.stringify(x.locality)}): regenerate it with board.js`);
      if ((x.build === null || x.locality === null) && !str(x.why)) fail(`${at}: a dependency no state rule fits says why ("why"): regenerate it with board.js`);
      if (x.build === undefined && x.locality === undefined && b.rows.some(y => (y.waitsOn || []).some(z => z.build !== undefined))) warn(`${at} carries no build state or locality: regenerate the board with board.js`); });
    (r.blocks || []).forEach((x, j) => { if (x.hold !== undefined && !HOLD_STATES.includes(x.hold)) fail(`rows[${i}] (#${r.issue}).blocks[${j}].hold must be ${HOLD_STATES.join(" | ")} (got ${JSON.stringify(x.hold)})`);
      if (x.hold !== undefined) { const done = r.state === "CLOSED" || r.status === "landed"; if ((x.hold === "enables") !== done) warn(`rows[${i}] (#${r.issue}).blocks[${j}].hold is ${x.hold}, but the issue is ${done ? "done" : "still open"}: it ${done ? "enables" : "blocks"} (regenerate it with board.js)`); } });
  });
  const bl = (b.rows || []).filter(r => r.tracker !== undefined);
  if (bl.length) ok("board.json: " + bl.length + " boardless row" + (bl.length === 1 ? "" : "s") + ", state from the tracker: " + BOARDLESS_STATES.map(k => bl.filter(r => r.status === k).length + " " + k).join(", "));
  /* "unassigned": the decision that an entry belongs to no system (board.js keeps it): true, and never beside a system */
  [["rows", b.rows], ["unscheduled", b.unscheduled]].forEach(([k, xs]) => (xs || []).forEach((r, i) => { if (r.unassigned !== undefined && (r.unassigned !== true || r.system)) fail(`${k}[${i}].unassigned must be true, with "system" null (got unassigned ${JSON.stringify(r.unassigned)}, system ${JSON.stringify(r.system)})`); }));
  const rcs = (b.rows || []).filter(r => r.reconciliation && r.reconciliation.state);
  if (rcs.length) ok(`board.json: impact reconciliation ${Object.keys(RECON_WORDS).map(k => `${rcs.filter(r => r.reconciliation.state === k).length} ${RECON_WORDS[k]}`).join(", ")}`);
  /* the display build's checks of board.json (verify/slots.json) */
  try {
  /* slot s74 begin */
  /* each row's run record (verify/fixtures/prp-contracts/board.rows.run.json; runrecord.js runProblems()): null, or a record in its form
     (board.js writes one on every row, null for a row with no board here or a tracking issue's). A malformed one fails; a row with a board
     that carries none where other rows do warns (written by hand, or by an older board.js: regenerate it). A board.json written before the
     record carries none: no fault. */
  { const RR = require("./runrecord.js"), obj = x => !!x && typeof x === "object" && !Array.isArray(x), rs = Array.isArray(b.rows) ? b.rows : [], some = rs.some(r => r && r.run !== undefined);
    rs.forEach((r, i) => { if (!obj(r)) return; const at = `rows[${i}] (#${r.issue}).run`;
      if (r.run !== undefined && r.run !== null) RR.runProblems(r.run, at).forEach(fail);
      else if (r.run === undefined && some && r.board) warn(`${at} is missing while other rows carry theirs: regenerate the board with board.js`); });
    const recs = rs.filter(r => obj(r) && obj(r.run));
    if (recs.length) ok(`board.json: ${recs.length} run record${recs.length === 1 ? "" : "s"}, ${recs.filter(r => Array.isArray(r.run.visits) && r.run.visits.length).length} with timed visits, ${recs.filter(r => Array.isArray(r.run.visits) && !r.run.visits.length).length} with no step times recorded`); }
  /* slot s74 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  const left = placeholders(b, "", []); if (left.length) fail(`placeholders left: ${left.slice(0, 8).join(", ")}`);
  levelFail(b, "board.json"); privateFail(b, "board.json");
  passWording(b, "board.json", false);
  if (!out.fail.length) ok(`board.json: ${(b.rows || []).length} runs, ${(b.roadmap || []).length} roadmap items, ${(b.unscheduled || []).length} unscheduled issues`);
  checkHtml(path.join(dir, "index.html"), "board", b, "work-board");
}

const FULL = [[], ["--theme", "dark"], ["--width", "520"], ["--frame", "390"], ["--width", "1920", "--height", "1080"]];
function browser(page, outDir, modes) {
  const checker = path.resolve(__dirname, "..", "..", "system", "scripts", "check-board.js");
  /* DASHBOARDS_NO_BROWSER=1 (verify/verify-templates.js without --browser): no browser is opened, and the pass this board needs is named
     as not run, never passed */
  if (process.env.DASHBOARDS_NO_BROWSER === "1") { fail(`browser: NOT RUN: the board needs the ${(modes || FULL).length === FULL.length ? "full pass" : "pass"} and DASHBOARDS_NO_BROWSER=1 forbids a browser`); return; }
  (modes || FULL).forEach(extra => {
    const r = cp.spawnSync(process.execPath, [checker, page, "--out", outDir, ...extra], { encoding: "utf8" });
    const label = extra.join(" ") || "light";
    const res = (r.stdout || "").trim().split(/\r?\n/);
    if (r.status === 0) ok(`browser (${label}): PASS · ${(res.find(l => l.startsWith("screenshot:")) || "").replace("screenshot: ", "")}`);
    else fail(`browser (${label}): ${res.filter(l => /FAIL|ERROR|Uncaught|threw|NOT VISIBLE|NO LEGEND|MISSING|WRONG|DEAD|TOO MANY|HORIZONTAL|GRADE REFERENCE|LEVEL REFERENCE|RAW UTC STAMP|PALETTE IN STATUS HUE|IMPACT SHOWS PLANNING|GIT-IGNORED|REGISTRY UNREADABLE/.test(l)).join(" | ") || (r.stderr || "").trim()}`);
  });
}

/* The org work board (plan/scripts/org-board.js; templates/work/org-board.html): an organization's repositories, each with its work-board data; no sidecar (the
   committed snapshot embeds its data; the live view re-reads each sibling checkout itself). A repository is public: a private one is on no list. */
const ORG_SCHEMAS = ["org-work-board/1", "org-work-board/2"];
function checkOrgBoard(dir) {
  const b = JSON.parse(fs.readFileSync(path.join(dir, "board.json"), "utf8"));
  if (!ORG_SCHEMAS.includes(b.schema)) fail(`board.json schema must be "org-work-board/2" (or an older "org-work-board/1"; got ${JSON.stringify(b.schema)})`);
  ["organization", "url", "generated"].forEach(k => { if (!str(b[k])) fail(`board.json needs ${k}`); });
  if (!Array.isArray(b.repositories) || !Array.isArray(b.organizations)) fail("board.json needs repositories and organizations");
  const orgs = b.organizations || [], repos = [...(b.repositories || []), ...orgs.flatMap(o => o.repositories || [])];
  orgs.forEach((o, i) => { if (!str(o.owner) || !str(o.parent) || !Array.isArray(o.repositories)) fail(`organizations[${i}] needs owner, parent and repositories (only a sub-organization has an organization Panel; the parent has none)`); });
  if (!repos.length) fail("board.json lists no repository");
  const REPO_PATH = /^[^:]+$/;
  repos.forEach((r, i) => { const at = `repositories (${r.owner}/${r.name})`;
    if (!str(r.owner) || !str(r.name) || !str(r.defaultBranch) || !/^https:\/\/github\.com\//.test(String(r.url))) fail(`repositories[${i}] needs owner, name, defaultBranch and its https://github.com/ url`);
    if (r.visibility !== undefined && r.visibility !== "public") fail(`${at}: a private repository is dropped from the board and its data`);
    Object.entries(r.links || {}).forEach(([k, p]) => { if (typeof p !== "string" || !p.trim() || !REPO_PATH.test(p)) fail(`${at}.links.${k} must be a path in the repository (the board chooses the link's form where it is opened; got ${JSON.stringify(p)})`); });
    Object.entries(r.boards || {}).forEach(([n, x]) => { if (!x || typeof x !== "object" || !str(x.path) || !str(x.ref) || !REPO_PATH.test(x.path)) fail(`${at}.boards[${n}] must be { path, ref }: the board chooses the link's form where it is opened (got ${JSON.stringify(x)})`); });
    (r.unlinked || []).forEach((u, j) => { if (!posInt(u.issue) || !str(u.path) || !str(u.why)) fail(`${at}.unlinked[${j}] needs issue, path and why`); });
    if (r.board != null && r.board.schema !== "work-board/1") fail(`${at}.board must be a repository work board's data (work-board/1), or null`);
    if (r.board) {
      (r.board.rows || []).forEach((x, j) => { if (!posInt(x.issue) || !str(x.title)) fail(`${at}: rows[${j}] needs issue and title`); ["board", "folder"].forEach(k => { const p = x[k]; if (typeof p === "string" && (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith("/"))) fail(`${at}: rows[${j}].${k} holds a machine's path (GUIDANCE.md §10)`); }); });
      levelFail(r.board, `board.json (${r.name})`); passWording(r.board, `board.json (${r.name})`, false);
    } });
  (b.notShown || []).forEach((x, i) => { if (!str(x.repository) || !/^https:\/\//.test(String(x.url)) || /private/i.test(String(x.why))) fail(`notShown[${i}] needs a public repository's name, url and why (a private repository is named nowhere; got ${JSON.stringify(x)})`); });
  /* the display build's checks of the org work board's board.json (verify/slots.json) */
  try {
  /* slot s75 begin */
  /* each repository's rows' run record (verify/fixtures/prp-contracts/org.rows.run.json; runrecord.js runProblems()), passed through by
     org-board.js: null, or a record in its form, nothing else in it (so no path rides along). A malformed one fails; a repository whose data
     predates the record carries none: no fault. */
  { const RR = require("./runrecord.js"), obj = x => !!x && typeof x === "object" && !Array.isArray(x); let n = 0;
    repos.forEach(r => { if (!obj(r) || !obj(r.board)) return; (Array.isArray(r.board.rows) ? r.board.rows : []).forEach((x, j) => { if (!obj(x) || x.run === undefined || x.run === null) return; n++;
      RR.runProblems(x.run, `repositories (${r.owner}/${r.name}): rows[${j}] (#${x.issue}).run`).forEach(fail); }); });
    if (n) ok(`board.json: ${n} run record${n === 1 ? "" : "s"} passed through`); }
  /* slot s75 end */
  } catch (e) { warn(`a check of the board's displays could not run: ${e.message}`); }
  const { repositories, organizations, ...top } = b; levelFail(top, "board.json"); privateFail(b, "board.json");
  if (fs.existsSync(path.join(dir, "board.js"))) fail("the org work board has no sidecar: it embeds its data, and the live view reads each checkout itself; remove board.js");
  if (!out.fail.length) ok(`board.json: ${repos.length} repositories in ${1 + orgs.length} organization${orgs.length ? "s" : ""}, ${repos.filter(r => r.board).length} with work-board data; ${b.live ? "the live view" : "the committed snapshot"}`);
  checkHtml(path.join(dir, "index.html"), "board", b, "org-work-board");
}

function findRoot(dir, args) {
  const given = opt(args, "root", null); if (given) return path.resolve(given);
  for (let d = path.resolve(dir); ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, "docs", "plans"))) return d; if (path.dirname(d) === d) return null; }
}
function run(dir, args) {
  args = args || [];
  const root = findRoot(dir, args), isBoard = fs.existsSync(path.join(dir, "board.json"));
  let isOrg = false; if (isBoard) { try { isOrg = ORG_SCHEMAS.includes(JSON.parse(fs.readFileSync(path.join(dir, "board.json"), "utf8")).schema); } catch (e) { /* checkBoard reports it */ } }
  if (isOrg) checkOrgBoard(dir);
  else if (isBoard) checkBoard(dir);
  else {
    const jsonPath = path.join(dir, "plan.json");
    if (!fs.existsSync(jsonPath)) { fail(`${jsonPath} is missing`); return report(); }
    let plan; try { plan = JSON.parse(fs.readFileSync(jsonPath, "utf8")); } catch (e) { fail("plan.json does not parse: " + e.message); return report(); }
    /* a view copy (docs/plans/.live/view/; plan/RULES.md §4, "The live view of a landing") is checked as the board it stands for: its
       links and its neighbours read from the tracked folder, its own data and HTML from the copy, whose <base> must name that folder */
    const src = viewSource(dir);
    setViewLinks(!!src, src ? viewParts(dir).root : null); // its links to a neighbour with a fresh view copy open that copy (lib.js viewLink()), and a unit's mirror reads the unit's copy (viewedFolder())
    if (src) {
      if (!fs.existsSync(path.join(src, "plan.json"))) fail(`the view copy stands for ${path.relative(root, src).split(path.sep).join("/")}, which holds no board`);
      const html = fs.existsSync(path.join(dir, "dashboard.html")) ? fs.readFileSync(path.join(dir, "dashboard.html"), "utf8") : "", want = viewBaseHref(dir, src);
      const base = (html.match(/<base href="([^"]*)" data-live-view>/) || [])[1];
      if (base !== want) fail(`the view copy's <base href> is ${base == null ? "missing" : JSON.stringify(base)}, not ${JSON.stringify(want)}: run embed.js on the copy`); else ok(`view copy of ${path.relative(root, src).split(path.sep).join("/")}, its links resolved from there`);
    }
    checkPlan(plan, src || dir, src ? treeRoot(src) || root : root);
    checkHtml(path.join(dir, "dashboard.html"), "plan", plan, "plan-board");
  }
  const page = path.join(dir, isBoard ? "index.html" : "dashboard.html"), outDir = opt(args, "out", path.join(os.tmpdir(), "dashboard-check"));
  if (flag(args, "browser")) browser(page, outDir);
  else if (flag(args, "auto") && fs.existsSync(page)) {
    /* the board's features (system/scripts/features.js; GUIDANCE.md §8): every template feature its type takes, whatever its browser pass and
       through a declared divergence too */
    { const F = require(path.resolve(__dirname, "..", "..", "system", "scripts", "features.js")), k = isBoard ? (isOrg ? "org-work-board" : "work-board") : "plan-board", miss = F.probe(fs.readFileSync(page, "utf8"), k);
      /* a landed or cancelled issue board is kept as it landed, never re-rendered (GUIDANCE.md §11): its newer features are no failure */
      let closed = false; if (!isBoard) { try { closed = ["built", "abandoned"].includes(JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8")).status); } catch (e) { /* reported above */ } }
      miss.forEach(m => (closed ? ok : fail)((closed ? "features (kept as it landed): " : "") + F.line(m))); if (!miss.length) ok(`features: every one of the ${F.applicable(k).length} a ${k} takes`); }
    const DV = require(path.resolve(__dirname, "..", "..", "system", "scripts", "deviation.js")), d = DV.deviation(page);
    /* while the template has changed since it was verified, a board that is the template's last verified version plus its data (laid from it, or
       kept on it, by apply-event.js pageBase(); plan/RULES.md §4, "Every event re-renders the board onto the current template") is that verified
       page: the unverified template is warned on, and no browser pass is needed. The version is read from the local cache, never rebuilt here */
    let lastVerified = null;
    if (d.passes !== "none" && !d.templateVerified && !d.declared.length && DV.TEMPLATES[d.kind] && DV.TEMPLATES[d.kind].block) {
      const empty = h => DV.emptyData(h, d.kind);
      try { const V = require(path.resolve(__dirname, "..", "..", "system", "scripts", "history.js")).verifiedVersion(d.template, { noRebuild: true });
        if (V.html != null && empty(fs.readFileSync(page, "utf8")) === empty(V.html)) lastVerified = V; } catch (e) { /* no version to read: the usual pass */ }
    }
    // A declared divergence is reported; a difference nobody declared, or an unverified template, is a warning.
    d.notes.filter(n => !lastVerified || /changed since it was verified/.test(n)).forEach(n => (/^declared divergence/.test(n) ? ok : warn)(`template: ${n}`));
    if (d.passes === "none") ok(`template: ${path.basename(page)} is the verified template plus its data; browser pass not needed`);
    else if (lastVerified) ok(`template: ${path.basename(page)} is the template's last verified version ${String(lastVerified.v.sha256).slice(0, 12)} plus its data; browser pass not needed`);
    else browser(page, outDir, FULL);
  }
  return report();
}
function report() {
  out.ok.forEach(m => console.log("ok    " + m));
  out.warn.forEach(m => console.log("warn  " + m));
  out.fail.forEach(m => console.log("FAIL  " + m));
  console.log(out.fail.length ? `\n${out.fail.length} failure${out.fail.length === 1 ? "" : "s"}` : "\nall checks pass");
  return out.fail.length ? 1 : 0;
}
if (require.main === module) {
  const args = process.argv.slice(2);
  require("../../system/scripts/cliargs.js").strict(args, { usage: "usage: node check.js <plan-folder | docs/plans> [--root <repo>] [--auto | --browser] [--out <dir>]", valued: ["root", "out"], flags: ["auto", "browser"], min: 1, max: 1 });
  const dir = args.find((a, i) => !a.startsWith("--") && !(i > 0 && ["--root", "--out"].includes(args[i - 1])));
  if (!dir) { console.error("usage: node check.js <plan-folder | docs/plans> [--root <repo>] [--auto | --browser] [--out <dir>]"); process.exit(2); }
  process.exit(run(dir, args));
}
module.exports = { run, unquotedPaths, rowPathTexts };
