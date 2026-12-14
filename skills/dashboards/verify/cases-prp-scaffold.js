// The cases of the display build's scaffold (verify/slots.json, verify/slots.js; the templates' displays block), run by verify-templates.js
// (it passes its helpers in), or on its own with no browser: node verify/cases-prp-scaffold.js. Every slot of slots.json in its file and every
// marker known; the slot tool's self-test; the displays block the same in the five templates, with its labels and places blocks beside it and
// its glue and wiring in place (draw-on-show in every show(), a redraw's drawDisplays(true), the issue board's replay of a display's entry, the
// work boards' inspector API, each hook where slots.json says); and the block itself, run against a stand-in for the DOM: one display's error
// drawn as one line while the others draw, a hidden host drawn once shown, the selection kept across a redraw, a hook's handler guarded, a Tab
// added only with a decided label and a display that has something to draw, a sub-Tab of Tests selected first, the hosts of a Tab whose home
// is the Timeline Tab placed there. And the scaffold's follow-up (S0b): a selection of several keys kept across a redraw, the issue key, the
// component map's hook, the probes' convention, the slots' waves, the API Cards with no tier Badge of their own, a review recorded running on a
// closed board drawn as no verdict recorded, and the bug Badge's glyph. And the contracts (S0c): each read, and the second round's forms; and (S0d) a hookless display's probe, the probes' since, the work boards' own inspector; and (S0e) the Row key, check.js's article, the cancelled strip's Legend. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");

/* ---------- a stand-in for the DOM: enough for the displays block ---------- */
function makeDom() {
  const errors = [];
  const parse = s => { const m = /^([a-z0-9]+)?((?:[#.][\w-]+)*)((?:\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/i.exec(s.trim()); if (!m) throw new Error("selector not supported by the stand-in: " + s);
    return { tag: m[1] || null, ids: (m[2].match(/#[\w-]+/g) || []).map(x => x.slice(1)), cls: (m[2].match(/\.[\w-]+/g) || []).map(x => x.slice(1)), attrs: (m[3].match(/\[[^\]]+\]/g) || []).map(x => { const a = /^\[([\w-]+)(?:="?([^\]"]*)"?)?\]$/.exec(x); return [a[1], a[2]]; }) }; };
  const matches = (el, s) => { const p = parse(s); return (!p.tag || el.tagName === p.tag.toUpperCase()) && p.ids.every(i => el.id === i) && p.cls.every(c => el.classList.contains(c)) && p.attrs.every(([k, v]) => el.hasAttribute(k) && (v === undefined || el.getAttribute(k) === v)); };
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.hidden = false; this._html = ""; this._text = ""; this.dataset = {}; this.listeners = {}; const self = this, set = new Set();
      this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); return set.has(c); }, _set: set }; }
    get parentElement() { return this.parentNode && this.parentNode.tagName !== "#DOCUMENT" ? this.parentNode : null; }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = String(v); }
    get className() { return [...this.classList._set].join(" "); } set className(v) { this.classList._set.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); }
    setAttribute(k, v) { if (k === "class") this.className = v; else this.attrs[k] = String(v); } getAttribute(k) { return k === "class" ? this.className : k in this.attrs ? this.attrs[k] : null; } hasAttribute(k) { return k === "class" ? !!this.className : k in this.attrs; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c.parentNode) c.parentNode.removeChild(c); const i = this.children.indexOf(ref); if (i < 0) throw new Error("insertBefore: not a child"); c.parentNode = this; this.children.splice(i, 0, c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get nextSibling() { const p = this.parentNode; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; }
    set innerHTML(v) { this._html = String(v); this.children.forEach(c => { c.parentNode = null; }); this.children = []; } get innerHTML() { return this._html; }
    set textContent(v) { this._text = String(v); } get textContent() { return this._text; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    querySelectorAll(s) { const out = []; const walk = n => n.children.forEach(c => { if (matches(c, s)) out.push(c); walk(c); }); walk(this); return out; }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  }
  const root = new El("#document"), html = root.appendChild(new El("html")), body = html.appendChild(new El("body"));
  const document = { body, documentElement: html, createElement: t => new El(t), getElementById: id => root.querySelectorAll("#" + id)[0] || null, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s) };
  const el = (tag, attrs, parent) => { const e = new El(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === "hidden") e.hidden = !!v; else e.setAttribute(k, v); }); if (parent) parent.appendChild(e); return e; };
  return { document, body, el, errors, console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} } };
}

module.exports = function casesPrpScaffold(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const rd = f => fs.readFileSync(sk(f), "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const S = require(sk("verify/slots.js")), doc = JSON.parse(rd("verify/slots.json"));
  const T = { plan: "templates/work/dashboard.html", work: "templates/work/board.html", org: "templates/work/org-board.html", sys: "templates/state/system.html", sup: "templates/state/supersystem.html" };
  const H = Object.fromEntries(Object.entries(T).map(([k, f]) => [k, rd(f)]));
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return a < 0 || b < 0 ? null : h.slice(a, b + "/* displays:end */".length); };
  const places = h => { const L = /^const TAB_LABELS=(\{.*\});$/m.exec(h), D = /^const DISPLAY_TABS=(\[.*\]);$/m.exec(h), O = /^const DISPLAY_HOSTS=(\[.*\]);$/m.exec(h); return { labels: L && JSON.parse(L[1]), tabs: D && JSON.parse(D[1]), hosts: O && JSON.parse(O[1]) }; };

  guard("the display build's slots: slots.json and the files, and the slot tool's self-test", c => {
    const tp = S.treeProblems(SKILL, false);
    c.push(["every slot of slots.json in its file once, of its kind, and every marker known", !tp.length, tp.slice(0, 4).join("; ")]);
    c.push(["every slot has an owner job, a wave the job has, and case files that exist and run on their own", doc.slots.every(s => doc.jobs[s.owner] && doc.jobs[s.owner].waves.includes(s.wave) && Array.isArray(s.cases) && s.cases.every(f => fs.existsSync(sk("verify/" + f)) && /require\.main === module/.test(fs.readFileSync(sk("verify/" + f), "utf8")))),
      doc.slots.filter(s => !(doc.jobs[s.owner] && doc.jobs[s.owner].waves.includes(s.wave)) || s.cases.some(f => !fs.existsSync(sk("verify/" + f)))).map(s => s.id).join(", ")]);
    c.push(["the jobs of the plan's move-2 table, statements-strip and plan-document, each with a slot", ["work-inspector", "a3-findings", "s3-dump-data", "s3-dump-view", "s4-unit-dump", "c4-reach", "a2-flow", "s1-gen", "s1-view", "s2-rollups", "c6-gen", "c6-view", "a4-gen", "a4-view", "c1-grid", "c7-footprint", "c3-coverage", "a1-data", "a1-ledger", "c2-lanes", "a5-calendar", "statements-strip", "plan-document"].every(j => doc.jobs[j] && doc.slots.some(s => s.owner === j)), Object.keys(doc.jobs).join(", ")]);
    const r = cp.spawnSync(process.execPath, [sk("verify/slots.js"), "self-test"], { encoding: "utf8", windowsHide: true, timeout: 110000 });
    c.push(["verify/slots.js self-test passes", r.status === 0, (r.stdout || "").split(/\r?\n/).filter(l => /^FAIL/.test(l)).join(" | ") || (r.stderr || "").slice(0, 300)]);
  });

  guard("the displays block in every template, with its labels, places, glue and wiring", c => {
    const b0 = block(H.plan);
    c.push(["the displays block is in the five templates, the same text in each", !!b0 && Object.values(H).every(h => block(h) === b0), Object.entries(H).filter(([, h]) => block(h) !== b0).map(([k]) => k).join(", ")]);
    Object.entries(T).forEach(([k, f]) => { const h = H[k], P = places(h), mine = doc.slots.filter(s => s.file === f && s.kind === "script" && s.tab);
      const want = Object.keys((doc.tabs || {})).filter(t => (doc.tabs[t].templates || {})[f]);
      c.push([`${f}: its labels block, beside its names block where it has one, and its places (JSON)`, !!(P.labels && P.tabs && P.hosts) && (!/\/\* names:end \*\//.test(h) || h.indexOf("/* labels:begin") === h.indexOf("/* names:end */") + "/* names:end */\n".length), js(Object.keys(P.labels || {}))]);
      /* each label a placeholder (a working copy), null (undecided, set by a join) or a decided name; the record refuses exactly the placeholders */
      c.push([`${f}: a label for each of its Tabs, each a placeholder ⟦T-n⟧, null, or a decided name, the record refusing exactly the placeholders`, js(Object.keys(P.labels).sort()) === js(want.sort()) && Object.entries(P.labels).every(([t, v]) => v === null || v === `⟦${t}⟧` || (typeof v === "string" && v.trim() && !/[⟦⟧]/.test(v))) && S.labelProblems(h).length === Object.values(P.labels).filter(v => typeof v === "string" && /⟦/.test(v)).length, js(P.labels)]);
      c.push([`${f}: each Tab's hosts are its slots' (slot-<id>, slots.json "tabs")`, P.tabs.every(t => js(t.hosts.slice().sort()) === js(mine.filter(s => s.tab === t.key).map(s => "slot-" + s.id).sort()) && js(((doc.tabs[t.key] || {}).templates || {})[f].slice().sort()) === js(mine.filter(s => s.tab === t.key).map(s => s.id).sort())), js(P.tabs.map(t => t.hosts))]);
      c.push([`${f}: addDisplayPlaces() once, after the slots' scripts and before the tabs are read`, h.split("\naddDisplayPlaces();").length === 2 && h.indexOf("\naddDisplayPlaces();") > h.lastIndexOf("/* slot ") && h.indexOf("\naddDisplayPlaces();") < h.indexOf("const tabs=[...document.querySelectorAll(\".tab\")]")]);
      c.push([`${f}: draw-on-show in show(), and its glue (displayInspected, displayTabWired)`, /try\{ drawDisplays\(\); \}catch\(e\)\{\}/.test(h) && /function displayInspected\(id,key\)\{/.test(h) && /function displayTabWired\(T,btn/.test(h)]);
      doc.hooks.filter(x => x.template === f).forEach(x => c.push([`${f}: the hook ${x.name} where a renderer draws (${x.where})`, h.includes(`hook(${js(x.name)}`) && h.includes(`(typeof hook==="function"?hook(${js(x.name)}`)]));
    });
    c.push(["the issue board: a redraw draws the displays again, replays a display's entry, keeps a Tab's inspector default; Tests and As built take a display's sub-Tab", /setTimeout\(drawTracers,0\); try\{ drawDisplays\(true\); \}catch\(e\)\{\} \}/.test(H.plan) && /if\(I\.k==="display"\)\{ const d=DISPLAYS\.find\(x=>x\.id===I\.id\); if\(!d\|\|!displayInspect\(d,I\.key\)\) return dflt\(\);/.test(H.plan) && /displayIdle\(DEFAULT_INSPECT\);\nlet CUR_TAB="";/.test(H.plan) && /!TESTS_EXTRA\.includes\(k\)\) k="added"/.test(H.plan) && /BUILT_SUBS\.push\(T\.id\)/.test(H.plan) && /name0==="steps"&&!DISPLAY_IN_STEPS/.test(H.plan)]);
    c.push(["the work boards: render() draws the displays again and re-chooses the selection; the inspector's API and its markup slot; the panels in .work-views", [H.work, H.org].every(h => /try\{ drawDisplays\(true\); reselect\(\); \}catch\(e\)\{\}\n\}/.test(h) && /const WORK_INSPECTOR=\{show:null,clear:null,html:""\};/.test(h) && /function inspect\(html\)\{ WORK_INSPECTOR\.html=/.test(h) && /function inspectClear\(\)\{/.test(h) && /<div class="work-stage" id="work-stage"><div class="work-views">/.test(h))]);
    c.push(["the state boards: displayIdle() before show(); their hosts outside a Tab in DISPLAY_HOSTS (the figures before the Tiles, on the supersystem board also on Systems)", [H.sys, H.sup].every(h => /displayIdle\(DEFAULT_INSPECT\);\nfunction show\(id\)\{/.test(h)) && places(H.sys).hosts.length === 1 && places(H.sup).hosts.length === 2]);
  });

  /* the block run against the stand-in */
  const run = (extra, setup) => { const D = makeDom(); if (setup) setup(D); const ctx = vm.createContext({ document: D.document, console: D.console, window: {} }); vm.runInContext(block(H.plan) + "\n" + extra, ctx); return { D, ctx }; };
  const stdGlue = P => `const TAB_LABELS=${js(P.labels)}; const DISPLAY_TABS=${js(P.tabs)}; const DISPLAY_HOSTS=${js(P.hosts)}; var INSPECTED=null, SHOWN=[]; function inspect(h){ SHOWN.push(h); } function displayInspected(id,key){ INSPECTED={k:"display",id,key}; } function displayTabWired(){}`;
  guard("the displays block, run: safeDraw, draw-on-show, the selection, hooks", c => {
    const { D, ctx } = run(stdGlue({ labels: {}, tabs: [], hosts: [] }), D => { const p = D.el("section", { id: "p-a" }, D.body); D.el("div", { id: "h1" }, p); D.el("div", { id: "h2" }, p); const q = D.el("section", { id: "p-b", hidden: true }, D.body); D.el("div", { id: "h3" }, q); });
    let n3 = 0;
    vm.runInContext(`addDisplay({id:"bad",host:"h1",draw(el){ throw new Error("no data"); }}); addDisplay({id:"good",host:"h2",draw(el){ el.innerHTML="drawn "+(++window.n||(window.n=1)); },inspect(k){ return "<p>"+k+"</p>"; }}); addDisplay({id:"hidden",host:"#h3",draw(el){ el.innerHTML="h3"; window.h3=(window.h3||0)+1; }});`, ctx);
    c.push(["addDisplay refuses a second display of the same id, or one without draw", vm.runInContext(`addDisplay({id:"good",draw(){}})===false&&addDisplay({id:"x"})===false&&DISPLAYS.length===3`, ctx)]);
    vm.runInContext("drawDisplays();", ctx);
    const h1 = D.document.getElementById("h1"), h2 = D.document.getElementById("h2"), h3 = D.document.getElementById("h3");
    c.push(["a display's error draws one line in its host, saying it could not be drawn; the next display draws", /class="draw-failed" role="note"/.test(h1.innerHTML) && /could not be drawn/.test(h1.innerHTML) && /title="no data"/.test(h1.innerHTML) && h2.innerHTML === "drawn 1" && D.errors.includes("no data"), h1.innerHTML]);
    c.push(["a host in a hidden Tab is not drawn (draw-on-show)", h3.innerHTML === "" && !vm.runInContext("window.h3", ctx)]);
    D.document.getElementById("p-b").hidden = false; vm.runInContext("drawDisplays();", ctx);
    c.push(["once shown it is drawn, and a display already drawn is not drawn again", h3.innerHTML === "h3" && h2.innerHTML === "drawn 1"]);
    vm.runInContext("drawDisplays(true);", ctx);
    c.push(["a redraw (drawDisplays(true)) draws every shown display again", h2.innerHTML === "drawn 2" && vm.runInContext("window.h3", ctx) === 2]);
    const a = D.el("span", { "data-sel-key": "run:67" }, h2), b = D.el("span", { "data-sel-key": "run:65", "aria-pressed": "false" }, D.body), a2 = D.el("span", { "data-sel-key": "run:67" }, D.body);
    vm.runInContext(`selectKey("run:67","good")`, ctx);
    c.push(["selectKey marks every element of the key, across displays, and opens the display's entry in the inspector", a.classList.contains("sel") && a2.classList.contains("sel") && !b.classList.contains("sel") && vm.runInContext("SHOWN[SHOWN.length-1]==='<p>run:67</p>'&&INSPECTED.k==='display'&&INSPECTED.id==='good'", ctx)]);
    a.classList.remove("sel"); a2.classList.remove("sel"); vm.runInContext("drawDisplays(true)", ctx);
    c.push(["the selection is kept across a redraw: marked again", a2.classList.contains("sel") && vm.runInContext("SELECTION.key==='run:67'", ctx)]);
    vm.runInContext(`selectKey("run:65")`, ctx);
    c.push(["a key chosen with no display marks only, and aria-pressed follows", b.classList.contains("sel") && b.getAttribute("aria-pressed") === "true" && !a2.classList.contains("sel")]);
    c.push(["reselect() opens the chosen display's entry again", vm.runInContext(`selectKey("run:67","good"); SHOWN.length=0; reselect()&&SHOWN[0]==='<p>run:67</p>'`, ctx)]);
    vm.runInContext(`addHook("tile",(q,m)=>"<i>"+q+"/"+m+"</i>"); addHook("tile",()=>{ throw new Error("bad hook"); }); addHook("tile",()=>null);`, ctx);
    c.push(["hook() joins its handlers' output; a handler's error becomes one short line; no handler, nothing", vm.runInContext(`hook("tile",2,3)`, ctx).startsWith("<i>2/3</i><span class=\"draw-failed\"") && vm.runInContext(`hook("none")`, ctx) === "" && D.errors.includes("bad hook")]);
    c.push(["a call site in a sandbox without the block reads nothing", vm.runInNewContext(`(typeof hook==="function"?hook("tile"):"")`, {}) === ""]);
  });
  guard("the displays block, run: the Tabs and hosts it adds", c => {
    const P = places(H.work), t3 = P.tabs.find(t => t.key === "T-3");
    const lay = D => { const tabs = D.el("div", { class: "tabs", role: "tablist" }, D.body); D.el("button", { class: "tab", role: "tab", id: "t-runs", "aria-controls": "p-runs" }, tabs); D.el("button", { class: "tab model", role: "tab", id: "t-source", "aria-controls": "p-source" }, tabs);
      const v = D.el("div", { class: "work-views" }, D.body); D.el("section", { id: "p-runs" }, v); D.el("section", { id: "p-source", hidden: true }, v); };
    const one = (labels, has) => run(stdGlue({ labels, tabs: [t3], hosts: [] }) + `\naddDisplay({id:"ledger",host:${js(t3.hosts[0])},has(){ return ${has}; },draw(el){ el.innerHTML="ledger"; },idle:"<p>pick a run</p>"}); addDisplayPlaces();`, lay);
    const x = one({ "T-3": null }, true);
    c.push(["a Tab whose label is undecided (null) is never added", !x.D.document.getElementById("t-t3") && !x.D.document.getElementById(t3.hosts[0])]);
    const y = one({ "T-3": "⟦T-3⟧" }, false);
    c.push(["a Tab whose displays have nothing to draw is not added", !y.D.document.getElementById("t-t3")]);
    const z = one({ "T-3": "Ledger" }, true), d = z.D.document, btn = d.getElementById("t-t3"), pan = d.getElementById("p-t3");
    c.push(["a Tab with a decided label and something to draw: its button before Source, its panel before Source's, hidden, headed by its label, holding its hosts", !!btn && btn.nextSibling === d.getElementById("t-source") && btn.textContent === "Ledger" && btn.getAttribute("role") === "tab" && btn.getAttribute("aria-controls") === "p-t3" && btn.dataset.label === "T-3" && !!pan && pan.hidden === true && pan.nextSibling === d.getElementById("p-source") && pan.children[0].tagName === "H2" && pan.children[0].textContent === "Ledger" && t3.hosts.every(h => d.getElementById(h) && d.getElementById(h).parentNode === pan)]);
    c.push(["displayIdle() gives the Tab its inspector default from its displays", vm.runInContext(`const D0={}; displayIdle(D0); D0.t3==="<p>pick a run</p>"`, z.ctx)]);
    /* the issue board: a sub-Tab of Tests, first and selected; the Timeline home */
    const PP = places(H.plan), t2 = PP.tabs.find(t => t.key === "T-2"), t1 = PP.tabs.find(t => t.key === "T-1");
    const g0 = H.plan.indexOf("/* displays:end */") + "/* displays:end */".length, glue = H.plan.slice(g0, H.plan.indexOf("/* slot ", g0));
    const ib = run(`const TAB_LABELS={"T-2":"Matrix","T-1":"Grid"}; const DISPLAY_TABS=${js([t2, { ...t1, home: "timeline" }])}; const DISPLAY_HOSTS=[]; let INSPECTED=null; let TESTS_SUB="added"; const TESTS_EXTRA=[]; const stabs=[document.getElementById("t-tests-added")]; function showTestsSub(k){ TESTS_SUB=k; } function inspect(){}\n${glue}\naddDisplay({id:"m",host:${js(t2.hosts[0])},draw(){}}); addDisplay({id:"g",host:${js(t1.hosts[0])},draw(){}}); addDisplayPlaces();`,
      D => { const tt = D.el("div", { id: "tests-tabs", role: "tablist" }, D.body); D.el("button", { class: "stab", role: "tab", id: "t-tests-added", "aria-controls": "p-tests-added" }, tt); const pt = D.el("section", { id: "p-tests" }, D.body); D.el("div", { id: "p-tests-added" }, pt);
        const st = D.el("section", { id: "p-steps" }, D.body); D.el("div", { id: "tl-stack" }, st); D.el("div", { id: "timeline-key", class: "legend" }, st); D.el("div", { id: "built-tabs", role: "tablist" }, D.body); });
    const id2 = ib.D.document, b2 = id2.getElementById("t-tests-t2"), p2 = id2.getElementById("p-tests-t2");
    c.push(["the issue board: a sub-Tab of Tests a display adds is first and selected, with its click, and its panel holds no heading", !!b2 && b2.nextSibling === id2.getElementById("t-tests-added") && !!p2 && p2.nextSibling === id2.getElementById("p-tests-added") && p2.children.length === 1 && p2.children[0].className === "slot-host" && vm.runInContext(`stabs[0]===document.getElementById("t-tests-t2")&&TESTS_SUB==="t2"&&TESTS_EXTRA.includes("t2")`, ib.ctx) && (b2.listeners.click || []).length === 1]);
    c.push(["the issue board: with its home set to the Timeline Tab, a Tab's hosts go there, before its Legend, and the Timeline keeps the inspector beside it", !id2.getElementById("t-t1") && id2.getElementById(t1.hosts[0]).parentNode === id2.getElementById("p-steps") && id2.getElementById(t1.hosts[1]).nextSibling === id2.getElementById("timeline-key") && vm.runInContext("DISPLAY_IN_STEPS===true", ib.ctx)]);
    /* the work boards' inspector API */
    const wb = H.work, w0 = wb.indexOf("/* displays:end */") + "/* displays:end */".length, wglue = wb.slice(w0, wb.indexOf("/* slot ", w0));
    const w = run(`const TAB_LABELS={}; const DISPLAY_TABS=[]; const DISPLAY_HOSTS=[];\n${wglue}\naddDisplay({id:"r",host:"h",draw(){},inspect:k=>"<b>"+k+"</b>"});`, D => D.el("div", { id: "h" }, D.body));
    c.push(["the work boards: inspect() keeps a display's entry until the inspector's slot shows it; then shows each; a failing show is caught", vm.runInContext(`selectKey("run:1","r"); const kept=WORK_INSPECTOR.html; let got=null; WORK_INSPECTOR.show=h=>{ got=h; }; inspect("<p>x</p>"); const shown=got; WORK_INSPECTOR.show=()=>{ throw new Error("show failed"); }; inspect("y"); let cleared=false; WORK_INSPECTOR.clear=()=>{ cleared=true; }; inspectClear(); kept==="<b>run:1</b>"&&shown==="<p>x</p>"&&cleared&&WORK_INSPECTOR.html===""`, w.ctx) && w.D.errors.includes("show failed")]);
    /* the state boards' hosts outside a Tab */
    const SP = places(H.sup), st = run(stdGlue({ labels: {}, tabs: [], hosts: SP.hosts }) + "\naddDisplayPlaces();", D => { D.el("header", {}, D.body); D.el("div", { class: "tabs", role: "tablist" }, D.body); const s = D.el("section", { id: "p-systems" }, D.body); D.el("div", { id: "syscards" }, s); D.el("div", { id: "systems-key", class: "legend" }, s); });
    const sd = st.D.document;
    c.push(["the state boards: a host before the Tiles (before the tablist where there are none) and one on Systems, after the Cards' Legend", sd.getElementById(SP.hosts[0].id).nextSibling === sd.querySelector(".tabs[role=tablist]") && sd.getElementById("systems-key").nextSibling === sd.getElementById(SP.hosts[1].id)]);
  });
  /* S0b: the scaffold's follow-up */
  guard("the scaffold's follow-up (S0b): several keys, one issue key, the component map's hook, the closed review, the bug Badge, the slots", c => {
    const { D, ctx } = run(stdGlue({ labels: {}, tabs: [], hosts: [] }), D => D.el("div", { id: "h" }, D.body));
    const a = D.el("span", { "data-sel-key": "SpartanLaboratories/WebTools#67" }, D.body), b = D.el("span", { "data-sel-key": "SpartanLaboratories/WebTools#65" }, D.body), x = D.el("span", { "data-sel-key": "SpartanLaboratories/WebTools#99" }, D.body);
    vm.runInContext(`addDisplay({id:"flow",host:"h",draw(el){ el.innerHTML="f"; },inspect(k){ return "<p>"+(Array.isArray(k)?k.join("|"):k)+"</p>"; }}); drawDisplays();`, ctx);
    c.push(["issueKey(repo, n) is \"<owner>/<name>#<n>\"", vm.runInContext(`issueKey("SpartanLaboratories/WebTools",67)`, ctx) === "SpartanLaboratories/WebTools#67"]);
    vm.runInContext(`selectKey([issueKey("SpartanLaboratories/WebTools",67),issueKey("SpartanLaboratories/WebTools",65)],"flow")`, ctx);
    c.push(["a list of keys marks every one of them, and the choosing display's inspect() gets the list", a.classList.contains("sel") && b.classList.contains("sel") && !x.classList.contains("sel") && vm.runInContext(`SHOWN[SHOWN.length-1]==="<p>SpartanLaboratories/WebTools#67|SpartanLaboratories/WebTools#65</p>"&&Array.isArray(INSPECTED.key)&&selectedKeys().length===2`, ctx)]);
    a.classList.remove("sel"); b.classList.remove("sel"); vm.runInContext("drawDisplays(true); SHOWN.length=0; reselect();", ctx);
    c.push(["the list survives a redraw: marked again, and its entry opened again with the list", a.classList.contains("sel") && b.classList.contains("sel") && vm.runInContext(`SHOWN[0]==="<p>SpartanLaboratories/WebTools#67|SpartanLaboratories/WebTools#65</p>"`, ctx)]);
    c.push(["one key still reads as before; an empty list or null chooses nothing", vm.runInContext(`selectKey("SpartanLaboratories/WebTools#99"); const one=SELECTION.key==="SpartanLaboratories/WebTools#99"&&selectedKeys().join()==="SpartanLaboratories/WebTools#99"; selectKeys([]); const none=SELECTION===null; selectKey(null); one&&none&&SELECTION===null`, ctx) && !a.classList.contains("sel") && !x.classList.contains("sel")]);
    c.push(["the state boards: the component map's entry asks the structure-inspector hook, inside its list", [H.sys, H.sup].every(h => /inspect\(html\+\(typeof hook==="function"\?hook\("structure-inspector",n\):""\)\+"<\/dl>"\);/.test(h))]);
    c.push(["slots.json says how a display selects (several keys, issueKey) and its probe's convention (drawnBefore, PRP_SINCE); features.js holds both", !!(doc.notes && doc.notes.selection && doc.notes.issueKey && doc.notes.probes) && /const drawnBefore = \(h, hookName\) =>/.test(rd("system/scripts/features.js")) && /^const PRP_SINCE = \{ A: ("wave-A"|\d+), S: ("wave-S"|\d+), B: ("wave-B"|\d+) \};$/m.test(rd("system/scripts/features.js"))]);
    const F = require(sk("system/scripts/features.js"));
    const fsrc = rd("system/scripts/features.js"), dbm = /^const drawnBefore = .*$/m.exec(fsrc)[0].replace(/^const /, "var "), dbf = vm.runInNewContext(dbm + "; drawnBefore");
    c.push(["drawnBefore(): a board with no displays block, or without the hook named, is drawn before; the template is not", dbf("<html></html>", "review-tile") && dbf(H.plan.replace(/hook\("review-tile"/g, "x"), "review-tile") && !dbf(H.plan, "review-tile") && !dbf(H.plan, null) && Array.isArray(F.FEATURES)]);
    c.push(["the statements strip's slots are wave A; the units' dates have a slot in check.js (a2-flow, wave B); s3-dump-view's slot notes the tier Badge removed", doc.slots.filter(s => s.owner === "statements-strip").every(s => s.wave === "A") && doc.jobs["statements-strip"].waves.join() === "A" && (s => s && s.owner === "a2-flow" && s.wave === "B" && s.file === "plan/scripts/check.js")(doc.slots.find(s => s.id === "s113")) && /no tier/.test((doc.slots.find(s => s.id === "s14") || {}).note || "")]);
    c.push(["the API Cards carry no tier Badge of their own, and no \"stability tier\" Legend line", !/tier not stated<\/span>`/.test(H.plan) && !/stability tier<\/span>/.test(H.plan)]);
    /* a review recorded as running on a closed board */
    const qr = /^const QA_RES=.*\n(?:\/\*.*\*\/\n)?function qaResult\(p\)\{[^\n]*\n[^\n]*\n[^\n]*$/m.exec(H.plan), qd = /^const QA=\{approved.*$/m.exec(H.plan);
    const res = (landed, p) => vm.runInNewContext(`${qd[0]}\n${qr[0]}\n qaResult(P)`, { LANDED: landed, STOPPED: false, P: p });
    c.push(["the issue board: a review recorded running on a landed board is no verdict recorded, neutral and solid; on a board in flight it is running", !!qr && res(true, { pass: 2, verdict: "running" }) === "none" && res(false, { pass: 2, verdict: "running" }) === "running" && res(true, { pass: 1, verdict: "approved" }) === "pass" && vm.runInNewContext(`${qd[0]}\n${qr[0]}\n QA_RES.none.cls==="neutral"&&QA_RES.none.label==="no verdict recorded"&&!QA_RES.none.dash`, { LANDED: true, STOPPED: false })]);
    c.push(["the issue board: the Tile's sub-line says it, and its Legend (the Tile's) draws it from QA_RES", /\$\{qaResult\(p\)==="none"\?QA_RES\.none\.label:\(QA\[p\.verdict\]\|\|QA\.running\)\.label\}/.test(H.plan) && /D\.qa\.map\(x=>k\(QA_RES\[x\]\.cls/.test(H.plan)]);
    [["the repository work board", H.work], ["the org work board", H.org]].forEach(([w, h]) => { const q = /^const QA=\{approved.*$/m.exec(h)[0], k = /^const qaKey=.*$/m.exec(h);
      const key = (st, v) => vm.runInNewContext(`${q}\n${k[0]}\n qaKey(R,P)`, { stOf: r => r.status, R: { status: st }, P: { pass: 1, verdict: v } });
      c.push([`${w}: its Pill for a review recorded running on a landed or cancelled row is "no verdict recorded", solid; on a live row in progress, dashed; its Legend names it`, !!k && key("landed", "running") === "none" && key("abandoned", "running") === "none" && key("building", "running") === "running" && key("landed", "approved") === "approved" && vm.runInNewContext(`${q}; !QA.none.d&&QA.none.c==="neutral"&&QA.none.l==="no verdict recorded"&&QA.running.d===1`, {}) && /qa\.map\(p=>\{ const d=QA\[qaKey\(r,p\)\]; return/.test(h) && /v==="none"\?`a \$\{REVIEW\} recorded as running on a board that has landed or was cancelled: no verdict on record`/.test(h)]); });
    /* the bug Badge: told by its glyph and its word, in the Legend as on the Cards */
    c.push(["the state boards: the Context Legend draws the bug Badge as the Cards do (.badge.bug), and the template's CSS gives every bug Badge its ▲ before its word", [H.sys, H.sup].every(h => /has\(C,"\.badge\.bug"\)\?`<span><span class="badge bug">bug<\/span>/.test(h) && /\.badge\.bug::before\{content:"▲ ";color:var\(--ink-2\)\}/.test(h) && !/\.badge\.bug::before\{content:none/.test(h))]);
  });
  /* S0c: the contracts, read as a data job writes to them and a view job draws from them */
  guard("the contracts (verify/fixtures/prp-contracts/): each read, and the second round's forms", c => {
    const dir = sk("verify/fixtures/prp-contracts"), files = fs.readdirSync(dir).filter(f => f.endsWith(".json")), K = f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const idx = K("README.json");
    c.push(["every contract parses, has its block and an example, and README.json lists each", files.filter(f => f !== "README.json").every(f => { const x = K(f); return typeof x.block === "string" && "example" in x && typeof x.$comment === "string"; }) && js(idx.files.map(x => x.file).sort()) === js(files.filter(f => f !== "README.json").sort())]);
    const co = K("state.consumers.json"), finds = co.example.org.flatMap(o => o.found);
    c.push(["consumers: the three forms of a find (dependency, import with \"*\" for a wildcard, extends with its overrides)", finds.some(x => x.how === "dependency" && x.coordinates && x.text && Number.isInteger(x.line)) && finds.some(x => x.how === "import" && x.type === "*" && x.pkg) && finds.some(x => x.how === "extends" && x.cls && x.type && Array.isArray(x.overrides)) && finds.every(x => ["dependency", "import", "extends"].includes(x.how) && x.file)]);
    c.push(["consumers: a party named in the C4 model that is a repository of the organization carries repo; scanned counts read and no checkout, naming only public ones", co.example.outside.some(o => typeof o.repo === "string" && o.repo) && Number.isInteger(co.example.scanned.read) && Number.isInteger(co.example.scanned.noCheckout) && Array.isArray(co.example.scanned.noCheckoutPublic)]);
    c.push(["consumers: the repository state board's form, a row per system", Array.isArray(co.repositoryExample.systems) && co.repositoryExample.systems.every(s => s.slug && Number.isInteger(s.org) && Array.isArray(s.repos) && Number.isInteger(s.inside) && Number.isInteger(s.outside))]);
    const fg = K("state.figures.json"), st = K("state.figureStamps.json"), five = p => ["source", "types", "seams", "dump", "tests"].every(k => k in p);
    c.push(["figures: tests is {classes, tests}; the repository state board's form, a row per system with the five figures", fg.example.tests && Number.isInteger(fg.example.tests.classes) && Number.isInteger(fg.example.tests.tests) && fg.repositoryExample.systems.every(s => s.slug && five(s))]);
    c.push(["figureStamps: every point carries its commit, its date and all five figures, oldest first", st.example.length >= 2 && st.example.every(p => p.sha && p.date && five(p) && (p.tests === null || Number.isInteger(p.tests.classes))) && st.example.map(p => p.date).join() === st.example.map(p => p.date).slice().sort().join()]);
    const ur = K("unit.run.json");
    c.push(["unit.run: a unit that is itself a tracking board carries runs, [{issue, run}]", ur.nestedExample && ur.nestedExample.block === "rows[].unit.runs" && ur.nestedExample.example.every(x => Number.isInteger(x.issue) && x.run && Array.isArray(x.run.visits))]);
    const su = K("state.surface.json");
    c.push(["surface: the error form, a reference path, the source set, where a tier was read, the seams taken", su.errorExample && su.errorExample.computed.from === null && !!su.errorExample.computed.error && su.example.types.every(t => "ref" in t && "set" in t && "tierFrom" in t) && Array.isArray(su.example.taken) && "referenceSite" in su.example]);
    c.push(["slots.json: a1-data's own library among its new files", doc.jobs["a1-data"].newFiles.includes("plan/scripts/runrecord.js")]);
  });
  /* S0d: a hookless display's probe, the probes' since, the work boards' own inspector */
  guard("the probes of a display with no hook, their since, and the work boards' own inspector (S0d)", c => {
    const fsrc = rd("system/scripts/features.js"), line = re => (re.exec(fsrc) || [""])[0].replace(/^const /, "var ");
    const se = vm.runInNewContext(line(/^const slotEmpty = .*$/m) + "; slotEmpty");
    c.push(["slotEmpty(): a board whose script slot stands empty, or that carries no such slot, is drawn before the display; a filled one is not", (e => se(e, "s36") && se("<html></html>", "s36") && !se(e.replace("/* slot s36 begin */\n", "/* slot s36 begin */\naddDisplay({id:\"x\"});\n"), "s36"))("<script>\n/* slot s36 begin */\n/* slot s36 end */\n</script>")]);
    c.push(["slots.json says how a hookless display's probe begins, and how a join sets its wave's since", /slotEmpty\(h, /.test((doc.notes || {}).probes || "") && /slots\.js since <skill> --set <wave>=<n>/.test((doc.notes || {}).since || "")]);
    /* the check itself is the join's (slots.js since --check): a display job's copy holds its wave's placeholder with its probe slots filled, a join tree its number */
    const sr = require(sk("verify/slots.js")).since(SKILL, null, false);
    c.push(["verify/slots.js since reads the tree: a placeholder or a number for each wave, and the next skill step", !sr.problems.length && sr.rows.length === 3 && sr.rows.every(r => /^wave [ASB]: ("wave-[ASB]" \(placeholder\)|\d+), \d+ probe slot\(s\) filled; the next skill step is \d+$/.test(r)), sr.problems.concat(sr.rows).join("; ")]);
    const F = require(sk("system/scripts/features.js")), why = k => ((F.FEATURES.find(f => f.id === k) || {}).notFor || {})["work-board"] || "";
    c.push(["the inspector switch's and Hide button's probes give the work board its reason: its inspector, where it has one, is the display build's own", /work inspector/.test(why("inspector-switch")) && /work inspector/.test(why("inspector-hide")) && !F.applicable("work-board").some(f => ["inspector-switch", "inspector-hide"].includes(f.id))]);
  });
  /* S0e: the Row key, check.js's article, the cancelled strip's Legend */
  guard("the Row key, check.js's article, the cancelled strip's Legend (S0e)", c => {
    const { ctx } = run(stdGlue({ labels: {}, tabs: [], hosts: [] }));
    c.push(["rowKey(id) is \"row:<id>\", and slots.json says so", vm.runInContext(`rowKey("parse-name")`, ctx) === "row:parse-name" && /rowKey\(id\), "row:<id>"/.test((doc.notes || {}).rowKey || "")]);
    /* a deviated part with no changes: "a deviated part", "an amended part" (check.js, on a board made from the template) */
    const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "prp-article-")), dir = path.join(tmp, "docs", "plans", "38-handshake-empty-name"); fs.mkdirSync(dir, { recursive: true });
    const plan = JSON.parse(rd("plan/examples/38-handshake-empty-name/plan.json")), r = plan.rows.find(x => x.asBuilt && x.asBuilt.state === "amended");
    const sayOf = st => { r.asBuilt.state = st; (r.asBuilt.statements || []).forEach(s => { if (s && s.state === "amended" || s && s.state === "deviated") s.state = st; }); r.asBuilt.changes = [];
      const j = JSON.stringify(plan, null, 2) + "\n", tpl = rd("templates/work/dashboard.html"), open = '<script type="application/json" id="plan">', a = tpl.indexOf(open), b = tpl.indexOf("</script>", a);
      fs.writeFileSync(path.join(dir, "plan.json"), j); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl.slice(0, a + open.length) + "\n" + j + tpl.slice(b));
      const o = cp.spawnSync(process.execPath, [sk("plan/scripts/check.js"), dir], { encoding: "utf8", windowsHide: true, timeout: 100000, env: { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_VERIFY: "1", DASHBOARDS_PRIVATES: process.env.DASHBOARDS_PRIVATES || sk("verify/fixtures/private-repositories.json") } });
      return (o.stdout || "") + (o.stderr || ""); };
    const dv = r ? sayOf("deviated") : "", am = r ? sayOf("amended") : "";
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* left in the temp root */ }
    c.push(["check.js: \"a deviated part lists its changes\", \"an amended part lists its changes\", never \"an deviated\"", !!r && /a deviated part lists its changes/.test(dv) && !/an deviated/.test(dv) && /an amended part lists its changes/.test(am), (dv.split(/\r?\n/).find(l => /part lists its changes/.test(l)) || "") + " | " + (am.split(/\r?\n/).find(l => /part lists its changes/.test(l)) || "")]);
    c.push(["the issue board: a cancelled board's strip gives its Legend an entry for what it drew (the red strip, ✕ cancelled), so the Legend is never empty", /if\(st==="cancelled"\) legend\.push\(`<span>\$\{pill\(\{g:"✕",cls:"critical",label:"cancelled"\}\)\} red strip: the run was cancelled before it landed; nothing in a FullPulse<\/span>`\);/.test(H.plan) && /if\(st!=="cancelled"\) legend\.push\(/.test(H.plan)]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
