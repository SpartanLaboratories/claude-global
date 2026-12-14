// The cases of the plan document views (plan/scripts/plandoc.js and plandoc-render.js; mdcopy.js slot s112), run by verify-templates.js (it
// passes its helpers in), or on its own with no browser: node verify/cases-prp-plan-document.js [--out <dir>]. The rendered copy of an issue
// board's plan.md carries three forms under a row of Tabs: the plain copy (unchanged, its GitHub anchors kept), the annotated plan (a
// margin Card per answered decided statement, in three kinds, at the paragraph its excerpt quotes or at its section) and the redline (the
// plan marked against its latest replaced version: inserted and struck text, formatting kept inside edited blocks, an unchanged-blocks
// Disclosure per run of more than three unchanged blocks, the replaced version's own note left out). A tracking board's copy, another
// document's copy, and a copy with nothing to show stay plain; the plain copy is kept when the views throw; a page over the size limit stays
// plain and says why; every text the forms show is elided of private repositories' names, and with no list of them the copy stays plain;
// the page loads nothing from the network; its ids are unique and prefixed per form; its styles scoped under .pdv; its chrome uses no word
// a term rules out, no internal name and no grade. The fixture is invented: verify/prp/plan-document/issue/. Each group returns
// [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpPlanDocument(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/")));
  const out = X.out || path.join(require("os").tmpdir(), "cases-prp-plan-document");
  const rd = f => fs.readFileSync(f, "utf8"), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const MD = require(sk("plan/scripts/mdcopy.js")), PD = require(sk("plan/scripts/plandoc.js")), R = require(sk("plan/scripts/plandoc-render.js"));
  const PR = require(sk("system/scripts/privaterefs.js")), lib = require(sk("plan/scripts/lib.js"));
  const FX = sk("verify/prp/plan-document/issue"), PLAN = JSON.parse(rd(path.join(FX, "plan.json"))), PMD = rd(path.join(FX, "plan.md"));
  const sc = path.join(out, "prp-plan-document"); fs.mkdirSync(sc, { recursive: true });
  /* a tree with the fixture's issue folder at docs/plans/7-gauge-reset/ (no git work tree: the copies may be written) */
  let trees = 0;
  const tree = (edit) => { const root = path.join(sc, `tree-${++trees}`), dir = path.join(root, "docs", "plans", "7-gauge-reset");
    fs.cpSync(FX, dir, { recursive: true }); const p = JSON.parse(JSON.stringify(PLAN)); if (edit) edit(p, dir); wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); return { root, dir, plan: p }; };
  const copyOf = t => path.join(t.root, "docs", "plans", ".live", "docs", "7-gauge-reset", "plan.html");
  const plainOf = (t, md) => MD.page(((/^#\s+(.+)$/m.exec(md) || [])[1] || "plan.md").replace(/[`*_]/g, ""), "docs/plans/7-gauge-reset/plan.md", t.plan.repo, MD.render(md, u => u));
  const ctxOf = (t, md) => { const m = md == null ? rd(path.join(t.dir, "plan.md")) : md; return { html: plainOf(t, m), md: m, rel: "docs/plans/7-gauge-reset/plan.md", src: path.join(t.dir, "plan.md"), link: u => u, opts: { plan: t.plan, repo: t.plan.repo } }; };
  const between = (h, a, b) => { const i = h.indexOf(a); if (i < 0) return ""; const j = h.indexOf(b, i + a.length); return h.slice(i, j < 0 ? h.length : j); };
  const formOf = (h, f) => between(h, `<div class="pdv pdv-form pdv-${f}" id="pdv-${f}"`, f === "annotated" ? `<div class="pdv pdv-form pdv-redline"` : "\n<footer>");
  const mainOf = h => between(h, "<main", "</main>");

  guard("the plan document views: which copy carries them, and the replaced version marked against", c => {
    const sup = path.join(FX, "superseded"), L = PD.latestReplaced(FX);
    c.push(["the latest replaced plan: by date, then by its number (plan-2026-01-05-2 after plan-2026-01-05 and plan-2026-01-04); another document's replaced version left out", L && L.name === "plan-2026-01-05-2.md" && L.older === 2, js(L && { name: L.name, older: L.older })]);
    const t = tree((p, dir) => { fs.writeFileSync(path.join(dir, "superseded", "plan-3-2026-01-05.md"), "# x\n"); });
    c.push(["plan-<n>-<date>.md counts by its number too (plan-3 after plan-…-2 of the same day)", (PD.latestReplaced(t.dir) || {}).name === "plan-3-2026-01-05.md", js(PD.latestReplaced(t.dir))]);
    const none = tree((p, dir) => fs.readdirSync(path.join(dir, "superseded")).forEach(f => fs.renameSync(path.join(dir, "superseded", f), path.join(dir, f + ".kept"))));
    c.push(["no replaced version: none", PD.latestReplaced(none.dir) === null && PD.latestReplaced(path.join(sc, "nowhere")) === null]);
    c.push(["an issue board's plan.md qualifies; a tracking board's, a unit plan, another document or another folder's plan.md does not",
      PD.qualifies(PLAN, "docs/plans/7-gauge-reset/plan.md") && PD.qualifies({ kind: "issue" }, "docs/plans/x/plan.md") && !PD.qualifies({ ...PLAN, kind: "tracking" }, "docs/plans/7-gauge-reset/plan.md") &&
      !PD.qualifies(PLAN, "docs/plans/7-gauge-reset/plan-unit.md") && !PD.qualifies(PLAN, "docs/plans/7-gauge-reset/architecture.md") && !PD.qualifies(PLAN, "docs/plans/8-other/plan.md") && !PD.qualifies(null, "docs/plans/7-gauge-reset/plan.md")]);
    void sup;
  });

  guard("the plan document views: the copy through copyDocs (every route of the live view), plain anchors kept, written once, the index unchanged", c => {
    const t = tree(), r = MD.copyBoardDocs(t.plan, t.dir), f = copyOf(t), h = fs.existsSync(f) ? rd(f) : "";
    c.push(["copyBoardDocs writes the plan's copy with its forms", r.wrote.includes("7-gauge-reset/plan.html") && /role="tablist"/.test(h), js(r)]);
    const tabs = (between(h, '<div class="pdv pdv-tabs"', "</div>").match(/>([^<]+)<\/button>/g) || []).map(x => x.slice(1, -9));
    c.push(["a row of Tabs: Plan, Annotated plan, Redline; the plain copy chosen first", js(tabs) === js(["Plan", "Annotated plan", "Redline"]) && /id="pdv-tab-plain"[^>]*aria-selected="true"/.test(h) && /id="pdv-annotated"[^>]*hidden/.test(h) && /id="pdv-redline"[^>]*hidden/.test(h), js(tabs)]);
    const slugs = lib.mdHeadings(PMD).map(x => x.slug), main = mainOf(h);
    c.push(["the plain copy keeps every GitHub anchor unprefixed, where the board's references open it", slugs.length > 5 && slugs.every(s => main.includes(`id="${s}"`)) && /<main id="pdv-plain" role="tabpanel"/.test(h), slugs.filter(s => !main.includes(`id="${s}"`)).join(", ")]);
    c.push(["each form holds every heading at its prefixed anchor (pdv-a-, pdv-r-)", slugs.every(s => h.includes(`id="pdv-a-${s}"`) && h.includes(`id="pdv-r-${s}"`)), slugs.filter(s => !h.includes(`id="pdv-a-${s}"`)).join(", ")]);
    const ids = h.match(/\sid="[^"]+"/g) || [], dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    c.push(["every id on the page is unique", !dup.length, [...new Set(dup)].slice(0, 6).join(" ")]);
    const again = MD.copyBoardDocs(t.plan, t.dir);
    c.push(["rendered again from the same files: the same bytes, nothing written", !again.wrote.length, js(again)]);
    const idx = rd(path.join(t.root, "docs", "plans", ".live", "docs", "index.js"));
    c.push(["the index lists the copy alone: no file of the views beside it", /\["docs\/plans\/7-gauge-reset\/plan\.md"\]/.test(idx), idx.trim().split("\n").pop()]);
    const ex = sk("plan/examples/38-handshake-empty-name"), slugsEx = lib.mdHeadings(rd(path.join(ex, "plan.md"))).map(x => x.slug);
    const T2 = path.join(sc, "example"), d2 = path.join(T2, "docs", "plans", "38-handshake-empty-name"); fs.cpSync(ex, d2, { recursive: true });
    const exPlan = JSON.parse(rd(path.join(d2, "plan.json"))); MD.copyBoardDocs(exPlan, d2);
    const he = rd(path.join(T2, "docs", "plans", ".live", "docs", "38-handshake-empty-name", "plan.html"));
    c.push(["the worked example (no replaced version): the annotated plan alone beside the plain copy, every anchor at both", /id="pdv-tab-annotated"/.test(he) && !/id="pdv-tab-redline"/.test(he) && slugsEx.every(s => mainOf(he).includes(`id="${s}"`) && he.includes(`id="pdv-a-${s}"`)), `${slugsEx.length} anchors`]);
    /* embed.js, the command every event's re-render runs (apply-event.js) and board.js --live share copyDocs with: a replaced version laid beside the example */
    const T3 = path.join(sc, "embed"), d3 = path.join(T3, "docs", "plans", "38-handshake-empty-name"); fs.cpSync(ex, d3, { recursive: true });
    const exMd = rd(path.join(d3, "plan.md"));
    wr(path.join(d3, "superseded", "plan-2026-10-18.md"), "> Superseded by [plan.md](../plan.md) on 2026-10-19.\n\n" + exMd.replace("Two internal systems change shape;", "Two internal systems change their shape a little;"));
    wr(path.join(d3, "dashboard.html"), rd(sk("templates/work/dashboard.html")));
    const e = require("child_process").spawnSync(process.execPath, [sk("plan/scripts/embed.js"), d3], { encoding: "utf8", windowsHide: true, timeout: 100000 });
    const h3f = path.join(T3, "docs", "plans", ".live", "docs", "38-handshake-empty-name", "plan.html"), h3 = fs.existsSync(h3f) ? rd(h3f) : "";
    c.push(["embed.js writes the example's copy with both forms; the redline marks the one edited sentence", e.status === 0 && /id="pdv-tab-annotated"/.test(h3) && /id="pdv-tab-redline"/.test(h3) && /Two internal systems change <del>their<\/del> shape <del>a little<\/del>; nothing is added/.test(h3) && /<b>1<\/b> edited/.test(h3), `${e.status} ${(e.stdout || "").split(/\r?\n/).filter(l => /copies|FAIL/.test(l)).join(" | ")} ${(h3.match(/Two internal systems change [^.]*/) || [""])[0].slice(0, 120)}`]);
  });

  guard("the plan document views: the annotated plan's margin Cards", c => {
    const t = tree(), h = PD.planCopy(ctxOf(t)) || "", a = formOf(h, "annotated");
    const cards = a.match(/class="margin-card (good|warning|serious)"/g) || [];
    c.push(["one margin Card per answered decided statement (five), none for the one not answered yet", cards.length === 5, js(cards)]);
    c.push(["built as planned: one folded line (a closed details whose summary is its kind, Row and number)", (a.match(/<details class="margin-card good"><summary><span class="glyph" aria-hidden="true">✓<\/span> <span class="kind">built as planned<\/span> · Reset clears the reading · 1<\/summary>/g) || []).length === 1 && !/<details class="margin-card good" open/.test(a)]);
    c.push(["amended and changed course stand open, with what was built and the decided statement", /<div class="margin-card warning"><p class="card-head"><span class="glyph" aria-hidden="true">\+<\/span> <span class="kind">amended<\/span> · Reset clears the reading · 2<\/p><p class="built">Built in that order/.test(a) &&
      /<div class="margin-card serious"><p class="card-head"><span class="glyph" aria-hidden="true">≠<\/span> <span class="kind">changed course<\/span> · The sample cache goes · 1<\/p><p class="built">The cache stays, emptied at each reset/.test(a) && /<span class="lab">Decided<\/span> The sample cache is removed\./.test(a)]);
    const para = between(a, '<div id="pdv-a-lead-1" class="blk"><div class="txt"><p><strong>Reset clears the reading.</strong>', "</aside>");
    c.push(["a Card stands at the paragraph its excerpt quotes (the first statement, beside the design's first paragraph)", /<details class="margin-card good">/.test(para), para.slice(0, 160)]);
    const list = between(a, '<div class="txt"><ol>', "</aside>");
    c.push(["a statement quoting a list stands beside that list", /margin-card warning/.test(list) && /Reset clears the reading · 2/.test(list)]);
    const sec = between(a, `id="pdv-a-2-design"`, "</aside>");
    c.push(["a statement whose quoted paragraph is not in the plan stands at its section's heading, and says so", /The sample cache goes · 1/.test(sec) && /At its section: the paragraph the board quotes was not found\./.test(sec), sec.slice(0, 200)]);
    const un = between(a, '<div class="unplaced">', '<div class="legend"');
    c.push(["statements pointing at another document or a section this plan lacks are listed under the form's head, each saying why", /Not placed: it points at final-implementation\.md\./.test(un) && /Not placed: its section #9-gone is not in this plan\./.test(un)]);
    c.push(["the Row's departures ride the Card of its first statement built otherwise than decided", /Reset clears the reading · 2<\/p>[\s\S]*?Departures recorded for this Row[\s\S]*?The sampler restarts on its own thread\.<span class="why">Why: The review found a race on restart\. · Stage B/.test(a) && !/Reset clears the reading · 1<\/summary>[^]*?Departures[^]*?Reset clears the reading · 2/.test(a)]);
    c.push(["the figures: 6 statements, 5 answered (2 built as planned, 2 amended, 1 changed course), 1 not answered; 2 at the paragraph, 1 at the section, 2 not placed; 2 of 2 departures", /<b>6<\/b> decided statements: <b>5<\/b> answered \(<b>2<\/b> built as planned, <b>2<\/b> amended, <b>1<\/b> changed course\), <b>1<\/b> not answered yet\. Of the answered, <b>2<\/b> stand at the paragraph the board quotes, <b>1<\/b> at their section only, <b>2<\/b> not placed\. <b>2<\/b> of <b>2<\/b> recorded departures shown\./.test(a), between(a, '<p class="summary">', "</p>")]);
    c.push(["a paragraph with an amended or changed-course Card carries the left mark (flag, its worst kind)", /class="blk flag serious"><div class="txt"><h2 id="pdv-a-2-design"/.test(a) && /class="blk flag warning"><div class="txt"><ol>/.test(a)]);
    c.push(["the contents Panel counts the Cards amended or changed course under each entry", /data-target="pdv-a-2-design"><span class="chev" aria-hidden="true"><\/span><span class="t">2\. Design<\/span><span class="badge" title="2 margin Cards amended or changed course">/.test(a), between(a, 'data-target="pdv-a-2-design"', "</button>")]);
    c.push(["its Legend names the three kinds, the left mark and the count", /class="legend"/.test(a) && /built as planned: one folded line/.test(a) && /amended: built as decided, with changes made in implementation or review/.test(a) && /changed course: the decision itself changed, with its departures/.test(a) && /a paragraph with an amended or changed-course margin Card/.test(a)]);
    const none = tree(p => p.rows.forEach(r => { r.asBuilt = { state: "pending" }; })), hn = PD.planCopy(ctxOf(none)) || "";
    c.push(["no statement answered yet: no annotated plan (the redline alone)", /id="pdv-tab-redline"/.test(hn) && !/id="pdv-tab-annotated"/.test(hn)]);
  });

  guard("the plan document views: the redline against the latest replaced version", c => {
    const t = tree(), h = PD.planCopy(ctxOf(t)) || "", r = formOf(h, "redline");
    c.push(["it names the replaced version it is marked against, the latest of three", /The plan marked against the version it replaced, <a href="superseded\/plan-2026-01-05-2\.md">superseded\/plan-2026-01-05-2\.md<\/a>, the latest of its 3 replaced versions/.test(r), between(r, '<p class="lede">', "</p>")]);
    c.push(["formatting kept inside an edited block: the bold, the code span and the link (its href) stand, the new words inserted", /<p><strong>Reset clears the reading\.<\/strong> <code>Gauge\.reset\(\)<\/code> sets the reading to <strong>zero<\/strong> <ins>and drops the cached sample<\/ins>; see <a href="research\/README\.md#reset">the research<\/a>\.<\/p>/.test(r), between(r, "Reset clears the reading.</strong>", "</p>")]);
    c.push(["an edited sentence: the old word struck, the new inserted, its share of words kept in the margin", /a reader sees <del>an old<\/del> <ins>a stale<\/ins> value\./.test(r) && /edited · \d+% of its words kept/.test(r), between(r, "a reader sees", "</aside>")]);
    c.push(["an inserted block and a struck block, whole, each named in the margin", /<ins class="block"><p><strong>The sample cache goes\.<\/strong>/.test(r) && /<del class="block"><p>The sample cache is kept for the next reading\.<\/p><\/del>[\s\S]{0,80}struck block/.test(r) && /inserted block/.test(r)]);
    c.push(["a list's edited item marked within the list", /<ul class="list-diff">[\s\S]*?Clear the reading <ins>to <code>0<\/code><\/ins>/.test(r), between(r, '<ul class="list-diff">', "</ul>")]);
    c.push(["a table's edited row marked cell by cell", /<tr class="row-edited"><td>A-2<\/td><td><del><code>GaugeCache\.kt<\/code><\/del> <ins><code>GaugeTest\.kt<\/code><\/ins><\/td><\/tr>/.test(r), between(r, "<tbody>", "</tbody>")]);
    c.push(["a code block marked line by line", /<pre class="code-diff"><code>[\s\S]*<del class="line"><span class="mk" aria-hidden="true">-<\/span>    cache\.clear\(\)<\/del>/.test(r)]);
    c.push(["a run of four unchanged blocks folds into an unchanged-blocks Disclosure, labelled \"4 unchanged blocks\"", /<details class="unchanged-disclosure"><summary>4 unchanged blocks<\/summary>/.test(r)]);
    c.push(["the replaced version's own note at its top is left out, and the figures say so", !/Superseded by/.test(r) && /and so is the replaced version's own note at its top/.test(r)]);
    c.push(["the figures count the blocks", /Of the plan's <b>\d+<\/b> blocks, <b>\d+<\/b> are unchanged, <b>[1-9]\d*<\/b> edited, <b>\d+<\/b> rewritten \(under 70% of their words kept\) and <b>1<\/b> inserted; <b>1<\/b> block of the replaced version is struck\./.test(r), between(r, '<p class="summary">', "</p>")]);
    c.push(["struck text carries no id, and a struck heading no anchor", !/<del class="block">[^]*?\sid="/.test(between(r, '<del class="block">', "</del>"))]);
    c.push(["its Legend names inserted text, struck text, the left mark, the unchanged-blocks Disclosure and the count", /<span class="legend-entry"><ins>inserted text<\/ins>: the new wording, blue and underlined<\/span><span class="legend-entry"><del>struck text<\/del>: the wording it replaced, grey and crossed out<\/span>/.test(r) && /an unchanged-blocks Disclosure: a run of unchanged blocks, opened in place/.test(r)]);
    const same = tree((p, dir) => fs.writeFileSync(path.join(dir, "superseded", "plan-2026-01-05-2.md"), PMD)), hs = formOf(PD.planCopy(ctxOf(same)) || "", "redline");
    c.push(["a replaced version that equals the plan: no block changed, said so", /No block changed: the plan's <b>\d+<\/b> blocks stand as they did\./.test(hs)]);
    const W = R.wordDiff("one **two three** `four five` [six](a.md) seven", "one **two three** `four five` [six](b.md) eight", u => u);
    c.push(["wordDiff: a bold run across words stays bold, a code span with a space stays whole, a link's target is left out of the marking", /^one <strong>two three<\/strong> <code>four five<\/code> <a href="b\.md">six<\/a> <del>seven<\/del> <ins>eight<\/ins>$/.test(W.html), W.html]);
    c.push(["too large to mark word by word: the old struck whole and the new inserted whole, never a failure", (() => { const big = Array.from({ length: 2100 }, (x, i) => "w" + i).join(" "), d = R.wordDiff(big, big + " more", u => u); return /^<del>/.test(d.html) && /<\/del> <ins>/.test(d.html); })()]);
  });

  guard("the plan document views: kept plain, and why", c => {
    const t = tree();
    const track = tree(p => { p.kind = "tracking"; }); MD.copyBoardDocs(track.plan, track.dir);
    const ht = rd(copyOf(track));
    c.push(["a tracking board's plan copy stays plain (the views wait for tracking boards)", !/pdv/.test(ht) && /<main>\n/.test(ht)]);
    const bare = tree((p, dir) => { p.rows.forEach(r => { r.asBuilt = { state: "pending" }; }); fs.readdirSync(path.join(dir, "superseded")).forEach(f => fs.renameSync(path.join(dir, "superseded", f), path.join(dir, f + ".kept"))); });
    c.push(["nothing to show (no answer, no replaced version): planCopy returns null and the copy stays plain", PD.planCopy(ctxOf(bare)) === null]);
    const key = require.resolve(sk("plan/scripts/plandoc.js")), real = require.cache[key].exports.planCopy;
    const thr = tree();
    require.cache[key].exports.planCopy = () => { throw new Error("a defect in the views"); };
    let r1; try { r1 = MD.copyBoardDocs(thr.plan, thr.dir); } finally { require.cache[key].exports.planCopy = real; }
    const hp = fs.existsSync(copyOf(thr)) ? rd(copyOf(thr)) : "";
    c.push(["the views throwing: the plain copy is written as before, and nothing else fails", r1 && r1.wrote.includes("7-gauge-reset/plan.html") && !/pdv/.test(hp) && /<main>\n/.test(hp) && lib.mdHeadings(PMD).every(x => hp.includes(`id="${x.slug}"`)), js(r1)]);
    const limit = PD.PAGE_LIMIT; let hl;
    try { PD.PAGE_LIMIT = 2000; hl = PD.planCopy(ctxOf(t)); } finally { PD.PAGE_LIMIT = limit; }
    c.push(["over the page size limit: the plain copy, its bar saying the forms are not drawn, the size and the limit", typeof hl === "string" && !/role="tablist"/.test(hl) && /the annotated plan and the redline are not drawn: with them this page would be [\d.]+ MB, over its limit of 0\.00 MB\./.test(hl), (hl || "").match(/pdv-size">[^<]*/) ? hl.match(/pdv-size">[^<]*/)[0] : String(hl)]);
    const sz = Buffer.byteLength(PD.planCopy(ctxOf(t)) || "");
    c.push(["the limit stands at 4 MB, and the fixture's page is well under it", PD.PAGE_LIMIT === 4 * 1024 * 1024 && sz > 0 && sz < PD.PAGE_LIMIT, `${sz} bytes`]);
    const oddPage = ctxOf(t); oddPage.html = oddPage.html.replace("\n<main>\n", "\n<main class=\"x\">\n");
    c.push(["a page not in the shape the views expect: null, the plain copy kept", PD.planCopy(oddPage) === null]);
  });

  guard("the plan document views: private repositories, the network, the page's shape", c => {
    const t = tree(), h = PD.planCopy(ctxOf(t)) || "", forms = formOf(h, "annotated") + formOf(h, "redline");
    const P = PR.privatesOf(), found = PR.privateRefs(forms.replace(/<[^>]+>/g, " "), P);
    c.push(["every text the forms show is elided of a private repository's name (the plan, the replaced version, the board's statements)", !found.length && /repository; … is not touched, and neither is …\./.test(forms) && /as … drops them/.test(forms), found.join(", ")]);
    const KEYS = ["DASHBOARDS_PRIVATES", "DASHBOARDS_GH", "DASHBOARDS_PRIVATES_CACHE", "DASHBOARDS_VERIFY"], keep = KEYS.map(k => process.env[k]); let hn;
    try { KEYS.forEach(k => delete process.env[k]); process.env.DASHBOARDS_VERIFY = "1"; PR.forget(); hn = PD.planCopy(ctxOf(t)); }
    finally { KEYS.forEach((k, i) => { if (keep[i] === undefined) delete process.env[k]; else process.env[k] = keep[i]; }); PR.forget(); }
    c.push(["with no list of private repositories to be had: null, the plain copy kept (no network read under the verification)", hn === null, String(hn).slice(0, 60)]);
    const loads = h.match(/<script\b[^>]*\bsrc=|<link\b|@import|url\(\s*["']?https?:|<img\b[^>]*src="https?:|<iframe\b/gi) || [];
    c.push(["the page loads nothing: no script, stylesheet, font, image or frame from anywhere", !loads.length, loads.join(" ")]);
    const src = rd(sk("plan/scripts/plandoc.js")) + rd(sk("plan/scripts/plandoc-render.js"));
    c.push(["the views' scripts start no process and open no connection", !/require\(\s*["'](?:child_process|http|https|net|tls|dgram|dns)["']\s*\)|\bfetch\(|XMLHttpRequest|spawnSync|execSync/.test(src)]);
    let compiled = true, why = ""; try { new vm.Script(PD.JS); } catch (e) { compiled = false; why = e.message; }
    c.push(["its script compiles", compiled, why]);
    const sels = PD.CSS.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").split("}").map(x => x.split("{")[0].trim()).filter(Boolean);
    const loose = sels.filter(s => s.split(",").some(x => !/(^|\s)\.pdv(\b|\.|\s|:)|^:root(?::not\(\[data-theme="light"\]\))?(\[data-theme="dark"\])? \.pdv\b/.test(x.trim())));
    c.push(["every style is scoped under .pdv", !loose.length, loose.slice(0, 5).join(" | ")]);
    c.push(["its colours are tokens, light first, then the two dark blocks; inserted text blue, struck text neutral grey and crossed out", /^[^{]*\.pdv\{--pdv-ins:#1546c4;--pdv-ins-bg:#e8eefc;--pdv-del:#5f6670;--pdv-del-bg:#eceef1;/m.test(PD.CSS) && /@media \(prefers-color-scheme:dark\)\{:root:not\(\[data-theme="light"\]\) \.pdv\{--pdv-ins:/.test(PD.CSS) && /:root\[data-theme="dark"\] \.pdv\{--pdv-ins:/.test(PD.CSS) &&
      /\.pdv ins\{color:var\(--pdv-ins\)/.test(PD.CSS) && /\.pdv del\{color:var\(--pdv-del\);background:var\(--pdv-del-bg\);text-decoration:line-through/.test(PD.CSS)]);
    c.push(["inserted and struck text announced to screen readers (generated text clipped out of sight); the Legend's own samples silent", /\.pdv ins::before\{content:" \[inserted text: "\}/.test(PD.CSS) && /\.pdv del::before\{content:" \[struck text: "\}/.test(PD.CSS) && /clip-path:inset\(50%\)/.test(PD.CSS) && /\.pdv \.legend ins::before[^{]*\{content:none\}/.test(PD.CSS)]);
    c.push(["the document's own strike-through is no struck text (<s>, not <del>, in the forms' unchanged blocks)", R.annotated({ md: "# T\n\n## A\n\nOne ~~two~~ three.\n", plan: { rows: [{ name: "R", verdict: { statements: [{ text: "x", ref: "plan.md#a" }] }, asBuilt: { statements: [{ text: "y", state: "as-planned" }] } }] }, docName: "plan.md", link: u => u }).html.includes("One <s>two</s> three.")]);
    c.push(["phone width: the margin goes under its paragraph below 1180 px, the contents Panel above the document below 900 px; no fixed width wider than a phone", /@media \(max-width:1180px\)\{\.pdv \.blk\{grid-template-columns:minmax\(0,1fr\)\}/.test(PD.CSS) && /@media \(max-width:900px\)\{\.pdv \.desk\{grid-template-columns:minmax\(0,1fr\)\}/.test(PD.CSS) && !/min-width:\s*(?:[5-9]\d\d|\d{4,})px/.test(PD.CSS)]);
    c.push(["the contents Disclosures open independently: the script toggles only the entry clicked, and nothing opens by itself on scroll", /b\.setAttribute\("aria-expanded",String\(!open\)\)/.test(PD.JS) && !/openOnly|forEach\(function\(x\)\{ ?setOpen/.test(PD.JS) && /nothing opens by itself/.test(PD.JS)]);
  });

  guard("the plan document views: their own words", c => {
    const t = tree(), h = PD.planCopy(ctxOf(t)) || "";
    /* the views' own text: the page less the document's blocks (the plan's text is that document's) and the board's quoted texts */
    const chrome = (formOf(h, "annotated") + formOf(h, "redline") + between(h, '<div class="pdv pdv-tabs"', "\n<main"))
      .replace(/<div class="txt">[\s\S]*?<\/div>(?=<aside|<\/div>)/g, " ").replace(/<p class="(built|decided)">[\s\S]*?<\/p>/g, " ").replace(/<div class="departures">[\s\S]*?<\/div>/g, " ").replace(/<nav class="contents-panel"[\s\S]*?<\/nav>/g, m => m.replace(/<span class="t">[^<]*<\/span>/g, " "));
    const TR = require(sk("system/scripts/termrefs.js")), G = TR.loadGlossary();
    if (!G) { c.push(["the glossary is found (SPARTAN_ORG_POLICIES, SPARTAN_CHECKOUT_SPARTANUI)", false, TR.notFound(TR.glossaryFiles()).join(" ")]); return; }
    const text = TR.shownText(chrome), T = TR.termRefs(text, G);
    c.push(["no word a term rules out (Diff, Comparison, Removed, Sidebar, TOC, Margin note, Annotation, Hunk, …) in the views' own text", !T.banned.length, js(T.banned)]);
    const words = text.toLowerCase();
    c.push(["the decided names stand: annotated plan, redline, contents Panel, margin Card, inserted and struck text, unchanged-blocks Disclosure", /annotated plan/.test(words) && /redline/.test(words) && /contents panel/.test(words) && /margin card/.test(words) && /inserted text/.test(words) && /struck text/.test(words) && /unchanged-blocks disclosure/.test(words) && /unchanged blocks/.test(words)]);
    c.push(["none of the ruled-out wordings in lower case either: added, removed, diff, comparison, annotation, margin note", !/\b(added|removed|diff|comparison|annotations?|margin notes?|hunk|sidebar)\b/.test(words.replace(/list-diff|code-diff/g, "")), (words.match(/\b(added|removed|diff|comparison|annotations?|margin notes?|hunk|sidebar)\b/g) || []).join(", ")]);
    const cls = TR.classRefs(h.replace(/<main[\s\S]*?<\/main>/, ""), G);
    c.push(["every class that names an element's kind carries its type word (contents-panel, contents-disclosure, margin-card, unchanged-disclosure, legend, tab, badge)", !cls.length && ["contents-panel", "contents-disclosure", "margin-card", "unchanged-disclosure", "legend", "tab", "badge"].every(k => new RegExp(`class="(?:[^"]* )?${k}(?: [^"]*)?"`).test(h)), js(cls)]);
    const NR = require(sk("system/scripts/namerefs.js")), LR = require(sk("system/scripts/levelrefs.js"));
    const own = TR.shownText(chrome) + "\n" + TR.shownText(`<p>${PD.JS.replace(/[{}();=<>"']/g, " ")}</p>`);
    const names = [...NR.nameRefs(own), ...NR.waitRefs(own)], levels = LR.levelRefs(own);
    c.push(["no internal name and no grade in the views' own text or script", !names.length && !levels.length, js({ names, levels })]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js), removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-plan-document");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
