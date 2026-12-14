// The state templates' neutral words, a decision path's end by its status, the side chip's third style and the switches' cites (system/RULES.md
// §2, the MODEL's flows and words; §4, the Decision path's colours; GUIDANCE.md §1, "Status": a status colour with its glyph and word), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wd-state.js [--out <dir>]. (1) Neither
// state template names a datagram or "the wire" in its text, its default inspector or its comments (the Decision path's tab ids kept); the system
// board's inspector reads a chip's kicker and a thread's sends line from MODEL.words, else TAG and Sends, a datagram board's own words drawing
// its old text. (2) An end's status picks its colour and glyph (good ✓, warning !, serious !!, critical ✕, neutral none); an end with none, or
// with another value, takes it from its level as before (DELIVER good, WARN serious, any other neutral), so an older board draws as before but
// for the glyph; the key groups the ends by colour, each with its glyph and words; on a supersystem board a system's colour comes first. (3) The
// third side chip (.tchip.wire). (4) The supersystem Threads legend in the system board's words, each overridable by MODEL.words.threads. (5) The
// switches' cites name the vocabulary's entry and R-1116's part. The renderers run in node's vm against stand-ins; pages with the fixture's data
// are written to <out>/wd-templates/ for the user's own look. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm");

module.exports = function casesPrpWdState(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = n => path.join(SKILL, ...n.split("/")), groups = [];
  const out = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "wd-state-")), "wd-templates");
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x);
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const FX = JSON.parse(rd(sk("verify/prp/wd-templates/state.json")));
  const T = { system: rd(sk("templates/state/system.html")), supersystem: rd(sk("templates/state/supersystem.html")) };
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  /* a function's source, from its signature to the closing brace at the line's start; a one-line declaration to its line's end */
  const fnSrc = (h, sig) => { const a = h.indexOf(sig); if (a < 0) return null; const b = h.indexOf("\n}\n", a); return b < 0 ? null : h.slice(a, b + 2); };
  const lineSrc = (h, sig) => { const a = h.indexOf(sig); if (a < 0) return null; const b = h.indexOf("\n", a); return h.slice(a, b < 0 ? h.length : b); };
  const helpers = h => { const a = h.indexOf("const END_STATUS="); if (a < 0) return null; const t = h.indexOf("const endTag=", a); if (t < 0) return null; return h.slice(a, h.indexOf("\n", t)); };
  const sysColour = s => `var(--sys:${s})`;

  /* ---------- 1. the neutral words ---------- */
  guard("the state templates name no datagram and no wire; the system board's inspector takes MODEL.words, else TAG and Sends", c => {
    Object.entries(T).forEach(([k, h]) => {
      const rest = h.replace(/\b[tp]-datagrams\b/g, "").replace(/"datagrams"/g, ""), hits = rest.match(/.{0,30}(?:datagram|on the wire).{0,20}/gi) || [];
      c.push([`${k}: no "datagram" and no "on the wire" in its text, its scripts' words or its comments (the Decision path's tab ids apart)`, !hits.length, hits.slice(0, 4).join(" | ") || "none"]);
      const di = /const DEFAULT_INSPECT=\{([^\n]*)\};/.exec(h), dflt = (/<div id="insp-body">([\s\S]*?)<\/div>/.exec(h) || [])[1] || "";
      c.push([`${k}: its default inspector, in the markup and per tab, names neither`, !!di && !/datagram|wire/i.test(di[1]) && !!dflt && !/datagram|wire/i.test(dflt), js([dflt, di && di[1].slice(0, 200)])]);
    });
    c.push(["the system template's markup default reads as the supersystem's, a component for a system", /<div id="insp-body"><p>Select a component, a C4 element, a thread, a decision or a sequence step to see its details here\.<\/p><\/div>/.test(T.system) && /<div id="insp-body"><p>Select a system, a C4 element, a thread, a decision or a sequence step to see its details here\.<\/p><\/div>/.test(T.supersystem), "insp-body"]);
    const h = T.system, code = [lineSrc(h, "function boardWord("), fnSrc(h, "function selectNode(id){"), fnSrc(h, "function selectThread(id){")];
    if (code.some(x => !x)) { c.push(["the system template's boardWord(), selectNode() and selectThread()", false, js(code.map(x => !!x))]); return; }
    const run = (words, call) => { let got = ""; const ctx = { MODEL: { structure: { nodes: FX.nodes }, threads: FX.threads, sides: FX.sides, c4: {}, words }, document: { querySelectorAll: () => [] }, esc, flink: f => f, el: () => null, inspect: x => { got = x; }, $: () => null };
      vm.runInNewContext(code.join("\n") + "\n" + call, ctx); return got; };
    const kick = x => (/<div class="kicker">([^<]*)<\/div>/.exec(x) || [])[1], dt = x => (/<dt>([^<]*)<\/dt><dd>a sample reply/.exec(x) || [])[1];
    const none = { chip: kick(run(undefined, 'selectNode("hello")')), comp: kick(run(undefined, 'selectNode("core")')), sends: dt(run(undefined, 'selectThread("a-loop")')) };
    c.push(["no MODEL.words: a chip's kicker reads TAG, a component's COMPONENT, a thread's sends line Sends", none.chip === "TAG · SHARED" && none.comp === "COMPONENT · SIDE A" && none.sends === "Sends", js(none)]);
    const own = { chip: kick(run(FX.words, 'selectNode("hello")')), sends: dt(run(FX.words, 'selectThread("a-loop")')) };
    c.push(["MODEL.words drawn where given: the chip's kicker in its words, upper case, and the thread's sends line in its words", own.chip === "SAMPLE TAG · SHARED" && own.sends === "Hands over", js(own)]);
    const old = { chip: kick(run({ chip: "datagram tag", sends: "Puts on the wire" }, 'selectNode("hello")')), sends: dt(run({ chip: "datagram tag", sends: "Puts on the wire" }, 'selectThread("a-loop")')) };
    c.push(["a datagram board giving its own words draws its old text (DATAGRAM TAG, Puts on the wire)", old.chip === "DATAGRAM TAG · SHARED" && old.sends === "Puts on the wire", js(old)]);
    const blank = { chip: kick(run({ chip: "  ", sends: 7 }, 'selectNode("hello")')), sends: dt(run({ chip: "  ", sends: 7 }, 'selectThread("a-loop")')) };
    c.push(["a blank or non-text word falls back to the template's", blank.chip === "TAG · SHARED" && blank.sends === "Sends", js(blank)]);
    /* (3) the third chip: a component on threads of the three sides */
    const chips = (run(undefined, 'selectNode("core")').match(/class="tchip [a-z]+"/g) || []);
    c.push(["a component on threads of the three sides draws a chip of each side (tchip server, client, wire)", js(chips) === js(['class="tchip server"', 'class="tchip client"', 'class="tchip wire"']), js(chips)]);
  });

  guard("the side chip's third style, in both state templates", c => Object.entries(T).forEach(([k, h]) => {
    c.push([`${k}: .tchip.wire draws its side's bar, as .tchip.server and .tchip.client do`, /\.tchip\.server\{border-left:3px solid var\(--server\)\}/.test(h) && /\.tchip\.client\{border-left:3px solid var\(--client\)\}/.test(h) && /\.tchip\.wire\{border-left:3px solid var\(--wire\)\}/.test(h), (h.match(/\.tchip\.[a-z]+\{[^}]*\}/g) || []).join(" ")]);
  }));

  /* ---------- 2. a decision path's end ---------- */
  const H = h => { const code = helpers(h); if (!code) return null; const ctx = { sysColour }; vm.runInNewContext(code + "\nthis.H={END_STATUS,endStatus,endCol,endGlyph,endWord,endTag};", ctx); return ctx.H; };
  const GLYPH = { good: "✓", warning: "!", serious: "!!", critical: "✕", neutral: "" }, COL = { good: "var(--good)", warning: "var(--warning)", serious: "var(--serious)", critical: "var(--critical)", neutral: "var(--muted)" };
  Object.entries(T).forEach(([k, h]) => guard(`the ${k} template: a decision path's end by its status, else its level`, c => {
    const x = H(h); if (!x) { c.push([`${k}: END_STATUS and its helpers`, false, "not found"]); return; }
    const five = Object.keys(GLYPH).map(s => { const n = { k: "t", status: s, lvl: "LVL" }; return [s, x.endStatus(n), x.endCol(n), x.endGlyph(n), x.endTag(n)]; });
    c.push([`${k}: each of the five values picks its colour and glyph, beside the level's word (neutral with no glyph)`, five.every(([s, st, col, g, tag]) => st === s && col === COL[s] && g === GLYPH[s] && tag === (g ? g + " LVL" : "LVL")), js(five)]);
    const noLvl = ["good", "warning", "serious", "critical", "neutral"].map(s => x.endTag({ k: "t", status: s }));
    c.push([`${k}: an end with a status and no level says the status's word beside its glyph; neutral says nothing`, js(noLvl) === js(["✓ good", "! warning", "!! serious", "✕ critical", ""]), js(noLvl)]);
    const fb = [{ lvl: "DELIVER" }, { lvl: "WARN" }, { lvl: "TRACE" }, {}].map(n => [x.endStatus(n), x.endCol(n), x.endTag(n)]);
    c.push([`${k}: no status: DELIVER good, WARN serious, any other level neutral, none neutral (the colours of before; the glyph beside the level's word)`, js(fb) === js([["good", "var(--good)", "✓ DELIVER"], ["serious", "var(--serious)", "!! WARN"], ["neutral", "var(--muted)", "TRACE"], ["neutral", "var(--muted)", ""]]), js(fb)]);
    const unk = [{ status: "bogus", lvl: "WARN" }, { status: "bogus" }, { status: "toString", lvl: "DELIVER" }, { status: "GOOD" }].map(n => [x.endStatus(n), x.endTag(n)]);
    c.push([`${k}: an unknown status falls back to the level, its word never drawn`, js(unk) === js([["serious", "!! WARN"], ["neutral", ""], ["good", "✓ DELIVER"], ["neutral", ""]]), js(unk)]);
    c.push([`${k}: the stripe takes endCol() and its label endTag(), drawn only where it has words`, /class:"stripe",style:`fill:\$\{endCol\(n\)\}`\},g\); if\(endTag\(n\)\) txt\(g,x\+NW-6,y\+10,endTag\(n\),"lvl","end"\);/.test(h), (h.match(/class:"stripe".{0,120}/) || ["none"])[0]]);
    const fk = fnSrc(h, "function flowKey(F){"), key = { innerHTML: "" };
    const runKey = nodes => { key.innerHTML = ""; vm.runInNewContext(helpers(h) + "\n" + fk + "\nflowKey(F);", { F: { nodes }, $: () => key, esc, isPlanned: () => false, sysColour, sysTop: () => null, sysPlainOf: () => null }); return key.innerHTML; };
    const E = (col, words) => `<span><i class="end" style="border-left-color:${col}"></i>ends · ${words}</span>`;
    const mixed = runKey({ Q: { k: "d" }, A: { k: "t", lvl: "DELIVER" }, B: { k: "t", lvl: "WARN" }, C: { k: "t", lvl: "DROP", status: "critical" }, W: { k: "t", status: "warning" }, Tr: { k: "t", lvl: "TRACE" }, N: { k: "t" }, G: { k: "t", status: "good", lvl: "DELIVER" } });
    const want = [E("var(--good)", "✓ DELIVER"), E("var(--serious)", "!! WARN"), E("var(--critical)", "✕ DROP"), E("var(--warning)", "! warning"), E("var(--muted)", "TRACE")];
    c.push([`${k}: the key groups the ends by colour, each with its glyph and the words its ends carry, in the order drawn`, !!fk && want.every(s => mixed.includes(s)) && want.map(s => mixed.indexOf(s)).every((v, i, a) => !i || v > a[i - 1]) && (mixed.match(/class="end"/g) || []).length === 5, mixed.replace(/<span><i class="(hex|ln[^"]*)?"><\/i>[^<]*<\/span>/g, "").slice(0, 400)]);
    const today = runKey({ IN: { k: "p" }, Q: { k: "d" }, A: { k: "t", lvl: "DELIVER" }, B: { k: "t", lvl: "WARN" } });
    const before = `<span><i class="hex"></i>decision</span><span><i></i>step</span>${E("var(--good)", "DELIVER")}${E("var(--serious)", "WARN")}<span><i class="ln on"></i>the path these inputs take</span><span><i class="ln off"></i>not taken</span>`;
    c.push([`${k}: a path with no status draws the key of before, the glyphs apart`, today.replace("ends · ✓ ", "ends · ").replace("ends · !! ", "ends · ") === before && /ends · ✓ DELIVER/.test(today) && /ends · !! WARN/.test(today), today]);
    if (k === "supersystem") {
      const s = { k: "t", sys: "system-alpha", status: "critical", lvl: "WARN" };
      c.push(["supersystem: an end on a system takes the system's colour before its status and its level, with no glyph and no word", x.endCol(s) === sysColour("system-alpha") && x.endGlyph(s) === "" && x.endTag(s) === "", js([x.endCol(s), x.endGlyph(s), x.endTag(s)])]);
      const sk2 = runKey({ A: s, NONE: { k: "t", lvl: "NONE", status: "critical" } });
      c.push(["supersystem: the key names the system for its end, no glyph, and the status end with its glyph", sk2.includes(E(sysColour("system-alpha"), "system-alpha")) && sk2.includes(E("var(--critical)", "✕ NONE")), sk2.slice(0, 400)]);
    }
  }));

  /* ---------- 4. the supersystem Threads legend ---------- */
  guard("the supersystem Threads legend: the system board's words, each overridable by MODEL.words.threads", c => {
    const h = T.supersystem, a = h.indexOf('{ const TH=[...document.querySelectorAll("#p-threads .thread")]'), b = a < 0 ? -1 : h.indexOf("; }\n", a), bw = lineSrc(h, "function boardWord(");
    if (b < 0) { c.push(["the supersystem template's Threads legend block", false, "not found"]); return; }
    const block = h.slice(a, b + 3), key = { innerHTML: "" };
    const el = (sys, t, marks) => ({ dataset: { sys, t }, classList: { contains: () => false }, querySelector: s => (marks.includes(s) ? {} : null) });
    const TH = [el("system-alpha", "alpha-worker", [".pill.eager"]), el("system-beta", "beta-io", [".pill.lazy"]), el("system-beta", "beta-cond", [".pill.cond"]), el("system-beta", "beta-helper", [".k"])];
    const run = words => { key.innerHTML = ""; vm.runInNewContext((bw || "") + "\n" + block, { document: { querySelectorAll: () => TH }, sysKey: () => "", isPlanned: () => false, MODEL: { threads: {}, words }, esc, $: () => key }); return key.innerHTML; };
    const sysWord = p => (new RegExp(`<span><span class="pill ${p}">[^<]*</span>([^<]*)</span>`).exec(T.system) || [])[1];
    const W = { eager: sysWord("eager"), lazy: sysWord("lazy"), cond: sysWord("cond") };
    const entry = (p, w) => p === "process" ? `<span><span class="k">process</span>${w}</span>` : `<span><span class="pill ${p}">${p === "cond" ? "if …" : p}</span>${w}</span>`;
    const dflt = run(undefined);
    c.push(["by default the eager, lazy and condition words are the system template's hand-written legend's, the process entry neutral", !!W.eager && !!W.lazy && !!W.cond && ["eager", "lazy", "cond"].every(p => dflt.includes(entry(p, W[p]))) && dflt.includes(entry("process", "a process of its own, not a thread")), js({ system: W, legend: dflt })]);
    const own = run(FX.words), part = run({ threads: { lazy: "spawned on the first request" } });
    c.push(["MODEL.words.threads drawn where given, each word on its own; the others keep the template's", Object.entries(FX.words.threads).every(([p, w]) => own.includes(entry(p, w))) && part.includes(entry("lazy", "spawned on the first request")) && part.includes(entry("eager", W.eager)), js({ own, part })]);
  });

  /* ---------- 5. the switches' cites ---------- */
  guard("the switches' cites in the two state templates: the vocabulary's entry and R-1116's part, no stale section of GUIDANCE.md", c => Object.entries(T).forEach(([k, h]) => {
    const stale = h.match(/.{0,40}§12, "Switch".{0,10}/g) || [];
    c.push([`${k}: no "§12, \\"Switch\\"" cite left`, !stale.length, stale.join(" | ") || "none"]);
    c.push([`${k}: the header's switches cite R-10040 (Subtyped), "Switch" and R-1116 (2. Specific elements), "Switch"; the theme and inspector switches R-10040's entry`,
      h.includes(`/* The header's switches (R-10040 (Subtyped), "Switch"; R-1116 (2. Specific elements), "Switch"): `) && h.includes(`/* ---------- The theme switch (GUIDANCE.md §1, Themes; R-10040 (Subtyped), "Switch") ----------`) && h.includes(`(GUIDANCE.md §6, "The inspector switch"; R-10040 (Subtyped), "Switch") ----------`) && (h.match(/R-10040 \(Subtyped\), "Switch"/g) || []).length === 3,
      (h.match(/.{0,30}"Switch"\)?.{0,10}/g) || []).join(" | ")]);
  }));

  /* ---------- the pages for the user's look ---------- */
  guard("the pages laid for the user's look (<out>/wd-templates/)", c => {
    [["system", FX.systemPage], ["supersystem", FX.supersystemPage]].forEach(([k, s]) => { const f = wr(path.join(out, `${k}-state.html`), T[k].replace("</body>", `<script>${s}</script>\n</body>`));
      c.push([`${k}: the page with the fixture's data is written`, fs.existsSync(f) && rd(f).includes(s), f.replace(/\\/g, "/").split("/").slice(-2).join("/")]); });
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js); an explicit --out keeps the pages where it says */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-wd-state");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  console.log(`pages: ${path.join(out, "wd-templates")}`);
  process.exit(bad ? 1 : 0);
}
