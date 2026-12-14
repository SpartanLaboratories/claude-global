// The cases of the route line in the three plan templates (plan/RULES.md §3, "Branches", "The units' own runs"; §5; §10), run by
// verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-wr-template.js [--out <dir>].
// The templates' functions are read as verify/cases-stepbar.js reads them, in a vm context, no browser:
//   1. on the route line (wip.line.name "one-branch"): the branch shown until the board has landed; the Sub-issues step Panel's wording, the
//      plan's Document tasks listed (in wip.document, then in the Sub-issues visit); the step after Document; the Document step with no task
//      yet (the tracking issue's own landing reports them); the landed state's words in the Legends
//      and the unit inspector naming the branch; a unit's own board landed into a branch ("Landed into <branch>"); the work boards' "landed into <branch>" while
//      the tracking issue has not landed, plain "landed" once it has;
//   2. on standard data (no wip.line, no into anywhere): every output equal to the one the templates gave before the route line, kept as
//      fixtures in verify/prp/wr-route-template/ (inputs.json, expected.json; made by this file's evaluate() on those templates).
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

const FIX = path.join(__dirname, "prp", "wr-route-template");
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* the text from a to the first b after it, b included; null where a or b is missing */
const grab = (h, a, b) => { const i = h.indexOf(a); if (i < 0) return null; const j = h.indexOf(b, i + a.length); return j < 0 ? null : h.slice(i, j + b.length); };
/* the line that holds a, from a to its end */
const lineFrom = (h, a) => { const i = h.indexOf(a); if (i < 0) return null; const j = h.indexOf("\n", i); return h.slice(i, j < 0 ? h.length : j); };
/* every block marked [route-line] ... [/route-line] ("" where a template has none) */
const routeBlocks = h => [...h.matchAll(/\/\* \[route-line\][\s\S]*?\/\* \[\/route-line\] \*\//g)].map(m => m[0]).join("\n");

/* The pieces each output is drawn by, read from the templates' text: T { plan, work, org } */
function pieces(T) {
  const p = T.plan, P = {
    route: routeBlocks(p),
    states: grab(p, "const STATES={", "}};"), landedStates: lineFrom(p, "const LANDED_STATES="),
    stepName: lineFrom(p, "const STEP_NAME={"), stepOrder: lineFrom(p, "const STEP_ORDER=["), special: lineFrom(p, "const STEP_SPECIAL={"),
    nextStep: lineFrom(p, "const NEXT_STEP={"), nextStepOf: lineFrom(p, "function nextStepOf(R,S){"),
    derive: grab(p, "function derive(){", "\n}\n"),
    panel: grab(p, "const PANEL={", "_:R=>R.detail?\"\":`<p>Nothing recorded for this step.</p>`};"),
    past: grab(p, "const PAST={", "_:V=>V.detail?`<p>${rich(V.detail)}</p>`:\"\"};"),
    head: lineFrom(p, "const head=special?"),
    chip: (() => { const l = lineFrom(p, "a?tag(\"as built\","); return l ? l.replace(/,\s*$/, "") : null; })()
  };
  const board = h => { const m = /r\.chain\?chainCell\(r,st\):(pill\(STATUS\[st\],[\s\S]*?\))\}\$\{st==="next"/.exec(h);
    return { route: routeBlocks(h), status: grab(h, "const STATUS={", "}};"), pill: lineFrom(h, "const pill=(d,word,extra)=>"), stOf: lineFrom(h, "const stOf=r=>"), cell: m ? m[1] : null }; };
  return { ...P, work: board(T.work), org: board(T.org) };
}
const missing = P => Object.entries(P).flatMap(([k, v]) => v && typeof v === "object" ? Object.entries(v).filter(([j, x]) => j !== "route" && x == null).map(([j]) => `${k}.${j}`) : v == null ? [k] : []);

/* The outputs of the plan-board template for each input: { show, head, chip, panel, past, next, legend } */
function evalPlan(P, inputs) {
  const ctx = vm.createContext({ esc, INPUTS: inputs, OUT: null, JSON });
  const src = `
const rich=s=>"<R:"+esc(s)+">", codeOnly=s=>"<C:"+esc(s)+">", when=s=>"<W:"+esc(s)+">", prlink=n=>"<PR:"+n+">", relLink=s=>typeof s==="string"&&!!s, pair=(n,t)=>"#"+n+" "+t, ilink=n=>"<I:"+n+">";
const tag=(ck,v,cls)=>'<span class="chip'+(cls?" "+cls:"")+'"><span class="ck">'+ck+'</span> '+v+'</span>';
const REVIEW="review", PASS_NAME="Quality Review", ROUTE={}, routeKey=r=>r, runCtx=()=>({route:null,pass:null});
const subItems=(list,o,keys,what,noun)=>"<SUB "+what+" "+noun+(o&&o.past?" past":"")+": "+list.map(x=>(x.name||x.id)+"="+x.state).join(" | ")+">";
const unitProgress=(R,o,what)=>"<UNITS "+what+">";
let PLAN={}, REPO, ROWS=[], WIP={}, TRACKING=false, FOLDER, UP, SYSTEMS, STEP="", NOT_STARTED=false, HALTED=false, PAUSED=false, LANDED=false, STOPPED=false, FILLING=[], CURRENT=[], NEXT_ROW=null, ownStep="", PLAN_LANDED=false, SHOW_BRANCH=false, OPTS=[], IMPACT=null, RROWS=null;
const ISSUE_BOARDS=new Map(), issueBoardsOf=()=>new Map(), fillingOf=()=>[], researchRowsOf=()=>new Map(), leftForLater=()=>false;
const rowActive=r=>CURRENT.some(a=>{ const p=String(a).split("."); return p[0]===r.id&&p[1]!=="units"; });
${P.states}
${P.landedStates}
const stateOf=r=>(r&&r.asBuilt&&STATES[r.asBuilt.state])?r.asBuilt.state:"pending";
${P.stepName}
const stepLabel=s=>STEP_NAME[s]||String(s||"");
${P.stepOrder}
${P.special}
${P.nextStep}
${P.route}
${P.nextStepOf}
${P.derive}
${P.panel}
${P.past}
OUT=INPUTS.map(x=>{ PLAN=JSON.parse(JSON.stringify(x.plan)); derive(); const st=STEP||"—", special=STEP_SPECIAL[LANDED?"landed":st], a=PLAN.asBuilt;
  let headOut; { ${P.head} headOut=head; }
  const chipOut=${P.chip};
  const keys=new Set(), R={...WIP}, line=Array.isArray(WIP.steps)&&WIP.steps.length?WIP.steps:STEP_ORDER;
  const visits=(WIP.history&&Array.isArray(WIP.history["sub-issues"])?WIP.history["sub-issues"]:[]).filter(v=>v&&typeof v==="object");
  return { name:x.name, show:SHOW_BRANCH, head:headOut, chip:chipOut, panel:PANEL["sub-issues"](R,{held:false,keys},keys), panelKeys:[...keys],
    past:visits.map((V,i)=>PAST["sub-issues"](V,{key:"own",visit:i},new Set())), next:Object.fromEntries(line.map(s=>[s,nextStepOf(R,s)])),
    legend:Object.fromEntries(Object.keys(STATES).map(k=>[k,typeof stateDescOf==="function"?stateDescOf(k,ROWS):STATES[k].desc])),
    ...(x.doc?{ doc:PANEL.document(R,{held:false,keys},keys), docPast:(WIP.history&&Array.isArray(WIP.history.document)?WIP.history.document:[]).map((V,i)=>PAST.document(V,{key:"own",visit:i},new Set())) }:{}) }; });
`;
  vm.runInContext(src, ctx, { filename: "plan-board pieces" });
  return JSON.parse(JSON.stringify(ctx.OUT));
}
/* The outputs of a work board's State cell and its Legend's addition for each input: [{ name, cells, key }] */
function evalBoard(B, inputs) {
  const ctx = vm.createContext({ esc, INPUTS: inputs, OUT: null, JSON });
  const src = `
let ROWS=[];
${B.status}
${B.pill}
${B.stOf}
const heldRow=r=>["halted","escalated"].includes(stOf(r))&&!!(r.board||r.parent);
${B.route}
OUT=INPUTS.map(x=>{ ROWS=x.rows; return { name:x.name, cells:ROWS.map(r=>{ const st=stOf(r); return r.chain?null:${B.cell}; }), key:typeof LANDED_INTO_KEY==="function"?LANDED_INTO_KEY():"" }; });
`;
  vm.runInContext(src, ctx, { filename: "work-board pieces" });
  return JSON.parse(JSON.stringify(ctx.OUT));
}
/* every output of the three templates (texts T) on the inputs { plan, work, org } */
function evaluate(T, inputs) { const P = pieces(T); const miss = missing(P); if (miss.length) throw new Error(`the templates lack the pieces ${miss.join(", ")}`);
  return { plan: evalPlan(P, inputs.plan), work: evalBoard(P.work, inputs.work), org: evalBoard(P.org, inputs.org) }; }

/* ---------- the route-line stand-ins, built by hand in the shape the route line's data takes ---------- */
const LINE = ["sizing", "interview", "research", "architecture", "sub-issues", "implementation", "document", "landing", "merge", "landed"];
const STD_LINE = ["sizing", "interview", "research", "architecture", "document", "landing", "merge", "sub-issues", "implementation", "landed"];
const BR = "feature/one-branch";
const TASKS = [{ id: "docs", name: "The plan's documents reconciled", state: "done" }, { id: "state-boards", name: "State boards", state: "current" }, { id: "document-commit", name: "The Document commit", state: "todo" }];
const units = (n, landedInto) => Array.from({ length: n }, (_, i) => ({ id: `u${i + 1}`, unit: { n: i + 1, issue: 101 + i, ...(i < landedInto ? { landing: { pr: 201 + i, merge: `abc${i}def0`, into: BR } } : {}) }, asBuilt: { state: i < landedInto ? "landed" : "pending", ...(i < landedInto ? { into: BR } : {}) } }));
const tracking = (step, o) => ({ kind: "tracking", issue: 7, repo: "acme/widgets", status: (o && o.status) || "planned", branch: BR, rows: (o && o.rows) || units(4, 0),
  ...(o && o.asBuilt ? { asBuilt: o.asBuilt } : {}),
  wip: { step, steps: (o && o.steps) || LINE, ...(o && o.std ? {} : { line: { name: "one-branch", into: BR, at: "2026-11-23T00:00:00Z" } }), current: (o && o.current) || [], ...(o && o.wip ? o.wip : {}) } });

module.exports = function casesPrpWrTemplate(X) {
  const { sk } = X, targets = X.targets || [];
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x);
  const T = { plan: rd(tp("templates/work/dashboard.html")), work: rd(tp("templates/work/board.html")), org: rd(tp("templates/work/org-board.html")) };
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const P = pieces(T);

  guard("the pieces the cases read: found in the three templates", c => {
    const miss = missing(P);
    c.push(["every piece found (the states, the step names and line, the step after each step, derive(), the step Panels, the strip's head, the header's as-built tag, the work boards' State cell)", !miss.length, miss.join(", ") || "all found"]);
    c.push(["the route line's helpers are in each template (marked [route-line])", /oneBranchOf/.test(P.route) && /stateDescOf/.test(P.route) && /landedInto/.test(P.work.route) && /landedInto/.test(P.org.route), js([!!P.route, !!P.work.route, !!P.org.route])]);
    c.push(["the plan-board template's four Legends of the unit states and the unit inspector name the landed state through stateDescOf()", (T.plan.match(/esc\(stateDescOf\(/g) || []).length === 5, `${(T.plan.match(/esc\(stateDescOf\(/g) || []).length} sites`]);
    const F = require(sk("system/scripts/features.js")), miss2 = [["plan-board", T.plan], ["work-board", T.work], ["org-board", T.org]].flatMap(([k, h]) => (F.TYPES.includes(k) ? F.probe(h, k) : []).map(m => `${k}: ${m.id}`));
    c.push(["every feature probe still passes the three templates (system/scripts/features.js)", !miss2.length, miss2.join(", ") || "none missing"]);
    c.push(["each work board's Legend adds the qualifier's entry once", (T.work.match(/LANDED_INTO_KEY\(\)\+/g) || []).length === 1 && (T.org.match(/LANDED_INTO_KEY\(\)\+/g) || []).length === 1, "LANDED_INTO_KEY()"]);
  });

  guard("on the route line: the branch shown until the board has landed", c => {
    const ins = [
      { name: "sub-issues", plan: tracking("sub-issues") },
      { name: "implementation, a unit landed into the branch", plan: tracking("implementation", { status: "building", rows: units(4, 1), current: ["u2"] }) },
      { name: "document, every unit but the last landed", plan: tracking("document", { status: "building", rows: units(4, 3) }) },
      { name: "landed, built at the final merge", plan: tracking("landed", { status: "built", rows: units(4, 3).map((r, i) => i === 3 ? { ...r, asBuilt: { state: "landed" } } : r), asBuilt: { sha: "f1na1ff", merge: "f1na1ff", pr: 300, date: "2026-12-01" } }) },
      { name: "standard line, implementation (no wip.line)", plan: tracking("implementation", { std: true, steps: STD_LINE, status: "building", current: ["u1"] }) }];
    const o = evalPlan(P, ins);
    c.push(["at Sub-issues: the branch shown", o[0].show === true, js(o[0].show)]);
    c.push(["at Implementation, a unit landed into the branch: still shown (the branch lives until the final merge)", o[1].show === true, js(o[1].show)]);
    c.push(["at Document, before the final merge: still shown", o[2].show === true, js(o[2].show)]);
    c.push(["landed: no longer shown", o[3].show === false, js(o[3].show)]);
    c.push(["a tracking board on the standard line at Implementation: not shown, as before", o[4].show === false, js(o[4].show)]);
  });

  guard("on the route line: the Sub-issues step Panel's wording, the plan's Document tasks listed", c => {
    const ins = [
      { name: "sub-issues, the plan's tasks in wip.document", plan: tracking("sub-issues", { wip: { document: { tasks: TASKS } } }) },
      { name: "sub-issues, no task recorded", plan: tracking("sub-issues") },
      { name: "implementation, the tasks frozen into the Sub-issues visit", plan: tracking("implementation", { status: "building", current: ["u1"], wip: { history: { "sub-issues": [{ since: "2026-11-23T00:00:00Z", ended: "2026-11-24T00:00:00Z", endedBy: "sized", units: { done: 4, total: 4 }, document: { tasks: TASKS.map(x => ({ ...x, state: "done" })) } }] } } }) }];
    const o = evalPlan(P, ins), p = o[0].panel;
    c.push(["the plan's documents are on the branch, named", p.includes(`The plan's documents are on the branch <code>${esc(BR)}</code>`), p.slice(0, 220)]);
    c.push(["each unit is filed as a sub-issue; each lands into that branch; the tracking issue's own landing, after the last of them, merges it into the default branch", p.includes("each unit of its architecture is filed as a sub-issue of this one; each unit lands into that branch, and the tracking issue's own landing, after the last of them, merges the branch into the default branch."), p.slice(0, 400)]);
    c.push(["no word that the plan has landed", !/The plan has landed/.test(p), /The plan has landed/.test(p) ? p.slice(0, 120) : "absent"]);
    c.push(["the plan's Document tasks counted and listed, as the Document step lists its tasks", p.includes(`<p class="sp-sum">The plan's Document stages: 1 of 3 done</p><SUB document stage: The plan's documents reconciled=done | State boards=current | The Document commit=todo>`), p]);
    c.push(["the units' filing still counted", /<UNITS filed>$/.test(p), p.slice(-40)]);
    c.push(["with no task recorded: no task list", !/Document stages/.test(o[1].panel) && /The plan's documents are on the branch/.test(o[1].panel), o[1].panel.slice(0, 120)]);
    c.push(["the finished Sub-issues visit lists the plan's tasks as they stood, as a finished step lists them", (o[2].past[0] || "").includes(`<p class="sp-sum">The plan's Document stages: 3 of 3 done</p><SUB document stage past: `) && /4 of 4 units filed as sub-issues/.test(o[2].past[0] || ""), js(o[2].past)]);
  });

  guard("on the route line: the step after Document is the tracking issue's own land, and the Document step with no task yet says that landing reports them", c => {
    const o = evalPlan(P, [{ name: "document", plan: tracking("document", { status: "building", rows: units(4, 3) }) }]);
    c.push(["Document: next, the tracking issue's own land, which merges the branch into the default branch", o[0].next.document === `Landing: the tracking issue's own land, which merges the branch ${BR} into the default branch`, js(o[0].next.document)]);
    c.push(["Sub-issues: next, the first unit's run, as on every line", o[0].next["sub-issues"] === "Implementation: the first unit's run, its board laid when it starts", js(o[0].next["sub-issues"])]);
    c.push(["Landing, Merge: next as on every line", o[0].next.landing === "Merge" && o[0].next.merge === "Landed", js([o[0].next.landing, o[0].next.merge])]);
    /* the Document step with no task yet: the tracking issue's own landing, a run of its own after its last unit, reports its tasks */
    const SUBV = { since: "2026-11-23T00:00:00Z", ended: "2026-11-24T00:00:00Z", endedBy: "sized" };
    const d = evalPlan(P, [
      { name: "document, no task yet", doc: true, plan: tracking("document", { status: "building", rows: units(4, 3), current: ["u4"] }) },
      { name: "document, its own tasks", doc: true, plan: tracking("document", { status: "building", rows: units(4, 3), wip: { document: { tasks: TASKS } } }) },
      { name: "landed: the final Document visit with no task, and the plan's own Document visit with none", doc: true, plan: tracking("landed", { status: "built", rows: units(4, 4),
        wip: { history: { "sub-issues": [SUBV], document: [{ since: "2026-11-22T00:00:00Z", ended: "2026-11-22T12:00:00Z", endedBy: "steps-line" }, { since: "2026-11-30T00:00:00Z", ended: "2026-12-01T00:00:00Z", endedBy: "landing" }] } } }) },
      { name: "standard line, document, no task", doc: true, plan: tracking("document", { std: true, steps: STD_LINE }) }]);
    c.push(["Document, no task yet: the tracking issue's own landing brings the documents up on the branch and then merges it", d[0].doc.endsWith(`<p>No stage recorded yet: the tracking issue's own landing, after its last unit, brings the documents up to the build on the branch <code>${esc(BR)}</code>, and then merges the branch into the default branch.</p>`) && !/last unit's board/.test(d[0].doc), d[0].doc.slice(-260)]);
    c.push(["Document with tasks of its own: counted and listed as on every line", /<p class="sp-sum">1 of 3 stages done<\/p><SUB document stage: /.test(d[1].doc) && !/last unit's board/.test(d[1].doc), d[1].doc.slice(-200)]);
    c.push(["a finished Document visit with no task, after the units' runs began or before them (ended by steps-line): \"No stage was recorded.\"", d[2].docPast[1] === "<p>No stage was recorded.</p>" && d[2].docPast[0] === "<p>No stage was recorded.</p>", js(d[2].docPast)]);
    c.push(["the standard line's Document step with no task: \"No stage recorded yet.\", as before", d[3].doc.endsWith("<p>No stage recorded yet.</p>"), d[3].doc.slice(-60)]);
  });

  guard("the landed state's Legend words: the branch a unit merged into", c => {
    const ins = [{ name: "three landed into the branch, the last into the default branch", plan: tracking("landed", { status: "built", rows: units(4, 3).map((r, i) => i === 3 ? { ...r, asBuilt: { state: "landed" } } : r) }) },
      { name: "two landed into the branch", plan: tracking("implementation", { status: "building", rows: units(4, 2), current: ["u3"] }) },
      { name: "a unit landed, the into on its unit.landing mirror alone", plan: tracking("implementation", { status: "building", rows: units(2, 1).map((r, i) => i === 0 ? { ...r, asBuilt: { state: "landed" } } : r) }) }];
    const o = evalPlan(P, ins);
    c.push(["mixed: the branch named, and the unit with none into the default branch", o[0].legend.landed === `merged into the branch ${BR}; a unit with no branch named, into the default branch`, js(o[0].legend.landed)]);
    c.push(["every landed unit into the branch: the branch named", o[1].legend.landed === `merged into the branch ${BR}`, js(o[1].legend.landed)]);
    c.push(["read from the unit.landing mirror too", o[2].legend.landed === `merged into the branch ${BR}`, js(o[2].legend.landed)]);
    c.push(["every other state's words unchanged", ["pending", "complete", "dropped"].every(k => o[0].legend[k] === o[1].legend[k]), js([o[0].legend.pending, o[0].legend.complete])]);
    /* the unit inspector reads the state's words from the one row it shows, stateDescOf(st,[r]) */
    const one = evalPlan(P, [{ name: "the inspector's row, landed into the branch", plan: tracking("implementation", { status: "building", rows: units(1, 1) }) },
      { name: "the inspector's row, landed with no branch named", plan: tracking("implementation", { status: "building", rows: units(1, 1).map(r => ({ ...r, unit: { ...r.unit, landing: { pr: 201 } }, asBuilt: { state: "landed" } })) }) }]);
    c.push(["the unit inspector takes the state's words from its own row: the branch named for a unit landed into it", /\$\{esc\(stateDescOf\(st,\[r\]\)\)\}<\/div>\$\{landingChips\(r\)\}/.test(grab(T.plan, "function inspectBuilt(r){", "</dl>`); }") || "") && one[0].legend.landed === `merged into the branch ${BR}`, js(one[0].legend.landed)]);
    c.push(["the unit inspector, for a unit landed with no branch named: the state's own words", one[1].legend.landed === "merged into the default branch", js(one[1].legend.landed)]);
  });

  guard("a unit's own board landed into a branch: \"Landed into <branch>\"", c => {
    const unitBoard = into => ({ kind: "issue", issue: 101, repo: "acme/widgets", status: "built", branch: "feat/unit-1", parent: { issue: 7 }, rows: [{ id: "a", asBuilt: { state: "as-planned" } }],
      asBuilt: { ref: "main", sha: "abc1234", date: "2026-11-25", pr: 201, merge: "abc1234", ...(into ? { into } : {}) }, wip: { step: "landed", steps: STD_LINE.filter(s => !["sub-issues"].includes(s)) } });
    const o = evalPlan(P, [{ name: "into the branch", plan: unitBoard(BR) }, { name: "into the default branch", plan: unitBoard(null) }]);
    c.push(["the strip's head reads \"Landed into <branch>\"", o[0].head.includes(`Landed into <code>${esc(BR)}</code></span>`), o[0].head]);
    c.push(["the header's as-built tag names the branch it merged into", o[0].chip.includes(`<b>${esc(BR)} abc1234</b>`), o[0].chip]);
    c.push(["a board landed into the default branch reads \"Landed\" and its ref, as before", /Landed<\/span>$/.test(o[1].head) && o[1].chip.includes("<b>main abc1234</b>"), js([o[1].head, o[1].chip])]);
    c.push(["the branch is not shown once landed", o[0].show === false, js(o[0].show)]);
  });

  guard("the work boards: \"landed into <branch>\" while the tracking issue has not landed, plain \"landed\" once it has", c => {
    const rows = parentLanded => [{ issue: 7, status: parentLanded ? "landed" : "building", chain: { units: [] } },
      { issue: 101, status: "landed", parent: 7, board: "x", landed: { pr: 201, date: "2026-11-25", into: BR } },
      { issue: 102, status: "building", parent: 7, board: "y", active: true }];
    const ins = [{ name: "tracking issue not landed", rows: rows(false) }, { name: "tracking issue landed", rows: rows(true) }];
    [["the repository work board", P.work], ["the org work board", P.org]].forEach(([nm, B]) => {
      const o = evalBoard(B, ins);
      c.push([`${nm}: the unit's State cell reads "landed into <branch>"`, (o[0].cells[1] || "").includes(`</i>landed into ${esc(BR)}</span>`), js(o[0].cells[1])]);
      c.push([`${nm}: its Legend explains it`, /landed into &lt;branch&gt;<\/span> a unit merged into its tracking issue's branch, which reaches the default branch in one merge at the end/.test(o[0].key), o[0].key]);
      c.push([`${nm}: once the tracking issue has landed, plain "landed", and no Legend entry`, /<\/i>landed<\/span>$/.test(o[1].cells[1] || "") && o[1].key === "", js([o[1].cells[1], o[1].key])]);
      c.push([`${nm}: a row with no into, unchanged`, /<\/i>building<\/span>$/.test(o[0].cells[2] || ""), js(o[0].cells[2])]);
    });
  });

  guard("on standard data (no wip.line, no into): every output equal to the templates' before the route line (verify/prp/wr-route-template/)", c => {
    const inputs = JSON.parse(fs.readFileSync(path.join(FIX, "inputs.json"), "utf8")), expected = JSON.parse(fs.readFileSync(path.join(FIX, "expected.json"), "utf8"));
    const clean = !JSON.stringify(inputs).includes("\"into\"") && !JSON.stringify(inputs).includes("\"line\"");
    c.push(["the inputs hold no wip.line and no into", clean, clean ? "none" : "found"]);
    const got = evaluate(T, inputs);
    ["plan", "work", "org"].forEach(k => {
      const e = expected[k] || [], g = got[k] || [], diff = e.map((x, i) => [x, g[i]]).filter(([x, y]) => js(x) !== js(y));
      c.push([`${k === "plan" ? "the issue and tracking board" : k === "work" ? "the repository work board" : "the org work board"}: ${e.length} inputs, each output equal`, e.length > 0 && e.length === g.length && !diff.length,
        diff.length ? `${diff.length} differ, the first ${diff[0][0].name}: ${Object.keys(diff[0][0]).filter(f => js(diff[0][0][f]) !== js((diff[0][1] || {})[f])).join(", ")}` : `${g.length} equal`]);
    });
  });
  return groups;
};
module.exports.evaluate = evaluate;
module.exports.pieces = pieces;

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-wr-template");
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  const targets = ["templates/work/dashboard.html", "templates/work/board.html", "templates/work/org-board.html"].map(name => ({ name, path: sk(name) }));
  let bad = 0;
  module.exports({ sk, out, targets }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
