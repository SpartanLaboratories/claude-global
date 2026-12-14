// The cases of a fill's test entries identified by module and class (plan/scripts/fill.js, its head; testslib.js testKey()), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wc-fill-tests.js [--out <dir>].
// 1. On a stand-in board laid by its sized event, one class held under two modules in tests.added and in tests.relevant: a $remove of one
//    entry removes only it; an update of one changes only it; a fill naming the class with no module is refused, exit 2, nothing written,
//    while two modules hold it in that list, and matches the one entry once the class is unique there (its module kept); a class with no
//    entry of its own is appended.
// 2. A fill naming a module, where the list holds the class with no module once: that entry updated, taking the module, and no second entry
//    (as testslib.js mergeTests() matches an event's class); two entries of the fill naming two modules, the first in its order taking it;
//    an entry of the class under another module no match. With the class held twice with no module (mergeFill() in memory), no unique match:
//    the fill's entry appended.
// 3. The same rules on a row's unit.tests, through fill.js mergeFill() in memory: the refusal names the row, the class and both modules.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");

module.exports = function casesPrpWcFillTests(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), targets = X.targets || [];
  const PB = (targets.find(t => t.name === "templates/work/dashboard.html") || {}).path || sk("templates/work/dashboard.html");
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x);
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const out = X.out || fs.mkdtempSync(path.join(os.tmpdir(), "prp-wc-fill-tests-")), sc = path.join(out, "prp-wc-fill-tests");
  fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_ADMIN_STATE: process.env.DASHBOARDS_ADMIN_STATE || path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env, windowsHide: true, timeout: 60000 });
  const parse = a => { try { return JSON.parse(a.stdout); } catch (e) { return { parseError: (a.stdout || a.stderr || "").slice(0, 300) }; } };
  const APPLY = sk("plan/scripts/apply-event.js"), FILL = sk("plan/scripts/fill.js");
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  if (!fs.existsSync(PB)) return [["a fill's test entries by module and class", [["the plan-board template is there", false, PB]]]];
  let n = 0;
  const CACHE = "com.acme.testing.component.CacheTest", STORE = "com.acme.testing.component.StoreTest", REL = "com.acme.testing.integration.WireTest", NEW = "com.acme.testing.component.FreshTest";
  const entry = (cls, module, tests, set) => ({ class: cls, module, testSet: set || "component", tests });

  /* a stand-in board: laid by its sized event, then a fill writing its function, a row and its tests, the class CacheTest under two modules */
  const laid = () => {
    const root = path.join(sc, `t-${++n}`), folder = "docs/plans/93-response-cache", dir = path.join(root, ...folder.split("/"));
    fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true });
    const q = wr(path.join(sc, `req-${++n}.json`), js({ v: 1, action: "plan-board", github: "acme/widgets", event: "sized", folder, facts: { step: "research", baseline: "abc1234", title: "Response cache" } }));
    const a = run(APPLY, ["--event", q, "--worktree", root, "--no-gh", "--no-live", "--at", "2026-11-03T11:00:00Z", "--json"]);
    if (a.status !== 0) throw new Error("the foundation: " + (a.stdout || a.stderr).slice(0, 300));
    const B = { root, folder, dir };
    const f = fill(B, { function: "What this run does, from the issue.", rows: [{ id: "cache", name: "Cache", system: "cache", where: "cache/", gap: { kind: "missing", summary: "No cache.", ref: null }, options: [], verdict: null, asBuilt: { state: "pending", summary: "" } }],
      tests: { added: [entry(CACHE, "cache-core", 3), entry(CACHE, "cache-http", 5)], amended: [entry(STORE, "cache-core", 2)], relevant: [entry(REL, "cache-core", 4, "integration"), entry(REL, "cache-http", 6, "integration")] } });
    if (f.a.status !== 0) throw new Error("the stand-in's tests: " + js(f.S));
    return B;
  };
  const fill = (B, fields) => { const f = wr(path.join(sc, `fields-${++n}.json`), js(fields)), a = run(FILL, [B.dir, "--fields", f, "--json"]); return { a, S: parse(a) }; };
  const P = B => JSON.parse(rd(path.join(B.dir, "plan.json")));
  const files = B => ["plan.json", "dashboard.html", "plan.js"].map(f => { const p = path.join(B.dir, f); return fs.existsSync(p) ? rd(p) : null; }).join("\u0000");
  const list = (B, k) => ((P(B).tests || {})[k] || []).map(e => `${e.module || "-"}:${e.class.split(".").pop()}:${e.tests}`).join(",");

  guard("a fill's test entries on a board: one class under two modules is two entries, each named by its module", c => {
    const B = laid();
    c.push(["the stand-in holds CacheTest under two modules in tests.added", list(B, "added") === "cache-core:CacheTest:3,cache-http:CacheTest:5", list(B, "added")]);

    const up = fill(B, { tests: { added: [{ class: CACHE, module: "cache-core", tests: 4 }] } });
    c.push(["an update naming one module changes only that entry", up.a.status === 0 && list(B, "added") === "cache-core:CacheTest:4,cache-http:CacheTest:5", js([up.a.status, up.S.error, up.S.check, list(B, "added")])]);

    const was = files(B), amb = fill(B, { tests: { added: [{ class: CACHE, tests: 9 }] } });
    c.push(["a fill naming the class with no module, while two modules hold it, is refused, exit 2", amb.a.status === 2 && amb.S.fill === "refused", js([amb.a.status, amb.S.fill, amb.S.error])]);
    c.push(["…the refusal names the list, the class and both modules", /tests\.added/.test(amb.S.error || "") && (amb.S.error || "").includes(CACHE) && /cache-core/.test(amb.S.error || "") && /cache-http/.test(amb.S.error || ""), amb.S.error]);
    c.push(["…nothing written: plan.json, the page and plan.js as they were", files(B) === was, list(B, "added")]);
    const ambRm = fill(B, { tests: { added: [{ class: CACHE, $remove: true }] } });
    c.push(["a $remove naming the class with no module, while two modules hold it, is refused, nothing written", ambRm.a.status === 2 && files(B) === was, js([ambRm.a.status, ambRm.S.error, list(B, "added")])]);
    const ambRel = fill(B, { tests: { relevant: [{ class: REL, tests: 1 }] } });
    c.push(["the same in tests.relevant: refused, naming tests.relevant, nothing written", ambRel.a.status === 2 && /tests\.relevant/.test(ambRel.S.error || "") && files(B) === was, js([ambRel.a.status, ambRel.S.error])]);

    const uniq = fill(B, { tests: { amended: [{ class: STORE, tests: 6 }] } });
    c.push(["a fill naming a class with no module matches the one entry of that class in the list, its module kept", uniq.a.status === 0 && list(B, "amended") === "cache-core:StoreTest:6", js([uniq.a.status, uniq.S.error, list(B, "amended")])]);
    c.push(["…and the other lists are left as they were", list(B, "added") === "cache-core:CacheTest:4,cache-http:CacheTest:5" && list(B, "relevant") === "cache-core:WireTest:4,cache-http:WireTest:6", js([list(B, "added"), list(B, "relevant")])]);

    const rm = fill(B, { tests: { added: [{ class: CACHE, module: "cache-http", $remove: true }] } });
    c.push(["a $remove naming one module removes only that entry", rm.a.status === 0 && list(B, "added") === "cache-core:CacheTest:4", js([rm.a.status, rm.S.error, list(B, "added")])]);
    const rmRel = fill(B, { tests: { relevant: [{ class: REL, module: "cache-core", $remove: true }] } });
    c.push(["…in tests.relevant too", rmRel.a.status === 0 && list(B, "relevant") === "cache-http:WireTest:6", js([rmRel.a.status, rmRel.S.error, list(B, "relevant")])]);

    const now = fill(B, { tests: { added: [{ class: CACHE, tests: 7 }] } });
    c.push(["once the class is unique in the list, a fill with no module matches its one entry", now.a.status === 0 && list(B, "added") === "cache-core:CacheTest:7", js([now.a.status, now.S.error, list(B, "added")])]);
    const fresh = fill(B, { tests: { added: [{ class: NEW, module: "cache-http", testSet: "component", tests: 1 }] } });
    c.push(["a class with no entry of its own is appended, the others kept", fresh.a.status === 0 && list(B, "added") === "cache-core:CacheTest:7,cache-http:FreshTest:1", js([fresh.a.status, fresh.S.error, list(B, "added")])]);
  });

  guard("a fill naming a module, where the board holds the class with no module: the one entry updated, no second entry", c => {
    /* a board whose older entries carry no module, as an event with no module laid them: the stand-in's lists written whole by a fill
       that names no module, before the cases (every entry new, so each is appended as given) */
    const B = laid();
    const bare = fill(B, { tests: { added: [{ $remove: true, class: CACHE, module: "cache-core" }, { $remove: true, class: CACHE, module: "cache-http" }], amended: [{ $remove: true, class: STORE, module: "cache-core" }] } });
    const old = fill(B, { tests: { added: [{ class: CACHE, testSet: "component", tests: 3 }], amended: [{ class: STORE, testSet: "component", tests: 2 }, { class: CACHE, module: "cache-http", testSet: "component", tests: 1 }] } });
    c.push(["the stand-in holds CacheTest and StoreTest with no module", bare.a.status === 0 && old.a.status === 0 && list(B, "added") === "-:CacheTest:3" && list(B, "amended") === "-:StoreTest:2,cache-http:CacheTest:1", js([bare.a.status, old.a.status, old.S.error, list(B, "added"), list(B, "amended")])]);

    const up = fill(B, { tests: { added: [{ class: CACHE, module: "cache-core", tests: 4 }] } });
    c.push(["a fill naming a module updates the one entry of the class with no module, which takes the module", up.a.status === 0 && list(B, "added") === "cache-core:CacheTest:4", js([up.a.status, up.S.error, up.S.check, list(B, "added")])]);
    c.push(["…its other fields kept (its test set)", ((P(B).tests || {}).added || []).every(e => e.testSet === "component"), js((P(B).tests || {}).added)]);
    const again = fill(B, { tests: { added: [{ class: CACHE, module: "cache-core", tests: 4 }] } });
    c.push(["…and the same fill again matches it by module and class, still one entry", again.a.status === 0 && list(B, "added") === "cache-core:CacheTest:4", js([again.a.status, again.S.error, list(B, "added")])]);

    const two = fill(B, { tests: { amended: [{ class: STORE, module: "cache-core", tests: 5 }, { class: STORE, module: "cache-http", tests: 6 }] } });
    c.push(["two entries of the fill naming two modules: the first in its order takes the entry with no module, the second is appended", two.a.status === 0 && list(B, "amended") === "cache-core:StoreTest:5,cache-http:CacheTest:1,cache-http:StoreTest:6", js([two.a.status, two.S.error, list(B, "amended")])]);

    /* the entry of the class under another module (cache-http) is no match: the entry with no module is the one candidate */
    const other = laid();
    fill(other, { tests: { amended: [{ $remove: true, class: STORE, module: "cache-core" }] } });
    fill(other, { tests: { amended: [{ class: STORE, testSet: "component", tests: 2 }, { class: STORE, module: "cache-http", testSet: "component", tests: 7 }] } });
    const pick = fill(other, { tests: { amended: [{ class: STORE, module: "cache-core", tests: 3 }] } });
    c.push(["with the class also under another module, a fill naming a third updates the entry with no module, the other kept", pick.a.status === 0 && list(other, "amended") === "cache-core:StoreTest:3,cache-http:StoreTest:7", js([pick.a.status, pick.S.error, list(other, "amended")])]);
  });

  guard("a fill naming a module, where the class is held twice with no module: no unique match, appended as its own entry", c => {
    /* two entries of one key are a board check.js already fails (a class is in one list only); fill.js mergeFill() in memory, as the
       events' merge treats a match that is not unique: no match, the class added */
    const { mergeFill } = require(sk("plan/scripts/fill.js"));
    const board = { schema: "plan/1", kind: "issue", rows: [], tests: { added: [entry(CACHE, undefined, 3), entry(CACHE, undefined, 5)] } };
    board.tests.added.forEach(e => { delete e.module; });
    const m = mergeFill(board, { tests: { added: [{ class: CACHE, module: "cache-core", tests: 9 }] } }, null).plan;
    const got = m.tests.added.map(e => `${e.module || "-"}:${e.tests}`).join(",");
    c.push(["both entries with no module kept as they were, the fill's entry appended", got === "-:3,-:5,cache-core:9", got]);
  });

  guard("a fill's test entries on a row's unit.tests: by module and class, the refusal naming the row", c => {
    const { mergeFill, Refused } = require(sk("plan/scripts/fill.js"));
    const board = () => ({ schema: "plan/1", kind: "tracking", rows: [{ id: "u1", name: "Unit 1", unit: { n: 1, tests: { added: [entry(CACHE, "cache-core", 3), entry(CACHE, "cache-http", 5)] } }, asBuilt: { state: "pending" } }] });
    const ut = p => p.rows[0].unit.tests.added.map(e => `${e.module}:${e.tests}`).join(",");
    const rm = mergeFill(board(), { rows: [{ id: "u1", unit: { tests: { added: [{ class: CACHE, module: "cache-http", $remove: true }] } } }] }, null).plan;
    c.push(["a $remove naming one module removes only that entry", ut(rm) === "cache-core:3", ut(rm)]);
    const up = mergeFill(board(), { rows: [{ id: "u1", unit: { tests: { added: [{ class: CACHE, module: "cache-http", tests: 8 }] } } }] }, null).plan;
    c.push(["an update naming one module changes only that entry", ut(up) === "cache-core:3,cache-http:8", ut(up)]);
    let err = null; try { mergeFill(board(), { rows: [{ id: "u1", unit: { tests: { added: [{ class: CACHE, tests: 9 }] } } }] }, null); } catch (e) { err = e; }
    c.push(["a fill naming the class with no module, while two modules hold it, is refused", err instanceof Refused, err ? err.message : "not refused"]);
    c.push(["…naming the row, the list, the class and both modules", !!err && /^rows u1: unit\.tests\.added/.test(err.message) && err.message.includes(CACHE) && /cache-core/.test(err.message) && /cache-http/.test(err.message), err ? err.message : ""]);
    const one = board(); one.rows[0].unit.tests.added.pop();
    const m = mergeFill(one, { rows: [{ id: "u1", unit: { tests: { added: [{ class: CACHE, tests: 9 }] } } }] }, null).plan;
    c.push(["with the class unique, a fill with no module matches its one entry, its module kept", ut(m) === "cache-core:9", ut(m)]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wc-fill-tests");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out, targets: [{ name: "templates/work/dashboard.html", path: sk("templates/work/dashboard.html") }] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
