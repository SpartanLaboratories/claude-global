// The cases of a board check that crashed (plan/RULES.md §4, "The foundation", "A failure falls back cleanly"), run by verify-templates.js (it
// passes its helpers in), or on its own with no browser: node verify/cases-prp-wr-check-rerun.js [--out <dir>]. apply-event.js starts check.js on
// the board it would write; a child that died in a crash of the Node process itself (a crash code, a fatal signal or no exit code at all, with no
// result from the check) is rerun once, the event failing only if the rerun fails too, and the summary names the crash and the rerun; a check
// that fails with a result of its own, an exit 1 or a kill is never rerun. The crashing child is the verification's stand-in, which apply-event.js
// takes only under DASHBOARDS_VERIFY=1 with DASHBOARDS_VERIFY_CHECK_CRASH; without the first it runs check.js. Each group returns [title, cases], a
// case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWrCheckRerun(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the crashed check's cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "prp-wr-check-rerun"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const base = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  delete base.DASHBOARDS_VERIFY_CHECK_CRASH;
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js");
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), F = "docs/plans/38-handshake-empty-name";
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  let n = 0;
  /* an issue board at its implementation in a fresh repository */
  const fresh = name => {
    const main = path.join(sc, name), dir = path.join(main, ...F.split("/"));
    if (git(sc, "init", "-q", "-b", "master", main).status !== 0) throw new Error("git init failed");
    wr(path.join(main, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const p = copy(EX); Object.assign(p, { status: "building", asBuilt: { ref: "master", sha: p.baseline.sha, date: p.baseline.date } }); delete p.issueBoards;
    p.milestones = p.milestones.filter(m => m.column !== "built");
    p.wip = { ...p.wip, step: "implementation", since: "2026-11-20T08:00:00Z", updated: "2026-11-20T08:00:00Z", current: ["built"], open: [], event: { name: "plan-accepted", at: "2026-11-20T08:00:00Z" } };
    wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB));
    const e = cp.spawnSync(process.execPath, [EMBED, dir], { encoding: "utf8", windowsHide: true, env: base }); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(-300));
    return { main, dir };
  };
  /* a halt raised on it, with the stand-in as `crash` gives it ({ times, status, signal, stdout }), under the switch unless `off`. The stand-in ends
     only the first `times` checks: past them the real check runs and passes, so an event that fails with times 1 ran no second check */
  const halt = (B, crash, opts) => {
    const o = opts || {}, q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: EX.repo, issue: EX.issue, event: "halted", folder: F, facts: { waitingOn: "Verification case: an answer on the handshake's empty name." } }));
    const env = { ...base, ...(o.off ? {} : { DASHBOARDS_VERIFY: "1" }), ...(crash ? { DASHBOARDS_VERIFY_CHECK_CRASH: js(crash) } : {}) };
    if (o.off) delete env.DASHBOARDS_VERIFY;
    const a = cp.spawnSync(process.execPath, [APPLY, "--event", q, "--worktree", B.main, "--main", B.main, "--no-gh", "--no-live", "--at", "2026-11-20T09:00:00Z", "--json"], { encoding: "utf8", windowsHide: true, env });
    return { a, S: parse(a) };
  };
  const rerunWarn = S => (S.warnings || []).filter(w => /^CHECK RERUN: /.test(w));
  const step = B => JSON.parse(rd(path.join(B.dir, "plan.json"))).wip.step;

  guard("a check that crashed once with no result is rerun, and the event applies", c => {
    const B = fresh("cr-once"), r = halt(B, { times: 1, status: 3221225477 });
    c.push(["the halt applies (exit 0), the board halted, the check passing", r.a.status === 0 && r.S.result === "ok" && step(B) === "halted" && /^pass/.test(r.S.check || ""), js([r.a.status, r.S.result, r.S.error, r.S.check, step(B)])]);
    c.push(["…the summary names the crash and the rerun, word for word", js(rerunWarn(r.S)) === js([`CHECK RERUN: check.js on ${F} ended in a crash (exit 3221225477 (0xC0000005), no result) and was rerun once: the rerun passed`]), js(r.S.warnings)]);
    c.push(["…and its check line counts the warning", /fast-path warning/.test(r.S.check || ""), r.S.check]);
  });

  guard("every crash form is rerun: the codes, a fatal signal, no exit code at all", c => {
    [[{ status: 3221226505 }, "exit 3221226505 (0xC0000409), no result"], [{ status: 2147483651 }, "exit 2147483651 (0x80000003), no result"], [{ status: 139 }, "exit 139, no result"],
      [{ status: -1073741819 }, "exit 3221225477 (0xC0000005), no result"], [{ status: null, signal: "SIGSEGV" }, "signal SIGSEGV, no result"], [{ status: null }, "no exit code, no result"]].forEach(([k, words], i) => {
      const B = fresh(`cr-form-${i}`), r = halt(B, { times: 1, ...k });
      c.push([`${words}: rerun, the halt applied`, r.a.status === 0 && step(B) === "halted" && rerunWarn(r.S).length === 1 && rerunWarn(r.S)[0].includes(`(${words})`) && /the rerun passed$/.test(rerunWarn(r.S)[0]), js([r.a.status, r.S.error, rerunWarn(r.S)])]);
    });
  });

  guard("a check that crashes on its rerun too fails the event, every file put back, both said", c => {
    const B = fresh("cr-twice"), before = rd(path.join(B.dir, "plan.json")), r = halt(B, { times: 2, status: 3221225477 });
    c.push(["the halt fails (exit 1), the board as it was", r.a.status === 1 && r.S.result === "failed" && rd(path.join(B.dir, "plan.json")) === before, js([r.a.status, r.S.result, r.S.error])]);
    c.push(["…its check line names the crash and the one rerun", /^FAIL: .*\(rerun once after a crash, exit 3221225477 \(0xC0000005\), no result\)( · \d+ fast-path warnings? \(below\))?$/.test(r.S.check || ""), r.S.check]);
    c.push(["…its warning says the rerun crashed too", rerunWarn(r.S).length === 1 && /the rerun crashed too \(exit 3221225477 \(0xC0000005\), no result\)$/.test(rerunWarn(r.S)[0]), js(r.S.warnings)]);
    const B3 = fresh("cr-thrice"), r3 = halt(B3, { times: 3, status: 3221225477 });
    c.push(["…and it is rerun once only: three crashes in a row fail it as two do, one rerun said", r3.a.status === 1 && rerunWarn(r3.S).length === 1, js([r3.a.status, r3.S.warnings])]);
  });

  guard("a check that fails with a result of its own, an exit 1 or a kill is never rerun", c => {
    [["a crash code with a result printed", { status: 3221225477, stdout: "FAIL  Verification case: a failure the check printed\n\n1 failure\n" }], ["an exit 1 with nothing printed", { status: 1 }],
      ["a kill (SIGTERM)", { status: null, signal: "SIGTERM" }], ["a kill (SIGKILL)", { status: null, signal: "SIGKILL" }]].forEach(([what, k], i) => {
      const B = fresh(`cr-no-${i}`), before = rd(path.join(B.dir, "plan.json")), r = halt(B, { times: 1, ...k });
      c.push([`${what}: the event fails as the one check ended (a rerun would have passed), nothing said of a rerun`, r.a.status === 1 && rd(path.join(B.dir, "plan.json")) === before && !rerunWarn(r.S).length && !/rerun/.test(r.S.check || ""), js([r.a.status, r.S.check, r.S.warnings])]);
    });
  });

  guard("the stand-in answers the verification's switch alone: without DASHBOARDS_VERIFY the real check runs", c => {
    const B = fresh("cr-off"), r = halt(B, { times: 2, status: 3221225477 }, { off: true });
    c.push(["DASHBOARDS_VERIFY_CHECK_CRASH set, DASHBOARDS_VERIFY not: the halt applies, nothing crashed, nothing rerun", r.a.status === 0 && step(B) === "halted" && !rerunWarn(r.S).length, js([r.a.status, r.S.error, r.S.check, r.S.warnings])]);
    const B2 = fresh("cr-none"), r2 = halt(B2, null);
    c.push(["no stand-in: the halt applies with no rerun", r2.a.status === 0 && !rerunWarn(r2.S).length, js([r2.a.status, r2.S.error, r2.S.warnings])]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-check-rerun");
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
