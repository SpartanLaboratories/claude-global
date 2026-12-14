// The cases of a unit that is itself a tracking issue (plan/RULES.md §3, "A unit that is itself a tracking issue"; §4, the sized, landed,
// sub-issues-filed and backfill-start rows), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-wr-tracking-unit.js [--out <dir>]. Such a unit is started at its planning run's sizing like every unit; once its plan has
// landed, and while none of its own units has started, its Row on its parent reads pending again, out of wip.current, its summary the plan's
// landing and then its units as they are filed; its plan's merge never lands it; when its first own unit's run starts the standing rule reaches
// two levels up and the Row reads in progress with "#n's first unit, #m, has started; #n lands with its last unit."; a board left otherwise
// catches up at its tracking board's next event, and check.js warns (UNIT SUMMARY STALE) until it does. Each group returns [title, cases], a case
// [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrTrackingUnit(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the tracking unit's cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-tracking-unit"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), FILL = sk("plan/scripts/fill.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const TRK = J("verify/fixtures/tracking.plan.json"), TF = TRK.folder, CF = `${TF}/64-url-policy`;
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const T = m => `2026-11-20T${String(8 + Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00Z`;
  const P = d => JSON.parse(rd(path.join(d, "plan.json"))), put = (d, p) => { wr(path.join(d, "plan.json"), JSON.stringify(p, null, 2) + "\n"); run(EMBED, [d]); };
  const row = (p, id) => (p.rows || []).find(r => r && r.id === id) || {}, sum = (p, id) => String((row(p, id).asBuilt || {}).summary || "");
  const inCur = (p, id) => lib.unitInRun((p.wip || {}).current, id);
  const checkOut = d => run(CHECK, [d]), fails = o => (o.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | ");
  const stale = (o, id) => (o.stdout || "").split(/\r?\n/).filter(l => /^warn/.test(l) && /UNIT SUMMARY STALE/.test(l) && l.includes(id));
  const raise = (main, req, at) => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: TRK.repo, ...req }));
    const a = run(APPLY, ["--event", q, "--worktree", main, "--main", main, "--no-gh", "--no-live", "--at", at, "--json"]); return { a, S: parse(a) }; };
  const FILED64 = "Filed as #64; its run has not started. It starts once #62 has landed.";
  const STARTED = k => `#${k}'s run has started; it is not merged yet.`;
  /* the parent tracking board #55 of the fixture in a fresh repository: #64 (url-policy) filed and pending, the unit to start as a tracking issue */
  const parentRepo = name => {
    const main = path.join(sc, name), tdir = path.join(main, ...TF.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const t = copy(TRK); row(t, "url-policy").asBuilt = { state: "pending", summary: FILED64 };
    wr(path.join(tdir, "plan.json"), JSON.stringify(t, null, 2) + "\n"); wr(path.join(tdir, "dashboard.html"), rd(PB)); run(EMBED, [tdir]);
    return { main, tdir, cdir: path.join(main, ...CF.split("/")) };
  };
  /* #64's own two units, as its architecture writes them (a fill), not filed yet */
  const base = row(TRK, "http-core");
  const unitRow = (id, k, name) => ({ ...copy(base), id, name, unit: { n: k, slug: id, issue: null, blockedBy: k > 1 ? [{ unit: 1 }] : [], versions: "none", branch: null, folder: null, board: null }, asBuilt: { state: "pending", summary: `Not filed yet: unit ${k} of #64.` } });
  /* #64's planning run up to its plan's merge: sized at its architecture, its units written, signed off, its plan landed in PR #80 */
  const toPlanLanded = B => {
    const steps = [];
    steps.push(["sized", raise(B.main, { event: "sized", folder: CF, facts: { step: "architecture", baseline: "abc1234", grade: 4 } }, T(0))]);
    const f = wr(path.join(sc, `fields-${++n}.json`), js({ rows: [unitRow("policy-core", 1, "The URL policy core"), unitRow("policy-docs", 2, "The URL policy's documents")] }));
    const fl = run(FILL, [B.cdir, "--fields", f, "--root", B.main]); steps.push(["fill", { a: fl, S: { result: fl.status === 0 ? "ok" : "failed", error: (fl.stdout + fl.stderr).slice(-300) } }]);
    steps.push(["architecture-signed-off", raise(B.main, { event: "architecture-signed-off", folder: CF, facts: {} }, T(10))]);
    steps.push(["landed (the plan's merge)", raise(B.main, { event: "landed", folder: CF, facts: { merge: "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0", pr: 80 } }, T(20))]);
    return steps;
  };
  const okAll = steps => steps.every(([, r]) => r.a.status === 0), said = steps => js(steps.map(([e, r]) => [e, r.a.status, r.S.result, r.S.error, r.S.check]));

  guard("its planning run's start, its plan's merge and its units' filing: started, then pending again out of wip.current with the plan's landing and its units as its summary", c => {
    const B = parentRepo("tu-stretch");
    const s = raise(B.main, { event: "sized", folder: CF, facts: { step: "architecture", baseline: "abc1234", grade: 4 } }, T(0)), g0 = P(B.tdir);
    c.push(["#64's sized at its architecture: its own board a tracking board, applied", s.a.status === 0 && P(B.cdir).kind === "tracking", js([s.a.status, s.S.error, s.S.check])]);
    c.push(["…on #55 it is in progress, its filing summary the start's plain fact like every unit's", inCur(g0, "url-policy") && sum(g0, "url-policy") === STARTED(64), js([g0.wip.current, sum(g0, "url-policy")])]);
    const f = wr(path.join(sc, `fields-${++n}.json`), js({ rows: [unitRow("policy-core", 1, "The URL policy core"), unitRow("policy-docs", 2, "The URL policy's documents")] }));
    const fl = run(FILL, [B.cdir, "--fields", f, "--root", B.main]);
    const so = raise(B.main, { event: "architecture-signed-off", folder: CF, facts: {} }, T(10));
    c.push(["#64's units written and its architecture signed off", fl.status === 0 && so.a.status === 0, js([fl.status, (fl.stdout + fl.stderr).slice(-300), so.S.error, so.S.check])]);
    const pl = raise(B.main, { event: "landed", folder: CF, facts: { merge: "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0", pr: 80 } }, T(20)), c1 = P(B.cdir), g1 = P(B.tdir);
    c.push(["#64's plan merge (landed while planned): applied, #64 still planned at its merge step", pl.a.status === 0 && c1.status === "planned" && c1.wip.step === "merge", js([pl.a.status, pl.S.error, pl.S.check, c1.status, c1.wip.step])]);
    c.push(["…on #55 it reads pending again: out of wip.current, still pending, never landed", !inCur(g1, "url-policy") && ((row(g1, "url-policy").asBuilt || {}).state || "pending") === "pending", js([g1.wip.current, row(g1, "url-policy").asBuilt])]);
    c.push(["…its summary the plan's landing", sum(g1, "url-policy") === "Filed as #64; its plan landed through PR #80; its units are filed next.", sum(g1, "url-policy")]);
    c.push(["…wip.next recomputed to the next unit in landing order, the trail saying the plan landed", g1.wip.next === lib.nextUnit(g1).id && (g1.trail || []).some(t => t && t.label === "#64's plan landed"), js([g1.wip.next, (g1.trail || []).slice(-2)])]);
    c.push(["…the summary names the move", (pl.S.applied || []).some(x => /url-policy pending again, out of wip\.current/.test(x)), js(pl.S.applied)]);
    const f1 = raise(B.main, { event: "sub-issues-filed", folder: CF, facts: { units: [{ unit: "policy-core", issue: 70 }] } }, T(25)), g2 = P(B.tdir);
    c.push(["#64 files its first unit: #55's Row names it, one of two", f1.a.status === 0 && sum(g2, "url-policy") === "Filed as #64; its plan landed through PR #80; 1 of its 2 units is filed (#70) and none has started. #70 starts first.", js([f1.a.status, f1.S.error, sum(g2, "url-policy")])]);
    const f2 = raise(B.main, { event: "sub-issues-filed", folder: CF, facts: { units: [{ unit: "policy-docs", issue: 71 }], final: true } }, T(26)), g3 = P(B.tdir);
    c.push(["…and the last, final: every unit named, the first to start said", f2.a.status === 0 && sum(g3, "url-policy") === "Filed as #64; its plan landed through PR #80; its units #70 and #71 are filed and none has started. #70 starts first.", js([f2.a.status, f2.S.error, sum(g3, "url-policy")])]);
    c.push(["…still pending, out of wip.current", !inCur(g3, "url-policy"), js(g3.wip.current)]);
    const o = checkOut(B.tdir);
    c.push(["check.js passes #55, with no stale warning on url-policy", o.status === 0 && !stale(o, "url-policy").length, js([fails(o), stale(o, "url-policy")])]);
  });

  guard("its first own unit's start reaches two levels up: in progress again with the first unit's plain fact; a second unit's start leaves it", c => {
    const B = parentRepo("tu-start"), st = toPlanLanded(B);
    raise(B.main, { event: "sub-issues-filed", folder: CF, facts: { units: [{ unit: "policy-core", issue: 70 }, { unit: "policy-docs", issue: 71 }], final: true } }, T(26));
    c.push(["#64 at its plan's merge, its units filed", okAll(st) && !inCur(P(B.tdir), "url-policy"), said(st)]);
    const u = raise(B.main, { event: "sized", folder: `${CF}/70-policy-core`, facts: { step: "plan", baseline: "abc1234" } }, T(30)), c1 = P(B.cdir), g1 = P(B.tdir);
    c.push(["#70's sized: applied, every board written passing its check", u.a.status === 0 && u.S.result === "ok" && /^pass/.test(u.S.check || ""), js([u.a.status, u.S.error, u.S.check])]);
    c.push(["…on #64: #70 in progress, #64 at implementation, building", inCur(c1, "policy-core") && c1.wip.step === "implementation" && c1.status === "building", js([c1.wip.current, c1.wip.step, c1.status])]);
    c.push(["…on #55: #64 in progress again, its summary the first unit's start", inCur(g1, "url-policy") && sum(g1, "url-policy") === "#64's first unit, #70, has started; #64 lands with its last unit.", js([g1.wip.current, sum(g1, "url-policy")])]);
    c.push(["…still pending in its stored state (drawn in progress from wip.current), its trail saying the first unit started", ((row(g1, "url-policy").asBuilt || {}).state || "pending") === "pending" && (g1.trail || []).some(t => t && t.label === "#64's first unit, #70, started"), js([row(g1, "url-policy").asBuilt, (g1.trail || []).slice(-2)])]);
    c.push(["…the summary's check line counts the board above the parent", /above the parent/.test(u.S.check || ""), u.S.check]);
    const before = rd(path.join(B.tdir, "plan.json"));
    const v = raise(B.main, { event: "sized", folder: `${CF}/71-policy-docs`, facts: { step: "plan", baseline: "abc1234" } }, T(40)), g2 = P(B.tdir);
    c.push(["#71's sized, the second unit: #55 left as it was (its Row moved already)", v.a.status === 0 && rd(path.join(B.tdir, "plan.json")) === before && sum(g2, "url-policy") === "#64's first unit, #70, has started; #64 lands with its last unit.", js([v.a.status, v.S.error, sum(g2, "url-policy")])]);
    const o = checkOut(B.tdir);
    c.push(["check.js passes #55, with no stale warning on url-policy", o.status === 0 && !stale(o, "url-policy").length, js([fails(o), stale(o, "url-policy")])]);
  });

  guard("a board left in that state catches up at its tracking board's next event, check.js warning until it does", c => {
    const B = parentRepo("tu-catch"), st = toPlanLanded(B);
    raise(B.main, { event: "sub-issues-filed", folder: CF, facts: { units: [{ unit: "policy-core", issue: 70 }, { unit: "policy-docs", issue: 71 }], final: true } }, T(26));
    /* as a board was left by hand before the rule: in wip.current, with the plan's landing written in the hook's words */
    const HAND = "Filed as #64; its plan landed through PR #80; its units #70 to #71 are filed and none has started. #70 starts first.";
    const g = P(B.tdir); g.wip.current = [...(g.wip.current || []), "url-policy.built"]; row(g, "url-policy").asBuilt.summary = HAND; g.wip.next = lib.nextUnit(g) ? lib.nextUnit(g).id : null; put(B.tdir, g);
    const o0 = checkOut(B.tdir);
    c.push(["check.js passes #55 and warns on url-policy, in wip.current with its plan landed and no unit started", okAll(st) && o0.status === 0 && stale(o0, "url-policy").length === 1 && /in wip\.current/.test(stale(o0, "url-policy")[0]), js([said(st), fails(o0), stale(o0, "url-policy")])]);
    const h = raise(B.main, { event: "halted", issue: 55, folder: TF, facts: { waitingOn: "Verification case: an answer on the order of the units." } }, T(50)), g1 = P(B.tdir);
    c.push(["#55's own event (halted): applied", h.a.status === 0 && h.S.result === "ok", js([h.a.status, h.S.error, h.S.check])]);
    c.push(["…url-policy out of wip.current, its summary the generated one", !inCur(g1, "url-policy") && sum(g1, "url-policy") === "Filed as #64; its plan landed through PR #80; its units #70 and #71 are filed and none has started. #70 starts first.", js([g1.wip.current, sum(g1, "url-policy")])]);
    const o1 = checkOut(B.tdir);
    c.push(["…and check.js no longer warns on it", o1.status === 0 && !stale(o1, "url-policy").length, js([fails(o1), stale(o1, "url-policy")])]);
    /* #64's first unit started while #55 was not written (its own board moved by hand): #55 still reads it as at the plan's landing */
    const cb = P(B.cdir); cb.wip.current = ["policy-core.built"]; cb.status = "building"; cb.wip.step = "implementation"; cb.trail = [...(cb.trail || []), { date: "2026-11-20", column: "built", label: "#70 started" }]; put(B.cdir, cb);
    const o2 = checkOut(B.tdir);
    c.push(["#64's first unit started on its own board: check.js warns on url-policy, not in wip.current, its summary as before", o2.status === 0 && stale(o2, "url-policy").length === 1 && /first unit has started/.test(stale(o2, "url-policy")[0]), js([fails(o2), stale(o2, "url-policy")])]);
    const r = raise(B.main, { event: "resumed", issue: 55, folder: TF, facts: {} }, T(55)), g2 = P(B.tdir);
    c.push(["#55's next event (resumed): url-policy in progress, the first unit's plain fact", r.a.status === 0 && inCur(g2, "url-policy") && sum(g2, "url-policy") === "#64's first unit, #70, has started; #64 lands with its last unit.", js([r.a.status, r.S.error, g2.wip.current, sum(g2, "url-policy")])]);
    const o3 = checkOut(B.tdir);
    c.push(["…check.js passes with no stale warning", o3.status === 0 && !stale(o3, "url-policy").length, js([fails(o3), stale(o3, "url-policy")])]);
  });

  guard("lib.js: the phases, the summaries, and what a landing still has to write", c => {
    const sub = { kind: "tracking", issue: 27, wip: { current: [], landing: { pr: 38, merge: "9f22646" } }, trail: [], rows: [39, 40, 41, 42].map((k, i) => ({ id: "u" + k, unit: { n: i + 1, issue: k }, asBuilt: { state: "pending" } })) };
    c.push(["the hook's own form: four units filed, none started", lib.planLandedSummary(sub) === "Filed as #27; its plan landed through PR #38; its units #39 to #42 are filed and none has started. #39 starts first.", lib.planLandedSummary(sub)]);
    c.push(["phase: plan-landed; with no landing recorded, planning", lib.trackingUnitPhase(sub) === "plan-landed" && lib.trackingUnitPhase({ ...sub, wip: { current: [] } }) === "planning", js([lib.trackingUnitPhase(sub)])]);
    const s2 = copy(sub); s2.wip.current = ["u40.built"]; s2.trail = [{ label: "#40 started" }];
    c.push(["phase: units once one has started; its first unit by the trail", lib.trackingUnitPhase(s2) === "units" && lib.firstUnitOf(s2) === 40, js([lib.trackingUnitPhase(s2), lib.firstUnitOf(s2)])]);
    const s3 = copy(sub); s3.wip.landing = { merge: "9f22646abc" }; s3.rows[1].unit.issue = 44;
    c.push(["a merge with no pull request named by its commit; issues not in a run listed", lib.planLandedSummary(s3) === "Filed as #27; its plan landed as 9f22646; its units #39, #44, #41 and #42 are filed and none has started. #39 starts first.", lib.planLandedSummary(s3)]);
    c.push(["the first unit's plain fact, and FIRST_UNIT_SUMMARY reads it", lib.firstUnitSummary(27, 39) === "#27's first unit, #39, has started; #27 lands with its last unit." && lib.FIRST_UNIT_SUMMARY.test(lib.firstUnitSummary(27, 39)), lib.firstUnitSummary(27, 39)]);
    c.push(["unitLeft(): a landed unit still carrying the first unit's plain fact has its summary left to write", lib.unitLeft({ impact: null }, { id: "x", asBuilt: { state: "landed", summary: lib.firstUnitSummary(27, 39) } }).includes("summary"), js(lib.unitLeft({ impact: null }, { id: "x", asBuilt: { state: "landed", summary: lib.firstUnitSummary(27, 39) } }))]);
    const par = { kind: "tracking", status: "building", wip: { step: "implementation", current: ["u27.built"] }, rows: [{ id: "u27", unit: { issue: 27 }, asBuilt: { state: "pending", summary: "Verification case: a summary written by hand." } }] };
    const moved = lib.trackingUnitMove(par, par.rows[0], sub);
    c.push(["trackingUnitMove(): out of wip.current at the plan's landing, a summary written otherwise kept", moved.length === 1 && !lib.unitInRun(par.wip.current, "u27") && par.rows[0].asBuilt.summary === "Verification case: a summary written by hand.", js([moved, par.wip.current, par.rows[0].asBuilt])]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-tracking-unit");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  /* as verify-templates.js does: the templates under test count as verified for the scripts the cases run */
  const { sha } = require(sk("system/scripts/deviation.js"));
  if (!process.env.DASHBOARDS_TEMPLATES_UNDER_TEST) process.env.DASHBOARDS_TEMPLATES_UNDER_TEST = JSON.stringify(targets.map(t => sha(fs.readFileSync(t.path, "utf8"))));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
