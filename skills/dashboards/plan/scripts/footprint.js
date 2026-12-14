// The change's footprint at a landing (an issue board's asBuilt.footprint; verify/fixtures/prp-contracts/asBuilt.footprint.json), and what check.js
// says of it. Not a command: apply-event.js records it at landed, check.js checks it, the issue board template draws it.
//   compute({ merge, roots, privates, git })   git diff --numstat --no-renames <merge>^1 <merge>, read in the first of roots that holds the merge (the
//                                  main checkout, then the worktree; git reading commands only), each file's kind by its path (kindOf()) and its system
//                                  by the registry's longest matching path (docs/dashboards/systems.json as the merge holds it; none there, no file has
//                                  a system), stored aggregated (aggregate()): { footprint } in the contract's form, or { error } saying why nothing can
//                                  be recorded (no merge commit, no tree holding it, git unavailable, a shallow checkout, a registry that does not
//                                  parse, the private repositories unread, a path still naming one after the elision). Every file path runs through the
//                                  private-repositories elision before anything is built from it, so a folder's path is cut from an elided path (n, the
//                                  names elided); the block is searched once more before it is returned, and one that still names a private repository
//                                  is never returned. A merge with no parent is a repository's first commit: every file new (base null). Memoized per
//                                  merge and tree (the duplicate check applies an event twice).
//   record(plan, next, opts)       compute() into next.footprint (the asBuilt the landing writes) on an issue board: { applied: [...], warnings: [...] }.
//                                  It never throws and never fails the event: on an error nothing is recorded (one recorded before stays), a warning
//                                  says why, and the board reads "not recorded". A tracking board records none (its units' boards record theirs).
//   aggregate(files)               files [{ path, add, del, bin, kind, system }] (paths already elided) into { totals, tree, largest, rest }
//   kindOf(path)                   code, tests, dump, build, documents or boards (generated board files under docs/dashboards/ and docs/plans/)
//   systemOf(path, registry)       the slug of the registry entry whose path is the longest to match, or null
//   problems(plan)                 check.js's word on asBuilt.footprint: { fail, warn, ok }. A failure only for the block's own form (only record()
//                                  writes it) or for one on a tracking board; a warning for one read at another merge than the board's.
//   formProblems(F)                the block's form, a list of what is wrong
"use strict";
const path = require("path"), cp = require("child_process");
const PR = () => require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js"));

const KINDS = ["code", "tests", "dump", "build", "documents", "boards"];
const FROM = "git diff --numstat --no-renames";
/* the files named by path: up to fifty, the form check's ceiling (the rest summed), so more of a Row's files are found by name */
const DEPTH = 4, LARGEST = 50;
const SHA = /^[0-9a-f]{7,40}$/;
const REGISTRY = "docs/dashboards/systems.json";

/* A file's kind by its path: the generated board files first (a board's HTML, its data and sidecar, a registry or DSL under docs/dashboards/ or
   docs/plans/), then documents, tests (a test source set; a test-fixtures set is code a consumer may take), build files, the binary-compatibility
   validator's dumps (api/<module>.api, a Kotlin/Native library's .klib.api among them), and code for the rest */
function kindOf(p) {
  const f = String(p);
  if (/^docs\/(dashboards|plans)\/.*\.(html|json|js|dsl)$/.test(f)) return "boards";
  if (/\.md$/i.test(f) || /^docs\//.test(f) || /^website\//.test(f) || /(^|\/)(LICENSE|NOTICE)(\.[A-Za-z]+)?$/.test(f)) return "documents";
  if (/\/src\/[A-Za-z]*Test\//.test(f) || /(^|\/)src\/test\//.test(f)) return "tests";
  if (/^build-logic\//.test(f) || /\.gradle(\.kts)?$/.test(f) || /^gradle\//.test(f) || /(^|\/)gradlew(\.bat)?$/.test(f) || /^\.github\//.test(f)
    || /(^|\/)gradle\.properties$/.test(f) || /^\.(gitattributes|gitignore|editorconfig)$/.test(f) || /(^|\/)(package(-lock)?\.json|pom\.xml)$/.test(f)) return "build";
  if (/(^|\/)api\/[^/]+\.api$/.test(f)) return "dump";
  return "code";
}

/* The registry's entries that own paths: every entry but the repository's own (its path "." holds everything) */
function registryPaths(reg) {
  const out = [];
  ((reg && Array.isArray(reg.systems)) ? reg.systems : []).forEach(s => {
    if (!s || typeof s.slug !== "string" || !s.slug || s.kind === "repo") return;
    (Array.isArray(s.paths) ? s.paths : []).forEach(q => { if (typeof q === "string" && q && q !== "." && q !== "./") out.push({ slug: s.slug, q: q.replace(/^\.\//, "") }); });
  });
  return out;
}
/* the slug whose path is the longest to match: a path ending in "/" matches what lies under it, any other path the file itself or what lies under it */
function systemOf(p, reg) {
  const list = Array.isArray(reg) ? reg : registryPaths(reg);
  let best = null, len = -1;
  for (const { slug, q } of list) {
    const hit = q.endsWith("/") ? p.startsWith(q) : (p === q || p.startsWith(q + "/"));
    if (hit && q.length > len) { best = slug; len = q.length; }
  }
  return best;
}

/* git in one tree: { ok, out, err } */
function gitRunner(timeoutMs) {
  return (tree, args) => {
    const r = cp.spawnSync("git", ["-C", tree, ...args], { encoding: "utf8", windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: timeoutMs || 60000 });
    if (r.error) return { ok: false, out: "", err: r.error.code === "ENOENT" ? "git is not available" : r.error.message };
    return { ok: r.status === 0, out: r.stdout || "", err: (r.stderr || "").trim() };
  };
}

/* git's numstat with -z: "<add>\t<del>\t<path>\0" per file, "-" for both counts on a binary file */
function parseNumstat(out) {
  const files = [];
  String(out || "").split("\0").forEach(e => {
    const m = /^(-|\d+)\t(-|\d+)\t([\s\S]+)$/.exec(e.replace(/^\n+/, ""));
    if (!m) return;
    const bin = m[1] === "-" || m[2] === "-";
    files.push({ path: m[3], add: bin ? 0 : Number(m[1]), del: bin ? 0 : Number(m[2]), bin });
  });
  return files;
}

const lines = x => x.add + x.del;
const order = (a, b) => lines(b) - lines(a) || b.files - a.files || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
/* files [{ path, add, del, bin, kind, system }] into the contract's aggregate: the totals by kind, the folder tree to four levels below the
   repository's root (a deeper file counted in its fourth-level folder; a file at the root in the totals only), each folder's lines by kind (added plus
   removed), its system where every file under it has the same one (else null, and systems the number of systems among them, where any has one); the
   largest files and the rest summed */
function aggregate(files) {
  const totals = { files: 0, add: 0, del: 0, byKind: {} };
  const nodes = new Map(), top = [];
  files.forEach(f => {
    totals.files++; totals.add += f.add; totals.del += f.del;
    const k = totals.byKind[f.kind] || (totals.byKind[f.kind] = { files: 0, add: 0, del: 0 }); k.files++; k.add += f.add; k.del += f.del;
    const dirs = f.path.split("/").slice(0, -1).slice(0, DEPTH);
    let parent = null;
    dirs.forEach((seg, i) => {
      const p = dirs.slice(0, i + 1).join("/") + "/";
      let n = nodes.get(p);
      if (!n) { n = { path: p, files: 0, add: 0, del: 0, kinds: {}, sys: new Set(), depth: i + 1, kids: [] }; nodes.set(p, n); if (parent) parent.kids.push(n); else top.push(n); }
      n.files++; n.add += f.add; n.del += f.del; n.kinds[f.kind] = (n.kinds[f.kind] || 0) + lines(f); n.sys.add(f.system || null);
      parent = n;
    });
  });
  const byKindOrder = o => Object.fromEntries(KINDS.filter(k => k in o).map(k => [k, o[k]]));
  totals.byKind = byKindOrder(totals.byKind);
  const out = n => {
    const named = [...n.sys].filter(Boolean), one = n.sys.size === 1 && named.length === 1 ? named[0] : null;
    const o = { path: n.path, files: n.files, add: n.add, del: n.del, kinds: byKindOrder(n.kinds), system: one };
    if (!one && named.length) o.systems = named.length;
    if (n.kids.length) o.children = n.kids.slice().sort(order).map(out);
    return o;
  };
  const tree = top.slice().sort(order).map(out);
  const sorted = files.slice().sort((a, b) => lines(b) - lines(a) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const largest = sorted.slice(0, LARGEST).map(f => ({ path: f.path, add: f.add, del: f.del, bin: !!f.bin, kind: f.kind, system: f.system || null }));
  const rest = { files: totals.files - largest.length, add: totals.add - largest.reduce((s, f) => s + f.add, 0), del: totals.del - largest.reduce((s, f) => s + f.del, 0) };
  return { totals, tree, largest, rest };
}

/* every string of a value that names a private repository: [text] */
function namedIn(v, privates, acc) {
  const a = acc || [];
  if (typeof v === "string") { if (PR().privateRefs(v, privates).length) a.push(v); }
  else if (Array.isArray(v)) v.forEach(x => namedIn(x, privates, a));
  else if (v && typeof v === "object") Object.values(v).forEach(x => namedIn(x, privates, a));
  return a;
}

const MEMO = new Map();
function compute(opts) {
  const o = opts || {}, git = o.git || gitRunner(o.timeoutMs);
  const merge = typeof o.merge === "string" ? o.merge.trim() : "";
  if (!SHA.test(merge)) return { error: "the board records no merge commit" };
  const roots = [...new Set((o.roots || []).filter(r => typeof r === "string" && r).map(r => path.resolve(r)))];
  if (!roots.length) return { error: "no checkout to read the merge from" };
  const key = `${merge}@${roots.join("|")}`;
  if (!o.git && !o.privates && MEMO.has(key)) return JSON.parse(JSON.stringify(MEMO.get(key)));
  let tree = null, full = null, lastErr = null;
  for (const r of roots) {
    const v = git(r, ["rev-parse", "--verify", "--quiet", `${merge}^{commit}`]);
    if (v.ok && SHA.test(v.out.trim())) { tree = r; full = v.out.trim(); break; }
    lastErr = v.err;
  }
  if (!tree) return { error: lastErr && /not available/.test(lastErr) ? lastErr : `no checkout here holds the merge ${merge.slice(0, 7)}` };
  const p = git(tree, ["rev-parse", "--verify", "--quiet", `${full}^1^{commit}`]), base = p.ok && SHA.test(p.out.trim()) ? p.out.trim() : null;
  /* no parent: a first commit, unless the checkout is shallow and the parent is only out of reach (then every file would read as new) */
  if (!base) { const sh = git(tree, ["rev-parse", "--is-shallow-repository"]); if (!sh.ok || sh.out.trim() !== "false") return { error: `the merge ${full.slice(0, 7)}'s parent cannot be read (${sh.ok ? "the checkout is shallow" : "git cannot tell whether the checkout is shallow"})` }; }
  const d = base ? git(tree, ["diff", "--numstat", "--no-renames", "-z", base, full])
    : git(tree, ["diff-tree", "-r", "--root", "--no-commit-id", "--numstat", "--no-renames", "-z", full]);
  if (!d.ok) return { error: `git could not read the diff (${(d.err || "").split(/\r?\n/)[0]})` };
  const raw = parseNumstat(d.out);
  /* the registry as the merge holds it: none there, no file has a system; one that does not parse records nothing */
  let reg = [];
  const has = git(tree, ["ls-tree", "--name-only", full, "--", REGISTRY]);
  if (!has.ok) return { error: `git could not list the tree (${(has.err || "").split(/\r?\n/)[0]})` };
  if (has.out.trim()) {
    const s = git(tree, ["show", `${full}:${REGISTRY}`]);
    if (!s.ok) return { error: `git could not read ${REGISTRY} (${(s.err || "").split(/\r?\n/)[0]})` };
    try { reg = registryPaths(JSON.parse(s.out)); } catch (e) { return { error: `${REGISTRY} at the merge does not parse (${e.message})` }; }
  }
  let privates = o.privates;
  if (!privates) { try { privates = PR().privatesOf(); } catch (e) { return { error: `the private repositories could not be read (${e.message})` }; } }
  /* the kind and the system read from the path as committed; the path elided before any folder is cut from it */
  const seen = { n: 0 };
  const files = raw.map(f => {
    const e = PR().elidePrivate(f.path, privates), sys = systemOf(f.path, reg);
    seen.n += e.n;
    const es = sys ? PR().elidePrivate(sys, privates) : { text: null, n: 0 }; seen.n += es.n;
    return { path: e.text, add: f.add, del: f.del, bin: f.bin, kind: kindOf(f.path), system: es.text };
  });
  const footprint = { computed: { base: base ? base.slice(0, 7) : null, merge: full.slice(0, 7), from: FROM }, ...aggregate(files) };
  const left = namedIn(footprint, privates);
  if (left.length) return { error: `${left.length} path${left.length === 1 ? "" : "s"} still name${left.length === 1 ? "s" : ""} a private repository after the elision` };
  const res = { footprint, n: seen.n, tree };
  if (!o.git && !o.privates) MEMO.set(key, JSON.parse(JSON.stringify(res)));
  return res;
}

const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
function record(plan, next, opts) {
  const applied = [], warnings = [];
  try {
    if (!plan || typeof plan !== "object" || plan.kind === "tracking" || !next || typeof next !== "object") return { applied, warnings };
    const r = compute(opts);
    if (r.error) { warnings.push(`landed: asBuilt.footprint, the change's lines by folder, is not recorded: ${r.error}; the landing applied without it${next.footprint ? " (the one recorded before is kept)" : ", and the board reads \"not recorded\""}`); return { applied, warnings }; }
    next.footprint = r.footprint;
    const t = r.footprint.totals;
    applied.push(`asBuilt.footprint: ${fmt(t.files)} file${t.files === 1 ? "" : "s"}, +${fmt(t.add)} −${fmt(t.del)} lines (${r.footprint.computed.base || "no parent"} → ${r.footprint.computed.merge})`);
    if (r.n) warnings.push(`private repositories: ${r.n} name${r.n === 1 ? "" : "s"} elided in asBuilt.footprint`);
  } catch (e) { warnings.push(`landed: asBuilt.footprint is not recorded (${e.message}); the landing applied without it`); }
  return { applied, warnings };
}

/* ---------- check.js ---------- */
const isInt = v => Number.isInteger(v) && v >= 0;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const counts = x => isObj(x) && isInt(x.files) && isInt(x.add) && isInt(x.del);
function formProblems(F) {
  const f = [], at = "asBuilt.footprint";
  if (!isObj(F)) return [`${at} must be an object`];
  const C = F.computed;
  if (!isObj(C) || C.from !== FROM || !(typeof C.merge === "string" && SHA.test(C.merge)) || !(C.base === null || (typeof C.base === "string" && SHA.test(C.base)))) f.push(`${at}.computed names the two commits it was read at (base, a commit or null for a first commit; merge, a commit) and from "${FROM}"`);
  const T = F.totals;
  if (!counts(T) || !isObj(T.byKind)) { f.push(`${at}.totals is { files, add, del, byKind }, counts and the counts by kind`); return f; }
  const bk = Object.entries(T.byKind);
  if (bk.some(([k, v]) => !KINDS.includes(k) || !counts(v))) f.push(`${at}.totals.byKind counts { files, add, del } under the kinds ${KINDS.join(", ")}`);
  else if (["files", "add", "del"].some(x => bk.reduce((s, [, v]) => s + v[x], 0) !== T[x])) f.push(`${at}.totals.byKind does not add up to the totals`);
  if (!Array.isArray(F.tree)) f.push(`${at}.tree must be a list of folders`);
  else {
    const seen = new Set();
    const node = (n, depth, parent, where) => {
      if (!isObj(n) || typeof n.path !== "string" || !/^[^/].*\/$/.test(n.path)) { f.push(`${where}.path is a folder's path from the repository's root, ending in "/"`); return null; }
      if (seen.has(n.path)) f.push(`${where}: the folder ${n.path} twice`); seen.add(n.path);
      if (n.path.split("/").length - 1 !== depth || (parent && !n.path.startsWith(parent.path))) f.push(`${where}: ${n.path} is not a folder of level ${depth}${parent ? ` under ${parent.path}` : ""}`);
      if (!counts(n) || n.files < 1) f.push(`${where} needs files (one at least), add and del, counts`);
      if (!isObj(n.kinds) || Object.entries(n.kinds).some(([k, v]) => !KINDS.includes(k) || !isInt(v))) f.push(`${where}.kinds counts the lines under each kind (${KINDS.join(", ")})`);
      else if (isInt(n.add) && isInt(n.del) && Object.values(n.kinds).reduce((s, v) => s + v, 0) !== n.add + n.del) f.push(`${where}.kinds does not add up to its lines added and removed`);
      if (!(n.system === null || (typeof n.system === "string" && n.system))) f.push(`${where}.system is a system's slug, or null`);
      if (n.systems !== undefined && (!Number.isInteger(n.systems) || n.systems < 1 || n.system !== null)) f.push(`${where}.systems counts the systems under a folder whose system is null`);
      if (n.children !== undefined) {
        if (!Array.isArray(n.children) || !n.children.length) f.push(`${where}.children, where present, lists its folders`);
        else if (depth >= DEPTH) f.push(`${where}: the tree goes no deeper than ${DEPTH} levels`);
        else {
          n.children.forEach((c, i) => node(c, depth + 1, n, `${where}.children[${i}]`));
          if (counts(n) && n.children.every(counts) && ["files", "add", "del"].some(x => n.children.reduce((s, c) => s + c[x], 0) > n[x])) f.push(`${where}: its folders count more than it does`);
        }
      }
      return n;
    };
    F.tree.forEach((n, i) => node(n, 1, null, `${at}.tree[${i}]`));
    if (F.tree.every(counts) && ["files", "add", "del"].some(x => F.tree.reduce((s, c) => s + c[x], 0) > T[x])) f.push(`${at}.tree counts more than the totals`);
  }
  const L = F.largest, R = F.rest;
  if (!Array.isArray(L) || L.length > LARGEST) f.push(`${at}.largest must be a list of the largest files (at most ${LARGEST})`);
  else L.forEach((x, i) => { const w = `${at}.largest[${i}]`;
    if (!isObj(x) || typeof x.path !== "string" || !x.path || x.path.endsWith("/") || !isInt(x.add) || !isInt(x.del) || typeof x.bin !== "boolean" || !KINDS.includes(x.kind) || !(x.system === null || (typeof x.system === "string" && x.system))) f.push(`${w} is { path, add, del, bin, kind, system }`);
    else if (x.bin && (x.add || x.del)) f.push(`${w}: a binary file counts no lines`); });
  if (!counts(R)) f.push(`${at}.rest is { files, add, del }, the files the largest leave out, summed`);
  else if (Array.isArray(L) && L.every(x => isObj(x) && isInt(x.add) && isInt(x.del)) && (L.length + R.files !== T.files || L.reduce((s, x) => s + x.add, 0) + R.add !== T.add || L.reduce((s, x) => s + x.del, 0) + R.del !== T.del)) f.push(`${at}: the largest files and the rest do not add up to the totals`);
  return f;
}
function problems(plan) {
  const out = { fail: [], warn: [], ok: [] };
  const A = plan && plan.asBuilt, F = A && typeof A === "object" ? A.footprint : undefined;
  if (F == null) return out;
  if (plan.kind === "tracking") { out.fail.push("FOOTPRINT RECORD MALFORMED: asBuilt.footprint on a tracking board: each unit's own board records its change at its landing"); return out; }
  const form = formProblems(F);
  if (form.length) { out.fail.push(...form.map(x => `FOOTPRINT RECORD MALFORMED: ${x}`)); return out; }
  const m = [A.merge, A.sha].find(s => typeof s === "string" && SHA.test(s));
  if (m && !(m.startsWith(F.computed.merge) || F.computed.merge.startsWith(m))) out.warn.push(`FOOTPRINT RECORD STALE: asBuilt.footprint was read at ${F.computed.merge}, but the board's merge is ${m.slice(0, 7)}: raise landed again to read the change at the merge`);
  out.ok.push(`asBuilt.footprint: ${fmt(F.totals.files)} file${F.totals.files === 1 ? "" : "s"}, +${fmt(F.totals.add)} −${fmt(F.totals.del)} lines (${F.computed.base || "no parent"} → ${F.computed.merge})`);
  return out;
}

module.exports = { compute, record, aggregate, kindOf, systemOf, registryPaths, parseNumstat, problems, formProblems, KINDS, FROM, DEPTH, LARGEST, _memo: MEMO };
