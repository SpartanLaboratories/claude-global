// The cases of the change's footprint at a landing (plan/scripts/footprint.js; asBuilt.footprint, verify/fixtures/prp-contracts/asBuilt.footprint.json)
// and of its view on the issue board (templates/work/dashboard.html, slot s19), run by verify-templates.js (it passes its helpers in), or on its own
// with no browser: node verify/cases-prp-c7-footprint.js [--out <dir>]. Each file's kind by its path and its system by the registry's longest
// matching path; the aggregate (the folder tree to four levels, the largest files, the rest summed); git diff --numstat --no-renames <merge>^1 <merge>
// read from a stand-in repository the cases make in their scratch (a merge commit, a deep path, a file at the root, a binary file, the registry as the
// merge holds it, two folders under private repositories' names elided before anything is built from them); what records nothing and says why (no
// merge, a tree that does not hold it, git unavailable, a shallow checkout, a registry that does not parse); a first commit; apply-event.js at landed
// writing it, and going on without it; check.js's word on it (its form fails, a tracking board's fails, a stale one warns); the view drawn in a
// script context with the board's helpers stood in (no browser): its Cells, colours, kind Chips, breadcrumb, largest files, Rows, inspector, and its
// lines where nothing is recorded; its feature probe. The file lists are invented for the cases. Each group returns [title, cases], a case
// [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), vm = require("vm");

module.exports = function casesPrpC7Footprint(X) {
  const { sk, out, targets } = X;
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const copy = x => JSON.parse(JSON.stringify(x)), js = x => JSON.stringify(x);
  const run = (f, a, o) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, ...(o || {}) });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const FP = require(sk("plan/scripts/footprint.js")), PR = require(sk("system/scripts/privaterefs.js")), FE = require(sk("system/scripts/features.js"));
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const PB = ((targets || []).find(t => t.name === "templates/work/dashboard.html") || {}).path;
  const sc = path.join(out, "prp-c7-footprint"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const privates = PR.privatesOf();
  const CONTRACT = JSON.parse(rd(sk("verify/fixtures/prp-contracts/asBuilt.footprint.json"))).example;
  const PATCH = JSON.parse(rd(sk("verify/fixtures/prp-patches/c7-footprint.json")));
  const EX = JSON.parse(rd(sk("plan/examples/38-handshake-empty-name/plan.json")));
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const head = (dir, rev) => (git(dir, "rev-parse", rev || "HEAD").stdout || "").trim();
  const commitFiles = (dir, files, msg) => { Object.entries(files).forEach(([rel, t]) => { const f = path.join(dir, ...rel.split("/")); if (t == null) fs.rmSync(f, { force: true }); else wr(f, t); }); git(dir, "add", "-A"); return git(dir, "commit", "-q", "--allow-empty", "-m", msg); };
  const lines = n => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n") + "\n";
  const REG = js({ repo: "acme/widgets", systems: [{ slug: "widgets", kind: "repo", paths: ["."] }, { slug: "gauges", kind: "system", paths: ["gauges/"] }, { slug: "gauges-probe", kind: "system", paths: ["gauges/src/main/kotlin/acme/probe/"] }, { slug: "meters", kind: "system", paths: ["meters/"] }] });
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 1, 2, 3]);
  /* a stand-in repository: the base A, the change F on its own line, the merge M (first parent A, second F, F's tree), on master */
  const mergeRepo = (name, extra) => {
    const dir = path.join(sc, name);
    if (git(sc, "init", "-q", "-b", "master", dir).status !== 0) throw new Error("git init failed");
    commitFiles(dir, { "README.md": lines(3), "gauges/src/main/kotlin/acme/Gauge.kt": lines(10), "docs/dashboards/systems.json": REG, ...((extra && extra.base) || {}) }, "the base");
    const A = head(dir);
    commitFiles(dir, { "README.md": lines(5), "gauges/src/main/kotlin/acme/Gauge.kt": lines(14), "gauges/src/main/kotlin/acme/probe/deep/er/Probe.kt": lines(40),
      "gauges/src/test/kotlin/acme/GaugeTest.kt": lines(25), "meters/api/meters.api": lines(6), "build.gradle.kts": lines(2), "docs/plans/9-meter/plan.md": lines(30),
      "docs/plans/9-meter/plan.json": lines(70), "VaultKeeper/notes/a.md": lines(4), "hidden-ledger/src/Entry.kt": lines(3), ...((extra && extra.change) || {}) }, "the change");
    fs.writeFileSync(path.join(dir, "docs", "logo.png"), PNG); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "a picture");
    const F = head(dir), T = (git(dir, "rev-parse", "HEAD^{tree}").stdout || "").trim();
    const M = (git(dir, "commit-tree", T, "-p", A, "-p", F, "-m", "the merge").stdout || "").trim();
    if (!/^[0-9a-f]{40}$/.test(M) || git(dir, "update-ref", "refs/heads/master", M).status !== 0) throw new Error("the stand-in merge failed");
    return { dir, A, F, M };
  };
  const keysOf = o => Object.keys(o || {}).sort().join(",");
  const walk = (ns, fn, d) => (ns || []).forEach(n => { fn(n, d || 1); walk(n.children, fn, (d || 1) + 1); });

  guard("the footprint's parts: each file's kind by its path, its system by the registry's longest matching path, the aggregate", c => {
    const K = { "docs/plans/9-x/plan.json": "boards", "docs/plans/9-x/dashboard.html": "boards", "docs/dashboards/workspace.dsl": "boards", "docs/plans/9-x/plan.md": "documents", "docs/guide.txt": "documents", "README.md": "documents", "LICENSE": "documents",
      "a/src/jvmTest/kotlin/X.kt": "tests", "a/src/test/kotlin/X.kt": "tests", "a/src/jvmTestFixtures/kotlin/F.kt": "code", "build-logic/x.kt": "build", "a/build.gradle.kts": "build", "gradle/libs.versions.toml": "build", ".github/workflows/ci.yml": "build", "gradlew": "build",
      "a/api/a.api": "dump", "a/api/a.klib.api": "dump", "a/src/commonMain/kotlin/A.kt": "code", "tools/run.sh": "code" };
    const wrong = Object.entries(K).filter(([p, k]) => FP.kindOf(p) !== k).map(([p, k]) => `${p}: ${FP.kindOf(p)}, not ${k}`);
    c.push(["kinds: generated boards, documents, tests (a test-fixtures set is code), build files, ABI dumps, code", !wrong.length, js(wrong)]);
    const reg = { systems: [{ slug: "r", kind: "repo", paths: ["."] }, { slug: "a", kind: "system", paths: ["a/"] }, { slug: "a-x", kind: "system", paths: ["a/src/x/"] }, { slug: "one", kind: "system", paths: ["tools/run.sh"] }] };
    c.push(["systems: the longest matching path wins; a file path matches itself; the repository's \".\" matches nothing; outside every path, null",
      FP.systemOf("a/src/x/Y.kt", reg) === "a-x" && FP.systemOf("a/src/z/Y.kt", reg) === "a" && FP.systemOf("tools/run.sh", reg) === "one" && FP.systemOf("tools/run.shx", reg) === null && FP.systemOf("README.md", reg) === null && FP.systemOf("ab/x", reg) === null,
      js(["a/src/x/Y.kt", "a/src/z/Y.kt", "tools/run.sh", "tools/run.shx", "README.md", "ab/x"].map(p => FP.systemOf(p, reg)))]);
    const fl = [{ path: "a/b/c/d/e/f/G.kt", add: 10, del: 2, bin: false, kind: "code", system: "a" }, { path: "a/b/H.kt", add: 5, del: 0, bin: false, kind: "code", system: "b" },
      { path: "a/b/c/T.kt", add: 1, del: 1, bin: false, kind: "tests", system: "a" }, { path: "README.md", add: 3, del: 1, bin: false, kind: "documents", system: null },
      { path: "docs/x.png", add: 0, del: 0, bin: true, kind: "documents", system: null }];
    const A = FP.aggregate(fl), all = []; walk(A.tree, (n, d) => all.push([n.path, d]));
    c.push(["the tree four levels deep: a deeper file counted in its fourth-level folder, no folder below it", js(all) === js([["a/", 1], ["a/b/", 2], ["a/b/c/", 3], ["a/b/c/d/", 4], ["docs/", 1]]) && !A.tree[0].children[0].children[0].children[0].children, js(all)]);
    const a = A.tree[0], ab = a.children[0], abcd = ab.children[0].children[0];
    c.push(["a file at the root counted in the totals only", A.totals.files === 5 && A.tree.reduce((s, n) => s + n.files, 0) === 4 && A.totals.add === 19 && A.totals.del === 4, js(A.totals)]);
    c.push(["a folder's lines by kind, added plus removed; its system where every file has one alone, else null and the systems counted", js(a.kinds) === js({ code: 17, tests: 2 }) && a.system === null && a.systems === 2 && abcd.system === "a" && abcd.systems === undefined && A.tree[1].system === null && A.tree[1].systems === undefined, js([a, abcd, A.tree[1]].map(n => [n.path, n.kinds, n.system, n.systems]))]);
    c.push(["a binary file counts a file and no lines; the kinds in their order", A.totals.byKind.documents.files === 2 && A.totals.byKind.documents.add === 3 && js(Object.keys(A.totals.byKind)) === js(["code", "tests", "documents"]) && js(A.tree[1].kinds) === js({ documents: 0 }), js([A.totals.byKind, A.tree[1]])]);
    c.push(["the largest files by lines, the rest summed, adding up to the totals", A.largest.length === 5 && A.largest[0].path === "a/b/c/d/e/f/G.kt" && A.largest[4].bin === true && js(A.rest) === js({ files: 0, add: 0, del: 0 }) && !FP.formProblems({ computed: { base: "1234567", merge: "89abcde", from: FP.FROM }, ...A }).length, js([A.largest.map(x => x.path), A.rest])]);
    /* fifty named (the form check's ceiling), eight more summed */
    const many = Array.from({ length: 58 }, (_, i) => ({ path: `m/F${String(i).padStart(2, "0")}.kt`, add: 200 - i, del: i % 3, bin: false, kind: "code", system: null }));
    const B = FP.aggregate(many), restIdx = Array.from({ length: 8 }, (_, i) => 50 + i), BF = { computed: { base: "1234567", merge: "89abcde", from: FP.FROM }, ...B };
    c.push([`at most ${FP.LARGEST} files named, the largest first; the rest summed`, FP.LARGEST === 50 && B.largest.length === 50 && B.largest[0].path === "m/F00.kt" && B.largest[49].path === "m/F49.kt" && B.rest.files === 8 && B.rest.add === restIdx.reduce((s, i) => s + 200 - i, 0) && B.rest.del === restIdx.reduce((s, i) => s + i % 3, 0) && !FP.formProblems(BF).length, js([B.largest.length, B.rest, FP.formProblems(BF)])]);
    const over = copy(BF); over.largest.push({ path: "m/extra.kt", add: 0, del: 0, bin: false, kind: "code", system: null }); over.rest.files -= 1; over.totals.files += 0;
    c.push(["more than fifty files named fails the form", FP.formProblems(over).some(x => /largest must be a list of the largest files \(at most 50\)/.test(x)), js(FP.formProblems(over))]);
    c.push(["the contract's example passes the block's form check", !FP.formProblems(CONTRACT).length, js(FP.formProblems(CONTRACT))]);
    c.push(["git's numstat with -z read, a binary file's counts as none", js(FP.parseNumstat("3\t1\ta/b.kt\0-\t-\tlogo.png\0\n12\t0\tsp ace/c.md\0")) === js([{ path: "a/b.kt", add: 3, del: 1, bin: false }, { path: "logo.png", add: 0, del: 0, bin: true }, { path: "sp ace/c.md", add: 12, del: 0, bin: false }]), js(FP.parseNumstat("3\t1\ta/b.kt\0-\t-\tlogo.png\0"))]);
  });

  guard("the footprint: read with git at <merge>^1 and <merge>, in the contract's form, its paths elided", c => {
    const R = mergeRepo("fp-merge"), r = FP.compute({ merge: R.M, roots: [R.dir], privates }), F = r.footprint || {};
    c.push(["computed: the merge's first parent as the base, the merge, the command", !r.error && js(F.computed) === js({ base: R.A.slice(0, 7), merge: R.M.slice(0, 7), from: "git diff --numstat --no-renames" }), js([r.error, F.computed])]);
    c.push(["the block's keys are the contract's", keysOf(F) === keysOf(CONTRACT) && keysOf(F.totals) === keysOf(CONTRACT.totals) && (F.largest || []).every(x => keysOf(x) === keysOf(CONTRACT.largest[0])), js([keysOf(F), keysOf(F.totals)])]);
    c.push(["every file of the change counted, the binary one among them", F.totals && F.totals.files === 11 && F.totals.byKind.documents.files === 4, js(F.totals)]);
    const tops = (F.tree || []).map(n => n.path);
    c.push(["two folders under private repositories' names elided before the tree was built: one folder \"…/\", no name left", r.n >= 2 && tops.includes("…/") && (F.tree.find(n => n.path === "…/") || {}).files === 2 && !PR.privateRefs(js(F), privates).length, js([r.n, tops])]);
    const all = new Map(); walk(F.tree, n => all.set(n.path, n));
    const g = all.get("gauges/"), deep = all.get("gauges/src/main/kotlin/");
    c.push(["systems from the registry the merge holds: a folder over two systems null with their number; one under a single system named", g && g.system === null && g.systems === 2 && (all.get("gauges/src/test/") || {}).system === "gauges" && (all.get("meters/") || {}).system === "meters", js([g, all.get("gauges/src/test/")].map(n => n && [n.path, n.system, n.systems]))]);
    c.push(["a deep file counted in its fourth-level folder", deep && !deep.children && deep.files === 2 && deep.kinds.code === 4 + 40 + 0 && deep.system === null && deep.systems === 2, js(deep)]);
    c.push(["kinds: the dump, the build file, the generated board, the documents", F.totals.byKind.dump.files === 1 && F.totals.byKind.build.files === 1 && F.totals.byKind.boards.add === 70 && (all.get("docs/plans/9-meter/") || {}).kinds.boards === 70, js(F.totals.byKind)]);
    c.push(["the block passes its own form check", !FP.formProblems(F).length, js(FP.formProblems(F))]);
    const again = FP.compute({ merge: R.M.slice(0, 9), roots: [path.join(sc, "no-such-tree"), R.dir], privates });
    c.push(["an abbreviated merge, read from the first tree that holds it", !again.error && js(again.footprint) === js(F), js(again.error)]);
    const N = mergeRepo("fp-noreg", { base: { "docs/dashboards/systems.json": null } }), rn = FP.compute({ merge: N.M, roots: [N.dir], privates });
    const allN = []; walk((rn.footprint || {}).tree, n => allN.push(n.system));
    c.push(["no registry at the merge: recorded, no file with a system", !rn.error && allN.length && allN.every(s => s === null) && (rn.footprint.largest || []).every(x => x.system === null), js([rn.error, allN.slice(0, 4)])]);
  });

  guard("the footprint: nothing recorded, and why", c => {
    const R = mergeRepo("fp-errors", { change: { "docs/dashboards/systems.json": "{ not json" } });
    const e1 = FP.compute({ merge: null, roots: [R.dir], privates }), e2 = FP.compute({ merge: "0123abc", roots: [R.dir], privates });
    c.push(["no merge commit on the board", /no merge commit/.test(e1.error || ""), js(e1)]);
    c.push(["no tree here holds the merge", /no checkout here holds the merge 0123abc/.test(e2.error || "") && !e2.footprint, js(e2)]);
    const e3 = FP.compute({ merge: R.M, roots: [R.dir], privates, git: () => ({ ok: false, out: "", err: "git is not available" }) });
    c.push(["git unavailable", /git is not available/.test(e3.error || ""), js(e3)]);
    const e4 = FP.compute({ merge: R.M, roots: [R.dir], privates });
    c.push(["a registry at the merge that does not parse", /systems\.json at the merge does not parse/.test(e4.error || "") && !e4.footprint, js(e4)]);
    const G = mergeRepo("fp-shallow-src"), sh = path.join(sc, "fp-shallow");
    const cl = git(sc, "clone", "-q", "--depth", "1", "--no-local", "file://" + G.dir.replace(/\\/g, "/"), sh);
    const e5 = cl.status === 0 ? FP.compute({ merge: G.M, roots: [sh], privates }) : { error: "clone failed: " + cl.stderr };
    c.push(["a shallow checkout: the merge's parent out of reach is no first commit", /the checkout is shallow/.test(e5.error || ""), js(e5)]);
    /* in a process of its own: the list of private repositories is read once per process */
    const child = wr(path.join(sc, "fp-unread.js"), `"use strict";\nconst r = require(${js(sk("plan/scripts/footprint.js"))}).compute({ merge: process.argv[2], roots: [process.argv[3]] });\nprocess.stdout.write(JSON.stringify({ error: r.error || null, recorded: !!r.footprint }));\n`);
    const u = run(child, [G.M, G.dir], { env: { ...env, DASHBOARDS_PRIVATES: path.join(sc, "no-such-list.json") } }); let e6; try { e6 = JSON.parse(u.stdout); } catch (e) { e6 = { error: null, raw: (u.stdout || u.stderr || "").slice(0, 300) }; }
    c.push(["the private repositories unread: nothing recorded", /private repositories could not be read/.test(e6.error || "") && !e6.recorded, js(e6)]);
  });

  guard("the footprint: a first commit", c => {
    const dir = path.join(sc, "fp-first"); git(sc, "init", "-q", "-b", "master", dir); commitFiles(dir, { "a/src/X.kt": lines(7), "README.md": lines(2) }, "the first");
    const r = FP.compute({ merge: head(dir), roots: [dir], privates }), F = r.footprint || {};
    c.push(["a merge with no parent: base null, every file new", !r.error && F.computed.base === null && F.totals.files === 2 && F.totals.add === 9 && F.totals.del === 0 && !FP.formProblems(F).length, js([r.error, F.computed, F.totals])]);
  });

  guard("record(): asBuilt.footprint on an issue board at its landing, never failing it", c => {
    const R = mergeRepo("fp-record");
    const p1 = copy(EX), n1 = { ...p1.asBuilt }; delete n1.footprint; const r1 = FP.record(p1, n1, { merge: R.M, roots: [R.dir] });
    c.push(["recorded into the landing's asBuilt, the summary's applied line saying what", n1.footprint && n1.footprint.totals.files === 11 && r1.applied.length === 1 && /^asBuilt\.footprint: 11 files, \+\d[\d,]* −\d[\d,]* lines \([0-9a-f]{7} → [0-9a-f]{7}\)$/.test(r1.applied[0]), js(r1)]);
    c.push(["…the names elided said in a warning", r1.warnings.some(x => /^private repositories: \d+ names? elided in asBuilt\.footprint$/.test(x)), js(r1.warnings)]);
    const p3 = copy(EX); p3.kind = "tracking"; const n3 = {}; const r3 = FP.record(p3, n3, { merge: R.M, roots: [R.dir] });
    c.push(["a tracking board: nothing recorded (its units' boards record theirs)", n3.footprint === undefined && !r3.applied.length && !r3.warnings.length, js(r3)]);
    const kept = { computed: { base: "1111111", merge: "2222222", from: FP.FROM } }, n4 = { footprint: kept }; const r4 = FP.record(copy(EX), n4, { merge: "abcdef1", roots: [R.dir] });
    c.push(["an error: nothing recorded, the one recorded before kept, the warning says so", n4.footprint === kept && /not recorded: no checkout here holds the merge abcdef1.*recorded before is kept/.test(r4.warnings[0] || ""), js(r4)]);
    const n5 = {}; const r5 = FP.record(copy(EX), n5, { merge: "abcdef1", roots: [R.dir] });
    c.push(["…with none recorded before, the board reads \"not recorded\"", n5.footprint === undefined && /the board reads "not recorded"/.test(r5.warnings[0] || ""), js(r5)]);
    const r6 = FP.record(copy(EX), {}, { merge: R.M, roots: [R.dir], git: () => { throw new Error("boom"); } });
    c.push(["a throw inside is caught: a warning, never an exception", /not recorded \(boom\)/.test(r6.warnings[0] || ""), js(r6)]);
  });

  guard("apply-event.js at landed: asBuilt.footprint on the fast path, and the event going on without it", c => {
    if (!PB) { c.push(["the plan-board template is under test", false, "a repository template set without it skips this group"]); return; }
    const F = "docs/plans/38-handshake-empty-name";
    const STEPS = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
    const board = () => { const s = copy(EX); delete s.issueBoards; s.parent = null;
      Object.assign(s, { status: "building", asBuilt: { ref: "master", sha: s.baseline.sha, date: s.baseline.date } });
      s.milestones = s.milestones.filter(m => m.column !== "built");
      s.wip = { ...s.wip, step: "merge", since: "2026-10-26T09:20:00Z", updated: "2026-10-26T09:20:00Z", current: [], questions: [], research: null, open: [], event: { name: "merge", at: "2026-10-26T09:20:00Z" }, steps: STEPS };
      return JSON.stringify(s, null, 2) + "\n"; };
    /* the stand-in's own board folder only (no other plan.json: the live repository work board reads every one) */
    const R = mergeRepo("fp-landed", { base: { [`${F}/plan.json`]: board(), [`${F}/dashboard.html`]: rd(PB) }, change: { "docs/plans/9-meter/plan.json": null } });
    wr(path.join(R.dir, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const view = path.join(R.dir, "docs", "plans", ".live", "view", "38-handshake-empty-name");
    let n = 0;
    const landed = (dir, facts) => { const q = wr(path.join(sc, `rq-${++n}.json`), js({ v: 1, action: "plan-board", github: EX.repo, issue: 38, event: "landed", folder: F, facts }));
      const a = run(APPLY, ["--event", q, "--worktree", dir, "--main", dir, "--no-gh", "--at", "2026-10-27T00:05:00Z", "--json", "--view"], { env }); let S; try { S = JSON.parse(a.stdout); } catch (e) { S = { parseError: (a.stdout || a.stderr || "").slice(0, 400) }; } return { a, S }; };
    const r = landed(R.dir, { merge: R.M, pr: 97, mergedAt: "2026-10-26T23:30:00Z" }), v = fs.existsSync(path.join(view, "plan.json")) ? JSON.parse(rd(path.join(view, "plan.json"))) : {};
    const want = FP.compute({ merge: R.M, roots: [R.dir], privates });
    c.push(["landed: applied, asBuilt.footprint written from the change at the merge", r.a.status === 0 && r.S.result === "ok" && v.asBuilt && js(v.asBuilt.footprint) === js(want.footprint), js([r.a.status, r.S.result, r.S.error, v.asBuilt && v.asBuilt.footprint && v.asBuilt.footprint.computed])]);
    c.push(["…the summary's applied line names it", (r.S.applied || []).some(x => /^asBuilt\.footprint: \d+ files/.test(x)), js(r.S.applied)]);
    c.push(["…the board built as before", v.status === "built" && (v.asBuilt || {}).merge === R.M, js([v.status, v.asBuilt && v.asBuilt.merge])]);
    c.push(["…its check passes", /^pass\b/.test(String(r.S.check || "")), js(r.S.check)]);
    const r2 = landed(R.dir, { merge: R.M, pr: 97, mergedAt: "2026-10-26T23:30:00Z" });
    c.push(["raised again: nothing changed", r2.a.status === 0 && js(JSON.parse(rd(path.join(view, "plan.json"))).asBuilt.footprint) === js(want.footprint), js([r2.S.result, r2.S.error])]);
    const B = mergeRepo("fp-landed-gone", { base: { [`${F}/plan.json`]: board(), [`${F}/dashboard.html`]: rd(PB) }, change: { "docs/plans/9-meter/plan.json": null } });
    wr(path.join(B.dir, ".git", "info", "exclude"), "docs/plans/.live/\n");
    const r3 = landed(B.dir, { merge: "abcdef1234", pr: 97, mergedAt: "2026-10-26T23:30:00Z" });
    const vb = path.join(B.dir, "docs", "plans", ".live", "view", "38-handshake-empty-name", "plan.json"), v3 = fs.existsSync(vb) ? JSON.parse(rd(vb)) : {};
    c.push(["a merge no tree here holds: the landing applies, nothing recorded, a warning says why", r3.a.status === 0 && r3.S.result === "ok" && v3.asBuilt && v3.asBuilt.footprint === undefined && (r3.S.warnings || []).some(x => /asBuilt\.footprint, the change's lines by folder, is not recorded: no checkout here holds the merge abcdef1/.test(x)), js([r3.a.status, r3.S.result, r3.S.error, (r3.S.warnings || []).filter(x => /footprint/.test(x))])]);
  });

  guard("check.js on asBuilt.footprint: its form fails; on a tracking board it fails; a stale one warns", c => {
    const P = d => { const p = copy(EX); p.asBuilt.footprint = copy(d); return p; };
    PATCH.set.forEach(x => { const p = JSON.parse(rd(sk(x.file))); p.asBuilt.footprint = copy(x.value); const pr = FP.problems(p);
      c.push([`the fixture patch on ${x.file}: its form passes, no warning`, !pr.fail.length && !pr.warn.length && pr.ok.length === 1, js(pr)]); });
    ["several", "documents-only"].forEach(f => { const pr = FP.problems(JSON.parse(rd(sk(`verify/prp/c7-footprint/${f}.plan.json`))));
      c.push([`the case fixture ${f}: its form passes, no warning`, !pr.fail.length && !pr.warn.length, js(pr)]); });
    const C = () => Object.assign(copy(CONTRACT), { computed: { base: "85cfbbe", merge: "806ce8e", from: FP.FROM } });
    const bad = [
      ["computed without from", d => { delete d.computed.from; }, /computed names the two commits/],
      ["a kind not known", d => { d.totals.byKind.pictures = { files: 1, add: 0, del: 0 }; d.totals.files += 1; }, /totals\.byKind counts/],
      ["by kind not adding up", d => { d.totals.byKind.code.add += 1; }, /does not add up to the totals/],
      ["a folder without its slash", d => { d.tree[0].path = "docs"; }, /path is a folder's path/],
      ["kinds not adding up", d => { d.tree[0].kinds.boards += 1; }, /kinds does not add up/],
      ["a fifth level", d => { d.tree[0].children[0].children[0].children[0].children = [copy(d.tree[0].children[0].children[0].children[0])]; }, /no deeper than 4 levels|is not a folder of level 5/],
      ["a child counting more", d => { d.tree[1].children[1].files = 99; }, /count more than it does|needs files/],
      ["systems beside a system", d => { d.tree[1].children[1].systems = 2; }, /systems counts the systems under a folder whose system is null/],
      ["a largest file without its kind", d => { delete d.largest[0].kind; }, /largest\[0\] is \{ path, add, del, bin, kind, system \}/],
      ["the rest not adding up", d => { d.rest.files += 1; }, /largest files and the rest do not add up/],
    ];
    bad.forEach(([what, edit, re]) => { const d = C(); edit(d); const pr = FP.problems(P(d));
      c.push([`a malformed block fails (${what}), nothing else said of it`, pr.fail.some(x => /^FOOTPRINT RECORD MALFORMED: /.test(x) && re.test(x)) && !pr.warn.length, js(pr.fail)]); });
    const t = P(C()); t.kind = "tracking";
    c.push(["asBuilt.footprint on a tracking board fails", FP.problems(t).fail.some(x => /on a tracking board/.test(x)), js(FP.problems(t))]);
    const st = FP.problems(P(CONTRACT));
    c.push(["read at another merge than the board's: FOOTPRINT RECORD STALE, a warning", st.warn.some(x => /^FOOTPRINT RECORD STALE: asBuilt\.footprint was read at 5f221ce, but the board's merge is 806ce8e/.test(x)) && !st.fail.length, js(st.warn)]);
    const exNoFootprint = (x => { if (x.asBuilt) delete x.asBuilt.footprint; return x; })(copy(EX)); c.push(["no asBuilt.footprint: nothing said", js(FP.problems(exNoFootprint)) === js({ fail: [], warn: [], ok: [] }) && js(FP.problems(JSON.parse(rd(sk("verify/fixtures/live-issue.plan.json"))))) === js({ fail: [], warn: [], ok: [] }), js(FP.problems(exNoFootprint))]);
    if (PB) {
      const mk = (name, plan) => { const dir = path.join(sc, name, "docs", "plans", "38-handshake-empty-name"); wr(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), rd(PB)); run(EMBED, [dir], { env }); return run(CHECK, [dir, "--root", path.join(sc, name)], { env }); };
      const a = mk("fp-check", JSON.parse(rd(sk("verify/prp/c7-footprint/several.plan.json")))), ab = mk("fp-check-base", copy(EX));
      const la = (a.stdout || "").split(/\r?\n/);
      c.push(["check.js on a board with the block: no line of its own but its ok, the exit status the same as the board without it", !la.some(l => /FOOTPRINT/.test(l)) && a.status === ab.status, js([a.status, ab.status, la.filter(l => /FOOTPRINT|^FAIL/.test(l)).slice(0, 4)])]);
      const bp = JSON.parse(rd(sk("verify/prp/c7-footprint/several.plan.json"))); delete bp.asBuilt.footprint.rest;
      const b = mk("fp-check-bad", bp);
      c.push(["…a malformed block fails the board", b.status !== 0 && /FOOTPRINT RECORD MALFORMED/.test(b.stdout || ""), js([b.status, (b.stdout || "").split(/\r?\n/).filter(l => /FOOTPRINT/.test(l)).slice(0, 2)])]);
    }
  });

  guard("the view on the issue board: drawn from asBuilt.footprint in a script context (no browser)", c => {
    const tpl = rd(PB || sk("templates/work/dashboard.html")), m = /\/\* slot s19 begin \*\/([\s\S]*?)\/\* slot s19 end \*\//.exec(tpl);
    if (!m || !/\S/.test(m[1])) { c.push(["slot s19 holds the display", false, "empty"]); return; }
    /* the board's helpers the display uses, stood in as the template defines them */
    const ctx = plan => { const D = []; let SEL = null; const SYSTEMS = plan.systems || [];
      const sysOf = s => SYSTEMS.find(x => x.slug === s), sysLit = s => !!s && s.status !== "archived" && s.slot >= 1 && s.slot <= 12;
      const C = { PLAN: plan, ROWS: plan.rows || [], TRACKING: plan.kind === "tracking", FOLDER: plan.folder || "", DISPLAYS: D, sysOf, sysLit, sysName: s => (sysOf(s) || {}).name || s,
        sysKey: (slugs, cls) => slugs.map(s => `<span><i class="${cls}"></i>${s}</span>`).join(""), paint: () => {}, testsOf: () => plan.tests && typeof plan.tests === "object" && !Array.isArray(plan.tests) ? plan.tests : null,
        addDisplay: d => { D.push(d); return true; }, selectedKeys: () => SEL ? SEL.slice() : [], selectKey: (k, from) => { SEL = Array.isArray(k) ? k.map(String) : k == null ? null : [String(k)]; return SEL; },
        markSelection: () => {}, safeDraw: (d, el) => { d.draw(el); return true; }, displayError: e => { throw e; }, console };
      C._sel = k => { SEL = k; }; vm.createContext(C); vm.runInContext(m[1], C); return { C, d: D.find(x => x.id === "footprint") }; };
    const el = () => { const L = {}; return { innerHTML: "", clientWidth: 902, L, addEventListener(t, fn) { (L[t] = L[t] || []).push(fn); }, querySelector() { return null; }, contains() { return true; } }; };
    /* a click as the board's script receives it: the target answers closest() for one selector, with its attributes */
    const click = (e, sel, attrs) => { const t = { tagName: "G", closest: s => s === sel ? { getAttribute: a => (attrs || {})[a] } : null }; (e.L.click || []).forEach(fn => fn({ target: t })); };
    const draw = plan => { const X = ctx(plan), e = el(); X.d.draw(e); return { X, h: e.innerHTML }; };
    const ex = copy(EX); ex.asBuilt.footprint = copy(PATCH.set[0].value);
    const { X, h } = draw(ex), cells = (h.match(/<g class="fold-cell /g) || []).length;
    c.push(["one display registered on its own host, slot-s19", X.d && X.d.host === "slot-s19" && typeof X.d.inspect === "function" && typeof X.d.rowKeys === "function", js(X.d && X.d.host)]);
    c.push(["its Cells drawn, one per folder shown, with keys fp:<path>", cells >= 4 && /data-sel-key="fp:webtools-udp\/"/.test(h) && /data-sel-key="fp:docs\/"/.test(h), String(cells)]);
    c.push(["a folder holding one folder alone drawn as one Cell with it", /data-fp-path="docs\/plans\/38-handshake-empty-name\/"/.test(h) && !/data-fp-path="docs\/plans\/"/.test(h) && />plans\/38-hands/.test(h), (h.match(/data-fp-path="docs[^"]*"/g) || []).join(" ")]);
    c.push(["code in its system's slot (data-sys), documents and boards neutral", /class="fold-cell lit[^"]*"[^>]*data-fp-path="webtools-udp\/"[^>]*data-sys="webtools-udp"/.test(h) && /class="fold-cell neutral[^"]*"[^>]*data-fp-path="docs\/"/.test(h), (h.match(/<g class="fold-cell [^>]{0,160}/g) || []).slice(0, 3).join(" | ")]);
    c.push(["the kind Chips: every kind the change holds, generated boards not pressed, the rest pressed", /data-fp-kind="boards" aria-pressed="false"/.test(h) && /data-fp-kind="code" aria-pressed="true"/.test(h) && !/data-fp-kind="dump"/.test(h), (h.match(/data-fp-kind="\w+" aria-pressed="\w+"/g) || []).join(" ")]);
    c.push(["generated boards left out of what is drawn: the lines drawn are the others'", /drawn: 1,079 lines of the kinds counted/.test(h), (/drawn: [^<]*/.exec(h) || [""])[0]]);
    c.push(["the breadcrumb at the repository, the files in a Disclosure (every file named: said so), a Legend with the systems, neutral and the width's meaning", /class="crumb-button" data-fp-zoom="" aria-current="true">WebTools</.test(h) && /<details class="fold-files"><summary>The files \(19 files of the kinds counted; every file of the change is named\)/.test(h) && /class="legend fold-legend"/.test(h) && /documents, build files and generated boards only/.test(h) && /a Cell's width: the lines changed/.test(h), (/<summary>[^<]*/.exec(h) || [""])[0]]);
    /* a change of more files than the record names: the largest fifty, the rest summed, said in the Disclosure's summary */
    const big = copy(EX); big.asBuilt.footprint = Object.assign({ computed: { base: "85cfbbe", merge: "806ce8e", from: FP.FROM } }, FP.aggregate(Array.from({ length: 58 }, (_, i) => ({ path: `webtools-udp/src/main/kotlin/F${String(i).padStart(2, "0")}.kt`, add: 200 - i, del: 1, bin: false, kind: "code", system: "webtools-udp" }))));
    const bh = draw(big).h;
    c.push(["more files than the record names: the largest fifty listed, the other eight summed in their folders", /<summary>The largest files \(50 files of the kinds counted, of the 50 largest; the other 8 files, \+1,172 −8 lines, summed in their folders\)/.test(bh) && (bh.match(/class="file-button"/g) || []).length === 50 && !FP.formProblems(big.asBuilt.footprint).length, (/<summary>[^<]*/.exec(bh) || [""])[0]]);
    c.push(["nothing dashed, no status colour in what it draws", !/dash|var\(--(good|warning|serious|critical)\)/.test(h), ""]);
    const sub = JSON.parse(rd(sk("verify/fixtures/sub-issue.plan.json"))); sub.asBuilt.footprint = copy(PATCH.set[1].value);
    const S = draw(sub), rk = S.X.d.rowKeys("validity-rule");
    c.push(["Rows whose linked test classes or gap evidence the change reaches, as Row Chips with keys row:<id>", /class="row-chip" data-sel-key="row:validity-rule"/.test(S.h) && /class="row-chip" data-sel-key="row:routing"/.test(S.h), (S.h.match(/data-sel-key="row:[^"]+"/g) || []).join(" ")]);
    c.push(["rowKeys(): the folders and files a Row reaches, for another display choosing it", rk.includes("fp:webtools-udp/src/test/kotlin/") && rk.some(k => /HandshakeParseGatingTest\.kt$/.test(k)) && rk.some(k => /HandshakeProtocol\.kt$/.test(k)), js(rk)]);
    const ins = S.X.d.inspect(["row:validity-rule"]), insF = S.X.d.inspect(["fp:webtools-udp/", "row:validity-rule"]), insL = S.X.d.inspect("fp:" + PATCH.set[1].value.largest.find(x => /HandshakeProtocol\.kt$/.test(x.path)).path);
    c.push(["the inspector: a Row's files with how each is reached", /A ROW'S FILES IN THE CHANGE/.test(ins) && /linked test class/.test(ins) && /gap evidence/.test(ins), ins.slice(0, 200)]);
    c.push(["…a folder: its lines, its lines by kind, its system, the Rows it reaches", /A FOLDER THE CHANGE TOUCHED/.test(insF) && /Lines by kind/.test(insF) && /tests: 236/.test(insF) && /data-sys="webtools-udp"/.test(insF) && /validity-rule|Validity/i.test(insF), insF.slice(0, 260)]);
    c.push(["…a file among the largest: its lines, kind and system", /A FILE THE CHANGE TOUCHED/.test(insL) && /\+48 −12 lines · code/.test(insL), insL.slice(0, 200)]);
    S.X.C._sel(["row:routing"]); const e2 = el(); S.X.d.draw(e2);
    c.push(["a Row chosen in another display: the folders it reaches outlined at the draw", /class="fold-cell lit reach"[^>]*data-fp-path="webtools-udp\/src\/test\/kotlin\/"|class="fold-cell lit reach"/.test(e2.innerHTML), (e2.innerHTML.match(/fold-cell [a-z]+ reach[^>]{0,80}/g) || []).join(" | ")]);
    const sev = draw(JSON.parse(rd(sk("verify/prp/c7-footprint/several.plan.json")))).h;
    c.push(["several systems in one folder, or one with no colour on the board: muted", /class="fold-cell muted[^"]*"[^>]*data-fp-path="webtools-http\/"/.test(sev) || /class="fold-cell muted[^"]*"[^>]*data-fp-path="webtools-http\/src\//.test(sev), (sev.match(/<g class="fold-cell muted[^>]{0,120}/g) || []).slice(0, 2).join(" | ")]);
    c.push(["…a system with no slot muted too, and the Legend says what muted means", /class="fold-cell muted[^"]*"[^>]*data-fp-path="webtools-feeds\//.test(sev) && /code, tests or ABI dumps of several systems, or of a system with no colour on this board/.test(sev), ""]);
    c.push(["files at the root drawn as one Cell of their own", /data-fp-path="\.\/"/.test(sev) && /files at the repository's root/.test(sev), ""]);
    c.push(["an elided folder drawn under its elided name (with the one folder it holds), no private repository named", /data-fp-path="…\/notes\/"/.test(sev) && />…\/notes\/</.test(sev) && !PR.privateRefs(sev, privates).length, (sev.match(/data-fp-path="…[^"]*"/g) || []).join(" ")]);
    const docs = draw(JSON.parse(rd(sk("verify/prp/c7-footprint/documents-only.plan.json")))).h;
    c.push(["documents and boards only: said in a line", /No code, tests, ABI dump or build file changed in this repository/.test(docs), ""]);
    const nr = draw((x => { if (x.asBuilt) delete x.asBuilt.footprint; return x; })(copy(EX)));
    c.push(["a landed board with no record: \"Not recorded\", and the Tab has something to say", /Not recorded: the lines this change touched, folder by folder, were not read at its landing\./.test(nr.h) && nr.X.d.has() === true, nr.h.slice(0, 160)]);
    const live = draw(JSON.parse(rd(sk("verify/fixtures/live-issue.plan.json"))));
    c.push(["a board in flight: one line saying it is read when the change lands, nothing to bring the Tab", /are read from git when it lands/.test(live.h) && live.X.d.has() === false, live.h.slice(0, 160)]);
    const tr = draw(JSON.parse(rd(sk("verify/fixtures/tracking.plan.json"))));
    c.push(["a tracking board draws none", tr.h === "" && tr.X.d.has() === false, tr.h.slice(0, 80)]);
    /* the kind Chips, the zoom and the breadcrumb, through the clicks the display wires */
    const Kc = ctx(JSON.parse(rd(sk("verify/prp/c7-footprint/documents-only.plan.json")))), ek = el(); Kc.d.draw(ek);
    click(ek, "[data-fp-kind]", { "data-fp-kind": "documents" });
    c.push(["a kind's Chip pressed off: every kind counted left out, nothing to draw, said, the Chips kept", /Nothing to draw among the kinds counted/.test(ek.innerHTML) && /data-fp-kind="documents" aria-pressed="false"/.test(ek.innerHTML) && /data-fp-kind="boards"/.test(ek.innerHTML), ek.innerHTML.slice(0, 200)]);
    click(ek, "[data-fp-kind]", { "data-fp-kind": "boards" });
    c.push(["…generated boards' Chip pressed on: they are drawn", /data-fp-kind="boards" aria-pressed="true"/.test(ek.innerHTML) && /data-fp-path="docs\/plans\/9|data-fp-path="docs\//.test(ek.innerHTML) && /class="fold-cell neutral/.test(ek.innerHTML), (ek.innerHTML.match(/data-fp-path="[^"]+"/g) || []).join(" ")]);
    const Z = ctx(copy(ex)), ez = el(); Z.d.draw(ez);
    click(ez, "[data-fp-path]", { "data-fp-path": "webtools-udp/" });
    c.push(["a folder chosen: drawn from it, the breadcrumb names it, its folders below it", /data-fp-zoom="webtools-udp\/" aria-current="true">webtools-udp</.test(ez.innerHTML) && !/data-fp-path="docs\//.test(ez.innerHTML) && /data-fp-path="webtools-udp\/src\//.test(ez.innerHTML), (ez.innerHTML.match(/data-fp-path="[^"]+"/g) || []).join(" ")]);
    c.push(["…and chosen in the board's one selection, its key first", js(Z.C.selectedKeys().slice(0, 1)) === js(["fp:webtools-udp/"]), js(Z.C.selectedKeys())]);
    click(ez, "[data-fp-zoom]", { "data-fp-zoom": "" });
    c.push(["the breadcrumb back to the repository", /data-fp-zoom="" aria-current="true"/.test(ez.innerHTML) && /data-fp-path="docs\//.test(ez.innerHTML), ""]);
    const S2 = ctx(JSON.parse(js(Object.assign(JSON.parse(rd(sk("verify/fixtures/sub-issue.plan.json"))), {})))); S2.C.PLAN.asBuilt.footprint = copy(PATCH.set[1].value); const es = el(); S2.d.draw(es);
    click(es, ".row-chip[data-sel-key]", { "data-sel-key": "row:validity-rule" });
    const sk2 = S2.C.selectedKeys();
    c.push(["a Row Chip chosen: the Row's key first, then the folders and files it reaches", sk2[0] === "row:validity-rule" && sk2.includes("fp:webtools-udp/src/test/kotlin/"), js(sk2)]);
  });

  guard("the feature probe of the view (features.js change-folders)", c => {
    const f = FE.FEATURES.find(x => x.id === "change-folders");
    c.push(["the probe is listed for plan boards, its since the wave's", !!f && js(f.types) === js(["plan-board"]) && (typeof f.since === "number" || f.since === "wave-B") && f.notFor && f.notFor.system && f.notFor["work-board"], js(f && [f.types, f.since])]);
    if (!f || !PB) return;
    const tpl = rd(PB);
    c.push(["the template passes it", f.test(tpl.replace(/\r\n/g, "\n")) === true, String(f.test(tpl))]);
    const empty = tpl.replace(/(\/\* slot s19 begin \*\/)[\s\S]*?(\/\* slot s19 end \*\/)/, "$1\n$2");
    c.push(["a board whose slot s19 stands empty (drawn on an earlier template) passes", f.test(empty) === true, String(f.test(empty))]);
    const before = tpl.replace(/\/\* displays:begin\b/g, "/* displays-before");
    c.push(["a board drawn before the displays block passes", f.test(before) === true, ""]);
    const broken = tpl.replace("addDisplay({id:FP_ID,host:FP_HOST,", "addDisplay({id:FP_ID,host:\"elsewhere\",");
    c.push(["a board whose slot holds something else fails it", typeof f.test(broken) === "string", String(f.test(broken))]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-c7-footprint");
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
