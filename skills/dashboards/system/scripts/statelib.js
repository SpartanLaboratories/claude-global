// The data of a state board (system/RULES.md §2, §10): what system, supersystem and repository state boards render their stamps and their
// planned parts from, and the edits the data-only path makes to it. Not a command: apply-state.js writes through it and
// check-board.js checks with it.
//
//   state.json      beside each board, embedded verbatim as <script type="application/json" id="state">: the board's own stamp
//                   ({slug, version, asIs {ref, sha, date}, lastAmended {issue, title, sha}, written {sha}})
//   workspace.dsl   beside each board, embedded as id="dsl": a part is planned while its element carries the Planned tag
//   systems.json    docs/dashboards/systems.json, embedded as id="systems" in supersystem and repository state boards: a system is
//                   planned while its entry's status is "planned"
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

const norm = s => String(s).replace(/\r\n/g, "\n");

/* ---------- Embedded blocks (as embed.js writes them) ---------- */
const blockRe = id => new RegExp(`(<script type="[^"]+" id="${id}">\\r?\\n)([\\s\\S]*?)(</script>)`);
/* the text of a board's block, trimmed, LF line endings; null when the board has no such block */
function blockText(html, id) { const m = String(html).match(blockRe(id)); return m ? norm(m[2]).trim() : null; }
/* the board with `content` embedded verbatim as block `id`, in the board's own line endings (embed.js's rule) */
function embedInto(html, id, content) {
  const c = norm(content).trim();
  if (c.includes("</script>")) throw new Error(`the ${id} data must not contain '</script>'`);
  const eol = String(html).includes("\r\n") ? "\r\n" : "\n", re = blockRe(id);
  if (!re.test(html)) throw new Error(`the board has no <script ... id="${id}"> block`);
  return html.replace(re, (_, a, __, z) => a + c.replace(/\n/g, eol) + eol + z);
}

/* ---------- The registry ---------- */
/* docs/dashboards/systems.json above a board (or in a worktree), or null */
function findRegistry(start) {
  let dir = fs.existsSync(start) && fs.statSync(start).isDirectory() ? path.resolve(start) : path.dirname(path.resolve(start));
  for (;;) {
    if (path.basename(dir) === "dashboards" && fs.existsSync(path.join(dir, "systems.json"))) return path.join(dir, "systems.json");
    if (fs.existsSync(path.join(dir, "docs", "dashboards", "systems.json"))) return path.join(dir, "docs", "dashboards", "systems.json");
    if (path.dirname(dir) === dir) return null;
    dir = path.dirname(dir);
  }
}
/* the entries a registry entry contains: its children, theirs, and so on */
function isAncestor(systems, anc, slug) {
  const by = s => systems.find(x => x.slug === s);
  for (let s = by(slug), seen = 0; s && s.parent && seen < 64; s = by(s.parent), seen++) if (s.parent === anc) return true;
  return false;
}

/* JSON written in the registry's own one-line style: {"k": v, "k2": v2}, [a, b] */
function inline(v) {
  if (Array.isArray(v)) return "[" + v.map(inline).join(", ") + "]";
  if (v && typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ": " + inline(x)).join(", ") + "}";
  return JSON.stringify(v);
}
/* The span of a JSON value starting at i (after whitespace): [start, end). Strings are respected. */
function valueSpan(t, i) {
  while (/\s/.test(t[i])) i++;
  const s = i;
  if (t[i] === '"') { i++; while (i < t.length && t[i] !== '"') i += t[i] === "\\" ? 2 : 1; return [s, i + 1]; }
  if (t[i] === "{" || t[i] === "[") {
    let depth = 0;
    for (; i < t.length; i++) {
      const c = t[i];
      if (c === '"') { i++; while (i < t.length && t[i] !== '"') i += t[i] === "\\" ? 2 : 1; continue; }
      if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") { depth--; if (!depth) return [s, i + 1]; }
    }
    return null;
  }
  const m = /^(-?\d[\d.eE+-]*|true|false|null)/.exec(t.slice(i)); return m ? [s, s + m[0].length] : null;
}
/* The top-level keys of the object whose "{" is at `open`: key → {key: [start of the key string], value: [start, end)} */
function objectKeys(t, open) {
  const keys = {}; let i = open + 1;
  for (;;) {
    while (/[\s,]/.test(t[i])) i++;
    if (t[i] === "}" || i >= t.length) return { keys, close: i };
    const ks = valueSpan(t, i); if (!ks) return { keys, close: i };
    const key = JSON.parse(t.slice(ks[0], ks[1])); i = ks[1];
    while (/\s/.test(t[i])) i++; i++; /* the colon */
    const vs = valueSpan(t, i); if (!vs) return { keys, close: i };
    keys[key] = { key: ks[0], value: vs }; i = vs[1];
  }
}
/* The registry text with the given fields of an entry (by slug) set or deleted (undefined), and the top-level fields `top`, edited in
   place so the file keeps its own layout; falls back to a whole rewrite when the edit cannot be made or does not parse to the
   intended registry. */
function editRegistryText(text, reg, edits, top) {
  const want = JSON.parse(JSON.stringify(reg));
  Object.entries(top || {}).forEach(([k, v]) => { if (v === undefined) delete want[k]; else want[k] = v; });
  Object.entries(edits).forEach(([slug, f]) => { const e = want.systems.find(x => x.slug === slug); Object.entries(f).forEach(([k, v]) => { if (v === undefined) delete e[k]; else e[k] = v; }); });
  let t = norm(text);
  try {
    const apply = (open, fields) => {
      /* right to left, so earlier offsets stay valid */
      const { keys, close } = objectKeys(t, open), ops = [], adds = [];
      Object.entries(fields).forEach(([k, v]) => {
        if (keys[k] && v === undefined) { let a = keys[k].key, b = keys[k].value[1]; const before = t.slice(0, a).match(/,\s*$/); if (before) a -= before[0].length; else { const after = t.slice(b).match(/^\s*,/); if (after) b += after[0].length; } ops.push([a, b, ""]); }
        else if (keys[k]) ops.push([keys[k].value[0], keys[k].value[1], inline(v)]);
        else if (v !== undefined) adds.push(JSON.stringify(k) + ": " + inline(v));
      });
      /* new fields go together before the object's closing brace, in the order given */
      if (adds.length) { let c = close; while (/\s/.test(t[c - 1])) c--; ops.push([c, c, (Object.keys(keys).length ? ", " : "") + adds.join(", ")]); }
      ops.sort((x, y) => y[0] - x[0]).forEach(([a, b, s]) => { t = t.slice(0, a) + s + t.slice(b); });
    };
    /* the entries first (they sit after the top-level fields' values in the usual layout, but are found afresh each time) */
    Object.entries(edits).forEach(([slug, f]) => {
      const m = new RegExp(`\\{\\s*"slug"\\s*:\\s*${JSON.stringify(slug).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).exec(t);
      if (!m) throw new Error("entry not found");
      apply(m.index, f);
    });
    if (top && Object.keys(top).length) apply(t.indexOf("{"), top);
    /* the same registry, key order aside */
    const canon = v => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v);
    if (canon(JSON.parse(t)) !== canon(want)) throw new Error("the in-place edit does not give the intended registry");
    return { text: t, inPlace: true, reg: want };
  } catch (e) {
    return { text: JSON.stringify(want, null, 2) + "\n", inPlace: false, reg: want };
  }
}

/* ---------- workspace.dsl: the elements, their tags, the as-is line ---------- */
const TYPES = ["person", "softwareSystem", "container", "component"];
/* the keywords that open a block of the DSL, by which the board's parseDsl() and dslElements() read a line */
const DSL_BLOCKS = ["workspace", "model", "views", "styles"];
const tok = l => { const out = [], re = /"([^"]*)"|(\S+)/g; let m; while ((m = re.exec(l))) out.push(m[1] !== undefined ? { s: m[1] } : { t: m[2] }); return out; };
/* Every element of the model with its hierarchical id, line index and tags, read as the board's parseDsl() reads them. */
function dslElements(text) {
  const lines = norm(text).split("\n"), stack = [], out = [];
  const parentEl = () => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].kind === "element") return stack[i].id; return null; };
  const inBlock = k => stack.some(f => f.kind === k);
  lines.forEach((raw, i) => {
    let line = raw.trim(); if (!line || line.startsWith("//")) return;
    if (line === "}") { stack.pop(); return; }
    const opens = line.endsWith("{"); if (opens) line = line.slice(0, -1).trim();
    const T = tok(line); if (!T.length) { if (opens) stack.push({ kind: "anon" }); return; }
    const t0 = T[0].t;
    /* a block keyword followed by "=" is an identifier assigned an element ("model = component …"), never the block (dslProblems() fails it) */
    if (DSL_BLOCKS.includes(t0) && !(T[1] && T[1].t === "=")) { if (opens) stack.push({ kind: t0 }); return; }
    if (t0 === "!identifiers" || inBlock("styles") || inBlock("views")) { if (opens) stack.push({ kind: "anon" }); return; }
    if (T.length >= 3 && T[1].t === "->") { if (opens) stack.push({ kind: "anon" }); return; }
    if (T.length >= 3 && T[1].t === "=" && TYPES.includes(T[2].t)) {
      const type = T[2].t, S = T.slice(3).filter(x => x.s !== undefined).map(x => x.s), parent = parentEl(), id = parent ? parent + "." + t0 : t0;
      const tagIndex = type === "person" || type === "softwareSystem" ? 2 : 3;
      const tags = (S[tagIndex] || "").split(",").map(x => x.trim()).filter(Boolean);
      out.push({ id, ident: t0, type, line: i, parent, name: S[0] || t0, tags, tagIndex });
      if (opens) stack.push({ kind: "element", id });
      return;
    }
    if (opens) stack.push({ kind: "anon" });
  });
  return out;
}
/* What the board's C4 views would trip on, read as its parseDsl() reads the file (check-board.js fails each):
   - DSL KEYWORD ID: an element whose identifier is a keyword that opens a block of the DSL ("model = component …"). The current readers take
     it as the element, but a board's reader before the fix took the line for the block, dropped the element and crashed on the first
     relationship or view that names it, and the file is meant to read the same in Structurizr: rename it;
   - DSL UNKNOWN ELEMENT: a relationship, a view's scope or a dynamic view's step that names an element the model does not define (a typo,
     an element left out, one dropped as above): the renderer looks the element up to draw it and fails on the C4 tab.
   Returns [{ code, line (1-based), text }], empty when the file reads cleanly. */
function dslProblems(text) {
  const lines = norm(text).split("\n"), els = dslElements(text), ids = new Set(els.map(e => e.id)), stack = [], out = [];
  const inBlock = k => stack.some(f => f.kind === k);
  els.filter(e => DSL_BLOCKS.includes(e.ident)).forEach(e => out.push({ code: "DSL KEYWORD ID", line: e.line + 1,
    text: `line ${e.line + 1} names the element ${e.id} by "${e.ident}", a keyword that opens a block of the DSL (${DSL_BLOCKS.join(", ")}): a reader may take the line for that block and drop the element; rename the identifier and its references` }));
  const ref = (id, i, what) => { if (id && !ids.has(id)) out.push({ code: "DSL UNKNOWN ELEMENT", line: i + 1, text: `line ${i + 1}: ${what} names ${id}, which the model does not define: the C4 views cannot draw it; define the element or fix the reference` }); };
  lines.forEach((raw, i) => {
    let line = raw.trim(); if (!line || line.startsWith("//")) return;
    if (line === "}") { stack.pop(); return; }
    const opens = line.endsWith("{"); if (opens) line = line.slice(0, -1).trim();
    const T = tok(line); if (!T.length) { if (opens) stack.push({ kind: "anon" }); return; }
    const t0 = T[0].t;
    if (DSL_BLOCKS.includes(t0) && !(T[1] && T[1].t === "=")) { if (opens) stack.push({ kind: t0 }); return; }
    if (t0 === "!identifiers" || inBlock("styles")) { if (opens) stack.push({ kind: "anon" }); return; }
    if (inBlock("views")) {
      const cur = stack[stack.length - 1];
      if (cur && cur.kind === "view" && cur.dynamic && T.length >= 3 && T[1].t === "->") { ref(T[0].t, i, "a dynamic view's step"); ref(T[2].t, i, "a dynamic view's step"); return; }
      if (["systemContext", "container", "component", "dynamic"].includes(t0)) {
        const scope = T[1] && T[1].t; if (!(t0 === "dynamic" && scope === "*")) ref(scope, i, `the ${t0} view's scope`);
        if (opens) stack.push({ kind: "view", dynamic: t0 === "dynamic" }); return;
      }
      if (opens) stack.push({ kind: "anon" }); return;
    }
    if (T.length >= 3 && T[1].t === "->") { ref(T[0].t, i, "a relationship"); ref(T[2].t, i, "a relationship"); }
    if (opens) stack.push({ kind: T.length >= 3 && T[1].t === "=" && TYPES.includes(T[2].t) ? "element" : "anon" });
  });
  return out.sort((a, b) => a.line - b.line);
}
/* The DSL with an element's Planned tag set (planned) or removed (built), and `add` tags added; null when the element is not there. */
function setPlannedTag(text, id, planned, add) {
  const t = norm(text), lines = t.split("\n"), e = dslElements(t).find(x => x.id === id);
  if (!e) return null;
  let tags = e.tags.filter(x => x !== "Planned");
  (add || []).forEach(a => { if (a && a !== "Planned" && !tags.includes(a)) tags.push(a); });
  if (planned) tags.push("Planned");
  const raw = lines[e.line], strs = [...raw.matchAll(/"[^"]*"/g)], want = tags.join(",");
  if (strs.length > e.tagIndex) {
    const m = strs[e.tagIndex];
    if (want) lines[e.line] = raw.slice(0, m.index) + JSON.stringify(want) + raw.slice(m.index + m[0].length);
    else { const pre = raw.slice(0, m.index).replace(/\s+$/, ""); lines[e.line] = pre + raw.slice(m.index + m[0].length); }
  } else if (want) {
    /* the strings before the tags that the line leaves out are written empty, so the tags land in their place */
    const last = strs.length ? strs[strs.length - 1] : null, at = last ? last.index + last[0].length : raw.length - (raw.trimEnd().endsWith("{") ? raw.length - raw.lastIndexOf("{") : 0);
    const fill = ' ""'.repeat(Math.max(0, e.tagIndex - strs.length));
    lines[e.line] = raw.slice(0, at) + fill + " " + JSON.stringify(want) + raw.slice(at);
  }
  return lines.join("\n");
}
/* The DSL restamped: the header's "// As-is at <repo> <ref> <sha> (<date>…)" line takes the new ref, sha and date, whatever its parentheses
   held, and the old sha in the views' descriptions ("… as built at <sha>.") takes the new one. Returns {text, line} (line: the as-is
   line was found and rewritten). */
function restampDsl(text, oldSha, asIs, oldRef) {
  let t = norm(text), line = false;
  const day = String(asIs.date || "").slice(0, 10), rx = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  t = t.replace(/^(\/\/ As-is at \S+ )(\S+) (\S+) \(([^)]*)\)/m, (_, head) => { line = true; return `${head}${asIs.ref} ${asIs.sha} (${day})`; });
  if (oldSha && /^[0-9a-f]{7,40}$/.test(oldSha) && oldSha !== asIs.sha) {
    const v = t.search(/^\s*views\s*\{/m), re = new RegExp(`${oldRef ? `(?:${rx(oldRef)} )?` : ""}\\b${oldSha}\\b`, "g");
    if (v >= 0) t = t.slice(0, v) + t.slice(v).replace(re, m => (oldRef && m.startsWith(oldRef + " ") ? asIs.ref + " " : "") + asIs.sha);
  }
  return { text: t, line };
}

/* ---------- state.json ---------- */
/* state.json as it is written: one field per line, each value on that line ({"ref": "main", "sha": …}), as the templates show it */
const stateText = st => "{\n" + Object.entries(st).map(([k, v]) => "  " + JSON.stringify(k) + ": " + inline(v)).join(",\n") + "\n}\n";
/* The shape of a board's state: a list of problems (empty when it is in its form). */
function stateProblems(s) {
  const p = [], str = (v, k) => { if (typeof v !== "string" || !v.trim()) p.push(`${k} is not a string`); };
  if (!s || typeof s !== "object" || Array.isArray(s)) return ["state.json is not an object"];
  str(s.slug, "slug");
  if (s.version != null && typeof s.version !== "string") p.push("version is neither a string nor null");
  if (!s.asIs || typeof s.asIs !== "object") p.push("asIs is not an object");
  else { str(s.asIs.ref, "asIs.ref"); str(s.asIs.sha, "asIs.sha"); str(s.asIs.date, "asIs.date"); }
  if (s.lastAmended != null) {
    if (typeof s.lastAmended !== "object") p.push("lastAmended is not an object");
    else { if (!Number.isInteger(s.lastAmended.issue)) p.push("lastAmended.issue is not an issue number"); ["title", "sha"].forEach(k => { if (s.lastAmended[k] != null && typeof s.lastAmended[k] !== "string") p.push(`lastAmended.${k} is not a string`); }); }
  }
  if (s.written != null && (typeof s.written !== "object" || typeof s.written.sha !== "string")) p.push("written is not {sha}");
  /* the system type, its facts and the adoption state, copied from the registry by apply-state.js (systemtypes.js) */
  require("./systemtypes.js").stateProblems(s).forEach(x => p.push(x));
  /* the display build's shape checks (verify/slots.json) */
  try {
  /* slot s80 begin */
  /* the public surface (surfacelib.js surfaceProblems()): absent, or in its form; only apply-state.js writes it, so a malformed one fails */
  if (s.surface !== undefined) module.exports.surfaceProblems(s.surface).forEach(x => p.push(x));
  /* slot s80 end */
  } catch (e) { p.push(`a check of the board's displays could not run: ${e.message}`); }
  return p;
}
/* Where a board's state and its registry entry disagree: [field, page value, registry value] */
function stateVsRegistry(s, e, kind, all) {
  const d = [], a = s.asIs || {}, b = e.asIs || {}, la = s.lastAmended || {}, lb = e.lastAmended || {};
  const cmp = (f, x, y) => { if (JSON.stringify(x == null ? null : x) !== JSON.stringify(y == null ? null : y)) d.push([f, x, y]); };
  cmp("asIs.ref", a.ref, b.ref); cmp("asIs.sha", a.sha, b.sha); cmp("asIs.date", a.date, b.date);
  cmp("lastAmended.issue", la.issue, lb.issue);
  if (kind === "system") { cmp("version", s.version, e.version);
    /* the system type, its property sheet and the adoption state, inherited values resolved, as apply-state.js copies them (systemtypes.js) */
    if (all) { const T = require("./systemtypes.js"), want = T.stateFields(all, e); ["systemType", "propertySheet", "adoption"].forEach(f => cmp(f, s[f], want[f])); } }
  return d;
}

/* The part references a board makes: data-part="…" in its HTML (outside scripts) and part:"…" in its MODEL. */
function partRefs(html) {
  const h = norm(html), refs = new Set();
  const body = h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  [...body.matchAll(/\bdata-part="([^"]+)"/g)].forEach(m => refs.add(m[1]));
  const i = h.indexOf("const MODEL = {"), j = i < 0 ? -1 : h.indexOf("\n};\n", i);
  if (i >= 0 && j > i) [...h.slice(i, j).replace(/^\s*\/\/.*$/gm, "").matchAll(/\bpart\s*:\s*"([^"]+)"/g)].forEach(m => refs.add(m[1]));
  return [...refs];
}

/* ---------- Built or planned, from the code (system/RULES.md §7, §10) ----------
   A system's status is the code's: a system with code paths in the registry (paths) is built when one of them is present in the tree at
   the stamped commit, planned while none is; a part of its board tied to a DSL element with code paths of its own (the entry's partPaths,
   {"<element id>": ["<path>", …]}) is built, and loses its Planned tag, the same way. A supersystem (a system made of systems) is built when
   every one of its core subsystems is (a child's "core": true, from the parent's architecture: the subsystems without which there is no
   greater system); its optional ones ("core": false) do not count, and while a child is not classified, or no child is core, the code
   decides nothing for it. An entry with no code paths keeps the status it has. Paths are relative to the repository root. */
/* the repository root a registry belongs to: <root>/docs/dashboards/systems.json */
const registryRoot = reg => path.dirname(path.dirname(path.dirname(path.resolve(reg))));
/* which of the paths are present at the commit: git's tree at sha when the tree is a git work tree and sha resolves, else the files on
   disk. Returns Map path → true | false. */
function codePresence(root, sha, paths) {
  const ps = [...new Set(paths.filter(p => typeof p === "string" && p.trim()).map(p => p.trim().replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "") || "."))], out = new Map();
  if (!ps.length) return out;
  const git = (a, input) => cp.spawnSync("git", ["-C", root, ...a], { encoding: "utf8", input, stdio: ["pipe", "pipe", "ignore"] });
  const full = sha && /^[0-9a-f]{4,40}$/.test(sha) && git(["rev-parse", "--is-inside-work-tree"]).status === 0 ? (git(["rev-parse", "--verify", "--quiet", sha + "^{commit}"]).stdout || "").trim() : "";
  if (full) {
    const r = git(["cat-file", "--batch-check"], ps.map(p => `${full}:${p === "." ? "" : p}`).join("\n") + "\n"), lines = (r.stdout || "").split(/\r?\n/);
    ps.forEach((p, i) => out.set(p, !!lines[i] && !/ missing$/.test(lines[i])));
  } else ps.forEach(p => out.set(p, fs.existsSync(path.join(root, ...p.split("/")))));
  return out;
}
const pathList = v => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).filter(p => typeof p === "string" && p.trim());
const cleanPath = p => p.trim().replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "") || ".";
/* What the code says of every entry of the registry at the commit: { systems: Map slug → {status, present, missing}, parts: [{slug, dsl,
   id, planned, paths}], supers: Map slug → {status|null, why, unclassified: [slug], core: [slug]} } (status null: the code decides
   nothing). statusOf(slug) reads a system's status after the code, a supersystem's after its core subsystems. */
function codeStatus(reg, root, sha) {
  const systems = (reg && Array.isArray(reg.systems) ? reg.systems : []), all = [];
  systems.forEach(e => { if (e.kind === "system") all.push(...pathList(e.paths)); Object.values(e.partPaths && typeof e.partPaths === "object" ? e.partPaths : {}).forEach(v => all.push(...pathList(v))); });
  const pres = codePresence(root, sha, all), has = p => pres.get(cleanPath(p)) === true;
  const out = { systems: new Map(), parts: [], supers: new Map() };
  systems.forEach(e => {
    /* an archived system (status "archived", no longer developed; system/RULES.md §7) keeps its status: the code decides only
       between built and planned */
    if (e.kind === "system" && e.status !== "archived" && pathList(e.paths).length) { const ps = pathList(e.paths); out.systems.set(e.slug, { status: ps.some(has) ? "built" : "planned", present: ps.filter(has), missing: ps.filter(p => !has(p)) }); }
    Object.entries(e.partPaths && typeof e.partPaths === "object" ? e.partPaths : {}).forEach(([id, v]) => { const ps = pathList(v); if (ps.length) out.parts.push({ slug: e.slug, dsl: typeof e.dsl === "string" ? e.dsl.replace(/^\.?\//, "") : null, id, planned: !ps.some(has), paths: ps }); });
  });
  const by = s => systems.find(x => x.slug === s), seen = new Set();
  const statusOf = slug => { const e = by(slug); if (!e) return null;
    if (e.kind === "supersystem") { const s = superOf(slug); return s.status || e.status; }
    const d = out.systems.get(slug); return d ? d.status : e.status; };
  const superOf = slug => {
    if (out.supers.has(slug)) return out.supers.get(slug);
    if (seen.has(slug)) return { status: null, why: "a cycle in the registry's parents", unclassified: [], core: [] }; seen.add(slug);
    const kids = systems.filter(c => c.parent === slug && c.kind !== "repo"), unclassified = kids.filter(c => typeof c.core !== "boolean").map(c => c.slug), core = kids.filter(c => c.core === true).map(c => c.slug);
    let r;
    if (!kids.length) r = { status: null, why: "it has no subsystems in the registry", unclassified, core };
    else if (unclassified.length) r = { status: null, why: `${unclassified.join(", ")} ${unclassified.length === 1 ? "is" : "are"} not classified core or optional (systems.json "core", from its architecture)`, unclassified, core };
    else if (!core.length) r = { status: null, why: "none of its subsystems is core", unclassified, core };
    else r = { status: core.every(c => ["built", "archived"].includes(statusOf(c))) ? "built" : "planned", why: null, unclassified, core };
    out.supers.set(slug, r); return r; };
  systems.filter(e => e.kind === "supersystem").forEach(e => superOf(e.slug));
  out.statusOf = statusOf;
  return out;
}

module.exports = { registryRoot, codePresence, codeStatus, stateText, norm, blockText, embedInto, findRegistry, isAncestor, inline, editRegistryText, dslElements, dslProblems, setPlannedTag, restampDsl, stateProblems, stateVsRegistry, partRefs };
/* the display build's helpers (verify/slots.json) */
/* slot s81 begin */
/* the public surface's form, and the registry's reference site (system/RULES.md §7): read lazily, so statelib.js and surfacelib.js load in
   either order */
Object.assign(module.exports, {
  surfaceProblems: v => require("./surfacelib.js").surfaceProblems(v),
  /* referenceSite: absent or null (no link), else an absolute https URL ending in "/"; the reason it is not, or null */
  referenceSiteProblem: v => {
    if (v === undefined || v === null) return null;
    if (typeof v !== "string" || !/^https:\/\/[^\s"'<>]+\/$/.test(v)) return `${JSON.stringify(v)} is not an absolute https:// URL ending in "/"`;
    try { const u = new URL(v); if (u.protocol !== "https:" || !u.hostname || u.search || u.hash || u.username || u.password) return `${JSON.stringify(v)} is not an absolute https:// URL ending in "/" (no query, fragment or credentials)`; } catch (e) { return `${JSON.stringify(v)} is not a URL`; }
    return null;
  },
  /* the site root a board links to: its system's own, else the nearest ancestor's, else the repository's entry's; null for none (the one
     definition, surfacelib.js siteOf(), which writes surface.referenceSite) */
  referenceSiteOf: (reg, slug) => require("./surfacelib.js").siteOf(reg, slug),
});
/* slot s81 end */

