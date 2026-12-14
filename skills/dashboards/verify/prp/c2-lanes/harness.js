// The harness of the cases of the runs on one clock (verify/cases-prp-c2-lanes.js): the slot scripts read from the three templates and run in a
// sandbox with stand-ins for what each template gives them (its rows, its links, addDisplay, selectKey, issueKey), and a stand-in element to draw
// into. No browser: what the display draws is read as the text it writes.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const SKILL = path.resolve(__dirname, "..", "..", "..");
const S = require(path.join(SKILL, "verify", "slots.js"));
const rd = rel => fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8").replace(/\r\n/g, "\n");
const T = { work: "templates/work/board.html", org: "templates/work/org-board.html", plan: "templates/work/dashboard.html" };
const SLOT = { work: { css: "s29", script: "s37" }, org: { css: "s42", script: "s49" }, plan: { css: "s10", script: "s22" } };
const HOST = { work: "slot-s37", org: "slot-s49", plan: "slot-s22" };
/* a slot's body in a template (the template's own text, or one given) */
const body = (k, kind, text) => (S.bodiesOf(text != null ? text : rd(T[k])).get(SLOT[k][kind]) || "");
/* the shared block of a script slot: from its first comment to the line that ends it */
const SHARED_BEGIN = "/* The runs on one clock (the same block in", SHARED_END = "/* the runs on one clock: the shared block ends here; what follows is this board's own */";
const shared = src => { const a = src.indexOf(SHARED_BEGIN), b = src.indexOf(SHARED_END); return a < 0 || b < 0 ? null : src.slice(a, b + SHARED_END.length); };
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* a stand-in element: what the display reads and writes; querySelector finds nothing (the figure is read as text) */
function el(w) {
  const e = { tagName: "DIV", clientWidth: w || 0, innerHTML: "", listeners: {}, focused: null,
    addEventListener: (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); }, contains: () => true, querySelector: () => null };
  return e;
}
/* a click on what the figure drew: a stand-in target whose closest() finds the element of the attribute named */
function click(e, attrs) {
  const node = { getAttribute: k => (k in attrs ? attrs[k] : null) };
  const target = { closest: s => (s === "[data-lanes-win]" && "data-lanes-win" in attrs) || (s === "button.lanes-label" && "data-sel-key" in attrs && !("data-lanes-win" in attrs)) ? node : null };
  (e.listeners.click || []).forEach(f => f({ target }));
}
/* runs a template's slot script in a sandbox: globals { ... } given; returns { displays, selected, ctx, errors, redrawn } */
function run(k, globals, text) {
  const displays = [], selected = [], errors = [], redrawn = [];
  const base = {
    console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} },
    addDisplay: d => { displays.push(d); return true; },
    selectKey: (key, from) => { selected.push([key, from]); return { key, from }; },
    issueKey: (repo, n) => `${String(repo == null ? "" : repo)}#${n}`,
    safeDraw: (d, h) => { redrawn.push(d.id); d.draw(h); return true; }, markSelection: () => {},
    esc, Intl, Date, Math, JSON, setTimeout: () => 0, clearTimeout: () => {} };
  Object.defineProperties(base, Object.getOwnPropertyDescriptors(globals || {}));
  const ctx = vm.createContext(base);
  vm.runInContext(body(k, "script", text), ctx, { filename: `${T[k]}#${SLOT[k].script}` });
  return { displays, selected, ctx, errors, redrawn };
}
/* the shared block alone, its functions returned */
function lib(k) {
  const ctx = vm.createContext({ selectKey: (key, from) => { ctx.picked.push([key, from]); }, picked: [], Intl, Date, Math, JSON, setTimeout: () => 0, clearTimeout: () => {} });
  vm.runInContext(shared(body(k, "script")) + "\nthis.L={lanesModel,lanesPeak,lanesWindows,lanesAxis,lanesTicks,lanesFigure,lanesEntry,lanesWire,lanesDraw,lanesMs,lanesSpan,lanesMix,lanesIn};", ctx);
  return ctx;
}
const json = rel => JSON.parse(fs.readFileSync(path.join(SKILL, ...rel.split("/")), "utf8"));
const STATUS = ["landed", "complete", "building", "planning", "halted", "escalated", "abandoned", "next", "not-started", "in-progress", "merged", "not-planned", "duplicate", "no-board"];
const stOf = r => (STATUS.includes(r && r.status) ? r.status : "no-board");
const pair = (n, t, repo) => `<a href="#i${esc(n)}">${repo ? esc(String(repo).split("/")[1]) : ""}#${esc(n)}</a> <span data-issue-title="${esc(n)}">${esc(t)}</span>`;
const ilink = n => `<a href="#i${esc(n)}">#${esc(n)}</a>`;
/* every attribute value of a kind in a drawn text */
const attrs = (h, name) => [...String(h).matchAll(new RegExp(`${name}="([^"]*)"`, "g"))].map(m => m[1]);
const count = (h, re) => (String(h).match(re) || []).length;
module.exports = { SKILL, S, T, SLOT, HOST, rd, body, shared, SHARED_BEGIN, SHARED_END, esc, el, click, run, lib, json, stOf, pair, ilink, attrs, count };
