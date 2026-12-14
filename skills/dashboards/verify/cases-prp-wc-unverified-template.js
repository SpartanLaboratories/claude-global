// The cases of an event while the plan-board template is unverified (plan/RULES.md §4, "Every event re-renders the board onto the current
// template", and "The foundation"), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-wc-unverified-template.js [--out <dir>]. A stand-in repository holds its own template, changed since its record
// (docs/plans/_template/verified.json), with the verified version in its recorded history. A board with a page keeps its page, the summary
// warning and no fill asked for the template; a folder with no board is laid from the last verified version, the page that version plus its data,
// which check.js --auto trusts with no browser pass; with that version missing from the history, the board is refused, naming why, nothing
// written. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpWcUnverifiedTemplate(X) {
  const { sk, out, targets } = X;
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path;
  if (!PB) return [["the unverified template cases (the plan-board template under test)", [["the plan-board template is under test", false, "a repository template set without it skips these groups"]]]];
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const git = (root, ...a) => cp.spawnSync("git", ["-C", root, "-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { encoding: "utf8", windowsHide: true });
  const APPLY = sk("plan/scripts/apply-event.js"), CHECK = sk("plan/scripts/check.js");
  const dev = require(sk("system/scripts/deviation.js"));
  const sc = path.join(out, "prp-wc-unverified-template"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json"), DASHBOARDS_NO_BROWSER: "1" };
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  const REG = { repo: "acme/widgets", updated: "2026-11-01", systems: [
    { slug: "widgets", name: "Widgets", kind: "repo", parent: null, status: "built", function: "The repository.", paths: ["."], board: "index.html", dsl: "workspace.dsl" },
    { slug: "cache", name: "the cache", kind: "system", parent: "widgets", status: "built", function: "Keep the answers a caller asked for.", paths: ["cache/"], board: null, dsl: null }] };
  const VERIFIED = dev.norm(rd(PB)), VSHA = dev.sha(VERIFIED), CHANGED = VERIFIED + "<!-- Verification case: the template changed since it was verified. -->\n";
  const empty = h => dev.norm(h).replace(/(<script type="application\/json" id="plan">)[\s\S]*?(<\/script>)/, "$1\n{}\n$2");
  let n = 0;
  /* a repository whose own plan-board template changed since its record; its verified version in the recorded history unless told otherwise */
  const repo = (cached) => { const root = path.join(sc, `t-${++n}`); fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true });
    wr(path.join(root, "docs", "dashboards", "systems.json"), js(REG));
    git(root, "init", "-q", "-b", "main"); wr(path.join(root, "README.md"), "x\n"); git(root, "add", "-A"); git(root, "commit", "-q", "-m", "base"); wr(path.join(root, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const T = path.join(root, "docs", "plans", "_template");
    wr(path.join(T, "dashboard.html"), CHANGED);
    wr(path.join(T, "verified.json"), JSON.stringify({ templates: { "dashboard.html": { sha256: VSHA, verified: "2026-11-01", history: [{ sha256: VSHA, verified: "2026-11-01", note: "verification case: the version verified" }] } } }, null, 2) + "\n");
    if (cached) wr(path.join(T, "history", "dashboard", `${VSHA.slice(0, 12)}.html`), VERIFIED);
    return root; };
  const raise = (root, folder, event, facts, at, issue) => { const rq = wr(path.join(sc, `rq-${n}-${event}-${Math.random().toString(36).slice(2, 7)}.json`), js({ v: 1, action: "plan-board", github: "acme/widgets", event, folder, ...(issue ? { issue } : {}), facts }));
    const a = run(APPLY, ["--event", rq, "--worktree", root, "--no-gh", "--no-live", "--at", at, "--json"], { env }); return { a, S: parse(a) }; };
  const tplWarn = (S, re) => (S.warnings || []).filter(w => /^TEMPLATE NOT VERIFIED: /.test(w) && re.test(w));
  const askedFill = S => (S.why || []).some(w => /changed since it was verified|not re-rendered \(run verify/.test(w));

  guard("a folder with no board, while the template is unverified: laid from the template's last verified version, warned, and check.js --auto trusts it", c => {
    const root = repo(true), folder = "docs/plans/93-response-cache", dir = path.join(root, ...folder.split("/"));
    c.push(["the stand-in: the repository's template is not verified, and its verified version is read from its recorded history", !dev.verified(path.join(root, "docs", "plans", "_template", "dashboard.html")).ok, "deviation.js verified()"]);
    const L = raise(root, folder, "sized", { step: "research", grade: 3, baseline: "abc1234", systems: ["cache"] }, "2026-11-03T02:17:16Z");
    c.push(["sized: laid, exit 0", L.a.status === 0 && L.S.result === "ok" && L.S.laid === folder, js([L.a.status, L.S.result, L.S.laid, L.S.error, L.S.check])]);
    const page = fs.existsSync(path.join(dir, "dashboard.html")) ? rd(path.join(dir, "dashboard.html")) : "";
    c.push(["…the page is the verified version plus its data, not the changed template", !!page && empty(page) === empty(VERIFIED) && !page.includes("the template changed since it was verified"), page ? "differs" : "no page"]);
    c.push(["…the summary warns, naming the version", tplWarn(L.S, new RegExp(`laid from its last verified version ${VSHA.slice(0, 12)}`)).length === 1, js(L.S.warnings)]);
    c.push(["…and asks no fill for the template", !askedFill(L.S), js(L.S.why)]);
    const k = run(CHECK, [dir, "--auto"], { env });
    c.push(["check.js --auto with no browser: passes, the board the last verified version plus its data, no browser pass", k.status === 0 && /ok\s+template: dashboard\.html is the template's last verified version [0-9a-f]{12} plus its data; browser pass not needed/.test(k.stdout) && !/browser: NOT RUN/.test(k.stdout), (k.stdout || "").split(/\r?\n/).filter(l => /template:|FAIL/.test(l)).join(" | ").slice(0, 500)]);
    c.push(["…the unverified template still warned on", /warn\s+template: the template docs\/plans\/_template\/dashboard\.html changed since it was verified/.test(k.stdout), (k.stdout || "").split(/\r?\n/).filter(l => /template:/.test(l)).join(" | ").slice(0, 300)]);
  });

  guard("a board with a page, while the template is unverified: its page kept, the summary warning, no fill asked for the template", c => {
    const root = repo(true), folder = "docs/plans/94-a-case", dir = path.join(root, ...folder.split("/"));
    const L = raise(root, folder, "sized", { step: "plan", grade: 3, baseline: "abc1234", systems: ["cache"] }, "2026-11-03T02:17:16Z");
    const before = rd(path.join(dir, "dashboard.html"));
    const h = raise(root, folder, "halted", { waitingOn: "Verification case: an answer." }, "2026-11-03T03:00:00Z", 94), after = rd(path.join(dir, "dashboard.html"));
    c.push(["an event on it: applied", L.a.status === 0 && h.a.status === 0 && h.S.result === "ok", js([L.a.status, L.S.error, h.a.status, h.S.result, h.S.error, h.S.check])]);
    c.push(["…its page kept (outside the data block, as before), not re-rendered onto the changed template", empty(after) === empty(before) && !after.includes("the template changed since it was verified"), "page"]);
    c.push(["…the summary warns that it keeps its page", tplWarn(h.S, /keeps its page/).length === 1, js(h.S.warnings)]);
    c.push(["…and asks no fill for the template", !askedFill(h.S), js([h.S.enrich, h.S.why])]);
  });

  guard("a folder with no board, the verified version not in the recorded history: refused, naming why, nothing written", c => {
    const root = repo(false), folder = "docs/plans/95-a-case", dir = path.join(root, ...folder.split("/"));
    const L = raise(root, folder, "sized", { step: "plan", grade: 3, baseline: "abc1234", systems: ["cache"] }, "2026-11-03T02:17:16Z");
    c.push(["exit 1, failed, the folder not laid", L.a.status === 1 && L.S.result === "failed" && !fs.existsSync(dir), js([L.a.status, L.S.result, L.S.laid, fs.existsSync(dir)])]);
    c.push(["…the error names the template unverified and why its verified version cannot be read", /has no board and the template is not verified/.test(L.S.error || "") && /cannot be read here/.test(L.S.error || "") && /not in verify\/history\//.test(L.S.error || ""), js(L.S.error)]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wc-unverified-template");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  /* as verify-templates.js does: the templates under test count as verified for the scripts the cases run (the stand-in's own template is not among them) */
  const { sha } = require(sk("system/scripts/deviation.js"));
  if (!process.env.DASHBOARDS_TEMPLATES_UNDER_TEST) process.env.DASHBOARDS_TEMPLATES_UNDER_TEST = JSON.stringify(targets.map(t => sha(fs.readFileSync(t.path, "utf8"))));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
