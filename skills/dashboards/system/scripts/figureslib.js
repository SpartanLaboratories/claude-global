// The figures of a system, supersystem or repository at one commit, as a state board records them (state.json figures, and apart from them
// the stamp history, state.json figureStamps; system/RULES.md §2, §10): not a command. apply-state.js writes both at the stamp;
// check-board.js checks their form through figuresProblems() and figureStampsProblems(). Everything is read from git at the stamped commit
// (git ls-tree and git cat-file, read only); the registry is the one being written (the caller passes it), never read from git at the stamp.
// Each figure has one definition, the one the board's Legend says:
//   source  the Kotlin files of the main and test-fixture source sets under the registry's paths of the systems the board draws (each file
//           mapped to its system by the registry's longest matching path), and their raw lines, blank lines included (a file's newlines, and a
//           last line with none)
//   types   the top-level types of those files (classes, interfaces, fun interfaces included, objects, enums, annotation classes; a typealias
//           names another type and is none), public (no visibility modifier, as Kotlin has it, or public) and internal (internal or private):
//           the public share is public of public + internal
//   seams   the public top-level interfaces and abstract or open classes, none sealed, outside the test-fixture sets: what a consumer may
//           implement or subclass
//   dump    the ABI dump of each module that holds those files (the binary-compatibility validator's api/<module>.api, read through
//           dumplib.js): its raw lines, blank lines included, its classes and members, summed over the modules; null with no dump
//   tests   only where the registry's paths cover test files (the Kotlin files of a test source set, test or a set named …Test): the @Test
//           annotations in them, and the top-level classes that hold one; null where the paths cover none
// The public types and the seams count from the same reading of Kotlin as the public surface (surfacelib.js), so a board's figures and its
// surface agree: disagreements() says where they would not.
//   computeFigures({ root, sha, short?, reg, slug, git? })
//        { figures, bySystem } of the board of registry entry slug: figures the block in its form ({ computed, source, types, seams, dump,
//        tests }), bySystem each drawn system that holds Kotlin, in the registry's order, with its own five figures in the same form (its
//        dump over the modules that hold its own source, its tests null where its own paths cover no test file); null when no Kotlin source
//        or test file lies under the paths of the systems the board draws; throws, saying why, when git cannot read the commit or a dump does
//        not parse (the caller records nothing). git(args, input) stands in for git in the cases.
//   figuresFor(o)                     computeFigures(o).figures, or null
//   repositoryFigures(result)         the repository state board's form: { computed, systems: [{ slug, source, types, seams, dump, tests }] }
//                                     from bySystem, or null; isRepositoryForm(v) tells the two forms apart (its systems list)
//   drawnSystems(reg, slug)           the registry entries a board draws: a repository state board every system, a supersystem board itself
//                                     and every entry under it, a system board itself and the entries under it drawn on its board
//   topDeclarations(text)             one Kotlin file's top-level declarations: [{ name, kind, vis, mods, line, pub }]
//   testsIn(text)                     one test file's { tests, classes }
//   disagreements(result, surface)    where the public types or the seams differ from the surface read at the same commit: a list of lines
//   committedState({ root, rel, git? })  the state.json at rel as HEAD commits it: { state, why } (state null, and why, when git has none)
//   pointOf(figures, asIs)            one point of the stamp history, all five figures: { sha, date, source, types, seams, dump, tests }
//   stampHistory({ base, figures, asIs, supersede })
//        the stamp history after this stamp: the base's points (its figureStamps; else one from its figures, read at its own stamp), the
//        base's own stamp left out when supersede (a later stamp of the same branch replaces it), a point at this stamp's commit replaced, and
//        this stamp's point last when figures were read; oldest first
//   figuresProblems(v), figureStampsProblems(v)   the form of each block: a list of problems, empty when it is in its form
//   sameSha(a, b)                     two commit names for one commit (one a prefix of the other, seven characters at least)
"use strict";
const cp = require("child_process");
const D = require("./dumplib.js");

/* ---------- git, read only ---------- */
function gitOf(root) {
  return (args, input) => {
    const r = cp.spawnSync("git", ["-C", root, ...args], { input, maxBuffer: 1 << 30, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    if (r.error) throw new Error(`git cannot be run (${r.error.code || r.error.message})`);
    if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${String(r.stderr || "").trim().split(/\r?\n/)[0] || "exit " + r.status}`);
    return r.stdout;
  };
}
/* many files at one commit in one git cat-file --batch: path → text */
function batch(git, sha, paths) {
  const out = new Map(); if (!paths.length) return out;
  const buf = Buffer.from(git(["cat-file", "--batch"], paths.map(p => `${sha}:${p}`).join("\n") + "\n"));
  let pos = 0, i = 0;
  while (pos < buf.length && i < paths.length) {
    const nl = buf.indexOf(10, pos); if (nl < 0) break;
    const head = buf.slice(pos, nl).toString(); pos = nl + 1;
    const m = /^\S+ (\S+) (\d+)$/.exec(head);
    if (!m) { out.set(paths[i++], null); continue; }
    const size = +m[2]; out.set(paths[i++], m[1] === "blob" ? buf.slice(pos, pos + size).toString("utf8") : null); pos += size + 1;
  }
  return out;
}

/* ---------- Kotlin, read without a compiler (the reading surfacelib.js makes of a top-level declaration) ---------- */
/* The text with comments and string literals (their templates included) blanked to spaces, every newline kept, so braces count only in code.
   A backticked name (`the caller's order`) is copied as it is, but a brace or parenthesis inside it becomes a space, and an apostrophe or a
   quote inside it starts nothing; with no closing backtick on its line, the backtick is an ordinary character; inside a string's template
   it is blanked like everything there. Source and tests are read alike, as surfacelib.js reads them, so the figures agree with the surface. */
function strip(src) {
  const t = String(src == null ? "" : src).replace(/\r\n?/g, "\n"), n = t.length, out = new Array(n), stack = [];
  let mode = "code", i = 0;
  const blank = k => { out[k] = t[k] === "\n" ? "\n" : " "; };
  while (i < n) {
    const c = t[i], d = t[i + 1];
    if (c === "\n") { out[i++] = "\n"; if (mode === "line" || mode === "str") mode = "code"; continue; }
    if (mode === "line") { out[i++] = " "; continue; }
    if (mode === "code") {
      if (c === "/" && d === "/") { out[i] = out[i + 1] = " "; i += 2; mode = "line"; continue; }
      if (c === "/" && d === "*") {
        let depth = 0;
        while (i < n) {
          if (t[i] === "/" && t[i + 1] === "*") { out[i] = out[i + 1] = " "; i += 2; depth++; continue; }
          if (t[i] === "*" && t[i + 1] === "/") { out[i] = out[i + 1] = " "; i += 2; if (!--depth) break; continue; }
          blank(i); i++;
        }
        continue;
      }
      if (c === '"') { if (d === '"' && t[i + 2] === '"') { blank(i); blank(i + 1); blank(i + 2); i += 3; mode = "raw"; } else { blank(i); i++; mode = "str"; } continue; }
      if (c === "`") { const e = t.indexOf("`", i + 1), nl = t.indexOf("\n", i + 1);
        if (e > i && (nl < 0 || e < nl)) { for (let k = i; k <= e; k++) out[k] = stack.length ? " " : (/[{}()]/.test(t[k]) ? " " : t[k]); i = e + 1; continue; } }
      if (c === "'") { let j = i + 1; j += t[j] === "\\" ? 2 : 1; while (j < n && t[j] !== "'" && t[j] !== "\n" && j - i < 12) j++; for (let k = i; k <= j && k < n; k++) blank(k); i = j + 1; continue; }
      if (stack.length) {
        const top = stack[stack.length - 1];
        if (c === "{") top.b++;
        else if (c === "}") { if (!top.b) { stack.pop(); out[i++] = " "; mode = top.ret; continue; } top.b--; }
      }
      out[i] = stack.length ? " " : c; i++; continue;
    }
    if (mode === "str") {
      if (c === "\\") { blank(i); if (i + 1 < n) blank(i + 1); i += 2; continue; }
      if (c === '"') { blank(i); i++; mode = "code"; continue; }
      if (c === "$" && d === "{") { blank(i); blank(i + 1); i += 2; stack.push({ ret: "str", b: 0 }); mode = "code"; continue; }
      blank(i); i++; continue;
    }
    if (mode === "raw") {
      if (c === '"' && d === '"' && t[i + 2] === '"') { let j = i + 3; while (t[j] === '"') j++; for (let k = i; k < j; k++) blank(k); i = j; mode = "code"; continue; }
      if (c === "$" && d === "{") { blank(i); blank(i + 1); i += 2; stack.push({ ret: "raw", b: 0 }); mode = "code"; continue; }
      blank(i); i++; continue;
    }
  }
  return out.join("");
}
const MODS = ["public", "internal", "private", "protected", "sealed", "abstract", "open", "data", "value", "enum", "annotation", "fun", "inline", "final", "expect", "actual", "const", "suspend", "operator", "infix", "tailrec", "lateinit", "external", "inner", "override", "noinline", "crossinline"];
const DECL = new RegExp(`^((?:(?:${MODS.join("|")})\\s+)*)(class|interface|object|fun|val|var|typealias)\\b`);
const VIS = ["public", "internal", "private", "protected"];
const TYPE_KINDS = ["class", "interface", "fun interface", "object", "enum", "annotation"];
/* the annotations that open a top-level item at line k (over lines while their arguments run on, and on to the next line only where it
   starts in the first column): where the item itself starts (its line and column) and its text there; rest "" when only annotations stand */
function annotationsAt(lines, k) {
  let j = k, s = lines[k], p = 0, spare = 0, any = false;
  for (;;) {
    while (p < s.length && /\s/.test(s[p])) p++;
    if (p >= s.length) { if (!any || j + 1 >= lines.length || spare++ > 3 || (/^\s/.test(lines[j + 1]) && lines[j + 1].trim())) return { line: j, col: p, rest: "" }; j++; s = lines[j]; p = 0; continue; }
    if (s[p] !== "@") return { line: j, col: p, rest: s.slice(p) };
    spare = 0;
    const m = /^@(?:[\w]+:)?[\w.]+/.exec(s.slice(p)); if (!m) return { line: j, col: p, rest: s.slice(p) };
    any = true; p += m[0].length;
    if (s[p] === "(") { let d = 0; for (;;) { if (p >= s.length) { if (j + 1 >= lines.length) break; j++; s = lines[j]; p = 0; continue; } const ch = s[p++]; if (ch === "(") d++; else if (ch === ")" && !--d) break; } }
  }
}
/* the depth of braces at the start of every line of stripped code */
function depths(lines) { const out = []; let dd = 0; for (const L of lines) { out.push(dd); for (const c of L) { if (c === "{") dd++; else if (c === "}") dd = Math.max(0, dd - 1); } } return out; }
/* One file's top-level declarations, every visibility: a classifier with its name, kind and modifiers; a function, property or typealias
   with its kind only (no figure counts it). An actual declaration is left out (its expect one is counted). */
function topDeclarations(text) {
  const lines = strip(text).split("\n"), depth = depths(lines), out = [];
  for (let k = 0; k < lines.length; k++) {
    const L = lines[k]; if (!L.trim() || depth[k] !== 0 || /^\s/.test(L)) continue;
    if (/^(package|import)\b|^@file:/.test(L)) continue;
    const a = annotationsAt(lines, k), m = DECL.exec(a.rest);
    if (!m) continue;
    const words = m[1].trim().split(/\s+/).filter(Boolean), vis = words.find(w => VIS.includes(w)) || "", mods = words.filter(w => !VIS.includes(w)).join(" ");
    let kind = m[2]; if (words.includes("annotation") && kind === "class") kind = "annotation"; else if (words.includes("enum") && kind === "class") kind = "enum"; else if (words.includes("fun") && kind === "interface") kind = "fun interface";
    const classLike = m[2] === "class" || m[2] === "interface" || m[2] === "object" || m[2] === "typealias";
    const after = a.rest.slice(m[0].length).replace(/^\s+/, ""), nm = classLike ? /^`([^`]+)`|^([A-Za-z_]\w*)/.exec(after) : null;
    const name = classLike ? (nm ? (nm[1] || nm[2]) : null) : "";
    if (name !== null && !words.includes("actual")) out.push({ name, kind, vis, mods, line: a.line + 1, pub: vis === "" || vis === "public" });
    k = Math.max(k, a.line);
  }
  return out;
}
const isType = d => TYPE_KINDS.includes(d.kind);
/* what a consumer may implement or subclass: an interface (a fun interface included) or an abstract or open class, none sealed */
const isSeamKind = (kind, mods) => !/\bsealed\b/.test(mods || "") && (kind === "interface" || kind === "fun interface" || (kind === "class" && /\b(abstract|open)\b/.test(mods || "")));
/* One test file: the @Test annotations inside a body (JUnit's and kotlin.test's, qualified or not, or by the name an import gives
   Test with "as": import org.junit.jupiter.api.Test as JUnitTest makes @JUnitTest one; @TestFactory and the like are other
   annotations), and the top-level classes that hold one */
function testsIn(text) {
  const code = strip(text), lines = code.split("\n"), depth = depths(lines), decls = topDeclarations(text);
  const aliases = [...code.matchAll(/^[ \t]*import[ \t]+(?:[A-Za-z_]\w*\.)+Test[ \t]+as[ \t]+([A-Za-z_]\w*)/gm)].map(m => m[1]).filter(a => a !== "Test");
  let tests = 0; const holders = new Set(), re = new RegExp(`@(?:(?:[A-Za-z_]\\w*\\.)*Test${aliases.map(a => "|" + a).join("")})(?![\\w])`, "g");
  /* a backticked name is read as a name: an "@Test" in its words is none */
  lines.forEach((L0, k) => { const L = L0.replace(/`[^`\n]*`/g, x => " ".repeat(x.length)); re.lastIndex = 0; let m; while ((m = re.exec(L))) {
    const before = L.slice(0, m.index); let dHere = depth[k]; for (const c of before) { if (c === "{") dHere++; else if (c === "}") dHere = Math.max(0, dHere - 1); }
    if (dHere < 1) continue;
    /* the top-level declaration whose body holds it: a class or an object holds a test */
    tests++; let owner = null; for (const d of decls) { if (d.line - 1 <= k) owner = d; else break; } if (owner && (owner.kind === "class" || owner.kind === "object")) holders.add(owner.line); } });
  return { tests, classes: holders.size };
}
/* raw lines, blank lines included: the newlines, and a last line with none */
const rawLines = t => { const s = String(t || ""); return s === "" ? 0 : (s.match(/\n/g) || []).length + (s.endsWith("\n") ? 0 : 1); };

/* ---------- the source at a commit ---------- */
const MAIN_SET = /^(main|[A-Za-z]*Main|testFixtures|[A-Za-z]*TestFixtures)$/;
const TEST_SET = /^(test|[A-Za-z]*Test)$/;
const isFixtureSet = s => /TestFixtures$|^testFixtures$/.test(s);
const cache = new Map();
/* the commit's Kotlin files of every module (a folder with a Gradle build file; an included build, with its settings file, left out), each
   with its module and source set and whether it is source (a main or test-fixture set) or a test (a test set), and each module's ABI dump */
function readTree(o) {
  const git = o.git || gitOf(o.root), key = `${o.root}\u0000${o.sha}`;
  if (!o.git && cache.has(key)) return cache.get(key);
  const files = String(git(["ls-tree", "-r", "--name-only", "-z", o.sha])).split("\0").filter(Boolean);
  const dirOf = f => f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
  const settingsDirs = files.filter(f => /(^|\/)settings\.gradle(\.kts)?$/.test(f)).map(dirOf).filter(d => d !== ".");
  const inOther = f => settingsDirs.some(d => f === d || f.startsWith(d + "/"));
  const buildDirs = [...new Set(files.filter(f => /(^|\/)build\.gradle(\.kts)?$/.test(f) && !inOther(f)).map(dirOf))].sort((a, b) => b.length - a.length);
  const moduleOf = f => buildDirs.find(d => d === "." || f.startsWith(d + "/")) || null;
  const kt = files.filter(f => /\.kt$/.test(f) && !inOther(f)).map(f => { const m = moduleOf(f); if (!m) return null; const rel = m === "." ? f : f.slice(m.length + 1), seg = rel.split("/");
    if (seg[0] !== "src" || seg.length <= 2) return null;
    return MAIN_SET.test(seg[1]) ? { file: f, module: m, set: seg[1], role: "source" } : TEST_SET.test(seg[1]) ? { file: f, module: m, set: seg[1], role: "test" } : null; }).filter(Boolean);
  const dumpsOf = d => { const base = d === "." ? "api/" : d + "/api/", name = d === "." ? null : d.split("/").pop(); const all = files.filter(f => f.startsWith(base) && /\.api$/.test(f) && !/\.klib\.api$/.test(f)).sort();
    return all.find(f => name && f === `${base}${name}.api`) || all.find(f => name && f === `${base}jvm/${name}.api`) || all[0] || null; };
  const r = { sha: o.sha, git, kt, dumpPath: new Map([...new Set(kt.map(x => x.module))].map(m => [m, dumpsOf(m)])), texts: new Map(), dumps: new Map() };
  if (!o.git) cache.set(key, r);
  return r;
}
/* the texts of the given files, read once per commit */
function textsOf(tree, paths) {
  const want = paths.filter(p => !tree.texts.has(p));
  if (want.length) batch(tree.git, tree.sha, want).forEach((t, p) => tree.texts.set(p, t));
  return paths.map(p => tree.texts.get(p));
}
function dumpOf(tree, module) {
  if (tree.dumps.has(module)) return tree.dumps.get(module);
  const p = tree.dumpPath.get(module); let d = null;
  if (p) {
    const [t] = textsOf(tree, [p]);
    if (t == null) throw new Error(`the ABI dump ${p} cannot be read at ${String(tree.sha).slice(0, 7)}`);
    d = D.parse(t);
    if (!d.classes.size && t.split(/\r?\n/).some(l => l.trim())) throw new Error(`the ABI dump ${p} does not parse: no class could be read from it`);
  }
  tree.dumps.set(module, d);
  return d;
}

/* ---------- the registry ---------- */
const boardOf = e => e && (typeof e.board === "string" && e.board.trim() ? e.board : typeof e.page === "string" && e.page.trim() ? e.page : null);
function ancestors(systems, e) { const out = []; for (let x = e, n = 0; x && x.parent && n < 64; n++) { x = systems.find(y => y.slug === x.parent); if (x) out.push(x); } return out; }
const isUnder = (systems, anc, e) => ancestors(systems, e).some(x => x.slug === anc);
function drawnSystems(reg, slug) {
  const systems = (reg && reg.systems) || [], e = systems.find(x => x.slug === slug); if (!e) return [];
  if (e.kind === "repo") return systems.filter(x => x.kind !== "repo");
  if (e.kind === "supersystem") return systems.filter(x => x.slug === slug || isUnder(systems, slug, x));
  return systems.filter(x => x.slug === slug || (isUnder(systems, slug, x) && (!boardOf(x) || boardOf(x) === boardOf(e))));
}
const cleanPath = p => String(p).trim().replace(/\\/g, "/").replace(/^\.\/+/, "");
/* the system a file belongs to: the registry's longest matching path (an exact file, or a folder it lies in) */
function ownerOf(systems) {
  const ps = []; systems.filter(x => x.kind !== "repo").forEach(e => (Array.isArray(e.paths) ? e.paths : typeof e.paths === "string" ? [e.paths] : []).filter(p => typeof p === "string" && p.trim() && cleanPath(p) !== "." && cleanPath(p) !== "").forEach(p => ps.push([cleanPath(p), e.slug])));
  ps.sort((a, b) => b[0].length - a[0].length);
  return f => { for (const [p, s] of ps) { if (f === p.replace(/\/+$/, "") || f.startsWith(p.endsWith("/") ? p : p + "/")) return s; } return null; };
}

/* ---------- the figures ---------- */
function computeFigures(o) {
  const reg = o.reg, systems = (reg && Array.isArray(reg.systems)) ? reg.systems : [];
  const drawn = drawnSystems(reg, o.slug), slugs = new Set(drawn.map(e => e.slug));
  if (!drawn.length) return null;
  const tree = readTree(o), owner = ownerOf(systems), short = o.short || String(o.sha).slice(0, 7);
  const mine = tree.kt.filter(x => slugs.has(owner(x.file)));
  const src = mine.filter(x => x.role === "source"), tst = mine.filter(x => x.role === "test");
  if (!src.length && !tst.length) return null;
  const texts = textsOf(tree, mine.map(x => x.file)), textOf = new Map(mine.map((x, i) => [x.file, texts[i]]));
  /* the board's figures, and each drawn system's own in the same form (the repository state board's systems) */
  const blank = () => ({ source: { files: 0, lines: 0 }, types: { public: 0, internal: 0 }, seams: 0, dump: null, tests: null });
  const figures = { computed: { sha: short, from: "git" }, ...blank() }, own = new Map(), mods = new Map();
  const sys = s => { if (!own.has(s)) { own.set(s, blank()); mods.set(s, new Set()); } return own.get(s); };
  const both = s => [figures, sys(s)];
  src.forEach(x => {
    const t = textOf.get(x.file); if (t == null) return;
    const s = owner(x.file), n = rawLines(t); sys(s); mods.get(s).add(x.module);
    both(s).forEach(f => { f.source.files++; f.source.lines += n; });
    topDeclarations(t).filter(isType).forEach(d => both(s).forEach(f => {
      if (d.pub) { f.types.public++; if (!isFixtureSet(x.set) && isSeamKind(d.kind, d.mods)) f.seams++; }
      else f.types.internal++;
    }));
  });
  /* the dumps of the modules that hold the source: the board's over all of them, each system's over its own */
  const sumDumps = ms => { const dumps = [...ms].sort().map(m => dumpOf(tree, m)).filter(Boolean); return dumps.length ? dumps.map(D.summary).reduce((a, b) => ({ lines: a.lines + b.lines, classes: a.classes + b.classes, members: a.members + b.members }), { lines: 0, classes: 0, members: 0 }) : null; };
  figures.dump = sumDumps(new Set(src.map(x => x.module)));
  own.forEach((f, s) => { f.dump = sumDumps(mods.get(s)); });
  tst.forEach(x => { const t = textOf.get(x.file); if (t == null) return; const r = testsIn(t), s = owner(x.file);
    both(s).forEach(f => { if (!f.tests) f.tests = { classes: 0, tests: 0 }; f.tests.classes += r.classes; f.tests.tests += r.tests; }); });
  /* each drawn system with any Kotlin, in the registry's order */
  const bySystem = {}; drawn.filter(e => own.has(e.slug)).forEach(e => { bySystem[e.slug] = own.get(e.slug); });
  return { figures, bySystem };
}
const figuresFor = o => { const r = computeFigures(o); return r ? r.figures : null; };
/* the repository state board's form: each system it draws side by side, in the registry's order; null with none */
function repositoryFigures(res) {
  if (!res || !res.figures) return null;
  const systems = Object.entries(res.bySystem).map(([slug, f]) => ({ slug, source: f.source, types: f.types, seams: f.seams, dump: f.dump, tests: f.tests }));
  return systems.length ? { computed: res.figures.computed, systems } : null;
}

/* where the figures and the public surface read at the same commit count otherwise (a reading that drifted apart): the public types and
   the seams of the systems the surface holds */
function disagreements(res, surface) {
  if (!res || !res.figures || !surface || typeof surface !== "object" || !Array.isArray(surface.types)) return [];
  if (surface.computed && !sameSha(surface.computed.sha, res.figures.computed.sha)) return [];
  const covered = [...new Set(surface.types.map(t => t && t.system).filter(Boolean))];
  const T = surface.types.filter(t => t && TYPE_KINDS.includes(t.kind)), fixture = f => /(^|\/)src\/(testFixtures|[A-Za-z]*TestFixtures)\//.test(String(f || ""));
  const sPub = T.length, sSeams = T.filter(t => !fixture(t.file) && isSeamKind(t.kind, t.mods)).length;
  const mPub = covered.reduce((a, s) => a + (res.bySystem[s] ? res.bySystem[s].types.public : 0), 0), mSeams = covered.reduce((a, s) => a + (res.bySystem[s] ? res.bySystem[s].seams : 0), 0);
  const out = [];
  if (sPub !== mPub) out.push(`public top-level types of ${covered.join(", ")}: the figures count ${mPub}, the surface ${sPub}`);
  if (sSeams !== mSeams) out.push(`seams of ${covered.join(", ")}: the figures count ${mSeams}, the surface ${sSeams}`);
  return out;
}

/* ---------- the stamp history ---------- */
const sameSha = (a, b) => typeof a === "string" && typeof b === "string" && /^[0-9a-f]{7,40}$/.test(a) && /^[0-9a-f]{7,40}$/.test(b) && (a.startsWith(b) || b.startsWith(a));
function committedState(o) {
  const git = o.git || gitOf(o.root);
  let t; try { t = git(["show", `HEAD:./${String(o.rel).replace(/\\/g, "/").replace(/^\.\/+/, "")}`]); } catch (e) { return { state: null, why: `HEAD holds no ${o.rel} (${e.message})` }; }
  try { const s = JSON.parse(String(t)); return s && typeof s === "object" && !Array.isArray(s) ? { state: s, why: null } : { state: null, why: `the committed ${o.rel} is not an object` }; }
  catch (e) { return { state: null, why: `the committed ${o.rel} does not parse (${e.message})` }; }
}
const pointOf = (f, asIs) => ({ sha: asIs.sha, date: asIs.date, source: f.source, types: f.types, seams: f.seams, dump: f.dump, tests: f.tests });
function stampHistory(o) {
  const base = o.base && typeof o.base === "object" ? o.base : null, asIs = o.asIs || {};
  let pts = [];
  if (base && Array.isArray(base.figureStamps) && !figureStampsProblems(base.figureStamps).length) pts = base.figureStamps.slice();
  else if (base && base.figures && base.asIs && !isRepositoryForm(base.figures) && !figuresProblems(base.figures).length && sameSha(base.figures.computed.sha, base.asIs.sha) && typeof base.asIs.date === "string") pts = [pointOf(base.figures, base.asIs)];
  if (o.supersede && base && base.asIs) pts = pts.filter(p => !sameSha(p.sha, base.asIs.sha));
  pts = pts.filter(p => !sameSha(p.sha, asIs.sha));
  if (o.figures) pts.push(pointOf(o.figures, asIs));
  return pts;
}

/* ---------- the form ---------- */
const isNat = x => Number.isInteger(x) && x >= 0, isStr = x => typeof x === "string" && x.length > 0;
function fieldProblems(v, w, at, required) {
  const has = k => Object.prototype.hasOwnProperty.call(v, k);
  if (required || has("source")) { if (!v.source || typeof v.source !== "object" || !isNat(v.source.files) || !isNat(v.source.lines)) at(`${w}.source`, "is not {files, lines}"); else if (!v.source.files && v.source.lines) at(`${w}.source`, "counts lines in no file"); }
  if (required || has("types")) { if (!v.types || typeof v.types !== "object" || !isNat(v.types.public) || !isNat(v.types.internal)) at(`${w}.types`, "is not {public, internal}"); }
  if (required || has("seams")) { if (!isNat(v.seams)) at(`${w}.seams`, "is not a count"); else if (v.types && isNat(v.types.public) && v.seams > v.types.public) at(`${w}.seams`, "counts more seams than public types"); }
  if (required && !has("dump")) at(`${w}.dump`, "is missing (null: no ABI dump)");
  else if (has("dump") && v.dump !== null && (!v.dump || typeof v.dump !== "object" || !isNat(v.dump.lines) || !isNat(v.dump.classes) || !isNat(v.dump.members))) at(`${w}.dump`, "is neither null nor {lines, classes, members}");
  if (required && !has("tests")) at(`${w}.tests`, "is missing (null: the paths cover no test file)");
  else if (has("tests") && v.tests !== null) { if (!v.tests || typeof v.tests !== "object" || !isNat(v.tests.classes) || !isNat(v.tests.tests)) at(`${w}.tests`, "is neither null nor {classes, tests}"); else if (v.tests.classes > v.tests.tests) at(`${w}.tests`, "counts more test classes than tests"); }
}
const capped = (p, what) => p.length > 8 ? [...p.slice(0, 8), `and ${p.length - 8} more problems of the ${what}'s form`] : p;
function figuresProblems(v) {
  const p = [], at = (w, what) => p.push(`figures${w} ${what}`);
  if (!v || typeof v !== "object" || Array.isArray(v)) return ["figures is not an object"];
  if (!v.computed || typeof v.computed !== "object" || !isStr(v.computed.sha) || !isStr(v.computed.from)) at(".computed", "is not {sha, from}");
  /* the repository state board's form, told apart by its systems list: each system's five figures, a system once */
  if (Object.prototype.hasOwnProperty.call(v, "systems")) {
    if (!Array.isArray(v.systems) || !v.systems.length) at(".systems", "is not a list of systems");
    else { const seen = new Set(); v.systems.forEach((x, i) => { const w = `.systems[${i}]`; if (!x || typeof x !== "object" || Array.isArray(x)) return at(w, "is not an object");
      if (!isStr(x.slug)) at(`${w}.slug`, "is not a registry slug"); else { if (seen.has(x.slug)) at(`${w}.slug`, `is ${x.slug} again: a system once`); seen.add(x.slug); }
      fieldProblems(x, w, at, true); }); }
    ["source", "types", "seams", "dump", "tests"].filter(k => Object.prototype.hasOwnProperty.call(v, k)).forEach(k => at(`.${k}`, "is a board's figure beside the systems list: the repository form holds each system's"));
    return capped(p, "figures");
  }
  fieldProblems(v, "", at, true);
  return capped(p, "figures");
}
const isRepositoryForm = v => !!v && typeof v === "object" && Object.prototype.hasOwnProperty.call(v, "systems");
function figureStampsProblems(v) {
  const p = [], at = (w, what) => p.push(`figureStamps${w} ${what}`);
  if (!Array.isArray(v)) return ["figureStamps is not a list"];
  const seen = new Set();
  v.forEach((x, i) => { const w = `[${i}]`; if (!x || typeof x !== "object" || Array.isArray(x)) return at(w, "is not an object");
    if (!isStr(x.sha)) at(`${w}.sha`, "is not a commit"); else { if (seen.has(x.sha)) at(`${w}.sha`, `is ${x.sha} again: one point per recorded stamp`); seen.add(x.sha); }
    if (!isStr(x.date) || isNaN(Date.parse(x.date))) at(`${w}.date`, "is not a date");
    fieldProblems(x, w, at, true); });
  return capped(p, "figureStamps");
}

module.exports = { computeFigures, figuresFor, repositoryFigures, isRepositoryForm, drawnSystems, ownerOf, topDeclarations, testsIn, rawLines, isSeamKind, disagreements, committedState, pointOf, stampHistory, figuresProblems, figureStampsProblems, sameSha, TYPE_KINDS, clear: () => cache.clear() };
