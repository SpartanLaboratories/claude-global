// The cases of the route line on a tracking board (plan/RULES.md §3, "The units' own runs"; §4, the steps-line row), run by verify-templates.js (it
// passes its helpers in), or on its own with no browser: node verify/cases-prp-wr-line.js [--out <dir>]. The team-raised steps-line puts a tracking
// board on the line sizing · interview · research · architecture · sub-issues · implementation · document · landing · merge · landed and records
// wip.line; the step stays where the line has it, the plan's Document step moves to sub-issues, a stop's resume alike; the history is kept, a
// visit the move ends frozen as any step's; one trail entry and one corrections entry; raised again, a duplicate. It is refused, nothing written
// (exit 3), on an issue board, a landed board, an unknown line, with no branch, the default branch, a line chosen already, or a unit landed on the
// default branch. On the line the architecture's sign-off, plan-accepted and branch-cut go to sub-issues; the plan's Document tasks are recorded
// there and frozen into its visit at the first unit's start, which clears them; the tracking board's own landing and merge before its last unit,
// and a landed while it is planned, are refused. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrLine(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the route line's cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-line"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const TRK = J("verify/fixtures/tracking.plan.json"), LIVE = J("verify/fixtures/live-issue.plan.json"), F0 = TRK.folder, BR = "feat/issue-55-route";
  const ROUTE = ["sizing", "interview", "research", "architecture", "sub-issues", "implementation", "document", "landing", "merge", "landed"];
  const STD = ["sizing", "interview", "research", "architecture", "document", "landing", "merge", "sub-issues", "implementation", "landed"];
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const T = m => `2026-11-20T08:${String(m).padStart(2, "0")}:00Z`;
  const nOf = Object.fromEntries(TRK.rows.filter(r => r.unit).map(r => [r.unit.issue, r.unit.n]));
  /* a tracking board on the standard line at the step given: its units written, filed (filed) or not, none started; status planned */
  const board = (step, over, filed) => { const p = copy(TRK); p.rows.forEach(r => { if (r.unit) { const k = r.unit.issue; r.unit.board = null; r.unit.folder = null; delete r.unit.live; delete r.unit.landing; delete r.unit.tests;
      if (filed) r.asBuilt = { state: "pending", summary: `Filed as #${k}; its run has not started.` }; else { r.unit.issue = null; r.unit.blockedBy = (r.unit.blockedBy || []).map(i => ({ unit: nOf[i] })); r.asBuilt = { state: "pending", summary: "Not filed yet." }; } } });
    Object.assign(p, { status: "planned", asBuilt: null, sized: T(0), branch: BR }); p.milestones = (p.milestones || []).filter(m => m.column !== "built"); if (p.impact) { p.impact.basis = "plan"; delete p.impact.changes; }
    Object.assign(p.wip, { step, since: T(1), updated: T(1), current: step === "architecture" ? ["considered"] : step === "document" ? ["built"] : [], next: null, landing: null, stages: [], steps: STD.slice(), history: {}, qa: [], waitingOn: null, resume: null, plan: null, questions: [], research: null, document: null, event: { name: step === "architecture" ? "researched" : "architecture-signed-off", at: T(1) }, ...(over || {}) });
    if (p.wip.step === "sub-issues" && !(over || {}).current) p.wip.current = lib.filingGlow(p, "sub-issues");
    p.wip.next = lib.nextUnit(p) ? lib.nextUnit(p).id : null; return p; };
  /* a tree holding the board, a git repository where `repo` (git needs a real one for the foundation's seeding and the placing of merges) */
  const tree = (p, repo, folder) => { const root = path.join(sc, `t-${++n}`), dir = path.join(root, ...(folder || F0).split("/"));
    if (repo) { if (git(sc, "init", "-q", "-b", "main", root).status !== 0) throw new Error("git init failed"); } else fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
    wr(path.join(root, ".git", "info", "exclude"), "docs/plans/.live/\n");
    wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB)); const e = run(EMBED, [dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300)); return { root, dir }; };
  const raise = (B, event, facts, at, folder, extra) => { const q = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: TRK.repo, event, folder: folder || F0, facts }));
    const a = run(APPLY, ["--event", q, "--worktree", B.root, "--no-gh", "--no-live", "--at", at, "--json", ...(extra || [])]); return { a, S: parse(a) }; };
  const P = B => JSON.parse(rd(path.join(B.dir, "plan.json"))), bytes = B => rd(path.join(B.dir, "plan.json"));
  const line = at => ({ name: "one-branch", into: BR, at });
  const checkOut = B => { const r = run(CHECK, [B.dir, "--root", B.root]); return { status: r.status, out: r.stdout || "", fails: (r.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | "), mis: (r.stdout || "").split(/\r?\n/).filter(l => /STEPS LINE MISMATCH|INTO NOT A BRANCH|BUILT AT A BRANCH MERGE/.test(l)) }; };
  const refused = (R, re) => R.a.status === 3 && R.S.result === "refused" && re.test(R.S.refused || "");

  guard("steps-line at the architecture: the line, wip.line, the trail and corrections entries; raised again, a duplicate", c => {
    const B = tree(board("architecture")), p0 = P(B), s = raise(B, "steps-line", { line: "one-branch" }, T(5)), p = P(B);
    c.push(["applied, exit 0", s.a.status === 0 && s.S.result === "ok", js([s.a.status, s.S.result, s.S.refused, s.S.error])]);
    c.push(["…wip.steps the route line, wip.line { one-branch, the board's branch, the event's time }", js(p.wip.steps) === js(ROUTE) && js(p.wip.line) === js(line(T(5))), js([p.wip.steps, p.wip.line])]);
    c.push(["…the step, its start and the history as they were; no wip.event of its own", p.wip.step === "architecture" && p.wip.since === p0.wip.since && js(p.wip.history) === js(p0.wip.history) && js(p.wip.event) === js(p0.wip.event), js([p.wip.step, p.wip.since, p.wip.event])]);
    const corr = ((p.notes || {}).corrections || []).slice(-1)[0] || {};
    c.push(["…one notes.corrections entry naming the line it had and the line it has", ((p.notes || {}).corrections || []).length === ((p0.notes || {}).corrections || []).length + 1 && js(corr.line) === js({ from: STD, to: ROUTE }) && /route line/.test(corr.what || ""), js(corr)]);
    c.push(["…one trail entry, in the step's column", p.trail.length === p0.trail.length + 1 && /^The route line: each unit lands into `feat\/issue-55-route`/.test(p.trail.slice(-1)[0].label) && p.trail.slice(-1)[0].column === "considered", js(p.trail.slice(-1))]);
    c.push(["…the detail says what follows", /each lands into `feat\/issue-55-route`, and the tracking issue's own landing, after the last of them, merges/.test(p.wip.detail || ""), p.wip.detail]);
    const o = checkOut(B);
    c.push(["check.js passes, no route-line warning", o.status === 0 && !o.mis.length, js([o.fails, o.mis])]);
    c.push(["lib.js oneBranch() and lineInto() read it", lib.oneBranch(p) && lib.lineInto(p) === BR && !lib.oneBranch(p0), js([lib.oneBranch(p), lib.lineInto(p)])]);
    const before = bytes(B), d = raise(B, "steps-line", { line: "one-branch" }, T(6));
    c.push(["raised again on the same line: a duplicate, nothing written", d.a.status === 0 && d.S.result === "duplicate" && bytes(B) === before, js([d.a.status, d.S.result, d.S.applied])]);
    const x = raise(B, "steps-line", { line: "one-branch", into: "feat/another" }, T(7));
    c.push(["raised again into another branch: refused, nothing written (a line is chosen once)", refused(x, /chosen once/) && bytes(B) === before, js([x.a.status, x.S.result, x.S.refused])]);
  });

  guard("steps-line at the plan's Document step, at sub-issues, at the units' runs and halted: the step mapped, the history kept", c => {
    const tasks = { tasks: [{ id: "reconcile-plan", name: "Reconcile the plan and its consequences", state: "done", finished: T(2) }, { id: "document-landing", name: "Document landing", state: "current", started: T(3) }] };
    const D = tree(board("document", { document: tasks })), d0 = P(D), sd = raise(D, "steps-line", { line: "one-branch" }, T(8)), pd = P(D);
    const V = ((pd.wip.history || {}).document || [])[0] || {};
    c.push(["at document, before any unit: moved to sub-issues at the event's time", sd.a.status === 0 && pd.wip.step === "sub-issues" && pd.wip.since === T(8), js([sd.S.result, sd.S.error, pd.wip.step, pd.wip.since])]);
    c.push(["…the Document visit the move ends frozen as any step's (since kept, ended by steps-line), nothing else in the history", Object.keys(pd.wip.history).join() === "document" && V.since === d0.wip.since && V.ended === T(8) && V.endedBy === "steps-line" && V.to === "sub-issues" && js(V.document) === js(d0.wip.document), js(V)]);
    c.push(["…the plan's tasks kept on wip.document, the sub-issues step's", js(pd.wip.document) === js(d0.wip.document), js(pd.wip.document)]);
    c.push(["…the glow the filing's: each unit row not filed", js(pd.wip.current) === js(lib.filingGlow(pd, "sub-issues")) && pd.wip.current.length > 0, js(pd.wip.current)]);
    const od = checkOut(D);
    c.push(["…check.js passes", od.status === 0 && !od.mis.length, js([od.fails, od.mis])]);
    const S = tree(board("sub-issues", { history: { document: [{ since: T(1), ended: T(2), endedBy: "document", to: "sub-issues" }] }, current: [] }, true)), s0 = P(S), ss = raise(S, "steps-line", { line: "one-branch" }, T(9)), ps = P(S);
    c.push(["at sub-issues: the step, its start and the history byte for byte", ss.a.status === 0 && ps.wip.step === "sub-issues" && ps.wip.since === s0.wip.since && js(ps.wip.history) === js(s0.wip.history), js([ss.S.error, ps.wip.step, ps.wip.history])]);
    const imp = board("implementation", { history: { "sub-issues": [{ since: T(1), ended: T(2), endedBy: "sized", to: "implementation" }] }, current: ["java-floor.built"] }, true); imp.status = "building";
    const I = tree(imp), i0 = P(I), si = raise(I, "steps-line", { line: "one-branch" }, T(10)), pi = P(I);
    c.push(["at implementation, a unit in progress: the step and history kept, the glow kept", si.a.status === 0 && pi.wip.step === "implementation" && js(pi.wip.history) === js(i0.wip.history) && js(pi.wip.current) === js(i0.wip.current), js([si.S.error, pi.wip.step, pi.wip.current])]);
    c.push(["…the detail the chain's, with the branch", /^0 of \d+ units landed into `feat\/issue-55-route`/.test(pi.wip.detail || ""), pi.wip.detail]);
    const oi = checkOut(I);
    c.push(["…check.js passes", oi.status === 0 && !oi.mis.length, js([oi.fails, oi.mis])]);
    const H = tree(board("halted", { resume: "document", waitingOn: "Verification case: an answer.", history: { document: [{ since: T(1), ended: T(2), endedBy: "halted", to: "halted", held: true }] }, waits: [{ step: "document", since: T(2), ended: null, by: "halted" }], current: ["built"], event: { name: "halted", at: T(2) } }));
    const h0 = P(H), sh = raise(H, "steps-line", { line: "one-branch" }, T(11)), ph = P(H);
    c.push(["halted at document: still halted, the resume mapped to sub-issues", sh.a.status === 0 && ph.wip.step === "halted" && ph.wip.resume === "sub-issues" && ph.wip.waitingOn === h0.wip.waitingOn, js([sh.S.error, ph.wip.step, ph.wip.resume])]);
    c.push(["…no visit ended, the waits as they were", js(ph.wip.history) === js(h0.wip.history) && js(ph.wip.waits) === js(h0.wip.waits), js([ph.wip.history, ph.wip.waits])]);
    c.push(["…the glow the filing's, held still for the step it resumes", js(ph.wip.current) === js(lib.filingGlow(ph, "sub-issues")), js(ph.wip.current)]);
    const oh = checkOut(H);
    c.push(["…check.js passes", oh.status === 0 && !oh.mis.length, js([oh.fails, oh.mis])]);
  });

  guard("steps-line refused, nothing written (exit 3): an issue board, a landed board, an unknown line, no branch, the default branch, a unit landed on the default branch", c => {
    const L = copy(LIVE), IB = tree(L, false, LIVE.folder), ib0 = bytes(IB), r1 = raise(IB, "steps-line", { line: "one-branch", into: BR }, T(12), LIVE.folder);
    c.push(["an issue board", refused(r1, /issue board/) && bytes(IB) === ib0, js([r1.a.status, r1.S.result, r1.S.refused, r1.S.error])]);
    const built = board("landed", { current: [] }, true); Object.assign(built, { status: "built", asBuilt: { sha: "1e27071", merge: "1e27071", date: "2026-11-19", pr: 90 } }); built.rows.forEach(r => { if (r.unit) r.asBuilt = { state: "landed", summary: `#${r.unit.issue} landed.`, merge: "1e27071" }; });
    const BB = tree(built), bb0 = bytes(BB), r2 = raise(BB, "steps-line", { line: "one-branch" }, T(13));
    c.push(["a landed board", refused(r2, /landed/) && bytes(BB) === bb0, js([r2.a.status, r2.S.result, r2.S.refused, r2.S.error])]);
    const U = tree(board("architecture")), u0 = bytes(U), r3 = raise(U, "steps-line", { line: "two-branch" }, T(14));
    c.push(["an unknown line", refused(r3, /no steps line/) && bytes(U) === u0, js([r3.a.status, r3.S.result, r3.S.refused])]);
    const nb = board("architecture"); nb.branch = null; const N = tree(nb), n0 = bytes(N), r4 = raise(N, "steps-line", { line: "one-branch" }, T(15));
    c.push(["no branch (none on the board, none in the facts)", refused(r4, /names no branch/) && bytes(N) === n0, js([r4.a.status, r4.S.result, r4.S.refused])]);
    const r4b = raise(N, "steps-line", { line: "one-branch", into: "two words" }, T(15));
    c.push(["a branch that is no branch name", refused(r4b, /no branch name/) && bytes(N) === n0, js([r4b.a.status, r4b.S.refused])]);
    /* a git stand-in: main with a unit's merge on it, origin/main and origin/HEAD naming it */
    const imp = board("implementation", { current: [] }, true); imp.status = "building";
    const G = tree(imp, true), g = (...a) => { const r = git(G.root, ...a); if (r.status !== 0) throw new Error(`git ${a.join(" ")}: ${r.stderr}`); return (r.stdout || "").trim(); };
    wr(path.join(G.root, "README.md"), "stand-in\n"); g("add", "README.md"); g("commit", "-q", "-m", "base"); g("checkout", "-q", "-b", "unit-61"); wr(path.join(G.root, "u61.txt"), "unit 61\n"); g("add", "u61.txt"); g("commit", "-q", "-m", "unit 61");
    g("checkout", "-q", "main"); g("merge", "-q", "--no-ff", "-m", "Merge unit 61", "unit-61"); const M = g("rev-parse", "HEAD"); g("update-ref", "refs/remotes/origin/main", M); g("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    const pg = P(G), row = pg.rows.find(r => r.id === "build-logic"); row.asBuilt = { state: "landed", summary: "#61 landed through PR #89 as " + M.slice(0, 7) + ".", merge: M, pr: 89 }; pg.wip.next = lib.nextUnit(pg) ? lib.nextUnit(pg).id : null;
    wr(path.join(G.dir, "plan.json"), JSON.stringify(pg, null, 2) + "\n"); run(EMBED, [G.dir]);
    const g0 = bytes(G), r5 = raise(G, "steps-line", { line: "one-branch" }, T(16));
    c.push(["a unit landed on the default branch (its merge in origin/main)", refused(r5, /#61 landed on the default branch/) && bytes(G) === g0, js([r5.a.status, r5.S.result, r5.S.refused, r5.S.error])]);
    const r6 = raise(G, "steps-line", { line: "one-branch", into: "main" }, T(17));
    c.push(["into the default branch", refused(r6, /is the default branch/) && bytes(G) === g0, js([r6.a.status, r6.S.refused])]);
    const pl = P(U); pl.wip.landing = { pr: 12, merge: "abc1234" }; wr(path.join(U.dir, "plan.json"), JSON.stringify(pl, null, 2) + "\n"); run(EMBED, [U.dir]); const u1 = bytes(U), r7 = raise(U, "steps-line", { line: "one-branch" }, T(18));
    c.push(["a plan merge on record", refused(r7, /plan's merge/) && bytes(U) === u1, js([r7.a.status, r7.S.refused])]);
  });

  guard("on the line: the architecture's sign-off, plan-accepted and branch-cut go to sub-issues; the plan's Document tasks are recorded there", c => {
    const A = tree(board("architecture")); raise(A, "steps-line", { line: "one-branch" }, T(20));
    const so = raise(A, "architecture-signed-off", {}, T(21)), pa = P(A);
    c.push(["architecture-signed-off: sub-issues, the filing's glow, the detail naming the branch", so.a.status === 0 && pa.wip.step === "sub-issues" && js(pa.wip.current) === js(lib.filingGlow(pa, "sub-issues")) && /filed as sub-issues next; each lands into `feat\/issue-55-route`/.test(pa.wip.detail || ""), js([so.S.error, so.S.check, pa.wip.step, pa.wip.detail])]);
    c.push(["…the check passes", /^pass/.test(so.S.check || ""), so.S.check]);
    const B2 = tree(board("architecture")); raise(B2, "steps-line", { line: "one-branch" }, T(20));
    const ac = raise(B2, "plan-accepted", {}, T(22)), pb = P(B2);
    c.push(["plan-accepted at the architecture: sub-issues, never the plan's Document step", ac.a.status === 0 && pb.wip.step === "sub-issues" && /filed as sub-issues next/.test(pb.wip.detail || ""), js([ac.S.error, ac.S.check, pb.wip.step, pb.wip.detail])]);
    const bc = raise(B2, "branch-cut", { branch: BR, stages: [{ id: "u1", name: "Unit 1" }] }, T(23)), pc = P(B2);
    c.push(["branch-cut: still sub-issues, the branch recorded", bc.a.status === 0 && pc.wip.step === "sub-issues" && pc.branch === BR, js([bc.S.error, pc.wip.step, pc.branch])]);
    const dc = raise(B2, "document", { tasks: [{ id: "reconcile-plan", state: "done" }, { id: "readme-changelog", state: "current" }] }, T(24)), pd = P(B2);
    c.push(["document before the units: the step stays at sub-issues, the tasks recorded", dc.a.status === 0 && pd.wip.step === "sub-issues" && (pd.wip.document.tasks || []).map(t => `${t.id}:${t.state}`).join() === "reconcile-plan:done,readme-changelog:current,document-landing:todo", js([dc.S.error, pd.wip.step, pd.wip.document])]);
    c.push(["…said as the plan's documents, in the sub-issues step's column; no Document visit", /^The plan's documents on `feat\/issue-55-route`: 1 of 3 stages done; README and CHANGELOG current\.$/.test(pd.wip.detail || "") && pd.trail.slice(-1)[0].column === "considered" && /^The plan's documents: /.test(pd.trail.slice(-1)[0].label) && !(pd.wip.history.document || []).length, js([pd.wip.detail, pd.trail.slice(-1)])]);
    const sb = raise(B2, "state-boards", {}, T(25)), pe = P(B2);
    c.push(["state-boards before the units: its task current, the step still sub-issues", sb.a.status === 0 && pe.wip.step === "sub-issues" && (pe.wip.document.tasks || []).some(t => t.id === "state-boards" && t.state === "current"), js([sb.S.error, pe.wip.step, pe.wip.document])]);
    const oc = checkOut(B2);
    c.push(["check.js passes", oc.status === 0 && !oc.mis.length, js([oc.fails, oc.mis])]);
    const ld = raise(B2, "landed", { merge: "abc1234", pr: 12 }, T(26));
    c.push(["landed while planned: refused, exit 3 (no plan merge on this line)", refused(ld, /route line/) && P(B2).status === "planned", js([ld.a.status, ld.S.result, ld.S.refused, ld.S.error])]);
  });

  guard("on the line: the first unit's start freezes the plan's tasks into the sub-issues visit and clears them; the board's own landing and merge before the last unit refused", c => {
    const B = tree(board("architecture"), true); raise(B, "steps-line", { line: "one-branch" }, T(30)); raise(B, "plan-accepted", {}, T(31));
    raise(B, "document", { tasks: [{ id: "reconcile-plan", state: "done" }, { id: "document-landing", state: "done" }] }, T(32));
    const units = P(B).rows.filter(r => r.unit), fi = raise(B, "sub-issues-filed", { units: units.map(r => ({ unit: r.id, issue: TRK.rows.find(x => x.id === r.id).unit.issue })), final: true }, T(33)), pf = P(B);
    c.push(["sub-issues-filed: every unit filed, still sub-issues, the tasks kept", fi.a.status === 0 && pf.wip.step === "sub-issues" && pf.rows.filter(r => r.unit).every(r => Number.isInteger(r.unit.issue)) && (pf.wip.document.tasks || []).length === 2, js([fi.S.error, fi.S.check, pf.wip.step])]);
    c.push(["…its detail names the branch", /each to land into `feat\/issue-55-route`/.test(pf.wip.detail || ""), pf.wip.detail]);
    const first = pf.rows.find(r => r.id === pf.wip.next), sub = `${F0}/${first.unit.issue}-${first.id}`;
    const sz = raise(B, "sized", { step: "plan", baseline: "abc1234" }, T(34), sub), ps = P(B), V = (ps.wip.history["sub-issues"] || []).slice(-1)[0] || {};
    c.push(["the first unit's sized: the tracking board at implementation", sz.a.status === 0 && ps.wip.step === "implementation" && ps.status === "building", js([sz.a.status, sz.S.result, sz.S.error, sz.S.check, ps.wip.step])]);
    c.push(["…the sub-issues visit holds the plan's Document tasks, and wip.document is cleared", V.endedBy === "sized" && js((V.document || {}).tasks) === js(pf.wip.document.tasks) && ps.wip.document == null, js([V, ps.wip.document])]);
    c.push(["…no Document visit, no landing or merge visit", !(ps.wip.history.document || []).length && !(ps.wip.history.landing || []).length && !(ps.wip.history.merge || []).length, js(Object.keys(ps.wip.history))]);
    const o = checkOut(B);
    c.push(["…check.js passes", o.status === 0 && !o.mis.length, js([o.fails, o.mis])]);
    const b0 = bytes(B), la = raise(B, "landing", { pr: 120 }, T(35)), me = raise(B, "merge", { pr: 120 }, T(36));
    c.push(["the tracking board's own landing before its last unit: refused, exit 3, nothing written", refused(la, /lands once, after its last unit/) && bytes(B) === b0, js([la.a.status, la.S.result, la.S.refused, la.S.error])]);
    c.push(["…and its merge", refused(me, /lands once, after its last unit/) && bytes(B) === b0, js([me.a.status, me.S.refused])]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-line");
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
