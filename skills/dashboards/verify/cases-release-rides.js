// The cases of release.rides (plan/RULES.md §2, the release field and the Consequences Tab, §8, its fails and warnings; dated 67 in the
// feature probes), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-release-rides.js [--out <dir>].
// A change that lands into a version already set and not yet released on the branch it lands into, and is released with it, carries
// release.rides: "<version>", that version, in place of release.version: no version moves, and the release warnings are quiet.
// 1. check.js on an issue board: without the mark a change with downstream effects and no bump draws both release warnings; the mark quiets
//    them and says why; a mark that is not a version fails; the mark beside a bump other than none, beside release.version, or beside
//    release.unreleased or release.nothingPublished, warns.
// 2. check.js on a tracking board: a unit entry's release takes the mark too, held to the same form.
// 3. The template: the Consequences Tab's version Badge reads "rides <version>, unreleased" in place of the version (releaseWords(), run
//    outside a browser), a unit Card's the same; the Tab, the unit Card and the inspector draw it through releaseWords(); the Legend says
//    what it means; plan.json's impact comment names the mark; no grade in any of it.
// 4. The feature probe (release-rides): found on the issue-board template, missed on one without it, for the issue and tracking boards
//    only, and why the others do not fit.
// 5. The fixture boards for a browser check, kept under <out>/release-rides/fixtures/, and the Badge in a browser (--browser).
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");

module.exports = function casesReleaseRides(X) {
  const { sk, out, targets } = X;
  const NEEDS_BROWSER = X.NEEDS_BROWSER || "needs a browser: not run (verify-templates.js --browser runs it)";
  const lib = require(sk("plan/scripts/lib.js")), F = require(sk("system/scripts/features.js")), LR = require(sk("system/scripts/levelrefs.js"));
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const PT = rd(tp("templates/work/dashboard.html"));
  const withData = X.withData || ((html, id, json) => { const m = new RegExp(`<script type="application/json" id="${id}">[\\s\\S]*?</script>`).exec(html); return m ? html.replace(m[0], () => `<script type="application/json" id="${id}">${String(json).replace(/<\//g, "<\\/")}</script>`) : html; });
  const EMBED = sk("plan/scripts/embed.js"), CHECK = sk("plan/scripts/check.js");
  const sc = path.join(out, "release-rides"); fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const env = { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_NO_WATCHER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") };
  const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env });
  const EX = JSON.parse(rd(sk("plan/examples/38-handshake-empty-name/plan.json"))), TRK = JSON.parse(rd(sk("verify/fixtures/tracking.plan.json")));
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const lines = (r, re) => (r.stdout || "").split(/\r?\n/).filter(l => re.test(l)).join(" | ");
  /* check.js on a board written into a scratch repository (embed.js first, as at every event) */
  const tree = path.join(sc, "tree");
  const EXD = "plan/examples/38-handshake-empty-name";
  const chk = d => { const dir = path.join(tree, ...String(d.folder).split("/")); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    if (d.folder === EX.folder) fs.readdirSync(sk(EXD)).filter(f => /\.md$/.test(f) || f === "research").forEach(f => fs.cpSync(sk(EXD + "/" + f), path.join(dir, f), { recursive: true }));
    wr(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); wr(path.join(dir, "dashboard.html"), PT); run(EMBED, [dir]); return run(CHECK, [dir, "--root", tree]); };
  const FEATURE_LINE = ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
  const RELEASE_WARN = /takes a feat: release|says explicitly that it has no downstream effect/;
  /* an issue board on a small feature's steps line, its change with downstream effects and no version bump, landing into a version already set */
  const issue = m => { const d = copy(EX); d.wip.steps = FEATURE_LINE.slice();
    d.impact = { basis: "as-built", summary: "Verification case: the change adds a helper to the next major version, already set and not yet released on its branch.", none: null,
      release: { bump: "none", note: "released with the next major version", ...(m || {}) },
      downstream: [{ who: "the library's consumers", kind: "consumer", effect: "additive", summary: "Verification case: a consumer of the next major version finds the helper.", system: d.systems[0].slug }],
      adaptation: [], api: [{ surface: "Helper.parse()", change: "added", tier: "stable-core", summary: "Verification case: a new helper." }], conversion: [], changes: [], source: "impact.md" }; return d; };

  /* ---------- 1. check.js on an issue board ---------- */
  guard("check.js: release.rides on an issue board quiets the release warnings, says why, and is held to its form", c => {
    const c0 = chk(issue({ version: null })), c1 = chk(issue({ rides: "3.0.0" }));
    c.push(["without the mark: a change with downstream effects and no bump draws the release warning", /takes a feat: release/.test(c0.stdout), lines(c0, /release|feat/)]);
    c.push(["release.rides quiets them and says why; the board passes", c1.status === 0 && !RELEASE_WARN.test(c1.stdout) && /release\.rides — the change rides 3\.0\.0, already set and not yet released/.test(c1.stdout), lines(c1, /release|feat|^FAIL/)]);
    const noEff = issue({ rides: "3.0.0" }); noEff.impact.downstream = []; noEff.impact.api = [];
    const bare = copy(noEff); delete bare.impact.release.rides;
    const cb = chk(bare), cn = chk(noEff);
    c.push(["with no downstream effect and no none statement: the warning without the mark, the mark in its stead quiet", /says explicitly that it has no downstream effect/.test(cb.stdout) && cn.status === 0 && !RELEASE_WARN.test(cn.stdout), lines(cb, /release/) + " || " + lines(cn, /release|^FAIL/)]);
    [["true", true], ["a word", "next"], ["an empty string", ""], ["a version with a prefix", "v3.0.0"]].forEach(([what, v]) => {
      const r = chk(issue({ rides: v }));
      c.push([`a mark that is not a version fails: ${what}`, r.status === 1 && /FAIL .*impact\.release\.rides is the version the change rides/.test(r.stdout), lines(r, /^FAIL/)]);
    });
    const pre = chk(issue({ rides: "3.0.0-rc.1" }));
    c.push(["a pre-release version is a version", pre.status === 0 && /release\.rides — the change rides 3\.0\.0-rc\.1/.test(pre.stdout), lines(pre, /rides|^FAIL/)]);
    const bumped = chk(issue({ rides: "3.0.0", bump: "feat" }));
    c.push(["the mark beside a bump other than none warns: keep bump none, or drop the mark", /impact\.release\.rides says the change rides 3\.0\.0, already set and not yet released, so no version moves, but its bump is feat: keep bump "none"/.test(bumped.stdout), lines(bumped, /rides/)]);
    const both = chk(issue({ rides: "3.0.0", version: "3.0.0" }));
    c.push(["the mark beside release.version warns: it stands in the version's place", /impact\.release\.rides stands in place of impact\.release\.version: the change rides 3\.0\.0; drop impact\.release\.version/.test(both.stdout), lines(both, /rides/)]);
    const nul = chk(issue({ rides: "3.0.0", version: null }));
    c.push(["…a version left null is no version: nothing said", nul.status === 0 && !/stands in place of/.test(nul.stdout), lines(nul, /rides|^FAIL/)]);
    const un = chk(issue({ rides: "3.0.0", unreleased: true })), np = chk(issue({ rides: "3.0.0", nothingPublished: true }));
    c.push(["the mark beside release.unreleased warns: keep one of the two", /impact\.release\.rides says the change rides 3\.0\.0, but release\.unreleased marks a new artifact whose first release is its own: keep one of the two/.test(un.stdout), lines(un, /rides/)]);
    c.push(["the mark beside release.nothingPublished warns: keep one of the two", /impact\.release\.rides says the change rides 3\.0\.0, a version to be released, but release\.nothingPublished says it touches no published artifact: keep one of the two/.test(np.stdout), lines(np, /rides/)]);
  });

  /* ---------- 2. check.js on a tracking board's unit entries ---------- */
  guard("check.js: a unit entry's release takes the mark too, held to the same form", c => {
    const trk = m => { const d = copy(TRK); const e = d.impact.units.find(u => u.unit === "build-logic"); e.release = { bump: "none", ...(m || {}) }; return d; };
    const at = 'impact\\.units\\[0\\]';
    const c0 = chk(trk({ rides: "3.0.0" }));
    c.push(["a unit entry with the mark and no bump: nothing said of it, the board passes", c0.status === 0 && !new RegExp(`${at}\\.release`).test(c0.stdout), lines(c0, /units\[0\]|^FAIL/) || "quiet"]);
    const c1 = chk(trk({ rides: "three" }));
    c.push(["a unit entry's mark that is not a version fails", c1.status === 1 && new RegExp(`FAIL .*${at}\\.release\\.rides is the version the unit rides`).test(c1.stdout), lines(c1, /^FAIL/)]);
    const c2 = chk(trk({ rides: "3.0.0", bump: "fix" }));
    c.push(["a unit entry's mark beside a bump other than none warns", new RegExp(`warn .*${at}\\.release\\.rides says the unit rides 3\\.0\\.0, .*but its bump is fix: keep bump "none"`).test(c2.stdout), lines(c2, /rides/)]);
    const c3 = chk(trk({ rides: "3.0.0", version: "3.0.0" }));
    c.push(["a unit entry's mark beside its version warns", new RegExp(`warn .*${at}\\.release\\.rides stands in place of ${at}\\.release\\.version`).test(c3.stdout), lines(c3, /rides/)]);
    const c4 = chk(trk({ rides: "3.0.0", nothingPublished: true })), c5 = chk(trk({ rides: "3.0.0", unreleased: true }));
    c.push(["a unit entry's mark beside release.nothingPublished or release.unreleased warns", new RegExp(`warn .*${at}\\.release\\.rides .*release\\.nothingPublished .*keep one of the two`).test(c4.stdout) && new RegExp(`warn .*${at}\\.release\\.rides .*release\\.unreleased .*keep one of the two`).test(c5.stdout), lines(c4, /rides/) + " || " + lines(c5, /rides/)]);
  });

  /* ---------- 3. the template ---------- */
  guard("the template: the version Badge reads \"rides <version>, unreleased\" in place of the version, on the Tab, the unit Card and its inspector, and the Legend says what it means", c => {
    const L = PT.split("\n");
    const def = name => { const i = L.findIndex(l => l.startsWith(`const ${name}=`) || l.startsWith(`function ${name}(`)); if (i < 0) throw new Error(`the template defines no ${name}`);
      let j = i + 1; while (j < L.length && /^\s/.test(L[j])) j++; return L.slice(i, j).join("\n"); };
    const box = {}; vm.createContext(box); vm.runInContext(["UNRELEASED", "NOTHING_PUBLISHED", "ridesOf", "IMP_BUMP", "releaseWords"].map(def).join("\n") + "\nthis.api={releaseWords};", box);
    const W = box.api.releaseWords;
    c.push(["releaseWords(): the bump, then \"rides <version>, unreleased\", the version not drawn beside it", W({ bump: "none", rides: "3.0.0" }) === "no version moves · rides 3.0.0, unreleased" && W({ bump: "none", rides: "3.0.0", version: "3.0.0" }) === "no version moves · rides 3.0.0, unreleased",
      js([W({ bump: "none", rides: "3.0.0" }), W({ bump: "none", rides: "3.0.0", version: "3.0.0" })])]);
    c.push(["…the same on a unit Card", W({ bump: "none", rides: "3.0.0" }, true) === "no version moves · rides 3.0.0, unreleased", W({ bump: "none", rides: "3.0.0" }, true)]);
    c.push(["…a release with no mark still draws its version, and a mark that is no text is not drawn", W({ bump: "fix", version: "2.0.1" }) === "fix · a bugfix release · 2.0.1" && W({ bump: "none", rides: true, version: "2.0.1" }) === "no version moves · 2.0.1" && W({ bump: "none", rides: " " }) === "no version moves",
      js([W({ bump: "fix", version: "2.0.1" }), W({ bump: "none", rides: true, version: "2.0.1" }), W({ bump: "none", rides: " " })])]);
    const imp = def("renderImpact"), unit = def("impUnitCard"), insp = def("inspectImpact");
    c.push(["the Tab's head, the unit Card and the inspector draw it through releaseWords()", /version · \$\{esc\(releaseWords\(rel\)\)\}/.test(imp) && /esc\(releaseWords\(e\.release,true\)\)/.test(unit) && /<dt>Version<\/dt><dd>\$\{esc\(releaseWords\(e\.release\)\)\}/.test(insp), "renderImpact · impUnitCard · inspectImpact"]);
    const LEG = "rides …, unreleased: the change lands into the version named, already set and not yet released, and is released with it, so no version moves";
    c.push(["the Legend says what the mark means where it drew it, on the version Badge or a unit Card's", imp.includes(`\${relRides?"; ${LEG}":""}`) && imp.includes("const relRides=ridesOf(rel)||units.some("), "renderImpact: the impact key"]);
    const words = ["rides 3.0.0, unreleased", LEG].join(" ");
    c.push(["no grade in the Badge or the Legend", !LR.levelRefs(words).length, words]);
    const cm = JSON.parse(rd(tp("templates/work/plan.json"))).impact.$comment;
    c.push(["plan.json's impact comment names the mark, its place and its words", cm.includes('release.rides: "<version>" (optional) marks a change that lands into a version already set and not yet released on the branch it lands into') && cm.includes("the mark stands in place of release.version") && cm.includes("A unit entry's release (units[], below) takes any of the marks") && !LR.levelRefs(cm).length, cm.slice(cm.indexOf("release.rides"), cm.indexOf("release.rides") + 400)]);
  });

  /* ---------- 4. the feature probe ---------- */
  guard("the feature probe: the version Badge's rides on the issue and tracking boards, and why the other types do not fit", c => {
    const f = F.FEATURES.find(x => x.id === "release-rides");
    c.push(["the probe is there, dated 67, for the plan boards only, and says why the others do not fit", !!f && f.since === 67 && js(f.types) === js(["plan-board"]) && ["system", "supersystem", "work-board"].every(k => typeof (f.notFor || {})[k] === "string"), js(f && { since: f.since, types: f.types, notFor: f.notFor })]);
    c.push(["it finds the feature on the template", !!f && f.test(PT, "plan-board") === true, f ? String(f.test(PT, "plan-board")) : "no probe"]);
    const old = PT.replace(/\nconst ridesOf=[^\n]*/, "").replace(/,ridesOf\(rel\)\?`rides \$\{rel\.rides\.trim\(\)\}, unreleased`:"",ridesOf\(rel\)\?"":rel\.version\|\|""/, ',rel.version||""');
    c.push(["it misses it on a template without it", !!f && f.test(old, "plan-board") !== true, f ? String(f.test(old, "plan-board")).slice(0, 200) : "no probe"]);
  });

  /* ---------- 5. the fixture boards for a browser check ---------- */
  guard("the fixture boards for a browser check, and the Badge in a browser", c => {
    const fx = path.join(sc, "fixtures"), laid = {};
    const lay = (name, d) => { const dir = path.join(fx, name), f = wr(path.join(dir, "dashboard.html"), withData(PT, "plan", JSON.stringify(d, null, 2)));
      wr(path.join(dir, "plan.js"), lib.sidecarText("plan", JSON.stringify(d, null, 2))); return f; };
    const marked = issue({ rides: "3.0.0" }); marked.title = "Verification case: rides 3.0.0";
    const tk = copy(TRK); tk.impact.units.find(u => u.unit === "build-logic").release = { bump: "none", rides: "3.0.0", note: "released with the next major version" };
    laid["issue board, riding 3.0.0 (the Consequences Tab)"] = lay("issue-rides", marked);
    laid["tracking board, a unit entry riding 3.0.0 (the Consequences Tab, Units)"] = lay("tracking-unit-rides", tk);
    c.push(["the fixture boards are laid", Object.values(laid).every(f => fs.existsSync(f)), Object.entries(laid).map(([w, f]) => `${w}: ${f}`).join(" | ")]);
    const { dumpDom, inner, chrome } = X;
    if (!chrome || !dumpDom) { c.push(["the Consequences Tab draws the Badge and the Legend entry in a browser", false, NEEDS_BROWSER]); return; }
    const text = h => (h || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    const d1 = dumpDom(laid["issue board, riding 3.0.0 (the Consequences Tab)"], "impact"), body = text(inner(d1, '<div[^>]*id="impact-body"[^>]*>', "div")), key = text(inner(d1, '<div class="legend" id="impact-key">', "div"));
    c.push(["the Tab's version Badge reads rides 3.0.0, unreleased, and the Legend says what it means", /version · no version moves · rides 3\.0\.0, unreleased/.test(body) && /rides …, unreleased: the change lands into the version named/.test(key), body.slice(0, 160) + " · " + key.slice(0, 200)]);
    const d2 = dumpDom(laid["tracking board, a unit entry riding 3.0.0 (the Consequences Tab, Units)"], "impact");
    c.push(["the tracking board's unit Card reads rides 3.0.0, unreleased", /no version moves · rides 3\.0\.0, unreleased/.test(text(inner(d2, '<div[^>]*id="impact-body"[^>]*>', "div"))), "impact-body"]);
  });
  return groups;
};

/* on its own, with no browser: the case groups against the skill's own templates */
if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-release-rides");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const NB = "needs a browser: not run (verify-templates.js --browser runs it)";
  const targets = ["templates/work/dashboard.html", "templates/work/board.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets, NEEDS_BROWSER: NB }).forEach(([what, cases]) => { const nr = cases.filter(x => x[2] === NB), b = cases.filter(x => !x[1] && !nr.includes(x)); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length - nr.length}/${cases.length - nr.length} cases${nr.length ? ` · not run without a browser: ${nr.length}` : ""}`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
