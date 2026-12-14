#!/usr/bin/env node
// Regenerate the repository work board (plan/RULES.md §5): docs/plans/board.json from every plan.json under docs/plans/ plus the
// tracker (gh: issues, sub-issues, parents, blocked-by), then docs/plans/index.html from templates/work/board.html with board.json
// embedded verbatim.
//   node board.js [--root <repo>] [--ref <branch>] [--refresh-template] [--no-gh] [--live]
// The root is --root, else the current directory. A row's "system" for an issue with no board, and an unscheduled issue's
// "system", are the boards' decisions: board.js keeps them from the previous board.json (the one it writes, then the other of the
// committed and the live board, so a decision recorded on either carries over). An entry decided to belong to no system
// (a docs-only issue that changes only a planning record, say) records "unassigned": true with "system" null: board.js keeps it,
// shows "no system" on the row and stops reporting it as missing a system. --refresh-template copies the template over
// an existing index.html. --no-gh builds from the boards alone (no tracker rows, roadmap or unscheduled issues).
// --ref names the branch the board reflects (default: the checked-out branch). At the pre-merge refresh the tree is the landing issue's
// branch, so pass the default branch (e.g. --ref master): the board lands in that merge, so it names the default branch, not the
// branch it was written on. Unit states and the next unit are read as plan/RULES.md §2-§3 set them: a unit row that is complete reads
// "complete", one that is landed (or as-planned, amended or deviated, on a board written before those states) reads "landed", and
// the unit a tracking board names in wip.next reads "next", never active, with the blockers that have not landed. A row's "board"
// is set only when that board's dashboard.html exists, and the board links that issue's #n to it, a tracking issue's as much as a sub-issue's (plan/RULES.md §1, §5).
// A row with a board carries "reconciliation", its impact's reconciliation state as lib.js reconciliation() derives it (planned,
// partial or as-built, with landed and total units on a tracking board), or null while the board records no impact (plan/RULES.md §2, §5).
// A row with no board of its own and no tracking board's unit row to read (a boardless row: any issue the team's local state sizes,
// whatever its sizing; no sizing is read from GitHub) takes its state from the tracker
// (plan/RULES.md §5, "Boardless rows"): closed as not planned, "not-planned" ("closed ·
// not planned", never landed); closed as a duplicate, "duplicate" ("closed · duplicate", never landed); closed otherwise, "landed";
// open with a pull request
// that refers to it merged, "merged" (awaiting close); open with an open pull request or a branch that refers to it, "in-progress"
// (solid, never active: there is no run board to mirror); otherwise "not-started". A pull request refers to an issue when GitHub
// links it as closing the issue (closedByPullRequestsReferences) or its head branch names the issue; a branch refers to it when
// GitHub links it to the issue (linkedBranches) or its name names the issue (branchNames(): "issue-62", "62-slug" or "fix/62" as a
// path segment, never a number inside a word). The row records what it read as "tracker": { branch, pr: { number, state } }.
// --live builds the live repository work board (the boards' brief, plan-board mode): run it on the repository's main checkout. It reads the
// boards of every worktree of the repository (git worktree list; the root first), keeps for each issue the freshest board (the
// latest wip.updated, else wip.since, else asBuilt.date, or a later unit.live.updated it mirrors; the root's on a tie), and writes docs/plans/.live/board.json and
// index.html, never the committed docs/plans/board.json and index.html. Its links reach each board where it lives: relative
// when they can, a file URL into a worktree on another drive otherwise; the folder is local only (.git/info/exclude). A view copy under
// docs/plans/.live/view/ fresher than the main checkout's tracked board stands in for it, its row linked to the copy; a stale one is
// removed (plan/RULES.md §4, "The live view of a landing"). In every checkout it writes docs/plans/.live/boards.js, the newest board of
// each issue on this machine as seen from that checkout, which every board opened from disk links through (plan/RULES.md §1, "The newest
// board on this machine").
// A row's qa lists every pass its board records and the pass running (lib.js qaShown(): at qa, or the remediation's current "Quality Review n"
// stage); its waitsOn ("Depends on") each dependency with its build state (blocking while its code is not merged, clear once it is, pre-built,
// dropped when it was closed as not planned; a duplicate takes its canonical issue's) and its locality, and its blocks
// ("Blocks · enables") each issue it holds up with "hold" (blocks while this issue is open, enables once it is done), from the tracker's
// blocked-by links and the tracking boards' unit.blockedBy (plan/RULES.md §5, "Its columns").
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), url = require("url");
const { atomicWrite, repoRoot, flag, opt, registry, findPlans, VIEW, viewSource, treeRoot, planStamp, notYetLanded, landedPending, unitLeft, UNIT_LANDED, subIssueBoard, shownBranch, unitBranch, reconciliation, leftForLater, boardlessState, unitInRun, qaShown, depBuild, depLocality, holdState, blockerOf, localLevel, isBranchName } = require("./lib.js");
/* a pass's route written with its neutral id (GUIDANCE.md §4, "No internal names"): a board recorded before the rename keeps the older
   ids, each named for a role, read alike everywhere; board.json is generated, so it carries the neutral ones */
const ROUTE_NEUTRAL = { "rookie-dev": "remediation", "planner-then-rookie-dev": "re-plan-then-remediation" };
const neutralQa = qa => qa.map(p => (p && ROUTE_NEUTRAL[p.route] ? { ...p, route: ROUTE_NEUTRAL[p.route] } : p));
/* A closed issue's reason, kept on every row, roadmap item and waits-on/blocks entry that the tracker read: "NOT_PLANNED" reads
   "closed · not planned" and "DUPLICATE" "closed · duplicate" on the board, never landed (plan/RULES.md §5); open issues record none. */
const reasonOf = x => x && x.state === "CLOSED" && x.stateReason ? { stateReason: x.stateReason } : {};
const { embed } = require("./embed.js");

const args = process.argv.slice(2);
require("../../system/scripts/cliargs.js").strict(args, { usage: "usage: node board.js [--root <repo>] [--ref <branch>] [--refresh-template] [--no-gh] [--live] [--settled]\nRegenerates docs/plans/board.json and index.html (with --live, docs/plans/.live/ instead).", valued: ["root", "ref"], flags: ["refresh-template", "no-gh", "settled", "live"], max: 0 });
let root; try { root = repoRoot(args); } catch (e) { console.error(e.message); process.exit(2); }
const live = flag(args, "live");
const plansDir = path.join(root, "docs", "plans"), outDir = live ? path.join(plansDir, ".live") : plansDir;
const jsonPath = path.join(outDir, "board.json"), htmlPath = path.join(outDir, "index.html");
const reg = registry(root);
const sh = (cmd, a) => cp.execFileSync(cmd, a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
/* Every checkout of the repository (git worktree list: the main checkout and its worktrees, from whichever of them this runs in), or none
   outside a git tree. */
const checkouts = (() => { try { return sh("git", ["worktree", "list", "--porcelain"]).split(/\r?\n/).filter(l => l.startsWith("worktree ")).map(l => path.resolve(l.slice(9))); } catch (e) { return []; } })();
/* The decisions recorded on the boards (a row's or an unscheduled issue's system, or "unassigned": true, plan/RULES.md §5): read from every board this
   run knows and never dropped: the board it writes, then this checkout's committed and live boards, then every other checkout's live and
   committed boards, so a decision recorded on any of them carries over whichever checkout regenerates the board (a worktree's committed
   board.json may predate it). An entry is looked up among the rows and the unscheduled issues alike; the first decision found wins. */
const readJson = p => { try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {}; } catch (e) { return {}; } };
const prevFiles = [jsonPath, path.join(plansDir, "board.json"), path.join(plansDir, ".live", "board.json"),
  ...checkouts.filter(t => path.relative(t, root) !== "").flatMap(t => [path.join(t, "docs", "plans", ".live", "board.json"), path.join(t, "docs", "plans", "board.json")])];
const prevs = [...new Set(prevFiles.map(p => path.resolve(p)))].map(readJson);
const decided = x => !!(x && (x.system || x.unassigned === true));
const prevOf = key => n => { const other = key === "rows" ? "unscheduled" : "rows", pick = k => prevs.map(p => (Array.isArray(p[k]) ? p[k] : []).find(r => r && r.issue === n)).filter(Boolean);
  const all = pick(key), alt = pick(other); return all.find(decided) || alt.find(decided) || all[0] || {}; };
const prevRow = prevOf("rows"), prevUn = prevOf("unscheduled");

/* Boards */
/* The trees whose boards count: the root alone, or with --live every worktree of the repository, the root first. */
const trees = !live ? [root] : [root, ...checkouts.filter(t => path.relative(t, root) !== "" && fs.existsSync(path.join(t, "docs", "plans")))];
/* How fresh a board is: its own wip.updated (else since, else asBuilt.date), or, on a tracking board, the latest run it mirrors from
   a unit in progress (unit.live.updated, plan/RULES.md §3), whichever is later: a re-embed that only refreshed the mirror still
   makes that copy the freshest. */
const fresh = b => { const w = b.plan.wip || {};
  return [String(w.updated || w.since || (b.plan.asBuilt || {}).date || ""), ...(b.plan.rows || []).map(r => String(((r.unit || {}).live || {}).updated || ""))].sort().pop(); };
const boards = [], allBoards = [];
trees.forEach(t => findPlans(t).forEach(p => {
  const b = { ...p, root: t, plan: JSON.parse(fs.readFileSync(path.join(p.dir, "plan.json"), "utf8")) };
  const k = boards.findIndex(x => x.plan.issue === b.plan.issue);
  allBoards.push(b);
  if (k < 0) boards.push(b); else if (fresh(b) > fresh(boards[k])) boards[k] = b;
}));
/* The live view's copies (docs/plans/.live/view/, lib.js viewOf(); plan/RULES.md §4, "The live view of a landing"), with --live: a copy
   fresher than the main checkout's tracked board stands in for it (the landed state the post-merge refresh wrote), its row's board
   link the copy's; its folder, links and Markdown are the tracked board's. A copy no fresher than the tracked board (the next landing
   committed its state), or one whose board is gone, is stale: removed, unless the post-merge refresh still writes it: merged with parts to resolve (lib.js landedPending()),
   a tracking board's copy with a copy not yet landed inside it, or either side of a landed unit its tracking board's copy has not finished (lib.js unitLeft(); on the unit's side only while its tracked board ties the copy, as a seed leaves it; a unit with no board of its own, landed by unit-landed, keeps its tracking board's copy alone),
   or a finished copy whose tracked board a sized seeded unfinished (landedPending() on the tracked board), with its tracking board's copy, until the reseed brings it there. Such a copy is kept
   but not shown, as a board only follows a fresher copy. --settled, which the event reseed passes at the end of the refresh, keeps only the first two. */
const viewNotes = [];
if (live) {
  const vroot = path.join(root, ...VIEW), copies = [];
  const walk = d => { let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    if (fs.existsSync(path.join(d, "plan.json"))) copies.push(d); ents.filter(e => e.isDirectory()).forEach(e => walk(path.join(d, e.name))); };
  walk(vroot);
  const read = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
  /* deepest first, so a copy inside a tracking board's copy is settled (kept or removed) before the tracking board's copy asks what is inside it: a unit's copy removed
     in this run as stale no longer keeps its tracking board's copy for a land that is no longer under way in the view (KotlinBottools #23's catch-up, 2026-11-11) */
  copies.sort((a, b) => b.split(path.sep).length - a.split(path.sep).length);
  const removed = new Set();
  copies.forEach(vd => {
    const src = viewSource(vd), vp = read(path.join(vd, "plan.json")), tp = read(path.join(src, "plan.json")), rel = p => path.relative(root, p).split(path.sep).join("/");
    const inside = vp && copies.filter(d => d !== vd && !removed.has(d) && d.startsWith(vd + path.sep)).map(d => read(path.join(d, "plan.json"))).filter(Boolean), outer = vp && read(path.join(path.dirname(vd), "plan.json"));
    const unfinished = (trk, sub) => { const r = trk && trk.kind === "tracking" && sub ? (trk.rows || []).find(x => x && x.unit && x.unit.issue === sub.issue) : null; return !!r && UNIT_LANDED.includes((r.asBuilt || {}).state) && unitLeft(trk, r).length > 0; };
    /* a landed unit with no board of its own (a docs-only unit, landed by unit-landed) whose record the tracking board's copy has not finished: no copy of the
       unit's stands for it, so the tracking board's copy is kept for its enrichment, as for a sub-issue's */
    const boardlessLeft = trk => (trk.rows || []).some(r => r && r.unit && !r.unit.board && UNIT_LANDED.includes((r.asBuilt || {}).state) && !inside.some(s => s.issue === r.unit.issue) && unitLeft(trk, r).length > 0);
    /* a finished copy whose tracked board a sized seeded unfinished: the refresh's reseed brings it there, so it stays until then, with its tracking board's copy */
    const awaitsReseed = (v, t) => !!v && !!t && v.kind !== "tracking" && v.status === "built" && landedPending(t);
    const insideAwaiting = () => copies.filter(d => d !== vd && !removed.has(d) && d.startsWith(vd + path.sep)).some(d => awaitsReseed(read(path.join(d, "plan.json")), read(path.join(viewSource(d), "plan.json"))));
    const refreshing = vp && ((landedPending(vp) && tp && tp.status !== "built") || (vp.kind === "tracking" && inside.some(notYetLanded)) || (!flag(args, "settled") && (vp.kind === "tracking" ? inside.some(s => unfinished(vp, s)) || insideAwaiting() || boardlessLeft(vp) : (tp && planStamp(vp) === planStamp(tp) && unfinished(outer, vp)) || awaitsReseed(vp, tp))));
    if (vp && tp && !(planStamp(vp) > planStamp(tp)) && refreshing) {
      viewNotes.push(`kept the view copy ${rel(vd)}/, not yet landed: its enrichment writes it, and no board follows it while it is no fresher`); return;
    }
    if (!vp || !tp || !(planStamp(vp) > planStamp(tp))) {
      removed.add(vd); ["plan.json", "dashboard.html", "plan.js"].forEach(f => fs.rmSync(path.join(vd, f), { force: true }));
      for (let d = vd; path.relative(vroot, d) && !path.relative(vroot, d).startsWith(".."); d = path.dirname(d)) { try { fs.rmdirSync(d); } catch (e) { break; } }
      viewNotes.push(`removed the stale view copy ${rel(vd)}/ (${!tp ? "its board is gone" : !vp ? "it does not parse" : "the tracked board is as fresh"})`); return;
    }
    /* the board's folder and tree are where it lives (a worktree, for a land step raised before the merge: lib.js viewSource()); the copy is always this checkout's */
    const srcRoot = treeRoot(src) || root, b = { dir: src, folder: path.relative(srcRoot, src).split(path.sep).join("/"), root: srcRoot, plan: vp, view: rel(vd) }, k = boards.findIndex(x => x.plan.issue === vp.issue);
    allBoards.push(b);
    if (k < 0) boards.push(b); else if (fresh(b) > fresh(boards[k])) boards[k] = b;
  });
}
/* a board's own link: its view copy's where it stands in for it, else the board where it lives */
const boardHtml = b => b.view ? relFromPlans(b.view + "/dashboard.html", root) : relFromPlans(b.folder + "/dashboard.html", b.root);
const boardOf = n => boards.find(b => b.plan.issue === n);
/* A link from the board's own folder to a path in a tree: relative, or a file URL where none exists (a worktree on another drive). */
const relFromPlans = (p, t = root) => { const abs = path.join(t, p), rel = path.relative(outDir, abs);
  // no trailing slash on either form, as path.relative gives none: callers add it for a folder
  return path.isAbsolute(rel) ? url.pathToFileURL(abs).href.replace(/\/$/, "") : rel.split(path.sep).join("/"); };
const repo = (reg && reg.reg.repo) || (boards[0] && boards[0].plan.repo) || (() => { try { const m = sh("git", ["remote", "get-url", "origin"]).trim().match(/[:/]([^/:]+\/[^/]+?)(\.git)?$/); return m && m[1]; } catch (e) { return null; } })();
if (!repo) { console.error("cannot tell the repository (no registry, no board, no origin remote)"); process.exit(2); }
const [owner, name] = repo.split("/");

/* Tracker. The reads run in parallel, in two rounds (shAll(): one child process that runs its commands at once), since the live
   work board is regenerated at every board event and its time is mostly the tracker's round trips (plan/scripts/apply-event.js, the
   fast path): round 1 the issue list, the pull requests, the remote and local branches and the graph of every issue with a board;
   round 2 the graph of the open issues round 1 did not cover. What is read, and what a failed read does, is as before: the issue
   list and the graph are required, the pull requests and the branches are logged and left out. */
/* the jobs reach the child on its standard input, never its command line, which Windows holds to 32 K characters (many open issues' graph queries pass it) */
const PAR = 'const cp=require("child_process");const [cwd,jobs]=JSON.parse(require("fs").readFileSync(0,"utf8"));Promise.all(jobs.map(([c,a])=>new Promise(r=>cp.execFile(c,a,{cwd,encoding:"utf8",maxBuffer:268435456,windowsHide:true},(e,o,er)=>r(e?{error:String(e.message||e).split("\\n")[0]+(er?" "+String(er).split("\\n")[0]:"")}:{out:o}))))).then(x=>process.stdout.write(JSON.stringify(x)));';
const shAll = jobs => jobs.length ? JSON.parse(cp.execFileSync(process.execPath, ["-e", PAR], { input: JSON.stringify([root, jobs]), encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 })) : [];
const must = (r, what) => { if (r.error) throw new Error(`${what} failed: ${r.error}`); return r.out; };
const graphJobs = nums => { const jobs = [];
  for (let i = 0; i < nums.length; i += 25) {
    const chunk = nums.slice(i, i + 25);
    const node = "number title state stateReason closedAt repository{nameWithOwner}", dup = `timelineItems(itemTypes:[MARKED_AS_DUPLICATE_EVENT],last:1){nodes{... on MarkedAsDuplicateEvent{canonical{... on Issue{number state stateReason closedAt repository{nameWithOwner}}}}}}`;
    const q = `query{repository(owner:"${owner}",name:"${name}"){${chunk.map(n => `i${n}:issue(number:${n}){number parent{number} closedByPullRequestsReferences(first:20,includeClosedPrs:true){nodes{number state headRefName}} linkedBranches(first:10){nodes{ref{name}}} subIssues(first:50){nodes{${node}}} blockedBy(first:30){nodes{${node} ${dup}}} blocking(first:30){nodes{${node}}} ${dup}}`).join(" ")}}}`;
    jobs.push(["gh", ["api", "graphql", "-f", "query=" + q]]);
  }
  return jobs; };
const takeGraph = rs => rs.forEach(r => Object.values(JSON.parse(must(r, "gh api graphql")).data.repository).forEach(x => { if (x) gq[x.number] = x; }));
/* dupGraph: the issue each closed duplicate a unit depends on duplicates, read in a round of its own for those the graph above did not cover (plan/RULES.md §5, "Depends on") */
let issues = [], gq = {}, dupGraph = {};
/* Pull requests and branches, for the boardless rows (plan/RULES.md §5): every pull request with its head branch, and every branch
   on the remote and in the local repository (the root's refs; with --live, every worktree shares them). */
let prs = [], branches = [];
const FIXTURE = process.env.DASHBOARDS_TRACKER_FIXTURE;
if (FIXTURE && !flag(args, "no-gh")) {
  /* the tracker read from a file, for the skill's own verification (verify/verify-templates.js): { issues, prs, branches, graph: { <n>: … } } */
  const T = JSON.parse(fs.readFileSync(FIXTURE, "utf8")); issues = T.issues || []; prs = T.prs || []; branches = T.branches || []; gq = T.graph || {};
} else if (!flag(args, "no-gh")) {
  const boardNums = [...new Set(boards.map(b => b.plan.issue))], g1 = graphJobs(boardNums);
  const [il, pl, rb, lb, ...gr1] = shAll([
    ["gh", ["issue", "list", "--repo", repo, "--state", "all", "--limit", "1000", "--json", "number,title,state,stateReason,labels,createdAt,closedAt"]],
    ["gh", ["pr", "list", "--repo", repo, "--state", "all", "--limit", "1000", "--json", "number,state,headRefName"]],
    ["gh", ["api", "--paginate", `repos/${repo}/branches?per_page=100`, "--jq", ".[].name"]],
    ["git", ["for-each-ref", "--format=%(refname:short)", "refs/heads"]], ...g1]);
  issues = JSON.parse(must(il, "gh issue list"));
  takeGraph(gr1);
  const rest = [...new Set(issues.filter(i => i.state === "OPEN").map(i => i.number))].filter(n => !boardNums.includes(n));
  takeGraph(shAll(graphJobs(rest)));
  /* round 3: the closed duplicates a tracking board's unit depends on, outside the graph read so far: the issue each duplicates */
  const dups = [...new Set(boards.filter(b => b.plan.kind === "tracking").flatMap(b => (b.plan.rows || []).flatMap(r => (r.unit && r.unit.blockedBy) || [])))].filter(m => Number.isInteger(m) && !gq[m] && issues.some(i => i.number === m && i.state === "CLOSED" && i.stateReason === "DUPLICATE"));
  for (let k = 0; k < dups.length; k += 50) { const r = shAll([["gh", ["api", "graphql", "-f", `query=query{repository(owner:"${owner}",name:"${name}"){${dups.slice(k, k + 50).map(m => `d${m}:issue(number:${m}){number timelineItems(itemTypes:[MARKED_AS_DUPLICATE_EVENT],last:1){nodes{... on MarkedAsDuplicateEvent{canonical{... on Issue{number state stateReason closedAt repository{nameWithOwner}}}}}}}`).join(" ")}}}`]]])[0];
    if (r.error) { console.log("could not read the duplicates' canonical issues: " + r.error); break; }
    Object.values(JSON.parse(r.out).data.repository).forEach(x => { if (x) dupGraph[x.number] = canonicalNode(x); }); }
  if (pl.error) console.log("could not list pull requests: " + pl.error); else prs = JSON.parse(pl.out);
  if (rb.error) console.log("could not list remote branches: " + rb.error); else branches = rb.out.split(/\r?\n/).filter(Boolean);
  if (!lb.error) branches.push(...lb.out.split(/\r?\n/).filter(Boolean)); // not a git tree: no local branches
  branches = [...new Set(branches)];
}
/* The tracker's state of a boardless row (plan/RULES.md §5, "Boardless rows"): lib.js boardlessState(). */
const trackerState = (n, i) => { const g = gq[n] || {};
  return boardlessState(n, i ? i.state : "OPEN", (g.closedByPullRequestsReferences || {}).nodes || [], ((g.linkedBranches || {}).nodes || []).map(x => x && x.ref && x.ref.name).filter(Boolean), prs, branches, i ? i.stateReason : null); };
const issueOf = n => issues.find(i => i.number === n);
/* An issue's sizing comes only from the team's local state (levels.js localLevel()): no
   label on GitHub is read for one, under any name, and none is ever written to board.json */
const sizedLocally = i => !!i && localLevel(repo, i.number) != null;
/* an issue the graph names; a duplicate carries the issue it duplicates (dupOf, from its MarkedAsDuplicateEvent), read where its
   dependency state is derived and not written to board.json (plan/RULES.md §5, "Depends on") */
function canonicalNode(x) { const c = x && x.timelineItems && Array.isArray(x.timelineItems.nodes) && x.timelineItems.nodes.length ? (x.timelineItems.nodes[x.timelineItems.nodes.length - 1] || {}).canonical : null;
  return c && Number.isInteger(c.number) ? c : null; }
const canonicalOf = x => { const c = canonicalNode(x); return c ? ref(c) : null; };
const ref = x => ({ issue: x.number, repo: x.repository && x.repository.nameWithOwner !== repo ? x.repository.nameWithOwner : undefined, state: x.state, ...reasonOf(x), ...(x.closedAt ? { closedAt: x.closedAt } : {}),
  ...(x.state === "CLOSED" && x.stateReason === "DUPLICATE" ? { dupOf: canonicalOf(x) || (gq[x.number] && !x.repository ? canonicalOf(gq[x.number]) : null) || (dupGraph[x.number] ? ref(dupGraph[x.number]) : null) } : {}) });
/* A system's name and colour slot: the registry's; else, in a repository with no registry entry for it yet, the slot the boards
   themselves give it (plan.json systems), so a row keeps the colour its own board shows (GUIDANCE.md §1); else no colour. */
const boardSys = slug => { for (const b of boards) { const s = (b.plan.systems || []).find(x => x && x.slug === slug); if (s) return { slug, name: s.name || slug, slot: Number.isInteger(s.slot) ? s.slot : 0, top: s.top || s.name || slug }; } return null; };
const sysInfo = slug => slug ? ((reg && reg.info(slug)) || boardSys(slug) || { slug, name: slug, slot: 0, top: slug }) : null;

/* Tracking issues: labelled, with sub-issues, or a tracking board */
const trackingNums = new Set([...issues.filter(i => i.state === "OPEN" && (i.labels.some(l => l.name === "type: tracking") || ((gq[i.number] || {}).subIssues || { nodes: [] }).nodes.length)).map(i => i.number), ...boards.filter(b => b.plan.kind === "tracking" && b.plan.status !== "built").map(b => b.plan.issue)]);
const unitRow = n => { for (const b of boards) { if (b.plan.kind !== "tracking") continue; const r = (b.plan.rows || []).find(x => x.unit && x.unit.issue === n); if (r) return { board: b, row: r }; } return null; };
/* Unit states (plan/RULES.md §2): pending, complete (qa passed, not merged), landed. A tracking board written before complete and
   landed existed marked a landed unit as-planned, amended or deviated; those read as landed too. */
const LANDED_STATES = new Set(["landed", "as-planned", "amended", "deviated"]);
const unitState = u => (u && u.row.asBuilt && u.row.asBuilt.state) || "pending";
/* The next unit of each live tracking board (wip.next, plan/RULES.md §3), by issue number. */
const nextUnits = new Map();
boards.forEach(b => { if (b.plan.kind !== "tracking" || b.plan.status === "built") return; const id = (b.plan.wip || {}).next; const r = id && (b.plan.rows || []).find(x => x.id === id && x.unit && x.unit.issue && !leftForLater(x)); if (r) nextUnits.set(r.unit.issue, { board: b, row: r }); });
/* Whether an issue has landed: its own board is built, or its unit row has landed; an issue on no board reads the tracker. For a
   blocker this means "no longer blocks": an issue closed as not planned or as a duplicate no longer blocks either, though its own row
   never reads landed. */
const landedIssue = (n, other) => {
  if (other) return other.state === "CLOSED";
  const b = boardOf(n), u = unitRow(n);
  if (b && b.plan.status === "built") return true;
  if (u) return LANDED_STATES.has(unitState(u));
  const i = issueOf(n); return !!(i && i.state === "CLOSED");
};
/* A tracking issue's chain, for its row's state cell (plan/RULES.md §3, "The chain's progress"): units landed of all units (dropped,
   deferred and left-for-later units counted apart, lib.js leftForLater()), each unit in progress with its own run's step (from the unit's freshest board, else the
   tracking board's mirror, unit.live), and the unit up next with the blockers that have not landed. */
/* a unit's blockers as the work board shows them (lib.js blockerOf(); plan/RULES.md §3, unit.blockedBy): { issue } for an issue,
   { unit, slug } for a unit of its tracking board not filed yet, which board.html names by its slug, as it has no issue to link */
const unitBlockers = (p, r) => (r.unit.blockedBy || []).map(x => blockerOf(p, x)).filter(x => x.issue != null || x.row)
  .map(x => x.issue != null ? { issue: x.issue } : { unit: x.n, slug: x.row.unit.slug || x.row.id });
const chainOf = b => {
  const p = b.plan, w = p.wip || {}, units = (p.rows || []).filter(r => r.unit), st = r => (r.asBuilt || {}).state || "pending";
  const live = !["built", "abandoned"].includes(p.status) && !["landed", "cancelled"].includes(w.step);
  const dropped = units.filter(r => st(r) === "dropped").length, deferred = units.filter(r => st(r) === "deferred").length, left = units.filter(leftForLater).length;
  const counted = units.filter(r => !["dropped", "deferred"].includes(st(r)) && !leftForLater(r)), landed = counted.filter(r => LANDED_STATES.has(st(r))).length;
  const cur = live ? units.filter(r => unitInRun(w.current, r.id)) : []; // a unit's label glowing while it is filed (<id>.units) is no run
  /* a unit at its fix step carries the route that names it, "Correction" or "Resolution" (board.html stepLabel(); GUIDANCE.md §4, "A qa pass is named "Quality Review N"") */
  const current = cur.map(r => { const own = r.unit.issue ? boardOf(r.unit.issue) : null, ow = own ? own.plan.wip || {} : null, L = r.unit.live || {}, run = ow && ow.step ? ow : L, step = run.step || null;
    const route = step === "remediation" ? require("./passnames.js").ctxOf(run).route : null;
    return { issue: r.unit.issue || null, slug: r.unit.slug || r.id, step, ...(route ? { route } : {}) }; });
  const nx = live && w.next ? units.find(r => r.id === w.next && st(r) === "pending" && !leftForLater(r)) : null;
  const next = nx ? { issue: nx.unit.issue || null, slug: nx.unit.slug || nx.id, blockedBy: unitBlockers(p, nx).filter(x => x.issue == null || !landedIssue(x.issue)) } : null;
  const started = landed > 0 || current.length > 0 || units.some(r => st(r) === "complete");
  /* the chain's StepBar (plan/RULES.md §3, "The chain is a StepBar"): the counted units in landing order, each its name (the tracking board's row name, the unit's
     own), and done (landed), current (in a run, or complete and not merged) or todo (to come); dropped, deferred and left for later are out of it */
  const bar = counted.map(r => ({ n: r.unit.n != null ? r.unit.n : null, issue: r.unit.issue || null, name: r.name || r.unit.slug || r.id,
    state: LANDED_STATES.has(st(r)) ? "done" : cur.includes(r) || ["complete", "in-progress", "partially-built"].includes(st(r)) ? "current" : "todo" }));
  return { total: counted.length, landed, dropped, deferred, left, planned: !started && p.status !== "built", done: p.status === "built" || (counted.length > 0 && landed === counted.length), current, next, units: bar };
};

/* Depends on, and Blocks · enables (plan/RULES.md §5, "Its columns"). A row's dependencies are the tracker's blocked-by
   links and, for a unit of a tracking board, its unit.blockedBy. Each carries two states, derived here and never by hand: "build"
   (lib.js depBuild(): blocking or clear when it is part of the row's tracking issue, a unit or a sub-issue, open or closed/landed;
   pre-built when it is not part of it and was closed before the tracking plan started) and "locality" (lib.js depLocality():
   local-repository, local-organization, local-parent-org or external-<owner>). A dependency neither rule fits keeps the state null with
   "why", and board.js reports it (unclassified, below). What a row holds up are the tracker's blocking links and the units whose
   unit.blockedBy names it; each carries "hold" (lib.js holdState()): "blocks" while this issue is still open, "enables" once it is done
   (landed, or closed). */
const doneIssue = (n, x) => x && x.repo ? x.state === "CLOSED" : landedIssue(n) || !!(x && x.state === "CLOSED");
const unitsBlockedBy = n => boards.filter(b => b.plan.kind === "tracking").flatMap(b => (b.plan.rows || []).filter(r => r.unit && Number.isInteger(r.unit.issue) && (r.unit.blockedBy || []).some(x => blockerOf(b.plan, x).issue === n)).map(r => r.unit.issue));
const asRef = m => { const i = issueOf(m); return { issue: m, ...(i ? { state: i.state, ...reasonOf(i), ...(i.closedAt ? { closedAt: i.closedAt } : {}) } : {}),
  ...(i && i.state === "CLOSED" && i.stateReason === "DUPLICATE" ? { dupOf: (gq[m] ? canonicalOf(gq[m]) : null) || (dupGraph[m] ? ref(dupGraph[m]) : null) } : {}) }; };
/* the tracking issue a row belongs to: itself when it is one, else its parent when that is one; null for a row outside every tracking issue */
const parentOf = n => { const g = gq[n] || {}, b = boardOf(n), u = unitRow(n); return (g.parent && g.parent.number) || (b && b.plan.parent && b.plan.parent.issue) || (u && u.board.plan.issue) || null; };
const isTracking = n => !!n && (trackingNums.has(n) || !!(boardOf(n) && boardOf(n).plan.kind === "tracking") || !!(((gq[n] || {}).subIssues || {}).nodes || []).length);
const trackingOf = n => isTracking(n) ? n : isTracking(parentOf(n)) ? parentOf(n) : null;
/* the plan of tracking issue t: its units (its board's unit rows) and its sub-issues (the tracker's, in any repository), as repo#n keys */
const keyOf = (n, r) => `${r || repo}#${n}`;
const planOf = t => { const tb = boardOf(t), ks = new Set();
  if (tb) (tb.plan.rows || []).filter(r => r.unit && Number.isInteger(r.unit.issue)).forEach(r => ks.add(keyOf(r.unit.issue)));
  (((gq[t] || {}).subIssues || {}).nodes || []).forEach(x => ks.add(keyOf(x.number, x.repository && x.repository.nameWithOwner))); return ks; };
/* when a plan started: its board's sizing, else its baseline, else its issue's creation */
const planStartOf = n => { const b = boardOf(n), i = issueOf(n); return (b && (b.plan.sized || (b.plan.baseline || {}).date)) || (i && i.createdAt) || null; };
const unclassified = [];
const dependsOn = (n, g) => { const u = unitRow(n), tracked = ((g.blockedBy || {}).nodes || []).map(ref);
  /* a blocker named by unit number is its unit's issue once filed; one not filed yet is no issue, and is left out here (the tracking board draws it) */
  const own = ((u && u.row.unit.blockedBy) || []).map(x => blockerOf(u.board.plan, x).issue).filter(m => Number.isInteger(m) && !tracked.some(t => t.issue === m && !t.repo)).map(asRef);
  const t = trackingOf(n), plan = t ? planOf(t) : new Set(), start = planStartOf(t || n);
  const inPlan = x => !!t && x.issue !== t && plan.has(keyOf(x.issue, x.repo));
  return [...tracked, ...own].map(x => { const B = depBuild({ inPlan: inPlan(x), ...depFacts(x, inPlan), planStart: start, tracking: !!t }), Lc = depLocality(repo, x.repo || repo);
    const why = [B.why, Lc.why].filter(Boolean); if (why.length) unclassified.push(`#${n} depends on ${x.repo ? x.repo : ""}#${x.issue}: ${why.join("; ")}`);
    const { dupOf, ...rest } = x;
    return { ...rest, build: B.build, locality: Lc.locality, ...(B.via ? { via: B.via } : {}), ...(why.length ? { why: why.join("; ") } : {}) }; }); };
/* What depBuild() reads of a dependency (plan/RULES.md §5, "Depends on"): merged, its code merged — its board
   landed or its unit landed, its issue closed (as completed: a reason NOT_PLANNED or DUPLICATE is read apart), or still open with a pull
   request that refers to it merged (the tracker's "merged"); mergedAt, when (its closing, where recorded); reason, the tracker's
   stateReason of a closed issue, NOT_PLANNED also for a unit its tracking board dropped; duplicateOf, the issue a duplicate duplicates (the
   tracker's MarkedAsDuplicateEvent), read the same way. Another repository's issue is read from its state alone. */
const trackerMerged = n => { const i = issueOf(n); return !!i && i.state === "OPEN" && trackerState(n, i).status === "merged"; };
function depFacts(x, inPlan, depth) {
  const own = !x.repo, u = own ? unitRow(x.issue) : null, closed = x.state === "CLOSED";
  const reason = u && unitState(u) === "dropped" ? "NOT_PLANNED" : closed ? (x.stateReason || null) : null;
  const done = closed && !["NOT_PLANNED", "DUPLICATE"].includes(x.stateReason);
  const merged = own ? (landedIssue(x.issue) && !(closed && !done)) || done || trackerMerged(x.issue) : closed;
  const d = x.dupOf && typeof x.dupOf === "object" && (depth || 0) < 4 ? x.dupOf : null;
  return { merged, mergedAt: closed ? x.closedAt || null : null, reason,
    duplicateOf: reason === "DUPLICATE" && d ? { issue: d.issue, repo: d.repo, inPlan: inPlan(d), ...depFacts(d, inPlan, (depth || 0) + 1) } : null };
}
const holdsUp = (n, g, i) => { const tracked = ((g.blocking || {}).nodes || []).map(ref), hold = holdState(doneIssue(n, i));
  const own = unitsBlockedBy(n).filter(m => !tracked.some(t => t.issue === m && !t.repo)).map(asRef);
  return [...tracked, ...own].map(({ dupOf, ...x }) => ({ ...x, hold })); };

/* Rows: every issue with a board, and every issue the tracker lists that the team's local state sizes (sizedLocally(), above: the
   sizing only decides which issues are rows; none is written to board.json, since a dashboard never shows one: GUIDANCE.md §4). An
   issue the state has no sizing for, with no board and no unit row, is no row: an open one no roadmap item claims stays an unscheduled
   issue in the Context, as before. */
/* ...and every unit of a tracking board, so the chain (and its next unit) shows even without a sizing in the state or the tracker. */
const unitNums = boards.filter(b => b.plan.kind === "tracking").flatMap(b => (b.plan.rows || []).filter(r => r.unit && Number.isInteger(r.unit.issue) && r.unit.issue > 0).map(r => r.unit.issue));
const rowNums = new Set([...boards.map(b => b.plan.issue), ...issues.filter(sizedLocally).map(i => i.number), ...unitNums]);
/* A landing into a branch that is not the default (plan/RULES.md §5, "Its columns", the landed row's qualifier; the route line): { into } while the
   tracking board it lands under is not built here, else {}, so the row reads plain "landed" once that branch has merged into the default branch */
const intoOf = (A, parent) => { const into = A && isBranchName(A.into) ? A.into : null; if (!into) return {};
  const tb = parent && Number.isInteger(parent.issue) ? boardOf(parent.issue) : null; return tb && tb.plan.status === "built" ? {} : { into }; };
const ACTIVE_STEPS = new Set(["sizing", "interview", "research", "architecture", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "state-boards", "merge"]);
const rows = [...rowNums].map(n => {
  const i = issueOf(n), g = gq[n] || {}, b = boardOf(n), u = unitRow(n), p = prevRow(n);
  const row = { issue: n, title: (i && i.title) || (b && b.plan.issueTitle) || (b && b.plan.title) || (u && u.row.name) || `#${n}`, state: i ? i.state : ((b && b.plan.status === "built") || (u && LANDED_STATES.has(unitState(u))) ? "CLOSED" : "OPEN"), ...reasonOf(i), created: i ? i.createdAt.slice(0, 10) : null,
    parent: (g.parent && g.parent.number) || (b && b.plan.parent && b.plan.parent.issue) || (u && u.board.plan.issue) || null,
    waitsOn: dependsOn(n, g), blocks: holdsUp(n, g, i) };
  if (b) {
    const w = b.plan.wip || {}, s = b.plan.status;
    Object.assign(row, { board: fs.existsSync(path.join(b.dir, "dashboard.html")) ? boardHtml(b) : null, folder: relFromPlans(b.folder, b.root) + "/", branch: shownBranch(b.plan), /* a merged branch is not shown (plan/RULES.md §3, "Branches") */ system: b.plan.kind === "tracking" ? null : ((b.plan.systems || [])[0] || {}).slug || null,
      step: w.step || null, detail: w.step === "halted" ? `Waiting on you: ${w.waitingOn || w.detail || ""}` : (w.detail || ""), since: w.since || null, updated: w.updated || null, qa: neutralQa(qaShown(w)) /* every pass recorded, and the one running (lib.js qaShown()) */, qaMax: w.qaMax || null,
      /* a board laid before its run starts (a tracking issue's unit, plan/RULES.md §4) has no step: not started */
      status: s === "built" || unitState(u) === "landed" ? "landed" : s === "abandoned" || w.step === "cancelled" ? "abandoned" : w.step === "halted" ? "halted" : w.step === "escalated" ? "escalated" : u && unitState(u) === "complete" ? "complete" : s === "building" ? "building" : !w.step && s === "planned" ? "not-started" : "planning",
      /* a fix to an earlier plan's work (plan/RULES.md §1, §5): the landed issue it fixes, shown "fix to #n" */
      fixOf: b.plan.fixOf && Number.isInteger(b.plan.fixOf.issue) ? b.plan.fixOf.issue : null,
      landed: s === "built" ? { pr: (b.plan.asBuilt || {}).pr || null, merge: (b.plan.asBuilt || {}).merge || null, version: (b.plan.asBuilt || {}).version || null, date: (b.plan.asBuilt || {}).date || null, ...intoOf(b.plan.asBuilt, b.plan.parent) } : null });
    /* the impact's reconciliation state, derived from the board (lib.js reconciliation(); plan/RULES.md §2, Impact, §5): null while it
       records no impact; landed and total on a tracking board */
    const rc = reconciliation(b.plan);
    row.reconciliation = rc ? { state: rc.state, landed: rc.landed, total: rc.total } : null;
    row.active = ACTIVE_STEPS.has(w.step) && ["planned", "building"].includes(s);
    if (b.plan.kind === "tracking") row.active = false; // the chain's active unit glows on its own row
    if (b.plan.kind === "tracking") row.chain = chainOf(b); // the state cell shows the chain's progress, not a bare "building"
  } else if (u) {
    /* the unit's run is its own, mirrored on its row (unit.live, plan/RULES.md §3): its step and qa passes, never the tracking board's
       own wip (whose qa stays empty: qa passes belong to the units) */
    const w = u.board.plan.wip || {}, cur = unitInRun(w.current, u.row.id), st = unitState(u), L = (u.row.unit && u.row.unit.live) || {};
    // the unit's board as embed.js resolves it, from the folders on disk: linked only when its file exists (plan/RULES.md §1)
    const sb = subIssueBoard(u.board.dir, u.row.unit);
    Object.assign(row, { board: sb ? relFromPlans(u.board.folder + "/" + sb.board, u.board.root) : null, folder: u.row.unit.folder && !/^https?:/.test(u.row.unit.folder) ? relFromPlans(u.board.folder + "/" + u.row.unit.folder, u.board.root) + (u.row.unit.folder.endsWith("/") ? "/" : "") : (u.row.unit.folder || null), branch: unitBranch(u.row), system: u.row.system,
      step: cur ? (L.step || w.step) : null, detail: cur ? (L.detail || w.detail || "") : ((u.row.asBuilt || {}).summary || ""), qa: cur ? neutralQa(qaShown(L)) : [], qaMax: cur ? (L.qaMax || null) : null,
      status: LANDED_STATES.has(st) ? "landed" : st === "complete" ? "complete" : st === "dropped" ? "abandoned" : cur ? ((L.step || w.step) === "halted" ? "halted" : "building") : "not-started", landed: null, reconciliation: null /* no board of its own: its impact is on the tracking board */ });
    /* a unit with no board here that landed into its tracking issue's branch: that landing, with the branch, while the tracking board is not built (intoOf()) */
    { const A = u.row.asBuilt || {}, q = LANDED_STATES.has(st) ? intoOf(A, { issue: u.board.plan.issue }) : {}; if (q.into) row.landed = { pr: A.pr || null, merge: A.merge || null, version: null, date: null, ...q }; }
    row.active = cur && ACTIVE_STEPS.has(L.step || w.step);
  } else {
    /* a boardless row: its state from the tracker (plan/RULES.md §5); its branch shown while it is in progress, never a merged one */
    const ts = trackerState(n, i);
    Object.assign(row, { board: null, folder: null, branch: ts.status === "in-progress" ? ts.tracker.branch : null, system: p.system || null, ...(!p.system && p.unassigned === true ? { unassigned: true } : {}), step: null, detail: p.note || "", qa: [], status: ts.status, tracker: ts.tracker, active: false, landed: null, reconciliation: null });
  }
  /* The next unit (wip.next): "next · not started", never building or active, tagged with each blocker that has not landed. */
  const nx = nextUnits.get(n);
  if (nx && row.status !== "landed") {
    const own = unitBlockers(nx.board.plan, nx.row), tracked = ((g.blockedBy || {}).nodes || []).map(ref);
    const all = [...own, ...tracked.filter(t => !own.some(o => o.issue === t.issue && !t.repo))];
    Object.assign(row, { status: "next", active: false, step: null, qa: [], next: true,
      blockedBy: all.filter(x => x.issue == null || !landedIssue(x.issue, x.repo ? x : null)).map(x => x.issue == null ? { unit: x.unit, slug: x.slug } : { issue: x.issue, repo: x.repo }) });
  }
  const si = sysInfo(row.system); row.systemName = si ? si.name : row.unassigned ? "no system" : null; // "unassigned": decided, not missing
  /* an archived system (registry status "archived", no longer developed; plan/RULES.md §5, "A Row whose system is archived"): its rows say so; it holds no slot, so its swatch is neutral */
  if (si && si.status === "archived") row.systemArchived = true;
  // A tracking issue spans several systems: it names their top-level systems and takes no colour of its own.
  if (b && b.plan.kind === "tracking") row.systemName = [...new Set((b.plan.systems || []).map(x => x.top || x.name))].join(", ");
  /* the display build's row fields (verify/slots.json) */
  try {
  /* slot s100 begin */
  /* the row's run record (verify/fixtures/prp-contracts/board.rows.run.json; runrecord.js runOf()), from the row's own board: null for a
     tracking issue's row (its implementation is its units' runs, each a row of its own) and for a row with no board here */
  row.run = b && b.plan.kind !== "tracking" ? require("./runrecord.js").runOf(b.plan) : null;
  /* slot s100 end */
  } catch (e) { process.stderr.write(`board.js: a row field of the board's displays failed for #${n}: ${e.message}\n`); }
  return row;
});

/* Groups: each tracking issue in landing order (its board's unit rows, else its sub-issues' order), then the rest by age */
const groups = [], order = new Map();
[...trackingNums].sort((a, b) => a - b).forEach(t => {
  const tb = boardOf(t), i = issueOf(t);
  groups.push({ key: String(t), issue: t, title: (i && i.title) || (tb && tb.plan.issueTitle) || `#${t}`, board: tb ? boardHtml(tb) : null });
  const seq = tb ? (tb.plan.rows || []).filter(r => r.unit).map(r => r.unit.issue) : ((gq[t] || {}).subIssues || { nodes: [] }).nodes.map(x => x.number);
  [t, ...seq].forEach((n, k) => { if (!order.has(n)) order.set(n, { group: String(t), order: k }); });
});
groups.push({ key: "other", issue: null, title: "Other runs, oldest first", board: null });
const rest = rows.filter(r => !order.has(r.issue)).sort((a, b) => String(a.created || "").localeCompare(String(b.created || "")) || a.issue - b.issue);
rest.forEach((r, k) => order.set(r.issue, { group: "other", order: k }));
rows.forEach(r => Object.assign(r, order.get(r.issue)));
rows.sort((a, b) => groups.findIndex(g => g.key === a.group) - groups.findIndex(g => g.key === b.group) || a.order - b.order);

/* Roadmap and unscheduled issues (Context) */
const claimed = new Set();
const roadmap = [...trackingNums].sort((a, b) => a - b).map(t => {
  const g = groups.find(x => x.issue === t), nodes = ((gq[t] || {}).subIssues || { nodes: [] }).nodes;
  let items = nodes.map(x => { claimed.add(x.number); return { issue: x.number, title: x.title, state: x.state, ...reasonOf(x) }; });
  /* no tracker read (--no-gh, or gh failed): the tracking board's own units in landing order, each title its own board's issueTitle where
     that board is here (verbatim), else none, so a roadmap item lists the units its board names (GUIDANCE.md §5) */
  const tb = boardOf(t);
  if (!nodes.length && tb && tb.plan.kind === "tracking") items = (tb.plan.rows || []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)).sort((a, b) => (a.unit.n || 0) - (b.unit.n || 0))
    .map(r => { claimed.add(r.unit.issue); const ub = boardOf(r.unit.issue), st = (issueOf(r.unit.issue) || {}).state; return { issue: r.unit.issue, title: ub && typeof ub.plan.issueTitle === "string" && ub.plan.issueTitle ? ub.plan.issueTitle : null, ...(st ? { state: st } : {}) }; });
  claimed.add(t); return { issue: t, title: g.title, state: (issueOf(t) || {}).state || "OPEN", board: g.board, items };
});
const unscheduled = issues.filter(i => i.state === "OPEN" && !claimed.has(i.number)).sort((a, b) => b.number - a.number)
  .map(i => ({ issue: i.number, title: i.title, labels: i.labels.map(l => l.name), created: i.createdAt.slice(0, 10), system: prevUn(i.number).system || (rows.find(r => r.issue === i.number) || {}).system || null }))
  /* a deliberate "no system" (above): kept from the previous entry, or taken from the issue's own row */
  .map(u => u.system || !(prevUn(u.issue).unassigned === true || (rows.find(r => r.issue === u.issue) || {}).unassigned) ? u : { ...u, unassigned: true });

const used = new Set([...rows.map(r => r.system), ...unscheduled.map(u => u.system)].filter(Boolean));
let tree = {}; try { tree = { ref: opt(args, "ref", null) || sh("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim(), sha: sh("git", ["rev-parse", "--short", "HEAD"]).trim() }; } catch (e) { /* not a git tree */ }
const now = new Date();
if (live) tree = {}; // the live board names no one tree: its boards come from every worktree
/* the shared boards the repository work board links (GUIDANCE.md §5; plan/RULES.md §5), relative to the board and only where the file exists */
/* the repository state board's key: repoBoard (plan/RULES.md §5, "Its links"), repoPage while the board written stays on a template older than it
   (lib.js linkKeys()) */
const repoKey = (() => { if (flag(args, "refresh-template") || live) return "repoBoard"; try { return require("./lib.js").linkKeys(fs.readFileSync(htmlPath, "utf8")).repo; } catch (e) { return "repoBoard"; } })();
const links = {}; [[repoKey, "docs/dashboards/index.html"], ["readme", "docs/plans/README.md"]].forEach(([k, f]) => { if (fs.existsSync(path.join(root, ...f.split("/")))) links[k] = path.relative(outDir, path.join(root, ...f.split("/"))).split(path.sep).join("/"); });
const board = { schema: "work-board/1", repo, generated: now.toISOString().replace(/\.\d+Z$/, "Z"), asOf: now.toISOString().slice(0, 10), tree, links,
  ...(live ? { live: { worktrees: trees.length }, base: "../" } : {}),
  systems: [...used].map(sysInfo), groups: groups.filter(g => rows.some(r => r.group === g.key)), rows, roadmap, unscheduled };
/* the display build's board fields (verify/slots.json) */
try {
/* slot s101 begin */
/* slot s101 end */
} catch (e) { process.stderr.write(`board.js: a board field of the board's displays failed: ${e.message}\n`); }
/* every qa pass a row's text names is "Quality Review N" (passnames.js), a landed board's older wording included: board.json is generated,
   so it carries the new name; the issue titles stay as quoted */
require("./passnames.js").renamePassesIn(board, require("../../system/scripts/levelrefs.js").titleSkip(board));
/* no internal names on a work board (GUIDANCE.md §4; namerefs.js cleanWorkBoard()): a row's detail, a pass's note and a chain unit's name are copied from a
   board's data, whatever wrote it and however long ago, so they are reworded here, on the one path every repository work board comes from */
const cleaned = require("../../system/scripts/namerefs.js").cleanWorkBoard(board);
/* no private repository on a work board (plan/RULES.md §1, "Private repositories"; privaterefs.js): an issue's title that names one has the name
   cut to "…"; any other text that names one (a row's detail, a dependency) is refused, nothing written, and is reworded on the board it comes from */
let privateLines; try { privateLines = require("../../system/scripts/privaterefs.js").guardBoard(board, "work-board", "board.json"); }
catch (e) { console.error(`board.js: ${e.message}`); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
atomicWrite(jsonPath, JSON.stringify(board, null, 2) + "\n");
// the live board is always the current template: it is regenerated at every event and never committed
if (!fs.existsSync(htmlPath) || live || flag(args, "refresh-template")) atomicWrite(htmlPath, fs.readFileSync(path.resolve(__dirname, "..", "..", "templates", "work", "board.html")));
embed(outDir);
/* The live view's markers and copies (plan/RULES.md §1, §5), in every tree read: docs/plans/.live/index.js names the live repository work board (this
   checkout's, or from a worktree the main checkout's: a relative path where one exists, else a file URL; the file is git-ignored and
   never committed), so every board that links the repository work board opens the live view first; and the Markdown the boards link, rendered into
   each tree's docs/plans/.live/docs/ (mdcopy.js). Written only where docs/plans/.live/ is git-ignored. */
if (live) {
  const md = require("./mdcopy.js"), liveHtml = path.join(outDir, "index.html"), notes = new Set();
  trees.forEach(t => {
    if (!md.liveWritable(t)) { notes.add(`${t === root ? "this checkout" : "a worktree"}: docs/plans/.live/ is not git-ignored: no live markers or rendered copies written there`); return; }
    const dir = path.join(t, "docs", "plans", ".live"), relB = path.relative(dir, liveHtml), href = path.isAbsolute(relB) ? url.pathToFileURL(liveHtml).href : relB.split(path.sep).join("/");
    fs.mkdirSync(dir, { recursive: true });
    const text = `/* docs/plans/.live/index.js: the live repository work board on this machine (plan/scripts/board.js --live). Never committed. */\n(window.DASHBOARDS_LIVE=window.DASHBOARDS_LIVE||{}).board=${JSON.stringify(href)};\n`, f = path.join(dir, "index.js");
    if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== text) fs.writeFileSync(f, text);
    /* docs/plans/.live/boards.js: the newest board of every issue on this machine, as seen from this tree (plan/RULES.md §1, "The
       newest board on this machine"): this tree's own copy (its view copy, in the main checkout, where that is fresher than the tracked
       board) while no other tree holds a fresher one, else the freshest copy wherever it lives. Every board opened from disk links an
       issue through it, and a board whose own entry names another file is an older copy and says so. */
    const newest = {};
    boards.slice().sort((a, b) => a.plan.issue - b.plan.issue).forEach(nb => {
      const own = allBoards.filter(x => x.plan.issue === nb.plan.issue && path.relative(x.root, t) === "").sort((a, b) => (fresh(a) < fresh(b) ? 1 : fresh(a) > fresh(b) ? -1 : 0))[0];
      const pick = own && !(fresh(nb) > fresh(own)) ? own : nb, abs = pick.view ? path.join(root, pick.view, "dashboard.html") : path.join(pick.root, pick.folder, "dashboard.html");
      if (!fs.existsSync(abs)) return;
      const rel = path.relative(dir, abs); newest[nb.plan.issue] = path.isAbsolute(rel) ? url.pathToFileURL(abs).href : rel.split(path.sep).join("/");
    });
    const btext = `/* docs/plans/.live/boards.js: the newest board of each issue on this machine, seen from this checkout (plan/scripts/board.js --live). Never committed. */\n(window.DASHBOARDS_LIVE=window.DASHBOARDS_LIVE||{}).boards=${JSON.stringify(newest)};\n`, bf = path.join(dir, "boards.js");
    if (!fs.existsSync(bf) || fs.readFileSync(bf, "utf8") !== btext) fs.writeFileSync(bf, btext);
    try { if (fs.existsSync(path.join(t, "docs", "plans", "README.md"))) md.copyDocs(t, ["docs/plans/README.md"], { repo }); } catch (e) { notes.add("the README's copy failed: " + e.message); }
    /* the spoken clips a live board reads from this tree (sounds.js; plan/RULES.md §3, "Sound") */
    try { require("./sounds.js").ensure(t); } catch (e) { notes.add("the sound clips were not copied: " + e.message); }
  });
  boards.forEach(b => { try { const r = md.copyBoardDocs(b.plan, b.dir); if (r.skipped && !/not git-ignored/.test(r.skipped)) notes.add(r.skipped); } catch (e) { notes.add(`#${b.plan.issue}'s copies failed: ${e.message}`); } });
  viewNotes.forEach(n => notes.add(n));
  /* a repository with no name clip: the clip to make at once (plan/RULES.md §3, "Sound"); its boards skip it meanwhile */
  try { require("./sounds.js").missingNames([repo]).forEach(m => notes.add(`sound: no name clip for ${m.repo}: make ${m.file}, speaking "${m.text}"`)); } catch (e) { /* the list unreadable: the copy above said so */ }
  notes.forEach(n => console.log("live: " + n));
}
console.log(`${live ? `live board, ${trees.length} worktree${trees.length === 1 ? "" : "s"}: ` : ""}board.json: ${rows.length} runs in ${board.groups.length} groups, ${roadmap.length} roadmap items, ${unscheduled.length} unscheduled issues; index.html embedded`);
/* a tracking issue's row names its systems and takes none of its own, landed or not (isTracking(): a landed tracking board is no longer in trackingNums) */
const noSys = [...new Set([...rows.filter(r => !r.system && !r.unassigned && !isTracking(r.issue)).map(r => "#" + r.issue), ...unscheduled.filter(u => !u.system && !u.unassigned).map(u => "#" + u.issue)])];
cleaned.forEach(x => console.log(`internal names: ${x.at} ${x.now ? "reworded" : "left out"}: ${JSON.stringify(x.was)}${x.now ? ` → ${JSON.stringify(x.now)}` : ""}`));
privateLines.forEach(l => console.log(l));
if (unclassified.length) console.log(`dependencies no state rule fits (left with no build state or locality, never given one): ${unclassified.join(" · ")}`);
if (noSys.length) console.log(`no system recorded for ${noSys.join(", ")}: set "system" (or "unassigned": true, for no system) on those entries in board.json once, and board.js keeps it`);
