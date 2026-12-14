// The cases of the figures read from the code on the state boards (the display build's a4-view; system/RULES.md §2; state.json "figures" and,
// apart, "figureStamps", verify/fixtures/prp-contracts/state.figures.json and state.figureStamps.json), run by verify-templates.js (it passes
// its helpers in), or on its own with no browser: node verify/cases-prp-a4-view.js.
// The slot bodies (the CSS scoped to its hosts, each script one function of its own, the figures and their change apart, so the change's slots
// can be emptied alone); the feature probes; and the displays run against a stand-in for the page (verify/prp/a4-view/): on a system or
// supersystem board the Tiles Source, Types with its StatBar, Seams, ABI dump and, where the registry's paths cover test files, Tests, before the
// hand-written Tiles, of which those the figures take over are hidden and the others kept in the one strip; each figure's one definition in
// the Legend; a gap said as a gap; no figures, nothing drawn and the hand-written Tiles as written; each figure's change since the previous stamp
// and its line over the recorded stamps (a point per stamp, the current one hollow); on the repository state board the systems side by side,
// one Row each, a bar per figure against its column's largest; malformed blocks drawn without an error. Each group returns [title, cases], a case
// [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpA4View(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const tpl = name => { const t = ((X && X.targets) || []).find(x => x.name === name); return t ? t.path : sk(name); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const SYS = rd(tpl("templates/state/system.html")), SUP = rd(tpl("templates/state/supersystem.html"));
  const slot = (h, id) => { const b = `/* slot ${id} begin */`, e = `/* slot ${id} end */`, i = h.indexOf(b), j = h.indexOf(e); return i < 0 || j < i ? null : h.slice(i + b.length, j); };
  const empty = (h, id) => { const b = slot(h, id); return b == null ? h : h.replace(`/* slot ${id} begin */${b}/* slot ${id} end */`, `/* slot ${id} begin */\n/* slot ${id} end */`); };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return h.slice(a, b + "/* displays:end */".length); };
  const FX = f => JSON.parse(rd(sk("verify/prp/a4-view/" + f)));
  const state = (f, extra) => { const s = { slug: "system-slug", version: "1.0.0", asIs: { ref: "main", sha: "9c8d7e6", date: "2026-03-02" } }; FX(f).set.forEach(x => { s[x.path] = JSON.parse(js(x.value)); }); return Object.assign(s, extra || {}); };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /* ---------- a stand-in for the page: the host, the hand-written Tiles, the globals the board's script defines ---------- */
  const REG = { repo: "ORG/REPO", systems: [{ slug: "repo", name: "REPO", kind: "repo" }, { slug: "system-alpha", name: "system alpha", kind: "system", status: "built" }, { slug: "system-beta", name: "system beta", kind: "system", status: "archived" }] };
  function page(h, st, opts) {
    opts = opts || {}; const sup = h === SUP, ids = sup ? ["s67", "s68"] : ["s57", "s58"];
    const root = { tagName: "BODY", parentNode: null };
    const host = { id: sup ? "slot-s67" : "slot-s57", innerHTML: "", parentNode: root }, hostB = { id: "slot-s67-b", innerHTML: "", parentNode: root, painted: 0 };
    const labels = opts.hand === undefined ? ["Source", "Types", "Threads", "Contracts", "Tests", "Open issues"] : opts.hand;
    const box = labels ? { tagName: "SECTION", hidden: false, parentNode: root, tiles: [] } : null;
    if (box) { box.tiles = labels.map(l => ({ parentNode: box, outerHTML: `<div class="kpi-tile"><div class="l">${l}</div><div class="v">hand ${l}</div><div class="s">written</div></div>`, querySelector: s => s === ".l" ? { textContent: ` ${l} ` } : null })); box.querySelectorAll = s => s === ".kpi-tile" ? box.tiles : []; }
    const document = { getElementById: id => id === host.id ? host : id === hostB.id ? hostB : null, querySelectorAll: s => s === ".kpis" ? (box ? [box] : []) : [], querySelector: () => null, createElement: () => ({}) };
    const bySlug = s => REG.systems.find(x => x.slug === s);
    const ctx = { document, console: { error() {}, log() {} }, window: {}, STATE: st, REG, bySlug, day: v => `<time datetime="${v}">${String(v).slice(0, 10)}</time>`,
      sysKey: (slugs, cls) => slugs.map(s => `<span><i class="${cls}" style="--c:var(--sys-1)"></i>${s}</span>`).join(""), paintSystems: r => { if (r === hostB) hostB.painted++; } };
    vm.createContext(ctx);
    vm.runInContext(block(h) + "\nfunction displayInspected(id,key){}\nfunction displayTabWired(T,btn){}\n" + slot(h, ids[0]) + (opts.noChange ? "" : "\n" + slot(h, ids[1])), ctx);
    const D = vm.runInContext(`DISPLAYS.find(d=>d.id==="figures")`, ctx), B = vm.runInContext(`DISPLAYS.find(d=>d.id==="figure-bars")`, ctx);
    return { ctx, D, B, host, hostB, box, draw: () => { D.draw(host); return host.innerHTML; }, bars: () => { B.draw(hostB); return hostB.innerHTML; }, run: s => vm.runInContext(s, ctx) };
  }
  const tileOf = (h, key) => (new RegExp(`<div class="kpi-tile" data-figure="${key}">[\\s\\S]*?(?=<div class="kpi-tile"|</section>)`).exec(h) || [""])[0];
  const rowOf = (h, slug) => (new RegExp(`<tr class="figure-row" data-sys="${esc(slug)}">[\\s\\S]*?</tr>`).exec(h) || [""])[0];

  guard("the slots: the CSS scoped to its hosts, each script one function of its own, the figures and their change apart", c => {
    const S = { s53: slot(SYS, "s53"), s54: slot(SYS, "s54"), s57: slot(SYS, "s57"), s58: slot(SYS, "s58"), s62: slot(SUP, "s62"), s63: slot(SUP, "s63"), s67: slot(SUP, "s67"), s68: slot(SUP, "s68") };
    c.push(["all eight slots are filled", Object.values(S).every(b => !!b && /\S/.test(b)), Object.entries(S).filter(([, b]) => !b || !/\S/.test(b)).map(([k]) => k).join(", ")]);
    c.push(["each script is one function of its own (nothing it names reaches another slot's script)", ["s57", "s58", "s67", "s68"].every(k => /^\s*\/\*[\s\S]*?\*\/\s*\(function\(\)\{\n"use strict";/.test(S[k]) && /\n\}\)\(\);\s*$/.test(S[k]))]);
    const rules = s => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter(l => /\{/.test(l) && /^\s*[^\s@}]/.test(l)).map(l => l.trim().split("{")[0]);
    const scoped = (cs, hosts) => rules(cs).every(r => r.split(/,(?![^()]*\))/).map(x => x.trim()).every(x => x === ".kpis[hidden]" || hosts.some(hh => x.startsWith(hh + " ") || x.startsWith(hh + ">") || x === hh)));
    c.push(["every CSS rule is scoped to its host, the one that hides the hand-written Tiles once taken over aside", scoped(S.s53, ["#slot-s57"]) && scoped(S.s54, ["#slot-s57"]) && scoped(S.s62, ["#slot-s67", "#slot-s67-b"]) && scoped(S.s63, ["#slot-s67"]), [S.s53, S.s54, S.s62, S.s63].map(x => rules(x).filter(r => !/^(#slot-s67-b|#slot-s67|#slot-s57)[ >]|^\.kpis\[hidden\]$/.test(r.split(",")[0].trim()))).flat().slice(0, 3).join(" | ")]);
    const css = Object.entries(S).filter(([k]) => ["s53", "s54", "s62", "s63"].includes(k)).map(([, v]) => v.replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");
    c.push(["the CSS holds no literal colour and no status token (the board's neutral tokens only)", !/#[0-9a-f]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/i.test(css.replace(/#slot-s\d+(-b)?/g, "")) && !/--good|--warning|--serious|--critical/.test(css)]);
    c.push(["the change stands apart: the figures' slots name no change and no line, the change's add no display of their own", !/change-label|figure-line|figureStamps/.test(S.s53 + S.s57 + S.s62 + S.s67) && !/addDisplay\(/.test(S.s58 + S.s68) && /addHook\("figure-tile"/.test(S.s58) && /addHook\("figure-tile"/.test(S.s68)]);
    c.push(["the two templates draw the Tiles with the same code, and add the same change", (/function tilesOf\(x\)\{[\s\S]*?\n  return t; \}/.exec(S.s57) || [0])[0] === (/function tilesOf\(x\)\{[\s\S]*?\n  return t; \}/.exec(S.s67) || [1])[0] && S.s58.replace(/^\s*\/\*[\s\S]*?\*\//, "") === S.s68.replace(/^\s*\/\*[\s\S]*?\*\//, "")]);
    c.push(["it writes no literal marker of another slot, no Tab label, no internal name", Object.values(S).every(b => !/\/\* slot s\d+ (begin|end) \*\//.test(b) && !/TAB_LABELS|⟦T-/.test(b) && !/\bPRP|a4-(view|gen)\b/i.test(b))]);
    const ledes = [...(S.s57 + S.s67).matchAll(/<p class="lede">([^`]*?)<\/p>/g)].map(m => m[1].replace(/\$\{[^}]*\}/g, "0123456"));
    c.push(["its ledes are one short line (130 characters at most)", ledes.length === 3 && ledes.every(l => l.replace(/<[^>]+>/g, "").length <= 130), js(ledes.map(l => l.replace(/<[^>]+>/g, "").length))]);
    const T = require(sk("system/scripts/termrefs.js")), G = T.loadGlossary(), cls = [...new Set(["s57", "s58"].map(k => S[k]).concat(S.s67, S.s68).join("\n").match(/class="[^"$]*"/g).flatMap(m => m.slice(7, -1).split(/\s+/)).concat((S.s53 + S.s54 + S.s62 + S.s63).match(/\.[a-z][\w-]*/g).map(x => x.slice(1))))];
    c.push(["no class it writes names an element's kind without its type word (none is a subject of the glossary's names)", G.subjects.size > 5 && !cls.some(k => G.subjects.has(k)), cls.filter(k => G.subjects.has(k)).join(", ")]);
    const places = (SUP.match(/^const DISPLAY_HOSTS=.*$/m) || [""])[0] + (SYS.match(/^const DISPLAY_HOSTS=.*$/m) || [""])[0];
    c.push(["its hosts are the scaffold's: before the Tiles (slot-s57, slot-s67) and on Systems after its Legend (slot-s67-b)", /"id":"slot-s67","before":\[".kpis"/.test(places) && /"id":"slot-s67-b","after":\["#systems-key"\]/.test(places) && /"id":"slot-s57","before":\[".kpis"/.test(places)]);
  });

  guard("the feature probes: the state boards only, each other type with its reason; the change apart", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "figure-tiles"), g = F.FEATURES.find(x => x.id === "figure-change");
    const shape = x => !!x && js(x.types) === js(["system", "supersystem"]) && !!x.notFor["plan-board"] && !!x.notFor["work-board"] && (x.since === "wave-S" || /^\d+$/.test(String(x.since)));
    c.push(["both probes: system and supersystem, the plan and work boards with their reasons, the wave's step (wave-S until the join sets the number)", shape(f) && shape(g), js([f && f.since, g && g.since])]);
    const probe = (h, k, id) => F.probe(h, k).filter(m => m.id === id);
    c.push(["…both pass on both templates", !probe(SYS, "system", "figure-tiles").length && !probe(SUP, "supersystem", "figure-tiles").length && !probe(SYS, "system", "figure-change").length && !probe(SUP, "supersystem", "figure-change").length, js([probe(SYS, "system", "figure-tiles"), probe(SUP, "supersystem", "figure-change")])]);
    const wrongS = SYS.replace(slot(SYS, "s57"), "\nconsole.log(1);\n"), wrongP = SUP.replace(slot(SUP, "s67"), "\nconsole.log(1);\n");
    c.push(["…the figures' probe fails a board whose slot holds something else", probe(wrongS, "system", "figure-tiles").length === 1 && probe(wrongP, "supersystem", "figure-tiles").length === 1]);
    const noBars = SUP.replace("function barTable(S){", "function other(S){");
    c.push(["…and a supersystem template whose slot draws no systems side by side", probe(noBars, "supersystem", "figure-tiles").length === 1]);
    c.push(["…the change's probe fails a board whose change slot holds something else", probe(SYS.replace(slot(SYS, "s58"), "\nconsole.log(1);\n"), "system", "figure-change").length === 1 && probe(SUP.replace(slot(SUP, "s68"), "\nconsole.log(1);\n"), "supersystem", "figure-change").length === 1]);
    c.push(["…both pass a board whose slots stand empty (drawn on an earlier wave's template)", !probe(empty(empty(SYS, "s57"), "s58"), "system", "figure-tiles").length && !probe(empty(empty(SYS, "s57"), "s58"), "system", "figure-change").length && !probe(empty(empty(SUP, "s67"), "s68"), "supersystem", "figure-tiles").length]);
    c.push(["…the change's passes a board whose figures ask no hook for it (their slot empty: drawn before the hook)", !probe(empty(SYS, "s57"), "system", "figure-change").length]);
    const old = SYS.split("/* displays:begin").join("/* display list"), oldP = SUP.split("/* displays:begin").join("/* display list");
    c.push(["…both pass a board drawn before the displays block (it catches up at its next re-render)", !probe(old, "system", "figure-tiles").length && !probe(old, "system", "figure-change").length && !probe(oldP, "supersystem", "figure-tiles").length]);
    /* the change left out alone (s54, s58, s63, s68 and the change's probe emptied): the figures stand and pass, every inline script compiles */
    const b1 = ["s54", "s58"].reduce(empty, SYS), b2 = ["s63", "s68"].reduce(empty, SUP);
    let compiles = true; try { [b1, b2].forEach(h => [...h.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m => !/type="(application\/json|text\/plain)"/.test(m[1] || "")).forEach(m => new vm.Script(m[2]))); } catch (e) { compiles = e.message; }
    c.push(["the change's slots emptied alone: the figures' probe still passes and every inline script compiles", !probe(b1, "system", "figure-tiles").length && !probe(b2, "supersystem", "figure-tiles").length && compiles === true, String(compiles)]);
  });

  guard("a system board: the Tiles read from the code, before the hand-written ones they take over, each figure defined in the Legend", c => {
    const p = page(SYS, state("system-figures.patch.json")), h = p.draw();
    const keys = [...h.matchAll(/data-figure="(\w+)"/g)].map(m => m[1]);
    c.push(["the Tiles in their order: Source, Types, Seams, ABI dump, Tests", js(keys) === js(["source", "types", "seams", "dump", "tests"]), js(keys)]);
    c.push(["Source: its files large, its lines under", /<div class="l">Source<\/div><div class="v">14 files<\/div><div class="s">1,260 lines<\/div>/.test(tileOf(h, "source"))]);
    const t = tileOf(h, "types");
    c.push(["Types: the public ones large, the internal under, a neutral StatBar of the public share, its Legend inside the Tile in words", /<div class="v">7 public<\/div><div class="s">5 internal<\/div><div class="statbar" aria-hidden="true"><i style="width:58\.3%"><\/i><\/div><div class="statbar-label">7 of 12 top-level types public<\/div>/.test(t), t.slice(0, 300)]);
    c.push(["Seams, ABI dump and Tests with their counts", /<div class="v">2<\/div><div class="s">public interfaces · abstract or open classes<\/div>/.test(tileOf(h, "seams")) && /<div class="v">96 lines<\/div><div class="s">9 classes · 41 members<\/div>/.test(tileOf(h, "dump")) && /<div class="v">7 classes<\/div><div class="s">38 tests<\/div>/.test(tileOf(h, "tests"))]);
    const hand = [...h.matchAll(/<div class="v">hand ([^<]+)<\/div>/g)].map(m => m[1]);
    c.push(["the hand-written Tiles the figures take over hidden, the others kept in the one strip after them, in their order", js(hand) === js(["Threads", "Contracts", "Open issues"]) && p.box.hidden === true && h.indexOf("hand Threads") > h.indexOf('data-figure="tests"'), js(hand)]);
    c.push(["the lede names the commit the figures were read at", /<p class="lede">Tiles read from the code at <code>9c8d7e6<\/code> by the registry's paths; each figure is defined in the Legend under them\.<\/p>/.test(h)]);
    const L = (/<div class="legend">([\s\S]*)<\/div>$/.exec(h) || [, ""])[1];
    c.push(["the Legend under the strip: one definition per figure, raw lines with blank lines, top-level types; the hand-written ones said; the StatBar's key in its Tile, not here", /<b>Source<\/b> the Kotlin files of the main and test-fixture source sets, and their raw lines, blank lines included/.test(L) && /<b>Types<\/b> the top-level classes, interfaces, objects, enums and annotation classes, public or internal/.test(L) && !/statbar/.test(L)
      && /<b>Seams<\/b> the public top-level interfaces and abstract or open classes, none sealed/.test(L) && /<b>ABI dump<\/b> the dump's raw lines, blank lines included, its classes and its members/.test(L) && /<b>Tests<\/b> the classes holding a <code>@Test<\/code>/.test(L) && /the other Tiles written by hand/.test(L), L.slice(0, 200)]);
    c.push(["each figure defined once", ["Source", "Types", "Seams", "ABI dump", "Tests"].every(w => (L.match(new RegExp(`<b>${w}</b>`, "g")) || []).length === 1)]);
    c.push(["something to draw", p.D.has() === true]);
    const all = page(SYS, state("system-figures.patch.json"), { hand: ["Source", "Types", "Tests"] }), ah = all.draw();
    c.push(["every hand-written Tile taken over: none kept, the Legend says no hand-written one", !/hand /.test(ah) && all.box.hidden === true && !/written by hand/.test(ah)]);
    const none = page(SYS, state("system-figures.patch.json"), { hand: null }), nh = none.draw();
    c.push(["a board with no hand-written Tiles: the strip of figures alone", (nh.match(/class="kpi-tile"/g) || []).length === 5]);
    const again = p.draw();
    c.push(["drawn again (draw-on-show): the same strip, the hand-written section still hidden", again === h && p.box.hidden === true]);
  });

  guard("a gap is said as a gap; no figures, the hand-written Tiles as written", c => {
    const w = page(SYS, state("system-webtools.patch.json")), h = w.draw();
    c.push(["tests null (the registry's paths cover no test file): no Tests Tile, the hand-written Tests Tile kept, the Legend says why", !/data-figure="tests"/.test(h) && /hand Tests/.test(h) && /<b>Tests<\/b> <span class="gap-label">not counted from the code<\/span> the registry's paths cover no test file of it/.test(h)]);
    c.push(["WebTools' budget system: 28 files, 2,414 lines; 21 public of 37; 6 seams; 892 dump lines", /<div class="v">28 files<\/div><div class="s">2,414 lines/.test(h) && /<div class="statbar-label">21 of 37 top-level types public<\/div>/.test(h) && /<div class="v">6<\/div>/.test(h) && /<div class="v">892 lines<\/div><div class="s">120 classes · 532 members/.test(h)]);
    const o = page(SYS, state("system-figures-only.patch.json")), oh = o.draw();
    c.push(["no ABI dump: the Tile says none, as a gap", /<div class="l">ABI dump<\/div><div class="v">none<\/div><div class="s"><span class="gap-label">no ABI dump of this code<\/span><\/div>/.test(oh) && !/<b>ABI dump<\/b>/.test(oh)]);
    c.push(["no stamp history: the Tiles alone, no change and no line", !/change-label|figure-line/.test(oh)]);
    const n = page(SYS, { slug: "x" }), nh = n.draw();
    c.push(["no figures block: nothing drawn, nothing to draw, the hand-written Tiles as written", nh === "" && n.D.has() === false && n.box.hidden === false]);
    let ok = true; const bad = [[], "x", 5, { systems: [] }, { source: "x", types: [1], seams: -1, dump: { lines: "a" }, tests: {} }, { computed: null, source: { files: 1.5, lines: 2 } }];
    try { bad.forEach(F => { const q = page(SYS, { slug: "x", figures: F, figureStamps: "x" }); q.D.has(); q.draw(); if (q.host.innerHTML !== "" || q.box.hidden) ok = `drew ${js(F)}`; }); } catch (e) { ok = e.message; }
    c.push(["figures not in their form (an array, a string, the repository's form, no figure in its form): no error, nothing drawn, the hand-written Tiles kept", ok === true, String(ok)]);
    const part = page(SYS, { slug: "x", figures: { computed: { sha: "abc1234" }, source: { files: 3, lines: 40 }, types: "x", seams: 1, dump: { lines: 1 } } }), ph = part.draw();
    c.push(["a figure not in its form is left out alone, its hand-written Tile kept", /data-figure="source"/.test(ph) && /data-figure="seams"/.test(ph) && !/data-figure="types"/.test(ph) && !/data-figure="dump"/.test(ph) && /hand Types/.test(ph) && !/hand Source/.test(ph)]);
  });

  guard("the change since the previous stamp and the line over the recorded stamps", c => {
    const p = page(SYS, state("system-figures.patch.json")), h = p.draw();
    c.push(["each count the Tile states, against the stamp before, named with its date", /<div class="change-label">\+1 file · \+90 lines since <code>4d5e6f7<\/code> · <time datetime="2026-02-09T10:00:00Z">2026-02-09<\/time><\/div>/.test(tileOf(h, "source")) && /<div class="change-label">\+1 public since <code>4d5e6f7<\/code>/.test(tileOf(h, "types")) && /<div class="change-label">\+1 class · \+5 tests since/.test(tileOf(h, "tests")), tileOf(h, "source").slice(0, 400)]);
    c.push(["no change: said so, muted", /<div class="change-label same">no change since <code>4d5e6f7<\/code>/.test(tileOf(h, "seams")) && /<div class="change-label same">no change since <code>4d5e6f7<\/code>/.test(tileOf(h, "dump"))]);
    const src = tileOf(h, "source"), circles = (src.match(/<circle/g) || []).length;
    c.push(["a point per recorded stamp, the current one hollow and last, its title the stamp, its date and the figure", circles === 3 && /<circle class="current-stamp" cx="176\.0" cy="4\.0" r="3"><title>9c8d7e6 · [^<]+: 14<\/title><\/circle><\/svg>/.test(src) && (src.match(/class="current-stamp"/g) || []).length === 1, src.slice(src.indexOf("<svg"), src.indexOf("<svg") + 500)]);
    c.push(["the line steps from point to point, from zero at the foot, said in words to a screen reader", /<path d="M4\.0 [\d.]+ H90\.0 V[\d.]+ H176\.0 V4\.0"\/>/.test(src) && /role="img" aria-label="at each recorded stamp: 0a1b2c3 11, 4d5e6f7 13, 9c8d7e6 14"/.test(src)]);
    const d = tileOf(h, "dump");
    c.push(["a stamp with no dump: no point there, the line starting at the next", (d.match(/<circle/g) || []).length === 2 && /<path d="M90\.0 [\d.]+ H176\.0 V[\d.]+"\/>/.test(d) && /0a1b2c3 none/.test(d)]);
    const L = (/<div class="legend">([\s\S]*)<\/div>$/.exec(h) || [, ""])[1];
    c.push(["the Legend: the change's key with the previous stamp, the line's: a point per stamp, the current one hollow, no axis", /<span><span class="change-label">\+n · −n<\/span>a figure's change since the previous recorded stamp, <code>4d5e6f7<\/code>/.test(L) && /the Tile's large figure at each of the 3 recorded stamps, oldest first and evenly spaced, the current one hollow; no axis: the foot is zero/.test(L)]);
    const st = state("system-figures.patch.json"); st.figureStamps = st.figureStamps.slice(2);
    const first = page(SYS, st).draw();
    c.push(["the first recorded stamp: nothing to compare, said so, no line", (first.match(/the first recorded stamp: nothing to compare/g) || []).length === 5 && !/<svg class="figure-line" viewBox="0 0 180/.test(first) && /no earlier stamp recorded to compare with/.test(first)]);
    const st2 = state("system-figures.patch.json"); st2.figureStamps = st2.figureStamps.slice(0, 2);
    c.push(["a history not reaching the figures' commit: nothing added (the history is behind)", !/change-label|figure-line/.test(page(SYS, st2).draw())]);
    const st3 = state("system-figures.patch.json"); st3.figures.computed.sha = "4d5e6f7"; st3.figures.source = { files: 13, lines: 1170 };
    const mid = page(SYS, st3).draw();
    c.push(["figures at an earlier stamp of the history: the stamps up to theirs, compared with the one before", /\+2 files · \+190 lines since <code>0a1b2c3<\/code>/.test(tileOf(mid, "source")) && (tileOf(mid, "source").match(/<circle/g) || []).length === 2]);
    c.push(["a dump new since the stamp before: said so", /<div class="change-label">new since <code>0a1b2c3<\/code>/.test(tileOf(mid, "dump"))]);
    const st4 = state("system-figures.patch.json"); st4.figures.dump = null;
    c.push(["a dump gone since the stamp before: said so, its line drawn to no current point", /<div class="change-label">gone since <code>4d5e6f7<\/code>/.test(tileOf(page(SYS, st4).draw(), "dump")) && !/<svg/.test(tileOf(page(SYS, st4).draw(), "dump"))]);
    const b = page(SYS, state("system-figures.patch.json"), { noChange: true }).draw();
    c.push(["the change's slot left out: the same Tiles, no change, no line, no key for them", !/change-label|figure-line/.test(b) && (b.match(/data-figure=/g) || []).length === 5]);
    let ok = true; try { [[1, null, "x"], [{ sha: "9c8d7e6", source: "x" }], [{ sha: 5 }, { sha: "9c8d7e6" }], [{ sha: "4d5e6f7", types: { public: "a" } }, { sha: "9c8d7e6" }]].forEach(P => { const q = page(SYS, Object.assign(state("system-figures.patch.json"), { figureStamps: P })); q.draw(); }); } catch (e) { ok = e.message; }
    c.push(["a stamp history not in its form: no error", ok === true, String(ok)]);
  });

  guard("a supersystem board: its own figures as Tiles, with their change; no systems side by side", c => {
    const p = page(SUP, state("supersystem-own.patch.json", { slug: "repo" }), { hand: ["Threads"] }), h = p.draw();
    c.push(["the Tiles in their order, the hand-written Threads Tile kept after them", js([...h.matchAll(/data-figure="(\w+)"/g)].map(m => m[1])) === js(["source", "types", "seams", "dump", "tests"]) && /hand Threads/.test(h) && p.box.hidden === true]);
    c.push(["their change since the previous stamp", /\+1 file · \+60 lines since <code>4d5e6f7<\/code>/.test(tileOf(h, "source")) && /\+1 internal since/.test(tileOf(h, "types"))]);
    c.push(["no systems side by side for this form", p.bars() === "" && p.B.has() === false]);
    const sys = page(SYS, state("supersystem-own.patch.json"), { hand: null }).draw(), sup = page(SUP, state("supersystem-own.patch.json", { slug: "repo" }), { hand: null }).draw();
    c.push(["the same figures draw the same Tiles, change and Legend as on a system board", sys === sup && /data-figure="tests"/.test(sup), sup.slice(0, 200)]);
  });

  guard("the repository state board: the systems side by side on the Systems Tab, a bar per figure", c => {
    const p = page(SUP, state("repository.patch.json", { slug: "repo" }), { hand: null }), b = p.bars();
    c.push(["no Tiles for this form", p.draw() === "" && p.D.has() === false && p.B.has() === true]);
    const rows = [...b.matchAll(/<tr class="figure-row" data-sys="([^"]+)">/g)].map(m => m[1]);
    c.push(["one Row per system, in the order the figures list them, each named from the registry and painted in its colour", js(rows) === js(["system-alpha", "system-beta"]) && /<th scope="row">system alpha<\/th>/.test(b) && p.hostB.painted === 1, js(rows)]);
    c.push(["the columns: System, Source, Types, Seams, ABI dump, Tests", /<thead><tr><th scope="col">System<\/th><th scope="col">Source<\/th><th scope="col">Types<\/th><th scope="col">Seams<\/th><th scope="col">ABI dump<\/th><th scope="col">Tests<\/th><\/tr><\/thead>/.test(b)]);
    const a = rowOf(b, "system-alpha"), z = rowOf(b, "system-beta");
    c.push(["each bar as long as its share of its column's largest", /data-l="Source"><span class="figure-bar" aria-hidden="true"><i style="width:100%"><\/i><\/span><span class="figure-value">820 lines <small>9 files<\/small>/.test(a) && /data-l="Source"><span class="figure-bar" aria-hidden="true"><i style="width:66%"><\/i><\/span><span class="figure-value">540 lines/.test(z) && /data-l="Types"><span class="figure-bar" aria-hidden="true"><i style="width:100%"><\/i><\/span><span class="figure-value">2 public <small>of 4<\/small>/.test(z), a.slice(0, 400)]);
    c.push(["no ABI dump and tests not counted: said in words, no bar", /data-l="ABI dump"><span class="gap-label">no ABI dump<\/span><\/td>/.test(z) && /data-l="Tests"><span class="gap-label">not counted<\/span><\/td>/.test(z) && /data-l="ABI dump"><span class="figure-bar"[^>]*><i style="width:100%"><\/i><\/span><span class="figure-value">64 lines <small>6 classes · 27 members<\/small>/.test(a)]);
    c.push(["the table scrolls inside itself when narrow (its wrapper)", /^<p class="lede">The systems side by side, one Row each, read from the code at <code>9c8d7e6<\/code> by the registry's paths\.<\/p><div class="figure-wrap"><table class="figure-table">/.test(b)]);
    const L = (/<div class="legend">([\s\S]*)<\/div>$/.exec(b) || [, ""])[1];
    c.push(["the Legend: the systems' colours, the bar never a status, one definition per figure with what its bar measures, the gaps", /<i class="sbar"/.test(L) && /<i class="figure-bar-key"><\/i>a bar per figure, as long as its share of the largest in its column; never a status/.test(L) && /<b>Source<\/b> the Kotlin files of the main and test-fixture source sets, and their raw lines, blank lines included; the bar: its lines/.test(L) && /<b>Types<\/b> the top-level classes[^<]*; the bar: its public types/.test(L) && /<span class="gap-label">no ABI dump<\/span>/.test(L) && /<span class="gap-label">not counted<\/span>the registry's paths cover no test file of it/.test(L), L.slice(0, 300)]);
    const DEF = /const DEF=\{([\s\S]*?)\};/.exec(slot(SUP, "s67"))[1], SY = slot(SYS, "s57");
    c.push(["one definition per figure on every board: the systems' and the Tiles' words the same", ["source", "types", "seams", "dump", "tests"].every(k => { const m = new RegExp(`${k}:"([^"]*)"`).exec(DEF); return m && SY.includes(m[1]); })]);
    let ok = true; try { [{ systems: "x" }, { systems: [null, 5, {}, { slug: "" }] }, { systems: [{ slug: "system-alpha", source: "x" }] }].forEach(F => { const q = page(SUP, { slug: "repo", figures: F }, { hand: null }); q.B.has(); if (q.bars() !== "") ok = `drew ${js(F)}`; q.draw(); }); } catch (e) { ok = e.message; }
    c.push(["a malformed repository form: no error, nothing drawn", ok === true, String(ok)]);
    const st = state("repository.patch.json", { slug: "repo" }); st.figures.systems[1].source = "x";
    c.push(["a figure not in its form in one Row: \"not recorded\" in its Cell", /data-l="Source"><span class="gap-label">not recorded<\/span>/.test(rowOf(page(SUP, st, { hand: null }).bars(), "system-beta"))]);
  });

  guard("the contracts' examples draw without an error", c => {
    const G = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.figures.json"))), H = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.figureStamps.json")));
    let ok = true, s = "", r = "";
    try { s = page(SYS, { slug: "webtools-http-budget", figures: G.example, figureStamps: H.example }).draw(); r = page(SUP, { slug: "repo", figures: G.repositoryExample }, { hand: null }).bars(); } catch (e) { ok = e.message; }
    c.push(["the system form with the stamp history: five Tiles; the last stamp is another commit than the figures', so no change is drawn", ok === true && (s.match(/data-figure=/g) || []).length === 5 && !/change-label/.test(s), String(ok)]);
    c.push(["the repository form: a Row per system", ok === true && (r.match(/class="figure-row"/g) || []).length === 2, String(ok)]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
