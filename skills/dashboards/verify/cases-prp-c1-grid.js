// The cases of each Row against the implementation stages (the issue board template's slots s06 and s18; features.js slot s91), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-c1-grid.js.
// 1. The slots in place: the display registered in its Tab's host, its CSS, its probe (wave B's since, the plan boards, its reasons for the
//    other types), the probe passing the template, a board drawn before (no displays block, or slot s18 empty) and failing a board that lost
//    its marks; its classes each carrying a type word; no retired word; its lede one short line; no Tab label written by it.
// 2. The display, run against the template's own definitions (taken from the template by name) and the fixtures in verify/prp/c1-grid/:
//    the marks of every stage state, the column at work in its FullPulse and the Ring alone while the run waits on you, a run that ended,
//    the Row's end (as-built Pill, count of stages, "no stage", left for later), the facts over it, one Tab stop, the phone list, the
//    Legend; the line before the branch is cut, after a cancelled run, on a landed board with no stage; nothing on a tracking board; the
//    inspector's entries for a Row, a stage and a Cell; the keys a choice sends; the keyboard (arrows, Home, End, Enter, Space).
// 3. The display inside the displays block: its Tab added as As built's sub-Tab only with a label and an issue board, its host under the
//    Timeline Tile when the Tab's home is set there, its choice marking every element of its keys, kept and opened again after a live
//    redraw, and let go when its Row is gone.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

/* ---------- a stand-in for the DOM: enough for the display and the displays block ---------- */
function makeDom() {
  const errors = [];
  const parse = s => { const m = /^([a-z0-9]+)?((?:[#.][\w-]+)*)((?:\[[\w-]+(?:="?[^\]"]*"?)?\])*)$/i.exec(s.trim()); if (!m) throw new Error("selector not supported by the stand-in: " + s);
    return { tag: m[1] || null, ids: (m[2].match(/#[\w-]+/g) || []).map(x => x.slice(1)), cls: (m[2].match(/\.[\w-]+/g) || []).map(x => x.slice(1)), attrs: (m[3].match(/\[[^\]]+\]/g) || []).map(x => { const a = /^\[([\w-]+)(?:="?([^\]"]*)"?)?\]$/.exec(x); return [a[1], a[2]]; }) }; };
  const one = (el, s) => { const p = parse(s); return (!p.tag || el.tagName === p.tag.toUpperCase()) && p.ids.every(i => el.id === i) && p.cls.every(c => el.classList.contains(c)) && p.attrs.every(([k, v]) => el.hasAttribute(k) && (v === undefined || el.getAttribute(k) === v)); };
  const matches = (el, s) => s.split(",").some(x => one(el, x));
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.hidden = false; this._html = ""; this._text = ""; this.dataset = {}; this.listeners = {}; this.focused = 0; const set = new Set();
      this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); return set.has(c); }, _set: set }; }
    get parentElement() { return this.parentNode && this.parentNode.tagName !== "#DOCUMENT" ? this.parentNode : null; }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = String(v); }
    get className() { return [...this.classList._set].join(" "); } set className(v) { this.classList._set.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); }
    get tabIndex() { return this.attrs.tabindex == null ? -1 : +this.attrs.tabindex; } set tabIndex(v) { this.attrs.tabindex = String(v); }
    setAttribute(k, v) { if (k === "class") this.className = v; else this.attrs[k] = String(v); } getAttribute(k) { return k === "class" ? this.className : k in this.attrs ? this.attrs[k] : null; } hasAttribute(k) { return k === "class" ? !!this.className : k in this.attrs; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c.parentNode) c.parentNode.removeChild(c); const i = this.children.indexOf(ref); if (i < 0) throw new Error("insertBefore: not a child"); c.parentNode = this; this.children.splice(i, 0, c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get nextSibling() { const p = this.parentNode; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; }
    set innerHTML(v) { this._html = String(v); this.children.forEach(c => { c.parentNode = null; }); this.children = []; } get innerHTML() { return this._html; }
    set textContent(v) { this._text = String(v); } get textContent() { return this._text; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    contains(x) { for (let e = x; e; e = e.parentNode) if (e === this) return true; return false; }
    closest(s) { for (let e = this; e && e.tagName !== "#DOCUMENT"; e = e.parentNode) if (matches(e, s)) return e; return null; }
    focus() { this.focused++; if (this.ownerDocument) this.ownerDocument.activeElement = this; }
    querySelectorAll(s) { const out = []; const walk = n => n.children.forEach(c => { if (matches(c, s)) out.push(c); walk(c); }); walk(this); return out; }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  }
  const root = new El("#document"), html = root.appendChild(new El("html")), body = html.appendChild(new El("body"));
  const listeners = {};
  const document = { body, documentElement: html, activeElement: null, createElement: t => { const e = new El(t); e.ownerDocument = document; return e; }, getElementById: id => root.querySelectorAll("#" + id)[0] || null, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s), addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, listeners };
  const el = (tag, attrs, parent) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === "hidden") e.hidden = !!v; else e.setAttribute(k, v); }); if (parent) parent.appendChild(e); return e; };
  return { document, body, el, errors, console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} } };
}

module.exports = function casesPrpC1Grid(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const rd = f => fs.readFileSync(sk(f), "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const TPL = "templates/work/dashboard.html", H = rd(TPL), FSRC = rd("system/scripts/features.js"), SLOTS = JSON.parse(rd("verify/slots.json"));
  const body = (text, id) => { const m = new RegExp(`/\\* slot ${id} begin \\*/([\\s\\S]*?)/\\* slot ${id} end \\*/`).exec(text); return m ? m[1] : null; };
  const S06 = body(H, "s06"), S18 = body(H, "s18"), S91 = body(FSRC, "s91");
  const MAIN = [...H.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).sort((a, b) => b.length - a.length)[0];
  const BLOCK = (h => h.slice(h.indexOf("/* displays:begin"), h.indexOf("/* displays:end */") + "/* displays:end */".length))(H);
  const visible = s => String(s).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
  const FIX = n => JSON.parse(rd(`verify/prp/c1-grid/${n}.plan.json`)), TRACK = JSON.parse(rd("verify/fixtures/tracking.plan.json"));

  /* a top-level definition of the template's script, by name: its first line and the lines indented under it, const and let made var */
  const def = n => { const L = MAIN.split("\n"), re = new RegExp(`^(?:const|let|var|function)\\s+${n.replace(/\$/g, "\\$")}\\b`), i = L.findIndex(l => re.test(l)); if (i < 0) throw new Error("the template no longer defines " + n);
    const out = [L[i]]; for (let j = i + 1; j < L.length && /^\s+\S/.test(L[j]); j++) out.push(L[j]); return out.join("\n").replace(/^(?:const|let) /, "var "); };
  const NAMES = ["esc", "codeOnly", "plural", "STATES", "STAMP_RE", "LANDED_STATES", "STEP_ORDER", "STMT_STATES", "stmtsRaw", "stmtOk", "stmtsOf", "statementOutcome", "pill", "badge", "storedState", "stagedState", "stateOf", "verdictOf", "leftForLater",
    "rowActive", "STG_PILL", "stgState", "stgList", "okStamp", "countLabel", "GROUP_ORDER", "grouped", "TLV_ORDER", "TLV", "TLV_SEG", "tlOf", "TRES", "resOf", "testsOf", "testKey", "testItems", "simpleName"];
  const STEP_LINE = (/^\s*STEP=WIP\.step\|\|"";.*$/m.exec(MAIN) || [""])[0], OWN_LINE = (/^\s*ownStep=.*$/m.exec(MAIN) || [""])[0];
  const derive = `function rederive(P){ PLAN=P; ROWS=PLAN.rows||[]; WIP=PLAN.wip||{}; TRACKING=PLAN.kind==="tracking"; CURRENT=Array.isArray(WIP.current)?WIP.current:[]; ${STEP_LINE.trim()} ${OWN_LINE.trim()} }`;
  const STUBS = `var rich=s=>codeOnly(s); var refAt=(r,l)=>'<a href="'+esc(r)+'">'+esc(l||r)+'</a>'; var when=v=>esc(v); var paint=()=>{}; var sysKey=()=>""; var whereOf=r=>esc(r.system||""); var stmtsHtml=()=>"<ol></ol>";
    var CALLS={select:[],test:null,go:null}; var INSPECTED=null; function inspectTest(tk){ CALLS.test=tk; } function goRow(id){ CALLS.go=id; }
    var PLAN={}, ROWS=[], WIP={}, TRACKING=false, CURRENT=[], STEP="", NOT_STARTED=false, HALTED=false, PAUSED=false, LANDED=false, STOPPED=false, ownStep="";`;
  const defsText = () => NAMES.map(def).join("\n");

  /* the display alone: the template's definitions, stand-ins for the displays block, the slot's script */
  const alone = plan => { const D = makeDom(), ctx = vm.createContext({ document: D.document, console: D.console, window: {} });
    vm.runInContext(`${STUBS}\n${defsText()}\n${derive}\nvar SHOWN=[]; var REG=[]; function addDisplay(d){ REG.push(d); return true; } function selectKey(k,from){ CALLS.select.push([k,from]); } function displayError(e){ console.error(e); }\nrederive(${js(plan)});\n${S18}`, ctx);
    return { D, ctx, d: vm.runInContext("REG[0]", ctx) }; };
  const drawn = (x, plan) => { if (plan) vm.runInContext(`rederive(${js(plan)})`, x.ctx); const el = x.D.el("div", { id: "slot-s18" }, x.D.body); x.d.draw(el); return el.innerHTML; };
  const count = (s, re) => (s.match(re) || []).length;

  guard("each Row against the implementation stages: the slots, the probe, the classes and the words", c => {
    c.push(["slots s06 and s18 (the issue board template) and s91 (features.js) are filled, and slots.json gives them to this display's job with its Tab", !!(S06 && S06.trim() && S18 && S18.trim() && S91 && S91.trim()) && ["s06", "s18", "s91"].every(id => (SLOTS.slots.find(s => s.id === id) || {}).owner === "c1-grid") && (SLOTS.slots.find(s => s.id === "s18") || {}).tab === "T-1"]);
    c.push(["the display registers itself in its Tab's host, slot-s18, which DISPLAY_TABS gives T-1 (As built's fourth sub-Tab, or under the Timeline Tile)", /const ID="rows-by-stage", HOST="slot-s18";/.test(S18) && /addDisplay\(\{id:ID,host:HOST,has:\(\)=>!TRACKING,draw,inspect:inspectKey,/.test(S18) && (t => !!t && t.sub === "built" && t.hosts.includes("slot-s18"))(JSON.parse(/^const DISPLAY_TABS=(\[.*\]);$/m.exec(H)[1]).find(t => t.key === "T-1"))]);
    c.push(["it writes no Tab label and names no element by an undecided term (TAB_LABELS untouched, no ⟦T-n⟧ in its text)", !/TAB_LABELS|⟦T-\d⟧/.test(S18 + S06)]);
    c.push(["its choices in the inspector are Buttons, never a dead href=\"#\" link (check.js fails a board that holds one)", !/href="#"/.test(S18) && /<button type="button" class="rows-by-stage-button" data-rows-by-stage-pick=/.test(S18)]);
    c.push(["it draws through the stage list's own marks (stgState(), STG_PILL) and the template's FullPulse and Ring (col-fullpulse, held)", /stgState\(x\)/.test(S18) && /STG_PILL\[k\]/.test(S18) && /" col-fullpulse"/.test(S18) && /" held"/.test(S18)]);
    c.push(["no retired word in what it shows (\"glow\" in any case; \"subtab\", \"sub-tab\", \"SubTab\" for a sub-Tab)", !/glow/i.test(visible(S18 + S06 + S91)) && !/\bsub-tab\b|\bsubtab\b|SubTab/.test(visible(S18 + S06 + S91))]);
    const lede = (/<p class="lede">([^<]*)<\/p>/.exec(S18) || [])[1] || "";
    c.push(["its lede is one short line (at most 130 characters) and uses decided terms", !!lede && lede.length <= 130 && /Row/.test(lede) && /stage/.test(lede), `${lede.length}: ${lede}`]);
    const TR = require(sk("system/scripts/termrefs.js")), G = TR.loadGlossary(SKILL);
    c.push(["its classes each carry a type word or none the vocabularies name (termrefs.js classRefs() finds none of them)", !!G && !TR.classRefs(`<style>${S06}</style><script>${S18}</script>`, G).length, G ? js(TR.classRefs(`<style>${S06}</style><script>${S18}</script>`, G)) : "the glossary was not found"]);
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "rows-by-stage");
    c.push(["features.js: the probe, wave B's since (PRP_SINCE.B until the join sets it), the plan boards, a reason for every other type", !!f && /since: PRP_SINCE\.B/.test(S91) && js(f.types) === js(["plan-board"]) && js(Object.keys(f.notFor).sort()) === js(["supersystem", "system", "work-board"])]);
    const miss = h => F.probe(h, "plan-board").some(m => m.id === "rows-by-stage");
    const emptied = H.replace(/(\/\* slot s18 begin \*\/)[\s\S]*?(\/\* slot s18 end \*\/)/, "$1\n$2");
    c.push(["the probe passes the template, a board drawn before the displays block, and one drawn while slot s18 stood empty", !miss(H) && !miss("<html><head></head><body></body></html>") && !miss(emptied)]);
    c.push(["the probe fails a board whose slot s18 lost the stage list's marks, or whose CSS lost the phone list", miss(H.replace("const markOf=x=>{ const k=stgState(x);", "const markOf=x=>{ const k=x.state;")) && miss(H.replace("@media (max-width:640px){.rows-by-stage-frame{display:none}.rows-by-stage-list{display:block}}", ""))]);
  });

  guard("each Row against the implementation stages: what it draws, run against the template's own definitions", c => {
    const live = FIX("live-implementation"), x = alone(live);
    c.push(["the display is registered once, with its id, its host, has(), draw(), inspect() and its inspector default", !!x.d && x.d.id === "rows-by-stage" && x.d.host === "slot-s18" && typeof x.d.inspect === "function" && /Click a Cell, a Row or a stage head/.test(x.d.idle || "") && !x.D.errors.length, x.D.errors.join("; ")]);
    const h = drawn(x), S = live.wip.stages, R = live.rows;
    c.push(["a table with the grid role: a stage head per stage in order (its id, its kind), then As built", count(h, /<th scope="col" class="stage-head/g) === S.length && /<table role="grid"/.test(h) && S.every((s, i) => h.indexOf(`data-stage="${s.id}" data-r="0" data-c="${i + 1}"`) > 0) && /<span class="stage-kind">check<\/span>/.test(h) && /class="row-end-head">As built</.test(h)]);
    c.push(["a Row per Row, grouped (Code, Tests, Documents, Release, Left for later), each with its swatch and name", count(h, /<th scope="row" class="row-label"/g) === R.length && h.indexOf(">Code<small>") < h.indexOf(">Tests<small>") && h.indexOf(">Tests<small>") < h.indexOf(">Documents<small>")]);
    const cell = (row, st) => (new RegExp(`<td class="stage-cell[^"]*" data-sel-key="cell:${row}/${st}"[^>]*>(.*?)</td>`).exec(h) || [])[1];
    const tdCls = (row, st) => (new RegExp(`<td class="(stage-cell[^"]*)" data-sel-key="cell:${row}/${st}"`).exec(h) || [])[1] || "";
    c.push(["each Cell the stage list's mark: a finished work stage ✓ ink, a check ✕ red failed and ✓ green passed, the stage at work ▶ accent, a stage to come dashed", /cell-box ink"[^>]*>✓</.test(cell("validity-rule", "S1")) && /cell-box critical"[^>]*>✕</.test(cell("validity-rule", "S2")) && /cell-box good"[^>]*>✓</.test(cell("validity-rule", "S4")) && /cell-box accent"[^>]*>▶</.test(cell("routing", "S5")) && /cell-box neutral dashed"[^>]*>…</.test(cell("tests", "S6"))]);
    c.push(["a Cell is empty where its stage does not touch the Row", cell("validity-rule", "S5") === "" && cell("public-kdoc", "S1") === ""]);
    c.push(["the column of the stage at work carries col-fullpulse, head and Cells; no other column does", / class="stage-head col-fullpulse" data-sel-key="stage:S5"/.test(h) && R.every(r => tdCls(r.id, "S5") === "stage-cell col-fullpulse") && count(h, /col-fullpulse/g) === R.length + 1 && !/ held"/.test(h)]);
    const multi = R.filter(r => S.filter(s => s.rows.includes(r.id)).length > 1).length, leave = new Set(R.filter(r => r.verdict && r.verdict.kind === "leave").map(r => r.id));
    const none = R.filter(r => !S.some(s => s.rows.includes(r.id)) && !leave.has(r.id));
    c.push(["at a Row's end its as-built Pill and how many stages touch it", /data-sel-key="row:validity-rule"[\s\S]*?<td class="row-end"><span class="verdict-pill good"><i aria-hidden="true">✓<\/i>as planned<\/span> <span class="count-label"><b>4<\/b> stages<\/span><\/td>/.test(h) && /data-sel-key="row:routing"[\s\S]*?<td class="row-end"><span class="verdict-pill accent">[\s\S]*?<b>3<\/b> stages/.test(h)]);
    c.push(["a Row to be built that no stage names says \"no stage\" in words, never dashed; a Row left for later says so, never \"no stage\"", none.length > 0 && count(h, /<td class="row-end"><span class="stage-none-label">no stage<\/span>/g) === none.length && leave.size > 0 && count(h, /<span class="row-left-label">left for later<\/span><\/td>/g) === leave.size && !/stage-none-label[^"]*dashed/.test(h), `${none.map(r => r.id)} · ${[...leave]}`]);
    c.push(["over it: stages × Rows, the Rows built across two stages or more, the Rows to be built that no stage names", h.includes(`<b>${S.length}</b> stages × <b>${R.length}</b> Rows`) && h.includes(`<b>${multi}</b> Rows built across two stages or more`) && h.includes(`<b>${none.length}</b> Row${none.length === 1 ? "" : "s"} to be built that no stage names`)]);
    const stop0 = (/<(?:td|th) [^>]*tabindex="0"[^>]*>/.exec(h) || [""])[0];
    c.push(["one Tab stop: a single tabindex=\"0\" among the table's items, on the first Row's first Cell", count(h, /tabindex="0"/g) === 1 && count(h, /tabindex="-1"/g) === S.length + R.length * (S.length + 1) - 1 && new RegExp(`data-sel-key="cell:${R[0].id}/S1"`).test(stop0), stop0.slice(0, 90)]);
    c.push(["each stage's column a <col> carrying its key, so a chosen stage tints its column", S.every(s => h.includes(`<col data-sel-key="stage:${s.id}">`))]);
    c.push(["the phone list: one line per Row, its stages as numbered Chips, the stage at work in its FullPulse, \"no stage\" where none names it", count(h, /<li data-sel-key="row:/g) === R.length && /<button type="button" class="stage-chip fullpulse" data-sel-key="cell:routing\/S5"[^>]*><b>S5<\/b>/.test(h) && /<button type="button" class="row-label-button" data-pick="row" data-row="public-kdoc">[\s\S]*?<div class="stage-chips"><span class="stage-none-label">no stage<\/span>/.test(h)]);
    const lg = (/<div class="legend">([\s\S]*)<\/div><\/div>$/.exec(h) || [])[1] || "";
    c.push(["its Legend: each mark drawn, the column in a FullPulse, the empty Cell, each as-built Pill, the count, \"no stage\", left for later, the choice and the keys", ["a work stage finished", "a check stage that passed", "a check stage that failed", "the stage at work now", "dashed: a stage to come", "a stage's column in a FullPulse", "an empty Cell", "how many stages touch the Row", "a Row to be built that no stage names", "left for later", "ringed in ink", "Enter or Space"].every(w => lg.includes(w)) && !/not finished when the run ended/.test(lg), lg.slice(0, 200)]);
    /* the run waits on you; the run ended */
    const hp = drawn(x, FIX("paused"));
    c.push(["while the run waits on you the column at work is the Ring alone (held), no FullPulse, and the Legend says it", !/col-fullpulse/.test(hp) && / class="stage-head held" data-sel-key="stage:S5"/.test(hp) && /<i class="hold colk"><\/i>/.test(hp) && /paused while the run waits on you/.test(hp) && /class="stage-chip held"/.test(hp)]);
    const hl = drawn(x, FIX("landed"));
    c.push(["a landed board: every mark finished, nothing in a FullPulse, no mark dashed", !/col-fullpulse|fullpulse"| held"|cell-box [^"]*dashed/.test(hl) && count(hl, /cell-box (?:ink|good|critical)"/g) > 0]);
    const hc = drawn(x, FIX("cancelled"));
    c.push(["a cancelled run: the stage at work and those to come dashed as not finished when the run ended, nothing in a FullPulse", !/col-fullpulse|fullpulse"/.test(hc) && /not finished when the run ended/.test(hc) && !/a stage to come/.test(hc) && !/the stage at work now/.test(hc)]);
    /* no stage */
    const hb = drawn(x, FIX("before-branch"));
    c.push(["before the branch is cut: the lede and one line, dashed, the stages arriving with the plan's stage table, and its Legend; no table", /arrive with the plan's stage table when the branch is cut/.test(hb) && !/<table/.test(hb) && count(hb, /<p /g) === 2 && /class="rows-by-stage-none pend"/.test(hb) && /<div class="legend"><span><i class="pln"><\/i>dashed: nothing recorded yet<\/span><\/div>/.test(hb) && !/Click a Cell/.test(hb)]);
    const hn = drawn(x, FIX("landed-no-stages"));
    c.push(["a landed board with no stage recorded: one line saying why, a box, and its Legend; no table", /No implementation stage is recorded on this board/.test(hn) && !/<table/.test(hn) && /class="rows-by-stage-none"/.test(hn) && /<i class="tbox"><\/i>box: nothing recorded/.test(hn)]);
    const cn = Object.assign(JSON.parse(JSON.stringify(FIX("before-branch"))), { status: "abandoned" }); cn.wip.step = "cancelled";
    c.push(["a run cancelled before its branch was cut: one line saying so", /ended before its branch was cut/.test(drawn(x, cn))]);
    const lv = JSON.parse(JSON.stringify(live)); lv.wip.stages = [];
    c.push(["a live run past the branch with no stage yet: one line saying they come with its stage reports", /reach the board with its stage reports/.test(drawn(x, lv))]);
    const xt = alone(TRACK), ht = drawn(xt);
    c.push(["a tracking board: has() is false and it draws nothing", xt.d.has() === false && ht === "" && x.d.has() === true]);
    /* the inspector */
    vm.runInContext(`rederive(${js(live)})`, x.ctx);
    const ri = x.d.inspect("row:validity-rule"), si = x.d.inspect("stage:S2"), ci = x.d.inspect(["cell:validity-rule/S2", "row:validity-rule", "stage:S2"]), cu = x.d.inspect(["cell:public-kdoc/S1", "row:public-kdoc", "stage:S1"]), cw = x.d.inspect("cell:routing/S5");
    c.push(["a Row's entry: its as-built Pill and summary, its stages with their marks, its test classes by test set, a link to its Cells on Design", /ROW · AGAINST THE STAGES/.test(ri) && /as planned/.test(ri) && /parseHandshake/.test(ri) && /Its stages · 4/.test(ri) && count(ri, /data-rows-by-stage-pick="stage"/g) === 4 && /Test classes · 1/.test(ri) && /component: <a href="#tests" data-rows-by-stage-test="[^"]*HandshakeParseTest"><code>HandshakeParseTest<\/code><\/a>/.test(ri) && /data-rows-by-stage-go="validity-rule"/.test(ri)]);
    c.push(["a Row no stage names says so in its entry", /No stage names this Row: it is to be built/.test(x.d.inspect("row:public-kdoc"))]);
    c.push(["a stage's entry: its kind, its mark, its brief and its report, its times, the Rows it touched each with its Pill", /STAGE S2 · CHECK/.test(si) && /a check stage that failed/.test(si) && /The component tests of the parse, run/.test(si) && /At its end<\/dt><dd>Two cases failed/.test(si) && /started 2026-10-26T09:10:00Z · finished 2026-10-26T09:30:00Z/.test(si) && /Touched 1 Row/.test(si) && /data-rows-by-stage-pick="row" data-row="validity-rule"/.test(si)]);
    c.push(["a stage's entry links its section of the plan", /In the plan<\/dt><dd><a href="plan\.md#s1--the-sealed-outcome">plan\.md · S1<\/a>/.test(x.d.inspect("stage:S1"))]);
    c.push(["a Cell's entry: what the stage did to the Row, the stage's facts, the Row with its Pill; a Cell its stage does not touch says so; the stage at work says it works now", /CELL · STAGE S2 AND ITS ROW/.test(ci) && /a check, covered this Row and failed/.test(ci) && /At its end/.test(ci) && /does not touch this Row/.test(cu) && !/At its end/.test(cu) && /is working on this Row now/.test(cw)]);
    c.push(["an entry whose Row or stage is gone is empty, so the inspector falls back to its default", x.d.inspect("row:nope") === "" && x.d.inspect("stage:S99") === "" && x.d.inspect("cell:nope/S1") === "" && x.d.inspect("cell:bad") === "" && x.d.inspect("day:2026-10-26") === ""]);
    /* choosing and the keys */
    const el = x.D.el("div", { id: "host-keys" }, x.D.body); x.d.draw(el); x.d.draw(el);
    c.push(["the host listens once for clicks and keys, however often it is drawn", (el.listeners.click || []).length === 1 && (el.listeners.keydown || []).length === 1]);
    const mk = (tag, a) => x.D.el(tag, a, el), items = [];
    items.push(mk("th", { "data-pick": "stage", "data-stage": "S1", "data-r": "0", "data-c": "1", tabindex: "-1" }), mk("th", { "data-pick": "stage", "data-stage": "S2", "data-r": "0", "data-c": "2", tabindex: "-1" }));
    items.push(mk("th", { "data-pick": "row", "data-row": "a", "data-r": "1", "data-c": "0", tabindex: "-1" }), mk("td", { "data-pick": "cell", "data-row": "a", "data-stage": "S1", "data-r": "1", "data-c": "1", tabindex: "0" }), mk("td", { "data-pick": "cell", "data-row": "a", "data-stage": "S2", "data-r": "1", "data-c": "2", tabindex: "-1" }));
    items.push(mk("th", { "data-pick": "row", "data-row": "b", "data-r": "2", "data-c": "0", tabindex: "-1" }), mk("td", { "data-pick": "cell", "data-row": "b", "data-stage": "S1", "data-r": "2", "data-c": "1", tabindex: "-1" }), mk("td", { "data-pick": "cell", "data-row": "b", "data-stage": "S2", "data-r": "2", "data-c": "2", tabindex: "-1" }));
    const key = (t, k, ctrl) => { let prevented = false; (el.listeners.keydown || []).forEach(f => f({ key: k, target: t, ctrlKey: !!ctrl, preventDefault() { prevented = true; } })); return prevented; };
    const at = () => items.filter(i => i.getAttribute("tabindex") === "0");
    const sel0 = x.ctx.CALLS.select.length; (el.listeners.click || []).forEach(f => f({ target: items[4] }));
    const last = () => x.ctx.CALLS.select[x.ctx.CALLS.select.length - 1];
    c.push(["a click on a Cell chooses its own key with its Row's and its stage's, as this display", x.ctx.CALLS.select.length === sel0 + 1 && js(last()) === js([["cell:a/S2", "row:a", "stage:S2"], "rows-by-stage"])]);
    (el.listeners.click || []).forEach(f => f({ target: items[2] })); const r1 = last(); (el.listeners.click || []).forEach(f => f({ target: items[1] })); const s1 = last();
    c.push(["a click on a Row label chooses \"row:<id>\", on a stage head \"stage:<id>\"", js(r1) === js(["row:a", "rows-by-stage"]) && js(s1) === js(["stage:S2", "rows-by-stage"])]);
    key(items[3], "ArrowRight");
    c.push(["ArrowRight moves the one Tab stop to the next Cell and focuses it", at().length === 1 && at()[0] === items[4] && items[4].focused > 0]);
    key(items[4], "ArrowDown"); const down = at()[0]; key(down, "Home"); const home = at()[0]; key(home, "End"); const endk = at()[0];
    c.push(["ArrowDown moves down a column; Home to the Row's label; End to its last Cell", down === items[7] && home === items[5] && endk === items[7]]);
    key(items[5], "ArrowUp"); const up = at()[0]; key(items[3], "ArrowUp"); const toHead = at()[0];
    c.push(["ArrowUp from a Row label skips the head row, which has no label; from a Cell it reaches its stage head", up === items[2] && toHead === items[0]]);
    key(items[0], "End", true); const ce = at()[0]; key(ce, "Home", true); const ch = at()[0];
    c.push(["Ctrl+End and Ctrl+Home reach the last and the first item", ce === items[7] && ch === items[0]]);
    const n0 = x.ctx.CALLS.select.length, pe = key(items[6], "Enter"), ps = key(items[6], " "), other = key(items[6], "a");
    c.push(["Enter and Space choose the item; another key is left alone", x.ctx.CALLS.select.length === n0 + 2 && pe && ps && !other && js(last()) === js([["cell:b/S1", "row:b", "stage:S1"], "rows-by-stage"])]);
    vm.runInContext(`rederive(${js(live)})`, x.ctx); const gone = drawn(x);
    const real = mk("td", { "data-pick": "cell", "data-row": "routing", "data-stage": "S4", "data-r": "3", "data-c": "4", tabindex: "-1" }); (el.listeners.click || []).forEach(f => f({ target: real })); const kept = drawn(x);
    const stop = s => (/<(?:td|th) [^>]*tabindex="0"[^>]*>/.exec(s) || [""])[0];
    c.push(["after a redraw the Tab stop stays on the item last chosen or moved to; once that item is gone, on the first Row's first Cell", count(kept, /tabindex="0"/g) === 1 && /data-sel-key="cell:routing\/S4"/.test(stop(kept)) && count(gone, /tabindex="0"/g) === 1 && new RegExp(`data-sel-key="cell:${R[0].id}/S1"`).test(stop(gone)), `${stop(kept).slice(0, 90)} | ${stop(gone).slice(0, 90)}`]);
    /* the inspector's links */
    const ins = x.D.el("div", { id: "insp-body" }, x.D.body), link = (a) => { const e = x.D.el("a", a, ins); let p = false; (x.D.document.listeners.click || []).forEach(f => f({ target: e, button: 0, preventDefault() { p = true; } })); return p; };
    const n1 = x.ctx.CALLS.select.length, pr = link({ "data-rows-by-stage-pick": "row", "data-row": "routing" }), ps2 = link({ "data-rows-by-stage-pick": "stage", "data-stage": "S4" }), pt = link({ "data-rows-by-stage-test": "added:webtools-udp::X" }), pg = link({ "data-rows-by-stage-go": "routing" });
    c.push(["the inspector's links: a Row or a stage chosen, a test class opened in its own entry, the Row opened on Design", pr && ps2 && pt && pg && x.ctx.CALLS.select.length === n1 + 2 && js(x.ctx.CALLS.select.slice(-2)) === js([["row:routing", "rows-by-stage"], ["stage:S4", "rows-by-stage"]]) && x.ctx.CALLS.test === "added:webtools-udp::X" && x.ctx.CALLS.go === "routing" && x.ctx.INSPECTED && x.ctx.INSPECTED.k === "test"]);
  });

  guard("each Row against the implementation stages inside the displays block: its Tab, its host, its choice across a live redraw", c => {
    const T1 = JSON.parse(/^const DISPLAY_TABS=(\[.*\]);$/m.exec(H)[1]).find(t => t.key === "T-1");
    const glue = (tabs, labels) => `var TAB_LABELS=${js(labels)}; var DISPLAY_TABS=${js(tabs)}; var DISPLAY_HOSTS=[]; var SHOWN=[]; function inspect(h){ SHOWN.push(h); } function displayInspected(id,key){ INSPECTED={k:"display",id,key}; } function displayTabWired(){}`;
    const inBlock = (plan, tabs, labels, lay) => { const D = makeDom(); if (lay) lay(D); const ctx = vm.createContext({ document: D.document, console: D.console, window: {} });
      vm.runInContext(`${STUBS}\n${defsText()}\n${derive}\nrederive(${js(plan)});\n${BLOCK}\n${glue(tabs, labels)}\n${S18}\naddDisplayPlaces();`, ctx); return { D, ctx }; };
    const built = D => { const l = D.el("div", { id: "built-tabs", role: "tablist" }, D.body); ["t-built-final", "t-who", "t-impact"].forEach(id => D.el("button", { class: "stab", role: "tab", id, "aria-controls": id.replace("t-", "p-") }, l)); const p = D.el("section", { id: "p-built" }, D.body); ["p-built-final", "p-who", "p-impact"].forEach(id => D.el("div", { id, class: "bsub" }, p));
      const st = D.el("section", { id: "p-steps" }, D.body); D.el("div", { id: "tl-stack" }, st); D.el("div", { id: "timeline-key", class: "legend" }, st); };
    const live = FIX("live-implementation");
    const a = inBlock(live, [T1], { "T-1": "Grid" }, built), ad = a.D.document, btn = ad.getElementById("t-t1"), pan = ad.getElementById("p-t1");
    c.push(["with a decided label, on an issue board: As built's sub-Tab after Consequences, its panel after Consequences', holding the display's host", !!btn && btn.parentNode === ad.getElementById("built-tabs") && ad.getElementById("t-impact").nextSibling === btn && !!pan && ad.getElementById("p-impact").nextSibling === pan && !!ad.getElementById("slot-s18") && ad.getElementById("slot-s18").parentNode === pan && !a.D.errors.length, a.D.errors.join("; ")]);
    c.push(["displayIdle() gives the sub-Tab the display's inspector default", vm.runInContext(`const D0={}; displayIdle(D0); /Click a Cell, a Row or a stage head/.test(D0.t1||"")`, a.ctx)]);
    const t = inBlock(TRACK, [T1], { "T-1": "Grid" }, built);
    c.push(["on a tracking board no sub-Tab is added (the display has nothing to draw)", !t.D.document.getElementById("t-t1")]);
    const u = inBlock(live, [T1], { "T-1": null }, built);
    c.push(["with its label undecided (null) no sub-Tab is added", !u.D.document.getElementById("t-t1")]);
    const tl = inBlock(live, [Object.assign({}, T1, { home: "timeline" })], { "T-1": null }, built), td = tl.D.document;
    c.push(["with the Tab's home set to the Timeline Tab: its host under the Timeline Tile, before its Legend, the inspector kept beside it; no sub-Tab", !td.getElementById("t-t1") && td.getElementById("slot-s18").parentNode === td.getElementById("p-steps") && vm.runInContext("DISPLAY_IN_STEPS===true", tl.ctx)]);
    const tt = inBlock(TRACK, [Object.assign({}, T1, { home: "timeline" })], { "T-1": null }, built);
    c.push(["on a tracking board with that home the Timeline keeps its own width (nothing to draw there)", vm.runInContext("DISPLAY_IN_STEPS===false", tt.ctx)]);
    /* the choice, through the block's own selectKey() and markSelection(), across a live redraw */
    const host = ad.getElementById("slot-s18");
    vm.runInContext("drawDisplays(true);", a.ctx); const hidden = host.innerHTML;
    pan.hidden = false; vm.runInContext("drawDisplays();", a.ctx);
    c.push(["not drawn while its sub-Tab is hidden; drawn once it is shown (draw-on-show)", hidden === "" && /class="rows-by-stage"/.test(host.innerHTML)]);
    const lay = () => { const tr = a.D.el("tr", { "data-sel-key": "row:validity-rule" }, host), td2 = a.D.el("td", { "data-sel-key": "cell:validity-rule/S2" }, tr), th = a.D.el("th", { "data-sel-key": "stage:S2" }, host), other = a.D.el("td", { "data-sel-key": "cell:routing/S2" }, host); return { tr, td2, th, other }; };
    let e1 = lay(); vm.runInContext(`selectKey(["cell:validity-rule/S2","row:validity-rule","stage:S2"],"rows-by-stage")`, a.ctx);
    c.push(["a Cell chosen marks its Cell, its Row and its stage, and no other Cell; its entry opens in the inspector", e1.tr.classList.contains("sel") && e1.td2.classList.contains("sel") && e1.th.classList.contains("sel") && !e1.other.classList.contains("sel") && vm.runInContext(`/CELL · STAGE S2 AND ITS ROW/.test(SHOWN[SHOWN.length-1])&&INSPECTED.id==="rows-by-stage"`, a.ctx)]);
    const next = JSON.parse(JSON.stringify(live)); next.wip.stages[1].report = "Two cases failed, both fixed by S3."; next.wip.updated = "2026-10-26T11:00:00Z";
    vm.runInContext(`rederive(${js(next)}); drawDisplays(true);`, a.ctx); e1 = lay(); vm.runInContext("drawDisplays();", a.ctx); vm.runInContext("SHOWN.length=0; reselect();", a.ctx);
    c.push(["after a live redraw the choice is marked again and its entry opens again, read from the new data", e1.tr.classList.contains("sel") && e1.td2.classList.contains("sel") && vm.runInContext(`SHOWN.length===1&&/both fixed by S3/.test(SHOWN[0])`, a.ctx)]);
    const gone = JSON.parse(JSON.stringify(live)); gone.rows = gone.rows.filter(r => r.id !== "validity-rule"); gone.wip.stages.forEach(s => { s.rows = s.rows.filter(id => id !== "validity-rule"); });
    vm.runInContext(`rederive(${js(gone)}); drawDisplays(true); SHOWN.length=0;`, a.ctx);
    c.push(["once its Row is gone the entry is not opened again (the inspector's default stands)", vm.runInContext("reselect()===false&&SHOWN.length===0", a.ctx)]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
