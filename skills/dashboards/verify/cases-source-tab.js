// The Source Tab (plan/RULES.md §1, "The Source Tab", and "The plan document views" for the widths): on an issue board its plan's
// forms, Plan, Annotated plan and Redline, each a sub-Tab, then its data view, Data; the forms rendered at every embed into the plandoc
// block (plan/scripts/sourceviews.js), elided of private repository names, committed with the board; and the plan copies and their views
// drawn at twice their former measure.
// Run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-source-tab.js [--out <dir>].
// 1. sourceviews.js viewsBlock(): an issue board in flight its three forms, a tracking board none, a closed board kept, no plan.md none,
//    no list of private repositories none with its note, a private name elided, "<" escaped, the size limit keeping the plain form.
// 2. embed.js and apply-event.js write the block; check.js passes the board and fails or warns on a block out of form; the board is
//    still the verified template plus its data (deviation.js); splice keeps the block.
// 3. The template: the block, the forms' CSS verbatim from plandoc.js, the Tab's parts, its sub-Tabs' labels, the remembered form, the
//    links to plan.md, the whole width, the deep links; the scripts compile.
// 4. The widths: plandoc.js's 132ch reading column and its 1960 px measure; mdcopy.js's plan copies at 1960 px, the others at 980 px.
// 5. In a browser (verify-templates.js --browser): the board's sub-Tabs, the remembered form, a link to plan.md opening the Tab at its
//    section, the plan form about twice its former width at 1920 px, the annotated plan's column twice 66ch, and no horizontal scroll at
//    390 px; the plan copy the same.
// Each group returns [title, cases], a case [name, ok, detail]. The boards it lays are kept under <out>/source-tab/.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), vm = require("vm");

module.exports = function casesSourceTab(X) {
  const { sk, out, targets } = X, dumpDom = X.dumpDom || (() => null);
  const NEEDS_BROWSER = X.NEEDS_BROWSER || "needs a browser: not run (verify-templates.js --browser runs it)";
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const tp = name => ((targets || []).find(t => t.name === name) || {}).path || sk(name);
  const PB = rd(tp("templates/work/dashboard.html"));
  const SV = require(sk("plan/scripts/sourceviews.js")), PD = require(sk("plan/scripts/plandoc.js")), MD = require(sk("plan/scripts/mdcopy.js"));
  const DV = require(sk("system/scripts/deviation.js")), SPLICE = sk("system/scripts/splice.js");
  const APPLY = sk("plan/scripts/apply-event.js"), EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const sc = path.join(out, "source-tab"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a, e) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env: e || env });
  const said = a => (a.stdout || "") + (a.stderr || "");
  const withData = X.withData || ((html, id, json) => { const m = new RegExp(`<script type="application/json" id="${id}">[\\s\\S]*?</script>`).exec(html); return m ? html.replace(m[0], () => `<script type="application/json" id="${id}">\n${json}\n</script>`) : html; });
  const blockOf = (html, id) => { const m = new RegExp(`<script type="application/json" id="${id}">\\n?([\\s\\S]*?)\\n?</script>`).exec(html); return m ? m[1] : null; };
  const groups = [], guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  /* the plan document fixture (a plan.md with its replaced versions and decided statements) laid at docs/plans/7-gauge-reset/, in flight */
  const FX = sk("verify/prp/plan-document/issue"), FXP = JSON.parse(rd(path.join(FX, "plan.json")));
  /* in flight at its branch step, the plan accepted; the fixture's plan.json names a private repository on purpose (its own cases): here
     the name is a public one, so the board is written, while plan.md keeps it, so the forms are seen elided */
  const inFlight = p => { const x = JSON.parse(JSON.stringify(p).split("acme/VaultKeeper").join("acme/widgets")); x.status = "building";
    x.wip = { step: "branch", since: "2026-12-08T09:00:00Z", updated: "2026-12-08T09:00:00Z", event: { name: "plan-accepted", at: "2026-12-08T09:00:00Z" }, current: [], questions: [], research: null, open: [], qa: [], plan: null, waitingOn: null, resume: null,
      history: { sizing: [{ since: null, ended: "2026-12-08T08:00:00Z", endedBy: "sized", to: "plan" }] } }; return x; };
  let trees = 0;
  const tree = (edit, plan) => { const root = path.join(sc, `tree-${++trees}`), dir = path.join(root, "docs", "plans", "7-gauge-reset");
    fs.cpSync(FX, dir, { recursive: true }); fs.mkdirSync(path.join(root, ".git"), { recursive: true });
    const p = plan ? copy(plan) : inFlight(FXP); if (edit) edit(p, dir); wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); return { root, dir, plan: p }; };
  /* the worked example (a board every check passes), laid in flight at its branch step as verify/cases-wip-stages.js lays it */
  const EXD = sk("plan/examples/38-handshake-empty-name"), EX = JSON.parse(rd(path.join(EXD, "plan.json")));
  const STEPS = ["sizing", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
  const exFlight = () => { const x = copy(EX); Object.assign(x, { status: "building", asBuilt: null }); x.rows.forEach(r => { r.asBuilt.state = "pending"; delete r.asBuilt.statements; }); x.milestones = x.milestones.filter(m => m.column !== "built"); if (x.impact) x.impact.basis = "plan";
    x.wip = { ...x.wip, questions: [], research: null, open: [], qa: [], plan: null, waitingOn: null, resume: null, steps: STEPS.slice(), step: "branch", since: "2026-12-08T09:00:00Z", updated: "2026-12-08T09:00:00Z", event: { name: "plan-accepted", at: "2026-12-08T09:00:00Z" }, current: [], history: { sizing: [{ since: null, ended: "2026-12-08T08:00:00Z", endedBy: "sized", to: "plan" }] } }; return x; };
  const ex = edit => { const root = path.join(sc, `tree-${++trees}`), p = exFlight(); if (edit) edit(p); const dir = path.join(root, ...p.folder.split("/"));
    fs.readdirSync(EXD).filter(x => /\.md$/.test(x) || x === "research").forEach(x => fs.cpSync(path.join(EXD, x), path.join(dir, x), { recursive: true }));
    fs.mkdirSync(path.join(root, ".git"), { recursive: true }); wr(path.join(dir, "plan.json"), JSON.stringify(p, null, 2) + "\n"); return { root, dir, plan: p }; };
  const board = t => { wr(path.join(t.dir, "dashboard.html"), PB); const e = run(EMBED, [t.dir]); return { e, html: rd(path.join(t.dir, "dashboard.html")) }; };
  const parsed = text => { try { return JSON.parse(text); } catch (e) { return null; } };

  /* ---------- 1. viewsBlock() ---------- */
  guard("sourceviews.js viewsBlock(): the forms of an issue board in flight; none on a tracking board, with no plan.md or no private list; a closed board kept", c => {
    const t = tree(), V = SV.viewsBlock(t.plan, t.dir, null), B = parsed(V.text), F = (B && B.forms) || [];
    c.push(["an issue board in flight: Plan, Annotated plan and Redline, in that order, each a string of HTML; the block names plan.md", !!B && B.v === 1 && B.doc === "plan.md" && js(F.map(f => [f.form, f.label])) === js([["plain", "Plan"], ["annotated", "Annotated plan"], ["redline", "Redline"]]) && F.every(f => typeof f.html === "string" && f.html.length > 200) && V.note === null, js([B && Object.keys(B), F.map(f => [f.form, f.label, (f.html || "").length]), V.note])]);
    const plain = (F[0] || {}).html || "", ids = [...plain.matchAll(/<h[1-6] id="([^"]*)"/g)].map(m => m[1]), hrefs = [...plain.matchAll(/<a [^>]*href="#([^"]*)"/g)].map(m => m[1]);
    c.push(["the Plan form: its own panel, hidden until shown, labelled by its sub-Tab; every heading id and every link to one prefixed pdv-p-", /^<div class="pdv pdv-form pdv-plain" id="pdv-plain" role="tabpanel" aria-labelledby="pdv-tab-plain" tabindex="-1" hidden><div class="paper pdv-doc">/.test(plain) && ids.length > 2 && ids.every(i => i.startsWith(SV.PLAIN_PREFIX)) && hrefs.every(h => h.startsWith(SV.PLAIN_PREFIX)), js([plain.slice(0, 160), ids.slice(0, 4), hrefs.slice(0, 4)])]);
    c.push(["the annotated plan and the redline: plandoc.js's own panels", /id="pdv-annotated"/.test((F[1] || {}).html || "") && /id="pdv-redline"/.test((F[2] || {}).html || ""), js(F.slice(1).map(f => (f.html || "").slice(0, 120)))]);
    c.push(["no \"<\" stands in the block's text: each written as its escape, read back unchanged", !/</.test(V.text) && /\\u003c/.test(V.text) && /^<div /.test(plain), V.text.slice(0, 120)]);
    c.push(["the same folder gives the same block (an embed changes nothing it need not)", SV.viewsBlock(t.plan, t.dir, V.text).text === V.text, ""]);
    const trk = SV.viewsBlock({ ...t.plan, kind: "tracking" }, t.dir, null);
    c.push(["a tracking board carries no forms: its decision document is its architecture", trk.text === SV.EMPTY && trk.note === null, js(trk)]);
    const bare = tree((p, dir) => fs.rmSync(path.join(dir, "plan.md"))), nb = SV.viewsBlock(bare.plan, bare.dir, null);
    c.push(["an issue board with no plan.md carries none, and says nothing", nb.text === SV.EMPTY && nb.note === null, js(nb)]);
    const closed = copy(t.plan); closed.status = "built"; const kept = SV.viewsBlock(closed, t.dir, V.text), keptNone = SV.viewsBlock(closed, t.dir, null), landed = SV.viewsBlock({ ...t.plan, wip: { ...t.plan.wip, step: "landed" } }, t.dir, "{\"v\":1,\"forms\":[]}");
    c.push(["a closed board is not brought up: the block it holds is kept, none kept as none, and nothing said", kept.text === V.text && keptNone.text === SV.EMPTY && landed.text === "{\"v\":1,\"forms\":[]}" && kept.note === null, js([kept.text === V.text, keptNone, landed.text])]);
    const noList = run(path.join(sc, "no-list.js"), [], (() => { wr(path.join(sc, "no-list.js"), `const SV=require(${js(sk("plan/scripts/sourceviews.js"))});process.stdout.write(JSON.stringify(SV.viewsBlock(require(${js(path.join(t.dir, "plan.json"))}),${js(t.dir)},null)));`);
      const e = { ...env, DASHBOARDS_VERIFY: "1" }; delete e.DASHBOARDS_PRIVATES; delete e.DASHBOARDS_GH; return e; })()), NL = parsed(noList.stdout) || {};
    c.push(["with no list of private repositories to be read, no form is carried and the note says why", NL.text === SV.EMPTY && /no list of private repositories could be read/.test(NL.note || ""), js([NL, noList.stderr.slice(0, 200)])]);
  });

  guard("sourceviews.js viewsBlock(): a private repository's name elided from every form; the size limit keeps the Plan form alone", c => {
    const t = tree((p, dir) => fs.appendFileSync(path.join(dir, "plan.md"), "\n\n## Private reference\n\nThe fix follows acme/hidden-ledger#4 and [its notes](https://github.com/acme/hidden-ledger/issues/4).\n"));
    const V = SV.viewsBlock(t.plan, t.dir, null), B = parsed(V.text) || {};
    c.push(["the plan names a private repository: no form names it", (B.forms || []).length === 3 && !/hidden-ledger/i.test(V.text) && /Private reference/.test(V.text), js((B.forms || []).map(f => f.form))]);
    const full = Buffer.byteLength(V.text, "utf8"), lim = SV.viewsBlock(t.plan, t.dir, null, full - 1), L = parsed(lim.text) || {};
    c.push(["above the limit: the Plan form alone, the note in the block and returned", js((L.forms || []).map(f => f.form)) === js(["plain"]) && /not carried/.test(L.note || "") && L.note === lim.note, js([(L.forms || []).map(f => f.form), lim.note])]);
    c.push(["the limit is 6 MB unless given", SV.BLOCK_LIMIT === 6 * 1024 * 1024 && SV.viewsBlock(t.plan, t.dir, null).text === V.text, String(SV.BLOCK_LIMIT)]);
  });

  /* ---------- 2. the scripts that write and check the block ---------- */
  guard("embed.js and apply-event.js write the block; the board is still the verified template plus its data; splice keeps it", c => {
    const t = tree(), b = board(t), blk = blockOf(b.html, "plandoc"), want = SV.viewsBlock(t.plan, t.dir, null).text;
    c.push(["embed.js writes the forms into the plandoc block", b.e.status === 0 && blk === want && /"form":"redline"/.test(blk || ""), js([b.e.status, said(b.e).slice(-300), (blk || "").slice(0, 80)])]);
    const ol = tree(); wr(path.join(ol.dir, "dashboard.html"), PB.replace(/\n<!-- The plan's forms of the Source Tab[^\n]*\n<script type="application\/json" id="plandoc">[\s\S]*?<\/script>/, "")); const oe = run(EMBED, [ol.dir]), oh = rd(path.join(ol.dir, "dashboard.html"));
    c.push(["a board on a template from before the Tab, embedded, is given no block (it catches up at a re-render)", oe.status === 0 && blockOf(oh, "plandoc") == null && parsed(blockOf(oh, "plan")) != null, js([oe.status, said(oe).slice(-200)])]);
    c.push(["the plan block is written as before", parsed(blockOf(b.html, "plan")) && parsed(blockOf(b.html, "plan")).issue === t.plan.issue, ""]);
    const emptied = DV.emptyData(b.html, "plan-board"), tplEmpty = DV.emptyData(PB, "plan-board");
    c.push(["deviation.js empties both blocks: the board is the template plus its data", emptied === tplEmpty && blockOf(emptied, "plandoc") === "{}", js([blockOf(emptied, "plandoc"), emptied.length, tplEmpty.length])]);
    const d = DV.deviation(path.join(t.dir, "dashboard.html"));
    c.push(["deviation() finds the embedded board no different from its template outside its data", d.kind === "plan-board" && !d.differs.length, js(d.differs)]);
    /* a section added to plan.md after the embed, with the stage table the branch cut copies (so the event applies on the fast path) */
    const TABLE = "\n\n## A section added later\n\n### S1 — The gauge\n\nText.\n\n| id | name | brief | kind | steps |\n|----|------|-------|------|-------|\n| S1 | The gauge | the gauge reset | work | - |\n";
    const e = ex(); board(e); wr(path.join(e.dir, "plan.md"), rd(path.join(e.dir, "plan.md")) + TABLE);
    const rq = wr(path.join(sc, "req-1.json"), js({ v: 1, action: "plan-board", github: e.plan.repo, issue: e.plan.issue, event: "branch-cut", folder: e.plan.folder, facts: { branch: "feat/x", stages: [{ id: "S1", name: "The gauge", rows: [e.plan.rows[0].id] }] } }));
    const a = run(APPLY, ["--event", rq, "--worktree", e.root, "--no-gh", "--no-live", "--at", "2026-12-08T10:00:00Z", "--json"]), h2 = rd(path.join(e.dir, "dashboard.html"));
    c.push(["apply-event.js re-renders the board with the forms its plan.md gives now", a.status === 0 && /A section added later/.test(blockOf(h2, "plandoc") || "") && blockOf(h2, "plandoc") === SV.viewsBlock(JSON.parse(rd(path.join(e.dir, "plan.json"))), e.dir, null).text, js([a.status, said(a).slice(-300)])]);
    c.push(["the plan board's data blocks: plan, then plandoc", DV.TEMPLATES["plan-board"].block === "plan" && js(DV.TEMPLATES["plan-board"].also) === js(["plandoc"]), js(DV.TEMPLATES["plan-board"])]);
    const sp = wr(path.join(sc, "splice", "kept", "dashboard.html"), h2), s1 = run(SPLICE, [sp, "--json"]);
    c.push(["splice.js keeps a board's forms as they are", s1.status === 0 && blockOf(rd(sp), "plandoc") === blockOf(h2, "plandoc"), js([s1.status, said(s1).slice(-300)])]);
    /* a board from before the Tab: the last recorded version of the template with no plandoc block (verify/history/), its plan block filled */
    const hist = ((JSON.parse(rd(sk("verify/verified.json"))).templates["templates/work/dashboard.html"] || {}).history || []).map(x => sk("verify/history/" + x.file)).filter(f => fs.existsSync(f) && !/id="plandoc"/.test(rd(f))).pop();
    if (!hist) { c.push(["a board from before the Tab, spliced: a recorded template version from before the Tab is found (verify/history/)", false, "none"]); return; }
    const old = wr(path.join(sc, "splice", "old", "dashboard.html"), withData(rd(hist), "plan", blockOf(h2, "plan"))), s2 = run(SPLICE, [old, "--json"]);
    c.push(["a board from before the Tab, spliced, takes the block empty, its plan block kept", blockOf(h2, "plandoc") != null && s2.status === 0 && blockOf(rd(old), "plandoc") === "{}" && blockOf(rd(old), "plan") === blockOf(h2, "plan"), js([path.basename(hist), s2.status, said(s2).slice(-300), blockOf(rd(old), "plandoc")])]);
  });

  guard("check.js: the board passes with its forms; a block out of form fails, a private name fails, an internal name and stale forms warn", c => {
    const t = ex(), b = board(t), lines = a => said(a).split(/\r?\n/), pf = a => lines(a).filter(l => /PLAN FORMS|plan forms|its plan's forms/.test(l));
    const k = run(CHECK, [t.dir, "--auto"]), fails = lines(k).filter(l => /FAIL/.test(l) && !/browser: NOT RUN|^FAIL:? *\d+ problem/.test(l));
    c.push(["check.js --auto passes the board in flight, reporting its forms naming no private repository", b.e.status === 0 && !fails.length && pf(k).some(l => /plan forms: Plan(, Annotated plan)?, naming no private repository/.test(l)), [...fails.slice(0, 4), ...pf(k)].join(" | ")]);
    let last = null;
    const variant = (name, block, edit) => { const u = last = ex(edit); board(u); const f = path.join(u.dir, "dashboard.html"); if (block != null) wr(f, withData(rd(f), "plandoc", block)); return pf(run(CHECK, [u.dir])); };
    const bad = variant("bad", "{not json");
    c.push(["a block that does not parse fails", bad.some(l => /^FAIL.*PLAN FORMS: the plandoc block does not parse/.test(l)), bad.join(" | ")]);
    const arr = variant("arr", "[]");
    c.push(["a block that is not an object fails", arr.some(l => /^FAIL.*PLAN FORMS: the plandoc block is not an object/.test(l)), arr.join(" | ")]);
    const odd = variant("odd", js({ v: 1, forms: [{ form: "summary", label: "S", html: "<p>x</p>" }] }));
    c.push(["a form that is none of the three fails", odd.some(l => /^FAIL.*PLAN FORMS: the plandoc block's forms are not each/.test(l)), odd.join(" | ")]);
    const trk = variant("trk", js({ v: 1, forms: [{ form: "plain", label: "Plan", html: "<p>x</p>" }] }), p => { p.kind = "tracking"; });
    c.push(["forms on a tracking board fail", trk.some(l => /^FAIL.*PLAN FORMS: a tracking board carries no plan forms/.test(l)), trk.join(" | ")]);
    const prv = variant("prv", js({ v: 1, forms: [{ form: "plain", label: "Plan", html: "<p>see acme/hidden-ledger#4</p>" }] }));
    c.push(["a form that names a private repository fails", prv.some(l => /^FAIL.*its plan's forms/.test(l)), prv.join(" | ")]);
    const nm = variant("nm", js({ v: 1, forms: [{ form: "plain", label: "Plan", html: "<p>The admin team commits it.</p>" }] }), p => { p.status = "built"; });
    c.push(["a form that names an internal name warns, naming plan.md to correct", nm.some(l => /^warn.*INTERNAL NAME: its plan's forms.*correct plan\.md/.test(l)) && !nm.some(l => /^FAIL/.test(l)), nm.join(" | ")]);
    const st = variant("st", null, null); const st2 = (() => { const u = last.dir; wr(path.join(u, "plan.md"), rd(path.join(u, "plan.md")) + "\n\nA line added after the embed.\n"); return pf(run(CHECK, [u])); })();
    c.push(["a board in flight whose plan.md changed since its embed warns: re-embed", !st.some(l => /STALE/.test(l)) && st2.some(l => /^warn.*PLAN FORMS STALE/.test(l)), st2.join(" | ")]);
    const cl = variant("cl", js({ v: 1, doc: "plan.md", forms: [{ form: "plain", label: "Plan", html: "<p>as it closed</p>" }] }), p => { p.status = "built"; });
    c.push(["a closed board's forms are never called stale", !cl.some(l => /STALE|^FAIL/.test(l)), cl.join(" | ")]);
    const none = variant("none", "{}");
    c.push(["an empty block (no forms) is no failure", !none.some(l => /^FAIL/.test(l)), none.join(" | ")]);
  });

  /* ---------- 3. the template ---------- */
  guard("the template: the plandoc block, the forms' CSS verbatim, the Tab's parts and sub-Tab labels, the remembered form, the links to plan.md, the deep links", c => {
    c.push(["the plandoc block stands after the plan block, empty", blockOf(PB, "plandoc") === "{}" && PB.indexOf('id="plandoc"') > PB.indexOf('id="plan"'), ""]);
    const m = /\/\* \[plandoc-css\] \*\/\n([\s\S]*?)\n\/\* \[\/plandoc-css\] \*\//.exec(PB);
    c.push(["the forms' CSS stands between its markers, verbatim plandoc.js's", !!m && m[1].trim() === String(PD.CSS).replace(/\r\n/g, "\n").trim(), m ? `${m[1].length} vs ${PD.CSS.length}` : "no markers"]);
    const sec = (/<section class="view" role="tabpanel" id="p-source"[\s\S]*?<\/section>/.exec(PB) || [""])[0];
    c.push(["the Tab holds its sub-Tab row, the forms with their lede and Key, and the data view with plan.json as before", ['id="source-tabs"', 'role="tablist"', 'id="source-forms"', 'id="source-forms-lede"', 'id="source-forms-body"', 'id="source-forms-key"', 'id="p-source-data"', "<h2>plan.json", 'id="source-view"', 'id="source-key"', 'id="source-note"'].every(s => sec.includes(s)), sec.slice(0, 300)]);
    const S = (PB.match(/<script>[\s\S]*?<\/script>/g) || []).map(s => s.slice(8, -9));
    c.push(["the board's scripts compile", S.length > 0 && S.every(s => { try { new vm.Script(s); return true; } catch (e) { return false; } }), String(S.length)]);
    const all = S.join("\n");
    c.push(["the sub-Tabs: each form's label from the block, then Data; ids pdv-tab-<form> and t-source-data", /id="pdv-tab-\$\{esc\(f\.form\)\}"/.test(all) && /id="t-source-data" data-form="data"[^`]*>Data<\/button>/.test(all), ""]);
    c.push(["the labels the forms carry are Plan, Annotated plan and Redline (the words the vocabulary gives)", /label: "Plan"/.test(rd(sk("plan/scripts/sourceviews.js"))) && /Annotated plan/.test(rd(sk("plan/scripts/plandoc.js"))) && /Redline/.test(rd(sk("plan/scripts/plandoc.js"))), ""]);
    c.push(["the reader's last chosen sub-Tab remembered in the browser, under one key, a click remembering it", /SRC_KEY="dashboards-source-form"/.test(all) && /localStorage\.setItem\(SRC_KEY,f\)/.test(all) && /srcShow\(t\.dataset\.form,""\); srcRemember\(t\.dataset\.form\)/.test(all), ""]);
    c.push(["a link to plan.md opens the Tab at its section, in the form last chosen, the plain form after the data view; a modified click and the Tab's own file link keep their target", /plan\\\.md\(\?:#\(\.\*\)\)\?\$/.test(all) && /e\.ctrlKey\|\|e\.metaKey\|\|e\.shiftKey\|\|e\.altKey/.test(all) && /a\.dataset\.planFile/.test(all) && /r&&r!=="data"&&F\.some\(f=>f\.form===r\)\?r:"plain"/.test(all), ""]);
    c.push(["the Tab takes the board's whole width, the inspector set aside", /name0==="source"\); \}/.test(all) && /\.stage\.solo\{grid-template-columns:minmax\(0,1fr\)\}\.stage\.solo \.inspector\{display:none\}/.test(PB), ""]);
    c.push(["#source.plan, .annotated, .redline and .data open the Tab at a sub-Tab", /SRC_START=\/\^source\\\.\(plan\|annotated\|redline\|data\)\$\//.test(all) && /srcShow\(SRC_START\[1\]==="plan"\?"plain":SRC_START\[1\],""\)/.test(all), ""]);
    c.push(["with no forms the Tab is the data view alone, the note and a link to plan.md when the block says why", /if\(!F\.length\)\{ row\.hidden=true; \$\("#source-forms"\)\.hidden=true; \$\("#p-source-data"\)\.hidden=false/.test(all) && /PLANDOC\.note/.test(all), ""]);
  });

  /* ---------- 4. the widths ---------- */
  guard("the widths: the plan views' reading column 132ch and measure 1960 px; the plan copies at 1960 px, the other copies at 980 px", c => {
    const css = String(PD.CSS);
    c.push(["the annotated plan's and the redline's reading column: 132ch, twice the former 66ch", /\.pdv \.blk\{[^}]*grid-template-columns:minmax\(0,132ch\) minmax\(200px,1fr\)/.test(css) && /\.pdv \.unplaced\{[^}]*max-width:132ch/.test(css) && !/66ch/.test(css), ""]);
    c.push(["the forms' measure: tabs and heads 1960 px, a form 2720 px, twice the former 980 and 1360", /\.pdv\.pdv-tabs\{[^}]*max-width:1960px/.test(css) && /\.pdv\.pdv-form\{[^}]*max-width:2720px/.test(css) && /\.pdv \.form-head\{[^}]*max-width:1960px/.test(css), ""]);
    c.push(["the margin Cards still drop under their paragraph below 1180 px", /@media \(max-width:1180px\)\{\.pdv \.blk\{grid-template-columns:minmax\(0,1fr\)\}/.test(css), ""]);
    c.push(["the board's Plan form as wide: its paper up to 1960 px", /#source-forms-body \.pdv-plain \.paper\{max-width:1960px\}/.test(PB), ""]);
    const wide = MD.page("t", "docs/plans/7-gauge-reset/plan.md", "acme/widgets", "<p>x</p>", true), narrow = MD.page("t", "docs/x.md", "acme/widgets", "<p>x</p>");
    c.push(["mdcopy.js page(): a plan copy's measure 1960 px, another's 980 px; the bar, the main and the footer held to it", /--measure:1960px/.test(wide) && /--measure:980px/.test(narrow) && (narrow.match(/max-width:var\(--measure\)/g) || []).length >= 3, ""]);
    const t = tree(); wr(path.join(t.dir, "notes.md"), "# Notes\n\nA note.\n");
    const r = MD.copyDocs(t.root, ["docs/plans/7-gauge-reset/plan.md", "docs/plans/7-gauge-reset/notes.md"], { repo: t.plan.repo, plan: t.plan });
    const live = f => path.join(t.root, "docs", "plans", ".live", "docs", "7-gauge-reset", f), P = fs.existsSync(live("plan.html")) ? rd(live("plan.html")) : "", N = fs.existsSync(live("notes.html")) ? rd(live("notes.html")) : "";
    c.push(["copyDocs: plan.md's copy at 1960 px, a note's at 980 px", /--measure:1960px/.test(P) && /--measure:980px/.test(N), js(r).slice(0, 300)]);
    wr(path.join(sc, "copies", "plan.html"), P);
  });

  /* ---------- 5. in a browser ---------- */
  guard("in a browser: the sub-Tabs, the remembered form, a link to plan.md, the plan form about twice as wide at 1920 px, no horizontal scroll at 390 px", c => {
    /* the worked example in flight, its decided statements kept (the annotated plan) and a replaced version of its plan (the redline) */
    const t = ex(p => p.rows.forEach((r, i) => { const w = EX.rows[i] && EX.rows[i].asBuilt && EX.rows[i].asBuilt.statements; if (w) r.asBuilt.statements = copy(w); }));
    fs.cpSync(path.join(FX, "superseded", "plan-2026-01-05-2.md"), path.join(t.dir, "superseded", "plan-2026-01-05.md"));
    const tb = board(t), f = path.join(t.dir, "dashboard.html"), forms = ((parsed(blockOf(tb.html, "plandoc")) || {}).forms || []).map(x => x.label).join("+");
    c.push(["the browser's board carries the three forms", tb.e.status === 0 && forms === "Plan+Annotated plan+Redline", js([tb.e.status, forms, said(tb.e).slice(-200)])]);
    const probe = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const r=[]; try{ localStorage.removeItem("dashboards-source-form"); }catch(e){}
      document.getElementById("t-source").click();
      const tabs=[...document.querySelectorAll("#source-tabs .stab")].map(b=>b.textContent).join("+"); r.push(tabs);
      const plain=document.querySelector("#pdv-plain .pdv-doc"); r.push(plain&&plain.getClientRects().length?Math.round(plain.getBoundingClientRect().width):0);
      const at=document.getElementById("pdv-tab-annotated"); if(at) at.click();
      const txt=document.querySelector("#pdv-annotated .blk>.txt"); let ch=0; if(txt){ const s=document.createElement("span"); s.style.cssText="display:block;width:66ch;height:0"; txt.appendChild(s); ch=s.getBoundingClientRect().width; s.remove(); }
      r.push(txt?Math.round(txt.getBoundingClientRect().width):0, Math.round(ch));
      let rem=""; try{ rem=localStorage.getItem("dashboards-source-form")||""; }catch(e){} r.push(rem);
      document.getElementById("t-source-data").click(); r.push(!document.getElementById("p-source-data").hidden&&document.getElementById("source-forms").hidden);
      document.getElementById("t-design").click(); const h=document.querySelector("#pdv-plain [id^='pdv-p-']:not(h1)"), slug=h?h.id.slice(6):"";
      const a=document.createElement("a"); a.href="plan.md#"+slug; a.textContent="x"; document.body.appendChild(a); a.click();
      r.push(CUR_TAB, !document.getElementById("pdv-plain").hidden, slug?Math.abs(document.getElementById("pdv-p-"+slug).getBoundingClientRect().top)<200:false);
      document.getElementById("t-source").click(); r.push(document.documentElement.scrollWidth<=document.documentElement.clientWidth);
      document.body.dataset.src=r.join("/"); },900));</script>`;
    const sizes = [["1920,1080", got => got[0] === "Plan+Annotated plan+Redline+Data" && +got[1] >= 1.7 * 980 && +got[2] >= 1.8 * +got[3] && got[4] === "annotated" && got[5] === "true" && got[6] === "source" && got[7] === "true" && got[8] === "true" && got[9] === "true"],
      ["390,900", got => got[0] === "Plan+Annotated plan+Redline+Data" && +got[1] > 0 && +got[1] <= 390 && got[5] === "true" && got[6] === "source" && got[7] === "true" && got[9] === "true"]];
    sizes.forEach(([size, ok]) => {
      const pg = wr(path.join(sc, "browser", size.split(",")[0], "dashboard.html"), rd(f).replace("</body>", probe + "</body>"));
      ["plan.md"].forEach(x => fs.copyFileSync(path.join(t.dir, x), path.join(path.dirname(pg), x)));
      const d = dumpDom(pg, "", size, 8000), name = `the issue board at ${size.split(",")[0]} px: Plan, Annotated plan, Redline, Data; the form remembered; a link to plan.md opens the Tab at its section; ${size.startsWith("1920") ? "the Plan form at least 1.7 x 980 px, the annotated column at least 1.8 x 66ch" : "the Plan form within the window"}; no horizontal scroll`;
      if (d == null) { c.push([name, false, NEEDS_BROWSER]); return; }
      const got = ((/data-src="([^"]*)"/.exec(d) || [])[1] || "").split("/"); c.push([name, got.length >= 10 && ok(got), got.join("/") || "no probe result"]); });
    const cprobe = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const m=document.querySelector("main"), W=document.documentElement.clientWidth; document.body.dataset.cw=[m?Math.round(m.getBoundingClientRect().width):0, document.documentElement.scrollWidth<=W].join("/"); },600));</script>`;
    const cp0 = path.join(sc, "copies", "plan.html");
    [["1920,1080", g => +g[0] >= 1.7 * 980 && g[1] === "true"], ["390,900", g => +g[0] > 0 && +g[0] <= 390 && g[1] === "true"]].forEach(([size, ok]) => {
      const pg = wr(path.join(sc, "browser", "copy-" + size.split(",")[0], "plan.html"), rd(cp0).replace("</body>", cprobe + "</body>")), d = dumpDom(pg, "", size, 6000);
      const name = `plan.md's rendered copy at ${size.split(",")[0]} px: ${size.startsWith("1920") ? "its measure at least 1.7 x 980 px" : "within the window"}, no horizontal scroll`;
      if (d == null) { c.push([name, false, NEEDS_BROWSER]); return; }
      const got = ((/data-cw="([^"]*)"/.exec(d) || [])[1] || "").split("/"); c.push([name, ok(got), got.join("/") || "no probe result"]); });
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-source-tab");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const a = process.argv.slice(2), oi = a.indexOf("--out"), out = path.resolve(oi >= 0 ? a[oi + 1] : SCR.out);
  const NB = "needs a browser: not run (verify-templates.js --browser runs it)";
  let fails = 0, skipped = 0;
  module.exports({ sk, out, targets: [], NEEDS_BROWSER: NB }).forEach(([title, cases]) => { const nr = cases.filter(x => x[2] === NB), runc = cases.filter(x => !nr.includes(x)), bad = runc.filter(x => !x[1]); fails += bad.length; skipped += nr.length;
    console.log(`${bad.length ? "FAILED  " : "checked "} ${title}: ${runc.length - bad.length}/${runc.length} cases${nr.length ? ` · not run without a browser: ${nr.length}` : ""}`); bad.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  if (oi >= 0 || SCR.keep || fails) console.log(`boards under ${path.join(out, "source-tab")}`);
  process.exit(fails ? 1 : 0);
}
