// The cases of the cells under a Quality Reviews SlotBar in the order of a Quality Review's findings line (GUIDANCE.md §4, "A qa pass is named
// "Quality Review N""; plan/RULES.md §2, the Quality Reviews Tile), run by verify-templates.js (it passes its helpers in), or on its own with no
// browser: node verify/cases-prp-wd-review-cells.js [--out <dir>].
// 1. The block run alone: under a slot its count, then its severities, then its kinds, each zero left out; a pass counted by kind only as
//    before; one counted by severity only its severities over "by kind not recorded"; a screen reader given each pass's findings line; the line
//    under the cells saying what stands under each slot.
// 2. A pass with no severity drawn as the board drawn before this change draws it (verify/prp/wd-findings/old-cells.*.html, the issue board and
//    the repository work board rendered from the templates before it), its words for a screen reader apart; the Quality Reviews column's label
//    the same for every pass.
// 3. The hooks: the Quality Reviews Tile (review-tile, the template's reading of a pass), the landed runs' SlotBar and their inspector's pass
//    line on the repository work board and the tracking board (verify/prp/a1-ledger/harness.js), with the findings' own slot and without it.
// 4. One block: the same text in the three templates' slots (s13, s33, s46), the landed runs' shared block the same in s21 and s36, each
//    template's own hooks after the block as before, every other slot body as before.
// 5. The feature probe review-cells-severities: a number for its since, written in its slot; every template passes it; a page drawn with
//    the cells before this change fails it; a page drawn before the hook passes it.
// 6. The pages for a look in a browser: an issue board and a repository work board drawn from verify/prp/wd-findings/, written to <out>.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), os = require("os");

module.exports = function casesPrpWdReviewCells(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/"))), targets = (X && X.targets) || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const OUT = path.join((X && X.out) || path.join(os.tmpdir(), "dashboards-verify"), "wd-review-cells");
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const T = { plan: "templates/work/dashboard.html", work: "templates/work/board.html", org: "templates/work/org-board.html" }, SLOT = { plan: "s13", work: "s33", org: "s46" };
  const H = Object.fromEntries(Object.entries(T).map(([k, f]) => [k, rd(tp(f))]));
  /* the pages drawn before the change hold their slot markers written "was slot", so no tool takes them for a template's slots: read back here */
  const marked = h => h.replace(/\/\* was slot (s\d+) (begin|end) \*\//g, "/* slot $1 $2 */").replace(/<!-- was slot (s\d+) (begin|end) -->/g, "<!-- slot $1 $2 -->");
  const OLD = { plan: marked(rd(sk("verify/prp/wd-findings/old-cells.issue-board.html"))), work: marked(rd(sk("verify/prp/wd-findings/old-cells.work-board.html"))) };
  const body = (h, id) => { const a = `/* slot ${id} begin */\n`, i = h.indexOf(a), j = h.indexOf(`/* slot ${id} end */`); return i < 0 || j < i ? null : h.slice(i + a.length, j); };
  const END = 'return w?`<span class="review-findings">${dEsc(w)}</span>`:""; }';
  const split = b => { const i = b ? b.indexOf(END) : -1; return i < 0 ? [null, null] : [b.slice(0, i + END.length), b.slice(i + END.length)]; };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return a < 0 || b < 0 ? null : h.slice(a, b + "/* displays:end */".length); };
  const line = (h, re) => (h.match(re) || [""])[0];
  const names = h => line(h, /^const PASS_NAME="Quality Review".*$/m);
  const planReading = h => [line(h, /^const QA=\{approved:.*$/m), line(h, /^const QA_RES=\{.*$/m), line(h, /^function qaResult\(p\)\{[\s\S]*?"minor":"other"; \}$/m)].join("\n");
  const markers = h => [...h.matchAll(/\/\* slot (s\d+) (begin|end) \*\//g)].map(m => `${m[1]} ${m[2]}`);
  const ids = h => [...new Set([...h.matchAll(/\/\* slot (s\d+) begin \*\//g)].map(m => m[1]))];
  const run = (h, shared) => { const ctx = vm.createContext({ console }); vm.runInContext(line(h, /^const dEsc=.*$/m) + "\n" + names(h) + "\n" + shared + "\n;this.API={passFindingCounts,slotBarFindings,passFindingsLabel,findingsLineText};", ctx); return ctx.API; };
  const cells = h => [...h.matchAll(/<span class="slotbar-finding[^"]*">(.*?)<\/span>(?=<span class="slotbar-finding|<\/div>)/g)].map(m => m[1].replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, ""));
  const lineOf = h => (/<div class="slotbar-findings-line">(.*?)<\/div>/.exec(h) || [, null])[1];
  const label = h => (/<div class="slotbar-findings" role="img" aria-label="([^"]*)">/.exec(h) || [, null])[1];
  const visible = h => String(h).replace(/ aria-label="[^"]*"/g, "");
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const S = {}; Object.keys(T).forEach(k => { const b = body(H[k], SLOT[k]), [shared, tail] = split(b); S[k] = { body: b, shared, tail }; });
  const O = {}; ["plan", "work"].forEach(k => { const [shared, tail] = split(body(OLD[k], SLOT[k])); O[k] = { shared, tail }; });
  const A = run(H.plan, S.plan.shared);
  const p = (n, f, s, v) => Object.assign({ pass: n, verdict: v || "changes-requested" }, f ? { findings: f } : {}, s ? { severity: s } : {});

  guard("the cells alone: the count, then the severities, then the kinds", c => {
    const both = A.slotBarFindings([p(1, { code: 1, test: 2, documentation: 0 }, { other: 2, minor: 1, major: 0 })], 1);
    c.push(["severities and kinds: the count, then \"minor 1 · other 2\", then \"test 2 · code 1\", each zero left out", js(cells(both)) === js(["3|minor 1 · other 2|test 2 · code 1"]) && both.includes('<span class="slotbar-finding"><b>3</b><small>minor 1 · other 2</small><small>test 2 · code 1</small></span>'), both]);
    const kinds = A.slotBarFindings([p(1, { code: 1, test: 2 })], 1);
    c.push(["kinds only: the count and the kinds, as before (one line under the count)", js(cells(kinds)) === js(["3|test 2 · code 1"]) && (kinds.match(/<small>/g) || []).length === 1, kinds]);
    const sev = A.slotBarFindings([p(1, null, { other: 1, minor: 3 })], 1);
    c.push(["severities only: the count, the severities in order (minor, other), then \"by kind not recorded\"", js(cells(sev)) === js(["4|minor 3 · other 1|by kind not recorded"]), js(cells(sev))]);
    c.push(["a severity the order does not know after minor and other", js(cells(A.slotBarFindings([p(1, null, { major: 2, other: 1, minor: 1 })], 1))) === js(["4|minor 1 · other 1 · major 2|by kind not recorded"]), js(cells(A.slotBarFindings([p(1, null, { major: 2, other: 1, minor: 1 })], 1)))]);
    c.push(["a pass counted at zero, its severities zero too: \"0\" and \"no findings\", no severities line", js(cells(A.slotBarFindings([p(1, { code: 0 }, { minor: 0, other: 0 }, "approved")], 1))) === js(["0|no findings"]), js(cells(A.slotBarFindings([p(1, { code: 0 }, { minor: 0, other: 0 }, "approved")], 1)))]);
    const ev = A.slotBarFindings([p(1, { code: 1 }, { "<i>x</i>": 1 })], 1);
    c.push(["a severity's name is the data's, escaped", !/<i>x<\/i>/.test(ev) && /<small>&lt;i&gt;x&lt;\/i&gt; 1<\/small>/.test(ev), ev]);
    const qa = [p(1, { code: 1, test: 2 }, { minor: 1, other: 2 }), p(2, null, { minor: 3 }), p(3, { code: 1 }), p(4, { code: 0 }, null, "approved")], all = A.slotBarFindings(qa, 5);
    const said = `findings under each slot: ${qa.map(x => `Quality Review ${x.pass}: ${A.findingsLineText(A.passFindingCounts(x))}`).join("; ")}; a review not used`;
    c.push(["a screen reader is given each pass's findings line (findingsLineText()): \"3 findings (1 minor, 2 other; 2 test, 1 code)\"", label(all) === esc(said) && label(all).includes("Quality Review 1: 3 findings (1 minor, 2 other; 2 test, 1 code); Quality Review 2: 3 findings (3 minor); Quality Review 3: 1 finding (1 code); Quality Review 4: 0 findings"), label(all)]);
    c.push(["…the same words as the label beside a pass's Pill (passFindingsLabel())", qa.every(x => A.passFindingsLabel(x) === `<span class="review-findings">${esc(A.findingsLineText(A.passFindingCounts(x)))}</span>`), ""]);
    c.push(["the line under the cells: one pass counted with its severities, \"by severity, then by kind\"", lineOf(A.slotBarFindings([p(1, { test: 1 }, { minor: 1 }), p(2, null, null, "running")], 3, {})) === "under each slot: its review's findings, by severity, then by kind" && lineOf(A.slotBarFindings([p(1, null, { other: 2 })], 1)) === "under each slot: its review's findings, by severity, then by kind", lineOf(A.slotBarFindings([p(1, { test: 1 }, { minor: 1 })], 3))]);
    c.push(["…one pass counted by kind only, or at zero, \"by kind\", as before; two or more, \"findings, pass by pass\"", lineOf(A.slotBarFindings([p(1, { test: 1 })], 3)) === "under each slot: its review's findings, by kind" && lineOf(A.slotBarFindings([p(1, { code: 0 }, { minor: 0 }, "approved")], 3)) === "under each slot: its review's findings, by kind" && lineOf(all) === "findings, pass by pass: 3 → 3 → 1 → 0", lineOf(all)]);
  });

  guard("a pass with no severity drawn as before this change; the Quality Reviews column the same for every pass", c => {
    c.push(["the board drawn before this change holds the block (verify/prp/wd-findings/old-cells.issue-board.html, old-cells.work-board.html)", !!O.plan.shared && !!O.work.shared && O.plan.shared === O.work.shared && O.plan.shared !== S.plan.shared, ""]);
    const B = run(OLD.plan, O.plan.shared);
    const lists = [[[p(1, { test: 2, code: 1 }), p(2, { documentation: 1, code: 4 }, null, "approved")], 3, {}], [[p(1, { code: 0 }, null, "approved")], 3, {}], [[p(1, { test: 1 }), { pass: 2, verdict: "running" }], 3, {}],
      [[p(1, { test: 1 }), { pass: 2, verdict: "running" }], 3, { closed: true }], [[p(1, { test: 2 }), { pass: 2, verdict: "changes-requested", note: "no count" }, p(3, { code: 1 }, null, "approved")], 3, {}], [[], 3, {}], [[p(1, { code: 1 }), p(2, { code: 2 })], 1, { line: false }]];
    const differ = lists.filter(([q, n, o]) => visible(A.slotBarFindings(q, n, o)) !== visible(B.slotBarFindings(q, n, o))).map(([q, n, o]) => [visible(A.slotBarFindings(q, n, o)), visible(B.slotBarFindings(q, n, o))]);
    c.push(["every pass with no severity: the cells and the line exactly as before, the words for a screen reader apart", !differ.length, js(differ).slice(0, 400)]);
    c.push(["…those words now the findings line's (\"3 findings (2 test, 1 code)\", before \"3 findings (test 2, code 1)\")", label(A.slotBarFindings(lists[0][0], 3)).includes("Quality Review 1: 3 findings (2 test, 1 code)") && label(B.slotBarFindings(lists[0][0], 3)).includes("Quality Review 1: 3 findings (test 2, code 1)"), label(A.slotBarFindings(lists[0][0], 3))]);
    const passes = [p(1, { code: 15, documentation: 3 }, { other: 16, minor: 2 }), p(1, { code: 1, test: 2 }), p(1, null, { minor: 4 }, "approved"), p(1, { code: 0 }, null, "approved"), { pass: 1, verdict: "approved" }, { pass: 2, verdict: "running" }, p(1, { style: 2 }, { other: 2 })];
    c.push(["the Quality Reviews column's label beside a Pill (passFindingsLabel()) is the same as before for every pass, severities included", passes.every(x => A.passFindingsLabel(x) === B.passFindingsLabel(x)), js(passes.filter(x => A.passFindingsLabel(x) !== B.passFindingsLabel(x)))]);
  });

  const HA = require(sk("verify/prp/a1-ledger/harness.js"));
  guard("the hooks: the Quality Reviews Tile, the landed runs' SlotBar and their inspector", c => {
    const ctx = vm.createContext({ console: { error() {}, log() {} }, document: { querySelectorAll: () => [] } });
    vm.runInContext(block(H.plan) + "\n" + names(H.plan) + "\nvar LANDED=false, STOPPED=false;\n" + planReading(H.plan) + "\n" + S.plan.body + "\n;this.hook=hook;", ctx);
    const PL = JSON.parse(rd(sk("verify/prp/wd-findings/issue-board-severities.plan.json")));
    vm.runInContext("LANDED=true;", ctx); const tile = ctx.hook("review-tile", PL.wip.qa, PL.wip.qaMax);
    c.push(["the Quality Reviews Tile, on the fixture's landed board: \"3\" over \"minor 1 · other 2\" over \"test 2 · code 1\"; \"3\" over \"minor 3\" over \"by kind not recorded\"; the pass recorded running its glyph alone", js(cells(tile)) === js(["3|minor 1 · other 2|test 2 · code 1", "3|minor 3|by kind not recorded", "–"]) && lineOf(tile) === "findings, pass by pass: 3 → 3", js([cells(tile), lineOf(tile)])]);
    const WS = JSON.parse(rd(sk("verify/prp/wd-findings/work-board-severities.json"))), K = n => `${WS.repo}#${n}`;
    const R = HA.run("work", { B: WS, ROWS: WS.rows }, { findings: HA.findingsBody("work") }), e = HA.el(); R.displays[0].draw(e); const r47 = HA.rowOf(e.innerHTML, K(47));
    c.push(["the repository work board's landed runs: under #47's first slot \"3\", \"minor 1 · other 2\", \"test 2 · code 1\"", r47.includes('<span class="slotbar-finding"><b>3</b><small>minor 1 · other 2</small><small>test 2 · code 1</small></span>') && !R.errors.length, (/slotbar-findings[\s\S]*?<\/div>/.exec(r47) || [""])[0] + js(R.errors)]);
    const en = R.displays[0].inspect(K(47));
    c.push(["…its inspector's pass line in the findings line's words: \"Quality Review 1: changes requested · 3 findings (1 minor, 2 other; 2 test, 1 code)\"", en.includes("Quality Review 1: changes requested · 3 findings (1 minor, 2 other; 2 test, 1 code)</li>") && /Quality Review 3: no verdict recorded<\/li>/.test(en), en.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(-400)]);
    const R0 = HA.run("work", { B: WS, ROWS: WS.rows }), en0 = R0.displays[0].inspect(K(47));
    c.push(["…in a tree without the findings' own slot, the inspector's pass line as before: the count and the kinds", en0.includes("Quality Review 1: changes requested · 3 findings (test 2, code 1)</li>"), en0.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(-300)]);
    const TP = JSON.parse(rd(sk("verify/prp/a1-ledger/tracking.plan.json"))), row = TP.rows.find(r => r.unit && r.unit.issue === 47), q1 = row && row.unit && row.unit.run && Array.isArray(row.unit.run.qa) ? row.unit.run.qa.find(x => x.pass === 1) : null;
    if (q1) q1.severity = { minor: 1, other: 2 };
    const RT = HA.run("plan", { PLAN: TP, ROWS: TP.rows, TRACKING: true }, { findings: HA.findingsBody("plan") }), et = HA.el(); RT.displays[0].draw(et);
    const t47 = HA.rowOf(et.innerHTML, `${TP.repo}#47`), F1 = q1 ? A.passFindingCounts(q1) : null;
    const want = F1 ? `<span class="slotbar-finding"><b>${F1.total}</b><small>minor 1 · other 2</small><small>${F1.kinds.map(([k, n]) => `${k} ${n}`).join(" · ")}</small></span>` : "";
    c.push(["the tracking board's landed runs: a unit's pass with its severities drawn the same way, and its inspector's line the findings line", !!q1 && t47.includes(want) && RT.displays[0].inspect(`${TP.repo}#47`).includes(esc(` · ${A.findingsLineText(F1)}</li>`).replace("&lt;/li&gt;", "</li>")) && !RT.errors.length, (/slotbar-findings[\s\S]*?<\/div>/.exec(t47) || [""])[0] + js(RT.errors)]);
  });

  guard("one block: the same text in the three templates' slots; everything else as before", c => {
    c.push(["the findings block is the same text in s13, s33 and s46", !!S.plan.shared && S.plan.shared === S.work.shared && S.work.shared === S.org.shared, ""]);
    const rr = ["work", "plan"].map(k => HA.shared(HA.body(k, "script")));
    c.push(["the landed runs' shared block is the same text in s36 and s21, rrFindings() in it", !!rr[0] && rr[0] === rr[1] && /function rrFindings\(p\)\{ if\(typeof passFindingCounts==="function"&&typeof findingsLineText==="function"\)/.test(rr[0]), ""]);
    const code = t => String(t).replace(/\/\*[\s\S]*?\*\//g, "").trim();
    c.push(["each template's own hooks after the block as before: review-tile on the issue board, review-cell and runs-legend on the work boards (the org work board's the repository work board's code, its comment its own)", S.plan.tail === O.plan.tail && S.work.tail === O.work.tail && code(S.org.tail) === code(S.work.tail), js([S.plan.tail === O.plan.tail, S.work.tail === O.work.tail, code(S.org.tail) === code(S.work.tail)])]);
    c.push(["the slot markers as before, in the issue board and the repository work board", js(markers(H.plan)) === js(markers(OLD.plan)) && js(markers(H.work)) === js(markers(OLD.work)), ""]);
    const changed = (k, mine) => ids(H[k]).filter(id => !mine.includes(id) && body(H[k], id) !== body(OLD[k], id));
    c.push(["every other slot body as before (the issue board's but s13 and s21, the repository work board's but s33 and s36)", !changed("plan", ["s13", "s21"]).length && !changed("work", ["s33", "s36"]).length, js([changed("plan", ["s13", "s21"]), changed("work", ["s33", "s36"])])]);
  });

  guard("the feature probe review-cells-severities", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "review-cells-severities"), src = rd(sk("system/scripts/features.js"));
    const ps = /const PRP_SINCE = \{([^}]*)\}/.exec(src), waves = ps ? [...ps[1].matchAll(/:\s*(\d+)/g)].map(m => Number(m[1])) : [];
    c.push(["a probe for issue and tracking boards, the repository work board and the org work board; the state boards each say why not", !!f && js(f.types) === js(["plan-board", "work-board", "org-work-board"]) && ["system", "supersystem"].every(k => f.notFor && f.notFor[k] && !F.applicable(k).some(x => x.id === "review-cells-severities")), js(f && [f.types, f.notFor])]);
    c.push(["its since a number written in its slot, a skill step after every wave's (PRP_SINCE)", !!f && Number.isInteger(f.since) && waves.length > 0 && waves.every(n => f.since > n) && /\/\* slot s82 begin \*\/[\s\S]*id: "review-cells-severities"[^\n]*since: \d+, [\s\S]*\/\* slot s82 end \*\//.test(src), js({ since: f && f.since, waves })]);
    c.push(["it asks drawnBefore() first, with the hook the board draws its findings through", /id: "review-cells-severities"[\s\S]*?test: \(h, k\) => drawnBefore\(h, k === "plan-board" \? "review-tile" : "review-cell"\) \|\| /.test(src), ""]);
    const miss = (h, k) => F.probe(h, k).filter(m => m.id === "review-cells-severities");
    c.push(["every template passes it", !miss(H.plan, "plan-board").length && !miss(H.work, "work-board").length && !miss(H.org, "org-work-board").length, js([miss(H.plan, "plan-board"), miss(H.work, "work-board"), miss(H.org, "org-work-board")])]);
    const mo = miss(OLD.plan, "plan-board"), mw = miss(OLD.work, "work-board");
    c.push(["a page drawn with the cells before this change fails it, saying so (the issue board, the repository work board)", mo.length === 1 && mw.length === 1 && /do not lead with the severities/.test(mo[0].why), js([mo, mw]).slice(0, 300)]);
    c.push(["…which still passes review-findings, the probe of the cells as they were", !F.probe(OLD.plan, "plan-board").some(m => m.id === "review-findings") && !F.probe(OLD.work, "work-board").some(m => m.id === "review-findings"), ""]);
    const before = h => h.split('hook("review-').join('hook("x-review-'), noBlock = h => h.split("/* displays:begin").join("/* displays begin");
    c.push(["a page drawn before the hook, or before the displays block (a committed board until its next re-render), passes it", !miss(before(OLD.plan), "plan-board").length && !miss(before(OLD.work), "work-board").length && !miss(noBlock(OLD.plan), "plan-board").length && !miss(noBlock(OLD.work), "work-board").length, ""]);
  });

  guard("the pages for a look in a browser", c => {
    const lib = require(sk("plan/scripts/lib.js"));
    const page = (tpl, id, dataRel, dir, name, side) => { const text = rd(sk(dataRel)), open = `<script type="application/json" id="${id}">`, a = tpl.indexOf(open), b = tpl.indexOf("</script>", a + open.length);
      if (a < 0 || b < 0) throw new Error(`no ${id} block`); const html = tpl.slice(0, a + open.length) + "\n" + text.replace(/<\/script/gi, "<\\/script").trim() + "\n" + tpl.slice(b);
      const d = path.join(OUT, dir); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), html); fs.writeFileSync(path.join(d, side), lib.sidecarText(id, text)); return path.join(d, name); };
    const ip = page(H.plan, "plan", "verify/prp/wd-findings/issue-board-severities.plan.json", "issue-board", "dashboard.html", "plan.js");
    const wp = page(H.work, "board", "verify/prp/wd-findings/work-board-severities.json", "work-board", "index.html", "board.js");
    const F = require(sk("system/scripts/features.js")), miss = (f, k) => F.probe(rd(f), k).filter(m => /^review-/.test(m.id));
    c.push([`the issue board page, its Quality Reviews Tile drawing the severities (${ip})`, fs.existsSync(ip) && !miss(ip, "plan-board").length, js(miss(ip, "plan-board"))]);
    c.push([`the repository work board page, its landed runs' SlotBar drawing them (${wp})`, fs.existsSync(wp) && !miss(wp, "work-board").length, js(miss(wp, "work-board"))]);
  });
  return groups;
};

if (require.main === module) {
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/")), a = process.argv.indexOf("--out");
  let bad = 0;
  module.exports({ sk, targets: [], out: a > 0 ? path.resolve(process.argv[a + 1]) : undefined }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
