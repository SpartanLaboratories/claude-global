// The comments and labels of the skill, as a whole (verify/commentscan.js; GUIDANCE.md §10, Hygiene), run by verify-templates.js (it passes
// its helpers in), or on its own with no browser: node verify/cases-prp-wc-comments.js. (1) No job id (with the team's prefix or with it
// dropped, a lane word, a slash and the job's slug: commentscan.js LANES) and no dated reference to a decision in any comment of the skill's
// scripts, the five templates and their shared code, the verify files and the JSON files' "$comment" keys, outside the data list; with the wider set on
// (commentscan.js WIDER_SET), no question, hook, predicted-issue or ledger id and no wording that credits a decision to the user either.
// (2) No label of a check or a group carries a job id, a question id, a ledger id or decision wording (with the wider set on, no hook or
// predicted-issue id either). (3) The template comments name the vocabularies by their full homes, each with its repository, and no short
// name or bare file name is left in them. (4) Every use the data list names still stands, and a stand-in comment holding an id is found
// while the same id as a message, a note selector or a since comparison is not; a stand-in job id with the prefix dropped is found in a
// comment and a label, while a path of the skill or of a repository and the same id as data are not. It reads the rule files of no kind (GUIDANCE.md, SKILL.md,
// plan/RULES.md, system/RULES.md), the recorded history, the fixtures or the examples, save where the data list names them. Each group
// returns [title, cases], a case [name, ok, detail].
"use strict";
const path = require("path");

module.exports = function casesPrpWcComments(X) {
  const SKILL = path.resolve(__dirname, ".."), groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const CS = require(path.join(SKILL, "verify", "commentscan.js")), wider = CS.WIDER_SET, set = wider ? "on" : "off";
  const results = CS.scanTree(SKILL, { wider });
  const live = results.flatMap(r => r.finds.filter(f => !f.data).map(f => ({ ...f, rel: r.rel })));
  const places = xs => { const lines = [...new Set(xs.map(f => `${f.rel}:${f.line}`))]; return `${lines.length} line(s) in ${new Set(xs.map(f => f.rel)).size} file(s)${lines.length ? ": " + lines.slice(0, 8).join(", ") + (lines.length > 8 ? ", …" : "") : ""}`; };
  const AREAS = [
    ["the plan scripts", rel => /^plan\/scripts\//.test(rel)],
    ["the system scripts", rel => /^system\/scripts\//.test(rel)],
    ["the five templates", rel => CS.TEMPLATES.includes(rel)],
    ["the templates' shared code (templates/sounds/board-sound.js)", rel => /^templates\/[^/]+\/[^/]+\.js$/.test(rel)],
    ["the verify tools", rel => /^verify\/(?!cases-)[^/]+\.js$/.test(rel) || /^verify\/prp\/.*\.js$/.test(rel)],
    ["the case files", rel => /^verify\/cases-[^/]+\.js$/.test(rel)],
    ["the JSON files' \"$comment\" keys", rel => /\.json$/.test(rel)],
  ];

  guard(`comments: no reference a reader cannot open, outside the data list (the wider set ${set})`, c => {
    const com = live.filter(f => f.where === "comment");
    AREAS.forEach(([name, test]) => { const xs = com.filter(f => test(f.rel)); c.push([`${name}: no comment holds a job id or a dated reference to a decision${wider ? ", a question, hook, predicted-issue or ledger id, or wording that credits a decision to the user" : ""}`, !xs.length, places(xs)]); });
    c.push(["every file the scan reads is in one of those places", results.every(r => AREAS.some(([, t]) => t(r.rel))), results.filter(r => !AREAS.some(([, t]) => t(r.rel))).map(r => r.rel).join(", ")]);
    const ins = com.filter(f => f.form === "in-string");
    c.push(["no comment written inside a string (a browser script's) holds one either", !ins.length, places(ins)]);
  });

  guard(`labels: each check's and group's label says what it checks (the wider set ${set})`, c => {
    const lab = live.filter(f => f.where === "label");
    const tpl = lab.filter(f => f.rel === "verify/verify-templates.js"), cases = lab.filter(f => f.rel !== "verify/verify-templates.js");
    c.push([`the case files: no label carries a job id, a question id, a ledger id or decision wording${wider ? ", or a hook or predicted-issue id" : ""}`, !cases.length, places(cases)]);
    c.push([`verify-templates.js and the other verify tools: no label or report title carries one`, !tpl.length, places(tpl)]);
  });

  guard("the template comments name the vocabularies by their full homes", c => {
    const v = results.filter(r => CS.TEMPLATES.includes(r.rel)).flatMap(r => r.vocab.map(x => ({ ...x, rel: r.rel })));
    c.push(["no short vocabulary name (nomenclature/ui.md, nomenclature/boards.md) and no bare file name is left in a template's comments", !v.filter(x => ["short", "bare"].includes(x.kind)).length, v.filter(x => ["short", "bare"].includes(x.kind)).map(x => `${x.rel}:${x.line} ${x.text}`).slice(0, 8).join(", ")]);
    c.push(["each full home is named with its repository (SpartanUI, .github)", !v.filter(x => !["short", "bare"].includes(x.kind)).length, v.filter(x => !["short", "bare"].includes(x.kind)).map(x => `${x.rel}:${x.line} ${x.text}`).join(", ")]);
    CS.TEMPLATES.forEach(rel => { const r = results.find(x => x.rel === rel); c.push([`${rel}: its comments name a vocabulary by its full home`, !!r && r.homes > 0, r ? `${r.homes} full home(s)` : "not read"]); });
  });

  guard("the ids used as data still stand, and the scanner tells a comment from data", c => {
    CS.dataUses(SKILL).forEach(d => c.push([`${d.file}: ${d.what}, still standing`, d.ok, `${d.uses} use(s) in ${d.files} file(s), at least ${d.min}`]));
    /* each stand-in id is assembled from pieces, so this file's own text holds none */
    const J = "dashboards-" + "skill/" + "31", at = (rel, text) => CS.scanText(rel, text, { wider }).finds.filter(f => !f.data);
    c.push(["a stand-in comment holding an id is found", at("plan/scripts/stand-in.js", `const a = 1; // the strip of ${J}\n`).length === 1]);
    c.push(["the same id in a message is not", !at("plan/scripts/stand-in.js", `warn("since ${J} every point is resolved");\n`).length]);
    c.push(["the same id as a note selector is not", !at("verify/cases-stand-in.js", `const v = readVersion(f, x => /${J.replace("/", "\\/")}/.test(x.note || ""));\nconst o = hist("templates/work/dashboard.html", "${J}");\n`).length]);
    c.push(["the same id in a since comparison is not", !at("verify/cases-stand-in.js", `const ok = F.probe(h, "plan-board").some(m => m.since === "${J}");\n`).length]);
    const LW = "dash" + "boards", LB = "bo" + "ard", S1 = LW + "/gap-marks", S2 = LB + "/timeline-waits";
    c.push(["a stand-in job id with the team's prefix dropped is found in a comment and in a label", (f => f.length === 3 && f.every(x => x.kind === "job"))(at("verify/cases-stand-in.js", `// the marks (${S1}) and the waits (${S2})\nc.push(["the waits (${S2})", ok, ""]);\n`))]);
    c.push(["a path of the skill or of a repository holding a lane word is not", !at("verify/cases-stand-in.js", `// docs/${LW}/index.html, templates/work/${LB}.html, ${LW}/plan/RULES.md\n`).length]);
    c.push(["the same form as data (a message, a since value) is not", !at("verify/cases-stand-in.js", `warn("as ${S1} drew it");\nconst ok = F.probe(h).some(m => m.since === "${S2}");\n`).length]);
    const st = CS.selfTest(), bad = st.filter(x => !x[1]);
    c.push(["the scanner's self-test passes", !bad.length, bad.map(x => x[0]).join(" | ")]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
