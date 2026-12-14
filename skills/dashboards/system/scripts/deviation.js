// How far a board deviates from the template it was made from (GUIDANCE.md §8). Not a command: check-board.js --auto and
// plan/scripts/check.js --auto use it to decide how much browser checking a board needs.
//
// A board starts from its template and changes only what its facts require. The template is verified once, in the skill
// (verify/verify-templates.js, the checks that need no browser), and its verified hash is recorded in verify/verified.json; a board
// therefore gets an automatic browser pass only when it diverges from its template:
//   identical   an issue board or work board that is its template plus the embedded data, byte for byte, of a verified template:
//               no browser pass (the data and the embed are checked by plan/scripts/check.js)
//   structure   a system, supersystem or repository state board whose template parts (its CSS, its tab set, its script before MODEL less
//               the board-filled lines, its renderer script) are the verified template's: the verified template plus its data, so no
//               browser pass either (the facts it fills in are held by the checks that need no browser: check-board.js --auto)
//   diverges    anything else — a declared divergence, an undeclared one, a board made from an older template, or a template
//               changed since it was verified: the full pass (light, dark, 520 px, a 390 px frame, a 1920 x 1080 desktop)
// A board declares a divergence with <meta name="template-divergence" content="what and why">, one per divergence, beside the
// footer comment GUIDANCE.md §7 asks for. A repository template (docs/plans/_template/, docs/dashboards/_template/) replaces
// the skill's when present; its verified hashes live in a verified.json beside it.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

/* a path as it is on disk, through any junction or link: the skill is reached through ~/.claude, a junction into a checkout that may lie on
   another drive, so a path is compared with the skill only once both are real */
const realOf = p => { try { return fs.realpathSync(path.resolve(p)); } catch (e) { return path.resolve(p); } };
const SKILL = realOf(path.resolve(__dirname, "..", ".."));
/* a path's place in the skill ("templates/state/system.html"), or null for one outside it: a path on another drive is outside, never
   taken for one inside because path.relative() gives it back absolute */
const skillRel = p => { const r = path.relative(SKILL, realOf(p)); return r.startsWith("..") || path.isAbsolute(r) ? null : r.split(path.sep).join("/"); };
const TEMPLATES = {
  "plan-board": { file: "dashboard.html", skill: "templates/work/dashboard.html", repo: "docs/plans/_template", block: "plan", also: ["plandoc"] },
  "work-board": { file: "board.html", skill: "templates/work/board.html", repo: "docs/plans/_template", block: "board" },
  "org-work-board": { file: "org-board.html", skill: "templates/work/org-board.html", repo: "docs/plans/_template", block: "board" },
  "system": { file: "system.html", skill: "templates/state/system.html", repo: "docs/dashboards/_template" },
  "supersystem": { file: "supersystem.html", skill: "templates/state/supersystem.html", repo: "docs/dashboards/_template" },
};
const norm = s => s.replace(/\r\n/g, "\n");
const sha = s => crypto.createHash("sha256").update(norm(s)).digest("hex");

/* The board's kind: the dashboard meta, then an explicit template meta, then the Systems tab that only supersystem boards carry. */
function kindOf(html) {
  const m = (html.match(/<meta name="dashboard" content="([^"]+)">/) || [])[1];
  if (m === "plan-board" || m === "work-board" || m === "org-work-board") return m;
  const t = (html.match(/<meta name="template" content="([^"]+)">/) || [])[1];
  if (t && /supersystem/.test(t)) return "supersystem";
  if (t && /system\.html|system\/system/.test(t)) return "system";
  return /role="tab"[^>]*id="t-systems"/.test(html) ? "supersystem" : "system";
}
function repoRootOf(page) {
  for (let d = path.dirname(path.resolve(page)); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, "docs")) && (fs.existsSync(path.join(d, "docs", "plans")) || fs.existsSync(path.join(d, "docs", "dashboards")))) return d;
    if (path.dirname(d) === d) return null;
  }
}
/* The template a board is held to: the repository's own, else the skill's. */
function templateFor(page, kind) {
  const t = TEMPLATES[kind], root = repoRootOf(page);
  const own = root ? path.join(root, ...t.repo.split("/"), t.file) : null;
  return own && fs.existsSync(own) ? own : path.join(SKILL, ...t.skill.split("/"));
}
/* The verified record of a template: verify/verified.json for the skill's, <dir>/verified.json for a repository's. */
function recordFile(template) {
  const inSkill = skillRel(template);
  return inSkill != null ? { file: path.join(SKILL, "verify", "verified.json"), key: inSkill }
    : { file: path.join(path.dirname(template), "verified.json"), key: path.basename(template) };
}
function verified(template) {
  const { file, key } = recordFile(template);
  let rec = null; try { rec = (JSON.parse(fs.readFileSync(file, "utf8")).templates || {})[key] || null; } catch (e) { /* none yet */ }
  const hash = sha(fs.readFileSync(template, "utf8"));
  /* verify/verify-templates.js names the templates it is verifying (their hashes) to the scripts its cases run, so a case that needs
     "the verified template" (an event re-rendering a board onto it, check.js --auto reading a board as it plus its data) holds while a
     changed template is being verified; the template is still recorded only once every check it runs (those that need no browser, by default) has passed. */
  let under = []; try { under = JSON.parse(process.env.DASHBOARDS_TEMPLATES_UNDER_TEST || "[]"); } catch (e) { /* none */ }
  return { ok: (!!rec && rec.sha256 === hash) || (Array.isArray(under) && under.includes(hash)), hash, rec, file, key, underTest: Array.isArray(under) && under.includes(hash) };
}

/* An issue board or the repository work board: the board with its data block emptied, against the template with its block emptied.
   A view copy's <base … data-live-view> line (plan/scripts/lib.js withViewBase(); plan/RULES.md §4, "The live view of a landing") is
   no difference: the copy is still the template plus its data. */
const emptyBlock = (html, id) => norm(html).replace(/<base [^>]*data-live-view[^>]*>\n/, "").replace(new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`), "$1\n{}\n$2");
/* every data block of a board of this kind emptied: an issue board's plan and the plan's forms of its Source Tab (plan/scripts/sourceviews.js) */
const emptyData = (html, kind) => { const T = TEMPLATES[kind] || {}; return (T.also || []).reduce((h, id) => emptyBlock(h, id), emptyBlock(html, T.block || "plan")); };
function firstDiff(a, b) { const x = a.split("\n"), y = b.split("\n"); for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) return i + 1; return 0; }
/* A system board: the template parts — every <style> block, the tab ids in order, the script before MODEL (from the main
   <script> to "const MODEL = {": the helpers, and on a supersystem or repository state board the Systems renderer) less its board-filled
   lines, and the renderer (the main script after MODEL's closing "};", without the DEFAULT_INSPECT line, whose text is the
   board's own).
   The board-filled lines are the constants a board sets to its own facts: REPO and SRC, and any other const whose line in the
   template carries a "// fill:" comment (the template's mark for a line filled per board; the older role-named mark on an older
   template). They are named from the
   template and dropped by name from both sides, so a board's own value there, and its own comment on that line, is no difference. */
const FILLED = ["REPO", "SRC"];
const constName = l => (l.match(/^\s*const\s+([A-Za-z_$][\w$]*)\s*=/) || [])[1];
function filledNames(tplHtml) {
  const pre = systemParts(tplHtml).pre || "";
  return new Set(pre.split("\n").filter(l => constName(l) && (FILLED.includes(constName(l)) || /\/\/\s*(?:fill|presenter):/.test(l))).map(constName));
}
function systemParts(html, filled) {
  const h = norm(html);
  const styles = [...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  const tabs = [...h.matchAll(/<button[^>]*role="tab"[^>]*id="([^"]+)"/g)].map(m => m[1]);
  const i = h.indexOf("const MODEL = {"), j = i < 0 ? -1 : h.indexOf("\n};\n", i), k = j < 0 ? -1 : h.indexOf("</script>", j);
  const s = i < 0 ? -1 : h.lastIndexOf("<script>", i);
  const pre = s < 0 ? null : h.slice(s + "<script>".length, i).split("\n").filter(l => !(filled && filled.has(constName(l)))).join("\n");
  const renderer = k < 0 ? null : h.slice(j + 4, k).split("\n").filter(l => !/^const DEFAULT_INSPECT=/.test(l)).join("\n");
  return { styles, tabs, pre, renderer };
}

function deviation(page) {
  const html = fs.readFileSync(page, "utf8"), kind = kindOf(html), template = templateFor(page, kind), tpl = fs.readFileSync(template, "utf8");
  const declared = [...html.matchAll(/<meta name="template-divergence" content="([^"]*)">/g)].map(m => m[1]);
  const v = verified(template), differs = [];
  if (TEMPLATES[kind].block) {
    const a = emptyData(html, kind), b = emptyData(tpl, kind);
    if (a !== b) differs.push(`everything outside its data block (first difference at line ${firstDiff(a, b)}): it is not the template plus its data`);
  } else {
    const filled = filledNames(tpl), a = systemParts(html, filled), b = systemParts(tpl, filled);
    if (a.styles.join("\0") !== b.styles.join("\0")) differs.push(`its CSS (${a.styles.length} style block${a.styles.length === 1 ? "" : "s"}, the template has ${b.styles.length})`);
    if (a.tabs.join(",") !== b.tabs.join(",")) differs.push(`its tabs (${a.tabs.join(", ")}; the template has ${b.tabs.join(", ")})`);
    if (a.renderer == null) differs.push("its script (no MODEL block found)");
    else if (a.pre !== b.pre) differs.push(`its script before MODEL (first difference at line ${firstDiff(a.pre, b.pre)} of it, the board-filled ${[...filled].join(", ") || "lines"} left out)`);
    if (a.renderer != null && a.renderer !== b.renderer) differs.push(`its renderer script (first difference at line ${firstDiff(a.renderer, b.renderer)} after MODEL)`);
  }
  let verdict, passes;
  if (!v.ok) { verdict = "diverges"; passes = "full"; }
  else if (differs.length || declared.length) { verdict = "diverges"; passes = "full"; }
  else if (TEMPLATES[kind].block) { verdict = "identical"; passes = "none"; }
  else { verdict = "structure"; passes = "none"; }
  /* the template named the way a reader finds it: the skill's path, or the repository's from its root */
  const rel = p => { const inSkill = skillRel(p), root = repoRootOf(page);
    return inSkill != null ? "the skill's " + inSkill : root ? path.relative(root, p).split(path.sep).join("/") : p; };
  const notes = [];
  if (!v.ok) notes.push(`the template ${rel(template)} ${v.rec ? "changed since it was verified" : "has no verified record"}: run verify/verify-templates.js once to verify it`);
  differs.forEach(d => notes.push(`differs from ${rel(template)} in ${d}`));
  declared.forEach(d => notes.push(`declared divergence: ${d}`));
  if (differs.length && !declared.length) notes.push(TEMPLATES[kind].block
    ? "no divergence is declared: re-render the board from the template (copy it over the board, then embed.js), or declare the divergence with <meta name=\"template-divergence\" content=\"…\">"
    : "no divergence is declared: bring the board's CSS, tabs, script before MODEL and renderer back to the template's, or declare the divergence with <meta name=\"template-divergence\" content=\"…\">");
  return { kind, template, templateVerified: v.ok, declared, differs, verdict, passes, notes, undeclared: differs.length > 0 && !declared.length };
}
module.exports = { deviation, emptyData, kindOf, templateFor, verified, recordFile, sha, norm, TEMPLATES, SKILL, skillRel };
