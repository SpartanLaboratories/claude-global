// The cases of the as-built statements by their state on an issue board's As built → Final state (the display build, wave A; verify/slots.json
// s11, s12, s23, s99), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-statements-strip.js [--out <dir>].
// 1. The template's slots: the CSS (s11) and the script (s23) filled, the script registering its display on its host (slot-s12, on Final state
//    under its lede, before the Rows' filter) with no hook; the markup slot (s12) left empty, so the host stands empty until it draws; the feature
//    probe (statements-sharebar) finds it on the issue board template, misses it with the script slot holding something else, passes a board
//    drawn before (no displays block, or its script slot empty: drawnBefore(h, null) || slotEmpty(h, "s23")), and is for issue and tracking
//    boards only, each other type with its reason.
// 2. The script, run outside a browser over the template's own helpers and this job's fixtures: the statements counted by their state, one
//    ShareBar with a part per state drawn, the figure in words ("2 of 44 not as planned"; "so far" while the run is live; "all n as planned"),
//    a Button per part, a one-line Legend of the ink ring a chosen part takes; nothing drawn while no statement is recorded, nor on a
//    tracking board; unit Rows and malformed statements left out.
// 3. The inspector and the board's one selection: a part's statements Row by Row, each with its section chip and its number in a numbered
//    list, each Row's name opening its As built entry; a list of keys; an unknown key none; a click on a part (on the ShareBar or its Button)
//    choosing it from this display, a click on a Row's name or an As built Card letting it go; the selection drawn again after a live redraw.
// 4. This job's fixtures (verify/prp/statements-strip/) parse and pass check.js.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm"), cp = require("child_process");

module.exports = function casesPrpStatementsStrip(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), targets = X.targets || [];
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const out = X.out || fs.mkdtempSync(path.join(os.tmpdir(), "prp-statements-strip-")), sc = path.join(out, "prp-statements-strip");
  fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const S = require(sk("verify/slots.js")), F = require(sk("system/scripts/features.js"));
  const H = rd(tp("templates/work/dashboard.html")), B = S.bodiesOf(H);
  const FX = f => JSON.parse(rd(sk("verify/prp/statements-strip/" + f)));
  const ID = "statements-strip", K = k => "stmt-state:" + k;
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  /* ---------- 1. the slots and the probe ---------- */
  guard("the as-built statements by their state: the issue board template's slots and the feature probe (statements-sharebar)", c => {
    const s23 = B.get("s23") || "", s11 = B.get("s11") || "", s12 = B.get("s12");
    c.push(["the script slot registers the display on its host, slot-s12, with no hook", /addDisplay\(\{id:ID,host:"slot-s12",draw,/.test(s23) && /const ID="statements-strip"/.test(s23) && !/addHook\(/.test(s23), s23.length]);
    c.push(["the script slot is guarded whole: an error in it never stops the board's script", /^\s*\/\*[\s\S]*?\*\/\s*try\{ \(function\(\)\{/.test(s23) && /\}\)\(\); \}catch\(e\)\{ displayError\(e\); \}\s*$/.test(s23)]);
    c.push(["the markup slot is left empty: the host stands empty (and hidden) until the display draws", s12 === "" && /<div class="slot-host" id="slot-s12"><!-- slot s12 begin --><!-- slot s12 end --><\/div>/.test(H)]);
    const fin = (/<div class="bsub" role="tabpanel" id="p-built-final"[\s\S]*?<\/div>\s*<div class="bsub"/.exec(H) || [""])[0];
    c.push(["its host is on Final state, under the lede, before the Rows' filter", /<p class="lede">[^<]*<\/p>\s*<div class="slot-host" id="slot-s12">[\s\S]*?<\/div>\s*<div class="ctl" id="built-ctl">/.test(fin)]);
    c.push(["the CSS slot styles the block, its ShareBar, its figure and its Buttons, a chosen part ringed in ink", /\.stmt-sharebar\{/.test(s11) && /\.stmt-sharebar \.seg-bar\{display:flex;/.test(s11) && /\.stmt-sharebar \.seg-bar i\.sel\{outline:2px solid var\(--ink\)/.test(s11) && /\.stmt-sharebar \.sharebar-part\.sel\{border-color:var\(--ink\)\}/.test(s11) && /\.stmt-sharebar \.sharebar-part:focus-visible\{/.test(s11) && /\.stmt-sharebar \.sharebar-row\{display:flex;flex-wrap:wrap;/.test(s11)]);
    c.push(["the CSS slot uses the palette's tokens only, no literal colour", !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(s11)]);
    c.push(["no slot marker text inside the bodies (a comment naming a marker would split a slot)", ![s11, s23].some(b => /slot s\d+ (begin|end)/.test(b))]);
    const miss = F.probe(H, "plan-board").map(m => m.id);
    c.push(["the probe finds it on the issue board template", !miss.includes("statements-sharebar"), js(miss)]);
    const other = S.withBodies(H, new Map([["s23", "\n/* another display */\n"]])), m2 = F.probe(other, "plan-board").find(m => m.id === "statements-sharebar");
    c.push(["the probe misses it with the script slot holding something else, saying what is missing, dated by the wave (PRP_SINCE.A)", !!m2 && /slot-s12/.test(m2.why) && /\(template since dashboards-skill\/(\d+|wave-A)\)/.test(F.line(m2)), m2 && F.line(m2)]);
    const f = F.FEATURES.find(x => x.id === "statements-sharebar");
    const empty = S.withBodies(H, new Map([["s23", "\n"]])), noBlock = other.replace(/\/\* displays:begin\b/g, "/* displays-gone");
    c.push(["the probe passes a board drawn before the slots (no displays block) and one whose script slot stands empty (drawn on an earlier template)", f.test(noBlock) === true && f.test(empty) === true && f.test(other) !== true]);
    const s99 = (S.bodiesOf(rd(sk("system/scripts/features.js"))).get("s99")) || "";
    c.push(["the probe takes the hookless form of the convention: drawnBefore(h, null) || slotEmpty(h, \"s23\") || need(…), since PRP_SINCE.A", /test: h => drawnBefore\(h, null\) \|\| slotEmpty\(h, "s23"\) \|\| \(s => \{/.test(s99) && /since: PRP_SINCE\.A,/.test(s99), s99.slice(0, 200)]);
    c.push(["the probe is for issue and tracking boards only, each other type with its reason", !!f && js(f.types) === js(["plan-board"]) && ["system", "supersystem", "work-board"].every(k => f.notFor && typeof f.notFor[k] === "string" && f.notFor[k].length > 10) && !F.applicable("work-board").includes(f) && !F.applicable("org-work-board").includes(f)]);
  });

  /* ---------- 2. the script, outside a browser ---------- */
  const lift = name => { const m = new RegExp(`^const ${name}=.*$`, "m").exec(H); if (!m) throw new Error(`no const ${name}= in the template`); return m[0].replace(/^const /, "var "); };
  const states = (() => { const a = H.indexOf("const STATES={"), e = H.indexOf("}};", a); if (a < 0 || e < 0) throw new Error("no STATES in the template"); return H.slice(a, e + 3).replace(/^const /, "var "); })();
  const STUBS = `var DISPLAYS=[],SELECTION=null,CALLS=[],ROWS=[],TRACKING=false,LANDED=true,STOPPED=false,INSPECTED=null;
    var rich=s=>codeOnly(s);
    var stmtRef=(s,row,col,i)=>s&&s.ref?' <a class="section-chip" href="'+esc(s.ref)+'" data-row="'+esc(row)+'" data-col="'+col+'" data-i="'+i+'">§</a>':"";
    function addDisplay(d){ DISPLAYS.push(d); return true; }
    function addHook(){ CALLS.push(["hook"]); return true; }
    function selectKey(k,from){ SELECTION=k==null?null:{key:String(k),from:from||null}; CALLS.push(["select",k==null?null:String(k),from||null]); return SELECTION; }
    function inspectBuilt(r){ CALLS.push(["built",r&&r.id]); }
    function displayError(e){ CALLS.push(["error",String(e&&e.message||e)]); }
    var document={listeners:{},addEventListener(t,f){ (this.listeners[t]=this.listeners[t]||[]).push(f); }};`;
  const load = () => { const ctx = {}; vm.createContext(ctx);
    vm.runInContext([lift("esc"), lift("codeOnly"), lift("plural"), lift("pill"), states, lift("STMT_STATES"), lift("stmtsRaw"), lift("stmtOk"), STUBS].join("\n"), ctx);
    vm.runInContext(B.get("s23") || "", ctx, { filename: "slot-s23.js" }); return ctx; };
  const el = () => ({ innerHTML: "\u0000unset" });
  const draw = ctx => { const e = el(); ctx.DISPLAYS[0].draw(e); return e.innerHTML; };
  const has = ctx => ctx.DISPLAYS[0].has();
  const ins = (ctx, k) => ctx.DISPLAYS[0].inspect(k);
  const balanced = h => ["div", "span", "button", "dl", "ol", "li", "dd", "dt", "p", "a", "b"].every(t => (h.match(new RegExp(`<${t}\\b`, "g")) || []).length === (h.match(new RegExp(`</${t}>`, "g")) || []).length);
  const DEV = FX("deviated.plan.json"), NONE = FX("none-recorded.plan.json");
  /* the deviated fixture's counts, from its data */
  const tally = d => { const t = { "as-planned": 0, amended: 0, deviated: 0 }; d.rows.forEach(r => ((r.asBuilt || {}).statements || []).forEach(s => { t[s.state]++; })); return t; };

  guard("the as-built statements by their state: the ShareBar, the figure in words and the Buttons, drawn from the recorded statements", c => {
    const ctx = load(), t = tally(DEV), N = t["as-planned"] + t.amended + t.deviated;
    c.push(["the display registered once, no hook, one click listener on the document", ctx.DISPLAYS.length === 1 && ctx.DISPLAYS[0].id === ID && ctx.DISPLAYS[0].host === "slot-s12" && !ctx.CALLS.some(x => x[0] === "hook") && (ctx.document.listeners.click || []).length === 1]);
    ctx.ROWS = copy(DEV.rows); const h = draw(ctx);
    c.push(["the fixture records all three states", t["as-planned"] > 0 && t.amended > 0 && t.deviated === 2, js(t)]);
    c.push(["the lede: one plain line of decided words, at most 130 characters", /<p class="lede sharebar-lede">Every As built statement by its state; click a part for its statements in the inspector\.<\/p>/.test(h) && "Every As built statement by its state; click a part for its statements in the inspector.".length <= 130]);
    const bar = (/<div class="seg-bar"[\s\S]*?<\/div>/.exec(h) || [""])[0], parts = [...bar.matchAll(/<i class="(\w+)" style="flex:(\d+) 1 0" data-sel-key="([^"]+)"/g)].map(m => [m[1], +m[2], m[3]]);
    c.push(["one ShareBar, a part per state in the marks' order (as planned, amended, deviated), each as long as its count, in its status colour", js(parts) === js([["good", t["as-planned"], K("as-planned")], ["warning", t.amended, K("amended")], ["serious", t.deviated, K("deviated")]]), js(parts)]);
    c.push(["the ShareBar's words for a screen reader", bar.includes(`role="img" aria-label="${N} statements: ${t["as-planned"]} as planned, ${t.amended} amended, ${t.deviated} deviated"`), bar.slice(0, 200)]);
    c.push(["the figure in words: how many of all are not as planned", h.includes(`<span class="sharebar-figure"><b>${t.amended + t.deviated} of ${N}</b> not as planned</span>`), (/<span class="sharebar-figure">.*?<\/span><\/div>/.exec(h) || [""])[0]]);
    const btns = [...h.matchAll(/<button type="button" class="sharebar-part" data-sel-key="([^"]+)" aria-pressed="false"[^>]*>([\s\S]*?)<\/button>/g)];
    c.push(["a Button per part, its mark and its count, unpressed until chosen", btns.length === 3 && btns[0][1] === K("as-planned") && btns[0][2].includes(`<span class="verdict-pill good"><i aria-hidden="true">✓</i>${t["as-planned"]} as planned</span>`) && btns[2][2].includes(`<span class="verdict-pill serious"><i aria-hidden="true">≠</i>2 deviated</span>`), btns.map(b => b[2]).join(" | ")]);
    c.push(["each Button says what it does and what its state means", /aria-label="2 statements deviated: show them in the inspector" title="the decision itself changed; each difference listed"/.test(h)]);
    c.push(["under the Buttons, a one-line Legend of the ink ring a chosen part takes, drawn always with the block", (h.match(/<div class="legend sharebar-key">/g) || []).length === 1 && h.includes('<span><i class="sharebar-chosen" aria-hidden="true"></i>ringed in ink: the part whose statements the inspector shows, on the ShareBar and its Button</span>') && h.indexOf("sharebar-key") > h.lastIndexOf("sharebar-part")]);
    c.push(["the CSS draws the Legend's key as the chosen part is drawn: an ink outline", /\.stmt-sharebar \.legend i\.sharebar-chosen\{border:0;background:var\(--line\);outline:2px solid var\(--ink\);outline-offset:1px\}/.test(B.get("s11") || "")]);
    c.push(["has(): something to draw", has(ctx) === true]);
    c.push(["the markup is balanced and carries no literal colour", balanced(h) && !/#[0-9a-f]{3,8}\b|rgba?\(|background:/i.test(h)]);
    ctx.LANDED = false; ctx.STOPPED = false;
    c.push(["while the run is live: \"so far\"", draw(ctx).includes(` not as planned so far</span>`)]);
    ctx.STOPPED = true;
    c.push(["a stopped run: no \"so far\"", !draw(ctx).includes("so far")]);
    ctx.LANDED = true; ctx.STOPPED = false;
    const allOk = copy(DEV.rows); allOk.forEach(r => ((r.asBuilt || {}).statements || []).forEach(s => { s.state = "as-planned"; })); ctx.ROWS = allOk; const h2 = draw(ctx);
    c.push(["every statement as planned: \"all n as planned\", one part, one Button", h2.includes(`<b>all ${N}</b> as planned</span>`) && (h2.match(/data-sel-key=/g) || []).length === 2]);
    ctx.ROWS = [{ id: "a", name: "A", asBuilt: { statements: [{ text: "Built.", state: "as-planned" }] } }];
    c.push(["one statement: \"1 of 1 as planned\"", draw(ctx).includes("<b>1 of 1</b> as planned")]);
    ctx.ROWS = [{ id: "a", name: "A", asBuilt: { statements: [{ text: "Changed.", state: "deviated" }] } }];
    c.push(["one statement, deviated: \"1 of 1 not as planned\", the ShareBar and its Button only that part", (h => h.includes("<b>1 of 1</b> not as planned") && (h.match(/data-sel-key=/g) || []).length === 2 && h.includes('aria-label="1 statement: 1 deviated"'))(draw(ctx))]);
  });

  guard("the as-built statements by their state: nothing before any is recorded, nothing on a tracking board, unit Rows and malformed statements left out", c => {
    const ctx = load();
    ctx.ROWS = copy(NONE.rows);
    c.push(["no statement recorded (a landed board whose As built Cells are summaries): the host emptied, has() false", draw(ctx) === "" && has(ctx) === false]);
    ctx.ROWS = []; ctx.LANDED = false;
    c.push(["no Row at all, before the landing: nothing", draw(ctx) === "" && has(ctx) === false]);
    ctx.ROWS = copy(DEV.rows).map(r => ({ ...r, asBuilt: { state: "pending", summary: "Not built yet." } }));
    c.push(["a run under way whose Rows record no statement yet: nothing", draw(ctx) === ""]);
    ctx.ROWS = copy(DEV.rows); ctx.TRACKING = true; ctx.LANDED = true;
    c.push(["a tracking board: nothing, whatever its Rows hold (each unit's statements are on its own board)", draw(ctx) === "" && has(ctx) === false]);
    ctx.TRACKING = false;
    ctx.ROWS = [{ id: "u", name: "Unit", unit: { n: 1 }, asBuilt: { statements: [{ text: "x", state: "amended" }] } }, { id: "r", name: "Row", asBuilt: { statements: [{ text: "Built.", state: "as-planned" }] } }];
    c.push(["a unit Row's statements are not counted", draw(ctx).includes("<b>1 of 1</b> as planned")]);
    ctx.ROWS = [null, 7, { id: "m" }, { id: "n", asBuilt: { statements: "x" } }, { id: "o", name: "O", asBuilt: { statements: [null, { text: "" }, { text: "No state." }, { text: "Odd.", state: "landed" }, { text: "Kept.", state: "amended" }] } }];
    let h = null, threw = null; try { h = draw(ctx); } catch (e) { threw = e.message; }
    c.push(["malformed Rows and statements: skipped without throwing, only a statement with a text and one of the three states counted", threw === null && h.includes("<b>1 of 1</b> not as planned") && balanced(h), threw || h]);
    c.push(["nothing reported as an error", !ctx.CALLS.some(x => x[0] === "error"), js(ctx.CALLS)]);
  });

  /* ---------- 3. the inspector and the selection ---------- */
  guard("a part in the inspector, and the board's one selection, kept across a live redraw", c => {
    const ctx = load(); ctx.ROWS = copy(DEV.rows); draw(ctx); const t = tally(DEV), N = t["as-planned"] + t.amended + t.deviated;
    const h = ins(ctx, K("deviated"));
    c.push(["its entry: the kicker, the count and state, its mark and what it means", h.startsWith(`<div class="kicker">4 · AS BUILT · STATEMENTS · DEVIATED</div><div class="name">2 statements deviated</div><div class="vis"><span class="verdict-pill serious"><i aria-hidden="true">≠</i>deviated</span> the decision itself changed; each difference listed</div>`), h.slice(0, 300)]);
    c.push(["how many of all, in how many Rows", h.includes(`<p class="lead">2 of the ${N} statements the As built Cells record, in 2 Rows.</p>`)]);
    const routing = DEV.rows.find(r => r.id === "routing"), rr = DEV.rows.find(r => r.id === "refusal-reply");
    c.push(["Row by Row in the Rows' order, each Row's name a link to its As built entry", h.indexOf('data-sharebar-row="routing"') > 0 && h.indexOf('data-sharebar-row="routing"') < h.indexOf('data-sharebar-row="refusal-reply"') && h.includes(`<dt><a href="#routing.built" data-sharebar-row="routing" title="the Row's As built entry">${routing.name}</a></dt>`)]);
    c.push(["each statement's text and its section chip, which opens the statement (its Row, the As built column, its index)", h.includes(routing.asBuilt.statements[1].text.split("`")[0].slice(0, 30)) && h.includes('data-row="routing" data-col="built" data-i="1"') && h.includes('data-row="refusal-reply" data-col="built" data-i="0"')]);
    c.push(["only that state's statements", !h.includes(routing.asBuilt.statements[0].text.split("`")[0].slice(0, 40)) && (h.match(/<li>/g) || []).length === 2]);
    const num = DEV.rows.find(r => (r.verdict || {}).list === "numbered" && ((r.asBuilt || {}).statements || []).length);
    if (num) { const st = num.asBuilt.statements[0].state, hn = ins(ctx, K(st)), part = hn.split(`data-sharebar-row="${num.id}"`)[1] || "";
      c.push(["a numbered list keeps each statement's number", /<ol class="stmts marked num"><li><span class="n">1\.<\/span>/.test(part), part.slice(0, 200)]); }
    c.push(["a bulleted list: no number", !/<span class="n">/.test(h.split('data-sharebar-row="refusal-reply"')[1] || "x")]);
    c.push(["a list of keys: each state's entry, once each", (k => k.includes("STATEMENTS · DEVIATED") && k.includes("STATEMENTS · AMENDED") && k.split("STATEMENTS · DEVIATED").length === 2)(ins(ctx, [K("deviated"), K("amended"), K("deviated")]))]);
    c.push(["an unknown key, another display's key or a state with no statement: no entry", ins(ctx, K("landed")) === "" && ins(ctx, "dump-seam:x|Y") === "" && ins(ctx, null) === "" && (() => { ctx.ROWS = copy(NONE.rows); const z = ins(ctx, K("amended")); ctx.ROWS = copy(DEV.rows); return z === ""; })()]);
    c.push(["the entry's markup is balanced", balanced(h)]);
    const node = (map, attrs) => ({ closest: s => map[s] || null, getAttribute: k => (attrs || {})[k] || null });
    const ev = (target, mods) => Object.assign({ target, button: 0, prevented: false, preventDefault() { this.prevented = true; } }, mods || {});
    const click = e => ctx.document.listeners.click[0](e);
    const part = node({}, { "data-sel-key": K("amended") });
    ctx.CALLS.length = 0; click(ev(node({ ".stmt-sharebar [data-sel-key]": part })));
    c.push(["a click on a part (the ShareBar's, or its Button or the mark inside it) chooses it from this display", js(ctx.CALLS) === js([["select", K("amended"), ID]]) && ctx.SELECTION.from === ID, js(ctx.CALLS)]);
    const a = node({}, { "data-sharebar-row": "routing" }), inA = node({ "#insp-body a[data-sharebar-row]": a });
    ctx.CALLS.length = 0; const e1 = ev(inA); click(e1);
    c.push(["a click on a Row's name in the inspector opens that Row's As built entry and lets the selection go", e1.prevented && js(ctx.CALLS) === js([["select", null, null], ["built", "routing"]]) && ctx.INSPECTED && ctx.INSPECTED.k === "built" && ctx.INSPECTED.row === "routing", js(ctx.CALLS)]);
    ctx.CALLS.length = 0; const e2 = ev(inA, { ctrlKey: true }); click(e2);
    c.push(["a modified click on it follows the link instead", !e2.prevented && ctx.CALLS.length === 0]);
    ctx.CALLS.length = 0; ctx.SELECTION = null; click(ev(node({ "#insp-body a[data-sharebar-row]": node({}, { "data-sharebar-row": "gone" }) })));
    c.push(["a Row gone from the data: nothing happens", ctx.CALLS.length === 0]);
    ctx.SELECTION = { key: K("amended"), from: ID }; ctx.CALLS.length = 0; click(ev(node({ "#built-list .bcard": {} })));
    c.push(["a click on an As built Card lets this display's selection go", js(ctx.CALLS) === js([["select", null, null]])]);
    ctx.SELECTION = { key: "x", from: "another" }; ctx.CALLS.length = 0; click(ev(node({ "#built-list .bcard": {} })));
    c.push(["another display's selection is left alone", ctx.CALLS.length === 0]);
    ctx.CALLS.length = 0; click(ev({})); click(ev(null));
    c.push(["a click anywhere else changes nothing and throws nothing", ctx.CALLS.length === 0]);
    /* a live redraw: one more statement deviated, the Rows in another order; the same key drawn, its entry read again from the new data */
    const before = ins(ctx, K("deviated")), d2 = copy(DEV.rows).reverse(); d2.find(r => r.id === "routing").asBuilt.statements[0].state = "deviated"; ctx.ROWS = d2;
    const h3 = draw(ctx), i3 = ins(ctx, K("deviated"));
    c.push(["the selection survives a live redraw: the same key drawn on its part and its Button, its entry drawn again with the new data", (h3.match(new RegExp(`data-sel-key="${K("deviated")}"`, "g")) || []).length === 2 && i3 !== before && i3.includes("3 statements deviated") && h3.includes(`<b>${t.amended + t.deviated} of ${N}</b> not as planned`)]);
  });

  /* ---------- 4. this job's fixtures ---------- */
  guard("this job's fixtures: they parse, hold what they are named for, and pass check.js", c => {
    const dir = sk("verify/prp/statements-strip"), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".plan.json")).sort() : [];
    c.push(["two fixtures", js(files) === js(["deviated.plan.json", "none-recorded.plan.json"]), js(files)]);
    const t = tally(DEV), n = NONE.rows.reduce((s, r) => s + (((r.asBuilt || {}).statements) || []).length, 0);
    c.push(["deviated: an issue board with all three states; none-recorded: no as-built statement", DEV.kind === "issue" && t.deviated === 2 && t.amended > 0 && t["as-planned"] > 0 && NONE.kind === "issue" && n === 0, js(t)]);
    const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env: { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") }, windowsHide: true, timeout: 100000 });
    let k = 0;
    const check = d => { const root = path.join(sc, `t-${++k}`), dir2 = path.join(root, ...d.folder.split("/")); fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true }); fs.mkdirSync(dir2, { recursive: true });
      fs.writeFileSync(path.join(dir2, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir2, "dashboard.html"), H);
      const e = run(sk("plan/scripts/embed.js"), [dir2]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(0, 300));
      const r = run(sk("plan/scripts/check.js"), [dir2]); return { status: r.status, text: (r.stdout || "") + (r.stderr || "") }; };
    const r1 = check(copy(DEV));
    c.push(["deviated passes check.js", r1.status === 0, r1.text.split(/\r?\n/).filter(l => /FAIL/.test(l)).slice(0, 4).join(" | ") || r1.text.slice(-300)]);
    const r2 = check(copy(NONE));
    c.push(["none-recorded passes check.js (its outcomes without statements only warned on)", r2.status === 0, r2.text.split(/\r?\n/).filter(l => /FAIL/.test(l)).slice(0, 4).join(" | ") || r2.text.slice(-300)]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-statements-strip");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out, targets: [{ name: "templates/work/dashboard.html", path: sk("templates/work/dashboard.html") }] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
