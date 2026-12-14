// The cases of the event's time held to its arrival (plan/RULES.md §4, "The event's time"; the team's brief, Board lanes), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-arrival.js [--out <dir>].
// The trigger: runs sent facts.at guessed or rounded, at every session start. The team passes each run's event with its arrival time,
// apply-event.js --arrived <UTC ISO>: a facts.at that is missing, or more than ARRIVAL_TOLERANCE_S (2 minutes) from the arrival, is
// replaced by the arrival time and the summary's arrival line says so; one within it is kept, with no line. The raised time of an open point
// the event newly raises and the resolved time of one it newly resolves are held to bounds, not to closeness (
// KotlinBottools #23: a run reads them from the clock at the moment and reports them in its next event, many minutes later, and the
// closeness replaced a true reading): a missing one is stamped at the arrival; one is kept when it is not after the arrival plus the
// tolerance and, for a resolved time, not before the last event that still showed the point open (the point's shownOpen, the time of the
// last event of the run's that raised it or listed it again unresolved; on a point raised before the
// field, the board's last event, wip.event, where it is a report of the run's); only one outside those bounds is replaced by the arrival time, the arrival line naming the bound it
// crossed. A newly raised point has no earlier event showing it open, so only the upper bound binds it; a point carried forward with the
// board's times is not read. Without --arrived (team-raised events, backfills) nothing changes; --at still wins; an --arrived that is no
// ISO time with its zone is a usage error. No case opens a browser. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");

module.exports = function casesArrival(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the event's time held to its arrival (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "arrival"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js");
  const EX = J("plan/examples/38-handshake-empty-name/plan.json");
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  const STEPS = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
  const T0 = "2026-11-03T03:28:38Z", A = "2026-11-03T05:00:00Z";
  const sec = s => new Date(Date.parse(A) + s * 1000).toISOString().replace(/\.\d+Z$/, "Z");
  const STG = (a, b) => [{ id: "S1", name: "Stage one", state: a }, { id: "S2", name: "Stage two", state: b }];
  /* a board in implementation, from the worked example: its first stage current */
  const board = () => { const x = copy(EX), ids = x.rows.map(r => r.id); Object.assign(x, { status: "building", asBuilt: null }); x.rows.forEach(r => { r.asBuilt.state = "pending"; delete r.asBuilt.statements; });
    x.milestones = x.milestones.filter(m => m.column !== "built"); if (x.impact) x.impact.basis = "plan";
    x.wip = { ...x.wip, step: "implementation", since: T0, updated: T0, current: ["built"], questions: [], research: null, open: [], qa: [], plan: null, remediation: null, history: {}, waits: [],
      stages: STG("current", "todo").map(s => ({ ...s, rows: [ids[0]] })), steps: STEPS.slice(), event: { name: "branch-cut", at: T0 } }; return x; };
  let n = 0;
  const lay = () => { const plan = board(), root = path.join(sc, `b-${++n}`), dir = path.join(root, ...plan.folder.split("/"));
    wr(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB)); const e = run(EMBED, [dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300)); return { root, dir, plan }; };
  /* one implementation-stage raised on a fresh board; `at` the facts.at sent (undefined: none), `flags` the options beyond the fixed ones */
  const ev = (at, flags) => { const B = lay(), facts = { stage: "S1", stages: STG("done", "current"), ...(at === undefined ? {} : { at }) };
    const rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: B.plan.repo, issue: B.plan.issue, event: "implementation-stage", folder: B.plan.folder, facts }));
    const a = run(APPLY, ["--event", rq, "--worktree", B.root, "--no-gh", "--no-live", ...(flags || [])]), json = (flags || []).includes("--json"), S = json ? parse(a) : null;
    let p = null; try { p = JSON.parse(rd(path.join(B.dir, "plan.json"))); } catch (e) { /* none */ }
    return { a, S, p, stamp: p && p.wip && p.wip.event && p.wip.event.name === "implementation-stage" ? p.wip.event.at : null }; };
  const arrivalLines = a => (a.stdout || "").split(/\r?\n/).filter(l => /^arrival: /.test(l));
  /* the open points' times (KotlinBottools #23): a fresh board whose wip.open is `open` (the points it holds from before) and whose last
     event is `event`, where given (else the branch cut, at T0); `send` raises one implementation-stage on a board, `again` raising the same
     request a second time */
  const boardWith = (open, event) => { const B = lay(); if (open || event) { const p0 = JSON.parse(rd(path.join(B.dir, "plan.json"))); if (open) p0.wip.open = open; if (event) p0.wip.event = event;
      wr(path.join(B.dir, "plan.json"), JSON.stringify(p0, null, 2) + "\n"); const e = run(EMBED, [B.dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300)); }
    return B; };
  const send = (B, facts, flags, again) => {
    const rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: B.plan.repo, issue: B.plan.issue, event: "implementation-stage", folder: B.plan.folder, facts }));
    const go = () => run(APPLY, ["--event", rq, "--worktree", B.root, "--no-gh", "--no-live", "--json", ...(flags || [])]);
    const a = go(), S = parse(a), a2 = again ? go() : null, S2 = a2 ? parse(a2) : null;
    let p = null; try { p = JSON.parse(rd(path.join(B.dir, "plan.json"))); } catch (e) { /* none */ }
    const pt = t => p && p.wip && (p.wip.open || []).find(x => x && x.text === t) || null;
    return { a, S, a2, S2, p, pt }; };
  /* the report that ends the first stage, with facts.open, on a fresh board holding `held` */
  const evOpen = (at, open, flags, held, again) => send(boardWith(held), { stage: "S1", stages: STG("done", "current"), at, open }, flags, again);
  const P1 = "A plan inconsistency the build met in stage one.", P2 = "A second point, carried from an earlier stage.";
  const who = t => `open point "${t.slice(0, 40)}"`;
  /* a board on which a real event raised P1 at `r`: a report of the first stage, still current, raised without --arrived, so its time is
     the one sent and it is the board's last event; `resolveOn` then ends the stage on that board, with facts.open */
  const raisedOn = r => { const B = lay(), x = send(B, { stage: "S1", stages: STG("current", "todo"), at: r, open: [{ text: P1 }] }, []);
    if (x.a.status !== 0 || !x.pt(P1) || x.pt(P1).resolved != null || ((x.p.wip || {}).event || {}).at !== r) throw new Error("raising P1: " + js([x.a.status, x.S.error, x.pt(P1), x.p && x.p.wip && x.p.wip.event]));
    return B; };
  const resolveOn = (B, at, open, flags, again) => send(B, { stage: "S1", stages: STG("done", "current"), at, open }, flags, again);
  /* the time the event that raises P1 happened at, half an hour before the arrival */
  const R = sec(-1800);

  guard("apply-event.js --arrived: a facts.at within 2 minutes of the arrival is kept, with no arrival line", c => {
    const w = ev(sec(-90), ["--arrived", A, "--json"]);
    c.push(["90 s before the arrival: stamped at facts.at, the summary's arrival empty", w.a.status === 0 && w.stamp === sec(-90) && w.S.arrival == null, js([w.a.status, w.stamp, w.S.arrival, w.S.error])]);
    const f = ev(sec(100), ["--arrived", A, "--json"]);
    c.push(["100 s after the arrival (a run's clock ahead): kept too", f.a.status === 0 && f.stamp === sec(100) && f.S.arrival == null, js([f.stamp, f.S.arrival, f.S.error])]);
    const e = ev(sec(-120), ["--arrived", A, "--json"]);
    c.push(["exactly 120 s off: within the tolerance, kept", e.a.status === 0 && e.stamp === sec(-120) && e.S.arrival == null, js([e.stamp, e.S.arrival, e.S.error])]);
    const t = ev(sec(-60), ["--arrived", A]);
    c.push(["…and the key: value summary prints no arrival line", t.a.status === 0 && t.stamp === sec(-60) && arrivalLines(t.a).length === 0, js([t.stamp, arrivalLines(t.a)])]);
  });

  guard("apply-event.js --arrived: a facts.at more than 2 minutes off is replaced by the arrival time, and the summary says so", c => {
    const o = ev(sec(-121), ["--arrived", A, "--json"]);
    c.push(["121 s before the arrival: stamped at the arrival, the line names both times and the offset", o.a.status === 0 && o.stamp === A && o.S.arrival === `facts.at ${sec(-121)} replaced by arrival ${A} (off by 121 s, over 2 min)`, js([o.a.status, o.stamp, o.S.arrival, o.S.error])]);
    const r = ev("2026-11-03T00:00:00Z", ["--arrived", A, "--json"]);
    c.push(["a rounded facts.at (midnight, 5 hours before): replaced, off by 18000 s", r.a.status === 0 && r.stamp === A && r.S.arrival === `facts.at 2026-11-03T00:00:00Z replaced by arrival ${A} (off by 18000 s, over 2 min)`, js([r.stamp, r.S.arrival, r.S.error])]);
    const f = ev(sec(600), ["--arrived", A, "--json"]);
    c.push(["a facts.at 10 minutes ahead of the arrival: replaced too", f.a.status === 0 && f.stamp === A && /off by 600 s, over 2 min\)$/.test(f.S.arrival || ""), js([f.stamp, f.S.arrival])]);
    const m = ev("2026-11-03T00:00:00Z", ["--arrived", "2026-11-03T06:00:00.250+01:00", "--json"]);
    c.push(["an arrival with milliseconds and a zone offset: read as UTC, the event stamped in whole seconds", m.a.status === 0 && m.stamp === A && m.S.arrival === `facts.at 2026-11-03T00:00:00Z replaced by arrival ${A} (off by 18000 s, over 2 min)`, js([m.stamp, m.S.arrival, m.S.error])]);
    const t = ev("2026-11-03T00:00:00Z", ["--arrived", A]);
    c.push(["the key: value summary prints the one arrival line", t.a.status === 0 && js(arrivalLines(t.a)) === js([`arrival: facts.at 2026-11-03T00:00:00Z replaced by arrival ${A} (off by 18000 s, over 2 min)`]), js(arrivalLines(t.a))]);
    const d = ev("2026-11-03T00:00:00Z", ["--arrived", A, "--json"]);
    c.push(["the trail entry and wip.updated take the arrival time too", d.a.status === 0 && d.p.wip.updated === A && !js(d.p).includes("2026-11-03T00:00:00Z"), js([d.p.wip.updated])]);
  });

  guard("apply-event.js --arrived: a missing facts.at is stamped at the arrival time, and the summary says so", c => {
    const m = ev(undefined, ["--arrived", A, "--json"]);
    c.push(["no facts.at: stamped at the arrival, the line says it was missing", m.a.status === 0 && m.stamp === A && m.S.arrival === `facts.at missing: stamped at arrival ${A}`, js([m.a.status, m.stamp, m.S.arrival, m.S.error])]);
    const e = ev("", ["--arrived", A, "--json"]);
    c.push(["an empty facts.at is read as missing", e.a.status === 0 && e.stamp === A && /^facts\.at missing/.test(e.S.arrival || ""), js([e.stamp, e.S.arrival, e.S.error])]);
    const b = ev("not a time", ["--arrived", A, "--json"]);
    c.push(["a facts.at that is no ISO time is not replaced: the refusal names it, nothing written", b.a.status === 1 && /is not an ISO time/.test(b.S.error || "") && b.stamp === null, js([b.a.status, b.S.error, b.S.arrival])]);
  });

  guard("apply-event.js without --arrived: unchanged; --at still wins; an --arrived that is no ISO time is a usage error", c => {
    const o = ev("2026-11-03T00:00:00Z", ["--json"]);
    c.push(["no --arrived, a facts.at far from any clock: stamped at facts.at, no arrival line", o.a.status === 0 && o.stamp === "2026-11-03T00:00:00Z" && o.S.arrival == null, js([o.stamp, o.S.arrival, o.S.error])]);
    const t0 = Date.now(), m = ev(undefined, ["--json"]), t1 = Date.now();
    c.push(["no --arrived, no facts.at: stamped now, as before", m.a.status === 0 && Date.parse(m.stamp) >= Math.floor(t0 / 1000) * 1000 && Date.parse(m.stamp) <= t1 && m.S.arrival == null, js([m.stamp, m.S.arrival, m.S.error])]);
    const a = ev("2026-11-03T00:00:00Z", ["--at", "2026-11-03T04:00:00Z", "--arrived", A, "--json"]);
    c.push(["--at with --arrived: --at stamps the event, the arrival line says the time was not held", a.a.status === 0 && a.stamp === "2026-11-03T04:00:00Z" && /^not held: --at 2026-11-03T04:00:00Z given \(arrival 2026-11-03T05:00:00Z\)$/.test(a.S.arrival || ""), js([a.stamp, a.S.arrival, a.S.error])]);
    ["2026-11-03 05:00:00", "2026-11-03T05:00:00", "yesterday"].forEach(bad => {
      const u = ev(sec(-90), ["--arrived", bad, "--json"]);
      c.push([`--arrived ${JSON.stringify(bad)}: exit 2, the usage names it, nothing written`, u.a.status === 2 && /--arrived takes the request's arrival time/.test(u.a.stderr) && u.stamp === null, js([u.a.status, (u.a.stderr || "").split(/\r?\n/).slice(-1)[0]])]);
    });
    const src = rd(APPLY), hold = src.slice(src.indexOf("function holdOpenTime("), src.indexOf("function lastShown("));
    c.push(["the open points' upper bound lies the same named tolerance after the arrival, and no closeness to the arrival is left in their hold", /Date\.parse\(arrived\) \+ ARRIVAL_TOLERANCE_S \* 1000/.test(hold) && !/Math\.abs/.test(hold), ""]);
    c.push(["the tolerance is one named constant, 120 s", /^const ARRIVAL_TOLERANCE_S = 120;$/m.test(src) && (src.match(/\b120\b/g) || []).length === 1, ""]);
  });

  guard("apply-event.js --arrived: a newly resolved open point's time inside its bounds is kept, however far from the arrival (not after the arrival plus the tolerance, not before the last event that still showed the point open)", c => {
    const k = resolveOn(raisedOn(R), sec(-105), [{ text: P1, resolved: sec(-622) }], ["--arrived", A]);
    c.push(["resolved 10 min 22 s before the arrival and after the event that raised it (KotlinBottools #23: read from the clock at the moment, reported in the next event): kept as sent, no arrival line",
      k.a.status === 0 && k.pt(P1) && k.pt(P1).resolved === sec(-622) && k.S.arrival == null, js([k.a.status, k.pt(P1), k.S.arrival, k.S.error])]);
    const e = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: R }], ["--arrived", A]);
    c.push(["resolved at the very time of the event that raised it: not before it, kept", e.a.status === 0 && e.pt(P1) && e.pt(P1).resolved === R && e.S.arrival == null, js([e.pt(P1), e.S.arrival, e.S.error])]);
    const u = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(120) }], ["--arrived", A]);
    c.push(["resolved 120 s after the arrival (a run's clock ahead): within the tolerance, kept", u.a.status === 0 && u.pt(P1) && u.pt(P1).resolved === sec(120) && u.S.arrival == null, js([u.pt(P1), u.S.arrival, u.S.error])]);
  });

  guard("apply-event.js --arrived: a resolved time outside its bounds is replaced by the arrival time, the summary naming the bound it crossed", c => {
    const f = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(121) }], ["--arrived", A]);
    c.push(["resolved 121 s after the arrival: resolved at the arrival, the line names the point, the field, the time sent, the time used and the reason",
      f.a.status === 0 && f.pt(P1) && f.pt(P1).resolved === A && f.S.arrival === `${who(P1)} resolved ${sec(121)} replaced by arrival ${A} (after the arrival)` && !js(f.p).includes(sec(121)),
      js([f.a.status, f.pt(P1), f.S.arrival, f.S.error])]);
    const b = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(-1801) }], ["--arrived", A]);
    c.push(["resolved 1 s before the event that raised it: resolved at the arrival, the reason names that event's time",
      b.a.status === 0 && b.pt(P1) && b.pt(P1).resolved === A && b.S.arrival === `${who(P1)} resolved ${sec(-1801)} replaced by arrival ${A} (before the point was last shown open, ${R})` && !js(b.p).includes(sec(-1801)),
      js([b.a.status, b.pt(P1), b.S.arrival, b.S.error])]);
    const g = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: "2026-11-03T01:00:00Z" }], ["--arrived", A]);
    c.push(["a rounded guess, hours before the point was raised: replaced the same way",
      g.a.status === 0 && g.pt(P1) && g.pt(P1).resolved === A && g.S.arrival === `${who(P1)} resolved 2026-11-03T01:00:00Z replaced by arrival ${A} (before the point was last shown open, ${R})`, js([g.pt(P1), g.S.arrival, g.S.error])]);
    /* the bound is the last event that still showed the point open, the point's shownOpen: a later report
       that lists the point again unresolved moves it; one that does not list it moves nothing (before the field, the board's last event did) */
    const B2 = raisedOn(R), R2 = sec(-900), mid = send(B2, { stage: "S1", stages: STG("current", "todo"), at: R2, detail: "Stage one, a second report." }, []);
    const l = resolveOn(B2, sec(-30), [{ text: P1, resolved: sec(-1200) }], ["--arrived", A]);
    c.push(["a later report of the run that did not list the point: it did not show it open, so a resolved time after the raising and before that report is kept, no arrival line",
      mid.a.status === 0 && ((mid.p.wip || {}).event || {}).at === R2 && mid.pt(P1).shownOpen === R && l.a.status === 0 && l.pt(P1) && l.pt(P1).resolved === sec(-1200) && l.S.arrival == null,
      js([mid.a.status, mid.S.error, mid.pt(P1), l.pt(P1), l.S.arrival, l.S.error])]);
    const B3 = raisedOn(R), mid3 = send(B3, { stage: "S1", stages: STG("current", "todo"), at: R2, detail: "Stage one, a second report.", open: [{ text: P1 }] }, []);
    const l3 = resolveOn(B3, sec(-30), [{ text: P1, resolved: sec(-1200) }], ["--arrived", A]);
    c.push(["a later report of the run that listed the point again unresolved: it showed it open, so the same resolved time, before that report, is replaced, the reason naming the report's time",
      mid3.a.status === 0 && mid3.pt(P1).shownOpen === R2 && l3.a.status === 0 && l3.pt(P1) && l3.pt(P1).resolved === A && l3.S.arrival === `${who(P1)} resolved ${sec(-1200)} replaced by arrival ${A} (before the point was last shown open, ${R2})`,
      js([mid3.a.status, mid3.S.error, mid3.pt(P1), l3.pt(P1), l3.S.arrival, l3.S.error])]);
    const t = evOpen("2026-11-03T00:00:00Z", [{ text: P1, resolved: sec(300) }], ["--arrived", A], [{ text: P1, raised: "implementation-stage S1" }]);
    c.push(["with facts.at held as well: the event's line first, then the open point's, on the one arrival line",
      t.a.status === 0 && t.S.arrival === `facts.at 2026-11-03T00:00:00Z replaced by arrival ${A} (off by 18000 s, over 2 min); ${who(P1)} resolved ${sec(300)} replaced by arrival ${A} (after the arrival)` && t.pt(P1).resolved === A,
      js([t.S.arrival, t.pt(P1), t.S.error])]);
    const o = evOpen(sec(-30), [{ text: P1, resolved: "2026-11-03T03:00:00Z" }], ["--arrived", A], [{ text: P1, raised: "implementation-stage S1", resolved: "2026-11-03T04:00:00Z" }]);
    c.push(["a point the board holds resolved, sent again with another time, one before the board's last event: replaced, the reason naming that event for what it is",
      o.a.status === 0 && o.pt(P1) && o.pt(P1).resolved === A && o.S.arrival === `${who(P1)} resolved 2026-11-03T03:00:00Z replaced by arrival ${A} (before the board's last event, ${T0})`, js([o.pt(P1), o.S.arrival, o.S.error])]);
  });

  guard("apply-event.js --arrived: a newly raised open point has no earlier event showing it open, so only the upper bound binds it", c => {
    const FAR = "2026-01-01T00:00:00Z", stamps = p => js(p).match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?Z/g) || [];
    const k = evOpen(sec(-30), [{ text: P1, raised: sec(-600) }], ["--arrived", A]);
    c.push(["raised 10 minutes before the arrival: kept, no arrival line; the board names the event that raised it",
      k.a.status === 0 && !!k.pt(P1) && !/^\d{4}-/.test(k.pt(P1).raised) && k.pt(P1).resolved == null && k.S.arrival == null, js([k.a.status, k.pt(P1), k.S.arrival, k.S.error])]);
    const h = evOpen(sec(-30), [{ text: P1, raised: FAR }], ["--arrived", A]);
    c.push(["raised months before the arrival, before every time the board records of the run: kept all the same, no arrival line",
      h.a.status === 0 && !!h.pt(P1) && h.S.arrival == null && stamps(h.p).length > 0 && stamps(h.p).every(x => Date.parse(x) > Date.parse(FAR)), js([h.pt(P1), h.S.arrival, h.S.error, stamps(h.p || {}).sort()[0]])]);
    const e = evOpen(sec(-30), [{ text: P1, raised: sec(120) }], ["--arrived", A]);
    c.push(["raised 120 s after the arrival: within the tolerance, kept", e.a.status === 0 && !!e.pt(P1) && e.S.arrival == null, js([e.pt(P1), e.S.arrival, e.S.error])]);
    const r = evOpen(sec(-30), [{ text: P1, raised: sec(121) }], ["--arrived", A]);
    c.push(["raised 121 s after the arrival: the arrival line names the point, the field, the time sent, the time used and the reason; the time never reaches the board, which names the event that raised it",
      r.a.status === 0 && r.S.arrival === `${who(P1)} raised ${sec(121)} replaced by arrival ${A} (after the arrival)` && !!r.pt(P1) && !/^\d{4}-/.test(r.pt(P1).raised) && r.pt(P1).resolved == null && !js(r.p).includes(sec(121)),
      js([r.a.status, r.S.arrival, r.pt(P1), r.S.error])]);
    const b = evOpen(sec(-30), [{ text: P1, raised: FAR, resolved: "2026-11-03T01:00:00Z" }], ["--arrived", A]);
    c.push(["raised and resolved in the same event, both before the board's last event: no event showed it open before, both kept, no arrival line",
      b.a.status === 0 && b.pt(P1) && b.pt(P1).resolved === "2026-11-03T01:00:00Z" && b.S.arrival == null, js([b.pt(P1), b.S.arrival, b.S.error])]);
    const t = evOpen(sec(-30), [{ text: P1, raised: sec(900), resolved: sec(400) }], ["--arrived", A]);
    c.push(["raised and resolved in the same event, both after the arrival plus the tolerance: both replaced, two reasons on the one arrival line",
      t.a.status === 0 && t.pt(P1) && t.pt(P1).resolved === A && t.S.arrival === `${who(P1)} resolved ${sec(400)} replaced by arrival ${A} (after the arrival); ${who(P1)} raised ${sec(900)} replaced by arrival ${A} (after the arrival)`,
      js([t.pt(P1), t.S.arrival, t.S.error])]);
  });

  guard("apply-event.js --arrived: where the board holds no time for the lower bound, only the upper bound applies", c => {
    const HELD = [{ text: P1, raised: "implementation-stage S1" }], facts = { stage: "S1", stages: STG("done", "current"), at: sec(-30), open: [{ text: P1, resolved: sec(-600) }] };
    const own = send(boardWith(HELD, { name: "implementation-stage", at: sec(-300) }), facts, ["--arrived", A]);
    c.push(["the board's last event a report of the run's, 5 minutes before the arrival: a resolved time 10 minutes before the arrival is replaced",
      own.a.status === 0 && own.pt(P1) && own.pt(P1).resolved === A && own.S.arrival === `${who(P1)} resolved ${sec(-600)} replaced by arrival ${A} (before the point was last shown open, ${sec(-300)})`, js([own.a.status, own.pt(P1), own.S.arrival, own.S.error])]);
    const team = send(boardWith(HELD, { name: "state-boards", at: sec(-300) }), facts, ["--arrived", A]);
    c.push(["the board's last event one the team raised (state-boards), at the same time: no report of the run's, so the same resolved time is kept, no arrival line",
      team.a.status === 0 && team.pt(P1) && team.pt(P1).resolved === sec(-600) && team.S.arrival == null, js([team.a.status, team.pt(P1), team.S.arrival, team.S.error])]);
    const ahead = send(boardWith(HELD, { name: "implementation-stage", at: sec(3600) }), facts, ["--arrived", A]);
    c.push(["the board's last event stamped an hour after the arrival, a time no bound keeps: it bounds nothing, the resolved time is kept",
      ahead.a.status === 0 && ahead.pt(P1) && ahead.pt(P1).resolved === sec(-600) && ahead.S.arrival == null, js([ahead.a.status, ahead.pt(P1), ahead.S.arrival, ahead.S.error])]);
    const src = rd(APPLY), tm = /^const TEAM_RAISED = (\[[^\]]*\]);$/m.exec(src), rules = /The team-raised events \(([^)]*)\)/.exec(rd(sk("plan/RULES.md")));
    const inScript = tm ? JSON.parse(tm[1]).slice().sort() : null, inRules = rules ? (rules[1].match(/`[\w-]+`/g) || []).map(x => x.slice(1, -1)).sort() : null;
    c.push(["the events the team raises are the ones plan/RULES.md §4 names, the same list in the script", !!inScript && !!inRules && inScript.length > 0 && js(inScript) === js(inRules), js([inScript, inRules])]);
  });

  guard("apply-event.js --arrived: a missing time is stamped at the arrival; a point carried forward and a value that is no time are not read", c => {
    const m = evOpen(sec(-30), [{ text: P1, resolved: true }], ["--arrived", A], [{ text: P1, raised: "implementation-stage S1" }]);
    c.push(["resolved: true on a point the board holds open: resolved at the arrival, the line says the time was missing",
      m.a.status === 0 && m.pt(P1) && m.pt(P1).resolved === A && m.S.arrival === `${who(P1)} resolved missing: stamped at arrival ${A}`, js([m.pt(P1), m.S.arrival, m.S.error])]);
    const r = evOpen(sec(-30), [{ text: P2 }], ["--arrived", A]);
    c.push(["a newly raised point with no raised time: the line says it was missing; the board names the event that raised it", r.a.status === 0 && r.pt(P2) && !!r.pt(P2).raised && r.S.arrival === `${who(P2)} raised missing: stamped at arrival ${A}`, js([r.pt(P2), r.S.arrival, r.S.error])]);
    const OLD = "2026-11-03T01:00:00Z";
    const cf = evOpen(sec(-30), [{ text: P1, raised: OLD, resolved: OLD }, { text: P2, raised: OLD }], ["--arrived", A],
      [{ text: P1, raised: "implementation-stage S1", resolved: OLD }, { text: P2, raised: "implementation-stage S1" }]);
    c.push(["a resolved point and an open one carried forward with the board's times, hours before the board's last event: untouched, no arrival line",
      cf.a.status === 0 && cf.pt(P1).resolved === OLD && cf.pt(P2) && cf.pt(P2).resolved == null && cf.S.arrival == null, js([cf.pt(P1), cf.pt(P2), cf.S.arrival, cf.S.error])]);
    const sn = evOpen(sec(-30), [{ text: P1, raised: "implementation-stage S1", resolved: "Settled by the plan's amendment." }], ["--arrived", A]);
    c.push(["a value that is no time (a stage's label for raised, a sentence for resolved): kept, no arrival line", sn.a.status === 0 && sn.pt(P1).resolved === "Settled by the plan's amendment." && sn.S.arrival == null, js([sn.pt(P1), sn.S.arrival, sn.S.error])]);
  });

  guard("apply-event.js --arrived: the same event raised again with the same arrival is a duplicate, whichever way its open point's time was held", c => {
    const dup = x => x.a.status === 0 && x.S.result !== "duplicate" && x.a2.status === 0 && x.S2.result === "duplicate";
    const up = evOpen(sec(-30), [{ text: P1, raised: sec(900), resolved: sec(400) }], ["--arrived", A], null, true);
    c.push(["a time replaced for the upper bound: a duplicate, the board keeps the arrival time", dup(up) && up.pt(P1).resolved === A, js([up.S.result, up.S2.result, up.pt(P1), up.S2.error])]);
    const lo = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(-1801) }], ["--arrived", A], true);
    c.push(["a time replaced for the lower bound: a duplicate, the board keeps the arrival time", dup(lo) && lo.pt(P1).resolved === A, js([lo.S.result, lo.S2.result, lo.pt(P1), lo.S2.error])]);
    const ms = evOpen(sec(-30), [{ text: P1, resolved: true }], ["--arrived", A], [{ text: P1, raised: "implementation-stage S1" }], true);
    c.push(["a missing time stamped at the arrival: a duplicate", dup(ms) && ms.pt(P1).resolved === A, js([ms.S.result, ms.S2.result, ms.pt(P1), ms.S2.error])]);
    const kp = resolveOn(raisedOn(R), sec(-105), [{ text: P1, resolved: sec(-622) }], ["--arrived", A], true);
    c.push(["a time kept: a duplicate, the board keeps the time sent", dup(kp) && kp.pt(P1).resolved === sec(-622), js([kp.S.result, kp.S2.result, kp.pt(P1), kp.S2.error])]);
    /* the board's times out of order: the event's own time before the board's last event, the resolved time between the two. Raised again,
       the event finds its own record as the board's last event, a bound the time now meets: the arrival time it stamped stays all the same */
    const oo = resolveOn(raisedOn(sec(50)), sec(-30), [{ text: P1, resolved: sec(10) }], ["--arrived", A], true);
    c.push(["the event's own time before the board's last event and the resolved time between them: replaced for the lower bound, and raised again still a duplicate, the board keeping the arrival time",
      dup(oo) && oo.S.arrival === `${who(P1)} resolved ${sec(10)} replaced by arrival ${A} (before the point was last shown open, ${sec(50)})` && oo.pt(P1).resolved === A, js([oo.S.result, oo.S.arrival, oo.S2.result, oo.pt(P1), oo.S2.error])]);
  });

  guard("apply-event.js: an open point's times without --arrived, or with --at, are kept as sent, whatever the bounds", c => {
    const o = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(-3600) }, { text: P2, raised: sec(900), resolved: sec(600) }], []);
    c.push(["no --arrived: a resolved time before the event that raised the point, and times after any arrival, kept as sent, no arrival line",
      o.a.status === 0 && o.pt(P1) && o.pt(P1).resolved === sec(-3600) && o.pt(P2) && o.pt(P2).resolved === sec(600) && o.S.arrival == null, js([o.a.status, o.pt(P1), o.pt(P2), o.S.arrival, o.S.error])]);
    const t = evOpen(sec(-30), [{ text: P1, resolved: true }], []);
    c.push(["no --arrived, resolved: true: kept true", t.a.status === 0 && t.pt(P1).resolved === true && t.S.arrival == null, js([t.pt(P1), t.S.arrival])]);
    const a = resolveOn(raisedOn(R), sec(-30), [{ text: P1, resolved: sec(-3600) }, { text: P2, raised: sec(900), resolved: sec(600) }], ["--at", "2026-11-03T04:40:00Z", "--arrived", A]);
    c.push(["--at with --arrived: the same times kept as sent, the line says only that the time was not held",
      a.a.status === 0 && a.pt(P1) && a.pt(P1).resolved === sec(-3600) && a.pt(P2) && a.pt(P2).resolved === sec(600) && /^not held: --at 2026-11-03T04:40:00Z given \(arrival 2026-11-03T05:00:00Z\)$/.test(a.S.arrival || ""), js([a.a.status, a.pt(P1), a.pt(P2), a.S.arrival, a.S.error])]);
  });

  /* an open point's shownOpen: the time of the last
     event of the run's that showed the point open, written by the event that raises it and moved by each later one that lists it again
     unresolved, never back, never by a team-raised event; the lower bound of its resolved time. A point from before the field has none until
     an event lists it again, and is bounded by the board's last event meanwhile (the group above, "where the board holds no time") */
  guard("apply-event.js: an open point stores shownOpen, the time of the last event that showed it open, and its resolved time is bounded by it", c => {
    const CHECK = sk("plan/scripts/check.js");
    const k = evOpen("2026-11-03T00:00:00Z", [{ text: P1 }], ["--arrived", A]);
    c.push(["the event that raises a point writes shownOpen, the event's own time as held to its arrival (here the arrival, facts.at being 5 hours off)",
      k.a.status === 0 && k.pt(P1) && k.pt(P1).shownOpen === A && k.pt(P1).shownOpen === k.p.wip.event.at, js([k.a.status, k.pt(P1), k.p && k.p.wip.event, k.S.error])]);
    const r = raisedOn(R), x = JSON.parse(rd(path.join(r.dir, "plan.json"))).wip.open.find(o => o.text === P1);
    c.push(["without --arrived the event's time as sent", !!x && x.shownOpen === R, js(x)]);
    const d = send(boardWith(), { stage: "S1", stages: STG("current", "todo"), at: sec(-30), open: [{ text: P1 }] }, ["--arrived", A], true);
    c.push(["the same event raised again: a duplicate, shownOpen unchanged", d.a.status === 0 && d.S2 && d.S2.result === "duplicate" && d.pt(P1).shownOpen === sec(-30), js([d.S.result, d.S2 && d.S2.result, d.pt(P1)])]);
    /* a point from before the field: none until an event lists it again; then the bound is that event */
    const HELD = [{ text: P1, raised: "implementation-stage S1" }], B = boardWith(HELD, { name: "implementation-stage", at: sec(-1500) });
    const lst = send(B, { stage: "S1", stages: STG("current", "todo"), at: sec(-1200), detail: "Stage one, a second report.", open: [{ text: P1 }] }, ["--arrived", sec(-1190)]);
    const res = resolveOn(B, sec(-30), [{ text: P1, resolved: sec(-1300) }], ["--arrived", A]);
    c.push(["a point from before the field, listed again unresolved: it takes that event's time, and a resolved time before it is replaced, the reason naming it",
      lst.a.status === 0 && lst.pt(P1).shownOpen === sec(-1200) && res.a.status === 0 && res.pt(P1).resolved === A && res.S.arrival === `${who(P1)} resolved ${sec(-1300)} replaced by arrival ${A} (before the point was last shown open, ${sec(-1200)})`,
      js([lst.pt(P1), lst.S.error, res.pt(P1), res.S.arrival, res.S.error])]);
    const old = send(boardWith(HELD), { stage: "S1", stages: STG("done", "current"), at: sec(-30), detail: "Stage one done." }, ["--arrived", A]);
    c.push(["a point from before the field that no event lists: no shownOpen written (none is guessed)", old.a.status === 0 && old.pt(P1) && !("shownOpen" in old.pt(P1)), js(old.pt(P1))]);
    const src = rd(APPLY);
    c.push(["a team-raised event moves no shownOpen, and a later listing never moves it back (the script's rule)", /const shownAt = \(now, ev\) => lib\.isTime\(now\) && !TEAM_RAISED\.includes\(ev\) \? now : null;/.test(src) && src.includes("Date.parse(shown) > Date.parse(have.shownOpen)"), "apply-event.js shownAt(), mergeOpen()"]);
    /* a retime of the event that raised it moves the stored time with it */
    const RT = raisedOn(R), rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: RT.plan.repo, issue: RT.plan.issue, event: "retime", folder: RT.plan.folder, facts: { event: "implementation-stage", from: R, to: sec(-1860), reason: "the run's clock read a minute late" } }));
    const rt = run(APPLY, ["--event", rq, "--worktree", RT.root, "--no-gh", "--no-live", "--json"]), rp = JSON.parse(rd(path.join(RT.dir, "plan.json"))), rpt = rp.wip.open.find(o => o.text === P1);
    c.push(["a retime of the event that raised the point moves its shownOpen too", rt.status === 0 && rpt && rpt.shownOpen === sec(-1860), js([rt.status, (rt.stdout || "").slice(-300), rpt])]);
    /* check.js holds the field to its form */
    const bad = (val, re) => { const Bc = boardWith([{ text: P1, raised: "implementation-stage S1", shownOpen: val }]), ck = run(CHECK, [Bc.dir]); return ck.status !== 0 && re.test(ck.stdout || ""); };
    c.push(["check.js fails a shownOpen that is no UTC time", bad("yesterday", /wip\.open\[0\]\.shownOpen is the UTC ISO time/) && bad("2026-11-03T04:00:00+02:00", /wip\.open\[0\]\.shownOpen is the UTC ISO time/), "check.js wip.open"]);
    const good = boardWith([{ text: P1, raised: "implementation-stage S1", shownOpen: T0 }]), gk = run(CHECK, [good.dir]);
    c.push(["check.js passes a board whose point carries it, and one from before the field without it", gk.status === 0 && run(CHECK, [boardWith(HELD).dir]).status === 0, (gk.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).join(" | ")]);
  });

  /* A late update is the one exception (plan/RULES.md §4, "The event's time"; §3, "The late update"): raised with --arrived as every event of the run's,
     its missing facts.at is not stamped and no arrival line is written; the arrival moves wip.updated alone, never back; a facts.at or an --at refuses it */
  guard("apply-event.js --arrived: a late update carries no time, takes none, and moves wip.updated alone, never back", c => {
    const atPlan = () => { const B = lay(), p0 = JSON.parse(rd(path.join(B.dir, "plan.json")));
      Object.assign(p0.wip, { step: "plan", since: T0, updated: T0, current: ["considered", "verdict"], stages: [], event: { name: "plan-stage", at: T0 }, detail: "Checked.",
        plan: { state: "writing", since: T0, stages: [{ id: "write", state: "done", started: T0, finished: T0, report: "Drafted." }, { id: "check", state: "done", started: T0, report: "Checked." }, { id: "consequences", state: "todo" }, { id: "report", state: "current", started: T0 }] } });
      p0.status = "planned"; wr(path.join(B.dir, "plan.json"), JSON.stringify(p0, null, 2) + "\n"); const e = run(EMBED, [B.dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300)); return B; };
    const late = (B, facts, flags) => { const rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: B.plan.repo, issue: B.plan.issue, event: "late-update", folder: B.plan.folder, facts }));
      const a = run(APPLY, ["--event", rq, "--worktree", B.root, "--no-gh", "--no-live", "--json", ...(flags || [])]); let p = null; try { p = JSON.parse(rd(path.join(B.dir, "plan.json"))); } catch (e) { /* none */ } return { a, S: parse(a), p }; };
    const B = atPlan(), r = late(B, { event: "plan-stage", stage: "consequences", detail: "consequences.md written." }, ["--arrived", A]);
    const st = r.p && r.p.wip.plan.stages.find(x => x.id === "consequences");
    c.push(["applied with no time: the stage done, late, no started or finished", r.a.status === 0 && st && st.state === "done" && st.late === true && !("started" in st) && !("finished" in st), js([r.S.error, st])]);
    c.push(["its missing facts.at is not stamped: no arrival line", r.S.arrival == null, js(r.S.arrival)]);
    c.push(["the arrival moves wip.updated alone: wip.event, the detail and the trail as they were", r.p.wip.updated === A && js(r.p.wip.event) === js({ name: "plan-stage", at: T0 }) && r.p.wip.detail === "Checked." && js(r.p.trail) === js(B.plan.trail), js([r.p.wip.updated, r.p.wip.event])]);
    const back = late(B, { event: "plan-stage", stage: "consequences", detail: "consequences.md written, its follow-ups named." }, ["--arrived", sec(-3600)]);
    c.push(["an earlier arrival never moves wip.updated back", back.a.status === 0 && back.p.wip.updated === A && back.p.wip.plan.stages.find(x => x.id === "consequences").report === "consequences.md written, its follow-ups named.", js([back.S.error, back.p.wip.updated])]);
    const pre = rd(path.join(B.dir, "plan.json"));
    const withAt = late(B, { event: "plan-stage", stage: "consequences", detail: "x", at: A }, ["--arrived", A]), withOpt = late(B, { event: "plan-stage", stage: "consequences", detail: "x" }, ["--at", A]);
    c.push(["a facts.at refuses it, and so does --at; nothing written", withAt.a.status === 1 && /carries no facts\.at/.test(withAt.S.error || "") && withOpt.a.status === 1 && /raised with --at/.test(withOpt.S.error || "") && rd(path.join(B.dir, "plan.json")) === pre, js([withAt.S.error, withOpt.S.error])]);
    c.push(["a plan-stage at the same board still has its facts.at held to the arrival", (() => { const rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: B.plan.repo, issue: B.plan.issue, event: "plan-stage", folder: B.plan.folder, facts: { stage: "report", detail: "x" } }));
      const a = run(APPLY, ["--event", rq, "--worktree", B.root, "--no-gh", "--no-live", "--json", "--arrived", sec(60)]), S = parse(a); return a.status === 0 && S.result === "nothing" && /facts\.at missing: stamped at arrival/.test(S.arrival || ""); })(), "the stage open: nothing written, the arrival line still said"]);
  });

  /* a run's event delivered after a newer one (plan/RULES.md §4, "A late delivery"), as KotlinBottools #64 met it: two stage reports held
     back and delivered after the report that replaced them, their facts.at an hour old, the arrival check had replaced it with the arrival
     and the older state was applied over the newer one, a done stage reopened and the current one put back to todo */
  guard("apply-event.js --arrived: an event delivered after a newer one writes nothing and takes nothing back", c => {
    const G = (s1, s2, s3, s4) => [{ id: "S1", name: "Stage one", state: s1 }, { id: "S2", name: "Stage two", state: s2 }, { id: "S3", name: "Stage three", state: s3 }, { id: "S4", name: "Stage four", state: s4 }];
    const at1 = sec(-3600), at2 = sec(-3000), at3 = sec(-2400);
    /* the run's reports as the board took them, each arriving within seconds; the second then delivered an hour late, at A */
    const B = lay(), r1 = send(B, { stage: "S1", stages: G("done", "current", "todo", "todo"), at: at1 }, ["--arrived", sec(-3590)]);
    const r3 = send(B, { stage: "S3", stages: G("done", "done", "done", "current"), at: at3, detail: "Stage three built and checked." }, ["--arrived", sec(-2390)]);
    c.push(["the newer reports applied at their own times", r1.a.status === 0 && r3.a.status === 0 && r3.p.wip.event.at === at3 && r3.p.wip.stages.find(x => x.id === "S4").state === "current", js([r1.S.error, r3.S.error, r3.p && r3.p.wip.event])]);
    const pre = rd(path.join(B.dir, "plan.json")), html = rd(path.join(B.dir, "dashboard.html"));
    const late = send(B, { stage: "S2", stages: G("done", "done", "current", "todo"), at: at2, detail: "Stage two built." }, ["--arrived", A]);
    c.push(["delivered late: exit 0, result late, nothing to fill", late.a.status === 0 && late.S.result === "late" && late.S.enrich === "no", js([late.a.status, late.S.result, late.S.enrich, late.S.error])]);
    c.push(["plan.json and the board as they were: no stage reopened, no time, step, detail or trail entry taken back", rd(path.join(B.dir, "plan.json")) === pre && rd(path.join(B.dir, "dashboard.html")) === html, js(late.p && late.p.wip.stages.map(x => [x.id, x.state]))]);
    c.push(["its own facts.at tells its age: the arrival line keeps it and names the newer event", /^delivered late: facts\.at /.test(late.S.arrival || "") && (late.S.arrival || "").includes(at2) && (late.S.arrival || "").includes(at3) && !/replaced by arrival/.test(late.S.arrival || ""), js(late.S.arrival)]);
    c.push(["a LATE EVENT warning names what it would have taken back", late.S.warnings.some(w => /^LATE EVENT: /.test(w) && w.includes("S3 done → current") && w.includes("S4 current → todo")), js(late.S.warnings)]);
    const again = send(B, { stage: "S2", stages: G("done", "done", "current", "todo"), at: at2, detail: "Stage two built." }, ["--arrived", sec(30)]);
    c.push(["delivered again, still late: nothing written", again.S.result === "late" && rd(path.join(B.dir, "plan.json")) === pre, js([again.S.result, again.S.error])]);
    /* the bounds: what is not a late delivery applies as before */
    const C = lay(); send(C, { stage: "S1", stages: G("done", "current", "todo", "todo"), at: at3 }, ["--arrived", sec(-2390)]);
    const near = send(C, { stage: "S2", stages: G("done", "done", "current", "todo"), at: sec(-2460) }, ["--arrived", sec(-2340)]);
    c.push(["sent before the board's last event but arrived within 2 minutes of it: applied at its own time, as before", near.S.result === "ok" && near.p.wip.event.at === sec(-2460) && near.p.wip.stages.find(x => x.id === "S3").state === "current", js([near.S.result, near.S.arrival, near.p && near.p.wip.event])]);
    const D = lay(); send(D, { stage: "S1", stages: G("done", "current", "todo", "todo"), at: at1 }, ["--arrived", sec(-3590)]);
    const slow = send(D, { stage: "S2", stages: G("done", "done", "current", "todo"), at: at2 }, ["--arrived", A]);
    c.push(["delivered late but after the board's last event: applied, its facts.at replaced by the arrival, as before", slow.S.result === "ok" && slow.p.wip.event.at === A && /replaced by arrival/.test(slow.S.arrival || "") && slow.p.wip.stages.find(x => x.id === "S3").state === "current", js([slow.S.result, slow.S.arrival])]);
    const E = lay(); send(E, { stage: "S3", stages: G("done", "done", "done", "current"), at: at3 }, ["--arrived", sec(-2390)]);
    const team = send(E, { stage: "S2", stages: G("done", "done", "current", "todo"), at: at2 }, []);
    c.push(["raised without --arrived (the team's, a repair's replay): applied as sent, as before", team.S.result === "ok" && team.p.wip.event.at === at2, js([team.S.result, team.S.error])]);
  });

  /* a run's report that would take the board back, whatever its time (plan/RULES.md §4, "A stale report"), in its resent
     form: a stage report sent again with the stage states as they stood, its facts.at fresh, had reopened a later stage and lost its end, its
     report and its result. `fire` raises any event of the run's on a board, `patch` changes a board as a fill would, `stg` reads a stage */
  const fire = (B, event, facts, flags) => { const rq = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: B.plan.repo, issue: B.plan.issue, event, folder: B.plan.folder, facts }));
    const a = run(APPLY, ["--event", rq, "--worktree", B.root, "--no-gh", "--no-live", "--json", ...(flags || [])]), S = parse(a); let p = null; try { p = JSON.parse(rd(path.join(B.dir, "plan.json"))); } catch (e) { /* none */ } return { a, S, p }; };
  const patch = (B, f) => { const p0 = JSON.parse(rd(path.join(B.dir, "plan.json"))); f(p0); wr(path.join(B.dir, "plan.json"), JSON.stringify(p0, null, 2) + "\n"); const e = run(EMBED, [B.dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300)); };
  const stg = (p, id) => ((p && p.wip && p.wip.stages) || []).find(x => x && x.id === id) || {};
  const G4 = (s1, s2, s3, s4, x) => [{ id: "S1", name: "Stage one", state: s1 }, { id: "S2", name: "Stage two", state: s2 }, { id: "S3", name: "Stage three", state: s3 }, { id: "S4", name: "Stage four", state: s4 }].map(s => ({ ...s, ...((x || {})[s.id] || {}) }));
  const arr = t => ["--arrived", t], plan = B => rd(path.join(B.dir, "plan.json")), page = B => rd(path.join(B.dir, "dashboard.html"));
  const ok = x => x.a.status === 0 && x.S.result === "ok", stale = x => x.a.status === 0 && x.S.result === "stale" && x.S.enrich === "no";
  /* a board whose run reported S1 to S3 done at t1, t2, t3, each arriving on time: S4 current */
  const t1 = sec(-3000), t2 = sec(-2400), t3 = sec(-1800);
  const built = () => { const B = lay(); [["S1", G4("done", "current", "todo", "todo"), t1], ["S2", G4("done", "done", "current", "todo"), t2], ["S3", G4("done", "done", "done", "current"), t3]]
    .forEach(([s, g, t]) => { const r = fire(B, "implementation-stage", { stage: s, stages: g, at: t, detail: `Stage ${s} built.` }, arr(t)); if (!ok(r)) throw new Error(`the report of ${s}: ` + js([r.S.result, r.S.error, r.S.warnings])); }); return B; };
  const resend2 = (B, at, more) => fire(B, "implementation-stage", { stage: "S2", stages: G4("done", "done", "current", "todo"), ...(at === undefined ? {} : { at }), detail: "Stage S2 built.", ...(more || {}) }, arr(at || A));

  guard("apply-event.js --arrived: a stage report sent again with the stage states as they stood writes nothing and takes nothing back", c => {
    const B = built(), pre = plan(B), html = page(B), s3 = stg(JSON.parse(pre), "S3");
    c.push(["the run's reports applied in order: S3 done at t3 with its report, S4 current", s3.state === "done" && s3.finished === t3 && s3.report === "Stage S3 built." && stg(JSON.parse(pre), "S4").state === "current", js(JSON.parse(pre).wip.stages)]);
    const re = resend2(B, A);
    c.push(["S2's report sent again with a fresh facts.at: exit 0, result stale, nothing to fill", stale(re), js([re.a.status, re.S.result, re.S.enrich, re.S.error])]);
    c.push(["plan.json and the board as they were: S3 keeps its end and its report, S4 stays current, no time, step, detail or trail entry taken back", plan(B) === pre && page(B) === html, js(re.p && re.p.wip.stages.map(x => [x.id, x.state, x.finished || null]))]);
    c.push(["the summary says what was not applied: the applied line names S3 done → current and S4 current → todo, nothing written", (re.S.applied || []).some(l => l.includes("would take the board back (S3 done → current, S4 current → todo)") && /nothing written$/.test(l)), js(re.S.applied)]);
    c.push(["…and a STALE REPORT warning names them, with the board's last event", (re.S.warnings || []).some(w => /^STALE REPORT: implementation-stage at /.test(w) && w.includes("S3 done → current") && w.includes(`(implementation-stage, ${t3})`)), js(re.S.warnings)]);
    c.push(["its facts.at was within the tolerance: no arrival line", re.S.arrival == null, js(re.S.arrival)]);
    const near = resend2(B, sec(-100));
    c.push(["sent again 100 s before its arrival (within 2 minutes, after the board's last event): stale too, nothing written", stale(near) && plan(B) === pre, js([near.S.result, near.S.arrival])]);
    const none = fire(B, "implementation-stage", { stage: "S2", stages: G4("done", "done", "current", "todo") }, arr(sec(20)));
    c.push(["sent again with no facts.at (stamped at its arrival): stale too, the arrival line still said", stale(none) && plan(B) === pre && /facts\.at missing: stamped at arrival/.test(none.S.arrival || ""), js([none.S.result, none.S.arrival])]);
    const carry = resend2(B, sec(30), { open: [{ text: "A point the stale report raises." }], stages: G4("done", "done", "current", "todo").concat([{ id: "S5", name: "Stage five", state: "todo" }]) });
    c.push(["what it carries that the board does not hold is named for the team, never written", stale(carry) && plan(B) === pre && carry.S.warnings.some(w => /S5 \(not on the board\)/.test(w) && /open points the board does not hold: "A point the stale report raises\./.test(w)), js(carry.S.warnings)]);
    const dup = fire(B, "implementation-stage", { stage: "S3", stages: G4("done", "done", "done", "current"), at: t3, detail: "Stage S3 built." }, arr(sec(-1790)));
    c.push(["the board's last report sent again: a duplicate, as before", dup.a.status === 0 && dup.S.result === "duplicate" && plan(B) === pre, js([dup.S.result, dup.S.error])]);
    const r4 = fire(B, "implementation-stage", { stage: "S4", stages: G4("done", "done", "done", "done"), at: sec(60), detail: "Stage S4 built." }, arr(sec(60)));
    c.push(["the run's next report applies as ever: S4 done, S3's record untouched", ok(r4) && stg(r4.p, "S4").state === "done" && stg(r4.p, "S3").finished === t3 && stg(r4.p, "S3").report === "Stage S3 built.", js([r4.S.result, r4.S.error, r4.p && r4.p.wip.stages])]);
    const E = built(), team = fire(E, "implementation-stage", { stage: "S2", stages: G4("done", "done", "current", "todo"), at: A }, []);
    c.push(["raised without --arrived (the team's, a repair's replay): applied as sent, as before", ok(team) && stg(team.p, "S3").state === "current", js([team.S.result, team.S.error])]);
    const L = lay(); fire(L, "halted", { waitingOn: "the user's build", at: t1 }, arr(t1));
    const late = (B, s, g) => fire(B, "late-update", { event: "implementation-stage", stage: s, stages: g, detail: `Stage ${s} built by the user.` }, arr(sec(-1000)));
    const l1 = late(L, "S1", STG("done", "current")), l2 = late(L, "S2", STG("done", "done")), lp = plan(L);
    c.push(["late updates recorded oldest first, as ever", ok(l1) && ok(l2) && stg(l2.p, "S2").late === true && stg(l2.p, "S1").state === "done", js([l1.S.result, l1.S.error, l2.S.result, l2.S.error])]);
    const l3 = late(L, "S1", STG("done", "current"));
    c.push(["S1's late update sent again after S2's: stale, S2 kept done", stale(l3) && plan(L) === lp && l3.S.warnings.some(w => /^STALE REPORT: late-update/.test(w) && w.includes("S2 done → current")), js([l3.S.result, l3.S.error, l3.S.warnings])]);
  });

  guard("apply-event.js --arrived: a stage or the step moved back by a way the rules give still applies", c => {
    /* a remediation that runs stages again (KotlinBottools #24: the revised plan's stages run again): S3 and S4, done before Quality Review 1 */
    const B = built(), q0 = sec(-1200), q1 = sec(-900), m1 = sec(-600), m2 = sec(-300);
    const done4 = fire(B, "implementation-stage", { stage: "S4", stages: G4("done", "done", "done", "done"), at: sec(-1500), detail: "Stage S4 built." }, arr(sec(-1500)));
    const run1 = fire(B, "qa-pass", { qa: { pass: 1, verdict: "running" }, at: q0 }, arr(q0));
    const back1 = fire(B, "qa-pass", { qa: { pass: 1, verdict: "changes-requested", code: 2, route: "re-plan-then-remediation" }, at: q1 }, arr(q1));
    c.push(["the build and Quality Review 1 applied: the board at remediation", ok(done4) && ok(run1) && ok(back1) && back1.p.wip.step === "remediation", js([done4.S.error, run1.S.error, back1.S.error, back1.p && back1.p.wip.step])]);
    const REM = (a, b) => ({ pass: 1, route: "re-plan-then-remediation", steps: [{ name: "Revise the plan", state: a }, { name: "Run the revised stages", state: b }] });
    const reopen = { stage: "S3", stages: G4("done", "done", "current", "todo"), remediation: REM("done", "current"), detail: "The revised plan runs S3 and S4 again." };
    const r = fire(B, "implementation-stage", { ...reopen, at: m1 }, arr(m1));
    c.push(["a remediation's report reopening S3 and S4, done before the Quality Review that opened it: applied, S3 current, S4 to do", ok(r) && stg(r.p, "S3").state === "current" && stg(r.p, "S4").state === "todo" && r.p.wip.step === "remediation", js([r.S.result, r.S.error, r.S.warnings, r.p && r.p.wip.stages])]);
    const r2 = fire(B, "implementation-stage", { stage: "S3", stages: G4("done", "done", "done", "current"), remediation: REM("done", "current"), at: m2, detail: "S3 runs again, and passes." }, arr(m2));
    c.push(["…its next report applies: S3 done again, S4 current", ok(r2) && stg(r2.p, "S3").state === "done" && stg(r2.p, "S3").finished === m2, js([r2.S.result, r2.S.error])]);
    const pre = plan(B), r3 = fire(B, "implementation-stage", { ...reopen, at: sec(-30) }, arr(sec(-30)));
    c.push(["…but the reopening report sent again takes back what this remediation ran: stale, nothing written", stale(r3) && plan(B) === pre && r3.S.warnings.some(w => w.includes("S3 done → current")), js([r3.S.result, r3.S.warnings])]);
    const qr = fire(B, "qa-pass", { qa: { pass: 1, verdict: "running" }, at: sec(-20) }, arr(sec(-20)));
    c.push(["Quality Review 1's start sent again while its remediation runs: stale (its verdict is not put back to running)", stale(qr) && plan(B) === pre && qr.S.applied.some(l => l.includes("Quality Review 1 changes-requested → running")), js([qr.S.result, qr.S.applied])]);
    fire(B, "implementation-stage", { stage: "S4", stages: G4("done", "done", "done", "done"), remediation: REM("done", "done"), at: sec(-10), detail: "S4 runs again." }, arr(sec(-10)));
    const q2 = fire(B, "qa-pass", { qa: { pass: 2, verdict: "running" }, at: sec(0) }, arr(A));
    c.push(["a new Quality Review from the remediation: applied, the board at qa", ok(q2) && q2.p.wip.step === "qa", js([q2.S.result, q2.S.error, q2.p && q2.p.wip.step])]);
    /* the run's own check stage failed: the work before it is reopened */
    const F = lay(); fire(F, "implementation-stage", { stage: "S1", stages: G4("done", "current", "todo", "todo"), at: t1 }, arr(t1));
    patch(F, p => { stg(p, "S2").kind = "check"; });
    const f2 = fire(F, "implementation-stage", { stage: "S2", stages: G4("done", "done", "current", "todo", { S2: { result: "failed" } }), at: t2, detail: "The check fails." }, arr(t2));
    const f3 = fire(F, "implementation-stage", { stage: "S1", stages: G4("current", "todo", "todo", "todo"), at: t3, detail: "S1 is reworked." }, arr(t3));
    c.push(["after the check stage S2 failed, a report reopening S1: applied, S1 current, S2 and S3 to do", ok(f2) && stg(f2.p, "S2").result === "failed" && ok(f3) && stg(f3.p, "S1").state === "current" && stg(f3.p, "S3").state === "todo", js([f2.S.error, f3.S.result, f3.S.error, f3.S.warnings])]);
    const H = lay(); fire(H, "implementation-stage", { stage: "S1", stages: G4("done", "current", "todo", "todo"), at: t1 }, arr(t1)); patch(H, p => { stg(p, "S2").kind = "check"; });
    const h2 = fire(H, "implementation-stage", { stage: "S2", stages: G4("current", "done", "todo", "todo", { S2: { result: "failed" } }), at: t2, detail: "The check fails; S1 is reworked." }, arr(t2));
    c.push(["…and the report that closes the check failed while it reopens S1: applied", ok(h2) && stg(h2.p, "S1").state === "current" && stg(h2.p, "S2").result === "failed", js([h2.S.result, h2.S.error, h2.S.warnings])]);
    const P = lay(); fire(P, "implementation-stage", { stage: "S1", stages: G4("done", "current", "todo", "todo"), at: t1 }, arr(t1)); patch(P, p => { stg(p, "S2").kind = "check"; });
    fire(P, "implementation-stage", { stage: "S2", stages: G4("done", "done", "current", "todo", { S2: { result: "passed" } }), at: t2 }, arr(t2));
    const pp = plan(P), p3 = fire(P, "implementation-stage", { stage: "S1", stages: G4("current", "todo", "todo", "todo"), at: t3 }, arr(t3));
    c.push(["…where the check passed, the same report is stale", stale(p3) && plan(P) === pp, js([p3.S.result, p3.S.error])]);
    /* the build laid again after an escalation (the re-plan an escalation sends the run back to), and a branch-cut sent again at qa */
    const X = built(); fire(X, "escalated", { waitingOn: "A re-sizing of the issue.", at: sec(-1500) }, arr(sec(-1500)));
    const xb = fire(X, "branch-cut", { branch: "fix/re-planned", stages: G4("current", "todo", "todo", "todo"), at: sec(-1400) }, arr(sec(-1400)));
    c.push(["after an escalation, a branch-cut lays the stages again: applied, S1 current, S3 to do, the board at implementation", ok(xb) && stg(xb.p, "S1").state === "current" && stg(xb.p, "S3").state === "todo" && xb.p.wip.step === "implementation", js([xb.S.result, xb.S.error, xb.S.warnings])]);
    const Y = built(), yq = fire(Y, "qa-pass", { qa: { pass: 1, verdict: "running" }, at: sec(-1500) }, arr(sec(-1500))), yp = plan(Y);
    const yb = fire(Y, "branch-cut", { branch: "fix/x", stages: G4("current", "todo", "todo", "todo"), at: sec(-1400) }, arr(sec(-1400)));
    c.push(["a branch-cut sent again at qa: stale, its stages and the step kept", ok(yq) && stale(yb) && plan(Y) === yp && yb.S.applied.some(l => l.includes("step qa → implementation")), js([yq.S.error, yb.S.result, yb.S.applied])]);
    /* the step: out of a stop, a resume, a returned verdict naming its step, research between two visits of the plan step */
    const Z = built(); fire(Z, "qa-pass", { qa: { pass: 1, verdict: "running" }, at: sec(-1500) }, arr(sec(-1500))); fire(Z, "halted", { waitingOn: "an answer", at: sec(-1400) }, arr(sec(-1400)));
    const zr = fire(Z, "resumed", { step: "implementation", at: sec(-1300) }, arr(sec(-1300)));
    c.push(["halted at qa, resumed at implementation: applied", ok(zr) && zr.p.wip.step === "implementation", js([zr.S.result, zr.S.error, zr.p && zr.p.wip.step])]);
    const K = built(); fire(K, "escalated", { at: sec(-1500) }, arr(sec(-1500)));
    const ks = fire(K, "sized", { step: "research", at: sec(-1400) }, arr(sec(-1400)));
    c.push(["escalated at implementation, then sized again at research (the re-sizing): applied", ok(ks) && ks.p.wip.step === "research", js([ks.S.result, ks.S.error, ks.p && ks.p.wip.step])]);
    const Q = built(); fire(Q, "qa-pass", { qa: { pass: 1, verdict: "running" }, at: sec(-1500) }, arr(sec(-1500)));
    const qp = fire(Q, "qa-pass", { qa: { pass: 1, verdict: "changes-requested", code: 1 }, step: "plan", at: sec(-1400) }, arr(sec(-1400)));
    c.push(["a returned verdict naming the plan step it sends the run to: applied", ok(qp) && qp.p.wip.step === "plan", js([qp.S.result, qp.S.error, qp.p && qp.p.wip.step])]);
    const qs = fire(Q, "research-planning", { drafted: 1, at: sec(-1300) }, arr(sec(-1300)));
    c.push(["research while the board stands at its plan step: applied, the board at research", ok(qs) && qs.p.wip.step === "research", js([qs.S.result, qs.S.error, qs.p && qs.p.wip.step])]);
    const W = built(), wp = plan(W), wr2 = fire(W, "research-planning", { drafted: 1, at: sec(-100) }, arr(sec(-100))), wa = fire(W, "plan-accepted", { at: sec(-90) }, arr(sec(-90)));
    c.push(["at implementation, research-planning or plan-accepted sent again: stale, the step kept", stale(wr2) && stale(wa) && plan(W) === wp && wa.S.applied.some(l => l.includes("step implementation → branch")), js([wr2.S.result, wr2.S.applied, wa.S.result, wa.S.applied])]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-arrival");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
