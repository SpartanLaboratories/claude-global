// The cases of the public surface rolled up on the supersystem and repository state boards (the display build's s2-rollups; system/RULES.md §3;
// state.json "surface", verify/fixtures/prp-contracts/state.surface.json; on the repository state board also "consumers" and "figures" in their
// repository form), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-s2-rollups.js.
// The slot bodies (the CSS scoped to its host, one script of its own); the feature probe; and the display run against a stand-in for the page on
// WebTools' data from the prototypes (verify/prp/s2-rollups/): on a supersystem board one Row per part in registry order, its types counted by
// kind apart from its functions, a part with no declaration "no public surface", never a zero, the seams passed between parts as Arrows weighted
// by the members that take them (seams only), the keys a part or an Arrow marks in the seams and the table beside it (that display's own,
// asked of its api.key: run from its slot once filled, a stand-in of its documented forms before; absent, nothing of it marked); on the repository state
// board one Row per published module with its audience, the registry's version and the Maven Central latest it records ("not read" otherwise),
// its explicit-API mode and ABI dump, the repositories found using it (a private one counted, never named) and the scan's time base; the error
// form; a malformed block drawn without an error. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpS2Rollups(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const tpl = name => { const t = ((X && X.targets) || []).find(x => x.name === name); return t ? t.path : sk(name); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const SUP = rd(tpl("templates/state/supersystem.html"));
  const slot = (h, id) => { const b = `/* slot ${id} begin */`, e = `/* slot ${id} end */`, i = h.indexOf(b), j = h.indexOf(e); return i < 0 || j < i ? null : h.slice(i + b.length, j); };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return h.slice(a, b + "/* displays:end */".length); };
  const FX = f => JSON.parse(rd(sk("verify/prp/s2-rollups/" + f)));
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------- a stand-in for the page: the host, the inspector, the globals a supersystem board's script defines ---------- */
  const VIS = [{ k: "public", g: "↗", l: "public", s: 4, desc: "consumed by another organization" }, { k: "internal-org", g: "◇", l: "internal · org", s: 2, desc: "consumed only by other repositories of this organization" }, { k: "internal-repo", g: "⌂", l: "internal · repo", s: 1, desc: "consumed only inside this repository" }, { k: "unset", g: "?", l: "visibility not set", s: 0, desc: "its visibility is not recorded yet" }];
  /* the seams' and declarations' display beside it (slot s64, its own job's): run from the template where its slot is filled; where it stands
     empty (this job's copy before the join), a stand-in giving the keys as its api.key() is documented to: key("type", name, system) "t:<name>",
     "t:<system>/<name>" where two systems hold the name; key("taken", name, system) "x:<system>/<name>"; key("member", name) "m:<member>";
     anything else null */
  const S64 = slot(SUP, "s64"), WITH = !!S64 && /\S/.test(S64);
  const STUB = 'addDisplay({id:"surface",host:"slot-s64",draw(){},api:{key(kind,name,system){ if(typeof name!=="string"||!name) return null; if(kind==="member") return "m:"+name; if(kind==="taken") return "x:"+String(system==null?"":system)+"/"+name; if(kind!=="type") return null;'
    + ' const ts=((STATE||{}).surface||{}).types||[], xs=Array.isArray(ts)?ts.filter(t=>t&&t.name===name&&!["fun","val","var"].includes(t.kind)):[]; return "t:"+(system!=null&&xs.some(t=>t.system!==system)?system+"/":"")+name; }}});';
  function page(state, opts) {
    opts = opts || {};
    const surf = opts.surface || (WITH ? "real" : "stub"), beside = surf === "real" ? S64 : surf === "stub" ? STUB : surf === "none" ? "" : surf;
    const reg = opts.reg || FX("registry.json"), host = { id: "slot-s65", innerHTML: "", listeners: {}, parentElement: null, getAttribute: () => null, addEventListener: (t, f) => { (host.listeners[t] = host.listeners[t] || []).push(f); } };
    const marked = [], shown = [];
    const document = { getElementById: id => id === "slot-s65" ? host : null, querySelectorAll: sel => sel === "[data-sel-key]" ? marked : [], querySelector: () => null, createElement: () => ({}) };
    const bySlug = s => reg.systems.find(x => x.slug === s);
    const ctx = { document, console: { error() {}, log() {} }, window: {}, STATE: state, REG: reg, inspect: h => shown.push(h), VISIBILITY: VIS,
      sysColour: s => bySlug(s) ? "var(--sys-1)" : "var(--muted)", sysKey: (slugs, cls) => `<span><i class="${cls}" style="--c:var(--sys-1)"></i>key</span>`,
      visOf: s => { let x = s; while (x && !x.visibility && bySlug(x.parent) && bySlug(x.parent).kind !== "repo") x = bySlug(x.parent); return x && VIS.some(V => V.k === x.visibility) ? x.visibility : "unset"; },
      visChip: k => `<span class="vischip">${(VIS.find(V => V.k === k) || VIS[3]).l}</span>`, when: v => `<time datetime="${v}">${v}</time>`,
      MODEL: { sides: {}, structure: { nodes: [] } }, REPO: "https://github.com/" + reg.repo, show() {}, selectNode() {} };
    vm.createContext(ctx);
    vm.runInContext(block(SUP) + "\nfunction displayInspected(id,key){}\nfunction displayTabWired(T,btn){}\n" + beside + "\n" + slot(SUP, "s65"), ctx);
    const D = vm.runInContext(`DISPLAYS.find(d=>d.id==="rollup")`, ctx);
    const draw = () => { D.draw(host); return host.innerHTML; };
    /* an element the display drew, as the delegated listener sees it */
    const el = attrs => ({ getAttribute: k => k in attrs ? attrs[k] : null, tagName: "TR", closest: s => /data-sel-key/.test(s) ? el(attrs) : null });
    const click = key => (host.listeners.click || []).forEach(f => f({ target: el({ "data-sel-key": key }) }));
    return { ctx, D, host, shown, marked, draw, click, A: D && D.api, run: s => vm.runInContext(s, ctx) };
  }
  const st = (slug, extra) => Object.assign({ slug, version: null, asIs: { ref: "master", sha: "2c634f4", date: "2026-11-06" } }, extra || {});
  const http = () => FX("surface-http.json").surface, repo = () => FX("surface-repo.json").surface;
  const rowOf = (h, key) => (new RegExp(`<tr class="[^"]*" data-sel-key="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[\\s\\S]*?</tr>`).exec(h) || [""])[0];
  const T = (name, kind, mods, system, more) => Object.assign({ name, kind, mods: mods || "", system, set: "commonMain", file: `webtools-http/src/commonMain/kotlin/x/${name}.kt`, line: 3, tier: null, tierFrom: null, gate: null, inDump: true, supers: [], implementers: [], plugs: [], returnedBy: [], hooks: [] }, more || {});

  guard("the rollup's slots: the CSS scoped to its host, one script of its own, the feature probe", c => {
    const a = slot(SUP, "s65"), cs = slot(SUP, "s60");
    c.push(["both slots are filled", !!a && !!cs && /\S/.test(a) && /\S/.test(cs)]);
    c.push(["the script is one function of its own (nothing it names reaches the other slots' scripts)", /^\s*\/\*[\s\S]*?\*\/\s*\(function\(\)\{\n"use strict";/.test(a) && /\n\}\)\(\);\s*$/.test(a)]);
    const rules = s => s.split("\n").filter(l => /\{/.test(l) && !/^\s*@media|^\s*\/\*/.test(l) && /^\s*[^\s@}]/.test(l));
    c.push(["every CSS rule is scoped to its host, the inspector's aside", rules(cs).length > 20 && rules(cs).every(l => l.trim().split("{")[0].split(/,(?![^()]*\))/).every(x => x.startsWith("#slot-s65 ") || x.startsWith(".inspector "))), rules(cs).filter(l => !/^\s*(#slot-s65 |\.inspector )/.test(l)).slice(0, 2).join(" | ")]);
    c.push(["the CSS holds no literal colour (the board's tokens only)", !/#[0-9a-f]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/i.test(cs.replace(/#slot-s\d+/g, ""))]);
    const code = cs.replace(/\/\*[\s\S]*?\*\//g, "");
    c.push(["counts, tiers and the Arrows take no colour: only a Row's and a Card's edge reads --sc, no status token anywhere", !/--good|--warning|--serious|--critical/.test(code) && code.split("\n").filter(l => /--sc/.test(l)).every(l => /part-row|module-row|part-card/.test(l)) && code.split("\n").filter(l => /arrow-line|arrow-count/.test(l)).every(l => !/--sc|--sys-/.test(l)), code.split("\n").filter(l => /--sc/.test(l) && !/part-row|module-row|part-card/.test(l)).join(" | ")]);
    c.push(["every role=button it draws has its tabindex on the same line", a.split("\n").filter(l => /role="button"/.test(l)).every(l => /tabindex/.test(l)) && a.split("\n").some(l => /role="button"/.test(l))]);
    const L = /const LEDE=\{ supersystem:"([^"]*)",\s*repository:"([^"]*)" \};/.exec(a);
    c.push(["its ledes are one short line (130 characters at most)", !!L && L[1].length <= 130 && L[2].length <= 130, L ? `${L[1].length}, ${L[2].length}` : "no LEDE"]);
    const places = (SUP.match(/^const DISPLAY_TABS=.*$/m) || [""])[0];
    c.push(["it names no Tab label of its own: the renderer adds the Tab from the labels block (T-6), its host first, the seams and table's after it", !/TAB_LABELS|⟦T-6⟧/.test(a) && /"key":"T-6"[^}]*"hosts":\["slot-s65","slot-s64"\]/.test(places), places.slice(0, 160)]);
    c.push(["it writes no literal marker of another slot (its own markers only, in the template)", !/\/\* slot s\d+ (begin|end) \*\//.test(a) && !/\/\* slot s\d+ (begin|end) \*\//.test(cs)]);
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "surface-rollups");
    c.push(["the feature probe: the supersystem template only, each other type with its reason; its step the wave's (wave-S until the join sets the number)", !!f && js(f.types) === js(["supersystem"]) && !!f.notFor.system && !!f.notFor["plan-board"] && !!f.notFor["work-board"] && (f.since === "wave-S" || /^\d+$/.test(String(f.since))), js(f && f.since)]);
    const probe = h => F.probe(h, "supersystem").filter(m => m.id === "surface-rollups");
    c.push(["…passes on the template", !probe(SUP).length, js(probe(SUP))]);
    const wrong = SUP.replace(a, "\nconsole.log(1);\n");
    c.push(["…fails a board whose slot holds something else", probe(wrong).length === 1, js(probe(wrong))]);
    c.push(["…passes a board whose slot stands empty (drawn on an earlier wave's template; it draws through no hook)", !probe(SUP.replace(a, "\n")).length]);
    const old = SUP.split("/* displays:begin").join("/* display list");
    c.push(["…passes a board drawn before the displays block (it catches up at its next re-render)", !probe(old).length]);
  });

  guard("the Tab is added only where the data holds a surface; on a supersystem board the error is the seams' to say", c => {
    c.push(["a supersystem board with a surface: something to draw", page(st("webtools-http", { surface: http() })).D.has() === true]);
    c.push(["no surface: nothing to draw, so no Tab", page(st("webtools-http")).D.has() === false && page(st("webtools")).D.has() === false]);
    c.push(["the repository state board with a surface: something to draw", page(st("webtools", { surface: repo() })).D.has() === true]);
    c.push(["a board the registry does not name: nothing", page(st("nobody", { surface: http() })).D.has() === false]);
    const err = FX("surface-http.json").surface; const E1 = { computed: { sha: "2c634f4", from: null, error: "git could not read the commit" }, referenceSite: null, modules: [], types: [], functions: [], taken: [] }; void err;
    const s = page(st("webtools-http", { surface: E1 }));
    c.push(["the error form on a supersystem board: nothing here (the seams beside it say it once)", s.D.has() === false && s.draw() === ""]);
    const r = page(st("webtools", { surface: E1 })), rh = r.draw();
    c.push(["the error form on the repository state board: the Tab shown, one line saying what was not recorded and why, its Legend, nothing else", r.D.has() === true && /<p class="rollup-error">not recorded at 2c634f4: git could not read the commit<\/p>/.test(rh) && /class="legend"/.test(rh) && !/module-row/.test(rh) && r.D.inspect("module:x") === ""]);
    let ok = true; try { [[], "x", { types: "x", modules: 5 }, { types: [null, 7, "y", {}], functions: [{}], modules: [null, {}] }].forEach(v => { ["webtools-http", "webtools"].forEach(slug => { const p = page(st(slug, { surface: v })); p.D.has(); p.draw(); p.D.inspect("part:x"); }); }); } catch (e) { ok = e.message; }
    c.push(["a malformed surface (an array, a string, entries that are not declarations): no error", ok === true, String(ok)]);
    c.push(["malformed: an array or a string is no surface; a block with no declaration draws no rollup", page(st("webtools-http", { surface: [] })).D.has() === false && page(st("webtools-http", { surface: "x" })).D.has() === false && page(st("webtools-http", { surface: { types: [{}], functions: [] } })).D.has() === false]);
  });

  guard("a supersystem board: one Row per part in registry order, its types by kind apart from its functions, never a zero for no surface", c => {
    const p = page(st("webtools-http", { surface: http() })), h = p.draw(), M = p.A.supModel();
    const order = ["webtools-http-core", "webtools-http-test-fixtures", "webtools-http-url-policy", "webtools-http-transport", "webtools-http-cache", "webtools-http-budget", "webtools-http-facades"];
    c.push(["one Row per part of the registry, in its order, each a focus stop", js(M.parts.map(x => x.slug)) === js(order) && order.every((s, i) => h.indexOf(`data-sel-key="part:${s}" tabindex="0"`) >= 0 && (i === 0 || h.indexOf(`part:${order[i - 1]}"`) < h.indexOf(`part:${s}"`))), js(M.parts.map(x => x.slug))]);
    c.push(["each part told apart by its name, all in their supersystem's colour", /<td>call budget<\/td>/.test(h) && /<td>webtools-http common core<\/td>/.test(h) && (h.match(/class="part-row[^"]*"[^>]*style="--sc:var\(--sys-1\)"/g) || []).length === 7]);
    const b = rowOf(h, "part:webtools-http-budget");
    c.push(["the budget: 21 types and 4 functions apart, 6 seams all gated, none sealed, 23 of 25 in the dump with 2 source only, 25 of 25 tiers marked", /data-l="public types">21 <small>· 4 functions<\/small>/.test(b) && /data-l="seams · gated">6 · 6</.test(b) && /data-l="sealed">0</.test(b) && /data-l="in the ABI dump">23 of 25 <small>· 2 source only<\/small>/.test(b) && /data-l="tiers marked">25 of 25</.test(b), b.slice(0, 600)]);
    c.push(["…and the core seam its members take, in its Row", /data-l="takes seams of">webtools-http common core 1</.test(b)]);
    const P = M.parts.find(x => x.slug === "webtools-http-budget"), kinds = Object.fromEntries(P.st.kinds), sum = P.st.kinds.reduce((a, k) => a + k[1], 0);
    c.push(["types counted by kind, functions among them by theirs, every declaration once", sum === 25 && kinds.class + kinds.interface + (kinds.object || 0) === 21 && kinds.fun === 4, js(P.st.kinds)]);
    const f = rowOf(h, "part:webtools-http-facades");
    c.push(["a part with no declaration: \"no public surface\" across its Row, never a zero", /<td colspan="6" class="none-cell" data-l="public surface">no public surface<\/td>/.test(f) && !/>0</.test(f)]);
    c.push(["the published test fixtures: none in the dump, every one source only", /data-l="in the ABI dump">0 of 19 <small>· 19 source only<\/small>/.test(rowOf(h, "part:webtools-http-test-fixtures"))]);
    const reg = FX("registry.json"); reg.systems.find(s => s.slug === "webtools-http-facades").status = "planned"; reg.systems.find(s => s.slug === "webtools-http-transport").status = "archived";
    const q = page(st("webtools-http", { surface: http() }), { reg }), qh = q.draw();
    c.push(["a planned part: its Row dashed, \"planned: nothing built yet\", and the Legend says dashed is planned", /<tr class="part-row planned" data-sel-key="part:webtools-http-facades"/.test(qh) && /planned: nothing built yet/.test(qh) && /<i class="pln"><\/i>dashed: a planned part/.test(qh)]);
    c.push(["an archived part: faded with its tag, neutral, never dashed", /<tr class="part-row archived" data-sel-key="part:webtools-http-transport" tabindex="0" style="--sc:var\(--muted\)"><td>OkHttp transport <span class="archtag">⊟ archived<\/span>/.test(qh)]);
    const own = http(); own.types.push(T("Shared", "class", "", "webtools-http"));
    const o = page(st("webtools-http", { surface: own })), oh = o.draw();
    c.push(["the supersystem's own declarations, in no part: a Row before its parts, said so", oh.indexOf('data-sel-key="part:webtools-http"') >= 0 && oh.indexOf('data-sel-key="part:webtools-http"') < oh.indexOf('data-sel-key="part:webtools-http-core"') && /its own, in no part/.test(oh)]);
    const none = { computed: { sha: "x", from: "git" }, modules: [], types: [T("Lone", "class", "", "webtools-udp")], functions: [], taken: [] };
    const n = page(st("webtools-http", { surface: none })), nh = n.draw();
    c.push(["a declaration of a system the registry places elsewhere: its own Row after the parts, never dropped", /data-sel-key="part:webtools-udp"/.test(nh) && nh.indexOf("part:webtools-http-facades") < nh.indexOf("part:webtools-udp")]);
    c.push(["the Legend: the parts share a colour, told apart by name; no public surface; what each count counts", /its parts share their supersystem's colour: each is named in its Row and on its Card/.test(h) && /<i class="gapk">no public surface<\/i>no public declaration at the stamp/.test(h) && /public types counted apart from the top-level functions and properties/.test(h)]);
    const u = { computed: { sha: "x", from: "git" }, modules: [], types: [T("A", "interface", "", "webtools-http-core", { inDump: null }), T("B", "class", "", "webtools-http-core", { inDump: null })], functions: [], taken: [] };
    const nd = page(st("webtools-http", { surface: u })).draw();
    c.push(["no ABI dump: \"not checked: no ABI dump\" in the Row, said as a gap in the Legend", /data-l="in the ABI dump"><span class="gap-label">not checked: no ABI dump<\/span>/.test(nd) && /<i class="gapk">not checked<\/i>/.test(nd)]);
  });

  guard("the seams passed between parts: an Arrow per pair, weighted by the members that take them, seams only", c => {
    const s = http();
    s.types.push(T("UrlFetcher", "class", "", "webtools-http-facades"), T("UpstreamClient", "class", "", "webtools-http-facades"));
    const plug = (name, member, sys, where) => { const t = s.types.find(x => x.name === name && !/test/i.test(x.set)); t.plugs = (t.plugs || []).concat([{ member, system: sys, where: where || "dump" }]); };
    plug("CallBudget", "UrlFetcher.Builder.setBudget", "webtools-http-facades"); plug("CallBudget", "UpstreamClient.Builder.setBudget", "webtools-http-facades");
    plug("BudgetObserver", "UrlFetcher.Builder.setBudget", "webtools-http-facades");
    plug("WallClock", "UrlFetcher.Builder.setWallClock", "webtools-http-facades", "source");
    const nonSeam = s.types.find(x => x.system === "webtools-http-budget" && x.kind === "class" && !/abstract|open|sealed/.test(x.mods) && !/test/i.test(x.set)); nonSeam.plugs = (nonSeam.plugs || []).concat([{ member: "UrlFetcher.Builder.setSnapshot", system: "webtools-http-facades", where: "dump" }]);
    const p = page(st("webtools-http", { surface: s })), h = p.draw(), M = p.A.supModel();
    const F = k => M.flows.find(f => f.key === "flow:" + k);
    const bf = F("webtools-http-budget>webtools-http-facades"), cf = F("webtools-http-core>webtools-http-facades"), cb = F("webtools-http-core>webtools-http-budget");
    c.push(["one Arrow per pair of parts, in registry order", js(M.flows.map(f => f.key)) === js(["flow:webtools-http-core>webtools-http-budget", "flow:webtools-http-core>webtools-http-facades", "flow:webtools-http-budget>webtools-http-facades"]), js(M.flows.map(f => f.key))]);
    c.push(["a member taking two seams of one part counted once; each seam with its members", bf && bf.n === 2 && bf.seams.length === 2 && bf.seams.find(x => x.t.name === "CallBudget").members.length === 2 && bf.seams.find(x => x.t.name === "BudgetObserver").members.length === 1, bf && js({ n: bf.n, seams: bf.seams.map(x => [x.t.name, x.members.length]) })]);
    c.push(["seams only: a closed type's members are no Arrow's", !M.flows.some(f => f.seams.some(x => x.t === nonSeam)) && !/setSnapshot/.test(h)]);
    c.push(["a member read from the source counts, and the inspector says where it was read", cf && cf.n === 1 && /UrlFetcher\.Builder\.setWallClock<\/code> <small>\(the source\)/.test(p.D.inspect(cf.key)) && /setBudget<\/code> <small>\(its signature in the ABI dump\)/.test(p.D.inspect(bf.key))]);
    const arrow = k => (new RegExp(`<g class="part-arrow" data-sel-key="flow:${k.replace(">", "&gt;")}" tabindex="0" role="button"[\\s\\S]*?</g>`).exec(h) || [""])[0];
    const width = k => Number((/style="stroke-width:([\d.]+)px"/.exec(arrow(k)) || [])[1]);
    c.push(["each Arrow a Button, its number the members, its width growing with them", /<text class="arrow-count"[^>]*>2<\/text>/.test(arrow("webtools-http-budget>webtools-http-facades")) && width("webtools-http-budget>webtools-http-facades") > width("webtools-http-core>webtools-http-budget") && /marker-end="url\(#rollup-arrowhead\)"/.test(arrow("webtools-http-core>webtools-http-budget"))]);
    c.push(["the owning parts on the left with their seams, the taking parts on the right with their members", /<g class="part-card" data-sel-key="part:webtools-http-core" tabindex="0" role="button"[^>]*><title>webtools-http common core<\/title><rect x="12"/.test(h) && /<g class="part-card" data-sel-key="part:webtools-http-facades" tabindex="0" role="button" aria-label="call facades: 3 members take another part&#?[\w;]*s seams"|data-sel-key="part:webtools-http-facades" tabindex="0" role="button" aria-label="call facades: 3 members take another part's seams"/.test(h) && /<text class="part-sub" x="22" y="\d+">5 seams · 5 gated<\/text>/.test(h)]);
    c.push(["a part on both sides (owns seams one part takes, takes another's): a Card on each side, one key", (h.match(/<g class="part-card" data-sel-key="part:webtools-http-budget"/g) || []).length === 2]);
    c.push(["under 760 px the same Arrows as a list of Buttons", /<ul class="part-arrow-list"><li><button type="button" class="part-arrow-item" data-sel-key="flow:webtools-http-core&gt;webtools-http-budget">webtools-http common core → call budget <small>1 member<\/small><\/button><\/li>/.test(h) && (h.match(/class="part-arrow-item"/g) || []).length === 3]);
    c.push(["the facades' Row: the parts whose seams it takes, with how many members", /data-l="takes seams of">webtools-http common core 1 · call budget 2</.test(rowOf(h, "part:webtools-http-facades")), rowOf(h, "part:webtools-http-facades").slice(-200)]);
    c.push(["the Legend says what an Arrow, its width and its number mean", /from the part that owns a seam to the part whose members take it: its width and its number, how many members/.test(h)]);
    const z = { computed: { sha: "x", from: "git" }, modules: [], types: [T("Only", "interface", "", "webtools-http-core")], functions: [], taken: [] }, zh = page(st("webtools-http", { surface: z })).draw();
    c.push(["no seam taken across parts: said in one line, no figure", /<p class="none-label">No seam of one part is taken by another part&#?\w*;?s members\.<\/p>|<p class="none-label">No seam of one part is taken by another part's members\.<\/p>/.test(zh) && !/<svg viewBox/.test(zh)]);
    const t = http(); t.taken = [{ name: "UdpChannel", kind: "interface", mods: "", system: "webtools-udp", tier: null, tierFrom: null, tierText: null, gate: null, plugs: [{ member: "CallBudget.onChannel", system: "webtools-http-budget", where: "dump" }, { member: "Elsewhere.take", system: "webtools-udp", where: "dump" }] }];
    const tp = page(st("webtools-http", { surface: t })), th = tp.draw();
    c.push(["a seam of a system this board does not draw, taken by a part: in that part's Row, marked outside, and in its entry; never an Arrow", /webtools-udp 1 <small>outside<\/small>/.test(rowOf(th, "part:webtools-http-budget")) && !tp.A.supModel().flows.some(f => /udp/.test(f.key)) && /webtools-udp<\/a> <small>outside this board<\/small> · 1 member: <code>UdpChannel<\/code>/.test(tp.D.inspect("part:webtools-http-budget")) && /<small>outside<\/small> a system this board does not draw/.test(th)]);
  });

  guard("one selection: a part or an Arrow chosen marks its seams and the members that take them in the seams and the table beside it", c => {
    const s = http(); s.types.push(T("UrlFetcher", "class", "", "webtools-http-facades"));
    s.types.find(x => x.name === "CallBudget").plugs.push({ member: "UrlFetcher.Builder.setBudget", system: "webtools-http-facades", where: "dump" });
    const p = page(st("webtools-http", { surface: s })); p.draw();
    p.click("part:webtools-http-budget");
    c.push(["a part chosen: its key and every seam of it, keyed as the seams and the table give them (t:<name>)", js(p.run("selectedKeys()")) === js(["part:webtools-http-budget", "t:BudgetEvent", "t:BudgetObserver", "t:BudgetStore", "t:CallBudget", "t:Permit", "t:RateSignalsReader"]) && p.run("SELECTION.from") === "rollup", js(p.run("selectedKeys()"))]);
    const mark = key => { const e = { key, on: false, getAttribute: k => k === "data-sel-key" ? key : null, hasAttribute: () => false, classList: { toggle: (n, v) => { if (n === "sel") e.on = !!v; } } }; return e; };
    p.marked.push(mark("part:webtools-http-budget"), mark("part:webtools-http-budget"), mark("t:CallBudget"), mark("t:WindowedCallBudget"), mark("part:webtools-http-core")); p.run("markSelection()");
    c.push(["…every element of a chosen key marked: its Row and its Cards here, its seams' Cards and Rows beside it; nothing else", js(p.marked.map(e => e.on)) === js([true, true, true, false, false])]);
    c.push(["…and its entry in the inspector: its declarations by kind, its seams, what the dump holds, its tiers, whose seams it takes and who takes its", /<div class="kicker">PART · BUILT<\/div><div class="name">call budget<\/div>/.test(p.shown[p.shown.length - 1] || "") && /class \d+ · interface \d+/.test(p.shown[p.shown.length - 1]) && /Its seams are taken by<\/dt><dd><a href="webtools-http-facades\/index.html">call facades<\/a> · 1 member: <code>CallBudget<\/code>/.test(p.shown[p.shown.length - 1]) && /<dt>Tiers marked<\/dt><dd>25 of 25 · 25 by a tier sentence/.test(p.shown[p.shown.length - 1]), (p.shown[p.shown.length - 1] || "").slice(0, 300)]);
    p.click("flow:webtools-http-budget>webtools-http-facades");
    c.push(["an Arrow chosen: its key, its seams and the members that take them (m:<member>, as the seams beside it key a member)", js(p.run("selectedKeys()")) === js(["flow:webtools-http-budget>webtools-http-facades", "t:CallBudget", "m:UrlFetcher.Builder.setBudget"]), js(p.run("selectedKeys()"))]);
    c.push(["…its entry: the pair, the members, the seams with each member that takes it", /SEAMS PASSED BETWEEN PARTS/.test(p.shown[p.shown.length - 1] || "") && /1 member of <a href="webtools-http-facades\/index.html">call facades<\/a> takes a seam of <a href="webtools-http-budget\/index.html">call budget<\/a>\./.test(p.shown[p.shown.length - 1])]);
    p.draw();
    c.push(["the selection is kept across a redraw", p.run("SELECTION.key") === "flow:webtools-http-budget>webtools-http-facades" && /data-sel-key="flow:webtools-http-budget&gt;webtools-http-facades"/.test(p.host.innerHTML)]);
    c.push(["a list of keys chosen: the entry of the first", /call budget/.test(p.D.inspect(["part:webtools-http-budget", "t:CallBudget"])) && p.D.inspect("t:CallBudget") === "" && p.D.inspect("part:nobody") === ""]);
    const dup = http(); dup.types.push(T("CallBudget", "interface", "", "webtools-http-cache"));
    const d = page(st("webtools-http", { surface: dup })); d.draw(); d.click("part:webtools-http-cache");
    c.push(["a seam's name two parts hold: keyed with its part, as the seams beside it key it (t:<system>/<name>)", d.run("selectedKeys()").includes("t:webtools-http-cache/CallBudget") && js(d.A.keysOf("part:webtools-http-budget")).includes('"t:webtools-http-budget/CallBudget"'), js(d.run("selectedKeys()"))]);
    let pressed = false; const p2 = page(st("webtools-http", { surface: http() })); p2.draw();
    p2.host.listeners.keydown.forEach(f => f({ key: "Enter", target: { closest: () => ({ getAttribute: k => k === "data-sel-key" ? "part:webtools-http-core" : null, tagName: "g" }) }, preventDefault: () => { pressed = true; } }));
    c.push(["Enter on a Card or a Row chooses it, as a click does", pressed && js(p2.run("selectedKeys()")).startsWith('["part:webtools-http-core"')]);
    c.push(["the Tab's own default text before anything is chosen, the board's kind's", /Click a part's Row or Card/.test(p.D.idle) && /Click a module's Row/.test(page(st("webtools", { surface: repo() })).D.idle)]);
  });

  guard(`the keys it marks beside it are the seams' display's own (its api.key)${WITH ? "" : "; that display's slot stands empty in this copy, so a stand-in keeps its documented forms"}`, c => {
    const s = http(); s.types.push(T("UrlFetcher", "class", "", "webtools-http-facades"), T("CallBudget", "interface", "", "webtools-http-cache"));
    s.types.find(x => x.name === "CallBudget" && x.system === "webtools-http-budget").plugs.push({ member: "UrlFetcher.Builder.setBudget", system: "webtools-http-facades", where: "dump" });
    s.taken = [{ name: "Probe", kind: "interface", mods: "", system: "webtools-http-core", tier: null, tierFrom: null, tierText: null, gate: null, plugs: [{ member: "UrlFetcher.Builder.setProbe", system: "webtools-http-facades", where: "dump" }] }];
    const p = page(st("webtools-http", { surface: s })), K = (kind, n, sys) => p.run(`DISPLAYS.find(d=>d.id==="surface").api.key(${js(kind)},${js(n)},${js(sys)})`);
    c.push([`the display beside it is on the board (${WITH ? "its slot s64, from the template" : "the stand-in"}) with its api.key`, p.run(`typeof DISPLAYS.find(d=>d.id==="surface").api.key`) === "function"]);
    const budget = p.A.supModel().parts.find(x => x.slug === "webtools-http-budget"), want = ["part:webtools-http-budget"].concat(budget.st.seamList.map(t => K("type", t.name, t.system)));
    c.push(["a part chosen: its own key, then each seam's key as that display gives it", js(p.A.keysOf("part:webtools-http-budget")) === js(want) && want.includes("t:webtools-http-budget/CallBudget") && want.includes("t:BudgetObserver"), js(p.A.keysOf("part:webtools-http-budget"))]);
    c.push(["an Arrow chosen: its own key, its seams' and its members' keys as that display gives them", js(p.A.keysOf("flow:webtools-http-budget>webtools-http-facades")) === js(["flow:webtools-http-budget>webtools-http-facades", K("type", "CallBudget", "webtools-http-budget"), K("member", "UrlFetcher.Builder.setBudget")]) && K("member", "UrlFetcher.Builder.setBudget") === "m:UrlFetcher.Builder.setBudget", js(p.A.keysOf("flow:webtools-http-budget>webtools-http-facades"))]);
    c.push(["a seam listed as taken though its system is a part here: keyed as that display keys a taken seam", js(p.A.keysOf("flow:webtools-http-core>webtools-http-facades")).includes(js(K("taken", "Probe", "webtools-http-core"))) && K("taken", "Probe", "webtools-http-core") === "x:webtools-http-core/Probe", js(p.A.keysOf("flow:webtools-http-core>webtools-http-facades"))]);
    const alone = (surface, label) => { let ok = true, kp = null, kf = null, h = "", ins = ""; try { const q = page(st("webtools-http", { surface: s }), { surface }); h = q.draw(); q.click("part:webtools-http-budget"); kp = q.run("selectedKeys()"); q.click("flow:webtools-http-budget>webtools-http-facades"); kf = q.run("selectedKeys()"); ins = q.shown[q.shown.length - 1] || ""; } catch (e) { ok = e.message; }
      c.push([`${label}: nothing thrown, nothing of theirs marked, its own Rows, Cards and Arrows still chosen and inspected`, ok === true && js(kp) === js(["part:webtools-http-budget"]) && js(kf) === js(["flow:webtools-http-budget>webtools-http-facades"]) && /data-sel-key="part:webtools-http-budget"/.test(h) && /SEAMS PASSED BETWEEN PARTS/.test(ins), `${ok} ${js(kp)} ${js(kf)}`]); };
    alone("none", "the seams' display absent from the board");
    alone('addDisplay({id:"surface",host:"slot-s64",draw(){},api:{}});', "its api without key");
    alone('addDisplay({id:"surface",host:"slot-s64",draw(){}});', "no api at all");
    alone('addDisplay({id:"surface",host:"slot-s64",draw(){},api:{key(){ throw new Error("broken"); }}});', "its key throwing");
    alone('addDisplay({id:"surface",host:"slot-s64",draw(){},api:{key(){ return 7; }}});', "its key giving no string");
  });

  guard("the repository state board: one Row per published module", c => {
    const state = st("webtools", { surface: repo(), consumers: FX("consumers-repo.json").consumers, figures: FX("figures-repo.json").figures });
    const p = page(state), h = p.draw(), M = p.A.repoModel();
    c.push(["one Row per module of the block, with a Row for a top-level system with an artifact and no module, in registry order", js(M.rows.map(r => r.key)) === js(["module:webtools-udp", "system:webtools-scraping", "system:webtools-browser", "module:webtools-http", "system:webtools-feeds"]), js(M.rows.map(r => r.key))]);
    const u = rowOf(h, "module:webtools-udp"), w = rowOf(h, "module:webtools-http");
    c.push(["its audience: the registry's visibility as its Chip", /data-l="audience"><span class="vischip">public<\/span>/.test(u) && /data-l="audience"><span class="vischip">internal · org<\/span>/.test(w)]);
    c.push(["its version the registry's, with the Maven Central latest it records", /data-l="version"><code>2\.0\.1<\/code> <small>Central 2\.0\.0<\/small><\/td>/.test(u)]);
    c.push(["no Central version recorded: \"Central latest not read\", never a guess; unreleased said", /data-l="version"><code>1\.0\.0<\/code> <small class="gap-label">Central latest not read<\/small> <small>unreleased<\/small>/.test(w)]);
    c.push(["public types counted apart from its functions; seams · gated; tiers marked n of N", /data-l="public types">18 <small>· 1 function<\/small>/.test(u) && /data-l="seams · gated">4 · 0</.test(u) && /data-l="tiers marked">5 of 19</.test(u) && /data-l="public types">63 <small>· 15 functions<\/small>/.test(w) && /data-l="seams · gated">12 · 12</.test(w), u.slice(0, 500)]);
    c.push(["explicit-API mode and the ABI dump: ✓ on and its raw lines; off and none, the none in bold for the public module", /data-l="explicit API">✕ off</.test(u) && /data-l="ABI dump"><b>✕ none<\/b>/.test(u) && /data-l="explicit API">✓ on</.test(w) && /data-l="ABI dump">✓ 892 lines</.test(w) && /<b>✕ none<\/b> bold: a public module, consumed by another organization, whose surface no ABI dump checks/.test(h)]);
    c.push(["consumers: the public repositories by name, a private one counted, never named", /data-l="consumers found">ExampleConsumer · 1 private repository, not named</.test(u)]);
    c.push(["…a module whose parts were scanned too: their finds together", /data-l="consumers found">ExampleFetcher</.test(w)]);
    c.push(["…none found, said; a system the scan has no row for, \"not scanned\"", /data-l="consumers found">none found</.test(rowOf(h, "system:webtools-feeds")) && /data-l="consumers found"><span class="gap-label">not scanned<\/span>/.test(rowOf(h, "system:webtools-scraping"))]);
    c.push(["a system with an artifact and no public declaration: \"no public surface\", never a zero", /<td colspan="5" class="none-cell" data-l="public surface">no public surface<\/td>/.test(rowOf(h, "system:webtools-feeds")) && !/>0</.test(rowOf(h, "system:webtools-feeds"))]);
    c.push(["an archived module: faded, neutral, its tag", /<tr class="module-row archived" data-sel-key="system:webtools-scraping" tabindex="0" style="--sc:var\(--muted\)"><td>webtools-scraping <span class="archtag">⊟ archived<\/span>/.test(h)]);
    c.push(["the Legend: the audiences drawn, the version and Central, \"not read\", the counts, the time base of the scan", /<span class="vischip">public<\/span> consumed by another organization/.test(h) && /version: the registry's; Central: the Maven Central latest it records/.test(h) && /Central latest not read<\/small> no Maven Central version recorded for it/.test(h) && /each at its own default branch, read <time datetime="2026-11-21T09:30:00Z">/.test(h) && /5 repositories read, 3 with no checkout here \(ExampleTools among them\); a private repository is counted, never named/.test(h)]);
    c.push(["the scan's Legend entry: its label, then its text in one inline span holding the time, so the time is no column of its own", /<span>consumers found: <span class="lt">imports and build files in [^<]*<time datetime="2026-11-21T09:30:00Z"[^>]*>[^<]*<\/time>[^<]*<\/span><\/span>/.test(h) && /\.legend span\.lt\{display:inline\}/.test(SUP)]);
    p.click("module:webtools-udp"); const i = p.shown[p.shown.length - 1] || "";
    c.push(["a Row chosen opens its entry: its system, its version, its declarations by kind, what checks it, its consumers per system, the figures", /PUBLISHED MODULE/.test(i) && /<dt>Version<\/dt><dd>2\.0\.1 in the registry · Maven Central latest 2\.0\.0, as the registry records it<\/dd>/.test(i) && /class 10 · enum 3 · interface 3 · object 2 · fun 1/.test(i) && /no ABI dump: nothing checks its surface · explicit-API mode off: public by default/.test(i) && /webtools-udp: ExampleConsumer · 1 private repository, not named · used by 1 system of this repository · 2 parties outside, named in the C4 model/.test(i) && /36 files, 5,337 lines · 18 public and 25 internal top-level types · 92 test classes, 640 tests/.test(i), i.slice(0, 600)]);
    c.push(["…a module of several systems names its parts; an entry with no Central version says it was not read", /<dt>System<\/dt><dd><a href="webtools-http\/index.html">webtools-http<\/a> · \d+ parts: /.test(p.D.inspect("module:webtools-http")) && /the Maven Central latest is not recorded, and was not read · new, not released/.test(p.D.inspect("module:webtools-http"))]);
    c.push(["one key per Row (a module marks nothing else)", js(p.run("selectedKeys()")) === js(["module:webtools-udp"])]);
    const several = clone(state); several.consumers.systems = [{ slug: "webtools-http", org: 1, repos: [], inside: 0, outside: 0 }, { slug: "webtools-http-budget", org: 2, repos: ["ExampleFetcher"], inside: 0, outside: 0 }];
    c.push(["finds of several systems of one module: the private ones \"at least\", never summed", /data-l="consumers found">ExampleFetcher · at least 1 private repository, not named</.test(rowOf(page(several).draw(), "module:webtools-http"))]);
    const bare = page(st("webtools", { surface: repo() })), bh = bare.draw();
    c.push(["no consumers block: \"not scanned\" in every Row, said so in the Legend", (bh.match(/<span class="gap-label">not scanned<\/span>/g) || []).length === 5 && /<i class="gapk">not scanned<\/i>no scan of the organization's checkouts is recorded/.test(bh) && /not scanned: no scan of the organization's checkouts is recorded/.test(bare.D.inspect("module:webtools-udp"))]);
  });

  guard("the contract's examples draw without an error", c => {
    const C = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.surface.json"))), K = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.consumers.json"))), G = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.figures.json")));
    let ok = true, sh = "", rh = "";
    try { const s = page(st("webtools-http", { surface: C.example })); sh = s.draw(); s.D.inspect("part:webtools-http-budget"); const r = page(st("webtools", { surface: C.example, consumers: K.repositoryExample, figures: G.repositoryExample })); rh = r.draw(); r.D.inspect("module:webtools-http"); } catch (e) { ok = e.message; }
    c.push(["the surface example on a supersystem board: a Row for the budget, its function apart; the core's seam it takes (listed as taken from elsewhere, the core a part here) an Arrow between parts, not outside", ok === true && /data-sel-key="part:webtools-http-budget"/.test(sh) && /data-l="public types">4 <small>· 1 function<\/small>/.test(sh) && /data-l="takes seams of">webtools-http common core 1</.test(sh) && /data-sel-key="flow:webtools-http-core&gt;webtools-http-budget"/.test(sh) && !/<small>outside<\/small>/.test(sh), String(ok)]);
    c.push(["the surface example on the repository state board, with the consumers and figures examples: the module's Row", ok === true && /data-sel-key="module:webtools-http"/.test(rh) && /data-l="consumers found">ExampleConsumer</.test(rh), rh.slice(0, 300)]);
    const E1 = C.errorExample, r = page(st("webtools", { surface: E1 }));
    c.push(["the error example: the repository state board says it in one line", /not recorded at 5f221ce: git could not read the commit/.test(r.draw())]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
