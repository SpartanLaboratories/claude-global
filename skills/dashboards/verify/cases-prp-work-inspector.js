// The cases of the work boards' inspector (verify/slots.json, job work-inspector: slots s24, s30, s32 in templates/work/board.html and s38, s44,
// s45 in templates/work/org-board.html; plan/RULES.md §5, "The inspector"; GUIDANCE.md §6, "The inspector Switch"), run by verify-templates.js
// (it passes its helpers in), or on its own with no browser: node verify/cases-prp-work-inspector.js [--out <dir>] [--pages <dir>].
// 1. The slots: the same three bodies in both work-board templates; the inspector's markup the issue board's (its heading, the Hide Button right
//    of it with the same icon, its body); its CSS in the neutrals, with no animation; its script filling WORK_INSPECTOR.show and .clear,
//    registering its own display and wrapping none of the template's functions; no internal name and no placeholder in what it shows.
// 2. The script, run against a stand-in for the DOM with each template's displays block and glue: it stands only while a display that opens
//    entries in it has something to draw; the idle text of the Tab shown; an entry for a key and for a list of keys; kept across a redraw
//    without being written again; what was chosen and is gone after a redraw said so above the idle text, the selection kept, the entry back
//    when the item comes back; inspectClear(); the Hide Button and the inspector Switch, one remembered state, the focus to the Switch; an item
//    chosen while hidden shows it again, a redraw does not; a board opened with "hidden" stored; under 1500 px after the display used, back
//    after the Tab panels on another Tab or a wider window, re-placed after a renderer rebuilt the display's section (the org work board's
//    repository Panels); the focus kept on the same link across a write, and on the body when the link is gone.
// 3. The pages for a browser check: each work-board template with its standard fixture and a stand-in display that selects into the inspector,
//    written under <pages>/ (default <out>/work-inspector/); nothing here needs a browser.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

/* ---------- a stand-in for the DOM: enough for the displays block, its glue and the inspector's script ---------- */
function makeDom(opts) {
  opts = opts || {};
  const errors = [], timers = [], micro = [], docL = { cap: {}, bub: {} }, store = new Map(Object.entries(opts.stored || {}));
  let active = null;
  const parseOne = s => { const m = /^([a-z0-9]+)?((?:[#.][\w-]+)*)((?:\[[\w-]+(?:=(?:"[^"]*"|[^\]"]*))?\])*)$/i.exec(s.trim()); if (!m) throw new Error("selector not supported by the stand-in: " + s);
    return { tag: m[1] || null, ids: (m[2].match(/#[\w-]+/g) || []).map(x => x.slice(1)), cls: (m[2].match(/\.[\w-]+/g) || []).map(x => x.slice(1)),
      attrs: (m[3].match(/\[[^\]]+\]/g) || []).map(x => { const a = /^\[([\w-]+)(?:=(?:"([^"]*)"|([^\]"]*)))?\]$/.exec(x); return [a[1], a[2] !== undefined ? a[2] : a[3]]; }) }; };
  const matches = (el, sel) => sel.split(",").some(s => { const p = parseOne(s); return (!p.tag || el.tagName === p.tag.toUpperCase()) && p.ids.every(i => el.id === i) && p.cls.every(c => el.classList.contains(c)) && p.attrs.every(([k, v]) => el.hasAttribute(k) && (v === undefined || el.getAttribute(k) === v)); });
  const writes = {};
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.hidden = false; this._html = ""; this._text = ""; this.dataset = {}; this.listeners = {}; this.scrolled = 0; const set = new Set();
      this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); return set.has(c); }, _set: set }; }
    get parentElement() { return this.parentNode && this.parentNode.tagName !== "#DOCUMENT" ? this.parentNode : null; }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = String(v); }
    get type() { return this.attrs.type; } set type(v) { this.attrs.type = String(v); }
    get title() { return this.attrs.title || ""; } set title(v) { this.attrs.title = String(v); }
    get className() { return [...this.classList._set].join(" "); } set className(v) { this.classList._set.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); }
    get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
    setAttribute(k, v) { if (k === "class") this.className = v; else this.attrs[k] = String(v); }
    getAttribute(k) { return k === "class" ? this.className : k in this.attrs ? this.attrs[k] : null; }
    hasAttribute(k) { return k === "class" ? !!this.className : k in this.attrs; } removeAttribute(k) { delete this.attrs[k]; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c === ref) throw new Error("insertBefore: a node before itself"); if (c.parentNode) c.parentNode.removeChild(c); const i = this.children.indexOf(ref); if (i < 0) throw new Error("insertBefore: not a child"); c.parentNode = this; this.children.splice(i, 0, c); if (active && c.contains(active)) active = null; return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; if (active && c.contains(active)) active = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get nextSibling() { const p = this.parentNode; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; }
    get isConnected() { let e = this; while (e.parentNode) e = e.parentNode; return e.tagName === "#DOCUMENT"; }
    /* markup written: its links and buttons become elements (all a stand-in needs for the focus), the rest is kept as text */
    set innerHTML(v) { this._html = String(v); this.children.forEach(c => { if (active && c.contains(active)) active = null; c.parentNode = null; }); this.children = []; if (this.id) writes[this.id] = (writes[this.id] || 0) + 1;
      const re = /<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g; let m;
      while ((m = re.exec(this._html))) { const e = new El(m[1]); (m[2].match(/[\w-]+="[^"]*"/g) || []).forEach(a => { const i = a.indexOf("="); e.setAttribute(a.slice(0, i), a.slice(i + 2, -1)); }); e._text = m[3].replace(/<[^>]*>/g, ""); this.appendChild(e); } }
    get innerHTML() { return this._html; }
    set textContent(v) { this._text = String(v); } get textContent() { return this._text || this.children.map(c => c.textContent).join(""); }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    matches(s) { return matches(this, s); }
    closest(s) { for (let e = this; e && e.tagName !== "#DOCUMENT"; e = e.parentNode) if (matches(e, s)) return e; return null; }
    contains(n) { for (let e = n; e; e = e.parentNode) if (e === this) return true; return false; }
    querySelectorAll(s) { const out = []; const walk = n => n.children.forEach(c => { if (matches(c, s)) out.push(c); walk(c); }); walk(this); return out; }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    focus() { active = this; fire(this, "focusin"); }
    scrollIntoView() { this.scrolled++; }
  }
  const root = new El("#document"), html = root.appendChild(new El("html")), body = html.appendChild(new El("body"));
  const document = { body, documentElement: html, createElement: t => new El(t), getElementById: id => root.querySelectorAll("#" + id)[0] || null, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s),
    get activeElement() { return active && active.isConnected ? active : body; },
    addEventListener(t, f, cap) { const L = cap ? docL.cap : docL.bub; (L[t] = L[t] || []).push(f); } };
  const flush = () => { let n = 0; while ((micro.length || timers.length) && n++ < 1000) { while (micro.length) micro.shift()(); if (timers.length) timers.shift()(); } };
  /* a gesture: the document's capture listeners, the target's own and its ancestors' (bubbling), the document's; then the microtasks and timers */
  function fire(target, type, key) { const e = { type, target, key, preventDefault() {} }; (docL.cap[type] || []).forEach(f => f(e)); for (let n = target; n && n.tagName !== "#DOCUMENT"; n = n.parentNode) (n.listeners[type] || []).forEach(f => f(e)); (docL.bub[type] || []).forEach(f => f(e)); }
  const mq = { matches: !!opts.narrow, ls: [], addEventListener(t, f) { this.ls.push(f); }, set(v) { this.matches = v; this.ls.forEach(f => f({ matches: v })); } };
  const window = { matchMedia: () => mq, dispatchEvent() {} };
  const ctx = vm.createContext({ document, window, console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} }, setTimeout: f => timers.push(f), queueMicrotask: f => micro.push(f),
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } });
  const el = (tag, attrs, parent) => { const e = new El(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === "hidden") e.hidden = !!v; else e.setAttribute(k, v); }); if (parent) parent.appendChild(e); return e; };
  return { document, body, html, el, errors, ctx, store, mq, writes, flush, gesture: (t, type, key) => { fire(t, type || "click", key); flush(); }, run: code => { const r = vm.runInContext(code, ctx); flush(); return r; }, get active() { return document.activeElement; } };
}

module.exports = function casesPrpWorkInspector(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/")));
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const S = require(sk("verify/slots.js"));
  const T = { work: { name: "templates/work/board.html", what: "the repository work board template", css: "s24", markup: "s30", script: "s32" }, org: { name: "templates/work/org-board.html", what: "the org work board template", css: "s38", markup: "s44", script: "s45" } };
  Object.values(T).forEach(t => { t.h = rd(tp(t.name)); t.b = S.bodiesOf(t.h); });
  const PLAN = rd(tp("templates/work/dashboard.html"));
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return a < 0 || b < 0 ? null : h.slice(a, b + "/* displays:end */".length); };
  const glue = h => { const a = h.indexOf("/* displays:end */") + "/* displays:end */".length; return h.slice(a, h.indexOf("/* slot ", a)); };
  /* the issue board's inspector markup, as cases-inspector-hide.js pins it */
  const MARKUP = /<aside class="inspector" id="inspector" aria-live="polite">\n  <div class="insp-head"><h2>Inspector<\/h2><button class="hide-button" id="inspector-hide" type="button" aria-controls="inspector" aria-label="Hide the inspector">(<svg class="hide-eye"[^]*?<\/svg>)<span class="hide-word">Hide<\/span><\/button><\/div>\n  <div id="insp-body">/;
  const AGENT = /\b(?:planner|interviewer|researcher|verifier|architect|plan-writer|rookie-dev|test-inspector|code-reviewer|documentation-reviewer|admin team|presenter|coordinator)\b/i;

  guard("the work boards' inspector: its slots in both work-board templates", c => {
    const W = T.work, O = T.org;
    c.push(["its three slots hold the same text in both templates (CSS, markup, script)", ["css", "markup", "script"].every(k => (W.b.get(W[k]) || "").trim() && W.b.get(W[k]) === O.b.get(O[k])), ["css", "markup", "script"].filter(k => W.b.get(W[k]) !== O.b.get(O[k])).join(", ") || "same"]);
    Object.values(T).forEach(t => {
      const m = MARKUP.exec(t.b.get(t.markup) || ""), pm = MARKUP.exec(PLAN);
      c.push([`${t.what}: the inspector's markup is the issue board's: its heading, the Hide Button right of it (a button, its accessible name, controlling the inspector), its body`, !!m, m ? "found" : "no aside#inspector with .insp-head, #inspector-hide and #insp-body"]);
      c.push([`${t.what}: the Hide Button's icon is the issue board's, an eye struck through in currentColor, hidden from assistive technology`, !!m && !!pm && m[1] === pm[1] && /aria-hidden="true"/.test(m[1]) && /focusable="false"/.test(m[1]), m ? m[1].slice(0, 80) : "no icon"]);
      c.push([`${t.what}: the inspector stands in .work-stage, after .work-views, with its own display's host beside it`, /<div class="work-stage" id="work-stage"><div class="work-views">[\s\S]*<\/div>\n<!-- slot \w+ begin -->\n<aside class="inspector"[\s\S]*<\/aside><span class="slot-host" id="inspector-sync" aria-hidden="true"><\/span>\n<!-- slot \w+ end -->\n<\/div>/.test(t.h)]);
      const cs = t.b.get(t.css) || "", rules = cs.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+\{[^{}]*\}/g) || [];
      c.push([`${t.what}: its CSS in the boards' neutrals (no accent, no status colour) and with no animation or transition`, rules.length >= 10 && !rules.some(r => /var\(--(accent|good|warning|serious|critical)\)|animation|transition/.test(r)), `${rules.length} rules`]);
      c.push([`${t.what}: not drawn until its script stands it (so nothing shows before the first render); sticky in the stage's second column from 1500 px only (the runs table keeps its width below that); hidden through the remembered state; after the display used below that (no column)`, /\.work-stage:not\(\.insp-on\)>\.inspector\{display:none\}/.test(cs) && /@media \(min-width:1500px\)\{\n  \.work-stage\.insp-on\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(320px,420px\)/.test(cs) && (cs.match(/\.work-stage\.insp-on\{display:grid/g) || []).length === 1 && !/min-width:1100px/.test(cs) && /window\.matchMedia\("\(max-width:1499\.98px\)"\)/.test(t.b.get(t.script) || "") && !/1099\.98/.test(t.b.get(t.script) || "") && /\.work-stage\.insp-on>\.inspector\{[^}]*position:sticky/.test(cs) && /:root\[data-inspector="hidden"\] \.inspector\{display:none\}/.test(cs) && /\.work-views \.inspector\{/.test(cs)]);
      const s = t.b.get(t.script) || "";
      c.push([`${t.what}: its script fills WORK_INSPECTOR.show and .clear and registers its own display, drawn first at a redraw (host inspector-sync)`, /WORK_INSPECTOR\.show=html=>\{/.test(s) && /WORK_INSPECTOR\.clear=\(\)=>\{/.test(s) && /addDisplay\(\{id:ID,host:"inspector-sync",draw\(\)\{/.test(s) && /const ID="work-inspector"/.test(s)]);
      c.push([`${t.what}: …one remembered state with every board's inspector ("dashboards-inspector"), its Switch made as the issue board's, left of the theme Switch`, /KEY="dashboards-inspector"/.test(s) && /sw\.id="inspector-switch"; th\.parentElement\.insertBefore\(sw,th\);/.test(s) && /<span class="switch-word">inspector<\/span><span class="switch-track" aria-hidden="true"><span class="switch-knob"><\/span><\/span>/.test(s)]);
      c.push([`${t.what}: …and wraps none of the template's functions (render, show, inspect, the selection's)`, !/(?<![.\w])(?:render|show|inspect|inspectClear|selectKey|selectKeys|reselect|drawDisplays|dashboardRedraw|displayInspected|displayTabWired)\s*=(?!=)/.test(s) && !/window\.(?:render|show)\s*=/.test(s), "no reassignment"]);
      const shownText = [cs, t.b.get(t.markup) || "", s].join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
      c.push([`${t.what}: no internal name and no undecided placeholder in what it shows`, !AGENT.test(shownText) && !/⟦/.test(shownText), (AGENT.exec(shownText) || [""])[0]]);
    });
  });

  /* the script run against the stand-in */
  const lay = (D, kind) => { const page = D.el("div", { class: "page" }, D.body), hd = D.el("header", {}, page), bar = D.el("div", { class: "topbar" }, hd), tools = D.el("div", { class: "tools" }, bar);
    D.el("span", { class: "livechip", id: "live" }, tools); D.el("button", { class: "switch", id: "theme", type: "button", role: "switch" }, tools);
    const tabs = D.el("div", { class: "tabs", role: "tablist" }, page), first = kind === "org" ? "repos" : "runs";
    D.el("button", { class: "tab", role: "tab", id: "t-" + first, "aria-controls": "p-" + first, "aria-selected": "true" }, tabs); D.el("button", { class: "tab model", role: "tab", id: "t-source", "aria-controls": "p-source", "aria-selected": "false" }, tabs);
    const stage = D.el("div", { class: "work-stage", id: "work-stage" }, page), views = D.el("div", { class: "work-views" }, stage);
    const p1 = D.el("section", { class: "view", role: "tabpanel", id: "p-" + first }, views); D.el("h2", {}, p1);
    if (kind === "org") D.el("div", { id: "repos" }, p1); else D.el("div", { class: "slot-host", id: "slot-s31" }, p1);
    D.el("div", { class: "scroll" }, p1); D.el("section", { class: "view", role: "tabpanel", id: "p-source", hidden: true }, views);
    const ins = D.el("aside", { class: "inspector", id: "inspector", "aria-live": "polite" }, stage), head = D.el("div", { class: "insp-head" }, ins); D.el("h2", {}, head);
    D.el("button", { class: "hide-button", id: "inspector-hide", type: "button", "aria-controls": "inspector", "aria-label": "Hide the inspector" }, head); D.el("div", { id: "insp-body" }, ins);
    D.el("span", { class: "slot-host", id: "inspector-sync", "aria-hidden": "true" }, stage); };
  /* a stand-in display that opens entries: its keys drawn as buttons, a key or a list of keys chosen, an entry per key it still draws; on the
     org work board its host is in a repository Panel that render() rebuilds, as the board's own renderer does */
  const STAND = kind => `var ROWS={"k1":"<p>entry one</p>","k2":"<p>entry two <a href=\\"#two\\">two</a></p>","k3":"<p>entry three</p>"}, HAS=true;
function render(){ ${kind === "org" ? `const r=document.getElementById("repos"); r.innerHTML=""; const p=document.createElement("section"); p.className="repo-panel"; r.appendChild(p); const f=document.createElement("div"); f.setAttribute("data-flow-repo","acme/widgets"); p.appendChild(f); const t=document.createElement("div"); t.className="scroll"; p.appendChild(t);` : ""} drawDisplays(true); reselect(); }
function show(id){ document.querySelectorAll(".tab").forEach(t=>{ const on=t.id===id; t.setAttribute("aria-selected",String(on)); document.getElementById(t.getAttribute("aria-controls")).hidden=!on; }); drawDisplays(); }
addDisplay({id:"stand",host:${kind === "org" ? `()=>document.querySelector("[data-flow-repo]")` : `"slot-s31"`},has(){ return HAS; },
  draw(el){ el.innerHTML=Object.keys(ROWS).map(k=>'<button data-sel-key="'+k+'">'+k+'</button>').join(""); const go=ev=>{ if(ev.type==="keydown"&&ev.key!=="Enter"&&ev.key!==" ") return; const b=ev.target.closest&&ev.target.closest("[data-sel-key]"); if(b) selectKey(b.getAttribute("data-sel-key"),"stand"); }; el.addEventListener("click",go); el.addEventListener("keydown",go); },
  inspect(k){ return (Array.isArray(k)?k:[k]).map(x=>ROWS[x]||"").join(""); }, idle:"<p>choose a key</p>"});`;
  const boot = (t, kind, opts) => { const D = makeDom(opts); lay(D, kind);
    D.run([`const TAB_LABELS={}; const DISPLAY_TABS=[]; const DISPLAY_HOSTS=[];`, block(t.h), glue(t.h), t.b.get(t.script), STAND(kind), `addDisplayPlaces(); document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>show(b.id)));`, `render(); show(${js("t-" + (kind === "org" ? "repos" : "runs"))});`].join("\n"));
    const $ = id => D.document.getElementById(id), keyBtn = k => D.document.querySelectorAll("[data-sel-key]").find(b => b.getAttribute("data-sel-key") === k);
    return { D, $, keyBtn, body: () => $("insp-body").innerHTML, ins: $("inspector"), stage: $("work-stage"), sw: () => $("inspector-switch"), hb: $("inspector-hide") }; };

  Object.entries(T).forEach(([kind, t]) => guard(`the work boards' inspector, run against a stand-in for the DOM: ${t.what}`, c => {
    const A = boot(t, kind), D = A.D, sw = A.sw();
    c.push(["it stands while a display that opens entries in it has something to draw: shown, the stage in two columns, its Switch made left of the theme Switch, checked", !A.ins.hidden && A.stage.classList.contains("insp-on") && !!sw && !sw.hidden && sw.nextSibling === A.$("theme") && sw.getAttribute("role") === "switch" && sw.getAttribute("aria-checked") === "true" && sw.getAttribute("aria-controls") === "inspector", js({ hidden: A.ins.hidden, cls: A.stage.className, sw: sw && sw.attrs })]);
    c.push(["with nothing chosen it shows the idle text of the displays on the Tab shown", A.body() === "<p>choose a key</p>", A.body()]);
    c.push(["its body takes the focus when asked (tabindex -1), and the template's errors are none", A.$("insp-body").getAttribute("tabindex") === "-1" && !D.errors.length, D.errors.join(" | ")]);
    D.gesture(A.keyBtn("k1"));
    c.push(["a key chosen opens its display's entry", A.body() === "<p>entry one</p>" && A.keyBtn("k1").classList.contains("sel"), A.body()]);
    D.run(`selectKey(["k1","k3"],"stand")`);
    c.push(["a list of keys opens the display's entry for the list", A.body() === "<p>entry one</p><p>entry three</p>", A.body()]);
    const w0 = D.writes["insp-body"]; D.run("render()");
    c.push(["a redraw keeps the entry and does not write it again (nothing for a screen reader to announce)", A.body() === "<p>entry one</p><p>entry three</p>" && D.writes["insp-body"] === w0, js({ body: A.body(), writes: [w0, D.writes["insp-body"]] })]);
    D.run(`selectKey("k3","stand"); delete ROWS.k3; render();`);
    c.push(["what was chosen and is gone after a redraw: said so above the idle text, the selection kept", /^<p class="insp-gone">What was chosen is no longer on this board since its last update\.<\/p><p>choose a key<\/p>$/.test(A.body()) && D.run("selectedKeys().join()") === "k3", A.body()]);
    D.run(`ROWS.k3="<p>entry three again</p>"; render();`);
    c.push(["…and when it comes back at the next redraw, its entry opens again", A.body() === "<p>entry three again</p>", A.body()]);
    D.run("selectKey(null); inspectClear();");
    c.push(["inspectClear() brings back the idle text", A.body() === "<p>choose a key</p>", A.body()]);
    D.run("show('t-source')"); D.gesture(A.D.document.getElementById("t-source"));
    c.push(["on a Tab with none of its displays: still beside it (no reflow), the general idle text", !A.ins.hidden && A.body() === "<p>Nothing is chosen. What you choose on this board opens here.</p>", A.body()]);
    D.run(`show(${js("t-" + (kind === "org" ? "repos" : "runs"))})`); D.gesture(A.D.document.getElementById("t-" + (kind === "org" ? "repos" : "runs")));
    D.gesture(A.keyBtn("k2"));
    /* the Hide Button and the Switch */
    D.gesture(A.hb);
    c.push(["the Hide Button hides it, remembers \"hidden\", unchecks the Switch and moves the focus to it", D.html.dataset.inspector === "hidden" && D.store.get("dashboards-inspector") === "hidden" && sw.getAttribute("aria-checked") === "false" && D.active === sw, js({ ds: D.html.dataset, stored: D.store.get("dashboards-inspector"), active: D.active && D.active.id })]);
    D.run("render()");
    c.push(["a redraw while hidden leaves it hidden", D.html.dataset.inspector === "hidden", js(D.html.dataset)]);
    D.gesture(A.keyBtn("k1"));
    c.push(["an item chosen with a click while hidden shows it again and checks the Switch", D.html.dataset.inspector === undefined && D.store.get("dashboards-inspector") === "shown" && sw.getAttribute("aria-checked") === "true" && A.body() === "<p>entry one</p>", js({ ds: D.html.dataset, body: A.body() })]);
    D.gesture(sw);
    c.push(["the Switch hides it too, the same state", D.html.dataset.inspector === "hidden" && sw.getAttribute("aria-checked") === "false", js(D.html.dataset)]);
    D.gesture(A.keyBtn("k2"), "keydown", "Enter");
    c.push(["Enter on an item while hidden shows it again", D.html.dataset.inspector === undefined, js(D.html.dataset)]);
    const H = boot(t, kind, { stored: { "dashboards-inspector": "hidden" } });
    c.push(["a board opened with \"hidden\" stored opens hidden, the Switch unchecked, the Hide Button in place", H.D.html.dataset.inspector === "hidden" && H.sw().getAttribute("aria-checked") === "false" && !!H.hb, js(H.D.html.dataset)]);
    const N = boot(t, kind, { narrow: true }); N.D.gesture(N.keyBtn("k1"));
    const host = kind === "org" ? N.D.document.querySelector("[data-flow-repo]") : N.$("slot-s31");
    c.push(["under 1500 px: an item chosen moves it to just after the display used, scrolled into view", host.nextSibling === N.ins && N.ins.scrolled >= 1, js({ after: host.nextSibling && (host.nextSibling.id || host.nextSibling.tagName) })]);
    if (kind === "org") { N.D.run("render()"); const f2 = N.D.document.querySelector("[data-flow-repo]");
      c.push(["…and after the renderer rebuilt the repository Panel, after the new display's host", f2 !== host && f2.nextSibling === N.ins && N.ins.isConnected, js({ connected: N.ins.isConnected })]); }
    else { N.D.run("render()"); c.push(["…and still there after a redraw", host.nextSibling === N.ins, ""]); }
    N.D.run("show('t-source')"); N.D.gesture(N.D.document.getElementById("t-source"));
    c.push(["…back after the Tab panels on another Tab", N.ins.parentNode === N.stage && N.ins.nextSibling === N.$("inspector-sync"), js({ parent: N.ins.parentNode && N.ins.parentNode.id })]);
    N.D.run(`show(${js("t-" + (kind === "org" ? "repos" : "runs"))})`); N.D.gesture(N.D.document.getElementById("t-" + (kind === "org" ? "repos" : "runs")));
    c.push(["…after the display used again on its own Tab, the selection being the display's", (kind === "org" ? N.D.document.querySelector("[data-flow-repo]") : host).nextSibling === N.ins, ""]);
    N.D.mq.set(false); N.D.flush();
    c.push(["…and back in the stage's second column at a wider window", N.ins.parentNode === N.stage && N.stage.classList.contains("insp-on"), js({ parent: N.ins.parentNode && N.ins.parentNode.id })]);
    /* the focus across a write */
    const F = boot(t, kind); F.D.gesture(F.keyBtn("k2")); const link = F.$("insp-body").querySelector("a"); link.focus();
    F.D.run(`ROWS.k2="<p>entry two, changed <a href=\\"#two\\">two</a></p>"; render();`);
    const link2 = F.$("insp-body").querySelector("a");
    c.push(["a write keeps the focus on the same link inside it", !!link2 && link2 !== link && F.D.active === link2, js({ active: F.D.active && (F.D.active.getAttribute("href") || F.D.active.id) })]);
    F.D.run(`ROWS.k2="<p>entry two, no link</p>"; render();`);
    c.push(["…and on its body when the link is gone", F.D.active === F.$("insp-body"), js({ active: F.D.active && F.D.active.id })]);
    const E = boot(t, kind); E.D.run("HAS=false; render();");
    c.push(["with no display that opens entries in it and has something to draw: not shown, its Switch neither, one column", E.ins.hidden && E.sw().hidden && !E.stage.classList.contains("insp-on"), js({ hidden: E.ins.hidden, sw: E.sw().hidden })]);
  }));

  guard("the pages for a browser check of the work boards' inspector", c => {
    const a = process.argv.slice(2), pi = a.indexOf("--pages"), dir = pi >= 0 && a[pi + 1] ? path.resolve(a[pi + 1]) : X.out ? path.join(X.out, "work-inspector") : null;
    if (!dir) { c.push(["the pages are written", true, "no folder given: none written"]); return; }
    const withData = X.withData || ((html, id, json) => { const m = new RegExp(`<script type="application/json" id="${id}">[\\s\\S]*?</script>`).exec(html); return m ? html.replace(m[0], () => `<script type="application/json" id="${id}">${String(json).replace(/<\//g, "<\\/")}</script>`) : html; });
    /* a stand-in display, in the page only: the board's issues as buttons in the first Tab, each chosen into the inspector; a button drops the chosen one and redraws */
    const stand = `/* a stand-in display for the browser check (verify/cases-prp-work-inspector.js), not part of the template */
(function(){ const host=document.createElement("div"); host.className="slot-host"; host.id="stand-in"; const p=document.querySelector('[role="tabpanel"]'); p.insertBefore(host,p.querySelector("h2").nextSibling);
  const DROP=new Set(); const items=()=>{ const out=[]; const add=(repo,r)=>{ const k=issueKey(repo,r.issue); if(!DROP.has(k)) out.push({k,t:"#"+r.issue+" "+(r.title||"")}); };
    if(Array.isArray(B.rows)) B.rows.slice(0,8).forEach(r=>add(B.repo,r)); (B.repositories||[]).forEach(R=>((R.board||{}).rows||[]).slice(0,4).forEach(r=>add(R.owner+"/"+R.name,r))); return out; };
  addDisplay({id:"stand-in",host:"stand-in",draw(el){ el.innerHTML='<p class="lede">A stand-in display: choose an issue, or two with the second button.</p>'+items().map(x=>'<button type="button" data-sel-key="'+dEsc(x.k)+'" aria-pressed="false">'+dEsc(x.t)+'</button> ').join("")+' <button type="button" id="stand-two">choose the first two</button> <button type="button" id="stand-drop">drop the chosen and redraw</button>';
      el.onclick=ev=>{ const b=ev.target.closest("[data-sel-key]"); if(b){ selectKey(b.getAttribute("data-sel-key"),"stand-in"); return; } if(ev.target.id==="stand-two"){ selectKey(items().slice(0,2).map(x=>x.k),"stand-in"); return; } if(ev.target.id==="stand-drop"){ selectedKeys().forEach(k=>DROP.add(k)); render(); } }; },
    inspect(k){ const ks=Array.isArray(k)?k:[k], got=items().filter(x=>ks.includes(x.k)); return got.length?got.map(x=>'<p><b>'+dEsc(x.t)+'</b></p>').join("")+'<p><a href="#">a link inside the entry</a></p>':""; },
    idle:"<p>Choose an issue in the stand-in display.</p>"}); })();
`;
    const pages = [["work-board.html", T.work, "verify/fixtures/work-board.json"], ["org-work-board.html", T.org, "verify/fixtures/org-work-board.json"]];
    fs.mkdirSync(dir, { recursive: true });
    const wrote = pages.map(([f, t, fx]) => { const h = withData(t.h, "board", rd(sk(fx))).replace("\naddDisplayPlaces();", "\n" + stand + "addDisplayPlaces();"); fs.writeFileSync(path.join(dir, f), h); return path.join(dir, f); });
    c.push(["the pages are written, each the template with its standard fixture and a stand-in display", wrote.every(f => fs.existsSync(f) && /id="stand-in"/.test(fs.readFileSync(f, "utf8"))), wrote.map(f => path.basename(f)).join(", ")]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-work-inspector");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const a = process.argv.slice(2), oi = a.indexOf("--out"), out = path.resolve(oi >= 0 && a[oi + 1] ? a[oi + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out, targets: [] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
