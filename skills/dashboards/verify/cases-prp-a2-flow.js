// The cases of the cumulative flow of the issues on a board (verify/slots.json, the job a2-flow; its waves' own cases in cases-prp-a2-flow-a.js and
// cases-prp-a2-flow-b.js), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-a2-flow.js.
// What holds in either wave: 1. the shared block and the CSS the same text in every template that carries them (the repository and org work boards
// from wave A, the tracking board from wave B); 2. the shared block itself, run in a sandbox: the model (what is drawn, what is counted and not
// drawn, the dates as calendar days, the last day never before the last recorded, a shared first day), the figure (the two step lines in neutral
// inks told apart by weight, the band, nothing dashed, the end figures, a point per day a Button with its key, the date labels never closer than
// 48 px, each point carrying its day's issue keys), the Legend's words, the Disclosure, the inspector's entry, the choice by click, Enter and
// Space (the day's own key and its issues' keys, as one list). Each group returns [title, cases].
"use strict";
const vm = require("vm");
const H = require("./prp/a2-flow/harness.js");

module.exports = function casesPrpA2Flow() {
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const carried = Object.keys(H.T).filter(k => H.shared(H.body(k, "script")));

  guard("the cumulative flow: one shared block and one set of rules in every template that carries it", c => {
    c.push(["the flow is in the repository and org work board templates, or in none (wave A), and wherever it is its CSS is too", carried.every(k => /\.flow-svg \.flow-landed\{/.test(H.body(k, "css"))) && (carried.includes("work") === carried.includes("org")), carried.join(", ")]);
    const s0 = carried.length ? H.shared(H.body(carried[0], "script")) : null, c0 = carried.length ? H.body(carried[0], "css") : null;
    c.push(["the shared block is the same text in each template that carries it", carried.every(k => H.shared(H.body(k, "script")) === s0), carried.filter(k => H.shared(H.body(k, "script")) !== s0).join(", ")]);
    c.push(["the CSS is the same text in each", carried.every(k => H.body(k, "css") === c0), carried.filter(k => H.body(k, "css") !== c0).join(", ")]);
    c.push(["each script slot is one closure (no name of its own leaks into the board's script)", carried.every(k => /^\s*\(function\(\)\{\n"use strict";\n/.test(H.body(k, "script")) && /\n\}\)\(\);\s*$/.test(H.body(k, "script")))]);
    c.push(["nothing on the flow is dashed (nothing on it is planned), no status colour, no accent", carried.every(k => !/dasharray|dashed|--good|--warning|--serious|--critical|--accent/.test(H.body(k, "css") + H.shared(H.body(k, "script"))))]);
  });

  if (!carried.length) return groups;
  /* the shared block in a sandbox of its own */
  const ctx = vm.createContext({ selectKey: (k, f) => { ctx.picked.push([k, f]); }, picked: [] });
  vm.runInContext(H.shared(H.body(carried[0], "script")) + "\nthis.F={flowModel,flowSvg,flowFigure,flowLegend,flowList,flowDayEntry,flowWire,flowDay,flowNotes,flowEnd,flowArgKey,flowIssueKeys};", ctx);
  const F = ctx.F, it = (issue, created, landed, extra) => Object.assign({ issue, title: `issue ${issue}`, created, landed, isLanded: landed !== undefined, closed: false }, extra || {});
  const O = { what: "issue", closedWords: "closed without landing (cancelled, not planned or a duplicate)", lede: "The issues on this board.", none: "Nothing to draw.", kicker: "one day", key: d => "flow:" + d, issueKey: r => `acme/widgets#${r.issue}`, link: r => `#${r.issue}`, pair: r => `#${r.issue} ${H.esc(r.title)}` };

  guard("the cumulative flow, the model: what is drawn and what is counted and not drawn", c => {
    const M = F.flowModel([it(1, "2026-10-01", "2026-10-06"), it(2, "2026-10-01", "2026-10-09T15:20:00Z"), it(3, "2026-10-01", null), it(4, "2026-10-14"), it(5, "2026-10-14", undefined, { closed: true }), it(6, null), it(7, "2026-10-20", "2026-10-18"), it(8, "2026-11-10")], "2026-11-08T11:58:00Z");
    c.push(["a batch filed on one day is one step; each day something was filed or landed is one point, in date order", JSON.stringify(M.days.map(x => [x.d, x.op.length, x.ld.length, x.o, x.l])) === JSON.stringify([["2026-10-01", 3, 0, 3, 0], ["2026-10-06", 0, 1, 3, 1], ["2026-10-09", 0, 1, 3, 2], ["2026-10-14", 1, 0, 4, 2], ["2026-10-20", 1, 0, 5, 2], ["2026-11-10", 1, 0, 6, 2]]), JSON.stringify(M.days.map(x => [x.d, x.o, x.l]))]);
    c.push(["a stamp is read as its calendar day; the end figures are the counts at the last day", M.opened === 6 && M.landed === 2 && M.rows.find(r => r.issue === 2).l === "2026-10-09"]);
    c.push(["counted, not drawn: a landing with no date, an issue with no filing date, a landing dated before its filing, an issue closed without landing", M.noLanded === 1 && M.noFiled === 1 && M.before === 1 && M.closed === 1]);
    c.push(["the lines stop at the board's date, or at the last day recorded where that is later; never a projection", M.start === "2026-10-01" && M.end === "2026-11-10" && F.flowModel([it(1, "2026-10-01")], "2026-10-05").end === "2026-10-05"]);
    c.push(["a shared first day (the org work board) starts the axis earlier, never later", F.flowModel([it(1, "2026-10-03")], null, "2026-09-20").start === "2026-09-20" && F.flowModel([it(1, "2026-10-03")], null, "2026-10-10").start === "2026-10-03"]);
    c.push(["nothing with a filing date: no rows, nothing drawn, the counts kept", (m => !m.rows.length && !m.days.length && m.noFiled === 1 && m.closed === 1)(F.flowModel([it(1, null), it(2, "2026-10-01", undefined, { closed: true })], "2026-10-05"))]);
    c.push(["a date that is no calendar day is no date", F.flowDay("2026-13-40") === null && F.flowDay("soon") === null && F.flowDay("2026-10-01T23:59:00Z") === "2026-10-01"]);
  });

  guard("the cumulative flow, the figure: two step lines told apart by weight, the band, the points, the labels", c => {
    const M = F.flowModel([it(1, "2026-10-01", "2026-10-06"), it(2, "2026-10-01"), it(3, "2026-10-14", "2026-10-20")], "2026-10-22");
    const svg = F.flowSvg(M, Object.assign({ w: 660, label: "Issues on this board" }, O));
    c.push(["the opened line, the landed line and the band between, each a path of steps (H and V only)", ["flow-opened", "flow-landed", "flow-band"].every(k => new RegExp(`<path class="${k}" d="M[\\d. HVZ]+"`).test(svg))]);
    c.push(["the end figures: opened, landed and open", /opened 3</.test(svg) && /landed 2</.test(svg) && /open 1</.test(svg)]);
    const keys = H.attrs(svg, "data-sel-key");
    c.push(["each point carries its day's issues as the board's issue keys, each once (an issue filed and landed the same day counted once)", H.attrs(svg, "data-flow-keys").join("|") === "acme/widgets#1 acme/widgets#2|acme/widgets#1|acme/widgets#3|acme/widgets#3" && F.flowIssueKeys({ op: [{ issue: 4 }], ld: [{ issue: 4 }] }, O) === "acme/widgets#4", H.attrs(svg, "data-flow-keys").join("|")]);
    c.push(["the day's own key found among what was chosen: a key, or the list, the issue keys beside it", F.flowArgKey(["flow:2026-10-01", "acme/widgets#1"]) === "flow:2026-10-01" && F.flowArgKey("flow:2026-10-06") === "flow:2026-10-06" && F.flowArgKey(["acme/widgets#1"]) === "" && F.flowArgKey(null) === ""]);
    c.push(["a point per day something was filed or landed: a Button (role, Tab stop, its state) with the day's key and its words", keys.join() === "flow:2026-10-01,flow:2026-10-06,flow:2026-10-14,flow:2026-10-20" && (svg.match(/<g class="flow-point" role="button" tabindex="0" aria-pressed="false"/g) || []).length === 4 && /aria-label="1 Oct 2026: 2 filed; open at the day&#39;s end: 2"|aria-label="1 Oct 2026: 2 filed; open at the day's end: 2"/.test(svg), keys.join()]);
    const xs = [...svg.matchAll(/<text class="flow-date" x="([\d.]+)"/g)].map(m => Number(m[1]));
    c.push(["the date labels never closer than 48 px, every day where they fit", xs.length >= 2 && xs.every((x, i) => !i || x - xs[i - 1] >= 48), xs.join(" ")]);
    const long = F.flowModel([it(1, "2026-01-01"), it(2, "2026-11-01", "2026-11-02")], "2026-11-05"), ls = F.flowSvg(long, Object.assign({ w: 360 }, O)), lx = [...ls.matchAll(/<text class="flow-date" x="([\d.]+)"/g)].map(m => Number(m[1]));
    c.push(["over ten months on a phone's width: the labels thinned to months, still 48 px apart, the figure no wider than given", lx.length >= 2 && lx.every((x, i) => !i || x - lx[i - 1] >= 48) && /<svg class="flow-svg" width="360"/.test(ls), lx.join(" ")]);
    c.push(["a small figure (the org work board) has no open figure, a shared last day extends it", (s => !/class="flow-open"/.test(s) && /opened 1</.test(s))(F.flowSvg(F.flowModel([it(1, "2026-10-01")], "2026-10-02"), Object.assign({ w: 400, small: true, end: "2026-10-30" }, O))) && F.flowEnd(F.flowModel([it(1, "2026-10-01")], "2026-10-02"), { end: "2026-10-30" }) === "2026-10-30"]);
    c.push(["an issue's title is quoted escaped wherever the figure writes it", /#9 a &lt;b&gt;bold&lt;\/b&gt; title/.test(F.flowDayEntry(F.flowModel([it(9, "2026-10-01", undefined, { title: "a <b>bold</b> title" })], null), "2026-10-01", O))]);
  });

  guard("the cumulative flow, the words: the Legend, the Disclosure, the line when nothing can be drawn, the inspector's entry", c => {
    const M = F.flowModel([it(1, "2026-10-01", "2026-10-06"), it(2, "2026-10-01", null), it(3, null), it(4, "2026-10-02", undefined, { closed: true })], "2026-10-08");
    const lg = F.flowLegend(M, O);
    c.push(["the Legend: opened (\"issues on this board\"), landed, the band, a point, and the board's date with no projection", /class="legend flow-legend"/.test(lg) && /flow-key opened.*opened: the issues on this board, by the day each was filed/.test(lg) && /flow-key landed.*landed: by the day each landed/.test(lg) && /flow-key band.*issues on this board still open/.test(lg) && /flow-key point/.test(lg) && /no projection: the lines stop at the board's date, 8 Oct 2026/.test(lg)]);
    c.push(["the Legend counts what is not drawn: \"1 landing with no recorded date, not drawn\", no filing date, closed without landing", /1 landing with no recorded date, not drawn/.test(lg) && /1 issue with no recorded filing date, not drawn/.test(lg) && /1 issue closed without landing \(cancelled, not planned or a duplicate\), not drawn/.test(lg)]);
    const units = F.flowLegend(M, Object.assign({}, O, { what: "unit", closedWords: "dropped, deferred or left for later" }));
    c.push(["on a tracking board the Legend speaks of units, still \"issues on this board\"", /opened: the units on this board \(issues on this board\)/.test(units) && /1 unit dropped, deferred or left for later, not drawn/.test(units)]);
    const ls = F.flowList(M, O);
    c.push(["the Disclosure lists every point: each day a Button with the day's key, its issues, the open count", /^<details class="flow-list"><summary>Every point as a list \(2 days\)<\/summary>/.test(ls) && H.attrs(ls, "data-sel-key").join() === "flow:2026-10-01,flow:2026-10-06" && /<button type="button" aria-pressed="false" data-sel-key="flow:2026-10-01" data-flow-keys="acme\/widgets#1 acme\/widgets#2">1 Oct 2026<\/button><\/td><td>filed #1 #2<\/td><td class="flow-n">open 2<\/td>/.test(ls) && /landed #1<\/td><td class="flow-n">open 1</.test(ls)]);
    const none = F.flowFigure(F.flowModel([it(3, null)], null), O);
    c.push(["nothing with a filing date: one plain line, what was left out counted in it, no figure", /^<p class="lede flow-none">Nothing to draw\. 1 issue with no recorded filing date, not drawn\.<\/p>$/.test(none), none]);
    const fig = F.flowFigure(M, Object.assign({ w: 600 }, O));
    c.push(["the whole figure: its lede, the SVG in its frame, the Legend, the Disclosure, in that order", /^<p class="lede">The issues on this board\.<\/p><div class="flow-frame"><svg class="flow-svg"[\s\S]*<\/svg><\/div><div class="legend flow-legend">[\s\S]*<\/div><details class="flow-list">/.test(fig)]);
    const en = F.flowDayEntry(M, "2026-10-01", O);
    c.push(["the inspector's entry for a day: its date, filed and landed, the open count, each issue by its number and title", /<div class="name">1 Oct 2026<\/div>/.test(en) && /2 filed; open on this board at the day's end: <b>2<\/b> of 2 filed by then\./.test(en) && /<dt>Filed that day<\/dt><dd><ul class="flow-issues"><li>#1 issue 1<\/li><li>#2 issue 2<\/li><\/ul><\/dd>/.test(en) && !/Landed that day/.test(en) && F.flowDayEntry(M, "2026-10-03", O) === "", en]);
  });

  guard("the cumulative flow, the choice: a point or a listed day chosen by click, Enter or Space selects that day's issues, the list into the inspector", c => {
    const host = H.el({ w: 600 }), pt = H.el({ tag: "g", attrs: { "data-sel-key": "flow:2026-10-01", "data-flow-keys": "acme/widgets#1 acme/widgets#2" } }), bt = H.el({ tag: "BUTTON", attrs: { "data-sel-key": "flow:2026-10-06", "data-flow-keys": "acme/widgets#1" } }), other = H.el({ attrs: { "data-sel-key": "acme/widgets#7" } });
    pt.parent = host; bt.parent = host; other.parent = host;
    F.flowWire(host, "flow"); F.flowWire(host, "flow");
    c.push(["wired once, however often it is drawn", host.listeners.click.length === 1 && host.listeners.keydown.length === 1]);
    ctx.picked.length = 0; host.listeners.click[0]({ target: pt });
    c.push(["a click on a point selects a list, from the flow: the day's own key first (its mark here), then its issues' keys (their marks in every display)", JSON.stringify(ctx.picked) === JSON.stringify([[["flow:2026-10-01", "acme/widgets#1", "acme/widgets#2"], "flow"]]), JSON.stringify(ctx.picked)]);
    ctx.picked.length = 0; host.listeners.click[0]({ target: bt });
    c.push(["a listed day's Button selects the same way", JSON.stringify(ctx.picked) === JSON.stringify([[["flow:2026-10-06", "acme/widgets#1"], "flow"]])]);
    let prevented = 0; const kd = (t, key) => host.listeners.keydown[0]({ target: t, key, preventDefault: () => { prevented++; } });
    ctx.picked.length = 0; kd(pt, "Enter"); kd(pt, " "); kd(pt, "a"); kd(bt, "Enter");
    c.push(["Enter and Space on a point select it (a Button's own keys are its click); any other key does nothing", ctx.picked.length === 2 && prevented === 2]);
    ctx.picked.length = 0; host.listeners.click[0]({ target: other }); host.listeners.click[0]({ target: H.el({}) });
    c.push(["another display's key, or a click on nothing, selects nothing here", ctx.picked.length === 0]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
