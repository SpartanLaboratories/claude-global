// The cases of the carry's overwrite warning (plan/RULES.md §4, "The carry merges"), run by verify-templates.js (it passes its helpers in), or on
// its own with no browser: node verify/cases-prp-wc-carry-overwrite.js [--out <dir>]. The copy wins on what the landing owns; where the tracked board
// changed such a part since the landing (read against the base) and the copy's differs, lib.js carryMerge() names it (overwritten) and the event's
// summary carries one warning line (VIEW COPY OVERWROTE) for the carried copy. None when nothing was overwritten, when the tracked board left the
// part as the base had it, or with no base, where nothing tells the tracked board's own change from an older state. Each group returns
// [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWcCarryOverwrite(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the carry's overwrite cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js");
  const lib = require(sk("plan/scripts/lib.js"));
  const sc = path.join(out, "prp-wc-carry-overwrite"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const EXD = sk("plan/examples/38-handshake-empty-name"), EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json");
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  const STEPS = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
  let n = 0;
  const P = d => JSON.parse(rd(path.join(d, "plan.json")));
  const TF = "docs/plans/55-http-client-stack", SF = `${TF}/47-java-23-bytecode`, SREL = "55-http-client-stack/47-java-23-bytecode";
  const REWORDED = "Verification case: a trail entry as a docs landing reworded it after the post-merge view.";

  guard("carryMerge() names a part the landing owns that the tracked board changed since the landing and the copy overwrote; none otherwise", c => {
    const base = copy(EX); base.status = "building"; base.milestones = base.milestones.filter(m => m.column !== "built");
    const cpy = copy(base); cpy.status = "built"; cpy.asBuilt = { ...cpy.asBuilt, merge: "abcdef1" }; cpy.wip = { ...cpy.wip, step: "landed", detail: "Landed." };
    cpy.rows[0].asBuilt = { ...cpy.rows[0].asBuilt, summary: "Verification case: the landing's summary." };
    cpy.milestones = [...cpy.milestones, { column: "built", label: "Merged", date: "2026-10-26", note: "merged as abcdef1" }];
    const tracked = copy(base); tracked.trail = [{ ...tracked.trail[0], label: REWORDED }, ...tracked.trail.slice(1)];
    tracked.rows[0].asBuilt = { ...tracked.rows[0].asBuilt, summary: "Verification case: the tracked board's own summary of the row." };
    const R = lib.carryMerge(cpy, tracked, base);
    c.push(["merged, the copy winning on the owned parts", R.plan && js(R.plan.trail) === js(cpy.trail) && js(R.plan.rows[0].asBuilt) === js(cpy.rows[0].asBuilt), js(R.conflicts)]);
    c.push(["…overwritten names the trail and the Row's asBuilt, the parts the tracked board changed since the landing", Array.isArray(R.overwritten) && R.overwritten.includes("trail") && R.overwritten.includes(`rows.${base.rows[0].id}.asBuilt`), js(R.overwritten)]);
    c.push(["…and not status, wip, asBuilt or the Merged milestone, which the tracked board left as the base had them", !["status", "wip", "asBuilt", "the Merged milestone"].some(k => R.overwritten.includes(k)), js(R.overwritten)]);
    const R2 = lib.carryMerge(cpy, copy(base), base);
    c.push(["the tracked board as the landing left it: nothing overwritten", R2.plan && js(R2.overwritten) === "[]", js(R2.overwritten)]);
    const same = copy(cpy); same.trail = copy(tracked.trail); const R3 = lib.carryMerge(same, tracked, base);
    c.push(["the tracked board's change equal to the copy's: nothing overwritten there", R3.plan && !R3.overwritten.includes("trail"), js(R3.overwritten)]);
    const R4 = lib.carryMerge(cpy, tracked, null);
    c.push(["with no base: nothing overwritten (nothing tells the tracked board's own change)", R4.plan && js(R4.overwritten) === "[]", js(R4.overwritten)]);
    const R5 = lib.carryMerge(Object.assign(copy(cpy), { issue: 39 }), tracked, base);
    c.push(["a refused merge still returns the list, empty", !R5.plan && js(R5.overwritten) === "[]", js(R5)]);
  });

  /* a repository whose #47 (a unit of #55) is at its Document step, committed as its merge; then landed into the view copies */
  const landedRepo = name => {
    const main = path.join(sc, name), tdir = path.join(main, ...TF.split("/")), sdir = path.join(main, ...SF.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const sub = copy(EX); Object.assign(sub, { issue: 47, slug: "47-java-23-bytecode", folder: SF, parent: { issue: 55 }, status: "building", asBuilt: { ref: "master", sha: sub.baseline.sha, date: sub.baseline.date } });
    delete sub.issueBoards; sub.milestones = sub.milestones.filter(m => m.column !== "built"); sub.impact = { ...(sub.impact || {}), basis: "as-built" };
    sub.wip = { ...sub.wip, step: "document", since: "2026-10-26T09:20:00Z", updated: "2026-10-26T09:20:00Z", current: ["built"], questions: [], research: null, open: [], event: { name: "document", at: "2026-10-26T09:20:00Z" }, steps: STEPS };
    const trk = copy(TRK); trk.wip.updated = "2026-10-26T09:00:00Z";
    ["plan.md", "final-implementation.md", "architecture.md", "impact.md"].forEach(f => { if (fs.existsSync(path.join(EXD, f))) wr(path.join(sdir, f), rd(path.join(EXD, f))); });
    if (fs.existsSync(path.join(EXD, "research"))) fs.cpSync(path.join(EXD, "research"), path.join(sdir, "research"), { recursive: true });
    wr(path.join(tdir, "plan.json"), JSON.stringify(trk, null, 2) + "\n"); wr(path.join(tdir, "dashboard.html"), rd(PB)); wr(path.join(sdir, "plan.json"), JSON.stringify(sub, null, 2) + "\n"); wr(path.join(sdir, "dashboard.html"), rd(PB));
    run(EMBED, [sdir], { env }); run(EMBED, [tdir], { env });
    git(main, "add", "-A"); git(main, "commit", "-q", "-m", "the merge");
    const M = (git(main, "rev-parse", "HEAD").stdout || "").trim();
    const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: sub.repo, issue: 47, event: "landed", folder: SF, repo: main, facts: { pr: 90, sha: M, merge: M, date: "2026-10-26", mergedAt: "2026-10-26T09:22:00Z" } }));
    const l = run(APPLY, ["--event", q, "--worktree", main, "--main", main, "--no-live", "--no-gh", "--at", "2026-10-26T09:30:00Z", "--json", "--view"], { env });
    return { main, tdir, sdir, M, repo: sub.repo, landed: parse(l) };
  };
  /* a docs-only landing after the post-merge view: it edits the tracked boards on master and commits, raising no board event */
  const docsLanding = (B, edit) => { edit(B); run(EMBED, [B.sdir], { env }); run(EMBED, [B.tdir], { env }); git(B.main, "add", "-A"); git(B.main, "commit", "-q", "-m", "docs: a later landing"); };
  const seed = (B, wt, atT) => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: B.repo, event: "seed", facts: {} }));
    const a = run(APPLY, ["--event", q, "--worktree", wt, "--main", B.main, "--no-gh", "--no-live", "--at", atT, "--json"], { env }); return { a, S: parse(a) }; };
  const tree = (B, name, branch) => { const wt = path.join(sc, name); fs.rmSync(wt, { recursive: true, force: true }); if (git(B.main, "worktree", "add", "-q", "-b", branch, wt).status !== 0) throw new Error("git worktree add failed"); return wt; };
  const overwrote = S => (S.warnings || []).filter(w => /^VIEW COPY OVERWROTE: /.test(w));

  guard("the seeding: a docs landing that changed a part the landing owns is overwritten by the copy, and the summary carries one warning line for it", c => {
    const B = landedRepo("co-trail");
    c.push(["the landing is in the view copies", B.landed.result === "ok", js([B.landed.result, B.landed.error])]);
    docsLanding(B, b => { const s = P(b.sdir); s.trail = [{ ...s.trail[0], label: REWORDED }, ...s.trail.slice(1)]; wr(path.join(b.sdir, "plan.json"), JSON.stringify(s, null, 2) + "\n"); });
    const wt = tree(B, "co-trail-tree", "feat/issue-62"), s = seed(B, wt, "2026-10-27T10:00:00Z"), ps = P(path.join(wt, ...SF.split("/")));
    c.push(["seeded, the copy's trail carried over the reworded entry", s.a.status === 0 && s.S.result === "ok" && !ps.trail.some(t => t.label === REWORDED), js([s.a.status, s.S.result, s.S.error, s.S.check])]);
    const w = overwrote(s.S);
    c.push(["…one VIEW COPY OVERWROTE line, naming #47's folder and the trail", w.length === 1 && w[0].startsWith(`VIEW COPY OVERWROTE: ${SREL}: `) && /\(trail\b/.test(w[0]), js(s.S.warnings)]);
  });

  guard("the seeding: a docs landing that changed only parts the tracked board keeps: no overwrite line", c => {
    const B = landedRepo("co-kept");
    docsLanding(B, b => { const s = P(b.sdir); s.function = "Verification case: the function as a docs landing reworded it."; wr(path.join(b.sdir, "plan.json"), JSON.stringify(s, null, 2) + "\n"); });
    const wt = tree(B, "co-kept-tree", "feat/issue-62"), s = seed(B, wt, "2026-10-27T10:00:00Z");
    c.push(["seeded, the docs landing's function kept", s.a.status === 0 && s.S.result === "ok" && P(path.join(wt, ...SF.split("/"))).function === "Verification case: the function as a docs landing reworded it.", js([s.a.status, s.S.result, s.S.error])]);
    c.push(["…and no VIEW COPY OVERWROTE line", overwrote(s.S).length === 0, js(s.S.warnings)]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wc-carry-overwrite");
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
