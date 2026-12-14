// The cases of each Quality Review's findings (the display build, A3; verify/slots.json, job a3-findings), run by verify-templates.js (it passes
// its helpers in), or on its own with no browser: node verify/cases-prp-a3-findings.js [--out <dir>].
// 1. One block, the same text in the slots of the issue board, the repository work board and the org work board (s13, s33, s46): a pass's
//    findings counted (passFindingCounts()), the row under a SlotBar (slotBarFindings()) and the label beside a Pill (passFindingsLabel()).
// 2. The block run alone: under each slot its count, its severities where recorded and its kinds in order ("test 2 · code 1"), "no findings"
//    at zero, each pass said in its findings line's words, "not used" under an empty slot, "?" over "not recorded" where a pass counts nothing, "in progress" while a pass runs; a pass with no verdict on a closed board
//    the template's glyph alone, its words left to the template; never a dash or a colour of its own; then "findings, pass by pass: 3 → 5"
//    where two or more passes are counted; the data escaped. Beside a Pill, a Quality Review's findings line: the count, then the severities,
//    then the kinds, each zero left out ("18 findings (2 minor, 16 other; 3 documentation, 15 code)"), the issue board's findingsWords() words.
// 3. The hooks, drawn through the templates' displays block, each pass read as the template reads it: on the issue board through qaResult()
//    (a landed or cancelled board's pass with no verdict "none", drawn with QA_RES.none's glyph, "no verdict recorded" said once, by the
//    template), the Tile's figure still the number of passes; on the work boards nothing beside a pass with no verdict (its Pill, QA.none by
//    qaKey(), says it), the counts beside the others, and their Legend's entry only where a label is drawn.
// 4. The feature probe review-findings: drawnBefore() first, since PRP_SINCE.A; every template carries it; a board with the hooks and none of
//    the drawing fails it; a board drawn before the hooks passes it; the state boards say why it does not fit them.
// 5. This job's fixtures (verify/prp/a3-findings/): each derived from a standard fixture, its Quality Reviews alone changed.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpA3Findings(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/"))), targets = (X && X.targets) || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const T = { plan: "templates/work/dashboard.html", work: "templates/work/board.html", org: "templates/work/org-board.html" }, SLOT = { plan: "s13", work: "s33", org: "s46" }, CSS = { plan: "s01", work: "s25", org: "s39" };
  const H = Object.fromEntries(Object.entries(T).map(([k, f]) => [k, rd(tp(f))]));
  const body = (h, id) => { const a = `/* slot ${id} begin */\n`, i = h.indexOf(a), j = h.indexOf(`/* slot ${id} end */`); return i < 0 || j < i ? null : h.slice(i + a.length, j); };
  const END = 'return w?`<span class="review-findings">${dEsc(w)}</span>`:""; }';
  const shared = b => { const i = b ? b.indexOf(END) : -1; return i < 0 ? null : b.slice(0, i + END.length); };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return a < 0 || b < 0 ? null : h.slice(a, b + "/* displays:end */".length); };
  const line = (h, re) => (h.match(re) || [""])[0];
  /* the template's own lines a slot's code, or a case, reads */
  const names = h => line(h, /^const PASS_NAME="Quality Review".*$/m);
  const planReading = h => [line(h, /^const QA=\{approved:.*$/m), line(h, /^const QA_RES=\{.*$/m), line(h, /^function qaResult\(p\)\{[\s\S]*?"minor":"other"; \}$/m)].join("\n");
  const workReading = h => [line(h, /^const QA=\{approved:.*$/m), line(h, /^const qaKey=.*$/m)].join("\n");
  const S = {}; Object.keys(T).forEach(k => { S[k] = { body: body(H[k], SLOT[k]), css: body(H[k], CSS[k]) }; S[k].shared = shared(S[k].body); });
  const visible = h => String(h).replace(/aria-label="[^"]*"/g, "");

  guard("one block, the same text in the three templates' slots", c => {
    c.push(["each script slot holds the block (passFindingCounts, slotBarFindings, passFindingsLabel)", Object.values(S).every(x => x.shared && /function passFindingCounts\(p\)\{/.test(x.shared) && /function slotBarFindings\(qa,slots,o\)\{/.test(x.shared) && /function passFindingsLabel\(p\)\{/.test(x.shared)), Object.entries(S).filter(([, x]) => !x.shared).map(([k]) => k).join(", ")]);
    c.push(["the block is the same text in s13, s33 and s46", S.plan.shared === S.work.shared && S.work.shared === S.org.shared, ""]);
    c.push(["every slot declares functions only at its top level, so a slot anywhere in the script may call them (another display's SlotBar among them)", Object.values(S).every(x => x.body && !/^(?:const|let|var) /m.test(x.body)), Object.entries(S).filter(([, x]) => /^(?:const|let|var) /m.test(x.body || "")).map(([k]) => k).join(", ")]);
    c.push(["each template's names line, read by the block, is there (PASS_NAME, REVIEW, passName)", Object.values(H).every(h => /^const PASS_NAME="Quality Review", REVIEW="review", passName=n=>`\$\{PASS_NAME\} \$\{n\}`/m.test(h)), ""]);
    c.push(["each template's own reading of a pass with no verdict is there: QA_RES.none and qaResult() on the issue board, QA.none and qaKey() on the work boards", /none:\{cls:"neutral",g:"–",label:"no verdict recorded"\}/.test(planReading(H.plan)) && /return LANDED\|\|STOPPED\?"none":"running";/.test(planReading(H.plan)) && ["work", "org"].every(k => /none:\{g:"–",l:"no verdict recorded",c:"neutral"\}/.test(workReading(H[k])) && /^const qaKey=\(r,p\)=>/m.test(workReading(H[k]))), ""]);
    const rowCss = x => { const i = (x || "").indexOf("/* each Quality Review's findings under its slot of a SlotBar"), j = (x || "").indexOf(".slotbar-findings-line{"); return i < 0 || j < i ? null : x.slice(i, x.indexOf("\n", j)); };
    c.push(["the row's CSS is the same block in each CSS slot (s01, s25, s39), so any SlotBar of passes draws it; the work boards' also style the label beside a Pill", !!rowCss(S.plan.css) && rowCss(S.plan.css) === rowCss(S.work.css) && rowCss(S.work.css) === rowCss(S.org.css) && /\.review-findings\{/.test(S.work.css) && /\.review-findings\{/.test(S.org.css), ""]);
    c.push(["the slots' CSS draws no dash and no colour of its own (words only: ink and its second shade)", Object.values(S).every(x => x.css && !/dash/.test(x.css) && !/#[0-9a-f]{3,6}\b|rgb|hsl|--(?:good|warning|serious|critical|accent)/i.test(x.css)), Object.values(S).map(x => (x.css || "").length).join(", ")]);
    c.push(["the slots' code draws no dash and no status colour", Object.values(S).every(x => !/dash|class="[^"]*\b(?:good|warning|serious|critical|accent)\b/.test(x.body)), ""]);
  });

  /* the block run alone, with the names of a template (no QA_RES or QA: the glyph's fallback, the same "–") */
  const ctxOf = (k, extra) => { const ctx = vm.createContext({ console }); vm.runInContext(line(H[k], /^const dEsc=.*$/m) + "\n" + names(H[k]) + "\n" + (extra || "") + "\n" + S[k].shared + "\n;this.API={passFindingCounts,slotBarFindings,passFindingsLabel,noVerdictGlyph};", ctx); return ctx.API; };
  const cells = h => [...h.matchAll(/<span class="slotbar-finding[^"]*">(.*?)<\/span>(?=<span class="slotbar-finding|<\/div>)/g)].map(m => m[1].replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, ""));
  const lineOf = h => (/<div class="slotbar-findings-line">(.*?)<\/div>/.exec(h) || [, null])[1];
  guard("the block run alone: the counts, the words, the line", c => {
    const A = ctxOf("plan");
    const F = A.passFindingCounts({ pass: 1, verdict: "changes-requested", findings: { code: 1, test: 2, documentation: 0 } });
    c.push(["a pass counted: its total, its kinds in order (documentation, test, code), a zero left out", F.state === "counted" && F.total === 3 && js(F.kinds) === js([["test", 2], ["code", 1]]) && F.byKind, js(F)]);
    const U = A.passFindingCounts({ pass: 1, verdict: "approved", findings: { code: 1, style: 4, test: 2 } });
    c.push(["…a kind the order does not know after the known ones", js(U.kinds) === js([["test", 2], ["code", 1], ["style", 4]]) && U.total === 7, js(U.kinds)]);
    const V = A.passFindingCounts({ pass: 2, verdict: "changes-requested", severity: { minor: 3, other: 1 } });
    c.push(["…counted by severity only: the severities' total, no kinds, its severities in order (minor, other)", V.state === "counted" && V.total === 4 && !V.byKind && js(V.severities) === js([["minor", 3], ["other", 1]]), js(V)]);
    const SV = A.passFindingCounts({ pass: 1, verdict: "changes-requested", findings: { code: 15, documentation: 3 }, severity: { other: 16, minor: 2, major: 0 } });
    c.push(["…its severities in order (minor, other), a zero left out, beside its kinds", js(SV.severities) === js([["minor", 2], ["other", 16]]) && js(SV.kinds) === js([["documentation", 3], ["code", 15]]) && SV.total === 18 && js(F.severities) === js([]), js(SV)]);
    c.push(["…no count recorded (none, a text, an array, negative or fractional counts): uncounted", ["x", null, [], { a: -1 }, { a: 1.5 }].every(f => A.passFindingCounts({ pass: 1, verdict: "approved", findings: f }).state === "uncounted") && A.passFindingCounts({ pass: 1, verdict: "approved" }).state === "uncounted", ""]);
    c.push(["…a pass running: running, whatever it records", A.passFindingCounts({ pass: 2, verdict: "running", findings: { test: 1 } }).state === "running", ""]);
    const two = A.slotBarFindings([{ pass: 1, verdict: "changes-requested", findings: { test: 2, code: 1 } }, { pass: 2, verdict: "approved", findings: { documentation: 1, test: 0, code: 4 } }], 3);
    c.push(["under each slot its count, then its severities, then its kinds (passes counted by kind only: no severities), \"not used\" under the empty one", js(cells(two)) === js(["3|test 2 · code 1", "5|documentation 1 · code 4", "not used"]), js(cells(two))]);
    c.push(["…then \"findings, pass by pass: 3 → 5\"", lineOf(two) === "findings, pass by pass: 3 → 5", lineOf(two)]);
    c.push(["…one entry per slot, as many as the SlotBar's slots, all said in its label, each pass in its findings line's words", /^<div class="slotbar-findings" role="img" aria-label="findings under each slot: Quality Review 1: 3 findings \(2 test, 1 code\); Quality Review 2: 5 findings \(1 documentation, 4 code\); a review not used">/.test(two), two.slice(0, 220)]);
    const one = A.slotBarFindings([{ pass: 1, verdict: "approved", findings: { documentation: 0, test: 0, code: 0 } }], 3);
    c.push(["a pass counted at zero: \"0\" and \"no findings\"; one pass counted: the line says what the figure is", js(cells(one)) === js(["0|no findings", "not used", "not used"]) && lineOf(one) === "under each slot: its review's findings, by kind", js([cells(one), lineOf(one)])]);
    const rq = [{ pass: 1, verdict: "changes-requested", findings: { test: 1 } }, { pass: 2, verdict: "running" }];
    c.push(["a pass running: \"in progress\" while the run goes on, counted in no line", js(cells(A.slotBarFindings(rq, 3, {}))) === js(["1|test 1", "in progress", "not used"]) && lineOf(A.slotBarFindings(rq, 3, {})) === "under each slot: its review's findings, by kind", js(cells(A.slotBarFindings(rq, 3, {})))]);
    const byNone = A.slotBarFindings(rq, 3, { none: p => p.verdict === "running" }), byClosed = A.slotBarFindings(rq, 3, { closed: true });
    c.push(["a pass with no verdict on a closed board (o.none, else o.closed and recorded running): the template's glyph alone, \"no verdict recorded\" only in the row's label, never a dash",
      js(cells(byNone)) === js(["1|test 1", "–", "not used"]) && byNone === byClosed && /<span class="slotbar-finding none"><b>–<\/b><\/span>/.test(byNone) && !/no verdict recorded/.test(visible(byNone)) && /Quality Review 2: no verdict recorded/.test(byNone) && !/dash/.test(byNone), js(cells(byNone))]);
    c.push(["…o.none decides alone where it is given (false: the pass is read as running); o.running is the template's reading of a pass running", js(cells(A.slotBarFindings(rq, 3, { closed: true, none: () => false }))) === js(["1|test 1", "in progress", "not used"]) && js(cells(A.slotBarFindings([{ pass: 1, verdict: "odd", findings: { code: 2 } }], 1, { running: () => true }))) === js(["in progress"]), ""]);
    c.push(["…the glyph is the template's: QA_RES.none on an issue board, QA.none on a work board", ctxOf("plan", 'var QA_RES={none:{g:"X1"}};').noVerdictGlyph() === "X1" && ctxOf("work", 'var QA={none:{g:"X2"}};').noVerdictGlyph() === "X2" && A.noVerdictGlyph() === "–", ""]);
    const uq = [{ pass: 1, verdict: "changes-requested", findings: { test: 2 } }, { pass: 2, verdict: "changes-requested", note: "no count" }, { pass: 3, verdict: "approved", findings: { code: 1 } }];
    c.push(["a pass that counts nothing: \"?\" and \"not recorded\", and \"?\" in its place on the line", js(cells(A.slotBarFindings(uq, 3))) === js(["2|test 2", "?|not recorded", "1|code 1"]) && lineOf(A.slotBarFindings(uq, 3)) === "findings, pass by pass: 2 → ? → 1", js([cells(A.slotBarFindings(uq, 3)), lineOf(A.slotBarFindings(uq, 3))])]);
    c.push(["counted by severity only: its total, its severities and \"by kind not recorded\"", js(cells(A.slotBarFindings([{ pass: 1, verdict: "changes-requested", severity: { minor: 3 } }], 3))) === js(["3|minor 3|by kind not recorded", "not used", "not used"]), js(cells(A.slotBarFindings([{ pass: 1, verdict: "changes-requested", severity: { minor: 3 } }], 3)))]);
    c.push(["no pass: \"not used\" under every slot and no line; more passes than slots: one entry per pass", js(cells(A.slotBarFindings([], 3))) === js(["not used", "not used", "not used"]) && lineOf(A.slotBarFindings([], 3)) === null && cells(A.slotBarFindings([{ pass: 1, verdict: "approved", findings: { code: 0 } }, { pass: 2, verdict: "approved", findings: { code: 0 } }], 1)).length === 2, ""]);
    c.push(["nothing drawn with no slot and no pass; o.line false draws no line", A.slotBarFindings([], 0) === "" && A.slotBarFindings(null, null) === "" && lineOf(A.slotBarFindings([{ pass: 1, verdict: "approved", findings: { code: 1 } }, { pass: 2, verdict: "approved", findings: { code: 2 } }], 3, { line: false })) === null, ""]);
    const ev = A.slotBarFindings([{ pass: 1, verdict: "approved", findings: { "<b>x</b>": 1 } }], 1);
    c.push(["a kind's name is the data's, escaped", !/<b>x<\/b>/.test(ev) && /&lt;b&gt;x&lt;\/b&gt; 1/.test(ev), ev]);
    const L = p => A.passFindingsLabel(p);
    c.push(["beside a Pill, a Quality Review's findings line: the count, then the severities, then the kinds, each zero left out: \"18 findings (2 minor, 16 other; 3 documentation, 15 code)\", \"3 findings (2 test, 1 code)\", \"0 findings\", \"1 finding (1 code)\", by severity only \"4 findings (4 minor)\"",
      L({ pass: 1, verdict: "changes-requested", findings: { code: 15, documentation: 3 }, severity: { other: 16, minor: 2 } }) === '<span class="review-findings">18 findings (2 minor, 16 other; 3 documentation, 15 code)</span>' && L({ pass: 1, verdict: "changes-requested", findings: { code: 1, test: 2 } }) === '<span class="review-findings">3 findings (2 test, 1 code)</span>' && L({ pass: 1, verdict: "approved", findings: { code: 0 } }) === '<span class="review-findings">0 findings</span>' && L({ pass: 1, verdict: "approved", findings: { code: 1 } }) === '<span class="review-findings">1 finding (1 code)</span>' && L({ pass: 1, verdict: "approved", severity: { minor: 4 } }) === '<span class="review-findings">4 findings (4 minor)</span>',
      [L({ pass: 1, verdict: "changes-requested", findings: { code: 15, documentation: 3 }, severity: { other: 16, minor: 2 } }), L({ pass: 1, verdict: "approved", severity: { minor: 4 } })].join(" | ")]);
    /* the same words as the issue board's own findings line (its names block, findingsWords(); passnames.js), wherever that line draws a count */
    const FW = (() => { const ctx = vm.createContext({}); vm.runInContext([/^const findingsTotal=.*$/m, /^const FINDING_KINDS=.*$/m, /^const findingParts=.*$/m, /^const findingsWords=[\s\S]*?:""; \};$/m].map(re => line(H.plan, re)).join("\n") + "\n;this.fw=findingsWords;", ctx); return ctx.fw; })();
    const same = [[{ code: 15, documentation: 3 }, { other: 16, minor: 2 }], [{ code: 1, test: 2 }], [undefined, { minor: 4 }], [{ code: 1 }], [{ style: 2, code: 1 }, { other: 3 }], [{ test: 0, code: 5 }, { minor: 0, other: 5 }]];
    const differ = same.filter(([f, s]) => L({ pass: 1, verdict: "approved", findings: f, severity: s }) !== `<span class="review-findings">${FW(f, s)}</span>`).map(([f, s]) => [L({ pass: 1, verdict: "approved", findings: f, severity: s }), FW(f, s)]);
    c.push(["…the same words as the issue board's findings line (findingsWords()) wherever that line draws a count", typeof FW === "function" && !differ.length, js(differ)]);
    c.push(["…\"findings not recorded\" where it counts nothing; nothing beside a pass with no verdict, running or recorded running (its Pill says which)", L({ pass: 1, verdict: "approved" }) === '<span class="review-findings">findings not recorded</span>' && L({ pass: 2, verdict: "running" }) === "", L({ pass: 2, verdict: "running" })]);
    const W = ctxOf("work");
    c.push(["the work board's names give the same drawing as the issue board's", W.slotBarFindings([{ pass: 1, verdict: "approved", findings: { test: 2 } }], 3) === A.slotBarFindings([{ pass: 1, verdict: "approved", findings: { test: 2 } }], 3), ""]);
  });

  /* the hooks, drawn through each template's displays block with the template's own reading of a pass */
  const hookCtx = (k, extra) => { const ctx = vm.createContext({ console: { error() {}, log() {} }, document: { querySelectorAll: () => [] } }); vm.runInContext(block(H[k]) + "\n" + names(H[k]) + "\n" + (extra || "") + "\n" + S[k].body + "\n;this.hook=hook;this.HOOKS=HOOKS;", ctx); return ctx; };
  guard("the hooks: the Quality Reviews Tile, the work boards' column and their Legend, each pass read as the template reads it", c => {
    const P = hookCtx("plan", "var LANDED=false, STOPPED=false;\n" + planReading(H.plan) + "\nthis.qaResult=qaResult;"), qa = [{ pass: 1, verdict: "changes-requested", findings: { test: 2, code: 1 } }, { pass: 2, verdict: "running" }];
    c.push(["the issue board's slot adds to the review-tile hook only", js(Object.keys(P.HOOKS)) === js(["review-tile"]), js(Object.keys(P.HOOKS))]);
    const open = P.hook("review-tile", qa, 3); vm.runInContext("LANDED=true;", P); const landed = P.hook("review-tile", qa, 3), rLanded = qa.map(p => P.qaResult(p)); vm.runInContext("LANDED=false;STOPPED=true;", P); const stopped = P.hook("review-tile", qa, 3);
    c.push(["on a board in flight the pass running reads \"in progress\"", /slotbar-findings/.test(open) && js(cells(open)) === js(["3|test 2 · code 1", "in progress", "not used"]), js(cells(open))]);
    c.push(["on a landed or cancelled board it reads as qaResult() reads it, \"none\": QA_RES.none's glyph alone, the words said once, by the template's sub-line", js(rLanded) === js(["other", "none"]) && js(cells(landed)) === js(["3|test 2 · code 1", "–", "not used"]) && landed === stopped && !/no verdict recorded/.test(visible(landed)), js(cells(landed))]);
    c.push(["the template's sub-line says \"no verdict recorded\" for that pass (QA_RES.none.label), and the SlotBar draws its slot neutral", /qaResult\(p\)==="none"\?QA_RES\.none\.label/.test(H.plan) && /cls:QA_RES\[qaResult\(p\)\]\.cls/.test(H.plan), ""]);
    c.push(["the template calls the hook under the SlotBar, above the Tile's Legend, and the Tile's figure stays the number of passes", /segBar\(qaParts,[^\n]*\)\+\(typeof hook==="function"\?hook\("review-tile",qa,qmax\):""\)\+K\.qa/.test(H.plan) && /<div class="kpi-tile" data-tile="qa">\$\{TR\("qa"\)\}<div class="l">\$\{PASS_NAME\}s<\/div><div class="v">\$\{qa\.length\}/.test(H.plan), ""]);
    ["work", "org"].forEach(k => {
      const W = hookCtx(k, "var ROWS=[]; var STATUS={landed:{},abandoned:{},building:{},merged:{}}; function stOf(r){ return STATUS[r.status]?r.status:'no-board'; } function qaShown(r){ return Array.isArray(r.qa)?r.qa:[]; }\n" + workReading(H[k]) + "\nthis.qaKey=qaKey;");
      c.push([`${T[k]}: its slot adds to review-cell and runs-legend`, js(Object.keys(W.HOOKS).sort()) === js(["review-cell", "runs-legend"]), js(Object.keys(W.HOOKS))]);
      const p = { pass: 1, verdict: "changes-requested", findings: { test: 2, code: 1 } }, run = { pass: 2, verdict: "running" };
      c.push([`${T[k]}: beside each pass its findings, in the findings line's order`, W.hook("review-cell", { status: "building" }, p) === '<span class="review-findings">3 findings (2 test, 1 code)</span>' && W.hook("review-cell", { status: "building" }, Object.assign({}, p, { severity: { minor: 1, other: 2 } })) === '<span class="review-findings">3 findings (1 minor, 2 other; 2 test, 1 code)</span>', W.hook("review-cell", { status: "building" }, p)]);
      c.push([`${T[k]}: nothing beside a pass with no verdict, on a run in flight (Pill "in progress") or closed (qaKey() "none", Pill "no verdict recorded"): the words once`,
        ["building", "landed", "abandoned", "merged"].every(s => W.hook("review-cell", { status: s }, run) === "") && W.qaKey({ status: "landed" }, run) === "none" && W.qaKey({ status: "abandoned" }, run) === "none" && W.qaKey({ status: "building" }, run) === "running", js(["landed", "building"].map(s => W.qaKey({ status: s }, run)))]);
      c.push([`${T[k]}: no Legend entry while no label is drawn`, W.hook("runs-legend") === "" && (vm.runInContext("ROWS=[{status:'landed',qa:[{pass:1,verdict:'running'}]}];", W), W.hook("runs-legend")) === "", W.hook("runs-legend")]);
      vm.runInContext("ROWS=[{status:'landed',qa:[{pass:1,verdict:'approved',findings:{code:0}}]}];", W);
      c.push([`${T[k]}: the Legend's entry once a label is drawn, its sample in the label's class`, /^<span><span class="review-findings">n findings \(n severity; n kind\)<\/span> beside a review's Pill: the findings it returned, their count, then by severity \(minor, other\), then by kind \(documentation, test, code\)<\/span>$/.test(W.hook("runs-legend")), W.hook("runs-legend")]);
      c.push([`${T[k]}: the template calls review-cell after each pass's Pill and its in-place mark, and runs-legend at the Legend's end`, H[k].includes('${inPlaceMark(p)}${(typeof hook==="function"?hook("review-cell",r,p):"")}') && H[k].includes('(typeof hook==="function"?hook("runs-legend"):"")'), ""]);
    });
  });

  guard("the feature probe review-findings", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "review-findings"), src = rd(sk("system/scripts/features.js"));
    c.push(["it applies to issue and tracking boards, the repository work board and the org work board; the state boards each say why not", !!f && js(f.types) === js(["plan-board", "work-board", "org-work-board"]) && ["system", "supersystem"].every(k => f.notFor && f.notFor[k] && !F.applicable(k).some(x => x.id === "review-findings")), js(f && [f.types, f.notFor])]);
    c.push(["it follows the display probes' convention: drawnBefore(h, its hook) first, since PRP_SINCE.A", /id: "review-findings"[^\n]*since: PRP_SINCE\.A,/.test(src) && /test: \(h, k\) => drawnBefore\(h, k === "plan-board" \? "review-tile" : "review-cell"\) \|\| need\(/.test(src), ""]);
    const miss = (h, k) => F.probe(h, k).filter(m => m.id === "review-findings");
    c.push(["every template passes it", !miss(H.plan, "plan-board").length && !miss(H.work, "work-board").length && !miss(H.org, "org-work-board").length, js([miss(H.plan, "plan-board"), miss(H.work, "work-board"), miss(H.org, "org-work-board")])]);
    const strip = (h, ids) => ids.reduce((t, id) => { const b = body(t, id); return b == null ? t : t.replace(b, ""); }, h);
    c.push(["a board with the hooks and none of the drawing fails it, naming what is missing", miss(strip(H.plan, ["s01", "s13"]), "plan-board").length === 1 && miss(strip(H.work, ["s25", "s33"]), "work-board").length === 1 && miss(strip(H.org, ["s39", "s46"]), "org-work-board").length === 1 && /slotBarFindings/.test(miss(strip(H.plan, ["s01", "s13"]), "plan-board")[0].why), js(miss(strip(H.plan, ["s01", "s13"]), "plan-board"))]);
    const oldOrder = h => h.split(",severities:inOrder(s,SEVERITY)}; }").join("}; }").split('"findings not recorded":findingsLineText(F);').join('"findings not recorded":findingsCount(F.total);');
    c.push(["a board whose findings beside a pass are not in the findings line's order (no severities counted, the count alone) fails it, saying so", ["plan", "work", "org"].every(k => { const m = miss(oldOrder(H[k]), k === "plan" ? "plan-board" : k === "work" ? "work-board" : "org-work-board"); return m.length === 1 && /findings line's order/.test(m[0].why); }), js(miss(oldOrder(H.work), "work-board"))]);
    const before = (h, ids) => strip(h, ids).split('hook("review-').join('hook("x-review-'), noBlock = h => strip(h, Object.values(SLOT).concat(Object.values(CSS))).split("/* displays:begin").join("/* displays begin");
    c.push(["a board drawn before the hooks, or before the displays block (a committed board until its next re-render), passes it", !miss(before(H.plan, ["s01", "s13"]), "plan-board").length && !miss(before(H.work, ["s25", "s33"]), "work-board").length && !miss(before(H.org, ["s39", "s46"]), "org-work-board").length && !miss(noBlock(H.plan), "plan-board").length && !miss(noBlock(H.work), "work-board").length, ""]);
  });

  guard("this job's fixtures: each a standard fixture with its Quality Reviews alone changed", c => {
    const dir = sk("verify/prp/a3-findings"), J = f => JSON.parse(rd(f)), strip = x => { const y = JSON.parse(JSON.stringify(x)); delete y.$comment; if (y.wip) { delete y.wip.qa; delete y.wip.qaMax; } (y.rows || []).forEach(r => { delete r.qa; delete r.run; }); if (y.impact) { delete y.impact.dump; (y.impact.api || []).forEach(a => { delete a.extendTier; }); } if (y.asBuilt) delete y.asBuilt.footprint; return y; };
    const pairs = [["landed-running.plan.json", "verify/fixtures/sub-issue.plan.json"], ["work-board-findings.json", "verify/fixtures/work-board.json"]];
    pairs.forEach(([mine, std]) => { const f = path.join(dir, mine), ok = fs.existsSync(f);
      c.push([`${mine}: ${std} with only its Quality Reviews changed`, ok && js(strip(J(f))) === js(strip(J(sk(std)))), ok ? "" : "missing"]); });
    const A = J(path.join(dir, "landed-running.plan.json"));
    c.push(["the landed board records a pass counted by kind, one by severity only and one still running", A.status === "built" && js(A.wip.qa.map(p => [p.verdict, !!p.findings, !!p.severity])) === js([["changes-requested", true, false], ["changes-requested", false, true], ["running", false, false]]), js(A.wip.qa)]);
  });
  return groups;
};

if (require.main === module) {
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  let bad = 0;
  module.exports({ sk, targets: [] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
