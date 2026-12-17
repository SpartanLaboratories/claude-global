// The system types and the adoption state of the state boards (system/RULES.md §7, "System type and adoption state"; the terms are
// R-151 (Systems — the system types and the adoption state), policy/nomenclature/systems.md in the organization repository; the recording
// Policy is R-1341 (The system type and adoption state of each system)). Not a command: check-board.js, statelib.js and apply-state.js read it, and the
// system and supersystem templates carry the same tree, property sheets, property names, states, augmentation classes and glyphs
// (verify/cases-system-types.js holds them equal).
// Three registry fields of a system (never of the repository's own entry), each taken from its parent system where it records none, as
// visibility is: systemType, one node of TYPES (any node, not only a leaf); propertySheet, {key: value} for the properties its type's
// property sheet lists (CARDS, each named as PROPERTIES gives); adoption, only on a system whose type is under Traditional: {state,
// standard?, justification?, additions?}, standard {repo, artifact, version} (version optional on intended), each addition {what,
// augmentationClass, ref?}. The state recorded is one of RECORDED; delinquent is never recorded: the board works it out (adoptionShown())
// from the latest stable release of the standard system itself (the release whose tag names its artifact), which apply-state.js reads at
// each stamp into the board's state.json (standardReleases; releasesBlock()). The names the fields had before (RENAMED) are refused, never
// read.
"use strict";

/* the tree: id, the name its term gives it, its parent's id */
const TYPES = [
  { id: "traditional", name: "Traditional", parent: null },
  { id: "novel", name: "Novel", parent: null },
  { id: "meta", name: "Meta", parent: "traditional" },
  { id: "build", name: "Build", parent: "meta" },
  { id: "failure", name: "Failure", parent: "meta" },
  { id: "logging", name: "Logging", parent: "meta" },
  { id: "testing", name: "Testing", parent: "meta" },
  { id: "primitive", name: "Primitive", parent: "traditional" },
  { id: "common", name: "Common", parent: "traditional" },
  { id: "networking", name: "Networking", parent: "common" }
];
/* the properties a type's property sheet lists, by type id, each by its registry key: in this slice, Networking's only */
const CARDS = { networking: ["dataFormat", "apiStyle", "protocol"] };
/* each property's name, its term in R-151, by its registry key: a board and a message say the name, never the key alone */
const PROPERTIES = { dataFormat: "Data Format", apiStyle: "API Style", protocol: "Protocol" };
const propName = k => PROPERTIES[k] || k;
/* a property as a message to the presenter names it: its name, then the key it is recorded under */
const propKey = k => PROPERTIES[k] ? `${PROPERTIES[k]} (${k})` : k;
/* the adoption states, each with its glyph, in the neutral ramp; delinquent alone in the warning colour, and only worked out */
const STATES = [
  { k: "standard", g: "≡" }, { k: "augmented", g: "≡+" }, { k: "declined", g: "⊘" }, { k: "unstandardized", g: "∅" },
  { k: "intended", g: "→≡" }, { k: "delinquent", g: "≢", warn: true, derived: true }
];
const RECORDED = STATES.filter(s => !s.derived).map(s => s.k);
/* the augmentation classes, R-151's terms, recorded under an addition's augmentationClass key */
const AUGMENTATION_CLASSES = ["unconsidered", "planned", "partial", "excluded"];
/* the names the fields had before their terms, each with its name now: a record under an old name is refused, never read */
const RENAMED = { systemTypeFacts: "propertySheet", classifier: "augmentationClass", format: "dataFormat", api: "apiStyle" };
const renamed = k => `${k} is the old name of ${RENAMED[k]}: record it as ${RENAMED[k]}`;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
/* a standard system's artifact: the name its release tags carry before the version (<artifact>-<version>, as the organization tags a release) */
const ARTIFACT_RE = /^[A-Za-z0-9_.-]+$/;

const byId = id => TYPES.find(t => t.id === id) || null;
/* the type's path from the top, [Traditional, Common, Networking] as nodes; [] for an id not in the tree */
function typePath(id) { const out = []; let t = byId(id); while (t && out.length < TYPES.length) { out.unshift(t); t = byId(t.parent); } return out; }
const underTraditional = id => typePath(id).some(t => t.id === "traditional");
/* the field a system records, or its nearest parent system's (the repository's own entry gives none) */
function inherited(all, e, field) {
  const bySlug = s => (all || []).find(x => x && x.slug === s);
  let x = e, n = 0; while (x && x[field] == null && bySlug(x.parent) && bySlug(x.parent).kind !== "repo" && n++ < 64) x = bySlug(x.parent);
  return x && x.kind !== "repo" ? x[field] : undefined;
}
/* a version stable: 1.0 or above, with no pre-release suffix (1.0.0-SNAPSHOT, 1.0.0-rc.1 and any 0.x are not); a trailing letter is a
   bug fix of the version before it (the organization's versioning, 1.5.2a), so 2.0.1a is stable */
const stable = v => { const m = /^(\d+)\.(\d+)(?:\.(\d+))?([a-z])?([-+].*)?$/.exec(String(v == null ? "" : v).trim()); return !!m && Number(m[1]) >= 1 && !(m[5] && m[5].startsWith("-")); };
/* the version a release's tag names, after any module prefix and a leading v ("v1.2.0" is 1.2.0, "webtools-udp-2.0.1a" is 2.0.1a); null
   for a tag that names no version ("nightly") */
const releaseVersion = tag => { const m = /^(?:.*?[-_/@])?[vV]?(\d+\.\d+(?:\.\d+)?[a-z]?(?:[-+][0-9A-Za-z.+-]*)?)$/.exec(String(tag == null ? "" : tag).trim()); return m ? m[1] : null; };
/* the version a release's tag names as a release of the standard system with this artifact, or null where it is not one: "<artifact>-
   <version>" (a leading v after the dash taken, the artifact matched whatever its case), or a bare "<version>" / "v<version>", which a
   repository with one version for all its modules tags, and so names every system in it (system/RULES.md §7) */
const VERSION_SRC = "[vV]?(\\d+\\.\\d+(?:\\.\\d+)?[a-z]?(?:[-+][0-9A-Za-z.+-]*)?)";
function tagVersion(tag, artifact) {
  const t = String(tag == null ? "" : tag).trim(), whole = new RegExp(`^${VERSION_SRC}$`), bare = whole.exec(t);
  if (bare) return bare[1];
  const a = String(artifact == null ? "" : artifact).trim();
  if (!a || t.length <= a.length + 1 || t.slice(0, a.length + 1).toLowerCase() !== `${a.toLowerCase()}-`) return null;
  const m = whole.exec(t.slice(a.length + 1)); return m ? m[1] : null;
}
/* The standard system's latest stable release among a repository's releases, each {tag, draft, prerelease, at}: a stable release is a
   published GitHub release that is no draft and no pre-release; of those whose tag names the system
   (tagVersion()), the one published last (GitHub's own order where two share a time). Its tag, or null where none is. */
function pickRelease(list, artifact) {
  const ok = (Array.isArray(list) ? list : []).map((r, i) => ({ r, i })).filter(({ r }) => r && typeof r === "object" && r.draft !== true && r.prerelease !== true && typeof r.tag === "string" && tagVersion(r.tag, artifact) != null);
  const at = r => { const t = Date.parse(r.at); return isNaN(t) ? -Infinity : t; };
  ok.sort((x, y) => at(y.r) - at(x.r) || x.i - y.i);
  return ok.length ? ok[0].r.tag : null;
}
/* The standard system's latest stable release, as the stamp read it (state.json standardReleases): the board's own reading of the
   standard system a record names (its repo, then its artifact), {tag} (tag null: the system has published no stable release) or {error}
   (not read), or null where the board holds none for it. Read only for an intended record: no other state is worked out from it. */
function releaseOf(releases, a) {
  const repos = releases && typeof releases === "object" && releases.repos && typeof releases.repos === "object" ? releases.repos : null;
  const sys = repos && a && a.standard && typeof a.standard === "object" ? repos[a.standard.repo] : null;
  const r = sys && typeof sys === "object" && !Array.isArray(sys) && typeof a.standard.artifact === "string" && Object.prototype.hasOwnProperty.call(sys, a.standard.artifact) ? sys[a.standard.artifact] : null;
  return r && typeof r === "object" && !Array.isArray(r) ? r : null;
}
/* where an intended record stands on its standard system's latest stable release: "stable" (a release at 1.0 or above: delinquent),
   "below" (a release below 1.0 or with a pre-release suffix, or none published: intended), or "unread" (no reading, a failed one, or a
   tag that names no version: intended, drawn with a gap, never delinquent on a guess) */
function releaseStanding(rel) {
  if (!rel || typeof rel.error === "string" || !Object.prototype.hasOwnProperty.call(rel, "tag")) return "unread";
  if (rel.tag === null) return "below";
  const v = releaseVersion(rel.tag); return v == null ? "unread" : stable(v) ? "stable" : "below";
}
/* the state the board shows: the recorded one, but intended toward a standard system whose latest stable release, as the stamp read it,
   is at 1.0 or above is delinquent (not adopted, no reason given); the version the record names decides nothing here */
function adoptionShown(a, releases) {
  if (!a || typeof a !== "object" || !RECORDED.includes(a.state)) return null;
  if (a.state === "intended" && a.standard && releaseStanding(releaseOf(releases, a)) === "stable") return "delinquent";
  return a.state;
}
/* the problems of one adoption record, as phrases */
function adoptionProblems(a) {
  const p = [], str = v => typeof v === "string" && !!v.trim();
  if (!a || typeof a !== "object" || Array.isArray(a)) return ["adoption is not an object"];
  if (a.state === "delinquent") return ["adoption.state delinquent is never recorded: the board works it out (an intended standard system whose latest stable release is at 1.0 or above)"];
  if (!RECORDED.includes(a.state)) return [`adoption.state ${JSON.stringify(a.state)} is not one of ${RECORDED.join(", ")}`];
  const needs = a.state !== "unstandardized", intended = a.state === "intended";
  if (needs && (!a.standard || typeof a.standard !== "object")) p.push(`adoption.standard is missing: ${a.state} names the standard system ({repo, artifact, version${intended ? "?" : ""}})`);
  if (!needs && a.standard != null) p.push("adoption.standard is recorded on unstandardized, where no standard system exists");
  if (a.standard && typeof a.standard === "object") {
    if (!REPO_RE.test(String(a.standard.repo || ""))) p.push(`adoption.standard.repo ${JSON.stringify(a.standard.repo)} is not owner/repo`);
    if (typeof a.standard.artifact !== "string" || !ARTIFACT_RE.test(a.standard.artifact)) p.push(`adoption.standard.artifact ${JSON.stringify(a.standard.artifact)} does not name the standard system: its artifact, as its release tags carry it before the version`);
    /* the version is optional on intended, required on every other state that names a standard */
    if (intended ? a.standard.version != null && !str(a.standard.version) : !str(a.standard.version)) p.push(`adoption.standard.version is not a string${intended ? " (optional on intended: leave it out)" : ""}`); }
  if (a.state === "declined" && !str(a.justification)) p.push("adoption.justification is missing: declined gives its justification");
  if (a.state !== "declined" && a.justification != null) p.push(`adoption.justification is recorded on ${a.state}: only declined gives one`);
  if (a.state === "augmented") {
    if (!Array.isArray(a.additions) || !a.additions.length) p.push("adoption.additions is missing or empty: augmented lists its additions");
    else a.additions.forEach((x, i) => { const at = `adoption.additions[${i}]`;
      if (!x || typeof x !== "object") { p.push(`${at} is not an object`); return; }
      if (!str(x.what)) p.push(`${at}.what is not a string`);
      if (x.classifier != null) p.push(`${at}.${renamed("classifier")}`);
      else if (!AUGMENTATION_CLASSES.includes(x.augmentationClass)) p.push(`${at}.augmentationClass ${JSON.stringify(x.augmentationClass)} is not one of ${AUGMENTATION_CLASSES.join(", ")}`);
      if (["planned", "excluded"].includes(x.augmentationClass) && !str(x.ref)) p.push(`${at} is of the augmentation class ${x.augmentationClass} with no ref (where the standard system records it)`);
      if (x.ref != null && !str(x.ref)) p.push(`${at}.ref is not a string`); });
  } else if (a.additions != null) p.push(`adoption.additions is recorded on ${a.state}: only augmented lists additions`);
  return p;
}
/* the problems of the registry's three fields, each "REGISTRY INVALID: …" (check-board.js, a supersystem or repository state board) */
function registryProblems(all) {
  const out = [], bad = (e, why) => out.push(`REGISTRY INVALID: ${e.slug}'s ${why} (system/RULES.md §7)`);
  (all || []).forEach(e => { if (!e || typeof e !== "object") return;
    const has = ["systemType", "propertySheet", "adoption"].filter(f => e[f] != null);
    if (e.systemTypeFacts != null) bad(e, renamed("systemTypeFacts"));
    if (e.kind === "repo") { if (has.length) bad(e, `${has.join(", ")}: the repository's own entry records none of them`); return; }
    if (e.systemType != null && !byId(e.systemType)) bad(e, `systemType ${JSON.stringify(e.systemType)} is not a system type (${TYPES.map(t => t.id).join(", ")})`);
    const type = inherited(all, e, "systemType");
    if (e.propertySheet != null) {
      const f = e.propertySheet, card = CARDS[e.systemType || type] || [];
      if (typeof f !== "object" || Array.isArray(f)) bad(e, "propertySheet is not an object");
      else if (!type) bad(e, "propertySheet is recorded with no system type");
      else Object.entries(f).forEach(([k, v]) => { if (!card.includes(k)) bad(e, `propertySheet.${k} is not a property its type's property sheet lists (${card.map(propKey).join(", ") || "none"})${RENAMED[k] && card.includes(RENAMED[k]) ? `; ${renamed(k)}` : ""}`); else if (typeof v !== "string" || !v.trim()) bad(e, `propertySheet.${k}, the property ${propName(k)}, is not a non-empty string`); });
    }
    if (e.adoption != null) {
      if (byId(type) && !underTraditional(type)) bad(e, `adoption is recorded on a system of type ${byId(type).name}: only a Traditional type has an adoption state`);
      else if (!byId(type)) bad(e, "adoption is recorded on a system with no system type: only a Traditional type has an adoption state");
      adoptionProblems(e.adoption).forEach(x => bad(e, x));
    }
  });
  return out;
}
/* the warnings, on the systems a board draws, an archived one excepted */
function registryWarnings(all, drawn) {
  const live = (drawn || []).filter(e => e && e.kind !== "repo" && e.status !== "archived"), out = [];
  const unset = live.filter(e => !inherited(all, e, "systemType")).map(e => e.slug);
  if (unset.length) out.push(`warning: SYSTEM TYPE UNSET: ${unset.join(", ")} ${unset.length === 1 ? "records" : "record"} no systemType in systems.json (a part takes its parent's)`);
  const noState = live.filter(e => underTraditional(inherited(all, e, "systemType")) && !inherited(all, e, "adoption")).map(e => e.slug);
  if (noState.length) out.push(`warning: ADOPTION STATE UNSET: ${noState.join(", ")} ${noState.length === 1 ? "is" : "are"} of a Traditional type and ${noState.length === 1 ? "records" : "record"} no adoption state in systems.json`);
  live.forEach(e => { const card = CARDS[inherited(all, e, "systemType")]; if (!card) return; const f = inherited(all, e, "propertySheet") || {};
    const miss = card.filter(k => typeof f[k] !== "string" || !f[k].trim()); if (miss.length) out.push(`warning: PROPERTY MISSING: ${e.slug} records no ${miss.map(propKey).join(", ")}: its property sheet draws ${miss.length === 1 ? "it" : "them"} as a gap`); });
  return out;
}
/* the three fields as a system board's state.json carries them, inherited values resolved (apply-state.js at the stamp); absent ones left out */
function stateFields(all, e) {
  const o = {}; ["systemType", "propertySheet", "adoption"].forEach(f => { const v = inherited(all, e, f); if (v != null) o[f] = JSON.parse(JSON.stringify(v)); });
  return o;
}
/* ---------- the standard system's latest stable release, read at the stamp (apply-state.js; system/RULES.md §2, §7, §10) ----------
   The standard systems whose latest stable release a board reads, each {repo, artifact}: a system board, its own record's (inherited
   resolved); a supersystem or repository state board, every live system's it draws in its Adoption state card. Only an intended record's:
   no other state is worked out from the release. A record that does not name its system in its form reads none (REGISTRY INVALID). */
function releaseSystems(all, e) {
  const of = a => a && typeof a === "object" && a.state === "intended" && a.standard && typeof a.standard === "object" && REPO_RE.test(String(a.standard.repo || "")) && typeof a.standard.artifact === "string" && ARTIFACT_RE.test(a.standard.artifact) ? `${a.standard.repo} ${a.standard.artifact}` : null;
  return [...new Set(adoptionsDrawn(all, e).map(([, a]) => of(a)).filter(Boolean))].sort().map(k => { const [repo, artifact] = k.split(" "); return { repo, artifact }; });
}
/* What a supersystem or repository state board's Adoption state card draws (system/RULES.md §5; the
   template's stAdoptionRows(), the same rule): me, the board's supersystem (null on the repository state board); rows, the live systems
   under it (on the repository state board, every live one) that record an adoption state of their own. A part that only takes its
   parent's is not listed, nor a Novel system, which has none. */
function adoptionRows(all, e) {
  const by = s => (all || []).find(x => x && x.slug === s), me = e && e.kind !== "repo" ? e : null;
  const under = s => { let x = s, n = 0; while (x && x.parent && n++ < 64) { if (x.parent === me.slug) return true; x = by(x.parent); } return false; };
  return { me, rows: (all || []).filter(s => s && s.kind !== "repo" && s.status !== "archived" && s.adoption != null && (!me || under(s))) };
}
/* every adoption record a board draws, [slug, record]: a system board its own (inherited resolved); a supersystem board its own where its
   type is Traditional, then its rows; the repository state board its rows */
function adoptionsDrawn(all, e) {
  if (e && e.kind === "system") return [[e.slug, inherited(all, e, "adoption")]];
  const { me, rows } = adoptionRows(all, e);
  return [...(me && underTraditional(inherited(all, me, "systemType")) ? [[me.slug, inherited(all, me, "adoption")]] : []), ...rows.map(s => [s.slug, s.adoption])];
}
const ghBin = () => process.env.DASHBOARDS_GH || "gh";
function gh(a) {
  const cp = require("child_process"), bin = ghBin(), via = /\.js$/i.test(bin);
  return cp.spawnSync(via ? process.execPath : bin, via ? [bin, ...a] : a, { encoding: "utf8", windowsHide: true, timeout: 30000, maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
}
/* one standard repository's releases, as GitHub lists them, each {tag, draft, prerelease, at} (at: when it was published), or {error,
   why}: error the reason as a board may say it (no path, no command output), why the whole reason for the summary. A repository that
   exists and publishes none gives an empty list. A verification reads no live GitHub: DASHBOARDS_GH names a stand-in. */
function readReleases(repo) {
  if (process.env.DASHBOARDS_VERIFY === "1" && !process.env.DASHBOARDS_GH) return { error: "GitHub could not be read", why: "the verification reads no live GitHub: set DASHBOARDS_GH to a stand-in gh" };
  const r = gh(["api", `repos/${repo}/releases?per_page=100`, "--paginate", "--jq", ".[] | {tag: .tag_name, draft, prerelease, at: (.published_at // .created_at)}"]);
  if (r.status === 0) { const list = []; let bad = false;
    String(r.stdout || "").split(/\r?\n/).filter(l => l.trim()).forEach(l => { try { const d = JSON.parse(l); if (d && typeof d === "object" && typeof d.tag === "string" && d.tag.trim()) list.push({ tag: d.tag.trim(), draft: d.draft === true, prerelease: d.prerelease === true, at: typeof d.at === "string" ? d.at : null }); else bad = true; } catch (x) { bad = true; } });
    return bad ? { error: "GitHub's answer could not be read", why: `gh api repos/${repo}/releases: a release with no tag_name, or a line that is not JSON` } : { releases: list }; }
  const err = ((r.stderr || "") + (r.error ? " " + r.error.message : "")).trim();
  if (/HTTP 404/.test(err)) return { error: "the standard repository could not be read", why: `gh api repos/${repo}/releases: ${err}` };
  return { error: "GitHub could not be read", why: `gh api repos/${repo}/releases: ${err || "failed"}` };
}
/* The board's standardReleases block at a stamp: {checkedAt, repos: {owner/repo: {artifact: {tag} | {error}}}}, or null where it reads no
   standard. Each repository is listed once for the whole stamp, and each standard system's latest stable release picked from it
   (pickRelease()). The same reading as the block it held keeps that block's checkedAt, so the same stamp twice writes nothing. Never fails
   the stamp: a reading that fails is recorded in its error form, the board draws the recorded intended with a gap, and a warning says why.
   systems: releaseSystems()'s list; read: a stand-in for readReleases (the verify cases); now: the time to record. */
function releasesBlock(systems, old, o) {
  const opt = o || {}, read = opt.read || readReleases, notes = [], memo = opt.memo || releasesBlock.memo;
  if (!systems.length) return { block: null, notes };
  const out = {}, warned = new Set();
  systems.forEach(({ repo, artifact }) => { if (!memo.has(repo)) memo.set(repo, read(repo)); const r = memo.get(repo);
    out[repo] = out[repo] || {};
    if (r && typeof r.error === "string") { out[repo][artifact] = { error: r.error };
      if (!warned.has(repo)) { warned.add(repo); notes.push(`warning: STANDARD RELEASE NOT READ: the releases of ${repo}: ${r.why || r.error}; the board draws the recorded intended with a gap, never delinquent; the next stamp reads it again`); } }
    else out[repo][artifact] = { tag: pickRelease(r && r.releases, artifact) }; });
  const was = old && typeof old === "object" && old.repos && JSON.stringify(old.repos) === JSON.stringify(out) && typeof old.checkedAt === "string" && !isNaN(Date.parse(old.checkedAt)) ? old.checkedAt : null;
  const at = was || new Date(opt.now != null ? opt.now : Date.now()).toISOString().replace(/\.\d{3}Z$/, "Z");
  return { block: { checkedAt: at, repos: out }, notes };
}
releasesBlock.memo = new Map();   // one reading of each standard repository per process: every board of one stamp shows the same
/* the problems of a standardReleases block (stateProblems()): only the stamp writes it */
function releasesProblems(b) {
  const p = [];
  if (!b || typeof b !== "object" || Array.isArray(b)) return ["standardReleases is not an object"];
  if (typeof b.checkedAt !== "string" || isNaN(Date.parse(b.checkedAt))) p.push("standardReleases.checkedAt is not an ISO time");
  if (!b.repos || typeof b.repos !== "object" || Array.isArray(b.repos)) p.push("standardReleases.repos is not an object");
  else Object.entries(b.repos).forEach(([k, sys]) => { const at0 = `standardReleases.repos[${JSON.stringify(k)}]`;
    if (!REPO_RE.test(k)) p.push(`${at0}: the key is not owner/repo`);
    if (!sys || typeof sys !== "object" || Array.isArray(sys) || !Object.keys(sys).length) { p.push(`${at0} is not an object of the standard systems read, by artifact`); return; }
    Object.entries(sys).forEach(([art, v]) => { const at = `${at0}[${JSON.stringify(art)}]`;
      if (!ARTIFACT_RE.test(art)) p.push(`${at}: the key is not an artifact`);
      if (!v || typeof v !== "object" || Array.isArray(v)) { p.push(`${at} is not an object`); return; }
      const keys = Object.keys(v).sort().join();
      if (keys === "tag") { if (v.tag !== null && (typeof v.tag !== "string" || !v.tag.trim())) p.push(`${at}.tag is neither a non-empty string nor null`); }
      else if (keys === "error") { if (typeof v.error !== "string" || !v.error.trim()) p.push(`${at}.error is not a non-empty string`); }
      else p.push(`${at} is neither {tag} nor {error}`); }); });
  return p;
}
/* the warnings on a board's state: an intended record it draws with no reading of its standard system's latest stable release, or a
   failed one (check-board.js); kind the board's ("system", else a supersystem or repository state board), all the registry */
function releaseWarnings(s, kind, all) {
  const recs = kind === "system" ? [[s.slug, s.adoption]] : adoptionsDrawn(all, (all || []).find(x => x && x.slug === s.slug) || null);
  const miss = recs.filter(([, a]) => a && typeof a === "object" && a.state === "intended" && a.standard && releaseStanding(releaseOf(s.standardReleases, a)) === "unread").map(([slug, a]) => `${slug} (${a.standard.repo}${typeof a.standard.artifact === "string" ? ` ${a.standard.artifact}` : ""})`);
  return miss.length ? [`warning: STANDARD RELEASE NOT READ: ${miss.join(", ")}: no reading of the standard system's latest stable release at the board's stamp, or one that failed or names no version: the board draws the recorded intended with a gap, never delinquent; the next stamp reads it again`] : [];
}
/* the problems of a state.json copy (statelib.js stateProblems()) */
function stateProblems(s) {
  const p = [];
  if (s.standardReleases !== undefined) releasesProblems(s.standardReleases).forEach(x => p.push(x));
  if (s.systemType != null && !byId(s.systemType)) p.push(`systemType ${JSON.stringify(s.systemType)} is not a system type`);
  if (s.systemTypeFacts != null) p.push(renamed("systemTypeFacts"));
  if (s.propertySheet != null && (typeof s.propertySheet !== "object" || Array.isArray(s.propertySheet) || !s.systemType)) p.push("propertySheet is not an object of a typed system");
  if (s.adoption != null) adoptionProblems(s.adoption).forEach(x => p.push(x));
  return p;
}
module.exports = { TYPES, CARDS, PROPERTIES, propName, propKey, STATES, RECORDED, AUGMENTATION_CLASSES, RENAMED, byId, typePath, underTraditional, inherited, stable, releaseVersion, tagVersion, pickRelease, releaseOf, releaseStanding, adoptionShown, adoptionProblems, registryProblems, registryWarnings, stateFields, adoptionRows, adoptionsDrawn, releaseSystems, readReleases, releasesBlock, releasesProblems, releaseWarnings, stateProblems };
