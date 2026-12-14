// The stage list's id column (plan/RULES.md §3, "The stage list", "Disclosures"; a defect): a stage's id drawn before its name, in the WIP
// Panel's stage list and in the step Panel's Disclosures, never runs over the name, whatever its length. The list's rows share one id column
// through a subgrid, as wide as the longest id, at least 2.2em and at most 40% of the list, a longer id wrapping inside it; a Disclosure's id
// keeps its width, at most 40% of its line. Run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-stage-id-column.js [--out <dir>].
// 1. The template's CSS: the list's columns, the rows' subgrid with a fallback, the id's wrap; the Disclosure's id.
// 2. Every site that draws a row of a stage list draws it inside the list, with the id first; stageStrip() run in a vm with long ids.
// 3. The fixture boards for a browser check (long ids, short ids, a compact tracking Card), and with --browser, no id overlapping its name
//    at 390 px and 1280 px, and no horizontal scroll.
// Each group returns [title, cases], a case [name, ok, detail]. The boards it lays are kept under <out>/stage-id-column/.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesStageIdColumn(X) {
  const { sk, out, targets } = X, dumpDom = X.dumpDom || (() => null);
  const NEEDS_BROWSER = X.NEEDS_BROWSER || "needs a browser: not run (verify-templates.js --browser runs it)";
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const tp = name => ((targets || []).find(t => t.name === name) || {}).path || sk(name);
  const PB = rd(tp("templates/work/dashboard.html"));
  const withData = X.withData || ((html, id, json) => { const m = new RegExp(`<script type="application/json" id="${id}">[\\s\\S]*?</script>`).exec(html); return m ? html.replace(m[0], () => `<script type="application/json" id="${id}">\n${json}\n</script>`) : html; });
  const sc = path.join(out, "stage-id-column"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const style = (PB.match(/<style>[\s\S]*?<\/style>/g) || []).join("\n"), rule = sel => { const m = new RegExp(`(^|\\n|\\})${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\{([^}]*)\\}`).exec(style); return m ? m[2] : null; };
  const LONG = [["conventions", "Convention samples", "done"], ["verification", "Verification", "done"], ["module", "Module", "done"], ["corrections", "Logging and corrections", "current"],
    ["a-stage-identifier-far-longer-than-any-name-beside-it", "Wrap", "todo"], ["smoke", "Smoke", "todo"]].map(([id, name, state]) => ({ id, name, state, rows: [], brief: `The ${name.toLowerCase()} stage.` }));

  /* ---------- 1. the CSS ---------- */
  guard("the stage list's id column: the list's columns, the rows' subgrid, the id's wrap, the Disclosure's id", c => {
    const L = rule(".stg-rows"), R = rule(".stg-row"), I = rule(".stg-row .id"), S = rule(".stg-s .id");
    c.push(["the list holds the columns: the id's fit to its longest id, at most 40%; the name's the rest; the end's its own", !!L && /display:grid/.test(L) && /grid-template-columns:fit-content\(40%\) minmax\(0,1fr\) auto/.test(L) && /gap:0 8px/.test(L), L]);
    c.push(["each row spans the list and takes its columns through a subgrid, a fallback before it with no fixed id width", !!R && /grid-column:1\/-1/.test(R) && /grid-template-columns:minmax\(2\.2em,max-content\) minmax\(0,1fr\) auto;grid-template-columns:subgrid/.test(R) && !/grid-template-columns:[\d.]+(em|px|rem) /.test(R), R]);
    c.push(["the id at least 2.2em, wrapping inside its column when longer than it", !!I && /min-width:2\.2em/.test(I) && /overflow-wrap:anywhere/.test(I), I]);
    c.push(["a Disclosure's id keeps its width, at most 40% of its line, wrapping inside it; its name the rest", !!S && /flex:none/.test(S) && /max-width:40%/.test(S) && /overflow-wrap:anywhere/.test(S) && /min-width:0/.test(rule(".stg-s .nm") || ""), S]);
    const setting = [...style.matchAll(/(?:^|[\n}])([^{}\n]*\.stg-rows?\b[^{}]*)\{[^}]*grid-template-columns/g)].map(m => m[1].trim());
    c.push(["no other rule sets the stage list's columns", js(setting) === js([".stg-rows", ".stg-row"]), js(setting)]);
  });

  /* ---------- 2. the sites and the markup ---------- */
  guard("every row of a stage list drawn inside the list, the id first; stageStrip() with long ids, run in a vm", c => {
    const sites = [...PB.matchAll(/<li class="stg-row /g)].map(m => [PB.slice(Math.max(0, m.index - 700), m.index), PB.slice(m.index, PB.indexOf("</li>", m.index))]);
    c.push(["three sites draw a stage list's rows (the implementation stages, the plan and architecture stages, a finished step's visits), each inside <ol class=\"stg-rows\">, the id first", sites.length === 3 && sites.every(([b, l]) => /<ol class="stg-rows">\$\{(?:(?!<\/ol>|<li)[^])*$/.test(b) && /^<li class="stg-row [^<]*><b class="id">/.test(l)), sites.map(([b, l]) => l.slice(0, 60)).join(" | ")]);
    const grab = re => { const m = re.exec(PB); if (!m) throw new Error("the template has no " + re); return m[0]; };
    const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const ctx = vm.createContext({ esc, rich: s => esc(s), codeOnly: s => esc(s), STATES: { "in-progress": { g: "▶", label: "in progress", cls: "accent" } },
      pill: (def, extra, word) => `<span class="verdict-pill ${def.cls}${def.dash ? " dashed" : ""}"><i>${def.g}</i>${esc(word || def.label)}${extra || ""}</span>` });
    [/^const STG_PILL=.*$/m, /^const STG_WORD=.*$/m, /^const stgState=.*$/m, /^const stgCls=.*$/m, /^function stgPill\(x,keys,noun\)\{[^]*?\n(?=const stgList=)/m, /^const stgList=.*$/m, /^const KEY_STG_OPEN=.*$/m, /^const KEY_STG_RUN=.*$/m, /^const KEY_STG_HELD=.*$/m,
      /^function stageStrip\(R,step,keys,held,o\)\{[^]*?<\/ol><\/div>`; \}$/m].forEach(re => vm.runInContext(grab(re).replace(/^const /, "var "), ctx));
    ctx.__a = [{ stages: LONG }, "implementation", new Set(), false, { run: "own" }]; const h = vm.runInContext("stageStrip(...__a)", ctx);
    const rows = [...h.matchAll(/<li class="stg-row [^"]*"[^>]*>([^]*?)<\/li>/g)].map(m => m[1]);
    c.push(["one row per stage, inside the list", rows.length === LONG.length && /<ol class="stg-rows"><li class="stg-row /.test(h), String(rows.length)]);
    c.push(["each row: the id, then the name's Button, then the Pill, then the brief spanning from the name's column", rows.every((r, i) => r.startsWith(`<b class="id">${esc(LONG[i].id)}</b><button type="button" class="stg-open"`) && /<\/button><span class="verdict-pill /.test(r) && /<span class="br">/.test(r)), rows[0]]);
    c.push(["the longest id whole in its own element, never cut", h.includes(`<b class="id">${LONG[4].id}</b>`), ""]);
    ctx.__a = [{ stages: LONG }, "implementation", new Set(), false, { run: "62", compact: true }]; const k = vm.runInContext("stageStrip(...__a)", ctx);
    c.push(["the compact list on a tracking unit's Card: the same row, no brief", (k.match(/<li class="stg-row /g) || []).length === LONG.length && !/class="br"/.test(k) && /<b class="id">corrections<\/b><button/.test(k), ""]);
  });

  /* ---------- 3. the fixture boards, and in a browser no overlap ---------- */
  guard("the fixture boards for a browser check, and no id over its name in a browser", c => {
    const EX = JSON.parse(rd(sk("plan/examples/38-handshake-empty-name/plan.json"))), TRK = JSON.parse(rd(sk("verify/fixtures/tracking.plan.json")));
    const flight = stages => { const x = copy(EX); Object.assign(x, { status: "building", asBuilt: null }); x.rows.forEach(r => { r.asBuilt.state = "pending"; delete r.asBuilt.statements; }); x.milestones = x.milestones.filter(m => m.column !== "built"); if (x.impact) x.impact.basis = "plan";
      x.wip = { ...x.wip, step: "implementation", since: "2026-12-07T03:00:00Z", updated: "2026-12-07T04:00:00Z", event: { name: "implementation-stage", at: "2026-12-07T04:00:00Z" }, current: ["built"], questions: [], research: null, open: [], qa: [], plan: null, waitingOn: null, resume: null, stages }; return x; };
    const SHORT = LONG.map((s, i) => ({ ...s, id: "S" + (i + 1) }));
    const laid = {
      "issue board, long ids (one far longer than its name)": wr(path.join(sc, "issue-long-ids", "dashboard.html"), withData(PB, "plan", JSON.stringify(flight(LONG)))),
      "issue board, short ids": wr(path.join(sc, "issue-short-ids", "dashboard.html"), withData(PB, "plan", JSON.stringify(flight(SHORT)))),
      "tracking board (its units' compact lists)": wr(path.join(sc, "tracking", "dashboard.html"), withData(PB, "plan", JSON.stringify(TRK))) };
    c.push(["the fixture boards are laid", Object.values(laid).every(f => fs.existsSync(f)), Object.entries(laid).map(([w, f]) => `${w}: ${f}`).join(" | ")]);
    const probe = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const over=(a,b)=>{ const r=a.getBoundingClientRect(), s=b.getBoundingClientRect(); return r.width&&s.width&&r.right>s.left+0.5&&r.left<s.right&&r.bottom>s.top&&r.top<s.bottom; };
      const rows=[...document.querySelectorAll(".stg-row")], disc=[...document.querySelectorAll(".stg-s")];
      const bad=rows.filter(r=>{ const i=r.querySelector(":scope>.id"), n=r.querySelector(":scope>.stg-open,:scope>.stg-nm"); return i&&n&&over(i,n); }).length+disc.filter(s=>{ const i=s.querySelector(":scope>.id"), n=s.querySelector(":scope>.nm"); return i&&n&&over(i,n); }).length;
      const W=document.documentElement.clientWidth, sw=document.documentElement.scrollWidth; document.body.dataset.sid=[rows.length+disc.length,bad,sw<=W].join("/"); },900));</script>`;
    Object.entries(laid).forEach(([what, f]) => ["390,900", "1280,900"].forEach(size => {
      const pg = wr(path.join(sc, "browser", size.split(",")[0], path.basename(path.dirname(f)), path.basename(f)), rd(f).replace("</body>", probe + "</body>")), d = dumpDom(pg, "", size, 7000);
      const name = `${what} at ${size.split(",")[0]} px: no id over its name, no horizontal scroll`;
      if (d == null) { c.push([name, false, NEEDS_BROWSER]); return; }
      const got = ((/data-sid="([^"]*)"/.exec(d) || [])[1] || "").split("/");
      c.push([name, +got[0] > 0 && got[1] === "0" && got[2] === "true", got.join("/") || "no probe result"]); }));
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-stage-id-column");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const a = process.argv.slice(2), oi = a.indexOf("--out"), out = path.resolve(oi >= 0 ? a[oi + 1] : SCR.out);
  const NB = "needs a browser: not run (verify-templates.js --browser runs it)";
  let fails = 0, skipped = 0;
  module.exports({ sk, out, targets: [], NEEDS_BROWSER: NB }).forEach(([title, cases]) => { const nr = cases.filter(x => x[2] === NB), runc = cases.filter(x => !nr.includes(x)), bad = runc.filter(x => !x[1]); fails += bad.length; skipped += nr.length;
    console.log(`${bad.length ? "FAILED  " : "checked "} ${title}: ${runc.length - bad.length}/${runc.length} cases${nr.length ? ` · not run without a browser: ${nr.length}` : ""}`); bad.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  if (oi >= 0 || SCR.keep || fails) console.log(`boards under ${path.join(out, "stage-id-column")}`);
  process.exit(fails ? 1 : 0);
}
