// The cases of the public surface's Tab on the system and supersystem boards (the display build's s1-view; system/RULES.md §3; state.json
// "surface", verify/fixtures/prp-contracts/state.surface.json), run by verify-templates.js (it passes its helpers in), or on its own with no
// browser: node verify/cases-prp-s1-view.js. The slot bodies in both templates, the same script but its first line, the CSS scoped to the host;
// the feature probe; and the display run against a stand-in for the page on WebTools' data from the prototypes (verify/prp/s1-view/): the Tab
// only where the data holds a surface and never on the repository state board, the two tiers as the code states them ("? not marked",
// "? not stated", closed), the seams with their implementations, the members they are passed to and the members a subclass overrides, the
// fold of nested leaves past three, the counts as filters, every declaration one Row, the colour of the component that holds a type, the
// parts by name, the inspector quoting the tier sentence with its file:line, the reference's root linked only where the registry has one, a
// malformed surface drawn without an error. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpS1View(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const tpl = name => { const t = ((X && X.targets) || []).find(x => x.name === name); return t ? t.path : sk(name); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const SYS = rd(tpl("templates/state/system.html")), SUP = rd(tpl("templates/state/supersystem.html"));
  const slot = (h, id) => { const b = `/* slot ${id} begin */`, e = `/* slot ${id} end */`, i = h.indexOf(b), j = h.indexOf(e); return i < 0 || j < i ? null : h.slice(i + b.length, j); };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return h.slice(a, b + "/* displays:end */".length); };
  const FX = f => JSON.parse(rd(sk("verify/prp/s1-view/" + f)));

  /* ---------- a stand-in for the page: the hosts, the inspector, the globals a state board's script defines ---------- */
  function page(kind, state, opts) {
    opts = opts || {};
    const els = {}, mkEl = id => { const e = { id, innerHTML: "", attrs: {}, listeners: {}, parentElement: null, hidden: false,
      getAttribute: k => k in e.attrs ? e.attrs[k] : null, setAttribute: (k, v) => { e.attrs[k] = String(v); }, hasAttribute: k => k in e.attrs, addEventListener: (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); },
      querySelectorAll: () => [], querySelector: () => null, classList: { toggle() {}, contains: () => false }, focus() {} }; els[id] = e; return e; };
    const host = mkEl(kind === "system" ? "slot-s55" : "slot-s64"), ib = mkEl("insp-body"); if (opts.structure !== false) mkEl("t-structure");
    const document = { getElementById: id => els[id] || null, querySelectorAll: () => [], querySelector: () => null, createElement: () => mkEl("x") };
    const shown = [], calls = [];
    const ctx = { document, console: { error() {}, log() {} }, window: {}, STATE: state, REPO: "https://github.com/SpartanLaboratories/WebTools",
      MODEL: opts.model || { sides: { server: "common code", client: "the JVM side", wire: "shared" }, structure: { nodes: [] } },
      inspect: h => shown.push(h), show: id => calls.push(["show", id]), selectNode: id => calls.push(["selectNode", id]) };
    if (kind === "supersystem") { ctx.REG = opts.reg || FX("registry.json"); const order = ctx.REG.systems.map(s => s.slug); ctx.sysColour = s => order.includes(s) ? "var(--sys-1)" : "var(--muted)";
      ctx.sysKey = (slugs, cls) => `<span><i class="${cls}" style="--c:var(--sys-1)"></i>webtools-http</span>`; }
    vm.createContext(ctx);
    vm.runInContext(block(kind === "system" ? SYS : SUP) + "\nfunction displayInspected(id,key){}\nfunction displayTabWired(T,btn){}\n" + slot(kind === "system" ? SYS : SUP, kind === "system" ? "s55" : "s64"), ctx);
    const D = vm.runInContext(`DISPLAYS.find(d=>d.id==="surface")`, ctx);
    return { ctx, D, host, ib, shown, calls, A: D && D.api, run: s => vm.runInContext(s, ctx) };
  }
  const st = (slug, surface) => ({ slug, version: null, asIs: { ref: "master", sha: "5f221ce", date: "2026-11-05" }, ...(surface === undefined ? {} : { surface }) });
  const el = attrs => ({ getAttribute: k => k in attrs ? attrs[k] : null, tagName: "G" });

  guard("the public surface's slots: both templates, one script, the CSS scoped to its host, the feature probe", c => {
    const a = slot(SYS, "s55"), b = slot(SUP, "s64"), ca = slot(SYS, "s51"), cb = slot(SUP, "s59");
    c.push(["the script's slots are filled, the same text but the line naming the board's kind and host", !!a && !!b && /\S/.test(a) && a.replace(/const KIND="system", ID="surface", HOST="slot-s55";/, "X") === b.replace(/const KIND="supersystem", ID="surface", HOST="slot-s64";/, "X")]);
    c.push(["the script is one function of its own (nothing it names reaches the other slots' scripts)", /^\s*\/\*[\s\S]*?\*\/\s*\(function\(\)\{\n"use strict";/.test(a) && /\n\}\)\(\);\s*$/.test(a)]);
    const rules = s => s.split("\n").filter(l => /\{/.test(l) && !/^\s*@media|^\s*\/\*|^\s{2,}\S.*\*\/$/.test(l) && /^\s*[^\s@}]/.test(l));
    c.push(["every CSS rule is scoped to its host, the inspector's aside", [[ca, "slot-s55"], [cb, "slot-s64"]].every(([s, h]) => rules(s).length > 20 && rules(s).every(l => l.trim().split("{")[0].split(/,(?![^()]*\))/).every(x => x.startsWith("#" + h + " ") || x.startsWith(".inspector ")))), rules(ca).filter(l => !/^\s*(#slot-s55 |\.inspector )/.test(l)).slice(0, 2).join(" | ")]);
    c.push(["the CSS is the same in both but its host, and holds no literal colour (the board's tokens only)", ca.replace(/slot-s55/g, "H") === cb.replace(/slot-s64/g, "H") && !/#[0-9a-f]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/i.test(ca.replace(/#slot-s\d+/g, ""))]);
    c.push(["a tier Badge is never coloured: its rules use the inks only, never the Row's colour or a status token", ca.split("\n").filter(l => /tier-badge|tier-text/.test(l)).every(l => !/--sc|--good|--warning|--serious|--critical|--server|--client|--wire|--sys-/.test(l))]);
    c.push(["every role=button it draws has its tabindex on the same line", a.split("\n").filter(l => /role="button"/.test(l)).every(l => /tabindex/.test(l)) && a.split("\n").some(l => /role="button"/.test(l))]);
    c.push(["its ledes are one short line (130 characters at most)", [/LEDE=KIND==="supersystem"\?"([^"]*)":"([^"]*)"/.exec(a)].every(m => m && m[1].length <= 130 && m[2].length <= 130)]);
    c.push(["it names no Tab label of its own: the renderer adds the Tab from the labels block (T-6)", !/TAB_LABELS|⟦T-6⟧/.test(a) && /"T-6"/.test(SYS.match(/^const DISPLAY_TABS=.*$/m)[0]) && /slot-s55/.test(SYS.match(/^const DISPLAY_TABS=.*$/m)[0])]);
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "surface-display");
    c.push(["the feature probe: the state boards only, each other type with its reason; its step the wave's (wave-S until the join sets the number)", !!f && js(f.types) === js(["system", "supersystem"]) && !!f.notFor["plan-board"] && !!f.notFor["work-board"] && (f.since === "wave-S" || /^\d+$/.test(String(f.since))), js(f && f.since)]);
    const probe = (h, k) => F.probe(h, k).filter(m => m.id === "surface-display");
    c.push(["…passes on both templates", !probe(SYS, "system").length && !probe(SUP, "supersystem").length, js(probe(SYS, "system"))]);
    const empty = SYS.replace(slot(SYS, "s55"), "\n");
    c.push(["…fails a board whose slot is there but empty", probe(empty, "system").length === 1, js(probe(empty, "system"))]);
    const old = rd(sk("system/examples/webtools-udp/index.html"));
    c.push(["…passes a board drawn before the displays block (it catches up at its next re-render)", !/\/\* displays:begin/.test(old) && !probe(old, "system").length]);
    const noHook = empty.split('hook("structure-inspector"').join('hook("x"');
    c.push(["…passes a board drawn before the component map's hook, its slot empty", !probe(noHook, "system").length]);
  });

  guard("the Tab is added only where the data holds a surface, and never on the repository state board", c => {
    const B = FX("surface-budget.json").surface;
    c.push(["a system board with a surface: something to draw", page("system", st("webtools-http-budget", B)).D.has() === true]);
    c.push(["no surface: nothing to draw, so no Tab", page("system", st("webtools-http-budget")).D.has() === false]);
    c.push(["a surface with no declaration: no Tab", page("system", st("x", { types: [], functions: [] })).D.has() === false]);
    c.push(["a malformed surface (an array, a string for its types): no Tab, no error", page("system", st("x", [])).D.has() === false && page("system", st("x", { types: "x" })).D.has() === false]);
    const H = FX("surface-http.json").surface;
    c.push(["a supersystem board with a surface: something to draw", page("supersystem", st("webtools-http", H)).D.has() === true]);
    c.push(["the repository state board (its registry entry of kind repo): nothing, its module table draws from the block", page("supersystem", st("webtools", H)).D.has() === false]);
    c.push(["a board the registry does not name: nothing", page("supersystem", st("nobody", H)).D.has() === false]);
    const p = page("system", st("x", { types: [null, 5, "y", { name: "Lone", kind: "class", mods: "", tier: null }], functions: [{}] }));
    let ok = true; try { p.D.draw(p.host); } catch (e) { ok = e.message; }
    c.push(["entries that are not declarations are left out; one declaration with nothing else draws", ok === true && /surface-row/.test(p.host.innerHTML) && (p.host.innerHTML.match(/class="surface-row"/g) || []).length === 1, String(ok)]);
    const q = page("system", st("x")); q.D.draw(q.host);
    c.push(["drawn with no surface, the host stays empty", q.host.innerHTML === ""]);
  });

  guard("the two tiers: only what the code states, never coloured", c => {
    const p = page("system", st("webtools-http-budget", FX("surface-budget.json").surface)), M = p.A.model(), R = n => M.rows.find(r => r.t.name === n && !r.fn);
    c.push(["Experimental (implement) whose sentence calls passing it Stable Core: call · Stable Core, implement · Experimental", R("BudgetObserver").call === "Stable Core" && R("BudgetObserver").ext === "Experimental" && R("BudgetObserver").extLabel === "implement"]);
    c.push(["Experimental (implement) whose sentence says nothing of calling: call · ? not stated", R("BudgetStore").call === "? not stated" && R("BudgetStore").ext === "Experimental"]);
    c.push(["an abstract class gated to subclass: subclass · Experimental", R("BudgetEvent").extLabel === "subclass" && R("BudgetEvent").ext === "Experimental" && R("BudgetEvent").gated]);
    c.push(["a final class, an object: their second tier is closed", R("WindowedCallBudget").ext === "closed" && R("RetryAfter").ext === "closed" && R("WindowedCallBudget").call === "Stable Core"]);
    const u = page("system", st("webtools-udp", FX("surface-udp.json").surface)).A.model(), U = n => u.rows.find(r => r.t.name === n && !r.fn);
    c.push(["no tier sentence: ? not marked, never Stable Core by default", U("Connection").call === "? not marked" && U("Connection").ext === "? not marked" && U("MultiConnectionUDPServer").ext === "? not marked"]);
    c.push(["sealed and enum: closed, whatever their tier", U("Admission").ext === "closed" && U("DeliveryMode").ext === "closed" && U("DeliveryMode").call === "Stable Core"]);
    c.push(["a top-level function among the types with no tier: \"? not marked\" to call, nothing to extend; it is not counted as a type", u.rows.some(r => !r.listed && r.fn && r.t.name === "resolveLocalAddress" && r.call === "? not marked" && r.ext === null) && u.rows.filter(r => r.t.name === "resolveLocalAddress").length === 1]);
    const lone = page("system", st("x", { types: [{ name: "A", kind: "class", mods: "", tier: "Stable Core", tierFrom: "sentence", set: "main" }], functions: [{ name: "f", kind: "fun", file: "x/F.kt", line: 3, inDump: null }] })).A.model();
    c.push(["a function the surface lists only among its functions: no tier drawn, \"—\"", lone.rows.some(r => r.listed && r.t.name === "f" && r.call === null && r.ext === null)]);
    const T = p.A.tiers;
    c.push(["Supported Extension read from its marker where no sentence states a tier; a sentence wins over it", T({ name: "S", kind: "interface", mods: "", tier: null, supportedExtension: true }).ext === "Supported Extension" && T({ name: "S", kind: "interface", mods: "", tier: "Stable Core", supportedExtension: true }).ext === "Stable Core"]);
    p.D.draw(p.host); const h = p.host.innerHTML;
    const cards = [...h.matchAll(/<g class="seam-card"[^>]*>[\s\S]*?<rect class="seam-card-box" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*\/>([\s\S]*?)(?=<text class="gap-label"|<text class="none-label"|<g class="(?:impl|plug|hook|fold)-chip")/g)];
    const fitIn = m => { const [cx, cy, cw, ch] = m.slice(1, 5).map(Number), bs = [...m[5].matchAll(/<g class="tier-badge[^"]*"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(x => x.slice(1, 5).map(Number));
      const mk = /<text class="marker-label" x="[\d.]+" y="([\d.]+)"/.exec(m[5]);
      return bs.length === 2 && bs.every(([x, y, w, hh]) => x >= cx && x + w <= cx + cw && y >= cy && y + hh <= cy + ch) && !(bs[0][1] === bs[1][1] && bs[0][0] + bs[0][2] > bs[1][0]) && (!mk || (Number(mk[1]) > Math.max(...bs.map(b => b[1] + b[3])) && Number(mk[1]) <= cy + ch)); };
    c.push(["each seam's two tier Badges and its marker inside its Card, never over each other (a second line where they do not fit on one)", cards.length === 6 && cards.every(fitIn), cards.filter(m => !fitIn(m)).map(m => m[0].slice(0, 120)).join(" | ")]);
    c.push(["the seam's Card carries its two tier Badges, neutral",/class="tier-badge"><rect[^>]*\/><text[^>]*>call · Stable Core<\/text>/.test(h) && /implement · Experimental/.test(h) && /class="tier-badge nm"><rect[^>]*\/><text[^>]*>call · \? not stated/.test(h)]);
  });

  guard("the seams: implementations, where each is passed, the members a subclass overrides, the fold past three", c => {
    const p = page("system", st("webtools-http-budget", FX("surface-budget.json").surface)), M = p.A.model(), bands = p.A.bandsOf(M);
    c.push(["one Row per seam: the six of the budget, every one gated", js(bands.map(b => b.r.t.name).sort()) === js(["BudgetEvent", "BudgetObserver", "BudgetStore", "CallBudget", "Permit", "RateSignalsReader"]) && bands.every(b => b.r.gated), js(bands.map(b => b.r.t.name))]);
    const ev = bands.find(b => b.r.t.name === "BudgetEvent");
    c.push(["seven nested leaves fold into one Chip", ev.left.length === 1 && ev.left[0].fold === ev.r.key && /7 nested leaves/.test(ev.left[0].label)]);
    p.D.draw(p.host); let h = p.host.innerHTML;
    c.push(["implementations point into the seam with hollow heads, the members it is passed to with filled ones", /class="impl-arrow"[^>]*marker-end="url\(#surface-tri-system\)"/.test(h) && /class="plug-arrow"[^>]*marker-end="url\(#surface-arr-system\)"/.test(h) && /<marker id="surface-tri-system"[^>]*><path[^>]*fill="var\(--surface\)"/.test(h) && /<marker id="surface-arr-system"[^>]*><path[^>]*fill="var\(--rel\)"/.test(h)]);
    c.push(["the fold Chip is a Button with its state (aria-expanded)", /<g class="fold-chip" data-sel-key="fold:t:BudgetEvent" data-fold="t:BudgetEvent" aria-expanded="false" tabindex="0" role="button"/.test(h)]);
    p.A.act(el({ "data-fold": "t:BudgetEvent" }), true); h = p.host.innerHTML;
    c.push(["unfolded: each leaf its Chip, the last Chip folds them again; the leaves chosen in the inspector", (h.match(/data-sel-key="t:BudgetEvent\.[A-Za-z]+"|data-sel-key="i:t:BudgetEvent#BudgetEvent\.[A-Za-z]+"/g) || []).length === 7 && /fold the nested leaves/.test(h) && /aria-expanded="true"/.test(h) && /NESTED LEAVES/.test(p.shown[p.shown.length - 1] || "") && p.run("SELECTION.key") === "fold:t:BudgetEvent"]);
    c.push(["a supplied implementation read from the source and a test fixture say so", ev && bands.find(b => b.r.t.name === "BudgetObserver").left.some(i => i.label === "RecordingBudgetObserver" && i.sub === "test fixture")]);
    c.push(["each Chip opens what it names: an implementation on the board opens its Row", bands.find(b => b.r.t.name === "BudgetStore").left.some(i => i.label === "InMemoryBudgetStore" && i.key === "t:InMemoryBudgetStore")]);
    const u = page("system", st("webtools-udp", FX("surface-udp.json").surface)); u.D.draw(u.host); const uh = u.host.innerHTML;
    c.push(["an abstract class: the members a subclass overrides, dot-ended", /class="hook-chip" data-sel-key="hk:t:MultiConnectionUDPServer#onClientConnect"/.test(uh) && /class="hook-arrow"[^>]*marker-end="url\(#surface-dot-system\)"/.test(uh) && /a member a subclass overrides/.test(uh)]);
    c.push(["a seam no member takes says so", /no public member takes it|no member in the dump takes it/.test(uh)]);
    c.push(["no seam of its own: said in one line, the table still drawn", (() => { const q = page("system", st("x", { types: [{ name: "Only", kind: "class", mods: "", tier: "Stable Core", inDump: true }] })); q.D.draw(q.host); return /No seam of its own: every public type is closed to extension\./.test(q.host.innerHTML) && /class="surface-row"/.test(q.host.innerHTML); })()]);
    c.push(["under 760 px the same seams stacked as Cards", /<div class="seam-stack"><div class="seam-card" data-sel-key="t:/.test(h) && (h.match(/<div class="seam-card"/g) || []).length === 6 && (h.match(/<div class="seam-card outside"/g) || []).length === 1]);
  });

  guard("the counts, each a filter; every public declaration, one Row each", c => {
    const p = page("system", st("webtools-http-budget", FX("surface-budget.json").surface)), M = p.A.model(); p.D.draw(p.host); let h = p.host.innerHTML;
    c.push(["the counts: all, seams, gated, in the dump, source only; a tier sentence on n of N; the dump's file and lines; explicit-API mode", /data-filter="all" aria-pressed="true"><b>25<\/b> public declarations/.test(h) && /data-filter="seams" aria-pressed="false"><b>6<\/b> seams/.test(h) && /data-filter="gated"[^>]*><b>6<\/b>/.test(h) && /data-filter="dump"[^>]*><b>23<\/b>/.test(h) && /data-filter="source"[^>]*><b>2<\/b>/.test(h) && /a tier sentence on <b>25<\/b> of 25/.test(h) && /ABI dump <code>webtools-http\.api<\/code> · <b>892<\/b> lines/.test(h) && /explicit-API mode on/.test(h), (h.match(/<div class="filter-chips"[\s\S]*?<\/div>/) || [""])[0].slice(0, 400)]);
    c.push(["one Row per declaration, grouped, each a focus stop that opens it", (h.match(/class="surface-row"/g) || []).length === M.rows.length && /<tr class="group-row"><td colspan="7">Seams: implement or subclass · 6<\/td><\/tr>/.test(h) && /Test fixtures · 2/.test(h) && /Top-level functions and properties · 4/.test(h) && /<tr class="surface-row" data-sel-key="t:BudgetStore" tabindex="0"/.test(h)]);
    c.push(["the dump column: in the dump, source only (the fixtures)", /data-sel-key="t:FakeBudgetStore"[^]*?class="dump-cell">source only/.test(h) && /data-sel-key="t:BudgetStore"[^]*?class="dump-cell">✓ in the dump/.test(h)]);
    p.A.act(el({ "data-filter": "seams" })); h = p.host.innerHTML;
    c.push(["a count pressed filters: only its Rows show, the other seams' Rows fade, the Chip pressed", p.A.filter === "seams" && /data-filter="seams" aria-pressed="true"/.test(h) && /data-sel-key="t:WindowedCallBudget" tabindex="0" hidden/.test(h) && !/data-sel-key="t:BudgetStore" tabindex="0" hidden/.test(h)]);
    p.run(`selectKey("t:BudgetStore","surface")`); p.A.act(el({ "data-filter": "gated" }));
    c.push(["the selection is kept across a redraw", p.run("SELECTION.key") === "t:BudgetStore" && /data-sel-key="t:BudgetStore"/.test(p.host.innerHTML)]);
    p.A.act(el({ "data-filter": "gated" }));
    c.push(["pressed again, it lets go: every Row shows", p.A.filter === "all" && !/ hidden style/.test(p.host.innerHTML)]);
    const u = page("system", st("webtools-udp", FX("surface-udp.json").surface)); u.D.draw(u.host); const uh = u.host.innerHTML;
    c.push(["no ABI dump: said as a gap, the column \"not checked\", explicit-API mode off said", /class="fact-label gap-label">not checked: no ABI dump/.test(uh) && /class="dump-cell">not checked/.test(uh) && !/class="dump-cell">✓/.test(uh) && /explicit-API mode off: public by default/.test(uh) && !/data-filter="dump"/.test(uh)]);
    c.push(["tiers not marked: a count and its filter, and the Legend says what it means", /data-filter="unmarked"/.test(uh) && /<span class="tier-badge nm">\? not marked<\/span> no tier stated in the code: never Stable Core by default/.test(uh)]);
  });

  guard("colour: the component that holds a type on the component map; on a supersystem board the part's, told apart by name", c => {
    const model = { sides: { server: "common code", client: "the JVM side", wire: "shared" }, structure: { nodes: [
      { id: "budget", side: "server", vis: "pub", container: true, x: 0, y: 0, w: 900, h: 400, t: "WindowedCallBudget", d: { files: ["WindowedCallBudget.kt", "BudgetStore.kt"] } },
      { id: "store", side: "client", vis: "pub", x: 10, y: 10, w: 200, h: 50, t: "BudgetStore", d: { files: ["BudgetStore.kt"] } },
      { id: "obs", side: "wire", vis: "pub", x: 10, y: 80, w: 200, h: 50, t: "BudgetObserver · RecordingBudgetObserver", d: { files: [] } }] } };
    const p = page("system", st("webtools-http-budget", FX("surface-budget.json").surface), { model }), M = p.A.model(), R = n => M.rows.find(r => r.t.name === n && !r.fn);
    c.push(["by its file, the smallest component that lists it", R("BudgetStore").col.c === "var(--client)" && R("WindowedCallBudget").col.c === "var(--server)"]);
    c.push(["else by the component's title", R("BudgetObserver").col.c === "var(--wire)"]);
    c.push(["on no component: neutral, and the Legend says so", R("Lane").col.c === "var(--muted)" && (p.D.draw(p.host), /grey: on no component of the component map/.test(p.host.innerHTML))]);
    c.push(["the Legend names each side by the board's own words", /--c:var\(--client\)"><\/i>the JVM side: the component that holds it/.test(p.host.innerHTML)]);
    c.push(["a Row carries its colour as its left edge (--sc), the tier Cells none", /<tr class="surface-row" data-sel-key="t:BudgetStore" tabindex="0" style="--sc:var\(--client\)">/.test(p.host.innerHTML)]);
    const s = page("supersystem", st("webtools-http", FX("surface-http.json").surface)); s.D.draw(s.host); const h = s.host.innerHTML;
    c.push(["supersystem: the seams by part in registry order, each part named", /class="part-label"[^>]*>webtools-http common core · /.test(h) && /class="part-label"[^>]*>call budget · 6 seams/.test(h) && h.indexOf("webtools-http common core · ") < h.indexOf("call budget · 6 seams")]);
    c.push(["supersystem: the table has each type's part, by name", /<th>Part<\/th>/.test(h) && /<td data-l="part">call budget<\/td>/.test(h) && /colspan="8"/.test(h)]);
    c.push(["supersystem: a member of another part says where", /in call facades|in webtools-http common core|in call budget/.test(h)]);
    c.push(["supersystem: the Legend says the parts share a colour and are told apart by name", /its parts share their supersystem's colour: each is named on its seam's Card and in its Row/.test(h)]);
  });

  guard("the inspector: the tier sentence with its file:line, the component map, the reference's root", c => {
    const model = { sides: { server: "common code" }, structure: { nodes: [{ id: "obs", side: "server", vis: "pub", x: 0, y: 0, w: 10, h: 10, t: "BudgetObserver", d: { files: ["BudgetObserver.kt"] } }] } };
    const p = page("system", st("webtools-http-budget", FX("surface-budget.json").surface), { model }), M = p.A.model();
    const i = p.A.inspectKey(M, "t:BudgetObserver");
    c.push(["the tier sentence quoted, its markup drawn, with its file:line at the stamp", /<blockquote class="tier-quote"><b>Experimental \(implement\)\.<\/b> Implementing needs <code>@OptIn\(ExperimentalForInheritanceWebToolsApi::class\)<\/code>/.test(i) && /href="https:\/\/github\.com\/SpartanLaboratories\/WebTools\/blob\/5f221ce\/webtools-http\/src\/commonMain\/kotlin\/com\/spartanlabs\/webtools\/http\/BudgetObserver\.kt#L6"[^>]*>BudgetObserver\.kt:6<\/a>/.test(i), i.slice(0, 300)]);
    c.push(["the marker, the dump's members, the implementations with where each was read, where it is passed, what is not checked", /ExperimentalForInheritanceWebToolsApi<\/code> · to extend it/.test(i) && /yes · 4 members · 1 nested/.test(i) && /RecordingBudgetObserver<\/code> · test fixture <small>\(the source\)<\/small>/.test(i) && /WindowedCallBudget\.Builder\.setObserver/.test(i) && /The ABI dump does not record the opt-in gate/.test(i)]);
    c.push(["a Button shows it on the component map, which the inspector's click opens", /data-surface-node="obs">Show on the component map/.test(i) && (p.ib.listeners.click || []).length === 1 && (p.ib.listeners.click[0]({ target: { closest: () => el({ "data-surface-node": "obs" }) } }), JSON.stringify(p.calls) === JSON.stringify([["show", "t-structure"], ["selectNode", "obs"]]))]);
    c.push(["a member opens its seam and its owner; a nested leaf its seam", /MEMBER · WHERE A SEAM IS PASSED/.test(p.A.inspectKey(M, "m:WindowedCallBudget.Builder.setObserver")) && /Takes<\/dt><dd><code>BudgetObserver<\/code>/.test(p.A.inspectKey(M, "m:WindowedCallBudget.Builder.setObserver")) && /SUPPLIED IMPLEMENTATION/.test(p.A.inspectKey(M, "i:t:BudgetEvent#BudgetEvent.Granted"))]);
    const u = page("system", st("webtools-udp", FX("surface-udp.json").surface)), UM = u.A.model(), ui = u.A.inspectKey(UM, "t:Connection");
    c.push(["no tier sentence: said, never Stable Core, with where it is declared", /No tier stated in the code: shown “\? not marked”, never Stable Core by default\./.test(ui) && /Declared at <a[^>]*>Connection\.kt:\d+<\/a>/.test(ui) && /no ABI dump: not checked/.test(ui)]);
    c.push(["a member a subclass overrides, with its line", /A MEMBER A SUBCLASS OVERRIDES/.test(u.A.inspectKey(UM, "hk:t:MultiConnectionUDPServer#onClientConnect")) && /MultiConnectionUDPServer\.kt:369/.test(u.A.inspectKey(UM, "hk:t:MultiConnectionUDPServer#onClientConnect"))]);
    c.push(["an unknown key: nothing, so the inspector keeps what it shows", p.A.inspectKey(M, "t:Nope") === "" && p.A.inspectKey(M, "zz") === ""]);
    c.push(["the Tab's own default text before anything is chosen", /Click a seam, a Chip or a Row/.test(p.D.idle)]);
    p.D.draw(p.host);
    c.push(["a system board embeds no registry: no link to the reference", p.A.referenceSite() === null && !/reference-chip/.test(p.host.innerHTML)]);
    const reg = FX("registry.json"); reg.systems.find(s => s.kind === "repo").referenceSite = "https://reference.example.org/webtools/";
    const s = page("supersystem", st("webtools-http", FX("surface-http.json").surface), { reg }); s.D.draw(s.host);
    c.push(["a supersystem board: one link to the reference's root the registry records", (s.host.innerHTML.match(/class="reference-chip" href="https:\/\/reference\.example\.org\/webtools\/"/g) || []).length === 1]);
    const bad = FX("registry.json"); bad.systems.find(x => x.kind === "repo").referenceSite = "http://reference.example.org/webtools";
    const s2 = page("supersystem", st("webtools-http", FX("surface-http.json").surface), { reg: bad }); s2.D.draw(s2.host);
    c.push(["…and none for a root that is not an https URL ending in \"/\"", !/reference-chip/.test(s2.host.innerHTML)]);
    const si = s.A.inspectKey(s.A.model(), "t:BudgetObserver");
    c.push(["supersystem: the part named and linked to its board", /<dt>Part<\/dt><dd><a href="webtools-http-budget\/index\.html">call budget<\/a>/.test(si)]);
  });
  guard("the contract's examples: the seams of other systems, tiers read from a marker, the reference path and root, the error form, the component map's entry", c => {
    const C = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.surface.json")));
    const p = page("system", st("webtools-http-budget", C.example)); let ok = true; try { p.D.draw(p.host); } catch (e) { ok = e.message; }
    const h = p.host.innerHTML;
    c.push(["the contract's example draws without an error; its function counted once, among the functions, not the types", ok === true && p.D.has() && /<b>5<\/b> public declarations/.test(h) && /4 types · 1 top-level function or property/.test(h), String(ok)]);
    c.push(["the seams of other systems its members take: a group after its own, a grey Card owned elsewhere, the member that takes it", /class="part-label"[^>]*>Seams of other systems that its members take · 1</.test(h) && /<g class="seam-card outside" data-sel-key="x:webtools-http-core\/WallClock"[^>]*style="--sc:var\(--muted\)"/.test(h) && />owned by webtools-http-core</.test(h) && /data-sel-key="m:WindowedCallBudget\.Builder\.setWallClock"/.test(h) && /takes 1 seam of other systems/.test(h) && /grey Card: a seam of another system/.test(h)]);
    const xi = p.A.inspectKey(p.A.model(), "x:webtools-http-core/WallClock");
    c.push(["…its entry: its two tiers from its sentence, its owner, the members here that take it", /A SEAM OF ANOTHER SYSTEM · WEBTOOLS-HTTP-CORE/.test(xi) && /call · Stable Core/.test(xi) && /implement · Experimental/.test(xi) && /WindowedCallBudget\.Builder\.setWallClock<\/code> <small>\(its signature in the ABI dump\)/.test(xi) && /Takes<\/dt><dd>[^<]*<code>WallClock<\/code>/.test(p.A.inspectKey(p.A.model(), "m:WindowedCallBudget.Builder.setWallClock"))]);
    c.push(["…on both board types: the supersystem board draws the group too", (() => { const s = page("supersystem", st("webtools-http", C.example)); s.D.draw(s.host); return /Seams of other systems that its members take · 1/.test(s.host.innerHTML) && /· of webtools-http-core|· of /.test(s.host.innerHTML); })()]);
    c.push(["the reference column: each type's page path, as text, broken at its slashes", /<th>Reference<\/th>/.test(h) && /class="ref-cell"><code>webtools-http\/<wbr>com\.spartanlabs\.webtools\.http\/<wbr>-budget-event\/<wbr>index\.html<\/code>/.test(h) && !/href="[^"]*-budget-event/.test(h)]);
    const m = page("system", st("example-markers", FX("surface-markers.json").surface)), MM = m.A.model(), R = n => MM.rows.find(r => r.t.name === n); m.D.draw(m.host); const mh = m.host.innerHTML;
    c.push(["a system board links the reference's root from the surface, once; the inspector names the page relative to it", (mh.match(/class="reference-chip" href="https:\/\/reference\.example\.org\/example\/"/g) || []).length === 1 && /Reference page<\/dt><dd><code>example\/org\.example\.markers\/-plugin\/index\.html<\/code>[\s\S]*the API reference ↗/.test(m.A.inspectKey(MM, "t:Plugin"))]);
    c.push(["an opt-in marker: every use Experimental, read from the marker", R("Plugin").call === "Experimental" && R("Plugin").ext === "Experimental" && /<b>Experimental<\/b>, read from its opt-in marker <code>ExperimentalExampleApi<\/code>: no KDoc sentence states it/.test(m.A.inspectKey(MM, "t:Plugin"))]);
    c.push(["a subclass gate: subclassing Experimental, calling not stated", R("Handler").call === "? not stated" && R("Handler").ext === "Experimental" && /read from its subclass gate @SubclassOptInRequired <code>ExperimentalForInheritanceExampleApi<\/code>/.test(m.A.inspectKey(MM, "t:Handler"))]);
    c.push(["@SupportedExtension: implementing Supported Extension, calling not stated", R("Codec").call === "? not stated" && R("Codec").ext === "Supported Extension" && /read from its marker @SupportedExtension/.test(m.A.inspectKey(MM, "t:Codec"))]);
    c.push(["a tier read from a marker is counted apart, marked in its Cell, and said in the Legend", /a tier sentence on <b>0<\/b> of 4/.test(mh) && /a tier read from a marker on <b>3<\/b>/.test(mh) && /title="read from its opt-in marker">Experimental<sup>\*<\/sup>/.test(mh) && /a tier read from a marker the code carries/.test(mh)]);
    const E1 = page("system", st("webtools-http-budget", FX("surface-error.json").surface)); E1.D.draw(E1.host); const eh = E1.host.innerHTML;
    c.push(["the error form: the Tab shown, one line saying what was not recorded and why, a Legend for it, nothing else", E1.D.has() === true && /<p class="surface-error">not recorded at 5f221ce: git could not read the commit<\/p>/.test(eh) && /class="legend"/.test(eh) && !/surface-row|seam-card|filter-chip/.test(eh) && E1.D.inspect("t:Anything") === ""]);
    c.push(["…and on a supersystem board, but not on the repository state board", (() => { const s = page("supersystem", st("webtools-http", FX("surface-error.json").surface)); return s.D.has() === true && page("supersystem", st("webtools", FX("surface-error.json").surface)).D.has() === false; })()]);
    const model = { sides: { server: "common code" }, structure: { nodes: [{ id: "budget", side: "server", vis: "pub", x: 0, y: 0, w: 900, h: 400, container: true, t: "WindowedCallBudget", d: { files: ["WindowedCallBudget.kt", "BudgetObserver.kt"] } }, { id: "none", side: "server", x: 0, y: 0, w: 10, h: 10, t: "Nothing", d: { files: [] } }] } };
    const q = page("system", st("webtools-http-budget", FX("surface-budget.json").surface), { model }); q.ctx.document.getElementById("t-structure"); const tab = { id: "t-t6" }; q.run("");
    const els = q.ctx.document; const gid = els.getElementById; els.getElementById = id => id === "t-t6" ? tab : gid(id);
    const nodes = q.run("MODEL.structure.nodes"), entry = q.run("hook")("structure-inspector", nodes[0]), none = q.run("hook")("structure-inspector", nodes[1]);
    c.push(["the component map's entry (hook structure-inspector): the public types the component holds, each a Button opening it on this Tab", /<dt>Its public types<\/dt><dd>/.test(entry) && /data-surface-open="t:WindowedCallBudget">WindowedCallBudget</.test(entry) && /data-surface-open="t:BudgetObserver">BudgetObserver</.test(entry) && !/data-surface-open="fn:/.test(entry) && none === "", entry.slice(0, 300)]);
    q.calls.length = 0; q.ib.listeners.click[0]({ target: { closest: () => el({ "data-surface-open": "t:BudgetObserver" }) } });
    c.push(["…its Button shows this Tab and opens the type's entry", JSON.stringify(q.calls[0]) === JSON.stringify(["show", "t-t6"]) && q.run("SELECTION.key") === "t:BudgetObserver" && /BudgetObserver/.test(q.shown[q.shown.length - 1] || "")]);
    c.push(["a list of keys chosen elsewhere: the entry of the first", /TYPE · INTERFACE/.test(q.D.inspect(["t:BudgetObserver", "t:BudgetStore"]))]);
    const nt = page("system", st("webtools-http-budget", FX("surface-budget.json").surface), { model });
    c.push(["…and none while this Tab is not on the board", nt.run("hook")("structure-inspector", nt.run("MODEL.structure.nodes")[0]) === ""]);
  });

  guard("shared with the other display of the Tab: the default text only where it draws, the selection keys exposed", c => {
    const H = FX("surface-http.json").surface;
    c.push(["its default text in the inspector where it draws (a system board, a supersystem board, the error form)", /Click a seam/.test(page("system", st("webtools-http-budget", FX("surface-budget.json").surface)).D.idle) && /Click a seam/.test(page("supersystem", st("webtools-http", H)).D.idle) && /Click a seam/.test(page("system", st("x", FX("surface-error.json").surface)).D.idle)]);
    c.push(["none where it draws nothing: the repository state board, a board with no surface", page("supersystem", st("webtools", H)).D.idle === "" && page("system", st("x")).D.idle === "" && page("supersystem", st("nobody", H)).D.idle === ""]);
    const s = page("supersystem", st("webtools-http", H)), K = s.A.key, M = s.A.model(); s.D.draw(s.host); const h = s.host.innerHTML;
    const drawn = k => h.includes(`data-sel-key="${k}"`);
    c.push(["api.key(\"type\", name, system): the key its Rows and seam Cards carry", K("type", "BudgetObserver", "webtools-http-budget") === "t:BudgetObserver" && drawn(K("type", "BudgetObserver", "webtools-http-budget")) && K("type", "BudgetObserver") === "t:BudgetObserver" && M.rows.filter(r => !r.fn).every(r => K("type", r.t.name, r.t.system) === r.key)]);
    const two = page("system", st("x", { types: [{ name: "Same", kind: "class", mods: "", system: "a", set: "main", tier: null }, { name: "Same", kind: "interface", mods: "", system: "b", set: "main", tier: null }] }));
    c.push(["…\"t:<system>/<name>\" where two systems of the board hold the name", two.A.key("type", "Same", "a") === "t:a/Same" && two.A.key("type", "Same", "b") === "t:b/Same" && two.A.model().rows.every(r => r.key === two.A.key("type", r.t.name, r.t.system))]);
    const b = page("system", st("webtools-http-budget", FX("surface-budget.json").surface)); b.D.draw(b.host); const bh = b.host.innerHTML;
    c.push(["api.key(\"taken\", name, system) and api.key(\"member\", name): the keys of another system's seam and of a member Chip, as drawn", b.A.key("taken", "WallClock", "webtools-http-core") === "x:webtools-http-core/WallClock" && bh.includes(`data-sel-key="${b.A.key("taken", "WallClock", "webtools-http-core")}"`) && bh.includes(`data-sel-key="${b.A.key("member", "WindowedCallBudget.Builder.setWallClock")}"`)]);
    c.push(["any other kind, or no name: null", K("part", "x") === null && K("type", "") === null && K("member", null) === null]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
