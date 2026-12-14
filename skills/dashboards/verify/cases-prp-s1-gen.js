// The cases of the public surface at a stamp (system/scripts/surfacelib.js; state.json surface; the display build's s1-gen), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-s1-gen.js [--out <dir>].
// 1. Kotlin read without a compiler: comments and strings blanked (a brace in a string or a KDoc counts for nothing), the KDoc before a
//    declaration's annotations, annotations over several lines, top-level declarations with their kinds, visibility, modifiers and names (a
//    receiver, type parameters), an actual declaration left out, nested classifiers and companions, the tier sentence to its paragraph's end.
// 2. The surface at a commit, read with git from a stand-in repository the case makes under its scratch: the modules (an included build left
//    out), explicit-API mode (from the module or a convention plugin it applies), the version (the module's, its coordinates', the root's),
//    the dump through dumplib.js; each declaration's system by the registry passed (never git's at the stamp: the commit has none), its tier
//    only from what the code marks (the KDoc sentence, @SupportedExtension, an opt-in marker, a subclass gate; a marker's own KDoc is no tier;
//    unmarked: null), what the dump says, implementations and the members that take a type from the source where no dump covers them; a board
//    with no artifact records none; git that cannot read the commit and a dump that does not parse throw.
// 3. apply-state.js at the stamp: the surface written into state.json and embedded, a private repository's name cut to "…", the same request
//    twice a duplicate; a dump that does not parse, or a commit git cannot read: the error form written in place of the older surface (its
//    reason as a board may say it), a warning with the whole reason, the stamp goes on. The new fields of the contract: the source set, the
//    page in the reference, where a tier was read, the site root, the seams of other systems taken. A backticked name holding an apostrophe
//    read as a name, never as a character literal.
// 4. statelib.js and check-board.js: the surface's form (a malformed one fails, STATE INVALID), a surface read at another commit warned
//    (SURFACE STALE), the registry's referenceSite (a malformed one fails, REGISTRY INVALID; absent, null or an https root passes), the site a
//    board links to (its own, an ancestor's, the repository's).
// The repository and its code are invented for the cases. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = function casesPrpS1Gen(X) {
  const sk = (X && X.sk) || (p => path.join(path.resolve(__dirname, ".."), ...p.split("/")));
  const out = (X && X.out) || require("os").tmpdir(), targets = (X && X.targets) || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const SL = require(sk("system/scripts/surfacelib.js")), L = require(sk("system/scripts/statelib.js"));
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const git = (cwd, ...a) => cp.spawnSync("git", ["-c", "user.name=verify", "-c", "user.email=verify@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", windowsHide: true });
  const env = { ...process.env, DASHBOARDS_VERIFY: "1", DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_PRIVATES: process.env.DASHBOARDS_PRIVATES || sk("verify/fixtures/private-repositories.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", windowsHide: true, env, timeout: 100000 });
  const STATE = sk("system/scripts/apply-state.js"), CB = sk("system/scripts/check-board.js");
  const sc = path.join(out, "prp-s1-gen"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  /* 1. Kotlin read without a compiler */
  guard("surfacelib.js: Kotlin read without a compiler (comments and strings blanked, the KDoc, annotations, declarations, scopes, the tier sentence)", c => {
    const K1 = [
      "package org.acme.demo",
      "",
      "import kotlin.math.max",
      "",
      "private const val T = \"${'$'}{ not a brace } } {\"",
      "private val RAW = \"\"\"",
      "}",
      "\"\"\"",
      "// } a comment",
      "/* } a block /* nested } */ still */",
      "/**",
      " * A seam.",
      " *",
      " * **Experimental (implement).** Implementing needs an opt-in;",
      " * calling it is Stable Core.",
      " *",
      " * @see Other",
      " */",
      "@SubclassOptInRequired(",
      "    DemoApi::class",
      ")",
      "public interface Seam<T : Comparable<T>> : Base, Other<T> {",
      "    public fun take(x: T): Int",
      "    public companion object {",
      "        public fun of(): Seam<Int>? = null",
      "    }",
      "    public class Fixed : Seam<Int> { override fun take(x: Int): Int = x }",
      "    private class Hidden",
      "}",
      "",
      "public fun <T> List<Map<String, T>>.firstOf(seam: Seam<Int>): T? = null",
      "public val Seam<*>.label: String get() = \"\"",
      "internal class Inner",
      "public actual fun platform(): String = \"jvm\"",
      "public fun interface Callback { public fun call() }",
      "public enum class Mode { A, B }",
      "public typealias Handler = (Int) -> Unit",
      "public data object Nothing",
      "fun noModifier(): Char = '}'",
    ].join("\n");
    const st = SL.strip(K1), lines = st.code.split("\n");
    c.push(["a string's braces and a template's are blanked, lines kept", lines.length === K1.split("\n").length && !/[{}]/.test(lines[4]) && !/[{}]/.test(lines[6]), js(lines.slice(4, 8))]);
    c.push(["a line comment and a nested block comment are blanked", !lines[8].trim() && !lines[9].trim(), js([lines[8], lines[9]])]);
    c.push(["the KDoc block is recorded with its lines", st.docs.length === 1 && st.docs[0].start === 11 && st.docs[0].end === 18, js(st.docs.map(d => [d.start, d.end]))]);
    const f = SL.parseKotlin(K1), by = n => f.decls.find(d => d.name === n);
    c.push(["the package", f.pkg === "org.acme.demo", f.pkg]);
    c.push(["the top-level declarations, an actual one left out", js(f.decls.map(d => d.name)) === js(["T", "RAW", "Seam", "firstOf", "label", "Inner", "Callback", "Mode", "Handler", "Nothing", "noModifier"]), js(f.decls.map(d => d.name))]);
    c.push(["kinds: interface, fun, val, fun interface, enum, typealias, object", by("Seam").kind === "interface" && by("firstOf").kind === "fun" && by("label").kind === "val" && by("Callback").kind === "fun interface" && by("Mode").kind === "enum" && by("Handler").kind === "typealias" && by("Nothing").kind === "object", js(f.decls.map(d => d.kind))]);
    c.push(["visibility and modifiers: none written reads public (\"\")", by("Inner").vis === "internal" && by("T").vis === "private" && by("noModifier").vis === "" && by("Nothing").mods === "data" && by("Seam").vis === "public", js(f.decls.map(d => [d.name, d.vis, d.mods]))]);
    c.push(["the annotations over three lines, with their line", js(by("Seam").anns) === js(["@SubclassOptInRequired( DemoApi::class )"]) && js(by("Seam").annAt) === js([19]) && by("Seam").line === 22, js([by("Seam").anns, by("Seam").annAt, by("Seam").line])]);
    c.push(["the supertypes after type parameters with bounds", js(by("Seam").supers) === js(["Base", "Other"]), js(by("Seam").supers)]);
    c.push(["a function's name past its type parameters and receiver", !!by("firstOf") && !!by("label"), js(f.decls.map(d => d.name))]);
    const t = SL.tierOf(by("Seam").doc);
    c.push(["the tier sentence: the bold tier and its qualifier, to the end of its paragraph, verbatim, with its line", t && t.tier === "Experimental (implement)" && t.line === 14 && t.text === "**Experimental (implement).** Implementing needs an opt-in; calling it is Stable Core.", js(t)]);
    c.push(["no KDoc, no tier", SL.tierOf(by("Mode").doc) === null && SL.tierOf(null) === null]);
    const names = f.scopes.map(s => s.name);
    c.push(["the classifier scopes: nested classes and the companion, public or not", ["Seam", "Seam.Companion", "Seam.Fixed", "Seam.Hidden"].every(n => names.includes(n)) && f.scopes.find(s => s.name === "Seam.Hidden").pub === false && f.scopes.find(s => s.name === "Seam.Fixed").pub === true, js(f.scopes.map(s => [s.name, s.pub, s.depth]))]);
    c.push(["supersOf: a delegation and a constructor call", js(SL.supersOf("class A(x: Int) : Base(x), Other by o", "A")) === js(["Base", "Other"]) && js(SL.supersOf("class A", "A")) === "[]"]);
    /* the defect a4-gen found: an apostrophe inside a backticked name was read as a character literal, which swallowed the next brace */
    const K2 = ["package org.acme.demo", "", "public class Holder {", "    public fun `the caller's order`(x: Int): Int { if (x > 0) { return 1 }; return 0 }", "    public fun `a {brace} (paren)`() {}", "}", "", "public fun `top's name`(): Unit {}", "", "public class After"].join("\n");
    const s2 = SL.strip(K2), l2 = s2.code.split("\n");
    c.push(["a backticked name is copied as it is, an apostrophe in it starting nothing", l2[3].includes("`the caller's order`") && l2[7].includes("`top's name`"), js([l2[3], l2[7]])]);
    c.push(["…a brace or parenthesis inside it becomes a space", l2[4].includes("`a  brace   paren `"), l2[4]]);
    const f2 = SL.parseKotlin(K2);
    c.push(["…so the depth count holds: the declarations after it are read", js(f2.decls.map(d => d.name)) === js(["Holder", "top's name", "After"]), js(f2.decls.map(d => d.name))]);
    c.push(["…and the class's scope closes where it ends", (h => h && h.endLine === 6)(f2.scopes.find(s => s.name === "Holder")), js(f2.scopes.map(s => [s.name, s.endLine]))]);
  });

  /* 2. The surface at a commit (a stand-in repository) */
  const repo = path.join(sc, "stand-in");
  const SRC = {
    "settings.gradle.kts": 'rootProject.name = "stand-in"\ninclude("system-alpha", "system-beta", "tools")\nincludeBuild("build-logic")\n',
    "build.gradle.kts": 'allprojects {\n    version = "9.9.9"\n}\n',
    "build-logic/settings.gradle.kts": 'rootProject.name = "build-logic"\n',
    "build-logic/build.gradle.kts": "plugins { `kotlin-dsl` }\n",
    "build-logic/src/main/kotlin/acme.strict-library.gradle.kts": "kotlin {\n    explicitApi()\n}\n",
    "build-logic/src/main/kotlin/acme.kotlin-library.gradle.kts": "// explicitApi() is never set here.\nplugins { kotlin(\"jvm\") }\n",
    "build-logic/src/main/kotlin/Helper.kt": "package org.acme.build\n\npublic class Helper\n",
    "system-alpha/build.gradle.kts": 'plugins {\n    id("acme.strict-library")\n}\n\nversion = "1.2.0"\n',
    "system-alpha/api/system-alpha.api": [
      "public abstract interface annotation class org/acme/alpha/ExperimentalAlphaApi : java/lang/annotation/Annotation {", "}", "",
      "public abstract class org/acme/alpha/Filter {", "\tpublic fun <init> ()V", "\tpublic abstract fun apply (I)I", "\tprotected fun onReset ()V", "}", "",
      "public abstract interface class org/acme/alpha/Gauge {", "\tpublic abstract fun read ()I", "}", "",
      "public final class org/acme/alpha/Gauge$Fixed : org/acme/alpha/Gauge {", "\tpublic fun <init> (I)V", "\tpublic fun read ()I", "}", "",
      "public final class org/acme/alpha/Meter {", "\tpublic fun <init> (Lorg/acme/alpha/Gauge;)V", "\tpublic final fun getGauge ()Lorg/acme/alpha/Gauge;", "\tpublic final fun sample ()I", "}", "",
      "public final class org/acme/alpha/MeterKt {", "\tpublic static final fun meterOf (Lorg/acme/alpha/Gauge;)Lorg/acme/alpha/Meter;", "}", ""].join("\n"),
    "system-alpha/src/commonMain/kotlin/org/acme/alpha/Gauge.kt": [
      "package org.acme.alpha", "", "/**", " * A reading source.", " *", " * **Experimental (implement).** Implementing needs `@OptIn(ExperimentalAlphaApi::class)`;", " * reading one is Stable Core.", " *", " * @see Meter", " */",
      "@SubclassOptInRequired(", "    ExperimentalAlphaApi::class", ")", "public interface Gauge {", "    public fun read(): Int", "",
      "    /** A gauge that always reads [value]. \"}\" in a doc. */", "    public class Fixed(private val value: Int) : Gauge {", "        override fun read(): Int = value", "    }", "}", ""].join("\n"),
    "system-alpha/src/commonMain/kotlin/org/acme/alpha/ExperimentalAlphaApi.kt": [
      "package org.acme.alpha", "", "/**", " * **Experimental**: a seam whose shape is not proven yet.", " */", "@RequiresOptIn(", "    level = RequiresOptIn.Level.ERROR,", '    message = "Not stable: { see the docs }"', ")",
      "@Retention(AnnotationRetention.BINARY)", "public annotation class ExperimentalAlphaApi", ""].join("\n"),
    "system-alpha/src/commonMain/kotlin/org/acme/alpha/Meter.kt": [
      "package org.acme.alpha", "", 'private const val TEMPLATE = "${\'$\'}{ not a brace } }"', "", "/** **Stable Core.** Samples its gauge. */", "public class Meter(public val gauge: Gauge) {", "    public fun sample(): Int = gauge.read()", "}", "",
      "/**", " * **Stable Core.** `meterOf(g)` is `Meter(g)`.", " */", "public fun meterOf(gauge: Gauge): Meter = Meter(gauge)", "", "internal class Hidden", "", "/** Not a tier: **Stable** alone is no tier. */", "public fun Gauge.twice(): Int = read() * 2", ""].join("\n"),
    "system-alpha/src/commonMain/kotlin/org/acme/alpha/Filter.kt": [
      "package org.acme.alpha", "", "@ExperimentalAlphaApi", "public abstract class Filter {", "    public abstract fun apply(x: Int): Int", "    protected open fun onReset() {}", "}", ""].join("\n"),
    "system-alpha/src/commonMain/kotlin/org/acme/alpha/Platform.kt": "package org.acme.alpha\n\npublic expect fun platform(): String\n",
    "system-alpha/src/jvmMain/kotlin/org/acme/alpha/Platform.kt": "package org.acme.alpha\n\npublic actual fun platform(): String = \"jvm\"\n",
    "system-alpha/src/jvmTestFixtures/kotlin/org/acme/alpha/testing/RecordingGauge.kt": "package org.acme.alpha.testing\n\nimport org.acme.alpha.Gauge\n\nclass RecordingGauge : Gauge {\n    override fun read(): Int = 0\n}\n",
    "system-alpha/src/jvmTest/kotlin/org/acme/alpha/GaugeTest.kt": "package org.acme.alpha\n\npublic class GaugeTest\n",
    "system-beta/build.gradle.kts": 'plugins {\n    id("acme.kotlin-library")\n}\n\nmavenPublishing {\n    coordinates("org.acme", "system-beta", "0.3.0")\n}\n',
    "system-beta/src/main/kotlin/org/acme/beta/Relay.kt": [
      "package org.acme.beta", "", "import org.acme.alpha.Gauge", "", "/**", " * **Supported Extension.** A relay of readings; it names acme/VaultKeeper in a quotation.", " */", "@SupportedExtension", "interface Relay {", "    fun forward(gauge: Gauge)", "}", "",
      "class GaugeRelay(gauge: Gauge) : Gauge by gauge, Relay {", "    override fun forward(gauge: Gauge) {}", "    companion object {", "        fun of(gauge: Gauge): GaugeRelay = GaugeRelay(gauge)", "    }", "}", "",
      "@ExperimentalAlphaApi", "class Probe", "", "private class Secret", "", "fun relayOf(): Relay? = null", ""].join("\n"),
    "system-beta/src/main/kotlin/org/acme/beta/Plugin.kt": "package org.acme.beta\n\n@SupportedExtension\ninterface Plugin\n",
    "system-beta/src/main/kotlin/org/acme/beta/SupportedExtension.kt": "package org.acme.beta\n\n/** **Supported Extension**: a seam for a likely need. */\nannotation class SupportedExtension\n",
    "tools/build.gradle.kts": "plugins { id(\"acme.kotlin-library\") }\n",
    "tools/src/main/kotlin/org/acme/tools/Tool.kt": "package org.acme.tools\n\nclass Tool\n",
  };
  const regBase = () => {
    const r = JSON.parse(rd(sk("templates/state/systems.json")));
    r.repo = "acme/stand-in"; r.systems.find(x => x.kind === "repo").referenceSite = "https://reference.example.org/stand-in/";
    const by = s => r.systems.find(x => x.slug === s);
    by("system-alpha").paths = ["system-alpha/"]; by("system-alpha").published = "1.2.0";
    by("system-beta").paths = ["system-beta/"]; by("system-beta").unreleased = true;
    r.systems.push({ slug: "system-tools", name: "system-tools", kind: "system", parent: null, status: "built", visibility: "internal-repo", function: "Tools.", paths: ["tools/"], version: null, asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 0, sha: "sha" }, board: null, dsl: null });
    return r;
  };
  let sha1 = null, sha2 = null;
  guard("surfacelib.js: the surface at a commit, read with git from a stand-in repository (the registry passed, the tier only from what the code marks)", c => {
    if (git(sc, "init", "-q", "-b", "master", repo).status !== 0) { c.push(["git is available", false, "git init failed"]); return; }
    Object.entries(SRC).forEach(([f, t]) => wr(path.join(repo, ...f.split("/")), t));
    git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "the code"); sha1 = (git(repo, "rev-parse", "HEAD").stdout || "").trim();
    c.push(["the stand-in repository is committed", /^[0-9a-f]{40}$/.test(sha1), sha1]);
    const reg = regBase();
    const a = SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "system-alpha" }), T = n => a && a.types.find(t => t.name === n && !["fun", "val", "var"].includes(t.kind)), F = n => a && a.types.find(t => t.name === n && t.kind === "fun");
    c.push(["a board with a published artifact records a surface in its form", !!a && SL.surfaceProblems(a).length === 0 && a.computed.sha === sha1.slice(0, 7) && a.computed.from === "git", js(a && [a.computed, SL.surfaceProblems(a)])]);
    c.push(["the commit carries no registry: the one passed maps every declaration", !!a && a.types.every(t => t.system === "system-alpha"), js(a && a.types.map(t => t.system))]);
    c.push(["its module: explicit-API mode from the convention plugin it applies, its own version, its dump's raw lines, classes and members", !!a && js(a.modules) === js([{ module: "system-alpha", explicitApi: true, version: "1.2.0", dump: { path: "system-alpha/api/system-alpha.api", lines: 27, classes: 6, members: 10 } }]), js(a && a.modules)]);
    c.push(["every public top-level declaration of the main and test-fixture sets; an internal one, an actual one, a test's and an included build's left out", !!a && js(a.types.map(t => t.name).sort()) === js(["ExperimentalAlphaApi", "Filter", "Gauge", "Meter", "RecordingGauge", "meterOf", "platform", "twice"]), js(a && a.types.map(t => t.name))]);
    const g = T("Gauge");
    c.push(["the KDoc's tier sentence quoted with its line, the gate read from annotations over three lines", g && g.tier === "Experimental (implement)" && g.tierLine === 6 && g.tierText === "**Experimental (implement).** Implementing needs `@OptIn(ExperimentalAlphaApi::class)`; reading one is Stable Core." && g.gate === "ExperimentalAlphaApi" && g.line === 14, js(g && [g.tier, g.tierLine, g.tierText, g.gate, g.line])]);
    c.push(["what the dump says: in it, its nested classes and members; its implementations (the dump's nested one, the fixture's from the source)", g && g.inDump === true && js(g.nested) === js(["Fixed"]) && g.members === 3 && js(g.implementers) === js([{ name: "Gauge.Fixed", nested: true, system: "system-alpha", where: "dump" }, { name: "RecordingGauge", nested: false, system: "system-alpha", where: "source" }, { name: "GaugeRelay", nested: false, system: "system-beta", where: "source" }]), js(g && [g.inDump, g.nested, g.members, g.implementers])]);
    c.push(["the members that take it: the dump's (a constructor, a file's function), then the source's where no dump covers them (another module's)", g && js(g.plugs.map(p => [p.member, p.where])) === js([["Meter(…)", "dump"], ["meterOf()", "dump"], ["Relay.forward", "source"], ["GaugeRelay(…)", "source"], ["GaugeRelay.forward", "source"], ["GaugeRelay.Companion.of", "source"]]), js(g && g.plugs)]);
    c.push(["the members that return it, from the dump", g && js(g.returnedBy) === js([{ member: "Meter.getGauge", system: "system-alpha" }]), js(g && g.returnedBy)]);
    const fl = T("Filter");
    c.push(["an opt-in marker the repository declares reads Experimental, quoted by its annotation's line", fl && fl.tier === "Experimental" && fl.optIn === "ExperimentalAlphaApi" && fl.tierLine === 3 && fl.tierText === null, js(fl && [fl.tier, fl.optIn, fl.tierLine, fl.tierText])]);
    c.push(["the members a subclass overrides of an abstract class", fl && js(fl.hooks) === js([{ name: "apply", how: "abstract", kind: "fun", protected: false, line: 5 }, { name: "onReset", how: "open", kind: "fun", protected: true, line: 6 }]), js(fl && fl.hooks)]);
    const mk = T("ExperimentalAlphaApi");
    c.push(["a marker's own KDoc defines a tier and gives it none: not marked", mk && mk.tier === null && mk.tierLine === null && mk.tierText === null, js(mk && [mk.tier, mk.tierText])]);
    const rg = T("RecordingGauge");
    c.push(["a test fixture: public with no modifier, outside the dump (false), not marked (null, never defaulted)", rg && rg.inDump === false && rg.tier === null && js(rg.supers) === js(["Gauge"]) && rg.members === null, js(rg)]);
    c.push(["functions: in the dump when the file's facade holds them, else false; a factory named apart from its type", F("meterOf") && F("meterOf").inDump === true && F("meterOf").tier === "Stable Core" && F("twice").inDump === false && F("twice").tier === null && F("platform").inDump === false, js(a && a.types.filter(t => t.kind === "fun"))]);
    c.push(["the functions list repeats the functions and properties, lightly", !!a && js(a.functions.map(f => [f.name, f.kind, f.inDump])) === js([["meterOf", "fun", true], ["twice", "fun", false], ["platform", "fun", false]]), js(a && a.functions)]);
    c.push(["each declaration's source set", g && g.set === "commonMain" && rg.set === "jvmTestFixtures" && F("platform").set === "commonMain", js(a && a.types.map(t => [t.name, t.set]))]);
    c.push(["its page in the reference (Dokka's layout: the project, the package, each capital \"-\" and its lower case; a classifier's index.html, a function's .html)", g && g.ref === "system-alpha/org.acme.alpha/-gauge/index.html" && rg.ref === "system-alpha/org.acme.alpha.testing/-recording-gauge/index.html" && F("meterOf").ref === "system-alpha/org.acme.alpha/meter-of.html" && T("ExperimentalAlphaApi").ref === "system-alpha/org.acme.alpha/-experimental-alpha-api/index.html", js(a && a.types.map(t => t.ref))]);
    c.push(["where each tier was read: sentence, opt-in; null where none is marked", g && g.tierFrom === "sentence" && fl.tierFrom === "opt-in" && rg.tierFrom === null && mk.tierFrom === null, js(a && a.types.map(t => [t.name, t.tierFrom]))]);
    c.push(["the site root: the repository's, as the system records none", !!a && a.referenceSite === "https://reference.example.org/stand-in/", js(a && a.referenceSite)]);
    c.push(["nothing of another system taken by a system that takes only its own seams", !!a && js(a.taken) === "[]", js(a && a.taken)]);
    const b = SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "system-beta" }), R = n => b && b.types.find(t => t.name === n);
    c.push(["an unreleased artifact records one too: no dump, explicit-API mode off, the version from its coordinates; inDump null (not checked)", !!b && js(b.modules) === js([{ module: "system-beta", explicitApi: false, version: "0.3.0", dump: null }]) && b.types.every(t => t.inDump === null) && b.types.every(t => t.members === null), js(b && b.modules)]);
    c.push(["the KDoc sentence wins over @SupportedExtension, which is recorded beside it; a private class left out", R("Relay") && R("Relay").tier === "Supported Extension" && R("Relay").supportedExtension === true && /acme\/VaultKeeper/.test(R("Relay").tierText) && !R("Secret"), js(R("Relay"))]);
    c.push(["another module's marker, used here, reads Experimental; a delegation in the supertypes", R("Probe") && R("Probe").optIn === "ExperimentalAlphaApi" && R("Probe").tier === "Experimental" && js(R("GaugeRelay").supers) === js(["Gauge", "Relay"]), js([R("Probe"), R("GaugeRelay") && R("GaugeRelay").supers])]);
    c.push(["with no dump, a type's nested classifiers are read from the source (a companion included)", R("GaugeRelay") && js(R("GaugeRelay").nested) === js(["Companion"]), js(R("GaugeRelay") && R("GaugeRelay").nested)]);
    const tk = b && b.taken.find(x => x.name === "Gauge");
    c.push(["the seams of other systems its members take, with those members and the seam's tier as the code marks it", !!b && b.taken.length === 1 && tk && tk.system === "system-alpha" && tk.kind === "interface" && tk.tier === "Experimental (implement)" && tk.tierFrom === "sentence" && tk.gate === "ExperimentalAlphaApi" && js(tk.plugs.map(p => p.member)) === js(["Relay.forward", "GaugeRelay(…)", "GaugeRelay.forward", "GaugeRelay.Companion.of"]) && tk.plugs.every(p => p.system === "system-beta" && p.where === "source"), js(b && b.taken)]);
    c.push(["Supported Extension read from the annotation where no sentence marks it, quoted by its line", (x => x && x.tier === "Supported Extension" && x.tierFrom === "supported-extension" && x.tierLine === 3 && x.tierText === null)(R("Plugin")), js(R("Plugin"))]);
    const own = copy(reg); own.systems.find(x => x.slug === "system-beta").referenceSite = "https://reference.example.org/beta/";
    c.push(["a system's own site root wins over the repository's", (x => x && x.referenceSite === "https://reference.example.org/beta/")(SL.surfaceFor({ root: repo, sha: sha1, reg: own, slug: "system-beta" }))]);
    c.push(["a system with no published or unreleased artifact records none", SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "system-tools" }) === null && SL.qualifies(reg, "system-tools") === false && SL.qualifies(reg, "system-gamma") === false]);
    const r = SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "repo" });
    c.push(["the repository state board: every system with an artifact, in the registry's order; the one with none left out", !!r && js([...new Set(r.types.map(t => t.system))]) === js(["system-alpha", "system-beta"]) && js(r.modules.map(m => m.module)) === js(["system-alpha", "system-beta"]), js(r && [...new Set(r.types.map(t => t.system))])]);
    const part = copy(reg); part.systems.push({ slug: "alpha-part", name: "alpha part", kind: "system", parent: "system-alpha", status: "built", paths: ["system-alpha/src/commonMain/kotlin/org/acme/alpha/Filter.kt"], board: null });
    const ap = SL.surfaceFor({ root: repo, sha: sha1, reg: part, slug: "system-alpha" });
    c.push(["the longest matching path maps a declaration to a part, which inherits its parent's artifact and is drawn on its parent's board", !!ap && ap.types.find(t => t.name === "Filter").system === "alpha-part" && ap.types.find(t => t.name === "Gauge").system === "system-alpha" && SL.qualifies(part, "alpha-part"), js(ap && ap.types.map(t => [t.name, t.system]))]);
    let e1 = null; try { SL.surfaceFor({ root: repo, sha: "0123456789abcdef0123456789abcdef01234567", reg, slug: "system-alpha" }); } catch (x) { e1 = x; }
    c.push(["a commit git cannot read throws, saying so; its reason as a board may say it names no path and no git output", e1 && /git ls-tree failed/.test(e1.message) && e1.reason === "git could not read the commit", js(e1 && [e1.message, e1.reason])]);
    let e2 = null; try { SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "system-alpha", git: () => { throw new Error("git cannot be run (ENOENT)"); } }); } catch (x) { e2 = x.message; }
    c.push(["git that cannot be run throws, saying so", /cannot be run/.test(e2 || ""), e2]);
    const ef = SL.errorSurface(reg, "system-alpha", "abc1234", "git could not read the commit");
    c.push(["the error form: the commit and the reason, nothing else recorded, the site root kept; in its form", ef.computed.sha === "abc1234" && ef.computed.from === null && ef.computed.error === "git could not read the commit" && ef.referenceSite === "https://reference.example.org/stand-in/" && !ef.types.length && !ef.taken.length && SL.surfaceProblems(ef).length === 0, js([ef, SL.surfaceProblems(ef)])]);
    wr(path.join(repo, "system-alpha", "api", "system-alpha.api"), "this is no dump\nat all\n");
    git(repo, "add", "-A"); git(repo, "commit", "-q", "-m", "a broken dump"); sha2 = (git(repo, "rev-parse", "HEAD").stdout || "").trim();
    let e3 = null; try { SL.surfaceFor({ root: repo, sha: sha2, reg, slug: "system-alpha" }); } catch (x) { e3 = x.message; }
    c.push(["a dump that does not parse throws, naming it", /system-alpha\/api\/system-alpha\.api does not parse/.test(e3 || ""), e3]);
    c.push(["the same commit read again is the same surface", js(SL.surfaceFor({ root: repo, sha: sha1, reg, slug: "system-alpha" })) === js(a)]);
  });

  /* 3. apply-state.js at the stamp */
  const dash = path.join(repo, "docs", "dashboards"), alphaBoard = path.join(dash, "system-alpha", "index.html"), repoBoard = path.join(dash, "index.html");
  const stOf = f => JSON.parse(rd(path.join(path.dirname(f), "state.json")));
  const ap = (name, facts) => { const rq = wr(path.join(sc, `req-${name}.json`), js({ action: "state-boards", github: "acme/stand-in", issue: 7, branch: "feat/7", facts: { at: "2026-11-21T12:00:00Z", document: true, systems: ["system-alpha"], ...facts } }));
    const a = run(STATE, ["--event", rq, "--worktree", repo, "--json"]); let S = {}; try { S = JSON.parse(a.stdout); } catch (e) { S = { parseError: (a.stdout || a.stderr || "").slice(0, 400) }; } return { a, S }; };
  guard("apply-state.js: the surface written into state.json at the stamp; written as not recorded, and the stamp going on, when it cannot be read", c => {
    if (!sha1 || !sha2) { c.push(["the stand-in repository from the group before", false, "not made"]); return; }
    const reg = regBase();
    wr(path.join(dash, "systems.json"), JSON.stringify(reg, null, 2) + "\n");
    const st = { slug: "system-alpha", version: "x.y.z", asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 0, sha: "sha" }, written: { sha: "sha" } };
    wr(alphaBoard, L.embedInto(L.norm(rd(tp("templates/state/system.html"))), "state", L.stateText(st)));
    const rs = { slug: "repo", version: null, asIs: { ref: "main", sha: "sha", date: "YYYY-MM-DD" }, lastAmended: { issue: 1, sha: "sha" }, written: { sha: "sha" } };
    wr(repoBoard, L.embedInto(L.embedInto(L.norm(rd(tp("templates/state/supersystem.html"))), "state", L.stateText(rs)), "systems", JSON.stringify(reg, null, 2)));
    const s1 = ap("first", { sha: sha1 });
    const A = fs.existsSync(path.join(dash, "system-alpha", "state.json")) ? stOf(alphaBoard) : {}, RS = fs.existsSync(path.join(dash, "state.json")) ? stOf(repoBoard) : {};
    c.push(["applied (exit 0), the check passing on every board written", s1.a.status === 0 && s1.S.result === "ok" && /^pass/.test(s1.S.check || ""), js([s1.a.status, s1.S.result, s1.S.check, s1.S.error, s1.S.notes])]);
    c.push(["the system board's state.json holds its surface, read at the stamped commit", !!A.surface && A.surface.computed.sha === sha1.slice(0, 7) && A.surface.types.some(t => t.name === "Gauge") && L.stateProblems(A).length === 0, js([A.surface && A.surface.computed, L.stateProblems(A)])]);
    c.push(["…embedded verbatim in the board", L.blockText(L.norm(rd(alphaBoard)), "state") === L.norm(rd(path.join(dash, "system-alpha", "state.json"))).trim()]);
    c.push(["the repository state board's holds every system with an artifact", !!RS.surface && js([...new Set(RS.surface.types.map(t => t.system))]) === js(["system-alpha", "system-beta"]), js(RS.surface && RS.surface.modules)]);
    const relay = RS.surface && RS.surface.types.find(t => t.name === "Relay");
    c.push(["a private repository's name in a quoted tier sentence is cut to \"…\" before it is written, and said", relay && !/VaultKeeper/.test(relay.tierText) && /names … in a quotation/.test(relay.tierText) && (s1.S.notes || []).some(n => /private repository name cut/.test(n)), js([relay && relay.tierText, s1.S.notes])]);
    c.push(["the summary says what it applied", (s1.S.applied || []).some(x => /system-alpha\/index\.html: surface at /.test(x)), js(s1.S.applied)]);
    const s2 = ap("again", { sha: sha1 });
    c.push(["the same request twice: a duplicate, nothing written", s2.a.status === 0 && s2.S.result === "duplicate", js([s2.a.status, s2.S.result, s2.S.wrote])]);
    const s3 = ap("broken", { sha: sha2 }), A3 = stOf(alphaBoard);
    c.push(["a dump that does not parse: the stamp goes on (exit 0, stamped at the commit)", s3.a.status === 0 && A3.asIs.sha === sha2.slice(0, 7), js([s3.a.status, s3.S.result, s3.S.error, A3.asIs])]);
    c.push(["…the error form written in place of the earlier surface, so no board shows another commit's as this one's and the board says not recorded", !!A3.surface && A3.surface.computed.from === null && A3.surface.computed.sha === sha2.slice(0, 7) && A3.surface.computed.error === "the ABI dump system-alpha/api/system-alpha.api does not parse" && !A3.surface.types.length && L.stateProblems(A3).length === 0, js([A3.surface, L.stateProblems(A3)])]);
    c.push(["…and a warning gives the whole reason", (s3.S.notes || []).some(n => /^warning: SURFACE NOT RECORDED: docs\/dashboards\/system-alpha\/index\.html: the ABI dump system-alpha\/api\/system-alpha\.api does not parse: no class/.test(n) && /in place of the surface read before/.test(n)), js(s3.S.notes)]);
    const s4 = ap("unknown", { sha: "abcdef1" }), A4 = stOf(alphaBoard);
    c.push(["a commit git cannot read: the stamp goes on, the error form written (its reason with no git output), a warning with it", s4.a.status === 0 && A4.asIs.sha === "abcdef1" && A4.surface && A4.surface.computed.from === null && A4.surface.computed.error === "git could not read the commit" && (s4.S.notes || []).some(n => /^warning: SURFACE NOT RECORDED: .*git ls-tree failed/.test(n)), js([s4.a.status, s4.S.error, A4.surface, s4.S.notes])]);
    const k5 = run(CB, [alphaBoard, "--auto", "--no-browser", "--features-as-notes"]);
    c.push(["check-board.js passes a board whose surface could not be read, warning that it was not recorded", k5.status === 0 && /warning: SURFACE NOT RECORDED: the board's surface could not be read at abcdef1 \(git could not read the commit\)/.test(k5.stdout || ""), (k5.stdout || "").split(/\r?\n/).filter(l => /SURFACE|FAIL|INVALID/.test(l)).slice(0, 3).join(" | ")]);
    const s5 = ap("back", { sha: sha1 }), A5 = stOf(alphaBoard);
    c.push(["read again at a commit it can read, it is recorded again", s5.a.status === 0 && !!A5.surface && A5.surface.computed.sha === sha1.slice(0, 7), js([s5.a.status, s5.S.error])]);
    const noArt = regBase(); delete noArt.systems.find(x => x.slug === "system-alpha").published; wr(path.join(dash, "systems.json"), JSON.stringify(noArt, null, 2) + "\n");
    wr(repoBoard, L.embedInto(L.norm(rd(repoBoard)), "systems", JSON.stringify(noArt, null, 2)));
    const s6 = ap("no-artifact", { sha: sha1 }), A6 = stOf(alphaBoard);
    c.push(["a system no longer with an artifact: its surface dropped, and said", s6.a.status === 0 && A6.surface === undefined && (s6.S.notes || []).some(n => /system-alpha\/index\.html: its surface dropped/.test(n)), js([s6.a.status, s6.S.error, s6.S.notes])]);
    wr(path.join(dash, "systems.json"), JSON.stringify(reg, null, 2) + "\n"); wr(repoBoard, L.embedInto(L.norm(rd(repoBoard)), "systems", JSON.stringify(reg, null, 2)));
    const s7 = ap("restored", { sha: sha1 });
    c.push(["(the board restored for the next group)", s7.a.status === 0 && !!stOf(alphaBoard).surface, js([s7.a.status, s7.S.error])]);
  });

  /* 4. statelib.js and check-board.js */
  guard("statelib.js and check-board.js: the surface's form and the registry's referenceSite", c => {
    const good = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.surface.json"))).example;
    c.push(["the contract's example is in its form", L.surfaceProblems(good).length === 0, js(L.surfaceProblems(good))]);
    const st = { slug: "x", version: null, asIs: { ref: "main", sha: "abc1234", date: "2026-11-21" }, surface: good };
    c.push(["stateProblems(): a state with a surface in its form has none", L.stateProblems(st).length === 0, js(L.stateProblems(st))]);
    const bad = copy(good); bad.types[0].tier = "Stable"; bad.types[1].inDump = "yes"; delete bad.computed; bad.modules[0].explicitApi = "on";
    const bp = L.stateProblems({ ...st, surface: bad });
    c.push(["…a malformed one is named, field by field", bp.length === 4 && bp.some(x => /surface\.computed/.test(x)) && bp.some(x => /types\[0\]\.tier/.test(x)) && bp.some(x => /types\[1\]\.inDump/.test(x)) && bp.some(x => /modules\[0\]\.explicitApi/.test(x)), js(bp)]);
    c.push(["…a tier line with no tier is malformed", L.surfaceProblems({ ...good, types: [{ ...good.types[0], tier: null }] }).some(x => /no tier/.test(x))]);
    c.push(["…a state with no surface has none to check", L.stateProblems({ slug: "x", version: null, asIs: st.asIs }).length === 0]);
    const ce = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.surface.json")));
    c.push(["the contract's error form is in its form", L.surfaceProblems(ce.errorExample).length === 0, js(L.surfaceProblems(ce.errorExample))]);
    c.push(["…one that records a declaration, or gives no reason, is not", L.surfaceProblems({ ...ce.errorExample, types: [good.types[0]] }).some(x => /not empty/.test(x)) && L.surfaceProblems({ ...ce.errorExample, computed: { sha: "x", from: null } }).some(x => /from: null, error/.test(x))]);
    const tf = copy(good); tf.types[0].tierFrom = "readme"; tf.types[1].tierFrom = null; tf.types[2].tierFrom = "opt-in"; tf.types[3].set = ""; tf.types[4].ref = 7; tf.taken[0].plugs = [{ member: "x" }];
    const tp2 = L.surfaceProblems(tf);
    c.push(["tierFrom, set, ref and taken held to their form: a tierFrom not one of the four, null beside a tier, a sentence quoted from no sentence, an empty set, a ref not a path, a taken member with no where", tp2.some(x => /types\[0\]\.tierFrom is neither null nor one of/.test(x)) && tp2.some(x => /types\[1\]\.tierFrom is null where the tier is not/.test(x)) && tp2.some(x => /types\[2\]\.tierText is quoted/.test(x)) && tp2.some(x => /types\[3\]\.set/.test(x)) && tp2.some(x => /types\[4\]\.ref/.test(x)) && tp2.some(x => /taken\[0\]\.plugs\[0\]/.test(x)), js(tp2)]);
    c.push(["…a hook in the contract's form passes, one out of it fails", L.surfaceProblems({ ...good, types: [{ ...good.types[0], hooks: ce.hooksForm.example }] }).length === 0 && L.surfaceProblems({ ...good, types: [{ ...good.types[0], hooks: [{ name: "x", how: "final" }] }] }).some(x => /hooks\[0\]/.test(x))]);
    c.push(["…a surface's referenceSite: null or an https root", L.surfaceProblems({ ...good, referenceSite: "http://x/" }).some(x => /referenceSite/.test(x)) && L.surfaceProblems({ ...good, referenceSite: "https://reference.example.org/x/" }).length === 0]);
    c.push(["referenceSiteProblem(): absent, null and an https root pass", L.referenceSiteProblem(undefined) === null && L.referenceSiteProblem(null) === null && L.referenceSiteProblem("https://reference.example.org/stand-in/") === null]);
    c.push(["…http, no trailing slash, a query, a relative path or a number fail", ["http://reference.example.org/", "https://reference.example.org/x", "https://reference.example.org/?a=1/", "/reference/", 5].every(v => L.referenceSiteProblem(v) !== null), js(["http://reference.example.org/", 5].map(L.referenceSiteProblem))]);
    const reg = { systems: [{ slug: "r", kind: "repo", referenceSite: "https://ref.example.org/r/" }, { slug: "sup", kind: "supersystem", parent: "r" }, { slug: "part", kind: "system", parent: "sup" }, { slug: "own", kind: "system", parent: "r", referenceSite: "https://ref.example.org/own/" }] };
    c.push(["referenceSiteOf(): a system's own wins, else an ancestor's, else the repository's", L.referenceSiteOf(reg, "own") === "https://ref.example.org/own/" && L.referenceSiteOf(reg, "part") === "https://ref.example.org/r/" && L.referenceSiteOf({ systems: [] }, "x") === null]);
    if (!fs.existsSync(path.join(dash, "system-alpha", "state.json"))) { c.push(["the boards from the group before", false, "not made"]); return; }
    const stF = path.join(dash, "system-alpha", "state.json"), keep = rd(stF), keepB = rd(alphaBoard), keepR = rd(path.join(dash, "systems.json"));
    const put = s => { const t = L.stateText(s); wr(stF, t); wr(alphaBoard, L.embedInto(L.norm(rd(alphaBoard)), "state", t)); };
    const cb = () => { const r = run(CB, [alphaBoard, "--auto", "--no-browser", "--features-as-notes"]); return { status: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
    const k0 = cb();
    c.push(["check-board.js passes the stamped board, noting its surface", k0.status === 0 && /surface: \d+ public declarations at /.test(k0.out), k0.out.split(/\r?\n/).filter(l => /FAIL|surface|INVALID/.test(l)).slice(0, 4).join(" | ")]);
    const s0 = JSON.parse(keep), m = copy(s0); m.surface.types[0].kind = "struct"; put(m);
    const k1 = cb();
    c.push(["…fails a malformed surface (STATE INVALID)", k1.status !== 0 && /STATE INVALID: surface\.types\[0\]\.kind/.test(k1.out), k1.out.split(/\r?\n/).filter(l => /INVALID|FAIL/.test(l)).slice(0, 3).join(" | ")]);
    const o = copy(s0); o.surface.computed.sha = "0000000"; put(o);
    const k2 = cb();
    c.push(["…warns on a surface read at another commit than the stamp (SURFACE STALE), and passes", k2.status === 0 && /warning: SURFACE STALE: the board's surface was read at 0000000/.test(k2.out), k2.out.split(/\r?\n/).filter(l => /STALE|FAIL/.test(l)).slice(0, 3).join(" | ")]);
    put(s0);
    const rb = JSON.parse(keepR); rb.systems.find(x => x.kind === "repo").referenceSite = "http://reference.example.org/stand-in"; wr(path.join(dash, "systems.json"), JSON.stringify(rb, null, 2) + "\n");
    const k3 = cb();
    c.push(["…fails a malformed referenceSite on the repository's entry (REGISTRY INVALID)", k3.status !== 0 && /REGISTRY INVALID: repo's referenceSite "http:\/\/reference\.example\.org\/stand-in" is not an absolute https:\/\/ URL ending in "\/"/.test(k3.out), k3.out.split(/\r?\n/).filter(l => /INVALID|FAIL/.test(l)).slice(0, 3).join(" | ")]);
    rb.systems.find(x => x.kind === "repo").referenceSite = "https://reference.example.org/stand-in/"; rb.systems.find(x => x.slug === "system-beta").referenceSite = "not a url";
    wr(path.join(dash, "systems.json"), JSON.stringify(rb, null, 2) + "\n");
    const k4 = cb();
    c.push(["…passes a well-formed one, and reads on a system board only the entries whose link it would draw (another system's left to its own board)", k4.status === 0, k4.out.split(/\r?\n/).filter(l => /INVALID|FAIL/.test(l)).slice(0, 3).join(" | ")]);
    wr(stF, keep); wr(alphaBoard, keepB); wr(path.join(dash, "systems.json"), keepR);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-s1-gen");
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
