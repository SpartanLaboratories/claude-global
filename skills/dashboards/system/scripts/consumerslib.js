// Who reaches a system, near to far, as a system or supersystem board records it, and its repository form on the repository state board
// (state.json consumers; system/RULES.md §2, §10): not a command. apply-state.js writes it at the stamp; check-board.js checks its form
// through problems().
//   stamp({ root, dash, sha, short?, reg, entry, old?, privates?, checkouts?, config?, now? })
//        { block, notes }: the consumers block of the board of registry entry `entry` (a system or a supersystem: its own form; the repository's
//        entry: the repository form), or block null when it could not be read, with the note that says why; never throws. `reg` is the
//        registry being written (never read from git at the stamp), `dash` the docs/dashboards folder of the tree being written, `sha` the
//        stamped commit, `old` the block the board holds: when the new reading is the same, its checkedAt is kept, so the same stamp twice
//        writes nothing new.
//   consumersOf(opts)       a system's block; throws, saying why, where something cannot be read
//   repositoryForm(opts)    the repository state board's block: one row per system with an artifact; throws likewise
//   problems(block)         the block's form (either form, told apart by its systems list): a list of problems, empty when it is in its form
//   checkoutsFolder(root)   the folder that holds the organization's checkouts on this machine
//   repositories(config, selfRepo, privates)   the organization's repositories to read: [{ owner, name, private }], the repository itself
//                           left out; a private one is read and counted, never named
//   publicTypes(root, sha, paths)              the public top-level types under the paths at the commit: [{ name, pkg, file, line }]
//   artifactOf(root, sha, reg, entry)          the published artifact of the entry's module, or null
//   reachInDsl(text, file, reg, entry)         the C4 model's relationships into the entry: { inside, outside }
//   scanCheckout(dir, repo, needles)           one checkout read at its default branch: { repo, sha, found }, or null where git cannot read it
// The block (verify/fixtures/prp-contracts/state.consumers.json):
//   computed  { sha, from }: the stamped commit, and what was read ("git", or "git and the sibling checkouts" when a checkout was read)
//   checkedAt the time the organization's checkouts were read (ISO, UTC): their own time base, not the board's stamp
//   inside    the systems of this repository with a relationship into it in the C4 model (every workspace.dsl the registry ties the entry
//             to, else the one that names an element after it): { slug (the registry's, or null), element, status (built | planned), rel
//             (the relationship's words, quoted) }; a relationship from inside the entry's own element is no reach
//   artifact  its module's published artifact: { module, coordinates (group:artifact from the build files at the commit), version, unreleased,
//             visibility (its own or its nearest system ancestor's) }, or null where the module publishes nothing
//   org       each checkout of the organization's repositories on this machine (templates/work/org-board.repositories.json, the repository
//             itself left out), read at its own default branch as last fetched (origin/HEAD, else main or master) with git only, never a
//             working tree's state: { repo, sha, found }; found lists where it reaches the system: { how: "dependency", file, line, coordinates,
//             text } a build file naming the artifact's coordinates (or the repository's own older artifact, only beside an import);
//             { how: "import", file, line, type, pkg, at? } an import of a public type (type "*" a wildcard of its package; at the type's
//             package at the stamp where the import names an older or newer one, a package apart); { how: "extends", file, line, cls, type,
//             overrides } a class or object naming an imported type as its supertype, with the members it overrides. A private repository
//             is never named: it is read but left out of the list, and every name and path written runs through the private-repositories
//             elision.
//   outside   the persons and the software systems outside the repository with a relationship into it in the C4 model: { kind (person |
//             softwareSystem), name, rel, repo? }; repo where the party is one of the organization's public repositories (its name, as
//             org[].repo names one): an outside party still, which the board draws on the organization's Orbit, dashed, where no find stands
//             for it
//   scanned   { read, noCheckout, noCheckoutPublic }: how many of the organization's repositories were read and how many have no checkout
//             here, a private one counted in both and never named; noCheckoutPublic names the public ones with no checkout
// The repository form (the repository state board, which embeds only its own state): { computed, checkedAt, scanned, systems: [{ slug, org
// (how many repositories have a find, a private one counted), repos (the public ones, by name), inside, outside (how many entries) }] }, one
// row per system of the registry whose module publishes an artifact, in the registry's order; its module table reads the rows.
// Where the checkouts are: DASHBOARDS_CHECKOUTS names the folder (as org-board.js --checkouts does), else the folder that holds the
// repository's main checkout (a worktree's main checkout, from git), whose sibling folders are the checkouts, as org-board.js reads them.
// DASHBOARDS_REPOSITORIES names another repositories file (as org-board.js --config does). Git reading commands only: rev-parse,
// symbolic-ref, ls-tree, cat-file, grep and show; no fetch.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const PR = require("./privaterefs.js");

const SKILL = path.resolve(__dirname, "..", "..");
const FROM_GIT = "git", FROM_BOTH = "git and the sibling checkouts";
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const HEX = /^[0-9a-f]{7,40}$/;
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- git, read only, each answer kept for the process ---------- */
const memo = new Map();
function git(dir, args, input) {
  const key = input == null ? `${dir}\u0000${args.join("\u0000")}` : null;
  if (key && memo.has(key)) return memo.get(key);
  const r = cp.spawnSync("git", ["-C", dir, ...args], { input, encoding: "utf8", maxBuffer: 1 << 30, windowsHide: true, timeout: 60000, stdio: ["pipe", "pipe", "pipe"] });
  const out = r.status === 0 ? r.stdout : null;
  if (key) memo.set(key, out);
  return out;
}
const forget = () => memo.clear();
/* many files of one commit at once (git cat-file --batch): path → text, null for one git does not have */
function batch(dir, rev, files) {
  const out = new Map(); if (!files.length) return out;
  const r = cp.spawnSync("git", ["-C", dir, "cat-file", "--batch"], { input: files.map(f => `${rev}:${f}`).join("\n") + "\n", maxBuffer: 1 << 30, windowsHide: true, timeout: 60000 });
  if (r.status !== 0 || !r.stdout) return out;
  const buf = r.stdout; let pos = 0, i = 0;
  while (pos < buf.length && i < files.length) {
    const nl = buf.indexOf(10, pos); if (nl < 0) break;
    const head = buf.slice(pos, nl).toString(), m = /^\S+ \S+ (\d+)$/.exec(head); pos = nl + 1;
    if (!m) { out.set(files[i++], null); continue; }
    const size = +m[1]; out.set(files[i++], buf.slice(pos, pos + size).toString("utf8")); pos += size + 1;
  }
  return out;
}
const lines = t => String(t || "").replace(/\r\n?/g, "\n").split("\n");

/* ---------- where the checkouts are, and which ---------- */
function checkoutsFolder(root) {
  if (process.env.DASHBOARDS_CHECKOUTS) return path.resolve(process.env.DASHBOARDS_CHECKOUTS);
  const common = (git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]) || "").trim();
  const main = common && path.basename(common) === ".git" ? path.dirname(path.resolve(common)) : path.resolve(root);
  return path.dirname(main);
}
function readConfig(file) {
  const f = file || process.env.DASHBOARDS_REPOSITORIES || path.join(SKILL, "templates", "work", "org-board.repositories.json");
  const c = JSON.parse(fs.readFileSync(f, "utf8"));
  return c;
}
function repositories(config, selfRepo, privates) {
  const self = String(selfRepo || "").toLowerCase(), selfName = self.split("/").pop();
  const all = [...(config.repositories || []).map(name => ({ owner: config.owner, name })), ...(config.organizations || []).flatMap(o => (o.repositories || []).map(name => ({ owner: o.owner, name })))];
  return all.filter(r => typeof r.name === "string" && r.name && `${r.owner}/${r.name}`.toLowerCase() !== self && r.name.toLowerCase() !== selfName)
    .map(r => ({ ...r, private: !!(privates && privates.has(`${r.owner}/${r.name}`)) }));
}

/* ---------- the system's public types at the commit ---------- */
const TEST_SET = s => s === "test" || /Test$/.test(s);
const KT_DECL = /^(?:@[\w.]+(?:\([^)\n]*\))?\s+)*((?:(?:public|internal|private|protected|expect|actual|sealed|abstract|open|final|data|enum|annotation|inline|value|inner|fun|external)\s+)*)(class|interface|object|typealias)\s+([A-Za-z_]\w*)/;
const JAVA_DECL = /^public\s+(?:(?:final|abstract|sealed|non-sealed|static|strictfp)\s+)*(?:class|interface|enum|record|@interface)\s+([A-Za-z_]\w*)/;
const cleanPath = p => String(p).trim().replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "");
function publicTypes(root, sha, paths) {
  const ps = (Array.isArray(paths) ? paths : []).map(cleanPath).filter(p => p && p !== ".");
  if (!ps.length) return [];
  const tree = git(root, ["ls-tree", "-r", "--name-only", sha, "--", ...ps]);
  if (tree == null) throw new Error(`git cannot list the tree at ${String(sha).slice(0, 7)}`);
  const files = tree.split("\n").filter(f => /\.(kt|java)$/.test(f)).filter(f => { const m = /(?:^|\/)src\/([^/]+)\//.exec(f); return !(m && TEST_SET(m[1])); });
  const texts = batch(root, sha, files), out = [];
  files.forEach(f => {
    const t = texts.get(f); if (t == null) return;
    const L = lines(t), pm = /^\s*package\s+([\w.]+)/m.exec(t), pkg = pm ? pm[1] : "";
    L.forEach((l, i) => {
      if (/\.kt$/.test(f)) { const m = KT_DECL.exec(l); if (!m || /\b(private|internal)\b/.test(m[1])) return; out.push({ name: m[3], pkg, file: f, line: i + 1 }); }
      else { const m = JAVA_DECL.exec(l); if (m) out.push({ name: m[1], pkg, file: f, line: i + 1 }); }
    });
  });
  /* an expect and its actuals are one type */
  const seen = new Set();
  return out.filter(t => { const k = `${t.pkg}.${t.name}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ---------- the artifact ---------- */
const moduleOf = paths => { for (const p of (Array.isArray(paths) ? paths : []).map(cleanPath)) { if (p && p !== "." && !/\.(kts|gradle|properties)$/.test(p)) return p.split("/")[0]; } return null; };
function visibilityOf(reg, entry) {
  const by = s => reg.systems.find(x => x.slug === s);
  for (let x = entry, n = 0; x && n < 64; x = by(x.parent), n++) { if (x.kind === "repo") break; if (x.visibility) return x.visibility; }
  return null;
}
function artifactOf(root, sha, reg, entry) {
  const module = moduleOf(entry.paths); if (!module) return null;
  const own = git(root, ["show", `${sha}:${module}/build.gradle.kts`]) ?? git(root, ["show", `${sha}:${module}/build.gradle`]);
  if (own == null) return null;
  const publishes = /\bcoordinates\s*\(|\bmavenPublishing\b|\bmaven-publish\b|\bpublishing\s*\{|published-library/.test(own);
  if (!publishes) return null;
  const lit = (t, re) => { const m = re.exec(t || ""); return m ? m[1] : null; };
  const rootBuild = git(root, ["show", `${sha}:build.gradle.kts`]) ?? git(root, ["show", `${sha}:build.gradle`]) ?? "";
  const props = git(root, ["show", `${sha}:gradle.properties`]) ?? "";
  const groupRe = /^\s*group\s*=\s*"([\w.-]+\.[\w.-]+)"/m;
  const group = lit(own, /\bcoordinates\s*\(\s*"([^"]+)"/) || lit(own, groupRe) || lit(rootBuild, groupRe) || lit(props, /^\s*(?:group|GROUP)\s*=\s*([\w.-]+)\s*$/m);
  const art = lit(own, /\bcoordinates\s*\(\s*[^,]+,\s*"([^"]+)"/) || lit(own, /\bartifactId\s*=\s*"([^"]+)"/) || module;
  const mod = reg.systems.find(x => x.kind !== "repo" && (x.paths || []).map(cleanPath).includes(module));
  const version = entry.version != null ? String(entry.version) : mod && mod.version != null ? String(mod.version) : lit(own, /^version\s*=\s*"([^"]+)"/m);
  return { module, coordinates: group ? `${group}:${art}` : null, version: version || null, unreleased: !!(entry.unreleased || (mod && mod.unreleased)), visibility: visibilityOf(reg, entry) };
}

/* ---------- the C4 model ---------- */
function dslModel(text) {
  const L = require("./statelib.js"), els = L.dslElements(text), byId = new Map(els.map(e => [e.id, e])), rels = [];
  /* the model's relationships only: a dynamic view's steps, in the views after it, are no relationships of their own */
  const all = lines(text), v = all.findIndex(l => /^\s*views\s*\{/.test(l));
  (v < 0 ? all : all.slice(0, v)).forEach(raw => { const m = /^\s*([\w.]+)\s*->\s*([\w.]+)\s+"([^"]*)"/.exec(raw); if (m) rels.push({ src: m[1], dst: m[2], rel: m[3] }); });
  const resolve = id => byId.has(id) ? id : (c => c.length === 1 ? c[0] : null)([...byId.keys()].filter(k => k.endsWith("." + id)));
  return { els, byId, rels, resolve };
}
const within = (id, top) => id === top || id.startsWith(top + ".");
/* the element a registry entry is in one DSL: its c4 entry for that file, else the element named after it */
function elementOf(model, file, entry) {
  const c4 = entry.c4 && typeof entry.c4 === "object" ? entry.c4[file] : null;
  if (typeof c4 === "string" && model.byId.has(c4)) return c4;
  const hit = model.els.filter(e => e.type !== "person" && (e.name === entry.name || e.name === entry.slug)).sort((a, b) => a.id.length - b.id.length)[0];
  return hit ? hit.id : null;
}
function slugOfElement(model, file, reg, id) {
  let best = null, len = -1;
  reg.systems.forEach(s => { const c = s.c4 && typeof s.c4 === "object" ? s.c4[file] : null; if (typeof c === "string" && within(id, c) && c.length > len) { best = s.slug; len = c.length; } });
  if (best) return best;
  for (let cur = id; cur; cur = cur.includes(".") ? cur.slice(0, cur.lastIndexOf(".")) : null) {
    const e = model.byId.get(cur); if (!e) continue;
    const hit = reg.systems.find(s => s.name === e.name || s.slug === e.name || s.slug === cur.replace(/\./g, "-") || (s.paths || []).some(p => cleanPath(p) === cleanPath(e.name)));
    if (hit) return hit.slug;
  }
  return null;
}
const plannedEl = (model, id) => { for (let cur = id; cur; cur = model.byId.get(cur) ? model.byId.get(cur).parent : null) { const e = model.byId.get(cur); if (!e) break; if (e.tags.includes("Planned")) return true; } return false; };
function reachInDsl(text, file, reg, entry) {
  const model = dslModel(text), top = elementOf(model, file, entry), inside = [], outside = [];
  if (!top) return { inside, outside, element: null };
  model.rels.forEach(r => {
    const dst = model.resolve(r.dst), src = model.resolve(r.src);
    if (!dst || !src || !within(dst, top) || within(src, top)) return;
    const e = model.byId.get(src), topOf = id => id.split(".")[0], external = e.type === "softwareSystem" || e.type === "person" || (model.byId.get(topOf(src)) || {}).tags?.includes("External");
    if (e.type === "person") { outside.push({ kind: "person", name: e.name, rel: r.rel }); return; }
    const slug = slugOfElement(model, file, reg, src);
    if (external && !slug) { outside.push({ kind: "softwareSystem", name: (model.byId.get(topOf(src)) || e).name, rel: r.rel }); return; }
    const s = slug && reg.systems.find(x => x.slug === slug);
    inside.push({ slug, element: src, status: plannedEl(model, src) || (s && s.status === "planned") ? "planned" : "built", rel: r.rel });
  });
  return { inside, outside, element: top };
}

/* ---------- one checkout ---------- */
function defaultRev(dir) {
  const head = (git(dir, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]) || "").trim();
  for (const ref of [head, "origin/main", "origin/master", "main", "master"].filter(Boolean)) { const v = (git(dir, ["rev-parse", "--verify", "-q", `${ref}^{commit}`]) || "").trim(); if (HEX.test(v)) return { ref, full: v }; }
  return null;
}
const grepOut = (dir, rev, pattern, specs, fixed) => {
  const o = git(dir, ["grep", "-n", "-I", "--no-color", fixed ? "-F" : "-E", "-e", pattern, rev, "--", ...specs]);
  return (o || "").split("\n").filter(Boolean).map(l => { const s = l.startsWith(rev + ":") ? l.slice(rev.length + 1) : l, m = /^(.*?):(\d+):(.*)$/.exec(s); return m ? { file: m[1], line: +m[2], text: m[3] } : null; }).filter(Boolean);
};
/* the depth of brackets a header is at: "(" and "<" open, ")" and ">" close, the ">" of an arrow ("->") none */
const deeper = (depth, ch, prev) => ch === "(" || ch === "<" ? depth + 1 : ch === ")" || (ch === ">" && prev !== "-") ? Math.max(0, depth - 1) : depth;
/* a class's header from its line: the text up to its body's "{" at depth 0 (or the end of the declaration), each character's line kept */
function headerAt(L, i) {
  let head = "", at = [], depth = 0;
  for (let k = i; k < Math.min(L.length, i + 40); k++) {
    let stop = false;
    const t = L[k]; for (let q = 0; q < t.length; q++) { const ch = t[q]; if (ch === "{" && depth === 0) { stop = true; break; } depth = deeper(depth, ch, t[q - 1]); head += ch; at.push(k); }
    if (stop) return { head, at, body: k };
    /* the declaration ends with its line unless the line or the next one carries it on (a "," or ":" or "(" at its end, a ":" "," or "{"
       starting the next) */
    if (depth === 0 && !/[,:(=]\s*$/.test(L[k]) && !/^\s*[:,{]/.test(L[k + 1] || "")) return { head, at, body: null };
    head += "\n"; at.push(k);
  }
  return { head, at, body: null };
}
/* the supertypes a header names after its own ":" at depth 0 (past the primary constructor): [{ name (simple), qualified, at (the index of
   its name in head) }] */
function supersOf(head, name) {
  const start = head.search(new RegExp(`\\b${esc(name)}\\b`)); if (start < 0) return [];
  let depth = 0, colon = -1;
  for (let k = start; k < head.length; k++) { const ch = head[k]; if (ch === ":" && depth === 0) { colon = k; break; } depth = deeper(depth, ch, head[k - 1]); }
  if (colon < 0) return [];
  const out = []; let cur = "", curAt = colon + 1; depth = 0;
  const push = () => { const t = cur.replace(/\bwhere\b[\s\S]*$/, "").replace(/@[\w.]+(\([^)]*\))?/g, "").trim(), m = /^([\w.]+)/.exec(t); if (m) { const k = head.indexOf(m[1], curAt); out.push({ name: m[1].split(".").pop(), qualified: m[1], at: k < 0 ? curAt : k }); } };
  for (let k = colon + 1; k < head.length; k++) { const ch = head[k]; depth = deeper(depth, ch, head[k - 1]); if (ch === "," && depth === 0) { push(); cur = ""; curAt = k + 1; continue; } cur += ch; }
  push();
  return out;
}
/* the members a class body overrides, read at its own depth: names in order */
function overridesIn(L, from) {
  const out = [], OV = /\boverride\b[^=({]*?\b(?:fun|val|var)\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(\w+)/g; let depth = 0;
  const take = top => { let m; OV.lastIndex = 0; while ((m = OV.exec(top))) if (!out.includes(m[1])) out.push(m[1]); };
  for (let k = from; k < L.length; k++) {
    /* the line's text at the body's own depth only: a nested class's or a function body's text is left out */
    const code = L[k].replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'(?:\\.|[^'\\])'/g, "''").replace(/\/\/.*$/, "");
    let top = "";
    for (const ch of code) {
      if (ch === "{") { if (depth === 1) top += " {"; depth++; }
      else if (ch === "}") { depth--; if (depth === 1) top += "} "; if (depth <= 0) { take(top); return out; } }
      else if (depth === 1) top += ch;
    }
    take(top);
  }
  return out;
}
/* needles: { types: [{ name, pkg }], coordinates (group:artifact or null), group, repoName } */
function scanCheckout(dir, repo, needles) {
  if (!fs.existsSync(dir) || git(dir, ["rev-parse", "--git-dir"]) == null) return null;
  const rev = defaultRev(dir); if (!rev) return null;
  const found = [], R = rev.full;
  /* imports of a public type: its package, or a package one part apart (the type moved since the consumer's version) */
  const pkgs = [...new Set(needles.types.map(t => t.pkg).filter(Boolean))], cands = [...new Set(pkgs.flatMap(p => [p, p.includes(".") ? p.slice(0, p.lastIndexOf(".")) : null]).filter(p => p && p.includes(".")))];
  const byName = new Map(); needles.types.forEach(t => { if (!byName.has(t.name)) byName.set(t.name, []); byName.get(t.name).push(t); });
  const imports = [];
  if (cands.length) grepOut(dir, R, `^[[:space:]]*import[[:space:]]+(${cands.map(esc).join("|")})\\.`, ["*.kt", "*.kts", "*.java"]).forEach(h => {
    const m = /^\s*import\s+(?:static\s+)?([\w.]+?)\.(\w+|\*)(?:\s+as\s+(\w+))?\s*;?\s*$/.exec(h.text); if (!m) return;
    const [, p, n, alias] = m;
    if (n === "*") { if (pkgs.includes(p)) imports.push({ file: h.file, line: h.line, type: "*", pkg: p, local: null, names: needles.types.filter(t => t.pkg === p).map(t => t.name) }); return; }
    const exact = (byName.get(n) || []).find(t => t.pkg === p), near = (byName.get(n) || []).find(t => t.pkg.startsWith(p + ".") && !t.pkg.slice(p.length + 1).includes(".") || p.startsWith(t.pkg + ".") && !p.slice(t.pkg.length + 1).includes("."));
    const t = exact || near; if (!t) return;
    imports.push({ file: h.file, line: h.line, type: n, pkg: p, at: exact ? null : t.pkg, local: alias || n, names: [n] });
  });
  imports.forEach(x => found.push({ how: "import", file: x.file, line: x.line, type: x.type, pkg: x.pkg, ...(x.at ? { at: x.at } : {}) }));
  /* the classes in the importing files that name an imported type as their supertype */
  const files = [...new Set(imports.map(x => x.file))], texts = batch(dir, R, files);
  files.forEach(f => {
    const L = lines(texts.get(f)), mine = imports.filter(x => x.file === f), local = new Map();
    mine.forEach(x => (x.type === "*" ? x.names.map(n => [n, n]) : [[x.local, x.type]]).forEach(([l, ty]) => local.set(l, ty)));
    L.forEach((l, i) => {
      const m = /^\s*(?:@[\w.]+(?:\([^)]*\))?\s+)*(?:(?:public|internal|private|protected|open|abstract|sealed|data|inner|enum|final|value|annotation|expect|actual|companion|fun)\s+)*(?:class|object|interface)\s+([A-Za-z_]\w*)/.exec(l);
      if (!m) return;
      const h = headerAt(L, i);
      supersOf(h.head, m[1]).filter(s => local.has(s.name)).forEach(s => {
        found.push({ how: "extends", file: f, line: (h.at[s.at] != null ? h.at[s.at] : i) + 1, cls: m[1], type: local.get(s.name), overrides: h.body != null ? overridesIn(L, h.body) : [] });
      });
    });
  });
  /* the build files naming the artifact; the repository's own older artifact only beside an import */
  if (needles.group) {
    const want = needles.coordinates ? needles.coordinates.toLowerCase() : null, old = needles.repoName ? `${needles.group}:${needles.repoName}`.toLowerCase() : null;
    grepOut(dir, R, needles.group + ":", ["*.kts", "*.gradle", "*.toml"], true).forEach(h => {
      const m = new RegExp(`${esc(needles.group)}:([\\w.-]+)(?::([\\w.+-]+))?`).exec(h.text); if (!m) return;
      const c = `${needles.group}:${m[1]}`.toLowerCase();
      if (c === want || (c === old && imports.length)) found.push({ how: "dependency", file: h.file, line: h.line, coordinates: `${needles.group}:${m[1]}${m[2] ? ":" + m[2] : ""}`, text: h.text.trim().slice(0, 160) });
    });
  }
  return { repo, sha: R.slice(0, 7), found };
}

/* ---------- the block ---------- */
function consumersOf(o) {
  const { root, dash, sha, reg, entry } = o, short = o.short || String(sha).slice(0, 7);
  const privates = o.privates || PR.privatesOf();
  /* the C4 model: every DSL the registry ties the entry to, and the repository's own */
  const files = [...new Set([...Object.keys(entry.c4 && typeof entry.c4 === "object" ? entry.c4 : {}), typeof entry.dsl === "string" ? entry.dsl : null, "workspace.dsl"].filter(Boolean).map(f => f.replace(/^\.?\//, "")))];
  const inside = [], outside = [], seenIn = new Set(), seenOut = new Set();
  files.forEach(f => {
    const p = path.join(dash, ...f.split("/")); if (!fs.existsSync(p)) return;
    const r = reachInDsl(fs.readFileSync(p, "utf8"), f, reg, entry);
    r.inside.forEach(x => { const k = `${x.slug || x.element}\u0000${x.rel}`; if (!seenIn.has(k)) { seenIn.add(k); inside.push(x); } });
    r.outside.forEach(x => { const k = `${x.kind}\u0000${x.name}\u0000${x.rel}`; if (!seenOut.has(k)) { seenOut.add(k); outside.push(x); } });
  });
  const artifact = artifactOf(root, sha, reg, entry);
  /* the organization's checkouts, a private one read and counted, never named */
  const types = publicTypes(root, sha, entry.paths), group = artifact && artifact.coordinates ? artifact.coordinates.split(":")[0] : null;
  const selfRepo = reg.repo || "", needles = { types, coordinates: artifact ? artifact.coordinates : null, group, repoName: selfRepo.split("/").pop() || null };
  const S = scanAll(o, privates, needles);
  /* a party outside that is one of the organization's public repositories, named in the C4 model, carries its name as repo */
  const named = new Map(S.repos.filter(r => !r.private).map(r => [r.name.toLowerCase(), r.name]));
  outside.forEach(x => { if (x.kind === "softwareSystem" && named.has(String(x.name).toLowerCase())) x.repo = named.get(String(x.name).toLowerCase()); });
  const block = { computed: { sha: short, from: S.scanned.read ? FROM_BOTH : FROM_GIT }, checkedAt: iso(o.now != null ? o.now : Date.now()), inside, artifact, org: S.org, outside, scanned: S.scanned };
  /* no private repository named: every name and path cut where one is named */
  PR.elideAll(block, privates, { n: 0 });
  return o.withPrivate ? { block, privateFinds: S.privateFinds } : block;
}
/* every repository of the organization read with the needles: { repos, org (the public ones read), scanned, privateFinds (the private ones
   with a find, counted) } */
function scanAll(o, privates, needles) {
  const folder = o.checkouts || checkoutsFolder(o.root), config = o.config || readConfig(), repos = repositories(config, o.reg.repo || "", privates);
  const org = [], scanned = { read: 0, noCheckout: 0, noCheckoutPublic: [] }; let privateFinds = 0;
  repos.forEach(r => {
    const x = scanCheckout(path.join(folder, r.name), r.name, needles);
    if (!x) { scanned.noCheckout++; if (!r.private) scanned.noCheckoutPublic.push(r.name); return; }
    scanned.read++;
    if (r.private) { if (x.found.length) privateFinds++; return; }
    org.push(x);
  });
  return { repos, org, scanned, privateFinds };
}
/* the repository state board's form: one row per system of the registry whose module publishes an artifact, each read as its own board reads it */
function repositoryForm(o) {
  const privates = o.privates || PR.privatesOf(), short = o.short || String(o.sha).slice(0, 7);
  const base = scanAll(o, privates, { types: [], coordinates: null, group: null, repoName: null });
  const systems = [];
  o.reg.systems.filter(e => e.kind === "system" || e.kind === "supersystem").forEach(e => {
    if (!artifactOf(o.root, o.sha, o.reg, e)) return;
    const r = consumersOf({ ...o, entry: e, privates, withPrivate: true }), hit = r.block.org.filter(x => x.found.length);
    systems.push({ slug: e.slug, org: hit.length + r.privateFinds, repos: hit.map(x => x.repo), inside: r.block.inside.length, outside: r.block.outside.length });
  });
  const block = { computed: { sha: short, from: base.scanned.read ? FROM_BOTH : FROM_GIT }, checkedAt: iso(o.now != null ? o.now : Date.now()), scanned: base.scanned, systems };
  PR.elideAll(block, privates, { n: 0 });
  return block;
}
const sameReading = (a, b) => !!a && !!b && JSON.stringify({ ...a, checkedAt: null }) === JSON.stringify({ ...b, checkedAt: null });
function stamp(o) {
  try {
    const kind = o.entry && o.entry.kind;
    if (!["system", "supersystem", "repo"].includes(kind)) return { block: null, notes: [] };
    const b = kind === "repo" ? repositoryForm(o) : consumersOf(o);
    if (sameReading(b, o.old) && typeof o.old.checkedAt === "string") b.checkedAt = o.old.checkedAt;
    return { block: b, notes: [] };
  } catch (e) {
    return { block: null, notes: [`consumers not recorded (${String(e.message || e).split(/\r?\n/)[0]}): the board says so`] };
  }
}

/* ---------- the form ---------- */
const VIS = ["public", "internal-org", "internal-repo"], HOWS = ["dependency", "import", "extends"];
function problems(b) {
  const p = [], str = v => typeof v === "string" && v.trim() !== "", obj = v => v && typeof v === "object" && !Array.isArray(v);
  const count = v => Number.isInteger(v) && v >= 0;
  if (!obj(b)) return ["consumers is not an object: leave it out where nothing was recorded"];
  if (!obj(b.computed) || !str(b.computed.sha) || !str(b.computed.from)) p.push("consumers.computed is not {sha, from}");
  if (!str(b.checkedAt) || isNaN(Date.parse(b.checkedAt))) p.push("consumers.checkedAt is not an ISO time");
  const sc = b.scanned;
  if (!obj(sc) || !count(sc.read) || !count(sc.noCheckout) || !Array.isArray(sc.noCheckoutPublic) || !sc.noCheckoutPublic.every(str) || sc.noCheckoutPublic.length > sc.noCheckout) p.push("consumers.scanned is not {read, noCheckout, noCheckoutPublic (at most noCheckout names)}");
  /* the repository state board's form, told apart by its systems list */
  if (b.systems !== undefined) {
    if (!Array.isArray(b.systems)) p.push("consumers.systems is not a list");
    else b.systems.forEach((x, i) => { if (!obj(x) || !str(x.slug) || !count(x.org) || !Array.isArray(x.repos) || !x.repos.every(str) || x.repos.length > x.org || !count(x.inside) || !count(x.outside)) p.push(`consumers.systems[${i}] is not {slug, org, repos (at most org names), inside, outside}`); });
    ["inside", "artifact", "org", "outside"].filter(k => b[k] !== undefined).forEach(k => p.push(`consumers.${k} belongs to a system's form, not the repository's`));
    return p;
  }
  if (!Array.isArray(b.inside)) p.push("consumers.inside is not a list");
  else b.inside.forEach((x, i) => { if (!obj(x) || !(x.slug === null || str(x.slug)) || !str(x.element) || !["built", "planned"].includes(x.status) || typeof x.rel !== "string") p.push(`consumers.inside[${i}] is not {slug, element, status (built | planned), rel}`); });
  if (b.artifact !== null) {
    const a = b.artifact;
    if (!obj(a) || !str(a.module) || !(a.coordinates === null || str(a.coordinates)) || !(a.version === null || str(a.version)) || typeof a.unreleased !== "boolean" || !(a.visibility === null || VIS.includes(a.visibility))) p.push("consumers.artifact is neither null nor {module, coordinates, version, unreleased, visibility}");
  }
  if (!Array.isArray(b.org)) p.push("consumers.org is not a list");
  else b.org.forEach((x, i) => {
    if (!obj(x) || !str(x.repo) || !(typeof x.sha === "string" && HEX.test(x.sha)) || !Array.isArray(x.found)) { p.push(`consumers.org[${i}] is not {repo, sha, found}`); return; }
    x.found.forEach((f, j) => { if (!obj(f) || !HOWS.includes(f.how) || !str(f.file) || !Number.isInteger(f.line) || f.line < 1) p.push(`consumers.org[${i}].found[${j}] is not {how (${HOWS.join(" | ")}), file, line, …}`);
      else if (f.how !== "dependency" && !str(f.type)) p.push(`consumers.org[${i}].found[${j}] names no type`); });
  });
  if (!Array.isArray(b.outside)) p.push("consumers.outside is not a list");
  else b.outside.forEach((x, i) => { if (!obj(x) || !["person", "softwareSystem"].includes(x.kind) || !str(x.name) || typeof x.rel !== "string" || !(x.repo === undefined || (x.kind === "softwareSystem" && str(x.repo)))) p.push(`consumers.outside[${i}] is not {kind (person | softwareSystem), name, rel, repo? (a software system's)}`); });
  return p;
}

module.exports = { stamp, consumersOf, repositoryForm, scanAll, problems, checkoutsFolder, repositories, readConfig, publicTypes, artifactOf, reachInDsl, scanCheckout, supersOf, headerAt, overridesIn, sameReading, forget, FROM_GIT, FROM_BOTH };
