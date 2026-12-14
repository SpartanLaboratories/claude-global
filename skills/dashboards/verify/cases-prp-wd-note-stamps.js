// The stamps a note quotes (GUIDANCE.md §6, "Times"; plan/RULES.md §2, a correction under the notes), run by verify-templates.js (it passes
// its helpers in), or on its own with no browser: node verify/cases-prp-wd-note-stamps.js [--out <dir>].
// 1. The issue-board template's Notes Card draws every zoned ISO stamp in a note's text with when() (richTimes()): a <time> in the viewer's
//    local time, its UTC value as its datetime and title; every stamp of a text, an offset or a fraction of a second too; a stamp inside a
//    code span kept as code; the rest of the text as rich() draws it, its references linked; a text with no zoned stamp drawn exactly as
//    rich() draws it; a correction's own time through when(), a date staying a date. The template's own helpers, run outside a browser.
// 2. check-board.js counts every stamp a text node shows raw, not only its first: the probe's own lines, run outside a browser over text
//    nodes of a stand-in walker; its line names how many and the first three.
// 3. In a browser (verify-templates.js --browser): a board whose correction quotes three stamps passes the times check, and a WIP line with
//    three raw stamps fails it with all three counted, the note's stamps not among them.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm"), cp = require("child_process");

module.exports = function casesPrpWdNoteStamps(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), groups = [];
  const OUT = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "wd-note-stamps-")), "wd-note-stamps");
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const PB = rd(tp("templates/work/dashboard.html")), CB = rd(sk("system/scripts/check-board.js"));
  const NEEDS_BROWSER = X.NEEDS_BROWSER || "needs a browser: not run (verify-templates.js --browser runs it)";
  const notRun = typeof X.notRun === "function" ? X.notRun : r => !!r && r.status === 3 && /^CHECK browser: NOT RUN/m.test(r.stdout || "");
  const checker = X.checker || sk("system/scripts/check-board.js");
  const withData = X.withData || ((html, id, json) => { const open = `<script type="application/json" id="${id}">`, a = html.indexOf(open), b = html.indexOf("</script>", a + open.length);
    return html.slice(0, a + open.length) + "\n" + json.replace(/<\/script/gi, "<\\/script").trim() + "\n" + html.slice(b); });
  const ZONED = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})/;
  /* a correction as backfill-start writes it, three stamps in one text */
  const S1 = "2026-11-07T07:05:00Z", S2 = "2026-11-17T01:13:11Z", S3 = "2026-11-18T02:31:30Z";
  const NOTE = `#2's start at ${S1} recorded on 2026-11-20, after the fact: its landing at ${S2} (merge 3625163, PR #49) recorded with it; #3's start at ${S3}.`;

  /* ---------- 1. the Notes Card ---------- */
  guard("the Notes Card draws a note's zoned stamps with when() (templates/work/dashboard.html richTimes())", c => {
    const def = name => { const m = new RegExp(`^const ${name}=.*$`, "m").exec(PB); if (!m) throw new Error(`no const ${name}= in the template`); return m[0].replace(/^const /, "var "); };
    const H = {}; vm.createContext(H);
    /* linkRefs() stands in marking what it was given, so the cases see which parts of a text it drew */
    vm.runInContext(def("esc"), H); vm.runInContext("function linkRefs(t){ return '[L:'+esc(t)+']'; }", H);
    ["STAMP_RE", "utcIso", "LOCAL_FMT", "when", "rich", "STAMP_IN", "richTimes"].forEach(n => vm.runInContext(def(n), H));
    const times = h => [...h.matchAll(/<time datetime="([^"]*)" title="([^"]*)">([^<]*)<\/time>/g)].map(m => ({ dt: m[1], title: m[2], text: m[3] }));
    const bare = h => h.replace(/<time [^>]*>[^<]*<\/time>/g, "");
    const h1 = H.richTimes(NOTE), t1 = times(h1);
    c.push(["every stamp of a note's text a <time>, its UTC value as datetime and title, in the text's order", js(t1.map(t => t.dt)) === js([S1, S2, S3]) && t1.every(t => t.title === `${t.dt} (UTC)`), js(t1)]);
    c.push(["no zoned stamp left as plain text, in the <time>s' shown text either", !ZONED.test(bare(h1)) && t1.every(t => !ZONED.test(t.text)), bare(h1).slice(0, 300)]);
    c.push(["the rest of the text drawn as rich() draws it, its references through linkRefs(), a date alone kept", h1.includes("[L:#2's start at ]") && /\[L: \(merge 3625163, PR #49\) recorded with it; #3's start at \]/.test(h1) && h1.includes("recorded on 2026-11-20, after the fact"), h1.slice(0, 400)]);
    const off = H.richTimes("held at 2026-11-07T08:05:00+01:00 and 2026-11-07T07:05:00.250Z"), to = times(off);
    c.push(["an offset and a fraction of a second: each a <time> holding its UTC value", js(to.map(t => t.dt)) === js(["2026-11-07T07:05:00Z", "2026-11-07T07:05:00.250Z"]) && !ZONED.test(bare(off)), js(to)]);
    const code = H.richTimes("the stamp `2026-11-07T07:05:00Z` as written, and 2026-11-18T02:31:30Z as a time");
    c.push(["a stamp inside a code span kept as code; one outside it a <time>", code.includes("<code>2026-11-07T07:05:00Z</code>") && js(times(code).map(t => t.dt)) === js([S3]), code]);
    const plain = ["Paths under `main/` are abbreviated; see PR #12 and #3.", "re-templating, 2026-10-22", "an unzoned 2026-11-07T07:05:00 as written", "", null, undefined, 42];
    c.push(["a text with no zoned stamp drawn exactly as rich() draws it", plain.every(s => H.richTimes(s) === H.rich(s)), js(plain.filter(s => H.richTimes(s) !== H.rich(s)))]);
    c.push(["a correction's own time through when(): a stamp a <time>, a date or a phrase kept as written", times(H.when(S2)).length === 1 && H.when("2026-11-20") === "2026-11-20" && H.when("re-templating, 2026-10-22") === "re-templating, 2026-10-22", H.when(S2)]);
    const card = (/^.*<div class="card notes">.*$/m.exec(PB) || [""])[0];
    c.push(["the Notes Card draws a note's text, a correction's what and a single note through richTimes(), a correction's when through when(), and nothing through rich()",
      !!card && /typeof x==="string"\?richTimes\(x\)/.test(card) && /richTimes\(x\.what\|\|""\)/.test(card) && /<small>\(\$\{when\(x\.when\)\}\)<\/small>/.test(card) && /richTimes\(notes\[k\]\)/.test(card) && !/[^A-Za-z]rich\(/.test(card) && !/esc\(x\.when\)/.test(card), card.trim().slice(0, 300)]);
  });

  /* ---------- 2. the detector ---------- */
  guard("check-board.js counts every stamp a text node shows raw, not only its first (its probe's own lines, outside a browser)", c => {
    /* a probe line is source inside the probe's template literal: read as that literal reads it, it is the page's code */
    const line = re => { const m = re.exec(CB); if (!m) throw new Error(`no probe line ${re}`); if (/`|\$\{/.test(m[0])) throw new Error(`the probe line holds a template part: ${m[0].slice(0, 80)}`); return vm.runInNewContext("`" + m[0] + "`"); };
    const L = { zs: line(/^ *const ZS=.*$/m), si: line(/^ *const stampsIn=.*$/m), loop: line(/^ *while\(tw\.nextNode\(\)\).*$/m), log: line(/^ *console\.log\("CHECK times: .*$/m) };
    const P = {}; vm.createContext(P); vm.runInContext([L.zs, L.si].map(s => s.trim().replace(/^const /, "var ")).join("\n"), P);
    c.push(["stampsIn(): every stamp of a text, in order", js(P.stampsIn(NOTE)) === js([S1, S2, S3]), js(P.stampsIn(NOTE))]);
    c.push(["stampsIn(): an offset and a fraction of a second each one stamp; nothing in a text without one", js(P.stampsIn("a 2026-11-07T08:05:00+01:00 b 2026-11-07T07:05:00.250Z")) === js(["2026-11-07T08:05:00+01:00", "2026-11-07T07:05:00.250Z"]) && js(P.stampsIn("2026-11-20 and 2026-11-07T07:05:00")) === "[]" && js(P.stampsIn(null)) === "[]", js(P.stampsIn("a 2026-11-07T08:05:00+01:00 b 2026-11-07T07:05:00.250Z"))]);
    /* the probe's loop and its line over a stand-in walker: one text node with three stamps, one with one, one with none */
    const run = nodes => { const W = { raw: [], out: [], times: [], badT: [], console: { log: s => W.out.push(s) }, tw: { i: -1, currentNode: null, nextNode() { this.i++; if (this.i >= nodes.length) return false; this.currentNode = { nodeValue: nodes[this.i] }; return true; } } };
      vm.createContext(W); vm.runInContext([L.zs, L.si].map(s => s.trim().replace(/^const /, "var ")).join("\n") + "\n" + L.loop.trim() + "\n" + L.log.trim(), W); return W; };
    const w = run([NOTE, "updated at 2026-12-01T10:00:00Z", "no stamp here"]);
    c.push(["the probe's loop takes every stamp of every text node, four over two nodes", js(w.raw) === js([S1, S2, S3, "2026-12-01T10:00:00Z"]), js(w.raw)]);
    c.push(["its line names how many and the first three, and fails as before (RAW UTC STAMP shown as text)", w.out.length === 1 && w.out[0].includes(`RAW UTC STAMP shown as text x4 (${S1}, ${S2}, ${S3}, …): render it with when()`), w.out.join(" | ")]);
    const w2 = run([`one at ${S1}`]);
    c.push(["one stamp alone: counted 1, listed without an ellipsis", w2.out[0].includes(`RAW UTC STAMP shown as text x1 (${S1}): render it with when()`), w2.out.join(" | ")]);
    const w0 = run(["nothing here", "2026-11-20"]);
    c.push(["no raw stamp: no RAW UTC STAMP on its line", w0.out.length === 1 && !/RAW UTC STAMP/.test(w0.out[0]), w0.out.join(" | ")]);
  });

  /* ---------- 3. in a browser ---------- */
  guard("in a browser: a correction's stamps pass the times check; a WIP line's three raw stamps are all counted", c => {
    const ex = JSON.parse(rd(sk("verify/fixtures/live-issue.plan.json")));
    const page = (name, data) => { const f = path.join(OUT, name + ".html"); fs.writeFileSync(f, withData(PB, "plan", JSON.stringify(data, null, 2))); return f; };
    const chk = f => cp.spawnSync(process.execPath, [checker, f, "--out", OUT], { encoding: "utf8" });
    const tl = r => (r.stdout || "").split(/\r?\n/).filter(l => /^CHECK times:/.test(l)).join(" | ");
    const noted = copy(ex); noted.notes = { ...(noted.notes || {}), corrections: [...((noted.notes || {}).corrections || []), { what: NOTE, when: "2026-11-20" }, { what: `A time held at ${S3} in a later note.`, when: S3 }] };
    const r1 = chk(page("note-stamps", noted));
    c.push(["a board whose corrections quote stamps: the times check names no raw stamp", notRun(r1) ? false : /^CHECK times: \d+ local$/m.test(r1.stdout || ""), notRun(r1) ? NEEDS_BROWSER : tl(r1) || `exit ${r1.status}`]);
    const D = ["2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z", "2026-12-01T12:00:00Z"], rawD = copy(noted); rawD.wip = { ...rawD.wip, detail: `Verification case: written at ${D[0]}, ${D[1]} and ${D[2]}.` };
    const r2 = chk(page("detail-stamps", rawD));
    c.push(["a WIP line with three raw stamps: failed, all three counted and named, none of the note's", notRun(r2) ? false : r2.status === 1 && (r2.stdout || "").includes(`RAW UTC STAMP shown as text x3 (${D.join(", ")})`), notRun(r2) ? NEEDS_BROWSER : tl(r2) || `exit ${r2.status}`]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js), and what verify-templates.js sets for every case: no browser, no reading of GitHub */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-wd-note-stamps");
  process.env.DASHBOARDS_NO_BROWSER = "1"; process.env.DASHBOARDS_VERIFY = "1";
  process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out), NB = "needs a browser: not run (verify-templates.js --browser runs it)";
  let bad = 0, skipped = 0;
  module.exports({ out }).forEach(([what, cases]) => { const nr = cases.filter(x => x[2] === NB), run = cases.filter(x => x[2] !== NB), b = run.filter(x => !x[1]); bad += b.length; skipped += nr.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${run.length - b.length}/${run.length} cases${nr.length ? ` · not run without a browser: ${nr.length}` : ""}`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  if (skipped) console.log(`${skipped} case(s) need a browser and were not run: counted neither passed nor failed`);
  process.exit(bad ? 1 : 0);
}
