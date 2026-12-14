// The cases of moving a board in flight onto the route line (plan/RULES.md §4, the steps-line row), run by verify-templates.js (it passes its helpers
// in), or on its own with no browser: node verify/cases-prp-wr-move.js [--out <dir>]. A stand-in shaped like a tracking issue whose route was known
// only at its sign-off (made-up public data: eight units, six filed at once and two later, the planning visits on record): on the standard line at
// its plan's Document step, at sub-issues, and at its units' runs with units landed into the branch. The move keeps every visit on record byte for
// byte (the Document visit it ends is frozen as any step's), the Timeline's sum and, where no visit ends, its visits; it writes asBuilt.into on each
// landed unit Row whose merge git finds off the default branch, names for a fill a landed unit board in the tree that records no branch, leaves
// check.js clean, and is refused on a board that has landed. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrMove(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the move onto the route line (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-move"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const git = (cwd, ...a) => { const r = cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", windowsHide: true }); if (r.status !== 0) throw new Error(`git ${a.join(" ")}: ${(r.stderr || "").trim()}`); return (r.stdout || "").trim(); };
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json");
  const REPO = "example-org/multiplatform-tools", TF = "docs/plans/7-multiplatform", BR = "feat/multiplatform";
  const STD = lib.STEPS_BY_LEVEL[4].slice(), ROUTE = ["sizing", "interview", "research", "architecture", "sub-issues", "implementation", "document", "landing", "merge", "landed"];
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const T = (d, m) => `2026-11-${String(d).padStart(2, "0")}T${String(m).padStart(2, "0")}:00:00Z`;
  /* the stand-in: eight units (the fixture's first eight rows, renumbered 11 to 18), the run's planning visits on record, its plan's documents
     committed on the branch; `filed` the units filed, `step` and `over` where the run stands */
  const standIn = (step, filed, over) => {
    const t = copy(TRK), units = t.rows.filter(r => r.unit).slice(0, 8);
    Object.assign(t, { repo: REPO, issue: 7, slug: "7-multiplatform", folder: TF, title: "Multiplatform targets (stand-in)", issueTitle: "Multiplatform targets (stand-in)", status: "planned", asBuilt: null, branch: BR, sized: T(18, 8), impact: null, parent: null, roadmap: null, followUps: [], documents: [], notes: {} });
    delete t.issueBoards; delete t.links; t.milestones = (t.milestones || []).filter(m => m.column !== "built");
    t.rows = units.map((r, i) => { const k = 11 + i; r.unit = { n: i + 1, slug: r.unit.slug || r.id, issue: i < filed ? k : null, blockedBy: [], versions: r.unit.versions || null, branch: null, folder: null, board: null };
      r.asBuilt = { state: "pending", summary: i < filed ? `Filed as #${k}; its run has not started.` : "Not filed yet." }; return r; });
    const H = { research: [{ since: T(18, 9), ended: T(19, 9), endedBy: "researched", to: "architecture" }], architecture: [{ since: T(19, 9), ended: T(22, 9), endedBy: "plan-accepted", to: "document" }] };
    Object.assign(t.wip, { step, since: T(22, 9), updated: T(22, 10), steps: STD.slice(), current: step === "document" ? ["built"] : [], history: H, stages: [], qa: [], waitingOn: null, resume: null, plan: null, questions: [], research: null, landing: null, line: undefined,
      document: { tasks: [{ id: "reconcile-plan", name: "Reconcile the plan and its consequences", state: "done" }, { id: "document-landing", name: "Document landing", state: "done" }] },
      detail: "Architecture final with its units; the plan's documents and its land are next, and its units are filed after the merge.", event: { name: "document", at: T(22, 10) }, ...(over || {}) });
    delete t.wip.line; t.wip.next = lib.nextUnit(t) ? lib.nextUnit(t).id : null; return t; };
  /* a repository holding the board: main with origin/main and origin/HEAD; the root on BR */
  const repo = (p, prep) => { const root = path.join(sc, `m-${++n}`), dir = path.join(root, ...TF.split("/"));
    git(sc, "init", "-q", "-b", "main", root); wr(path.join(root, ".git", "info", "exclude"), "docs/plans/.live/\n");
    wr(path.join(root, "README.md"), "stand-in\n"); git(root, "add", "README.md"); git(root, "commit", "-q", "-m", "base");
    const base = git(root, "rev-parse", "HEAD"); git(root, "update-ref", "refs/remotes/origin/main", base); git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"); git(root, "checkout", "-q", "-b", BR);
    if (prep) prep(root, dir, p);
    wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB)); const e = run(EMBED, [dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300));
    return { root, dir }; };
  const move = (B, at) => { const q = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: REPO, issue: 7, event: "steps-line", folder: TF, facts: { line: "one-branch" } }));
    const a = run(APPLY, ["--event", q, "--worktree", B.root, "--no-gh", "--no-live", "--at", at, "--json"]); return { a, S: parse(a) }; };
  const P = B => JSON.parse(rd(path.join(B.dir, "plan.json")));
  const checkOut = B => { const r = run(CHECK, [B.dir, "--root", B.root]); return { status: r.status, fails: (r.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | "), route: (r.stdout || "").split(/\r?\n/).filter(l => /STEPS LINE MISMATCH|INTO NOT A BRANCH|BUILT AT A BRANCH MERGE/.test(l)) }; };
  const tl = (p, now) => { const t = lib.timelineSteps(p, { now }); return { sum: lib.timelineTotal(t), lines: lib.timelineLines(t) }; };
  /* the Timeline's lines less the standard line's land drawn between the plan's documents and the filing with no time of its own */
  const untimedLand = lines => lines.filter(l => !/^(Landing|Merge)\b[^:]*: — → — · —$|^(Landing|Merge)\b[^:]*: \S+ \S+ → — · —$/.test(l));
  const sameVisits = (a, b) => Object.keys(a).every(s => js(a[s]) === js((b[s] || []).slice(0, a[s].length)));

  guard("the stand-in at its plan's Document step: moved to sub-issues, every visit on record kept, the Timeline's sum the same", c => {
    const B = repo(standIn("document", 0)), p0 = P(B), at = T(22, 12), m = move(B, at), p = P(B);
    c.push(["the move: applied, exit 0", m.a.status === 0 && m.S.result === "ok", js([m.a.status, m.S.result, m.S.refused, m.S.error])]);
    c.push(["…on the route line, wip.line recorded, at sub-issues from the move", js(p.wip.steps) === js(ROUTE) && p.wip.line && p.wip.line.into === BR && p.wip.step === "sub-issues" && p.wip.since === at, js([p.wip.steps, p.wip.line, p.wip.step, p.wip.since])]);
    c.push(["…every visit on record byte for byte; the plan's Document visit the move ends frozen with its tasks", sameVisits(p0.wip.history, p.wip.history) && (p.wip.history.document || []).length === 1 && p.wip.history.document[0].since === p0.wip.since && p.wip.history.document[0].endedBy === "steps-line" && js(p.wip.history.document[0].document) === js(p0.wip.document), js(p.wip.history.document)]);
    const a0 = tl(p0, at), a1 = tl(p, at);
    c.push(["…the Timeline's sum the same", a0.sum != null && a0.sum === a1.sum, js([a0.sum, a1.sum])]);
    c.push(["…the frozen details left as written; the corrections entry says the line it had and has", js((p.notes.corrections || []).slice(-1)[0].line) === js({ from: STD, to: ROUTE }), js(p.notes.corrections)]);
    const o = checkOut(B);
    c.push(["check.js clean (passes, no route-line warning)", o.status === 0 && !o.route.length, js([o.fails, o.route])]);
  });

  guard("the stand-in at sub-issues, six units filed and two still to file: the step, its start and every visit kept, the Timeline the same", c => {
    const H = { document: [{ since: T(22, 9), ended: T(22, 11), endedBy: "sub-issues-filed", to: "sub-issues", document: { tasks: [{ id: "reconcile-plan", name: "Reconcile the plan and its consequences", state: "done" }] } }] };
    const p0x = standIn("sub-issues", 6, { since: T(22, 11), event: { name: "sub-issues-filed", at: T(22, 11) }, document: null, detail: "6 of 8 units filed as sub-issues." });
    p0x.wip.history = { ...p0x.wip.history, ...H }; p0x.wip.current = lib.filingGlow(p0x, "sub-issues");
    const B = repo(p0x), p0 = P(B), at = T(22, 13), m = move(B, at), p = P(B);
    c.push(["the move: applied", m.a.status === 0 && m.S.result === "ok", js([m.a.status, m.S.result, m.S.refused, m.S.error])]);
    c.push(["…the step, its start and the history byte for byte", p.wip.step === "sub-issues" && p.wip.since === p0.wip.since && js(p.wip.history) === js(p0.wip.history), js([p.wip.step, p.wip.since])]);
    const a0 = tl(p0, at), a1 = tl(p, at);
    c.push(["…the Timeline's sum and its timed visits the same; the land the standard line put before the filing, never timed, no longer drawn", a0.sum === a1.sum && js(untimedLand(a0.lines)) === js(a1.lines) && a0.lines.length > a1.lines.length, js([a0.sum, a1.sum, a0.lines, a1.lines])]);
    c.push(["…the two units still to file keep no number, the filing's glow on them", p.rows.filter(r => r.unit.issue == null).length === 2 && js(p.wip.current) === js(lib.filingGlow(p, "sub-issues")), js(p.wip.current)]);
    const o = checkOut(B);
    c.push(["check.js clean", o.status === 0 && !o.route.length, js([o.fails, o.route])]);
  });

  guard("the stand-in at its units' runs, two units landed into the branch: into on their Rows, a fill named for the landed board, the history and Timeline kept; a landed board refused", c => {
    const p0x = standIn("implementation", 8, { since: T(23, 9), event: { name: "sized", at: T(25, 9) }, document: null, detail: "2 of 8 units landed; #13 in progress.", current: [] });
    p0x.status = "building"; p0x.wip.history = { ...p0x.wip.history, document: [{ since: T(22, 9), ended: T(22, 11), endedBy: "sub-issues-filed", to: "sub-issues" }], "sub-issues": [{ since: T(22, 11), ended: T(23, 9), endedBy: "sized", to: "implementation" }] };
    let M11 = null, M12 = null;
    const B = repo(p0x, (root, dir, p) => {
      /* #11 with a board of its own, landed into the branch before the move; #12 with none, its merge on its Row */
      wr(path.join(root, "u11.txt"), "unit 11\n"); git(root, "add", "u11.txt"); git(root, "commit", "-q", "-m", "unit 11"); M11 = git(root, "rev-parse", "HEAD");
      wr(path.join(root, "u12.txt"), "unit 12\n"); git(root, "add", "u12.txt"); git(root, "commit", "-q", "-m", "unit 12"); M12 = git(root, "rev-parse", "HEAD");
      const s = copy(EX); Object.assign(s, { repo: REPO, issue: 11, slug: `11-${p.rows[0].id}`, folder: `${TF}/11-${p.rows[0].id}`, parent: { issue: 7 }, status: "built", asBuilt: { ...EX.asBuilt, sha: M11, merge: M11, pr: 31, date: "2026-11-24", at: T(24, 9) } });
      delete s.issueBoards; delete s.links; s.wip = { ...s.wip, step: "landed", current: [], landing: null };
      wr(path.join(dir, `11-${p.rows[0].id}`, "plan.json"), JSON.stringify(s, null, 2) + "\n"); wr(path.join(dir, `11-${p.rows[0].id}`, "dashboard.html"), rd(PB));
      p.rows[0].asBuilt = { state: "landed", summary: `#11 landed through PR #31 as ${M11.slice(0, 7)}.` };
      p.rows[1].asBuilt = { state: "landed", summary: `#12 landed through PR #32 as ${M12.slice(0, 7)}.`, merge: M12, pr: 32 };
      p.wip.current = [p.rows[2].id + ".built"]; p.wip.next = lib.nextUnit(p) ? lib.nextUnit(p).id : null; });
    const p0 = P(B), at = T(25, 12), m = move(B, at), p = P(B);
    c.push(["the move: applied", m.a.status === 0 && m.S.result === "ok", js([m.a.status, m.S.result, m.S.refused, m.S.error, m.S.check])]);
    c.push(["…asBuilt.into on both landed Rows (their merges off origin/main), from the mirror and from the Row's own merge", p.rows[0].asBuilt.into === BR && p.rows[1].asBuilt.into === BR && (p.rows[0].unit.landing || {}).merge === M11, js([p.rows[0].asBuilt, p.rows[0].unit.landing, p.rows[1].asBuilt])]);
    c.push(["…no Row of a unit not landed takes one", p.rows.slice(2).every(r => r.asBuilt.into === undefined), js(p.rows.slice(2).map(r => r.asBuilt))]);
    c.push(["…the landed board with no branch named for a fill", m.S.enrich === "yes" && (m.S.why || []).some(w => /#11's board landed into feat\/multiplatform before the move and records no asBuilt\.into: a fill writes it/.test(w)), js(m.S.why)]);
    c.push(["…the step, the glow and the history byte for byte", p.wip.step === "implementation" && js(p.wip.current) === js(p0.wip.current) && js(p.wip.history) === js(p0.wip.history), js([p.wip.step, p.wip.current])]);
    const a0 = tl(p0, at), a1 = tl(p, at);
    c.push(["…the Timeline's sum and its timed visits the same; the land the standard line put before the filing, never timed, no longer drawn", a0.sum === a1.sum && js(untimedLand(a0.lines)) === js(a1.lines), js([a0.sum, a1.sum, a0.lines, a1.lines])]);
    const o = checkOut(B);
    c.push(["check.js clean", o.status === 0 && !o.route.length, js([o.fails, o.route])]);
    /* the same board landed: refused, nothing written */
    const L = P(B); Object.assign(L, { status: "built", asBuilt: { sha: M12, merge: M12, date: "2026-11-25" } }); delete L.wip.line; L.wip.steps = STD.slice(); L.wip.step = "landed"; L.wip.current = []; L.rows.forEach(r => { r.asBuilt = { ...r.asBuilt, state: "landed" }; delete r.asBuilt.into; });
    wr(path.join(B.dir, "plan.json"), JSON.stringify(L, null, 2) + "\n"); run(EMBED, [B.dir]); const b0 = rd(path.join(B.dir, "plan.json")), r = move(B, T(25, 13));
    c.push(["a board that has landed: refused, exit 3, nothing written", r.a.status === 3 && r.S.result === "refused" && /has landed/.test(r.S.refused || "") && rd(path.join(B.dir, "plan.json")) === b0, js([r.a.status, r.S.result, r.S.refused, r.S.error])]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-move");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  const { sha } = require(sk("system/scripts/deviation.js"));
  if (!process.env.DASHBOARDS_TEMPLATES_UNDER_TEST) process.env.DASHBOARDS_TEMPLATES_UNDER_TEST = JSON.stringify(targets.map(t => sha(fs.readFileSync(t.path, "utf8"))));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
