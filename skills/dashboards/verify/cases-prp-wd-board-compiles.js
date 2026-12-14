// A board whose own code or data does not read (system/scripts/check-board.js scriptChecks()), and a board check that answered nothing
// named by its exit (system/scripts/apply-state.js silentExit()), run by verify-templates.js (it passes its helpers in), or on its own with
// no browser: node verify/cases-prp-wd-board-compiles.js [--out <dir>].
// 1. A state board that is its verified template plus its data, its MODEL short of a comma: check-board.js --auto fails it with no browser
//    pass (SCRIPT DOES NOT COMPILE, the board's line named), as does --auto --no-browser, the data-only path's check; the same board whole
//    passes; a script that throws when run but compiles is not this check's (compiling runs none of the code).
// 2. A data block cut short fails (DATA DOES NOT PARSE); an empty data block, a script loaded from a file and the embedded workspace.dsl
//    are not read; the line names how many of each compiled or parsed.
// 3. apply-state.js: a board check that ended with no output is named by its exit, its crash code in hex and its time, never an empty
//    line after the board's path.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm"), cp = require("child_process");

module.exports = function casesPrpWdBoardCompiles(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), groups = [];
  const OUT = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "wd-board-compiles-")), "wd-board-compiles");
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x);
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const checker = X.checker || sk("system/scripts/check-board.js");
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1" };
  const chk = (f, ...a) => cp.spawnSync(process.execPath, [checker, f, ...a], { encoding: "utf8", env });
  const lines = (r, re) => (r.stdout || "").split(/\r?\n/).filter(l => re.test(l)).join(" | ") || `exit ${r.status}${(r.stderr || "").trim() ? ": " + r.stderr.trim().split(/\r?\n/)[0] : ""}`;
  const put = (name, text) => { const f = path.join(OUT, name); fs.writeFileSync(f, text); return f; };
  const SYS = rd(tp("templates/state/system.html"));

  /* ---------- 1. a script that does not compile ---------- */
  guard("a state board whose MODEL lost a comma fails without a browser pass (check-board.js SCRIPT DOES NOT COMPILE)", c => {
    const at = SYS.indexOf("const MODEL = {"); if (at < 0) throw new Error("no MODEL in the system template");
    /* the first property of MODEL that ends its line with a comma loses it, as KotlinBottools' board did */
    const m = /\n(\s+[\w$]+:[^\n]*),\n/.exec(SYS.slice(at)); if (!m) throw new Error("no property line in MODEL");
    const cut = at + m.index + 1 + m[1].length, broken = SYS.slice(0, cut) + SYS.slice(cut + 1), lineNo = SYS.slice(0, cut).split("\n").length + 1;
    const whole = put("whole.html", SYS), bad = put("model-comma.html", broken);
    const rw = chk(whole, "--auto");
    c.push(["the board whole: its scripts all compile, and --auto gives it no browser pass and passes it", rw.status === 0 && /^CHECK scripts: (\d+) of \1 scripts compiled/m.test(rw.stdout || "") && /no browser pass/.test(rw.stdout || ""), lines(rw, /^CHECK (scripts|template):|^(PASS|FAIL)/)]);
    const ra = chk(bad, "--auto");
    c.push(["the board short of a comma: --auto fails it, with no browser pass, the script and the board's line named", ra.status === 1 && /^CHECK SCRIPT DOES NOT COMPILE: the script opened on line \d+, at line \d+ of the board: SyntaxError: /m.test(ra.stdout || "") && !/CHECK browser: NOT RUN/.test(ra.stdout || ""), lines(ra, /SCRIPT|^CHECK template:|^(PASS|FAIL)/)]);
    const at2 = (/at line (\d+) of the board/.exec(ra.stdout || "") || [])[1];
    c.push(["the line named is where the compiler stops, at or just after the lost comma", !!at2 && Number(at2) >= lineNo - 1 && Number(at2) <= lineNo + 1, `named ${at2}, the comma's line ${lineNo - 1}`]);
    const rn = chk(bad, "--auto", "--no-browser");
    c.push(["the data-only path's check (--auto --no-browser) fails it the same", rn.status === 1 && /SCRIPT DOES NOT COMPILE/.test(rn.stdout || "") && /^FAIL: /m.test(rn.stdout || ""), lines(rn, /SCRIPT|^(PASS|FAIL)/)]);
    const thrown = put("throws.html", SYS.replace("const MODEL = {", "null.x;\nconst MODEL = {"));
    const rt = chk(thrown, "--auto", "--no-browser");
    c.push(["a script that would throw when run but compiles is not failed here: compiling runs none of it", !/SCRIPT DOES NOT COMPILE/.test(rt.stdout || ""), lines(rt, /^CHECK scripts:|SCRIPT/)]);
  });

  /* ---------- 2. data blocks ---------- */
  guard("a data block that does not parse fails (DATA DOES NOT PARSE); what is not read here", c => {
    const open = '<script type="application/json" id="state">', a = SYS.indexOf(open); if (a < 0) throw new Error("no state block in the system template");
    const b = SYS.indexOf("</script>", a), body = SYS.slice(a + open.length, b);
    const cutData = put("data-cut.html", SYS.slice(0, a + open.length) + body.slice(0, Math.max(2, Math.floor(body.length / 2))) + SYS.slice(b));
    const r1 = chk(cutData, "--auto", "--no-browser");
    c.push(["a JSON data block cut short: failed, the block named by its id", r1.status === 1 && /^CHECK DATA DOES NOT PARSE: the "state" data block opened on line \d+: /m.test(r1.stdout || ""), lines(r1, /DATA|^(PASS|FAIL)/)]);
    const extra = SYS.replace("</body>", '<script type="application/json" id="empty">\n  \n</script>\n<script src="no-such-file.js"></script>\n<script type="text/plain" id="note">not { code</script>\n</body>');
    const r2 = chk(put("not-read.html", extra), "--auto", "--no-browser");
    c.push(["an empty data block, a script loaded from a file and a block of another type are not read", !/DOES NOT (COMPILE|PARSE)/.test(r2.stdout || ""), lines(r2, /^CHECK scripts:|DOES NOT/)]);
    const n0 = /^CHECK scripts: (\d+) of (\d+) scripts? compiled, (\d+) of (\d+) data blocks? parsed$/m.exec(chk(put("whole2.html", SYS), "--auto", "--no-browser").stdout || "");
    const n2 = /^CHECK scripts: (\d+) of (\d+) scripts? compiled, (\d+) of (\d+) data blocks? parsed$/m.exec(r2.stdout || "");
    c.push(["the line counts the scripts and data blocks read, the same with the blocks not read added", !!n0 && !!n2 && n0[1] === n0[2] && n0[3] === n0[4] && js(n0.slice(1)) === js(n2.slice(1)), js([n0 && n0[0], n2 && n2[0]])]);
  });

  /* ---------- 3. apply-state.js names a silent check ---------- */
  guard("apply-state.js names a board check that answered nothing by its exit (silentExit())", c => {
    const AS = rd(sk("system/scripts/apply-state.js")), m = /^const silentExit = .*$/m.exec(AS);
    if (!m) throw new Error("no silentExit in apply-state.js");
    const ctx = {}; vm.createContext(ctx); vm.runInContext(m[0].replace(/^const /, "var "), ctx);
    const crash = ctx.silentExit({ status: 3221225477, ms: 350, stdout: "", stderr: "" });
    c.push(["a crash: its exit, its code in hex and its time", crash === "check-board.js exited 3221225477 (0xC0000005) after 350 ms with no output", crash]);
    c.push(["an ordinary exit with nothing said, and a signal", ctx.silentExit({ status: 1, ms: 9 }) === "check-board.js exited 1 after 9 ms with no output" && ctx.silentExit({ status: null, signal: "SIGTERM", ms: 5 }) === "check-board.js ended by SIGTERM after 5 ms with no output", js([ctx.silentExit({ status: 1, ms: 9 }), ctx.silentExit({ status: null, signal: "SIGTERM", ms: 5 })])]);
    c.push(["the failure line falls back to it where the check printed no finding and no error", /\(c\.stderr \|\| ""\)\.trim\(\)\.split\(\/\\r\?\\n\/\)\[0\] \|\| silentExit\(c\)/.test(AS) && /c\.on\("close", \(s, sig\) => res\(\{ status: s, signal: sig, ms: Date\.now\(\) - t0,/.test(AS), "apply-state.js"]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js), and what verify-templates.js sets for every case: no browser, no reading of GitHub */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-wd-board-compiles");
  process.env.DASHBOARDS_NO_BROWSER = "1"; process.env.DASHBOARDS_VERIFY = "1";
  process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ out }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
