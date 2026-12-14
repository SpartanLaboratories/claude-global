// The cases of what waits on a unit, on a tracking board's Landing Order (the display build's c4-reach, wave A; plan/RULES.md §2, "Landing Order"),
// run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-c4-reach-a.js. The issue board
// template is run whole in a stand-in for a browser (verify/prp/c4-reach/dom.js) with the tracking fixture and this job's own:
// 1. It loads with no script error; a unit chosen on Landing Order gains, in the inspector, what waits on it: each unit on the half circle of
//    its longest chain of waits from it (unit 2 of the fixture: nine units over six steps), their list and Legend; on the graph together, each
//    such unit's count on its Card's corner, the chosen one and those units marked and the rest faded, and the Legend entry for the count.
// 2. Only on Landing Order: an As built Cell chosen on the Design Tab gains nothing; a Tab left and come back to draws no count for a unit no
//    longer chosen; a unit nothing waits on says so in one line and marks nothing; an issue board that is no tracking board draws nothing.
// 3. A unit picked in the drawing: its chain drawn back to the centre, its list line marked, the keyboard focus kept on it; Enter and Space pick
//    it too; picked again, its chain goes. A live redraw (dashboardRedraw) keeps the unit chosen, the one picked, the counts and the focus.
//    A filed unit carries its issue key (issueKey()); a list of issues selected by another display marks each, the unit chosen kept.
// 4. Units not filed yet ({ unit: k } blockers): named by their number, their waits drawn alike; units crowding one half circle stand on two
//    radii, said in the Legend; a loop in the recorded waits ends and is said.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path");

module.exports = function casesPrpC4ReachA(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/")));
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const { runTemplate } = require(sk("verify/prp/c4-reach/dom.js"));
  const PB = rd(tp("templates/work/dashboard.html")), TRK = rd(sk("verify/fixtures/tracking.plan.json")), CROWD = rd(sk("verify/prp/c4-reach/tracking-crowded.json"));
  const errs = T => T.errors.map(e => String(e && e.message || e)).slice(0, 3);
  /* the board run, Landing Order shown, the unit chosen (by its row) */
  const open = (data, row) => { const T = runTemplate(PB, "plan", data, { width: 1200 }); T.flush(); const t = T.doc.getElementById("t-landing-order"); if (t) { t.click(); T.flush(); }
    if (row) { const g = T.doc.querySelectorAll(".chainsvg .unit-card").find(x => x.getAttribute("data-row") === row); if (g) { g.click(); T.flush(); } } return T; };
  const badges = T => Object.fromEntries(T.doc.querySelectorAll(".chainsvg .wait-badge").map(b => [b.parentNode.getAttribute("data-row"), Number(b.textContent)]));
  const wrap = T => T.doc.querySelector("#insp-body .wait-wrap");
  const chip = (T, k) => (wrap(T) ? wrap(T).querySelectorAll("g[data-wait]") : []).find(g => g.getAttribute("data-wait") === k);
  const WANT = { "http-core": 1, "test-support": 2, "url-policy": 2, "okhttp-transport": 3, "response-cache": 3, "call-budget": 3, "call-facades": 4, "feeds": 5, "http-docs": 6 };

  guard("c4-reach (wave A): a unit chosen on Landing Order, in the inspector and on the graph together", c => {
    const T = open(TRK, "java-floor"), w = wrap(T);
    c.push(["the tracking board loads, Landing Order shown and a unit chosen, with no script error", !T.errors.length && T.doc.querySelectorAll(".chainsvg .unit-card").length === 11, js(errs(T))]);
    c.push(["the inspector holds what waits on unit 2: a heading, a line with the count and the longest chain", !!w && /What waits on unit 2/.test(T.doc.getElementById("insp-body").textContent) && /9 units wait on it, directly or through others; the longest chain is 6 waits/.test(w.textContent)]);
    const svg = w && w.querySelector("svg.wait-svg"), chips = svg ? svg.querySelectorAll("g.wait-chip") : [];
    c.push(["…drawn: six half circles numbered 1 to 6, nine units, each a Button with its words, the centre #47", !!svg && svg.querySelectorAll("path.wait-orbit").length === 6 && svg.querySelectorAll("text.wait-orbit-label").map(t => t.textContent).join("") === "123456" && chips.length === 9 && chips.every(g => g.getAttribute("role") === "button" && g.getAttribute("tabindex") === "0" && /waits? from #47$/.test(g.getAttribute("aria-label"))) && svg.querySelector(".wait-centre text").textContent === "#47", chips.map(g => g.getAttribute("aria-label")).slice(0, 2).join(" | ")]);
    c.push(["…in their states: #62 up next dashed, the rest not started", chip(T, "http-core") && chip(T, "http-core").classList.contains("st-next") && chips.filter(g => g.classList.contains("st-pending")).length === 8]);
    const list = w ? w.querySelectorAll("ol.wait-list>li") : [];
    c.push(["…their list: nine lines, nearest first, the far ones naming the unit they wait through", list.length === 9 && list[0].getAttribute("data-wait") === "http-core" && /via #69/.test(list[8].textContent) && /6 waits from #47/.test(list[8].textContent), list.map(l => l.getAttribute("data-wait")).join(",")]);
    c.push(["…its Legend: the centre, the half circles, up next and not started; no chain until one is picked", !!w && /at the centre/.test(w.querySelector(".legend").textContent) && /up next/.test(w.querySelector(".legend").textContent) && !/its chain of waits$/.test(w.querySelector(".legend").textContent)]);
    c.push(["on the graph: each unit that waits on it carries its count on its Card's corner", js(badges(T)) === js(WANT), js(badges(T))]);
    const svgc = T.doc.querySelector(".chainsvg"), card = r => T.doc.querySelectorAll(".chainsvg .unit-card").find(g => g.getAttribute("data-row") === r);
    c.push(["…the graph marked, the chosen unit and those that wait on it set apart, the rest faded", svgc.classList.contains("waits-marked") && card("java-floor").classList.contains("waits-centre") && card("feeds").classList.contains("waits-reached") && !card("build-logic").classList.contains("waits-reached") && !card("build-logic").classList.contains("waits-centre")]);
    c.push(["…and the Legend of Landing Order names the count once", T.doc.querySelectorAll("#chain-key [data-wait-key]").length === 1]);
  });

  guard("c4-reach (wave A): only for a unit chosen on Landing Order", c => {
    const T = open(TRK, "java-floor"); T.doc.getElementById("t-design").click(); T.flush(); T.run(`select("java-floor","built")`); T.flush();
    c.push(["an As built Cell chosen on the Design Tab: the inspector gains nothing", !wrap(T) && /AS BUILT/.test(T.doc.getElementById("insp-body").textContent), js(errs(T))]);
    T.doc.getElementById("t-landing-order").click(); T.flush();
    c.push(["back on Landing Order, no unit chosen: no count on any Card, nothing faded, no Legend entry", !Object.keys(badges(T)).length && !T.doc.querySelector(".chainsvg").classList.contains("waits-marked") && !T.doc.querySelector("#chain-key [data-wait-key]")]);
    const T2 = open(TRK, "http-docs");
    c.push(["a unit nothing waits on: one line saying so, nothing marked", !!wrap(T2) && /Nothing on this board waits on unit 11\./.test(wrap(T2).textContent) && !wrap(T2).querySelector("svg") && !Object.keys(badges(T2)).length && !T2.doc.querySelector(".chainsvg").classList.contains("waits-marked")]);
    const S = runTemplate(PB, "plan", rd(sk("verify/fixtures/sub-issue.plan.json"))); S.flush(); const row = S.run("ROWS[0]&&ROWS[0].id");
    if (row) { S.run(`select(${js(row)},"built")`); S.flush(); }
    c.push(["an issue board that is no tracking board: it loads, and its inspector gains nothing", !S.errors.length && !S.doc.querySelector(".wait-wrap") && !S.doc.querySelector(".wait-badge"), js(errs(S))]);
  });

  guard("c4-reach (wave A): a unit picked in the drawing; a live redraw", c => {
    const T = open(TRK, "java-floor"); chip(T, "test-support").click(); T.flush();
    const pl = wrap(T).querySelector("polyline.wait-path"), pts = pl ? pl.getAttribute("points").split(" ").length : 0;
    c.push(["picked: its chain drawn back to the centre (through #62), itself and its list line marked", pts === 3 && chip(T, "test-support").classList.contains("picked") && chip(T, "http-core").classList.contains("on") && wrap(T).querySelector("li.wait-entry.picked").getAttribute("data-wait") === "test-support", js([pts, errs(T)])]);
    c.push(["…the keyboard focus on it, in the drawing redrawn", T.focused() === chip(T, "test-support")]);
    c.push(["…its Legend names the chain", /its chain of waits/.test(wrap(T).querySelector(".legend").textContent)]);
    const kd = (g, key) => { g.focus(); const ev = new T.win.Event("keydown", { bubbles: true, key }); g.dispatchEvent(ev); T.flush(); return ev; };
    const e1 = kd(chip(T, "feeds"), "Enter");
    c.push(["Enter on another picks it instead (its chain six waits long), the key's default kept from the page", e1.defaultPrevented && wrap(T).querySelector("polyline.wait-path").getAttribute("points").split(" ").length === 6 && T.focused() === chip(T, "feeds")]);
    const data = JSON.parse(TRK); data.wip.updated = "2026-11-08T12:00:00Z"; data.wip.detail = (data.wip.detail || "") + " (redrawn)";
    T.run(`dashboardRedraw(${JSON.stringify(data)})`); T.flush();
    c.push(["a live redraw: the unit still chosen, the one picked still drawn with its chain, the counts back on the graph", !!wrap(T) && !!wrap(T).querySelector("polyline.wait-path") && chip(T, "feeds").classList.contains("picked") && js(badges(T)) === js(WANT), js([!!wrap(T), errs(T)])]);
    c.push(["…and the keyboard focus given back to it", T.focused() === chip(T, "feeds"), String(T.focused() && T.focused().getAttribute && T.focused().getAttribute("data-wait"))]);
    /* the board's selection, from another display: a filed unit's circle carries its issue key (issueKey()); a list marks each, the centre kept */
    const IK = n => T.run(`issueKey(PLAN.repo,${n})`);
    c.push(["each filed unit's circle and list line carry its issue key", chip(T, "feeds").getAttribute("data-sel-key") === IK(69) && wrap(T).querySelector('li[data-wait="feeds"]').getAttribute("data-sel-key") === IK(69)]);
    T.run(`selectKeys([issueKey(PLAN.repo,69),issueKey(PLAN.repo,63)],"another display")`); T.flush();
    c.push(["a list of issues selected by another display: each marked in the drawing and the list, the unit chosen still the centre, the one picked still drawn", chip(T, "feeds").classList.contains("sel") && chip(T, "test-support").classList.contains("sel") && !chip(T, "http-docs").classList.contains("sel") && /What waits on unit 2/.test(T.doc.getElementById("insp-body").textContent) && !!wrap(T).querySelector("polyline.wait-path"), js(errs(T))]);
    const e2 = kd(chip(T, "feeds"), " ");
    c.push(["Space on the one picked takes its chain away", e2.defaultPrevented && !wrap(T).querySelector("polyline.wait-path") && !wrap(T).querySelector(".picked")]);
    c.push(["no script error through it all", !T.errors.length, js(errs(T))]);
  });

  guard("c4-reach (wave A): units not filed yet, crowding, a loop", c => {
    const d = JSON.parse(TRK), num = new Map(d.rows.filter(r => r.unit).map(r => [r.unit.issue, r.unit.n]));
    d.rows.filter(r => r.unit).forEach(r => { r.unit.blockedBy = (r.unit.blockedBy || []).map(b => ({ unit: num.get(b) })); delete r.unit.issue; });
    const T = open(JSON.stringify(d), "java-floor"), w = wrap(T);
    c.push(["units not filed yet: their waits drawn alike, each named by its number (u3) and \"not filed yet\" in the list", !!w && js(badges(T)) === js(WANT) && !!chip(T, "http-core") && chip(T, "http-core").querySelector("text").textContent === "u3" && /not filed yet/.test(w.textContent) && !/#null|#undefined/.test(w.innerHTML), js([Object.keys(badges(T)).length, errs(T)])]);
    const C = open(CROWD, "http-core"), cw = wrap(C), ce = cw && cw.querySelector(".wait-centre circle"), ox = ce ? Number(ce.getAttribute("cx")) : 0, oy = ce ? Number(ce.getAttribute("cy")) + 6 : 0;
    const first = cw ? cw.querySelectorAll("g.wait-chip").filter(g => /, 1 wait from #62$/.test(g.getAttribute("aria-label"))) : [];
    const rr = [...new Set(first.map(g => { const ci = g.querySelector("circle"); return Math.round(Math.hypot(Number(ci.getAttribute("cx")) - ox, Number(ci.getAttribute("cy")) - oy)); }))].sort((a, b) => a - b);
    c.push(["seven units waiting on one directly (eight in all): on two radii either side of their half circle, 14 apart from it, said in the Legend", !!cw && /8 units wait on it/.test(cw.textContent) && first.length === 7 && rr.length === 2 && rr[1] - rr[0] === 28 && /two radii/.test(cw.querySelector(".legend").textContent), js([first.length, rr, errs(C)])]);
    c.push(["…no two of them overlapping", !!cw && (() => { const ps = cw.querySelectorAll("g.wait-chip circle").map(ci => [Number(ci.getAttribute("cx")), Number(ci.getAttribute("cy")), Number(ci.getAttribute("r"))]); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.hypot(ps[i][0] - ps[j][0], ps[i][1] - ps[j][1]) + 0.05 < ps[i][2] + ps[j][2]) return false; return true; })()]);
    const L = JSON.parse(TRK); L.rows.filter(r => r.unit).forEach(r => { if (r.unit.n === 4) r.unit.blockedBy = [62, 64]; if (r.unit.n === 5) r.unit.blockedBy = [62, 63]; });
    const P = open(JSON.stringify(L), "http-core");
    c.push(["a loop in the recorded waits: the board still draws, and its Legend says the loop", !!wrap(P) && /form a loop/.test(wrap(P).textContent), js(errs(P))]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
