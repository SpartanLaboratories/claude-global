// The cases of the runs on one clock (verify/slots.json, the job c2-lanes), run by verify-templates.js (it passes its helpers in), or on its own
// with no browser: node verify/cases-prp-c2-lanes.js.
// 1. One shared block and one set of rules in the three templates (the repository work board, the org work board, the tracking board), each
//    script slot one closure, nothing dashed (nothing on it is planned), no status colour, no accent.
// 2. The shared block run in a sandbox: the model (the visits read from the record, a run with none placed at its landing, one with neither
//    counted and not drawn, the bars in their group's order then by when each began); the sweep for the most at once (a visit of no length
//    skipped, a run's own overlapping visits counted once, an end and a start at one moment no overlap); the windows (the most at once only where
//    two runs overlapped); the clock (lanesAxis(): without the cut the plain clock, with it the idle stretches cut out for every bar alike, the
//    break knowing nothing of its hours); the axis labels never too close; the figure (a bar per run, a segment per visit and nothing else in a
//    track, the step's name inside only where it fits, a tooltip on every segment, the hollow mark of a run with no step times, the Legend, the
//    window Chips); the inspector's entry; the choice by a bar's label and a window's Chip.
// 3. Each board's own part run on its data: the repository work board (a tracking issue's Row no run), the org work board (grouped by repository,
//    opening on the most at once), the tracking board (its units' runs, a unit that is itself a tracking board a heading), an issue board nothing.
// 4. The feature probe: the templates pass; a board drawn before (no displays block, or its slot empty) passes; a board with the slot but not
//    its figure fails. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const path = require("path");
const H = require("./prp/c2-lanes/harness.js");

module.exports = function casesPrpC2Lanes() {
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const K = ["work", "org", "plan"];

  guard("the runs on one clock: one shared block and one set of rules in the three templates", c => {
    const s0 = H.shared(H.body("work", "script")), c0 = H.body("work", "css");
    c.push(["the shared block is in the three templates, the same text in each", !!s0 && K.every(k => H.shared(H.body(k, "script")) === s0), K.filter(k => H.shared(H.body(k, "script")) !== s0).join(", ")]);
    c.push(["the CSS is the same text in each", !!c0 && K.every(k => H.body(k, "css") === c0), K.filter(k => H.body(k, "css") !== c0).join(", ")]);
    c.push(["each script slot is one closure (no name of its own leaks into the board's script)", K.every(k => /^\s*\(function\(\)\{\n"use strict";\n/.test(H.body(k, "script")) && /\n\}\)\(\);\s*$/.test(H.body(k, "script")))]);
    c.push(["nothing dashed (nothing on it is planned), no status colour, no accent", K.every(k => !/dasharray|dashed|--good|--warning|--serious|--critical|--accent/.test(H.body(k, "css") + H.shared(H.body(k, "script"))))]);
    c.push(["the time-to-place mapping is one function, lanesAxis(); nothing else in the block reads a time into a place", (s0.match(/function lanesAxis\(spans,from,to,o\)\{/g) || []).length === 1 && !/getBoundingClientRect|offsetLeft/.test(s0) && (s0.match(/\bA\.x\(/g) || []).length >= 4]);
    c.push(["the cut's mark carries no hours: no span, no from or to, in a break or its title", !/breaks:pieces\.slice\(1\)\.map\(\(p,i\)=>\(\{x:\(pieces\[i\]\.x1\+p\.x0\)\/2,(?:from|to)/.test(s0) && /breaks:pieces\.slice\(1\)\.map\(\(p,i\)=>\(\{x:\(pieces\[i\]\.x1\+p\.x0\)\/2\}\)\)/.test(s0)]);
    c.push(["the kinds of work set on the figure for the work boards, light and dark, with the issue board's values", K.every(k => /\.lanes-figure\{--wk-planning-a:#5596de;/.test(H.body(k, "css")) && /:root\[data-theme="dark"\] \.lanes-figure\{--wk-planning-a:#3a7fd0;/.test(H.body(k, "css"))) && /--wk-planning-a:#5596de;--wk-planning-b:#1d5cab;/.test(H.rd(H.T.plan)) && /--wk-planning-a:#3a7fd0;--wk-planning-b:#80b6f0;/.test(H.rd(H.T.plan))]);
    c.push(["under 640 px each bar's label stands above it (one column)", /@media \(max-width:639\.98px\)\{\.lanes-axis,\.lanes-bar\{grid-template-columns:minmax\(0,1fr\)\}/.test(c0)]);
  });

  const L = H.lib("work").L;
  const t = s => Date.parse(s), V = (step, family, shade, from, to, label) => ({ step, label: label || step, family, shade, from, to, ms: t(to) - t(from) });
  const run = (visits, merged) => ({ visits, activeMs: visits.length ? visits.reduce((n, v) => n + v.ms, 0) : null, untimed: 0, merged: merged || null });
  const item = (issue, r, extra) => Object.assign({ key: `acme/w#${issue}`, issue, label: `#${issue}`, title: `issue ${issue}`, quoted: true, run: r, landed: null, open: false }, extra || {});

  guard("the runs on one clock, the model and the most at once", c => {
    const M = L.lanesModel([
      item(2, run([V("plan", "planning", 100, "2026-11-03T10:00:00Z", "2026-11-03T11:00:00Z"), V("implementation", "build", 100, "2026-11-03T12:00:00Z", "2026-11-03T14:00:00Z")])),
      item(1, run([V("research", "planning", 50, "2026-11-01T09:00:00Z", "2026-11-01T10:00:00Z")])),
      item(3, run([], "2026-11-05T16:00:00Z")),
      item(4, null, { landed: "2026-11-06" }),
      item(5, run([])),
      item(6, run([{ step: "plan", from: "2026-11-02T10:00:00Z", to: "2026-11-02T09:00:00Z" }, { step: "plan", from: "soon", to: "later" }]))]);
    c.push(["a bar per run with a visit or a landing, in order of when each began", M.runs.map(r => r.issue).join() === "1,2,3,4", M.runs.map(r => r.issue).join()]);
    c.push(["a run with no step times is placed at its record's merge, else at the Row's landing day", M.runs.find(r => r.issue === 3).mark === t("2026-11-05T16:00:00Z") && M.runs.find(r => r.issue === 4).mark === Date.parse("2026-11-06T12:00:00")]);
    c.push(["a run with neither (and one whose visits have no readable bounds, or end before they start) counted, not drawn", M.unplaced === 2]);
    c.push(["active time is the visits' sum, never the clock from first to last: the wait between two visits is no part of it", M.runs.find(r => r.issue === 2).activeMs === 3 * 36e5]);
    c.push(["the record's whole span, from the first moment to the last", M.t0 === t("2026-11-01T09:00:00Z") && M.t1 === Date.parse("2026-11-06T12:00:00")]);
    const G = L.lanesModel([item(9, run([V("plan", "planning", 0, "2026-11-01T09:00:00Z", "2026-11-01T10:00:00Z")]), { group: "b", gi: 1 }), item(8, run([V("plan", "planning", 0, "2026-11-02T09:00:00Z", "2026-11-02T10:00:00Z")]), { group: "a", gi: 0 })]);
    c.push(["grouped bars stand in their group's order first", G.runs.map(r => r.issue).join() === "8,9"]);
    /* the sweep */
    const z = L.lanesPeak([{ key: "a", visits: [{ a: 0, b: 10 }, { a: 10, b: 20 }] }, { key: "b", visits: [{ a: 5, b: 5 }, { a: 20, b: 30 }] }, { key: "c", visits: [{ a: 10, b: 10 }, { a: 30, b: 40 }] }]);
    c.push(["a visit of no length is skipped, and an end and a start at one moment do not overlap: one at once, never three", z.n === 1, JSON.stringify(z)]);
    c.push(["two runs active together are two at once, found at the moment the second began", (p => p.n === 2 && p.at === 5)(L.lanesPeak([{ key: "a", visits: [{ a: 0, b: 10 }] }, { key: "b", visits: [{ a: 5, b: 15 }] }]))]);
    c.push(["a run's own visits that overlap count it once", L.lanesPeak([{ key: "a", visits: [{ a: 0, b: 10 }, { a: 2, b: 8 }] }]).n === 1]);
  });

  guard("the runs on one clock, the windows and the clock", c => {
    const solo = L.lanesModel([item(1, run([V("plan", "planning", 0, "2026-10-01T09:00:00Z", "2026-10-01T10:00:00Z")])), item(2, run([V("plan", "planning", 0, "2026-10-25T09:00:00Z", "2026-10-25T10:00:00Z")]))]);
    const W = L.lanesWindows(solo);
    c.push(["the whole record and its last 14 days, to its last recorded moment; no most at once where no two runs overlapped", W.map(w => w.id).join() === "all,days14" && W[0].from === solo.t0 && W[1].to === solo.t1 && W[1].from === solo.t1 - 14 * 864e5]);
    const two = L.lanesModel([item(1, run([V("plan", "planning", 0, "2026-11-08T09:00:00Z", "2026-11-08T11:00:00Z")])), item(2, run([V("plan", "planning", 0, "2026-11-08T10:00:00Z", "2026-11-08T12:00:00Z")]))]);
    const W2 = L.lanesWindows(two), most = W2.find(w => w.id === "most");
    c.push(["two runs overlapping: a third window, the most at once, its count and its day in its label, holding the moment", !!most && /^Most at once \(2, \d+ [A-Z][a-z]{2}\)$/.test(most.label) && most.from < t("2026-11-08T10:00:00Z") && most.to > t("2026-11-08T10:00:00Z") && most.to - most.from === 48 * 36e5, most && most.label]);
    c.push(["an empty model offers no window", L.lanesWindows(L.lanesModel([])).length === 0]);
    /* the clock */
    const P = L.lanesAxis([], 0, 1000, {});
    c.push(["without the cut, lanesAxis() is the plain clock: one piece, no break, a time's place its share of the span", P.pieces.length === 1 && !P.breaks.length && P.x(0) === 0 && P.x(1000) === 1 && P.x(250) === 0.25 && P.cut === false]);
    const h = 36e5, spans = [[0, h], [h + 30 * 6e4, 2 * h], [10 * h, 11 * h], [30 * h, 30 * h]];
    const A = L.lanesAxis(spans, 0, 31 * h, { cut: true, gap: 0.02 });
    c.push(["with the cut: spans within 90 minutes run together, the idle hours between the others cut out: three pieces, two breaks", A.pieces.length === 3 && A.breaks.length === 2 && A.cut === true, JSON.stringify(A.pieces.map(p => [p.a / h, p.b / h]))]);
    c.push(["each piece keeps 15 minutes either side; a visit of no length keeps a piece of its own", A.pieces[0].a === -15 * 6e4 && A.pieces[0].b === 2 * h + 15 * 6e4 && A.pieces[2].b - A.pieces[2].a === 30 * 6e4]);
    c.push(["the pieces laid end to end, a gap between each two, the whole width used; a piece's time keeps its order", Math.abs(A.pieces[2].x1 - 1) < 1e-9 && Math.abs(A.pieces[1].x0 - A.pieces[0].x1 - 0.02) < 1e-9 && A.x(0) < A.x(h) && A.x(h) < A.x(10 * h) && A.x(10 * h) < A.x(30 * h)]);
    c.push(["a cut is the same for every bar: one place per moment, whatever the bar", A.x(10.5 * h) === A.x(10.5 * h) && A.x(5 * h) === A.pieces[1].x0]);
    c.push(["a break knows its place and nothing of the hours it stands for", A.breaks.every(b => Object.keys(b).join() === "x") && A.breaks[0].x > A.pieces[0].x1 && A.breaks[0].x < A.pieces[1].x0]);
    const many = L.lanesAxis(Array.from({ length: 40 }, (_, i) => [i * 10 * h, i * 10 * h + h]), 0, 400 * h, { cut: true, gap: 0.05 });
    c.push(["many breaks share at most a quarter of the width", Math.abs(many.breaks.length * (many.pieces[1].x0 - many.pieces[0].x1) - 0.25) < 1e-9]);
    /* the labels */
    const day = 864e5, lone = L.lanesAxis([[0, 5 * day]], 0, 5 * day, {}), T0 = L.lanesTicks(lone, 400), T1 = L.lanesTicks(L.lanesAxis([[0, 2 * day]], 0, 2 * day, {}), 1200);
    const box = (x, px) => { const w = x.text.length * 6 + 8, a = x.x * px; return x.x > 0.85 ? [a - w, a] : [a, a + w]; };
    const ok = (T, px) => T.every((x, i) => T.every((y, j) => { if (i === j) return true; const p = box(x, px), q = box(y, px); return !(p[0] < q[1] + 6 && q[0] < p[1] + 6); }));
    c.push(["no two axis labels overlap (each as wide as its characters), on a phone's width and a wide one", ok(T0, 400) && ok(T1, 1200) && T0.length >= 2 && T1.some(x => !x.day), JSON.stringify(T0.map(x => [Math.round(x.x * 400), x.text]))]);
    const dated = s => /^(?:[A-Z][a-z]{2} )?\d+ [A-Z][a-z]{2}\b/.test(s);
    const d1 = Date.parse("2026-10-19T09:00:00Z"), d4 = Date.parse("2026-10-22T07:00:00Z"), A2 = L.lanesAxis([[d1, d1 + 45 * 6e4], [d4, d4 + 12 * 36e5]], d1, d4 + 12 * 36e5, { cut: true, gap: 0.016 }), T2 = L.lanesTicks(A2, 880);
    let last = null; const clear = T2.every(x => { if (dated(x.text)) { last = new Date(x.t).toDateString(); return true; } return last === new Date(x.t).toDateString(); });
    c.push(["after a cut, a piece whose own start label has no room is never read on the day before: its first label says its day", clear && ok(T2, 880) && T2.some(x => new Date(x.t).toDateString() === new Date(d4 + 6 * 36e5).toDateString()), JSON.stringify(T2.map(x => [Math.round(x.x * 880), x.text]))]);
    c.push(["the first piece says where the clock starts, its weekday, day and time", /^[A-Z][a-z]{2} \d+ [A-Z][a-z]{2} \d{2}:\d{2}$/.test(T0[0].text) && T0[0].x === 0]);
  });

  guard("the runs on one clock, the figure", c => {
    const items = [
      item(1, run([V("research", "planning", 50, "2026-11-01T09:00:00Z", "2026-11-01T10:00:00Z", "Research"), V("implementation", "build", 100, "2026-11-01T10:00:00Z", "2026-11-01T10:05:00Z", "Implementation"), V("branch", "build", 0, "2026-11-01T10:05:00Z", "2026-11-01T10:05:00Z", "Branch")])),
      item(2, run([V("plan", "planning", 100, "2026-11-04T09:00:00Z", "2026-11-04T12:00:00Z", "Plan · visit 1"), V("plan", "planning", 100, "2026-11-04T18:00:00Z", "2026-11-04T19:00:00Z", "Plan · visit 2")]), { open: true }),
      item(3, null, { landed: "2026-11-06" }), item(4, run([]))];
    const M = L.lanesModel(items), O = { lede: "Every run on one clock.", none: "Nothing to draw.", key: r => r.key, px: 700, win: "all" };
    const f = L.lanesFigure(M, O);
    c.push(["a bar per run drawn, each with its run's issue key, its label a Button choosing it", H.attrs(f, "data-sel-key").join() === "acme/w#1,acme/w#1,acme/w#2,acme/w#2,acme/w#3,acme/w#3" && H.count(f, /<button type="button" class="lanes-label" data-sel-key="[^"]+" aria-pressed="false"/g) === 3]);
    c.push(["a segment per visit, a visit of no length kept; nothing else in a track: no mark, no segment between two visits (a wait is a blank stretch)", H.count(f, /class="lanes-seg"/g) === 5 && H.count(f, /class="lanes-mark"/g) === 1 && !/class="lanes-(?:wait|gap|idle)/.test(f)]);
    c.push(["a tooltip on every segment: the run, its step, its times and its span", H.count(f, /<i class="lanes-seg" style="[^"]*" title="#\d+ · [^"]+: \d+ [A-Z][a-z]{2} \d{2}:\d{2} → \d+ [A-Z][a-z]{2} \d{2}:\d{2} · [^"]+"/g) === 5]);
    c.push(["the step's name inside a segment wide enough for it, and only there", /<span>Plan · visit 1<\/span>/.test(f) && !/<span>Branch<\/span>/.test(f) && !/<span>Implementation<\/span>/.test(f)]);
    c.push(["each segment in its kind of work's colour at its step's shade", /--lanes-c:color-mix\(in srgb,var\(--wk-planning-b\) 50%,var\(--wk-planning-a\)\)/.test(f) && /--lanes-c:color-mix\(in srgb,var\(--wk-build-b\) 100%,var\(--wk-build-a\)\)/.test(f)]);
    c.push(["a run with no step times: its landing day as a hollow mark, \"no step times recorded\" in words", /<i class="lanes-mark" style="left:[\d.]+%" title="#3 · landed \d+ [A-Z][a-z]{2} · no step times recorded"><\/i><span class="lanes-note(?: end)?" style="(?:left|right):[\d.]+%">landed \d+ [A-Z][a-z]{2} · no step times recorded<\/span>/.test(f)]);
    c.push(["beside each label its active time, the visits' sum (\"so far\" for a run still at work), never a wait", /<small>1\.1 h active<\/small>/.test(f) && /<small>4\.0 h active so far<\/small>/.test(f) && /<small>no step times recorded<\/small>/.test(f)]);
    c.push(["the issue's title quoted as it is, marked as its own; a Row's name (a tracking board's unit) not marked", /<span class="lanes-title" data-issue-title="1">issue 1<\/span>/.test(f) && /data-issue-title/.test(L.lanesFigure(L.lanesModel([items[0]]), O)) && !/data-issue-title/.test(L.lanesFigure(L.lanesModel([Object.assign({}, items[0], { quoted: false })]), O))]);
    c.push(["the clock cut where no run was active: a break on the axis, nothing of it in any bar", H.count(f, /class="lanes-break"/g) >= 2 && /title="the clock cut where no run was active, for every bar alike"/.test(f) && !/lanes-break/.test(f.slice(f.indexOf('<div class="lanes-bar"')))]);
    c.push(["the Legend: the kinds of work drawn, a segment, a blank stretch, the cut, the hollow mark, what is not drawn, the time zone", /<div class="legend lanes-legend">/.test(f) && /<\/i>planning<\/span>/.test(f) && /<\/i>building<\/span>/.test(f) && !/<\/i>checking<\/span>/.test(f) && /a segment: one visit to a step, at its step's shade within its kind of work/.test(f) && /a blank stretch within a bar: no visit of that run active; nothing is drawn there/.test(f) && /lanes-key-break/.test(f) && /a run with no step times: its landing day only/.test(f) && /1 run with no step times and no landing date, not drawn/.test(f) && /times in your time zone/.test(f)]);
    c.push(["no figure counts a wait: no hours beside a break, no total of time between visits", !/lanes-break[^>]*>[^<]*\d/.test(f) && !/\bwait(?:ed|ing)? \d|\d+(?:\.\d)? h (?:waiting|idle)|idle hours/.test(f)]);
    c.push(["a wait or an outage is not mentioned on the figure, as on the Timeline Tile: it simply drops out", !/wait|outage/i.test(f) && !/wait|outage/i.test(L.lanesEntry(M.runs.find(r => r.issue === 2), { kicker: "run", pair: r => `#${r.issue}` }))]);
    c.push(["the window Chips, the chosen one pressed; the most at once absent where no two runs overlapped", /<div class="lanes-windows" role="group" aria-label="Window">/.test(f) && /data-lanes-win="all" aria-pressed="true">Whole record</.test(f) && /data-lanes-win="days14" aria-pressed="false">Last 14 days</.test(f) && !/data-lanes-win="most"/.test(f)]);
    const w14 = L.lanesFigure(L.lanesModel([item(1, run([V("plan", "planning", 0, "2026-10-01T09:00:00Z", "2026-10-01T10:00:00Z")])), item(2, run([V("plan", "planning", 0, "2026-10-25T09:00:00Z", "2026-10-25T10:00:00Z")]))]), Object.assign({}, O, { win: "days14" }));
    c.push(["a window leaves out the runs outside it, counted in the Legend", H.count(w14, /class="lanes-bar"/g) === 1 && /1 run outside this window/.test(w14) && /data-lanes-win="days14" aria-pressed="true"/.test(w14)]);
    c.push(["an unknown window falls back to the whole record", /data-lanes-win="all" aria-pressed="true"/.test(L.lanesFigure(M, Object.assign({}, O, { win: "nonesuch" })))]);
    c.push(["nothing to place: one plain line, what was left out counted", (s => /^<p class="lede lanes-none">Nothing to draw\. 1 run with no step times and no landing date, not drawn\.<\/p>$/.test(s))(L.lanesFigure(L.lanesModel([item(4, run([]))]), O))]);
    c.push(["a group's heading wherever the group changes, never a bar", (s => H.count(s, /<h3 class="lanes-group">/g) === 2 && s.indexOf(">a</h3>") < s.indexOf(">b</h3>"))(L.lanesFigure(L.lanesModel([item(9, run([V("plan", "planning", 0, "2026-11-01T09:00:00Z", "2026-11-01T10:00:00Z")]), { group: "b", gi: 1 }), item(8, run([V("plan", "planning", 0, "2026-11-02T09:00:00Z", "2026-11-02T10:00:00Z")]), { group: "a", gi: 0 })]), O))]);
    c.push(["a title is escaped wherever the figure writes it", /issue &lt;b&gt;/.test(L.lanesFigure(L.lanesModel([Object.assign({}, items[0], { title: "issue <b>" })]), O)) && !/issue <b>/.test(L.lanesFigure(L.lanesModel([Object.assign({}, items[0], { title: "issue <b>" })]), O))]);
    /* the inspector */
    const e = L.lanesEntry(M.runs.find(r => r.issue === 2), { kicker: "run", pair: r => `#${r.issue} ${r.title}` });
    c.push(["the inspector: its active time over its timed visits, each visit with its times (each a time with its UTC value) and span, by kind of work; nothing of the wait between", /<b>4\.0 h<\/b> active so far over 2 timed visits\./.test(e) && H.count(e, /<time datetime="2026-11-04T\d{2}:00:00Z" title="2026-11-04T\d{2}:00:00Z \(UTC\)">/g) === 4 && /planning 4\.0 h \(100 %\)/.test(e) && !/6\.0 h|10\.0 h|wait(?:ed|ing) /.test(e)]);
    c.push(["the inspector of a run with no step times says so, with its landing day", /No step times recorded on its board; it landed \d+ [A-Z][a-z]{2}\./.test(L.lanesEntry(M.runs.find(r => r.issue === 3), { kicker: "run", pair: r => `#${r.issue}` }))]);
    /* the choice */
    const E = H.el(800), D = { id: "lanes", draw: h => L.lanesDraw(h, D, M, S, O) }, S = { win: null };
    const sbx = H.lib("work"); sbx.safeDraw = (d, h) => { d.draw(h); return true; };
    const D2 = { id: "lanes", draw: h => sbx.L.lanesDraw(h, D2, sbx.L.lanesModel(items), S2, O) }, S2 = { win: null }; D2.draw(E);
    H.click(E, { "data-sel-key": "acme/w#2" });
    c.push(["a bar's label chosen: the board's one selection, the run's issue key, from this display", JSON.stringify(sbx.picked) === JSON.stringify([["acme/w#2", "lanes"]])]);
    H.click(E, { "data-lanes-win": "days14" });
    c.push(["a window's Chip chosen: the figure drawn again on it, the choice kept", S2.win === "days14" && /data-lanes-win="days14" aria-pressed="true"/.test(E.innerHTML) && (E.listeners.click || []).length === 1]);
    c.push(["a window the data no longer offers falls back to the one it opens on", (() => { const S3 = { win: "most" }, E3 = H.el(800), D3 = { id: "x", draw: h => sbx.L.lanesDraw(h, D3, sbx.L.lanesModel(items), S3, O) }; D3.draw(E3); return S3.win === "all"; })()]);
    void D;
  });

  /* each board's own part, on its data */
  const wb = H.json("verify/prp/c2-lanes/work-board.json");
  guard("the runs on one clock on the repository work board: from board.json rows' run, on its Tab of the record", c => {
    const g = { B: wb, ROWS: wb.rows, stOf: H.stOf, pair: H.pair };
    const R = H.run("work", g), d = R.displays[0];
    c.push(["one display, drawn into its host on the Tab of the record (slot-s37), with an inspector default", R.displays.length === 1 && d.id === "lanes" && d.host === H.HOST.work && /<p>Select a run's name beside its bar/.test(d.idle)]);
    c.push(["it has something to draw where a run has a visit; a board with none adds nothing", d.has() === true && !H.run("work", { B: { repo: "a/b" }, ROWS: [{ issue: 1, status: "landed", landed: { date: "2026-10-01" }, run: null }], stOf: H.stOf, pair: H.pair }).displays[0].has()]);
    const E = H.el(900); d.draw(E);
    const keys = [...new Set(H.attrs(E.innerHTML, "data-sel-key"))], landed = wb.rows.filter(r => !r.chain && ((r.run && r.run.visits && r.run.visits.length) || ((r.status === "landed" || r.status === "merged") && ((r.landed && r.landed.date) || (r.run && r.run.merged)))));
    c.push(["a bar per run with a visit or a landing, each keyed issueKey(repo, n); the tracking issue's Row no bar", keys.length === landed.length && keys.every(k => k.startsWith(wb.repo + "#")) && !keys.includes(`${wb.repo}#${wb.rows.find(r => r.chain).issue}`), keys.join(" ")]);
    c.push(["a landed Row with no step times placed at its merge as a hollow mark", /class="lanes-mark"/.test(E.innerHTML) && /no step times recorded/.test(E.innerHTML)]);
    c.push(["inside one repository no two runs overlap here: no most at once", !/data-lanes-win="most"/.test(E.innerHTML)]);
    const k = keys.find(x => x !== keys[0]) || keys[0];
    c.push(["the inspector's entry for a bar's run; a list of keys (another display's day) is no entry of its own", /<div class="kicker">run · on one clock<\/div><div class="name"><a href="#i/.test(d.inspect(k)) && d.inspect([k]) === "" && d.inspect("acme/x#999") === ""]);
    const n0 = E.innerHTML; d.draw(E);
    c.push(["a redraw draws the same keys again, so the board's one selection marks them again", JSON.stringify(H.attrs(E.innerHTML, "data-sel-key")) === JSON.stringify(H.attrs(n0, "data-sel-key"))]);
    const E0 = H.el(900); H.run("work", { B: { repo: "a/b" }, ROWS: [], stOf: H.stOf, pair: H.pair }).displays[0].draw(E0);
    c.push(["a board with no Row draws nothing", E0.innerHTML === ""]);
    c.push(["no error", !R.errors.length, R.errors.join("; ")]);
  });

  const ob = H.json("verify/prp/c2-lanes/org-work-board.json");
  guard("the runs on one clock on the org work board: every repository's runs, grouped by repository, opening on the most at once", c => {
    const ALL = [...(ob.repositories || []), ...(ob.organizations || []).flatMap(o => o.repositories || [])];
    const g = { B: ob, ALL_REPOS: ALL, repoKey: r => `${r.owner}/${r.name}`, stOf: H.stOf, pair: H.pair };
    const R = H.run("org", g), d = R.displays[0];
    c.push(["one display, drawn into its host on the Tab of the record (slot-s49)", R.displays.length === 1 && d.id === "lanes" && d.host === H.HOST.org && d.has() === true]);
    const E = H.el(1100); d.draw(E); const h = E.innerHTML;
    c.push(["a heading per repository with runs, in the board's order (a sub-organization's by owner/name)", /<h3 class="lanes-group">widgets<\/h3>/.test(h) || /<h3 class="lanes-group">acme-games\/engine<\/h3>/.test(h)]);
    c.push(["two repositories' runs overlapped: the most at once offered, and the board opens on it", /data-lanes-win="most" aria-pressed="true">Most at once \(2, /.test(h)]);
    c.push(["each bar keyed by its own repository's issue key", H.attrs(h, "data-sel-key").every(k => /^acme(?:-games)?\/(?:widgets|engine)#\d+$/.test(k)) && H.attrs(h, "data-sel-key").some(k => k.startsWith("acme-games/engine#"))]);
    H.click(E, { "data-lanes-win": "all" });
    c.push(["the whole record chosen: both repositories' headings, the run with neither step times nor a landing counted", /data-lanes-win="all" aria-pressed="true"/.test(E.innerHTML) && /<h3 class="lanes-group">widgets<\/h3>/.test(E.innerHTML) && /<h3 class="lanes-group">acme-games\/engine<\/h3>/.test(E.innerHTML) && /1 run with no step times and no landing date, not drawn/.test(E.innerHTML)]);
    d.draw(E);
    c.push(["render() draws it again on the window chosen (the board has no live redraw of its own)", /data-lanes-win="all" aria-pressed="true"/.test(E.innerHTML)]);
    c.push(["the inspector names the run's repository", /run · engine · on one clock/.test(d.inspect("acme-games/engine#3"))]);
    /* the org work board fixture as written before the run records (the join merges a1-data's patch, which adds them, into it) */
    const S = (o => { [...(o.repositories || []), ...(o.organizations || []).flatMap(g => g.repositories || [])].forEach(r => ((r.board || {}).rows || []).forEach(w => { delete w.run; })); return o; })(H.json("verify/fixtures/org-work-board.json")), A2 = [...S.repositories, ...S.organizations.flatMap(o => o.repositories)];
    const E2 = H.el(1100); H.run("org", { B: S, ALL_REPOS: A2, repoKey: r => `${r.owner}/${r.name}`, stOf: H.stOf, pair: H.pair }).displays[0].draw(E2);
    const D2 = H.run("org", { B: S, ALL_REPOS: A2, repoKey: r => `${r.owner}/${r.name}`, stOf: H.stOf, pair: H.pair }).displays[0];
    c.push(["a repository whose data carries no run records (written before them): no segment, its landed runs \"no step times recorded\" at their landing day, and nothing to add a Tab for", !/class="lanes-seg"/.test(E2.innerHTML) && /class="lanes-mark"/.test(E2.innerHTML) && /no step times recorded/.test(E2.innerHTML) && D2.has() === false]);
    c.push(["no error", !R.errors.length, R.errors.join("; ")]);
  });

  const tb = H.json("verify/prp/c2-lanes/tracking.plan.json");
  guard("the runs on one clock on the tracking board: its units' runs, on its Tab of its units' runs", c => {
    const g = { PLAN: tb, ROWS: tb.rows, TRACKING: true, pair: H.pair, ilink: H.ilink, rowTitle: r => `${r.unit.n}. <a href="#i${r.unit.issue}">#${r.unit.issue}</a> ${H.esc(r.name)}` };
    const R = H.run("plan", g), d = R.displays[0];
    c.push(["one display, drawn into its host on the Tab of its units' runs (slot-s22)", R.displays.length === 1 && d.id === "lanes" && d.host === H.HOST.plan && d.has() === true]);
    const E = H.el(900); d.draw(E); const h = E.innerHTML;
    const direct = tb.rows.filter(r => r.unit && r.unit.run).map(r => `${tb.repo}#${r.unit.issue}`), nested = tb.rows.filter(r => r.unit && r.unit.runs).flatMap(r => r.unit.runs.map(x => `${tb.repo}#${x.issue}`));
    c.push(["a bar per unit's run, and per run of a unit that is itself a tracking board, each keyed issueKey(repo, n)", JSON.stringify([...new Set(H.attrs(h, "data-sel-key"))].sort()) === JSON.stringify([...direct, ...nested].sort()), [...new Set(H.attrs(h, "data-sel-key"))].join(" ")]);
    const nest = tb.rows.find(r => r.unit && r.unit.runs);
    c.push(["a unit that is itself a tracking board is a heading over its units' runs, never a bar", h.includes(`<h3 class="lanes-group">${nest.unit.n}. <a href="#i${nest.unit.issue}">#${nest.unit.issue}</a>`) && !H.attrs(h, "data-sel-key").includes(`${tb.repo}#${nest.unit.issue}`)]);
    c.push(["a unit's run with no step times placed at its merge", /class="lanes-mark"/.test(h)]);
    c.push(["a unit's bar labelled by its Row's name, not marked as the issue's own title", !/data-issue-title/.test(h)]);
    c.push(["the inspector's entry for a unit's run", /<div class="kicker">unit's run · on one clock<\/div>/.test(d.inspect(direct[0]))]);
    const I = H.run("plan", Object.assign({}, g, { TRACKING: false })).displays[0], E2 = H.el(900); I.draw(E2);
    c.push(["an issue board draws nothing and adds nothing", I.has() === false && E2.innerHTML === ""]);
    const S = (t => { (t.rows || []).forEach(r => { if (r.unit) delete r.unit.run; }); return t; })(H.json("verify/fixtures/tracking.plan.json")), E3 = H.el(900), N = H.run("plan", Object.assign({}, g, { PLAN: S, ROWS: S.rows })).displays[0]; N.draw(E3);
    c.push(["a tracking board with no run mirrored (written before the mirror): nothing added, one plain line if drawn", N.has() === false && /<p class="lede lanes-none">/.test(E3.innerHTML)]);
    c.push(["no error", !R.errors.length, R.errors.join("; ")]);
  });

  guard("the runs on one clock: its feature probe", c => {
    const F = require(path.join(H.SKILL, "system", "scripts", "features.js")), f = F.FEATURES.find(x => x.id === "run-clock");
    c.push(["the probe is there, for the tracking, repository work and org work boards, with its reasons for the state boards", !!f && ["plan-board", "work-board", "org-work-board"].every(k => f.types.includes(k)) && !!(f.notFor && f.notFor.system && f.notFor.supersystem)]);
    if (!f) return;
    const types = { plan: "plan-board", work: "work-board", org: "org-work-board" };
    c.push(["the three templates pass it", K.every(k => f.test(H.rd(H.T[k]), types[k]) === true), K.map(k => String(f.test(H.rd(H.T[k]), types[k]))).join(" | ")]);
    const empty = (k, h) => h.replace(new RegExp(`(/\\* slot ${H.SLOT[k].script} begin \\*/\\n)[\\s\\S]*?(/\\* slot ${H.SLOT[k].script} end \\*/)`), "$1$2");
    c.push(["a board drawn before passes: no displays block, or its script slot standing empty", K.every(k => f.test("<html><body></body></html>", types[k]) === true && f.test(empty(k, H.rd(H.T[k])), types[k]) === true)]);
    const noCss = k => H.rd(H.T[k]).replace(/\.lanes-seg\{/g, ".x-seg{");
    c.push(["a board with its slot filled and the figure's CSS gone fails, saying what is missing", K.every(k => typeof f.test(noCss(k), types[k]) === "string")]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
