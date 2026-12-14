// The cases of the mark of a board being updated (plan/RULES.md §3, "Live updates"; GUIDANCE.md §11, "A board being updated"), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-updating.js [--out <dir>]. plan/scripts/updating.js
// sets wip.updating { since } and clears it, under the boards' lock, and embeds the board, so the sidecar carries the mark; set again it keeps its since,
// cleared on a board with none it writes nothing; check.js warns on a board that holds the mark (BOARD MARKED UPDATING), never fails it; the issue-board
// template's live indicator reads "LIVE · updating" while the mark stands, its dot still. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesUpdating(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the mark of a board being updated (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const UPD = sk("plan/scripts/updating.js"), CHECK = sk("plan/scripts/check.js");
  const sc = path.join(out, "updating"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const EXD = sk("plan/examples/38-handshake-empty-name"), dir = path.join(sc, "38-handshake-empty-name");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(EXD)) if (fs.statSync(path.join(EXD, f)).isFile()) fs.copyFileSync(path.join(EXD, f), path.join(dir, f));
  fs.copyFileSync(PB, path.join(dir, "dashboard.html"));
  const embed = run(sk("plan/scripts/embed.js"), [dir], { env });
  const plan = () => JSON.parse(rd(path.join(dir, "plan.json")));
  const groups = [];

  { const c = [];
    c.push(["the board is laid from the template under test", embed.status === 0, (embed.stderr || embed.stdout || "").slice(0, 200)]);
    const before = rd(path.join(dir, "plan.json"));
    const on = run(UPD, [dir, "--on", "--at", "2026-12-06T19:30:00Z", "--json"], { env }), j1 = JSON.parse(on.stdout || "{}");
    c.push(["--on sets wip.updating { since } at the given time", on.status === 0 && j1.updating === "on" && js(plan().wip.updating) === js({ since: "2026-12-06T19:30:00Z" }), js(plan().wip.updating)]);
    c.push(["the sidecar and the page carry the mark", /"updating":\s*\{\s*"since":\s*"2026-12-06T19:30:00Z"/.test(rd(path.join(dir, "plan.js"))) && /"updating":\s*\{\s*"since":\s*"2026-12-06T19:30:00Z"/.test(rd(path.join(dir, "dashboard.html"))), "plan.js or dashboard.html without the mark"]);
    const again = run(UPD, [dir, "--on", "--json"], { env }), j2 = JSON.parse(again.stdout || "{}");
    c.push(["set again, the mark keeps its since and nothing is written", again.status === 0 && j2.updating === "unchanged" && plan().wip.updating.since === "2026-12-06T19:30:00Z", js(j2)]);
    const chk = run(CHECK, [dir], { env }), warned = /warn\s+BOARD MARKED UPDATING: the board has been marked as being updated since 2026-12-06T19:30:00Z/.test(chk.stdout || "");
    c.push(["check.js warns on a marked board, and fails nothing for it", warned && !/FAIL[^\n]*updating/i.test(chk.stdout || ""), (chk.stdout || "").split(/\r?\n/).filter(l => /UPDATING|FAIL/.test(l)).join(" | ").slice(0, 300)]);
    const off = run(UPD, [dir, "--off", "--json"], { env }), j3 = JSON.parse(off.stdout || "{}");
    c.push(["--off clears the mark, and the board is as it was before", off.status === 0 && j3.updating === "off" && rd(path.join(dir, "plan.json")) === before, js(j3)]);
    const off2 = run(UPD, [dir, "--off", "--json"], { env }), j4 = JSON.parse(off2.stdout || "{}");
    c.push(["cleared on a board with no mark, it writes nothing", off2.status === 0 && j4.updating === "unchanged", js(j4)]);
    const chk2 = run(CHECK, [dir], { env });
    c.push(["with the mark cleared, check.js no longer warns on it", !/BOARD MARKED UPDATING/.test(chk2.stdout || ""), (chk2.stdout || "").split(/\r?\n/).filter(l => /UPDATING/.test(l)).join(" | ")]);
    const bad = run(UPD, [dir], { env }), both = run(UPD, [dir, "--on", "--off"], { env }), at = run(UPD, [dir, "--on", "--at", "soon"], { env }), none = run(UPD, [path.join(sc, "nowhere"), "--on"], { env });
    c.push(["refused, exit 2, nothing written: neither --on nor --off, both, a time that is none, a folder with no board", [bad, both, at, none].every(r => r.status === 2) && !("updating" in plan().wip), [bad, both, at, none].map(r => r.status).join(",")]);
    groups.push(["the mark of a board being updated: updating.js sets and clears wip.updating, embedded; check.js warns while it stands", c]); }

  { const c = [], t = rd(PB);
    c.push(["the live indicator reads \"LIVE · updating\" while wip.updating stands, before every other live state", /if\(WIP\.updating&&WIP\.updating\.since\)\{ c\.className="livechip on updating"; c\.innerHTML=`<span class="ld" aria-hidden="true"><\/span>LIVE\$\{vw\} · updating`/.test(t) && t.indexOf("livechip on updating") < t.indexOf("LIVE · data unavailable`"), "the indicator's branch for the mark is missing or after another state"]);
    c.push(["its dot holds still (no FillPulse on the mark)", !/livechip on updating fillpulse/.test(t), "a FillPulse on the mark"]);
    c.push(["a published copy is not live and never reads the mark (the branch sits after the not-live return)", t.indexOf("if(!live){") > 0 && t.indexOf("if(!live){") < t.indexOf("livechip on updating"), "the mark's branch precedes the not-live return"]);
    groups.push(["the mark of a board being updated: the issue-board template's live indicator", c]); }
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-updating");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
