// The cases that hold every board off the route line exactly as before it (plan/RULES.md §3, "The units' own runs": every path of the route line is
// gated on wip.line), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wr-unchanged.js
// [--out <dir>] [--make <dir>]. The standard fixtures (verify/fixtures/tracking.plan.json, sub-issue.plan.json, live-issue.plan.json), and boards
// derived from them in fixed ways, are taken through a fixed list of events with --at; the plan.json each leaves, check.js's output on it and the
// repository work board's board.json are compared with what the scripts gave before the route line, kept under verify/prp/wr-route-scripts/unchanged/
// (with --make <dir> the case writes them there instead, which is how they were made, from the scripts before the route line; tracking-plan.json
// was made again once an event wrote a tracking board's display mirrors as embed.js does, its only change the mirrors of units with no board in
// its tree cleared and their three warnings gone). So are lib.js
// documentSteps() and shownBranch(), and apply-event.js withUnitSteps(), on every line of STEPS_BY_LEVEL. It reads nothing outside the skill tree
// it runs in. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), vm = require("vm");

module.exports = function casesPrpWrUnchanged(X) {
  const { sk, out, targets, make } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the boards off the route line (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-unchanged"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a, cwd) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env, ...(cwd ? { cwd } : {}) });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), BOARD = sk("plan/scripts/board.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const KEPT = sk("verify/prp/wr-route-scripts/unchanged");
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const T = m => `2026-11-20T10:${String(m).padStart(2, "0")}:00Z`;
  /* what a run leaves, the tree's own paths written as <root> */
  const norm = (s, root) => String(s).split(root).join("<root>").split(root.split(path.sep).join("/")).join("<root>").replace(/\\/g, "/").replace(/\r\n/g, "\n");
  const boardJson = root => { const b = run(BOARD, ["--no-gh", "--root", root], root), f = path.join(root, "docs", "plans", "board.json");
    if (!fs.existsSync(f)) return `board.js exited ${b.status}: ${norm((b.stderr || b.stdout || "").trim().split(/\r?\n/).slice(-1)[0] || "", root)}`;
    const o = JSON.parse(rd(f)); ["generated", "asOf", "live", "tree"].forEach(k => delete o[k]); return norm(JSON.stringify(o, null, 1), root); };
  /* a scenario: a board in a tree of its own (no git), a fixed list of events, then what it leaves */
  const scenario = (name, folder, p, events) => {
    const root = path.join(sc, name), dir = path.join(root, ...folder.split("/"));
    fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true }); wr(path.join(root, ".git", "info", "exclude"), "docs/plans/.live/\n");
    wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB)); run(EMBED, [dir]);
    const results = events.map(([event, facts, at, more]) => { const q = wr(path.join(sc, `${name}-${++n}.json`), js({ v: 1, action: "plan-board", github: p.repo, event, folder, ...(more || {}), facts }));
      const a = run(APPLY, ["--event", q, "--worktree", root, "--no-gh", "--no-live", "--at", at, "--json"]), S = parse(a); return `${event}: exit ${a.status}, ${S.result}`; });
    const ck = run(CHECK, [dir, "--root", root]);
    return { results, plan: norm(rd(path.join(dir, "plan.json")), root), check: norm(ck.stdout || "", root), board: boardJson(root) };
  };
  const TRK = J("verify/fixtures/tracking.plan.json"), SUB = J("verify/fixtures/sub-issue.plan.json"), LIVE = J("verify/fixtures/live-issue.plan.json");
  const nOf = Object.fromEntries(TRK.rows.filter(r => r.unit).map(r => [r.unit.issue, r.unit.n]));
  /* the tracking fixture before its units were filed, at its architecture, on the standard line (as verify/cases-tracking-plan-events.js derives it) */
  const unfiled = () => { const p = copy(TRK); p.rows.forEach(r => { if (r.unit) { r.unit.board = null; r.unit.folder = null; r.unit.issue = null; r.unit.blockedBy = (r.unit.blockedBy || []).map(i => ({ unit: nOf[i] })); delete r.unit.live; r.asBuilt = { state: "pending", summary: "Not filed yet." }; } });
    Object.assign(p, { status: "planned", asBuilt: null, sized: T(0), branch: null }); p.milestones = (p.milestones || []).filter(m => m.column !== "built"); if (p.impact) { p.impact.basis = "plan"; delete p.impact.changes; }
    Object.assign(p.wip, { step: "architecture", since: T(1), updated: T(1), current: ["considered"], next: null, landing: null, stages: [], steps: lib.STEPS_BY_LEVEL[4].slice(), history: {}, qa: [], waitingOn: null, resume: null, plan: null, questions: [], research: null, event: { name: "researched", at: T(1) } }); return p; };
  /* the sub-issue fixture reopened at its Document step: not landed, its parts as the fixture resolved them */
  const reopened = () => { const p = copy(SUB); Object.assign(p, { status: "building", asBuilt: { ref: "master", sha: p.baseline.sha, date: p.baseline.date } }); p.milestones = (p.milestones || []).filter(m => m.column !== "built");
    p.wip = { ...p.wip, step: "document", since: T(1), updated: T(1), current: ["built"], open: [], landing: null, event: { name: "qa-pass", at: T(1) } }; return p; };
  const SC = {
    "tracking": ["docs/plans/55-http-client-stack", () => copy(TRK), [["halted", { waitingOn: "Verification case: an answer." }, T(2)], ["resumed", { step: "implementation" }, T(3)], ["document", { tasks: [{ id: "reconcile-plan", state: "current" }] }, T(4)], ["state-boards", {}, T(5)], ["landing", { pr: 300 }, T(6)], ["merge", { pr: 300 }, T(7)], ["landed", { merge: "abcdef1", pr: 300, mergedAt: T(8) }, T(9)]]],
    "tracking-plan": ["docs/plans/55-http-client-stack", unfiled, [["architecture-signed-off", {}, T(2)], ["plan-accepted", {}, T(3)], ["branch-cut", { branch: "docs/issue-55-plan", stages: [{ id: "u1", name: "Unit 1" }] }, T(4)], ["document", { tasks: [{ id: "reconcile-plan", state: "done" }, { id: "document-landing", state: "done" }] }, T(5)],
      ["landed", { merge: "1234abc", pr: 77, mergedAt: T(6) }, T(7)], ["sub-issues-filed", { units: TRK.rows.filter(r => r.unit).slice(0, 3).map(r => ({ unit: r.id, issue: r.unit.issue })) }, T(8)]]],
    "sub-issue": [SUB.folder, () => copy(SUB), [["landed", { merge: (SUB.asBuilt || {}).merge || "806ce8e", pr: (SUB.asBuilt || {}).pr || 59 }, T(2)]]],
    "sub-issue-reopened": [SUB.folder, reopened, [["document", { tasks: [{ id: "reconcile-plan", state: "done" }] }, T(2)], ["state-boards", { done: true }, T(3)], ["landing", { pr: 59 }, T(4)], ["merge", { pr: 59 }, T(5)], ["landed", { merge: "806ce8e", pr: 59, mergedAt: T(6) }, T(7)]]],
    "live-issue": [LIVE.folder, () => copy(LIVE), [["researched", {}, T(2)], ["plan-accepted", {}, T(3)], ["branch-cut", { branch: "fix/issue-70-live", stages: [{ id: "S1", name: "The one stage" }] }, T(4)], ["implementation-stage", { stage: "S1", stages: [{ id: "S1", name: "The one stage", state: "done" }] }, T(5)],
      ["qa-pass", { qa: { pass: 1, verdict: "running" } }, T(6)], ["qa-pass", { qa: { pass: 1, verdict: "approved" } }, T(7)], ["document", { tasks: [{ id: "reconcile-plan", state: "done" }] }, T(8)], ["landing", { pr: 401 }, T(9)], ["merge", { pr: 401 }, T(10)], ["landed", { merge: "fedcba9", pr: 401, mergedAt: T(11) }, T(12)]]]
  };
  /* the lib.js and apply-event.js functions on every line of STEPS_BY_LEVEL */
  const lineFns = () => {
    const src = rd(APPLY), m = /function withUnitSteps\(w, applied\) \{[\s\S]*?\n\}/.exec(src), withUnitSteps = m ? vm.runInNewContext(`${m[0]}\nwithUnitSteps`, {}) : null, o = {};
    Object.entries(lib.STEPS_BY_LEVEL).forEach(([lv, line]) => {
      const kind = lv === "4" ? "tracking" : "issue", cur = [null, ...line, "halted", "state-boards"];
      o[`documentSteps ${lv}`] = cur.map(s => lib.documentSteps(line.slice(), s));
      o[`documentSteps ${lv}, the older landing`] = cur.map(s => lib.documentSteps(line.filter(x => !["document", "merge"].includes(x)).concat(line.includes("landing") ? [] : ["landing"]), s));
      o[`shownBranch ${lv}`] = line.map(s => ["planned", "building"].map(st => lib.shownBranch({ kind, branch: "feat/x", status: st, wip: { step: s, steps: line.slice(), current: [] }, rows: [] })));
      o[`shownBranch ${lv}, halted`] = line.map(s => lib.shownBranch({ kind, branch: "feat/x", status: "building", wip: { step: "halted", resume: s, steps: line.slice(), current: [] }, rows: [] }));
      o[`withUnitSteps ${lv}`] = withUnitSteps ? [line.slice(), line.filter(x => x !== "sub-issues"), []].map(st => { const w = { steps: st.slice() }, a = []; withUnitSteps(w, a); return { steps: w.steps, applied: a }; }) : "withUnitSteps not found";
    });
    return o;
  };

  if (make) {
    /* the fixtures' making: what these scripts give, written under `make` */
    const c = []; fs.mkdirSync(make, { recursive: true });
    Object.entries(SC).forEach(([name, [folder, mk, evs]]) => { const r = scenario(name, folder, mk(), evs); wr(path.join(make, `${name}.json`), JSON.stringify(r, null, 1) + "\n"); c.push([`made ${name}`, true, ""]); });
    wr(path.join(make, "lines.json"), JSON.stringify(lineFns(), null, 1) + "\n"); c.push(["made lines", true, ""]);
    return [["the fixtures made", c]];
  }

  Object.entries(SC).forEach(([name, [folder, mk, evs]]) => guard(`${name}: the plan.json, check.js output and board.json the events leave, as before the route line`, c => {
    const kept = JSON.parse(rd(path.join(KEPT, `${name}.json`))), r = scenario(name, folder, mk(), evs);
    c.push(["each event's result as before", js(r.results) === js(kept.results), js([r.results, kept.results])]);
    c.push(["plan.json byte for byte", r.plan === kept.plan, r.plan === kept.plan ? "" : `${r.plan.length} vs ${kept.plan.length} bytes; first difference at ${[...r.plan].findIndex((x, i) => x !== kept.plan[i])}: ${JSON.stringify(r.plan.slice(Math.max(0, [...r.plan].findIndex((x, i) => x !== kept.plan[i]) - 80), [...r.plan].findIndex((x, i) => x !== kept.plan[i]) + 120))}`]);
    c.push(["check.js output byte for byte", r.check === kept.check, js([r.check.split("\n").filter(l => !kept.check.split("\n").includes(l)), kept.check.split("\n").filter(l => !r.check.split("\n").includes(l))])]);
    c.push(["board.json byte for byte", r.board === kept.board, r.board === kept.board ? "" : `${r.board.length} vs ${kept.board.length} bytes`]);
  }));
  guard("lib.js documentSteps() and shownBranch(), apply-event.js withUnitSteps(), on every line of STEPS_BY_LEVEL, as before the route line", c => {
    const kept = JSON.parse(rd(path.join(KEPT, "lines.json"))), now = lineFns();
    Object.keys(kept).forEach(k => c.push([k, js(now[k]) === js(kept[k]), js([now[k], kept[k]])]));
    c.push(["no line function more or fewer", js(Object.keys(now)) === js(Object.keys(kept)), js(Object.keys(now))]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-unchanged");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out), j = args.indexOf("--make"), make = j >= 0 && args[j + 1] ? path.resolve(args[j + 1]) : null;
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  const { sha } = require(sk("system/scripts/deviation.js"));
  if (!process.env.DASHBOARDS_TEMPLATES_UNDER_TEST) process.env.DASHBOARDS_TEMPLATES_UNDER_TEST = JSON.stringify(targets.map(t => sha(fs.readFileSync(t.path, "utf8"))));
  let bad = 0;
  module.exports({ sk, out, targets, make }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
