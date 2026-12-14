// The cases of the run records (the display build, a1-data), run by verify-templates.js (it passes its helpers in), or on its own with no
// browser: node verify/cases-prp-a1-data.js [--out <dir>]. A run record is a run's finished step visits net of the waits on the user and the
// outages (lib.js timelineSteps()), those with both bounds recorded listed and summed, the rest counted as untimed, with its Rows by as-built
// state, its Quality Reviews and its sizing and merge times (verify/fixtures/prp-contracts/board.rows.run.json). board.js writes one on every
// row of board.json (null for a row with no board here and for a tracking issue's); embed.js mirrors each unit's on an open tracking board
// (unit.run), and for a unit that is itself a tracking board its units' runs two levels down (unit.runs), read from their boards and never
// written there, and clears one whose board is gone; org-board.js passes each through, held to its fields; check.js holds all three to the
// form, a malformed one failing and a mirror missing, differing from its board or orphaned warning. All of it is plan/scripts/runrecord.js,
// written once. A run with no step times records untimed, never an
// empty list passed off as zero; an approximate bound is never summed; no closed board's sizing field is read. The boards are laid from the
// example plan and verify/prp/a1-data/plans.json in a scratch repository. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpA1Data(X) {
  const { sk, out } = X;
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x), pj = x => JSON.stringify(x, null, 2) + "\n";
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], ...(o || {}) });
  const BOARD = sk("plan/scripts/board.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), GEN = sk("plan/scripts/org-board.js");
  const PB = sk("templates/work/dashboard.html"), lib = require(sk("plan/scripts/lib.js"));
  const sc = path.join(out, "prp-a1-data"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), O = J("verify/prp/a1-data/plans.json"), TRK = (t => { (t.rows || []).forEach(r => { if (r.unit) delete r.unit.run; }); return t; })(J("verify/fixtures/tracking.plan.json")); /* the tracking fixture before the join merged this job's patch (its units' run records) */
  /* a board's plan: the example with an entry of plans.json laid over it */
  const planOf = key => { const p = copy(EX), o = copy(O[key]), states = o.rowStates; delete o.rowStates; Object.assign(p, o);
    if (Array.isArray(states)) p.rows.forEach((r, i) => { r.asBuilt = { ...(r.asBuilt || {}), state: states[i] }; }); return p; };
  const P = { 61: planOf("61"), 47: planOf("47"), 38: planOf("38"), 84: planOf("84") };
  P[84].wip.history = { implementation: [{ since: null, ended: null, endedBy: "implementation-done", to: "qa" }] };
  /* the scratch repository: the tracking board #55 with its units #61 and #47 inside it, and two boards of their own */
  const repo = path.join(sc, "repo"), plans = path.join(repo, "docs", "plans"), TF = path.join(plans, "55-http-client-stack");
  const lay = (dir, plan) => { wr(path.join(dir, "plan.json"), pj(plan)); wr(path.join(dir, "dashboard.html"), rd(PB)); return dir; };
  const D = { 55: lay(TF, TRK), 61: lay(path.join(TF, "61-build-logic"), P[61]), 47: lay(path.join(TF, "47-java-23-bytecode"), P[47]), 38: lay(path.join(plans, "38-handshake-empty-name"), P[38]), 84: lay(path.join(plans, "84-backfilled"), P[84]) };
  const readPlan = n => JSON.parse(rd(path.join(D[n], "plan.json")));
  const B = run(BOARD, ["--root", repo, "--no-gh"], { env }), board = (() => { try { return JSON.parse(rd(path.join(plans, "board.json"))); } catch (e) { return { rows: [] }; } })();
  const rowOf = n => (board.rows || []).find(r => r.issue === n) || {};
  const lines = r => ((r.stdout || "") + (r.stderr || "")).split(/\r?\n/);
  const mine = (r, re) => lines(r).filter(l => /^(FAIL|warn)/.test(l) && re.test(l));
  /* a line about a unit's run record: "rows[1] (java-floor).unit.run…" (its form) or "rows(java-floor).unit (#47).run…" (its mirror) */
  const U = /unit(?: \(#\d+\))?\.runs?\b|unit carries both/;

  guard("board.js: each row's run record, the finished visits net of waits and outages, never the clock from sizing to merge", c => {
    c.push(["board.js exits 0 with the boards alone", B.status === 0, (B.stderr || B.stdout || "").slice(0, 400)]);
    const r = rowOf(61).run || {};
    const labels = ["Research", "Plan · visit 1", "Plan · visit 2", "Branch", "Implementation", "Quality Review 1", "Correction", "Quality Review 2", "Document · visit 1", "Document · visit 2", "Landing", "Merge"];
    c.push(["#61: every timed visit in the order the run made them, by its name, each with its kind of work and shade", js((r.visits || []).map(v => v.label)) === js(labels) && (r.visits || []).every(v => ["planning", "build", "checking", "landing"].includes(v.family) && typeof v.shade === "number"), js((r.visits || []).map(v => v.label))]);
    c.push(["…activeMs the sum of the visits, 6 h 56 min: the wait on the user (1 h 20 min) and the outage (2 h 20 min) are in no visit", r.activeMs === 416 * 60000 && r.activeMs === (r.visits || []).reduce((s, v) => s + v.ms, 0), js(r.activeMs)]);
    c.push(["…never the clock from its sizing to its merge (10 h 36 min)", r.activeMs !== Date.parse(r.merged) - Date.parse(r.sized) && r.sized === "2026-10-22T08:00:00Z" && r.merged === "2026-10-22T18:36:00Z", js([r.sized, r.merged])]);
    c.push(["…a Branch of no length kept (0 ms), each visit's ms the span of its bounds", (r.visits || []).some(v => v.step === "branch" && v.ms === 0) && (r.visits || []).every(v => Date.parse(v.to) - Date.parse(v.from) === v.ms), js((r.visits || []).find(v => v.step === "branch"))]);
    c.push(["…the sizing, its start unrecorded, counted as untimed and not listed", r.untimed === 1 && !(r.visits || []).some(v => v.step === "sizing"), js(r.untimed)]);
    c.push(["…its Rows by as-built state, summing to rows", r.rows === 11 && js(r.asBuilt) === js({ amended: 6, "as-planned": 5 }), js([r.rows, r.asBuilt])]);
    c.push(["…its Quality Reviews with their findings by kind, an older route id written with its neutral one", js(r.qa) === js([{ pass: 1, verdict: "changes-requested", at: "2026-10-22T14:30:00Z", findings: { documentation: 14, test: 9, code: 0 }, route: "remediation" }, { pass: 2, verdict: "approved", at: "2026-10-22T15:20:00Z", findings: { documentation: 5, test: 1, code: 0 }, route: null }]), js(r.qa)]);
    c.push(["…exactly the record's fields, in the record's order", js(Object.keys(r)) === js(["visits", "activeMs", "untimed", "rows", "asBuilt", "qa", "sized", "merged"]) && (r.visits || []).every(v => js(Object.keys(v)) === js(["step", "label", "family", "shade", "from", "to", "ms"])), js(Object.keys(r))]);
    const q = rowOf(47).run || {};
    c.push(["#47, at its Document step: the visit running now is neither listed nor untimed; no merge yet", js((q.visits || []).map(v => v.step)) === js(["sizing", "research", "plan", "branch", "implementation", "qa", "remediation", "qa"]) && q.untimed === 0 && q.activeMs === 245 * 60000 && q.merged === null, js([(q.visits || []).map(v => v.label), q.untimed, q.activeMs, q.merged])]);
    c.push(["…its Rows pending counted as pending", js(q.asBuilt) === js({ "as-planned": 5, amended: 1, pending: 5 }), js(q.asBuilt)]);
    const e = rowOf(38).run || {};
    c.push(["#38, no step times recorded: no visit listed, activeMs null (never 0), every visit it names counted as untimed", js(e.visits) === "[]" && e.activeMs === null && e.untimed === lib.timelineSteps(P[38]).visits.length && e.untimed > 0, js(e)]);
    const a = rowOf(84).run || {}, T84 = lib.timelineSteps(P[84]);
    c.push(["#84: an implementation timed only by an approximate bound is counted as untimed, never summed as recorded", js(a.visits) === "[]" && a.activeMs === null && T84.visits.some(v => v.step === "implementation" && v.approx && v.ms === 7200000) && lib.timelineTotal(T84) === 7200000, js([a.visits, a.activeMs, a.untimed])]);
    c.push(["…a pass recorded running on a landed board kept as running, never as an approval", js((a.qa || [])[1]) === js({ pass: 2, verdict: "running", at: null, findings: null, route: null }), js(a.qa)]);
    c.push(["…the sizing field the closed board keeps is read nowhere: board.json names no level", !/"level"/.test(rd(path.join(plans, "board.json"))) && P[84].level === 3, "board.json names level"]);
    c.push(["the tracking issue's row carries none (its implementation is its units' runs, each a row of its own)", rowOf(55).run === null, js(rowOf(55).run)]);
    c.push(["a unit row with no board here carries null", "run" in rowOf(62) && rowOf(62).run === null, js(rowOf(62).run)]);
  });

  guard("embed.js: each unit's run record mirrored on an open tracking board, by board.js's rule; cleared where its board is gone", c => {
    const E = run(EMBED, [D[55]], { env }), t = readPlan(55), u = id => (t.rows.find(r => r.unit && r.unit.issue === id) || {}).unit || {};
    c.push(["embed.js exits 0 and names each mirror it wrote", E.status === 0 && /#61: run record mirrored from its board \(12 timed visits, 1 untimed\)/.test(E.stdout) && /#47: run record mirrored/.test(E.stdout), (E.stdout + E.stderr).slice(0, 500)]);
    c.push(["unit.run of #61 and #47 is board.js's run record of each, field for field (one rule, two writers)", js(u(61).run) === js(rowOf(61).run) && js(u(47).run) === js(rowOf(47).run), js([u(61).run && u(61).run.activeMs, rowOf(61).run && rowOf(61).run.activeMs])]);
    c.push(["a unit with no board in the tree carries none", t.rows.filter(r => r.unit && ![61, 47].includes(r.unit.issue)).every(r => r.unit.run === undefined), "a unit with no board carries a run record"]);
    c.push(["the board embeds plan.json verbatim", lib.readBlock(rd(path.join(D[55], "dashboard.html")), "plan").trim() === rd(path.join(D[55], "plan.json")).trim(), "the embedded copy differs"]);
    const before = rd(path.join(D[55], "plan.json")), E2 = run(EMBED, [D[55]], { env });
    c.push(["embedded again, nothing changes: plan.json is not rewritten", E2.status === 0 && rd(path.join(D[55], "plan.json")) === before && !/run record/.test(E2.stdout), (E2.stdout || "").slice(0, 300)]);
    const html47 = path.join(D[47], "dashboard.html"); fs.renameSync(html47, html47 + ".away");
    const E3 = run(EMBED, [D[55]], { env }), t3 = readPlan(55), u3 = (t3.rows.find(r => r.unit && r.unit.issue === 47) || {}).unit || {};
    c.push(["a unit whose board is no longer in the tree: its mirror cleared, the line says why", E3.status === 0 && u3.run === undefined && /#47: run record mirror cleared \(no board of its own in this tree\)/.test(E3.stdout), (E3.stdout || "").slice(0, 300)]);
    fs.renameSync(html47 + ".away", html47); run(EMBED, [D[55]], { env });
    /* a closed tracking board keeps what it closed with: nothing backfilled */
    const closed = path.join(sc, "closed"), cT = path.join(closed, "docs", "plans", "55-http-client-stack"), ct = copy(TRK); ct.status = "built"; ct.wip.step = "landed";
    lay(cT, ct); lay(path.join(cT, "61-build-logic"), P[61]);
    const E4 = run(EMBED, [cT], { env }), t4 = JSON.parse(rd(path.join(cT, "plan.json")));
    c.push(["a closed tracking board is not backfilled: no unit.run added", E4.status === 0 && t4.rows.every(r => !r.unit || r.unit.run === undefined), (E4.stdout + E4.stderr).slice(0, 300)]);
  });

  guard("check.js: unit.run, board.json's run and the org work board's run held to the record's form; a mirror missing, differing or orphaned warns", c => {
    const C1 = run(CHECK, [D[55]], { env });
    c.push(["the tracking board as embed.js left it: no failure and no warning about a run record", !mine(C1, U).length, mine(C1, U).join(" | ").slice(0, 400)]);
    const t = readPlan(55), save = rd(path.join(D[55], "plan.json"));
    const put = f => { const x = copy(t); f(x); wr(path.join(D[55], "plan.json"), pj(x)); const r = run(CHECK, [D[55]], { env }); wr(path.join(D[55], "plan.json"), save); return r; };
    const unit = (x, n) => x.rows.find(r => r.unit && r.unit.issue === n).unit;
    const zero = put(x => { const R = unit(x, 61).run; R.visits = []; R.activeMs = 0; });
    c.push(["no visit timed but activeMs 0: fails (no active time is null, never zero)", mine(zero, /^FAIL.*unit\.run\.activeMs must be null/).length === 1, mine(zero, /unit\.run/).join(" | ").slice(0, 300)]);
    const span = put(x => { unit(x, 61).run.visits[0].ms += 1000; unit(x, 61).run.activeMs += 1000; });
    c.push(["a visit whose ms is not the span of its bounds: fails", mine(span, /^FAIL.*unit\.run\.visits\[0\] must be/).length === 1, mine(span, /unit\.run/).join(" | ").slice(0, 300)]);
    const extra = put(x => { unit(x, 61).run.folder = "61-build-logic/"; });
    c.push(["a key the record does not keep: fails", mine(extra, /^FAIL.*unit\.run carries folder/).length === 1, mine(extra, /unit\.run/).join(" | ").slice(0, 300)]);
    const sum = put(x => { unit(x, 61).run.asBuilt.amended = 1; });
    c.push(["Rows by as-built state not summing to rows: fails", mine(sum, /^FAIL.*unit\.run\.asBuilt must count/).length === 1, mine(sum, /unit\.run/).join(" | ").slice(0, 300)]);
    const miss = put(x => { delete unit(x, 61).run; });
    c.push(["a unit whose board is in the tree with no record: warns, never fails", mine(miss, /^warn.*unit \(#61\)\.run is missing/).length === 1 && !mine(miss, /^FAIL/).filter(l => U.test(l)).length, mine(miss, U).join(" | ").slice(0, 300)]);
    const orphan = put(x => { unit(x, 62).run = copy(unit(x, 61).run); });
    c.push(["a record on a unit with no board in the tree: warns (embed.js would clear it)", mine(orphan, /^warn.*unit \(#62\)\.run is a mirror embed\.js would clear/).length === 1, mine(orphan, U).join(" | ").slice(0, 300)]);
    const stale = put(x => { unit(x, 61).run.sized = "2026-10-22T07:00:00Z"; });
    c.push(["a record in its form that differs from its board's run: warns, never fails (embed.js rewrites it)", mine(stale, /^warn.*unit \(#61\)\.run differs from its board's run/).length === 1 && !mine(stale, /^FAIL/).filter(l => U.test(l)).length, mine(stale, U).join(" | ").slice(0, 300)]);
    const both = put(x => { unit(x, 61).runs = [{ issue: 7, run: copy(unit(x, 61).run) }]; });
    c.push(["a unit carrying both run and runs: fails", mine(both, /^FAIL.*unit carries both run and runs/).length === 1, mine(both, U).join(" | ").slice(0, 300)]);
    const empty = put(x => { delete unit(x, 61).run; unit(x, 61).runs = []; });
    c.push(["runs that is no list of its units' runs: fails", mine(empty, /^FAIL.*unit\.runs must be a non-empty list/).length === 1, mine(empty, U).join(" | ").slice(0, 300)]);
    const p61 = rd(path.join(D[61], "plan.json")), x61 = JSON.parse(p61); x61.rows[0].unit = { issue: 99, run: copy(rowOf(61).run) }; wr(path.join(D[61], "plan.json"), pj(x61));
    const notT = run(CHECK, [D[61]], { env }); wr(path.join(D[61], "plan.json"), p61);
    c.push(["unit.run on a board that is not a tracking board: fails", mine(notT, /^FAIL.*unit\.run on a board that is not a tracking board/).length === 1, mine(notT, /unit\.run/).join(" | ").slice(0, 300)]);
    /* board.json */
    const C2 = run(CHECK, [plans], { env });
    c.push(["board.json as board.js wrote it: no failure about a run record, and the count of records", !mine(C2, /\.run\b/).length && lines(C2).some(l => /board\.json: 4 run records, 2 with timed visits, 2 with no step times recorded/.test(l)), (mine(C2, /\.run\b/).join(" | ") || lines(C2).filter(l => /run record/.test(l)).join(" | ")).slice(0, 400)]);
    const bsave = rd(path.join(plans, "board.json"));
    const putB = f => { const x = JSON.parse(bsave); f(x); wr(path.join(plans, "board.json"), pj(x)); const r = run(CHECK, [plans], { env }); wr(path.join(plans, "board.json"), bsave); return r; };
    const bi = n => JSON.parse(bsave).rows.findIndex(r => r.issue === n);
    const bz = putB(x => { const R = x.rows[bi(38)].run; R.activeMs = 0; });
    c.push(["board.json: a run with no step times whose activeMs is 0 fails", mine(bz, /^FAIL.*rows\[\d+\] \(#38\)\.run\.activeMs must be null/).length === 1, mine(bz, /\.run/).join(" | ").slice(0, 300)]);
    const bp = putB(x => { x.rows[bi(61)].run.visits[0].path = "docs/plans/x/"; });
    c.push(["board.json: a visit carrying a key the record does not keep fails", mine(bp, /^FAIL.*\(#61\)\.run\.visits\[0\] must be/).length === 1, mine(bp, /\.run/).join(" | ").slice(0, 300)]);
    const bm = putB(x => { delete x.rows[bi(47)].run; });
    c.push(["board.json: a row with a board missing its record where others carry theirs warns", mine(bm, /^warn.*\(#47\)\.run is missing while other rows carry theirs/).length === 1 && !mine(bm, /^FAIL.*\.run/).length, mine(bm, /\.run/).join(" | ").slice(0, 300)]);
    const bo = putB(x => { x.rows.forEach(r => { delete r.run; }); });
    c.push(["board.json written before the record (no row carries one): no fault", !mine(bo, /\.run\b/).length, mine(bo, /\.run/).join(" | ").slice(0, 300)]);
  });

  guard("org-board.js: each row's run record passed through, held to its fields; the org work board's check holds it to the form", c => {
    const gh = { "repo view acme/widgets": { nameWithOwner: "acme/widgets", defaultBranchRef: { name: "main" }, isPrivate: false, isArchived: false, url: "https://github.com/acme/widgets" },
      "repo list acme": [{ nameWithOwner: "acme/widgets", isArchived: false, url: "https://github.com/acme/widgets", visibility: "PUBLIC" }],
      "trees acme/widgets main": ["docs/plans/index.html"], head: "1a74516b0c0a4d1f9d6c1e7e0f4ac2d9b1f2c3a4" };
    const og = path.join(sc, "org"), replies = wr(path.join(og, "gh.json"), JSON.stringify(gh));
    const stub = wr(path.join(og, "gh-stub.js"), `const G=JSON.parse(require("fs").readFileSync(${JSON.stringify(replies)},"utf8"));const a=process.argv.slice(2);let v;
if(a[0]==="repo"&&a[1]==="view")v=G["repo view "+a[2]];else if(a[0]==="repo"&&a[1]==="list")v=G["repo list "+a[2]];
else if(a[0]==="api"){const m=/^repos\\/([^/]+\\/[^/]+)\\/git\\/trees\\/([^?]+)/.exec(a[1]);if(m){const t=G["trees "+m[1]+" "+m[2]];if(!t)process.exit(1);process.stdout.write(t.join("\\n")+"\\n");process.exit(0);}if(/\\/branches\\//.test(a[1])){process.stdout.write(G.head+"\\n");process.exit(0);}process.exit(1);}
if(v===undefined)process.exit(1);process.stdout.write(typeof v==="string"?v:JSON.stringify(v));`);
    const page = path.join(og, "Page"), widgets = path.join(og, "widgets"), cfg = wr(path.join(og, "repos.json"), JSON.stringify({ owner: "acme", url: "https://github.com/acme", repositories: ["widgets"], organizations: [] }));
    fs.mkdirSync(path.join(page, "docs"), { recursive: true }); cp.spawnSync("git", ["init", "-q", page], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const clean = copy(rowOf(61).run), dirty = copy(clean); dirty.folder = "61-build-logic/"; dirty.visits[0].path = "docs/plans/61-build-logic/plan.json"; dirty.qa[0].note = "kept out";
    const src = rows => ({ schema: "work-board/1", repo: "acme/widgets", generated: "2026-11-08T11:58:00Z", asOf: "2026-11-08", tree: {}, systems: [], groups: [{ key: "g", title: "Runs", issue: null }], roadmap: [], unscheduled: [], rows });
    const row = (issue, extra) => ({ issue, title: `Run ${issue}`, state: "CLOSED", waitsOn: [], blocks: [], board: null, folder: null, system: null, detail: "", status: "landed", active: false, group: "g", order: issue, qa: [], ...extra });
    const gen = rows => { wr(path.join(widgets, "docs", "plans", "board.json"), pj(src(rows))); const R = run(GEN, ["--root", page, "--config", cfg], { env: { ...env, DASHBOARDS_GH: stub } });
      let S = {}; try { S = JSON.parse(R.stdout); } catch (e) { S = { parseError: (R.stderr || R.stdout || "").slice(0, 400) }; }
      const read = d => { try { return JSON.parse(rd(path.join(page, "docs", "plans", ...d, "board.json"))); } catch (e) { return {}; } };
      const rowsOf = j => (((j.repositories || [])[0] || {}).board || {}).rows || []; return { R, S, snap: rowsOf(read(["org-work-board"])), live: rowsOf(read([".live", "org-work-board"])) }; };
    const G1 = gen([row(1, { run: dirty }), row(2, { run: null }), row(3, {})]);
    c.push(["org-board.js exits 0 and both forms pass check.js", G1.R.status === 0 && (G1.S.check || []).length === 2 && G1.S.check.every(x => x.status === 0), js([G1.R.status, G1.S.parseError, G1.S.check]).slice(0, 500)]);
    c.push(["a run record passes through held to its fields: the extra keys (a path among them) are kept out, in both forms", [G1.snap, G1.live].every(rs => js((rs.find(x => x.issue === 1) || {}).run) === js(clean)), js((G1.snap.find(x => x.issue === 1) || {}).run).slice(0, 300)]);
    c.push(["a null record stays null, and a row whose data predates the record carries none", [G1.snap, G1.live].every(rs => (rs.find(x => x.issue === 2) || {}).run === null && !("run" in (rs.find(x => x.issue === 3) || {}))), js(G1.snap.map(x => [x.issue, x.run === undefined ? "none" : x.run === null ? null : "record"]))]);
    const bad = copy(clean); bad.visits = []; bad.activeMs = 0;
    const G2 = gen([row(1, { run: bad })]), fails = (G2.S.check || []).flatMap(x => x.fail || []);
    c.push(["a malformed record passed through fails the org work board's check (activeMs 0 for no timed visit)", G2.R.status === 1 && fails.some(l => /repositories \(acme\/widgets\): rows\[0\] \(#1\)\.run\.activeMs must be null/.test(l)), js([G2.R.status, fails]).slice(0, 500)]);
  });
  guard("embed.js: a unit that is itself a tracking board carries its units' runs, two levels down, read from their boards and never written there", c => {
    /* #1, open, with its units #2 (a tracking board, landed, with its own units #21 landed and #22 complete, and #23 with no board) and #3 */
    const nr = path.join(sc, "nested"), T1 = path.join(nr, "docs", "plans", "1-top"), T2 = path.join(T1, "2-sub");
    const top = copy(TRK); Object.assign(top, { issue: 1, slug: "1-top", folder: "docs/plans/1-top", parent: null });
    Object.assign(top.rows[0].unit, { issue: 2, slug: "sub", folder: "2-sub/", board: null }); Object.assign(top.rows[1].unit, { issue: 3, slug: "three", folder: "3-three/", board: null });
    const sub = copy(TRK); Object.assign(sub, { issue: 2, slug: "2-sub", folder: "docs/plans/1-top/2-sub", parent: { issue: 1, board: "../dashboard.html" }, status: "built" }); sub.wip.step = "landed";
    Object.assign(sub.rows[0].unit, { issue: 21, slug: "a", folder: "21-a/", board: null }); Object.assign(sub.rows[1].unit, { issue: 22, slug: "b", folder: "22-b/", board: null }); Object.assign(sub.rows[2].unit, { issue: 23, slug: "c", folder: "23-c/", board: null });
    const p21 = copy(P[61]), p22 = copy(P[47]), p3 = copy(P[38]); Object.assign(p21, { issue: 21, slug: "21-a", folder: "docs/plans/1-top/2-sub/21-a", parent: { issue: 2, board: "../dashboard.html" } });
    Object.assign(p22, { issue: 22, slug: "22-b", folder: "docs/plans/1-top/2-sub/22-b", parent: { issue: 2, board: "../dashboard.html" } }); Object.assign(p3, { issue: 3, slug: "3-three", folder: "docs/plans/1-top/3-three", parent: { issue: 1, board: "../dashboard.html" } });
    lay(T1, top); lay(T2, sub); lay(path.join(T2, "21-a"), p21); lay(path.join(T2, "22-b"), p22); lay(path.join(T1, "3-three"), p3);
    const subBefore = rd(path.join(T2, "plan.json")), RR = require(sk("plan/scripts/runrecord.js"));
    const E = run(EMBED, [T1], { env }), t = JSON.parse(rd(path.join(T1, "plan.json"))), u = n => (t.rows.find(r => r.unit && r.unit.issue === n) || {}).unit || {};
    c.push(["embed.js exits 0 and names the mirror of the units' runs", E.status === 0 && /#2: its units' run records mirrored from their boards \(#21, #22\)/.test(E.stdout), (E.stdout + E.stderr).slice(0, 400)]);
    c.push(["unit #2 carries runs, [{issue, run}] in its Rows' order, each its unit's record; a unit with no board (#23) is not listed; no run of its own", js(u(2).runs) === js([{ issue: 21, run: RR.runOf(p21) }, { issue: 22, run: RR.runOf(p22) }]) && u(2).run === undefined, js((u(2).runs || []).map(x => x.issue))]);
    c.push(["each entry holds exactly issue and run, as the contract's nested example", (u(2).runs || []).every(x => js(Object.keys(x)) === js(Object.keys(J("verify/fixtures/prp-contracts/unit.run.json").nestedExample.example[0])) && js(Object.keys(x.run)) === js(RR.RUN_FIELDS)), js((u(2).runs || [])[0] && Object.keys(u(2).runs[0]))]);
    c.push(["unit #3, an issue board, carries its run", js(u(3).run) === js(RR.runOf(p3)) && u(3).runs === undefined, js(u(3).run && u(3).run.untimed)]);
    c.push(["the landed tracking board #2 is read, never written: its plan.json is as it was, with no record backfilled", rd(path.join(T2, "plan.json")) === subBefore && !/"run"/.test(subBefore), "the closed board changed"]);
    const C = run(CHECK, [T1], { env });
    c.push(["check.js passes the nested form with no warning about it", !mine(C, U).length, mine(C, U).join(" | ").slice(0, 300)]);
    fs.renameSync(path.join(T2, "22-b", "dashboard.html"), path.join(T2, "22-b", "dashboard.html.away"));
    const C2 = run(CHECK, [T1], { env });
    c.push(["a nested unit's board gone: the mirror differs from its units' runs, a warning", mine(C2, /^warn.*unit \(#2\)\.runs differs from its units' runs/).length === 1 && !mine(C2, /^FAIL/).filter(l => U.test(l)).length, mine(C2, U).join(" | ").slice(0, 300)]);
    const E2 = run(EMBED, [T1], { env }), t2 = JSON.parse(rd(path.join(T1, "plan.json")));
    c.push(["…and the next embed mirrors the one left", E2.status === 0 && js(((t2.rows.find(r => r.unit && r.unit.issue === 2) || {}).unit || {}).runs.map(x => x.issue)) === "[21]", (E2.stdout || "").slice(0, 300)]);
    fs.renameSync(path.join(T2, "21-a", "dashboard.html"), path.join(T2, "21-a", "dashboard.html.away"));
    const E3 = run(EMBED, [T1], { env }), t3 = JSON.parse(rd(path.join(T1, "plan.json"))), u3 = (t3.rows.find(r => r.unit && r.unit.issue === 2) || {}).unit || {};
    c.push(["none of its units' boards in the tree: the mirror cleared, the line says why", E3.status === 0 && u3.runs === undefined && /#2: run record mirror cleared \(none of its units has a board in this tree\)/.test(E3.stdout), (E3.stdout || "").slice(0, 300)]);
    const B2 = run(BOARD, ["--root", nr, "--no-gh"], { env }), bj = (() => { try { return JSON.parse(rd(path.join(nr, "docs", "plans", "board.json"))); } catch (e) { return { rows: [] }; } })();
    const br = n => (bj.rows || []).find(r => r.issue === n) || {};
    c.push(["board.js: the tracking issues' rows carry null, their units' rows their records", B2.status === 0 && br(1).run === null && br(2).run === null && js(br(3).run) === js(RR.runOf(p3)), js([B2.status, br(1).run, br(2).run, (br(3).run || {}).untimed])]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-a1-data");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
