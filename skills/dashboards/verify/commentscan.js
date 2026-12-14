#!/usr/bin/env node
"use strict";
// The comment and label scanner of the verify folder, a helper like scratch.js. A code comment cites the rule it rests on by file and
// section, and a test's label says what it checks; neither carries a reference a reader cannot open (GUIDANCE.md §10, Hygiene). This file
// finds such references: in the comments of a script (and a comment written inside a string, as a browser script's is), in a template's
// script, style and markup comments, in a JSON file's "$comment" keys, and in the labels of the checks and groups of the verify files.
//   node verify/commentscan.js --files <file>... [--wider on|off] [--json]
//        each named file's finds outside the data list; exit 1 on any (a template's short vocabulary names among them)
//   node verify/commentscan.js same-code <base file> <copy file> [--labels]
//        exit 0 when the two differ in their comments only (with --labels, in their label strings too), else 1, naming the first difference
//   node verify/commentscan.js report [<skill>] [--wider on|off] [--json]
//        the counts per file over the files the result case reads (verify/cases-prp-wc-comments.js), and the data list's uses
//   node verify/commentscan.js self-test
//        a stand-in text per form, read with the wider set on and off
// What counts as a reference:
//   job ids, dashboards-skill/<n> and admin-team/<lane>/<id> (the placeholder form with a capital N is no id), and the same ids with the
//   team's prefix dropped: a lane word, a slash and the job's slug (LANES below); a dated reference to a decision ("decision of
//   <yyyy-mm-dd>", "decided <yyyy-mm-dd>"); in labels also question ids, ledger ids and the wording that credits a decision to the user,
//   dated or not. The wider set (WIDER_SET below) adds, in comments, question, hook, predicted-issue and ledger ids and that undated
//   wording, and, in labels, hook and predicted-issue ids. A path of the skill or of a repository is no id: a lane word read only where no
//   word, slash, dot or hyphen stands before it, its slug only where no slash, word or file extension follows it.
// An id used as data stays: the data list (DATA below) names each such use by its file and a pattern on its line, never by line number; a
// find inside a match of an entry on its own line is data, and the result case holds every entry's uses as still standing.
const fs = require("fs"), path = require("path");

const SKILL = path.resolve(__dirname, "..");
const posix = p => p.split(path.sep).join("/");

/* The wider set: on, the comments lose every id and decision wording a reader cannot open, and the labels their hook and predicted-issue
   ids too; off, only job ids and dated references leave comments, and labels keep hook and predicted-issue ids. The result case follows
   this constant: turning it is this one edit and a recount (report). --wider on|off overrides it for one command, never for the case. */
const WIDER_SET = true;

/* ---------- the patterns ---------- */
/* The lane words a job id is written with when the team's prefix is dropped, each with the words after its slash that are no job's slug:
   the skill's own folders after "dashboards" (a path such as dashboards/plan/…), and none after "board". A slug is lower-case words and
   digits joined by hyphens, its first character lower-case or a digit. */
const LANES = [["dashboards", ["plan", "system", "verify"]], ["board", []]];
const SHORT_JOB = String.raw`(?<![\w/.-])(?:` + LANES.map(([w, not]) => `${w}\\/${not.length ? `(?!(?:${not.join("|")})(?![\\w-]))` : ""}`).join("|") + String.raw`)[a-z0-9][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*(?![\w\/-])(?!\.\w)`;
/* The ledger ids of the team's own work written bare: console/<entry>, scheme/<entry> and a question batch's batch-<n>/<entry> (its
   batch-<n>/q-<n> form is a question id, read once, as a question) */
const RE = {
  job: String.raw`(?<![\w/.-])admin-team\/[a-z][\w-]*\/[A-Za-z0-9](?:[\w.\/-]*[A-Za-z0-9])?|\bdashboards-skill\\?\/(?!N\b)[A-Za-z0-9](?:[\w.-]*[A-Za-z0-9])?|` + SHORT_JOB,
  dated: String.raw`\b(?:decisions?|directions?|answers?) of \d{4}-\d\d-\d\d\b|\bdecided (?:on )?\d{4}-\d\d-\d\d\b`,
  question: String.raw`\b(?:batch-\d+\/)?q-\d+\b`,
  hook: String.raw`\bhook-\d+\b`,
  predicted: String.raw`\bp\d{2,3}\b`,
  ledger: String.raw`(?<![\w/.-])(?:console|scheme)\/[a-z0-9](?:[\w.\/-]*[a-z0-9])?|(?<![\w/.-])batch-\d+\/(?!q-\d+\b)[a-z0-9](?:[\w.\/-]*[a-z0-9])?`,
  decision: String.raw`\bthe user's (?:[a-z]+ )?(?:decisions?|directions?)\b|\bthe user decided\b|\bdecided by the user\b`,
};
const KINDS = Object.keys(RE);
/* which kinds each place loses, always and with the wider set */
const SETS = {
  comment: { settled: ["job", "dated"], wider: ["question", "hook", "predicted", "ledger", "decision"] },
  label: { settled: ["job", "dated", "question", "decision", "ledger"], wider: ["hook", "predicted"] },
};
const kindsFor = (where, wider) => SETS[where].settled.concat(wider ? SETS[where].wider : []);
const setOf = (where, kind) => SETS[where].settled.includes(kind) ? "settled" : "wider";

/* the vocabularies, in a template's comments: their full homes, and the short names and bare file names that do not say where they live */
const VOCAB = {
  short: String.raw`(?<!docs\/)nomenclature\/ui\.md|(?<!policy\/)nomenclature\/boards\.md`,
  bare: String.raw`(?<![\w\/.-])(?:ui|boards)\.md\b`,
  homes: [{ path: String.raw`docs\/nomenclature\/ui\.md`, repo: String.raw`\bSpartanUI\b` }, { path: String.raw`policy\/nomenclature\/boards\.md`, repo: String.raw`(?<![\w-])\.github\b` }],
};

/* ---------- the data list: ids used as data, by file (a glob, relative to the skill) and a pattern on the line ---------- */
/* min: the uses the file (or the files the glob names) held when the list was written; the result case holds at least as many */
const DATA = [
  { file: "verify/verified.json", pattern: String.raw`"note": "[^"]*\bdashboards-skill\/\d+`, min: 13, what: "the notes of the recorded template versions, which the history readers select by" },
  { file: "system/scripts/history.js", pattern: String.raw`readVersion\(template, v => \/dashboards-skill\\\/25\/\.test\(v\.note`, min: 1, what: "the comment showing the note selector, as the cases use it" },
  { file: "system/scripts/features.js", pattern: String.raw`template since dashboards-skill\/N\b`, min: 1, what: "the FEATURE MISSING format, written with the placeholder" },
  { file: "system/scripts/features.js", pattern: String.raw`(?:cross-type review of|dated) dashboards-skill\/10\b`, min: 2, what: "the step the oldest probes are dated by" },
  { file: "system/scripts/features.js", pattern: String.raw`\bsince: \d+`, min: 104, what: "the probes' since values" },
  { file: "system/scripts/features.js", pattern: String.raw`an ordinal before dashboards-skill\/41\b`, min: 1, what: "a feature name printed in a FEATURE MISSING line" },
  { file: "system/scripts/features.js", pattern: String.raw`the Impact tab before dashboards-skill\/35\b`, min: 1, what: "a feature name printed in a FEATURE MISSING line" },
  { file: "system/scripts/check-board.js", pattern: String.raw`template since dashboards-skill\/26\)`, min: 3, what: "checker messages" },
  { file: "plan/scripts/check.js", pattern: String.raw`since dashboards-skill\/35 every open point`, min: 1, what: "a checker message" },
  { file: "plan/scripts/lib.js", pattern: String.raw`the label column of dashboards-skill\/26: each unit row`, min: 1, what: "a checker message" },
  { file: "verify/cases-22.js", pattern: String.raw`hist\("templates\/work\/(?:dashboard|board)\.html", "dashboards-skill\/26"\)`, min: 2, what: "history versions selected by their notes" },
  { file: "verify/cases-23.js", pattern: String.raw`hist\("templates\/work\/dashboard\.html", "dashboards-skill\/22 left"\)`, min: 1, what: "a history version selected by its note" },
  { file: "verify/cases-26.js", pattern: String.raw`readVersion\(sk\(n\), x => \/dashboards-skill\\\/25\/\.test\(x\.note`, min: 2, what: "history versions selected by their notes" },
  { file: "verify/cases-24.js", pattern: String.raw`m\.since === "dashboards-skill\/24"`, min: 1, what: "a probe's since compared" },
  { file: "verify/cases-mark-classes.js", pattern: String.raw`\.since === "dashboards-skill\/48"`, min: 1, what: "a probe's since compared" },
  { file: "verify/cases-switches.js", pattern: String.raw`m\.since === "dashboards-skill\/39"`, min: 2, what: "a probe's since compared" },
  { file: "verify/cases-stepbar.js", pattern: String.raw`\/dashboards-skill\\\/54\/\.test\(F\.line\(m\)\)`, min: 1, what: "a FEATURE MISSING line matched" },
  { file: "verify/cases-mark-classes.js", pattern: String.raw`(?:The progress strip is a StepBar|never pulsing) \(dashboards-skill\/54\)`, min: 2, what: "a board drawn before, as a fixture string" },
  { file: "verify/fixtures/mark-classes/*.html", pattern: String.raw`(?:The progress strip is a StepBar|never pulsing) \(dashboards-skill\/54\)`, min: 2, what: "the board drawn before, as the fixture strings of verify/cases-mark-classes.js write it into the generated fixture" },
  { file: "verify/history/**", pattern: String.raw`dashboards-skill\/\d+`, min: 3673, what: "the recorded template versions" },
];

/* ---------- the files the result case reads ---------- */
const TEMPLATES = ["templates/work/dashboard.html", "templates/work/board.html", "templates/work/org-board.html", "templates/state/system.html", "templates/state/supersystem.html"];
const OUTSIDE = rel => /^verify\/(history|fixtures)\//.test(rel) || /(^|\/)examples\//.test(rel);
const isVerify = rel => /^verify\/(?!history\/|fixtures\/).*\.js$/.test(rel);
function walk(dir, base, out) { if (!fs.existsSync(dir)) return out; fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).forEach(e => { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, base, out); else if (e.isFile()) out.push(posix(path.relative(base, p))); }); return out; }
/* every script (the verify files among them), the five templates and the JSON files that may carry "$comment" keys; never the rule files,
   the recorded history, the fixtures or the examples */
function scope(skill) {
  return walk(skill, skill, []).filter(rel => !OUTSIDE(rel) && (/\.js$/.test(rel) || TEMPLATES.includes(rel) || (/\.json$/.test(rel) && !/^verify\/prp\//.test(rel))));
}

/* ---------- the reader ---------- */
/* spans of a text: { kind: "comment" | "string" | "regex" | "data", form, start, end, open } (open: where a string began, for a template
   literal's every chunk the backtick) */
const REGEX_AFTER = "(,=:[!&|?{};+-*%<>~^}";
const KEYWORD = /^(return|typeof|case|in|of|void|delete|new|throw|instanceof|yield|await|else|do)$/;
function readTemplate(t, k, to, spans, open, chunkStart, stack) {
  while (k < to) {
    if (t[k] === "\\") { k += 2; continue; }
    if (t[k] === "`") { spans.push({ kind: "string", form: "template", start: chunkStart, end: k + 1, open }); return { at: k + 1, closed: true }; }
    if (t[k] === "$" && t[k + 1] === "{") { spans.push({ kind: "string", form: "template", start: chunkStart, end: k + 2, open }); stack.push({ open }); return { at: k + 2, closed: false }; }
    k++;
  }
  spans.push({ kind: "string", form: "template", start: chunkStart, end: to, open });
  return { at: to, closed: true };
}
function readJs(t, from, to, spans) {
  const stack = []; let i = from, prev = "";
  while (i < to) {
    const c = t[i], n = t[i + 1];
    if (c === "/" && n === "/") { let e = t.indexOf("\n", i); if (e < 0 || e > to) e = to; spans.push({ kind: "comment", form: "line", start: i, end: e }); i = e; continue; }
    if (c === "/" && n === "*") { let e = t.indexOf("*/", i + 2); e = e < 0 || e + 2 > to ? to : e + 2; spans.push({ kind: "comment", form: "block", start: i, end: e }); i = e; continue; }
    if (c === "'" || c === "\"") { let k = i + 1; while (k < to && t[k] !== c && t[k] !== "\n") { if (t[k] === "\\") k++; k++; } const e = Math.min(k + 1, to); spans.push({ kind: "string", form: "quoted", start: i, end: e, open: i }); i = e; prev = "a"; continue; }
    if (c === "`") { const r = readTemplate(t, i + 1, to, spans, i, i, stack); i = r.at; prev = r.closed ? "a" : "("; continue; }
    if (c === "}" && stack.length && stack[stack.length - 1]) { const { open } = stack.pop(), r = readTemplate(t, i + 1, to, spans, open, i, stack); i = r.at; prev = r.closed ? "a" : "("; continue; }
    if (c === "{") stack.push(null); else if (c === "}") stack.pop();
    if (c === "/" && (prev === "" || REGEX_AFTER.includes(prev))) {
      let k = i + 1, inClass = false;
      while (k < to && t[k] !== "\n") { if (t[k] === "\\") { k += 2; continue; } if (t[k] === "[") inClass = true; else if (t[k] === "]") inClass = false; else if (t[k] === "/" && !inClass) break; k++; }
      if (t[k] === "/") { k++; while (k < to && /[a-z]/.test(t[k])) k++; spans.push({ kind: "regex", form: "regex", start: i, end: k }); i = k; prev = "a"; continue; }
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[\w$]/.test(c)) { let k = i; while (k < to && /[\w$]/.test(t[k])) k++; prev = KEYWORD.test(t.slice(i, k)) ? "(" : "a"; i = k; continue; }
    prev = c; i++;
  }
}
function readCss(t, from, to, spans) {
  let i = from;
  while (i < to) {
    const c = t[i];
    if (c === "/" && t[i + 1] === "*") { let e = t.indexOf("*/", i + 2); e = e < 0 || e + 2 > to ? to : e + 2; spans.push({ kind: "comment", form: "css", start: i, end: e }); i = e; continue; }
    if (c === "'" || c === "\"") { let k = i + 1; while (k < to && t[k] !== c && t[k] !== "\n") { if (t[k] === "\\") k++; k++; } const e = Math.min(k + 1, to); spans.push({ kind: "string", form: "css", start: i, end: e, open: i }); i = e; continue; }
    i++;
  }
}
function readHtml(t, spans) {
  const re = /<script\b([^>]*)>|<style\b[^>]*>|<!--/gi, low = t.toLowerCase(); let m;
  while ((m = re.exec(t))) {
    if (m[0] === "<!--") { let e = t.indexOf("-->", m.index + 4); e = e < 0 ? t.length : e + 3; spans.push({ kind: "comment", form: "markup", start: m.index, end: e }); re.lastIndex = e; continue; }
    const style = /^<style/i.test(m[0]), close = style ? "</style>" : "</script>", s = re.lastIndex; let e = low.indexOf(close, s); if (e < 0) e = t.length;
    if (style) readCss(t, s, e, spans);
    else if (/type\s*=\s*["']?(application\/(json|ld\+json)|text\/plain)/i.test(m[1] || "")) spans.push({ kind: "data", form: "json", start: s, end: e });
    else readJs(t, s, e, spans);
    re.lastIndex = Math.min(t.length, e + close.length);
  }
}
/* a JSON file's "$comment" values, each a comment (a string, or each string of an array) */
function readJson(t, spans) {
  const S = /"(?:[^"\\\n]|\\.)*"/g, toks = []; let m;
  while ((m = S.exec(t))) toks.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].text !== "\"$comment\"" || !/^\s*:/.test(t.slice(toks[i].end))) continue;
    const after = t.slice(toks[i].end).match(/^\s*:\s*/)[0].length + toks[i].end;
    if (t[after] === "\"") { const v = toks.find(x => x.start === after); if (v) spans.push({ kind: "comment", form: "json", start: v.start, end: v.end }); }
    else if (t[after] === "[") { const close = t.indexOf("]", after); toks.filter(x => x.start > after && x.end <= close).forEach(v => spans.push({ kind: "comment", form: "json", start: v.start, end: v.end })); }
  }
}
/* a comment written inside a string (a browser script's, sent as text): a whole block comment within one string */
function inStringComments(t, spans) {
  const out = [];
  spans.filter(s => s.kind === "string").forEach(s => { let i = t.indexOf("/*", s.start);
    while (i >= 0 && i < s.end) { const e = t.indexOf("*/", i + 2); if (e < 0 || e + 2 > s.end) break; out.push({ kind: "comment", form: "in-string", start: i, end: e + 2, in: s }); i = t.indexOf("/*", e + 2); } });
  return out;
}
function read(rel, text) {
  const spans = [];
  if (/\.js$/.test(rel)) readJs(text, 0, text.length, spans);
  else if (/\.html?$/.test(rel)) readHtml(text, spans);
  else if (/\.json$/.test(rel)) readJson(text, spans);
  spans.sort((a, b) => a.start - b.start);
  return spans.concat(inStringComments(text, spans)).sort((a, b) => a.start - b.start);
}

/* ---------- labels: the string that opens a check's or a group's label in a verify file ---------- */
/* the string is the first element of an array opened after "(", "[", ",", "?" or ":" (a case [label, ok, detail], a group [title, cases]),
   or the first argument of guard(), report() or step(), and a "," or "+" follows it */
const LABEL_BEFORE = /(?:[([,?:]\s*\[|\b(?:guard|report|step)\()\s*$/;
function labelsOf(text, spans) {
  const firsts = new Map(); spans.filter(s => s.kind === "string").forEach(s => { if (!firsts.has(s.open)) firsts.set(s.open, []); firsts.get(s.open).push(s); });
  const out = [];
  for (const [open, parts] of firsts) {
    const end = Math.max(...parts.map(p => p.end));
    if (!LABEL_BEFORE.test(text.slice(Math.max(0, open - 60), open))) continue;
    const after = /^\s*([,+])/.exec(text.slice(end, end + 40)); if (!after) continue;
    out.push({ start: open, end, parts });
  }
  return out;
}

/* ---------- finds ---------- */
function lineIndex(text) { const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1); return starts; }
function lineOf(starts, i) { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= i) lo = mid; else hi = mid - 1; } return lo + 1; }
const globRe = g => new RegExp("^" + g.split("**").map(p => p.split("*").map(x => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*") + "$");
function dataAt(rel, text, starts, i) {
  const L = lineOf(starts, i), ls = starts[L - 1], le = L < starts.length ? starts[L] : text.length, line = text.slice(ls, le);
  for (const d of DATA) { if (!globRe(d.file).test(rel)) continue; const re = new RegExp(d.pattern, "g"); let m;
    while ((m = re.exec(line))) { if (m.index <= i - ls && i - ls < m.index + m[0].length) return d; if (!m[0].length) re.lastIndex++; } }
  return null;
}
function matchAll(src, text, from, to, fn) { const re = new RegExp(src, "g"); re.lastIndex = from; let m; while ((m = re.exec(text)) && m.index < to) { if (m.index + m[0].length <= to) fn(m); if (!m[0].length) re.lastIndex++; } }
/* the finds of one file: { finds: [{ line, where, form, kind, set, id, data }], vocab: [{ line, kind, text }], homes: n } */
function scanText(rel, text, opts = {}) {
  const wider = opts.wider === undefined ? WIDER_SET : !!opts.wider, spans = read(rel, text), starts = lineIndex(text), finds = [], vocab = []; let homes = 0;
  const add = (where, form, kind, m) => { const d = dataAt(rel, text, starts, m.index); finds.push({ line: lineOf(starts, m.index), where, form, kind, set: setOf(where, kind), id: m[0], data: d ? d.what : null }); };
  const comments = spans.filter(s => s.kind === "comment");
  comments.forEach(s => kindsFor("comment", wider).forEach(k => matchAll(RE[k], text, s.start, s.end, m => add("comment", s.form, k, m))));
  if (isVerify(rel)) labelsOf(text, spans).forEach(l => kindsFor("label", wider).forEach(k => l.parts.forEach(p => matchAll(RE[k], text, p.start, p.end, m => {
    if (comments.some(c => c.form === "in-string" && c.start <= m.index && m.index < c.end)) return; add("label", "label", k, m); }))));
  if (TEMPLATES.includes(rel)) comments.forEach(s => {
    ["short", "bare"].forEach(k => matchAll(VOCAB[k], text, s.start, s.end, m => vocab.push({ line: lineOf(starts, m.index), kind: k, text: m[0] })));
    const body = text.slice(s.start, s.end); VOCAB.homes.forEach(h => { const n = (body.match(new RegExp(h.path, "g")) || []).length; if (n && new RegExp(h.repo).test(body)) homes += n; else if (n) vocab.push({ line: lineOf(starts, s.start), kind: "home without its repository", text: body.match(new RegExp(h.path))[0] }); });
  });
  /* one find per place: an id two patterns read (a dated wording that also credits the user) counts once per kind, never twice for one kind */
  const seen = new Set(), uniq = finds.filter(f => { const k = `${f.line}|${f.where}|${f.kind}|${f.id}|${f.form}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { finds: uniq, vocab, homes };
}
const relOf = file => { const p = posix(path.resolve(file)), i = p.lastIndexOf("/skills/dashboards/"); return i >= 0 ? p.slice(i + "/skills/dashboards/".length) : posix(path.relative(SKILL, path.resolve(file))); };
function scanFile(file, opts) { return { rel: relOf(file), ...scanText(relOf(file), fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), opts) }; }
/* the whole tree the case reads */
function scanTree(skill, opts) { skill = path.resolve(skill || SKILL); return scope(skill).map(rel => ({ rel, ...scanText(rel, fs.readFileSync(path.join(skill, ...rel.split("/")), "utf8").replace(/\r\n/g, "\n"), opts) })); }
/* each entry of the data list: its uses in the tree, against its min */
function dataUses(skill) {
  skill = path.resolve(skill || SKILL); const all = walk(skill, skill, []);
  return DATA.map(d => { const files = all.filter(rel => globRe(d.file).test(rel)); let n = 0;
    files.forEach(rel => { const t = fs.readFileSync(path.join(skill, ...rel.split("/")), "utf8"); n += (t.match(new RegExp(d.pattern, "g")) || []).length; });
    return { ...d, files: files.length, uses: n, ok: files.length > 0 && n >= d.min }; });
}

/* ---------- same-code ---------- */
/* the text as code: every comment a separator (a line break when it holds one), with --labels every label string one token; whitespace in
   code a separator, a line break kept as one; strings and regular expressions byte for byte, a comment inside a string blanked */
function codeView(rel, text, labels) {
  text = text.replace(/\r\n/g, "\n");
  if (/\.json$/.test(rel)) { const strip = v => Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "$comment").map(([k, x]) => [k, strip(x)])) : v;
    try { return [{ t: "txt", s: JSON.stringify(strip(JSON.parse(text))), at: 0 }]; } catch (e) { return [{ t: "txt", s: "unparsable: " + e.message, at: 0 }]; } }
  if (!/\.(js|html?)$/.test(rel)) return [{ t: "txt", s: text, at: 0 }];
  const spans = read(rel, text), top = [], items = [];
  const labelSpans = labels && isVerify(rel) ? labelsOf(text, spans).map(l => ({ kind: "label", start: l.start, end: l.end })) : [];
  labelSpans.concat(spans.filter(s => s.form !== "in-string")).sort((a, b) => a.start - b.start || b.end - a.end).forEach(s => { if (!top.length || s.start >= top[top.length - 1].end) top.push(s); });
  const inner = spans.filter(s => s.form === "in-string");
  const code = (from, to) => { const seg = text.slice(from, to), re = /\s+|\S+/g; let m; while ((m = re.exec(seg))) items.push(/^\s/.test(m[0]) ? { t: "sep", nl: m[0].includes("\n"), at: from + m.index } : { t: "txt", s: m[0], at: from + m.index }); };
  let at = 0;
  top.forEach(s => { code(at, s.start);
    if (s.kind === "comment") items.push({ t: "sep", nl: text.slice(s.start, s.end).includes("\n"), at: s.start });
    else if (s.kind === "label") items.push({ t: "txt", s: "\u0001label\u0001", at: s.start });
    else if (s.kind === "data") items.push({ t: "txt", s: text.slice(s.start, s.end).replace(/\s+/g, " ").trim(), at: s.start });
    else { let body = text.slice(s.start, s.end); inner.filter(c => c.start >= s.start && c.end <= s.end).sort((a, b) => b.start - a.start).forEach(c => { body = body.slice(0, c.start - s.start) + "\u0001comment\u0001" + body.slice(c.end - s.start); }); items.push({ t: "txt", s: body, at: s.start }); }
    at = s.end; });
  code(at, text.length);
  const out = []; items.forEach(x => { const last = out[out.length - 1]; if (x.t === "sep" && last && last.t === "sep") last.nl = last.nl || x.nl; else out.push({ ...x }); });
  while (out.length && out[0].t === "sep") out.shift(); while (out.length && out[out.length - 1].t === "sep") out.pop();
  return out;
}
function sameCode(relA, textA, relB, textB, labels) {
  const a = codeView(relA, textA, labels), b = codeView(relB, textB, labels), key = x => x.t === "sep" ? (x.nl ? "\n" : " ") : x.s;
  const n = Math.min(a.length, b.length); let i = 0; while (i < n && key(a[i]) === key(b[i])) i++;
  if (i === a.length && i === b.length) return { same: true };
  const la = lineIndex(textA.replace(/\r\n/g, "\n")), lb = lineIndex(textB.replace(/\r\n/g, "\n"));
  return { same: false, baseLine: a[i] ? lineOf(la, a[i].at) : null, copyLine: b[i] ? lineOf(lb, b[i].at) : null, base: a[i] ? key(a[i]).slice(0, 80) : "(end)", copy: b[i] ? key(b[i]).slice(0, 80) : "(end)" };
}

/* ---------- the report ---------- */
function counts(results) {
  const rows = results.map(r => { const live = r.finds.filter(f => !f.data), lines = (where, set) => new Set(live.filter(f => f.where === where && (!set || f.set === set)).map(f => f.line)).size;
    return { rel: r.rel, commentSettled: lines("comment", "settled"), commentWider: lines("comment", "wider"), labelSettled: lines("label", "settled"), labelWider: lines("label", "wider"),
      finds: live.length, byKind: KINDS.reduce((o, k) => { const n = live.filter(f => f.kind === k).length; if (n) o[k] = n; return o; }, {}), vocab: r.vocab.length, homes: r.homes, data: r.finds.filter(f => f.data).length }; });
  return rows.filter(x => x.finds || x.vocab || x.data);
}
function reportText(results, wider) {
  const rows = counts(results), tot = k => rows.reduce((n, x) => n + x[k], 0), live = results.flatMap(r => r.finds.filter(f => !f.data).map(f => ({ ...f, rel: r.rel })));
  const lanes = new RegExp(`^(?:${LANES.map(([w]) => w).join("|")})\\/`), distinct = new Set(live.filter(f => f.kind === "job").map(f => f.id.replace(/^admin-team\/dashboards-skill\//, "dashboards-skill/").replace(lanes, "admin-team/$&"))).size;
  const out = [`the wider set: ${wider ? "on" : "off"}`, "file | comment lines (always) | comment lines (wider set) | label lines (always) | label lines (wider set) | vocabulary names | data uses | finds by kind"];
  rows.forEach(x => out.push(`${x.rel} | ${x.commentSettled} | ${x.commentWider} | ${x.labelSettled} | ${x.labelWider} | ${x.vocab} | ${x.data} | ${JSON.stringify(x.byKind)}`));
  out.push(`TOTAL | ${tot("commentSettled")} | ${tot("commentWider")} | ${tot("labelSettled")} | ${tot("labelWider")} | ${tot("vocab")} | ${tot("data")} | ${live.length} finds in ${rows.filter(x => x.finds || x.vocab).length} files`);
  const jc = live.filter(f => f.where === "comment" && f.kind === "job");
  out.push(`job ids in comments: ${jc.length} citations of ${distinct} distinct ids on ${new Set(jc.map(f => f.rel + ":" + f.line)).size} lines in ${new Set(jc.map(f => f.rel)).size} files`);
  out.push(`dated references in comments: ${live.filter(f => f.where === "comment" && f.kind === "dated").map(f => f.rel + ":" + f.line).join(", ") || "none"}`);
  const w = live.filter(f => f.where === "comment" && f.set === "wider");
  out.push(`the wider set in comments: ${w.length} finds on ${new Set(w.map(f => f.rel + ":" + f.line)).size} lines in ${new Set(w.map(f => f.rel)).size} files, ${JSON.stringify(KINDS.reduce((o, k) => { const n = w.filter(f => f.kind === k).length; if (n) o[k] = n; return o; }, {}))}`);
  const lab = live.filter(f => f.where === "label"), ls = lab.filter(f => f.set === "settled"), lsLines = new Set(ls.map(f => f.rel + ":" + f.line));
  out.push(`labels (always): ${lsLines.size} lines in ${new Set(ls.map(f => f.rel)).size} files (${new Set(ls.filter(f => f.rel !== "verify/verify-templates.js").map(f => f.rel + ":" + f.line)).size} in case files, ${new Set(ls.filter(f => f.rel === "verify/verify-templates.js").map(f => f.line)).size} in verify-templates.js), ${new Set(ls.filter(f => f.kind === "decision" || f.kind === "dated").map(f => f.rel + ":" + f.line)).size} naming a decision`);
  const lw = lab.filter(f => f.set === "wider" && !lsLines.has(f.rel + ":" + f.line));
  out.push(`labels with a hook or predicted-issue id only (wider set): ${new Set(lw.map(f => f.rel + ":" + f.line)).size} lines`);
  const v = results.flatMap(r => r.vocab.map(x => ({ ...x, rel: r.rel })));
  out.push(`template comments, vocabularies: ${v.filter(x => x.kind === "short").length} short names, ${v.filter(x => x.kind === "bare").length} bare file names, ${v.filter(x => !["short", "bare"].includes(x.kind)).length} homes without their repository; ${results.reduce((n, r) => n + r.homes, 0)} full homes`);
  return out.join("\n");
}

/* ---------- the self-test ---------- */
/* each id is assembled from pieces, so this file's own text holds none */
function selfTest() {
  const J = "dashboards-" + "skill/12", Q = "q-" + "12", H = "hook-" + "5", PI = "p" + "25", L = "console/" + "some-entry", D = "decision of " + "2026-11-14", U = "the user's " + "decision";
  const LW = "dash" + "boards", LB = "bo" + "ard", SJ = LW + "/call-5", SJ2 = LW + "/retime", SB = LB + "/qa-step", LS = "scheme" + "/noimpl", LBT = "batch-" + "8/branch-slug", LBQ = "batch-" + "8/q-54";
  const cases = [], ok = (name, cond, detail) => cases.push([name, !!cond, detail || ""]);
  const at = (rel, text, wider) => scanText(rel, text, { wider }).finds.filter(f => !f.data);
  [true, false].forEach(w => { const s = w ? "on" : "off";
    ok(`(wider set ${s}) a comment holding a job id is found`, at("plan/scripts/x.js", `const a = 1; // as ${J} built it\n/* ${J} */\n`, w).filter(f => f.kind === "job").length === 2);
    ok(`(wider set ${s}) a label holding a job id is found`, at("verify/cases-x.js", `c.push(["the strip (${J})", ok, ""]);\nguard("the ${J} cases", c => {});\n`, w).filter(f => f.where === "label" && f.kind === "job").length === 2);
    ok(`(wider set ${s}) a message string holding an id is not`, !at("plan/scripts/x.js", `console.log("since ${J} every point is resolved");\nwarn(\`a board of ${J}\`);\n`, w).length);
    ok(`(wider set ${s}) a note selector is not, as a regular expression or as a call`, !at("verify/cases-x.js", `const v = readVersion(f, x => /${J.replace("/", "\\/")}/.test(x.note));\nconst o = hist("templates/work/dashboard.html", "${J}");\n`, w).length);
    ok(`(wider set ${s}) a since comparison is not`, !at("verify/cases-x.js", `const m = F.probe(h).some(m => m.since === "${J}");\n`, w).length);
    ok(`(wider set ${s}) a comment inside a browser script string is found`, at("verify/cases-x.js", `const s = "(function(){ return 1; })() /* the StepBar (${J}) */, x";\n`, w).filter(f => f.form === "in-string" && f.kind === "job").length === 1);
    ok(`(wider set ${s}) a dated reference in a comment is found`, at("system/scripts/x.js", `/* as settled by the ${D} */\n`, w).some(f => f.kind === "dated"));
    ok(`(wider set ${s}) the placeholder form is no id`, !at("system/scripts/x.js", `// "FEATURE MISSING: x (template since dashboards-skill/N)"\n`, w).length);
    ok(`(wider set ${s}) a question id, a hook id, a predicted-issue id, a ledger id and the undated wording in comments: found only with the wider set`,
      (n => w ? n === 5 : n === 0)(at("plan/scripts/x.js", `// ${Q}\n// ${H}\n// ${PI}\n// ${L}\n// ${U}\n`, w).length));
    ok(`(wider set ${s}) a question id and the undated wording in labels: found always; a hook or predicted-issue id: only with the wider set`,
      (f => f.filter(x => ["question", "decision"].includes(x.kind)).length === 2 && f.filter(x => ["hook", "predicted"].includes(x.kind)).length === (w ? 2 : 0))(at("verify/cases-x.js", `c.push(["${Q} a", ok]);\nc.push(["${U} b", ok]);\nc.push(["${H} c", ok]);\nc.push(["${PI} d", ok]);\n`, w)));
    ok(`(wider set ${s}) a label outside the verify files is no label`, !at("plan/scripts/x.js", `c.push(["${Q} a", ok]);\n`, w).length);
    ok(`(wider set ${s}) a job id with the team's prefix dropped is found in a comment, in a browser script's comment and in a label`,
      (f => f.filter(x => x.where === "comment").length === 4 && f.filter(x => x.form === "in-string").length === 1 &&f.filter(x => x.where === "label").length === 2 && f.every(x => x.kind === "job" && x.set === "settled"))(at("verify/cases-x.js",
        `// the strip (${SJ}); and ${SB}.\n/* as ${SJ2} left it */\nconst s = "f() /* the Row (${SB}) */, x";\nc.push(["the Row (${SB})", ok, ""]);\nguard("the ${SJ} cases", c => {});\n`, w)), JSON.stringify(at("verify/cases-x.js", `// the strip (${SJ}); and ${SB}.\n`, w)));
    ok(`(wider set ${s}) a path of the skill or of a repository is no job id, in a comment or a label`,
      !at("verify/cases-x.js", `// docs/${LW}/index.html, ${LW}/plan/RULES.md, templates/work/${LB}.html, skills/${LW}/verify, ~/.claude/skills/${LW}/\n// ${LW}/_template/, ${LW}/notes.md, the ${LW}/ folder, admin-${LB}/x\n`, w).length,
      JSON.stringify(at("verify/cases-x.js", `// docs/${LW}/index.html, ${LW}/plan/RULES.md, templates/work/${LB}.html, skills/${LW}/verify, ~/.claude/skills/${LW}/\n// ${LW}/_template/, ${LW}/notes.md, the ${LW}/ folder, admin-${LB}/x\n`, w)));
    ok(`(wider set ${s}) the same form as data is not: a message, a since value, a note selector, a string a case matches`,
      !at("verify/cases-x.js", `warn("as ${SJ} drew it");\nconst m = F.probe(h).some(m => m.since === "${SB}");\nconst v = readVersion(f, x => /${SJ.replace("/", "\\/")}/.test(x.note));\nconst hit = /${SB.replace("/", "\\/")}/.test(out) && out.includes("${SJ}");\n`, w).length);
    ok(`(wider set ${s}) a ledger id written bare (scheme, a question batch's entry): in comments only with the wider set, in labels always; a batch's question id read once, as a question`,
      (f => f.filter(x => x.where === "comment" && x.kind === "ledger").length === (w ? 2 : 0) && f.filter(x => x.where === "label" && x.kind === "ledger").length === 2 && f.filter(x => x.kind === "question").length === (w ? 2 : 1) && !f.some(x => x.kind === "ledger" && /q-/.test(x.id)))(at("verify/cases-x.js",
        `// ${LS} and ${LBT}\nc.push(["the slug (${LBT})", ok]);\nc.push(["the stage (${LS})", ok]);\nc.push(["the grade (${LBQ})", ok]);\n// ${LBQ}\n`, w)));
  });
  ok("a comment the data list names is data, the same comment elsewhere is not", (a => a.finds.length === 1 && a.finds[0].data)(scanText("system/scripts/history.js", `//   const html = H.readVersion(template, v => /dashboards-skill\\/25/.test(v.note || ""), { historyRepo });\n`.replace("dashboards-skill", "dashboards-" + "skill"))) &&
    at("system/scripts/other.js", `//   const html = H.readVersion(template, v => /dashboards-skill\\/25/.test(v.note || ""), { historyRepo });\n`.replace("dashboards-skill", "dashboards-" + "skill")).length === 1);
  ok("a template's markup, style and script comments are read, a JSON block is not", (f => f.length === 3)(at("templates/work/dashboard.html", `<!-- ${J} -->\n<style>/* ${J} */ a{content:"x"}</style>\n<script type="application/json" id="plan">{"a":"${J}"}</script>\n<script>\nconst x = 1; // ${J}\n</script>\n`, true)));
  ok("a nested template literal leaves the comment after it a comment", (f => f.length === 1 && f[0].where === "comment")(at("templates/work/dashboard.html", `<script>\nh+=\`<p style="grid-column:1/-1">\${T?"a":F.length?\`The \${F.includes("c")?"x":"y"} z\`:"w"}</p>\`;\n  /* a unit row (${J}) */\nconst r = a / b / c;\n</script>\n`, true)));
  ok("a regular expression holding two slashes is no comment", !at("plan/scripts/x.js", `const re = /https?:\\/\\/x/; const y = 2;\n`, true).length && at("plan/scripts/x.js", `const re = /a\\/b/g; // ${J}\n`, true).length === 1);
  ok("a JSON file's \"$comment\" keys are read, its other values are not", (f => f.length === 2)(at("templates/work/x.json", `{\n "$comment": "as ${J} left it",\n "a": { "$comment": ["one", "of ${J}"] },\n "note": "${J}"\n}\n`, true)));
  const tv = scanText("templates/work/board.html", `<style>/* The StepBar (nomenclature/ui.md, StepBar) */</style>\n<script>/* a Pill, as ui.md defines one */\n/* a Pill (policy/nomenclature/boards.md in .github, Pill) */\n/* the StepBar (docs/nomenclature/ui.md in SpartanUI) */</script>\n`);
  ok("a template's short vocabulary name and bare file name are found; a full home with its repository is not", tv.vocab.length === 2 && tv.vocab.some(v => v.kind === "short") && tv.vocab.some(v => v.kind === "bare") && tv.homes === 2, JSON.stringify(tv.vocab));
  ok("same-code: a reworded comment is the same code", sameCode("plan/scripts/x.js", `const a = 1; // ${J}\n/* ${J}\n   x */\nf(a);\n`, "plan/scripts/x.js", "const a = 1; // the rule (plan/RULES.md §4)\n/* the rule\n   (GUIDANCE.md §10) */\nf(a);\n").same);
  ok("same-code: a changed string, a changed token or a lost line break is not", !sameCode("plan/scripts/x.js", `f("a");\n`, "plan/scripts/x.js", `f("b");\n`).same && !sameCode("plan/scripts/x.js", "a = b + c;\n", "plan/scripts/x.js", "a = b - c;\n").same && !sameCode("plan/scripts/x.js", "a()\nb()\n", "plan/scripts/x.js", "a() b()\n").same);
  ok("same-code: a reworded label differs, and is the same code with --labels", (b => !sameCode("verify/cases-x.js", b, "verify/cases-x.js", b.replace(J, "the strip")).same && sameCode("verify/cases-x.js", b, "verify/cases-x.js", b.replace(J, "the strip"), true).same)(`c.push(["${J} strip", ok, ""]);\n`));
  ok("same-code: a reworded comment inside a browser script string is the same code", sameCode("verify/cases-x.js", `const s = "f() /* ${J} */, x";\n`, "verify/cases-x.js", `const s = "f() /* the StepBar */, x";\n`).same);
  ok("same-code: a JSON file's \"$comment\" reworded is the same, a value changed is not", sameCode("a.json", `{"$comment":"${J}","a":1}`, "a.json", `{"$comment":"the shape","a":1}`).same && !sameCode("a.json", `{"a":1}`, "a.json", `{"a":2}`).same);
  return cases;
}

module.exports = { WIDER_SET, LANES, RE, SETS, VOCAB, DATA, TEMPLATES, scope, read, labelsOf, scanText, scanFile, scanTree, dataUses, codeView, sameCode, counts, reportText, selfTest, kindsFor };

if (require.main === module) {
  const args = process.argv.slice(2), cmd = args[0], wi = args.indexOf("--wider"), wider = wi >= 0 ? args[wi + 1] === "on" : WIDER_SET;
  if (wi >= 0 && !["on", "off"].includes(args[wi + 1])) { console.error("--wider takes on or off"); process.exit(2); }
  const plain = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1] === "--wider"));
  const USAGE = "usage: node verify/commentscan.js --files <file>... [--wider on|off] [--json] | same-code <base file> <copy file> [--labels] | report [<skill>] [--wider on|off] [--json] | self-test";
  if (cmd === "--files") {
    const files = plain; if (!files.length) { console.error(USAGE); process.exit(2); }
    let bad = 0; const all = [];
    files.forEach(f => { if (!fs.existsSync(f)) { console.log(`MISSING ${f}`); bad++; return; } const r = scanFile(f, { wider }); all.push(r);
      r.finds.filter(x => !x.data).forEach(x => { bad++; if (!args.includes("--json")) console.log(`${r.rel}:${x.line} ${x.where}${x.form && x.where === "comment" ? " (" + x.form + ")" : ""} ${x.kind} ${x.id}`); });
      r.vocab.forEach(x => { bad++; if (!args.includes("--json")) console.log(`${r.rel}:${x.line} vocabulary ${x.kind} ${x.text}`); }); });
    if (args.includes("--json")) console.log(JSON.stringify(all, null, 1));
    console.log(bad ? `FOUND ${bad} reference(s) outside the data list (the wider set ${wider ? "on" : "off"})` : `clean: ${files.length} file(s), no reference outside the data list (the wider set ${wider ? "on" : "off"})`);
    process.exit(bad ? 1 : 0);
  } else if (cmd === "same-code") {
    const [a, b] = plain.slice(1); if (!a || !b) { console.error(USAGE); process.exit(2); }
    const r = sameCode(relOf(a), fs.readFileSync(a, "utf8"), relOf(b), fs.readFileSync(b, "utf8"), args.includes("--labels"));
    console.log(r.same ? `same code: ${relOf(b)} differs from its base in its comments${args.includes("--labels") ? " and label strings" : ""} only` : `CODE DIFFERS: base line ${r.baseLine} ${JSON.stringify(r.base)}, copy line ${r.copyLine} ${JSON.stringify(r.copy)}`);
    process.exit(r.same ? 0 : 1);
  } else if (cmd === "report") {
    const skill = plain[1] ? path.resolve(plain[1]) : SKILL, results = scanTree(skill, { wider });
    if (args.includes("--json")) console.log(JSON.stringify({ wider, files: counts(results), finds: results.flatMap(r => r.finds.map(f => ({ rel: r.rel, ...f }))), vocab: results.flatMap(r => r.vocab.map(v => ({ rel: r.rel, ...v }))), data: dataUses(skill) }, null, 1));
    else { console.log(reportText(results, wider)); console.log("data list:"); dataUses(skill).forEach(d => console.log(`  ${d.ok ? "stands" : "BROKEN"}  ${d.file}: ${d.uses} use(s), at least ${d.min} — ${d.what}`)); }
  } else if (cmd === "self-test") {
    const c = selfTest(), bad = c.filter(x => !x[1]); c.forEach(x => console.log(`${x[1] ? "ok  " : "FAIL"} ${x[0]}${x[1] ? "" : ": " + x[2]}`)); console.log(`${c.length - bad.length}/${c.length} cases (the wider set in this file: ${WIDER_SET ? "on" : "off"})`); process.exit(bad.length ? 1 : 0);
  } else { console.error(USAGE); process.exit(2); }
}
