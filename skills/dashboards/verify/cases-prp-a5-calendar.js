// The cases of the runs landed per repository by ISO week on the org work board (templates/work/org-board.html, slots s43 and s50; its probe in
// system/scripts/features.js, slot s96), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-a5-calendar.js. The template's whole script runs against a stand-in for the DOM, with the board's data embedded as a
// board would hold it: the Tab of the runs' lanes is added once a run has landed; repositories with work-board data down, the ISO weeks from the
// first landing's to the last's across (an empty week between them a column, a time by its UTC date, a year's last week beside the next year's
// first), the count in every Cell on the neutral ramp, a total column; a landing with no recorded date counted and said, never placed in a week;
// a repository with no work-board data said, not counted; a Cell choosing its runs (its own key, then each issueKey) through the board's one
// selection, the runs marked wherever they are drawn, the inspector given their list; the choice kept across render(), taking in a run the week
// has gained; chosen again, cleared; nothing to draw said in one line. And the probe: the template passes it, a board drawn before the display
// passes it, a board whose display is gone fails it, and it names its reason on every type it does not fit.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

/* ---------- a stand-in for the DOM: enough for the org work board's script ---------- */
function makeDom() {
  const errors = [];
  const parse = s => { const m = /^([a-z0-9]+)?((?:[#.][\w-]+)*)((?:\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/i.exec(s.trim()); if (!m) throw new Error("selector not supported by the stand-in: " + s);
    return { tag: m[1] || null, ids: (m[2].match(/#[\w-]+/g) || []).map(x => x.slice(1)), cls: (m[2].match(/\.[\w-]+/g) || []).map(x => x.slice(1)), attrs: (m[3].match(/\[[^\]]+\]/g) || []).map(x => { const a = /^\[([\w-]+)(?:="?([^\]"]*)"?)?\]$/.exec(x); return [a[1], a[2]]; }) }; };
  const matches = (el, s) => { const p = parse(s); return (!p.tag || el.tagName === p.tag.toUpperCase()) && p.ids.every(i => el.id === i) && p.cls.every(c => el.classList.contains(c)) && p.attrs.every(([k, v]) => el.hasAttribute(k) && (v === undefined || el.getAttribute(k) === v)); };
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.hidden = false; this._html = ""; this._text = ""; this.dataset = {}; this.listeners = {}; this.style = {}; const set = new Set();
      this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); return set.has(c); }, _set: set }; }
    get parentElement() { return this.parentNode && this.parentNode.tagName !== "#DOCUMENT" ? this.parentNode : null; }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = String(v); }
    get className() { return [...this.classList._set].join(" "); } set className(v) { this.classList._set.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); }
    setAttribute(k, v) { if (k === "class") this.className = v; else this.attrs[k] = String(v); } getAttribute(k) { return k === "class" ? this.className : k in this.attrs ? this.attrs[k] : null; } hasAttribute(k) { return k === "class" ? !!this.className : k in this.attrs; }
    removeAttribute(k) { delete this.attrs[k]; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c.parentNode) c.parentNode.removeChild(c); const i = this.children.indexOf(ref); if (i < 0) throw new Error("insertBefore: not a child"); c.parentNode = this; this.children.splice(i, 0, c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get nextSibling() { const p = this.parentNode; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; }
    get nextElementSibling() { return this.nextSibling; }
    set innerHTML(v) { this._html = String(v); this.children.forEach(c => { c.parentNode = null; }); this.children = []; } get innerHTML() { return this._html; }
    set textContent(v) { this._text = String(v); } get textContent() { return this._text; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    querySelectorAll(s) { const out = []; const walk = n => n.children.forEach(c => { if (matches(c, s)) out.push(c); walk(c); }); walk(this); return out; }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    focus() {}
  }
  const root = new El("#document"), html = root.appendChild(new El("html")), head = html.appendChild(new El("head")), body = html.appendChild(new El("body"));
  const listeners = {};
  const document = { body, head, documentElement: html, title: "", activeElement: null, createElement: t => new El(t), getElementById: id => root.querySelectorAll("#" + id)[0] || null, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s), addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); } };
  const el = (tag, attrs, parent) => { const e = new El(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === "hidden") e.hidden = !!v; else e.setAttribute(k, v); }); if (parent) parent.appendChild(e); return e; };
  return { document, body, el, errors, console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {}, warn() {} } };
}

/* the org work board's static markup, as the template lays it, with the board's data in its block */
function layBoard(D, data) {
  const b = D.body, h = D.el("header", {}, b), top = D.el("div", { class: "topbar" }, h);
  D.el("div", { id: "crumbs" }, top); D.el("span", { id: "live", class: "livechip off" }, top); D.el("button", { id: "theme", class: "switch" }, top);
  D.el("h1", {}, h); D.el("p", { id: "function" }, h); D.el("div", { id: "chips" }, h); D.el("div", { id: "kpis" }, b);
  const tabs = D.el("div", { class: "tabs", role: "tablist" }, b);
  D.el("button", { class: "tab", role: "tab", id: "t-repos", "aria-controls": "p-repos", "aria-selected": "true" }, tabs);
  D.el("button", { class: "tab model", role: "tab", id: "t-source", "aria-controls": "p-source", "aria-selected": "false" }, tabs);
  const stage = D.el("div", { id: "work-stage", class: "work-stage" }, b), views = D.el("div", { class: "work-views" }, stage);
  const pr = D.el("section", { class: "view", role: "tabpanel", id: "p-repos" }, views);
  D.el("p", { id: "repos-lede" }, pr); D.el("div", { id: "repos" }, pr); D.el("div", { id: "repos-key" }, pr);
  const ps = D.el("section", { class: "view", role: "tabpanel", id: "p-source", hidden: true }, views); D.el("pre", { id: "source-view" }, ps); D.el("div", { id: "source-key" }, ps);
  const ctx = D.el("section", { class: "context" }, b); D.el("div", { id: "context" }, ctx); D.el("footer", { id: "footer" }, b);
  const s = D.el("script", { type: "application/json", id: "board" }, b); s.textContent = JSON.stringify(data);
}

module.exports = function casesPrpA5Calendar(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const rd = f => fs.readFileSync(sk(f), "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const TPL = rd("templates/work/org-board.html"), FIX = JSON.parse(rd("verify/prp/a5-calendar/org-weeks.json")), STD = JSON.parse(rd("verify/fixtures/org-work-board.json"));
  const inline = [...TPL.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m => !/type="application\/json"/.test(m[1] || "")).map(m => m[2]);
  const MAIN = inline.find(s => s.includes("function render(")) || "";
  const body = id => { const m = new RegExp(`/\\* slot ${id} begin \\*/([\\s\\S]*?)/\\* slot ${id} end \\*/`).exec(TPL); return m ? m[1] : null; };
  /* the board, run: the template's script on the stand-in, its data the given board.json */
  const board = data => { const D = makeDom(); layBoard(D, data);
    const ctx = vm.createContext({ document: D.document, console: D.console, window: {}, location: { protocol: "https:", hash: "", href: "https://example.org/" }, setInterval: () => 0, clearInterval: () => {}, setTimeout: () => 0 });
    vm.runInContext(MAIN, ctx); vm.runInContext(`var SHOWN=[], CLEARED=0; WORK_INSPECTOR.show=h=>{ SHOWN.push(h); }; WORK_INSPECTOR.clear=()=>{ CLEARED++; };`, ctx);
    return { D, ctx, host: () => D.document.getElementById("slot-s50"), run: s => vm.runInContext(s, ctx) }; };
  const click = (B, key) => { const h = B.host(); (h.listeners.click || []).forEach(f => f({ target: { closest: s => s === "button.week-cell" ? { getAttribute: k => k === "data-sel-key" ? key : null } : null } })); };
  const count = (s, re) => (s.match(re) || []).length;
  const clone = o => JSON.parse(JSON.stringify(o));

  guard("the slots and the template: s43, s50 and s96 filled, the template's scripts compiling", c => {
    c.push(["slot s43 (CSS) and slot s50 (script) are filled; s96 holds the probe", /\.week-cell\{/.test(body("s43") || "") && /addDisplay\(\{id:ID,host:"slot-s50",/.test(body("s50") || "") && /id: "landings-by-week"/.test((/\/\* slot s96 begin \*\/([\s\S]*?)\/\* slot s96 end \*\//.exec(rd("system/scripts/features.js")) || [])[1] || "")]);
    const bad = inline.map((s, i) => { try { new vm.Script(s); return null; } catch (e) { return `script ${i}: ${e.message}`; } }).filter(Boolean);
    c.push(["every inline script of the template compiles", !bad.length && !!MAIN, bad.join("; ")]);
    c.push(["the slot's script keeps its names to itself (one function scope) and draws through the displays block, no hook", /^\s*\/\*[\s\S]*?\*\/\s*\(function\(\)\{[\s\S]*\}\)\(\);\s*$/.test(body("s50")) && !/addHook\(/.test(body("s50"))]);
    const mine = [body("s43"), body("s50"), rd("verify/prp/a5-calendar/org-weeks.json")].join("\n"), privates = JSON.parse(rd("verify/fixtures/private-repositories.json")).private;
    c.push(["no machine-local path and none of the fixture list's private repositories in the slots or the fixture", !/\b[A-Za-z]:[\\/]|\/Users\/|\/home\//.test(mine) && !privates.some(p => mine.includes(p) || mine.includes(p.split("/")[1]))]);
  });

  guard("the board, drawn: repositories down, ISO weeks across, the count in every Cell on the neutral ramp, a total column", c => {
    const B = board(FIX), d = B.D.document;
    c.push(["a run has landed: the Tab of the runs' lanes is added before Source, holding the display's host", !!d.getElementById("t-t3") && !!B.host() && B.host().parentNode === d.getElementById("p-t3") && d.getElementById("t-t3").nextSibling === d.getElementById("t-source")]);
    c.push(["drawn only once its Tab is shown (draw-on-show)", B.host().innerHTML === ""]);
    B.run(`show("t-t3")`); const h = B.host().innerHTML;
    c.push(["drawn on show, with no error and no failure line", /class="weeks"/.test(h) && !/draw-failed/.test(h) && !B.D.errors.length, B.D.errors.join("; ")]);
    c.push(["one plain lede of at most 130 characters, naming no element", (m => !!m && m[1].length <= 130)(/<p class="lede">([^<]*)<\/p>/.exec(h)), (/<p class="lede">([^<]*)<\/p>/.exec(h) || [])[1]]);
    const heads = [...h.matchAll(/<th scope="col" title="([^"]*)">W(\d+)<small>/g)].map(m => m[1].split(":")[0]);
    c.push(["the weeks from the first landing's to the last's, an empty week between them a column (2026-W43, W44, W45)", js(heads) === js(["2026-W43", "2026-W44", "2026-W45"]), js(heads)]);
    c.push(["repositories with work-board data down, in the board's order (a sub-organization's by owner/name); one with none left out of the table", /<th scope="row" class="week-repo" title="acme\/widgets">[\s\S]*?<th scope="row" class="week-repo" title="acme\/tools">[\s\S]*?<th scope="row" class="week-repo" title="acme-games\/engine">/.test(h) && />acme-games\/engine<\/a>/.test(h) && !/title="acme\/empty-repo"/.test(h)]);
    const cells = [...h.matchAll(/data-sel-key="([^"]+)"[^>]*style="--wp:(\d+)%">(\d+)<\/button>/g)].map(m => [m[1], Number(m[2]), Number(m[3])]);
    c.push(["a Cell per week with a landing, its count written in it: widgets W43 2 and W45 1, engine W44 1 and W45 1", js(cells.map(x => [x[0], x[2]])) === js([["landing-week:acme/widgets:2026-W43", 2], ["landing-week:acme/widgets:2026-W45", 1], ["landing-week:acme-games/engine:2026-W44", 1], ["landing-week:acme-games/engine:2026-W45", 1]]), js(cells)]);
    c.push(["the neutral ramp: the largest Cell 80 %, one landing of two 49 %, light text above 50 % only", cells[0][1] === 80 && cells[1][1] === 49 && /class="week-cell deep" data-sel-key="landing-week:acme\/widgets:2026-W43"/.test(h) && /class="week-cell" data-sel-key="landing-week:acme\/widgets:2026-W45"/.test(h)]);
    c.push(["a time is placed by its UTC date: 23:30 at -02:00 on Sunday 1 November is Monday 2 November, week 45", cells.some(x => x[0] === "landing-week:acme-games/engine:2026-W45")]);
    c.push(["an empty week is no Button: a muted dot, its words for a screen reader (5 of the 9 Cells here)", count(h, /<td class="week-none">/g) === 5 && /widgets, 2026-W44: no run landed/.test(h)]);
    c.push(["the total column: the runs placed in the row's Cells, a landing with no date added after it", /<td class="week-total">3<small>\+1 no date<\/small><\/td>/.test(h) && /<td class="week-total">0<\/td>/.test(h) && /<td class="week-total">2<\/td>/.test(h)]);
    c.push(["a landing with no recorded date counted and said, never placed in a week", /1 landing with no recorded date, counted and placed in no week: <a [^>]*>widgets#12<\/a>/.test(h) && !/acme\/widgets#12"/.test(cells.map(x => x[0]).join())]);
    c.push(["a repository with no work-board data said, not counted", /Not counted, as they have no work-board data: <a [^>]*>empty-repo<\/a>/.test(h)]);
    c.push(["every Cell a Button that says its repository, week, span and count, its runs on hover, aria-pressed", /<button type="button" class="week-cell deep" data-sel-key="landing-week:acme\/widgets:2026-W43" aria-pressed="false" aria-label="widgets, week 43 of 2026 \([^)]*\): 2 runs landed" title="widgets, week 43 of 2026 \([^)]*\): 2 runs landed: #7, #10"/.test(h)]);
    c.push(["its Legend: the ramp, the empty week, the week's definition, the Cell as a Button, the total column", /<div class="legend"><span><i class="week-ramp" style="--wp:20%"><\/i>/.test(h) && /the darkest, 2 runs, the most in one Cell/.test(h) && /no run landed that week/.test(h) && /ISO week, Monday to Sunday/.test(h) && /a Cell is a Button/.test(h) && /\+n no date/.test(h)]);
    c.push(["no status colour and no system colour: the ramp is the ink mixed into the surface", !/var\(--(good|warning|serious|critical|accent|sys-\d+)\)/.test(h + body("s43"))]);
  });

  guard("the board's one selection: a Cell chooses its runs, kept across render(), cleared when chosen again", c => {
    const B = board(clone(FIX)), d = B.D.document; B.run(`show("t-t3")`);
    const lane7 = B.D.el("span", { "data-sel-key": "acme/widgets#7" }, d.body), lane10 = B.D.el("span", { "data-sel-key": "acme/widgets#10", "aria-pressed": "false" }, d.body), lane11 = B.D.el("span", { "data-sel-key": "acme/widgets#11" }, d.body), cell = B.D.el("button", { "data-sel-key": "landing-week:acme/widgets:2026-W43", "aria-pressed": "false" }, d.body);
    click(B, "landing-week:acme/widgets:2026-W43");
    const keys = B.run("selectedKeys()");
    c.push(["a Cell chooses its own key first, then each run's issueKey(repo, n)", js(keys) === js(["landing-week:acme/widgets:2026-W43", "acme/widgets#7", "acme/widgets#10"]) && B.run(`SELECTION.from==="landings-week"`), js(keys)]);
    c.push(["its runs are marked wherever they are drawn (a lane stands in), the Cell too; another week's run is not", lane7.classList.contains("sel") && lane10.classList.contains("sel") && lane10.getAttribute("aria-pressed") === "true" && cell.classList.contains("sel") && cell.getAttribute("aria-pressed") === "true" && !lane11.classList.contains("sel")]);
    const shown = B.run("SHOWN[SHOWN.length-1]") || "";
    c.push(["the inspector is given the week and its runs: each run's number and title, landed date, PR and version", /<h3>widgets · week 43 of 2026<\/h3>/.test(shown) && /2 runs landed/.test(shown) && /widgets#7<\/a> <span data-issue-title="7">Parser rejects an empty header<\/span>|widgets#7<\/a> <a [^>]*data-issue-title="7">Parser rejects an empty header<\/a>/.test(shown) && /PR #11<\/a> · 1\.2\.0/.test(shown) && /widgets#10/.test(shown), shown.slice(0, 400)]);
    const n0 = B.run("SHOWN.length"); lane7.classList.remove("sel"); B.run("render()");
    c.push(["render() keeps the choice: marked again, its entry shown again", B.run("selectedKeys().length") === 3 && lane7.classList.contains("sel") && B.run("SHOWN.length") > n0 && B.run("SHOWN[SHOWN.length-1]") === shown]);
    B.run(`B.repositories[0].board.rows.push({issue:13,title:"Accept a header with a tab",state:"CLOSED",created:"2026-10-20",parent:null,waitsOn:[],blocks:[],board:null,folder:null,branch:null,system:"widgets-core",systemName:"widgets-core",step:"landed",detail:"",qa:[],qaMax:3,status:"landed",active:false,group:"all",order:6,landed:{pr:23,date:"2026-10-23"},reconciliation:null}); render();`);
    c.push(["a redraw takes in a run the chosen week has gained: chosen again with it, and the inspector says it", js(B.run("selectedKeys()")) === js(["landing-week:acme/widgets:2026-W43", "acme/widgets#7", "acme/widgets#10", "acme/widgets#13"]) && /3 runs landed/.test(B.run("SHOWN[SHOWN.length-1]")) && /widgets#13/.test(B.run("SHOWN[SHOWN.length-1]")) && /style="--wp:80%">3<\/button>/.test(B.host().innerHTML), js(B.run("selectedKeys()"))]);
    click(B, "landing-week:acme/widgets:2026-W43");
    c.push(["chosen again, the Cell clears the choice and the inspector", B.run("SELECTION===null") && B.run("CLEARED") === 1 && !lane7.classList.contains("sel")]);
    click(B, "landing-week:acme/widgets:2026-W44");
    c.push(["a key with no run behind it chooses nothing", B.run("SELECTION===null")]);
    B.run(`selectKey("acme/widgets#11")`); click(B, "landing-week:acme-games/engine:2026-W45");
    c.push(["a Cell chosen after a run chosen elsewhere replaces it", js(B.run("selectedKeys()")) === js(["landing-week:acme-games/engine:2026-W45", "acme-games/engine#4"]) && !lane11.classList.contains("sel")]);
    c.push(["the display's inspect() reads a key it did not draw as nothing; its idle line names no element", B.run(`DISPLAYS.find(x=>x.id==="landings-week").inspect(["acme/widgets#7"])`) === "" && /^<p>Choose a Cell/.test(B.run(`DISPLAYS.find(x=>x.id==="landings-week").idle`))]);
  });

  guard("the edges: a year's last ISO week beside the next year's first, an unreadable date, nothing to draw", c => {
    const Y = clone(FIX), rows = Y.repositories[0].board.rows;
    rows[0].landed.date = "2026-12-31"; rows[1].landed.date = "2027-01-04T08:00:00Z"; rows[2].landed.date = "2026-02-30"; Y.organizations[0].repositories[0].board.rows.forEach(x => { if (x.landed) delete x.landed.date; });
    const B = board(Y); B.run(`show("t-t3")`); const h = B.host().innerHTML;
    const heads = [...h.matchAll(/<th scope="col" title="([^"]*)">W(\d+)<small>([^<]*)<\/small>/g)].map(m => [m[1].split(":")[0], m[3]]);
    c.push(["2026-W53 (Thursday 31 December) beside 2027-W01 (Monday 4 January), the year shown where it changes", js(heads.map(x => x[0])) === js(["2026-W53", "2027-W01"]) && /2026/.test(heads[0][1]) && /2027/.test(heads[1][1]), js(heads)]);
    c.push(["an unreadable date (30 February) is no date: counted and said with the undated", /4 landings with no recorded date, counted and placed in no week:/.test(h) && /<td class="week-total">2<small>\+2 no date<\/small><\/td>/.test(h), (/(\d+) landings? with no recorded date/.exec(h) || [])[0]]);
    const N = clone(FIX); N.repositories.concat(N.organizations[0].repositories).forEach(r => { if (r.board) r.board.rows = r.board.rows.filter(x => x.status !== "landed"); });
    const B2 = board(N), d2 = B2.run(`DISPLAYS.find(x=>x.id==="landings-week")`);
    c.push(["no run landed anywhere: the display has nothing to draw, so it adds no Tab of its own", d2.has() === false && !B2.D.document.getElementById("t-t3")]);
    const e2 = B2.D.el("div", {}, B2.D.body); d2.draw(e2);
    c.push(["drawn anyway (another display's Tab), it says so in one line", /<p class="lede">No run has landed in any repository on this board yet\.<\/p>/.test(e2.innerHTML) && !/<table/.test(e2.innerHTML)]);
    const U = clone(FIX); U.repositories.concat(U.organizations[0].repositories).forEach(r => { if (r.board) r.board.rows.forEach(x => { if (x.landed) delete x.landed.date; }); });
    const B3 = board(U); B3.run(`show("t-t3")`); const h3 = B3.host().innerHTML;
    c.push(["runs landed, none with a date: the table with no week, each total saying its landings with no date, the landings said under it", /<table class="weeks-by-repo"/.test(h3) && !/<th scope="col" title=/.test(h3) && /<td class="week-total">0<small>\+\d+ no date<\/small><\/td>/.test(h3) && /6 landings with no recorded date/.test(h3) && !/class="week-cell/.test(h3), h3.slice(0, 300)]);
    c.push(["…and its Legend names what is drawn, the week and the total column with \u201c+n no date\u201d, and nothing that is not (the ramp, the empty week, the Cell)", /<div class="legend">/.test(h3) && /ISO week, Monday to Sunday/.test(h3) && /\+n no date/.test(h3) && !/week-ramp/.test(h3) && !/no run landed that week/.test(h3) && !/a Cell is a Button/.test(h3)]);
    /* the browser pass counts a Tab's drawn nodes (a table among them) and needs its visible Legend (check-board.js): every state in which this
       display brings the Tab of its own draws both (the defect: runs landed with none dated brought a Tab with neither) */
    const own = [["the worked fixture", clone(FIX)], ["the standard fixture", clone(STD)], ["runs landed with none dated", clone(U)]].map(([n, data]) => { const Bx = board(data); if (!Bx.D.document.getElementById("t-t3")) return [n, "no Tab"]; Bx.run(`show("t-t3")`); const hx = Bx.host().innerHTML; return [n, /<table/.test(hx) && /<div class="legend"><span>/.test(hx) ? "ok" : "a Tab with no table or no Legend"]; });
    c.push(["every state in which the display brings its own Tab draws a table and a Legend there, as the browser pass needs", own.every(([, r]) => r === "ok"), js(own)]);
    const E = clone(STD); E.repositories.concat(E.organizations[0].repositories).forEach(r => { r.board = null; r.source = null; });
    const B4 = board(E), d4 = B4.run(`DISPLAYS.find(x=>x.id==="landings-week")`), e4 = B4.D.el("div", {}, B4.D.body); d4.draw(e4);
    c.push(["no repository with work-board data: one line, and no Tab", /No repository on this board has work-board data/.test(e4.innerHTML) && d4.has() === false]);
    const S = board(clone(STD)); S.run(`show("t-t3")`);
    c.push(["the standard fixture: its one landing drawn in one Cell, at 80 %", count(S.host().innerHTML, /class="week-cell/g) === 1 && /landing-week:acme\/widgets:2026-W43[^>]*style="--wp:80%">1</.test(S.host().innerHTML) && !S.D.errors.length, S.D.errors.join("; ")]);
  });

  guard("the probe (features.js, landings-by-week): the template, a board drawn before it, a board that lost it, the types", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "landings-by-week");
    c.push(["the probe is the org work board's, its since wave B's (its placeholder, or the number the join sets), and names a reason for each type it does not fit", !!f && /^(\d+|wave-B)$/.test(String(f.since)) && js(f.types) === js(["org-work-board"]) && F.TYPES.every(t => f.notFor && typeof f.notFor[t] === "string" && f.notFor[t]), js(f && { since: f.since, types: f.types })]);
    c.push(["the template passes it", f.test(TPL) === true, String(f.test(TPL))]);
    c.push(["a board with no displays block passes it (drawn before the displays)", f.test(TPL.replace(/\/\* displays:begin/g, "/* displays-before")) === true]);
    const empty = TPL.replace(/(\/\* slot s50 begin \*\/)[\s\S]*?(\/\* slot s50 end \*\/)/, "$1\n$2");
    c.push(["a board whose slot s50 stands empty passes it (drawn on an earlier wave's template)", f.test(empty) === true]);
    const lost = TPL.replace('const ID="landings-week"', 'const ID="other"');
    c.push(["a board whose slot holds something else fails it, saying what is missing", typeof f.test(lost) === "string" && /landings-week/.test(f.test(lost))]);
    const plain = TPL.replace(/background:color-mix\(in srgb,var\(--ink\) var\(--wp,50%\),var\(--surface\)\);color:var\(--ink\);font:700/, "background:var(--good);color:var(--ink);font:700");
    c.push(["a Cell coloured off the neutral ramp fails it", typeof f.test(plain) === "string"]);
    c.push(["the org work board's probes all pass on the template; the repository work board's list leaves it out", !F.probe(TPL, "org-work-board").some(m => m.id === "landings-by-week") && !F.applicable("work-board").some(x => x.id === "landings-by-week") && F.applicable("org-work-board").some(x => x.id === "landings-by-week")]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
