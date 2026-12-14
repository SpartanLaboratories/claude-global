// The cases of how a sweep's warning stage ends, how a rule says it binds closed boards, and the sweep of a widened rule (GUIDANCE.md §11,
// "A rule that can fail boards: the sweep and its warning stage"; system/scripts/sweep.js, sweeplib.js, privaterefs.js), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wc-sweep.js [--out <dir>].
// 1. The stage ends by a sweep: a sweep after the docs-only landing that still finds a text, a listed one or one the writers fix, keeps the
//    stage standing for the texts it found; one that finds nothing ends it, recorded as ended by a sweep with the commit it read, and status
//    says so; a first sweep that finds nothing has no stage at all.
// 2. The hand mark: sweep.js landed refused without a reason, with an empty one, or with one that holds a text the rule bars, the record
//    untouched; with a reason, recorded and shown by status; an entry marked before a reason was needed reads as ended by hand, no reason.
// 3. Closed boards: whether the rule binds them is read from the rule's own line in the skill's rule file (for the private repositories, yes);
//    a missing file, section or line, or two lines, refuse the sweep (exit 2) with nothing written, --fix included; a --binds-closed that
//    disagrees with the line is refused and one that agrees is taken; a closed board is read where the line says yes and skipped where it says
//    no; the stand-in tree is read only under the verification.
// 4. A widening's sweep (--widening): only the texts the widening newly fails are recorded, fixed or listed, the others listed apart as refused
//    before it and never kept, so the writers warn on the first and refuse the second; an unknown widening, or a widening's sweep while another
//    placement's stage stands, refused with nothing written; privaterefs.js matches as before with no option, and leaves the widening out with it.
// 5. Unchanged: a run's checkout (--run) is only read, its finds recorded; no other spelling than a name's own is matched.
// No case reads GitHub, this machine's caches or its sweeps' record: the private repositories are verify/fixtures/private-repositories.json, the
// org work board's repositories a list of the case's own, the record a file of the case's own (DASHBOARDS_SWEEPS), and the rule's line a
// stand-in rule file of the case's own (DASHBOARDS_RULES_TREE) but where a case reads the skill's own rule file by name.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesWcSweep(X) {
  const { sk, out } = X, targets = X.targets || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const J = n => JSON.parse(rd(sk(n))), copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const sc = path.join(out, "wc-sweep"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const SKILL = path.dirname(sk("SKILL.md"));
  const FIXTURE = sk("verify/fixtures/private-repositories.json");
  const CONFIG = wr(path.join(sc, "repositories.json"), js({ owner: "acme", repositories: ["widgets", "gadgets", "Support"], organizations: [] }));
  const RULE = "private-repositories";
  let n = 0;
  /* a stand-in rule file: its "Private repositories" section with the given lines */
  const rulesTree = (name, lines, opts) => { const root = path.join(sc, `rules-${name}`);
    if (!(opts && opts.noFile)) wr(path.join(root, "plan", "RULES.md"), ["# A stand-in rule file", "", ...(opts && opts.noSection ? ["**Another section** (a stand-in)."] : ["**Private repositories** (a stand-in of the rule's own section)."]), "",
      "- **What names one.** Its owner/name, as the rule says.", ...lines, "", "**The next section** follows.", "- **Binds closed boards: no.** A line of the next section, never read for this rule.", ""].join("\n"));
    else fs.mkdirSync(root, { recursive: true });
    return root; };
  const RULES_YES = rulesTree("yes", ["- **Binds closed boards: yes.** The stand-in's line."]), RULES_NO = rulesTree("no", ["- **Binds closed boards: no.** The stand-in's line."]);
  const envWith = (rec, rules) => { const e = { ...process.env, DASHBOARDS_VERIFY: "1", DASHBOARDS_PRIVATES: FIXTURE, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
    delete e.DASHBOARDS_PRIVATES_CACHE; delete e.DASHBOARDS_GH; if (rec) e.DASHBOARDS_SWEEPS = rec; else delete e.DASHBOARDS_SWEEPS;
    if (rules === "skill") delete e.DASHBOARDS_RULES_TREE; else e.DASHBOARDS_RULES_TREE = rules || RULES_YES; return e; };
  const run = (f, a, env) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env });
  const parse = a => { try { return JSON.parse((a.stdout || "").trim().split(/\r?\n/).pop()); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const SWEEP = sk("system/scripts/sweep.js"), CHECK = sk("plan/scripts/check.js");
  const PB = tp("templates/work/dashboard.html");
  const fails = r => (r.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)), warns = r => (r.stdout || "").split(/\r?\n/).filter(l => /^warn/i.test(l));
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const lib = require(sk("plan/scripts/lib.js"));

  /* an issue board in implementation, from the worked example (as verify/cases-sweep.js lays one) */
  const EX = J("plan/examples/38-handshake-empty-name/plan.json"), T0 = "2026-11-03T03:28:38Z";
  const STEPS = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
  const STG = (a, b) => [{ id: "S1", name: "Stage one", state: a }, { id: "S2", name: "Stage two", state: b }];
  const flight = () => { const x = copy(EX), ids = x.rows.map(r => r.id); Object.assign(x, { status: "building", asBuilt: null, repo: "acme/widgets" }); x.rows.forEach(r => { r.asBuilt.state = "pending"; delete r.asBuilt.statements; });
    x.milestones = x.milestones.filter(m => m.column !== "built"); if (x.impact) x.impact.basis = "plan";
    x.wip = { ...x.wip, step: "implementation", since: T0, updated: T0, current: ["built"], questions: [], research: null, open: [], qa: [], plan: null, remediation: null, history: {}, waits: [],
      stages: STG("current", "todo").map(s => ({ ...s, rows: [ids[0]] })), steps: STEPS.slice(), event: { name: "branch-cut", at: T0 } }; return x; };
  const OLD = "The helpers live in acme/VaultKeeper.", TITLE = "Port acme/Support#3 helpers";
  const named = () => { const p = flight(); p.rows[0].gap.summary = OLD; p.issueTitle = TITLE; return p; };
  /* a board's three files written raw, as an older writer left them */
  const lay = (root, p) => { const dir = path.join(root, ...p.folder.split("/")), json = JSON.stringify(p, null, 2) + "\n";
    wr(path.join(dir, "plan.json"), json); wr(path.join(dir, "dashboard.html"), lib.writeBlock(rd(PB), "plan", json)); wr(path.join(dir, "plan.js"), lib.sidecarText("plan", json)); return dir; };
  const tree = (boards, more) => { const root = path.join(sc, `t-${++n}`); fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true });
    boards.forEach(p => lay(root, p)); (more || []).forEach(([f, t]) => wr(path.join(root, ...f.split("/")), t)); return root; };
  /* a tree that is a git checkout of its own, its boards committed (the default branch the sweep reads) */
  const gitTree = boards => { const root = tree(boards); if (git(sc, "init", "-q", "-b", "master", root).status !== 0) throw new Error("git init failed"); commit(root, "the boards"); return root; };
  const commit = (root, m) => { git(root, "add", "-A"); git(root, "commit", "-q", "-m", m); return (git(root, "rev-parse", "HEAD").stdout || "").trim(); };
  const files = (root, folder) => ["plan.json", "dashboard.html", "plan.js"].map(f => { try { return rd(path.join(root, ...folder.split("/"), f)); } catch (e) { return null; } }).join("\u0000");
  const P = (root, folder) => JSON.parse(rd(path.join(root, ...folder.split("/"), "plan.json")));
  const recFile = () => path.join(sc, `record-${++n}.json`);
  const readRec = f => { try { return rd(f); } catch (e) { return null; } };
  const entryOf = f => JSON.parse(rd(f)).sweeps[0].repositories.find(r => r.repo === "acme/widgets");
  const sweep = (a, rec, rules) => { const r = run(SWEEP, [...a, "--config", CONFIG, "--json"], envWith(rec, rules)); return { r, s: parse(r) }; };
  const swept = (root, rec, more, rules) => sweep(["run", RULE, "--repo", "acme/widgets", "--tree", root, "--placed", "2026-11-17", ...(more || [])], rec, rules);
  const status = rec => { const j = sweep(["status"], rec), t = run(SWEEP, ["status"], envWith(rec)); return { s: j.s, text: t.stdout || "" }; };

  guard("the stage ends by a sweep after the landing that finds nothing, fixed and listed texts alike; one that still finds a text keeps it standing", c => {
    const rec = recFile(), p = named(), root = gitTree([p]), dir = path.join(root, ...p.folder.split("/"));
    const a = swept(root, rec, ["--fix", "--at", "2026-11-20T01:00:00Z"]);
    c.push(["the first sweep fixes the quotation and lists the other text: the stage stands", a.r.status === 0 && a.s.stage === "warning" && (a.s.fixed || []).length === 1 && (a.s.listed || []).length === 1 && entryOf(rec).landed === null, js([a.s.error, a.s.stage, a.s.fixed, a.s.listed])]);
    const landing = commit(root, "the docs-only landing");
    const b = swept(root, rec, ["--at", "2026-11-21T01:00:00Z"]), eb = entryOf(rec);
    c.push(["a sweep of the default branch after the docs-only landing that still finds the listed text keeps the stage standing", b.r.status === 0 && b.s.stage === "warning" && eb.landed === null && !eb.ended && eb.sha === landing, js([b.s.error, b.s.stage, eb.landed, eb.ended, eb.sha === landing])]);
    c.push(["…for the texts it found: the listed text's mark alone, the fixed quotation gone from the record", js(eb.texts) === js([require(sk("system/scripts/sweeplib.js")).textHash(OLD)]) && (b.s.listed || []).length === 1 && b.s.listed[0].at === "rows[0].gap.summary", js([eb.texts.length, b.s.listed])]);
    const st = status(rec), r0 = st.s.sweeps[0].repositories[0];
    c.push(["status: the stage standing", r0.stage === "warning" && r0.ended === null && /acme\/widgets: warning stage/.test(st.text), js(r0)]);
    const r1 = run(CHECK, [dir], envWith(rec));
    c.push(["in the stage, check.js still warns on the listed text, naming the sweep", !fails(r1).some(l => /PRIVATE/.test(l)) && warns(r1).some(l => /KEPT BY A SWEEP: plan\.json .*rows\[0\]\.gap\.summary/.test(l)), [fails(r1).join(" | "), warns(r1).filter(l => /PRIVATE/.test(l)).join(" | ")].join(" || ")]);
    const q = P(root, p.folder); q.rows[0].gap.summary = "The helpers live in a library of their own."; lay(root, q);
    const reworded = commit(root, "the listed text reworded");
    const d = swept(root, rec, ["--at", "2026-11-22T01:00:00Z"]), ed = entryOf(rec);
    c.push(["a sweep that finds nothing ends the stage, recorded as ended by a sweep with the commit it read", d.r.status === 0 && d.s.finds === 0 && d.s.stage === "ended" && ed.landed === "2026-11-22T01:00:00Z" && js(ed.ended) === js({ by: "sweep", at: "2026-11-22T01:00:00Z", sha: reworded }), js([d.s.error, d.s.stage, ed.landed, ed.ended])]);
    const st2 = status(rec), r2 = st2.s.sweeps[0].repositories[0];
    c.push(["status shows how the stage ended", r2.stage === "ended" && r2.ended.by === "sweep" && new RegExp(`acme/widgets: ended 2026-11-22T01:00:00Z by a sweep that found nothing \\(${reworded.slice(0, 7)}\\)`).test(st2.text), js([r2, st2.text])]);
    q.rows[0].gap.summary = OLD; lay(root, q);
    const r3 = run(CHECK, [dir], envWith(rec));
    c.push(["once ended, the old text written again fails the check, as the rule says", r3.status === 1 && fails(r3).some(l => /PRIVATE REPOSITORY: plan\.json .*rows\[0\]\.gap\.summary/.test(l)) && !warns(r3).some(l => /KEPT BY A SWEEP/.test(l)), fails(r3).join(" | ")]);
    q.rows[0].gap.summary = "The helpers live in a library of their own."; lay(root, q);
    const e = swept(root, rec, ["--at", "2026-11-23T01:00:00Z"]), ee = entryOf(rec);
    c.push(["a later sweep that finds nothing keeps how the stage ended", e.r.status === 0 && e.s.stage === "ended" && js(ee.ended) === js(ed.ended), js([e.s.stage, ee.ended])]);
    /* a quotation alone, which the writers fix: the stage stands until the fix has landed and a sweep finds nothing */
    const rec2 = recFile(), p2 = flight(); p2.issueTitle = TITLE; const root2 = gitTree([p2]);
    const f1 = swept(root2, rec2, ["--at", "2026-11-20T01:00:00Z"]), f2 = swept(root2, rec2, ["--at", "2026-11-20T02:00:00Z"]);
    c.push(["a quotation the writers fix, not yet fixed: the sweep again finds it and the stage stands", f1.s.stage === "warning" && f2.r.status === 0 && f2.s.stage === "warning" && (f2.s.fixable || []).length === 1 && entryOf(rec2).landed === null, js([f2.s.error, f2.s.stage, f2.s.fixable])]);
    const f3 = swept(root2, rec2, ["--fix", "--at", "2026-11-20T03:00:00Z"]);
    c.push(["…the sweep that fixes it still found it: the stage stands until its fix lands", f3.r.status === 0 && f3.s.stage === "warning" && (f3.s.fixed || []).length === 1 && entryOf(rec2).landed === null, js([f3.s.error, f3.s.stage])]);
    commit(root2, "the docs-only landing");
    const f4 = swept(root2, rec2, ["--at", "2026-11-21T01:00:00Z"]);
    c.push(["…and the sweep after its landing, finding nothing, ends it", f4.r.status === 0 && f4.s.stage === "ended" && entryOf(rec2).ended.by === "sweep", js([f4.s.error, f4.s.stage, entryOf(rec2).ended])]);
    const g = swept(tree([flight()]), recFile(), ["--at", "2026-11-20T01:00:00Z"]);
    c.push(["a first sweep that finds nothing has no stage at all: none, not ended", g.r.status === 0 && g.s.stage === "none" && !g.s.ended, js([g.s.error, g.s.stage, g.s.ended])]);
  });

  guard("the hand mark is the exception: sweep.js landed needs a reason, which the record keeps and status shows", c => {
    const rec = recFile(), p = named(), root = tree([p]);
    swept(root, rec, ["--at", "2026-11-20T01:00:00Z"]);
    const was = readRec(rec);
    const u1 = sweep(["landed", RULE, "--repo", "acme/widgets"], rec);
    c.push(["landed without a reason is refused, saying the stage ends by a sweep after the landing, the record untouched", u1.r.status === 2 && /--reason <why> is needed/.test(u1.s.error || "") && /sweep of its default branch after the docs-only landing that finds nothing/.test(u1.s.error || "") && readRec(rec) === was, js(u1.s)]);
    const u2 = sweep(["landed", RULE, "--repo", "acme/widgets", "--reason", "   "], rec);
    c.push(["…and with an empty one", u2.r.status === 2 && /--reason <why> is needed/.test(u2.s.error || "") && readRec(rec) === was, js(u2.s)]);
    const u3 = sweep(["landed", RULE, "--repo", "acme/widgets", "--reason", "the boards moved to acme/VaultKeeper"], rec);
    c.push(["…and with one that holds a text the rule bars: the record holds none", u3.r.status === 2 && /--reason holds a text the rule bars/.test(u3.s.error || "") && readRec(rec) === was && !/VaultKeeper/.test(readRec(rec)), js(u3.s)]);
    const WHY = "the repository's default branch cannot be checked out on this machine";
    const l = sweep(["landed", RULE, "--repo", "acme/widgets", "--reason", WHY, "--at", "2026-11-21T00:00:00Z"], rec), e = entryOf(rec);
    c.push(["with a reason, the stage ends by hand, the reason recorded with the time", l.r.status === 0 && l.s.result === "landed" && e.landed === "2026-11-21T00:00:00Z" && js(e.ended) === js({ by: "hand", at: "2026-11-21T00:00:00Z", reason: WHY }), js([l.s, e.ended])]);
    const st = status(rec), r = st.s.sweeps[0].repositories[0];
    c.push(["status shows it ended by hand, with its reason", r.stage === "ended" && r.ended.by === "hand" && r.ended.reason === WHY && st.text.includes(`acme/widgets: ended 2026-11-21T00:00:00Z by hand: ${WHY}`), js([r, st.text])]);
    const l2 = sweep(["landed", RULE, "--repo", "acme/widgets", "--reason", "again"], rec);
    c.push(["landed again changes nothing and names how it ended", l2.r.status === 0 && l2.s.result === "unchanged" && l2.s.ended.reason === WHY && entryOf(rec).ended.reason === WHY, js(l2.s)]);
    /* an entry marked by hand before a reason was needed, and one where nothing was found */
    const old = recFile(), SW = require(sk("system/scripts/sweeplib.js"));
    wr(old, js({ schema: SW.SCHEMA, sweeps: [{ rule: RULE, cite: "x", placed: "2026-11-17", bindsClosed: true, swept: "2026-11-20T01:00:00Z", repositories: [
      { repo: "acme/widgets", swept: "2026-11-20T01:00:00Z", landed: "2026-11-21T00:00:00Z", texts: [SW.textHash(OLD)] },
      { repo: "acme/gadgets", swept: "2026-11-20T01:00:00Z", landed: "2026-11-20T01:00:00Z", nothingFound: true, texts: [] }] }] }));
    const so = status(old), rw = so.s.sweeps[0].repositories.find(x => x.repo === "acme/widgets"), rg = so.s.sweeps[0].repositories.find(x => x.repo === "acme/gadgets");
    c.push(["an entry marked by hand before a reason was needed reads as ended by hand, with no reason recorded", rw.stage === "ended" && js(rw.ended) === js({ by: "hand", at: "2026-11-21T00:00:00Z", reason: null }) && /acme\/widgets: ended 2026-11-21T00:00:00Z by hand, with no reason recorded/.test(so.text), js([rw, so.text])]);
    c.push(["…and one where nothing was found as no stage", rg.stage === "none" && rg.ended === null && /acme\/gadgets: no stage, nothing found/.test(so.text), js(rg)]);
  });

  guard("closed boards: the rule's own line says whether it binds them, read from the rule file; a flag that disagrees is refused", c => {
    const SW = require(sk("system/scripts/sweeplib.js"));
    let own = null, ownErr = null; try { own = SW.bindsClosed(RULE, SKILL); } catch (e) { ownErr = e.message; }
    c.push(["the skill's own rule file says the private repositories' rule binds closed boards: one line in plan/RULES.md §1, \"Private repositories\"", !!own && own.value === true && own.file === "plan/RULES.md" && own.section === "Private repositories" && SW.CLOSED_LINE.test(rd(sk("plan/RULES.md")).split(/\r?\n/)[own.line - 1]), js(own || ownErr)]);
    const q = named(); q.folder = "docs/plans/41-closed"; q.issue = 41; q.status = "built"; q.wip = { ...q.wip, step: "landed" };
    const root = tree([q]);
    const own2 = swept(root, recFile(), ["--at", "2026-11-20T01:00:00Z"], "skill");
    c.push(["a sweep with no stand-in reads that line, and so reads a closed board", own2.r.status === 0 && own2.s.bindsClosed === true && own2.s.skippedClosed === 0 && own2.s.boards === 1 && own2.s.finds === 2, js([own2.s.error, own2.s.bindsClosed, own2.s.boards, own2.s.skippedClosed])]);
    const y = swept(root, recFile(), ["--at", "2026-11-20T01:00:00Z"], RULES_YES), no = swept(root, recFile(), ["--at", "2026-11-20T01:00:00Z"], RULES_NO);
    c.push(["a closed board is read where the line says yes", y.r.status === 0 && y.s.bindsClosed === true && y.s.boards === 1 && y.s.skippedClosed === 0 && y.s.finds === 2, js([y.s.error, y.s.boards])]);
    c.push(["…and skipped where it says no, the line of the next section never read for this rule", no.r.status === 0 && no.s.bindsClosed === false && no.s.boards === 0 && no.s.skippedClosed === 1 && no.s.stage === "none", js([no.s.error, no.s.boards, no.s.skippedClosed])]);
    const agree = swept(root, recFile(), ["--binds-closed", "yes"], RULES_YES), rec = recFile();
    const dis = swept(root, rec, ["--binds-closed", "no", "--fix"], RULES_YES);
    c.push(["a --binds-closed that agrees with the line is taken", agree.r.status === 0 && agree.s.bindsClosed === true, js([agree.s.error])]);
    c.push(["one that disagrees is refused, naming the line, with nothing recorded", dis.r.status === 2 && /--binds-closed no disagrees with the rule's own line \(plan\/RULES\.md, "Private repositories", line \d+\): the rule binds closed boards/.test(dis.s.error || "") && readRec(rec) === null, js(dis.s)]);
    const bad = [
      ["no rule file", rulesTree("nofile", [], { noFile: true }), /plan\/RULES\.md cannot be read/],
      ["no section of the rule's name", rulesTree("nosection", ["- **Binds closed boards: yes.** x"], { noSection: true }), /holds no section "Private repositories"/],
      ["no line in the section", rulesTree("noline", ["- **Closed boards.** It binds them, in other words."]), /holds no line of the form/],
      ["two lines in the section", rulesTree("twolines", ["- **Binds closed boards: yes.** x", "- **Binds closed boards: no.** y"]), /holds 2 lines of the form/]
    ];
    bad.forEach(([what, rules, re]) => {
      const p = named(), r0 = tree([p]), rf = recFile(), before = files(r0, p.folder), b = swept(r0, rf, ["--fix"], rules);
      c.push([`${what}: the sweep is refused (exit 2), nothing recorded and no board written, --fix included`, b.r.status === 2 && re.test(b.s.error || "") && /the sweep is refused, nothing written/.test(b.s.error || "") && readRec(rf) === null && files(r0, p.folder) === before, js(b.s)]);
    });
    /* the stand-in tree is read only under the verification */
    const keep = { V: process.env.DASHBOARDS_VERIFY, T: process.env.DASHBOARDS_RULES_TREE };
    try {
      delete process.env.DASHBOARDS_VERIFY; process.env.DASHBOARDS_RULES_TREE = RULES_NO;
      let v = null; try { v = SW.bindsClosed(RULE).value; } catch (e) { v = "unread"; }
      c.push(["outside the verification a stand-in tree is never read: the skill's own rule file is", v !== false, String(v)]);
      process.env.DASHBOARDS_VERIFY = "1";
      c.push(["…under it, the case's stand-in is", SW.bindsClosed(RULE).value === false, ""]);
    } finally { if (keep.V === undefined) delete process.env.DASHBOARDS_VERIFY; else process.env.DASHBOARDS_VERIFY = keep.V; if (keep.T === undefined) delete process.env.DASHBOARDS_RULES_TREE; else process.env.DASHBOARDS_RULES_TREE = keep.T; }
  });

  guard("a widening's sweep keeps only the texts the widening newly fails, and lists the others as refused before it (sweep.js run --widening)", c => {
    const SW = require(sk("system/scripts/sweeplib.js")), PR = require(sk("system/scripts/privaterefs.js"));
    const SUM = "Rehearsed in hidden-ledger before the swap.", EXC = "Run the rewrite in hidden-ledger first.";
    const wide = () => { const p = named(); p.impact = { ...(p.impact || {}), summary: SUM }; p.rows[1].verdict.statements[0].excerpt = { ...(p.rows[1].verdict.statements[0].excerpt || {}), paragraph: EXC }; return p; };
    const STATE = rd(tp("templates/state/system.html")).replace("<footer>", "<p>Its tests run against acme/hidden-ledger.</p>\n<p>Its fixtures come from hidden-ledger.</p>\n<footer>");
    const p = wide(), root = tree([p], [["docs/dashboards/system-alpha/index.html", STATE]]), dir = path.join(root, ...p.folder.split("/")), rec = recFile();
    const w = swept(root, rec, ["--widening", "lower-case-hyphened", "--at", "2026-11-20T01:00:00Z"]), e = entryOf(rec);
    c.push(["the sweep runs, its widening named", w.r.status === 0 && w.s.result === "swept" && w.s.widening === "lower-case-hyphened" && e.widening === "lower-case-hyphened", js([w.s.error, w.s.widening])]);
    c.push(["only the texts the widening newly fails are kept: the bare lower-case name with hyphens in the summary, the excerpt and the page's line", js(e.texts.slice().sort()) === js([SW.textHash(SUM), SW.textHash(EXC), SW.lineHash("<p>Its fixtures come from hidden-ledger.</p>")].sort()), js(e.texts)]);
    const ls = w.s.listed || [];
    c.push(["…fixable and listed as before, but only those", (w.s.fixable || []).length === 1 && /excerpt\.paragraph$/.test(w.s.fixable[0].at) && ls.length === 2 && ls.some(x => x.at === "impact.summary") && ls.some(x => x.board === "docs/dashboards/system-alpha/index.html" && /^its page, line \d+$/.test(x.at)), js([w.s.fixable, ls])]);
    const rb = (w.s.refusedBefore || []).map(x => x.at).sort();
    c.push(["the others are listed apart, as refused before the widening: the CamelCase name, the quoted title, the owner/name on the page", rb.length === 3 && rb.includes("rows[0].gap.summary") && rb.includes("issueTitle") && rb.some(a => /^its page, line \d+$/.test(a)) && (e.refusedBefore || []).length === 3 && w.s.refusedBefore.find(x => x.at === "issueTitle").quoted === true, js(w.s.refusedBefore)]);
    c.push(["…never kept, and the record holds no text", !e.texts.includes(SW.textHash(OLD)) && !/VaultKeeper|hidden-ledger|Support/.test(rd(rec)), rd(rec).slice(0, 300)]);
    const r1 = run(CHECK, [dir], envWith(rec));
    c.push(["so check.js warns on a text the widening newly fails, naming the sweep, and fails one the rule refused before it", warns(r1).some(l => /KEPT BY A SWEEP: plan\.json .*impact\.summary/.test(l)) && fails(r1).some(l => /^FAIL.*PRIVATE REPOSITORY: plan\.json .*rows\[0\]\.gap\.summary/.test(l)) && !fails(r1).some(l => /impact\.summary/.test(l)), [fails(r1).join(" | "), warns(r1).filter(l => /PRIVATE/.test(l)).join(" | ")].join(" || ")]);
    const st = status(rec), r = st.s.sweeps[0].repositories[0];
    c.push(["status names the widening and how many it lists as refused before it", r.widening === "lower-case-hyphened" && r.refusedBefore === 3 && /acme\/widgets \(widening lower-case-hyphened, 3 refused before it\): warning stage/.test(st.text), js([r, st.text])]);
    const all = swept(tree([wide()], [["docs/dashboards/system-alpha/index.html", STATE]]), recFile(), ["--at", "2026-11-20T01:00:00Z"]);
    c.push(["without --widening the same boards keep every find, as built", all.r.status === 0 && all.s.finds === 6 && !all.s.refusedBefore, js([all.s.error, all.s.finds])]);
    const rf = recFile(), u = swept(root, rf, ["--widening", "no-such-widening"]);
    c.push(["an unknown widening is refused, naming the rule's widenings, nothing recorded", u.r.status === 2 && /--widening no-such-widening: the rule private-repositories has no such widening \(system\/scripts\/sweeplib\.js RULES: lower-case-hyphened, lower-case-joined-or-digit, inside-joined-word\)/.test(u.s.error || "") && readRec(rf) === null, js(u.s)]);
    const rs = recFile(); swept(tree([named()]), rs, ["--at", "2026-11-18T01:00:00Z"]); const held = readRec(rs);
    const v = sweep(["run", RULE, "--repo", "acme/widgets", "--tree", root, "--placed", "2026-11-25", "--widening", "lower-case-hyphened"], rs);
    c.push(["a widening's sweep is refused while another placement's stage stands in the repository, the record untouched", v.r.status === 2 && /the warning stage of private-repositories placed 2026-11-17 still stands in acme\/widgets/.test(v.s.error || "") && readRec(rs) === held, js(v.s)]);
    /* privaterefs.js: today's matching with no option, the widening left out with it */
    const S = PR.privatesOf(), without = { without: ["lower-case-hyphened"] };
    c.push(["privaterefs.js with no option matches as the rule does: the bare lower-case name with hyphens found", js(PR.privateRefs(SUM, S)) === js(["acme/hidden-ledger"]) && js(PR.privateRefs(SUM, S, {})) === js(["acme/hidden-ledger"]), js(PR.privateRefs(SUM, S))]);
    c.push(["…and with the widening left out, not found bare, still found as owner/name and name#n", PR.privateRefs(SUM, S, without).length === 0 && js(PR.privateRefs("See acme/hidden-ledger.", S, without)) === js(["acme/hidden-ledger"]) && js(PR.privateRefs("Fixed in hidden-ledger#2.", S, without)) === js(["acme/hidden-ledger"]), js(PR.privateRefs(SUM, S, without))]);
    c.push(["the rule's widenings in sweeplib.js RULES are privaterefs.js's, each with the option that leaves it out", js(SW.RULES[RULE].widenings.map(x => x.id)) === js(Object.keys(PR.WIDENINGS)) && SW.RULES[RULE].widenings.every(x => js(x.leaveOut) === js({ without: [x.id] })), js(SW.RULES[RULE].widenings)]);
  });

  guard("unchanged: a run's checkout is only read and its finds recorded; no other spelling than a name's own is matched", c => {
    const PR = require(sk("system/scripts/privaterefs.js"));
    const SUM = "Rehearsed in hidden-ledger before the swap.", RUNSUM = SUM + " Deleting it is the owner's.";
    const p = flight(); p.impact = { ...(p.impact || {}), summary: SUM }; const base = tree([p]);
    const rp = copy(p); rp.impact.summary = RUNSUM; const runRoot = tree([rp]), rec = recFile();
    const before = files(runRoot, rp.folder), s = swept(base, rec, ["--run", runRoot, "--fix", "--at", "2026-11-20T01:00:00Z"]), e = entryOf(rec);
    c.push(["--run reads the run's checkout and writes nothing in it, --fix included", s.r.status === 0 && files(runRoot, rp.folder) === before && (s.s.inFlight || []).length === 1 && s.s.inFlight[0].at === "impact.summary", js([s.s.error, s.s.inFlight])]);
    c.push(["…its finds recorded, with the run's checkout", js(e.runs) === js([path.resolve(runRoot)]) && e.inFlight.length === 1 && e.texts.length === 2, js([e.runs, e.inFlight])]);
    const S = PR.privatesOf(), FORMS = ["hidden_ledger", "hidden.ledger", "hiddenledger", "Hidden-Ledger", "HIDDEN-LEDGER", "vaultkeeper", "vault-keeper", "support"];
    const found = FORMS.filter(f => PR.privateRefs(`It runs in ${f} today.`, S).length);
    c.push(["no other spelling than a name's own is matched: underscores, dots, one word, another case", found.length === 0, js(found)]);
    const texts = [...FORMS.map(f => `It runs in ${f} today.`), "Rehearsed in hidden-ledger.", "See acme/VaultKeeper#4.", "VaultKeeper-old and Support", "{\"repo\": \"hidden-ledger\"}"];
    const wider = texts.filter(t => { const a = PR.privateRefs(t, S); return Object.keys(PR.WIDENINGS).some(id => PR.privateRefs(t, S, { without: [id] }).some(x => !a.includes(x))); });
    c.push(["the option that leaves a widening out matches nothing the rule does not: no new form", wider.length === 0, js(wider)]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wc-sweep");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const args = process.argv.slice(2), oi = args.indexOf("--out"), out = oi >= 0 ? path.resolve(args[oi + 1]) : SCR.out;
  const SK = path.resolve(__dirname, ".."), sk = p => path.join(SK, ...p.split("/"));
  let failed = 0;
  module.exports({ sk, out }).forEach(([title, cases]) => {
    const bad = cases.filter(c => !c[1]); failed += bad.length;
    console.log(`${bad.length ? "FAILED " : "checked"}  ${title}: ${cases.length - bad.length}/${cases.length} cases`);
    bad.forEach(c => console.log(`  ${c[0]}: ${c[2]}`));
  });
  process.exit(failed ? 1 : 0);
}
