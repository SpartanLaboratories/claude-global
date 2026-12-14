// The system types and the adoption state of the state boards (system/RULES.md §7, "System type and adoption state"; the terms are
// R-151 (Systems — the system types and the adoption state), policy/nomenclature/systems.md in the organization repository; the recording
// Policy is R-1341 (The system type and adoption state of each system)). Not a command: check-board.js, statelib.js and apply-state.js read it, and the
// system and supersystem templates carry the same tree, property sheets, property names, states, augmentation classes and glyphs
// (verify/cases-system-types.js holds them equal).
// Three registry fields of a system (never of the repository's own entry), each taken from its parent system where it records none, as
// visibility is: systemType, one node of TYPES (any node, not only a leaf); propertySheet, {key: value} for the properties its type's
// property sheet lists (CARDS, each named as PROPERTIES gives); adoption, only on a system whose type is under Traditional: {state,
// standard?, justification?, additions?}, each addition {what, augmentationClass, ref?}. The state recorded is one of RECORDED; delinquent
// is never recorded: the board works it out (adoptionShown()). The names the fields had before (RENAMED) are refused, never read.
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
/* a standard's version stable: 1.0 or above, with no pre-release suffix (1.0.0-SNAPSHOT is not) */
const stable = v => { const m = /^(\d+)\.(\d+)(?:\.(\d+))?([-+].*)?$/.exec(String(v == null ? "" : v).trim()); return !!m && Number(m[1]) >= 1 && !(m[4] && m[4].startsWith("-")); };
/* the state the board shows: the recorded one, but intended toward a stable standard is delinquent (not adopted, no reason given) */
function adoptionShown(a) {
  if (!a || typeof a !== "object" || !RECORDED.includes(a.state)) return null;
  if (a.state === "intended" && a.standard && stable(a.standard.version)) return "delinquent";
  return a.state;
}
/* the problems of one adoption record, as phrases */
function adoptionProblems(a) {
  const p = [], str = v => typeof v === "string" && !!v.trim();
  if (!a || typeof a !== "object" || Array.isArray(a)) return ["adoption is not an object"];
  if (a.state === "delinquent") return ["adoption.state delinquent is never recorded: the board works it out (an intended standard at a stable version)"];
  if (!RECORDED.includes(a.state)) return [`adoption.state ${JSON.stringify(a.state)} is not one of ${RECORDED.join(", ")}`];
  const needs = a.state !== "unstandardized";
  if (needs && (!a.standard || typeof a.standard !== "object")) p.push(`adoption.standard is missing: ${a.state} names the standard system ({repo, version})`);
  if (!needs && a.standard != null) p.push("adoption.standard is recorded on unstandardized, where no standard system exists");
  if (a.standard && typeof a.standard === "object") { if (!REPO_RE.test(String(a.standard.repo || ""))) p.push(`adoption.standard.repo ${JSON.stringify(a.standard.repo)} is not owner/repo`); if (!str(a.standard.version)) p.push("adoption.standard.version is not a string"); }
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
/* the problems of a state.json copy (statelib.js stateProblems()) */
function stateProblems(s) {
  const p = [];
  if (s.systemType != null && !byId(s.systemType)) p.push(`systemType ${JSON.stringify(s.systemType)} is not a system type`);
  if (s.systemTypeFacts != null) p.push(renamed("systemTypeFacts"));
  if (s.propertySheet != null && (typeof s.propertySheet !== "object" || Array.isArray(s.propertySheet) || !s.systemType)) p.push("propertySheet is not an object of a typed system");
  if (s.adoption != null) adoptionProblems(s.adoption).forEach(x => p.push(x));
  return p;
}
module.exports = { TYPES, CARDS, PROPERTIES, propName, propKey, STATES, RECORDED, AUGMENTATION_CLASSES, RENAMED, byId, typePath, underTraditional, inherited, stable, adoptionShown, adoptionProblems, registryProblems, registryWarnings, stateFields, stateProblems };
