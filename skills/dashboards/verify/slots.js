#!/usr/bin/env node
// The slot tool of the display build (verify/slots.json; SKILL.md, "Files"). A slot is a region between two marker comments, written by its
// owner only: /* slot sNN begin */ ... /* slot sNN end */ in code and CSS, <!-- slot sNN begin --> ... <!-- slot sNN end --> in markup. A job
// works in a copy of the skill laid as ~/.claude is (<copy>/skills/dashboards and <copy>/tools/finding) and writes only its slots and its new
// files (slots.json jobs.<job>.newFiles); a join copies each job's slots into one tree, mechanically.
//   node verify/slots.js manifest <claude root> [--out <file>]          a sha256 per file of skills/dashboards/ and tools/finding/
//   node verify/slots.js check-manifest <claude root> <manifest.json>   the files missing, extra or different (exit 1 on any)
//   node verify/slots.js confined <base skill> <copy skill> --owner <job>
//        refuses (exit 1) a copy that changed anything outside the job's slots and its new files: a file removed, a new file not the job's, a
//        text outside every slot, another job's slot, a marker moved or lost
//   node verify/slots.js apply <copy skill> <target skill> --owner <job> [--wave A|S|B] [--base <base skill>]
//        copies that job's slot bodies (of that wave) and its new files (of that wave, and those of no wave) into the target; with --base it
//        runs confined first and copies nothing when it refuses
//   node verify/slots.js fixtures <skill> [--dry]
//        merges every job's fixture patch, verify/fixtures/prp-patches/<job>.json ({ owner, set: [{ file, block?, path, value }] }), into the
//        standard fixtures; refuses (exit 1, nothing written) a path two patches set, or one a prefix of another's
//   node verify/slots.js labels <skill> [--set <labels.json>] [--check]
//        lists each template's Tab labels (TAB_LABELS) and whether a filled slot draws in each Tab; --set writes the decided labels and nulls
//        every other placeholder, refusing (exit 1, nothing written) a placeholder left on a Tab a filled slot draws in; --check fails on any
//        placeholder (the placing runs it; verify-templates.js refuses to record a template that holds one), and on a null label for a Tab a
//        filled slot draws in (the Tab is never added, so its display would be hidden)
//   node verify/slots.js render <skill> [--template <name>]... [--patch <file>]... [--fixture <template name>=<file.json>]... [--out <dir>]
//        renders each template (every template, or the named ones) with every standard fixture (patched by the given patches) and the given
//        extra fixtures, as verify-templates.js renders them, and runs check-board.js --auto --no-browser on each with the environment the
//        verification sets (DASHBOARDS_TEMPLATES_UNDER_TEST the templates' hashes); prints each rendering's result, exit 1 on a failure
//   node verify/slots.js run-case <skill> <case file> [-- <its args>]
//        runs one case file alone with the environment verify-templates.js gives every case (no browser; the fixture list of private
//        repositories; no watcher; DASHBOARDS_TEMPLATES_UNDER_TEST the skill's five templates' hashes), its output and its exit status
//   node verify/slots.js under-test <skill>     prints that DASHBOARDS_TEMPLATES_UNDER_TEST value
//   node verify/slots.js since <skill> [--set <wave>=<n or next>[,…]] [--check]
//        the probes' since, one number per wave (features.js PRP_SINCE): the skill step the wave's placing takes, one more than the highest
//        since FEATURES holds (next); --check fails while a wave whose probe slots are filled still holds its placeholder
//   node verify/slots.js tree [<skill>] [--s0]  every slot of slots.json in its file, of its kind, every marker known (--s0: every body empty)
//   node verify/slots.js list [--owner <job>] [--file <path>]
//   node verify/slots.js self-test
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cp = require("child_process"), os = require("os");

const SLOTS_FILE = rel => path.join(rel, "verify", "slots.json");
const readSlots = skill => JSON.parse(fs.readFileSync(SLOTS_FILE(skill), "utf8"));
const posix = p => p.split(path.sep).join("/");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

/* ---------- regions ---------- */
const MARK = /\/\* slot (s\d+) (begin|end) \*\/|<!-- slot (s\d+) (begin|end) -->/g;
/* The slots of a text, in order: [{ id, form, beginAt, bodyStart, bodyEnd, endEnd }], and the problems (an unpaired or nested marker, an id twice) */
function regions(text) {
  const out = [], problems = []; let open = null; MARK.lastIndex = 0; let m;
  while ((m = MARK.exec(text))) {
    const id = m[1] || m[3], kind = m[2] || m[4], form = m[1] ? "code" : "markup";
    if (kind === "begin") { if (open) problems.push(`slot ${id} begins inside slot ${open.id}, which never ends`); open ={ id, form, beginAt: m.index, bodyStart: m.index + m[0].length }; }
    else if (!open || open.id !== id || open.form !== form) problems.push(`slot ${id} ends where it did not begin${open ? ` (slot ${open.id} is open)` : ""}`);
    else { open.bodyEnd = m.index; open.endEnd = m.index + m[0].length; out.push(open); open = null; }
  }
  if (open) problems.push(`slot ${open.id} never ends`);
  const seen = new Set(); out.forEach(r => { if (seen.has(r.id)) problems.push(`slot ${r.id} twice`); seen.add(r.id); });
  return { slots: out, problems };
}
const bodiesOf = text => new Map(regions(text).slots.map(r => [r.id, text.slice(r.bodyStart, r.bodyEnd)]));
const blank = s => !/\S/.test(s || "");
/* the text with every slot body emptied: what lies outside the slots */
function outside(text) { const { slots } = regions(text); let o = "", at = 0; slots.forEach(r => { o += text.slice(at, r.bodyStart); at = r.bodyEnd; }); return o + text.slice(at); }
/* the text with the given slots' bodies replaced */
function withBodies(text, bodies) { const { slots } = regions(text); let o = "", at = 0; slots.forEach(r => { o += text.slice(at, r.bodyStart) + (bodies.has(r.id) ? bodies.get(r.id) : text.slice(r.bodyStart, r.bodyEnd)); at = r.bodyEnd; }); return o + text.slice(at); }

/* ---------- trees ---------- */
const TOOLS_OF = skill => path.resolve(skill, "..", "..", "tools", "finding");
function walk(dir, base, outMap) { if (!fs.existsSync(dir)) return outMap; fs.readdirSync(dir, { withFileTypes: true }).forEach(e => { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, base, outMap); else if (e.isFile()) outMap.set(posix(path.relative(base, p)), p); }); return outMap; }
/* every file of a copy: "skills/dashboards/<rel>" and "tools/finding/<rel>", each to its path */
function treeOf(skill) { const root = path.resolve(skill, "..", ".."), m = new Map(); walk(path.resolve(skill), root, m); walk(TOOLS_OF(skill), root, m); return m; }
const skillRel = k => k.startsWith("skills/dashboards/") ? k.slice("skills/dashboards/".length) : null;
const globRe = g => new RegExp("^" + g.split("**").map(p => p.split("*").map(x => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*") + "$");
const ownsNew = (doc, owner, rel) => ((doc.jobs[owner] || {}).newFiles || []).some(g => globRe(g).test(rel));
const newFileWave = (owner, rel) => { const m = new RegExp(`^verify/cases-prp-${owner.replace(/[-]/g, "\\-")}-([a-z])\\.js$`).exec(rel); return m ? m[1].toUpperCase() : null; };

function manifest(root) { const m = {}; ["skills/dashboards", "tools/finding"].forEach(part => { const d = path.join(root, ...part.split("/")); const w = walk(d, root, new Map()); [...w.keys()].forEach(k => { m[k] = sha(fs.readFileSync(w.get(k))); }); });
  return Object.fromEntries(Object.keys(m).sort().map(k => [k, m[k]])); }
function checkManifest(root, want) { const have = manifest(root), bad = [];
  Object.keys(want).forEach(k => { if (!(k in have)) bad.push(`missing   ${k}`); else if (have[k] !== want[k]) bad.push(`differs   ${k}`); });
  Object.keys(have).forEach(k => { if (!(k in want)) bad.push(`extra     ${k}`); });
  return bad; }

/* ---------- confined ---------- */
function confined(baseSkill, copySkill, owner) {
  const doc = readSlots(baseSkill), problems = [], changed = [], added = [];
  if (!doc.jobs[owner]) return { problems: [`no job ${owner} in verify/slots.json`], changed, added };
  const mine = new Set(doc.slots.filter(s => s.owner === owner).map(s => s.id));
  const A = treeOf(baseSkill), B = treeOf(copySkill);
  for (const [k, p] of A) {
    if (!B.has(k)) { problems.push(`${k}: removed`); continue; }
    const a = fs.readFileSync(p), b = fs.readFileSync(B.get(k)); if (a.equals(b)) continue;
    const ta = a.toString("utf8"), tb = b.toString("utf8"), ra = regions(ta), rb = regions(tb);
    if (rb.problems.length) { problems.push(`${k}: ${rb.problems.join("; ")}`); continue; }
    const ia = ra.slots.map(r => r.id).join(","), ib = rb.slots.map(r => r.id).join(",");
    if (ia !== ib) { problems.push(`${k}: its slot markers changed (${ia || "none"} → ${ib || "none"})`); continue; }
    if (outside(ta) !== outside(tb)) { const x = outside(ta).split("\n"), y = outside(tb).split("\n"); let i = 0; while (i < x.length && x[i] === y[i]) i++; problems.push(`${k}: changed outside every slot (first at line ${i + 1} of the text outside the slots)`); continue; }
    const ba = bodiesOf(ta), bb = bodiesOf(tb);
    for (const [id, body] of bb) { if (body === ba.get(id)) continue; if (mine.has(id)) changed.push(`${k} ${id}`); else problems.push(`${k}: slot ${id} is ${(doc.slots.find(s => s.id === id) || {}).owner || "nobody"}'s, not ${owner}'s`); }
  }
  for (const [k] of B) { if (A.has(k)) continue; const rel = skillRel(k); if (rel && ownsNew(doc, owner, rel)) added.push(rel); else problems.push(`${k}: a new file that is not ${owner}'s (slots.json jobs.${owner}.newFiles)`); }
  return { problems, changed, added };
}

/* ---------- apply ---------- */
function apply(copySkill, targetSkill, owner, wave, baseSkill) {
  const doc = readSlots(copySkill), done = [];
  if (baseSkill) { const c = confined(baseSkill, copySkill, owner); if (c.problems.length) return { problems: c.problems, done }; }
  const slots = doc.slots.filter(s => s.owner === owner && (!wave || s.wave === wave));
  const byFile = new Map(); slots.forEach(s => { if (!byFile.has(s.file)) byFile.set(s.file, []); byFile.get(s.file).push(s.id); });
  const problems = [], writes = [];
  for (const [rel, ids] of byFile) {
    const src = fs.readFileSync(path.join(copySkill, ...rel.split("/")), "utf8"), dstFile = path.join(targetSkill, ...rel.split("/")), dst = fs.readFileSync(dstFile, "utf8");
    const sb = bodiesOf(src), db = regions(dst); if (db.problems.length) { problems.push(`${rel} (target): ${db.problems.join("; ")}`); continue; }
    const tids = new Set(db.slots.map(r => r.id)), set = new Map();
    ids.forEach(id => { if (!sb.has(id)) problems.push(`${rel}: slot ${id} is not in the copy`); else if (!tids.has(id)) problems.push(`${rel}: slot ${id} is not in the target`); else set.set(id, sb.get(id)); });
    const next = withBodies(dst, set); if (next !== dst) { writes.push([dstFile, next]); done.push(`${rel}: ${[...set.keys()].filter(id => set.get(id) !== bodiesOf(dst).get(id)).join(", ") || "no change"}`); }
  }
  /* the job's new files: in the copy, matching its patterns; of this wave (a cases-prp-<job>-<w>.js), or of none */
  const T = treeOf(copySkill);
  for (const [k, p] of T) { const rel = skillRel(k); if (!rel || !ownsNew(doc, owner, rel)) continue; if (baseSkill && fs.existsSync(path.join(baseSkill, ...rel.split("/")))) continue;
    const w = newFileWave(owner, rel); if (wave && w && w !== wave) continue;
    const to = path.join(targetSkill, ...rel.split("/")), b = fs.readFileSync(p); if (fs.existsSync(to) && fs.readFileSync(to).equals(b)) continue;
    writes.push([to, b]); done.push(`${rel}: new file`); }
  if (problems.length) return { problems, done: [] };
  writes.forEach(([f, t]) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); });
  return { problems, done };
}

/* ---------- fixtures ---------- */
const STANDARD = ["plan/examples/38-handshake-empty-name/plan.json", "verify/fixtures/tracking.plan.json", "verify/fixtures/sub-issue.plan.json", "verify/fixtures/live-issue.plan.json",
  "verify/fixtures/work-board.json", "verify/fixtures/work-board-live.json", "verify/fixtures/org-work-board.json",
  "templates/state/system.html#state", "templates/state/supersystem.html#state", "templates/state/state.json", "templates/state/systems.json", "system/examples/webtools-udp/state.json"];
const segs = p => String(p).replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
function setPath(obj, p, v) { const s = segs(p); let o = obj; for (let i = 0; i < s.length - 1; i++) { const k = s[i], nx = s[i + 1]; if (o[k] == null || typeof o[k] !== "object") o[k] = /^\d+$/.test(nx) ? [] : {}; o = o[k]; } o[s[s.length - 1]] = v; }
const blockRe = id => new RegExp(`(<script type="application/json" id="${id}">\\r?\\n)([\\s\\S]*?)(</script>)`);
const stateText = st => "{\n" + Object.entries(st).map(([k, v]) => "  " + JSON.stringify(k) + ": " + inlineJson(v)).join(",\n") + "\n}\n";
function inlineJson(v) { if (Array.isArray(v)) return "[" + v.map(inlineJson).join(", ") + "]"; if (v && typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ": " + inlineJson(x)).join(", ") + "}"; return JSON.stringify(v); }
/* the patches of a tree, checked: { patches: [{ owner, set }], problems } */
function readPatches(skill) {
  const dir = path.join(skill, "verify", "fixtures", "prp-patches"), problems = [], patches = [];
  if (!fs.existsSync(dir)) return { patches, problems };
  const doc = readSlots(skill);
  fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().forEach(f => { let p; try { p = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { problems.push(`${f}: ${e.message}`); return; }
    const owner = f.replace(/\.json$/, ""); if (p.owner !== owner || !doc.jobs[owner]) problems.push(`${f}: its owner must be the job its file names (${owner})`);
    if (!Array.isArray(p.set)) { problems.push(`${f}: needs set, a list of { file, block?, path, value }`); return; }
    p.set.forEach((x, i) => { const key = x && x.file + (x.block ? "#" + x.block : ""); if (!x || !STANDARD.includes(key) || typeof x.path !== "string" || !x.path || !("value" in x)) problems.push(`${f}: set[${i}] needs a standard fixture (${STANDARD.join(", ")}), a path and a value`); });
    patches.push({ owner, set: p.set }); });
  const all = patches.flatMap(p => p.set.map(x => ({ owner: p.owner, key: x.file + (x.block ? "#" + x.block : ""), s: segs(x.path) })));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.key !== b.key) continue; const n = Math.min(a.s.length, b.s.length);
    if (a.s.slice(0, n).join(".") === b.s.slice(0, n).join(".")) problems.push(`${a.key}: ${a.owner} sets ${a.s.join(".")} and ${b.owner} sets ${b.s.join(".")}${a.owner === b.owner ? " (one patch, twice)" : ""}`); }
  return { patches, problems };
}
/* a fixture's text with patches applied (the file's own text in, its text out) */
function patchText(key, text, sets) {
  if (!sets.length) return text;
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  if (key.includes("#")) { const m = blockRe(key.split("#")[1]).exec(text); if (!m) throw new Error(`${key}: no ${key.split("#")[1]} block`); const o = JSON.parse(m[2]); sets.forEach(x => setPath(o, x.path, x.value));
    return text.replace(m[0], () => m[1] + stateText(o).replace(/\n/g, eol) + m[3]); }
  const o = JSON.parse(text); sets.forEach(x => setPath(o, x.path, x.value));
  return (/state\.json$/.test(key) ? stateText(o) : JSON.stringify(o, null, 2) + "\n").replace(/\n/g, eol);
}
function fixtures(skill, dry) {
  const { patches, problems } = readPatches(skill); if (problems.length) return { problems, wrote: [] };
  const by = new Map(); patches.forEach(p => p.set.forEach(x => { const k = x.file + (x.block ? "#" + x.block : ""); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }));
  const wrote = [];
  for (const [k, sets] of by) { const f = path.join(skill, ...k.split("#")[0].split("/")), t = fs.readFileSync(f, "utf8"), n = patchText(k, t, sets); if (n !== t) { if (!dry) fs.writeFileSync(f, n); wrote.push(`${k}: ${sets.map(x => x.path).join(", ")}`); } }
  return { problems, wrote };
}

/* ---------- labels ---------- */
const TEMPLATES = ["templates/work/dashboard.html", "templates/work/board.html", "templates/work/org-board.html", "templates/state/system.html", "templates/state/supersystem.html"];
const LABELS_RE = /^const TAB_LABELS=(\{.*\});$/m;
const PLACEHOLDER = /⟦[^⟧]*⟧/;
const labelsOf = text => { const m = LABELS_RE.exec(text); return m ? JSON.parse(m[1]) : null; };
/* a template's text: its placeholders, each a problem for the record (verify-templates.js) and the placing */
function labelProblems(text) { const L = labelsOf(String(text).replace(/\r\n/g, "\n")); if (!L) return []; return Object.entries(L).filter(([, v]) => typeof v === "string" && PLACEHOLDER.test(v)).map(([k, v]) => `the Tab label ${k} is a placeholder (${v}): its decided label goes in with verify/slots.js labels --set`); }
/* whether a filled slot draws in a Tab of a template */
/* (a Tab whose home is set elsewhere in the template's places block, "home":"timeline", is no Tab there: it needs no label) */
function tabLive(skill, doc, key, rel, text) { const ids = (((doc.tabs || {})[key] || {}).templates || {})[rel] || [], b = bodiesOf(text);
  const D = /^const DISPLAY_TABS=(\[.*\]);$/m.exec(text), spec = D ? (JSON.parse(D[1]).find(t => t.key === key) || {}) : {};
  return spec.home !== "timeline" && ids.some(id => !blank(b.get(id))); }
function labels(skill, setFile, check) {
  const doc = readSlots(skill), decided = setFile ? JSON.parse(fs.readFileSync(setFile, "utf8")) : null, rows = [], problems = [], writes = [];
  TEMPLATES.forEach(rel => { const f = path.join(skill, ...rel.split("/")); if (!fs.existsSync(f)) return; const raw = fs.readFileSync(f, "utf8"), t = raw.replace(/\r\n/g, "\n"), L = labelsOf(t); if (!L) { rows.push(`${rel}: no labels block`); return; }
    const next = { ...L };
    Object.keys(L).forEach(k => { const live = tabLive(skill, doc, k, rel, t), ph = typeof L[k] === "string" && PLACEHOLDER.test(L[k]);
      rows.push(`${rel}: ${k} ${JSON.stringify(L[k])}${ph ? " (placeholder)" : ""}${live ? ", drawn by a filled slot" : ", no filled slot"}`);
      if (decided) { if (typeof decided[k] === "string" && decided[k].trim() && !PLACEHOLDER.test(decided[k])) next[k] = decided[k]; else if (ph) { if (live) problems.push(`${rel}: ${k} is drawn by a filled slot and has no decided label: the wave waits on its term`); else next[k] = null; } }
      else if (check && ph) problems.push(`${rel}: ${k} is a placeholder (${L[k]})`);
      else if (check && live && L[k] == null) problems.push(`${rel}: ${k} is null, and a filled slot draws in it: the Tab is never added, so its display is hidden; its decided label goes in with labels --set`); });
    if (decided && JSON.stringify(next) !== JSON.stringify(L)) { const eol = /\r\n/.test(raw) ? "\r\n" : "\n"; writes.push([f, t.replace(LABELS_RE, () => `const TAB_LABELS=${JSON.stringify(next)};`).replace(/\n/g, eol)]); } });
  if (!problems.length) writes.forEach(([f, t]) => fs.writeFileSync(f, t));
  return { rows, problems, wrote: problems.length ? [] : writes.map(w => posix(path.relative(skill, w[0]))) };
}

/* ---------- render ---------- */
const SETS = [
  { name: "templates/work/dashboard.html", block: "plan", fixtures: ["plan/examples/38-handshake-empty-name/plan.json", "verify/fixtures/tracking.plan.json", "verify/fixtures/sub-issue.plan.json", "verify/fixtures/live-issue.plan.json", null] },
  { name: "templates/work/board.html", block: "board", fixtures: ["verify/fixtures/work-board.json", "verify/fixtures/work-board-live.json", null] },
  { name: "templates/work/org-board.html", block: "board", fixtures: ["verify/fixtures/org-work-board.json", null] },
  { name: "templates/state/system.html", block: null, fixtures: [null] },
  { name: "templates/state/supersystem.html", block: null, fixtures: [null] },
];
/* the lines verify-templates.js counts as a rendering's failure */
const BAD = /FAIL|ERROR|NOT VISIBLE|NO LEGEND|MISSING|WRONG|DEAD|TOO MANY|HORIZONTAL|GRADE REFERENCE|LEVEL REFERENCE|RAW UTC STAMP|PALETTE IN STATUS HUE|IMPACT SHOWS PLANNING|DASHED NOT PLANNED|FOOTER NOT IN ITS FORM|STATE |EMBED DIFFERS|PART UNKNOWN|DSL KEYWORD ID|DSL UNKNOWN ELEMENT|NOT RUN/;
function render(skill, opts) {
  skill = path.resolve(skill);
  const { sha: tsha } = require(path.join(skill, "system", "scripts", "deviation.js")), lib = require(path.join(skill, "plan", "scripts", "lib.js"));
  const outDir = path.resolve(opts.out || fs.mkdtempSync(path.join(os.tmpdir(), "prp-render-")));
  const sets = []; (opts.patches || []).forEach(p => { const x = JSON.parse(fs.readFileSync(p, "utf8")); (x.set || []).forEach(s => sets.push(s)); });
  const forKey = k => sets.filter(x => x.file + (x.block ? "#" + x.block : "") === k);
  const extra = (opts.fixtures || []).map(s => { const i = s.indexOf("="); return { name: s.slice(0, i), file: path.resolve(s.slice(i + 1)) }; });
  const targets = SETS.filter(t => !opts.templates || !opts.templates.length || opts.templates.includes(t.name)).filter(t => fs.existsSync(path.join(skill, ...t.name.split("/"))));
  const all = SETS.filter(t => fs.existsSync(path.join(skill, ...t.name.split("/")))).map(t => tsha(fs.readFileSync(path.join(skill, ...t.name.split("/")), "utf8")));
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_VERIFY: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_PRIVATES: process.env.DASHBOARDS_PRIVATES || path.join(skill, "verify", "fixtures", "private-repositories.json"),
    DASHBOARDS_TEMPLATES_UNDER_TEST: JSON.stringify(all), DASHBOARDS_ADMIN_STATE: path.join(outDir, "no-state.json") };
  const results = [], checker = path.join(skill, "system", "scripts", "check-board.js");
  targets.forEach(t => {
    let tpl = fs.readFileSync(path.join(skill, ...t.name.split("/")), "utf8");
    if (!t.block) tpl = patchText(t.name + "#state", tpl, forKey(t.name + "#state"));
    const fx = [...t.fixtures.map(f => ({ label: f ? path.basename(f, ".json").replace(/\.plan$/, "") : "placeholder", text: f ? patchText(f, fs.readFileSync(path.join(skill, ...f.split("/")), "utf8"), forKey(f)) : null })),
      ...extra.filter(e => e.name === t.name).map(e => ({ label: "extra-" + path.basename(e.file, ".json"), text: fs.readFileSync(e.file, "utf8") }))];
    fx.forEach(x => {
      const dir = path.join(outDir, path.basename(t.name, ".html") + "-" + x.label); fs.mkdirSync(dir, { recursive: true });
      const page = path.join(dir, t.block === "plan" ? "dashboard.html" : "index.html");
      let html = tpl; if (x.text != null && t.block) { const open = `<script type="application/json" id="${t.block}">`, a = html.indexOf(open), b = html.indexOf("</script>", a + open.length); html = html.slice(0, a + open.length) + "\n" + x.text.replace(/<\/script/gi, "<\\/script").trim() + "\n" + html.slice(b); }
      fs.writeFileSync(page, html);
      if (t.block) fs.writeFileSync(path.join(dir, t.block === "board" ? "board.js" : "plan.js"), lib.sidecarText(t.block, x.text != null ? x.text : "{}"));
      const r = cp.spawnSync(process.execPath, [checker, page, "--auto", "--no-browser"], { encoding: "utf8", env, windowsHide: true, timeout: 110000 });
      const lines = (r.stdout || "").split(/\r?\n/);
      fs.writeFileSync(path.join(dir, "check-board.out.txt"), (r.stdout || "") + (r.stderr ? "\n--- stderr\n" + r.stderr : "") + `\n--- exit ${r.status}\n`);
      results.push({ template: t.name, fixture: x.label, pass: r.status === 0, status: r.status, bad: lines.filter(l => !/^CHECK note:/.test(l) && BAD.test(l)), out: path.join(dir, "check-board.out.txt") });
    });
  });
  return { outDir, results };
}

/* ---------- the probes' since, one number per wave (features.js PRP_SINCE) ---------- */
const SINCE_RE = /^const PRP_SINCE = (\{.*\});$/m;
const sinceRead = lit => Object.fromEntries([...lit.matchAll(/(\w+):\s*("[^"]*"|\d+)/g)].map(([, k, v]) => [k, /^\d+$/.test(v) ? Number(v) : JSON.parse(v)]));
const sinceText = o => `const PRP_SINCE = { ${Object.entries(o).map(([k, v]) => `${k}: ${typeof v === "number" ? v : JSON.stringify(v)}`).join(", ")} };`;
/* the wave's number: the skill step its placing takes, one more than the highest since FEATURES holds (a literal since: N, or a wave's number already set);
   --set A=<n> or A=next writes it; --check fails while a wave whose probe slots are filled still holds its placeholder */
function since(skill, setArg, check) {
  const f = path.join(skill, "system", "scripts", "features.js"), raw = fs.readFileSync(f, "utf8"), t = raw.replace(/\r\n/g, "\n"), m = SINCE_RE.exec(t);
  if (!m) return { problems: ["system/scripts/features.js holds no PRP_SINCE line"], rows: [], wrote: false };
  const cur = sinceRead(m[1]), lits = [...t.matchAll(/\bsince: (\d+)\b/g)].map(x => Number(x[1])), top = Math.max(0, ...lits, ...Object.values(cur).filter(v => typeof v === "number"));
  const doc = readSlots(skill), probes = doc.slots.filter(s => s.file === "system/scripts/features.js"), b = bodiesOf(t), problems = [], next = { ...cur };
  if (setArg) String(setArg).split(",").filter(Boolean).forEach(p => { const [w, v] = p.split("="); if (!(w in cur)) { problems.push(`no wave ${w} in PRP_SINCE`); return; }
    const n = v === "next" ? top + 1 : /^\d+$/.test(v || "") ? Number(v) : NaN;
    if (!Number.isInteger(n) || n <= 0) problems.push(`${p}: a wave's number is a positive whole number, or next`);
    else if (n <= Math.max(0, ...lits)) problems.push(`${p}: ${n} is not a new skill step (the highest since in FEATURES is ${Math.max(0, ...lits)})`);
    else next[w] = n; });
  const rows = Object.keys(next).map(w => { const filled = probes.filter(s => s.wave === w && !blank(b.get(s.id))).length; return { w, v: next[w], filled }; });
  if (check) rows.filter(r => typeof r.v !== "number" && r.filled).forEach(r => problems.push(`wave ${r.w}: ${r.filled} probe slot(s) filled and its since still a placeholder (${JSON.stringify(r.v)}): node verify/slots.js since <skill> --set ${r.w}=next`));
  let wrote = false;
  if (setArg && !problems.length && JSON.stringify(next) !== JSON.stringify(cur)) { const eol = /\r\n/.test(raw) ? "\r\n" : "\n"; fs.writeFileSync(f, t.replace(SINCE_RE, () => sinceText(next)).replace(/\n/g, eol)); wrote = true; }
  return { problems, rows: rows.map(r => `wave ${r.w}: ${JSON.stringify(r.v)}${typeof r.v === "number" ? "" : " (placeholder)"}, ${r.filled} probe slot(s) filled; the next skill step is ${top + 1}`), wrote };
}

/* ---------- a case file alone, with the verification's environment ---------- */
/* what verify-templates.js sets for every case it runs: no browser, no live GitHub or machine cache (the fixture list of private repositories), no
   progress watcher, and the templates under test counted as verified (deviation.js verified()) */
function caseEnv(skill) {
  skill = path.resolve(skill);
  const { sha: tsha } = require(path.join(skill, "system", "scripts", "deviation.js"));
  const all = SETS.map(t => path.join(skill, ...t.name.split("/"))).filter(f => fs.existsSync(f)).map(f => tsha(fs.readFileSync(f, "utf8")));
  return { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_VERIFY: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_PRIVATES: process.env.DASHBOARDS_PRIVATES || path.join(skill, "verify", "fixtures", "private-repositories.json"), DASHBOARDS_TEMPLATES_UNDER_TEST: JSON.stringify(all) };
}
function runCase(skill, file, extra) {
  const f = path.join(path.resolve(skill), "verify", path.basename(file));
  if (!/^cases-[\w-]+\.js$/.test(path.basename(file)) || !fs.existsSync(f)) return { status: 2, out: `no case file verify/${path.basename(file)}` };
  const r = cp.spawnSync(process.execPath, [f, ...(extra || [])], { cwd: path.resolve(skill), encoding: "utf8", env: caseEnv(skill), windowsHide: true, timeout: 110000 });
  return { status: r.status == null ? (r.error ? r.error.code : "killed") : r.status, out: (r.stdout || "") + (r.stderr ? r.stderr : "") };
}

/* ---------- the self-test ---------- */
function selfTest() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "prp-slots-selftest-")), cases = [];
  const ok = (name, cond, detail) => cases.push([name, !!cond, detail || ""]);
  const lay = (root, files) => Object.entries(files).forEach(([rel, text]) => { const f = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); });
  const doc = { schema: "prp-slots/1", jobs: { one: { waves: ["A"], newFiles: ["verify/cases-prp-one.js", "verify/prp/one/**", "verify/fixtures/prp-patches/one.json", "plan/scripts/onelib.js"] }, two: { waves: ["A", "B"], newFiles: ["verify/cases-prp-two.js", "verify/cases-prp-two-a.js", "verify/cases-prp-two-b.js", "verify/prp/two/**", "verify/fixtures/prp-patches/two.json"] } },
    slots: [{ id: "s01", file: "a.js", kind: "code", owner: "one", wave: "A" }, { id: "s02", file: "a.js", kind: "code", owner: "two", wave: "A" }, { id: "s03", file: "b.html", kind: "markup", owner: "two", wave: "B" }, { id: "s04", file: "templates/work/board.html", kind: "script", owner: "two", wave: "B", hosts: ["slot-s04"], tab: "T-3" }],
    tabs: { "T-3": { templates: { "templates/work/board.html": ["s04"] } } } };
  const A0 = "const x = 1;\n/* slot s01 begin */\n/* slot s01 end */\nconst y = 2;\n  /* slot s02 begin */\n  /* slot s02 end */\n";
  const B0 = "<div><!-- slot s03 begin --><!-- slot s03 end --></div>\n";
  const BOARD0 = "<script>\nconst TAB_LABELS={\"T-3\":\"⟦T-3⟧\",\"T-4\":\"⟦T-4⟧\"};\n/* slot s04 begin */\n/* slot s04 end */\n</script>\n";
  const base = { "a.js": A0, "b.html": B0, "templates/work/board.html": BOARD0, "verify/slots.json": JSON.stringify(doc), "verify/fixtures/work-board.json": JSON.stringify({ schema: "work-board/1", rows: [{ issue: 1 }] }, null, 2) + "\n" };
  const mkTree = name => { const sk = path.join(T, name, "skills", "dashboards"); lay(sk, base); lay(path.join(T, name, "tools", "finding"), { "lists.js": "// stand-in\n" }); return sk; };
  try {
    const S0 = mkTree("s0"), C1 = mkTree("c1");
    ok("regions: a text's slots in order", regions(A0).slots.map(r => r.id).join(",") === "s01,s02" && !regions(A0).problems.length);
    ok("regions: an unpaired or nested marker is a problem", regions("/* slot s01 begin */ /* slot s02 begin */ /* slot s02 end */").problems.length === 1 && regions("/* slot s09 end */").problems.length === 1 && regions("<!-- slot s03 begin --> /* slot s03 end */").problems.length === 2 && regions("/* slot s04 begin */").problems.length === 1);
    ok("confined: an untouched copy passes, nothing changed", (c => !c.problems.length && !c.changed.length)(confined(S0, C1, "one")));
    lay(C1, { "a.js": A0.replace("/* slot s01 begin */\n", "/* slot s01 begin */\nconst mine = 3;\n"), "verify/cases-prp-one.js": "// cases\n", "verify/prp/one/data.json": "{}\n", "plan/scripts/onelib.js": "// lib\n" });
    const c1 = confined(S0, C1, "one");
    ok("confined: its own slot and its new files pass", !c1.problems.length && c1.changed.join() === "skills/dashboards/a.js s01" && c1.added.length === 3, JSON.stringify(c1));
    ok("confined: the same copy is refused to another job (a slot not its own, new files not its own)", confined(S0, C1, "two").problems.length >= 4);
    const C2 = mkTree("c2"); lay(C2, { "a.js": A0.replace("const y = 2;", "const y = 3;") });
    ok("confined: a change outside every slot is refused", confined(S0, C2, "one").problems.some(p => /outside every slot/.test(p)));
    const C3 = mkTree("c3"); lay(C3, { "a.js": A0.replace("/* slot s02 end */", "/* slot s02 end */ /* slot s05 begin */ /* slot s05 end */") });
    ok("confined: a marker added or lost is refused", confined(S0, C3, "one").problems.some(p => /markers changed/.test(p)));
    const C4 = mkTree("c4"); fs.unlinkSync(path.join(C4, "b.html")); lay(C4, { "verify/other.js": "x\n" });
    ok("confined: a removed file and a new file no job owns are refused", (p => p.some(x => /removed/.test(x)) && p.some(x => /new file that is not/.test(x)))(confined(S0, C4, "one").problems));
    const C5 = mkTree("c5"); lay(path.join(T, "c5", "tools", "finding"), { "lists.js": "// changed\n" });
    ok("confined: the finding tool is outside every job", confined(S0, C5, "one").problems.some(p => /tools\/finding\/lists\.js/.test(p)));
    /* apply */
    const J = mkTree("join"); const C6 = mkTree("c6");
    lay(C6, { "a.js": A0.replace("  /* slot s02 begin */\n", "  /* slot s02 begin */\n  two();\n"), "b.html": B0.replace("<!-- slot s03 begin -->", "<!-- slot s03 begin --><p>b</p>"), "templates/work/board.html": BOARD0.replace("/* slot s04 begin */\n", "/* slot s04 begin */\naddDisplay({id:\"x\",host:\"slot-s04\",draw(){}});\n"), "verify/cases-prp-two-a.js": "// a\n", "verify/cases-prp-two-b.js": "// b\n", "verify/prp/two/f.json": "{}\n" });
    const r1 = apply(C1, J, "one", "A", S0);
    ok("apply: a job's slot and new files into the join, after confined", !r1.problems.length && /const mine = 3;/.test(fs.readFileSync(path.join(J, "a.js"), "utf8")) && fs.existsSync(path.join(J, "plan", "scripts", "onelib.js")), JSON.stringify(r1));
    const r2 = apply(C6, J, "two", "A", S0), ja = fs.readFileSync(path.join(J, "a.js"), "utf8");
    ok("apply --wave A: only that wave's slots and new files (and those of no wave)", !r2.problems.length && /two\(\);/.test(ja) && /const mine = 3;/.test(ja) && !/<p>b<\/p>/.test(fs.readFileSync(path.join(J, "b.html"), "utf8")) && fs.existsSync(path.join(J, "verify", "cases-prp-two-a.js")) && !fs.existsSync(path.join(J, "verify", "cases-prp-two-b.js")) && fs.existsSync(path.join(J, "verify", "prp", "two", "f.json")), JSON.stringify(r2));
    const r3 = apply(C6, J, "two", "B", S0);
    ok("apply --wave B: the rest of the job's slots", !r3.problems.length && /<p>b<\/p>/.test(fs.readFileSync(path.join(J, "b.html"), "utf8")) && fs.existsSync(path.join(J, "verify", "cases-prp-two-b.js")), JSON.stringify(r3));
    ok("apply: a copy that is not confined copies nothing", (r => r.problems.length && !r.done.length)(apply(C2, J, "one", null, S0)));
    /* labels */
    const lb = labels(J, null, true);
    ok("labels --check: a placeholder fails", lb.problems.length === 2 && lb.rows.some(x => /T-3 .*drawn by a filled slot/.test(x)), JSON.stringify(lb));
    const lf = path.join(T, "labels.json"); fs.writeFileSync(lf, "{}");
    ok("labels --set with no decided label: refused while a filled slot draws in the Tab, nothing written", (r => r.problems.length === 1 && !r.wrote.length && /⟦T-3⟧/.test(fs.readFileSync(path.join(J, "templates", "work", "board.html"), "utf8")))(labels(J, lf)));
    fs.writeFileSync(lf, JSON.stringify({ "T-3": "Record" }));
    const ls = labels(J, lf), bt = fs.readFileSync(path.join(J, "templates", "work", "board.html"), "utf8");
    ok("labels --set: the decided label written, the other placeholder nulled; then --check passes", !ls.problems.length && /"T-3":"Record"/.test(bt) && /"T-4":null/.test(bt) && !labels(J, null, true).problems.length && !labelProblems(bt).length, JSON.stringify(ls));
    ok("labelProblems: a template's placeholders, for the record", labelProblems(BOARD0).length === 2 && !labelProblems("no block").length);
    /* a Tab whose home is the Timeline Tab (the places block's one setting) needs no label: --set nulls it though its slot is filled */
    const bf = path.join(J, "templates", "work", "board.html"), bt0 = fs.readFileSync(bf, "utf8");
    fs.writeFileSync(bf, bt0.replace(/"T-3":"Record"/, "\"T-3\":\"⟦T-3⟧\"").replace("const TAB_LABELS=", "const DISPLAY_TABS=[{\"key\":\"T-3\",\"home\":\"timeline\",\"hosts\":[\"slot-s04\"]}];\nconst TAB_LABELS="));
    fs.writeFileSync(lf, "{}"); const lt = labels(J, lf);
    ok("labels --set: a Tab whose home is set to the Timeline Tab needs no label, its placeholder nulled", !lt.problems.length && /"T-3":null/.test(fs.readFileSync(bf, "utf8")), JSON.stringify(lt));
    fs.writeFileSync(bf, bt0);
    /* a Tab a filled slot draws in, its label null (never added, so the display is hidden): --check fails, naming it; a null Tab no filled slot draws in passes */
    fs.writeFileSync(bf, bt0.replace(/"T-3":"Record"/, "\"T-3\":null"));
    const ln = labels(J, null, true);
    ok("labels --check: a null label on a Tab a filled slot draws in fails, naming it; a null on a Tab no filled slot draws in passes", ln.problems.length === 1 && /T-3 .*null/.test(ln.problems[0]) && !ln.problems.some(p => /T-4/.test(p)), JSON.stringify(ln.problems));
    fs.writeFileSync(lf, JSON.stringify({ "T-3": "Record" }));
    ok("…labels --set with the decided label clears it: --check passes", !labels(J, lf).problems.length && !labels(J, null, true).problems.length && /"T-3":"Record"/.test(fs.readFileSync(bf, "utf8")));
    fs.writeFileSync(bf, bt0);
    /* fixtures */
    lay(J, { "verify/fixtures/prp-patches/one.json": JSON.stringify({ owner: "one", set: [{ file: "verify/fixtures/work-board.json", path: "rows[0].run", value: { visits: [] } }] }), "verify/fixtures/prp-patches/two.json": JSON.stringify({ owner: "two", set: [{ file: "verify/fixtures/work-board.json", path: "rows[0].dates", value: { landed: "2026-11-01" } }] }) });
    const fx = fixtures(J);
    ok("fixtures: two patches merged into a standard fixture", !fx.problems.length && (o => o.rows[0].run && o.rows[0].dates)(JSON.parse(fs.readFileSync(path.join(J, "verify", "fixtures", "work-board.json"), "utf8"))), JSON.stringify(fx));
    lay(J, { "verify/fixtures/prp-patches/two.json": JSON.stringify({ owner: "two", set: [{ file: "verify/fixtures/work-board.json", path: "rows[0].run.visits", value: [1] }] }) });
    ok("fixtures: a path two patches set (one a prefix of the other) is refused, nothing written", (r => r.problems.length === 1 && !r.wrote.length)(fixtures(J)));
    /* since */
    const F = path.join(T, "since", "skills", "dashboards"), feat = "const FEATURES = [\n  { id: \"x\", since: 62 },\n  /* slot s01 begin */\n  /* slot s01 end */\n];\nconst PRP_SINCE = { A: \"wave-A\", B: \"wave-B\" };\n";
    lay(F, { "system/scripts/features.js": feat, "verify/slots.json": JSON.stringify({ jobs: { one: { waves: ["A"], newFiles: [] } }, slots: [{ id: "s01", file: "system/scripts/features.js", kind: "code", owner: "one", wave: "A" }] }) });
    ok("since --check: a placeholder with no filled probe slot passes", !since(F, null, true).problems.length);
    fs.writeFileSync(path.join(F, "system", "scripts", "features.js"), feat.replace("/* slot s01 begin */\n", "/* slot s01 begin */\n  { id: \"y\", since: PRP_SINCE.A },\n"));
    ok("since --check: a wave whose probe slot is filled and whose since is still a placeholder fails", since(F, null, true).problems.length === 1);
    ok("since --set: a number not above the highest since is refused, nothing written", (r => r.problems.length === 1 && !r.wrote && /"wave-A"/.test(fs.readFileSync(path.join(F, "system", "scripts", "features.js"), "utf8")))(since(F, "A=62")));
    const sn = since(F, "A=next"), ft = fs.readFileSync(path.join(F, "system", "scripts", "features.js"), "utf8");
    ok("since --set A=next: the next skill step written, the other wave left; then --check passes; the next wave takes the step after", !sn.problems.length && sn.wrote && /const PRP_SINCE = \{ A: 63, B: "wave-B" \};/.test(ft) && !since(F, null, true).problems.length && (r => r.wrote && /B: 64/.test(fs.readFileSync(path.join(F, "system", "scripts", "features.js"), "utf8")))(since(F, "B=next")), JSON.stringify(sn));
    /* manifest */
    const m = manifest(path.join(T, "s0"));
    ok("manifest: every file of skills/dashboards and tools/finding, and a copy checks against it", Object.keys(m).length === 6 && !checkManifest(path.join(T, "s0"), m).length && checkManifest(path.join(T, "c1"), m).length === 4, JSON.stringify(checkManifest(path.join(T, "c1"), m)));
  } catch (e) { cases.push(["the self-test runs to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); }
  finally { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) { /* left in the temp root */ } }
  return cases;
}
/* the real tree: every slot of slots.json in its file once, of its kind, and every marker known; with s0 true, every body empty */
function treeProblems(skill, s0) {
  const doc = readSlots(skill), problems = [], files = [...new Set(doc.slots.map(s => s.file))];
  const seen = new Map();
  files.forEach(rel => { const f = path.join(skill, ...rel.split("/")); if (!fs.existsSync(f)) { problems.push(`${rel}: not in the skill`); return; } const t = fs.readFileSync(f, "utf8"), r = regions(t);
    r.problems.forEach(p => problems.push(`${rel}: ${p}`)); r.slots.forEach(x => { seen.set(x.id, rel); const s = doc.slots.find(y => y.id === x.id); if (!s) problems.push(`${rel}: slot ${x.id} is in no entry of slots.json`); else if (s.file !== rel) problems.push(`${rel}: slot ${x.id} belongs to ${s.file}`); else if ((x.form === "markup") !== (s.kind === "markup")) problems.push(`${rel}: slot ${x.id} is a ${x.form} region, slots.json says ${s.kind}`);
      if (s0 && !blank(t.slice(x.bodyStart, x.bodyEnd))) problems.push(`${rel}: slot ${x.id} is not empty`); }); });
  doc.slots.forEach(s => { if (!seen.has(s.id)) problems.push(`${s.file}: slot ${s.id} (${s.owner}) is not in the file`); if (!doc.jobs[s.owner]) problems.push(`slot ${s.id}: no job ${s.owner}`); });
  return problems;
}

module.exports = { regions, outside, bodiesOf, withBodies, confined, apply, fixtures, readPatches, patchText, labels, labelProblems, labelsOf, since, render, runCase, caseEnv, manifest, checkManifest, selfTest, treeProblems, TEMPLATES, STANDARD };

if (require.main === module) {
  const args = process.argv.slice(2), cmd = args[0], pos = args.slice(1).filter((a, i, l) => !a.startsWith("--") && !(i > 0 && l[i - 1].startsWith("--") && !["--dry", "--check"].includes(l[i - 1])));
  const opt = n => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; }, opts = n => args.map((a, i) => a === "--" + n ? args[i + 1] : null).filter(Boolean);
  const USAGE = "usage: node verify/slots.js manifest <claude root> [--out f] | check-manifest <claude root> <manifest> | confined <base skill> <copy skill> --owner <job> | apply <copy skill> <target skill> --owner <job> [--wave X] [--base <base skill>] | fixtures <skill> [--dry] | labels <skill> [--set <labels.json>] [--check] | render <skill> [--template <name>]... [--patch <file>]... [--fixture <template>=<file>]... [--out <dir>] | run-case <skill> <case file> [-- <its args>] | under-test <skill> | since <skill> [--set <wave>=<n|next>[,…]] [--check] | list [--owner <job>] [--file <path>] | tree <skill> [--s0] | self-test";
  const done = (problems, lines) => { (lines || []).forEach(l => console.log(l)); problems.forEach(p => console.log("REFUSED: " + p)); process.exit(problems.length ? 1 : 0); };
  if (cmd === "manifest") { const m = manifest(path.resolve(pos[0])), t = JSON.stringify(m, null, 1) + "\n"; if (opt("out")) { fs.writeFileSync(opt("out"), t); console.log(`${Object.keys(m).length} files -> ${opt("out")}`); } else process.stdout.write(t); }
  else if (cmd === "check-manifest") { const bad = checkManifest(path.resolve(pos[0]), JSON.parse(fs.readFileSync(pos[1], "utf8"))); bad.forEach(b => console.log(b)); console.log(bad.length ? `MANIFEST MISMATCH: ${bad.length} file(s)` : "manifest ok"); process.exit(bad.length ? 1 : 0); }
  else if (cmd === "confined") { if (!opt("owner")) { console.error(USAGE); process.exit(2); } const c = confined(path.resolve(pos[0]), path.resolve(pos[1]), opt("owner")); done(c.problems, [...c.changed.map(x => "slot   " + x), ...c.added.map(x => "new    " + x), c.problems.length ? "" : `confined: ${opt("owner")} wrote only its slots and its new files`].filter(Boolean)); }
  else if (cmd === "apply") { if (!opt("owner")) { console.error(USAGE); process.exit(2); } const r = apply(path.resolve(pos[0]), path.resolve(pos[1]), opt("owner"), opt("wave"), opt("base") ? path.resolve(opt("base")) : null); done(r.problems, r.done.map(x => "applied " + x)); }
  else if (cmd === "fixtures") { const r = fixtures(path.resolve(pos[0]), args.includes("--dry")); done(r.problems, r.wrote.map(x => (args.includes("--dry") ? "would patch " : "patched ") + x)); }
  else if (cmd === "labels") { const r = labels(path.resolve(pos[0]), opt("set"), args.includes("--check")); done(r.problems, [...r.rows, ...r.wrote.map(x => "wrote " + x)]); }
  else if (cmd === "render") { const r = render(pos[0], { templates: opts("template"), patches: opts("patch"), fixtures: opts("fixture"), out: opt("out") });
    r.results.forEach(x => { console.log(`${x.pass ? "pass" : "FAIL"} ${x.template} · ${x.fixture}${x.pass ? "" : ` (exit ${x.status}): ${x.bad.join(" | ")}`}`); }); console.log(`renderings in ${r.outDir}: ${r.results.filter(x => x.pass).length}/${r.results.length} passed`); process.exit(r.results.every(x => x.pass) ? 0 : 1); }
  else if (cmd === "list") { const doc = readSlots(path.resolve(__dirname, "..")); doc.slots.filter(s => (!opt("owner") || s.owner === opt("owner")) && (!opt("file") || s.file === opt("file"))).forEach(s => console.log(`${s.id}  ${s.file}  ${s.kind}  ${s.owner}  wave ${s.wave || "none"}${s.hosts ? "  hosts " + s.hosts.join(",") : ""}${s.tab ? "  tab " + s.tab : ""}\n      ${s.region}\n      cases: ${s.cases.join(" ")}`)); }
  else if (cmd === "tree") { const p = treeProblems(path.resolve(pos[0] || path.resolve(__dirname, "..")), args.includes("--s0")); done(p, [p.length ? "" : "slots: every slot of slots.json in its file, of its kind, every marker known" + (args.includes("--s0") ? ", every body empty" : "")].filter(Boolean)); }
  else if (cmd === "run-case") { const r = runCase(pos[0], pos[1], args.slice(args.indexOf("--") + 1 || args.length)); process.stdout.write(r.out); process.exit(typeof r.status === "number" ? r.status : 1); }
  else if (cmd === "since") { const r = since(path.resolve(pos[0]), opt("set"), args.includes("--check")); done(r.problems, [...r.rows, ...(r.wrote ? ["wrote system/scripts/features.js"] : [])]); }
  else if (cmd === "under-test") { console.log(caseEnv(pos[0]).DASHBOARDS_TEMPLATES_UNDER_TEST); }
  else if (cmd === "self-test") { const c = selfTest(), bad = c.filter(x => !x[1]); c.forEach(x => console.log(`${x[1] ? "ok  " : "FAIL"} ${x[0]}${x[1] ? "" : ": " + x[2]}`)); console.log(`${c.length - bad.length}/${c.length} cases`); process.exit(bad.length ? 1 : 0); }
  else { console.error(USAGE); process.exit(2); }
}
