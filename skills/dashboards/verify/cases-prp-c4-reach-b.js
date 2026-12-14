// The cases of the work boards' Tab of the open issues something waits on (the display build's c4-reach, wave B; plan/RULES.md §5, §10), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-c4-reach-b.js. The repository and org work
// board templates are run whole in a stand-in for a browser (verify/prp/c4-reach/dom.js) with the standard fixtures and this job's own:
// 1. The Tab is added (its label from the labels block) where an issue waits on another, never where none does; shown, it ranks the open issues
//    something waits on by how many wait on each, directly or through others (then the longest chain, then the issue), the first drawn: each
//    issue on the half circle of its longest chain of waits from it, its list and Legend. Another repository's issue stands by its number only.
//    More than nine on one half circle stand on two radii, none overlapping.
// 2. The board's one selection: an issue chosen in the list becomes the centre and is opened in the inspector; one chosen in the drawing is
//    selected, its chain drawn back to the centre, chosen again it goes and the inspector is cleared; one selected by another display that is in
//    the list becomes the centre; Enter and Space on a numbered circle choose it; the keyboard focus kept through each redraw, a live one too.
//    A list of issues selected elsewhere (a day of the flow): each marked where it stands, the centre kept, no chain, a line saying how many.
//    Every key is the board's issueKey().
// 3. Nothing open with anything waiting: the Tab says so, its Legend naming what was left out.
// 4. The org work board: the same Tab across repositories, every issue labelled by its repository, an issue of one repository waited on from
//    another reached; the Panels' own state given back after it draws.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path");

module.exports = function casesPrpC4ReachB(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/")));
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const { runTemplate } = require(sk("verify/prp/c4-reach/dom.js"));
  const WB = rd(tp("templates/work/board.html")), OB = rd(tp("templates/work/org-board.html"));
  const errs = T => T.errors.map(e => String(e && e.message || e)).slice(0, 3);
  const labelOf = h => { const m = /^const TAB_LABELS=(\{.*\});$/m.exec(h.replace(/\r\n/g, "\n")); return m ? JSON.parse(m[1])["T-4"] : null; };
  const open = (tpl, data, host) => { const T = runTemplate(tpl, "board", data); T.flush(); const t = T.doc.getElementById("t-t4"); if (t) { t.click(); T.flush(); } T.host = T.doc.getElementById(host); return T; };
  const rank = T => T.host ? T.host.querySelectorAll("ol.wait-rank button").map(b => b.querySelector(".n").textContent + ":" + b.querySelector(".c").textContent) : [];
  const chip = (T, k) => T.host.querySelectorAll("g[data-wait]").find(g => g.getAttribute("data-wait") === k);
  const btn = (T, k) => T.host.querySelectorAll("button[data-centre]").find(b => b.getAttribute("data-centre") === k);
  const R = "SpartanLaboratories/WebTools#";

  guard("c4-reach (wave B): the repository work board's Tab, ranked, the first drawn", c => {
    const T = open(WB, rd(sk("verify/fixtures/work-board.json")), "slot-s35"), t = T.doc.getElementById("t-t4");
    c.push(["the board loads with no script error; the Tab added before Source, its label from the labels block, its host in its panel", !T.errors.length && !!t && t.textContent === String(labelOf(WB)) && t.nextElementSibling && t.nextElementSibling.id === "t-source" && !!T.host && T.host.parentNode.id === "p-t4", js(errs(T))]);
    c.push(["ranked by how many wait on each, then the longest chain, then the issue: #47 2, #62 1, then the other repositories' by their number", js(rank(T)) === js(["#47:2", "#62:1", "MY#3:1", "OK#5:1"]), js(rank(T))]);
    const svg = T.host.querySelector("svg.wait-svg");
    c.push(["the first drawn: its heading, two half circles, #62 one wait out and #63 two, each a Button with its selection key", /What waits on #47/.test(T.host.querySelector(".wait-main h3").textContent) && svg.querySelectorAll("path.wait-orbit").length === 2 && /1 wait from #47$/.test(chip(T, R + "62").getAttribute("aria-label")) && /2 waits from #47$/.test(chip(T, R + "63").getAttribute("aria-label")) && chip(T, R + "63").getAttribute("data-sel-key") === R + "63", svg.querySelectorAll("g.wait-chip").map(g => g.getAttribute("aria-label")).join(" | ")]);
    c.push(["…the centre's Button marked current, the others not", btn(T, R + "47").getAttribute("aria-current") === "true" && btn(T, R + "62").getAttribute("aria-current") === "false"]);
    const ok = btn(T, "square/okhttp#5");
    c.push(["another repository's issue: by its number only (no title), labelled by its letters, neutral, the Legend saying so", !!ok && /square\/okhttp#5/.test(ok.textContent) && /no board here · open/.test(ok.textContent), ok ? ok.textContent : "none"]);
    const W2 = open(WB, rd(sk("verify/prp/c4-reach/work-board-reach.json")), "slot-s35");
    c.push(["with the units' waits recorded: #47 9 over six steps, #62 8 over five, first", js(rank(W2).slice(0, 2)) === js(["#47:9", "#62:8"]) && W2.host.querySelectorAll("svg.wait-svg path.wait-orbit").length === 6, js(rank(W2))]);
    c.push(["…its list nearest first, its Legend with up next and not started", W2.host.querySelectorAll("ol.wait-list>li")[0].getAttribute("data-wait") === R + "62" && /up next/.test(W2.host.querySelector(".legend").textContent) && /not started/.test(W2.host.querySelector(".legend").textContent)]);
    const C = open(WB, rd(sk("verify/prp/c4-reach/work-board-crowded.json")), "slot-s35"); btn(C, R + "62").click(); C.flush();
    const cs = C.host.querySelectorAll("svg.wait-svg g.wait-chip circle").map(ci => [Number(ci.getAttribute("cx")), Number(ci.getAttribute("cy")), Number(ci.getAttribute("r"))]);
    const ce = C.host.querySelector("svg.wait-svg .wait-centre circle"), ox = Number(ce.getAttribute("cx")), oy = Number(ce.getAttribute("cy")) + 6;
    const firstR = [...new Set(C.host.querySelectorAll("svg.wait-svg g.wait-chip").filter(g => /, 1 wait from /.test(g.getAttribute("aria-label"))).map(g => { const ci = g.querySelector("circle"); return Math.round(Math.hypot(Number(ci.getAttribute("cx")) - ox, Number(ci.getAttribute("cy")) - oy)); }))];
    const clash = (() => { for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (Math.hypot(cs[i][0] - cs[j][0], cs[i][1] - cs[j][1]) + 0.05 < cs[i][2] + cs[j][2]) return [i, j]; return null; })();
    c.push(["more than nine on one half circle (eleven waiting on #62 directly): on two radii, none overlapping, said in the Legend", cs.length === 12 && firstR.length === 2 && !clash && /two radii/.test(C.host.querySelector(".legend").textContent) && !C.errors.length, js([cs.length, firstR, clash, errs(C)])]);
    const none = JSON.parse(rd(sk("verify/fixtures/work-board.json"))); none.rows.forEach(r => { r.waitsOn = []; r.blocks = []; });
    const N = open(WB, JSON.stringify(none), "slot-s35");
    c.push(["no issue waiting on another: no Tab", !N.doc.getElementById("t-t4") && !N.errors.length, js(errs(N))]);
  });

  guard("c4-reach (wave B): the board's one selection, the keyboard focus, a live redraw", c => {
    const data = rd(sk("verify/prp/c4-reach/work-board-reach.json")), T = open(WB, data, "slot-s35");
    btn(T, R + "62").focus(); btn(T, R + "62").click(); T.flush();
    c.push(["an issue chosen in the list: the centre, marked current, selected and opened in the inspector", /What waits on #62/.test(T.host.querySelector(".wait-main h3").textContent) && btn(T, R + "62").getAttribute("aria-current") === "true" && T.run("SELECTION&&SELECTION.key") === R + "62" && /WHAT WAITS ON IT/.test(T.run("WORK_INSPECTOR.html")) && /8 issues, directly or through others/.test(T.run("WORK_INSPECTOR.html")), js([T.run("SELECTION"), errs(T)])]);
    c.push(["…the keyboard focus on its Button, redrawn", T.focused() === btn(T, R + "62")]);
    chip(T, R + "68").click(); T.flush();
    const pl = T.host.querySelector("polyline.wait-path");
    c.push(["an issue chosen in the drawing: selected, its chain drawn back to the centre (three waits), the focus on it", T.run("SELECTION.key") === R + "68" && !!pl && pl.getAttribute("points").split(" ").length === 4 && chip(T, R + "68").classList.contains("picked") && chip(T, R + "68").classList.contains("sel") && T.focused() === chip(T, R + "68") && /#68/.test(T.run("WORK_INSPECTOR.html")), js([pl && pl.getAttribute("points"), errs(T)])]);
    const kd = (g, key) => { g.focus(); const ev = new T.win.Event("keydown", { bubbles: true, key }); g.dispatchEvent(ev); T.flush(); return ev; };
    const e1 = kd(chip(T, R + "68"), "Enter");
    c.push(["chosen again (Enter): unselected, its chain gone, the inspector cleared", e1.defaultPrevented && T.run("SELECTION") === null && !T.host.querySelector("polyline.wait-path") && T.run("WORK_INSPECTOR.html") === ""]);
    kd(chip(T, R + "70"), " ");
    c.push(["Space chooses one too", T.run("SELECTION.key") === R + "70" && !!T.host.querySelector("polyline.wait-path") && T.focused() === chip(T, R + "70")]);
    const d2 = JSON.parse(data); d2.generated = "2026-11-09T09:00:00Z"; T.run(`dashboardRedraw(${JSON.stringify(d2)})`); T.flush();
    c.push(["a live redraw: the centre, the one chosen and its chain kept, the focus given back", /What waits on #62/.test(T.host.querySelector(".wait-main h3").textContent) && T.run("SELECTION.key") === R + "70" && !!T.host.querySelector("polyline.wait-path") && T.focused() === chip(T, R + "70"), js(errs(T))]);
    T.run(`selectKey(${js(R + "63")},"another display"); drawDisplays(true);`); T.flush();
    c.push(["an issue selected by another display, in the list: the centre", /What waits on #63/.test(T.host.querySelector(".wait-main h3").textContent) && btn(T, R + "63").getAttribute("aria-current") === "true" && btn(T, R + "63").classList.contains("sel")]);
    /* a list of issues selected elsewhere (a day of the flow choosing its issues): each marked, the centre kept, no chain, a line saying so */
    const centre0 = T.host.querySelector(".wait-main h3").textContent;
    T.run(`selectKeys(${js([R + "62", R + "68", R + "70", "acme/elsewhere#1"])},"another display"); drawDisplays(true);`); T.flush();
    c.push(["a list of issues selected by another display: each marked where it stands (in the ranking and the drawing), the centre kept, no chain drawn, a line saying how many stand here", T.host.querySelector(".wait-main h3").textContent === centre0 && btn(T, R + "62").classList.contains("sel") && chip(T, R + "68").classList.contains("sel") && chip(T, R + "70").classList.contains("sel") && !btn(T, R + "64").classList.contains("sel") && !chip(T, R + "66").classList.contains("sel") && !T.host.querySelector("polyline.wait-path") && /4 issues chosen elsewhere; 3 of them marked here, the centre kept\./.test(T.host.textContent), js([centre0, T.run("selectedKeys()"), errs(T)])]);
    T.run(`selectKeys([${js(R + "64")}],"another display"); drawDisplays(true);`); T.flush();
    c.push(["…a list of one is a list: marked, not made the centre, no chain", T.host.querySelector(".wait-main h3").textContent === centre0 && btn(T, R + "64").classList.contains("sel") && btn(T, R + "64").getAttribute("aria-current") === "false" && !T.host.querySelector("polyline.wait-path")]);
    chip(T, R + "67").click(); T.flush();
    c.push(["…a circle chosen after it: that one issue selected, its chain drawn, the list's line gone", T.run("SELECTION.key") === R + "67" && T.run("SELECTION.many") === false && !!T.host.querySelector("polyline.wait-path") && !/chosen elsewhere/.test(T.host.textContent)]);
    c.push(["no script error through it all", !T.errors.length, js(errs(T))]);
  });

  guard("c4-reach (wave B): nothing open with anything waiting", c => {
    const d = JSON.parse(rd(sk("verify/fixtures/work-board.json"))); d.rows.forEach(r => { r.waitsOn = (r.waitsOn || []).filter(x => x.issue === 61 && !x.repo); });
    const T = open(WB, JSON.stringify(d), "slot-s35");
    c.push(["the Tab says so, and draws nothing else", !!T.doc.getElementById("t-t4") && /Nothing open on this board has anything waiting on it\./.test(T.host.textContent) && !T.host.querySelector("svg") && !T.errors.length, js([T.host && T.host.textContent.slice(0, 120), errs(T)])]);
    const lg = T.host && T.host.querySelector(".legend");
    c.push(["…and keeps its Legend, naming what was left out (every Tab shows a visible Legend, GUIDANCE.md §2; check-board.js's NO LEGEND)", !!lg && lg.children.length > 0 && /Every issue something here waits on has landed, merged or closed\./.test(lg.textContent), lg ? lg.textContent : "no .legend"]);
  });

  guard("c4-reach (wave B): the org work board, across repositories", c => {
    const T = open(OB, rd(sk("verify/prp/c4-reach/org-reach.json")), "slot-s48");
    c.push(["the board loads with no script error; the Tab added, its label from the labels block", !T.errors.length && !!T.doc.getElementById("t-t4") && T.doc.getElementById("t-t4").textContent === String(labelOf(OB)), js(errs(T))]);
    c.push(["one repository's open issue that another's waits on: ranked, labelled by its repository", js(rank(T)) === js(["WI#8:1"]) && /widgets/.test(T.host.querySelector("ol.wait-rank").textContent), js(rank(T))]);
    const g = chip(T, "acme/gadgets#3");
    c.push(["…what waits on it drawn from the other repository, labelled by its letters, the Legend naming the letters", !!g && g.querySelector("text").textContent === "GA#3" && /gadgets #3/.test(g.getAttribute("aria-label")) && /XX#n/.test(T.host.querySelector(".legend").textContent), g ? g.getAttribute("aria-label") : "none"]);
    c.push(["…the Panels' own state given back after it draws (no repository entered)", T.run("CUR") === null]);
    g.click(); T.flush();
    c.push(["an issue chosen in the drawing: selected, opened in the inspector by its repository, its chain drawn", T.run("SELECTION.key") === "acme/gadgets#3" && /gadgets #3/.test(T.run("WORK_INSPECTOR.html")) && !!T.host.querySelector("polyline.wait-path") && T.focused() === chip(T, "acme/gadgets#3"), js(errs(T))]);
    const S = open(OB, rd(sk("verify/fixtures/org-work-board.json")), "slot-s48");
    c.push(["the standard org work board (its one wait on a landed issue): the Tab says nothing open has anything waiting, in any repository", !S.errors.length && !!S.host && /Nothing open on this board has anything waiting on it, in any repository\./.test(S.host.textContent), js([S.host && S.host.textContent.slice(0, 100), errs(S)])]);
    const sl = S.host && S.host.querySelector(".legend");
    c.push(["…and keeps its Legend, naming what was left out", !!sl && sl.children.length > 0 && /Every issue something here waits on has landed, merged or closed\./.test(sl.textContent), sl ? sl.textContent : "no .legend"]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
