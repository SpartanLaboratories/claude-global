// The statements' excerpts (plan/RULES.md §2, "Statements": "The excerpt" and "When the plan changes"), run by verify-templates.js (it passes
// its helpers in), or on its own with no browser: node verify/cases-prp-wd-excerpts.js [--out <dir>].
// 1. A quote block's ">" marks are dropped from an excerpt's paragraph (lib.js sectionOf()): its words quoted, never its markup; nested marks
//    too; a line of marks alone ends the paragraph as a blank line does; a list inside a quote read as a list outside one; a fence inside a
//    quote skipped, and one outside a quote not closed by a quoted fence line; a ">" inside a line kept; the hash still the section's as written.
// 2. One excerpt re-copied at a time (embed.js --refresh-excerpt <statement>), on a copy of the worked example in a scratch repository: two
//    sections changed under ten statements; check.js names each statement in the form the flag takes; the flag re-copies the named statement's
//    excerpt alone, the others sharing its section kept as copied and still warned on; the row id form, the rows[<i>] form and check.js's own
//    form each name one; the flag repeats; a statement already current is said so; a statement not on the board, a text that names none, a
//    statement whose section is gone, and the flag beside --refresh-excerpts or --check each refuse, nothing written; --refresh-excerpts
//    still re-copies every excerpt.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), crypto = require("crypto");

module.exports = function casesPrpWdExcerpts(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), groups = [];
  const OUT = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "wd-excerpts-")), "wd-excerpts");
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const js = x => JSON.stringify(x), lib = require(sk("plan/scripts/lib.js"));
  const embedJs = X.embedJs || sk("plan/scripts/embed.js"), checkJs = X.checkJs || sk("plan/scripts/check.js");
  const node = X.node || ((f, folder, ...a) => cp.spawnSync(process.execPath, [f, folder, ...a], { encoding: "utf8" }));

  /* ---------- 1. a quote block's marks ---------- */
  guard("an excerpt drops a quote block's \">\" marks (lib.js sectionOf())", c => {
    const para = md => { const s = lib.sectionOf(md, "2-phase-two"); return s ? s.paragraph : null; };
    const H = "# Roadmap\n\n## 2. Phase two\n\n";
    const dated = H + "> Dated note, 2026-12-06 — Phase two as designed.\n>\n> - Scope changes:\n> - an open list of events\n\nThe phase builds the core.\n";
    c.push(["a dated note in a quote: its first paragraph, with no \">\" mark, the line of marks alone ending it", para(dated) === "Dated note, 2026-12-06 — Phase two as designed.", js(para(dated))]);
    const nested = H + "> > Two levels deep, its words alone.\n> > Still the same paragraph.\n";
    c.push(["nested marks dropped, the quote's lines joined into one paragraph", para(nested) === "Two levels deep, its words alone. Still the same paragraph.", js(para(nested))]);
    const spaced = H + "   >Three spaces in and no space after.\n";
    c.push(["a mark up to three spaces in, with or without a space after it, dropped", para(spaced) === "Three spaces in and no space after.", js(para(spaced))]);
    const list = H + "> Scope:\n> - the core\n> - the runtime\n";
    c.push(["a list inside a quote read as one outside it (\"·\" between its items)", para(list) === "Scope: · the core · the runtime", js(para(list))]);
    const qfence = H + "> ```\n> const x = 1;\n> ```\n>\n> After the code.\n";
    c.push(["a fence inside a quote skipped, the prose after it the excerpt", para(qfence) === "After the code.", js(para(qfence))]);
    const ended = H + "> ```\n> const x = 1;\n\nThe quote and its fence end together.\n";
    c.push(["a fence opened inside a quote ends where the quote ends", para(ended) === "The quote and its fence end together.", js(para(ended))]);
    const ofence = H + "```\n> ```\nnot prose\n```\n\nProse after the fence.\n";
    c.push(["a fence outside a quote not closed by a quoted fence line", para(ofence) === "Prose after the fence.", js(para(ofence))]);
    const inline = H + "Phase two > phase one, as written.\n";
    c.push(["a \">\" inside a line kept", para(inline) === "Phase two > phase one, as written.", js(para(inline))]);
    const plain = H + "The phase builds the core.\n\n- a list after it\n";
    c.push(["a section with no quote reads as before", para(plain) === "The phase builds the core.", js(para(plain))]);
    const s = lib.sectionOf(dated, "2-phase-two"), body = dated.split("\n").slice(2).map(l => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
    const want = crypto.createHash("sha256").update(body).digest("hex").slice(0, 12);
    c.push(["the hash still the section's as written, its marks included", !!s && s.hash === want, js([s && s.hash, want])]);
  });

  /* ---------- 2. one excerpt at a time ---------- */
  guard("one excerpt re-copied at a time (embed.js --refresh-excerpt)", c => {
    fs.rmSync(OUT, { recursive: true, force: true });
    const tree = path.join(OUT, "tree"), dir = path.join(tree, "docs", "plans", "38-handshake-empty-name"), pj = path.join(dir, "plan.json"), pm = path.join(dir, "plan.md");
    fs.mkdirSync(path.dirname(dir), { recursive: true }); fs.cpSync(sk("plan/examples/38-handshake-empty-name"), dir, { recursive: true });
    const rd = () => JSON.parse(fs.readFileSync(pj, "utf8")), raw = () => fs.readFileSync(pj, "utf8");
    const ex = (d, at) => { const x = lib.statementRefs(d).find(y => y.at === at); return x && x.s.excerpt; };
    const chk = () => node(checkJs, dir, "--root", tree), drift = r => (r.stdout || "").split(/\r?\n/).filter(l => /has changed since its excerpt was copied/.test(l));
    const e0 = node(embedJs, dir); c.push(["the worked example embeds in the scratch repository", e0.status === 0, (e0.stderr || "").slice(0, 200)]);
    const d0 = rd(), at = lib.statementRefs(d0), on = ref => at.filter(x => x.s.ref === ref).map(x => x.at);
    const DESIGN = on("plan.md#5-design"), NONGOALS = on("plan.md#4-non-goals");
    c.push(["two sections under ten statements: six on §5, four on §4", DESIGN.length === 6 && NONGOALS.length === 4, js([DESIGN.length, NONGOALS.length])]);
    const md = fs.readFileSync(pm, "utf8");
    fs.writeFileSync(pm, md.replace("Two internal systems change shape;", "Two internal systems change shape (a case of one at a time);").replace("## 4. Non-goals\n", "## 4. Non-goals\n\n> Dated note — a case of one at a time.\n>\n> - kept as it stands\n"));
    const c1 = chk(), w1 = drift(c1);
    c.push(["check.js warns on all ten, each naming the statement as the flag takes it", w1.length === 10 && w1.every(l => /--refresh-excerpt 'rows\[\d+\]\.(verdict|asBuilt)\.statements\[\d+\]'/.test(l)), `${w1.length}: ${(w1[0] || "").slice(0, 260)}`]);
    const pick = (w1.find(l => l.includes(DESIGN[0])) || "").match(/--refresh-excerpt '([^']+)'/), first = pick && pick[1];
    const r1 = node(embedJs, dir, "--refresh-excerpt", first || "rows[0].verdict.statements[0]"), d1 = rd();
    c.push([`the warning's own form re-copies that statement's excerpt (${first})`, r1.status === 0 && /a case of one at a time/.test((ex(d1, DESIGN[0]) || {}).paragraph || ""), (r1.stdout || r1.stderr || "").split(/\r?\n/).filter(l => /excerpt/.test(l)).join(" | ").slice(0, 260)]);
    c.push(["the others on the same section kept as copied", DESIGN.slice(1).every(a => js(ex(d1, a)) === js(ex(d0, a))), "§5's five others"]);
    c.push(["the other section's kept as copied", NONGOALS.every(a => js(ex(d1, a)) === js(ex(d0, a))), "§4's four"]);
    const w2 = drift(chk()); c.push(["check.js warns on the nine left, not on the one re-copied", w2.length === 9 && !w2.some(l => l.includes(DESIGN[0])), `${w2.length}`]);
    const idForm = DESIGN[1].replace(/^rows\[\d+\] \(([^)]*)\)\./, "$1."), r2 = node(embedJs, dir, "--refresh-excerpt", idForm), d2 = rd();
    c.push([`the row id form names one (${idForm})`, r2.status === 0 && /a case of one at a time/.test((ex(d2, DESIGN[1]) || {}).paragraph || "") && js(ex(d2, DESIGN[2])) === js(ex(d0, DESIGN[2])), (r2.stderr || "").slice(0, 200)]);
    const r3 = node(embedJs, dir, "--refresh-excerpt", DESIGN[2], "--refresh-excerpt", NONGOALS[0]), d3 = rd(), q = (ex(d3, NONGOALS[0]) || {}).paragraph || "";
    c.push(["check.js's own form names one, and the flag repeats", r3.status === 0 && /a case of one at a time/.test((ex(d3, DESIGN[2]) || {}).paragraph || "") && /^Dated note — a case of one at a time\.$/.test(q) && js(ex(d3, NONGOALS[1])) === js(ex(d0, NONGOALS[1])), (r3.stderr || "").slice(0, 200)]);
    c.push(["the quoted note re-copied with no \">\" mark", !!q && !/>/.test(q), js(q)]);
    const r4 = node(embedJs, dir, "--refresh-excerpt", DESIGN[0]);
    c.push(["a statement already current: said so, nothing re-copied", r4.status === 0 && /current already/.test(r4.stdout || "") && js(rd()) === js(d3), (r4.stdout || "").split(/\r?\n/).filter(l => /excerpt/.test(l)).join(" | ").slice(0, 200)]);
    const refuse = (what, args, code) => { const before = raw(), r = node(embedJs, dir, ...args);
      c.push([`${what}: refused, nothing written`, r.status === code && raw() === before, `exit ${r.status}: ${(r.stderr || "").split(/\r?\n/)[0].slice(0, 200)}`]); };
    refuse("a statement not on the board", ["--refresh-excerpt", "no-such-row.verdict.statements[0]"], 1);
    refuse("a text that names no statement", ["--refresh-excerpt", "rows[0]"], 1);
    refuse("beside --refresh-excerpts", ["--refresh-excerpt", DESIGN[3], "--refresh-excerpts"], 2);
    refuse("beside --check", ["--refresh-excerpt", DESIGN[3], "--check"], 2);
    refuse("with no statement given", ["--refresh-excerpt"], 2);
    { const d = rd(), x = lib.statementRefs(d).find(y => y.at === DESIGN[3]); x.s.ref = "plan.md#no-such-section"; fs.writeFileSync(pj, JSON.stringify(d, null, 2) + "\n");
      const pk = DESIGN[3].replace(/ \([^)]*\)/, ""); refuse(`a statement whose section is gone (${pk})`, ["--refresh-excerpt", pk], 1);
      x.s.ref = "plan.md#5-design"; fs.writeFileSync(pj, JSON.stringify(d, null, 2) + "\n"); }
    const r5 = node(embedJs, dir, "--refresh-excerpts"), d5 = rd(), w5 = drift(chk());
    c.push(["--refresh-excerpts still re-copies every excerpt", r5.status === 0 && [...DESIGN, ...NONGOALS].every(a => /a case of one at a time/.test((ex(d5, a) || {}).paragraph || "")) && !w5.length, `${w5.length} warnings left`]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js), and what verify-templates.js sets for every case: no browser, no reading of GitHub */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-wd-excerpts");
  process.env.DASHBOARDS_NO_BROWSER = "1"; process.env.DASHBOARDS_VERIFY = "1";
  process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
