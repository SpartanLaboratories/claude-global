// The ABI dump of a Kotlin module (the binary-compatibility validator's api/<module>.api), read: not a command. The display build's dump
// change at a landing (plan/scripts/dumpchange.js, impact.dump) and the public surface at a stamp (system/scripts/surfacelib.js, state.json
// surface) both read dumps through it, from the text git gives at a revision; it reads no file and runs no git itself.
//   parse(text)                 the dump: { lines, classes: Map(full name → class) }, null for no text. lines counts the dump's raw lines,
//                               blank lines included (its newlines); a class is { full, name, top, simple, nested, head, kind, supers, members }:
//                               full "com/acme/Foo$Bar", name "Foo$Bar", top "Foo", simple "Bar", kind annotation | interface | abstract | final |
//                               open (from its head), supers the full names after ":", members its lines, trimmed
//   summary(dump)               { lines, classes, members }, null for none
//   compare(before, after)      what changed: { before, after (summaries or null), classes { added, removed } (names), members { added (count),
//                               removed (each "Class member") }, addedKinds { kind: count, nested counted apart }, changed }
//   find(dump, type)            a class by its full name, its name ("Foo$Bar") or its simple top-level name
//   implementationsOf(dump, t)  the classes naming t as a supertype: [{ name (dotted), full, kind, nested (nested in t) }]
//   membersTaking(dump, t)      the members of other classes that take t as a parameter: [{ owner, member, raw }] (a constructor as "Owner(…)";
//                               componentN and copy, a data class's plumbing, left out unless { plumbing: true }; a defaults bridge folded in)
//   membersReturning(dump, t)   the members of other classes that return t: [{ owner, member, raw }]
//   seamsAdded(before, after)   the top-level interfaces and abstract classes new in after, each { name, kind, members, implementations,
//                               takenBy, returnedBy }: what a consumer may now implement or subclass, read from the dump alone
//   memberName(cls, raw)        a member as a reader names it: "Owner.fn", a file's top-level function "fn()", "(defaults)" for a bridge
"use strict";

const HEAD = /^(?:public|protected)\b.*?\bclass (\S+)(?: : (.*?))? \{\s*$/;
const kindOfHead = h => /\bannotation class\b/.test(h) ? "annotation" : /\binterface class\b/.test(h) ? "interface" : /\babstract class\b/.test(h) ? "abstract" : /\bfinal class\b/.test(h) ? "final" : "open";

function parse(text) {
  if (text == null) return null;
  const t = String(text).replace(/\r\n/g, "\n"), classes = new Map(); let cur = null;
  for (const L of t.split("\n")) {
    if (/^(public|protected) /.test(L)) {
      const m = HEAD.exec(L);
      if (!m) { cur = null; continue; }
      const full = m[1], name = full.split("/").pop(), parts = name.split("$");
      cur = { full, name, top: parts[0], simple: parts[parts.length - 1], nested: parts.length > 1, head: L.trim(), kind: kindOfHead(L), supers: (m[2] || "").split(",").map(s => s.trim()).filter(Boolean), members: [] };
      classes.set(full, cur);
    } else if (/^\t/.test(L) && cur) cur.members.push(L.trim());
    else if (/^\}/.test(L)) cur = null;
  }
  return { lines: (t.match(/\n/g) || []).length, classes };
}
const memberCount = d => [...d.classes.values()].reduce((n, c) => n + c.members.length, 0);
const summary = d => d ? { lines: d.lines, classes: d.classes.size, members: memberCount(d) } : null;

function compare(before, after) {
  const bc = before ? before.classes : new Map(), ac = after ? after.classes : new Map();
  const added = [...ac.keys()].filter(k => !bc.has(k)), removed = [...bc.keys()].filter(k => !ac.has(k));
  const mem = m => new Set([...m.values()].flatMap(c => c.members.map(x => `${c.full} ${x}`)));
  const bm = mem(bc), am = mem(ac), addedM = [...am].filter(x => !bm.has(x)), removedM = [...bm].filter(x => !am.has(x));
  const addedKinds = {}; added.forEach(k => { const c = ac.get(k), kk = c.nested ? "nested" : c.kind; addedKinds[kk] = (addedKinds[kk] || 0) + 1; });
  const short = x => { const i = x.indexOf(" "); return `${x.slice(0, i).split("/").pop()} ${x.slice(i + 1)}`; };
  return { before: summary(before), after: summary(after), classes: { added: added.map(k => ac.get(k).name), removed: removed.map(k => bc.get(k).name) },
    members: { added: addedM.length, removed: removedM.map(short) }, addedKinds, changed: !!(added.length || removed.length || addedM.length || removedM.length) };
}

function find(d, t) {
  if (!d || !t) return null;
  if (d.classes.has(t)) return d.classes.get(t);
  const all = [...d.classes.values()];
  return all.find(c => c.name === t) || all.find(c => !c.nested && c.top === t) || null;
}
function implementationsOf(d, t) {
  const s = find(d, t); if (!s) return [];
  return [...d.classes.values()].filter(c => c !== s && c.supers.includes(s.full)).map(c => ({ name: c.name.replace(/\$/g, "."), full: c.full, kind: c.kind, nested: c.name.startsWith(s.name + "$") }));
}
function memberName(c, raw) {
  const m = /fun (\S+) \(/.exec(raw); if (!m) return raw;
  if (m[1] === "<init>") return `${c.name.replace(/\$/g, ".")}(…)`;
  const fn = m[1].replace(/\$default$/, " (defaults)").replace(/-[\w-]{7}( \(defaults\))?$/, "$1");
  return /Kt$/.test(c.name) ? `${fn}()` : `${c.name.replace(/Kt$/, "").replace(/\$/g, ".")}.${fn}`;
}
const PLUMBING = /^(component\d+|copy|copy\$default)$/;
function scan(d, t, want, opts) {
  const s = find(d, t); if (!s) return [];
  const ref = `L${s.full};`, out = [], seen = new Set();
  for (const c of d.classes.values()) {
    if (c === s || c.name.startsWith(s.name + "$")) continue;
    for (const raw of c.members) {
      const m = /fun (\S+) \(([^)]*)\)(\S+)/.exec(raw); if (!m) continue;
      if (!(opts && opts.plumbing) && PLUMBING.test(m[1])) continue;
      if (!(want === "takes" ? m[2].includes(ref) : m[3] === ref)) continue;
      const member = memberName(c, raw).replace(" (defaults)", "");
      if (seen.has(member)) continue; seen.add(member);
      out.push({ owner: c.name.replace(/\$/g, "."), member, raw });
    }
  }
  return out;
}
const membersTaking = (d, t, opts) => scan(d, t, "takes", opts);
const membersReturning = (d, t, opts) => scan(d, t, "returns", opts);
function seamsAdded(before, after) {
  if (!after) return [];
  const bc = before ? before.classes : new Map();
  return [...after.classes.values()].filter(c => !bc.has(c.full) && !c.nested && (c.kind === "interface" || c.kind === "abstract"))
    .map(c => ({ name: c.name, kind: c.kind, members: c.members.length, implementations: implementationsOf(after, c.full).map(x => ({ ...x, isNew: !bc.has(x.full) })), takenBy: membersTaking(after, c.full), returnedBy: membersReturning(after, c.full) }));
}

module.exports = { parse, summary, compare, find, implementationsOf, membersTaking, membersReturning, seamsAdded, memberName, kindOfHead };
