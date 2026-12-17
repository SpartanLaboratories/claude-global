// The cases of the system types and the adoption state on the state boards (system/RULES.md §2, §3, §5, §7, §9; system/scripts/systemtypes.js;
// dated 69), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-system-types.js.
// The registry's three fields and their checks (REGISTRY INVALID, the three warnings), a part taking its parent's values, delinquent worked out
// from the standard system's latest stable release read at the stamp (standardReleases: its reading, its pick among the repository's
// releases, its form, its warning, the time it was read on the card) and never recorded, the copy apply-state.js writes into state.json and its checks (STATE INVALID, STATE DISAGREES WITH REGISTRY); the
// templates' one block, the same text in the system and supersystem templates and the same values as systemtypes.js, its drawing run in a vm;
// each template's glue; the names against R-151's terms where the organization repository's checkout is at hand; and the probe.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

const B_START = "/* ---------- System types and adoption states (system/RULES.md §7, \"System type and adoption state\") ----------", B_END = "/* ---------- System types and adoption states: end ---------- */";

module.exports = function casesSystemTypes(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/"))), targets = (X && X.targets) || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const T = require(sk("system/scripts/systemtypes.js")), L = require(sk("system/scripts/statelib.js"));
  const SYS = rd(tp("templates/state/system.html")), SUP = rd(tp("templates/state/supersystem.html"));
  const block = h => { const a = h.indexOf(B_START), b = a < 0 ? -1 : h.indexOf(B_END, a); return a < 0 || b < 0 ? null : h.slice(a, b + B_END.length); };
  const repo = { slug: "repo", kind: "repo" };
  const reg = (...xs) => [repo, ...xs];
  const probs = all => T.registryProblems(all).map(x => x.replace(/^REGISTRY INVALID: /, ""));

  guard("the registry's fields: the tree, the property sheet, the adoption state, each checked", c => {
    const ok = reg({ slug: "net", kind: "system", systemType: "networking", propertySheet: { dataFormat: "JSON", apiStyle: "REST", protocol: "HTTP" }, adoption: { state: "unstandardized" } },
      { slug: "b", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/frame", artifact: "frame-core", version: "1.0.0-SNAPSHOT" }, additions: [{ what: "a", augmentationClass: "planned", ref: "o/frame#3" }, { what: "b", augmentationClass: "excluded", ref: "docs/x.md" }, { what: "c", augmentationClass: "unconsidered" }, { what: "d", augmentationClass: "partial" }] } },
      { slug: "d", kind: "system", systemType: "logging", adoption: { state: "declined", standard: { repo: "o/log", artifact: "log", version: "0.4.0" }, justification: "its own, which follows the logging Policy" } },
      { slug: "i", kind: "system", systemType: "testing", adoption: { state: "intended", standard: { repo: "o/test", artifact: "test-kit" } } },
      { slug: "n", kind: "system", systemType: "novel" });
    c.push(["records in their form raise nothing", !probs(ok).length, js(probs(ok))]);
    const one = (name, e, re) => { const p = probs(reg(e)); c.push([name, p.some(x => re.test(x)), js(p)]); };
    one("a type not in the tree", { slug: "x", kind: "system", systemType: "web" }, /systemType "web" is not a system type/);
    one("a property sheet with no type", { slug: "x", kind: "system", propertySheet: { dataFormat: "JSON" } }, /propertySheet is recorded with no system type/);
    one("a property its type's property sheet does not list", { slug: "x", kind: "system", systemType: "networking", propertySheet: { port: "80" } }, /propertySheet\.port is not a property its type's property sheet lists \(Data Format \(dataFormat\), API Style \(apiStyle\), Protocol \(protocol\)\)/);
    one("a property that is not a non-empty string", { slug: "x", kind: "system", systemType: "networking", propertySheet: { dataFormat: "" } }, /propertySheet\.dataFormat, the property Data Format, is not a non-empty string/);
    one("a state not recorded", { slug: "x", kind: "system", systemType: "build", adoption: { state: "adopted" } }, /adoption\.state "adopted" is not one of standard, augmented, declined, unstandardized, intended/);
    one("delinquent recorded by hand", { slug: "x", kind: "system", systemType: "build", adoption: { state: "delinquent", standard: { repo: "o/r", version: "2.0.0" } } }, /delinquent is never recorded/);
    one("an adoption state on a Novel system", { slug: "x", kind: "system", systemType: "novel", adoption: { state: "unstandardized" } }, /only a Traditional type has an adoption state/);
    one("an adoption state with no type", { slug: "x", kind: "system", adoption: { state: "unstandardized" } }, /with no system type/);
    one("a state that names a standard with none", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard" } }, /adoption\.standard is missing/);
    one("unstandardized naming a standard", { slug: "x", kind: "system", systemType: "build", adoption: { state: "unstandardized", standard: { repo: "o/r", version: "1" } } }, /recorded on unstandardized/);
    one("a standard that is not owner/repo", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "frame", artifact: "frame", version: "1.0.0" } } }, /is not owner\/repo/);
    one("a standard that names no system (no artifact)", { slug: "x", kind: "system", systemType: "build", adoption: { state: "intended", standard: { repo: "o/frame", version: "0.1.0" } } }, /adoption\.standard\.artifact undefined does not name the standard system/);
    one("an artifact that is no artifact", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "o/frame", artifact: "frame core", version: "1.0.0" } } }, /adoption\.standard\.artifact "frame core" does not name/);
    one("a version left out on a state but intended", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "o/frame", artifact: "frame" } } }, /adoption\.standard\.version is not a string \(system/);
    one("a version on intended that is not a string", { slug: "x", kind: "system", systemType: "build", adoption: { state: "intended", standard: { repo: "o/frame", artifact: "frame", version: 2 } } }, /adoption\.standard\.version is not a string \(optional on intended: leave it out\)/);
    one("declined with no justification", { slug: "x", kind: "system", systemType: "build", adoption: { state: "declined", standard: { repo: "o/r", version: "1.0.0" } } }, /declined gives its justification/);
    one("a justification on another state", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "o/r", version: "1.0.0" }, justification: "j" } }, /only declined gives one/);
    one("augmented with no additions", { slug: "x", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/r", version: "1.0.0" }, additions: [] } }, /augmented lists its additions/);
    one("additions on another state", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "o/r", version: "1.0.0" }, additions: [{ what: "a", augmentationClass: "partial" }] } }, /only augmented lists additions/);
    one("an augmentation class outside the four", { slug: "x", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/r", version: "1.0.0" }, additions: [{ what: "a", augmentationClass: "deviating" }] } }, /augmentationClass "deviating" is not one of/);
    one("planned with no ref", { slug: "x", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/r", version: "1.0.0" }, additions: [{ what: "a", augmentationClass: "planned" }] } }, /is of the augmentation class planned with no ref/);
    one("excluded with no ref", { slug: "x", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/r", version: "1.0.0" }, additions: [{ what: "a", augmentationClass: "excluded" }] } }, /is of the augmentation class excluded with no ref/);
    one("the property sheet's old name, systemTypeFacts, refused", { slug: "x", kind: "system", systemType: "networking", systemTypeFacts: { dataFormat: "JSON" } }, /systemTypeFacts is the old name of propertySheet: record it as propertySheet/);
    one("an old property key refused, its new one named", { slug: "x", kind: "system", systemType: "networking", propertySheet: { format: "JSON" } }, /propertySheet\.format is not a property .*; format is the old name of dataFormat: record it as dataFormat/);
    one("an addition's old classifier key refused", { slug: "x", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/r", version: "1.0.0" }, additions: [{ what: "a", classifier: "partial" }] } }, /additions\[0\]\.classifier is the old name of augmentationClass: record it as augmentationClass/);
    const rp = probs([{ slug: "repo", kind: "repo", systemType: "build" }]);
    c.push(["the repository's own entry records none of them", rp.some(x => /the repository's own entry records none/.test(x)), js(rp)]);
  });

  guard("a part takes its parent's values; the warnings", c => {
    const all = reg({ slug: "sup", kind: "supersystem", systemType: "networking", propertySheet: { dataFormat: "JSON" }, adoption: { state: "unstandardized" } }, { slug: "part", kind: "system", parent: "sup" }, { slug: "loose", kind: "system" }, { slug: "old", kind: "system", status: "archived" }, { slug: "tr", kind: "system", systemType: "primitive" });
    c.push(["a part takes its parent system's type, property sheet and adoption state", T.inherited(all, all[2], "systemType") === "networking" && js(T.stateFields(all, all[2])) === js({ systemType: "networking", propertySheet: { dataFormat: "JSON" }, adoption: { state: "unstandardized" } })]);
    c.push(["a part's property sheet is checked against its inherited type", !probs(reg({ slug: "sup", kind: "supersystem", systemType: "networking" }, { slug: "p", kind: "system", parent: "sup", propertySheet: { apiStyle: "REST" } })).length]);
    const w = T.registryWarnings(all, all).join("\n");
    c.push(["SYSTEM TYPE UNSET names a system with none of its own or inherited, an archived one excepted", /SYSTEM TYPE UNSET: loose records/.test(w) && !/UNSET:[^\n]*\bold\b/.test(w), w]);
    c.push(["ADOPTION STATE UNSET names a Traditional system with none", /ADOPTION STATE UNSET: tr is/.test(w), w]);
    c.push(["PROPERTY MISSING names each property its type's property sheet lists with no value, by its name and key, drawn as a gap", /PROPERTY MISSING: sup records no API Style \(apiStyle\), Protocol \(protocol\): its property sheet draws them as a gap/.test(w) && /PROPERTY MISSING: part records no API Style \(apiStyle\), Protocol \(protocol\)/.test(w), w]);
  });

  guard("delinquent: worked out by the board from the standard system's latest stable release, never recorded", c => {
    const rel = tag => ({ checkedAt: "2026-12-13T10:00:00Z", repos: { "o/r": { log: tag === undefined ? { error: "GitHub could not be read" } : { tag } } } });
    const sh = (a, r) => T.adoptionShown(a, r), it = v => ({ state: "intended", standard: { repo: "o/r", artifact: "log", ...(v === undefined ? {} : { version: v }) } });
    c.push(["intended toward a standard whose latest release is at 1.0 or above is shown delinquent, whatever version the record names", sh(it("0.4.0"), rel("v1.2.0")) === "delinquent" && sh(it("0.4.0"), rel("1.0")) === "delinquent" && sh(it("2.0.0"), rel("2.0.0+build.7")) === "delinquent" && sh(it("0.1.0"), rel("webtools-udp-2.0.1a")) === "delinquent" && sh(it("0.1.0"), rel("log-v1.0.0a")) === "delinquent"]);
    c.push(["a latest release below 1.0, a pre-release, or none published stays intended, whatever version the record names", sh(it("2.0.0"), rel("0.9.0")) === "intended" && sh(it("2.0.0"), rel("1.0.0-SNAPSHOT")) === "intended" && sh(it("2.0.0"), rel("v1.0.0-rc.1")) === "intended" && sh(it("2.0.0"), rel("webtools-feeds-0.9.0a")) === "intended" && sh(it("2.0.0"), rel("feeds-1.0.0-rc.2")) === "intended" && sh(it("2.0.0"), rel(null)) === "intended"]);
    c.push(["no reading, a failed one, a reading of another repository or of another system in it, a record naming no artifact, or a tag naming no version stays intended, never delinquent on a guess", sh(it("2.0.0")) === "intended" && sh(it("2.0.0"), rel(undefined)) === "intended" && sh({ state: "intended", standard: { repo: "o/other", artifact: "log", version: "2.0.0" } }, rel("2.0.0")) === "intended" && sh({ state: "intended", standard: { repo: "o/r", artifact: "feeds" } }, rel("2.0.0")) === "intended" && sh({ state: "intended", standard: { repo: "o/r" } }, rel("2.0.0")) === "intended" && sh(it("2.0.0"), rel("nightly")) === "intended" && T.releaseStanding(T.releaseOf(rel("nightly"), it("1"))) === "unread"]);
    c.push(["an intended record with no version is worked out alike", sh(it(), rel("1.1.0")) === "delinquent" && sh(it(), rel("0.3.0")) === "intended"]);
    c.push(["every other recorded state is shown as recorded", ["standard", "augmented", "declined", "unstandardized"].every(k => sh({ state: k, standard: { repo: "o/r", artifact: "log", version: "3.0.0" } }, rel("3.0.0")) === k)]);
    c.push(["a recorded delinquent is shown as nothing (and fails the registry)", sh({ state: "delinquent" }) === null]);
  });

  guard("the standard system's latest stable release: its pick among the repository's releases", c => {
    const tv = T.tagVersion;
    c.push(["a tag names the system by its artifact, a v before the version taken and the artifact's case ignored; a bare version names every system; another system's tag, or a longer name's, names none", tv("webtools-http-1.0.0", "webtools-http") === "1.0.0" && tv("log-v1.0.0a", "log") === "1.0.0a" && tv("WebTools-HTTP-2.0.0", "webtools-http") === "2.0.0" && tv("1.2.0", "any") === "1.2.0" && tv("v1.2.0", "any") === "1.2.0" && tv("webtools-udp-2.0.1a", "webtools-http") === null && tv("webtools-udp-2.0.1a", "webtools") === null && tv("webtools-http-nightly", "webtools-http") === null && tv("webtools-http-", "webtools-http") === null]);
    const wt = [{ tag: "webtools-udp-2.0.1a", at: "2026-11-23T00:03:20Z" }, { tag: "webtools-udp-2.0.1", at: "2026-11-09T03:10:06Z" }, { tag: "webtools-http-1.0.0", at: "2026-11-09T03:10:08Z" }, { tag: "webtools-feeds-1.0.0", at: "2026-11-09T03:10:10Z" }];
    c.push(["each system takes its own latest release, never the repository's latest of another system", T.pickRelease(wt, "webtools-http") === "webtools-http-1.0.0" && T.pickRelease(wt, "webtools-udp") === "webtools-udp-2.0.1a" && T.pickRelease(wt, "webtools") === null]);
    const mixed = [{ tag: "log-2.0.0", draft: true, at: "2026-12-10T00:00:00Z" }, { tag: "log-1.9.0-rc.1", prerelease: true, at: "2026-12-09T00:00:00Z" }, { tag: "log-1.1.0", at: "2026-12-01T00:00:00Z" }, { tag: "log-1.0.5", at: "2026-12-05T00:00:00Z" }, { tag: "log-0.9.0", at: "2026-11-01T00:00:00Z" }];
    c.push(["a stable release is no draft and no pre-release, and the latest is the one published last", T.pickRelease(mixed, "log") === "log-1.0.5" && T.pickRelease(mixed.filter(r => r.draft || r.prerelease), "log") === null && T.pickRelease([], "log") === null && T.pickRelease(undefined, "log") === null]);
    c.push(["a bare-version repository's release counts for each system in it", T.pickRelease([{ tag: "v1.4.0", at: "2026-12-01T00:00:00Z" }, { tag: "1.3.0", at: "2026-11-01T00:00:00Z" }], "frame-core") === "v1.4.0"]);
  });

  guard("the standard system's latest stable release, read at the stamp (standardReleases)", c => {
    const all = reg({ slug: "a", kind: "system", systemType: "logging", adoption: { state: "intended", standard: { repo: "o/log", artifact: "log", version: "0.1.0" } } },
      { slug: "p", kind: "system", parent: "a" },
      { slug: "b", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "o/frame", artifact: "frame", version: "1.0.0" } } },
      { slug: "z", kind: "system", status: "archived", systemType: "testing", adoption: { state: "intended", standard: { repo: "o/test", artifact: "test", version: "0.1.0" } } },
      { slug: "q", kind: "system", systemType: "failure", adoption: { state: "intended", standard: { repo: "o/fail", artifact: "fail" } } },
      { slug: "r", kind: "system", systemType: "testing", adoption: { state: "intended", standard: { repo: "o/log", artifact: "log-test" } } });
    const pairs = x => js(x.map(s => `${s.repo} ${s.artifact}`));
    c.push(["a system board reads its own intended record's standard system, a part its parent's; a supersystem or repository board every live intended one, two systems of one repository apart; no other state", pairs(T.releaseSystems(all, all[1])) === js(["o/log log"]) && pairs(T.releaseSystems(all, all[2])) === js(["o/log log"]) && pairs(T.releaseSystems(all, all[3])) === js([]) && pairs(T.releaseSystems(all, repo)) === js(["o/fail fail", "o/log log", "o/log log-test"])]);
    const reads = { "o/log": { releases: [{ tag: "log-v1.1.0", at: "2026-12-01T00:00:00Z" }, { tag: "log-test-0.2.0", at: "2026-12-02T00:00:00Z" }] }, "o/fail": { error: "GitHub could not be read", why: "gh: offline" } };
    let n = 0; const sys3 = T.releaseSystems(all, repo);
    const b1 = T.releasesBlock(sys3, null, { read: r => { n++; return reads[r]; }, now: Date.parse("2026-12-13T10:00:00Z"), memo: new Map() });
    c.push(["the block: checkedAt, each standard system's latest stable release by repository and artifact, a failed reading in its error form with one warning per repository, each repository read once", js(b1.block) === js({ checkedAt: "2026-12-13T10:00:00Z", repos: { "o/fail": { fail: { error: "GitHub could not be read" } }, "o/log": { log: { tag: "log-v1.1.0" }, "log-test": { tag: "log-test-0.2.0" } } } }) && b1.notes.length === 1 && /^warning: STANDARD RELEASE NOT READ: the releases of o\/fail: gh: offline; the board draws the recorded intended with a gap, never delinquent/.test(b1.notes[0]) && n === 2, js(b1)]);
    const b2 = T.releasesBlock(sys3, b1.block, { read: r => reads[r], now: Date.parse("2026-12-14T10:00:00Z"), memo: new Map() });
    const b3 = T.releasesBlock([{ repo: "o/log", artifact: "log" }], b1.block, { read: () => ({ releases: [{ tag: "log-1.2.0", at: "2026-12-14T00:00:00Z" }] }), now: Date.parse("2026-12-14T10:00:00Z"), memo: new Map() });
    const b4 = T.releasesBlock([{ repo: "o/log", artifact: "log" }], null, { read: () => ({ releases: [] }), memo: new Map() });
    c.push(["the same reading keeps its checkedAt (the same stamp twice writes nothing); a new one takes the time it was read; none published is null", b2.block.checkedAt === "2026-12-13T10:00:00Z" && b3.block.checkedAt === "2026-12-14T10:00:00Z" && b3.block.repos["o/log"].log.tag === "log-1.2.0" && b4.block.repos["o/log"].log.tag === null]);
    c.push(["no intended record, no block", T.releasesBlock([], b1.block, { read: () => { throw new Error("read"); }, memo: new Map() }).block === null]);
    const sp = sr => L.stateProblems({ slug: "a", asIs: { ref: "main", sha: "a", date: "2026-12-13" }, standardReleases: sr }).filter(x => /standardReleases/.test(x));
    const bad = { checkedAt: "x", repos: { log: { a: { tag: 1 } }, "o/x": { "a b": { tag: "1", error: "e" } } } };
    c.push(["the block in its form passes stateProblems(); one out of it fails (STATE INVALID), a block in the form before artifacts among them", !sp(b1.block).length && sp(bad).length === 5 && sp({ checkedAt: "2026-12-13T10:00:00Z", repos: { "o/log": { tag: "v1.0.0" } } }).length === 1 && sp({ checkedAt: "2026-12-13T10:00:00Z", repos: { "o/log": {} } }).length === 1, js(sp(bad))]);
    const sysW = T.releaseWarnings({ slug: "a", adoption: all[1].adoption }, "system", all), supW = T.releaseWarnings({ slug: "repo", standardReleases: b1.block }, "supersystem", all), okW = T.releaseWarnings({ slug: "a", adoption: all[1].adoption, standardReleases: b1.block }, "system", all);
    c.push(["STANDARD RELEASE NOT READ warns on an intended record drawn with no reading, or a failed one, an archived system excepted", /STANDARD RELEASE NOT READ: a \(o\/log log\)/.test(sysW.join()) && /STANDARD RELEASE NOT READ: q \(o\/fail fail\):/.test(supW.join()) && !/\bz \(/.test(supW.join()) && !/ a \(/.test(supW.join()) && !/ r \(/.test(supW.join()) && !okW.length, js({ sysW, supW, okW })]);
    const stub = process.env.TEMP || process.env.TMPDIR || "/tmp", gf = require("path").join(stub, `gh-release-stub-${process.pid}.js`);
    fs.writeFileSync(gf, [
      "const g=process.argv.slice(2),u=g[1]||'',L=o=>JSON.stringify(o)+'\\n';",
      "if(g[0]!=='api'||!g.includes('--paginate')||!g.includes('--jq')){process.stderr.write('stub: unexpected call');process.exit(3)}",
      "if(/^repos\\/o\\/rel\\/releases\\?/.test(u)){process.stdout.write(L({tag:'rel-1.3.0',draft:false,prerelease:false,at:'2026-12-01T00:00:00Z'})+L({tag:'rel-2.0.0-rc.1',draft:false,prerelease:true,at:'2026-12-02T00:00:00Z'}));process.exit(0)}",
      "if(/^repos\\/o\\/none\\/releases\\?/.test(u)){process.exit(0)}",
      "if(/^repos\\/o\\/odd\\/releases\\?/.test(u)){process.stdout.write('not json\\n');process.exit(0)}",
      "process.stderr.write('gh: Not Found (HTTP 404)');process.exit(1);", ""].join("\n"));
    const was = process.env.DASHBOARDS_GH; process.env.DASHBOARDS_GH = gf;
    let rr; try { rr = ["o/rel", "o/none", "o/gone", "o/odd"].map(T.readReleases); } finally { if (was === undefined) delete process.env.DASHBOARDS_GH; else process.env.DASHBOARDS_GH = was; try { fs.unlinkSync(gf); } catch (e) { /* left in the temp folder */ } }
    c.push(["readReleases: every release GitHub lists, with its draft and pre-release marks and when it was published; none where the repository publishes none; an error where it cannot be read or its answer cannot", js(rr[0]) === js({ releases: [{ tag: "rel-1.3.0", draft: false, prerelease: false, at: "2026-12-01T00:00:00Z" }, { tag: "rel-2.0.0-rc.1", draft: false, prerelease: true, at: "2026-12-02T00:00:00Z" }] }) && T.pickRelease(rr[0].releases, "rel") === "rel-1.3.0" && js(rr[1]) === js({ releases: [] }) && rr[2].error === "the standard repository could not be read" && rr[3].error === "GitHub's answer could not be read", js(rr)]);
    const wasV = process.env.DASHBOARDS_VERIFY, wasG = process.env.DASHBOARDS_GH; process.env.DASHBOARDS_VERIFY = "1"; delete process.env.DASHBOARDS_GH;
    let rv; try { rv = T.readReleases("o/r"); } finally { if (wasV === undefined) delete process.env.DASHBOARDS_VERIFY; else process.env.DASHBOARDS_VERIFY = wasV; if (wasG !== undefined) process.env.DASHBOARDS_GH = wasG; }
    c.push(["a verification reads no live GitHub", rv.error === "GitHub could not be read" && /verification reads no live GitHub/.test(rv.why), js(rv)]);
    const ap = rd(sk("system/scripts/apply-state.js")), cb = rd(sk("system/scripts/check-board.js"));
    c.push(["apply-state.js reads it at each stamp for every board that draws an intended record, and check-board.js warns on one not read", /T\.releasesBlock\(T\.releaseSystems\(R\.systems, e\), s\.standardReleases\)/.test(ap) && /if \(RB\.block\) \{/.test(ap) && /\.releaseWarnings\(s, kind, R\.systems\)/.test(cb)]);
  });

  guard("state.json: the copy at the stamp and its checks", c => {
    const e = { slug: "s", kind: "system", asIs: { ref: "main", sha: "a", date: "2026-12-13" }, systemType: "build", adoption: { state: "standard", standard: { repo: "o/frame", artifact: "frame", version: "1.0.0" } } }, all = reg(e);
    const s = { slug: "s", asIs: { ref: "main", sha: "a", date: "2026-12-13" }, ...T.stateFields(all, e) };
    c.push(["a copy in its form passes stateProblems()", !L.stateProblems(s).length, js(L.stateProblems(s))]);
    c.push(["a malformed copy fails it (STATE INVALID)", L.stateProblems({ ...s, adoption: { state: "delinquent" } }).some(x => /never recorded/.test(x)) && L.stateProblems({ ...s, systemType: "web" }).some(x => /not a system type/.test(x))]);
    c.push(["a copy under the property sheet's old name fails it", L.stateProblems({ ...s, systemTypeFacts: { dataFormat: "JSON" } }).some(x => /systemTypeFacts is the old name of propertySheet/.test(x))]);
    c.push(["the copy agrees with the registry", !L.stateVsRegistry(s, e, "system", all).length, js(L.stateVsRegistry(s, e, "system", all))]);
    const d = L.stateVsRegistry({ ...s, systemType: "logging" }, e, "system", all).map(x => x[0]), m = L.stateVsRegistry({ slug: "s", asIs: s.asIs }, e, "system", all).map(x => x[0]);
    c.push(["a difference, or a copy left out, disagrees with the registry (STATE DISAGREES WITH REGISTRY)", d.includes("systemType") && m.includes("systemType") && m.includes("adoption"), js({ d, m })]);
    const ap = rd(sk("system/scripts/apply-state.js")), cb = rd(sk("system/scripts/check-board.js"));
    c.push(["apply-state.js copies the three fields at the stamp, inherited values resolved, as it copies colour, and drops a copy under the old name", /T\.stateFields\(R\.systems, e\)/.test(ap) && /\["systemType", "propertySheet", "adoption"\]\.forEach\(k => \{ if \(want\[k\] !== undefined\) s\[k\] = want\[k\]; else delete s\[k\]; \}\); delete s\.systemTypeFacts;/.test(ap)]);
    c.push(["check-board.js runs the registry's checks and warnings, and compares the state with the registry it read", /T\.registryProblems\(all\)\.forEach/.test(cb) && /T\.registryWarnings\(all, drawn\)/.test(cb) && /L\.stateVsRegistry\(s, e, kind, R\.systems\)/.test(cb)]);
  });

  guard("the templates: one block, systemtypes.js's values, its drawing", c => {
    const a = block(SYS), b = block(SUP);
    c.push(["the system and supersystem templates carry the block, the same text in each", !!a && a === b, a ? "" : "no block"]);
    const ctx = vm.createContext({});
    vm.runInContext("var STATE={standardReleases:{checkedAt:\"2026-12-13T10:00:00Z\",repos:{\"o/log\":{log:{tag:\"log-v2.0.0\"},\"log-test\":{tag:\"log-test-0.4.0\"}},\"o/pre\":{pre:{tag:\"1.0.0-rc.1\"}},\"o/none\":{none:{tag:null}},\"o/err\":{err:{error:\"GitHub could not be read\"}},\"o/odd\":{odd:{tag:\"nightly\"}}}}};\n" + a + "\nthis.V={ST_TYPES,ST_CARDS,ST_PROPERTIES,ST_STATES,ST_AUGMENTATION_CLASSES};this.F={stShown,stAdoptionHtml,stPathText,stStateHtml,stReleaseRead,state:()=>STATE};", ctx);
    const V = JSON.parse(js(ctx.V));
    c.push(["its tree, property sheets, property names, states and augmentation classes are systemtypes.js's", js(V.ST_TYPES) === js(T.TYPES) && js(V.ST_CARDS) === js(T.CARDS) && js(V.ST_PROPERTIES) === js(T.PROPERTIES) && js(V.ST_STATES) === js(T.STATES) && js(V.ST_AUGMENTATION_CLASSES) === js(T.AUGMENTATION_CLASSES), js(V)]);
    const it = (r, art, v) => ({ state: "intended", standard: { repo: r, artifact: art === undefined ? r.split("/")[1] : art, ...(v === undefined ? {} : { version: v }) } });
    const S0 = JSON.parse(js(ctx.F.state())), shownSame = ["o/log", "o/pre", "o/none", "o/err", "o/odd", "o/missing"].map(r => it(r, undefined, "1.0.0")).concat([it("o/log", "log-test"), it("o/log", "feeds"), it("o/log", null), { state: "delinquent" }, { state: "standard", standard: { repo: "o/log", artifact: "log", version: "1.0.0" } }]).every(x => ctx.F.stShown(x) === T.adoptionShown(x, S0.standardReleases));
    c.push(["it works out delinquent as systemtypes.js does, from the board's own reading of the standard system's latest stable release, by repository and artifact", shownSame && ctx.F.stShown(it("o/log", "log", "0.1.0")) === "delinquent" && ctx.F.stShown(it("o/log", "log-test")) === "intended"]);
    c.push(["a type is drawn as its path from the top", ctx.F.stPathText("networking") === "Traditional › Common › Networking" && ctx.F.stPathText("build") === "Traditional › Meta › Build"]);
    const aug = ctx.F.stAdoptionHtml({ state: "augmented", standard: { repo: "o/frame", artifact: "frame-core", version: "1.0.0" }, additions: [{ what: "harness", augmentationClass: "planned", ref: "o/frame#3" }, { what: "lock", augmentationClass: "unconsidered" }] }, true);
    c.push(["augmented: its glyph and word, the standard system by its artifact with its version, each addition with its augmentation class Badge, a planned one dashed and linked to the standard's issue", /<i aria-hidden="true">≡\+<\/i> augmented/.test(aug) && /<code>frame-core<\/code> 1\.0\.0/.test(aug) && /<li class="planned">harness <span class="badge st-cls planned">planned<\/span> <a href="https:\/\/github\.com\/o\/frame\/issues\/3"/.test(aug) && /<li>lock <span class="badge st-cls">unconsidered<\/span><\/li>/.test(aug), aug]);
    const del = ctx.F.stAdoptionHtml(it("o/log", "log", "0.1.0"), true);
    c.push(["delinquent: its glyph in the warning mark, and what it was worked out from", /<span class="st-state warn"><i aria-hidden="true">≢<\/i> delinquent<\/span>/.test(del) && /<code>log<\/code> 0\.1\.0/.test(del) && /recorded intended; the standard's latest stable release, 2\.0\.0, is at 1\.0 or above/.test(del), del]);
    const ih = r => ctx.F.stAdoptionHtml(it(r, undefined, "1.0.0"), false);
    c.push(["intended: the standard system's latest stable release beside it, none published said, and a gap where the stamp did not read it or its tag names no version", /→≡<\/i> intended<\/span>/.test(ih("o/pre")) && /the standard's latest stable release: 1\.0\.0-rc\.1/.test(ih("o/pre")) && /the standard has published no stable release/.test(ih("o/none")) && /<span class="gap">the standard's latest stable release not read at the stamp<\/span>/.test(ih("o/err")) && /<span class="gap">the standard's latest stable release not read at the stamp<\/span>/.test(ih("o/missing")) && /<span class="gap">the standard's latest stable release, nightly, names no version<\/span>/.test(ih("o/odd")), ["o/pre", "o/none", "o/err", "o/odd"].map(ih).join(" | ")]);
    const nov = ctx.F.stAdoptionHtml(it("o/log", "log-test"), false);
    c.push(["an intended record with no version draws its artifact alone", /<code>log-test<\/code> <small>the standard's latest stable release: 0\.4\.0<\/small>/.test(nov) && !/undefined/.test(nov), nov]);
    c.push(["no other state says the standard's latest release", !/latest stable release/.test(ctx.F.stAdoptionHtml({ state: "standard", standard: { repo: "o/log", artifact: "log", version: "1.0.0" } }, true))]);
    const rd1 = ctx.F.stReleaseRead([it("o/log", "log"), it("o/err")]), rd2 = ctx.F.stReleaseRead([it("o/log", "log"), it("o/log", "log-test"), null]), rd0 = ctx.F.stReleaseRead([it("o/err"), it("o/missing"), { state: "standard", standard: { repo: "o/log", artifact: "log", version: "1.0.0" } }]);
    c.push(["the card says when the stamp read the release, as the consumers reading says its own, only where it drew an intended record whose release was read", /^<p class="st-read"><small>the standard's latest stable release read 2026-12-13T10:00:00Z<\/small><\/p>$/.test(rd1) && /the standards' latest stable releases read /.test(rd2) && rd0 === "", js({ rd1, rd2, rd0 })]);
    c.push(["declined shows its justification on a system board, and a supersystem Row only the state", /<p>its own<\/p>/.test(ctx.F.stAdoptionHtml({ state: "declined", standard: { repo: "o/r", artifact: "r", version: "1.0.0" }, justification: "its own" }, true)) && !/its own/.test(ctx.F.stAdoptionHtml({ state: "declined", standard: { repo: "o/r", artifact: "r", version: "1.0.0" }, justification: "its own" }, false))]);
    c.push(["no status glyph and no status colour but delinquent's warning mark", !/[✓✕!]/.test(V.ST_STATES.map(s => s.g).join("")) && V.ST_STATES.filter(s => s.warn).map(s => s.k).join() === "delinquent"]);
  });

  guard("each template's glue", c => {
    c.push(["the system board draws the Tag before the as-is stamp, its type's property sheet where it has one, each property by its name, and the Adoption state card of a Traditional type, from state.json", /function renderTypes\(\)\{/.test(SYS) && /c\.id="chip-type"/.test(SYS) && /<span class="ck">system type<\/span>/.test(SYS) && /if\(card\) G\.insertAdjacentHTML/.test(SYS) && /\.name\)\} property sheet<\/h3>/.test(SYS) && /<dt>\$\{stEsc\(ST_PROPERTIES\[k\]\|\|k\)\}<\/dt>/.test(SYS) && /if\(stTraditional\(S\.systemType\)\) G\.insertAdjacentHTML/.test(SYS) && /\$\{stReleaseRead\(\[S\.adoption\]\)\}<\/div>/.test(SYS) && /\nrenderTypes\(\);\n/.test(SYS)]);
    c.push(["the supersystem board draws the Adoption state card (its own single state, then only the subsystems with one of their own; on the repository state board the systems that record one), and a property sheet per type that has one, each property headed by its name, only once a system records a type", /function renderTypeCards\(\)\{/.test(SUP) && /if\(!stAny\(\)\) return;/.test(SUP) && /\.name\)\} property sheet <small>/.test(SUP) && /<th scope="col">\$\{stEsc\(ST_PROPERTIES\[k\]\|\|k\)\}<\/th>/.test(SUP) && /const ad=stAdoptionRows\(SYSTEMS,STATE\)/.test(SUP) && /subsystems with an adoption state of their own/.test(SUP) && /no system records an adoption state/.test(SUP) && /\$\{stReleaseRead\(\[own\?stOf\(ad\.me,"adoption"\):null,\.\.\.ad\.rows\.map\(s=>s\.adoption\)\]\)\}<\/div>/.test(SUP) && !/no adoption state applies/.test(SUP) && /\nrenderTypeCards\(\);\n/.test(SUP)]);
    /* the card's rule run in a vm: the template's stAdoptionRows() against systemtypes.js adoptionRows() */
    { const a0 = SUP.indexOf("const stAdoptionRows=(all,state)=>{"), a1 = SUP.indexOf("\n/* The Systems tab", a0);
      const reg3 = [{ slug: "repo", kind: "repo" }, { slug: "sup", kind: "supersystem", systemType: "logging", adoption: { state: "unstandardized" } }, { slug: "s1", kind: "system", parent: "sup", adoption: { state: "unstandardized" } }, { slug: "s2", kind: "system", parent: "sup" }, { slug: "s3", kind: "system", parent: "s2", systemType: "build", adoption: { state: "unstandardized" } }, { slug: "s4", kind: "system", parent: "sup", status: "archived", systemType: "build", adoption: { state: "unstandardized" } }, { slug: "o", kind: "system", systemType: "build", adoption: { state: "unstandardized" } }, { slug: "nv", kind: "system", systemType: "novel" }];
      const ctx3 = vm.createContext({}); let err = "", tpl = null;
      try { vm.runInContext(SUP.slice(a0, a1) + "\nthis.f=stAdoptionRows;", ctx3); const sys = reg3.filter(s => s.kind !== "repo"); tpl = { sup: ctx3.f(sys, { slug: "sup" }), repo: ctx3.f(sys, { slug: "repo" }) }; } catch (e) { err = e.message; }
      const names = r => r ? `${r.me ? r.me.slug : "-"}:${r.rows.map(s => s.slug).join(",")}` : "";
      const js1 = names(T.adoptionRows(reg3, reg3[1])), js2 = names(T.adoptionRows(reg3, reg3[0]));
      c.push(["the card's rows: on a supersystem board its own state, then the subsystems under it at any depth with their own record, a part taking its parent's and an archived one left out; on the repository state board every live system with its own; the template and systemtypes.js alike", !err && js1 === "sup:s1,s3" && js2 === "-:sup,s1,s3,o" && names(tpl.sup) === js1 && names(tpl.repo) === js2, err || JSON.stringify({ js1, js2, tpl: tpl && [names(tpl.sup), names(tpl.repo)] })]);
      c.push(["the release is read for what the card draws: the supersystem's own, then its rows", JSON.stringify(T.adoptionsDrawn(reg3, reg3[1]).map(x => x[0])) === JSON.stringify(["sup", "s1", "s3"]) && JSON.stringify(T.adoptionsDrawn(reg3, reg3[0]).map(x => x[0])) === JSON.stringify(["sup", "s1", "s3", "o"])]); }
    c.push(["the Systems Tab's group by switch: off, the present grouping; on, by system type nested along the type tree, the unset last", /function sysGroupSwitch\(\)\{/.test(SUP) && /group by system type/.test(SUP) && /let SYS_BY_TYPE=false;/.test(SUP) && /const tyNode=k=>\{/.test(SUP) && /<div class="sysnest">/.test(SUP) && /#syscards \.sysnest\{/.test(SUP)]);
    /* the nesting run in a vm: the template's own lines from byType to the tree's drawing, on a registry of typed, untyped, part and archived systems */
    { const s0 = SUP.indexOf("  const byType=SYS_BY_TYPE"), s1 = SUP.indexOf("  $(\"#syscards\").outerHTML=", s0);
      const reg2 = [{ slug: "repo", kind: "repo" }, { slug: "b1", name: "B1", kind: "system", systemType: "build" }, { slug: "b2", name: "B2", kind: "system", systemType: "build" }, { slug: "lg", name: "LG", kind: "system", systemType: "logging" }, { slug: "mt", name: "MT", kind: "system", systemType: "meta" }, { slug: "nw", name: "NW", kind: "system", systemType: "networking" }, { slug: "nv", name: "NV", kind: "system", systemType: "novel" }, { slug: "un", name: "UN", kind: "system" }, { slug: "pt", name: "PT", kind: "system", parent: "b1", systemType: "novel" }, { slug: "ar", name: "AR", kind: "system", systemType: "build", status: "archived" }];
      const ctx2 = vm.createContext({ SYSTEMS: reg2, SYS_BY_TYPE: true, VISIBILITY: [], visOf: () => "unset", esc: x => String(x), sysBlock: s => `[${s.slug}]` });
      let out = "", err = "";
      try { vm.runInContext(block(SUP) + "\nconst bySlug=x=>SYSTEMS.find(s=>s.slug===x);const top=s=>s.kind!==\"repo\"&&!(bySlug(s.parent)&&bySlug(s.parent).kind!==\"repo\");\n" + SUP.slice(s0, s1) + "\nthis.out=tyTree.map(tyHtml).join(\"\");", ctx2); out = ctx2.out; } catch (e) { err = e.message; }
      const flat = out.replace(/<span class="st-typechip">([^<]+)<\/span> <small>[^<]*· (\d+) systems?<\/small>/g, "($1 $2)").replace(/<div class="sysgroup">|<div class="syscards">|<\/div>/g, "").replace(/<div class="sysnest">/g, "{").replace(/\}/g, "");
      const want = "(Traditional 5){(Meta 4)[mt]{(Build 2)[b1][b2](Logging 1)[lg](Common 1){(Networking 1)[nw](Novel 1)[nv](system type not set 1)[un]";
      c.push(["nested: each type's group inside its supertype's up to Traditional or Novel, every level drawn, a type with no system left out, a type's own systems before its subtypes, a part with its top-level system, an archived one apart, the unset last", !err && flat === want, err || flat]); }
    c.push(["the block stands before the Systems Tab's first drawing on the supersystem board", SUP.indexOf(B_START) < SUP.indexOf("\nrenderSystems();\n")]);
    c.push(["both Guarantees Legends take the block's entries", [SYS, SUP].every(h => /put\(G,"guarantees-key",\[swatches\(G,"swk"\),\.\.\.\(typeof stLegend==="function"\?stLegend\(G\):\[\]\),/.test(h))]);
  });

  guard("the names: R-151's terms", c => {
    const root = process.env.SPARTAN_ORG_POLICIES, f = root && path.join(root, "policy", "nomenclature", "systems.md");
    if (!f || !fs.existsSync(f)) { c.push(["the organization repository's checkout is not at hand: the names are not compared", true, "skipped"]); return; }
    const terms = new Set([...rd(f).matchAll(/\{"term":"([^"]+)"/g)].map(m => m[1]));
    const names = [...T.TYPES.map(t => t.name), ...T.STATES.map(s => s.k), ...T.AUGMENTATION_CLASSES, ...Object.values(T.PROPERTIES), "system type", "adoption state", "property sheet", "property", "addition", "augmentation class"];
    const miss = names.filter(n => !terms.has(n));
    c.push(["every type, state, augmentation class and property name, and \"system type\", \"adoption state\", \"property sheet\", \"property\", \"addition\" and \"augmentation class\", is a term of policy/nomenclature/systems.md", !miss.length, miss.join(", ")]);
  });

  guard("the probe (features.js, system-types)", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "system-types");
    c.push(["the probe is there, dated 69, for the state boards, with a reason on the others", !!f && f.since === 69 && js(f.types) === js(["system", "supersystem"]) && ["plan-board", "work-board"].every(k => f.notFor && f.notFor[k])]);
    c.push(["it passes both templates, and fails each with its block gone", !!f && f.test(SYS, "system") === true && f.test(SUP, "supersystem") === true && f.test(SYS.split("const ST_TYPES=[").join("const XX=["), "system") !== true && f.test(SUP.split("function sysGroupSwitch(){").join("function x(){"), "supersystem") !== true]);
  });
  return groups;
};

if (require.main === module) {
  let fails = 0;
  module.exports({}).forEach(([title, cases]) => { console.log(title); cases.forEach(([name, ok, detail]) => { if (!ok) fails++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`); }); });
  console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
}
