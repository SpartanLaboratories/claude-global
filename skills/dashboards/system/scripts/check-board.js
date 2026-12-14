#!/usr/bin/env node
// The browser checker for every board: system, supersystem and repository state boards, issue boards and the repository work board.
// Opens a board in headless Chrome (or Edge), clicks every tab, and reports whether each panel rendered, whether it shows a
// legend, and whether any script error fired; then checks the board-kind rules. Writes a screenshot beside the report.
//
//   node check-board.js <board.html> [--out <dir>] [--tab <tabId>] [--width 1400] [--height 1500] [--theme light|dark] [--frame <px>]
//
// Board kind: <meta name="dashboard" content="plan-board|work-board|org-work-board"> marks an issue board or the repository work board; anything else is a
// system board. Exit code 0 when, for every kind: every tab rendered with a visible legend (.legend, .key on a board drawn on an older
// template, or .c4-legend on the C4 tab, .c4key before it), the
// Context Panel is headed exactly "Context", the footer is "Corresponds to <source>." and its authority sentence (GUIDANCE.md
// §3), no link is a dead href="#", the board has no horizontal scroll at the width
// checked, no sizing is shown (levelrefs.js: the word in any of its forms, numbered or not, in any
// tab's text or the board's), no system colour falls in a status spectrum (palette.js: the --sys-N slots and a system board's
// --server / --client / --wire, read from the board's CSS and, in the browser, as the theme of the pass computes them), and no
// error fired. Then, by kind: a system board has a visible Guarantees Panel
// (.guarantees holding at least one .guarantee-card; .bubble on a board drawn on an older template, not yet spliced) and, when the board sits under a docs/dashboards/ with a systems.json in a git
// work tree, no registry board or DSL file is git-ignored, and every entry of its BOARDS map (issue number → issue board) names a
// board file that is there; an issue board has a visible WIP strip (.wip) with its own legend, and its
// Impact tab shows no planning information (no dashed element, no planned / as-built pill, no changes-from-the-plan list). On every
// kind, dashed means only planned or pending (GUIDANCE.md §1): a dashed border or SVG stroke on any tab (every C4 view of a system
// board included) that marks nothing planned or pending fails (DASHED NOT PLANNED), and so does a workspace.dsl element style with
// "border dashed" on a tag other than Planned, read from the board without a browser. --theme sets
// data-theme on <html>. --frame loads the board inside an iframe of that width (the harness for real phone widths, below what
// headless Chrome lays out as a window). The board is loaded from a wrapper copy in the output directory, so the committed file
// is never modified.
//
//   node check-board.js <board.html> --auto [--out <dir>]
//
// --auto gives a board a browser pass only when it diverges from its template (GUIDANCE.md §8; deviation.js). A board that is a verified
// template plus its data gets none: an issue board or work board whose data block is all it adds, and a system, supersystem or
// repository state board whose CSS, tabs, script before MODEL (less its board-filled lines: REPO, SRC and the "// fill:" lines) and
// renderer are the verified template's; the checks that need no browser (below) cover it. A board that diverges — declared or not,
// made from an older template — or whose template changed since verify/verify-templates.js last verified it gets the full pass (light,
// dark, 520 px, a 390 px frame, a 1920 x 1080 desktop).
//
// DASHBOARDS_NO_BROWSER=1 in the environment (verify/verify-templates.js sets it unless run with --browser) forbids a browser: a run
// that would open one runs the checks that need no browser, prints "CHECK browser: NOT RUN" and exits 3.
//
//   node check-board.js <board.html> --auto --no-browser
//
// --no-browser runs every check that needs no browser (the palette, the DSL's dashes, the board links, the git-ignore check, and the
// board's data: its state block, the embedded copies of state.json, workspace.dsl and systems.json, its part references; system/RULES.md
// §9) and names the browser pass it defers. On a state board it also warns on a test set written by its old number (TEST SET BY NUMBER,
// as check.js warns on an issue board's data; GUIDANCE.md §4). The data-only path of a state board (apply-state.js, system/RULES.md §10) runs it.
// On every pass, a board that names a private repository fails, PRIVATE REPOSITORY (plan/RULES.md §1, "Private repositories"; privaterefs.js).
const fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const args = process.argv.slice(2);
const USAGE_LINE = "usage: node check-board.js <board.html> [--auto [--no-browser]] [--out <dir>] [--tab <tabId>] [--width n] [--height n] [--theme light|dark] [--frame <px>]";
require("./cliargs.js").strict(args, { usage: "usage: node check-board.js <board.html> [--auto [--no-browser [--features-as-notes]]] [--out <dir>] [--tab <tabId>] [--width n] [--height n] [--theme light|dark] [--frame <px>]", valued: ["out", "tab", "width", "height", "theme", "frame"], flags: ["auto", "no-browser", "features-as-notes"], min: 1, max: 1 });
if (args.includes("--no-browser") && !args.includes("--auto")) { console.error(USAGE_LINE + "\n(--no-browser goes with --auto: the checks that need no browser, the browser pass deferred)"); process.exit(2); }
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : def; };
/* DASHBOARDS_NO_BROWSER=1: no browser is opened (verify/verify-templates.js sets it unless run with --browser; GUIDANCE.md §8) */
function noBrowser() { return process.env.DASHBOARDS_NO_BROWSER === "1"; }
const VALUED = ["--out", "--tab", "--width", "--height", "--theme", "--frame"];
const page = args.find((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.includes(args[i - 1])));
if (!page) { console.error("usage: node check-board.js <board.html> [--auto [--no-browser]] [--out <dir>] [--tab <tabId>] [--width n] [--height n] [--theme light|dark] [--frame <px>]"); process.exit(2); }

/* The palette (GUIDANCE.md §1; palette.js), read from the board's CSS without a browser, so it holds on every board whatever its
   passes: a system colour in a status spectrum fails; a slot that is not the shared palette's value is a warning. */
const { paletteCheck, ALLOWED_HUES, STATUS_MIN_SAT } = require("./palette.js");
const palette = fs.existsSync(page) ? paletteCheck(fs.readFileSync(page, "utf8")) : { tokens: 0, problems: [], warnings: [] };
/* Dashed means only planned (GUIDANCE.md §1): in the embedded workspace.dsl's styles, only the Planned tag may draw a dashed border.
   Read from the board without a browser, so it holds on every pass, --auto included. */
const dslDashes = (() => { if (!fs.existsSync(page)) return []; const m = fs.readFileSync(page, "utf8").match(/<script type="text\/plain" id="dsl">([\s\S]*?)<\/script>/); if (!m) return [];
  return [...m[1].matchAll(/^\s*element\s+"([^"]+)"\s*\{([^}]*)\}/gm)].filter(x => x[1] !== "Planned" && /\bborder\s+dashed\b/.test(x[2])).map(x => "DASHED NOT PLANNED: workspace.dsl styles element \"" + x[1] + "\" with border dashed: only Planned is dashed; draw it solid or dotted"); })();
const paletteLines = () => [`CHECK palette: ${palette.tokens} system-colour tokens${palette.problems.length ? "" : ", none in a status spectrum"}`,
  ...palette.problems.map(p => "CHECK palette: PALETTE IN STATUS HUE " + p), ...palette.warnings.map(w => "CHECK palette: warning: " + w),
  ...dslDashes.map(p => "CHECK dsl: " + p)];

/* A board's own scripts and data blocks, read without a browser, on every pass (--auto and --no-browser included): every inline classic
   script compiles and every JSON data block parses. A board whose MODEL lost a comma, or whose data was cut, draws nothing, and a board
   that is its verified template plus its data gets no browser pass under --auto, so this is where it fails (SCRIPT DOES NOT COMPILE, DATA
   DOES NOT PARSE). Compiling runs none of the code. A module script, one loaded from a file, and a block of another type (the embedded
   workspace.dsl) are not read here; an empty data block is no data. */
function scriptChecks() {
  if (!src) return null;
  const vm = require("vm"), problems = []; let scripts = 0, data = 0;
  for (const m of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1], body = m[2], type = ((/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || "").toLowerCase(), id = (/\bid\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const at = src.slice(0, m.index + m[0].indexOf(">") + 1).split("\n").length, what = `the ${id ? `"${id}" ` : ""}${/json$/.test(type) ? "data block" : "script"} opened on line ${at}`;
    if (!type || /^(text|application)\/(x-)?(java|ecma)script$/.test(type)) {
      scripts++;
      try { new vm.Script(body, { filename: "board-script" }); }
      catch (e) { const ln = (/board-script:(\d+)/.exec(String(e.stack)) || [])[1]; problems.push(`SCRIPT DOES NOT COMPILE: ${what}${ln ? `, at line ${at + Number(ln) - 1} of the board` : ""}: ${e.name}: ${e.message}: the board draws nothing past it`); }
    } else if (/json$/.test(type)) {
      if (!body.trim()) continue; data++;
      try { JSON.parse(body); } catch (e) { problems.push(`DATA DOES NOT PARSE: ${what}: ${e.message}: the board cannot read it`); }
    }
  }
  const notScripts = problems.filter(p => /^SCRIPT/.test(p)).length, notData = problems.length - notScripts;
  return { note: `scripts: ${scripts - notScripts} of ${scripts} script${scripts === 1 ? "" : "s"} compiled, ${data - notData} of ${data} data block${data === 1 ? "" : "s"} parsed`, problems };
}
/* The checks that need no browser, on every pass (--auto and --no-browser included): the registry's git-ignore check, the board links,
   and the board's data (the state block, the embedded copies of state.json, workspace.dsl and systems.json, the part references). */
const src = fs.existsSync(page) ? fs.readFileSync(page, "utf8") : "";
const regCheck = registryIgnored(), boardCheck = boardLinks(), stateCheck = stateChecks(), featureCheck = featureChecks(), linkCheck = deadLinks(), titleCheck = titleChecks(), nameCheck = nameChecks(), testSetCheck = testSetChecks(), termCheck = termChecks(), privateCheck = privateChecks(), scriptCheck = scriptChecks();
const staticChecks = [scriptCheck, regCheck, boardCheck, stateCheck, linkCheck, featureCheck, titleCheck, nameCheck, testSetCheck, termCheck, privateCheck].filter(Boolean);
const staticLines = () => staticChecks.flatMap(c => [...(c.note ? ["CHECK " + c.note] : []), ...(c.notes || []).map(n => "CHECK " + n), ...c.problems.map(p => "CHECK " + p)]);
const staticProblems = staticChecks.flatMap(c => c.problems);

if (args.includes("--auto")) {
  const { deviation } = require("./deviation.js");
  const d = deviation(page);
  paletteLines().forEach(l => console.log(l));
  staticLines().forEach(l => console.log(l));
  if (args.includes("--no-browser")) {
    /* the data-only path (apply-state.js): every check that needs no browser; the browser pass the board needs is named and left to
       the enrichment's next look (the pre-merge refresh) */
    const bad = palette.problems.length + dslDashes.length + staticProblems.length;
    console.log(`CHECK template: ${d.kind} board · ${d.verdict} · browser pass deferred (${d.passes === "none" ? "none needed" : "the full pass"})`);
    d.notes.forEach(n => console.log("CHECK template: " + n));
    console.log(bad ? `FAIL: ${bad} problem(s) found without a browser` : "PASS (no browser)"); process.exit(bad ? 1 : 0);
  }
  console.log(`CHECK template: ${d.kind} board · ${d.verdict} · ${d.passes === "none" ? "no browser pass (the verified template plus its data)" : "full pass (light, dark, 520, frame 390, desktop 1920x1080)"}`);
  d.notes.forEach(n => console.log("CHECK template: " + n));
  if (d.passes === "none") { const bad = palette.problems.length || dslDashes.length || staticProblems.length; console.log(bad ? `FAIL: ${palette.problems.length ? "a system colour in a status spectrum" : dslDashes.length ? "a dashed DSL style that is not Planned" : staticProblems[0]}` : "PASS"); process.exit(bad ? 1 : 0); }
  const rest = args.filter(a => a !== "--auto" && a !== page);
  if (noBrowser()) { const bad = palette.problems.length + dslDashes.length + staticProblems.length; console.log("CHECK browser: NOT RUN: the full pass needs a browser and DASHBOARDS_NO_BROWSER=1 forbids one");
    console.log(bad ? `FAIL: ${bad} problem(s) found without a browser` : "NOT RUN (no browser): the checks that need none pass"); process.exit(bad ? 1 : 3); }
  const modes = [[], ["--theme", "dark"], ["--width", "520"], ["--frame", "390"], ["--width", "1920", "--height", "1080"]];
  let failed = 0;
  modes.forEach(m => {
    const r = cp.spawnSync(process.execPath, [__filename, page, ...rest, ...m], { encoding: "utf8" });
    const lines = (r.stdout || "").trim().split(/\r?\n/), label = m.join(" ") || "light";
    const bad = lines.filter(l => !/^CHECK note:/.test(l) && !(r.status === 0 && /FEATURE MISSING/.test(l))).filter(l => /CHECK ERROR|Uncaught|threw|NOT VISIBLE|NO LEGEND|MISSING|WRONG HEADING|DEAD href|TOO MANY|HORIZONTAL SCROLL|GRADE REFERENCE|LEVEL REFERENCE|RAW UTC STAMP|PALETTE IN STATUS HUE|IMPACT SHOWS PLANNING|DASHED NOT PLANNED|FOOTER NOT IN ITS FORM|GIT-IGNORED|DEAD BOARD LINK|DEAD LINK|BOARDS UNREADABLE|STATE |EMBED DIFFERS|PART UNKNOWN|FEATURE MISSING|STATUS DISAGREES WITH CODE|STRUCTURE CANVAS|REGISTRY INVALID|PRIVATE REPOSITOR|FAIL/.test(l));
    console.log(`CHECK pass ${label}: ${r.status === 0 ? "PASS" : "FAIL"} · ${(lines.find(l => l.startsWith("screenshot:")) || "").replace("screenshot: ", "")}`);
    bad.forEach(l => console.log("  " + l));
    if (r.status !== 0) failed++;
  });
  console.log(failed ? `FAIL: ${failed} of ${modes.length} pass(es)` : "PASS");
  process.exit(failed ? 1 : 0);
}
/* a run that allows no browser (verify/verify-templates.js without --browser): the checks that need none, then exit 3 */
if (noBrowser()) { paletteLines().forEach(l => console.log(l)); staticLines().forEach(l => console.log(l)); const bad = palette.problems.length + dslDashes.length + staticProblems.length;
  console.log("CHECK browser: NOT RUN: this pass needs a browser and DASHBOARDS_NO_BROWSER=1 forbids one");
  console.log(bad ? `FAIL: ${bad} problem(s) found without a browser` : "NOT RUN (no browser): the checks that need none pass"); process.exit(bad ? 1 : 3); }
const out = opt("out", path.join(os.tmpdir(), "dashboard-check")), tab = opt("tab", ""), theme = opt("theme", ""), frame = +opt("frame", 0);
const width = +opt("width", frame ? frame + 48 : 1400), height = +opt("height", 1500);
fs.mkdirSync(out, { recursive: true });

const browsers = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const { GRADE_PATTERNS, SLUG_PATTERNS, quotedTitles, codeRanges } = require("./levelrefs.js");
/* the issue titles the board's data quotes (GUIDANCE.md §4, "An issue's title is quoted verbatim"): a data view prints them JSON-quoted, and the browser pass leaves them out
   of its sizing scan there, as it leaves out the titles the board marks data-issue-title */
const QUOTED = (() => { const L = require("./statelib.js"), all = []; ["plan", "board", "state"].forEach(id => { const t = L.blockText(src, id); if (t == null) return; try { all.push(...quotedTitles(JSON.parse(t))); } catch (e) { /* the data checks report it */ } });
  return [...new Set(all)].filter(t => t).map(t => JSON.stringify(t)); })();
const browser = process.env.CHROME && fs.existsSync(process.env.CHROME) ? process.env.CHROME : browsers.find(b => fs.existsSync(b));
if (!browser) { console.error("no Chrome/Edge found; set CHROME=<path to binary>"); process.exit(2); }

// The probe appended to the board: report tab clicks and errors through console.log, which headless Chrome echoes to stderr with
// --enable-logging=stderr (from an iframe too). A legend counts when it is rendered (not display:none) and has at least one entry.
const probe = `<script>
window.addEventListener("error",e=>console.log("CHECK ERROR: "+e.message+" @"+(e.filename||"")+":"+e.lineno));
window.addEventListener("load",()=>{ setTimeout(()=>{
  const theme=${JSON.stringify(theme)}; if(theme) document.documentElement.dataset.theme=theme;
  const meta=document.querySelector('meta[name="dashboard"]'), kind=meta?meta.content:"system";
  console.log("CHECK kind: "+kind);
  const shown=e=>!!e&&e.offsetParent!==null;
  const tabs=[...document.querySelectorAll('[role="tab"]')]; console.log("CHECK tabs: "+tabs.length);
  /* no sizing is ever shown (levelrefs.js, from the finding tool's patterns): the text of every tab, then of the whole board, is
     scanned, each pattern with its own flags (global added where they lack it, as the scan below runs exec() to the end) */
  const LV=${JSON.stringify(GRADE_PATTERNS)}.map(([s,f,cf])=>({re:new RegExp(s,f.includes("g")?f:f+"g"),cf:!!cf})), lvHits=new Set();
  /* a pattern of a word the list reads in code form (cf) drops a match that stands in code (finding.md, "A technical sense by its marker"):
     its text is read with each <code> wrapped in backticks and each <pre> fenced, for the moment of the reading, and a match inside a
     backtick span or a fenced block of it (the finding tool's codeRanges()) is dropped */
  const CR=${codeRanges.toString()}, BT=String.fromCharCode(96), NL=String.fromCharCode(10), FENCE=NL+BT+BT+BT+NL;
  const ticked=(el,read)=>{ const added=[], put=(e,a,b)=>{ const x=document.createTextNode(a), y=document.createTextNode(b); e.insertBefore(x,e.firstChild); e.appendChild(y); added.push(x,y); };
    el.querySelectorAll("pre").forEach(p=>put(p,FENCE,FENCE)); el.querySelectorAll("code").forEach(c=>{ if(!c.closest("pre")) put(c,BT,BT); });
    try{ return read(el); }finally{ added.forEach(n=>n.remove()); } };
  const lvMatches=(x,t)=>{ const out=[], rs=x.cf?CR(t):null; x.re.lastIndex=0; let m; while((m=x.re.exec(t))) if(!rs||!rs.some(r=>r.index<=m.index&&m.index+m[0].length<=r.end)) out.push(m[0]); return out; };
  /* a slug made from an issue's title (a plan folder's name, where a path puts it) is left out as the title is (levelrefs.js maskSlugs();
     GUIDANCE.md §4) */
  const SL=${JSON.stringify(SLUG_PATTERNS)}.map(s=>new RegExp(s,"g")), unslug=t=>SL.reduce((x,re)=>x.replace(re,"\\u0001"),t||"");
  const lvScan=(el,where)=>{ const txt=unslug(textOf(el)), tc=LV.some(x=>x.cf)?unslug(ticked(el,textOf)):""; LV.forEach(x=>lvMatches(x,x.cf?tc:txt).forEach(h=>lvHits.add(where+": “"+h+"”"))); };
  /* An issue's title is quoted verbatim and marked data-issue-title (GUIDANCE.md §4, "An issue's title is quoted verbatim"): its text is left out of the
     scan above (textOf() reads a part's rendered text with the titles hidden), and a sizing in it is a defect in the issue, flagged
     by number by the issue-title flag, never a failure of the board (the title's own words are not printed: they are the issue's) */
  const hideT=document.createElement("style"); hideT.textContent="[data-issue-title]{display:none!important}"; document.head.appendChild(hideT); hideT.disabled=true;
  const QT=${JSON.stringify(QUOTED).replace(/</g, "\\u003c")};
  const textOf=el=>{ if(!el) return ""; hideT.disabled=false; let t=el.innerText; hideT.disabled=true; QT.forEach(q=>{ t=t.split(q).join('""'); }); return t; };
  const tHits=new Set(), tSeen=new Set(); const titleScan=()=>document.querySelectorAll("[data-issue-title]").forEach(e=>{ tSeen.add(e.dataset.issueTitle); if(LV.some(x=>lvMatches(x,x.cf?ticked(e,y=>y.textContent||""):e.textContent||"").length)) tHits.add("#"+e.dataset.issueTitle); });
  /* Dashed means only planned or pending (GUIDANCE.md §1), on every tab of every kind: a dashed border or outline, or a dashed SVG
     stroke (a dash of 3 px or more; shorter is dotted: standalone or conditional), on an element that is not, and is not inside, one
     marked planned or pending by the kind's own classes. Diagram furniture (lifelines, returns, boundary frames) is solid. */
  const PLANNED_SEL=kind==="plan-board"?".planned,.pending,.deferred,.todo,.dashed,.pln,.hollow,.dash,.next,.st-pending,.st-deferred,.pend":kind==="work-board"||kind==="org-work-board"?".dashed,.pln,.nob":".planned,.dashed,.pln";
  const dashHits=new Map(), SIDES=["Top","Right","Bottom","Left"], SHAPES=new Set(["line","path","rect","polygon","polyline","circle","ellipse"]);
  const seen=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
  const clsOf=e=>String(e.getAttribute("class")||"").trim().split(/\\s+/).filter(Boolean).map(c=>"."+c).join("");
  const nameOf=e=>e.tagName.toLowerCase()+clsOf(e)+(e.parentElement&&clsOf(e.parentElement)?" in "+clsOf(e.parentElement):"");
  const dashScan=where=>{ document.querySelectorAll("body *").forEach(e=>{ if(e.closest("defs,marker,script,style")||!seen(e)) return; const s=getComputedStyle(e); let dashed=false;
    if(e instanceof SVGElement){ if(SHAPES.has(e.tagName.toLowerCase())&&s.stroke!=="none"&&s.strokeDasharray&&s.strokeDasharray!=="none") dashed=parseFloat(s.strokeDasharray)>=3; }
    else dashed=SIDES.some(d=>s["border"+d+"Style"]==="dashed"&&parseFloat(s["border"+d+"Width"])>0)||(s.outlineStyle==="dashed"&&parseFloat(s.outlineWidth)>0);
    if(dashed&&!e.closest(PLANNED_SEL)){ const k=nameOf(e); if(!dashHits.has(k)) dashHits.set(k,where); } }); };
  tabs.forEach(t=>{ try{ t.click(); dashScan("tab "+t.id); if(kind==="system"&&t.id==="t-c4"){ const rungs=[...document.querySelectorAll(".rung")]; rungs.forEach((r,i)=>{ r.click(); dashScan("tab t-c4, view "+(i+1)); }); if(rungs[0]) rungs[0].click(); } const p=document.getElementById(t.getAttribute("aria-controls")); if(p){ lvScan(p,"tab "+t.id); titleScan(); } const vis=p&&!p.hidden&&getComputedStyle(p).display!=="none"; const drawn=p?p.querySelectorAll("svg *, table, .card, .thread, .syscard, .cell, .bcard, .run").length:0; const keys=p?[...p.querySelectorAll(".legend, .key, .c4-legend, .c4key")].filter(k=>shown(k)&&k.children.length).length:0; console.log("CHECK tab "+t.id+": "+(vis?"visible":"NOT VISIBLE")+" · "+drawn+" drawn nodes · "+(keys?"legend":"NO LEGEND (every tab needs a visible .legend)")); }catch(err){ console.log("CHECK tab "+t.id+" threw: "+err.message); } });
  if(kind==="system"){
    const g=document.querySelector(".guarantees"), b=g?[...g.querySelectorAll(".guarantee-card,.bubble")].filter(shown).map(x=>(x.querySelector("h3")||{}).firstChild):[];
    console.log("CHECK guarantees: "+(shown(g)&&b.length?b.length+" guarantee cards · "+b.map(n=>n?n.textContent.trim():"?").join(" · "):"MISSING (no visible .guarantees Panel with a .guarantee-card)"));
  }
  if(kind==="plan-board"){
    const w=document.querySelector(".wip"), k=w?w.querySelector(".legend, .key"):null;
    console.log("CHECK wip strip: "+(shown(w)&&w.textContent.trim()?"shown · step "+(w.dataset.step||"?")+(shown(k)&&k.children.length?" · legend":" · NO LEGEND (the strip needs its own .legend)"):"MISSING (an issue board shows a visible .wip strip)"));
    /* The Impact tab shows the current best-known impact and no planning information (GUIDANCE.md §1; plan/RULES.md §2): nothing
       on it is dashed, no pill tells the planned impact from the as-built one, and no list of changes from the planned impact. */
    const ti=document.getElementById("t-impact"), ip=document.getElementById("p-impact");
    if(ti&&ip){ ti.click();
      const sides=["Top","Right","Bottom","Left"], dashed=[...ip.querySelectorAll("*")].filter(e=>{ if(!shown(e)) return false; const s=getComputedStyle(e); return sides.some(d=>s["border"+d+"Style"]==="dashed"&&parseFloat(s["border"+d+"Width"])>0)||(s.outlineStyle==="dashed"&&parseFloat(s.outlineWidth)>0); });
      const pills=[...ip.querySelectorAll(".verdict-pill, .vp, .chip, .badge")].filter(e=>/^\\W*(planned impact|as built(, amended)?|not recorded)\\s*$/i.test(e.textContent.trim()));
      const chg=/changes from the planned impact/i.test(ip.innerText);
      const what=[dashed.length?dashed.length+" dashed element"+(dashed.length>1?"s":"")+" ("+dashed.slice(0,3).map(e=>e.tagName.toLowerCase()+(e.className&&typeof e.className==="string"?"."+e.className.trim().split(/\\s+/).join("."):"")).join(", ")+")":"",pills.length?"a planned / as-built pill ("+pills[0].textContent.trim()+")":"",chg?"a changes-from-the-planned-impact list":""].filter(Boolean);
      console.log("CHECK impact: "+(what.length?"IMPACT SHOWS PLANNING: "+what.join("; ")+": the tab shows only the current best-known impact, one solid card style":"current impact only, nothing dashed"));
    }
  }
  /* System colours (GUIDANCE.md §1; palette.js): no slot in a status spectrum, as the theme of this pass computes them. */
  const AH=${JSON.stringify(ALLOWED_HUES)}, MS=${STATUS_MIN_SAT}, rs=getComputedStyle(document.documentElement);
  const rgbOf=v=>{ v=(v||"").trim().toLowerCase(); let m=v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/); if(m){ const h=m[1].length===3?m[1].split("").map(c=>c+c).join(""):m[1]; return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)); } m=v.match(/^rgba?\\(\\s*([\\d.]+)\\D+([\\d.]+)\\D+([\\d.]+)/); return m?[m[1],m[2],m[3]].map(Number):null; };
  const hueBad=v=>{ const c=rgbOf(v); if(!c) return null; const [r,g,b]=c.map(x=>x/255), mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2, d=mx-mn, s=d?d/(1-Math.abs(2*l-1)):0; if(s<MS) return null; let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; if(h<0) h+=360; return h>=AH[0]&&h<AH[1]?null:Math.round(h); };
  const toks=[1,2,3,4,5,6].map(n=>"--sys-"+n).concat(["--server","--client","--wire","--server-soft","--client-soft","--wire-soft"]).map(n=>[n,rs.getPropertyValue(n).trim()]).filter(x=>x[1]);
  const palBad=toks.map(([n,v])=>[n,v,hueBad(v)]).filter(x=>x[2]!=null);
  console.log("CHECK palette (computed): "+toks.length+" tokens"+(palBad.length?" · PALETTE IN STATUS HUE "+palBad.map(x=>x[0]+" "+x[1]+" (hue "+x[2]+"°)").join(", "):" · none in a status spectrum"));
  const c=document.querySelector(".context > h2"), ct=c?c.textContent.trim():"";
  console.log("CHECK context: "+(ct==="Context"?"headed Context":c?"WRONG HEADING '"+ct+"' (must read Context)":"MISSING (no .context section with an h2)"));
  /* The footer (GUIDANCE.md §3): "Corresponds to <source>." and the authority sentence (an issue board's columns sentence after it),
     nothing more: no baseline, landed state or "maintained by" clause. A system, supersystem or repository state board names code alone. */
  const ft=document.querySelector("footer"), ftx=ft?ft.textContent.replace(/\\s+/g," ").trim():"";
  /* a board rendered on an older template names itself by an older word in its authority sentence (AUTH below); the current templates "beside this board" */
  const AUTH0=kind==="system"?"Code is authoritative on any conflict.":"Code and the Markdown beside this board are authoritative on any conflict.";
  const AUTH=kind!=="system"&&ftx.includes(AUTH0.replace("this board","this "+"page"))?AUTH0.replace("this board","this "+"page"):AUTH0;
  const COLS=kind==="plan-board"?" Columns 1 to 3 are written once; column 4 records every difference.":"";
  const ftOk=ftx.startsWith("Corresponds to ")&&ftx.length>("Corresponds to . "+AUTH+COLS).length&&ftx.endsWith(". "+AUTH+COLS)&&ftx.split(AUTH).length===2&&!/Maintained by|embedded verbatim|against the baseline|Built from|Drawn from|Nothing has landed/.test(ftx);
  console.log("CHECK footer: "+(ftOk?"trimmed: "+ftx:"FOOTER NOT IN ITS FORM ("+(ftx?JSON.stringify(ftx.slice(0,160)):"no footer")+"): it reads Corresponds to <source>. "+AUTH+COLS));
  const dead=document.querySelectorAll('a[href="#"]').length; if(dead) console.log("CHECK links: DEAD href=# x"+dead);
  /* Times (GUIDANCE.md §6): shown in the viewer's local time, the exact UTC value kept in the <time>'s datetime and title. Checked
     against the UTC source, so the result never depends on the machine's time zone: every <time> holding a zoned stamp has it as
     its title and does not show it raw, and no zoned ISO stamp is left as plain text (code, pre and the Source Tab excepted): every
     stamp a text node holds is counted, not only its first. */
  const ZS=/\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})/;
  const stampsIn=t=>String(t==null?"":t).match(new RegExp(ZS.source,"g"))||[];
  const times=[...document.querySelectorAll("time[datetime]")].filter(t=>ZS.test(t.getAttribute("datetime")));
  const badT=times.filter(t=>!(t.title||"").includes(t.getAttribute("datetime"))||ZS.test(t.textContent));
  const raw=[]; const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest("script,style,pre,code,time,#p-source")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  while(tw.nextNode()) raw.push(...stampsIn(tw.currentNode.nodeValue));
  console.log("CHECK times: "+times.length+" local"+(badT.length?" · RAW UTC STAMP in a <time> without its UTC title ("+badT.slice(0,3).map(t=>t.getAttribute("datetime")).join(", ")+")":"")+(raw.length?" · RAW UTC STAMP shown as text x"+raw.length+" ("+raw.slice(0,3).join(", ")+(raw.length>3?", …":"")+"): render it with when()":""));
  dashScan("page"); console.log("CHECK dashes: "+(dashHits.size?"DASHED NOT PLANNED: "+[...dashHits].slice(0,6).map(([k,w])=>k+" ("+w+")").join("; ")+": dashed means only planned or pending; draw it solid, or mark it planned":"every dashed element is planned or pending"));
  const fullpulse=document.querySelectorAll(".fullpulse,.glow").length; console.log("CHECK fullpulse: "+fullpulse); /* reported, never limited: the in-progress FullPulse names exactly what is being worked on (plan/RULES.md §3); .glow is its class on a board drawn on an older template */
  /* the layout detectors (features.js LAYOUT): the header's two halves from 940 px, the board using most of a wide window, the Context's
     and the Guarantees' legends shown wherever their sections draw an encoding */
  const vw=document.documentElement.clientWidth, hd=document.querySelector("header"), h1=hd&&hd.querySelector("h1"), ch=hd&&hd.querySelector(".chips"), pg=document.querySelector(".page");
  if(vw>=940&&h1&&ch&&ch.children.length){ const hb=hd.getBoundingClientRect(), mid=hb.left+hb.width/2, a=h1.getBoundingClientRect(), b=ch.getBoundingClientRect(); if(!(a.right<=mid+2&&b.left>=mid-2)) console.log("CHECK layout: FEATURE MISSING: the header's two halves (intro left, tags right, from 940 px) (template since dashboards-skill/21): the title ends at "+Math.round(a.right)+" px and the tags start at "+Math.round(b.left)+" px, the header's middle is "+Math.round(mid)+" px"); }
  if(vw>1500&&pg&&pg.getBoundingClientRect().width<vw*0.8) console.log("CHECK layout: FEATURE MISSING: the board using most of a window wider than 1500 px (template since dashboards-skill/10): the board is "+Math.round(pg.getBoundingClientRect().width)+" px of "+vw);
  const cx=document.querySelector("section.context"), gu=document.querySelector("section.guarantees");
  /* a state board is as-is (GUIDANCE.md §5, §7): nothing above its Context names an issue, the header, the tiles, every tab drawn and the
     Guarantees, code and source views aside */
  if(kind==="system"){ const hits=new Set(); [document.querySelector("header"),document.querySelector(".kpis"),...document.querySelectorAll('[role="tabpanel"]'),gu].filter(Boolean).forEach(root=>{ const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest("script,style,pre,code,#insp-body")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}); while(w.nextNode()){ const m=(w.currentNode.nodeValue||"").match(/(^|[^\\w&#])#\\d+\\b/g); if(m) m.forEach(x=>hits.add(x.slice(x.indexOf("#")))); } });
    if(hits.size) console.log("CHECK as-is: FEATURE MISSING: an as-is part that names no issue (template since dashboards-skill/26): "+[...hits].slice(0,6).join(", ")+" above the Context Panel; the issues belong in its roadmap and lists"); }
  if(cx&&cx.querySelector(".badge,.sw,.verdict-pill,.vp")&&!shown(document.getElementById("context-key"))) console.log("CHECK layout: FEATURE MISSING: the Context's legend shown wherever its cards draw an encoding (template since dashboards-skill/26): its cards draw badges or swatches and no #context-key is shown");
  if(kind==="system"&&gu&&gu.querySelector("[data-sys],.planned,.gap,.bars,.badge")&&!shown(document.getElementById("guarantees-key"))) console.log("CHECK layout: FEATURE MISSING: the Guarantees' legend shown wherever its guarantee cards draw an encoding (template since dashboards-skill/26): no #guarantees-key is shown");
  const want=${JSON.stringify(tab)}; const t=want?document.getElementById(want):tabs[0]; if(t) t.click();
  lvScan(document.body,"page"); titleScan();
  console.log("CHECK issue titles: "+tSeen.size+" quoted verbatim"+(tHits.size?" · "+[...tHits].map(n=>"ISSUE TITLE NAMES A GRADE: "+n).join(" · ")+": a defect in the issue, retitled on GitHub":", none names a grade"));
  console.log("CHECK grades: "+(lvHits.size?"GRADE REFERENCE shown ("+[...lvHits].slice(0,6).join("; ")+"): a dashboard never shows a grade":"none shown"));
  const sw=document.documentElement.scrollWidth, cw=document.documentElement.clientWidth;
  console.log("CHECK width: "+cw+"px"+(sw>cw+1?" · HORIZONTAL SCROLL ("+sw+"px of content)":" · no horizontal scroll"));
  if(want){ const bar=document.querySelector('[role="tablist"]'); if(bar) window.scrollTo(0, bar.getBoundingClientRect().top+window.scrollY-8); }
  console.log("CHECK done");
},400); });
</script>`;

// The registry check (system/RULES.md §9): on a system, supersystem or repository state board, find the docs/dashboards/systems.json
// the board belongs to and fail when the registry, or any entry's board or workspace.dsl, is git-ignored in its repository, as a
// `build/` rule swallows docs/dashboards/build/. Files are tested, never folders: `git check-ignore --no-index` reports every
// path ending in "/" as matched (by a blank .gitignore line, in git 2.55), so a folder is tested through the files the
// registry puts in it. --no-index tests the rules alone, so a tracked file under an ignored folder still fails (the next file
// added there would not be). Outside a git work tree the check is skipped with a note.
function registryIgnored() {
  if (/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src)) return null;
  let dir = path.dirname(path.resolve(page)), reg = null;
  for (;;) {
    if (path.basename(dir) === "dashboards" && fs.existsSync(path.join(dir, "systems.json"))) { reg = path.join(dir, "systems.json"); break; }
    if (fs.existsSync(path.join(dir, "docs", "dashboards", "systems.json"))) { reg = path.join(dir, "docs", "dashboards", "systems.json"); break; }
    if (path.dirname(dir) === dir) break;
    dir = path.dirname(dir);
  }
  if (!reg) return { note: "registry: no docs/dashboards/systems.json above the board; git-ignore check skipped", problems: [] };
  const dash = path.dirname(reg);
  let systems; try { systems = JSON.parse(fs.readFileSync(reg, "utf8")).systems || []; } catch (e) { return { note: "", problems: [`REGISTRY UNREADABLE: ${e.message}`] }; }
  const files = new Map([["systems.json", "the registry"]]);
  systems.forEach(s => ["board", "page", "dsl"].forEach(k => { const f = typeof s[k] === "string" ? s[k].trim().replace(/\\/g, "/").replace(/^\.?\/+/, "") : ""; if (f && !f.endsWith("/")) files.set(f, `${s.slug || "?"} ${k}`); }));
  const git = a => cp.spawnSync("git", ["-C", dash, ...a], { encoding: "utf8" });
  if (git(["rev-parse", "--is-inside-work-tree"]).status !== 0) return { note: "registry: not inside a git work tree; git-ignore check skipped", problems: [] };
  const rels = [...files.keys()];
  const r = git(["check-ignore", "--no-index", "--", ...rels]);
  if (r.status !== 0 && r.status !== 1) return { note: `registry: git check-ignore failed (${(r.stderr || "").trim()}); git-ignore check skipped`, problems: [] };
  const hit = (r.stdout || "").split(/\r?\n/).filter(Boolean);
  const why = hit.length ? (git(["check-ignore", "--no-index", "-v", "--", ...hit]).stdout || "").split(/\r?\n/).filter(Boolean) : [];
  const problems = hit.map(f => { const v = why.find(l => l.endsWith("\t" + f)); return `GIT-IGNORED: ${files.get(f)} docs/dashboards/${f}${v ? ` (rule ${v.split("\t")[0]})` : ""}: the file would never be committed; rename the folder or add a negation`; });
  return { note: `registry: ${rels.length} paths from systems.json, ${hit.length} git-ignored`, problems };
}

// The board links of a system, supersystem or repository state board (GUIDANCE.md §5; system/RULES.md §6): its BOARDS map, issue number →
// issue board relative to the board, filled by the enrichment on its one line. A link never points at a file that is not there, so an
// entry whose file is missing fails (DEAD BOARD LINK), and so does a map that is not plain JSON (keys and paths in double quotes).
function boardLinks() {
  if (/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src)) return null;
  const m = src.match(/^const BOARDS=(.*?);\s*(\/\/.*)?$/m);
  if (!m) return { note: "board links: no BOARDS map (a board on a template older than the board-link rule)", problems: [] };
  let map; try { map = JSON.parse(m[1]); } catch (e) { return { note: "", problems: [`BOARDS UNREADABLE: const BOARDS=${m[1].slice(0, 80)} is not plain JSON (${e.message})`] }; }
  const dir = path.dirname(path.resolve(page)), entries = Object.entries(map || {});
  const problems = entries.filter(([, p]) => typeof p !== "string" || /^[a-z]+:/i.test(p) || !fs.existsSync(path.resolve(dir, p.split("#")[0])))
    .map(([n, p]) => `DEAD BOARD LINK: BOARDS["${n}"] = ${JSON.stringify(p)} is not an issue board file relative to this board`);
  return { note: `board links: ${entries.length} in BOARDS, ${problems.length} dead`, problems };
}

// The board's data (system/RULES.md §2, §10): a system, supersystem or repository state board renders its stamp from its state block, a verbatim
// copy of state.json beside it, and its planned parts from its DSL and registry. Fails a state block that is not JSON or not in its form
// (STATE UNREADABLE, STATE INVALID), one that differs from state.json beside the board (STATE EMBED DIFFERS), a state that names a system
// the registry does not list or disagrees with its registry entry on the stamp, the last amendment or the version (STATE UNKNOWN SYSTEM,
// STATE DISAGREES WITH REGISTRY), an embedded workspace.dsl or systems.json that differs from its file (DSL EMBED DIFFERS, REGISTRY EMBED
// DIFFERS), a part reference (data-part, part:) that names no element of the DSL and no system of the registry (PART UNKNOWN), and an
// embedded workspace.dsl its C4 views would trip on (statelib.js dslProblems(): an element named by a block keyword, DSL KEYWORD ID; a
// relationship, view scope or dynamic step naming an element the model does not define, DSL UNKNOWN ELEMENT). A page with no state
// block, on a template older than it, gets a note.
function stateChecks() {
  if (/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src) || !src) return null;
  const L = require("./statelib.js"), { kindOf, templateFor } = require("./deviation.js"), kind = kindOf(src);
  const notes = [], problems = [], dir = path.dirname(path.resolve(page)), reg = L.findRegistry(page);
  let R = null; if (reg) { try { R = JSON.parse(fs.readFileSync(reg, "utf8")); } catch (e) { /* the registry check reports it */ } }
  /* the structure map's canvas (system/RULES.md §2): 1000 wide, its height recorded on the board
     (MODEL.structure.h, 612 by default) and at most 812; a system that needs more is split into subsystems under a supersystem board */
  if (kind === "system") {
    const hm = /structure\s*:\s*\{[\s\S]{0,4000}?\bh\s*:\s*(\d+)/.exec(src), vb = /id="svg-structure"\s+viewBox="0 0 (\d+) (\d+)"/.exec(src);
    if (hm && +hm[1] > 812) problems.push(`STRUCTURE CANVAS TOO TALL: MODEL.structure.h is ${hm[1]}, over the 1000×812 limit: split the system into subsystems under a supersystem board`);
    if (vb && (+vb[1] !== 1000 || +vb[2] > 812)) problems.push(`STRUCTURE CANVAS TOO TALL: the structure map's viewBox is ${vb[1]}×${vb[2]}: it is 1000 wide and at most 812 high (MODEL.structure.h)`);
  }
  const st = L.blockText(src, "state");
  let tplHas = false; try { tplHas = L.blockText(fs.readFileSync(templateFor(page, kind), "utf8"), "state") != null; } catch (e) { /* no template */ }
  if (st == null) notes.push(`state: no state block${tplHas ? " (a board on a template older than the data-only path: apply-state.js leaves it to the presenter, who brings it onto the template)" : ""}`);
  else {
    let s = null; try { s = JSON.parse(st); } catch (e) { problems.push(`STATE UNREADABLE: the state block is not JSON (${e.message})`); }
    if (s) {
      L.stateProblems(s).forEach(p => problems.push(`STATE INVALID: ${p}`));
      /* the display build's checks of the state (verify/slots.json), each owned by one job; one that throws is a note */
      try {
      /* slot s76 begin */
      /* the public surface and the registry's reference site (system/RULES.md §2, §7, §9). The surface's form is stateProblems()' (STATE
         INVALID); here what is not its form: one read at another commit than the board's stamp, a declaration of a system the registry does
         not list, a surface on a board that draws no system with a published or unreleased artifact, each a warning. A referenceSite that is
         not an absolute https URL ending in "/" fails (REGISTRY INVALID): on a supersystem or repository state board every entry's, on a
         system board its own, its ancestors' and the repository's, the ones whose link it would draw */
      {
        const SL = require("./surfacelib.js"), sf = s.surface, systemsR = R && Array.isArray(R.systems) ? R.systems : null;
        /* the error form: a surface that could not be read at the stamp, which the board says is not recorded */
        if (sf && typeof sf === "object" && sf.computed && sf.computed.from === null && !L.surfaceProblems(sf).length) notes.push(`warning: SURFACE NOT RECORDED: the board's surface could not be read at ${sf.computed.sha} (${sf.computed.error}): apply-state.js reads it again at the next stamp`);
        else if (sf && typeof sf === "object" && !L.surfaceProblems(sf).length) {
          const at = sf.computed.sha, stamp = s.asIs && s.asIs.sha;
          if (stamp && !(String(at).startsWith(String(stamp)) || String(stamp).startsWith(String(at)))) notes.push(`warning: SURFACE STALE: the board's surface was read at ${at}, the board is stamped at ${stamp}: apply-state.js reads it again at the next stamp`);
          if (systemsR) {
            const unknown = [...new Set(sf.types.map(t => t.system).filter(x => !systemsR.some(e => e.slug === x)))];
            if (unknown.length) notes.push(`warning: SURFACE SYSTEM UNKNOWN: its surface maps declarations to ${unknown.join(", ")}, which docs/dashboards/systems.json does not list: apply-state.js maps them again at the next stamp`);
            if (systemsR.some(e => e.slug === s.slug) && !SL.drawnSystems(R, s.slug).some(e => SL.qualifies(R, e.slug))) notes.push(`warning: SURFACE WITHOUT AN ARTIFACT: the board holds a surface, but no system it draws has a published or unreleased artifact in docs/dashboards/systems.json: apply-state.js drops it at the next stamp`);
          }
          notes.push(`surface: ${sf.types.length} public declaration${sf.types.length === 1 ? "" : "s"} at ${at}, ${sf.modules.filter(m => m.dump).length} of ${sf.modules.length} module${sf.modules.length === 1 ? "" : "s"} with an ABI dump`);
        }
        if (systemsR) {
          const me = systemsR.find(e => e.slug === s.slug), anc = []; for (let x = me, n = 0; x && x.parent && n < 64; n++) { x = systemsR.find(y => y.slug === x.parent); if (x) anc.push(x); }
          const scope = kind === "supersystem" ? systemsR : [me, ...anc, systemsR.find(e => e.kind === "repo")].filter(Boolean);
          [...new Set(scope)].forEach(e => { const why = L.referenceSiteProblem(e.referenceSite); if (why) problems.push(`REGISTRY INVALID: ${e.slug}'s referenceSite ${why}: the API reference's published root, or absent (system/RULES.md §7)`); });
        }
      }
      /* slot s76 end */
      } catch (e) { notes.push(`state: a check of the board's displays could not run: ${e.message}`); }
      try {
      /* slot s77 begin */
      /* who reaches the system (state.json consumers; consumerslib.js problems()): a block not in its form fails the board (STATE CONSUMERS
         INVALID), as only the stamp writes it; one read at an earlier stamp than the board's, or none, is a note */
      /* the board's entry, from the registry beside it, else from its own copy: the repository state board holds the repository form */
      let RR = R; if (!RR) try { RR = JSON.parse(require("./statelib.js").blockText(src, "systems") || "null"); } catch (x) { RR = null; }
      const me = RR && Array.isArray(RR.systems) ? RR.systems.find(x => x.slug === s.slug) : null, repoBoard = !!me && me.kind === "repo";
      if (s.consumers !== undefined) {
        const CP = require("./consumerslib.js").problems(s.consumers), c = s.consumers, form = c && typeof c === "object" && Array.isArray(c.systems) ? "repository" : "system";
        if (me && !CP.length && (form === "repository") !== repoBoard) CP.push(`the ${form}'s form on ${repoBoard ? "the repository state board" : "a system's board"}`);
        CP.forEach(p => problems.push(`STATE CONSUMERS INVALID: ${p}`));
        if (!CP.length) { const at = (s.asIs || {}).sha, sc = c.scanned, late = at && c.computed.sha !== at ? `; read at ${c.computed.sha}, the board is at ${at}: the next stamp reads it again` : "";
          const read = `${sc.read} repositories read, ${sc.noCheckout} with no checkout here`;
          notes.push(form === "repository"
            ? `state: consumers read at ${c.checkedAt} (${c.computed.from}): ${c.systems.length} systems with an artifact, ${c.systems.filter(x => x.org > 0).length} reached in the organization; ${read}${late}`
            : `state: consumers read at ${c.checkedAt} (${c.computed.from}): ${c.inside.length} in the repository, ${c.org.filter(o => o.found.length).length} of ${c.org.length} checkouts reaching it, ${c.outside.length} outside; ${read}${late}`); }
      } else if (kind === "system" || kind === "supersystem") notes.push("state: consumers not recorded (the board says so)");
      /* slot s77 end */
      } catch (e) { notes.push(`state: a check of the board's displays could not run: ${e.message}`); }
      try {
      /* slot s78 begin */
      /* the figures (state.json figures; figureslib.js): only apply-state.js writes them, so one not in its form fails (STATE INVALID), as
         does the repository state board's form (each system side by side, its systems list) on a system or supersystem board, or the board
         form on the repository state board; figures read at another commit than the board's stamp are warned on (FIGURES STALE): the next
         stamp reads them again */
      if (s.figures !== undefined) {
        const FL = require("./figureslib.js"), fp = FL.figuresProblems(s.figures), st = s.asIs && typeof s.asIs.sha === "string" ? s.asIs.sha : null;
        const me = R && Array.isArray(R.systems) ? R.systems.find(x => x.slug === s.slug) : null, repoForm = FL.isRepositoryForm(s.figures);
        if (me && !fp.length && (me.kind === "repo") !== repoForm) fp.push(repoForm ? "figures is the repository state board's form (a systems list) on a system or supersystem board" : "figures is a board's form on the repository state board, which holds each system side by side ({computed, systems})");
        fp.forEach(p => problems.push(`STATE INVALID: ${p}`));
        const n = (k, one, many) => `${k} ${k === 1 ? one : many || one + "s"}`;
        const f = s.figures, sum = !fp.length ? (repoForm ? `${n(f.systems.length, "system")} side by side (${f.systems.map(x => x.slug).join(", ")})` : `${n(f.source.files, "source file")}, ${f.types.public} public of ${n(f.types.public + f.types.internal, "top-level type")}, ${n(f.seams, "seam")}${f.dump ? ", an ABI dump" : ", no ABI dump"}${f.tests ? ", tests" : ", no tests under its paths"}`) : "";
        if (!fp.length && st && /^[0-9a-f]{7,40}$/.test(st) && !FL.sameSha(f.computed.sha, st)) notes.push(`warning: FIGURES STALE: the board's figures were read at ${f.computed.sha}, its stamp is ${st}: apply-state.js reads them again at the next stamp`);
        else if (!fp.length) notes.push(`figures: read at ${f.computed.sha}: ${sum}`);
      }
      /* slot s78 end */
      } catch (e) { notes.push(`state: a check of the board's displays could not run: ${e.message}`); }
      try {
      /* slot s79 begin */
      /* the stamp history of the figures (state.json figureStamps, apart from them: PRP2 F): only apply-state.js writes it, so one not in its
         form fails (STATE INVALID); a history whose last point is not the board's stamp is warned on (FIGURE STAMPS BEHIND) */
      if (s.figureStamps !== undefined) {
        const FL = require("./figureslib.js"), sp = FL.figureStampsProblems(s.figureStamps), st = s.asIs && typeof s.asIs.sha === "string" ? s.asIs.sha : null;
        sp.forEach(p => problems.push(`STATE INVALID: ${p}`));
        const last = !sp.length && s.figureStamps.length ? s.figureStamps[s.figureStamps.length - 1] : null;
        if (last && st && /^[0-9a-f]{7,40}$/.test(st) && !FL.sameSha(last.sha, st)) notes.push(`warning: FIGURE STAMPS BEHIND: the figures' last recorded stamp is ${last.sha}, the board's stamp is ${st}${s.figures === undefined ? " (no figures read at it)" : ""}: the next stamp records its point`);
        else if (last) notes.push(`figure stamps: ${s.figureStamps.length} recorded, the last at ${last.sha}`);
      }
      /* slot s79 end */
      } catch (e) { notes.push(`state: a check of the board's displays could not run: ${e.message}`); }
      const side = path.join(dir, "state.json");
      if (fs.existsSync(side)) { if (L.norm(fs.readFileSync(side, "utf8")).trim() !== st) problems.push("STATE EMBED DIFFERS: the state block is not state.json beside the board: node embed.js state.json index.html state"); else notes.push(`state: ${s.slug} at ${(s.asIs || {}).ref} @ ${(s.asIs || {}).sha}, embedded from state.json`); }
      else notes.push("state: no state.json beside the board (the template's own sample)");
      const e = R && Array.isArray(R.systems) ? R.systems.find(x => x.slug === s.slug) : null;
      if (R && !e) problems.push(`STATE UNKNOWN SYSTEM: the state names ${JSON.stringify(s.slug)}, which docs/dashboards/systems.json does not list`);
      else if (e) { const d = L.stateVsRegistry(s, e, kind, R.systems); d.forEach(([f, a, b]) => problems.push(`STATE DISAGREES WITH REGISTRY: ${f} is ${JSON.stringify(a)} on the board and ${JSON.stringify(b)} in systems.json`)); if (!d.length) notes.push(`state: ${s.slug} at ${(s.asIs || {}).ref} @ ${(s.asIs || {}).sha}, as systems.json has it`); }
      /* the standard's latest release, read at the stamp (system/RULES.md §7; systemtypes.js): an intended record the board draws with no
         reading of it, or a failed one, is warned on (the board draws intended with a gap) */
      if (R && Array.isArray(R.systems)) require(path.join(__dirname, "systemtypes.js")).releaseWarnings(s, kind, R.systems).forEach(x => notes.push(x));
    }
  }
  /* Built or planned is the code's (system/RULES.md §7, §10): every system the board draws whose code paths the registry records, its
     parts with code paths of their own (partPaths) and its supersystems (built once every core subsystem is) agree with the code at the
     board's stamped commit (STATUS DISAGREES WITH CODE); a supersystem's subsystem not classified core or optional is a warning. */
  if (R && reg && st != null) { let s0 = null; try { s0 = JSON.parse(st); } catch (e) { /* reported above */ }
    const sha = s0 && s0.asIs ? s0.asIs.sha : null, code = L.codeStatus(R, L.registryRoot(reg), sha), all = R.systems || [], me = s0 && all.find(x => x.slug === s0.slug);
    const drawn = kind === "system" ? (me ? [me] : []) : me && me.kind === "supersystem" ? all.filter(x => x.slug === me.slug || L.isAncestor(all, me.slug, x.slug)) : all;
    /* the registry's status and visibility (system/RULES.md §7): status built, planned or archived; every
       system (not the repository's own entry) records its visibility, public, internal-org or internal-repo, or inherits its parent
       system's; one with none is warned on (the Systems tab draws it in an "unset" group), an archived one excepted */
    if (kind === "supersystem") { const VIS = ["public", "internal-org", "internal-repo"], byS = x => all.find(y => y.slug === x);
      const visOf = e => { let x = e; while (x && !x.visibility && byS(x.parent) && byS(x.parent).kind !== "repo") x = byS(x.parent); return x && x.visibility; };
      all.forEach(e => { if (e.status != null && !["built", "planned", "archived"].includes(e.status)) problems.push(`REGISTRY INVALID: ${e.slug}'s status ${JSON.stringify(e.status)} is not built, planned or archived`);
        if (e.visibility != null && !VIS.includes(e.visibility)) problems.push(`REGISTRY INVALID: ${e.slug}'s visibility ${JSON.stringify(e.visibility)} is not public, internal-org or internal-repo`); });
      /* the colours (GUIDANCE.md §1; palette.js colourSlots()): an archived system holds none; a live one left with no slot is drawn neutral, and said */
      { const P = require(path.join(__dirname, "palette.js")), C = P.colourSlots(all), folded = all.filter(e => e.kind !== "repo" && e.status !== "archived" && !C.slot(e.slug) && C.holder(e.slug) && C.holder(e.slug).slug === e.slug).map(e => e.slug);
        if (folded.length) notes.push(`warning: SYSTEM COLOUR FOLDED: ${folded.join(", ")} found no free slot of the ${P.PALETTE.light.length} (archived systems hold none): drawn neutral`); }
      const unset = drawn.filter(e => e.kind !== "repo" && e.status !== "archived" && !visOf(e)).map(e => e.slug);
      /* the system type, its facts and the adoption state (system/RULES.md §7; systemtypes.js): the registry's three fields in their form, and
         the warnings on the systems drawn */
      { const T = require(path.join(__dirname, "systemtypes.js")); T.registryProblems(all).forEach(x => problems.push(x)); T.registryWarnings(all, drawn).forEach(x => notes.push(x)); }
      if (unset.length) notes.push(`warning: VISIBILITY UNSET: ${unset.join(", ")} ${unset.length === 1 ? "records" : "record"} no visibility in systems.json (public, internal-org or internal-repo; a part takes its parent's): the Systems tab draws ${unset.length === 1 ? "it" : "them"} in the "unset" group`); }
    drawn.forEach(e => { const d = code.systems.get(e.slug);
      if (d && d.status !== e.status) problems.push(`STATUS DISAGREES WITH CODE: ${e.slug} is ${e.status} in systems.json, the code at ${sha} says ${d.status} (${d.status === "built" ? "present: " + d.present.join(", ") : "none of " + d.missing.join(", ") + " is there"}): run apply-state.js`);
      const sp = code.supers.get(e.slug);
      if (sp && sp.status && sp.status !== e.status && e.status !== "archived") problems.push(`STATUS DISAGREES WITH CODE: the supersystem ${e.slug} is ${e.status} in systems.json; its core subsystems (${sp.core.join(", ")}) make it ${sp.status}: run apply-state.js`);
      if (sp && sp.unclassified.length) notes.push(`warning: SUBSYSTEM UNCLASSIFIED: ${e.slug}'s ${sp.unclassified.join(", ")} ${sp.unclassified.length === 1 ? "is" : "are"} not classified core or optional in systems.json ("core", from its architecture): its status is not derived until ${sp.unclassified.length === 1 ? "it is" : "they are"}`); });
    const pdsl = L.blockText(src, "dsl"), els = pdsl ? L.dslElements(pdsl) : [], dslRel = path.relative(path.dirname(reg), path.join(dir, "workspace.dsl")).split(path.sep).join("/");
    code.parts.filter(x => x.dsl === dslRel).forEach(x => { const el = els.find(y => y.id === x.id); if (el && el.tags.includes("Planned") !== x.planned) problems.push(`STATUS DISAGREES WITH CODE: ${x.id} is ${el.tags.includes("Planned") ? "Planned" : "built"} in workspace.dsl, the code at ${sha} says ${x.planned ? "planned" : "built"} (${x.paths.join(", ")}): run apply-state.js`); });
  }
  const dsl = L.blockText(src, "dsl"), dslFile = path.join(dir, "workspace.dsl");
  if (dsl != null && fs.existsSync(dslFile) && L.norm(fs.readFileSync(dslFile, "utf8")).trim() !== dsl) problems.push("DSL EMBED DIFFERS: the embedded workspace.dsl is not the file beside the board: node embed.js workspace.dsl index.html dsl");
  if (dsl != null) { const dp = L.dslProblems(dsl); dp.forEach(p => problems.push(`${p.code}: workspace.dsl ${p.text}`)); if (!dp.length) notes.push(`dsl: ${L.dslElements(dsl).length} elements, every reference defined, no keyword identifier`); }
  const sys = L.blockText(src, "systems");
  if (sys != null && reg && L.norm(fs.readFileSync(reg, "utf8")).trim() !== sys) problems.push("REGISTRY EMBED DIFFERS: the embedded systems.json is not docs/dashboards/systems.json: node embed.js <docs/dashboards/systems.json> index.html systems");
  const ids = new Set(dsl ? L.dslElements(dsl).map(x => x.id) : []);
  let slugs = new Set(); try { slugs = new Set((JSON.parse(sys || "{}").systems || []).map(x => x.slug)); } catch (e) { /* the embed check reports it */ }
  L.partRefs(src).forEach(r => {
    if (r.startsWith("sys:")) { if (kind !== "supersystem") problems.push(`PART UNKNOWN: ${r}: a system board reads no registry; tie the part to an element of its workspace.dsl`); else if (!slugs.has(r.slice(4))) problems.push(`PART UNKNOWN: ${r}: the embedded registry lists no such system`); }
    else if (!ids.has(r)) problems.push(`PART UNKNOWN: ${r}: the embedded workspace.dsl has no such element`);
  });
  return { notes, problems };
}

/* A landed or cancelled issue board (plan.json status built or abandoned): kept as it landed and never re-rendered (GUIDANCE.md §8, §11),
   so a newer template feature it lacks is a note in every pass, the browser probe's layout probes included, never a failure. */
function closedPlanBoard() {
  if (!src || !/<meta name="dashboard" content="plan-board">/.test(src)) return false;
  try { const p = JSON.parse(require("./statelib.js").blockText(src, "plan") || "{}"); return ["built", "abandoned"].includes(p.status); } catch (e) { return false; /* the data check reports it */ }
}
// The board's features (features.js; GUIDANCE.md §8, "Features"): every template feature its type takes, whatever its browser pass and
// through a declared divergence too: a missing one fails as FEATURE MISSING: <feature> (template since dashboards-skill/N).
function featureChecks() {
  if (!src) return null;
  const F = require("./features.js"), { kindOf } = require("./deviation.js"), kind = kindOf(src);
  if (/<meta name="dashboard" content="doc-copy">/.test(src)) return null;
  const miss = F.probe(src, kind);
  /* --features-as-notes (with --auto --no-browser, apply-state.js): a board that lags its template is the enrichment's to splice at the landing
     refresh, not a reason to refuse a stamp: its missing features are notes, and do not fail the run */
  /* a landed or cancelled issue board is kept as it landed and never re-rendered (GUIDANCE.md §11, "Re-rendering"): its newer features are notes */
  const closed = closedPlanBoard();
  const asNotes = closed || (args.includes("--features-as-notes") && args.includes("--no-browser"));
  return { note: `features: ${F.applicable(kind).length - miss.length} of ${F.applicable(kind).length} a ${kind} board takes`, notes: asNotes ? miss.map(m => "note: " + F.line(m)) : [], problems: asNotes ? [] : miss.map(F.line) };
}
// The issue titles a board quotes (GUIDANCE.md §4, §5; levelrefs.js issueTitleRefs()), read without a
// browser: a state board's Context titles (written <a data-board="N">title</a>) and its state block's lastAmended.title, a board's data
// block's title fields. A title is quoted verbatim; one that names a sizing is a defect in the issue, flagged as a warning by the
// issue-title flag (titleDefect()), never a problem of the board: the team retitles it on GitHub.
function titleChecks() {
  if (!src || /<meta name="dashboard" content="doc-copy">/.test(src)) return null;
  const { titleRefs: levelRefs, issueTitleRefs, titleDefect } = require("./levelrefs.js"), L = require("./statelib.js"), notes = [];   // a title read whole, a slug in it included
  const flag = x => notes.push("warning: " + titleDefect(x));
  ["plan", "board", "state"].forEach(id => { const t = L.blockText(src, id); if (t == null) return; try { issueTitleRefs(JSON.parse(t)).forEach(flag); } catch (e) { /* the data checks report it */ } });
  if (!/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src)) {
    const html = src.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");
    [...html.matchAll(/<a\b[^>]*\bdata-board="(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].forEach(m => { const title = m[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(), hits = levelRefs(title);
      if (hits.length) flag({ issue: +m[1], at: `the Context's <a data-board="${m[1]}">`, title, hits }); });
  }
  return { notes: notes.length ? notes : [], problems: [] };
}
// Internal names (GUIDANCE.md §4, "No internal names"; namerefs.js), read without a browser: the strings of a board's
// data blocks (plan, board, state; an issue's title, quoted verbatim, left out), its HTML comments (the old placeholder marks, named for a role,
// included) and the text of its hand-written HTML (a state board's header, panels, Guarantees and Context; an inline <code> read as a backtick span and a <pre> block as
// a rendered fenced block, so that a name in either counts as a name in backticks does, and a word the list reads in code form is no find there, as the commit scan
// reads them; finding.md, "A technical sense by its marker"). Each is a
// warning, INTERNAL NAME, never a problem of the board: text a board stores is corrected where it is stored, an issue or tracking board's through fill.js (GUIDANCE.md §4).
function nameChecks() {
  if (!src || /<meta name="dashboard" content="doc-copy">/.test(src)) return null;
  const N = require("./namerefs.js"), L = require("./statelib.js"), { titleSkip } = require("./levelrefs.js"), notes = [];
  ["plan", "board", "state"].forEach(id => { const t = L.blockText(src, id); if (t == null) return; try { const d = JSON.parse(t), h = N.nameRefsIn(d, "", [], titleSkip(d)); if (h.length) notes.push("warning: " + N.nameWarning(`its ${id} data (${[...new Set(h.map(x => x.at))].slice(0, 4).join(", ")})`, h.map(x => x.hit))); } catch (e) { /* the data checks report it */ } });
  const c = N.commentRefs(src); if (c.length) notes.push("warning: " + N.nameWarning("its comments", c));
  if (!/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src)) {
    const text = src.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<a\b[^>]*\bdata-board="\d+"[^>]*>[\s\S]*?<\/a>/g, " ")
      .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (m, b) => ` <pre>${b.replace(/<[^>]+>/g, " ").replace(/[<>]/g, " ")}</pre> `)
      .replace(/<code\b[^>]*>([\s\S]*?)<\/code\s*>/gi, (m, b) => "`" + b.replace(/<[^>]+>/g, " ").replace(/`/g, " ") + "`")
      .replace(/<(?!\/?pre>)[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ");
    const h = N.nameRefs(text); if (h.length) notes.push("warning: " + N.nameWarning("its text", h));
  }
  return { note: `internal names: ${notes.length ? notes.length + " warning" + (notes.length === 1 ? "" : "s") : "none"}`, notes, problems: [] };
}
// A test set written by its old number (GUIDANCE.md §4: a test set is called by its name, never by a number; levelrefs.js nameTestLevels()),
// read without a browser from what a state board shows and carries: its data blocks (state, systems; a $comment and an issue's title, quoted verbatim, left out),
// its embedded workspace.dsl (its comment lines left out), the strings of its MODEL and of its DEFAULT_INSPECT line, and the text of its hand-written HTML (read
// block by block, its scripts, styles and comments and the Context's quoted titles left out). A warning, TEST SET BY NUMBER, worded as check.js's, naming the
// set's name to write, never a problem of the board. An issue or tracking board and the work boards are check.js's, which warns on their data.
function testSetChecks() {
  if (!src || /<meta name="dashboard" content="(plan-board|work-board|org-work-board|doc-copy)">/.test(src)) return null;
  const { nameTestLevels, titleSkip } = require("./levelrefs.js"), L = require("./statelib.js"), bare = [];
  /* the texts of one place read one by one, its finds named together */
  const hits = (ts, at) => { const named = [], as = []; ts.forEach(t => { const n = nameTestLevels(t); named.push(...n.named); as.push(...n.as); }); if (named.length) bare.push(`${at} ("${named.join(", ")}" → "${as.join(", ")}")`); };
  const hit = (t, at) => hits([t], at);
  ["state", "systems"].forEach(id => { const t = L.blockText(src, id); if (t == null) return; let d; try { d = JSON.parse(t); } catch (e) { return; /* the data checks report it */ }
    const skip = titleSkip(d), walk = (v, at, rel) => { if (typeof v === "string") { if (!skip(rel)) hit(v, at); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`, `${rel}[${i}]`)); else if (v && typeof v === "object") Object.keys(v).forEach(k => { if (k !== "$comment") walk(v[k], `${at}.${k}`, rel ? `${rel}.${k}` : k); }); };
    walk(d, id, ""); });
  const dsl = L.blockText(src, "dsl");
  if (dsl != null) dsl.split(/\r?\n/).forEach((l, i) => { if (!/^\s*(\/\/|#)/.test(l)) hit(l, `workspace.dsl line ${i + 1}`); });
  const h = L.norm(src), i = h.indexOf("const MODEL = {"), j = i < 0 ? -1 : h.indexOf("\n};\n", i), lits = s => [...s.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map(m => m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
  if (i >= 0 && j > i) hits(lits(h.slice(i, j).replace(/^\s*\/\/.*$/gm, "")), "its MODEL");
  const di = (h.match(/^const DEFAULT_INSPECT=.*$/m) || [])[0]; if (di) hits(lits(di), "its DEFAULT_INSPECT");
  /* the hand-written text, read block by block (a table's cells, a list's items, a paragraph), so that the end of one block never reads as
     the start of the next ("L1 gating" in one header cell and "L2 component" in the next are two sets); an inline tag joins its text */
  const BLOCK = /<\/?(?:th|td|tr|li|p|div|h[1-6]|br|dt|dd|section|article|header|footer|nav|main|aside|table|thead|tbody|tfoot|caption|figcaption|ul|ol|dl|pre|button|summary|details|label|option)\b[^>]*>/gi;
  const text = src.replace(/<script[\s\S]*?<\/script>/g, "\u0001").replace(/<style[\s\S]*?<\/style>/g, "\u0001").replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<a\b[^>]*\bdata-board="\d+"[^>]*>[\s\S]*?<\/a>/g, " ").replace(BLOCK, "\u0001").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'");
  hits(text.split("\u0001").map(t => t.replace(/\s+/g, " ").trim()).filter(Boolean), "its text");
  const file = path.basename(page), notes = bare.length ? [`warning: TEST SET BY NUMBER: ${file} writes a test set by its number: ${bare.slice(0, 4).join(", ")}${bare.length > 4 ? ", …" : ""}; write the set's name (GUIDANCE.md §4)`] : [];
  return { note: `test sets by number: ${bare.length ? bare.length + " place" + (bare.length === 1 ? "" : "s") + ", warned" : "none"}`, notes, problems: [] };
}
// No private repository (plan/RULES.md §1, "Private repositories"; privaterefs.js), read without a browser: the board's data blocks (plan, board, state),
// each text by where it stands, an issue's title included (a writer cuts a quoted name to "…"), then the whole page, a state board's hand-written
// panels, its DSL, its registry copy and its links among it. Each find is a problem of the board, PRIVATE REPOSITORY, landed or not. The list is this
// machine's (GitHub, cached); where it cannot be had the board fails, PRIVATE REPOSITORIES UNREAD, saying why. A rendered Markdown copy is no board.
// While a sweep of the rule is in its warning stage (GUIDANCE.md §11, "A rule that can fail boards"; sweeplib.js), a text the sweep lists as already on
// a board is a warning that names the sweep, never a problem; the page is read with its data blocks emptied, line by line, each line held to the
// sweep's list the same way.
function privateChecks() {
  if (!src || /<meta name="dashboard" content="doc-copy">/.test(src)) return null;
  const PR = require("./privaterefs.js"), L = require("./statelib.js"), SW = require("./sweeplib.js");
  let P; try { P = PR.privatesOf(); } catch (e) { return { note: "private repositories: the list could not be read", problems: [`PRIVATE REPOSITORIES UNREAD: ${e.message}`] }; }
  const problems = [], notes = [];
  ["plan", "board", "state"].forEach(id => { const t = L.blockText(src, id); if (t == null) return; try { const { kept, fresh } = SW.split(PR.RULE, PR.refsIn(JSON.parse(t), P)); if (kept.length) notes.push(PR.keptLine(`its ${id} data`, kept)); if (fresh.length) problems.push(PR.privateLine(`its ${id} data`, fresh)); } catch (e) { /* the data checks report it */ } });
  if (!problems.length) { const { kept, fresh } = SW.split(PR.RULE, PR.pageRefs(SW.stripBlocks(src), P)); if (kept.length) notes.push(PR.keptLine("the board", kept)); if (fresh.length) problems.push(PR.privateLine("the board", [{ at: "its page", keys: [...new Set(fresh.flatMap(x => x.keys))] }])); }
  return { note: `private repositories: ${problems.length ? "named" : notes.length ? "named only where a sweep keeps it, warned" : "none named"}`, notes, problems };
}
// The element names (GUIDANCE.md §12, "The names, checked"; termrefs.js), read without a browser from the board's data block and its HTML: each a warning, never a problem.
function termChecks() {
  if (!src || /<meta name="dashboard" content="doc-copy">/.test(src)) return null;
  const T = require("./termrefs.js"), L = require("./statelib.js");
  let data = null; ["plan", "board", "state"].forEach(id => { const t = L.blockText(src, id); if (t == null || data) return; try { data = JSON.parse(t); } catch (e) { /* the data checks report it */ } });
  const notes = T.boardWarnings("the board", data || {}, src).map(l => "warning: " + l);
  return { note: `element names: ${notes.length ? notes.length + " warning" + (notes.length === 1 ? "" : "s") : "none"}`, notes, problems: [] };
}
// The links a state board's hand-written HTML makes (GUIDANCE.md §5: a link never points at a file that is not there): every relative
// href outside its scripts, from the board's folder, when the board sits in a repository's docs/; and its WORK_BOARD's committed board.
function deadLinks() {
  if (!src || /<meta name="dashboard" content="(plan-board|work-board|org-work-board|doc-copy)">/.test(src)) return null;
  const { repoRootOf } = (() => { try { return { repoRootOf: p => { for (let d = path.dirname(path.resolve(p)); ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, "docs", "dashboards")) || fs.existsSync(path.join(d, "docs", "plans"))) return d; if (path.dirname(d) === d) return null; } } }; } catch (e) { return { repoRootOf: () => null }; } })();
  const dir = path.dirname(path.resolve(page)), problems = [], notes = [];
  const wb = (src.match(/^const WORK_BOARD=(.*?);\s*(\/\/.*)?$/m) || [])[1];
  if (wb != null) { let W; try { W = JSON.parse(wb); } catch (e) { problems.push(`DEAD LINK: const WORK_BOARD=${wb.slice(0, 60)} is not plain JSON (${e.message})`); }
    if (W && W.committed != null && (typeof W.committed !== "string" || !fs.existsSync(path.resolve(dir, W.committed)))) problems.push(`DEAD LINK: WORK_BOARD.committed ${JSON.stringify(W.committed)} is not the repository work board's file relative to this board (null while there is none)`); }
  if (!repoRootOf(page)) { notes.push("links: the board is in no repository's docs/: its relative links are not checked"); return { notes, problems }; }
  const html = src.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, ""), seen = new Set();
  [...html.matchAll(/\bhref="([^"]+)"/g)].map(m => m[1]).filter(u => !/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(u)).forEach(u => { const f = decodeURIComponent(u.split("#")[0].split("?")[0]); if (!f || seen.has(f)) return; seen.add(f);
    if (!fs.existsSync(path.resolve(dir, f))) problems.push(`DEAD LINK: href="${u}" names no file from this board's folder`); });
  notes.push(`links: ${seen.size} relative link${seen.size === 1 ? "" : "s"} in the board's HTML, ${problems.filter(p => /href=/.test(p)).length} dead`);
  return { notes, problems };
}
const wrapped =src.includes("</body>") ? src.replace("</body>", probe + "\n</body>") : src + probe;
const base = path.basename(path.dirname(path.resolve(page))) + "." + path.basename(page, ".html");
const wrapperPath = path.join(out, base + ".check.html");
const shot = path.join(out, base + (tab ? "." + tab : "") + (theme ? "." + theme : "") + (frame ? ".frame" + frame : width !== 1400 ? "." + width : "") + ".png");
fs.writeFileSync(wrapperPath, wrapped);
// An issue board or the repository work board re-loads its live sidecar (plan.js, board.js) from beside the board while its run is live: the wrapper
// gets a copy beside it, so the pass sees the board as a reader would; a copy left by another board is removed.
["plan.js", "board.js"].forEach(f => { const side = path.join(path.dirname(path.resolve(page)), f); const copy = path.join(out, f); if (/<meta name="dashboard" content="(plan-board|work-board|org-work-board)">/.test(src) && fs.existsSync(side)) fs.copyFileSync(side, copy); else if (fs.existsSync(copy)) fs.unlinkSync(copy); });
let target = wrapperPath;
if (frame) {
  // The harness: the wrapped page inside an iframe of the phone width.
  target = path.join(out, base + ".frame.html");
  fs.writeFileSync(target, `<!doctype html><meta charset="utf-8"><title>frame ${frame}</title><style>body{margin:0;background:#888}iframe{display:block;margin:0 auto;border:0;background:#fff}</style><iframe src="${path.basename(wrapperPath)}" width="${frame}" height="${height}"></iframe>`);
}

const url = "file:///" + path.resolve(target).replace(/\\/g, "/");
const r = cp.spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--enable-logging=stderr", "--v=0",
  "--allow-file-access-from-files", "--virtual-time-budget=6000", `--window-size=${width},${height}`, `--screenshot=${shot}`, url], { encoding: "utf8", timeout: 120000 });
// Chrome prints console lines as `[...] "message", source: <url> (<line>)`; keep just the message.
const lines = (r.stderr || "").split(/\r?\n/).filter(l => /CONSOLE|Uncaught/.test(l)).map(l => l.replace(/^.*CONSOLE[^"]*"/, "").replace(/", source:[\s\S]*$/, "").trim());
const keptAsLanded = closedPlanBoard();
const errors = lines.filter(l => !(keptAsLanded && /FEATURE MISSING/.test(l) && !/CHECK ERROR|Uncaught|threw/.test(l))).filter(l => /CHECK ERROR|Uncaught|threw|NOT VISIBLE|NO LEGEND|MISSING|WRONG HEADING|DEAD href|TOO MANY|HORIZONTAL SCROLL|GRADE REFERENCE|LEVEL REFERENCE|RAW UTC STAMP|PALETTE IN STATUS HUE|IMPACT SHOWS PLANNING|DASHED NOT PLANNED|FOOTER NOT IN ITS FORM|FEATURE MISSING/.test(l));
lines.forEach(l => console.log(l));
paletteLines().forEach(l => { console.log(l); if (/PALETTE IN STATUS HUE|DASHED NOT PLANNED/.test(l)) errors.push(l); });
if (regCheck) { if (regCheck.note) console.log("CHECK " + regCheck.note); regCheck.problems.forEach(p => { console.log("CHECK " + p); errors.push(p); }); }
if (boardCheck) { if (boardCheck.note) console.log("CHECK " + boardCheck.note); boardCheck.problems.forEach(p => { console.log("CHECK " + p); errors.push(p); }); }
if (stateCheck) { stateCheck.notes.forEach(n => console.log("CHECK " + n)); stateCheck.problems.forEach(p => { console.log("CHECK " + p); errors.push(p); }); }
[scriptCheck, linkCheck, featureCheck, titleCheck, nameCheck, testSetCheck, termCheck, privateCheck].filter(Boolean).forEach(c => { (c.notes || []).forEach(n => console.log("CHECK " + n)); c.problems.forEach(p => { console.log("CHECK " + p); errors.push(p); }); });
console.log(`screenshot: ${shot}`);
if (!lines.some(l => l.includes("CHECK done"))) { console.log("FAIL: the probe never completed (page did not load, or scripts aborted before the probe ran)"); process.exit(1); }
if (errors.length) { console.log(`FAIL: ${errors.length} problem(s)`); process.exit(1); }
console.log("PASS");
