// The cases of the cumulative flow on the work boards (the display build's wave A; verify/slots.json, the job a2-flow), run by verify-templates.js
// (it passes its helpers in), or on its own with no browser: node verify/cases-prp-a2-flow-a.js.
// 1. The repository work board: its display on Runs (host slot-s31), drawn from board.json rows' created and landed.date, an issue closed without
//    landing counted and not drawn; nothing drawn on a board with no Row; the inspector's entry for a day; the same keys after a redraw, so the
//    board's one selection survives a live redraw. 2. The org work board: the hook repo-panel puts a host in each repository Panel with Rows; one
//    small figure each, its own count scale, every Panel on one date axis; a repository whose Rows hold no filing date says so; an entry's links
//    read inside its repository, the Panel being drawn left as it was; a day's issues carried as issue keys, the inspector given the list. 3. The
//    feature probe (features.js flow-work) passes both templates, fails the templates without the flow, and passes a board drawn before.
//    Each group returns [title, cases].
"use strict";
const fs = require("fs"), path = require("path");
const H = require("./prp/a2-flow/harness.js");

module.exports = function casesPrpA2FlowA() {
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const work = (B, extra) => H.run("work", Object.assign({ B, ROWS: B.rows || [], stOf: H.stOf, ilink: H.ilink, pair: H.pair }, extra || {}));

  guard("the cumulative flow on the repository work board: on Runs, from board.json's created and landed.date", c => {
    const B = H.json("verify/prp/a2-flow/work-board.json"), R = work(B), d = R.displays[0];
    c.push(["one display, drawn into its host on Runs (slot-s31), with an inspector's entry and an idle text", R.displays.length === 1 && d.id === "flow" && d.host === "slot-s31" && typeof d.inspect === "function" && /^<p>Select a day's point/.test(d.idle)]);
    c.push(["something to draw: an issue with a filing date", d.has() === true && work({ rows: [{ issue: 1, status: "not-started", created: null }] }).displays[0].has() === false]);
    const host = H.el({ w: 900 }); d.draw(host); const h = host.innerHTML;
    c.push(["the figure: its lede naming the issues on this board, the SVG as wide as its host, the Legend, the Disclosure", /^<div class="flow-figure"><p class="lede">The issues on this board, filed and landed, day by day: the band between the two lines is the work still open\.<\/p>/.test(h) && /<svg class="flow-svg" width="898"/.test(h) && /class="legend flow-legend"/.test(h) && /<details class="flow-list">/.test(h)]);
    c.push(["the counts: 6 opened, 2 landed (one landed with no date), the not-planned issue and the one with no filing date counted, not drawn", /opened 6</.test(h) && /landed 2</.test(h) && /open 4</.test(h) && /1 landing with no recorded date, not drawn/.test(h) && /1 issue with no recorded filing date, not drawn/.test(h) && /1 issue closed without landing/.test(h)]);
    c.push(["the lines stop at the last day recorded, 10 Nov, the board's own date being earlier", /the lines stop at the board's date, 10 Nov 2026/.test(h)]);
    c.push(["the one-line lede holds to 130 characters", "The issues on this board, filed and landed, day by day: the band between the two lines is the work still open.".length <= 130]);
    const host2 = H.el({ w: 900 }); d.draw(host2);
    c.push(["a redraw draws the same keys: the board's one selection is marked again after a live redraw", H.attrs(h, "data-sel-key").join() === H.attrs(host2.innerHTML, "data-sel-key").join() && H.attrs(h, "data-sel-key").length >= 2 && host.listeners.click.length === 1]);
    d.draw(host); c.push(["drawing again into the same host wires its choice once", host.listeners.click.length === 1 && host.listeners.keydown.length === 1]);
    const en = d.inspect("flow:2026-10-01");
    c.push(["a day's entry in the inspector: its issues by number and title, the open count", /<div class="name">1 Oct 2026<\/div>/.test(en) && /3 filed; open on this board at the day's end: <b>3<\/b>/.test(en) && /<span data-issue-title="2">Cache keeps a stale entry after `clear\(\)`<\/span>/.test(en) && d.inspect("flow:2026-10-02") === "" && d.inspect("run:1") === "", en.slice(0, 200)]);
    c.push(["a day's issues carried as the board's issue keys (issueKey(repo, n)); the inspector given the list finds the day in it, a replayed single key too", H.attrs(h, "data-flow-keys")[0] === "acme/widgets#1 acme/widgets#2 acme/widgets#3" && d.inspect(["flow:2026-10-01", "acme/widgets#1", "acme/widgets#2", "acme/widgets#3"]) === en && d.inspect(["acme/widgets#1"]) === "", H.attrs(h, "data-flow-keys")[0]]);
    const std = H.json("verify/fixtures/work-board.json"), hs = H.el({ w: 700 }); work(std).displays[0].draw(hs);
    c.push(["the standard fixture: the issues filed 20 to 25 October drawn, the tracking issue and its units (no filing date) counted, the not-planned and duplicate issues counted", /opened 5</.test(hs.innerHTML) && /12 issues with no recorded filing date, not drawn/.test(hs.innerHTML) && /2 issues closed without landing/.test(hs.innerHTML) && /1 landing with no recorded date, not drawn/.test(hs.innerHTML), (hs.innerHTML.match(/<span>[^<]*not drawn<\/span>/g) || []).join(" ")]);
    const he = H.el({ w: 700 }); work({ rows: [] }).displays[0].draw(he);
    c.push(["a board with no Row draws nothing (its host stays empty)", he.innerHTML === ""]);
    const hn = H.el({ w: 700 }); work({ rows: [{ issue: 1, title: "x", status: "not-started", created: null }] }).displays[0].draw(hn);
    c.push(["Rows with no filing date: one plain line, nothing drawn", /^<div class="flow-figure"><p class="lede flow-none">No issue on this board has a recorded filing date: there is nothing to draw yet\. 1 issue with no recorded filing date, not drawn\.<\/p><\/div>$/.test(hn.innerHTML)]);
  });

  guard("the cumulative flow on the org work board: one small figure per repository Panel, its own count scale, the dates shared", c => {
    const B = H.json("verify/prp/a2-flow/org-work-board.json"), ALL = [...B.repositories, ...B.organizations.flatMap(o => o.repositories)], key = r => `${r.owner}/${r.name}`;
    let CUR = null; const entered = [];
    const hosts = [];
    const R = H.run("org", { B, ALL_REPOS: ALL, stOf: H.stOf, repoKey: key, repoOf: k => ALL.find(r => key(r) === k) || null, get CUR() { return CUR; }, enter: r => { CUR = r; entered.push(r ? r.name : null); },
      ilink: (n, repo) => `<a href="#${H.esc(repo)}-${n}">${CUR && key(CUR) === repo ? "" : H.esc(String(repo).split("/")[1])}#${n}</a>`, pair: (n, t, repo) => `#${n} ${H.esc(t)}`,
      document: { querySelectorAll: s => (s === "#repos [data-flow-repo]" ? hosts : []), querySelector: () => null } });
    const hook = (R.hooks["repo-panel"] || [])[0], d = R.displays[0];
    c.push(["one hook (repo-panel) and one display, its host the first Panel's figure", typeof hook === "function" && R.displays.length === 1 && d.id === "flow" && typeof d.host === "function"]);
    const marks = ALL.map(r => hook(r));
    c.push(["the hook puts a host in each repository Panel with Rows, none where there is no work-board data", marks.filter(Boolean).length === 3 && marks.every((m, i) => !!m === !!(ALL[i].board && (ALL[i].board.rows || []).length)) && /^<div class="flow-figure flow-small" data-flow-repo="acme\/widgets"><\/div>$/.test(marks[0]), marks.join(" | ")]);
    ALL.filter(r => r.board).forEach((r, i) => { const h = H.el({ w: i === 2 ? 640 : 680, attrs: { "data-flow-repo": key(r) } }); hosts.push(h); });
    c.push(["something to draw on the board", d.has() === true && d.host() === hosts[0]]);
    d.draw();
    const sv = hosts.map(h => h.innerHTML);
    c.push(["each Panel's figure drawn small, all as wide as the narrowest Panel allows (one date axis, the same width)", sv.every(s => /<svg class="flow-svg" width="618" height="118"/.test(s)), sv.map(s => (/<svg class="flow-svg" width="(\d+)"/.exec(s) || [])[1]).join(" ")]);
    const firstLabel = s => (/<text class="flow-date" x="[\d.]+" y="\d+" text-anchor="middle">([^<]+)</.exec(s) || [])[1], ends = sv.map(s => (/the lines stop at the board's date, ([^<]+)</.exec(s) || [])[1]);
    c.push(["one date axis: every figure starts on the sub-organization's first filing and stops on the same day", new Set(sv.map(firstLabel)).size === 1 && new Set(ends).size === 1 && ends[0] === "8 Nov 2026", sv.map(firstLabel).join(", ") + " · " + ends.join(", ")]);
    c.push(["each figure its own count scale and its own end figures", /opened 3</.test(sv[0]) && /opened 2</.test(sv[1]) && /opened 2</.test(sv[2]) && /1 issue closed without landing/.test(sv[2])]);
    c.push(["each figure's lede says whose issues and that the dates are shared", sv.every(s => /<p class="lede">Issues on this repository's work board, filed and landed: opened \d+, landed \d+, open \d+; every Panel shares the dates\.<\/p>/.test(s))]);
    c.push(["each figure's keys carry its repository, its days' issue keys too", H.attrs(sv[1], "data-sel-key").every(k => /^flow:acme\/gears:\d{4}-\d{2}-\d{2}$/.test(k)) && H.attrs(sv[2], "data-sel-key").every(k => /^flow:acme-games\/engine:/.test(k)) && H.attrs(sv[1], "data-flow-keys")[0] === "acme/gears#3" && H.attrs(sv[2], "data-flow-keys")[0] === "acme-games/engine#2"]);
    CUR = "the Panel being drawn"; entered.length = 0;
    const en = d.inspect("flow:acme/gears:2026-10-07");
    c.push(["a day's entry names its repository, its links read inside the repository's Panel, the Panel being drawn put back", /<div class="kicker">gears · issues on its work board · one day<\/div>/.test(en) && /#3 Gear ratio table/.test(en) && CUR === "the Panel being drawn" && entered[0] === "gears", en.slice(0, 160)]);
    c.push(["a key of no repository or no day opens nothing; the list a point chose opens its day", d.inspect("flow:acme/nowhere:2026-10-07") === "" && d.inspect("flow:2026-10-07") === "" && d.inspect(["flow:acme/gears:2026-10-07", "acme/gears#3"]) === en]);
    const n0 = JSON.parse(JSON.stringify(B)); n0.repositories[0].board.rows.forEach(r => { r.created = null; });
    const ALL0 = [...n0.repositories, ...n0.organizations.flatMap(o => o.repositories)], h0 = [H.el({ w: 600, attrs: { "data-flow-repo": "acme/widgets" } })];
    const R0 = H.run("org", { B: n0, ALL_REPOS: ALL0, stOf: H.stOf, repoKey: key, repoOf: k => ALL0.find(r => key(r) === k) || null, CUR: null, enter() {}, ilink: n => `#${n}`, pair: n => `#${n}`, document: { querySelectorAll: s => (s === "#repos [data-flow-repo]" ? h0 : []), querySelector: () => null } });
    R0.displays[0].draw();
    c.push(["a repository whose Rows hold no filing date: one plain line in its Panel", /^<p class="lede flow-none">No issue on this repository's work board has a recorded filing date: there is nothing to draw yet\. 3 issues with no recorded filing date, not drawn\.<\/p>$/.test(h0[0].innerHTML), h0[0].innerHTML]);
    const h1 = [H.el({ w: 600, attrs: { "data-flow-repo": "acme/widgets" } })];
    const R1 = H.run("org", { B, ALL_REPOS: ALL, stOf: () => { throw new Error("no state"); }, repoKey: key, repoOf: k => ALL.find(r => key(r) === k) || null, CUR: null, enter() {}, ilink: n => `#${n}`, pair: n => `#${n}`, document: { querySelectorAll: s => (s === "#repos [data-flow-repo]" ? h1 : []), querySelector: () => null } });
    let threw = false; try { R1.displays[0].draw(); } catch (e) { threw = true; }
    c.push(["a Panel's figure that cannot be drawn says so in its own place; the draw does not throw", !threw && /draw-failed/.test(h1[0].innerHTML) && R1.errors.includes("no state")]);
    const std = H.json("verify/fixtures/org-work-board.json"), A2 = [...std.repositories, ...std.organizations.flatMap(o => o.repositories)], hs = [H.el({ w: 700, attrs: { "data-flow-repo": "acme/widgets" } })];
    H.run("org", { B: std, ALL_REPOS: A2, stOf: H.stOf, repoKey: key, repoOf: k => A2.find(r => key(r) === k) || null, CUR: null, enter() {}, ilink: n => `#${n}`, pair: n => `#${n}`, document: { querySelectorAll: s => (s === "#repos [data-flow-repo]" ? hs : []), querySelector: () => null } }).displays[0].draw();
    c.push(["the standard fixture: widgets' three issues, one landed on 20 October", /opened 3</.test(hs[0].innerHTML) && /landed 1</.test(hs[0].innerHTML)]);
  });

  guard("the cumulative flow on the work boards: the feature probe (features.js flow-work)", c => {
    const F = require(path.join(H.SKILL, "system", "scripts", "features.js")), f = F.FEATURES.find(x => x.id === "flow-work");
    c.push(["the probe is listed for the repository and org work boards, with a reason for every board type it does not fit", !!f && f.types.includes("work-board") && f.types.includes("org-work-board") && ["system", "supersystem", "plan-board"].every(k => f.notFor && f.notFor[k])]);
    const work = H.rd(H.T.work), org = H.rd(H.T.org);
    c.push(["both templates pass it", !!f && f.test(work, "work-board") === true && f.test(org, "org-work-board") === true]);
    const bare = t => H.S.withBodies(t, new Map([["s26", "\n"], ["s34", "\n"], ["s40", "\n"], ["s47", "\n"]]));
    c.push(["a template without the flow fails it, naming what is missing", !!f && typeof f.test(bare(work), "work-board") === "string" && typeof f.test(bare(org), "org-work-board") === "string" && F.probe(bare(work), "work-board").some(m => m.id === "flow-work")]);
    const before = t => t.replace(/\/\* displays:begin/g, "/* displays-before:begin"), noHook = bare(org).split('hook("repo-panel"').join('hook("panel-before"');
    c.push(["a board drawn before the slots passes until its next re-render (no displays block; on the org work board, no repo-panel hook)", !!f && f.test(before(bare(work)), "work-board") === true && f.test(before(bare(org)), "org-work-board") === true && f.test(noHook, "org-work-board") === true]);
    c.push(["its since is wave A's: its placeholder, or the number the join sets", !!f && /^(\d+|wave-A)$/.test(String(f.since))]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
