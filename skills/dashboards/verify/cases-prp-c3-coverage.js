// The cases of the Rows against the test sets, the first sub-Tab of Tests on an issue board and a tracking board (the display build, wave B; plan/RULES.md
// §2, "The Tests Tab"; slots s08, s20 and s93 of verify/slots.json), run by verify-templates.js (it passes its helpers in), or on its own with no
// browser: node verify/cases-prp-c3-coverage.js.
// 1. The slots: its CSS, its script registering the display in slot s20, its probe (tests-rows-sets) passing the template, a board drawn before it
//    (no displays block, or slot s20 empty) and failing one whose slot lacks it; the probe's reasons for the types it does not fit.
// 2. The display run against a stand-in for the DOM, with the template's own helpers and displays block: the standard sub-issue board (the Rows in
//    their groups, the sets holding a linked class across, each Cell its classes, tests and the worst latest result, a Row no class names "none
//    linked", the classes linked to no Row counted in a Disclosure, the Code Rows with a linked class); a board recording classes but no link (one
//    line, no table); the worst result of a Cell (failed before not run yet before skipped before passed); a class naming a Row not on the board;
//    the tracking board over its units (unit.tests), a unit recording no tests saying so; no class at all: no sub-Tab.
// 3. The one selection: a Cell chosen opens its classes in the inspector, a class there opens its own entry, a Row's label opens the Row; the choice
//    read again after a live redraw from the new data, and dropped to the default when its Cell is gone; the Disclosure kept open across a redraw.
// 4. The words: nothing the display writes names it by a working name, a grade or an internal name; "none linked" is never drawn dashed or as a
//    failure, and nothing reads "untested".
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpC3Coverage(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const rd = f => fs.readFileSync(sk(f), "utf8").replace(/\r\n/g, "\n"), groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const TPL = rd("templates/work/dashboard.html");
  const slotBody = (h, id) => { const m = new RegExp(`/\\* slot ${id} begin \\*/\\n?([\\s\\S]*?)/\\* slot ${id} end \\*/`).exec(h); return m ? m[1] : null; };
  const json = f => JSON.parse(rd(f));

  guard("the Rows against the test sets: its slots and its probe", c => {
    const css = slotBody(TPL, "s08"), js = slotBody(TPL, "s20");
    c.push(["slot s08 holds its CSS: the Cell's button, its selection outline, the Label, the Disclosure", !!css && /\.rs-cell\{/.test(css) && /\.rs-cell\.sel\{/.test(css) && /\.rs-label\{/.test(css) && /\.rs-unlinked summary\{/.test(css)]);
    c.push(["slot s20 registers the display in its host, with has, draw, inspect and its idle text", !!js && /addDisplay\(\{id:RS_ID,host:"slot-s20",has:/.test(js) && /draw:rsDraw,inspect:rsInspect/.test(js) && /idle:"<p>/.test(js)]);
    c.push(["slot s20 draws through no hook and writes no storage", !!js && !/addHook\(/.test(js) && !/localStorage|sessionStorage/.test(js)]);
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "tests-rows-sets");
    c.push(["the probe is in features.js, for issue and tracking boards, wave B, a reason for every other type", !!f && f.types.join() === "plan-board" && /^(\d+|wave-B)$/.test(String(f.since)) && ["system", "supersystem", "work-board"].every(k => f.notFor && f.notFor[k])]);
    const ok = h => F.probe(h, "plan-board").every(m => m.id !== "tests-rows-sets");
    const emptied = TPL.replace(/\/\* slot s20 begin \*\/[\s\S]*?\/\* slot s20 end \*\//, "/* slot s20 begin */\n/* slot s20 end */");
    const broken = TPL.replace('addDisplay({id:RS_ID,host:"slot-s20",', 'addDisplay({id:RS_ID,host:"slot-s99",');
    c.push(["the probe passes the template", ok(TPL), JSON.stringify(F.probe(TPL, "plan-board").filter(m => m.id === "tests-rows-sets"))]);
    c.push(["the probe passes a board drawn before the display: its slot s20 empty, or no displays block", ok(emptied) && ok(TPL.replace(/\/\* displays:begin/g, "/* displays-before"))]);
    c.push(["the probe fails a board whose slot s20 is filled without the display, naming what it lacks", !ok(broken) && /RS_NONE/.test((F.probe(broken, "plan-board").find(m => m.id === "tests-rows-sets") || {}).why || "")]);
  });

  /* ---------- the display run against a stand-in ---------- */
  const MAIN = (() => { const a = TPL.lastIndexOf("<script>"), b = TPL.indexOf("</script>", a); return TPL.slice(a + "<script>".length, b); })();
  const lines = MAIN.split("\n");
  const grab = name => { const i = lines.findIndex(l => new RegExp(`^(?:const|let|var|function) ${name}\\b`).test(l)); if (i < 0) throw new Error("not in the template: " + name); const out = [lines[i]]; for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) out.push(lines[j]); return out.join("\n"); };
  const HELPERS = ["esc", "ext", "ghUrl", "codeOnly", "plural", "pill", "TLV_ORDER", "TLV", "TLV_SEG", "tlOf", "TRES", "TRES_DESC", "resOf", "resNote", "resWord", "testsOf", "testKey", "testItems", "simpleName", "pkgOf", "GROUP_ORDER", "grouped", "displayInspected"].map(grab).join("\n");
  const BLOCK = (() => { const a = MAIN.indexOf("/* displays:begin"), b = MAIN.indexOf("/* displays:end */"); return MAIN.slice(a, b); })();
  const SLOT = slotBody(TPL, "s20");
  class El { constructor(id) { this.id = id; this.hidden = false; this.parentElement = null; this.innerHTML = ""; this.found = {}; this.listeners = {}; }
    querySelector(s) { return this.found[s] || null; } querySelectorAll() { return []; } addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } }
  /* a click's target: closest() answers for the one selector it was built for */
  const target = (sel, attrs) => ({ closest: s => s === sel ? { getAttribute: k => attrs[k] } : null });
  function board(data) {
    const host = new El("slot-s20"), doc = new El("#document"), errors = [];
    doc.getElementById = id => id === "slot-s20" ? host : null;
    const ctx = vm.createContext({ document: doc, console: { error: e => errors.push(e && e.message ? e.message : String(e)), log() {} }, window: {} });
    vm.runInContext(`var PLAN={}, ROWS=[], TRACKING=false, LANDED=false, STOPPED=false, INSPECTED=null, SHOWN=[], OPENED=[], WENT=[];
function inspect(h){ SHOWN.push(h); } function inspectTest(tk){ OPENED.push(tk); } function goRow(id){ WENT.push(id); } const unitTestsBoard=r=>r&&r.unit&&r.unit.board||null;
function load(d){ PLAN=d; ROWS=PLAN.rows||[]; TRACKING=PLAN.kind==="tracking"; }
${HELPERS}
${BLOCK}
load(${JSON.stringify(data)});
${SLOT}
var D=DISPLAYS.find(d=>d.id==="rows-test-sets");`, ctx);
    const run = s => vm.runInContext(s, ctx);
    return { host, doc, ctx, run, errors, draw: () => { run("D.draw(document.getElementById('slot-s20'))"); return host.innerHTML; }, model: () => run("D.model()"), click: (sel, attrs) => { const ev = { target: target(sel, attrs), button: 0, prevented: false, preventDefault() { this.prevented = true; } }; doc.listeners.click.forEach(f => f(ev)); return ev; } };
  }
  const text = h => String(h).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&[a-z#0-9]+;/gi, "x").replace(/\s+/g, " ").trim();

  guard("the Rows against the test sets, run: an issue board", c => {
    const B = board(json("verify/fixtures/sub-issue.plan.json")), M = B.model(), h = B.draw();
    c.push(["the display registers, has something to draw, and listens for clicks once", B.run("!!D&&D.has()===true") && B.doc.listeners.click.length === 1 && !B.errors.length, B.errors.join("; ")]);
    c.push(["nine classes recorded, seven linked to a Row, two linked to none", M.X.length === 9 && M.linked.length === 7 && M.unl.length === 2, `${M.X.length}/${M.linked.length}/${M.unl.length}`]);
    c.push(["the columns: the test sets holding a linked class, gating to nonfunctional in their order; uat (its one class names no Row) left out", JSON.stringify(M.sets) === JSON.stringify(["1", "2", "3", "4a", "4b", "4c"]), JSON.stringify(M.sets)]);
    c.push(["the Rows in their groups, Code first, every Row drawn", M.groups.map(g => g.name).join() === "Code,Tests,Documents,Release,Left for later" && M.rows.length === 11]);
    c.push(["the heads carry each set's mark on the neutral ramp and its name", /<th class="rs-set" scope="col"><i class="tlk tl-1" aria-hidden="true"><\/i>gating<\/th>/.test(h) && /tl-4c" aria-hidden="true"><\/i>nonfunctional<\/th>/.test(h) && !/>uat<\/th>/.test(h)]);
    c.push(["a Cell: its classes' count and their tests in the Pill of the worst latest result, a button chosen through the selection", /<button type="button" class="rs-cell" data-sel-key="rs:validity-rule:1" aria-pressed="false" aria-label="[^"]*gating, 1 class, 6 tests, the worst latest result passed"><span class="verdict-pill good"><i aria-hidden="true">✓<\/i>1<small>6<\/small><\/span><\/button>/.test(h)]);
    c.push(["a Row two classes name: its end counts them", /data-row="validity-rule">[\s\S]*?<span class="rs-label">3 classes<\/span>/.test(h)]);
    c.push(["a Row no class names reads \"none linked\" in words, solid, no Cell", /data-row="public-kdoc">(?:(?!<\/tr>)[\s\S])*<span class="rs-label none">none linked<\/span>/.test(h) && !/rs:public-kdoc:/.test(h)]);
    c.push(["the classes linked to no Row: counted, listed in a Disclosure, each opening its entry", /<details class="rs-unlinked"><summary>2 classes linked to no Row<\/summary>/.test(h) && /data-rs-tk="relevant:webtools-udp::com\.spartanlabs\.testing\.uat\.udp\.HandshakeUatTest"/.test(h) && /data-rs-tk="relevant:webtools-udp::LegacyFramingSmokeTest"/.test(h)]);
    c.push(["the facts: classes recorded and linked, and the Code Rows with a linked class", /9 classes recorded · 7 linked to a Row/.test(h) && /Code Rows with a linked class: 3 of 4/.test(h)]);
    c.push(["the Legend: the Cell, the results drawn, the sets drawn (uat from the Disclosure), and \"none linked\"", /class="legend">/.test(h) && /a Cell: n classes of that test set linked to the Row, t their tests/.test(h) && /tl-5"><\/i>uat \(strongest\)/.test(h) && /<span class="rs-label none">none linked<\/span> no class names this Row: not a failed test, and nothing pending/.test(h)]);
    c.push(["each Row's label opens the Row on the Design Tab", /<a href="#validity-rule\.built" data-rs-row="validity-rule">/.test(h)]);
    c.push(["one plain lede of decided words, under 130 characters", (m => !!m && text(m[1]).length <= 130)(/<p class="lede">([\s\S]*?)<\/p>/.exec(h))]);
  });

  guard("the Rows against the test sets, run: no link, the worst result, a Row not on the board, the tracking board, nothing recorded", c => {
    const N = board(json("verify/prp/c3-coverage/no-links.plan.json")), hn = N.draw();
    c.push(["a board recording classes but no link says so in one line, with no table; the classes still counted in the Disclosure", /This board records no class linked to a Row, so every Row reads none linked\./.test(hn) && !/<table/.test(hn) && /9 classes linked to no Row/.test(hn) && /9 classes recorded · 0 linked to a Row/.test(hn) && /Code Rows with a linked class: 0 of 4/.test(hn)]);
    const X = board(json("verify/prp/c3-coverage/mixed.plan.json")), hx = X.draw(), MX = X.model();
    c.push(["the worst latest result in a Cell: a failed class over a passed one and one not run yet", /data-sel-key="rs:validity-rule:1"[^>]*the worst latest result failed"><span class="verdict-pill critical"><i aria-hidden="true">✕<\/i>2<small>9<\/small>/.test(hx)]);
    c.push(["not run yet over skipped and passed; skipped over passed", X.run(`(()=>{ const m=(st)=>({e:{result:st?{state:st}:null}}); const w=xs=>{ const R={failed:4,"not-run":3,skipped:2,passed:1}; return xs.map(x=>resOf(x.e)).sort((a,b)=>(R[b]||0)-(R[a]||0))[0]; }; return w([m("passed"),m(null),m("skipped")])==="not-run"&&w([m("passed"),m("skipped")])==="skipped"; })()`) && /RS_RANK=\{failed:4,"not-run":3,skipped:2,passed:1\}/.test(SLOT)]);
    c.push(["a class naming a Row and an id not on the board is linked to the Row; one naming only such an id is linked to no Row, the id named", MX.linked.some(o => /HandshakeSlotGatingTest$/.test(o.x.e.class) && o.to.join() === "validity-rule") && /HandshakeOrphanGatingTest[\s\S]*?<small>names <code>no-such-row<\/code>, not a Row of this board<\/small>/.test(hx)]);
    c.push(["the Legend names the failed and the not-run Pills it drew", /<span class="verdict-pill critical"><i aria-hidden="true">✕<\/i>failed<\/span> its latest run failed/.test(hx)]);
    const T = board(json("verify/fixtures/tracking.plan.json")), ht = T.draw(), MT = T.model();
    c.push(["the tracking board: its units down, from unit.tests, each unit's linked classes in its Cells", MT.rows.every(r => r.unit) && MT.rows.length === T.run("ROWS.filter(r=>r.unit).length") && MT.linked.length === 2 && /<th scope="col">Unit<\/th>/.test(ht) && /data-sel-key="rs:[^"]+:1"/.test(ht) && /data-sel-key="rs:[^"]+:2"/.test(ht)]);
    c.push(["the tracking board: a unit whose board records no tests says so, never \"none linked\"; the units with a linked class counted", /<span class="rs-label none">no tests recorded<\/span>/.test(ht) && /Units with a linked class: 2 of \d+/.test(ht) && /the unit's board records no test class/.test(ht)]);
    c.push(["the tracking board: its Relevant class, which names no Row, linked to no Row with its unit", /1 class linked to no Row/.test(ht) && /HttpRoundTripTest[\s\S]*?<small>unit #/.test(ht)]);
    const E = board(json("plan/examples/38-handshake-empty-name/plan.json"));
    c.push(["a board with no test class has nothing to draw: no sub-Tab", E.run("D.has()===false")]);
  });

  guard("the Rows against the test sets, run: the one selection and a live redraw", c => {
    const data = json("verify/fixtures/sub-issue.plan.json"), B = board(data); B.draw();
    B.click("button.rs-cell[data-sel-key]", { "data-sel-key": "rs:routing:2" });
    const shown = B.run("SHOWN[SHOWN.length-1]||''");
    c.push(["a Cell clicked chooses its key through the board's one selection and opens its classes in the inspector", B.run(`SELECTION&&SELECTION.key==="rs:routing:2"&&SELECTION.from==="rows-test-sets"&&INSPECTED.k==="display"&&INSPECTED.id==="rows-test-sets"`) && /TESTS · COMPONENT/.test(shown) && /HandshakeCoordinatorTest/.test(shown) && /41 tests/.test(shown)]);
    c.push(["the inspector's classes each open their own entry; the Row opens on the Design Tab", /data-rs-tk="amended:webtools-udp::com\.spartanlabs\.testing\.component\.udp\.HandshakeCoordinatorTest"/.test(shown) && /data-rs-row="routing"/.test(shown)]);
    const ev = B.click("a[data-rs-tk]", { "data-rs-tk": "amended:webtools-udp::com.spartanlabs.testing.component.udp.HandshakeCoordinatorTest" });
    c.push(["a class clicked opens its entry (the Tests Tab's own), recorded for a redraw", ev.prevented && B.run(`OPENED[OPENED.length-1]==="amended:webtools-udp::com.spartanlabs.testing.component.udp.HandshakeCoordinatorTest"&&INSPECTED.k==="test"`)]);
    const eg = B.click("a[data-rs-row]", { "data-rs-row": "routing" });
    c.push(["a Row's label clicked opens the Row", eg.prevented && B.run(`WENT[WENT.length-1]==="routing"`)]);
    /* a live redraw: new data, the same choice read again */
    B.run(`selectKey("rs:routing:2","rows-test-sets")`);
    const next = JSON.parse(JSON.stringify(data)); next.tests.amended.find(e => /HandshakeCoordinatorTest$/.test(e.class)).result = { state: "failed", passed: 40, failed: 1, pass: 3, at: "2026-10-21T11:00:00Z" };
    B.run(`load(${JSON.stringify(next)}); SHOWN.length=0; drawDisplays(true);`);
    c.push(["after a live redraw the choice is kept and its entry read again from the new data", B.run(`reselect()&&SELECTION.key==="rs:routing:2"`) && /verdict-pill critical/.test(B.run("SHOWN[0]||''")) && /data-sel-key="rs:routing:2"[^>]*the worst latest result failed/.test(B.host.innerHTML)]);
    const gone = JSON.parse(JSON.stringify(next)); gone.tests.amended.forEach(e => { if (/HandshakeCoordinatorTest$/.test(e.class)) delete e.rows; });
    B.run(`load(${JSON.stringify(gone)}); SHOWN.length=0;`);
    c.push(["a choice whose Cell is gone gives no entry, so the inspector falls back to its default", B.run(`D.inspect("rs:routing:2")===""&&reselect()===false`)]);
    B.host.found["details.rs-unlinked"] = { open: true }; B.draw();
    c.push(["the Disclosure of the classes linked to no Row stays open across a redraw", /<details class="rs-unlinked" open>/.test(B.host.innerHTML)]);
    c.push(["a key of another display, or a malformed one, gives no entry", B.run(`D.inspect("run:67")===""&&D.inspect("rs:nope:1")===""&&D.inspect(null)===""`)]);
  });

  guard("the Rows against the test sets: its words", c => {
    const all = ["verify/fixtures/sub-issue.plan.json", "verify/fixtures/tracking.plan.json", "verify/prp/c3-coverage/no-links.plan.json", "verify/prp/c3-coverage/mixed.plan.json"].map(f => { const B = board(json(f)), h = B.draw(); B.run(`selectKey(${JSON.stringify((/data-sel-key="([^"]+)"/.exec(h) || [, "rs:x:1"])[1])},"rows-test-sets")`); return h + B.run("SHOWN.join('')") + B.run("D.idle"); }).join("\n");
    /* the display's own words: its script and its CSS less their comments (what a board's data says, a Row's name or a class's, is the data's) */
    const own = (SLOT + slotBody(TPL, "s08")).replace(/\/\*[\s\S]*?\*\//g, ""), near = re => (m => m ? own.slice(Math.max(0, m.index - 60), m.index + 40) : "")(re.exec(own));
    c.push(["nothing it writes names the display by a working name (coverage, matrix, by Row) or a study's mark", !/coverage|matrix|by row|PRP\d|prototype|◆|◇/i.test(own), near(/coverage|matrix|by row|PRP\d|prototype|◆|◇/i)]);
    c.push(["\"none linked\" is never dashed and never a status colour", !/rs-label none[^"]*(dash|critical|warning|good)/.test(all) && !/verdict-pill[^"]*">\s*<i[^>]*>[^<]*<\/i>none linked/.test(all)]);
    c.push(["no grade, no internal name in what it writes", !/\bgrade\b|admin team|presenter|coordinator/i.test(own), near(/\bgrade\b|admin team|presenter|coordinator/i)]);
    c.push(["what it draws on the four boards says \"none linked\", \"linked to no Row\" and its Legend, never \"untested\"", /none linked/.test(all) && /linked to no Row/.test(all) && !/untested|not tested/i.test(text(all))]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
