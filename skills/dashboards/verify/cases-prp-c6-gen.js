// The cases of who reaches a system (state.json consumers; system/scripts/consumerslib.js, apply-state.js and check-board.js; the display
// build's c6-gen), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-c6-gen.js
// [--out <dir>]. A stand-in organization made under the scratch: the stamped repository (a git repository with a worktree elsewhere) and its
// sibling checkouts, one consuming it, one quiet, one private (from the fixture list), each a git repository whose default branch as last
// fetched (origin/HEAD) lags its local branch and whose working tree holds an uncommitted file. Each group returns [title, cases], a case
// [name, ok, detail].
// 1. The C4 model's relationships into the system, near and outside: its systems' (planned dashed by status), its persons' and external
//    systems', never a relationship from inside it, one out of it, or a dynamic view's step.
// 2. Its public types at the commit (no internal, private or test declaration) and its artifact from the build files.
// 3. The checkouts read at their own default branches with git only: imports (an older package a part apart said so), supertypes with what
//    they override, the dependency line; not the local branch past it, not the working tree; a private repository left out and named
//    nowhere, a path naming one cut to "…"; the repository itself and a repository with no checkout left out.
//    An outside party that is an organization repository carries repo; scanned counts what was read and what has no checkout here, a
//    private one counted, never named. The repository form: one row per system with an artifact, a private find counted, never named.
// 4. The form (problems()): both forms and the fixture patch pass; each malformed field is named.
// 5. apply-state.js writes both forms at the stamp, from the worktree, the checkouts beside the main checkout; the same stamp twice writes
//    nothing; an unreadable list of repositories records nothing, a note says so, and the stamp goes on; check-board.js fails a malformed
//    block or one in the other board's form, and notes a missing one.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesC6Gen(X) {
  const { sk, out } = X, targets = X.targets || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; }, js = x => JSON.stringify(x);
  const sc = path.join(out, "c6-gen"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const FIXTURE = path.join(path.dirname(sk("verify/fixtures/private-repositories.json")), "private-repositories.json");
  const baseEnv = { ...process.env, DASHBOARDS_VERIFY: "1", DASHBOARDS_PRIVATES: FIXTURE, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  delete baseEnv.DASHBOARDS_PRIVATES_CACHE; delete baseEnv.DASHBOARDS_GH; delete baseEnv.DASHBOARDS_CHECKOUTS; delete baseEnv.DASHBOARDS_REPOSITORIES;
  const run = (f, a, env) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env: env || baseEnv });
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const C = require(sk("system/scripts/consumerslib.js")), L = require(sk("system/scripts/statelib.js"));
  const AS = sk("system/scripts/apply-state.js"), CB = sk("system/scripts/check-board.js");
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  /* ---------- the stand-in organization ---------- */
  const ORG = path.join(sc, "checkouts"), MAIN = path.join(ORG, "widgets"), WT = path.join(sc, "elsewhere", "widgets-feat");
  const CONFIG = wr(path.join(sc, "repositories.json"), js({ owner: "acme", repositories: ["widgets", "Gadget", "Quiet", "VaultKeeper", "Absent"] }));
  const commit = (dir, msg) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", msg); return (git(dir, "rev-parse", "HEAD").stdout || "").trim(); };
  const fetched = dir => { git(dir, "update-ref", "refs/remotes/origin/master", "HEAD"); git(dir, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"); };
  let ready = null;
  const SUP = rd(tp("templates/state/supersystem.html")), SYS = rd(tp("templates/state/system.html"));
  function lay() {
    if (ready) return ready;
    if (git(sc, "init", "-q", "-b", "master", MAIN).status !== 0) throw new Error("git init failed: git is needed for these cases");
    const D = path.join(MAIN, "docs", "dashboards"), B = path.join(D, "system-beta");
    const stamp = { ref: "main", sha: "1111111", date: "2026-10-20" }, stTxt = (slug, version) => L.stateText({ slug, version, asIs: { ...stamp }, lastAmended: { issue: 5, title: "five", sha: "1111111" }, written: { sha: "1111111" } });
    const reg = JSON.parse(L.blockText(SUP, "systems")); reg.repo = "acme/widgets";
    reg.systems.forEach(e => { if (e.status === "built") { e.asIs = { ...stamp }; e.lastAmended = { issue: 5, sha: "1111111" }; } });
    Object.assign(reg.systems.find(e => e.slug === "system-alpha"), { version: "1.0.0", board: null, dsl: null });
    Object.assign(reg.systems.find(e => e.slug === "system-beta"), { version: "2.1.0" });
    const regText = "{\n  \"repo\": \"acme/widgets\",\n  \"updated\": \"2026-10-20\",\n  \"systems\": [\n" + reg.systems.map(e => "    " + L.inline(e)).join(",\n") + "\n  ]\n}\n";
    wr(path.join(D, "systems.json"), regText);
    /* the repository's model: an external system into beta, beta out to it (no reach), the template's dynamic step alpha -> beta (no relationship) */
    const dsl = L.blockText(SUP, "dsl").replace("// As-is at <repo> <branch> <sha> (<date>), <system> <version>.", "// As-is at widgets main 1111111 (2026-10-20), alpha 1.0.0.")
      .replace(/(\n\s*repo = softwareSystem)/, '\n        partner = softwareSystem "Partner" "Feeds the widgets." "External"\n        gadget = softwareSystem "Gadget" "An organization repository that draws with the widgets." "External"$1')
      .replace(/(\n\s*repo\.gamma -> repo\.beta [^\n]*)/, '$1\n        partner -> repo.beta "Feeds it"\n        repo.beta -> partner "Speaks to it"\n        gadget -> repo.beta "Draws with it"');
    wr(path.join(D, "workspace.dsl"), dsl + "\n"); wr(path.join(D, "state.json"), stTxt("repo", null));
    wr(path.join(D, "index.html"), L.embedInto(L.embedInto(L.embedInto(SUP, "systems", regText), "dsl", dsl), "state", stTxt("repo", null)));
    const sd = L.blockText(SYS, "dsl").replace("// As-is at <repo> <branch> <sha> (<date>), <system> <version>.", "// As-is at widgets main 1111111 (2026-10-20), beta 2.1.0.").replace('"system-slug as built at <sha>."', '"system-beta as built at main 1111111."').replace('container "system-slug"', 'container "system-beta"');
    wr(path.join(B, "workspace.dsl"), sd + "\n"); wr(path.join(B, "state.json"), stTxt("system-beta", "2.1.0"));
    wr(path.join(B, "index.html"), L.embedInto(L.embedInto(SYS, "dsl", sd), "state", stTxt("system-beta", "2.1.0")));
    wr(path.join(MAIN, "docs", "plans", "9-next-part", "plan.json"), JSON.stringify({ issue: 9, systems: ["system-beta"] }, null, 2) + "\n");
    /* the code: beta publishes io.example.acme:system-beta; alpha is a folder of code */
    wr(path.join(MAIN, "build.gradle.kts"), 'allprojects {\n    group = "io.example.acme"\n    version = "1.0.0"\n}\n');
    wr(path.join(MAIN, "system-alpha", "build.gradle.kts"), "plugins { kotlin(\"jvm\") }\n");
    wr(path.join(MAIN, "system-beta", "build.gradle.kts"), 'plugins { id("com.vanniktech.maven.publish") }\nversion = "2.1.0"\nmavenPublishing {\n    coordinates(group.toString(), "system-beta", version.toString())\n}\n');
    wr(path.join(MAIN, "system-beta", "src", "main", "kotlin", "io", "example", "acme", "beta", "Beta.kt"), [
      "package io.example.acme.beta", "", "/** A seam. */", "abstract class Beta {", "    abstract fun draw()", "    open fun reset() {}", "    class Nested", "}", "",
      "fun interface Listener { fun heard(x: Int) }", "", "@Suppress(\"unused\")", "public data class Point(val x: Int)", "enum class Mode { ON, OFF }", "object Registry", "typealias Handler = () -> Unit",
      "internal class Hidden", "private class Secret", "sealed interface Shape", ""].join("\n"));
    wr(path.join(MAIN, "system-beta", "src", "test", "kotlin", "io", "example", "acme", "beta", "BetaTest.kt"), "package io.example.acme.beta\n\nclass BetaTest\n");
    wr(path.join(MAIN, "system-beta", "src", "commonTest", "kotlin", "Shared.kt"), "package io.example.acme.beta\n\nclass SharedTest\n");
    const sha = commit(MAIN, "widgets");
    if (git(MAIN, "worktree", "add", "-q", "-b", "feat/9-next-part", WT).status !== 0) throw new Error("git worktree add failed");
    /* Gadget: consumes beta at its default branch as last fetched; its local branch and its working tree go further */
    const G = path.join(ORG, "Gadget"); git(sc, "init", "-q", "-b", "master", G);
    wr(path.join(G, "build.gradle.kts"), 'dependencies {\n    implementation("io.example.acme:system-beta:2.0.0")\n    implementation("io.example.acme:other-thing:1.0.0")\n}\n');
    wr(path.join(G, "src", "main", "kotlin", "app", "App.kt"), [
      "package app", "", "import io.example.acme.beta.Beta", "import io.example.acme.beta.Listener as Ear", "", "/** Draws. */", "class App @JvmOverloads constructor(",
      "    val size: Int,", "    private val onDraw: (count: Int) -> Unit = { _ -> },", ") : Beta(), Ear {", "    override fun draw() { if (size > 0) { onDraw(size) } }", "    override fun heard(x: Int) {}",
      "    fun helper() { val s = \"}\" }", "    inner class Deep { override fun toString() = \"deep\" }", "}", "", "object Solo : Beta() { override fun draw() {} }", ""].join("\n"));
    wr(path.join(G, "src", "main", "kotlin", "app", "Old.kt"), "package app\n\nimport io.example.acme.Beta\n\nfun old(b: Beta) = b\n");
    wr(path.join(G, "src", "main", "kotlin", "hidden-ledger", "Use.kt"), "package app.ledger\n\nimport io.example.acme.beta.Mode\n");
    wr(path.join(G, "src", "main", "kotlin", "app", "Unrelated.kt"), "package app\n\nimport io.example.acme.gamma.Beta\nimport io.example.other.Point\n");
    const gsha = commit(G, "gadget"); fetched(G);
    wr(path.join(G, "src", "main", "kotlin", "app", "Later.kt"), "package app\n\nimport io.example.acme.beta.Registry\n"); commit(G, "later, not fetched");
    wr(path.join(G, "src", "main", "kotlin", "app", "Draft.kt"), "package app\n\nimport io.example.acme.beta.Point\n");
    /* Quiet: reads nothing of beta */
    const Q = path.join(ORG, "Quiet"); git(sc, "init", "-q", "-b", "main", Q); wr(path.join(Q, "README.md"), "Quiet.\n"); const qsha = commit(Q, "quiet");
    /* VaultKeeper: private (the fixture list), consumes beta */
    const V = path.join(ORG, "VaultKeeper"); git(sc, "init", "-q", "-b", "master", V); wr(path.join(V, "src", "V.kt"), "package v\n\nimport io.example.acme.beta.Beta\n\nclass V : Beta() { override fun draw() {} }\n"); commit(V, "vault"); fetched(V);
    ready = { D, B, sha, gsha, qsha, reg: JSON.parse(regText), G };
    return ready;
  }

  guard("consumerslib.js: the C4 model's relationships into the system, near and outside (never from inside it, out of it, or a view's step)", c => {
    const T = lay(), beta = T.reg.systems.find(e => e.slug === "system-beta");
    const r = C.reachInDsl(rd(path.join(T.D, "workspace.dsl")), "workspace.dsl", T.reg, beta);
    c.push(["the element named after the system", r.element === "repo.beta", r.element]);
    c.push(["inside: alpha built, gamma planned (its registry status), each relationship's words quoted", js(r.inside) === js([{ slug: "system-alpha", element: "repo.alpha", status: "built", rel: "Depends on" }, { slug: "system-gamma", element: "repo.gamma", status: "planned", rel: "Would depend on (planned)" }]), js(r.inside)]);
    c.push(["outside: the external systems into it; nothing out of it, no dynamic step (\"call()\")", js(r.outside) === js([{ kind: "softwareSystem", name: "Partner", rel: "Feeds it" }, { kind: "softwareSystem", name: "Gadget", rel: "Draws with it" }]) && !/call\(\)|Speaks to it/.test(js(r)), js(r.outside)]);
    const a = T.reg.systems.find(e => e.slug === "system-alpha"), ra = C.reachInDsl(rd(path.join(T.D, "workspace.dsl")), "workspace.dsl", T.reg, a);
    c.push(["a person into it is outside, kind person", js(ra.outside) === js([{ kind: "person", name: "Consumer", rel: "Uses" }]) && ra.inside.length === 0, js(ra)]);
    const own = C.reachInDsl(rd(path.join(T.B, "workspace.dsl")), "system-beta/workspace.dsl", T.reg, beta);
    c.push(["its own DSL: a relationship between its own parts is no reach; the person into a part is", js(own.outside) === js([{ kind: "person", name: "Consumer", rel: "Calls" }]) && own.inside.length === 0, js(own)]);
  });

  guard("consumerslib.js: its public types at the commit and its artifact from the build files", c => {
    const T = lay(), beta = T.reg.systems.find(e => e.slug === "system-beta");
    const ty = C.publicTypes(MAIN, T.sha, beta.paths).map(t => t.name);
    c.push(["every public top-level declaration, a fun interface, an object and a typealias among them", js(ty) === js(["Beta", "Listener", "Point", "Mode", "Registry", "Handler", "Shape"]), js(ty)]);
    c.push(["no internal or private declaration, none nested, none of a test set", !ty.some(n => ["Hidden", "Secret", "Nested", "BetaTest", "SharedTest"].includes(n)), js(ty)]);
    c.push(["each with its package and line", (C.publicTypes(MAIN, T.sha, beta.paths)[0] || {}).pkg === "io.example.acme.beta" && C.publicTypes(MAIN, T.sha, beta.paths)[0].line === 4, js(C.publicTypes(MAIN, T.sha, beta.paths)[0])]);
    const art = C.artifactOf(MAIN, T.sha, T.reg, beta);
    c.push(["the artifact: its module, group:artifact from the build files, the registry's version, its visibility", js(art) === js({ module: "system-beta", coordinates: "io.example.acme:system-beta", version: "2.1.0", unreleased: false, visibility: "internal-org" }), js(art)]);
    c.push(["a module that publishes nothing has no artifact", C.artifactOf(MAIN, T.sha, T.reg, T.reg.systems.find(e => e.slug === "system-alpha")) === null]);
    c.push(["a commit git cannot read is said, not guessed", (() => { try { C.publicTypes(MAIN, "0000000000000000000000000000000000000000", beta.paths); return false; } catch (e) { return /git cannot list/.test(e.message); } })()]);
  });

  guard("consumerslib.js: the organization's checkouts at their own default branches, git only; a private repository never named", c => {
    const T = lay(), beta = T.reg.systems.find(e => e.slug === "system-beta");
    const privates = new Set(require(FIXTURE).private || JSON.parse(rd(FIXTURE)).private);
    const b = C.consumersOf({ root: MAIN, dash: T.D, sha: T.sha, reg: T.reg, entry: beta, privates, checkouts: ORG, config: JSON.parse(rd(CONFIG)), now: Date.parse("2026-11-21T10:00:00Z") });
    c.push(["computed at the stamp's commit, from git and the checkouts; checkedAt the scan's own time", js(b.computed) === js({ sha: T.sha.slice(0, 7), from: "git and the sibling checkouts" }) && b.checkedAt === "2026-11-21T10:00:00Z", js([b.computed, b.checkedAt])]);
    c.push(["the checkouts in the list's order: the repository itself, a private one and one with no checkout left out", js(b.org.map(o => o.repo)) === js(["Gadget", "Quiet"]), js(b.org.map(o => o.repo))]);
    const g = b.org[0] || { found: [] }, q = b.org[1] || {};
    c.push(["each at its own default branch as last fetched (origin/HEAD), else its local main", g.sha === T.gsha.slice(0, 7) && q.sha === T.qsha.slice(0, 7) && Array.isArray(q.found) && q.found.length === 0, js([g.sha, q])]);
    const imp = g.found.filter(f => f.how === "import");
    c.push(["imports of its public types, an alias among them", js(imp.filter(f => f.file === "src/main/kotlin/app/App.kt").map(f => [f.line, f.type, f.pkg])) === js([[3, "Beta", "io.example.acme.beta"], [4, "Listener", "io.example.acme.beta"]]), js(imp)]);
    c.push(["an import from an older package a part apart, its package at the stamp said", imp.some(f => f.file === "src/main/kotlin/app/Old.kt" && f.type === "Beta" && f.pkg === "io.example.acme" && f.at === "io.example.acme.beta"), js(imp)]);
    c.push(["no type of the same name in a package further apart", !g.found.some(f => /Unrelated/.test(f.file)), js(g.found.map(f => f.file))]);
    c.push(["nothing from its local branch past the fetch, nothing from its working tree", !g.found.some(f => /Later|Draft/.test(f.file)), js(g.found.map(f => f.file))]);
    const ext = g.found.filter(f => f.how === "extends");
    c.push(["a class naming it as its supertype (a header over lines, a lambda's arrow in a default), with the members it overrides at its own depth", js(ext.map(f => [f.cls, f.type, f.line, f.overrides])) === js([["App", "Beta", 10, ["draw", "heard"]], ["App", "Listener", 10, ["draw", "heard"]], ["Solo", "Beta", 17, ["draw"]]]), js(ext)]);
    const dep = g.found.filter(f => f.how === "dependency");
    c.push(["the build file's line naming its coordinates, and no other artifact of the group", dep.length === 1 && dep[0].file === "build.gradle.kts" && dep[0].line === 2 && dep[0].coordinates === "io.example.acme:system-beta:2.0.0", js(dep)]);
    c.push(["a path that names a private repository cut to \"…\"; the private repository named nowhere", imp.some(f => f.file === "src/main/kotlin/…/Use.kt" && f.type === "Mode") && !/VaultKeeper|hidden-ledger/.test(js(b)), js(imp.map(f => f.file))]);
    c.push(["the C4 model's reach and the artifact beside it", b.inside.length === 2 && b.outside.length === 3 && (b.artifact || {}).coordinates === "io.example.acme:system-beta", js([b.inside.length, b.outside, b.artifact])]);
    c.push(["an outside party that is one of the organization's repositories carries its name as repo; the others none", js(b.outside.map(x => x.repo === undefined ? null : x.repo)) === js([null, null, "Gadget"]) && b.outside[2].kind === "softwareSystem", js(b.outside)]);
    c.push(["scanned: the repositories read (the private one counted) and those with no checkout here, the public ones named", js(b.scanned) === js({ read: 3, noCheckout: 1, noCheckoutPublic: ["Absent"] }), js(b.scanned)]);
    c.push(["the block is in its form", C.problems(b).length === 0, js(C.problems(b))]);
    /* a party named after a private repository: its name cut to "…", no repo */
    const PD = path.join(sc, "dash-private"); wr(path.join(PD, "workspace.dsl"), rd(path.join(T.D, "workspace.dsl")).replace(/(\n\s*repo = softwareSystem)/, '\n        vault = softwareSystem "VaultKeeper" "Stores the widgets." "External"$1').replace(/(\n\s*gadget -> repo\.beta [^\n]*)/, '$1\n        vault -> repo.beta "Stores it"'));
    const bp = C.consumersOf({ root: MAIN, dash: PD, sha: T.sha, reg: T.reg, entry: beta, privates, checkouts: ORG, config: JSON.parse(rd(CONFIG)) }), vp = bp.outside.find(x => x.rel === "Stores it") || {};
    c.push(["a party named after a private repository: its name cut to \"…\", no repo, named nowhere", vp.name === "…" && vp.repo === undefined && !/VaultKeeper/.test(js(bp)), js(vp)]);
    /* the repository form: one row per system with an artifact, a private find counted, never named */
    const rf = C.repositoryForm({ root: MAIN, dash: T.D, sha: T.sha, reg: T.reg, privates, checkouts: ORG, config: JSON.parse(rd(CONFIG)), now: Date.parse("2026-11-21T10:00:00Z") });
    c.push(["the repository form: a row for beta alone (alpha publishes nothing, gamma has no code), its finds counted with the private one, the public named", js(rf.systems) === js([{ slug: "system-beta", org: 2, repos: ["Gadget"], inside: 2, outside: 3 }]) && js(rf.scanned) === js(b.scanned) && rf.checkedAt === "2026-11-21T10:00:00Z" && C.problems(rf).length === 0 && !/VaultKeeper/.test(js(rf)), js(rf)]);
    /* the sibling folders of the main checkout, found from a worktree elsewhere */
    c.push(["the checkouts' folder from a worktree is the main checkout's", path.resolve(C.checkoutsFolder(WT)) === path.resolve(ORG), C.checkoutsFolder(WT)]);
    /* the header and supertype reader alone */
    const H = ["class GameServer @JvmOverloads constructor(", "    val n: Int,", "    private val on: (a: String, b: String) -> Unit = { _, _ -> },", ") : Base(), Other<T, U> by x {", "}"];
    const h = C.headerAt(H, 0), sup = C.supersOf(h.head, "GameServer");
    c.push(["supertypes past a primary constructor with a lambda default, a generic and a delegation", js(sup.map(s => s.name)) === js(["Base", "Other"]) && h.body === 3, js([sup, h.body])]);
  });

  guard("consumerslib.js problems(): the block's form; stamp() keeps a reading's time, never throws", c => {
    const T = lay(), beta = T.reg.systems.find(e => e.slug === "system-beta");
    const CT = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.consumers.json"))), ex = CT.example, rex = CT.repositoryExample;
    c.push(["the contract's two examples are in their forms", C.problems(ex).length === 0 && C.problems(rex).length === 0, js([C.problems(ex), C.problems(rex)])]);
    const patch = fs.existsSync(sk("verify/fixtures/prp-patches/c6-gen.json")) ? JSON.parse(rd(sk("verify/fixtures/prp-patches/c6-gen.json"))) : { set: [] };
    const pv = f => (patch.set.find(x => x.file + (x.block ? "#" + x.block : "") === f) || {}).value;
    c.push(["the fixture patch: the system template's sample (its state block and state.json alike) and the repository sample's form, each in its form", patch.set.length === 3 && patch.set.every(x => x.path === "consumers" && C.problems(x.value).length === 0) && js(pv("templates/state/system.html#state")) === js(pv("templates/state/state.json")) && Array.isArray((pv("templates/state/supersystem.html#state") || {}).systems), js(patch.set.map(x => [x.file, C.problems(x.value)]))]);
    const bad = (what, f, base) => { const b = JSON.parse(js(base || ex)); f(b); return [what, C.problems(b).length > 0, js(C.problems(b))]; };
    c.push(bad("scanned left out", b => { delete b.scanned; }));
    c.push(bad("more public names with no checkout than repositories with none", b => { b.scanned.noCheckout = 0; }));
    c.push(bad("repo on a person", b => { b.outside[0].repo = "ExampleConsumer"; }));
    c.push(bad("the repository form: more names than repositories with a find", b => { b.systems[1].repos = ["ExampleConsumer"]; }, rex));
    c.push(bad("the repository form: a count that is no count", b => { b.systems[0].inside = -1; }, rex));
    c.push(bad("the repository form holding a system's field", b => { b.org = []; }, rex));
    c.push(bad("computed without a sha", b => { delete b.computed.sha; }));
    c.push(bad("checkedAt not a time", b => { b.checkedAt = "yesterday"; }));
    c.push(bad("an inside entry's status not built or planned", b => { b.inside[0].status = "maybe"; }));
    c.push(bad("the artifact's visibility not public, internal-org or internal-repo", b => { b.artifact.visibility = "everyone"; }));
    c.push(bad("an org entry's sha not a commit", b => { b.org[0].sha = "zzz"; }));
    c.push(bad("a found entry of no known kind", b => { b.org[0].found = [{ how: "guess", file: "a.kt", line: 1 }]; }));
    c.push(bad("an outside entry of no known kind", b => { b.outside[0].kind = "robot"; }));
    c.push(["null is no block (left out where nothing was recorded)", C.problems(null).length === 1, js(C.problems(null))]);
    const privates = new Set(JSON.parse(rd(FIXTURE)).private), o = { root: MAIN, dash: T.D, sha: T.sha, reg: T.reg, entry: beta, privates, checkouts: ORG, config: JSON.parse(rd(CONFIG)) };
    const s1 = C.stamp({ ...o, now: Date.parse("2026-11-21T10:00:00Z") }), s2 = C.stamp({ ...o, now: Date.parse("2026-11-21T12:00:00Z"), old: s1.block });
    c.push(["the same reading again keeps its checkedAt", s1.block && s2.block && s2.block.checkedAt === "2026-11-21T10:00:00Z", js([s1.block && s1.block.checkedAt, s2.block && s2.block.checkedAt])]);
    const s3 = C.stamp({ ...o, now: Date.parse("2026-11-21T12:00:00Z"), old: { ...s1.block, org: [] } });
    c.push(["a different reading takes the new time", s3.block && s3.block.checkedAt === "2026-11-21T12:00:00Z", js(s3.block && s3.block.checkedAt)]);
    const s4 = C.stamp({ ...o, sha: "0000000000000000000000000000000000000000" });
    c.push(["one that cannot be read: no block, a note, no throw", s4.block === null && s4.notes.length === 1 && /^consumers not recorded \(/.test(s4.notes[0]), js(s4)]);
    const sr = C.stamp({ ...o, entry: T.reg.systems.find(e => e.kind === "repo") });
    c.push(["the repository's own entry takes the repository form", sr.block && Array.isArray(sr.block.systems) && sr.notes.length === 0, js(sr)]);
    c.push(["an entry of no known kind has none", js(C.stamp({ ...o, entry: { slug: "x", kind: "other" } })) === js({ block: null, notes: [] })]);
  });

  guard("apply-state.js writes it at the stamp from a worktree; the same stamp twice writes nothing; check-board.js checks its form", c => {
    const T = lay(), head = (git(WT, "rev-parse", "HEAD").stdout || "").trim();
    const env = { ...baseEnv, DASHBOARDS_REPOSITORIES: CONFIG };
    let n = 0;
    const apply = (e, facts) => { const f = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "state-boards", github: "acme/widgets", issue: 9, branch: "feat/9-next-part", folder: "docs/plans/9-next-part", facts: { at: "2026-10-25T12:00:00Z", sha: head, title: "Next part", ...facts } }));
      const r = run(AS, ["--event", f, "--worktree", WT, "--json"], e); let s; try { s = JSON.parse((r.stdout || "").trim().split(/\r?\n/).pop()); } catch (x) { s = { result: "unparsed", error: (r.stdout || "") + (r.stderr || "") }; } s.status = r.status; return s; };
    const B = path.join(WT, "docs", "dashboards", "system-beta"), stOf = () => JSON.parse(rd(path.join(B, "state.json")));
    const s1 = apply(env), st = stOf(), k = st.consumers || {};
    c.push(["stamped: the beta board's state holds the block, read at the stamp's commit", s1.status === 0 && (k.computed || {}).sha === head.slice(0, 7) && C.problems(k).length === 0, js([s1.status, s1.result, s1.error, s1.check, k.computed])]);
    c.push(["…with the C4 model's reach, its artifact and the consumer beside the main checkout (not beside the worktree)", js((k.inside || []).map(x => x.slug)) === js(["system-alpha", "system-gamma"]) && (k.artifact || {}).coordinates === "io.example.acme:system-beta" && js((k.org || []).map(o => o.repo)) === js(["Gadget", "Quiet"]) && (k.org || [])[0].found.some(f => f.how === "extends" && f.cls === "App"), js([k.inside, k.artifact, (k.org || []).map(o => [o.repo, o.found.length])])]);
    c.push(["…the private repository named nowhere on the board", !/VaultKeeper|hidden-ledger/.test(rd(path.join(B, "state.json")) + rd(path.join(B, "index.html"))), "state.json and index.html"]);
    c.push(["…embedded as written", L.blockText(rd(path.join(B, "index.html")), "state") === L.norm(rd(path.join(B, "state.json"))).trim(), "state block = state.json"]);
    const RD = path.join(WT, "docs", "dashboards"), rk = JSON.parse(rd(path.join(RD, "state.json"))).consumers || {};
    c.push(["…the repository state board takes the repository form: beta's row, its finds counted with the private one, the public named", js(rk.systems) === js([{ slug: "system-beta", org: 2, repos: ["Gadget"], inside: 2, outside: 3 }]) && js(rk.scanned) === js({ read: 3, noCheckout: 1, noCheckoutPublic: ["Absent"] }) && C.problems(rk).length === 0 && !/VaultKeeper/.test(rd(path.join(RD, "state.json"))), js(rk)]);
    const s2 = apply(env), st2 = stOf(), rk2 = JSON.parse(rd(path.join(RD, "state.json"))).consumers || {};
    c.push(["the same stamp twice writes nothing: both checkedAt kept", s2.status === 0 && s2.result === "duplicate" && st2.consumers && st2.consumers.checkedAt === k.checkedAt && rk2.checkedAt === rk.checkedAt, js([s2.status, s2.result, s2.wrote, st2.consumers && st2.consumers.checkedAt, k.checkedAt])]);
    const ck = (p) => run(CB, [p || path.join(B, "index.html"), "--auto", "--no-browser"], baseEnv);
    const r0 = ck();
    c.push(["check-board.js passes it and notes when and from what it was read", r0.status === 0 && /CHECK state: consumers read at \S+ \(git and the sibling checkouts\): 2 in the repository, 1 of 2 checkouts reaching it, 3 outside; 3 repositories read, 1 with no checkout here/.test(r0.stdout), (r0.stdout || "").split(/\r?\n/).filter(l => /consumers|FAIL|INVALID/.test(l)).join(" | ")]);
    const rr0 = ck(path.join(RD, "index.html"));
    c.push(["…and the repository form on the repository state board", rr0.status === 0 && /CHECK state: consumers read at \S+ \(git and the sibling checkouts\): 1 systems with an artifact, 1 reached in the organization; 3 repositories read, 1 with no checkout here/.test(rr0.stdout), (rr0.stdout || "").split(/\r?\n/).filter(l => /consumers|FAIL|INVALID/.test(l)).join(" | ")]);
    /* an unreadable list of repositories: nothing recorded, a note, the stamp goes on */
    const s3 = apply({ ...baseEnv, DASHBOARDS_REPOSITORIES: path.join(sc, "no-such-list.json") }, { at: "2026-10-26T12:00:00Z" }), st3 = stOf();
    c.push(["a reading that fails records nothing, says why in a note, and the stamp goes on", s3.status === 0 && st3.consumers === undefined && JSON.parse(rd(path.join(RD, "state.json"))).consumers === undefined && (s3.notes || []).some(x => /system-beta\/index\.html: consumers not recorded \(/.test(x)) && (s3.notes || []).some(x => /dashboards\/index\.html: consumers not recorded \(/.test(x)), js([s3.status, s3.result, s3.error, s3.notes])]);
    const r1 = ck();
    c.push(["check-board.js notes a board whose consumers were not recorded, and passes it", r1.status === 0 && /CHECK state: consumers not recorded/.test(r1.stdout), (r1.stdout || "").split(/\r?\n/).filter(l => /consumers/.test(l)).join(" | ")]);
    /* a system's form on the repository state board fails it */
    const rs = JSON.parse(rd(path.join(RD, "state.json"))), rbt = L.stateText({ ...rs, consumers: st2.consumers });
    wr(path.join(RD, "state.json"), rbt); wr(path.join(RD, "index.html"), L.embedInto(rd(path.join(RD, "index.html")), "state", rbt));
    const rr1 = ck(path.join(RD, "index.html"));
    c.push(["check-board.js fails a system's form on the repository state board", rr1.status !== 0 && /CHECK STATE CONSUMERS INVALID: the system's form on the repository state board/.test(rr1.stdout), (rr1.stdout || "").split(/\r?\n/).filter(l => /CONSUMERS/.test(l)).join(" | ")]);
    /* a malformed block fails the board */
    const bad = { ...st2, consumers: { ...st2.consumers, org: [{ repo: "Gadget", sha: "zzz", found: [] }] } }, bt = L.stateText(bad);
    wr(path.join(B, "state.json"), bt); wr(path.join(B, "index.html"), L.embedInto(rd(path.join(B, "index.html")), "state", bt));
    const r2 = ck();
    c.push(["check-board.js fails a malformed block: STATE CONSUMERS INVALID, the field named", r2.status !== 0 && /CHECK STATE CONSUMERS INVALID: consumers\.org\[0\] is not \{repo, sha, found\}/.test(r2.stdout), (r2.stdout || "").split(/\r?\n/).filter(l => /CONSUMERS/.test(l)).join(" | ")]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-c6-gen");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/state/system.html", "templates/state/supersystem.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
