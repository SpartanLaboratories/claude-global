// The harness of the cumulative flow's cases (verify/cases-prp-a2-flow*.js): the flow's slot scripts read from the templates and run in a sandbox
// with stand-ins for what each template gives them (its rows, its links, addDisplay, addHook, selectKey), and a stand-in element to draw into. No
// browser: what a display draws is read as the text it writes.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const SKILL = path.resolve(__dirname, "..", "..", "..");
const S = require(path.join(SKILL, "verify", "slots.js"));
const rd = rel => fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8").replace(/\r\n/g, "\n");
const T = { work: "templates/work/board.html", org: "templates/work/org-board.html", plan: "templates/work/dashboard.html" };
const SLOT = { work: { css: "s26", script: "s34" }, org: { css: "s40", script: "s47" }, plan: { css: "s05", script: "s17" } };
/* a slot's body in a template (the template's own text, or one given) */
const body = (k, kind, text) => (S.bodiesOf(text != null ? text : rd(T[k])).get(SLOT[k][kind]) || "");
/* the shared block of a script slot: from its first comment to the line that ends it */
const SHARED_END = "/* the cumulative flow's shared block ends here; what follows is this board's own */";
const shared = src => { const a = src.indexOf("/* The cumulative flow of the issues on a board"), b = src.indexOf(SHARED_END); return a < 0 || b < 0 ? null : src.slice(a, b + SHARED_END.length); };
/* a stand-in element: what a display reads and writes */
function el(attrs) {
  const e = { tagName: (attrs && attrs.tag) || "DIV", clientWidth: (attrs && attrs.w) || 0, innerHTML: "", attrs: Object.assign({}, attrs && attrs.attrs), listeners: {}, parent: null,
    getAttribute: k => (k in e.attrs ? e.attrs[k] : null), setAttribute: (k, v) => { e.attrs[k] = String(v); }, addEventListener: (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); },
    contains: x => { for (let y = x; y; y = y.parent) if (y === e) return true; return false; }, closest: s => { for (let y = e; y; y = y.parent) if (s === "[data-sel-key]" ? y.attrs["data-sel-key"] != null : false) return y; return null; } };
  return e;
}
/* runs a template's flow script in a sandbox: globals { ... } given; returns { displays, hooks, selected, ctx, errors } */
function run(k, globals, text) {
  const displays = [], hooks = {}, selected = [], errors = [];
  const base = {
    console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} },
    addDisplay: d => { displays.push(d); return true; }, addHook: (n, f) => { (hooks[n] = hooks[n] || []).push(f); return true; },
    selectKey: (key, from) => { selected.push([key, from]); return { key, from }; },
    issueKey: (repo, n) => `${String(repo == null ? "" : repo)}#${n}`,
    displayError: e => errors.push(e && e.message ? e.message : String(e)), drawFailed: e => `<p class="draw-failed">${String(e && e.message)}</p>`,
    esc: s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    document: { querySelectorAll: () => [], querySelector: () => null }, window: {} };
  /* the globals given, a getter among them kept a getter (the org work board's CUR, which enter() moves) */
  Object.defineProperties(base, Object.getOwnPropertyDescriptors(globals || {}));
  const ctx = vm.createContext(base);
  vm.runInContext(body(k, "script", text), ctx, { filename: `${T[k]}#${SLOT[k].script}` });
  return { displays, hooks, selected, ctx, errors };
}
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* the standard links of the work boards, as the stand-ins draw them */
const ilink = n => `<a href="#i${esc(n)}">#${esc(n)}</a>`, pair = (n, t) => `<a href="#i${esc(n)}">#${esc(n)}</a> <span data-issue-title="${esc(n)}">${esc(t)}</span>`;
const STATUS = ["landed", "complete", "building", "planning", "halted", "escalated", "abandoned", "next", "not-started", "in-progress", "merged", "not-planned", "duplicate", "no-board"];
const stOf = r => (STATUS.includes(r && r.status) ? r.status : "no-board");
const json = rel => JSON.parse(fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8"));
/* the fixture patch's values, applied in memory (verify/fixtures/prp-patches/a2-flow.json) */
function patched(rel) { const o = json(rel), p = json("verify/fixtures/prp-patches/a2-flow.json"); p.set.filter(x => x.file === rel).forEach(x => { const s = x.path.replace(/\[(\d+)\]/g, ".$1").split("."); let t = o; for (let i = 0; i < s.length - 1; i++) t = t[s[i]]; t[s[s.length - 1]] = x.value; }); return o; }
/* a fixture with no unit's dates (the standard tracking fixture, before the patch or after a join merged it) */
function undated(rel) { const o = json(rel); (o.rows || []).forEach(r => { if (r && r.unit) delete r.unit.dates; }); return o; }
/* every attribute value of a kind in a drawn text */
const attrs = (h, name) => [...String(h).matchAll(new RegExp(`${name}="([^"]*)"`, "g"))].map(m => m[1]);
module.exports = { SKILL, S, T, SLOT, rd, body, shared, SHARED_END, el, run, esc, ilink, pair, stOf, json, patched, undated, attrs };
