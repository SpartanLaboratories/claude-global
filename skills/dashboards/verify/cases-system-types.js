// The cases of the system types and the adoption state on the state boards (system/RULES.md §2, §3, §5, §7, §9; system/scripts/systemtypes.js;
// dated 69), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-system-types.js.
// The registry's three fields and their checks (REGISTRY INVALID, the three warnings), a part taking its parent's values, delinquent worked out
// and never recorded, the copy apply-state.js writes into state.json and its checks (STATE INVALID, STATE DISAGREES WITH REGISTRY); the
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
      { slug: "b", kind: "system", systemType: "build", adoption: { state: "augmented", standard: { repo: "o/frame", version: "1.0.0-SNAPSHOT" }, additions: [{ what: "a", augmentationClass: "planned", ref: "o/frame#3" }, { what: "b", augmentationClass: "excluded", ref: "docs/x.md" }, { what: "c", augmentationClass: "unconsidered" }, { what: "d", augmentationClass: "partial" }] } },
      { slug: "d", kind: "system", systemType: "logging", adoption: { state: "declined", standard: { repo: "o/log", version: "0.4.0" }, justification: "its own, which follows the logging Policy" } },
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
    one("a standard that is not owner/repo", { slug: "x", kind: "system", systemType: "build", adoption: { state: "standard", standard: { repo: "frame", version: "1.0.0" } } }, /is not owner\/repo/);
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

  guard("delinquent: worked out by the board, never recorded", c => {
    const sh = a => T.adoptionShown(a);
    c.push(["intended toward a standard at 1.0 or above is shown delinquent", sh({ state: "intended", standard: { repo: "o/r", version: "1.2.0" } }) === "delinquent" && sh({ state: "intended", standard: { repo: "o/r", version: "1.0" } }) === "delinquent"]);
    c.push(["intended toward a standard below 1.0, or a pre-release of 1.0, stays intended", sh({ state: "intended", standard: { repo: "o/r", version: "0.9.0" } }) === "intended" && sh({ state: "intended", standard: { repo: "o/r", version: "1.0.0-SNAPSHOT" } }) === "intended"]);
    c.push(["every other recorded state is shown as recorded", ["standard", "augmented", "declined", "unstandardized"].every(k => sh({ state: k, standard: { repo: "o/r", version: "3.0.0" } }) === k)]);
    c.push(["a recorded delinquent is shown as nothing (and fails the registry)", sh({ state: "delinquent" }) === null]);
  });

  guard("state.json: the copy at the stamp and its checks", c => {
    const e = { slug: "s", kind: "system", asIs: { ref: "main", sha: "a", date: "2026-12-13" }, systemType: "build", adoption: { state: "standard", standard: { repo: "o/frame", version: "1.0.0" } } }, all = reg(e);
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
    vm.runInContext(a + "\nthis.V={ST_TYPES,ST_CARDS,ST_PROPERTIES,ST_STATES,ST_AUGMENTATION_CLASSES};this.F={stShown,stAdoptionHtml,stPathText,stStateHtml};", ctx);
    const V = JSON.parse(js(ctx.V));
    c.push(["its tree, property sheets, property names, states and augmentation classes are systemtypes.js's", js(V.ST_TYPES) === js(T.TYPES) && js(V.ST_CARDS) === js(T.CARDS) && js(V.ST_PROPERTIES) === js(T.PROPERTIES) && js(V.ST_STATES) === js(T.STATES) && js(V.ST_AUGMENTATION_CLASSES) === js(T.AUGMENTATION_CLASSES), js(V)]);
    const shownSame = [{ state: "intended", standard: { repo: "o/r", version: "1.2.0" } }, { state: "intended", standard: { repo: "o/r", version: "1.0.0-SNAPSHOT" } }, { state: "delinquent" }, { state: "standard", standard: { repo: "o/r", version: "1.0.0" } }].every(x => ctx.F.stShown(x) === T.adoptionShown(x));
    c.push(["it works out delinquent as systemtypes.js does", shownSame]);
    c.push(["a type is drawn as its path from the top", ctx.F.stPathText("networking") === "Traditional › Common › Networking" && ctx.F.stPathText("build") === "Traditional › Meta › Build"]);
    const aug = ctx.F.stAdoptionHtml({ state: "augmented", standard: { repo: "o/frame", version: "1.0.0" }, additions: [{ what: "harness", augmentationClass: "planned", ref: "o/frame#3" }, { what: "lock", augmentationClass: "unconsidered" }] }, true);
    c.push(["augmented: its glyph and word, the standard with its version, each addition with its augmentation class Badge, a planned one dashed and linked to the standard's issue", /<i aria-hidden="true">≡\+<\/i> augmented/.test(aug) && /<code>frame<\/code> 1\.0\.0/.test(aug) && /<li class="planned">harness <span class="badge st-cls planned">planned<\/span> <a href="https:\/\/github\.com\/o\/frame\/issues\/3"/.test(aug) && /<li>lock <span class="badge st-cls">unconsidered<\/span><\/li>/.test(aug), aug]);
    const del = ctx.F.stAdoptionHtml({ state: "intended", standard: { repo: "o/log", version: "2.0.0" } }, true);
    c.push(["delinquent: its glyph in the warning mark, and what it was worked out from", /<span class="st-state warn"><i aria-hidden="true">≢<\/i> delinquent<\/span>/.test(del) && /recorded intended/.test(del), del]);
    c.push(["declined shows its justification on a system board, and a supersystem Row only the state", /<p>its own<\/p>/.test(ctx.F.stAdoptionHtml({ state: "declined", standard: { repo: "o/r", version: "1.0.0" }, justification: "its own" }, true)) && !/its own/.test(ctx.F.stAdoptionHtml({ state: "declined", standard: { repo: "o/r", version: "1.0.0" }, justification: "its own" }, false))]);
    c.push(["no status glyph and no status colour but delinquent's warning mark", !/[✓✕!]/.test(V.ST_STATES.map(s => s.g).join("")) && V.ST_STATES.filter(s => s.warn).map(s => s.k).join() === "delinquent"]);
  });

  guard("each template's glue", c => {
    c.push(["the system board draws the Tag before the as-is stamp, its type's property sheet where it has one, each property by its name, and the Adoption state card of a Traditional type, from state.json", /function renderTypes\(\)\{/.test(SYS) && /c\.id="chip-type"/.test(SYS) && /<span class="ck">system type<\/span>/.test(SYS) && /if\(card\) G\.insertAdjacentHTML/.test(SYS) && /\.name\)\} property sheet<\/h3>/.test(SYS) && /<dt>\$\{stEsc\(ST_PROPERTIES\[k\]\|\|k\)\}<\/dt>/.test(SYS) && /if\(stTraditional\(S\.systemType\)\) G\.insertAdjacentHTML/.test(SYS) && /\nrenderTypes\(\);\n/.test(SYS)]);
    c.push(["the supersystem board draws the Adoption state card, one Row per system, and a property sheet per type that has one, each property headed by its name, only once a system records a type", /function renderTypeCards\(\)\{/.test(SUP) && /if\(!stAny\(\)\) return;/.test(SUP) && /\.name\)\} property sheet <small>/.test(SUP) && /<th scope="col">\$\{stEsc\(ST_PROPERTIES\[k\]\|\|k\)\}<\/th>/.test(SUP) && /no adoption state applies/.test(SUP) && /\nrenderTypeCards\(\);\n/.test(SUP)]);
    c.push(["the Systems Tab's group by switch: off, the present grouping; on, by system type in the tree's order, the unset last", /function sysGroupSwitch\(\)\{/.test(SUP) && /group by system type/.test(SUP) && /\[\.\.\.ST_TYPES\.map\(t=>t\.id\),"unset"\]/.test(SUP) && /let SYS_BY_TYPE=false;/.test(SUP)]);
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
