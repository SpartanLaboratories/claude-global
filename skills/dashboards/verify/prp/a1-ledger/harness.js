// The harness of the landed runs side by side (verify/cases-prp-a1-ledger.js): the display's slot scripts read from the templates and run in a
// sandbox with the template's own reading of a pass (QA and qaKey() on the repository work board, QA, QA_RES and qaResult() on the tracking
// board, each read from its template) and stand-ins for the rest (its rows, its links, addDisplay, selectKey), and a stand-in element to draw
// into. No browser: what the display draws is read as the text it writes.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const SKILL = path.resolve(__dirname, "..", "..", "..");
const S = require(path.join(SKILL, "verify", "slots.js"));
const rd = rel => fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8").replace(/\r\n/g, "\n");
const T = { work: "templates/work/board.html", plan: "templates/work/dashboard.html" };
const SLOT = { work: { css: "s28", script: "s36" }, plan: { css: "s09", script: "s21" } };
/* the findings' own slot (a3-findings), where slotBarFindings() lives in each template */
const FINDINGS = { work: "s33", plan: "s13" };
const body = (k, kind, text) => (S.bodiesOf(text != null ? text : rd(T[k])).get(SLOT[k][kind]) || "");
const findingsBody = (k, text) => (S.bodiesOf(text != null ? text : rd(T[k])).get(FINDINGS[k]) || "");
/* the shared block of a script slot: from its first comment to the line that ends it */
const SHARED_END = "/* the landed runs side by side: the shared block ends here; what follows is this board's own */";
const shared = src => { const a = src.indexOf("/* The landed runs side by side"), b = src.indexOf(SHARED_END); return a < 0 || b < 0 ? null : src.slice(a, b + SHARED_END.length); };
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* a line of the template, by its start (the template's own definition, run in the sandbox) */
function line(k, re) { const m = re.exec(rd(T[k])); if (!m) throw new Error(`${T[k]}: no line matching ${re}`); return m[0]; }
const READING = {
  work: () => [line("work", /^const QA=.*$/m), line("work", /^const qaKey=.*$/m)].join("\n"),
  plan: () => [line("plan", /^const QA=.*$/m), line("plan", /^const QA_RES=.*$/m), line("plan", /^function qaResult\(p\)\{[\s\S]*?"other"; \}$/m)].join("\n") };
/* a stand-in element: what the display reads and writes */
function el() {
  const e = { innerHTML: "", listeners: {}, focused: 0, addEventListener: (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); },
    querySelector: s => (s === "[data-rr-scale]" && /data-rr-scale/.test(e.innerHTML) ? { focus: () => { e.focused++; } } : null) };
  return e;
}
/* a click's target: what closest() finds from it */
function target(found) { return { closest: s => (s in found ? found[s] : null) }; }
const STATUS = ["landed", "complete", "building", "planning", "halted", "escalated", "abandoned", "next", "not-started", "in-progress", "merged", "not-planned", "duplicate", "no-board"];
const stOf = r => (STATUS.includes(r && r.status) ? r.status : "no-board");
const ilink = n => `<a href="#i${esc(n)}">#${esc(n)}</a>`;
const LANDED_STATES = ["landed", "as-planned", "amended", "deviated"];
/* runs a template's script slot in a sandbox; globals given override the defaults; returns { displays, selected, ctx, errors } */
function run(k, globals, opts) {
  opts = opts || {}; const displays = [], selected = [], errors = [], marks = [];
  const base = {
    console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} },
    addDisplay: d => { displays.push(d); return true; }, addHook: () => true,
    selectKey: (key, from) => { selected.push([key, from]); return { key, from }; }, markSelection: () => { marks.push(1); },
    issueKey: (repo, n) => `${String(repo == null ? "" : repo)}#${n}`,
    displayError: e => errors.push(e && e.message ? e.message : String(e)), drawFailed: e => `<p class="draw-failed">${esc(e && e.message)}</p>`,
    dEsc: esc, esc, codeOnly: s => String(s == null ? "" : s).split("`").map((p, i) => (i % 2 ? `<code>${esc(p)}</code>` : esc(p))).join(""),
    day: v => `<time>${esc(String(v).slice(0, 10))}</time>`, when: v => `<time>${esc(v)}</time>`,
    plural: (n, one, many) => `${n} ${Number(n) === 1 ? one : many || one + "s"}`,
    PASS_NAME: "Quality Review", REVIEW: "review", passName: n => `Quality Review ${n}`,
    ilink, pair: (n, t) => `<a href="#i${esc(n)}">#${esc(n)}</a> <span data-issue-title="${esc(n)}">${esc(t)}</span>`, stOf,
    LANDED: false, STOPPED: false, TRACKING: k === "plan", unitLanded: r => LANDED_STATES.includes(r && r.asBuilt && r.asBuilt.state),
    document: { querySelectorAll: () => [], querySelector: () => null }, window: {} };
  Object.defineProperties(base, Object.getOwnPropertyDescriptors(globals || {}));
  const ctx = vm.createContext(base);
  vm.runInContext(READING[k](), ctx, { filename: `${T[k]}#reading` });
  if (opts.findings) vm.runInContext(opts.findings, ctx, { filename: `${T[k]}#findings` });
  vm.runInContext(body(k, "script", opts.text), ctx, { filename: `${T[k]}#${SLOT[k].script}` });
  return { displays, selected, ctx, errors, marks };
}
const json = rel => JSON.parse(fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8"));
/* every attribute value of a kind in a drawn text */
const attrs = (h, name) => [...String(h).matchAll(new RegExp(`${name}="([^"]*)"`, "g"))].map(m => m[1]);
/* the Rows drawn, as their keys, in order; the group headings' text, in order */
const rowKeys = h => [...String(h).matchAll(/<tr class="runrows-row" data-sel-key="([^"]*)"/g)].map(m => m[1]);
const groupHeads = h => [...String(h).matchAll(/<tr class="runrows-group"><th colspan="6" scope="colgroup">([\s\S]*?)<\/th><\/tr>/g)].map(m => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
/* one Row's text, by its key */
const rowOf = (h, key) => { const a = String(h).indexOf(`<tr class="runrows-row" data-sel-key="${key}"`); if (a < 0) return ""; const b = String(h).indexOf("</tr>", a); return String(h).slice(a, b + 5); };
module.exports = { SKILL, S, T, SLOT, FINDINGS, rd, body, findingsBody, shared, SHARED_END, el, target, run, esc, json, attrs, rowKeys, groupHeads, rowOf, stOf, ilink };
