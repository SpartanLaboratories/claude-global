// The cases of the cumulative flow on the tracking board and the units' dates mirror (the display build's wave B; verify/slots.json, the job a2-flow),
// run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-a2-flow-b.js.
// 1. The tracking board: its display on its Tab of its units' runs (host slot-s17), drawn from rows[].unit.dates; nothing to draw on an issue board
//    or a tracking board with no dates mirrored (its Tab then not added for it); a unit landed with no date mirrored counted, not drawn; a unit
//    dropped, deferred or left for later out of the figure; the inspector's entry for a day. 2. The mirror (embed.js): each unit's row of the
//    repository work board in the board's tree copied as { created, landed } at every embed of an open tracking board, written once, a date the work
//    board does not record kept, nothing written without a work board, a closed tracking board kept as it closed. 3. The check (check.js, its
//    slot): a malformed unit.dates fails, a stale one or a landing before its filing warns. 4. The feature probe (features.js flow-units), a
//    board drawn before passing until its next re-render. Each group returns [title, cases].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const H = require("./prp/a2-flow/harness.js");

module.exports = function casesPrpA2FlowB() {
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const LANDED = ["landed", "as-planned", "amended", "deviated"], stateOf = r => (r.asBuilt || {}).state || "pending";
  const track = (P, extra) => H.run("plan", Object.assign({ PLAN: P, ROWS: P.rows || [], TRACKING: P.kind === "tracking", stateOf, unitLanded: r => LANDED.includes(stateOf(r)), leftForLater: () => false,
    dataStamp: () => Date.parse((P.wip || {}).updated || ""), ilink: H.ilink, pair: H.pair }, extra || {}));

  guard("the cumulative flow on the tracking board: its units, from the dates mirrored from the repository work board", c => {
    const P = H.patched("verify/fixtures/tracking.plan.json"), R = track(P), d = R.displays[0];
    c.push(["one display, drawn into its host on the Tab of its units' runs (slot-s17), with an inspector's entry and an idle text", R.displays.length === 1 && d.id === "flow" && d.host === "slot-s17" && typeof d.inspect === "function" && /^<p>Select a day's point/.test(d.idle)]);
    c.push(["something to draw where a unit has a filing date mirrored; nothing on the tracking board as it was (no dates), nor on an issue board", d.has() === true && track(H.undated("verify/fixtures/tracking.plan.json")).displays[0].has() === false && track(H.json("plan/examples/38-handshake-empty-name/plan.json")).displays[0].has() === false]);
    const host = H.el({ w: 800 }); d.draw(host); const h = host.innerHTML;
    c.push(["the figure: its lede naming the units, 11 opened, 1 landed, the board's date its own (22 Oct)", /^<div class="flow-figure"><p class="lede">The units on this board, filed and landed, day by day: the band between the two lines is the units still open\.<\/p>/.test(h) && /opened 11</.test(h) && /landed 1</.test(h) && /open 10</.test(h) && /the lines stop at the board's date, 22 Oct 2026/.test(h), (h.match(/opened \d+|landed \d+</g) || []).join(" ")]);
    c.push(["the Legend speaks of units, \"issues on this board\" among its words", /opened: the units on this board \(issues on this board\), by the day each was filed/.test(h)]);
    const en = d.inspect("flow:2026-10-22");
    c.push(["a day's entry in the inspector: the unit landed that day by number and title", /<div class="kicker">units on this board · one day<\/div>/.test(en) && /<dt>Landed that day<\/dt><dd><ul class="flow-issues"><li><a href="#i61">#61<\/a> <span data-issue-title="61">Shared build logic<\/span><\/li>/.test(en), en.slice(0, 240)]);
    c.push(["a day's units carried as the board's issue keys; the inspector given the list finds the day in it", H.attrs(h, "data-flow-keys").includes("SpartanLaboratories/WebTools#61") && d.inspect(["flow:2026-10-22", "SpartanLaboratories/WebTools#61"]) === en, H.attrs(h, "data-flow-keys").slice(0, 3).join(" | ")]);
    const own = H.json("verify/prp/a2-flow/tracking.plan.json"), ho = H.el({ w: 800 }); track(own).displays[0].draw(ho);
    c.push(["a unit with no dates mirrored: counted, not drawn", /opened 10</.test(ho.innerHTML) && /1 unit with no recorded filing date, not drawn/.test(ho.innerHTML), (ho.innerHTML.match(/<span>[^<]*not drawn<\/span>/g) || []).join(" ")]);
    const nl = JSON.parse(JSON.stringify(own)); nl.rows[0].unit.dates.landed = null; const hl = H.el({ w: 800 }); track(nl).displays[0].draw(hl);
    c.push(["a unit landed on its board with no landing date mirrored: in the open band, its landing counted, not drawn", /landed 0</.test(hl.innerHTML) && /1 landing with no recorded date, not drawn/.test(hl.innerHTML)]);
    const dropped = JSON.parse(JSON.stringify(own)); dropped.rows[3].asBuilt = Object.assign({}, dropped.rows[3].asBuilt, { state: "dropped" }); dropped.rows[4].asBuilt = Object.assign({}, dropped.rows[4].asBuilt, { state: "deferred" });
    const hd = H.el({ w: 800 }); track(dropped, { leftForLater: r => r.id === dropped.rows[5].id }).displays[0].draw(hd);
    c.push(["units dropped, deferred or left for later: out of the figure, counted under it", /opened 7</.test(hd.innerHTML) && /3 units dropped, deferred or left for later, not drawn/.test(hd.innerHTML)]);
    const hi = H.el({ w: 800 }); track(H.json("plan/examples/38-handshake-empty-name/plan.json")).displays[0].draw(hi);
    c.push(["an issue board draws nothing", hi.innerHTML === ""]);
    const hn = H.el({ w: 800 }); track(H.undated("verify/fixtures/tracking.plan.json")).displays[0].draw(hn);
    c.push(["a tracking board with no dates mirrored, its Tab shown for another display: one plain line", /^<div class="flow-figure"><p class="lede flow-none">No unit on this board has a filing date mirrored from the repository work board: there is nothing to draw yet\. 11 units with no recorded filing date, not drawn\.<\/p><\/div>$/.test(hn.innerHTML), hn.innerHTML.slice(0, 200)]);
  });

  guard("the units' dates mirror: embed.js copies each unit's row of the repository work board into rows[].unit.dates", c => {
    const { embedOne } = require(path.join(H.SKILL, "plan", "scripts", "embed.js")), tpl = H.rd(H.T.plan);
    const T0 = fs.mkdtempSync(path.join(os.tmpdir(), "prp-a2-flow-mirror-"));
    try {
      const lay = (name, plan, wb) => { const root = path.join(T0, name), dir = path.join(root, "docs", "plans", "55-http-client-stack"); fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl);
        if (wb) fs.writeFileSync(path.join(root, "docs", "plans", "board.json"), JSON.stringify(wb, null, 2) + "\n"); return dir; };
      const read = dir => JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8")), dates = p => p.rows.map(r => r.unit && r.unit.dates ? `${r.unit.issue}:${r.unit.dates.created}/${r.unit.dates.landed}` : null).filter(Boolean);
      const wb = { schema: "work-board/1", repo: "SpartanLaboratories/WebTools", rows: [{ issue: 61, status: "landed", created: "2026-10-17", landed: { date: "2026-10-22T18:02:00Z" } }, { issue: 47, status: "complete", created: "2026-10-17T09:00:00Z", landed: null }, { issue: 62, status: "next", created: null, landed: null }] };
      const base = H.undated("verify/fixtures/tracking.plan.json"), dir = lay("one", base, wb);
      const r1 = embedOne(dir, { copies: false }), p1 = read(dir);
      c.push(["each unit with a row and a date on the work board gets its dates, as calendar days; a unit with no date there gets none", JSON.stringify(dates(p1)) === JSON.stringify(["61:2026-10-17/2026-10-22", "47:2026-10-17/null"]), JSON.stringify(dates(p1))]);
      c.push(["each change is named in the embed's result", r1.linked.filter(l => /dates mirrored from the repository work board/.test(l)).length === 2 && !r1.slotErrors, JSON.stringify(r1.linked.filter(l => /dates/.test(l)))]);
      const html = fs.readFileSync(path.join(dir, "dashboard.html"), "utf8");
      c.push(["the board embeds the plan.json written, the dates in it", /"dates": \{\s*"created": "2026-10-17",\s*"landed": "2026-10-22"/.test(html)]);
      const r2 = embedOne(dir, { copies: false });
      c.push(["embedded again with nothing new: nothing mirrored again", !r2.linked.some(l => /dates mirrored/.test(l))]);
      const wb2 = JSON.parse(JSON.stringify(wb)); wb2.rows[0].created = null; wb2.rows[1].status = "landed"; wb2.rows[1].landed = { date: "2026-10-25" }; fs.writeFileSync(path.join(T0, "one", "docs", "plans", "board.json"), JSON.stringify(wb2));
      embedOne(dir, { copies: false });
      c.push(["a work board with no filing date keeps the one mirrored; a landing it records is added", JSON.stringify(dates(read(dir))) === JSON.stringify(["61:2026-10-17/2026-10-22", "47:2026-10-17/2026-10-25"]), JSON.stringify(dates(read(dir)))]);
      const xk = JSON.parse(JSON.stringify(base)); xk.rows[1].unit.dates = { created: "2026-10-17", when: "x" }; const dx = lay("extra", xk, wb); embedOne(dx, { copies: false });
      c.push(["a mirror that carries a key of its own is written again in its form, { created, landed }", JSON.stringify(read(dx).rows[1].unit.dates) === JSON.stringify({ created: "2026-10-17", landed: null }), JSON.stringify(read(dx).rows[1].unit.dates)]);
      const d0 = lay("none", base, null); embedOne(d0, { copies: false });
      c.push(["no work board in the tree: nothing written", dates(read(d0)).length === 0]);
      const closed = JSON.parse(JSON.stringify(base)); closed.status = "built"; const dc = lay("closed", closed, wb); embedOne(dc, { copies: false });
      c.push(["a closed tracking board is kept as it closed: no dates added", dates(read(dc)).length === 0]);
      const issue = H.json("plan/examples/38-handshake-empty-name/plan.json"), di = lay("issue", issue, wb), before = fs.readFileSync(path.join(di, "plan.json"), "utf8"); embedOne(di, { copies: false });
      c.push(["an issue board has no units: nothing mirrored", !/"dates"/.test(fs.readFileSync(path.join(di, "plan.json"), "utf8")) || before.includes("\"dates\"")]);
      const bad = lay("bad", base, null); fs.writeFileSync(path.join(T0, "bad", "docs", "plans", "board.json"), "{ not json");
      const rb = embedOne(bad, { copies: false });
      c.push(["a work board that does not parse: the mirror fails alone, named in the result, the embed goes on", Array.isArray(rb.slotErrors) && rb.slotErrors.length === 1 && dates(read(bad)).length === 0 && fs.existsSync(path.join(bad, "plan.js"))]);
    } finally { try { fs.rmSync(T0, { recursive: true, force: true }); } catch (e) { /* left in the temp root */ } }
  });

  guard("the units' dates checked (check.js): a malformed one fails, a stale or odd one warns, with its fix", c => {
    const cp = require("child_process"), { embedOne } = require(path.join(H.SKILL, "plan", "scripts", "embed.js")), tpl = H.rd(H.T.plan);
    const T0 = fs.mkdtempSync(path.join(os.tmpdir(), "prp-a2-flow-check-"));
    try {
      const wb = { schema: "work-board/1", repo: "SpartanLaboratories/WebTools", rows: [{ issue: 61, status: "landed", created: "2026-10-17", landed: { date: "2026-10-22" } }, { issue: 47, status: "complete", created: "2026-10-17", landed: null }] };
      const lay = (name, edit, board) => { const root = path.join(T0, name), dir = path.join(root, "docs", "plans", "55-http-client-stack"); fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(root, "docs", "plans", "board.json"), JSON.stringify(board || wb)); fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(H.undated("verify/fixtures/tracking.plan.json"), null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), tpl);
        embedOne(dir, { copies: false }); if (edit) { const p = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8")); edit(p); fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); }
        return dir; };
      const check = dir => (cp.spawnSync(process.execPath, [path.join(H.SKILL, "plan", "scripts", "check.js"), dir], { encoding: "utf8", env: process.env, windowsHide: true, timeout: 100000 }).stdout || "").split(/\r?\n/).filter(l => /unit\.dates|units' dates/.test(l));
      const cur = check(lay("current"));
      c.push(["mirrored and current: one ok line, no warning, no failure", cur.length === 1 && /^ok {4}the units' dates: as the repository work board records them$/.test(cur[0]), cur.join(" | ")]);
      const wb2 = JSON.parse(JSON.stringify(wb)); const dirS = lay("stale"); wb2.rows[1].status = "landed"; wb2.rows[1].landed = { date: "2026-10-25" }; fs.writeFileSync(path.join(T0, "stale", "docs", "plans", "board.json"), JSON.stringify(wb2));
      const st = check(dirS);
      c.push(["a landing the work board records and the board does not: a warning naming the unit and the fix, no failure", st.length === 1 && /^warn  the units' dates differ from the repository work board for #47 \(the work board: filed 2026-10-17, landed 2026-10-25\): run embed\.js on this folder/.test(st[0]), st.join(" | ")]);
      const bad = check(lay("bad", p => { p.rows[0].unit.dates = { created: "17 Oct", landed: null }; p.rows[1].unit.dates = { created: "2026-10-17", when: "x" }; }));
      c.push(["a malformed mirror fails, each named by its Row and unit", bad.filter(l => /^FAIL  rows\(build-logic\)\.unit\.dates \(#61\) must be the units' dates mirror/.test(l)).length === 1 && bad.filter(l => /^FAIL  rows\(java-floor\)\.unit\.dates \(#47\) must be/.test(l)).length === 1, bad.join(" | ")]);
      const odd = check(lay("odd", p => { p.rows[2].unit.dates = { created: "2026-10-20", landed: "2026-10-19" }; }, { schema: "work-board/1", rows: [] }));
      c.push(["a landing dated before its filing warns, not fails", odd.some(l => /^warn  rows\(http-core\)\.unit\.dates \(#62\): landed 2026-10-19 before it was filed 2026-10-20/.test(l)) && !odd.some(l => /^FAIL/.test(l)), odd.join(" | ")]);
      const dc = lay("closed", p => { p.status = "built"; p.rows[1].unit.dates = { created: "2026-10-01", landed: null }; });
      const cl = check(dc);
      c.push(["a closed tracking board is not compared with the work board", !cl.some(l => /differ from the repository work board|as the repository work board records them/.test(l)), cl.join(" | ")]);
    } finally { try { fs.rmSync(T0, { recursive: true, force: true }); } catch (e) { /* left in the temp root */ } }
  });

  guard("the cumulative flow on the tracking board: the feature probe (features.js flow-units)", c => {
    const F = require(path.join(H.SKILL, "system", "scripts", "features.js")), f = F.FEATURES.find(x => x.id === "flow-units");
    c.push(["the probe is listed for the issue and tracking boards, with a reason for every board type it does not fit", !!f && f.types.join() === "plan-board" && ["system", "supersystem", "work-board"].every(k => f.notFor && f.notFor[k])]);
    const t = H.rd(H.T.plan), bare = H.S.withBodies(t, new Map([["s05", "\n"], ["s17", "\n"]])), other = H.S.withBodies(t, new Map([["s05", "\n"], ["s17", "\n/* another display */\n"]]));
    c.push(["the template passes it; a board whose slot holds something else fails it, naming what is missing", !!f && f.test(t, "plan-board") === true && typeof f.test(other, "plan-board") === "string" && F.probe(other, "plan-board").some(m => m.id === "flow-units")]);
    c.push(["a board drawn before passes until its next re-render: no displays block, or its slot standing empty (drawn on wave A's template)", !!f && f.test(bare, "plan-board") === true && f.test(bare.replace(/\/\* displays:begin/g, "/* displays-before:begin"), "plan-board") === true]);
    c.push(["its since is wave B's: its placeholder, or the number the join sets", !!f && /^(\d+|wave-B)$/.test(String(f.since))]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
