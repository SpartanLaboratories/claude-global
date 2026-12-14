// The cases of the figures at a stamp and, apart, their stamp history (system/scripts/figureslib.js; state.json figures and figureStamps;
// the display build's a4-gen), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-a4-gen.js [--out <dir>].
// 1. Kotlin read without a compiler: the top-level declarations (visibility, kind, modifiers, an actual one left out, annotations over
//    lines, a brace in a KDoc or a string counting for nothing), what is a type and what a seam, the tests of a test file (a backticked name
//    holding an apostrophe, a brace or "@Test", a commented or quoted @Test, @TestFactory, a qualified @Test, a nested class's test counted
//    to its top-level class; a backticked name read as surfacelib.js reads it, in source too), raw lines with and without a last newline.
// 2. The figures at a commit, read with git from a stand-in repository the case makes under its scratch: a system board, a part with a
//    board of its own (its files its own by the longest matching path, its tests null where its paths cover none), the supersystem board's
//    sums, the repository state board's form (each system side by side), an included build left out, a system with no Kotlin recording
//    none, the module's dump through dumplib.js; the same counts as a surface read at the same commit, and a disagreement said; git that
//    cannot read the commit, and a dump that does not parse, throw.
// 3. The stamp history: seeded from figures read at their own stamp, a point at this commit replaced, a stamp of the same branch
//    superseded, the history kept with no point when no figures were read; the state.json HEAD commits.
// 4. apply-state.js at the stamp: figures and a first point written and embedded (system and supersystem boards; on the repository state
//    board the repository form, each system side by side, and no history), every point carrying all five figures, the same request twice a
//    duplicate, a later stamp adding its point on the committed history, a rebuild of the same
//    branch replacing its own committed stamp, a dump that does not parse: nothing recorded, the older figures dropped, the history kept
//    with no point, a warning, the stamp goes on.
// 5. check-board.js: each block's form (a malformed one fails, STATE INVALID; a point missing a figure; the repository form on a system
//    board, a board's form on the repository state board), figures read at another commit (FIGURES STALE) and a history whose last point
//    is not the stamp (FIGURE STAMPS BEHIND) warned on.
// The repository and its code are invented for the cases. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpA4Gen(X) {
  const sk = (X && X.sk) || (p => path.join(path.resolve(__dirname, ".."), ...p.split("/")));
  const out = (X && X.out) || require("os").tmpdir(), targets = (X && X.targets) || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const FL = require(sk("system/scripts/figureslib.js")), L = require(sk("system/scripts/statelib.js"));
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const env = { ...process.env, DASHBOARDS_VERIFY: "1", DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_PRIVATES: process.env.DASHBOARDS_PRIVATES || sk("verify/fixtures/private-repositories.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env, timeout: 100000 });
  const STATE = sk("system/scripts/apply-state.js"), CB = sk("system/scripts/check-board.js");
  const sc = path.join(out, "prp-a4-gen"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const lines = t => t === "" ? 0 : t.split("\n").length - (t.endsWith("\n") ? 1 : 0);

  /* the stand-in repository's code */
  const GAUGE = [
    "package org.acme.alpha",
    "",
    "/**",
    " * A gauge. { a brace in a KDoc counts for nothing",
    " */",
    "@SubclassOptInRequired(",
    "    AlphaApi::class",
    ")",
    "public interface Gauge {",
    "    public fun read(): Int",
    "    public class Fixed : Gauge { override fun read(): Int = 1 }",
    "}",
    "",
    "public abstract class Filter { public abstract fun apply(x: Int): Int }",
    "public open class Base",
    "public sealed class Shape",
    "public sealed interface Mode",
    "public data class Point(val x: Int)",
    "public enum class Colour { RED }",
    "public object Registry { val label = \"} not a brace\" }",
    "public fun interface Listener { fun on(x: Int) }",
    "@RequiresOptIn",
    "public annotation class AlphaApi",
    "public typealias Count = Int",
    "public fun meterOf(): Int = 1",
    "public val version: String = \"1\"",
    "internal class Hidden",
    "private class Secret",
    "class Plain",
    "",
  ].join("\n");
  const GAUGE_TEST = [
    "package org.acme.alpha",
    "",
    "import kotlin.test.Test",
    "",
    "class GaugeTest {",
    "    @Test",
    "    fun `reads the caller's value`() { val x = 1 }",
    "    // @Test fun commented() {}",
    "    @kotlin.test.Test fun qualified() {}",
    "    @TestFactory fun factory() = listOf<Int>()",
    "    @Nested inner class More { @Test fun inner() {} }",
    "    val s = \"@Test in a string\"",
    "}",
    "",
    "class Helper { fun h() {} }",
    "",
  ].join("\n");
  const DUMP = [
    "public abstract interface class org/acme/alpha/Gauge {",
    "\tpublic abstract fun read ()I",
    "}",
    "",
    "public final class org/acme/alpha/Gauge$Fixed : org/acme/alpha/Gauge {",
    "\tpublic fun <init> ()V",
    "\tpublic fun read ()I",
    "}",
    "",
  ].join("\n");
  const SRC = {
    "settings.gradle.kts": "rootProject.name = \"stand-in\"\ninclude(\":alpha\")\n",
    "build.gradle.kts": "// the root build\n",
    "alpha/build.gradle.kts": "plugins { kotlin(\"multiplatform\") }\n",
    "alpha/api/alpha.api": DUMP,
    "alpha/src/main/kotlin/org/acme/alpha/Gauge.kt": GAUGE,
    "alpha/src/commonMain/kotlin/org/acme/alpha/Clock.kt": "package org.acme.alpha\n\npublic expect class Clock",
    "alpha/src/jvmMain/kotlin/org/acme/alpha/Clock.jvm.kt": "package org.acme.alpha\n\npublic actual class Clock\n",
    "alpha/src/testFixtures/kotlin/org/acme/alpha/FakeGauge.kt": "package org.acme.alpha\n\npublic open class FakeGauge : Gauge { override fun read(): Int = 2 }\n",
    "alpha/src/main/kotlin/org/acme/beta/Relay.kt": "package org.acme.beta\n\npublic interface Relay\ninternal object RelayCache\n",
    "alpha/src/test/kotlin/org/acme/alpha/GaugeTest.kt": GAUGE_TEST,
    "alpha/src/jvmTest/kotlin/org/acme/alpha/ClockTest.kt": "package org.acme.alpha\n\nclass ClockTest { @Test fun ticks() {} }\n",
    "tools/README.md": "Tools with no Kotlin.\n",
    "build-logic/settings.gradle.kts": "rootProject.name = \"build-logic\"\n",
    "build-logic/build.gradle.kts": "plugins { `kotlin-dsl` }\n",
    "build-logic/src/main/kotlin/Conv.kt": "public class Conv\n",
  };
  const ALPHA_SRC = ["alpha/src/main/kotlin/org/acme/alpha/Gauge.kt", "alpha/src/commonMain/kotlin/org/acme/alpha/Clock.kt", "alpha/src/jvmMain/kotlin/org/acme/alpha/Clock.jvm.kt", "alpha/src/testFixtures/kotlin/org/acme/alpha/FakeGauge.kt"];
  const regBase = () => ({ repo: "acme/stand-in", updated: "2026-11-01", systems: [
    { slug: "repo", name: "stand-in", kind: "repo", parent: null, status: "built", function: "The stand-in.", paths: ["."], version: null, asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 1, sha: "sha" }, board: "index.html", dsl: "workspace.dsl" },
    { slug: "grp", name: "grp", kind: "supersystem", parent: null, status: "built", visibility: "public", function: "The group.", paths: [], version: null, asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 1, sha: "sha" }, board: "grp/index.html", dsl: "grp/workspace.dsl" },
    { slug: "system-alpha", name: "system-alpha", kind: "system", parent: "grp", core: true, status: "built", function: "Alpha.", paths: ["alpha/"], version: "1.0.0", asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 0, sha: "sha" }, board: "system-alpha/index.html", dsl: "system-alpha/workspace.dsl" },
    { slug: "system-beta", name: "system-beta", kind: "system", parent: "grp", core: true, status: "built", function: "Beta.", paths: ["alpha/src/main/kotlin/org/acme/beta/"], version: "1.0.0", asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 0, sha: "sha" }, board: "system-beta/index.html", dsl: "system-beta/workspace.dsl" },
    { slug: "system-tools", name: "system-tools", kind: "system", parent: "grp", core: false, status: "built", function: "Tools.", paths: ["tools/", "build-logic/"], version: null, board: null },
    /* the templates' sample parts name a planned system-gamma */
    { slug: "system-gamma", name: "system-gamma", kind: "system", parent: null, status: "planned", visibility: "internal-repo", function: "What it will do.", paths: [], plannedBy: { issue: 0, architecture: "docs/plans/N-slug/architecture.md" }, c4: { "workspace.dsl": "repo.gamma" } },
  ] });
  const repo = path.join(sc, "stand-in");

  /* 1. Kotlin read without a compiler */
  guard("figureslib.js: Kotlin read without a compiler (top-level declarations, types and seams, a test file's tests, raw lines)", c => {
    const d = FL.topDeclarations(GAUGE), by = n => d.find(x => x.name === n);
    const types = d.filter(x => FL.TYPE_KINDS.includes(x.kind));
    c.push(["every top-level type with its kind (an annotation class, an enum, a fun interface), the gate's annotations over three lines and a brace in a KDoc or a string skipped", js(types.map(x => [x.name, x.kind])) === js([["Gauge", "interface"], ["Filter", "class"], ["Base", "class"], ["Shape", "class"], ["Mode", "interface"], ["Point", "class"], ["Colour", "enum"], ["Registry", "object"], ["Listener", "fun interface"], ["AlphaApi", "annotation"], ["Hidden", "class"], ["Secret", "class"], ["Plain", "class"]]), js(types.map(x => [x.name, x.kind]))]);
    c.push(["…its line after its annotations, its visibility (none is public, as Kotlin has it) and modifiers", by("Gauge").line === 9 && by("Plain").pub === true && by("Hidden").pub === false && by("Secret").vis === "private" && by("Filter").mods === "abstract" && by("Shape").mods === "sealed", js([by("Gauge"), by("Plain"), by("Secret")])]);
    c.push(["a typealias, a function and a property are declarations, no type", d.some(x => x.kind === "typealias") && d.some(x => x.kind === "fun") && d.some(x => x.kind === "val") && !FL.TYPE_KINDS.includes("typealias"), js(d.map(x => x.kind))]);
    c.push(["an actual declaration is left out (its expect one counts)", FL.topDeclarations("public actual class Clock\n").length === 0 && FL.topDeclarations("public expect class Clock").length === 1]);
    const seams = types.filter(x => x.pub && FL.isSeamKind(x.kind, x.mods)).map(x => x.name);
    c.push(["seams: interfaces (a fun interface among them) and abstract or open classes, none sealed", js(seams) === js(["Gauge", "Filter", "Base", "Listener"]), js(seams)]);
    const t = FL.testsIn(GAUGE_TEST);
    c.push(["a test file: @Test inside a body, plain or qualified, a nested class's counted to its top-level class; a backticked name's apostrophe swallows no brace; a commented or quoted @Test and @TestFactory are none", t.tests === 3 && t.classes === 1, js(t)]);
    c.push(["one line holding a class and its test", js(FL.testsIn("class A { @Test fun a() {} }\nclass B { @Test fun b() {} }")) === js({ tests: 2, classes: 2 })]);
    c.push(["a backticked name is a name: an \"@Test\" in its words, a brace and a parenthesis in it count for nothing", js(FL.testsIn("class C {\n    @Test fun `the @Test word { and (a brace`() {}\n    @Test fun `it's fine`() {}\n}\nclass D { @Test fun d() {} }\n")) === js({ tests: 3, classes: 2 }), js(FL.testsIn("class C {\n    @Test fun `the @Test word { and (a brace`() {}\n    @Test fun `it's fine`() {}\n}\nclass D { @Test fun d() {} }\n"))]);
    const aliased = "import org.junit.jupiter.api.Test as JUnitTest\nimport kotlin.test.assertTrue\n\nclass E {\n    @JUnitTest fun e() {}\n    @JUnitTestFactory fun f() {}\n}\nclass F { @JUnitTest fun g() {} }\n";
    c.push(["a Test imported under another name (\"import …Test as JUnitTest\") counts by that name; a longer name that starts with it is none", js(FL.testsIn(aliased)) === js({ tests: 2, classes: 2 }), js(FL.testsIn(aliased))]);
    c.push(["…as in the source: a top-level class after a backticked function holding a brace stays top-level; a backtick with none to close it on its line is an ordinary character", js(FL.topDeclarations("public fun `a { b`() = 1\npublic class After\nval x = 1 // `\npublic class Last\n").filter(x => FL.TYPE_KINDS.includes(x.kind)).map(x => x.name)) === js(["After", "Last"])]);
    c.push(["raw lines: blank lines included, a last line with no newline counted, an empty file none", FL.rawLines("a\n\nb\n") === 3 && FL.rawLines("a\n\nb") === 3 && FL.rawLines("") === 0 && FL.rawLines("\n") === 1]);
  });

  /* 2. The figures at a commit */
  let sha1 = null, sha2 = null;
  guard("figureslib.js: the figures at a commit, read with git from a stand-in repository (the registry passed)", c => {
    if (git(sc, "init", "-q", "-b", "master", repo).status !== 0) { c.push(["git is available", false, "git init failed"]); return; }
    Object.entries(SRC).forEach(([f, t]) => wr(path.join(repo, ...f.split("/")), t));
    git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "the code"); sha1 = (git(repo, "rev-parse", "HEAD").stdout || "").trim();
    c.push(["the stand-in repository is committed", /^[0-9a-f]{40}$/.test(sha1), sha1]);
    const reg = regBase(), A = FL.computeFigures({ root: repo, sha: sha1, reg, slug: "system-alpha" }), a = A && A.figures;
    const srcLines = ALPHA_SRC.reduce((n, f) => n + lines(SRC[f]), 0);
    c.push(["a system board's figures in their form, read at the commit with git", !!a && FL.figuresProblems(a).length === 0 && js(a.computed) === js({ sha: sha1.slice(0, 7), from: "git" }), js(a && [a.computed, FL.figuresProblems(a)])]);
    c.push(["source: the Kotlin files of its main and test-fixture sets (common, jvm, test fixtures), raw lines; the part's file left to the part, an included build's left out", !!a && a.source.files === 4 && a.source.lines === srcLines, js(a && a.source) + " want " + srcLines]);
    c.push(["types: public 13 (the test fixture's and the expect one among them), internal 2 (internal and private)", !!a && js(a.types) === js({ public: 13, internal: 2 }), js(a && a.types)]);
    c.push(["seams: 4 (the test fixture's open class is none)", !!a && a.seams === 4, js(a && a.seams)]);
    c.push(["dump: the module's, raw lines blank lines included, its classes and members (dumplib.js)", !!a && js(a.dump) === js({ lines: 8, classes: 2, members: 3 }), js(a && a.dump)]);
    c.push(["tests: its paths cover the test sets (test, jvmTest): 4 tests in 2 classes", !!a && js(a.tests) === js({ classes: 2, tests: 4 }), js(a && a.tests)]);
    const b = FL.figuresFor({ root: repo, sha: sha1, reg, slug: "system-beta" });
    c.push(["a part with a board of its own: its file by the longest matching path; its paths cover no test file, so no tests (null); its module's dump", !!b && js([b.source.files, b.types, b.seams, b.tests, b.dump]) === js([1, { public: 1, internal: 1 }, 1, null, { lines: 8, classes: 2, members: 3 }]), js(b)]);
    const g = FL.figuresFor({ root: repo, sha: sha1, reg, slug: "grp" });
    c.push(["the supersystem board: the sums of every system under it, the module's dump once", !!g && js([g.source.files, g.types, g.seams, g.dump, g.tests]) === js([5, { public: 14, internal: 3 }, 5, { lines: 8, classes: 2, members: 3 }, { classes: 2, tests: 4 }]), js(g)]);
    c.push(["a system with no Kotlin under its paths (its build logic an included build) records none", FL.figuresFor({ root: repo, sha: sha1, reg, slug: "system-tools" }) === null]);
    const r = FL.figuresFor({ root: repo, sha: sha1, reg, slug: "repo" });
    c.push(["the repository's: every system", !!r && r.source.files === 5 && r.types.public === 14]);
    const RF = FL.repositoryFigures(FL.computeFigures({ root: repo, sha: sha1, reg, slug: "repo" }));
    c.push(["the repository state board's form: each system that holds Kotlin side by side, in the registry's order, its own five figures (a part's dump its module's, its tests null), in its form", !!RF && FL.isRepositoryForm(RF) && FL.figuresProblems(RF).length === 0 && js(RF.systems.map(x => [x.slug, x.source.files, x.types, x.seams, x.dump, x.tests])) === js([["system-alpha", 4, { public: 13, internal: 2 }, 4, { lines: 8, classes: 2, members: 3 }, { classes: 2, tests: 4 }], ["system-beta", 1, { public: 1, internal: 1 }, 1, { lines: 8, classes: 2, members: 3 }, null]]), js(RF)]);
    c.push(["…each system's figures sum to the board's, but the dump, which they share", !!RF && !!r && RF.systems.reduce((n, x) => n + x.source.lines, 0) === r.source.lines && RF.systems.reduce((n, x) => n + x.types.internal, 0) === r.types.internal]);
    c.push(["…a system board's form is no repository form, and a repository form with a board's figure beside its systems is not in its form", !FL.isRepositoryForm(a) && FL.figuresProblems({ ...RF, seams: 1 }).some(p => /figures\.seams is a board's figure beside the systems list/.test(p)) && FL.figuresProblems({ ...RF, systems: [RF.systems[0], RF.systems[0]] }).some(p => /a system once/.test(p))]);
    /* the public surface read at the same commit: its classifiers and seams of the systems it holds */
    const decls = FL.topDeclarations(GAUGE).filter(x => x.pub && x.kind !== "typealias").map(x => ({ name: x.name, kind: x.kind, mods: x.mods, system: "system-alpha", file: "alpha/src/main/kotlin/org/acme/alpha/Gauge.kt" }));
    const surface = { computed: { sha: sha1.slice(0, 7), from: "git" }, types: [...decls, { name: "Clock", kind: "class", mods: "expect", system: "system-alpha", file: ALPHA_SRC[1] }, { name: "FakeGauge", kind: "class", mods: "open", system: "system-alpha", file: ALPHA_SRC[3] }] };
    c.push(["the same public types and seams as a surface read at the same commit (its functions and properties no types)", FL.disagreements(A, surface).length === 0, js(FL.disagreements(A, surface))]);
    const off = copy(surface); off.types.push({ name: "Extra", kind: "interface", mods: "", system: "system-alpha", file: ALPHA_SRC[0] });
    c.push(["…and where they would differ, it says so for each", js(FL.disagreements(A, off)) === js(["public top-level types of system-alpha: the figures count 13, the surface 14", "seams of system-alpha: the figures count 4, the surface 5"]), js(FL.disagreements(A, off))]);
    c.push(["…a surface read at another commit is not compared", FL.disagreements(A, { ...off, computed: { sha: "0000000", from: "git" } }).length === 0]);
    let e1 = null; try { FL.computeFigures({ root: repo, sha: "0123456789abcdef0123456789abcdef01234567", reg, slug: "system-alpha" }); } catch (x) { e1 = x.message; }
    c.push(["a commit git cannot read throws, saying so", /git ls-tree failed/.test(e1 || ""), e1]);
    let e2 = null; try { FL.computeFigures({ root: repo, sha: sha1, reg, slug: "system-alpha", git: () => { throw new Error("git cannot be run (ENOENT)"); } }); } catch (x) { e2 = x.message; }
    c.push(["git that cannot be run throws, saying so", /cannot be run/.test(e2 || ""), e2]);
    wr(path.join(repo, "alpha", "api", "alpha.api"), "this is no dump\nat all\n");
    git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "a broken dump"); sha2 = (git(repo, "rev-parse", "HEAD").stdout || "").trim();
    let e3 = null; try { FL.computeFigures({ root: repo, sha: sha2, reg, slug: "system-alpha" }); } catch (x) { e3 = x.message; }
    c.push(["a dump that does not parse throws, naming it", /alpha\/api\/alpha\.api does not parse/.test(e3 || ""), e3]);
    c.push(["the same commit read again gives the same figures", js(FL.figuresFor({ root: repo, sha: sha1, reg, slug: "system-alpha" })) === js(a)]);
    wr(path.join(repo, "alpha", "api", "alpha.api"), DUMP); git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "the dump again");
  });

  /* 3. The stamp history */
  guard("figureslib.js: the stamp history (seeded, replaced, superseded, kept) and the committed state.json", c => {
    const f = (n, sha) => ({ computed: { sha, from: "git" }, source: { files: n, lines: n * 10 }, types: { public: n, internal: 1 }, seams: 1, dump: null, tests: null });
    const A1 = { ref: "feat/1", sha: "aaaaaaa", date: "2026-11-01T00:00:00Z" }, A2 = { ref: "feat/2", sha: "bbbbbbb", date: "2026-11-02T00:00:00Z" }, A3 = { ref: "feat/2", sha: "ccccccc", date: "2026-11-03T00:00:00Z" };
    const h0 = FL.stampHistory({ base: null, figures: f(1, "aaaaaaa"), asIs: A1 });
    c.push(["no history before: this stamp's point alone, the figures with its commit and date", js(h0) === js([{ sha: "aaaaaaa", date: A1.date, source: { files: 1, lines: 10 }, types: { public: 1, internal: 1 }, seams: 1, dump: null, tests: null }]) && FL.figureStampsProblems(h0).length === 0, js(h0)]);
    const h1 = FL.stampHistory({ base: { asIs: A1, figures: f(1, "aaaaaaa") }, figures: f(2, "bbbbbbb"), asIs: A2 });
    c.push(["figures with no history: seeded with a point at their own stamp, this one after it", js(h1.map(p => p.sha)) === js(["aaaaaaa", "bbbbbbb"]), js(h1.map(p => p.sha))]);
    c.push(["…figures read at another commit than their stamp seed none", js(FL.stampHistory({ base: { asIs: A1, figures: f(1, "9999999") }, figures: f(2, "bbbbbbb"), asIs: A2 }).map(p => p.sha)) === js(["bbbbbbb"])]);
    c.push(["a point at this stamp's commit is replaced, never repeated", js(FL.stampHistory({ base: { asIs: A2, figureStamps: h1 }, figures: f(3, "bbbbbbb"), asIs: A2 }).map(p => [p.sha, p.source.files])) === js([["aaaaaaa", 1], ["bbbbbbb", 3]])]);
    const h3 = FL.stampHistory({ base: { asIs: A2, figureStamps: h1 }, figures: f(3, "ccccccc"), asIs: A3, supersede: true });
    c.push(["superseded: a committed stamp of the same branch gives way to this one", js(h3.map(p => p.sha)) === js(["aaaaaaa", "ccccccc"]), js(h3.map(p => p.sha))]);
    c.push(["no figures read: the history stands as recorded, with no point for this stamp", js(FL.stampHistory({ base: { asIs: A2, figureStamps: h1 }, figures: null, asIs: A3 }).map(p => p.sha)) === js(["aaaaaaa", "bbbbbbb"])]);
    c.push(["a malformed history is not built on", js(FL.stampHistory({ base: { asIs: A2, figureStamps: [{ sha: 1 }] }, figures: f(3, "ccccccc"), asIs: A3 }).map(p => p.sha)) === js(["ccccccc"])]);
    const cs = FL.committedState({ root: repo, rel: "alpha/build.gradle.kts" }), none = FL.committedState({ root: repo, rel: "docs/dashboards/nothing/state.json" });
    c.push(["the committed state.json: none, and why, where HEAD holds none or it is no JSON object", cs.state === null && /does not parse/.test(cs.why) && none.state === null && /HEAD holds no/.test(none.why), js([cs.why, none.why])]);
  });

  /* 4. apply-state.js at the stamp */
  const dash = path.join(repo, "docs", "dashboards"), alphaBoard = path.join(dash, "system-alpha", "index.html"), betaBoard = path.join(dash, "system-beta", "index.html"), grpBoard = path.join(dash, "grp", "index.html"), repoBoard = path.join(dash, "index.html");
  const stOf = f => JSON.parse(rd(path.join(path.dirname(f), "state.json")));
  const ap = (name, facts, branch) => { const rq = wr(path.join(sc, `req-${name}.json`), js({ action: "state-boards", github: "acme/stand-in", issue: 7, branch: branch || "feat/7", facts: { at: "2026-11-21T12:00:00Z", document: true, systems: ["system-alpha", "system-beta"], ...facts } }));
    const a = run(STATE, ["--event", rq, "--worktree", repo, "--json"]); let S = {}; try { S = JSON.parse(a.stdout); } catch (e) { S = { parseError: (a.stdout || a.stderr || "").slice(0, 400) }; } return { a, S }; };
  const commitAll = (m) => { git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", m); return (git(repo, "rev-parse", "HEAD").stdout || "").trim(); };
  let s4 = null;
  guard("apply-state.js: the figures and their stamp history written into state.json at the stamp; nothing recorded, and the stamp going on, when they cannot be read", c => {
    if (!sha1) { c.push(["the stand-in repository from the group before", false, "not made"]); return; }
    const reg = regBase();
    wr(path.join(dash, "systems.json"), JSON.stringify(reg, null, 2) + "\n");
    const sys = slug => ({ slug, version: "1.0.0", asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 0, sha: "sha" }, written: { sha: "sha" } });
    wr(alphaBoard, L.embedInto(L.norm(rd(tp("templates/state/system.html"))), "state", L.stateText(sys("system-alpha"))));
    wr(betaBoard, L.embedInto(L.norm(rd(tp("templates/state/system.html"))), "state", L.stateText(sys("system-beta"))));
    const sup = slug => ({ slug, version: null, asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 1, sha: "sha" }, written: { sha: "sha" } });
    wr(grpBoard, L.embedInto(L.embedInto(L.norm(rd(tp("templates/state/supersystem.html"))), "state", L.stateText(sup("grp"))), "systems", JSON.stringify(reg, null, 2)));
    wr(repoBoard, L.embedInto(L.embedInto(L.norm(rd(tp("templates/state/supersystem.html"))), "state", L.stateText(sup("repo"))), "systems", JSON.stringify(reg, null, 2)));
    const c1 = commitAll("the boards");
    const s1 = ap("first", { sha: c1 });
    const A = stOf(alphaBoard), B = stOf(betaBoard), G = stOf(grpBoard), RS = stOf(repoBoard);
    c.push(["applied (exit 0), the check passing on every board written", s1.a.status === 0 && s1.S.result === "ok" && /^pass/.test(s1.S.check || ""), js([s1.a.status, s1.S.result, s1.S.check, s1.S.error, s1.S.notes])]);
    c.push(["the system board's state.json holds its figures, read at the stamped commit, in their form", !!A.figures && A.figures.computed.sha === c1.slice(0, 7) && A.figures.source.files === 4 && L.stateProblems(A).length === 0 && FL.figuresProblems(A.figures).length === 0, js(A.figures)]);
    c.push(["…and, apart, its stamp history: one point, at this stamp (nothing was committed before)", Array.isArray(A.figureStamps) && A.figureStamps.length === 1 && A.figureStamps[0].sha === c1.slice(0, 7) && A.figureStamps[0].date === A.asIs.date, js(A.figureStamps)]);
    c.push(["…embedded verbatim in the board", L.blockText(L.norm(rd(alphaBoard)), "state") === L.norm(rd(path.join(dash, "system-alpha", "state.json"))).trim()]);
    c.push(["the part's board and the supersystem board hold theirs, each with its history", !!B.figures && B.figures.tests === null && !!G.figures && G.figures.source.files === 5 && Array.isArray(G.figureStamps) && G.figureStamps.length === 1, js([B.figures, G.figures && G.figures.source])]);
    c.push(["the repository state board holds the repository form, each system side by side, and no stamp history", !!RS.figures && FL.isRepositoryForm(RS.figures) && js(RS.figures.systems.map(x => x.slug)) === js(["system-alpha", "system-beta"]) && RS.figures.computed.sha === c1.slice(0, 7) && RS.figureStamps === undefined, js([RS.figures, RS.figureStamps])]);
    c.push(["every stamp point carries all five figures", ["sha", "date", "source", "types", "seams", "dump", "tests"].every(k => Object.prototype.hasOwnProperty.call(A.figureStamps[0], k)), js(A.figureStamps[0])]);
    c.push(["the summary says what it applied", (s1.S.applied || []).some(x => /system-alpha\/index\.html: figures at [0-9a-f]{7} \(4 source files, \d+ lines; 13 public of 15 top-level types; 4 seams; an ABI dump of 8 lines; 4 tests in 2 classes\)/.test(x)) && (s1.S.applied || []).some(x => /system-alpha\/index\.html: figure stamps: 1 recorded, the last at /.test(x)), js(s1.S.applied)]);
    const s2 = ap("again", { sha: c1 });
    c.push(["the same request twice: a duplicate, nothing written", s2.a.status === 0 && s2.S.result === "duplicate", js([s2.a.status, s2.S.result, s2.S.wrote])]);
    commitAll("docs: the boards at the stamp");
    wr(path.join(repo, "alpha", "src", "main", "kotlin", "org", "acme", "alpha", "Probe.kt"), "package org.acme.alpha\n\npublic interface Probe\n");
    const c3 = commitAll("a probe");
    const s3 = ap("later", { sha: c3 }, "feat/8"), A3 = stOf(alphaBoard);
    c.push(["a later stamp: its point after the committed one, the change since it in the last two", s3.a.status === 0 && js(A3.figureStamps.map(p => p.sha)) === js([c1.slice(0, 7), c3.slice(0, 7)]) && A3.figureStamps[1].source.files - A3.figureStamps[0].source.files === 1 && A3.figureStamps[1].seams - A3.figureStamps[0].seams === 1, js([s3.S.result, s3.S.error, A3.figureStamps && A3.figureStamps.map(p => [p.sha, p.source.files, p.seams])])]);
    commitAll("docs: the boards at the later stamp");
    wr(path.join(repo, "alpha", "src", "main", "kotlin", "org", "acme", "alpha", "Probe2.kt"), "package org.acme.alpha\n\npublic class Probe2\n");
    const c5 = commitAll("after a sync");
    const s5 = ap("rebuild", { sha: c5 }, "feat/8"), A5 = stOf(alphaBoard);
    c.push(["a rebuild of the same branch after a sync: its own committed stamp replaced by this one", s5.a.status === 0 && js(A5.figureStamps.map(p => p.sha)) === js([c1.slice(0, 7), c5.slice(0, 7)]), js([s5.S.result, s5.S.error, A5.figureStamps && A5.figureStamps.map(p => p.sha)])]);
    commitAll("docs: the boards at the rebuild");
    wr(path.join(repo, "alpha", "api", "alpha.api"), "this is no dump\nat all\n");
    const c6 = commitAll("a broken dump");
    const s6 = ap("broken", { sha: c6 }, "feat/9"), A6 = stOf(alphaBoard);
    c.push(["a dump that does not parse: the stamp goes on (exit 0, stamped at the commit)", s6.a.status === 0 && A6.asIs.sha === c6.slice(0, 7) && /^pass/.test(s6.S.check || ""), js([s6.a.status, s6.S.result, s6.S.error, s6.S.check, A6.asIs])]);
    c.push(["…nothing recorded: the earlier figures dropped, so the board keeps its hand-written Tiles", A6.figures === undefined, js(A6.figures)]);
    c.push(["…the history stands as recorded, with no point for this stamp", js(A6.figureStamps.map(p => p.sha)) === js([c1.slice(0, 7), c5.slice(0, 7)]), js(A6.figureStamps && A6.figureStamps.map(p => p.sha))]);
    c.push(["…and a warning says why", (s6.S.notes || []).some(n => /^warning: FIGURES NOT RECORDED: docs\/dashboards\/system-alpha\/index\.html: the ABI dump alpha\/api\/alpha\.api does not parse/.test(n) && /dropped/.test(n) && /hand-written Tiles/.test(n)), js(s6.S.notes)]);
    s4 = { c6 };
  });

  /* 5. check-board.js */
  guard("check-board.js: the figures' form and their stamp history's (each apart)", c => {
    if (!s4) { c.push(["the boards from the group before", false, "not made"]); return; }
    const stF = path.join(dash, "system-alpha", "state.json"), keep = rd(stF), keepB = rd(alphaBoard);
    const put = st => { const t = L.stateText(st); wr(stF, t); wr(alphaBoard, L.embedInto(L.norm(rd(alphaBoard)), "state", t)); };
    const cb = () => { const r = run(CB, [alphaBoard, "--auto", "--no-browser"]); return { status: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
    const lines_ = (o, re) => o.split(/\r?\n/).filter(l => re.test(l)).slice(0, 3).join(" | ");
    /* the board after the broken dump: no figures, a history of two; given figures at its stamp (the last point's counts) and their point */
    const s0 = JSON.parse(keep), last = s0.figureStamps[s0.figureStamps.length - 1];
    const good = copy(s0); good.figures = { computed: { sha: s0.asIs.sha, from: "git" }, source: last.source, types: last.types, seams: last.seams, dump: last.dump, tests: last.tests };
    good.figureStamps = [...s0.figureStamps, FL.pointOf(good.figures, s0.asIs)]; put(good);
    const k0 = cb();
    c.push(["figures and a history in their form, at the board's stamp: passes, saying so", k0.status === 0 && /figures: read at [0-9a-f]{7}: \d+ source files/.test(k0.out) && /figure stamps: 3 recorded, the last at /.test(k0.out), lines_(k0.out, /figure|FAIL|INVALID/i)]);
    const g1 = copy(good); g1.figures.seams = 1; g1.figures.source = { ...good.figures.source, files: 1 }; g1.figures.types = { public: 1, internal: 0 }; put(g1);
    const k01 = cb();
    c.push(["a count of one reads in the singular: 1 source file, 1 top-level type, 1 seam", /figures: read at [0-9a-f]{7}: 1 source file, 1 public of 1 top-level type, 1 seam[,]/.test(k01.out), lines_(k01.out, /figure|FAIL|INVALID/i)]);
    const m1 = copy(good); m1.figures.seams = -1; put(m1);
    const k1 = cb();
    c.push(["malformed figures fail (STATE INVALID)", k1.status !== 0 && /STATE INVALID: figures\.seams is not a count/.test(k1.out), lines_(k1.out, /INVALID|FAIL/)]);
    const m2 = copy(good); delete m2.figures.tests; put(m2);
    c.push(["…figures missing a field fail (null says none; absent says nothing)", (k => k.status !== 0 && /STATE INVALID: figures\.tests is missing/.test(k.out))(cb())]);
    const m3 = copy(good); m3.figures.computed.sha = "0000000"; put(m3);
    const k3 = cb();
    c.push(["figures read at another commit than the stamp warn (FIGURES STALE), and pass", k3.status === 0 && /warning: FIGURES STALE: the board's figures were read at 0000000/.test(k3.out), lines_(k3.out, /STALE|FAIL/)]);
    const m4 = copy(good); m4.figureStamps.push(copy(m4.figureStamps[0])); put(m4);
    const k4 = cb();
    c.push(["a history with a stamp twice fails (STATE INVALID)", k4.status !== 0 && /STATE INVALID: figureStamps\[3\]\.sha is [0-9a-f]{7} again/.test(k4.out), lines_(k4.out, /INVALID|FAIL/)]);
    const m5 = copy(good); m5.figureStamps[0].date = "not a date"; put(m5);
    c.push(["…a point with no date fails", (k => k.status !== 0 && /STATE INVALID: figureStamps\[0\]\.date is not a date/.test(k.out))(cb())]);
    const m5b = copy(good); delete m5b.figureStamps[0].tests; put(m5b);
    c.push(["…a point missing one of the five figures fails (every point carries all five)", (k => k.status !== 0 && /STATE INVALID: figureStamps\[0\]\.tests is missing/.test(k.out))(cb())]);
    const m5c = copy(good); m5c.figures = { computed: good.figures.computed, systems: [{ slug: "system-alpha", source: last.source, types: last.types, seams: last.seams, dump: last.dump, tests: last.tests }] }; put(m5c);
    c.push(["the repository state board's form on a system board fails (STATE INVALID)", (k => k.status !== 0 && /STATE INVALID: figures is the repository state board's form/.test(k.out))(cb())]);
    const m6 = copy(good); m6.figureStamps.pop(); put(m6);
    const k6 = cb();
    c.push(["a history whose last point is not the stamp warns (FIGURE STAMPS BEHIND), and passes", k6.status === 0 && /warning: FIGURE STAMPS BEHIND: the figures' last recorded stamp is [0-9a-f]{7}, the board's stamp is/.test(k6.out), lines_(k6.out, /BEHIND|FAIL/)]);
    const m7 = copy(good); delete m7.figureStamps; put(m7);
    c.push(["figures alone, with no history (the history's slots left out): pass", cb().status === 0]);
    const m8 = copy(good); delete m8.figures; delete m8.figureStamps; put(m8);
    c.push(["neither block (a board on its hand-written Tiles): passes", cb().status === 0]);
    wr(stF, keep); wr(alphaBoard, keepB);
    /* the repository state board: its form passes; a board's form there fails */
    const rsF = path.join(dash, "state.json"), keepR = rd(rsF), keepRB = rd(repoBoard), rs0 = JSON.parse(keepR);
    const putR = st => { const t = L.stateText(st); wr(rsF, t); wr(repoBoard, L.embedInto(L.norm(rd(repoBoard)), "state", t)); };
    const cbR = () => { const r = run(CB, [repoBoard, "--auto", "--no-browser"]); return { status: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
    const rg = copy(rs0); rg.figures = { computed: { sha: rs0.asIs.sha, from: "git" }, systems: [{ slug: "system-alpha", source: last.source, types: last.types, seams: last.seams, dump: last.dump, tests: last.tests }] }; putR(rg);
    const kr = cbR();
    c.push(["the repository state board with its form at its stamp: passes, naming the systems", kr.status === 0 && /figures: read at [0-9a-f]{7}: 1 system side by side \(system-alpha\)/.test(kr.out), lines_(kr.out, /figure|FAIL|INVALID/i)]);
    const rb = copy(rs0); rb.figures = good.figures; putR(rb);
    c.push(["…a board's form there fails (STATE INVALID)", (k => k.status !== 0 && /STATE INVALID: figures is a board's form on the repository state board/.test(k.out))(cbR())]);
    wr(rsF, keepR); wr(repoBoard, keepRB);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-a4-gen");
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
