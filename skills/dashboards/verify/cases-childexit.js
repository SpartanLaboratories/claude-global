// The cases of a child's exit kept (verify/childexit.js), run by verify-templates.js (it passes its helpers in), or on its own with no browser:
// node verify/cases-childexit.js.
// 1. exitOf(): a spawnSync result's exit in words, an access violation's code also in hex, no exit code with its signal, the output counted,
//    the end of stderr, a spawn error; withExit(): a passing case's detail unchanged, a failing one's with the child's exit, never empty.
// 2. install() and take(): a node child that ends abnormally is kept with its script's name, one that exits 0 to 3 or a command that is
//    not node is not; take() clears; installing twice wraps once.
// 3. Where it is used: verify-templates.js installs it on child_process, prints each abnormal end under the group that spawned it and
//    writes them into a part's result (childEnds); the footer section's check-board.js run keeps its child's exit in its detail.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path");

module.exports = function casesChildExit(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const C = require(sk("verify/childexit.js")), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  guard("exitOf() and withExit(): a child's exit in words, kept in a failing case's detail", c => {
    const av = { status: 3221225477, signal: null, stdout: "", stderr: "" };
    c.push(["an access violation with no output: its code, in hex too, and \"no output\"", C.exitOf(av) === "exit 3221225477 (0xC0000005), no output", C.exitOf(av)]);
    c.push(["an exit 1 with two lines: the lines counted", C.exitOf({ status: 1, stdout: "a\n\nb\n", stderr: "" }) === "exit 1, 2 lines of output", C.exitOf({ status: 1, stdout: "a\n\nb\n" })]);
    const sg = C.exitOf({ status: null, signal: "SIGTERM", stdout: "", stderr: "x\ny\nboom" });
    c.push(["no exit code: said, with its signal and the end of its stderr", sg === "no exit code, signal SIGTERM, no output, stderr ends: y / boom", sg]);
    c.push(["a spawn error is named; no result at all is said", /spawn error ENOENT/.test(C.exitOf({ status: null, error: { code: "ENOENT" } })) && C.exitOf(null) === "no child was run", ""]);
    c.push(["withExit(): a passing case's detail unchanged; a failing one's with the child's exit; an empty failing detail is never empty", C.withExit("PASS", av, true) === "PASS" && C.withExit("x", av, false) === "x · child: exit 3221225477 (0xC0000005), no output" && C.withExit("", av, false) === "child: exit 3221225477 (0xC0000005), no output", C.withExit("", av, false)]);
  });

  guard("install() and take(): a node child that ends abnormally is kept, with its script's name", c => {
    const results = [{ status: 3221225477, stdout: "" }, { status: 1, stdout: "FAIL x" }, { status: 0, stdout: "" }, { status: null, signal: "SIGKILL", stdout: "" }, { status: 3221225477, stdout: "" }];
    let i = 0; const fake = { spawnSync: () => results[i++] };
    C.take(); C.install(fake); const once = fake.spawnSync; C.install(fake);
    fake.spawnSync(process.execPath, [path.join("a", "check.js"), "x"]); fake.spawnSync(process.execPath, ["fill.js"]); fake.spawnSync(process.execPath, ["embed.js"]); fake.spawnSync("node", ["board.js"]); fake.spawnSync("git", ["status"]);
    const k = C.take();
    c.push(["kept: the crash and the signal, by script; not an exit 0 to 3, nor a command that is not node", js(k) === js(["check.js: exit 3221225477 (0xC0000005), no output", "board.js: no exit code, signal SIGKILL, no output"]), js(k)]);
    c.push(["take() clears; installing twice wraps once", !C.take().length && fake.spawnSync === once && fake.spawnSync.keepsChildEnds === true, ""]);
    c.push(["the wrapper hands back the child's own result", (() => { let j = 0; const f2 = { spawnSync: () => ({ status: 2, stdout: "same" + j++ }) }; C.install(f2); const r = f2.spawnSync(process.execPath, ["x.js"]); return r.status === 2 && r.stdout === "same0"; })(), ""]);
  });

  guard("where it is used: verify-templates.js keeps every abnormal end, the footer section's run keeps its exit", c => {
    const vt = fs.readFileSync(sk("verify/verify-templates.js"), "utf8").replace(/\r\n/g, "\n");
    c.push(["verify-templates.js installs it on child_process before any case runs", /^const CHILD = require\(path\.join\(__dirname, "childexit\.js"\)\); CHILD\.install\(cp\);$/m.test(vt) && vt.indexOf("CHILD.install(cp)") < vt.indexOf("if (runs())"), ""]);
    c.push(["report() prints each abnormal end under its group, and a part's result writes them (childEnds)", /CHILD\.take\(\)\.forEach\(e => \{ CHILD_ENDS\.push\(\{ group: what, child: e \}\); console\.log\(`  note: a child ended abnormally in this group: \$\{e\}`\); \}\);/.test(vt) && /childEnds: CHILD_ENDS\.concat\(CHILD\.take\(\)/.test(vt), ""]);
    c.push(["the footer section's check-board.js run keeps its child's exit in its detail whenever it did not fail as it should", /const checkFails = f => \{[^\n]*\n[^\n]*CHILD\.withExit\(/.test(vt), ""]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
