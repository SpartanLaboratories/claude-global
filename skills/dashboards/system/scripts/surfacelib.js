// The public surface of a repository's Kotlin modules at one commit, as a state board records it (state.json surface; system/RULES.md §2,
// §10): not a command. apply-state.js writes it at the stamp; statelib.js and check-board.js check its form through surfaceProblems().
// Everything is read from git at the stamped commit (git ls-tree and git cat-file, read only): the modules (each folder with a Gradle build
// file, an included build with its own settings file left out), their build files (explicit-API mode, the version), their ABI dumps (the
// binary-compatibility validator's api/<module>.api, read through dumplib.js) and their main and test-fixture Kotlin sources. The registry
// is the one being written (the caller passes it), never read from git at the stamp: a registry written after the stamped commit
// (the document-landing commit) names systems the commit's own registry does not.
//   surfaceFor({ root, sha, short?, reg, slug, git? })
//        the surface block of the board of registry entry slug: null when the board draws no system with a published or unreleased artifact
//        (its own or an ancestor's registry entry: published, a version; or unreleased: true; a planned system has no code) or none of them
//        has a public top-level declaration; throws, saying why, when git cannot read the commit or a dump does not parse: the error's
//        message for the writer's notes, its reason as a board may say it (no path, no git output). git(args, input) stands in for git in
//        the cases.
//   errorSurface(reg, slug, short, reason)   the error form of a surface that could not be read ({computed: {sha, from: null, error}, …})
//   siteOf(reg, slug)                the site root a board links to: the system's referenceSite, else its nearest ancestor's, else the repository's
//   readTree({ root, sha, git? })    the modules at the commit, parsed (cached per root and commit)
//   parseKotlin(text)                one file's top-level declarations: { pkg, jvmName, decls: [...], scopes }
//   strip(text)                      the text with comments and string literals blanked, lines kept: { code, docs }
//   surfaceProblems(surface)         the form of a surface block: a list of problems, empty when it is in its form
//   qualifies(reg, slug)             whether a registry entry has a published or unreleased artifact, its own or an ancestor's
//   drawnSystems(reg, slug)          the registry entries a board draws: a repository state board every system, a supersystem board itself and
//                                    every entry under it, a system board itself and the entries under it drawn on its board
// What it records: every public top-level declaration (a declaration with no visibility modifier is public, as Kotlin has it; explicit-API
// mode only enforces the modifier) of the main and test-fixture source sets of the systems the board draws, each mapped to its system by the
// registry's longest matching path; its source set and its page in the generated reference (Dokka's layout); its kind and modifiers;
// where its tier was read (tierFrom) and the tier only from what the code marks: the KDoc tier sentence (a bold
// "Stable Core", "Supported Extension" or "Experimental", with a parenthesised qualifier, quoted verbatim to the end of its paragraph, with
// its line), else @SupportedExtension, else an opt-in marker (an annotation class the repository declares with @RequiresOptIn) on the
// declaration ("Experimental"), else a subclass gate (@SubclassOptInRequired: "Experimental (subclass)" on a class, "(implement)" on an
// interface); with none, tier null ("? not marked"), never defaulted (R-131); its supertypes; and from the module's dump, where there is one,
// whether it is in it, its nested classes and members, the classes that name it as a supertype, and the members of other classes that take
// it or return it; where no dump covers a declaration, its implementations and the members that take it are read from the source, marked so;
// and the seams of systems the board does not draw that a member of its systems takes (taken).
"use strict";
const cp = require("child_process");
const D = require("./dumplib.js");

/* ---------- git, read only ---------- */
/* an error with its reason as a board may say it (no machine's path, no git output): the surface's error form carries the reason, the
   writer's notes the message */
const failure = (message, reason) => Object.assign(new Error(message), { reason: reason || message });
function gitOf(root) {
  return (args, input) => {
    const r = cp.spawnSync("git", ["-C", root, ...args], { input, maxBuffer: 1 << 30, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    if (r.error) throw failure(`git cannot be run (${r.error.code || r.error.message})`, "git could not be run");
    if (r.status !== 0) throw failure(`git ${args[0]} failed: ${String(r.stderr || "").trim().split(/\r?\n/)[0] || "exit " + r.status}`, "git could not read the commit");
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

/* ---------- Kotlin, read without a compiler ---------- */
/* The text with comments and string literals (their templates included) blanked to spaces, every newline kept, so braces and parentheses
   count only in code; and every KDoc block ({ start, end } lines, 1-based, and its raw text). */
function strip(src) {
  const t = String(src == null ? "" : src).replace(/\r\n?/g, "\n"), n = t.length, out = new Array(n), docs = [], stack = [];
  let mode = "code", i = 0, line = 1;
  const blank = k => { out[k] = t[k] === "\n" ? "\n" : " "; if (t[k] === "\n") line++; };
  while (i < n) {
    const c = t[i], d = t[i + 1];
    /* a line ends a line comment, and a plain string left open (Kotlin's never spans lines: the reader is not led astray for the rest of the file) */
    if (c === "\n") { out[i++] = "\n"; line++; if (mode === "line" || mode === "str") mode = "code"; continue; }
    if (mode === "line") { out[i++] = " "; continue; }
    if (mode === "code") {
      if (c === "/" && d === "/") { out[i] = out[i + 1] = " "; i += 2; mode = "line"; continue; }
      if (c === "/" && d === "*") {
        const isDoc = t[i + 2] === "*" && t[i + 3] !== "/", start = line, from = i; let depth = 0;
        while (i < n) {
          if (t[i] === "/" && t[i + 1] === "*") { out[i] = out[i + 1] = " "; i += 2; depth++; continue; }
          if (t[i] === "*" && t[i + 1] === "/") { out[i] = out[i + 1] = " "; i += 2; if (!--depth) break; continue; }
          blank(i); i++;
        }
        if (isDoc && !stack.length) docs.push({ start, end: line, text: t.slice(from, i) });
        continue;
      }
      if (c === '"') { if (d === '"' && t[i + 2] === '"') { blank(i); blank(i + 1); blank(i + 2); i += 3; mode = "raw"; } else { blank(i); i++; mode = "str"; } continue; }
      /* a backticked name (`the caller's order`): copied as it is, but a brace or parenthesis inside it becomes a space, and an apostrophe
         or a quote inside it starts nothing; with no closing backtick on its line, the backtick is an ordinary character */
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
  return { code: out.join(""), docs, raw: t };
}

const MODS = ["public", "internal", "private", "protected", "sealed", "abstract", "open", "data", "value", "enum", "annotation", "fun", "inline", "final", "expect", "actual", "const", "suspend", "operator", "infix", "tailrec", "lateinit", "external", "inner", "override", "noinline", "crossinline"];
const DECL = new RegExp(`^((?:(?:${MODS.join("|")})\\s+)*)(class|interface|object|fun|val|var|typealias)\\b`);
const VIS = ["public", "internal", "private", "protected"];
const TIER = /\*\*(Stable Core|Supported Extension|Experimental)(?: \(([a-z]+)\))?/;
const isFnKind = k => k === "fun" || k === "val" || k === "var";

/* the text between brackets that open at s[i], balanced over () <> [] (an arrow's ">" left alone): the index after the closing one */
function skipBalanced(s, i) {
  const open = s[i], close = { "(": ")", "<": ">", "[": "]" }[open]; let d = 0;
  for (let k = i; k < s.length; k++) { const c = s[k]; if (c === open) d++; else if (c === close && !(close === ">" && s[k - 1] === "-")) { d--; if (!d) return k + 1; } }
  return s.length;
}
/* the commas of a list at its own level */
function splitTop(s) {
  const out = []; let d = 0, cur = "";
  for (let k = 0; k < s.length; k++) { const c = s[k]; if ("(<[".includes(c)) d++; else if (")]".includes(c) || (c === ">" && s[k - 1] !== "-")) d--; if (c === "," && d === 0) { out.push(cur); cur = ""; } else cur += c; }
  if (cur.trim()) out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
}
const simpleType = x => String(x).trim().split(/\s+by\s+/)[0].replace(/<.*$/s, "").replace(/\(.*$/s, "").replace(/\?$/, "").trim().split(".").pop();
/* a declaration's header: its text from the keyword to its body's brace, its "=", or its end (continued over lines while a bracket is open
   or the next line continues it) */
function headerOf(lines, k, from) {
  let s = "", d = 0;
  for (let j = k; j < Math.min(lines.length, k + 60); j++) {
    const L = j === k ? lines[j].slice(from) : lines[j];
    for (let x = 0; x < L.length; x++) { const c = L[x]; if (c === "(" || c === "[") d++; else if (c === ")" || c === "]") d--; else if (d === 0 && (c === "{" || (c === "=" && L[x + 1] !== ">" && L[x - 1] !== "!" && L[x - 1] !== "<" && L[x - 1] !== ">" && L[x + 1] !== "="))) return { text: s, end: j, brace: c === "{" }; s += c; }
    s += " ";
    const next = (lines[j + 1] || "").trim();
    if (d > 0) continue;
    if (/[,:(<]\s*$/.test(L) || /^(:|,|where\b|\)|\.)/.test(next)) continue;
    return { text: s, end: j, brace: false };
  }
  return { text: s, end: k, brace: false };
}
/* the supertypes in a class header, after its name and primary constructor */
function supersOf(h, name) {
  let d = 0, ang = 0; const start = h.indexOf(name) >= 0 ? h.indexOf(name) + name.length : 0;
  for (let k = start; k < h.length; k++) {
    const c = h[k];
    if (c === "(") d++; else if (c === ")") d--; else if (c === "<" && d === 0) ang++; else if (c === ">" && d === 0 && h[k - 1] !== "-") ang--;
    else if (c === ":" && d === 0 && ang === 0) return splitTop(h.slice(k + 1).replace(/\bwhere\b.*$/s, "")).map(simpleType).filter(x => /^[A-Z]/.test(x));
  }
  return [];
}
/* the name a declaration's keyword introduces: a class's, a function's or property's (a receiver and type parameters skipped) */
function nameAfter(kind, s) {
  let i = 0; while (/\s/.test(s[i] || "")) i++;
  if (!isFnKind(kind)) { const m = /^`([^`]+)`|^([A-Za-z_]\w*)/.exec(s.slice(i)); return m ? (m[1] || m[2]) : null; }
  if (s[i] === "<") i = skipBalanced(s, i);
  let seg = "", ang = 0;
  for (let k = i; k < s.length; k++) { const c = s[k]; if (c === "`") { const e = s.indexOf("`", k + 1); seg += s.slice(k, e < 0 ? s.length : e + 1); k = e < 0 ? s.length : e; continue; }
    if (c === "<") ang++; else if (c === ">" && s[k - 1] !== "-") ang--;
    if (ang === 0 && (c === "(" || (kind !== "fun" && (c === ":" || c === "=")))) break; seg += c; }
  seg = seg.trim().replace(/\s+by\b.*$/, "");
  let last = "", a = 0; for (let k = 0; k < seg.length; k++) { const c = seg[k]; if (c === "<") a++; else if (c === ">") a--; if (c === "." && a === 0) last = ""; else if (a === 0 && c !== ">") last += c; }
  const m = /`([^`]+)`|([A-Za-z_]\w*)\s*$/.exec(last.trim());
  return m ? (m[1] || m[2]) : null;
}
/* the annotations that open an item at line k (over lines while their arguments run on): their texts and lines (1-based), and where the
   item itself starts (its line and column) and its text there; rest "" when only annotations stand there. A top-level item's annotations
   go on to the next line only where it starts in the first column, a member's wherever it starts */
function annotationsAt(lines, k, member) {
  const anns = [], at = []; let j = k, s = lines[k], p = 0, spare = 0;
  for (;;) {
    while (p < s.length && /\s/.test(s[p])) p++;
    if (p >= s.length) { if (!anns.length || j + 1 >= lines.length || spare++ > 3 || (!member && /^\s/.test(lines[j + 1]) && lines[j + 1].trim())) return { anns, at, line: j, col: p, rest: "" }; j++; s = lines[j]; p = 0; continue; }
    if (s[p] !== "@") return { anns, at, line: j, col: p, rest: s.slice(p) };
    spare = 0;
    const m = /^@(?:[\w]+:)?[\w.]+/.exec(s.slice(p)); if (!m) return { anns, at, line: j, col: p, rest: s.slice(p) };
    let a = m[0]; at.push(j + 1); p += m[0].length;
    if (s[p] === "(") { let d = 0; for (;;) { if (p >= s.length) { if (j + 1 >= lines.length) break; a += " "; j++; s = lines[j]; p = 0; continue; } const ch = s[p++]; a += ch; if (ch === "(") d++; else if (ch === ")" && !--d) break; } }
    anns.push(a.replace(/\s+/g, " "));
  }
}
/* the KDoc's tier sentence: the bold tier, its qualifier, and the text from it to the end of its paragraph, verbatim, with its line */
function tierOf(doc) {
  if (!doc) return null;
  const lines = doc.text.split("\n");
  for (let k = 0; k < lines.length; k++) {
    const m = TIER.exec(lines[k]); if (!m) continue;
    const para = [];
    for (let j = k; j < lines.length; j++) { const x = lines[j].replace(/^\s*\/\*\*\s?/, "").replace(/\*\/\s*$/, "").replace(/^\s*\*(?!\*)\s?/, ""); if (j > k && (!x.trim() || /^\s*@\w/.test(x))) break; para.push(x.trim()); }
    const joined = para.join(" ").replace(/\s+/g, " ").trim();
    return { tier: m[1] + (m[2] ? ` (${m[2]})` : ""), line: doc.start + k, text: joined.slice(Math.max(0, joined.indexOf("**" + m[1]))).trim() };
  }
  return null;
}
/* One file: its package, its @file:JvmName, its top-level declarations (every visibility), the classifier scopes with their members */
function parseKotlin(text) {
  const st = strip(text), lines = st.code.split("\n"), rawLines = st.raw.split("\n"), depth = [], scopesAt = [];
  let dd = 0; for (let k = 0; k < lines.length; k++) { depth.push(dd); for (const c of lines[k]) { if (c === "{") dd++; else if (c === "}") dd = Math.max(0, dd - 1); } }
  const pkg = ((/^\s*package\s+([\w.]+)/m.exec(st.code) || [])[1]) || "";
  const jvmName = ((/@file:JvmName\(\s*"([^"]+)"\s*\)/.exec(st.raw) || [])[1]) || null;
  const docEnd = new Map(st.docs.map(x => [x.end, x]));
  const docBefore = k => { for (let j = k - 1; j >= 0 && j >= k - 400; j--) { if (docEnd.has(j + 1)) { const x = docEnd.get(j + 1); return /\*\/\s*$/.test(rawLines[j]) ? x : null; } if (rawLines[j].trim()) return null; } return null; };
  const decls = [];
  /* every classifier with a body, at any depth: { name (dotted from its top-level type), depth of its body, public, line, endLine } */
  const scopes = [], open = [];
  for (let k = 0; k < lines.length; k++) {
    while (open.length && depth[k] < open[open.length - 1].depth) { open[open.length - 1].endLine = k; open.pop(); }
    const L = lines[k]; if (!L.trim()) continue;
    const top = depth[k] === 0 && !/^\s/.test(L);
    if (top && /^(package|import)\b|^@file:/.test(L)) continue;
    let a = null;
    if (top || (open.length && depth[k] === open[open.length - 1].depth)) {
      a = annotationsAt(lines, k, !top);
      const m = DECL.exec(a.rest);
      if (m && (top || /^(class|interface|object)$/.test(m[2]))) {
        const words = m[1].trim().split(/\s+/).filter(Boolean), vis = words.find(w => VIS.includes(w)) || "", mods = words.filter(w => !VIS.includes(w)).join(" ");
        let kind = m[2]; if (words.includes("annotation") && kind === "class") kind = "annotation"; else if (words.includes("enum") && kind === "class") kind = "enum"; else if (words.includes("fun") && kind === "interface") kind = "fun interface";
        const afterKw = a.rest.slice(m[0].length), name = nameAfter(m[2], afterKw);
        const h = headerOf(lines, a.line, a.col + m[0].length - m[2].length);
        const classLike = !isFnKind(m[2]) && m[2] !== "typealias";
        if (top && name && !words.includes("actual")) {
          const doc = docBefore(k);
          decls.push({ name, kind, vis, mods, line: a.line + 1, anns: a.anns, annAt: a.at, doc, header: h.text, supers: classLike ? supersOf(h.text, name) : [] });
        }
        /* every classifier is a scope, one with no body too (its primary constructor, its place among the nested); only a body opens one */
        if (classLike && name && !(top && words.includes("actual"))) {
          const parent = open.length ? open[open.length - 1] : null;
          const sc = { name: parent ? `${parent.name}.${name}` : name, top: parent ? parent.top : name, depth: h.brace ? depth[h.end] + 1 : -1, pub: !["private", "internal", "protected"].includes(vis) && (!parent || parent.pub), line: a.line + 1, header: h.text, kind, mods, endLine: h.brace ? lines.length : a.line + 1 };
          scopes.push(sc); if (h.brace) open.push(sc);
          /* a companion object or an object whose body opened on this header */
        } else if (!top && /\bcompanion\s+object\b/.test(a.rest) && h.brace) {
          const parent = open[open.length - 1]; const sc = { name: `${parent.name}.Companion`, top: parent.top, depth: depth[h.end] + 1, pub: parent.pub && !["private", "internal", "protected"].includes(vis), line: a.line + 1, header: h.text, kind: "object", mods, endLine: lines.length };
          scopes.push(sc); open.push(sc);
        }
        if (top) { k = Math.max(k, a.line); continue; }
      } else if (!top && /^\s*((?:\w+\s+)*)companion\s+object\b/.test(a.rest)) {
        const h = headerOf(lines, a.line, a.col); if (h.brace) { const parent = open[open.length - 1], nm = (/companion\s+object\s+([A-Za-z_]\w*)/.exec(a.rest) || [])[1] || "Companion";
          const sc = { name: `${parent.name}.${nm}`, top: parent.top, depth: depth[h.end] + 1, pub: parent.pub && !/\b(private|internal|protected)\b/.test(a.rest), line: a.line + 1, header: h.text, kind: "object", mods: "companion", endLine: lines.length }; scopes.push(sc); open.push(sc); }
      }
    }
  }
  return { pkg, jvmName, decls, scopes, lines, depth, rawLines };
}
/* the members of a scope at its own depth: { kind (fun | val | var | class | interface | object), name, words, line, params (fun) } */
function membersOf(file, sc) {
  const out = [], { lines, depth } = file;
  for (let k = sc.line; k < sc.endLine && k < lines.length; k++) {
    if (depth[k] !== sc.depth) continue;
    const a = annotationsAt(lines, k, true), m = DECL.exec(a.rest); if (!m) continue;
    const words = m[1].trim().split(/\s+/).filter(Boolean), kind = m[2], name = nameAfter(kind, a.rest.slice(m[0].length));
    const e = { kind, name, words, line: a.line + 1 };
    if (kind === "fun") { const s = a.rest.slice(m[0].length), at = s.indexOf("("); if (at >= 0) { let txt = s.slice(at), j = a.line; while (skipBalanced(txt, 0) >= txt.length && !/\)/.test(txt.slice(-1)) && j < a.line + 30 && j + 1 < lines.length) { j++; txt += " " + lines[j]; } e.params = txt.slice(1, skipBalanced(txt, 0) - 1); } }
    out.push(e);
    k = Math.max(k, a.line);
  }
  return out;
}
const isPublicWords = w => !w.some(x => x === "private" || x === "internal" || x === "protected");
/* the types a parameter list takes directly (a parameter typed T or T?, vararg included; a function type's parameters are not taken) */
const paramTypes = params => splitTop(params || "").map(p => { const i = p.indexOf(":"); return i < 0 ? null : simpleType(p.slice(i + 1).replace(/=.*$/s, "")); }).filter(Boolean);

/* ---------- The modules at a commit ---------- */
const MAIN_SET = /^(main|[A-Za-z]*Main|testFixtures|[A-Za-z]*TestFixtures)$/;
const isFixtureSet = s => /TestFixtures$|^testFixtures$/.test(s);
const nocomment = t => String(t || "").split(/\r?\n/).map(l => l.replace(/\/\/.*$/, "")).join("\n");
const cache = new Map();
function readTree(o) {
  const git = o.git || gitOf(o.root), key = `${o.root}\u0000${o.sha}`;
  if (!o.git && cache.has(key)) return cache.get(key);
  const files = String(git(["ls-tree", "-r", "--name-only", "-z", o.sha])).split("\0").filter(Boolean);
  const dirOf = f => f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
  const settingsDirs = files.filter(f => /(^|\/)settings\.gradle(\.kts)?$/.test(f)).map(dirOf).filter(d => d !== ".");
  const inOther = f => settingsDirs.some(d => f === d || f.startsWith(d + "/"));
  const buildDirs = [...new Set(files.filter(f => /(^|\/)build\.gradle(\.kts)?$/.test(f) && !inOther(f)).map(dirOf))].sort((a, b) => b.length - a.length);
  const moduleOf = f => buildDirs.find(d => d === "." || f.startsWith(d + "/")) || null;
  const src = files.filter(f => /\.kt$/.test(f) && !inOther(f)).map(f => { const m = moduleOf(f); if (!m) return null; const rel = m === "." ? f : f.slice(m.length + 1), seg = rel.split("/"); return seg[0] === "src" && seg.length > 2 && MAIN_SET.test(seg[1]) ? { file: f, module: m, set: seg[1] } : null; }).filter(Boolean);
  const buildFile = d => files.find(f => f === (d === "." ? "" : d + "/") + "build.gradle.kts") || files.find(f => f === (d === "." ? "" : d + "/") + "build.gradle");
  const conv = files.filter(f => inOther(f) && /\/src\/main\/(kotlin|groovy)\/[^/]+\.gradle(\.kts)?$/.test(f));
  const dumpsOf = d => { const base = d === "." ? "api/" : d + "/api/", name = d === "." ? null : d.split("/").pop(); const all = files.filter(f => f.startsWith(base) && /\.api$/.test(f) && !/\.klib\.api$/.test(f)).sort();
    return all.find(f => name && f === `${base}${name}.api`) || all.find(f => name && f === `${base}jvm/${name}.api`) || all[0] || null; };
  const modsWith = [...new Set(src.map(x => x.module))];
  const want = [...src.map(x => x.file), ...modsWith.map(buildFile).filter(Boolean), ...modsWith.map(dumpsOf).filter(Boolean), ...conv, ...["build.gradle.kts", "build.gradle", "settings.gradle.kts", "settings.gradle"].filter(f => files.includes(f))];
  const text = batch(git, o.sha, [...new Set(want)]);
  const rootBuild = nocomment(text.get("build.gradle.kts") || text.get("build.gradle") || "");
  const rootName = ((/rootProject\.name\s*=\s*["']([^"']+)["']/.exec(nocomment(text.get("settings.gradle.kts") || text.get("settings.gradle") || "")) || [])[1]) || null;
  const rootVersion = ((/^\s*version\s*=\s*["']([^"']+)["']/m.exec(rootBuild) || [])[1]) || null;
  const convText = id => { const f = conv.find(x => new RegExp(`/${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.gradle(\\.kts)?$`).test(x)); return f ? nocomment(text.get(f)) : ""; };
  const EXPLICIT = /(^|[^\w.])explicitApi\s*\(\s*\)|explicitApi\s*=\s*(ExplicitApiMode\.)?Strict\b/;
  const modules = modsWith.map(d => {
    const b = nocomment(text.get(buildFile(d)) || ""), plugins = [...b.matchAll(/\bid\s*\(\s*["']([\w.-]+)["']\s*\)/g)].map(m => m[1]);
    const explicitApi = EXPLICIT.test(b) || plugins.some(p => EXPLICIT.test(convText(p)));
    const own = (/^\s*version\s*=\s*["']([^"']+)["']/m.exec(b) || [])[1] || (/coordinates\s*\(\s*[^,()]+,\s*[^,()]+,\s*["']([^"']+)["']\s*\)/.exec(b) || [])[1] || null;
    const dumpPath = dumpsOf(d), dumpText = dumpPath ? text.get(dumpPath) : null;
    let dump = null;
    if (dumpPath) {
      if (dumpText == null) throw failure(`the ABI dump ${dumpPath} cannot be read at ${o.sha}`, `the ABI dump ${dumpPath} could not be read`);
      dump = D.parse(dumpText);
      if (!dump.classes.size && dumpText.split(/\r?\n/).some(l => l.trim())) throw failure(`the ABI dump ${dumpPath} does not parse: no class could be read from it`, `the ABI dump ${dumpPath} does not parse`);
    }
    /* project: the Gradle project's name, which names the module's folder in the generated reference */
    return { dir: d, module: d === "." ? (rootName || ".") : d, project: d === "." ? rootName : d.split("/").pop(), explicitApi, version: own || rootVersion || null, dumpPath, dump };
  });
  const byDir = new Map(modules.map(m => [m.dir, m]));
  const parsed = src.map(x => { const t = text.get(x.file); return t == null ? null : { ...x, mod: byDir.get(x.module), ...parseKotlin(t) }; }).filter(Boolean);
  const r = { sha: o.sha, modules, files: parsed };
  if (!o.git) cache.set(key, r);
  return r;
}

/* ---------- The registry ---------- */
const boardOf = e => e && (typeof e.board === "string" && e.board.trim() ? e.board : typeof e.page === "string" && e.page.trim() ? e.page : null);
function ancestors(systems, e) { const out = []; for (let x = e, n = 0; x && x.parent && n < 64; n++) { x = systems.find(y => y.slug === x.parent); if (x) out.push(x); } return out; }
const isUnder = (systems, anc, e) => ancestors(systems, e).some(x => x.slug === anc);
function qualifies(reg, slug) {
  const systems = (reg && reg.systems) || [], e = systems.find(x => x.slug === slug);
  if (!e || e.kind === "repo" || e.status === "planned") return false;
  return [e, ...ancestors(systems, e)].filter(x => x.kind !== "repo").some(x => (typeof x.published === "string" && x.published.trim()) || x.unreleased === true);
}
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

/* ---------- The surface ---------- */
function surfaceFor(o) {
  const reg = o.reg, systems = (reg && Array.isArray(reg.systems)) ? reg.systems : [];
  const drawn = drawnSystems(reg, o.slug).filter(e => qualifies(reg, e.slug)), slugs = new Set(drawn.map(e => e.slug));
  if (!drawn.length) return null;
  const tree = readTree(o), owner = ownerOf(systems), short = o.short || String(o.sha).slice(0, 7);
  /* every top-level declaration of the commit, with its file, module and system */
  const all = [];
  tree.files.forEach(f => f.decls.forEach(d => all.push({ ...d, f, file: f.file, set: f.set, system: owner(f.file), pub: d.vis === "" || d.vis === "public", full: (f.pkg ? f.pkg.replace(/\./g, "/") + "/" : "") + d.name })));
  /* the opt-in markers the repository declares: annotation classes with @RequiresOptIn */
  const markers = new Set(all.filter(d => d.kind === "annotation" && d.anns.some(a => /^@(kotlin\.)?RequiresOptIn\b/.test(a))).map(d => d.name));
  const dumps = tree.modules.filter(m => m.dump);
  /* a dump class's system: its top-level type's, or its file facade's */
  const byFull = new Map(all.filter(d => !isFnKind(d.kind)).map(d => [d.full, d]));
  const facade = new Map(); tree.files.forEach(f => { const stem = f.jvmName || (f.file.split("/").pop().replace(/\.kt$/, "") + "Kt"); facade.set((f.pkg ? f.pkg.replace(/\./g, "/") + "/" : "") + stem, f); });
  const sysOfFull = full => { const top = String(full).split("$")[0]; if (byFull.has(top)) return byFull.get(top).system; if (facade.has(top)) return owner(facade.get(top).file); return null; };
  const sysOfOwnerName = (dump, ownerDotted) => { const c = [...dump.classes.values()].find(x => x.name.replace(/\$/g, ".") === ownerDotted); return c ? sysOfFull(c.full) : null; };
  const inDumpOf = d => {
    const m = d.f.mod; if (!m || !m.dump) return null;
    if (isFixtureSet(d.set)) return false;
    if (d.kind === "typealias") return null;
    if (!isFnKind(d.kind)) return m.dump.classes.has(d.full);
    const stem = (d.f.pkg ? d.f.pkg.replace(/\./g, "/") + "/" : "") + (d.f.jvmName || (d.file.split("/").pop().replace(/\.kt$/, "") + "Kt")), c = m.dump.classes.get(stem); if (!c) return false;
    const cap = d.name.charAt(0).toUpperCase() + d.name.slice(1), names = d.kind === "fun" ? [d.name] : [`get${cap}`, d.name, `set${cap}`];
    return c.members.some(x => names.some(nm => new RegExp(`\\b(fun|field) ${nm.replace(/[$]/g, "\\$")}(-[\\w-]{7})?(\\$default)? `).test(x)));
  };
  all.forEach(d => { d.inDump = inDumpOf(d); });
  const covered = d => d.inDump === true;
  const pubAll = all.filter(d => d.pub);
  /* the source's members that take a type, where no dump covers them: public functions of public classifiers and top-level public
     functions whose parameters take it, and public classes whose primary constructor does */
  const srcTakers = [];
  tree.files.forEach(f => {
    const noDump = !f.mod || !f.mod.dump || isFixtureSet(f.set);
    if (!noDump) return;
    f.decls.filter(d => d.kind === "fun" && (d.vis === "" || d.vis === "public")).forEach(d => { const h = d.header, i = h.indexOf("("); if (i >= 0) srcTakers.push({ member: `${d.name}()`, system: owner(f.file), takes: paramTypes(h.slice(i + 1, skipBalanced(h, i) - 1)) }); });
    f.scopes.filter(sc => sc.pub).forEach(sc => {
      /* a primary constructor: the class's name, its type parameters, then "(" or "<annotations> <visibility> constructor(" */
      if (sc.kind === "class" || sc.kind === "enum") { const h = sc.header, nm = sc.name.split(".").pop(), at = h.search(new RegExp(`\\b${nm}\\b`)); let rest = at >= 0 ? h.slice(at + nm.length) : "";
        if (/^\s*</.test(rest)) rest = rest.slice(skipBalanced(rest, rest.indexOf("<")));
        const pm = /^\s*((?:@[\w.]+(?:\([^)]*\))?\s+)*(?:(public|internal|private|protected)\s+)?constructor\s*)?\(/.exec(rest);
        if (pm && !/^(internal|private|protected)$/.test(pm[2] || "")) { const i = pm[0].length - 1; srcTakers.push({ member: `${sc.name}(…)`, system: owner(f.file), takes: paramTypes(rest.slice(i + 1, skipBalanced(rest, i) - 1)) }); } }
      membersOf(f, sc).filter(x => x.kind === "fun" && isPublicWords(x.words) && x.params != null).forEach(x => srcTakers.push({ member: `${sc.name}.${x.name}`, system: owner(f.file), takes: paramTypes(x.params) }));
    });
  });
  /* a declaration's tier, only from what the code marks, and where it was read (tierFrom): the KDoc's sentence, @SupportedExtension, an
     opt-in marker, a subclass gate; a marker's tier quoted by the line of the annotation that marks it; none: null ("? not marked") */
  const tierInfo = d => {
    /* a tier's own marker (an opt-in marker, the SupportedExtension annotation) defines the tier in its KDoc: that is no tier of its own */
    const isMarker = d.kind === "annotation" && (markers.has(d.name) || d.name === "SupportedExtension");
    const t = isMarker ? null : tierOf(d.doc), supportedExtension = d.anns.some(a => /^@([\w.]+\.)?SupportedExtension\b/.test(a));
    const gate = ((d.anns.map(a => /^@(?:kotlin\.)?SubclassOptInRequired\(\s*([\w.]+)::class/.exec(a)).find(Boolean)) || [])[1] || null;
    const optIn = (d.anns.map(a => /^@([\w.]+)$|^@([\w.]+)\(/.exec(a)).filter(Boolean).map(m => (m[1] || m[2]).split(".").pop()).find(n => markers.has(n))) || null;
    const annLine = re => { const i = d.anns.findIndex(a => re.test(a)); return i >= 0 ? d.annAt[i] : d.line; };
    const r = { tier: null, tierFrom: null, tierLine: null, tierText: null, gate, optIn, supportedExtension };
    if (t) Object.assign(r, { tier: t.tier, tierFrom: "sentence", tierLine: t.line, tierText: t.text });
    else if (supportedExtension) Object.assign(r, { tier: "Supported Extension", tierFrom: "supported-extension", tierLine: annLine(/^@([\w.]+\.)?SupportedExtension\b/) });
    else if (optIn) Object.assign(r, { tier: "Experimental", tierFrom: "opt-in", tierLine: annLine(new RegExp(`^@([\\w.]+\\.)?${optIn}\\b`)) });
    else if (gate) Object.assign(r, { tier: /interface/.test(d.kind) ? "Experimental (implement)" : "Experimental (subclass)", tierFrom: "subclass-gate", tierLine: annLine(/SubclassOptInRequired/) });
    return r;
  };
  /* the members of other classes that take a classifier (the dumps', then the source's where no dump covers them) and return it */
  const takersOf = d => {
    const plugs = [], returnedBy = [];
    dumps.forEach(mm => { if (!mm.dump.classes.has(d.full)) return;
      D.membersTaking(mm.dump, d.full).forEach(x => { if (!plugs.some(y => y.member === x.member)) plugs.push({ member: x.member, system: sysOfOwnerName(mm.dump, x.owner), where: "dump" }); });
      D.membersReturning(mm.dump, d.full).forEach(x => { if (!returnedBy.some(y => y.member === x.member)) returnedBy.push({ member: x.member, system: sysOfOwnerName(mm.dump, x.owner) }); }); });
    srcTakers.filter(x => x.takes.includes(d.name) && !x.member.startsWith(d.name + ".") && x.member !== `${d.name}(…)`).forEach(x => { if (!plugs.some(y => y.member === x.member)) plugs.push({ member: x.member, system: x.system, where: "source" }); });
    return { plugs, returnedBy };
  };
  /* its page in the generated reference, relative to the site root (Dokka's HTML layout): <project>/<package>/<-kebab-name>/index.html for
     a classifier, <project>/<package>/<-kebab-name>.html for a function or property, each capital "-" and its lower case; null where the
     package (the default package) or the module's project is not known */
  const kebab = n => String(n).replace(/[A-Z]/g, ch => "-" + ch.toLowerCase());
  const refOf = d => { const proj = d.f.mod && d.f.mod.project; if (!proj || !d.f.pkg) return null; return `${proj}/${d.f.pkg}/${kebab(d.name)}${isFnKind(d.kind) ? ".html" : "/index.html"}`; };
  const isSeam = d => !isFnKind(d.kind) && d.kind !== "typealias" && (/interface/.test(d.kind) || (d.kind === "class" && /\b(abstract|open)\b/.test(d.mods))) && !/\bsealed\b/.test(d.mods);
  const types = [], functions = [];
  const mine = all.filter(d => d.pub && d.system && slugs.has(d.system));
  mine.forEach(d => {
    const { tier, tierFrom, tierLine, tierText, gate, optIn, supportedExtension } = tierInfo(d);
    /* a function named as a class (a factory function) is not that class: only a classifier reads its own dump class */
    const m = d.f.mod, dump = m && m.dump, classLike = !isFnKind(d.kind) && d.kind !== "typealias", self = dump && classLike && d.inDump === true ? dump.classes.get(d.full) : null;
    const own = dump && classLike ? [...dump.classes.values()].filter(c => c.full === d.full || c.full.startsWith(d.full + "$")) : [];
    let nested = [], members = null;
    if (self) { nested = own.filter(c => c !== self).map(c => c.name.split("$").slice(1).join(".")); members = own.reduce((a, c) => a + c.members.length, 0); }
    else if (classLike) nested = d.f.scopes.filter(sc => sc.top === d.name && sc.name !== d.name && sc.pub).map(sc => sc.name.split(".").slice(1).join("."));
    let supers = d.supers.slice(); if (!supers.length && self) supers = self.supers.map(s => s.split("/").pop().replace(/\$/g, ".")).filter(s => !/^(Object|Enum|Annotation|Record)$/.test(s));
    const implementers = [], hooks = []; let plugs = [], returnedBy = [];
    if (classLike) {
      const ambiguous = pubAll.filter(x => x.name === d.name && !isFnKind(x.kind)).length > 1;
      dumps.forEach(mm => { if (!mm.dump.classes.has(d.full)) return; D.implementationsOf(mm.dump, d.full).forEach(x => { if (!implementers.some(y => y.name === x.name)) implementers.push({ name: x.name, nested: x.nested, system: sysOfFull(x.full), where: "dump" }); }); });
      all.filter(x => x !== d && !covered(x) && !isFnKind(x.kind) && x.pub && x.supers.includes(d.name) && (!ambiguous || x.f.pkg === d.f.pkg)).forEach(x => { if (!implementers.some(y => y.name === x.name)) implementers.push({ name: x.name, nested: false, system: x.system, where: "source" }); });
      /* a public nested classifier no dump covers (a module with no dump, a test fixture) */
      tree.files.filter(f => !f.mod || !f.mod.dump || isFixtureSet(f.set)).forEach(f => f.scopes.filter(sc => sc.pub && sc.name.includes(".") && (!ambiguous || f.pkg === d.f.pkg) && supersOf(sc.header, sc.name.split(".").pop()).includes(d.name)).forEach(sc => {
        if (!implementers.some(y => y.name === sc.name)) implementers.push({ name: sc.name, nested: sc.top === d.name, system: owner(f.file), where: "source" }); }));
      ({ plugs, returnedBy } = takersOf(d));
      if (d.kind === "class" && /\b(abstract|open)\b/.test(d.mods)) { const sc = d.f.scopes.find(s => s.name === d.name); if (sc) membersOf(d.f, sc).filter(x => isFnKind(x.kind) && (x.words.includes("abstract") || x.words.includes("open")) && !x.words.includes("private") && !x.words.includes("internal")).forEach(x => hooks.push({ name: x.name, how: x.words.includes("abstract") ? "abstract" : "open", kind: x.kind, protected: x.words.includes("protected"), line: x.line })); }
    }
    types.push({ name: d.name, kind: d.kind, mods: d.mods, system: d.system, set: d.set, file: d.file, line: d.line, ref: refOf(d), tier, tierFrom, tierLine, tierText, gate, optIn, supportedExtension, supers, inDump: d.inDump, nested, members, implementers, plugs, returnedBy, hooks });
    if (isFnKind(d.kind)) functions.push({ name: d.name, kind: d.kind, system: d.system, file: d.file, line: d.line, inDump: d.inDump });
  });
  if (!types.length) return null;
  const order = new Map(systems.map((e, i) => [e.slug, i])), cmp = (a, b) => (order.get(a.system) - order.get(b.system)) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.line - b.line;
  types.sort(cmp); functions.sort(cmp);
  const usedMods = new Set(mine.map(d => d.f.module));
  const modules = tree.modules.filter(m => usedMods.has(m.dir)).sort((a, b) => a.module < b.module ? -1 : a.module > b.module ? 1 : 0)
    .map(m => ({ module: m.module, explicitApi: m.explicitApi, version: m.version, dump: m.dump ? { path: m.dumpPath, ...D.summary(m.dump) } : null }));
  /* the seams of other systems (public interfaces, abstract or open classes, not sealed, of a system the board does not draw) that a member of
     the board's systems takes, with those members */
  const taken = all.filter(d => d.pub && isSeam(d) && !slugs.has(d.system)).map(d => {
    const plugs = takersOf(d).plugs.filter(p => p.system && slugs.has(p.system)); if (!plugs.length) return null;
    const ti = tierInfo(d);
    return { name: d.name, kind: d.kind, mods: d.mods, system: d.system, tier: ti.tier, tierFrom: ti.tierFrom, tierText: ti.tierText, gate: ti.gate, plugs, _f: d.file, _l: d.line };
  }).filter(Boolean);
  const ord = s => (order.has(s) ? order.get(s) : systems.length);
  taken.sort((a, b) => (ord(a.system) - ord(b.system)) || (a._f < b._f ? -1 : a._f > b._f ? 1 : 0) || a._l - b._l).forEach(x => { delete x._f; delete x._l; });
  return { computed: { sha: short, from: "git" }, referenceSite: siteOf(reg, o.slug), modules, types, functions, taken };
}
/* the error form: a surface that could not be read, with its reason as a board may say it */
const errorSurface = (reg, slug, short, reason) => ({ computed: { sha: short, from: null, error: reason }, referenceSite: siteOf(reg, slug), modules: [], types: [], functions: [], taken: [] });
/* the site root a board links to: its system's own referenceSite, else its nearest ancestor's, else the repository's entry's; null for none */
function siteOf(reg, slug) {
  const systems = (reg && Array.isArray(reg.systems)) ? reg.systems : [], ok = v => typeof v === "string" && /^https:\/\/[^\s"'<>]+\/$/.test(v);
  for (let e = systems.find(x => x.slug === slug), n = 0; e && n < 64; e = e.parent ? systems.find(x => x.slug === e.parent) : null, n++) if (ok(e.referenceSite)) return e.referenceSite;
  const repo = systems.find(x => x.kind === "repo"); return repo && ok(repo.referenceSite) ? repo.referenceSite : null;
}

/* ---------- The form ---------- */
const TIER_VALUE = /^(Stable Core|Supported Extension|Experimental)( \([a-z]+\))?$/;
const TIER_FROM = ["sentence", "supported-extension", "opt-in", "subclass-gate"];
const KINDS = ["class", "interface", "fun interface", "object", "enum", "annotation", "typealias", "fun", "val", "var"];
function surfaceProblems(v) {
  const p = [], at = (path, what) => p.push(`surface${path} ${what}`);
  const isStr = x => typeof x === "string" && x.length > 0, isNat = x => Number.isInteger(x) && x >= 0, strOrNull = x => x === null || isStr(x), intOrNull = x => x === null || (Number.isInteger(x) && x > 0);
  if (!v || typeof v !== "object" || Array.isArray(v)) return ["surface is not an object"];
  const site = x => x === null || (typeof x === "string" && /^https:\/\/[^\s"'<>]+\/$/.test(x));
  if (!site(v.referenceSite)) at(".referenceSite", "is neither null nor an absolute https URL ending in \"/\"");
  ["modules", "types", "functions", "taken"].forEach(k => { if (!Array.isArray(v[k])) at(`.${k}`, "is not a list"); });
  /* the error form: a surface that could not be read, its reason given, nothing else recorded */
  if (v.computed && typeof v.computed === "object" && v.computed.from === null) {
    if (!isStr(v.computed.sha) || !isStr(v.computed.error)) at(".computed", "is not {sha, from: null, error} (a surface that could not be read)");
    ["modules", "types", "functions", "taken"].forEach(k => { if (Array.isArray(v[k]) && v[k].length) at(`.${k}`, "is not empty in a surface that could not be read"); });
    return p;
  }
  if (!v.computed || typeof v.computed !== "object" || !isStr(v.computed.sha) || !isStr(v.computed.from)) at(".computed", "is not {sha, from}");
  (Array.isArray(v.modules) ? v.modules : []).forEach((m, i) => {
    const w = `.modules[${i}]`; if (!m || typeof m !== "object") return at(w, "is not an object");
    if (!isStr(m.module)) at(`${w}.module`, "is not a string"); if (typeof m.explicitApi !== "boolean") at(`${w}.explicitApi`, "is not true or false");
    if (!strOrNull(m.version)) at(`${w}.version`, "is neither a string nor null");
    if (m.dump !== null && (!m.dump || typeof m.dump !== "object" || !isStr(m.dump.path) || !isNat(m.dump.lines) || !isNat(m.dump.classes) || !isNat(m.dump.members))) at(`${w}.dump`, "is neither null nor {path, lines, classes, members}");
  });
  const list = (x, w, fn) => { if (!Array.isArray(x)) return at(w, "is not a list"); x.forEach((y, j) => fn(y, `${w}[${j}]`)); };
  const where = (x, w) => { if (x !== "dump" && x !== "source") at(w, "is neither dump nor source"); };
  (Array.isArray(v.types) ? v.types : []).forEach((t, i) => {
    const w = `.types[${i}]`; if (!t || typeof t !== "object") return at(w, "is not an object");
    if (!isStr(t.name)) at(`${w}.name`, "is not a string"); if (!KINDS.includes(t.kind)) at(`${w}.kind`, `is not one of ${KINDS.join(", ")}`);
    if (typeof t.mods !== "string") at(`${w}.mods`, "is not a string"); if (!isStr(t.system)) at(`${w}.system`, "is not a registry slug");
    if (!isStr(t.file)) at(`${w}.file`, "is not a path"); if (!(Number.isInteger(t.line) && t.line > 0)) at(`${w}.line`, "is not a line");
    if (!(t.tier === null || (typeof t.tier === "string" && TIER_VALUE.test(t.tier)))) at(`${w}.tier`, "is neither null nor a tier (Stable Core, Supported Extension or Experimental, with a qualifier in brackets)");
    if (!intOrNull(t.tierLine)) at(`${w}.tierLine`, "is neither null nor a line"); if (!strOrNull(t.tierText)) at(`${w}.tierText`, "is neither null nor a string");
    if (t.tier === null && (t.tierLine !== null || t.tierText !== null)) at(w, "has a tier line or sentence and no tier");
    if (!isStr(t.set)) at(`${w}.set`, "is not a source set"); if (!strOrNull(t.ref)) at(`${w}.ref`, "is neither null nor a page path");
    tierFromCheck(t, w);
    if (!strOrNull(t.gate)) at(`${w}.gate`, "is neither null nor a string"); if (!strOrNull(t.optIn)) at(`${w}.optIn`, "is neither null nor a string");
    if (typeof t.supportedExtension !== "boolean") at(`${w}.supportedExtension`, "is not true or false");
    if (!(t.inDump === null || typeof t.inDump === "boolean")) at(`${w}.inDump`, "is neither true, false nor null");
    if (!(t.members === null || isNat(t.members))) at(`${w}.members`, "is neither null nor a count");
    list(t.supers, `${w}.supers`, (x, ww) => { if (!isStr(x)) at(ww, "is not a string"); });
    list(t.nested, `${w}.nested`, (x, ww) => { if (!isStr(x)) at(ww, "is not a string"); });
    list(t.implementers, `${w}.implementers`, (x, ww) => { if (!x || !isStr(x.name) || typeof x.nested !== "boolean" || !strOrNull(x.system)) at(ww, "is not {name, nested, system, where}"); else where(x.where, `${ww}.where`); });
    list(t.plugs, `${w}.plugs`, (x, ww) => { if (!x || !isStr(x.member) || !strOrNull(x.system)) at(ww, "is not {member, system, where}"); else where(x.where, `${ww}.where`); });
    list(t.returnedBy, `${w}.returnedBy`, (x, ww) => { if (!x || !isStr(x.member) || !strOrNull(x.system)) at(ww, "is not {member, system}"); });
    list(t.hooks, `${w}.hooks`, (x, ww) => { if (!x || typeof x !== "object" || !isStr(x.name) || !["abstract", "open"].includes(x.how) || !["fun", "val", "var"].includes(x.kind) || typeof x.protected !== "boolean" || !(Number.isInteger(x.line) && x.line > 0)) at(ww, "is not a member a subclass overrides ({name, how: abstract | open, kind, protected, line})"); });
  });
  (Array.isArray(v.functions) ? v.functions : []).forEach((f, i) => {
    const w = `.functions[${i}]`; if (!f || typeof f !== "object") return at(w, "is not an object");
    if (!isStr(f.name)) at(`${w}.name`, "is not a string"); if (!["fun", "val", "var"].includes(f.kind)) at(`${w}.kind`, "is not fun, val or var");
    if (!isStr(f.system)) at(`${w}.system`, "is not a registry slug"); if (!isStr(f.file)) at(`${w}.file`, "is not a path");
    if (!(Number.isInteger(f.line) && f.line > 0)) at(`${w}.line`, "is not a line"); if (!(f.inDump === null || typeof f.inDump === "boolean")) at(`${w}.inDump`, "is neither true, false nor null");
  });
  (Array.isArray(v.taken) ? v.taken : []).forEach((x, i) => {
    const w = `.taken[${i}]`; if (!x || typeof x !== "object") return at(w, "is not an object");
    if (!isStr(x.name)) at(`${w}.name`, "is not a string"); if (!KINDS.includes(x.kind)) at(`${w}.kind`, `is not one of ${KINDS.join(", ")}`);
    if (typeof x.mods !== "string") at(`${w}.mods`, "is not a string"); if (!isStr(x.system)) at(`${w}.system`, "is not a registry slug");
    if (!(x.tier === null || (typeof x.tier === "string" && TIER_VALUE.test(x.tier)))) at(`${w}.tier`, "is neither null nor a tier");
    if (!strOrNull(x.tierText)) at(`${w}.tierText`, "is neither null nor a string"); if (!strOrNull(x.gate)) at(`${w}.gate`, "is neither null nor a string");
    tierFromCheck(x, w);
    list(x.plugs, `${w}.plugs`, (y, ww) => { if (!y || !isStr(y.member) || !strOrNull(y.system)) at(ww, "is not {member, system, where}"); else where(y.where, `${ww}.where`); });
  });
  return p.length > 8 ? [...p.slice(0, 8), `and ${p.length - 8} more problems of the surface's form`] : p;
  /* where a tier was read: one of the four, null exactly when the tier is; a sentence only from the KDoc's */
  function tierFromCheck(t, w) {
    if (!(t.tierFrom === null || TIER_FROM.includes(t.tierFrom))) at(`${w}.tierFrom`, `is neither null nor one of ${TIER_FROM.join(", ")}`);
    else if ((t.tierFrom === null) !== (t.tier === null)) at(`${w}.tierFrom`, "is null where the tier is not, or set where the tier is null");
    else if (t.tierText != null && t.tierFrom !== "sentence") at(`${w}.tierText`, "is quoted where the tier is not read from a sentence");
  }
}

module.exports = { surfaceFor, errorSurface, siteOf, TIER_FROM, readTree, parseKotlin, strip, surfaceProblems, qualifies, drawnSystems, ownerOf, tierOf, supersOf, nameAfter, TIER_VALUE, KINDS, clear: () => cache.clear() };
