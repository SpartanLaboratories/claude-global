// The cases of a unit's landing on the route line (plan/RULES.md §3, "The units' own runs" and "The units' landings"; §4, the landed, unit-landed,
// document, landing and merge rows), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-wr-landing.js [--out <dir>]. Under a tracking board on the route line every unit, the last included, lands into the line's
// branch: its board records asBuilt.into and says so, its Row on the tracking board keeps the branch (asBuilt.into, the unit.landing mirror) with
// the plain fact "#n landed into `<branch>` …", and the tracking board stays at implementation. A facts.into that differs from the line is written
// with a warning, one naming the default branch records none, with a warning. No unit's Document step, landing or merge moves the tracking board,
// and no unit's landing lands it: the tracking issue's own Document step, landing and merge follow, and its own landed, the branch's merge into the
// default branch, lands it once its impact is reconciled whole, staying at the merge until then. The seeding: a branch cut
// from the feature branch after a unit's landing seeds it, one cut from the default branch does not, the team's seed carries it, and once the
// branch has merged into the default branch the view copies are dropped. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrLanding(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the route line's landing cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-landing"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const git = (cwd, ...a) => { const r = cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "commit.gpgsign=false", "-c", "merge.autoStash=false", ...a], { cwd, encoding: "utf8", windowsHide: true }); if (r.status !== 0) throw new Error(`git ${a.join(" ")}: ${(r.stderr || "").trim()}`); return (r.stdout || "").trim(); };
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), BOARD = sk("plan/scripts/board.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json"), TF = TRK.folder, BR = "feat/issue-55-route";
  const ROUTE = ["sizing", "interview", "research", "architecture", "sub-issues", "implementation", "document", "landing", "merge", "landed"];
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const T = m => `2026-11-21T09:${String(m).padStart(2, "0")}:00Z`;
  const P = d => JSON.parse(rd(path.join(d, "plan.json"))), row = (p, id) => p.rows.find(r => r.id === id) || {};
  const checkOut = (d, root) => { const r = run(CHECK, [d, "--root", root]); return { status: r.status, fails: (r.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | "), route: (r.stdout || "").split(/\r?\n/).filter(l => /STEPS LINE MISMATCH|INTO NOT A BRANCH|BUILT AT A BRANCH MERGE/.test(l)) }; };
  /* the tracking board on the route line at its units' runs: every unit landed into the branch but those in `left` ({ id: state }), each of which
     lands in the case; a landed unit with no board here keeps its merge on its Row */
  const tracking = (left, M0) => {
    const t = copy(TRK); Object.assign(t, { status: "building", asBuilt: null, branch: BR, sized: T(0), impact: null }); t.milestones = (t.milestones || []).filter(m => m.column !== "built");
    t.rows.filter(r => r.unit).forEach(r => { const k = r.unit.issue; r.unit.board = null; r.unit.folder = null; delete r.unit.live; delete r.unit.landing; delete r.unit.tests;
      r.asBuilt = left[r.id] ? { state: left[r.id], summary: left[r.id] === "complete" ? `#${k}'s run: the ${lib.REVIEW} approved; it is not merged yet.` : lib.startedSummary(k) }
        : { state: "landed", summary: `#${k} landed into \`${BR}\` through PR #${k + 20} as ${M0.slice(0, 7)}.`, merge: M0, pr: k + 20, into: BR }; });
    Object.assign(t.wip, { step: "implementation", since: T(1), updated: T(1), steps: ROUTE.slice(), line: { name: "one-branch", into: BR, at: T(0) }, current: Object.keys(left).map(id => id + ".built"), history: { "sub-issues": [{ since: T(0), ended: T(1), endedBy: "sized", to: "implementation" }] },
      stages: [], qa: [], waitingOn: null, resume: null, plan: null, questions: [], research: null, document: null, landing: null, event: { name: "sized", at: T(1) } });
    t.wip.next = lib.nextUnit(t) ? lib.nextUnit(t).id : null; t.wip.detail = "Verification case: the units' runs."; return t; };
  /* a unit's issue board at its Document step, its parts resolved (the worked example's) */
  const unitBoard = (tdir, k, slug) => { const d = path.join(tdir, `${k}-${slug}`), s = copy(EX);
    Object.assign(s, { issue: k, slug: `${k}-${slug}`, folder: `${TF}/${k}-${slug}`, parent: { issue: 55 }, status: "building", asBuilt: { ref: "main", sha: s.baseline.sha, date: s.baseline.date }, sized: T(0) });
    delete s.issueBoards; s.milestones = s.milestones.filter(m => m.column !== "built");
    s.wip = { ...s.wip, step: "document", since: T(2), updated: T(2), current: ["built"], open: [], questions: [], research: null, landing: null, history: {}, waits: [], event: { name: "qa-pass", at: T(2) }, document: { tasks: [{ id: "reconcile-plan", name: "Reconcile the plan and its consequences", state: "current" }] } };
    wr(path.join(d, "plan.json"), JSON.stringify(s, null, 2) + "\n"); wr(path.join(d, "dashboard.html"), rd(PB)); return d; };
  /* a repository: main with origin/main and origin/HEAD, the branch BR from it holding the boards; the root checked out on BR */
  const repo = (name, left, units) => {
    const root = path.join(sc, name), tdir = path.join(root, ...TF.split("/"));
    git(sc, "init", "-q", "-b", "main", root); wr(path.join(root, ".git", "info", "exclude"), "docs/plans/.live/\n");
    wr(path.join(root, "README.md"), "stand-in\n"); wr(path.join(root, "docs", "plans", "README.md"), "The plans.\n"); git(root, "add", "-A"); git(root, "commit", "-q", "-m", "base");
    const base = git(root, "rev-parse", "HEAD"); git(root, "update-ref", "refs/remotes/origin/main", base); git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    git(root, "checkout", "-q", "-b", BR); wr(path.join(root, "u0.txt"), "units landed before\n"); git(root, "add", "u0.txt"); git(root, "commit", "-q", "-m", "the units landed before"); const M0 = git(root, "rev-parse", "HEAD");
    wr(path.join(tdir, "plan.json"), JSON.stringify(tracking(left, M0), null, 2) + "\n"); wr(path.join(tdir, "dashboard.html"), rd(PB));
    const sub = {}; (units || []).forEach(([k, slug]) => { sub[k] = unitBoard(tdir, k, slug); run(EMBED, [sub[k]]); });
    const e = run(EMBED, [tdir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300));
    git(root, "add", "-A"); git(root, "commit", "-q", "-m", "the boards");
    return { root, tdir, sub, M0 };
  };
  /* a merge commit made without a checkout: the tree of `into` with two parents */
  const mergeOf = (root, into, from, msg) => git(root, "commit-tree", `${into}^{tree}`, "-p", into, "-p", from, "-m", msg);
  const sideCommit = (root, from, msg) => git(root, "commit-tree", `${from}^{tree}`, "-p", from, "-m", msg);
  const raise = (B, event, facts, at, folder, extra) => { const q = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: TRK.repo, event, ...(folder ? { folder } : {}), facts }));
    const a = run(APPLY, ["--event", q, "--worktree", B.wt || B.root, "--main", B.main || B.root, "--no-gh", "--at", at, "--json", ...(extra || ["--no-live"])]); return { a, S: parse(a) }; };
  const F47 = `${TF}/47-java-floor`, F62 = `${TF}/62-http-core`;

  guard("every unit, the last included, lands into the line's branch; no unit's Document step, landing or merge moves the tracking board, and no unit's landing lands it", c => {
    const B = repo("rl-one", { "java-floor": "complete", "http-core": "complete" }, [[47, "java-floor"], [62, "http-core"]]);
    const M1 = mergeOf(B.root, BR, sideCommit(B.root, BR, "unit 47"), "Merge unit 47 into the branch"); git(B.root, "update-ref", `refs/heads/${BR}`, M1);
    const l1 = raise(B, "landed", { merge: M1, pr: 101, mergedAt: T(10) }, T(11), F47), u = P(B.sub[47]), t1 = P(B.tdir), r47 = row(t1, "java-floor");
    c.push(["#47's landed: applied, the check passing", l1.a.status === 0 && l1.S.result === "ok" && /^pass/.test(l1.S.check || ""), js([l1.a.status, l1.S.result, l1.S.error, l1.S.check])]);
    c.push(["…its board records asBuilt.into, the line's branch (no facts.into)", u.status === "built" && u.asBuilt.into === BR && u.asBuilt.merge === M1, js([u.status, u.asBuilt.into, u.asBuilt.merge])]);
    c.push(["…its detail, trail and Merged milestone name the branch", u.wip.detail === `Landed into \`${BR}\` in PR #101.` && u.trail.slice(-1)[0].label === `Landed into \`${BR}\` in PR #101, merge ${M1.slice(0, 7)}` && (u.milestones.find(m => m.column === "built") || {}).note === `merged into \`${BR}\` as ${M1.slice(0, 7)}`, js([u.wip.detail, u.trail.slice(-1), u.milestones.find(m => m.column === "built")])]);
    c.push(["…its Row on the tracking board: landed, the branch kept, the plain fact naming it", (r47.asBuilt || {}).state === "landed" && r47.asBuilt.into === BR && r47.asBuilt.summary === `#47 landed into \`${BR}\` through PR #101 as ${M1.slice(0, 7)}.`, js(r47.asBuilt)]);
    c.push(["…the Row's unit.landing mirror carries the branch", js(r47.unit.landing) === js({ pr: 101, merge: M1, into: BR }), js(r47.unit.landing)]);
    c.push(["…the tracking board stays at implementation, building, its detail the chain's with the branch", t1.wip.step === "implementation" && t1.status === "building" && /^\d+ of \d+ units landed into `feat\/issue-55-route`; #62 complete, awaiting its landing\.$/.test(t1.wip.detail || ""), js([t1.wip.step, t1.status, t1.wip.detail])]);
    c.push(["…no warning of its own (the facts named no branch)", !(l1.S.warnings || []).some(w => /INTO/.test(w)), js(l1.S.warnings)]);
    /* #62, the last unit: its own Document step, state boards, landing and merge leave the tracking board as it is */
    const t0 = P(B.tdir), keep = p => js([p.status, p.asBuilt || null, p.wip.step, p.wip.since, p.wip.current, p.wip.detail, p.wip.history, p.wip.document || null, p.trail]);
    const d = raise(B, "document", { tasks: [{ id: "reconcile-plan", state: "done" }, { id: "readme-changelog", state: "current" }] }, T(12), F62);
    const sb = raise(B, "state-boards", {}, T(13), F62), la = raise(B, "landing", { pr: 130 }, T(14), F62), me = raise(B, "merge", { pr: 130 }, T(15), F62), t5 = P(B.tdir);
    c.push(["#62's document, state-boards, landing and merge: applied on its own board", [d, sb, la, me].every(x => x.a.status === 0 && x.S.result === "ok") && P(B.sub[62]).wip.step === "merge", js([d, sb, la, me].map(x => [x.a.status, x.S.result, x.S.error]))]);
    c.push(["…the tracking board's step, visits, detail and trail left as they were: at implementation, building (its mirror of #62's run alone follows)", keep(t5) === keep(t0) && t5.wip.step === "implementation" && t5.status === "building", js([t5.wip.step, t5.status, t5.wip.detail, Object.keys(t5.wip.history), t5.trail.slice(-1)])]);
    const M2 = mergeOf(B.root, BR, sideCommit(B.root, BR, "unit 62"), "Merge unit 62 into the branch"); git(B.root, "update-ref", `refs/heads/${BR}`, M2);
    const ld = raise(B, "landed", { merge: M2, pr: 130, mergedAt: T(16) }, T(17), F62), u62 = P(B.sub[62]), t6 = P(B.tdir);
    c.push(["#62's landed: applied, the check passing", ld.a.status === 0 && ld.S.result === "ok" && /^pass/.test(ld.S.check || ""), js([ld.a.status, ld.S.error, ld.S.check])]);
    c.push(["…#62, the last unit, lands into the line's branch too (no facts.into)", u62.status === "built" && u62.asBuilt.into === BR && u62.wip.detail === `Landed into \`${BR}\` in PR #130.`, js([u62.status, u62.asBuilt.into, u62.wip.detail])]);
    c.push(["…its Row landed into the branch", row(t6, "http-core").asBuilt.state === "landed" && row(t6, "http-core").asBuilt.into === BR, js(row(t6, "http-core").asBuilt)]);
    c.push(["…the tracking board lands nothing: at implementation, building, no asBuilt", t6.status === "building" && t6.wip.step === "implementation" && t6.asBuilt == null && !t6.milestones.some(m => m.column === "built"), js([t6.status, t6.wip.step, t6.asBuilt])]);
    c.push(["…its detail says the tracking issue's own Document step, landing and merge follow", t6.wip.detail === "Every unit landed into `feat/issue-55-route`; its Document step, landing and merge into the default branch follow.", t6.wip.detail]);
    const o = checkOut(B.tdir, B.root);
    c.push(["check.js passes the tracking board, no route-line warning", o.status === 0 && !o.route.length, js([o.fails, o.route])]);
  });

  guard("a last unit that lands into the branch lands nothing; the tracking board's own Document step, landing, merge and landing follow, its landed once the impact is reconciled whole", c => {
    const B = repo("rl-held", { "java-floor": "complete" }, [[47, "java-floor"]]);
    const M1 = mergeOf(B.root, BR, sideCommit(B.root, BR, "unit 47"), "Merge unit 47 into the branch"); git(B.root, "update-ref", `refs/heads/${BR}`, M1);
    const l1 = raise(B, "landed", { merge: M1, pr: 101, mergedAt: T(10), into: BR }, T(11), F47), t1 = P(B.tdir);
    c.push(["#47, the last unit, landed into the branch (facts.into): applied", l1.a.status === 0 && l1.S.result === "ok" && P(B.sub[47]).asBuilt.into === BR, js([l1.a.status, l1.S.error, l1.S.check])]);
    c.push(["…the tracking board lands nothing: at implementation, building, every unit landed", t1.wip.step === "implementation" && t1.status === "building" && lib.countedUnits(t1).every(r => lib.UNIT_LANDED.includes(r.asBuilt.state)), js([t1.wip.step, t1.status])]);
    c.push(["…its detail says what follows", t1.wip.detail === "Every unit landed into `feat/issue-55-route`; its Document step, landing and merge into the default branch follow.", t1.wip.detail]);
    const d = raise(B, "document", { tasks: [{ id: "reconcile-plan", state: "current" }] }, T(12), TF), t2 = P(B.tdir);
    c.push(["the tracking board's own document: its Document step, a fresh task list", d.a.status === 0 && t2.wip.step === "document" && (t2.wip.document.tasks || []).map(x => x.id).join() === "reconcile-plan,document-landing", js([d.S.error, t2.wip.step, t2.wip.document])]);
    const la = raise(B, "landing", { pr: 140 }, T(13), TF), me = raise(B, "merge", { pr: 140 }, T(14), TF), t3 = P(B.tdir);
    c.push(["…its own landing and merge, every unit landed: applied", la.a.status === 0 && me.a.status === 0 && t3.wip.step === "merge" && t3.status === "building", js([la.S.refused, la.S.error, me.S.refused, me.S.error, t3.wip.step])]);
    const M2 = mergeOf(B.root, "main", BR, "Merge the branch into the default branch");
    /* the impact not yet reconciled whole: its own landed records the merge and stays at the merge */
    const pu = P(B.tdir); pu.impact = { basis: "plan", changes: [] }; wr(path.join(B.tdir, "plan.json"), JSON.stringify(pu, null, 2) + "\n"); run(EMBED, [B.tdir]);
    const l0 = raise(B, "landed", { merge: M2, pr: 140, mergedAt: T(15) }, T(16), TF), t0 = P(B.tdir);
    c.push(["…its own landed, the impact not reconciled whole: the merge recorded, not built, at the merge", l0.a.status === 0 && t0.status === "building" && t0.wip.step === "merge" && (t0.asBuilt || {}).merge === M2 && (l0.S.why || []).some(x => /reconciled whole/.test(x)), js([l0.S.error, l0.S.why, t0.status, t0.wip.step, t0.asBuilt])]);
    const pr2 = P(B.tdir); pr2.impact.basis = "as-built"; wr(path.join(B.tdir, "plan.json"), JSON.stringify(pr2, null, 2) + "\n"); run(EMBED, [B.tdir]);
    const ld = raise(B, "landed", { merge: M2, pr: 140, mergedAt: T(15) }, T(17), TF), t4 = P(B.tdir);
    c.push(["…raised again once reconciled: built at the merge into the default branch", ld.a.status === 0 && t4.status === "built" && t4.wip.step === "landed" && t4.asBuilt.merge === M2, js([ld.S.error, ld.S.check, t4.status, t4.wip.step, t4.asBuilt])]);
    const o = checkOut(B.tdir, B.root);
    c.push(["check.js passes, no route-line warning", o.status === 0 && !o.route.length, js([o.fails, o.route])]);
    const bad = P(B.tdir); bad.asBuilt.merge = M1; wr(path.join(B.tdir, "plan.json"), JSON.stringify(bad, null, 2) + "\n"); run(EMBED, [B.tdir]); const ob = checkOut(B.tdir, B.root);
    c.push(["check.js warns on a route-line board built at a unit's merge into the branch", ob.route.some(l => /^warn\s+BUILT AT A BRANCH MERGE/.test(l)), js(ob.route)]);
  });

  guard("unit-landed: a unit with no board lands into the line's branch; a facts.into off the line warns, one naming the default branch records none", c => {
    const B = repo("rl-boardless", { "java-floor": "complete", "http-core": "complete", "test-support": "complete" }, []);
    const vT = path.join(B.root, "docs", "plans", ".live", "view", ...TF.split("/").slice(2));
    const ul = (unit, extra, at) => raise(B, "unit-landed", { tracking: TF, unit, merge: sideCommit(B.root, BR, `unit ${unit}`), pr: unit + 90, mergedAt: at, ...(extra || {}) }, at, null, ["--view", "--no-live"]);
    const a = ul(47, null, T(20)), v1 = P(vT), r1 = row(v1, "java-floor");
    c.push(["#47 by unit-landed (--view): landed into the line's branch on the view copy", a.a.status === 0 && a.S.result === "ok" && r1.asBuilt.state === "landed" && r1.asBuilt.into === BR && new RegExp(`^#47 landed into \`${BR.replace(/\//g, "\\/")}\` through PR #137 as [0-9a-f]{7}\\.$`).test(r1.asBuilt.summary), js([a.a.status, a.S.error, r1.asBuilt])]);
    const b = ul(62, { into: "feat/other" }, T(21)), r2 = row(P(vT), "http-core");
    c.push(["#62 with facts.into off the line: written as the facts give it, with a warning", b.a.status === 0 && r2.asBuilt.into === "feat/other" && (b.S.warnings || []).some(w => /^INTO OFF THE LINE: facts\.into feat\/other is not feat\/issue-55-route/.test(w)), js([b.S.error, r2.asBuilt, b.S.warnings])]);
    const d = raise(B, "unit-landed", { tracking: TF, unit: 63, merge: sideCommit(B.root, "main", "unit 63"), pr: 153, mergedAt: T(22), into: "main" }, T(22), null, ["--view", "--no-live"]), r3 = row(P(vT), "test-support");
    c.push(["#63, the last, with facts.into the default branch: no branch recorded, with a warning (the last unit lands into the branch too)", d.a.status === 0 && r3.asBuilt.state === "landed" && r3.asBuilt.into === undefined && (d.S.warnings || []).some(w => /^INTO THE DEFAULT BRANCH: facts\.into names main/.test(w)), js([d.S.error, r3.asBuilt, d.S.warnings])]);
    c.push(["…and the tracking board lands nothing", P(vT).status !== "built" && P(vT).wip.step !== "landed", js([P(vT).status, P(vT).wip.step])]);
    const B2 = repo("rl-boardless-2", { "java-floor": "complete", "http-core": "complete" }, []), vT2 = path.join(B2.root, "docs", "plans", ".live", "view", ...TF.split("/").slice(2));
    const e = raise(B2, "unit-landed", { tracking: TF, unit: 47, merge: sideCommit(B2.root, "main", "unit 47"), pr: 137, mergedAt: T(23), into: "main" }, T(23), null, ["--view", "--no-live"]), r4 = row(P(vT2), "java-floor");
    c.push(["a unit not the last with facts.into the default branch: no branch recorded, with a warning", e.a.status === 0 && r4.asBuilt.into === undefined && (e.S.warnings || []).some(w => /^INTO THE DEFAULT BRANCH: facts\.into names main/.test(w)), js([e.S.error, r4.asBuilt, e.S.warnings])]);
  });

  guard("the seeding: a branch cut from the feature branch after a unit's landing seeds it, one cut from the default branch does not, the team's seed carries it, and after the final merge the copies are dropped", c => {
    const B = repo("rl-seed", { "java-floor": "complete", "http-core": "in-progress" }, [[47, "java-floor"]]);
    /* the main checkout on the default branch; the branch's checkout a worktree */
    git(B.root, "checkout", "-q", "main"); const W1 = path.join(sc, "rl-seed-branch"); git(B.root, "worktree", "add", "-q", W1, BR);
    /* the merges made with commit-tree and update-ref, each checkout brought to its branch with reset --hard (no merge machinery) */
    git(W1, "checkout", "-q", "-b", "unit-47"); wr(path.join(W1, "u47.txt"), "unit 47\n"); git(W1, "add", "u47.txt"); git(W1, "commit", "-q", "-m", "unit 47"); git(W1, "checkout", "-q", BR);
    const M1 = git(W1, "commit-tree", "unit-47^{tree}", "-p", BR, "-p", "unit-47", "-m", "Merge unit 47 into the branch"); git(W1, "update-ref", `refs/heads/${BR}`, M1); git(W1, "reset", "-q", "--hard");
    const V = { root: B.root, wt: W1, main: B.root };
    const l = raise(V, "landed", { merge: M1, pr: 101, mergedAt: T(30) }, T(31), F47, ["--view", "--no-live"]);
    const view = path.join(B.root, "docs", "plans", ".live", "view", ...TF.split("/").slice(2)), vp = fs.existsSync(path.join(view, "plan.json")) ? P(view) : null;
    c.push(["#47's landed with --view: the view copies in the main checkout, the unit landed into the branch", l.a.status === 0 && !!vp && row(vp, "java-floor").asBuilt.into === BR && fs.existsSync(path.join(view, "47-java-floor", "plan.json")), js([l.a.status, l.S.result, l.S.error, l.S.check])]);
    const W2 = path.join(sc, "rl-seed-from-branch"); git(B.root, "worktree", "add", "-q", "-b", "unit-62-run", W2, BR);
    const s2 = raise({ root: B.root, wt: W2, main: B.root }, "seed", {}, T(32), null, ["--no-live"]), t2 = P(path.join(W2, ...TF.split("/")));
    c.push(["a branch cut from the feature branch after the merge: the team's seed carries #47 landed into the branch", s2.a.status === 0 && s2.S.result === "ok" && (s2.S.seeded || []).includes(TF) && row(t2, "java-floor").asBuilt.into === BR && P(path.join(W2, ...F47.split("/"))).asBuilt.into === BR, js([s2.S.result, s2.S.seeded, s2.S.error, row(t2, "java-floor").asBuilt])]);
    const W3 = path.join(sc, "rl-seed-from-main"); git(B.root, "worktree", "add", "-q", "-b", "other-run", W3, "main");
    fs.mkdirSync(path.join(W3, "docs", "plans"), { recursive: true });
    const s3 = raise({ root: B.root, wt: W3, main: B.root }, "seed", {}, T(33), null, ["--no-live"]);
    c.push(["a branch cut from the default branch: nothing seeded (the unit's merge is not in its history)", s3.a.status === 0 && s3.S.result === "nothing" && !fs.existsSync(path.join(W3, ...TF.split("/"), "plan.json")), js([s3.S.result, s3.S.seeded, s3.S.error])]);
    /* the seeded boards committed on the branch, the branch merged into the default branch: the main checkout's boards as fresh as the copies */
    git(W2, "add", "-A"); git(W2, "commit", "-q", "-m", "the seeded boards"); git(W1, "update-ref", `refs/heads/${BR}`, git(W2, "rev-parse", "HEAD")); git(W1, "reset", "-q", "--hard");
    const M2 = git(B.root, "commit-tree", `${BR}^{tree}`, "-p", "main", "-p", BR, "-m", "Merge the branch into the default branch"); git(B.root, "update-ref", "refs/heads/main", M2); git(B.root, "reset", "-q", "--hard");
    const lv = run(BOARD, ["--live", "--no-gh", "--root", B.root]);
    c.push(["after the final merge, board.js --live drops the view copies, no fresher than the boards the merge brought", lv.status === 0 && !fs.existsSync(path.join(view, "plan.json")) && !fs.existsSync(path.join(view, "47-java-floor", "plan.json")), js([lv.status, (lv.stdout + lv.stderr).slice(-300)])]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-landing");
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
