// The skill's two example pages and the checks that need a board drawn before (plan/RULES.md §9, "Existing plans and the template";
// GUIDANCE.md §3, a board is a template plus data), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-prp-wc-examples.js. (1) The worked example, plan/examples/38-handshake-empty-name/dashboard.html, is its template plus
// its data: embed.js --check passes and writes nothing, and the page with its data block put back into templates/work/dashboard.html of the
// same tree is the page, byte for byte. (2) The system example, system/examples/webtools-udp/index.html, says test sets as the system
// template does, with no "test level" or "testing levels" left, and no job id in its comments. (3) The checks of verify/cases-30.js,
// cases-31.js and cases-33.js that need a board drawn before read a recorded version of the issue-board template by its sha256 (never by
// its note), find it, and that version lacks what each check needs it to lack and carries the older footer; the current template carries
// all of it. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");

/* the recorded version the three checks read: the issue-board template from before the qa passes shown, the dependency pills, the in-place
   mark and the footer's "beside this board" */
const BEFORE = "2d86258847b9edc6e00f349afc6533d7a5d5838e8506eb1d8f7653c86334e2b3";

module.exports = function casesPrpWcExamples(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = n => path.join(SKILL, ...n.split("/")), groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const rd = f => fs.readFileSync(f, "utf8"), norm = s => String(s).replace(/\r\n/g, "\n"), js = x => JSON.stringify(x);
  const L = require(sk("system/scripts/statelib.js")), F = require(sk("system/scripts/features.js")), dev = require(sk("system/scripts/deviation.js"));
  const EXD = sk("plan/examples/38-handshake-empty-name"), PAGE = path.join(EXD, "dashboard.html"), TPL = sk("templates/work/dashboard.html");
  const miss = h => F.probe(h, "plan-board").map(m => m.id);

  /* 1. the worked example */
  guard("the worked example is its template plus its data", c => {
    const files = ["dashboard.html", "plan.json", "plan.js"], hash = () => files.map(f => dev.sha(norm(rd(path.join(EXD, f)))));
    const before = hash(), r = cp.spawnSync(process.execPath, [sk("plan/scripts/embed.js"), EXD, "--check"], { encoding: "utf8" }), after = hash();
    c.push(["embed.js --check passes on the worked example: the page embeds plan.json verbatim, and plan.js carries it", r.status === 0, ((r.stdout || "") + (r.stderr || "")).trim().split(/\r?\n/).slice(-2).join(" | ") || `exit ${r.status}`]);
    c.push(["…and writes nothing", js(before) === js(after), js({ before, after })]);
    const page = norm(rd(PAGE)), tpl = norm(rd(TPL)), data = L.blockText(page, "plan"), plan = norm(rd(path.join(EXD, "plan.json"))).trim();
    c.push(["its plan block is the folder's plan.json", data === plan, data == null ? "no plan block" : `${data.length} and ${plan.length} characters`]);
    let back = null; try { back = norm(L.embedInto(tpl, "plan", data || "")); } catch (e) { back = "embedInto: " + e.message; }
    const at = back === page ? -1 : [...page].findIndex((ch, i) => ch !== back[i]);
    c.push(["the page with its data put back into templates/work/dashboard.html of this tree is the page, byte for byte (re-rendered from the template)", back === page, at < 0 ? "identical" : `first difference at character ${at}: ${js(page.slice(Math.max(0, at - 40), at + 40))}`]);
    c.push(["…so it carries every feature an issue board takes, and the footer's \"beside this board\", no \"beside this page\"", !miss(page).length && /beside this board/.test(page) && !/beside this page/.test(page), js(miss(page))]);
  });

  /* 2. the system example */
  guard("the system example says test sets, as the system template does, and its comments carry no job id", c => {
    const rel = "system/examples/webtools-udp/index.html", h = norm(rd(sk(rel))), sys = norm(rd(sk("templates/state/system.html")));
    const old = h.match(/.{0,40}(?:test levels?|testing levels)(?![\w-]).{0,20}/gi) || [];
    c.push(["no \"test level\" or \"testing levels\" is left on the page", !old.length, old.join(" | ") || "none"]);
    c.push(["the Tests Tile reads \"across 7 test sets\", in the form of the template's \"across n test sets\"", /<div class="s">across 7 test sets<\/div>/.test(h) && /<div class="s">across n test sets<\/div>/.test(sys), (h.match(/<div class="l">Tests<\/div>.{0,120}/) || [""])[0]]);
    c.push(["the guarantee card is headed \"Test sets\", as the template's is", /<div class="guarantee-card"><h3>Test sets <small>92 classes<\/small><\/h3>/.test(h) && /<div class="guarantee-card"><h3>Test sets <small>n classes<\/small><\/h3>/.test(sys), (h.match(/<h3>Test[^<]*<small>/) || [""])[0]]);
    const CS = require(sk("verify/commentscan.js")), finds = CS.scanText(rel, h, { wider: CS.WIDER_SET }).finds.filter(f => f.where === "comment");
    c.push(["its comments carry no job id, question, hook, predicted-issue or ledger id and no decision wording (verify/commentscan.js)", !finds.length, finds.map(f => `${f.line}: ${f.id}`).join(", ") || "none"]);
    /* the job id with the team's prefix dropped: a lane word, a slash, the job's slug; a path (docs/dashboards/…) is no id */
    const lane = /(?<![\w./-])(?:dashboards|board)\/[a-z0-9]+(?:-[a-z0-9]+)*(?![\w./-])/g;
    const spans = CS.read(rel, h).filter(s => s.kind === "comment"), bare = spans.flatMap(s => h.slice(s.start, s.end).match(lane) || []);
    c.push(["…nor one with the team's prefix dropped (dashboards/<slug>, board/<slug>)", !bare.length, bare.join(", ") || "none"]);
  });

  /* 3. the moved checks and the recorded version they read */
  guard("the checks that need a board drawn before read a recorded version of the issue-board template by its sha256", c => {
    const rec = (JSON.parse(rd(sk("verify/verified.json"))).templates || {})["templates/work/dashboard.html"] || {}, v = (rec.history || []).find(x => x.sha256 === BEFORE);
    c.push(["verify/verified.json records the version in the issue-board template's history, with its file", !!v && !!v.file, js(v || null)]);
    ["verify/cases-30.js", "verify/cases-31.js", "verify/cases-33.js"].forEach(f => {
      const t = rd(sk(f)), calls = t.match(/readVersion\(sk\("templates\/work\/dashboard\.html"\), v => v\.sha256 === "([0-9a-f]{64})"/g) || [];
      c.push([`${f} reads it by its sha256, with no note selector and no read of the worked example's page`, calls.length === 1 && calls[0].includes(BEFORE) && !/readVersion\([^\n]*\bnote\b/.test(t) &&!/38-handshake-empty-name\/dashboard\.html/.test(t), `${calls.length} call(s)`]);
    });
    const H = require(sk("system/scripts/history.js")), before = H.readVersion(TPL, x => x.sha256 === BEFORE, { historyRepo: X.historyRepo || null });
    c.push(["history.js finds it, and its text hashes to the sha256 (LF-normalised)", !!before && dev.sha(norm(before)) === BEFORE, before ? `${before.length} characters` : "not in verify/history/, and not rebuilt"]);
    if (!before) return;
    const m = miss(before), now = norm(rd(TPL)), mNow = miss(now);
    c.push(["cases-30's check: it lacks the qa passes shown and the dependency pills, which the current template carries", m.includes("qa-passes-shown") && m.includes("dependency-pills") && !mNow.includes("qa-passes-shown") && !mNow.includes("dependency-pills"), js({ before: m.filter(x => /qa-passes|dependency-pills/.test(x)), now: mNow })]);
    c.push(["cases-31's check: it lacks the in-place mark, which the current template carries", m.includes("qa-in-place") && !mNow.includes("qa-in-place"), js({ before: m.includes("qa-in-place"), now: mNow })]);
    c.push(["cases-33's check: its footer reads \"beside this page\", the current template's \"beside this board\"", /beside this page are authoritative/.test(before) && !/beside this page/.test(now) && /beside this board are authoritative/.test(now), "footer"]);
    /* the board cases-33 lays from it: its checks that need no browser pass, so a run without one reports the footer check as not run */
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "wc-examples-")), dir = path.join(T, "docs", "plans", "38-handshake-empty-name");
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(JSON.parse(rd(path.join(EXD, "plan.json"))), null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), before);
    const e = cp.spawnSync(process.execPath, [sk("plan/scripts/embed.js"), dir], { encoding: "utf8" });
    const k = cp.spawnSync(process.execPath, [sk("system/scripts/check-board.js"), path.join(dir, "dashboard.html"), "--out", path.join(T, "out")], { encoding: "utf8", env: { ...process.env, DASHBOARDS_NO_BROWSER: "1" } });
    c.push(["the board laid from it with the worked example's data: embed.js embeds it, and check-board.js with no browser passes every check that needs none (exit 3, the browser pass not run)", e.status === 0 && k.status === 3 && /^CHECK browser: NOT RUN/m.test(k.stdout || ""), js({ embed: e.status, check: k.status, fails: (k.stdout || "").split(/\r?\n/).filter(l => /^FAIL|NOT RUN/.test(l)).slice(0, 4) })]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
