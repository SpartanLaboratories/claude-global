// The cases of a tracking board's units' dump figures (the display build, wave A; verify/slots.json s03, s15, s71, s103), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-s4-unit-dump.js [--out <dir>].
// 1. The template's slots: the CSS (s03) and the script (s15) filled, the script registering its display and its four hooks (built-cell,
//    built-inspector, impact-section, impact-legend), guarded whole; the CSS on the palette's tokens; the template's inline scripts compile.
// 2. The script, run outside a browser over this job's fixture (verify/prp/s4-unit-dump/tracking-growth.plan.json) and the template's own
//    helpers: a unit's figure in its As built Cell (changed, unchanged, no dump, a removal in red, not recorded on a landed unit, nothing on a
//    unit to come or on an issue board); its inspector entry (the whole figure with the merge, or why none is recorded); the line at the head
//    of API changes only where two or more units changed a dump (filled and hollow points, steps, runs, a break, the units not drawn named),
//    never on an issue board or under another section; its Legend entries what was drawn; a point opening its unit as the board's one
//    selection (click, Enter, Space), a click on a Card letting it go, the selection surviving a live redraw; a malformed figure drawn as
//    not recorded, without throwing.
// 3. embed.js: each unit's figure mirrored from its own board's impact.dump (the contract's #67 example gives the unit.dump contract's
//    example), unchanged on a second embed, written again through the sub-issue's own embed, cleared when its board records none; a closed
//    tracking board keeps a figure whose unit's board records none, and still takes one that does; an issue board takes none.
// 4. check.js: a mirrored board says nothing of the figures; a stale, a missing and an orphan mirror each warn (DUMP MIRROR STALE), a
//    malformed figure and a figure on an issue board fail (DUMP MIRROR MALFORMED); a closed tracking board's orphan is not warned.
// 5. This job's fixture and fixture patch parse, are of the mirror's form, and the patch sets the standard tracking fixture's landed unit only.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm"), cp = require("child_process");

module.exports = function casesPrpS4UnitDump(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), targets = X.targets || [];
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const out = X.out || fs.mkdtempSync(path.join(os.tmpdir(), "prp-s4-unit-dump-")), sc = path.join(out, "prp-s4-unit-dump");
  fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const S = require(sk("verify/slots.js"));
  const H = rd(tp("templates/work/dashboard.html")), B = S.bodiesOf(H);
  const contract = f => JSON.parse(rd(sk("verify/fixtures/prp-contracts/" + f))).example;
  const DUMP = contract("impact.dump.json"), FIG = contract("unit.dump.json");
  const GROW = JSON.parse(rd(sk("verify/prp/s4-unit-dump/tracking-growth.plan.json")));
  const REPO = GROW.repo, KEY = n => `${REPO}#${n}`;
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const balanced = h => (h.match(/<div\b/g) || []).length === (h.match(/<\/div>/g) || []).length && (h.match(/<span\b/g) || []).length === (h.match(/<\/span>/g) || []).length && (h.match(/<g\b/g) || []).length === (h.match(/<\/g>/g) || []).length;

  /* ---------- 1. the slots ---------- */
  guard("the units' dump figures: the plan board template's slots", c => {
    const s15 = B.get("s15") || "", s03 = B.get("s03") || "";
    c.push(["the script slot registers the display and its four hooks", /addDisplay\(\{id:ID,/.test(s15) && ["built-cell", "built-inspector", "impact-section", "impact-legend"].every(h => s15.includes(`addHook("${h}",`)), s15.length]);
    c.push(["the script slot is guarded whole: an error in it never stops the board's script", /^\s*\/\*[\s\S]*?\*\/\s*try\{ \(function\(\)\{/.test(s15) && /\}\)\(\); \}catch\(e\)\{ displayError\(e\); \}\s*$/.test(s15)]);
    c.push(["the CSS slot styles the Cell's line, the line's box, its points and their selection", /\.dump-fig\{/.test(s03) && /\.dump-growth-box\{overflow-x:auto/.test(s03) && /\.pt\.same circle\{/.test(s03) && /\.pt\.sel circle\{/.test(s03)]);
    c.push(["the CSS slot uses the palette's tokens only, no literal colour", !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(s03)]);
    const scripts = [...H.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].filter(m => !/type="application\/json"/.test(m[1]));
    const bad = scripts.map((m, i) => { try { new vm.Script(m[2], { filename: `inline-${i}.js` }); return null; } catch (e) { return `${i}: ${e.message}`; } }).filter(Boolean);
    c.push(["the template's inline scripts compile", scripts.length > 0 && !bad.length, bad.join(" | ") || `${scripts.length} scripts`]);
    const outside = S.outside(H);
    c.push(["the hooks it draws through stand outside the slots", outside.includes('hook("built-cell",r)') && outside.includes('hook("built-inspector",r)') && outside.includes('hook("impact-section",s.key,xs)') && outside.includes('hook("impact-legend")')]);
  });

  /* ---------- 2. the script, outside a browser ---------- */
  const lift = name => { const m = new RegExp(`^const ${name}=.*$`, "m").exec(H); if (!m) throw new Error(`no const ${name}= in the template`); return m[0].replace(/^const /, "var "); };
  const STUBS = `var DISPLAYS=[],HOOKS={},SELECTION=null,CALLS=[],TRACKING=true,ROWS=[],PLAN={repo:${js(REPO)}};
    var issueKey=(repo,n)=>String(repo==null?"":repo)+"#"+n;
    var unitLanded=r=>!!(r&&r.asBuilt&&r.asBuilt.state==="landed");
    var unitHref=r=>r&&r.unit&&r.unit.issue?r.unit.issue+"-board/dashboard.html":null;
    var clink=s=>"<a class=\\"c\\"><code>"+esc(s)+"</code></a>";
    var ilink=n=>"<a class=\\"i\\">#"+esc(n)+"</a>";
    var pair=(n,t)=>"<a class=\\"i\\">#"+esc(n)+"</a> "+codeOnly(t);
    function addDisplay(d){ DISPLAYS.push(d); return true; }
    function addHook(n,f){ (HOOKS[n]=HOOKS[n]||[]).push(f); return true; }
    function hook(n){ const a=[].slice.call(arguments,1); return (HOOKS[n]||[]).map(f=>f.apply(null,a)).join(""); }
    function selectKey(k,from){ SELECTION=k==null?null:{key:String(k),from:from||null}; CALLS.push(["select",k==null?null:String(k),from||null]); return SELECTION; }
    function displayError(e){ CALLS.push(["error",String(e&&e.message||e)]); }
    var document={listeners:{},addEventListener(t,f){ (this.listeners[t]=this.listeners[t]||[]).push(f); }};`;
  const load = rows => { const ctx = {}; vm.createContext(ctx);
    vm.runInContext([STUBS, lift("esc"), lift("plural"), lift("codeOnly")].join("\n"), ctx);
    vm.runInContext(B.get("s15") || "", ctx, { filename: "slot-s15.js" }); ctx.ROWS = copy(rows || GROW.rows); return ctx; };
  const call = (ctx, expr) => vm.runInContext(expr, ctx);
  const row = (ctx, id) => `ROWS.find(r=>r.id===${js(id)})`;
  const cell = (ctx, id) => call(ctx, `hook("built-cell",${row(ctx, id)})`), insp = (ctx, id) => call(ctx, `hook("built-inspector",${row(ctx, id)})`);
  const sec = (ctx, key) => call(ctx, `hook("impact-section",${js(key || "api")},[])`), leg = ctx => call(ctx, `hook("impact-legend")`);

  guard("a unit's figure in its As built Cell and its inspector entry", c => {
    const ctx = load();
    c.push(["a unit whose merge changed a dump: its classes and members at the base → after, with what was added and removed", cell(ctx, "http-core") === `<div class="dump-fig">ABI dump · <b>96 → 173</b> classes (+77 −0) · <b>540 → 866</b> members (+326 −0)</div>`, cell(ctx, "http-core")]);
    c.push(["a removal: its count in red beside its minus sign", cell(ctx, "url-policy").includes(`classes (+7 <span class="dump-rm">−1</span>)`) && cell(ctx, "url-policy").includes(`members (+36 <span class="dump-rm">−4</span>)`), cell(ctx, "url-policy")]);
    c.push(["a unit whose merge changed no dump: said so, with its classes", cell(ctx, "build-logic") === `<div class="dump-fig">ABI dump · the 3 ABI dumps did not change: <b>96</b> classes, 540 members</div>`, cell(ctx, "build-logic")]);
    c.push(["a landed unit with no figure: not recorded, in words", cell(ctx, "test-support") === `<div class="dump-fig none">ABI dump · not recorded</div>`, cell(ctx, "test-support")]);
    c.push(["a unit to come with no figure: nothing in its Cell", cell(ctx, "okhttp-transport") === ""]);
    const ctx2 = load(); call(ctx2, `ROWS[0].unit.dump={merge:"8122af7",dumps:0,changed:false,lines:[0,0],classes:[0,0],members:[0,0],added:{classes:0,members:0},removed:{classes:0,members:0}}`);
    c.push(["no ABI dump in the repository: said so", cell(ctx2, "build-logic").includes("no ABI dump in this repository at its merge")]);
    const i1 = insp(ctx, "http-core");
    c.push(["its inspector entry: the whole figure, lines included, the merge it was read at, its dumps summed, a link to its board", i1.startsWith("<dt>ABI dump at its merge</dt><dd>") && i1.includes("1210 → 1767 lines · <b>96 → 173</b> classes") && i1.includes(`read at its merge <a class="c"><code>5a6b7c8</code></a>, summed over its 4 dumps`) && i1.includes(`<a href="62-board/dashboard.html">board</a>`), i1]);
    c.push(["unchanged: no link to the board's dumps", !insp(ctx, "build-logic").includes("board</a>")]);
    c.push(["a landed unit with none: not recorded; a unit to come: recorded when it lands", insp(ctx, "test-support").includes("Not recorded for this unit.") && insp(ctx, "okhttp-transport").includes("Not recorded yet: it is recorded when the unit lands.")]);
    const ctx3 = load(); call(ctx3, `TRACKING=false`);
    c.push(["an issue board: nothing in a Cell or the inspector", cell(ctx3, "http-core") === "" && insp(ctx3, "http-core") === ""]);
    call(ctx, `ROWS.push({id:"plain",name:"no unit"})`);
    c.push(["a Row that is not a unit: nothing", cell(ctx, "plain") === "" && insp(ctx, "plain") === ""]);
    const ctx4 = load(); call(ctx4, `ROWS[2].unit.dump={merge:"5a6b7c8",dumps:"four",classes:[1]}`); call(ctx4, `ROWS[1].unit.dump=[1,2]`);
    c.push(["a malformed figure: drawn as not recorded, without throwing", cell(ctx4, "http-core") === `<div class="dump-fig none">ABI dump · not recorded</div>` && cell(ctx4, "java-floor").includes("not recorded") && !ctx4.CALLS.some(x => x[0] === "error")]);
  });

  guard("the line at the head of Consequences → API changes, and its Legend", c => {
    const ctx = load(), h = sec(ctx);
    c.push(["drawn under API changes on a tracking board where two units changed a dump, its markup balanced", h.startsWith(`<div class="dump-growth">`) && balanced(h), h.slice(0, 200)]);
    c.push(["its lede: what it shows and how many of the units drawn changed a dump", h.includes("The classes in the ABI dumps after each unit's merge, in landing order: 2 of 4 units drawn changed a dump.")]);
    const pts = [...h.matchAll(/<g class="pt( same)?"[^>]*data-sel-key="([^"]+)"/g)];
    c.push(["one point per unit with a figure, in landing order, keyed by its issue", js(pts.map(m => m[2])) === js([KEY(61), KEY(47), KEY(62), KEY(64)]), js(pts.map(m => m[2]))]);
    c.push(["hollow where its merge changed no dump, filled where it changed one", js(pts.map(m => !!m[1])) === js([true, true, false, false])]);
    c.push(["each point a button with its figure in words", h.includes(`aria-label="#62 webtools-http common core: classes 96 → 173, 77 added, 0 removed"`) && h.includes(`aria-label="#61 Shared build logic: the dumps did not change, 96 classes"`) && (h.match(/role="button" tabindex="0" aria-pressed="false"/g) || []).length === 4]);
    c.push(["two steps, two runs, one break (the base of #64 is not the classes after #62)", (h.match(/class="step"/g) || []).length === 2 && (h.match(/class="run"/g) || []).length === 2]);
    c.push(["the added classes above a point, a removal in red beside them, the classes after under it, the base at a step's foot", h.includes(`>+77</text>`) && h.includes(`<text class="rm"`) && h.includes(`>−1</text>`) && h.includes(`>181</text>`) && h.includes(`>175</text>`) && h.includes(`>96</text>`)]);
    c.push(["no scale drawn: no grid line and no figure but the recorded counts", !/class="grid"/.test(h) && [...h.matchAll(/<text[^>]*>(\d+)<\/text>/g)].every(m => ["96", "173", "175", "181"].includes(m[1])), js([...h.matchAll(/<text[^>]*>(\d+)<\/text>/g)].map(m => m[1]))]);
    c.push(["the units not drawn named in words: the landed one not recorded, those still to land counted", h.includes(`Not drawn: not recorded for <a class="i">#63</a>; 6 units still to land.`)]);
    c.push(["in a box of its own that scrolls sideways, at a width of its own", /<div class="dump-growth-box"><svg class="dump-growth-svg" width="320" height="170"/.test(h)]);
    c.push(["not under another section of Consequences", sec(ctx, "downstream") === "" && sec(ctx, "adaptation") === "" && sec(ctx, "conversion") === ""]);
    const k = leg(ctx);
    c.push(["its Legend: filled and hollow points, the step, the run, the break, the removal, no scale", ['<i class="dump-pt"></i>', '<i class="dump-pt same"></i>', '<i class="dump-step"></i>', '<i class="dump-run"></i>', "a break in the line", '<span class="dump-rm">"−n"</span>', "no scale:"].every(s => k.includes(s)) && balanced(k), k]);
    const one = load(); call(one, `ROWS.find(r=>r.id==="url-policy").unit.dump.changed=true; delete ROWS.find(r=>r.id==="url-policy").unit.dump`);
    c.push(["one unit changed a dump: no line, no Legend entry", sec(one) === "" && leg(one) === ""]);
    const nob = load(); call(nob, `ROWS.find(r=>r.id==="url-policy").unit.dump.classes=[173,179]; ROWS.find(r=>r.id==="url-policy").unit.dump.added.classes=7; ROWS.find(r=>r.id==="url-policy").unit.dump.removed={classes:1,members:0}`);
    const hn = sec(nob), kn = leg(nob);
    c.push(["no break where each base is the classes after the unit before: three runs, no break entry", (hn.match(/class="run"/g) || []).length === 3 && !kn.includes("a break in the line") && !hn.includes(">173</text><text") , kn]);
    const iss = load(); call(iss, `TRACKING=false`);
    c.push(["an issue board: no line, no Legend entry", sec(iss) === "" && leg(iss) === ""]);
    const nod = load(); call(nod, `ROWS.forEach(r=>{ if(r.unit.dump) r.unit.dump={merge:r.unit.dump.merge,dumps:0,changed:false,lines:[0,0],classes:[0,0],members:[0,0],added:{classes:0,members:0},removed:{classes:0,members:0}}; })`);
    c.push(["no ABI dump at any unit's merge: no line", sec(nod) === "" && leg(nod) === ""]);
  });

  guard("a point in the inspector, and the board's one selection", c => {
    const ctx = load(), ins = k => call(ctx, `DISPLAYS[0].inspect(${js(k)})`);
    const h = ins(KEY(64));
    c.push(["its entry: the unit, its place in the line, its whole figure", h.includes(`<div class="kicker">UNIT 5 · ABI DUMP</div>`) && h.includes("Drawn 4 of 4 at the head of Consequences → API changes, in landing order.") && h.includes("1790 → 1850 lines") && h.includes(`<dt>Unit</dt><dd>5. <a class="i">#64</a> url-policy</dd>`), h]);
    c.push(["an unknown key: no entry", ins(KEY(999)) === "" && ins("other") === ""]);
    const el = (map, attrs) => ({ closest: s => map[s] || null, getAttribute: k => (attrs || {})[k] || null });
    const pt = el({}, { "data-sel-key": KEY(62) }); pt.closest = s => s === ".dump-growth-svg .pt[data-sel-key]" ? pt : null;
    const ev = (target, key) => ({ target, key, prevented: false, preventDefault() { this.prevented = true; } });
    ctx.CALLS.length = 0; ctx.document.listeners.click[0](ev(el({ ".dump-growth-svg .pt[data-sel-key]": pt })));
    c.push(["a click on a point chooses its unit as the board's selection, from this display", js(ctx.CALLS) === js([["select", KEY(62), "s4-unit-dump"]]), js(ctx.CALLS)]);
    ctx.CALLS.length = 0; const card = el({ "#impact-body .icard": {} }); ctx.document.listeners.click[0](ev(card));
    c.push(["a click on a Card of Consequences lets this display's selection go", js(ctx.CALLS) === js([["select", null, null]])]);
    ctx.CALLS.length = 0; ctx.document.listeners.click[0](ev(card));
    c.push(["a click on a Card with no selection of this display's changes nothing", ctx.CALLS.length === 0]);
    ctx.CALLS.length = 0; const k1 = ev(pt, "Enter"), k2 = ev(pt, " "); ctx.document.listeners.keydown[0](k1); ctx.document.listeners.keydown[0](k2);
    c.push(["Enter and Space on a point choose it too", k1.prevented && k2.prevented && js(ctx.CALLS) === js([["select", KEY(62), "s4-unit-dump"], ["select", KEY(62), "s4-unit-dump"]])]);
    ctx.CALLS.length = 0; ctx.document.listeners.keydown[0](ev(pt, "a")); ctx.document.listeners.click[0](ev({}));
    c.push(["another key, or a click anywhere else, changes nothing and throws nothing", ctx.CALLS.length === 0]);
    /* a live redraw: a unit lands between two drawn, the same key drawn again and its entry redrawn from the new data */
    const before = ins(KEY(62));
    call(ctx, `ROWS.find(r=>r.id==="test-support").unit.dump={merge:"6d7e8f9",dumps:4,changed:false,lines:[1767,1767],classes:[173,173],members:[866,866],added:{classes:0,members:0},removed:{classes:0,members:0}}`);
    const h2 = sec(ctx), after = ins(KEY(62));
    c.push(["the selection survives a live redraw: the same key drawn on its point, its entry drawn again with the new data", h2.includes(`data-sel-key="${KEY(62)}"`) && after.includes("Drawn 3 of 5") && before.includes("Drawn 3 of 4") && h2.includes("2 of 5 units drawn")]);
  });

  /* ---------- 3 and 4. embed.js and check.js ---------- */
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env: { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") }, windowsHide: true, timeout: 100000 });
  const TRK = JSON.parse(rd(sk("verify/fixtures/tracking.plan.json"))), SUB = JSON.parse(rd(sk("verify/fixtures/sub-issue.plan.json")));
  let n = 0;
  /* a tree holding the tracking board and the board of its unit #67 (call-budget), its impact.dump the contract's example (or as given) */
  const tree = (o) => { o = o || {}; const root = path.join(sc, `t-${++n}`), tdir = path.join(root, ...TRK.folder.split("/"));
    fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true }); fs.mkdirSync(tdir, { recursive: true });
    const T = copy(TRK); if (o.track) o.track(T);
    fs.writeFileSync(path.join(tdir, "plan.json"), JSON.stringify(T, null, 2) + "\n"); fs.writeFileSync(path.join(tdir, "dashboard.html"), H);
    let sdir = null;
    if (o.sub !== false) { const P = copy(SUB); P.issue = 67; P.slug = "67-call-budget"; P.folder = `${TRK.folder}/67-call-budget`; P.parent = { issue: TRK.issue, board: "../dashboard.html" };
      P.impact = P.impact || {}; if (o.dump === null) delete P.impact.dump; else P.impact.dump = copy(o.dump || DUMP);
      sdir = path.join(tdir, "67-call-budget"); fs.mkdirSync(sdir, { recursive: true });
      fs.writeFileSync(path.join(sdir, "plan.json"), JSON.stringify(P, null, 2) + "\n"); fs.writeFileSync(path.join(sdir, "dashboard.html"), H); }
    return { root, tdir, sdir }; };
  const embed = d => { const e = run(sk("plan/scripts/embed.js"), [d]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(0, 400)); return e.stdout + e.stderr; };
  const unitOf = (d, issue) => (JSON.parse(rd(path.join(d, "plan.json"))).rows.find(r => r.unit && r.unit.issue === issue) || {}).unit || {};
  const setJson = (d, f) => { const p = path.join(d, "plan.json"), o = JSON.parse(rd(p)); f(o); fs.writeFileSync(p, JSON.stringify(o, null, 2) + "\n"); };

  guard("embed.js: each unit's figure mirrored from its own board", c => {
    const t = tree(), o1 = embed(t.tdir);
    c.push(["the contract's impact.dump of #67 gives the unit.dump contract's example, in its order", js(unitOf(t.tdir, 67).dump) === js(FIG), js(unitOf(t.tdir, 67).dump)]);
    c.push(["the change is named in embed's output", o1.includes("#67: dump figure mirrored from its board (classes 77 → 120, merge 5f221ce)"), o1.slice(0, 600)]);
    c.push(["only the unit whose board is in the tree takes one", JSON.parse(rd(path.join(t.tdir, "plan.json"))).rows.filter(r => r.unit && r.unit.dump).length === 1]);
    const o2 = embed(t.tdir);
    c.push(["a second embed changes no figure", !o2.includes("dump figure"), o2.slice(0, 300)]);
    const D2 = copy(DUMP); D2.dumps.push({ path: "webtools-feeds/api/webtools-feeds.api", module: "webtools-feeds", changed: false, before: { lines: 321, classes: 38, members: 207 }, after: { lines: 321, classes: 38, members: 207 }, classes: { added: [], removed: [] }, members: { added: 0, removed: [] }, addedKinds: {}, seams: [] });
    setJson(t.sdir, P => { P.impact.dump = D2; }); embed(t.sdir);
    const u2 = unitOf(t.tdir, 67).dump;
    c.push(["the sub-issue's own embed writes it again on its tracking board, summed over its dumps", !!u2 && u2.dumps === 2 && js(u2.classes) === js([115, 158]) && js(u2.lines) === js([878, 1213]) && u2.changed === true && u2.added.classes === 43, js(u2)]);
    setJson(t.sdir, P => { delete P.impact.dump; }); const o3 = embed(t.tdir);
    c.push(["cleared when its board records none", !("dump" in unitOf(t.tdir, 67)) && o3.includes("#67: dump figure mirror cleared"), o3.slice(0, 400)]);
    const nd = tree({ dump: { computed: { base: "85cfbbe", merge: "806ce8e", from: "git" }, dumps: [] } }); embed(nd.tdir);
    c.push(["no ABI dump in the repository: dumps 0, nothing changed", js(unitOf(nd.tdir, 67).dump) === js({ merge: "806ce8e", dumps: 0, changed: false, lines: [0, 0], classes: [0, 0], members: [0, 0], added: { classes: 0, members: 0 }, removed: { classes: 0, members: 0 } }), js(unitOf(nd.tdir, 67).dump)]);
    const bad = tree({ dump: { computed: { from: "git" }, dumps: [] } }); embed(bad.tdir);
    c.push(["a record with no merge commit gives no figure", !("dump" in unitOf(bad.tdir, 67))]);
    const closed = tree({ dump: null, track: T => { T.status = "built"; T.rows.find(r => r.id === "build-logic").unit.dump = copy(FIG); } });
    const oc = embed(closed.tdir);
    c.push(["a closed tracking board keeps a figure whose unit's board records none", js(unitOf(closed.tdir, 61).dump) === js(FIG) && !oc.includes("dump figure mirror cleared"), oc.slice(0, 300)]);
    setJson(closed.sdir, P => { P.impact.dump = copy(DUMP); }); embed(closed.tdir);
    c.push(["and still takes one whose unit's board records it", js(unitOf(closed.tdir, 67).dump) === js(FIG)]);
    const lone = tree({ sub: false }); setJson(lone.tdir, T => { T.kind = "issue"; (T.rows || []).forEach(r => { if (r.unit) delete r.unit.dump; }); }); const ol = embed(lone.tdir);
    c.push(["an issue board takes none", !ol.includes("dump figure") && JSON.parse(rd(path.join(lone.tdir, "plan.json"))).rows.every(r => !r.unit || !("dump" in r.unit))]);
  });

  guard("check.js: the units' dump figures, their form and their mirror", c => {
    const check = d => { const r = run(sk("plan/scripts/check.js"), [d]); return { status: r.status, text: (r.stdout || "") + (r.stderr || "") }; };
    const mine = s => s.split(/\r?\n/).filter(l => /DUMP MIRROR/.test(l));
    const t = tree(); embed(t.tdir); const base = check(t.tdir);
    c.push(["a mirrored board: no word on the figures", !mine(base.text).length, mine(base.text).join(" | ")]);
    setJson(t.tdir, T => { const u = T.rows.find(r => r.unit && r.unit.issue === 67).unit; u.dump.lines = [557, 900]; });
    const r1 = check(t.tdir), l1 = mine(r1.text);
    /* plan.json is changed here without an embed (which would mend the figure), so the board's embedded copy differs and fails on its own: the
       figure's line is held to be a warning, never a failure */
    c.push(["a figure that differs from its board's: a warning naming the unit, not a failure", l1.length === 1 && /^\s*warn\b/i.test(l1[0]) && l1[0].includes("DUMP MIRROR STALE: rows(call-budget).unit.dump (#67) differs from its board's dump figure"), l1.join(" | ") || r1.text.slice(-300)]);
    setJson(t.tdir, T => { delete T.rows.find(r => r.unit && r.unit.issue === 67).unit.dump; });
    const r2 = check(t.tdir), l2 = mine(r2.text);
    c.push(["a missing figure: a warning", l2.length === 1 && /^\s*warn\b/i.test(l2[0]) && l2[0].includes("is missing: its board records a dump figure"), l2.join(" | ")]);
    setJson(t.tdir, T => { T.rows.find(r => r.id === "build-logic").unit.dump = copy(FIG); });
    const r3 = check(t.tdir), l3 = mine(r3.text);
    c.push(["a figure no board in the tree records: a warning that embed.js would clear it", l3.some(l => l.includes("rows(build-logic).unit.dump (#61) is a mirror embed.js would clear")), l3.join(" | ")]);
    const forms = [["a string", "x"], ["a key it does not hold", { ...copy(FIG), path: "a/api/a.api" }], ["no merge", { ...copy(FIG), merge: "" }], ["a pair of three", { ...copy(FIG), classes: [1, 2, 3] }],
      ["changed with nothing moved", { ...copy(FIG), added: { classes: 0, members: 0 }, classes: [77, 77] }], ["classes that do not add up", { ...copy(FIG), classes: [77, 121] }], ["counts with no dump", { ...copy(FIG), dumps: 0 }]];
    const fx = tree({ sub: false }); const res = forms.map(([w, v]) => { setJson(fx.tdir, T => { T.rows.find(r => r.id === "build-logic").unit.dump = v; }); const r = check(fx.tdir), l = mine(r.text); return [w, r.status, l.find(x => /FAIL/.test(x) && x.includes("DUMP MIRROR MALFORMED: rows[0] (build-logic).unit.dump"))]; });
    c.push(["a malformed figure fails, naming the field, for each wrong form", res.every(x => x[1] === 1 && !!x[2]), js(res.filter(x => x[1] !== 1 || !x[2]))]);
    const iss = tree({ sub: false }); setJson(iss.tdir, T => { T.kind = "issue"; T.rows[0].unit.dump = copy(FIG); });
    const r4 = check(iss.tdir), l4 = mine(r4.text);
    c.push(["a figure on a board that is not a tracking board fails", r4.status === 1 && l4.some(l => /FAIL/.test(l) && l.includes("on a board that is not a tracking board")), l4.join(" | ")]);
    const cl = tree({ dump: null, track: T => { T.status = "built"; T.rows.find(r => r.id === "build-logic").unit.dump = copy(FIG); } });
    const r5 = check(cl.tdir), l5 = mine(r5.text);
    c.push(["a closed tracking board: a figure whose unit's board is not in the tree is not warned", !l5.some(l => l.includes("rows(build-logic)")), l5.join(" | ")]);
  });

  /* ---------- 5. this job's fixture and patch ---------- */
  guard("this job's fixture and fixture patch", c => {
    const dir = sk("verify/prp/s4-unit-dump"), files = fs.readdirSync(dir).sort();
    c.push(["one fixture: a tracking board with units landed in landing order", js(files) === js(["tracking-growth.plan.json"]) && GROW.kind === "tracking" && GROW.rows.slice(0, 5).every(r => r.asBuilt && r.asBuilt.state === "landed"), js(files)]);
    const figs = GROW.rows.filter(r => r.unit && r.unit.dump).map(r => r.unit.dump);
    const ok = m => m.classes[0] + m.added.classes - m.removed.classes === m.classes[1] && m.changed === (m.added.classes + m.added.members + m.removed.classes + m.removed.members > 0) && js(Object.keys(m)) === js(Object.keys(FIG));
    c.push(["its four figures are of the mirror's form, in the contract's order, and add up", figs.length === 4 && figs.every(ok)]);
    const pt = JSON.parse(rd(sk("verify/fixtures/prp-patches/s4-unit-dump.json")));
    c.push(["the patch is this job's and sets one path: the standard tracking fixture's first unit's figure", pt.owner === "s4-unit-dump" && pt.set.length === 1 && pt.set[0].file === "verify/fixtures/tracking.plan.json" && pt.set[0].path === "rows[0].unit.dump" && ok(pt.set[0].value)]);
    const o = JSON.parse(S.patchText(pt.set[0].file, rd(sk(pt.set[0].file)), pt.set));
    c.push(["it applies onto the landed unit the standard fixture holds", o.rows[0].id === "build-logic" && o.rows[0].asBuilt.state === "landed" && js(o.rows[0].unit.dump) === js(pt.set[0].value)]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-s4-unit-dump");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out, targets: [{ name: "templates/work/dashboard.html", path: sk("templates/work/dashboard.html") }] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
