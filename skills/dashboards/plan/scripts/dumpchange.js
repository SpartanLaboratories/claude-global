// The ABI dumps' change at a landing (an issue board's impact.dump; verify/fixtures/prp-contracts/impact.dump.json), and what check.js says of
// it. Not a command: apply-event.js records it at landed, check.js checks it.
//   compute({ merge, roots, privates, git })   the dumps at <merge>^1 and <merge> (every api/<module>.api either commit holds, the binary-
//                                  compatibility validator's dumps), read with git show in the first of roots that holds the merge (the main
//                                  checkout, then the worktree), compared through system/scripts/dumplib.js: { dump } in the contract's form, or
//                                  { error } saying why nothing can be recorded (no merge commit, no tree holding it, git unavailable, a dump that
//                                  does not parse, the private repositories unread). A merge with no parent is a repository's first commit: before
//                                  it nothing existed (base null, every dump new). No dump at either commit: dumps []. Every text of the block runs
//                                  through the private-repositories elision before it is returned (n, the names elided). Memoized per merge and tree
//                                  (the duplicate check applies an event twice).
//   record(plan, opts)             compute() into plan.impact.dump on an issue board: { applied: [...], warnings: [...] }. It never throws and never
//                                  fails the event: on an error nothing is recorded (a dump already recorded stays), a warning says why, and the
//                                  board reads "not recorded". A tracking board records none (its units' boards do); a board with no impact yet
//                                  (impact null) records none either, warned: impact.dump lives in the board's consequences.
//   problems(plan)                 check.js's word on impact.dump: { fail, warn, ok }. A failure only for the block's own form (only record() writes
//                                  it); two warnings, never failures: an unrecorded removal (a class or member the dumps lost while no entry records
//                                  a removal or a breaking change) and the new top-level types no API entry names.
//   newTopTypes(dump)              the new top-level types of the changed dumps: { types, facades } (a file facade, <File>Kt, holds top-level
//                                  functions and is no type)
//   namedTypes(api)                the names the API entries' surfaces give in code spans: each code span, its arguments and type arguments cut,
//                                  and every dotted part of it
//   recordsRemoval(impact)         whether an entry records a removal or a breaking change: an API entry removed, a downstream effect breaking, an
//                                  entry raised to breaking
"use strict";
const path = require("path"), cp = require("child_process");
const D = require(path.resolve(__dirname, "..", "..", "system", "scripts", "dumplib.js"));
const PR = () => require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js"));

/* the JVM dumps (api/<module>.api); a Kotlin/Native library's dump (api/<module>.klib.api) is another format, which dumplib does not read */
const DUMP_PATH = /(^|\/)api\/(?![^/]+\.klib\.api$)[^/]+\.api$/;
const SHA = /^[0-9a-f]{7,40}$/;
/* a dump's module: the folder that holds its api/ folder; a dump at the repository's root is named by its file */
const moduleOf = p => { const m = /^(.*)\/api\/[^/]+\.api$/.exec(p); return m ? m[1] : p.replace(/^api\//, "").replace(/\.api$/, ""); };

/* git in one tree: { ok, out, err } */
function gitRunner(timeoutMs) {
  return (tree, args) => {
    const r = cp.spawnSync("git", ["-C", tree, ...args], { encoding: "utf8", windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: timeoutMs || 60000 });
    if (r.error) return { ok: false, out: "", err: r.error.code === "ENOENT" ? "git is not available" : r.error.message };
    return { ok: r.status === 0, out: r.stdout || "", err: (r.stderr || "").trim() };
  };
}

/* a dump's text that dumplib cannot read whole: a line that opens a class it cannot read (a public or protected line that is no class head) */
const HEAD = /^(?:public|protected)\b.*?\bclass (\S+)(?: : (.*?))? \{\s*$/;
const unreadHeads = text => String(text).replace(/\r\n/g, "\n").split("\n").filter(L => /^(public|protected) /.test(L) && !HEAD.test(L));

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
  /* no parent: a first commit, unless the checkout is shallow and the parent is only out of reach (then every dump would read as new) */
  if (!base) { const sh = git(tree, ["rev-parse", "--is-shallow-repository"]); if (!sh.ok || sh.out.trim() !== "false") return { error: `the merge ${full.slice(0, 7)}'s parent cannot be read (${sh.ok ? "the checkout is shallow" : "git cannot tell whether the checkout is shallow"})` }; }
  const list = sha => { if (!sha) return { ok: true, paths: [] }; const r = git(tree, ["ls-tree", "-r", "--name-only", "-z", sha]); return r.ok ? { ok: true, paths: r.out.split("\0").filter(f => DUMP_PATH.test(f)) } : { ok: false, err: r.err }; };
  const la = list(full), lb = list(base);
  if (!la.ok || !lb.ok) return { error: `git could not list the tree (${(la.err || lb.err || "").split(/\r?\n/)[0]})` };
  const paths = [...new Set([...la.paths, ...lb.paths])].sort();
  const inA = new Set(la.paths), inB = new Set(lb.paths);
  const show = (sha, f) => { const r = git(tree, ["show", `${sha}:${f}`]); return r.ok ? { ok: true, text: r.out } : { ok: false, err: r.err }; };
  const dumps = [];
  for (const f of paths) {
    const tb = inB.has(f) ? show(base, f) : { ok: true, text: null }, ta = inA.has(f) ? show(full, f) : { ok: true, text: null };
    if (!tb.ok || !ta.ok) return { error: `git could not read ${f} (${(tb.err || ta.err || "").split(/\r?\n/)[0]})` };
    for (const [t, at] of [[tb.text, "the base"], [ta.text, "the merge"]]) {
      if (t == null) continue;
      const bad = unreadHeads(t);
      if (bad.length) return { error: `the dump ${f} at ${at} does not parse (${bad.length} line${bad.length === 1 ? "" : "s"} opening a class it cannot read)` };
    }
    const before = D.parse(tb.text), after = D.parse(ta.text), c = D.compare(before, after);
    const seams = c.changed && after ? D.seamsAdded(before, after).map(s => ({ name: s.name, kind: s.kind, members: s.members,
      implementations: s.implementations.map(x => ({ name: x.name, nested: !!x.nested, isNew: !!x.isNew })),
      takenBy: s.takenBy.map(m => m.member), returnedBy: s.returnedBy.map(m => m.member) })) : [];
    dumps.push({ path: f, module: moduleOf(f), changed: c.changed, before: c.before, after: c.after, classes: c.classes, members: c.members, addedKinds: c.addedKinds, seams });
  }
  let privates = o.privates;
  if (!privates) { try { privates = PR().privatesOf(); } catch (e) { return { error: `the private repositories could not be read (${e.message})` }; } }
  const dump = { computed: { base: base ? base.slice(0, 7) : null, merge: full.slice(0, 7), from: "git" }, dumps };
  const seen = { n: 0 }; PR().elideAll(dump, privates, seen);
  const res = { dump, n: seen.n, tree };
  if (!o.git && !o.privates) MEMO.set(key, JSON.parse(JSON.stringify(res)));
  return res;
}

function record(plan, opts) {
  const applied = [], warnings = [];
  try {
    if (!plan || typeof plan !== "object" || plan.kind === "tracking") return { applied, warnings };
    const I = plan.impact;
    if (!I || typeof I !== "object" || Array.isArray(I)) { warnings.push("landed: the ABI dumps' change is not recorded: the board records no consequences yet (impact is null), where it is kept; the board reads \"not recorded\""); return { applied, warnings }; }
    const r = compute(opts);
    if (r.error) { warnings.push(`landed: the ABI dumps' change is not recorded: ${r.error}; the landing applied without it${I.dump ? " (the change recorded before is kept)" : ", and the board reads \"not recorded\""}`); return { applied, warnings }; }
    I.dump = r.dump;
    const ch = r.dump.dumps.filter(d => d.changed);
    applied.push(`impact.dump: ${r.dump.dumps.length ? `${r.dump.dumps.length} ABI dump${r.dump.dumps.length === 1 ? "" : "s"}, ${ch.length ? `${ch.length} changed` : "none changed"}` : "no ABI dump in this repository"} (${r.dump.computed.base || "no parent"} → ${r.dump.computed.merge})`);
    if (r.n) warnings.push(`private repositories: ${r.n} name${r.n === 1 ? "" : "s"} elided in impact.dump`);
  } catch (e) { warnings.push(`landed: the ABI dumps' change is not recorded (${e.message}); the landing applied without it`); }
  return { applied, warnings };
}

/* ---------- check.js ---------- */
const IMP_SECTIONS = ["downstream", "adaptation", "api", "conversion"];
const recordsRemoval = I => !!I && IMP_SECTIONS.some(k => (Array.isArray(I[k]) ? I[k] : []).some(x => x && (x.change === "removed" || x.effect === "breaking" || x.compat === "breaking")));
function namedTypes(api) {
  const out = new Set();
  (Array.isArray(api) ? api : []).forEach(x => { if (!x || typeof x.surface !== "string") return;
    for (const m of x.surface.matchAll(/`([^`]+)`/g)) {
      /* an annotation class is named as it is used, "@Name": the dump names it "Name" */
      const t = m[1].replace(/\(.*$/s, "").replace(/<.*$/s, "").trim().replace(/^@/, ""); if (!t) continue;
      out.add(t); t.split(/[.#$\s]+|::/).filter(Boolean).forEach(s => out.add(s));
    } });
  return out;
}
function newTopTypes(dump) {
  const tops = [];
  ((dump && dump.dumps) || []).forEach(d => { if (!d || !d.changed || !d.classes || !Array.isArray(d.classes.added)) return;
    d.classes.added.forEach(n => { if (typeof n === "string" && n && !n.includes("$") && !n.includes("…") && !tops.includes(n)) tops.push(n); }); });
  return { types: tops.filter(n => !/Kt$/.test(n)), facades: tops.filter(n => /Kt$/.test(n)) };
}
const isInt = v => Number.isInteger(v) && v >= 0;
const strList = v => Array.isArray(v) && v.every(x => typeof x === "string" && x);
const plural = (n, a, b) => `${n} ${n === 1 ? a : (b || a + "s")}`;
const some = (l, k) => `${l.slice(0, k || 6).join(", ")}${l.length > (k || 6) ? `, and ${l.length - (k || 6)} more` : ""}`;
function formProblems(X) {
  const f = [], at = "impact.dump";
  if (!X || typeof X !== "object" || Array.isArray(X)) return [`${at} must be an object`];
  const C = X.computed;
  if (!C || typeof C !== "object" || C.from !== "git" || !(typeof C.merge === "string" && SHA.test(C.merge)) || !(C.base === null || (typeof C.base === "string" && SHA.test(C.base)))) f.push(`${at}.computed names the two commits it was read at (base, a commit or null for a first commit; merge, a commit) and from "git"`);
  if (!Array.isArray(X.dumps)) { f.push(`${at}.dumps must be a list (empty where the repository holds no ABI dump)`); return f; }
  const seen = new Set();
  X.dumps.forEach((d, i) => { const a = `${at}.dumps[${i}]`;
    if (!d || typeof d !== "object") { f.push(`${a} must be an object`); return; }
    if (typeof d.path !== "string" || !/\.api$/.test(d.path)) f.push(`${a}.path is the dump's path (…/api/<module>.api)`);
    else if (seen.has(d.path)) f.push(`${a}: the dump ${d.path} twice`); else seen.add(d.path);
    if (typeof d.module !== "string" || !d.module) f.push(`${a}.module is the dump's module`);
    if (typeof d.changed !== "boolean") f.push(`${a}.changed is true or false`);
    const sum = s => s === null || (s && typeof s === "object" && isInt(s.lines) && isInt(s.classes) && isInt(s.members));
    if (!sum(d.before) || !sum(d.after)) f.push(`${a}.before and .after are each { lines, classes, members }, or null where the commit holds no such dump`);
    else if (d.before === null && d.after === null) f.push(`${a}: a dump at neither commit`);
    const cl = d.classes, mb = d.members;
    if (!cl || typeof cl !== "object" || !strList(cl.added) || !strList(cl.removed)) f.push(`${a}.classes is { added, removed }, each a list of class names`);
    if (!mb || typeof mb !== "object" || !isInt(mb.added) || !strList(mb.removed)) f.push(`${a}.members is { added (a count), removed (a list) }`);
    if (d.addedKinds != null && (typeof d.addedKinds !== "object" || Array.isArray(d.addedKinds) || !Object.values(d.addedKinds).every(isInt))) f.push(`${a}.addedKinds counts the added classes by kind`);
    if (d.seams != null && !Array.isArray(d.seams)) f.push(`${a}.seams must be a list`);
    (Array.isArray(d.seams) ? d.seams : []).forEach((s, j) => { const b = `${a}.seams[${j}]`;
      if (!s || typeof s.name !== "string" || !s.name || !["interface", "abstract"].includes(s.kind) || !isInt(s.members)) f.push(`${b} needs name, kind (interface or abstract) and members (a count)`);
      else if (!Array.isArray(s.implementations) || !s.implementations.every(x => x && typeof x.name === "string" && typeof x.nested === "boolean" && typeof x.isNew === "boolean")) f.push(`${b}.implementations is a list of { name, nested, isNew }`);
      else if (!(Array.isArray(s.takenBy) && s.takenBy.every(x => typeof x === "string")) || !(Array.isArray(s.returnedBy) && s.returnedBy.every(x => typeof x === "string"))) f.push(`${b}.takenBy and .returnedBy are lists of members`); });
    if (f.length) return;
    const moved = d.classes.added.length + d.classes.removed.length + d.members.added + d.members.removed.length;
    if (d.changed !== moved > 0) f.push(`${a}.changed is ${d.changed}, but it records ${moved ? "classes or members added or removed" : "nothing added or removed"}`);
    if (!d.changed && (d.seams || []).length) f.push(`${a}: a dump that did not change opens no seams`);
    const bc = d.before ? d.before.classes : 0, ac = d.after ? d.after.classes : 0;
    if (bc + d.classes.added.length - d.classes.removed.length !== ac) f.push(`${a}: ${bc} classes at the base, +${d.classes.added.length} −${d.classes.removed.length}, do not make the ${ac} at the merge`);
  });
  return f;
}
function problems(plan) {
  const out = { fail: [], warn: [], ok: [] };
  const I = plan && plan.impact;
  if (!I || typeof I !== "object" || I.dump == null) return out;
  if (plan.kind === "tracking") { out.fail.push("DUMP RECORD MALFORMED: impact.dump on a tracking board: the ABI dumps' change is recorded on each unit's own board at its landing"); return out; }
  const form = formProblems(I.dump);
  if (form.length) { out.fail.push(...form.map(x => `DUMP RECORD MALFORMED: ${x}`)); return out; }
  const X = I.dump, A = plan.asBuilt || {}, m = [A.merge, A.sha].find(s => typeof s === "string" && SHA.test(s));
  if (m && !(m.startsWith(X.computed.merge) || X.computed.merge.startsWith(m))) out.warn.push(`DUMP RECORD STALE: impact.dump was read at ${X.computed.merge}, but the board's merge is ${m.slice(0, 7)}: raise landed again to read the dumps at the merge`);
  const ch = X.dumps.filter(d => d.changed);
  if (!X.dumps.length) { out.ok.push("impact.dump: no ABI dump in this repository"); return out; }
  if (!ch.length) { out.ok.push(`impact.dump: the ABI dumps did not change (${plural(X.dumps.length, "dump")})`); return out; }
  /* the removal check: a class or member lost, and whether an entry records a removal or a breaking change */
  const lostC = ch.flatMap(d => d.classes.removed.map(n => `${n}`)), lostM = ch.flatMap(d => d.members.removed);
  if (lostC.length || lostM.length) {
    const what = `${plural(lostC.length, "class", "classes")} and ${plural(lostM.length, "member")} (${some([...lostC, ...lostM], 4)})`;
    if (recordsRemoval(I)) out.ok.push(`impact.dump: the ABI dumps lost ${what}; an entry records a removal or a breaking change`);
    else out.warn.push(`DUMP REMOVAL UNRECORDED: the ABI dumps lost ${what}, and no Consequences entry records a removal or a breaking change: record it (an API entry with change "removed", or a breaking downstream effect), so the board's API changes say what the dumps say`);
  } else out.ok.push("impact.dump: nothing removed from the ABI dumps");
  /* the new top-level types against the types the API entries name */
  const { types, facades } = newTopTypes(X), named = namedTypes(I.api), unnamed = types.filter(n => !named.has(n));
  if (types.length) {
    if (unnamed.length) out.warn.push(`DUMP TYPES UNNAMED: ${unnamed.length} of the ${plural(types.length, "new top-level type")} in the ABI dumps ${unnamed.length === 1 ? "is" : "are"} named by no API entry (${some(unnamed, 8)}): name each in an API entry's surface, in a code span`);
    else out.ok.push(`impact.dump: every new top-level type in the ABI dumps is named by an API entry (${types.length}${facades.length ? `, and ${plural(facades.length, "file facade")}` : ""})`);
  }
  return out;
}

module.exports = { compute, record, problems, formProblems, newTopTypes, namedTypes, recordsRemoval, moduleOf, DUMP_PATH, _memo: MEMO };
