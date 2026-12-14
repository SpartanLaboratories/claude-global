// The cases of a unit's start on its tracking board (plan/RULES.md §4, the sized row, "Also on the tracking board"; the backfill-start row), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wc-unit-start.js [--out <dir>]. When a
// sub-issue's run starts, a unit Row's summary that still reads as at its filing ("Filed as #n…") gives way to the plain fact "#n's run has started;
// it is not merged yet."; a summary written otherwise is kept; a unit that is itself a tracking issue takes the same plain fact at its planning run's
// start (plan/RULES.md §3, "A unit that is itself a tracking issue"); a unit already in progress still reading as filed catches up at its tracking
// board's next event; a backfilled start writes the same where the unit's board is in the tree; check.js warns (UNIT SUMMARY STALE) on a unit in
// progress still reading as filed whose own board shows it is not a tracking issue, and on no other. Each group returns [title, cases], a case
// [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWcUnitStart(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the unit's start cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), NEW = sk("plan/scripts/new.js"), FILL = sk("plan/scripts/fill.js");
  const sc = path.join(out, "prp-wc-unit-start"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json");
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const P = d => JSON.parse(rd(path.join(d, "plan.json"))), put = (d, p) => { wr(path.join(d, "plan.json"), JSON.stringify(p, null, 2) + "\n"); run(EMBED, [d], { env }); };
  const row = (p, id) => (p.rows || []).find(r => r && r.id === id) || {}, sum = (p, id) => String((row(p, id).asBuilt || {}).summary || "");
  const checkOut = d => run(CHECK, [d], { env }), stale = (o, id) => (o.stdout || "").split(/\r?\n/).filter(l => /^warn/.test(l) && /UNIT SUMMARY STALE/.test(l) && l.includes(id) && /in progress/.test(l));
  const fails = o => (o.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | ");
  const TF = "docs/plans/55-http-client-stack", STARTED = k => `#${k}'s run has started; it is not merged yet.`, FILED = k => `Filed as #${k}; its run has not started. No other unit blocks it.`;
  const FILL_WORDS = "Verification case: the unit's summary as a fill wrote it, naming its blockers in words.";
  /* an issue board of a unit in the tree, not landed: what tells the unit is no tracking issue */
  const unitBoard = (tdir, k, slug, extra) => { const d = path.join(tdir, `${k}-${slug}`), sub = copy(EX);
    Object.assign(sub, { issue: k, slug: `${k}-${slug}`, folder: `${TF}/${k}-${slug}`, parent: { issue: 55 }, status: "building", asBuilt: { ref: "master", sha: sub.baseline.sha, date: sub.baseline.date } }, extra || {});
    delete sub.issueBoards; sub.milestones = sub.milestones.filter(m => m.column !== "built");
    if (sub.status !== "built") { const at = sub.sized || "2026-10-23T08:00:00Z"; sub.wip = { ...sub.wip, step: "implementation", since: at, updated: at, current: [], open: [], event: { name: "plan-accepted", at } }; }
    wr(path.join(d, "plan.json"), JSON.stringify(sub, null, 2) + "\n"); wr(path.join(d, "dashboard.html"), rd(PB)); run(EMBED, [d], { env }); return d; };
  const raise = (main, req, at) => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: "acme/widgets", ...req }));
    const a = run(APPLY, ["--event", q, "--worktree", main, "--no-gh", "--no-live", "--at", at, "--json"], { env }); return { a, S: parse(a) }; };

  /* the tracking board of the fixture in a fresh repository: #62 filed and up next, #63 with a fill's own summary, #64 to start as a tracking issue,
     #65 already in progress with its issue board in the tree, #66 already in progress with no board here */
  const trackingRepo = name => {
    const main = path.join(sc, name), tdir = path.join(main, ...TF.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const t = copy(TRK); t.wip.current = ["java-floor.built", "okhttp-transport.built", "response-cache.built"];
    const set = (id, s) => { const r = row(t, id); r.asBuilt = { ...(r.asBuilt || {}), state: "pending", summary: s }; };
    set("http-core", FILED(62)); set("test-support", FILL_WORDS); set("url-policy", FILED(64)); set("okhttp-transport", FILED(65)); set("response-cache", FILED(66));
    wr(path.join(tdir, "plan.json"), JSON.stringify(t, null, 2) + "\n"); wr(path.join(tdir, "dashboard.html"), rd(PB));
    unitBoard(tdir, 65, "okhttp-transport", { sized: "2026-10-23T08:00:00Z" });
    run(EMBED, [tdir], { env });
    return { main, tdir };
  };

  guard("a sub-issue's sized: its unit Row's filing summary gives way to the start's plain fact; a fill's summary kept; a unit that is itself a tracking issue alike at its planning run's start", c => {
    const B = trackingRepo("us-main"), p0 = P(B.tdir);
    c.push(["the tracking board as laid passes check.js", checkOut(B.tdir).status === 0, fails(checkOut(B.tdir))]);
    const o0 = checkOut(B.tdir);
    c.push(["…check.js warns on #65, in progress with its issue board here and its summary still as at its filing", stale(o0, "okhttp-transport").length === 1, (o0.stdout || "").split(/\r?\n/).filter(l => /UNIT SUMMARY STALE/.test(l)).join(" | ")]);
    c.push(["…and not on #66, in progress with no board here (nothing tells it is no tracking issue)", stale(o0, "response-cache").length === 0, js(stale(o0, "response-cache"))]);
    const s62 = raise(B.main, { event: "sized", folder: `${TF}/62-http-core`, facts: { step: "plan", baseline: "abc1234" } }, "2026-11-03T02:17:16Z"), p1 = P(B.tdir);
    c.push(["#62's sized: applied", s62.a.status === 0 && s62.S.result === "ok", js([s62.a.status, s62.S.result, s62.S.error, s62.S.check])]);
    c.push(["…#62 in progress, its summary the start's plain fact", (p1.wip.current || []).includes("http-core.built") && sum(p1, "http-core") === STARTED(62), js([p1.wip.current, sum(p1, "http-core")])]);
    c.push(["…its state still pending (the board draws it in progress from wip.current)", ((row(p1, "http-core").asBuilt || {}).state || "pending") === "pending", js(row(p1, "http-core").asBuilt)]);
    c.push(["…the summary names the replacement", (s62.S.applied || []).some(x => x.includes(`http-core's summary "${STARTED(62)}"`)), js(s62.S.applied)]);
    c.push(["the catch-up at the same event: #65, already in progress, its board an issue board, takes the plain fact", sum(p1, "okhttp-transport") === STARTED(65) && (s62.S.applied || []).some(x => /okhttp-transport: asBuilt\.summary/.test(x)), js([sum(p1, "okhttp-transport"), s62.S.applied])]);
    c.push(["…#66, in progress with no board here, keeps its summary", sum(p1, "response-cache") === FILED(66), sum(p1, "response-cache")]);
    c.push(["…#63, not started, keeps the fill's summary; #64 its filing summary", sum(p1, "test-support") === FILL_WORDS && sum(p1, "url-policy") === FILED(64), js([sum(p1, "test-support"), sum(p1, "url-policy")])]);
    const s63 = raise(B.main, { event: "sized", folder: `${TF}/63-test-support`, facts: { step: "plan", baseline: "abc1234" } }, "2026-11-03T03:00:00Z"), p2 = P(B.tdir);
    c.push(["#63's sized: in progress, a summary that does not read as at its filing kept", s63.a.status === 0 && (p2.wip.current || []).includes("test-support.built") && sum(p2, "test-support") === FILL_WORDS, js([s63.a.status, s63.S.error, p2.wip.current, sum(p2, "test-support")])]);
    const s64 = raise(B.main, { event: "sized", folder: `${TF}/64-url-policy`, facts: { step: "architecture", baseline: "abc1234", grade: 4 } }, "2026-11-03T04:00:00Z"), p3 = P(B.tdir);
    const k64 = fs.existsSync(path.join(B.tdir, "64-url-policy", "plan.json")) ? P(path.join(B.tdir, "64-url-policy")).kind : null;
    c.push(["#64's sized as a tracking issue: its own board a tracking board", s64.a.status === 0 && k64 === "tracking", js([s64.a.status, s64.S.error, k64])]);
    c.push(["…in progress on the parent, its filing summary giving way to the start's plain fact like every unit's", (p3.wip.current || []).includes("url-policy.built") && sum(p3, "url-policy") === STARTED(64), js([p3.wip.current, sum(p3, "url-policy")])]);
    const o3 = checkOut(B.tdir);
    c.push(["check.js passes the tracking board, with no stale warning on #64 (itself a tracking issue), #66 (nothing tells) or the units replaced", o3.status === 0 && !stale(o3, "url-policy").length && !stale(o3, "response-cache").length && !stale(o3, "http-core").length && !stale(o3, "okhttp-transport").length, (o3.stdout || "").split(/\r?\n/).filter(l => /UNIT SUMMARY STALE|^FAIL/.test(l)).join(" | ")]);
  });

  guard("the catch-up at the tracking board's own next event; check.js warns on an in-progress unit still reading as filed, never on one replaced", c => {
    const B = trackingRepo("us-catch");
    const s = raise(B.main, { event: "sized", folder: `${TF}/62-http-core`, facts: { step: "plan", baseline: "abc1234" } }, "2026-11-03T02:17:16Z");
    const p = P(B.tdir); row(p, "http-core").asBuilt.summary = FILED(62); put(B.tdir, p);
    const o = checkOut(B.tdir);
    c.push(["#62 in progress, its board an issue board, its summary put back as at its filing: check.js warns, naming the plain fact, and passes", s.a.status === 0 && o.status === 0 && stale(o, "http-core").length === 1 && stale(o, "http-core")[0].includes(STARTED(62)), js([s.a.status, s.S.error, stale(o, "http-core"), fails(o)])]);
    const h = raise(B.main, { event: "halted", github: TRK.repo, issue: 55, folder: TF, facts: { waitingOn: "Verification case: an answer on the order of the units." } }, "2026-11-03T05:00:00Z"), p1 = P(B.tdir);
    c.push(["the tracking board's own event (halted): applied", h.a.status === 0 && h.S.result === "ok", js([h.a.status, h.S.result, h.S.error, h.S.check])]);
    c.push(["…#62 takes the start's plain fact, said in the summary", sum(p1, "http-core") === STARTED(62) && (h.S.applied || []).some(x => /http-core: asBuilt\.summary/.test(x)), js([sum(p1, "http-core"), h.S.applied])]);
    c.push(["…#66, with no board here, keeps its summary", sum(p1, "response-cache") === FILED(66), sum(p1, "response-cache")]);
    const o1 = checkOut(B.tdir);
    c.push(["…and check.js no longer warns on it", o1.status === 0 && !stale(o1, "http-core").length, (o1.stdout || "").split(/\r?\n/).filter(l => /UNIT SUMMARY STALE|^FAIL/.test(l)).join(" | ")]);
  });

  guard("backfill-start writes the start's plain fact as the standing rule does, a unit itself a tracking issue alike; one with no board here kept", c => {
    const main = path.join(sc, "us-backfill"), tdir = path.join(main, ...TF.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n"); fs.mkdirSync(path.join(main, "docs", "plans"), { recursive: true });
    const l = run(NEW, ["55", "http-client-stack", "--root", main, "--kind", "tracking", "--step", "none", "--at", "2026-11-20T01:00:00Z", "--repo", TRK.repo, "--baseline", TRK.baseline.sha, "--date", TRK.baseline.date, "--title", TRK.title, "--issue-title", TRK.issueTitle || TRK.title, "--function", TRK.function, "--systems", TRK.systems.map(s => s.slug).join(",")], { env });
    const rows = copy(TRK.rows).map(r => ({ ...r, unit: { n: r.unit.n, slug: r.unit.slug, issue: r.unit.issue, blockedBy: r.unit.blockedBy, versions: r.unit.versions, branch: null, folder: null, board: null }, asBuilt: { state: "pending", summary: FILED(r.unit.issue) } }));
    const f = wr(path.join(sc, `fields-${++n}.json`), js({ rows, impact: { ...copy(TRK.impact), units: (TRK.impact.units || []).map(u => ({ ...u, basis: "plan" })), changes: [] }, roadmap: TRK.roadmap || null, documents: TRK.documents || [] }));
    const fl = run(FILL, [tdir, "--fields", f, "--root", main], { env });
    const T61 = "2026-10-18T07:00:00Z", M61 = "2026-10-19T09:00:00Z", T47 = "2026-10-21T10:00:00Z", T62 = "2026-10-22T10:00:00Z", T63 = "2026-10-23T10:00:00Z";
    unitBoard(tdir, 61, "build-logic", { sized: T61, status: "built", asBuilt: { ...EX.asBuilt, merge: "806ce8e", sha: "806ce8e", pr: 89, date: M61.slice(0, 10), at: M61 }, milestones: EX.milestones });
    unitBoard(tdir, 47, "java-23-bytecode", { sized: T47 });
    unitBoard(tdir, 62, "http-core", { sized: T62, kind: "tracking" });
    run(EMBED, [tdir], { env });
    c.push(["the tracking board laid not started and filled", l.status === 0 && fl.status === 0, js([l.status, (l.stderr || "").slice(0, 200), fl.status, (fl.stdout || fl.stderr || "").slice(-200)])]);
    const raiseBf = (k, at) => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: TRK.repo, issue: 55, event: "backfill-start", folder: TF, facts: { unit: k, at } }));
      const a = run(APPLY, ["--event", q, "--worktree", main, "--main", main, "--no-gh", "--no-live", "--json"], { env }); return { a, S: parse(a) }; };
    const a61 = raiseBf(61, T61), p61 = P(tdir);
    c.push(["#61 (its board landed): the start's plain fact written, then replaced by its landing's", a61.a.status === 0 && (a61.S.applied || []).some(x => x.includes(`build-logic's summary "${STARTED(61)}"`)) && /^#61 landed through PR #89 as 806ce8e\.$/.test(sum(p61, "build-logic")), js([a61.a.status, a61.S.result, a61.S.refused, a61.S.error, sum(p61, "build-logic")])]);
    const a47 = raiseBf(47, T47), p47 = P(tdir);
    c.push(["#47 (its issue board here, not landed): in progress, the start's plain fact as its summary", a47.a.status === 0 && (p47.wip.current || []).includes("java-floor.built") && sum(p47, "java-floor") === STARTED(47), js([a47.a.status, a47.S.refused, a47.S.error, p47.wip.current, sum(p47, "java-floor")])]);
    const a62 = raiseBf(62, T62), p62 = P(tdir);
    /* the worked example's data gives #62's tracking board a plan merge on record (wip.landing, PR #59) and no unit rows */
    c.push(["#62 (its board here a tracking board whose plan has landed, no unit of its started): started, then pending again, out of wip.current, its summary the plan's landing", a62.a.status === 0 && !(p62.wip.current || []).includes("http-core.built") && sum(p62, "http-core") === "Filed as #62; its plan landed through PR #59; its units are filed next." && (a62.S.applied || []).some(x => x.includes(`http-core's summary "${STARTED(62)}"`)), js([a62.a.status, a62.S.refused, a62.S.error, p62.wip.current, sum(p62, "http-core"), a62.S.applied])]);
    const a63 = raiseBf(63, T63), p63 = P(tdir);
    c.push(["#63 (no board here): in progress, its filing summary kept, nothing telling what it is", a63.a.status === 0 && (p63.wip.current || []).includes("test-support.built") && sum(p63, "test-support") === FILED(63), js([a63.a.status, a63.S.refused, a63.S.error, sum(p63, "test-support")])]);
    const o = checkOut(tdir);
    c.push(["check.js passes, with no stale warning on #47 (replaced), #62 (a tracking issue) or #63 (nothing tells)", o.status === 0 && !stale(o, "java-floor").length && !stale(o, "http-core").length && !stale(o, "test-support").length, (o.stdout || "").split(/\r?\n/).filter(l => /UNIT SUMMARY STALE|^FAIL/.test(l)).join(" | ")]);
  });

  guard("lib.js: the start's plain fact and the catch-up's rule", c => {
    const lib = require(sk("plan/scripts/lib.js"));
    c.push(["startedSummary(): the plain fact, and STARTED_SUMMARY reads it", lib.startedSummary(62) === STARTED(62) && lib.STARTED_SUMMARY.test(STARTED(62)) && !lib.STARTED_SUMMARY.test(FILED(62)), lib.startedSummary(62)]);
    c.push(["unitLeft(): a landed unit still carrying the start's plain fact has its summary left to write", lib.unitLeft({ impact: null }, { id: "x", asBuilt: { state: "landed", summary: STARTED(62) } }).includes("summary"), js(lib.unitLeft({ impact: null }, { id: "x", asBuilt: { state: "landed", summary: STARTED(62) } }))]);
    c.push(["unitIsTracking(): a Row mirroring its own units' runs is a tracking issue; no board and no mirror tells nothing", lib.unitIsTracking(null, { unit: { issue: 9, runs: [] } }) === true && lib.unitIsTracking(sc, { unit: { issue: 9 } }) === null, js([lib.unitIsTracking(null, { unit: { issue: 9, runs: [] } }), lib.unitIsTracking(sc, { unit: { issue: 9 } })])]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wc-unit-start");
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
