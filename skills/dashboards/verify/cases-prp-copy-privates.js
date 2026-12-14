// The rendered copies of the live view name no private repository (plan/RULES.md §1, "The Markdown copies" and "Private repositories";
// plan/scripts/mdcopy.js copyDocs()), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-copy-privates.js [--out <dir>].
// 1. Every copy, plain or with the plan's forms, elided before it is drawn: a name in the text, in a heading and the page's title, in a link,
//    in a code span and in the document's path in the bar and the footer cut to "…", in a plan.md and in any other document alike; a public
//    name kept; a copy written again unchanged is not rewritten. What names a repository is privaterefs.js's.
// 2. With no list of private repositories to be read: no copy written, a copy already there left as it was, and the reason given.
// The private repositories are the verification's fixture list (verify/fixtures/private-repositories.json); nothing reads GitHub.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");

module.exports = function casesPrpCopyPrivates(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), groups = [];
  const OUT = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "copy-privates-")), "copy-privates");
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const js = x => JSON.stringify(x), wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const FIX = sk("verify/fixtures/private-repositories.json");
  /* each run in a child of its own, as an embed runs it, with the fixture list or none: the list is read once a process */
  const copy = (root, rels, env) => { const r = cp.spawnSync(process.execPath, ["-e", `const m=require(${js(sk("plan/scripts/mdcopy.js"))});process.stdout.write(JSON.stringify(m.copyDocs(${js(root)},${js(rels)},{repo:"acme/public-site"})))`],
    { encoding: "utf8", env: { ...process.env, DASHBOARDS_VERIFY: "1", ...env } }); try { return JSON.parse(r.stdout); } catch (e) { return { error: `exit ${r.status}: ${(r.stderr || "").trim().split(/\r?\n/).slice(-2).join(" / ")}` }; } };
  const tree = name => path.join(OUT, name);
  const PLAN = "docs/plans/7-ledger-move/plan.md", NOTE = "docs/plans/7-ledger-move/research/README.md";
  const MD = [
    "# Moving the ledger out of VaultKeeper",
    "",
    "The ledger moves from acme/hidden-ledger to acme/public-site; see acme/VaultKeeper#12 and the [old notes](https://github.com/acme/quill_vault/blob/main/README.md).",
    "",
    "## The engine",
    "",
    "Built on `acme/rook.engine` and on tally9, with help from the team.",
    ""].join("\n");
  const leaks = h => ["VaultKeeper", "hidden-ledger", "quill_vault", "rook.engine", "tally9"].filter(n => h.includes(n));

  guard("every rendered copy elided of a private repository's name before it is drawn (mdcopy.js copyDocs())", c => {
    const root = tree("named"); wr(path.join(root, PLAN), MD); wr(path.join(root, NOTE), MD.replace("# Moving", "# Notes on moving"));
    const r = copy(root, [PLAN, NOTE], { DASHBOARDS_PRIVATES: FIX });
    c.push(["both copies written", !!r.wrote && r.wrote.length === 2 && !r.skipped, js(r)]);
    const pg = rel => { try { return fs.readFileSync(path.join(root, "docs/plans/.live/docs", rel.replace(/^docs\/plans\//, "").replace(/\.md$/, ".html")), "utf8"); } catch (e) { return ""; } };
    const p = pg(PLAN), n = pg(NOTE);
    c.push(["no private name anywhere in the plan's copy: text, heading, title, link, code span", !!p && !leaks(p).length, js(leaks(p))]);
    c.push(["…nor in another document's copy", !!n && !leaks(n).length, js(leaks(n))]);
    c.push(["each name cut to \"…\", the public repository kept", /<title>Moving the ledger out of …<\/title>/.test(p) && p.includes("acme/public-site") &&(p.match(/…/g) || []).length >= 6, (/<title>[^<]*<\/title>/.exec(p) || [""])[0]]);
    const root2 = tree("in-path"), rel2 = "docs/plans/hidden-ledger/plan.md"; wr(path.join(root2, rel2), "# A split\n\nNothing private in the text.\n");
    const r2 = copy(root2, [rel2], { DASHBOARDS_PRIVATES: FIX }), p2 = (() => { try { return fs.readFileSync(path.join(root2, "docs/plans/.live/docs/hidden-ledger/plan.html"), "utf8"); } catch (e) { return ""; } })();
    c.push(["a document whose path names one: the path in the bar and the footer elided", !!p2 && !/hidden-ledger/.test(p2) && (p2.match(/<code>docs\/plans\/…\/plan\.md<\/code>/g) || []).length === 2, js(r2)]);
    const again = copy(root, [PLAN, NOTE], { DASHBOARDS_PRIVATES: FIX });
    c.push(["written again with nothing changed: no copy rewritten", !!again.wrote && again.wrote.length === 0, js(again)]);
  });

  guard("with no list of private repositories to be read, no copy is written (mdcopy.js copyDocs())", c => {
    const root = tree("no-list"); wr(path.join(root, PLAN), MD);
    const first = copy(root, [PLAN], { DASHBOARDS_PRIVATES: FIX }), out = path.join(root, "docs/plans/.live/docs/7-ledger-move/plan.html"), before = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : null;
    wr(path.join(root, PLAN), MD + "\nA later line naming acme/VaultKeeper.\n");
    const none = path.join(OUT, "no-such-list.json"), r = copy(root, [PLAN], { DASHBOARDS_PRIVATES: none });
    c.push(["nothing written, and the reason given", !!r.wrote && r.wrote.length === 0 && /^no list of private repositories could be read \(.*\): no rendered copies written, and a board opens the Markdown itself$/.test(r.skipped || ""), js(r)]);
    c.push(["the copy already there left as it was", !!before && fs.readFileSync(out, "utf8") === before && !leaks(before).length, js(first)]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js), and what verify-templates.js sets for every case: no browser, no reading of GitHub */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-copy-privates");
  process.env.DASHBOARDS_NO_BROWSER = "1"; process.env.DASHBOARDS_VERIFY = "1";
  process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
