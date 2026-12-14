// The cases of the landed runs side by side (verify/slots.json, the job a1-ledger; plan §1, A1), run by verify-templates.js (it passes its helpers
// in), or on its own with no browser: node verify/cases-prp-a1-ledger.js. 1. One shared block, the same text in the repository work board's slot and
// the tracking board's, each slot one closure, its CSS with the Card under 880 px, its classes on decided type words. 2. The repository work board,
// its slot run in a sandbox on verify/prp/a1-ledger/work-board.json: one Row per landed run that carries its record, grouped by its parent in the
// order the runs landed, a tracking issue a heading and never a Row, the Rows count in every Row, "no step times recorded" and never an empty bar,
// a pass recorded running on a landed run "no verdict recorded", solid and neutral, a landed Row with no record named under the Rows, the Legend
// naming only what is drawn. 3. The Switch: shares, then hours on one scale, the longest run setting the width, its focus kept. 4. The tracking
// board on verify/prp/a1-ledger/tracking.plan.json: its units' runs, a unit that is itself a tracking board a heading with its landed units' runs
// under it. 5. The board's one selection: a Row chosen by click with the board's issue key, its inspector entry, a list of keys. 6. The findings
// under the SlotBar: slotBarFindings() called with the passes, the slot count and the template's reading (the findings' own slot where the
// template carries it, else a stand-in recording the call). 7. The feature probe. 8. Data that is missing, empty or malformed draws, never throws.
// Each group returns [title, cases].
"use strict";
const H = require("./prp/a1-ledger/harness.js");

module.exports = function casesPrpA1Ledger() {
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const js = x => JSON.stringify(x);
  const filled = Object.keys(H.T).filter(k => /\S/.test(H.body(k, "script")));

  guard("the landed runs side by side: one shared block, one closure per slot, its CSS, its classes", c => {
    c.push(["the display is in both templates or in neither", filled.length === 0 || filled.length === 2, filled.join(", ")]);
    if (!filled.length) return;
    const s = filled.map(k => H.shared(H.body(k, "script")));
    c.push(["the shared block is the same text in the repository work board's slot and the tracking board's", !!s[0] && s.every(x => x === s[0]), s.map(x => (x || "").length).join(" ")]);
    c.push(["each script slot is one closure, its own names kept in it", filled.every(k => /^\s*\(function\(\)\{\n"use strict";\n/.test(H.body(k, "script")) && /\n\}\)\(\);\s*$/.test(H.body(k, "script")))]);
    c.push(["each registers its display on its own host: slot-s36 on the repository work board, slot-s21 on the tracking board", /addDisplay\(\{id:RR_ID,host:"slot-s36",/.test(H.body("work", "script")) && /addDisplay\(\{id:RR_ID,host:"slot-s21",/.test(H.body("plan", "script"))]);
    c.push(["each CSS slot draws the Rows, the Bars and the Card under 880 px", filled.every(k => { const x = H.body(k, "css"); return /table\.runrows\{/.test(x) && /\.runrows-sharebar\{/.test(x) && /\.runrows-slot\{/.test(x) && /@media \(max-width:879\.98px\)\{\s*table\.runrows,/.test(x) && /td::before\{content:attr\(data-h\)/.test(x); })]);
    c.push(["the repository work board defines the kinds of work's colours for its Timelines (light, then both dark selectors), as the issue board defines them", (x => /\.runrows-wrap,\.runrows-entry\{--wk-planning-a:#5596de;/.test(x) && /prefers-color-scheme:dark\)\{:root:not\(\[data-theme="light"\]\) \.runrows-wrap/.test(x) && /:root\[data-theme="dark"\] \.runrows-wrap,:root\[data-theme="dark"\] \.runrows-entry\{--wk-planning-a:#3a7fd0;/.test(x))(H.body("work", "css")) && /--wk-planning-a:#5596de/.test(H.rd(H.T.plan))]);
    const cls = filled.flatMap(k => [...(H.body(k, "script") + H.body(k, "css")).matchAll(/\b(?:class="|\.)(runrows[\w-]*)/g)].map(m => m[1]));
    c.push(["its classes are on decided type words (Row, run, Timeline, ShareBar, SlotBar, slot, Legend, Switch), none on a working name", cls.length > 0 && !cls.some(x => /ledger|lane|record|panel/.test(x)), [...new Set(cls)].join(" ")]);
    c.push(["no colour of its own but the kinds of work's ends: every other colour a token", filled.every(k => !/#[0-9a-f]{3,6}\b/i.test(H.body(k, "css").replace(/--wk-[a-z]+-[ab]:#[0-9a-f]{6}/gi, "")) && !/#[0-9a-f]{6}\b/i.test(H.body(k, "script")))]);
    c.push(["the Switch is a real switch (role, aria-checked, its track and knob), its ends hidden from a screen reader, the template's own .switch look", filled.every(k => /class="switch runrows-scale" role="switch" aria-checked="\$\{on\}" aria-label="Timelines in hours on one scale"/.test(H.body(k, "script")) && /class="switch-track" aria-hidden="true"><span class="switch-knob">/.test(H.body(k, "script")) && !/\.switch/.test(H.body(k, "css")))]);
    c.push(["a Row is chosen through a real Button (no role=button)", filled.every(k => /<button type="button" class="runrows-pick" data-sel-key=/.test(H.body(k, "script")) && !/role="button"/.test(H.body(k, "script")))]);
  });
  if (filled.length !== 2) return groups;

  const W = H.json("verify/prp/a1-ledger/work-board.json"), REPO = W.repo;
  const K = n => `${REPO}#${n}`;
  const work = (data, opts) => { const d = data || W; return H.run("work", { B: d, ROWS: d.rows }, opts); };

  guard("the repository work board: one Row per landed run, grouped by its parent, in the order they landed", c => {
    const R = work(), D = R.displays[0], e = H.el();
    c.push(["one display, the board's, with its id, host, has(), draw(), inspect() and idle text", R.displays.length === 1 && D.id === "run-rows" && D.host === "slot-s36" && typeof D.has === "function" && typeof D.inspect === "function" && /Choose a run's Row/.test(D.idle || "")]);
    c.push(["it has something to draw where a landed Row carries its run's record", D.has() === true]);
    D.draw(e); const h = e.innerHTML;
    c.push(["the Rows: the landed runs with a record, each once, in the order they landed inside each group (#61 22 Oct, #47 23 Oct, #62 25 Oct; then #80)", js(H.rowKeys(h)) === js([K(61), K(47), K(62), K(80)]), js(H.rowKeys(h))]);
    c.push(["the groups in the order of their first landing: the tracking issue's runs, then those outside any", js(H.groupHeads(h).map(x => x.replace(/ · .*$/, ""))) === js(["#55 HTTP client stack for BotTools: suspend transport, outbound-URL guard, response cache, call budget and test fakes", "Not part of a tracking issue"]) || (H.groupHeads(h).length === 2 && /^#55 /.test(H.groupHeads(h)[0]) && /^Not part of a tracking issue/.test(H.groupHeads(h)[1])), js(H.groupHeads(h))]);
    c.push(["each heading counts its runs", /· 3 landed runs/.test(H.groupHeads(h)[0]) && /· 1 landed run$/.test(H.groupHeads(h)[1]), js(H.groupHeads(h))]);
    c.push(["a tracking issue is a heading, never a Row; nor is a Row that has not landed (#62's sibling #64, not started), nor one complete and not merged", !H.rowKeys(h).includes(K(55)) && !H.rowKeys(h).includes(K(64))]);
    c.push(["never sorted by a figure: #80, the longest run, last, because it landed last", H.rowKeys(h).indexOf(K(80)) === 3]);
    const r61 = H.rowOf(h, K(61)), r62 = H.rowOf(h, K(62)), r47 = H.rowOf(h, K(47));
    c.push(["every Row carries its Rows count and its landing day", [[r61, 11], [r47, 11], [r62, 9]].every(([r, n]) => new RegExp(`<td data-h="Rows"><span class="runrows-fig">${n}</span></td><td data-h="Landed"><time>`).test(r))]);
    c.push(["a Row's issue is chosen by a Button carrying the board's issue key, its title quoted and marked as the issue's own", /<button type="button" class="runrows-pick" data-sel-key="SpartanLaboratories\/WebTools#61" aria-pressed="false" aria-label="#61 [^"]*: open in the inspector"><b>#61<\/b> <span class="runrows-title"><span data-issue-title="61">/.test(r61), r61.slice(0, 300)]);
    const tl61 = (/<div class="runrows-tl"[\s\S]*?<\/div>/.exec(r61) || [""])[0];
    c.push(["the Timeline: one segment per timed visit, in its kind of work's colour at its step's shade, the figure the record's active time", (H.attrs(tl61, "style").filter(s => /^flex:/.test(s)).length === W.rows.find(r => r.issue === 61).run.visits.length) && /background:color-mix\(in srgb,var\(--wk-planning-b\) \d+%,var\(--wk-planning-a\)\)/.test(r61) && /<span class="runrows-fig">6 h 56 min<\/span>/.test(r61), (r61.match(/runrows-fig">[^<]*/g) || []).join(" | ")]);
    c.push(["a run with no step times reads \"no step times recorded\", never an empty bar", /<td data-h="Timeline"><span class="runrows-none">no step times recorded<\/span><\/td>/.test(r62) && !/runrows-tl/.test(r62)]);
    c.push(["the As built ShareBar: its states with their counts and glyphs under it, pending dashed", /<div class="runrows-sharebar" role="img" aria-label="As built: 5 as planned, 1 amended, 5 pending">/.test(r47) && /<i class="pln" style="flex:5 1 0"/.test(r47) && /<div class="runrows-counts" aria-hidden="true">5 ✓ · 1 \+ · 5 …<\/div>/.test(r47), (/runrows-sharebar[\s\S]*?runrows-counts[^<]*<\/div>/.exec(r47) || [""])[0]]);
    const s47 = (/<div class="runrows-slotbar"[\s\S]*?<\/div>/.exec(r47) || [""])[0];
    c.push(["a pass recorded running on a landed run reads \"no verdict recorded\": solid and neutral, its glyph \"–\", never dashed and never the running mark", /<i class="runrows-slot neutral" title="Quality Review 3: no verdict recorded"><b aria-hidden="true">–<\/b><\/i>/.test(s47) && !/dashed|…/.test(s47), s47]);
    c.push(["the SlotBar has one slot per pass up to the most passes in view, a slot not used drawn faint", (H.rowOf(h, K(62)).match(/runrows-slot /g) || []).length === 3 && /runrows-slot unused/.test(r62)]);
    c.push(["a landed Row with a board and no run record is named under the Rows (#63); an issue with no board (#84, closed by a merged pull request) never, nor a tracking issue", /<p class="runrows-sub runrows-missing">1 landed run with no run record in this board's data: <a href="#i63">#63<\/a><\/p>/.test(h)]);
    c.push(["the lede: one short line counting the runs", /<p class="lede">4 landed runs, a Row each: grouped by the issue each is part of, in the order they landed\.<\/p>/.test(h) && "4 landed runs, a Row each: grouped by the issue each is part of, in the order they landed.".length <= 130]);
    const lg = (/<div class="legend runrows-legend">[\s\S]*<\/div><\/div>$/.exec(h) || [""])[0];
    c.push(["the Legend names what is drawn: the kinds of work, no step times, the states drawn, no verdict recorded, a slot not used, the Switch, the order", /<\/i>planning<\/span>/.test(lg) && /no step times recorded/.test(lg) && /as planned: the run's Rows/.test(lg) && /dropped: the run's Rows/.test(lg) && /no verdict recorded: a review recorded as running on a landed run: no verdict on record/.test(lg) && /a review not used/.test(lg) && /the Switch: shares/.test(lg) && /never sorted by a figure/.test(lg)]);
    c.push(["…and nothing that is not: no deviated, no in progress, no running pass", !/deviated: the run's|in progress: the run's|the review running now/.test(lg)]);
    c.push(["no wait or outage named anywhere it draws (time not counted is not mentioned)", !/\bwait|outage/i.test(h)]);
    c.push(["nothing thrown, nothing reported", !R.errors.length, js(R.errors)]);
  });

  guard("the Switch: shares first, then hours on one scale, the longest run setting the width", c => {
    const R = work(), D = R.displays[0], e = H.el(); D.draw(e);
    const widths = h => H.rowKeys(h).map(k => (/<div class="runrows-tl"[^>]*style="width:([\d.]+)%"/.exec(H.rowOf(h, k)) || [])[1] || null);
    c.push(["shares first: the Switch unchecked, every Timeline full width", /role="switch" aria-checked="false"/.test(e.innerHTML) && widths(e.innerHTML).filter(Boolean).every(w => w === "100.00"), js(widths(e.innerHTML))]);
    c.push(["one listener on the host, wired once however often it is drawn", (D.draw(e), e.listeners.click.length === 1)]);
    e.listeners.click[0]({ target: H.target({ "[data-rr-scale]": {} }) });
    const w = widths(e.innerHTML).map(x => (x == null ? null : Number(x)));
    c.push(["a click on the Switch: hours on one scale, checked, the longest run (#80) full width, the others in proportion to their active time", /role="switch" aria-checked="true"/.test(e.innerHTML) && w[3] === 100 && w[0] > 0 && w[0] < 100 && Math.abs(w[0] - 100 * 24960000 / 25161000) < 0.01 && w[2] === null, js(w)]);
    c.push(["the Switch keeps its focus after the redraw, and the selection is marked again", e.focused === 1 && R.marks.length >= 1]);
    D.draw(e);
    c.push(["the scale is kept across a redraw (a live update)", /role="switch" aria-checked="true"/.test(e.innerHTML)]);
    e.listeners.click[0]({ target: H.target({ "[data-rr-scale]": {} }) });
    c.push(["a second click: shares again", /role="switch" aria-checked="false"/.test(e.innerHTML)]);
  });

  const TP = H.json("verify/prp/a1-ledger/tracking.plan.json"), TR = TP.repo;
  const plan = (data, opts) => { const d = data || TP; return H.run("plan", { PLAN: d, ROWS: d.rows, TRACKING: d.kind === "tracking" }, opts); };

  guard("the tracking board: its units' runs; a unit that is itself a tracking board a heading, its landed units' runs under it", c => {
    const R = plan(), D = R.displays[0], e = H.el();
    c.push(["one display on its own host, slot-s21, with something to draw", R.displays.length === 1 && D.host === "slot-s21" && D.has() === true]);
    D.draw(e); const h = e.innerHTML;
    c.push(["the Rows: the landed units with a mirrored run (#61, #47) and the landed unit of the unit that is itself a tracking board (#71), each with the board's issue key", js(H.rowKeys(h)) === js([`${TR}#61`, `${TR}#47`, `${TR}#71`]), js(H.rowKeys(h))]);
    c.push(["two headings: the tracking issue's own units, then the unit that is itself a tracking issue (#62), never a Row", H.groupHeads(h).length === 2 && /^#55 /.test(H.groupHeads(h)[0]) && /^#62 .*itself a tracking issue/.test(H.groupHeads(h)[1]) && !H.rowKeys(h).includes(`${TR}#62`), js(H.groupHeads(h))]);
    c.push(["a nested unit not landed (#72, no merge recorded) is not a Row", !H.rowKeys(h).includes(`${TR}#72`)]);
    const r47 = H.rowOf(h, `${TR}#47`);
    c.push(["a pass recorded running on a landed unit's run reads \"no verdict recorded\", solid and neutral, though the tracking board is still building", /<i class="runrows-slot neutral" title="Quality Review 3: no verdict recorded"><b aria-hidden="true">–<\/b><\/i>/.test(r47) && !/runrows-slot accent/.test(r47), (/runrows-slotbar[\s\S]*?<\/div>/.exec(r47) || [""])[0]]);
    c.push(["a pass with a verdict in the Quality Reviews Tile's reading (passed green, minor findings only yellow, other findings red)", /<i class="runrows-slot (good|warning|critical)" title="Quality Review 1: (passed|minor findings only|other findings)">/.test(r47) && /<i class="runrows-slot (good|warning|critical)" title="Quality Review 2: (passed|minor findings only|other findings)">/.test(r47), (/runrows-slotbar[\s\S]*?<\/div>/.exec(r47) || [""])[0]]);
    c.push(["a landed unit with no run record mirrored is named under the Rows", /1 landed run with no run record mirrored on this board: <a href="#i63">#63<\/a>/.test(h)]);
    c.push(["an issue board (not a tracking board) has nothing to draw", plan(Object.assign({}, TP, { kind: "issue" })).displays[0].has() === false]);
    c.push(["nothing thrown, nothing reported", !R.errors.length, js(R.errors)]);
  });

  guard("the board's one selection: a Row chosen by click, its inspector entry, again after a redraw", c => {
    const R = work(), D = R.displays[0], e = H.el(); D.draw(e);
    e.listeners.click[0]({ target: H.target({ "tr.runrows-row": { getAttribute: () => K(47) } }) });
    c.push(["a click on a Row (its Button among it) chooses its issue key, from this display", js(R.selected) === js([[K(47), "run-rows"]]), js(R.selected)]);
    R.selected.length = 0; e.listeners.click[0]({ target: H.target({ a: {}, "tr.runrows-row": { getAttribute: () => K(47) } }) });
    c.push(["a click on a link inside a Row follows the link and chooses nothing", R.selected.length === 0]);
    const en = D.inspect(K(47));
    c.push(["the inspector's entry: the run, its landing, its Rows, its parent, its Timeline with its time by kind of work, its visits, its As built, its passes with their findings", /<div class="kicker">a landed run, read from its issue board<\/div>/.test(en) && /<div class="name"><a href="#i47">#47<\/a>/.test(en) && /landed <time>2026-10-23<\/time> · 11 Rows · part of <a href="#i55">#55<\/a>/.test(en) && /<ol class="runrows-visits">/.test(en) && (en.match(/<li><i class="runrows-key"/g) || []).length === 8 && /planning 1 h 5 min · build 1 h · checking 2 h</.test(en) && /Quality Review 1: changes requested · 3 findings \(test 2, code 1\)/.test(en) && /Quality Review 3: no verdict recorded<\/li>/.test(en), en.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 400)]);
    c.push(["a list of keys (another display chose several) opens the first of them it drew; a key it did not draw opens nothing", /#80/.test(D.inspect(["day:2026-10-01", K(80)])) && D.inspect(K(999)) === ""]);
    const W2 = JSON.parse(JSON.stringify(W)); W2.rows.find(r => r.issue === 47).run.rows = 12;
    const R2 = work(W2);
    c.push(["after a live redraw the entry is read again from the new data", /12 Rows/.test(R2.displays[0].inspect(K(47)))]);
  });

  guard("the findings under the SlotBar: slotBarFindings() given the passes, the slot count and the template's reading", c => {
    const calls = [], stand = { slotBarFindings: (qa, n, o) => { calls.push({ qa: qa.map(p => p.verdict), n, none: qa.map(p => o.none(p)), running: qa.map(p => o.running(p)) }); return `<div class="slotbar-findings">stand-in</div>`; } };
    const R = work(null, {}), D0 = R.displays[0];
    const S = H.run("work", Object.assign({ B: W, ROWS: W.rows }, stand)), e = H.el(); S.displays[0].draw(e);
    const c47 = calls.find(x => x.qa.includes("running"));
    c.push(["called once per run with passes, with the most passes in view as its slot count", calls.length === 4 && calls.every(x => x.n === 3), js(calls.map(x => x.n))]);
    c.push(["the pass recorded running on a landed run reads as no verdict (o.none true), and nothing on a landed run is running (o.running false)", !!c47 && js(c47.none) === js([false, false, true]) && c47.running.every(x => x === false), js(c47)]);
    c.push(["its row drawn under the SlotBar, inside the Cell's slots", /<div class="runrows-slots"><div class="runrows-slotbar"[^>]*>[\s\S]*?<\/div><div class="slotbar-findings">stand-in<\/div><\/div>/.test(e.innerHTML)]);
    const e0 = H.el(); D0.draw(e0);
    const own = ["work", "plan"].filter(k => /function slotBarFindings\(/.test(H.findingsBody(k)));
    c.push(["without the findings' own slot in the tree, the SlotBar is drawn alone, nothing thrown", own.includes("work") || (!/slotbar-findings/.test(e0.innerHTML) && !R.errors.length), own.join(", ") || "the findings' own slot is not in this tree"]);
    own.forEach(k => { const X = k === "work" ? H.run("work", { B: W, ROWS: W.rows }, { findings: H.findingsBody("work") }) : H.run("plan", { PLAN: TP, ROWS: TP.rows, TRACKING: true }, { findings: H.findingsBody("plan") }), x = H.el(); X.displays[0].draw(x);
      const key = k === "work" ? K(47) : `${TR}#47`, r = H.rowOf(x.innerHTML, key);
      c.push([`${k === "work" ? "the repository work board" : "the tracking board"}, with the findings' own slot: each pass's findings under its slot, the pass recorded running its no-verdict glyph alone`, /<div class="slotbar-findings" role="img"/.test(r) && /<span class="slotbar-finding"><b>3<\/b><small>test 2 · code 1<\/small><\/span>/.test(r) && /<span class="slotbar-finding none"><b>–<\/b><\/span>/.test(r) && !X.errors.length, (/slotbar-findings[\s\S]*?<\/div>/.exec(r) || [""])[0] + js(X.errors)]); });
  });

  guard("the feature probe (run-rows): it holds both templates to the display, and passes a board drawn before it", c => {
    const F = require(require("path").join(H.SKILL, "system", "scripts", "features.js")), f = F.FEATURES.find(x => x.id === "run-rows");
    c.push(["a probe for the work boards and the issue and tracking boards, of wave B (its placeholder until the join numbers it), the state boards said not to fit", !!f && (f.since === F.PRP_SINCE_B || f.since === "wave-B" || Number.isInteger(f.since)) && js(f.types) === js(["plan-board", "work-board"]) && !!(f.notFor || {}).system && !!(f.notFor || {}).supersystem, f ? js({ since: f.since, types: f.types }) : "none"]);
    if (!f) return;
    const wt = H.rd(H.T.work), pt = H.rd(H.T.plan);
    c.push(["both templates pass it", f.test(wt, "work-board") === true && f.test(pt, "plan-board") === true, js([f.test(wt, "work-board"), f.test(pt, "plan-board")])]);
    c.push(["a board drawn before the displays block passes it", f.test(wt.replace(/\/\* displays:begin/g, "/* x"), "work-board") === true]);
    const emptied = (h, id) => h.replace(new RegExp(`(/\\* slot ${id} begin \\*/)[\\s\\S]*?(/\\* slot ${id} end \\*/)`), "$1\n$2");
    c.push(["a board whose script slot stands empty (drawn on an earlier wave's template) passes it", f.test(emptied(wt, "s36"), "work-board") === true && f.test(emptied(pt, "s21"), "plan-board") === true]);
    c.push(["a board whose slot holds a display that is not this one fails it, naming what is missing", typeof f.test(wt.replace("function rrModel(entries){", "function rrX(entries){"), "work-board") === "string" && typeof f.test(pt.replace(/@media \(max-width:879\.98px\)\{\s*table\.runrows,/, "@media (max-width:1px){x,"), "plan-board") === "string"]);
  });

  guard("data that is missing, empty or malformed draws, never throws", c => {
    const std = H.json("verify/fixtures/work-board.json"), bare = JSON.parse(JSON.stringify(std)); bare.rows.forEach(r => { delete r.run; });
    c.push(["a board.json with no run record on any Row: nothing to draw, so no Tab", work(bare).displays[0].has() === false]);
    const odd = JSON.parse(JSON.stringify(W)); const r61 = odd.rows.find(r => r.issue === 61); r61.run.visits = "x"; r61.run.asBuilt = null; r61.run.qa = [null, 3, { pass: 1, verdict: "weird" }]; r61.run.rows = -1; r61.landed = null; r61.run.merged = null;
    const R = work(odd), e = H.el(); let threw = null; try { R.displays[0].draw(e); } catch (x) { threw = x.message; }
    const r = H.rowOf(e.innerHTML, K(61));
    c.push(["a record with visits not a list, no as-built counts, odd passes, no Rows count and no landing day: drawn in words", !threw && /no step times recorded/.test(r) && /no Rows recorded/.test(r) && /<span class="runrows-fig">—<\/span>/.test(r) && /<td data-h="Landed"><span class="runrows-none">not recorded<\/span>/.test(r), threw || r.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200)]);
    c.push(["a run with no landing time recorded comes after those with one, in its board's order", H.rowKeys(e.innerHTML).indexOf(K(61)) === 2, js(H.rowKeys(e.innerHTML))]);
    const T2 = JSON.parse(JSON.stringify(TP)); T2.rows.forEach(x => { if (x.unit) { delete x.unit.run; delete x.unit.runs; } });
    c.push(["a tracking board with no run mirrored: nothing to draw", plan(T2).displays[0].has() === false]);
    const T3 = JSON.parse(JSON.stringify(TP)); T3.rows[2].unit.runs = [null, { issue: 73 }, { issue: 74, run: [] }];
    let t3 = null; try { const P = plan(T3), x = H.el(); P.displays[0].draw(x); t3 = H.rowKeys(x.innerHTML); } catch (x) { t3 = x.message; }
    c.push(["a unit's runs list holding malformed entries: they are skipped", Array.isArray(t3) && !t3.some(k => /#7[34]$/.test(k)), js(t3)]);
    c.push(["a title holding markup is quoted escaped", (() => { const d = JSON.parse(JSON.stringify(W)); d.rows.find(r => r.issue === 61).title = "a <b>bold</b> title"; const x = H.el(); work(d).displays[0].draw(x); return /a &lt;b&gt;bold&lt;\/b&gt; title/.test(x.innerHTML) && !/<b>bold<\/b>/.test(x.innerHTML); })()]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
