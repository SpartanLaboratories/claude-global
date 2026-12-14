// The cases of the branch a unit landed into, written by a fill (plan/RULES.md §3, "The units' landings"; §4, the steps-line row), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wr-fill-into.js [--out <dir>]. A fill may
// carry asBuilt { "into": "<branch>" } and nothing else of asBuilt, on a sub-issue's board that has landed and whose asBuilt records its merge: it
// writes asBuilt.into and one notes.corrections entry, the rest of asBuilt staying the events', and the tracking board's mirror of the landing takes
// the branch at the re-embed; the same branch again writes nothing; any other key of asBuilt, a value that is no branch name, a board not landed,
// with no merge recorded, a tracking board or a board that is no sub-issue's is refused, exit 2 and nothing written. Each group returns [title,
// cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrFillInto(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the fill's branch cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-fill-into"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js"), FILL = sk("plan/scripts/fill.js");
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), TRK = J("verify/fixtures/tracking.plan.json"), TF = TRK.folder, UF = `${TF}/47-java-23-bytecode`, BR = "feat/issue-55-route";
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  const P = d => JSON.parse(rd(path.join(d, "plan.json"))), row = (p, id) => (p.rows || []).find(r => r && r.id === id) || {};
  /* a repository with the tracking board #55 and #47's board inside it, landed (the worked example's landing, merge 806ce8e); `edit` changes #47's board */
  const repo = (name, edit) => {
    const main = path.join(sc, name), tdir = path.join(main, ...TF.split("/")), udir = path.join(main, ...UF.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const t = copy(TRK); const r = row(t, "java-floor"); r.asBuilt = { state: "landed", summary: "#47 landed through PR #59 as 806ce8e." }; t.wip.current = []; t.wip.next = "http-core";
    wr(path.join(tdir, "plan.json"), JSON.stringify(t, null, 2) + "\n"); wr(path.join(tdir, "dashboard.html"), rd(PB));
    const u = copy(EX); Object.assign(u, { issue: 47, slug: "47-java-23-bytecode", folder: UF, parent: { issue: 55 } }); delete u.issueBoards; if (edit) edit(u);
    wr(path.join(udir, "plan.json"), JSON.stringify(u, null, 2) + "\n"); wr(path.join(udir, "dashboard.html"), rd(PB));
    run(EMBED, [udir]); run(EMBED, [tdir]);
    return { main, tdir, udir };
  };
  const fill = (B, fields, dir) => { const f = wr(path.join(sc, `fields-${++n}.json`), js(fields)), a = run(FILL, [dir || B.udir, "--fields", f, "--root", B.main, "--json"]); return { a, S: parse(a) }; };

  guard("asBuilt.into alone on a landed unit's board: written with one correction entry, the rest of asBuilt the events', the tracking board's mirror following", c => {
    const B = repo("fi-ok"), u0 = P(B.udir), f = fill(B, { asBuilt: { into: BR } }), u1 = P(B.udir), t1 = P(B.tdir);
    c.push(["the fill merges (exit 0)", f.a.status === 0 && f.S.fill === "ok", js([f.a.status, f.S.fill, f.S.error, f.S.check])]);
    c.push(["…asBuilt.into written, every other key of asBuilt as it was", u1.asBuilt.into === BR && js({ ...u1.asBuilt, into: undefined }) === js({ ...u0.asBuilt, into: undefined }), js([u1.asBuilt.into, Object.keys(u1.asBuilt)])]);
    const k = ((u1.notes || {}).corrections || []).slice(-1)[0] || {}, k0 = ((u0.notes || {}).corrections || []).length;
    c.push(["…one notes.corrections entry, saying what was written and from what", ((u1.notes || {}).corrections || []).length === k0 + 1 && k.what === `The branch #47's merge 806ce8e went into, \`${BR}\`, is written as asBuilt.into: the landing recorded none.` && js(k.into) === js({ from: null, to: BR }) && /^\d{4}-\d{2}-\d{2}$/.test(k.when), js(k)]);
    c.push(["…the summary names both", (f.S.merged || []).includes(`asBuilt.into ${BR}`) && (f.S.merged || []).includes("notes.corrections +1"), js(f.S.merged)]);
    c.push(["…status, step, detail and trail untouched", u1.status === u0.status && u1.wip.step === u0.wip.step && u1.wip.detail === u0.wip.detail && js(u1.trail) === js(u0.trail), js([u1.status, u1.wip.step])]);
    c.push(["the tracking board's Row mirrors the landing with the branch (unit.landing.into)", ((row(t1, "java-floor").unit || {}).landing || {}).into === BR, js(row(t1, "java-floor").unit.landing)]);
    const o = run(CHECK, [B.udir]);
    c.push(["check.js passes the unit's board", o.status === 0, (o.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).slice(0, 3).join(" | ")]);
    const before = rd(path.join(B.udir, "plan.json")), g = fill(B, { asBuilt: { into: BR } });
    c.push(["the same branch again: nothing written, said", g.a.status === 0 && rd(path.join(B.udir, "plan.json")) === before && (g.S.merged || []).some(x => /already so: nothing written/.test(x)), js([g.a.status, g.S.merged, g.S.error])]);
    const h = fill(B, { asBuilt: { into: "feat/other" } }), u2 = P(B.udir), k2 = u2.notes.corrections.slice(-1)[0];
    c.push(["another branch: written, its entry naming the branch recorded before", h.a.status === 0 && u2.asBuilt.into === "feat/other" && js(k2.into) === js({ from: BR, to: "feat/other" }) && /the landing recorded `feat\/issue-55-route`\.$/.test(k2.what), js([h.a.status, h.S.error, k2])]);
  });

  guard("anything else of asBuilt, a value that is no branch name, or a board it does not fit is refused, nothing written", c => {
    const B = repo("fi-no"), before = rd(path.join(B.udir, "plan.json"));
    [["asBuilt.into with another key", { asBuilt: { into: BR, merge: "abc1234" } }], ["another key of asBuilt alone", { asBuilt: { sha: "abc1234" } }], ["asBuilt not an object", { asBuilt: BR }],
      ["a value that is no branch name", { asBuilt: { into: "not a branch" } }], ["a value that is no text", { asBuilt: { into: 7 } }]].forEach(([what, fields]) => {
      const f = fill(B, fields);
      c.push([`${what}: refused (exit 2), nothing written`, f.a.status === 2 && f.S.fill === "refused" && rd(path.join(B.udir, "plan.json")) === before, js([f.a.status, f.S.error])]);
    });
    const N = repo("fi-building", u => { u.status = "building"; u.wip = { ...u.wip, step: "implementation", current: ["built"] }; u.milestones = (u.milestones || []).filter(m => m.column !== "built"); delete u.asBuilt.merge; delete u.asBuilt.pr; });
    const fn = fill(N, { asBuilt: { into: BR } });
    c.push(["a board that has not landed: refused", fn.a.status === 2 && /has not landed|records no merge/.test(fn.S.error || ""), js([fn.a.status, fn.S.error])]);
    const M = repo("fi-nomerge", u => { delete u.asBuilt.merge; });
    const fm = fill(M, { asBuilt: { into: BR } });
    c.push(["a landed board with no merge recorded: refused", fm.a.status === 2 && /records no merge/.test(fm.S.error || ""), js([fm.a.status, fm.S.error])]);
    const S0 = repo("fi-noparent", u => { u.parent = null; });
    const fs0 = fill(S0, { asBuilt: { into: BR } });
    c.push(["a board that is no sub-issue's: refused", fs0.a.status === 2 && /no sub-issue's/.test(fs0.S.error || ""), js([fs0.a.status, fs0.S.error])]);
    const ft = fill(B, { asBuilt: { into: BR } }, B.tdir);
    c.push(["a tracking board: refused", ft.a.status === 2 && /tracking board/.test(ft.S.error || ""), js([ft.a.status, ft.S.error])]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-fill-into");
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
