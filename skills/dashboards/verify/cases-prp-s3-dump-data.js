// The cases of the ABI dumps' change at a landing (plan/scripts/dumpchange.js; impact.dump, verify/fixtures/prp-contracts/impact.dump.json), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-s3-dump-data.js [--out <dir>]. The dumps at
// <merge>^1 and <merge> read with git show from a stand-in repository the cases make in their scratch (a merge commit whose first parent is the base,
// a dump changed, one new, one removed, a Kotlin/Native dump left out, one under a private repository's name elided), in the contract's form; what
// records nothing and says why (no merge, a tree that does not hold it, git unavailable, a dump that does not parse, a shallow checkout); a first
// commit (nothing before it) and a repository with no dump; apply-event.js at landed writing it, and going on without it; check.js's word on it (its
// form fails, an unrecorded removal and the new top-level types no API entry names warn, never fail). The dumps are invented for the cases. Each group
// returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

const BEFORE = [
  "public final class com/acme/widgets/Gauge {",
  "\tpublic fun <init> (I)V",
  "\tpublic final fun read ()I",
  "\tpublic final fun reset ()V",
  "}",
  "",
  "public final class com/acme/widgets/Legacy {",
  "\tpublic fun <init> ()V",
  "}",
  "",
].join("\n");
const AFTER = [
  "public final class com/acme/widgets/Gauge {",
  "\tpublic fun <init> (I)V",
  "\tpublic final fun read ()I",
  "}",
  "",
  "public abstract interface class com/acme/widgets/Probe {",
  "\tpublic abstract fun sample (Lcom/acme/widgets/Gauge;)D",
  "}",
  "",
  "public final class com/acme/widgets/Probe$Default : com/acme/widgets/Probe {",
  "\tpublic fun <init> ()V",
  "\tpublic fun sample (Lcom/acme/widgets/Gauge;)D",
  "}",
  "",
  "public final class com/acme/widgets/Meter {",
  "\tpublic fun <init> (Lcom/acme/widgets/Probe;)V",
  "\tpublic final fun getProbe ()Lcom/acme/widgets/Probe;",
  "}",
  "",
  "public final class com/acme/widgets/MeterKt {",
  "\tpublic static final fun meterOf (Lcom/acme/widgets/Probe;)Lcom/acme/widgets/Meter;",
  "}",
  "",
].join("\n");
const OLD = "public final class com/acme/old/Old {\n\tpublic fun <init> ()V\n}\n\n";
const FRESH = "public final class com/acme/fresh/Fresh {\n\tpublic fun <init> ()V\n\tpublic final fun go ()V\n}\n\n";
const LEDGER = "public final class com/acme/ledger/Entry {\n\tpublic fun <init> ()V\n}\n\n";
const KLIB = "// Klib ABI Dump\nfinal class com.acme.widgets/Gauge { // com.acme.widgets/Gauge|null[0]\n}\n";
const BROKEN = "public final class com/acme/widgets/Gauge {\n\tpublic fun <init> (I)V\n}\n\npublic final class a head the dump library cannot read\n";

module.exports = function casesPrpS3DumpData(X) {
  const { sk, out, targets } = X;
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const DC = require(sk("plan/scripts/dumpchange.js")), D = require(sk("system/scripts/dumplib.js")), PR = require(sk("system/scripts/privaterefs.js"));
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const PB = ((targets || []).find(t => t.name === "templates/work/dashboard.html") || {}).path;
  const sc = path.join(out, "prp-s3-dump-data"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const privates = PR.privatesOf();
  const CONTRACT = JSON.parse(rd(sk("verify/fixtures/prp-contracts/impact.dump.json"))).example;
  const PATCH = JSON.parse(rd(sk("verify/fixtures/prp-patches/s3-dump-data.json")));
  const EX = JSON.parse(rd(sk("plan/examples/38-handshake-empty-name/plan.json")));
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const head = (dir, rev) => (git(dir, "rev-parse", rev || "HEAD").stdout || "").trim();
  const commitFiles = (dir, files, msg) => { Object.entries(files).forEach(([rel, t]) => { const f = path.join(dir, ...rel.split("/")); if (t == null) fs.rmSync(f, { force: true }); else wr(f, t); }); git(dir, "add", "-A"); return git(dir, "commit", "-q", "--allow-empty", "-m", msg).status === 0; };
  /* a stand-in repository: the base A, the change F on its own line, the merge M (first parent A, second F, F's tree), on master */
  const mergeRepo = (name, extra) => {
    const dir = path.join(sc, name);
    if (git(sc, "init", "-q", "-b", "master", dir).status !== 0) throw new Error("git init failed");
    commitFiles(dir, { "widgets/api/widgets.api": BEFORE, "old/api/old.api": OLD, "hidden-ledger/api/hidden-ledger.api": LEDGER, "widgets/api/widgets.klib.api": KLIB, "README.md": "stand-in\n", ...((extra && extra.base) || {}) }, "the base");
    const A = head(dir);
    commitFiles(dir, { "widgets/api/widgets.api": AFTER, "old/api/old.api": null, "fresh/api/fresh.api": FRESH, ...((extra && extra.change) || {}) }, "the change");
    const F = head(dir), T = (git(dir, "rev-parse", "HEAD^{tree}").stdout || "").trim();
    const M = (git(dir, "commit-tree", T, "-p", A, "-p", F, "-m", "the merge").stdout || "").trim();
    if (!/^[0-9a-f]{40}$/.test(M) || git(dir, "update-ref", "refs/heads/master", M).status !== 0) throw new Error("the stand-in merge failed");
    return { dir, A, F, M };
  };
  const keysOf = o => Object.keys(o || {}).sort().join(",");

  guard("the ABI dumps' change: read with git at <merge>^1 and <merge>, in the contract's form", c => {
    const R = mergeRepo("dc-merge"), r = DC.compute({ merge: R.M, roots: [R.dir], privates }), X0 = r.dump || {};
    c.push(["computed: the merge's first parent as the base, the merge, from git", !r.error && js(X0.computed) === js({ base: R.A.slice(0, 7), merge: R.M.slice(0, 7), from: "git" }), js([r.error, X0.computed])]);
    const paths = (X0.dumps || []).map(d => d.path);
    c.push(["every JVM dump either commit holds, sorted by path; a Kotlin/Native dump left out", paths.length === 4 && paths[0] === "fresh/api/fresh.api" && paths[2] === "old/api/old.api" && paths[3] === "widgets/api/widgets.api" && !paths.some(p => /klib/.test(p)), js(paths)]);
    c.push(["the block's keys are the contract's", keysOf(X0) === keysOf(CONTRACT) && keysOf(X0.computed) === keysOf(CONTRACT.computed) && (X0.dumps || []).every(d => keysOf(d) === keysOf(CONTRACT.dumps[0])), js([keysOf(X0), (X0.dumps || []).map(keysOf)])]);
    const w = (X0.dumps || []).find(d => d.path === "widgets/api/widgets.api") || {}, cmp = D.compare(D.parse(BEFORE), D.parse(AFTER));
    c.push(["a changed dump: lines, classes and members before and after, as dumplib counts them", w.changed === true && js(w.before) === js(cmp.before) && js(w.after) === js(cmp.after) && w.module === "widgets", js([w.before, w.after, w.module])]);
    c.push(["…the classes added and removed by name, the members added counted and those removed listed", js(w.classes) === js({ added: ["Probe", "Probe$Default", "Meter", "MeterKt"], removed: ["Legacy"] }) && w.members.added === 6 && js(w.members.removed) === js(["Gauge public final fun reset ()V", "Legacy public fun <init> ()V"]), js([w.classes, w.members])]);
    c.push(["…the added classes by kind, a nested one apart", js(w.addedKinds) === js({ interface: 1, nested: 1, final: 2 }), js(w.addedKinds)]);
    const s = (w.seams || [])[0] || {};
    c.push(["…the seams it opens, in the contract's form: implementations { name, nested, isNew }, the members as a reader names them", (w.seams || []).length === 1 && s.name === "Probe" && s.kind === "interface" && s.members === 1 && js(s.implementations) === js([{ name: "Probe.Default", nested: true, isNew: true }]) && js(s.takenBy) === js(["Meter(…)", "meterOf()"]) && js(s.returnedBy) === js(["Meter.getProbe"]) && keysOf(s) === keysOf(CONTRACT.dumps[0].seams[0]) && keysOf(s.implementations[0]) === keysOf(CONTRACT.dumps[0].seams[0].implementations[0]), js(w.seams)]);
    const o = (X0.dumps || []).find(d => d.path === "old/api/old.api") || {}, f = (X0.dumps || []).find(d => d.path === "fresh/api/fresh.api") || {};
    c.push(["a dump removed: after null, its classes and members lost", o.changed === true && o.after === null && js(o.classes.removed) === js(["Old"]) && o.members.removed.length === 1 && js(o.seams) === "[]", js(o)]);
    c.push(["a dump new: before null, its classes added", f.changed === true && f.before === null && js(f.classes.added) === js(["Fresh"]) && f.members.added === 2, js(f)]);
    const h = (X0.dumps || [])[1] || {};
    c.push(["a dump that did not change: changed false, nothing added or removed, no seams", h.changed === false && js(h.classes) === js({ added: [], removed: [] }) && h.members.added === 0 && !h.members.removed.length && js(h.seams) === "[]" && js(h.addedKinds) === "{}", js(h)]);
    c.push(["a private repository's name elided from every text before it is returned", r.n >= 1 && h.module === "…" && !PR.privateRefs(js(X0), privates).length, js([r.n, h.path, h.module])]);
    c.push(["the block passes its own form check", !DC.formProblems(X0).length, js(DC.formProblems(X0))]);
    const again = DC.compute({ merge: R.M.slice(0, 9), roots: [path.join(sc, "no-such-tree"), R.dir], privates });
    c.push(["an abbreviated merge, read from the first tree that holds it", !again.error && again.dump.computed.merge === R.M.slice(0, 7) && js(again.dump.dumps) === js(X0.dumps), js(again.error)]);
    c.push(["the new top-level types of the changed dumps; a file facade apart", js(DC.newTopTypes(X0)) === js({ types: ["Fresh", "Probe", "Meter"], facades: ["MeterKt"] }), js(DC.newTopTypes(X0))]);
  });

  guard("the ABI dumps' change: nothing recorded, and why", c => {
    const R = mergeRepo("dc-errors", { change: { "widgets/api/widgets.api": BROKEN } });
    const e1 = DC.compute({ merge: null, roots: [R.dir], privates }), e2 = DC.compute({ merge: "0123abc", roots: [R.dir], privates });
    c.push(["no merge commit on the board", /no merge commit/.test(e1.error || ""), js(e1)]);
    c.push(["no tree here holds the merge", /no checkout here holds the merge 0123abc/.test(e2.error || "") && !e2.dump, js(e2)]);
    const e3 = DC.compute({ merge: R.M, roots: [R.dir], privates, git: () => ({ ok: false, out: "", err: "git is not available" }) });
    c.push(["git unavailable", /git is not available/.test(e3.error || ""), js(e3)]);
    const e4 = DC.compute({ merge: R.M, roots: [R.dir], privates });
    c.push(["a dump that does not parse (a line opening a class the dump library cannot read)", /widgets\/api\/widgets\.api at the merge does not parse/.test(e4.error || "") && !e4.dump, js(e4)]);
    const G = mergeRepo("dc-shallow-src"), sh = path.join(sc, "dc-shallow");
    const cl = git(sc, "clone", "-q", "--depth", "1", "--no-local", "file://" + G.dir.replace(/\\/g, "/"), sh);
    const e5 = cl.status === 0 ? DC.compute({ merge: G.M, roots: [sh], privates }) : { error: "clone failed: " + cl.stderr };
    c.push(["a shallow checkout: the merge's parent out of reach is no first commit", /the checkout is shallow/.test(e5.error || ""), js(e5)]);
  });

  guard("the ABI dumps' change: a first commit, and a repository with no dump", c => {
    const dir = path.join(sc, "dc-first"); git(sc, "init", "-q", "-b", "master", dir); commitFiles(dir, { "widgets/api/widgets.api": AFTER }, "the first");
    const r = DC.compute({ merge: head(dir), roots: [dir], privates }), d = ((r.dump || {}).dumps || [])[0] || {};
    c.push(["a merge with no parent: base null, every dump new", !r.error && r.dump.computed.base === null && d.before === null && d.changed === true && d.classes.added.length === 5 && !DC.formProblems(r.dump).length, js([r.error, r.dump && r.dump.computed, d.classes])]);
    const n = path.join(sc, "dc-none"); git(sc, "init", "-q", "-b", "master", n); commitFiles(n, { "README.md": "one\n" }, "one"); commitFiles(n, { "README.md": "two\n" }, "two");
    const r2 = DC.compute({ merge: head(n), roots: [n], privates });
    c.push(["no dump at either commit: dumps []", !r2.error && js(r2.dump.dumps) === "[]" && !DC.formProblems(r2.dump).length, js(r2)]);
  });

  guard("record(): impact.dump on an issue board at its landing, never failing it", c => {
    const R = mergeRepo("dc-record");
    const p1 = copy(EX); delete p1.impact.dump; const r1 = DC.record(p1, { merge: R.M, roots: [R.dir] });
    c.push(["recorded into impact.dump, the summary's applied line saying what", p1.impact.dump && p1.impact.dump.dumps.length === 4 && r1.applied.length === 1 && /^impact\.dump: 4 ABI dumps, 3 changed \([0-9a-f]{7} → [0-9a-f]{7}\)$/.test(r1.applied[0]), js(r1)]);
    const p2 = copy(EX); p2.impact = null; const r2 = DC.record(p2, { merge: R.M, roots: [R.dir] });
    c.push(["a board with no consequences yet (impact null): nothing recorded, a warning says why", p2.impact === null && !r2.applied.length && r2.warnings.length === 1 && /impact is null/.test(r2.warnings[0]), js(r2)]);
    const p3 = copy(EX); p3.kind = "tracking"; delete p3.impact.dump; const r3 = DC.record(p3, { merge: R.M, roots: [R.dir] });
    c.push(["a tracking board: nothing recorded (its units' boards record theirs)", p3.impact.dump === undefined && !r3.applied.length && !r3.warnings.length, js(r3)]);
    const p4 = copy(EX); p4.impact.dump = { computed: { base: "1111111", merge: "2222222", from: "git" }, dumps: [] }; const r4 = DC.record(p4, { merge: "abcdef1", roots: [R.dir] });
    c.push(["an error: nothing recorded, the change recorded before kept, the warning says so", p4.impact.dump.computed.merge === "2222222" && /not recorded: no checkout here holds the merge abcdef1.*recorded before is kept/.test(r4.warnings[0] || ""), js(r4)]);
    const p5 = copy(EX); delete p5.impact.dump; const r5 = DC.record(p5, { merge: "abcdef1", roots: [R.dir] });
    c.push(["…with none recorded before, the board reads \"not recorded\"", p5.impact.dump === undefined && /the board reads "not recorded"/.test(r5.warnings[0] || ""), js(r5)]);
    const r6 = DC.record(copy(EX), { merge: R.M, roots: [R.dir], git: () => { throw new Error("boom"); } });
    c.push(["a throw inside is caught: a warning, never an exception", /not recorded \(boom\)/.test(r6.warnings[0] || ""), js(r6)]);
  });

  guard("apply-event.js at landed: impact.dump on the fast path, and the event going on without it", c => {
    if (!PB) { c.push(["the plan-board template is under test", false, "a repository template set without it skips this group"]); return; }
    const F = "docs/plans/38-handshake-empty-name";
    const STEPS = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
    const board = () => { const s = copy(EX); delete s.issueBoards; s.parent = null; delete s.impact.dump;
      Object.assign(s, { status: "building", asBuilt: { ref: "master", sha: s.baseline.sha, date: s.baseline.date } });
      s.milestones = s.milestones.filter(m => m.column !== "built");
      s.wip = { ...s.wip, step: "merge", since: "2026-10-26T09:20:00Z", updated: "2026-10-26T09:20:00Z", current: [], questions: [], research: null, open: [], event: { name: "merge", at: "2026-10-26T09:20:00Z" }, steps: STEPS };
      return JSON.stringify(s, null, 2) + "\n"; };
    const R = mergeRepo("dc-landed", { base: { [`${F}/plan.json`]: board(), [`${F}/dashboard.html`]: rd(PB) } });
    wr(path.join(R.dir, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const view = path.join(R.dir, "docs", "plans", ".live", "view", "38-handshake-empty-name");
    let n = 0;
    const landed = facts => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: EX.repo, issue: 38, event: "landed", folder: F, facts }));
      const a = run(APPLY, ["--event", q, "--worktree", R.dir, "--main", R.dir, "--no-gh", "--at", "2026-10-27T00:05:00Z", "--json", "--view"], { env }); let S; try { S = JSON.parse(a.stdout); } catch (e) { S = { parseError: (a.stdout || a.stderr || "").slice(0, 400) }; } return { a, S }; };
    const r = landed({ merge: R.M, pr: 97, mergedAt: "2026-10-26T23:30:00Z" }), v = fs.existsSync(path.join(view, "plan.json")) ? JSON.parse(rd(path.join(view, "plan.json"))) : {};
    const want = DC.compute({ merge: R.M, roots: [R.dir], privates });
    c.push(["landed: applied, impact.dump written from the dumps at the merge", r.a.status === 0 && r.S.result === "ok" && v.impact && js(v.impact.dump) === js(want.dump), js([r.a.status, r.S.result, r.S.error, v.impact && v.impact.dump && v.impact.dump.computed])]);
    c.push(["…the summary's applied line names it", (r.S.applied || []).some(x => /^impact\.dump: 4 ABI dumps, 3 changed/.test(x)), js(r.S.applied)]);
    c.push(["…the board built as before", v.status === "built" && (v.asBuilt || {}).merge === R.M, js([v.status, v.asBuilt])]);
    c.push(["…its check passes: the removal no entry records and the new types no API entry names are warnings", /^pass\b/.test(String(r.S.check || "")), js(r.S.check)]);
    const r2 = landed({ merge: R.M, pr: 97, mergedAt: "2026-10-26T23:30:00Z" });
    c.push(["raised again: a duplicate, nothing changed", r2.a.status === 0 && js(JSON.parse(rd(path.join(view, "plan.json"))).impact.dump) === js(want.dump), js([r2.S.result, r2.S.error])]);
    const B = mergeRepo("dc-landed-gone", { base: { [`${F}/plan.json`]: board(), [`${F}/dashboard.html`]: rd(PB) } });
    wr(path.join(B.dir, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: EX.repo, issue: 38, event: "landed", folder: F, facts: { merge: "abcdef1234", pr: 97, mergedAt: "2026-10-26T23:30:00Z" } }));
    const a3 = run(APPLY, ["--event", q, "--worktree", B.dir, "--main", B.dir, "--no-gh", "--at", "2026-10-27T00:05:00Z", "--json", "--view"], { env }); let S3; try { S3 = JSON.parse(a3.stdout); } catch (e) { S3 = {}; }
    const vb = path.join(B.dir, "docs", "plans", ".live", "view", "38-handshake-empty-name", "plan.json"), v3 = fs.existsSync(vb) ? JSON.parse(rd(vb)) : {};
    c.push(["a merge no tree here holds: the landing applies, nothing recorded, a warning says why", a3.status === 0 && S3.result === "ok" && v3.impact && v3.impact.dump === undefined && (S3.warnings || []).some(x => /ABI dumps' change is not recorded: no checkout here holds the merge abcdef1/.test(x)), js([a3.status, S3.result, S3.error, S3.warnings])]);
  });

  guard("check.js on impact.dump: its form fails; an unrecorded removal and unnamed new types warn, never fail", c => {
    const P = d => { const p = copy(EX); p.impact.dump = copy(d); return p; };
    PATCH.set.forEach(x => { const base = JSON.parse(rd(sk(x.file))), p = copy(base); p.impact.dump = copy(x.value); const pr = DC.problems(p);
      c.push([`the fixture patch on ${x.file}: its form passes, no warning`, !pr.fail.length && !pr.warn.length && pr.ok.length >= 1, js(pr)]); });
    const un = DC.problems(JSON.parse(rd(sk("verify/prp/s3-dump-data/unrecorded.plan.json"))));
    c.push(["a class and a member lost, no entry recording a removal or a breaking change: DUMP REMOVAL UNRECORDED, a warning", !un.fail.length && un.warn.some(x => /^DUMP REMOVAL UNRECORDED: the ABI dumps lost 1 class and 1 member \(RetryPolicy, RetryPolicy public final fun getAttempts \(\)I\)/.test(x)), js(un)]);
    c.push(["the new top-level types no API entry names: DUMP TYPES UNNAMED, a warning, file facades left out", un.warn.some(x => /^DUMP TYPES UNNAMED: 19 of the 19 new top-level types/.test(x)), js(un.warn)]);
    const rec = copy(JSON.parse(rd(sk("verify/prp/s3-dump-data/unrecorded.plan.json")))); rec.impact.api.push({ surface: "`RetryPolicy`", change: "removed", tier: "stable-core", summary: "Verification case: removed." });
    const pr2 = DC.problems(rec);
    c.push(["an API entry removed: the removal recorded, said as ok", !pr2.warn.some(x => /REMOVAL UNRECORDED/.test(x)) && pr2.ok.some(x => /an entry records a removal or a breaking change/.test(x)), js(pr2)]);
    const br = copy(JSON.parse(rd(sk("verify/prp/s3-dump-data/unrecorded.plan.json")))); br.impact.downstream[0].effect = "breaking";
    c.push(["a breaking downstream effect records it too", !DC.problems(br).warn.some(x => /REMOVAL UNRECORDED/.test(x)), js(DC.problems(br).warn)]);
    const nm = copy(JSON.parse(rd(sk("verify/prp/s3-dump-data/unrecorded.plan.json"))));
    nm.impact.api.push({ surface: "`CallBudget.acquire()`, `BudgetEvent<T>` and `Permit`", change: "added", tier: null, summary: "Verification case." });
    const un3 = DC.problems(nm).warn.find(x => /TYPES UNNAMED/.test(x)) || "";
    c.push(["a type named in a code span, as a member's owner or with type arguments, counts as named", /^DUMP TYPES UNNAMED: 16 of the 19/.test(un3) && !/\bCallBudget\b|\bBudgetEvent\b|\bPermit\b/.test(un3.replace(/^[^(]*\(/, "")), un3]);
    const at = [...DC.namedTypes([{ surface: "`@SupportedExtension`" }])];
    c.push(["an annotation class named as it is used, `@Name`, counts as named by its class name", at.includes("SupportedExtension"), js(at)]);
    const none = DC.problems(JSON.parse(rd(sk("verify/prp/s3-dump-data/no-dump.plan.json"))));
    c.push(["no ABI dump in this repository: said as ok, nothing warned", !none.fail.length && !none.warn.length && none.ok.some(x => /no ABI dump in this repository/.test(x)), js(none)]);
    const bad = [
      ["computed without from", d => { delete d.computed.from; }, /computed names the two commits/],
      ["dumps not a list", d => { d.dumps = {}; }, /dumps must be a list/],
      ["a summary not counts", d => { d.dumps[0].before = { lines: "557" }; }, /before and \.after are each/],
      ["takenBy as objects", d => { d.dumps[0].seams[0].takenBy = [{ member: "x" }]; }, /takenBy and \.returnedBy are lists of members/],
      ["changed false over a change", d => { d.dumps[0].changed = false; }, /changed is false, but it records classes or members/],
      ["counts that do not add up", d => { d.dumps[0].after.classes = 121; }, /do not make the 121 at the merge/],
      ["a seam of another kind", d => { d.dumps[0].seams[0].kind = "final"; }, /needs name, kind \(interface or abstract\)/],
    ];
    bad.forEach(([what, edit, re]) => { const d = copy(CONTRACT); edit(d); d.computed.merge = "806ce8e"; const pr = DC.problems(P(d));
      c.push([`a malformed block fails (${what}), nothing else said of it`, pr.fail.some(x => /^DUMP RECORD MALFORMED: /.test(x) && re.test(x)) && !pr.warn.length, js(pr.fail)]); });
    const t = P(Object.assign(copy(CONTRACT), { computed: { base: "8122af7", merge: "806ce8e", from: "git" } })); t.kind = "tracking";
    c.push(["impact.dump on a tracking board fails", DC.problems(t).fail.some(x => /on a tracking board/.test(x)), js(DC.problems(t))]);
    const st = DC.problems(P(CONTRACT));
    c.push(["read at another merge than the board's: DUMP RECORD STALE, a warning", st.warn.some(x => /^DUMP RECORD STALE: impact\.dump was read at 5f221ce, but the board's merge is 806ce8e/.test(x)) && !st.fail.length, js(st.warn)]);
    const exNoDump = copy(EX); delete exNoDump.impact.dump; c.push(["no impact.dump: nothing said", js(DC.problems(exNoDump)) === js({ fail: [], warn: [], ok: [] }), js(DC.problems(exNoDump))]);
    if (PB) {
      const dir = path.join(sc, "dc-check", "docs", "plans", "38-handshake-empty-name");
      wr(path.join(dir, "plan.json"), rd(sk("verify/prp/s3-dump-data/unrecorded.plan.json"))); wr(path.join(dir, "dashboard.html"), rd(PB)); run(EMBED, [dir], { env });
      const a = run(CHECK, [dir, "--root", path.join(sc, "dc-check")], { env }), lines = (a.stdout || "").split(/\r?\n/);
      c.push(["check.js on the board: the two warnings among its warnings, no failure of its own", lines.some(l => /DUMP REMOVAL UNRECORDED/.test(l)) && lines.some(l => /DUMP TYPES UNNAMED/.test(l)) && !lines.some(l => /^FAIL.*DUMP/.test(l)), lines.filter(l => /DUMP|^FAIL/.test(l)).slice(0, 6).join(" | ")]);
      const base = path.join(sc, "dc-check-base", "docs", "plans", "38-handshake-empty-name"), b2 = copy(EX); delete b2.impact.dump;
      wr(path.join(base, "plan.json"), JSON.stringify(b2, null, 2) + "\n"); wr(path.join(base, "dashboard.html"), rd(PB)); run(EMBED, [base], { env });
      const ab = run(CHECK, [base, "--root", path.join(sc, "dc-check-base")], { env });
      c.push(["…and its exit status the same as the board without impact.dump's", a.status === ab.status, js([a.status, ab.status])]);
    }
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-s3-dump-data");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
