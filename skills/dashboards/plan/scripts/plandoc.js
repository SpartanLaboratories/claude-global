// The plan document views in the rendered copy of an issue board's plan.md (plan/RULES.md §1, "The Markdown copies"; the boards
// vocabulary's "Plan document views"). Not a command: mdcopy.js copyDocs() calls planCopy() for each copy it renders (slot s112), and keeps
// the plain copy when it returns null or throws.
//
// The copy of an issue board's plan.md (never a tracking board's: its decision document is its architecture) carries three forms, chosen
// by a row of Tabs under its bar: the plan as it stands (the plain copy, unchanged, its GitHub anchors where the board's "(§n)" references
// open it), the annotated plan (a margin Card beside the paragraph each decided statement points at: built as planned, amended, changed
// course) and the redline (the plan marked against the latest version it replaced, superseded/plan-*.md beside it: inserted text blue,
// struck text grey and crossed out). A form with nothing to show is left out: the annotated plan until a decided statement has its as-built
// answer, the redline while no replaced version exists; with neither, the copy stays plain. A reader's last chosen form is remembered in
// the browser, so a reference from the board opens that form at its section.
//
//   planCopy({ html, md, rel, src, link, opts })   the copy's HTML with its forms, or null (not an issue board's plan.md; nothing to show;
//                                                 no list of private repositories to be had; the page not in its expected shape)
//   renderForms({ md, oldMd, oldName, oldHref, older, plan, link, oldLink, privates })   the forms as fragments apart from any page:
//                                                 { tabs, fragments, css, js, counts } or null; plandoc-render.js draws them
//   latestReplaced(dir)                          the latest replaced version of dir/plan.md under dir/superseded/: { name, file, older } or null
//   PAGE_LIMIT                                   the largest page drawn with its forms; above it the copy stays plain and its bar says why
//
// Everything the forms show runs through the private-repositories elision (system/scripts/privaterefs.js): the plan, the replaced version
// and the board's texts. Nothing here reads the network or writes a file; it reads the replaced versions from the working tree, as the
// plain copy reads plan.md.
"use strict";
const fs = require("fs"), path = require("path");
const R = require("./plandoc-render.js");
const PR = require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js"));

const PAGE_LIMIT = 4 * 1024 * 1024;
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const posix = p => String(p).split(path.sep).join("/");

/* an issue board's plan.md: the board is no tracking board, and the copy is its folder's plan.md */
function qualifies(plan, rel) {
  if (!plan || typeof plan !== "object" || plan.kind === "tracking") return false;
  if (path.posix.basename(posix(rel)) !== "plan.md") return false;
  return !plan.folder || posix(rel) === posix(plan.folder).replace(/\/+$/, "") + "/plan.md";
}

/* superseded/plan-<date>.md, plan-<n>-<date>.md or plan-<date>-<n>.md (R-138's names): the latest by date, then by number (none counts as 1) */
const REPLACED = /^plan(?:-(\d+))?-(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.md$/i;
function latestReplaced(dir) {
  const sup = path.join(dir, "superseded");
  let names = []; try { names = fs.readdirSync(sup); } catch (e) { return null; }
  const found = names.map(n => { const m = REPLACED.exec(n); return m ? { name: n, date: m[2], n: +(m[1] || m[3] || 1) } : null; }).filter(Boolean)
    .filter(x => { try { return fs.statSync(path.join(sup, x.name)).isFile(); } catch (e) { return false; } })
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n || (a.name < b.name ? -1 : 1));
  if (!found.length) return null;
  const last = found[found.length - 1];
  return { name: last.name, file: path.join(sup, last.name), older: found.length - 1 };
}

/* ---------- The forms, apart from any page ---------- */
function renderForms(o) {
  const el = s => (typeof s === "string" ? PR.elidePrivate(s, o.privates).text : s);
  const md = el(o.md), oldMd = typeof o.oldMd === "string" ? el(o.oldMd) : null;
  const a = R.annotated({ md, plan: o.plan, docName: o.docName || "plan.md", link: o.link, PR, privates: o.privates });
  const r = oldMd == null ? null : R.redline({ md, oldMd, oldName: o.oldName, oldHref: o.oldHref, older: o.older, link: o.link, oldLink: o.oldLink, PR, privates: o.privates });
  if (!a && !r) return null;
  const tabs = [{ form: "plain", label: "Plan", panel: "pdv-plain" }], fragments = [];
  const panel = (form, label, x) => { tabs.push({ form, label, panel: "pdv-" + form });
    fragments.push(`<div class="pdv pdv-form pdv-${form}" id="pdv-${form}" role="tabpanel" aria-labelledby="pdv-tab-${form}" tabindex="-1" hidden>${x.html}</div>`); };
  if (a) panel("annotated", "Annotated plan", a);
  if (r) panel("redline", "Redline", r);
  return { tabs, fragments, css: CSS, js: JS, counts: { annotated: a ? a.counts : null, redline: r ? r.counts : null } };
}
const tabRow = tabs => `<div class="pdv pdv-tabs" role="tablist" aria-label="Forms of this plan">${tabs.map((t, i) =>
  `<button type="button" role="tab" class="tab" id="pdv-tab-${t.form}" data-form="${t.form}" aria-controls="${t.panel}" aria-selected="${i ? "false" : "true"}" tabindex="${i ? "-1" : "0"}">${esc(t.label)}</button>`).join("")}</div>`;

/* ---------- The copy with its forms ---------- */
const once = (s, x) => { const i = s.indexOf(x); return i >= 0 && s.indexOf(x, i + 1) < 0; };
function compose(html, forms) {
  const MAIN = "\n<main>\n", FOOT = "\n<footer>", HEAD = "</head>", BODY = "</body>";
  if (![MAIN, FOOT, HEAD, BODY].every(x => once(html, x))) return null;
  return html.replace(HEAD, () => `<style>\n${forms.css}\n</style>\n${HEAD}`)
    .replace(MAIN, () => `\n${tabRow(forms.tabs)}\n<main id="pdv-plain" role="tabpanel" aria-labelledby="pdv-tab-plain" tabindex="-1">\n`)
    .replace(FOOT, () => `\n${forms.fragments.join("\n")}${FOOT}`)
    .replace(BODY, () => `<script>\n${forms.js}\n</script>\n${BODY}`);
}
/* the plain copy, its bar saying why its forms are not drawn */
function tooLarge(html, bytes, limit) {
  const BAR = " · a rendered copy</span>";
  if (!once(html, BAR)) return null;
  const mb = n => (n / 1048576).toFixed(n < 104858 ? 2 : 1);
  return html.replace(BAR, () => `${BAR}<span class="pdv-size"> · the annotated plan and the redline are not drawn: with them this page would be ${mb(bytes)} MB, over its limit of ${mb(limit)} MB.</span>`);
}

function planCopy(ctx) {
  const { html, md, rel, src, link } = ctx, plan = ctx.opts && ctx.opts.plan;
  if (typeof html !== "string" || typeof md !== "string" || !qualifies(plan, rel)) return null;
  let privates; try { privates = PR.privatesOf(); } catch (e) { return null; }
  const dir = path.dirname(src), rep = latestReplaced(dir);
  let oldMd = null; if (rep) { try { oldMd = fs.readFileSync(rep.file, "utf8"); } catch (e) { oldMd = null; } }
  /* the replaced version's relative links were rewritten to resolve from superseded/ (R-138) */
  const oldLink = u => (!u || /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("#") || u.startsWith("/") ? u : link(path.posix.normalize("superseded/" + u)));
  const forms = renderForms({ md, oldMd, oldName: rep && "superseded/" + rep.name, oldHref: rep && link("superseded/" + rep.name), older: rep ? rep.older : 0, plan, link, oldLink, privates, docName: "plan.md" });
  if (!forms) return null;
  const out = compose(html, forms);
  if (!out) return null;
  /* the limit read at each call, so the verification can lower it */
  const bytes = Buffer.byteLength(out, "utf8"), limit = module.exports.PAGE_LIMIT;
  return bytes > limit ? tooLarge(html, bytes, limit) : out;
}

/* ---------- Styles, scoped under .pdv: the copy's palettes (mdcopy.js page()) and the forms' own tokens ---------- */
const CSS = `/* The plan document views (plan/scripts/plandoc.js): the annotated plan and the redline, every rule under .pdv */
.pdv{--pdv-ins:#1546c4;--pdv-ins-bg:#e8eefc;--pdv-del:#5f6670;--pdv-del-bg:#eceef1;--pdv-good:#0ca30c;--pdv-warning:#fab219;--pdv-serious:#ec835a;--pdv-on-mark:#111110;--pdv-shadow:rgba(14,20,32,.08)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .pdv{--pdv-ins:#8fb0ff;--pdv-ins-bg:#1a2540;--pdv-del:#a3aab5;--pdv-del-bg:#22262d;--pdv-shadow:rgba(0,0,0,.4)}}
:root[data-theme="dark"] .pdv{--pdv-ins:#8fb0ff;--pdv-ins-bg:#1a2540;--pdv-del:#a3aab5;--pdv-del-bg:#22262d;--pdv-shadow:rgba(0,0,0,.4)}
.pdv.pdv-tabs{display:flex;flex-wrap:wrap;gap:2px;max-width:1960px;margin:0 auto 12px;border-bottom:1px solid var(--line)}
.pdv .tab{appearance:none;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;padding:8px 12px;font:600 13px/1.2 var(--sans);color:var(--ink-2);cursor:pointer;border-radius:4px 4px 0 0}
.pdv .tab:hover{color:var(--ink);background:var(--surface-2)}
.pdv .tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.pdv.pdv-form{max-width:2720px;margin:0 auto}
.pdv .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
.pdv .form-head{max-width:1960px;margin:0 0 14px;font-size:13.5px;color:var(--ink-2)}
.pdv .lede{margin:0 0 6px;font-size:15px;color:var(--ink)}
.pdv .summary{margin:0 0 8px}
.pdv .summary b{color:var(--ink);font-variant-numeric:tabular-nums}
.pdv .legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:12px;color:var(--ink-2);padding:8px 0;border-top:1px solid var(--line)}
.pdv .legend .legend-entry{display:inline-flex;align-items:baseline;gap:6px}
.pdv .legend .sw{display:inline-block;min-width:1.5em;text-align:center;font-style:normal;font-weight:700;border-radius:3px;background:var(--sc,var(--surface-2));color:var(--pdv-on-mark)}
.pdv .legend .sw.num,.pdv .legend .sw.fold{background:var(--surface-2);color:var(--ink-2)}
.pdv .legend .rule{display:inline-block;width:3px;height:1em;background:var(--sc,var(--pdv-ins));align-self:center}
.pdv .good{--sc:var(--pdv-good)}.pdv .warning{--sc:var(--pdv-warning)}.pdv .serious{--sc:var(--pdv-serious)}.pdv .changed{--sc:var(--pdv-ins)}
.pdv .desk{display:grid;grid-template-columns:240px minmax(0,1fr);gap:24px;align-items:start}
.pdv .contents-panel{position:sticky;top:max(12px,env(safe-area-inset-top,0px));max-height:calc(100vh - 24px);overflow:auto;font-size:13px;line-height:1.35}
.pdv .contents-panel h2{font:600 11px/1.3 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:0 0 8px;border:0;padding:0}
.pdv .contents-panel ol{list-style:none;margin:0;padding:0}
.pdv .entries>.contents-item{border-bottom:1px solid var(--line)}
.pdv .entries>.contents-item:first-child{border-top:1px solid var(--line)}
.pdv .contents-disclosure,.pdv .contents-link{display:grid;grid-template-columns:14px minmax(0,1fr) auto;gap:6px;align-items:baseline;width:100%;padding:7px 6px 7px 2px;font:500 13px/1.35 var(--sans);color:var(--ink);background:none;border:0;border-radius:3px;text-align:left;cursor:pointer;text-decoration:none}
.pdv .contents-disclosure:hover,.pdv .contents-link:hover{background:var(--surface-2)}
.pdv .chev{width:0;height:0;border:4.5px solid transparent;border-left:6px solid var(--muted);border-right:0;align-self:center;transition:transform .15s ease}
.pdv .chev.none{border-left-color:transparent}
.pdv .contents-disclosure[aria-expanded="true"] .chev{transform:rotate(90deg)}
.pdv .contents-item.cur>.contents-disclosure,.pdv .contents-item.cur>.contents-link{background:var(--surface);box-shadow:0 1px 2px var(--pdv-shadow);font-weight:600}
.pdv .subcontents{margin:0 0 8px 20px}
.pdv .subcontents a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:4px 6px;color:var(--ink-2);text-decoration:none;border-radius:3px}
.pdv .subcontents a:hover{color:var(--ink);background:var(--surface-2)}
.pdv .subcontents a[aria-current="location"]{color:var(--ink);background:var(--surface);font-weight:600}
.pdv .subcontents li:first-child a{color:var(--muted)}
.pdv .subcontents li.d2 a{padding-left:20px;font-size:12.5px}
.pdv .badge{font:600 11px var(--sans);color:var(--ink);background:var(--surface-2);border-radius:8px;padding:0 6px;align-self:center;font-variant-numeric:tabular-nums}
.pdv .paper{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:8px 28px 24px;min-width:0}
.pdv .blk{display:grid;grid-template-columns:minmax(0,132ch) minmax(200px,1fr);column-gap:28px;position:relative}
.pdv .txt{min-width:0;overflow-wrap:anywhere}
.pdv .txt table code{overflow-wrap:normal}
.pdv .blk.flag>.txt,.pdv .blk.changed>.txt{box-shadow:-14px 0 0 -11px var(--sc)}
.pdv .blk.changed.heavy>.txt{box-shadow:-14px 0 0 -11px var(--sc),-20px 0 0 -17px var(--sc)}
.pdv .side{grid-column:2;font-size:13px;line-height:1.45;color:var(--ink-2);border-left:1px solid var(--line);padding:6px 0 6px 14px;min-width:0;overflow-wrap:anywhere}
.pdv .margin-card{border-left:3px solid var(--sc);padding:3px 0 3px 10px;margin:0 0 10px}
.pdv .margin-card>summary{cursor:pointer;color:var(--ink-2)}
.pdv .margin-card .card-head{margin:0;color:var(--ink)}
.pdv .margin-card .glyph{display:inline-block;min-width:1.4em;text-align:center;font-weight:700;border-radius:3px;background:var(--sc);color:var(--pdv-on-mark)}
.pdv .margin-card .kind{font-weight:600;color:var(--ink)}
.pdv .margin-card p{margin:4px 0 0}
.pdv .margin-card .decided,.pdv .margin-card .loose,.pdv .departures .why{color:var(--muted);font-size:12.5px}
.pdv .lab{display:block;font:600 11px var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.pdv .margin-card .decided .lab{display:inline;margin-right:4px}
.pdv .departures{margin-top:6px;background:var(--surface-2);border-radius:4px;padding:6px 9px}
.pdv .departures ul{margin:2px 0 0;padding-left:16px}
.pdv .departures .why{display:block}
.pdv .unplaced{margin:0 0 10px;max-width:132ch}
.pdv .chg{font:600 12px var(--sans);color:var(--pdv-ins)}
.pdv ins{color:var(--pdv-ins);background:var(--pdv-ins-bg);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.pdv del{color:var(--pdv-del);background:var(--pdv-del-bg);text-decoration:line-through;text-decoration-thickness:1.5px}
.pdv ins::before,.pdv ins::after,.pdv del::before,.pdv del::after{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
.pdv ins::before{content:" [inserted text: "}.pdv ins::after{content:" end of inserted text] "}
.pdv del::before{content:" [struck text: "}.pdv del::after{content:" end of struck text] "}
.pdv .legend ins::before,.pdv .legend ins::after,.pdv .legend del::before,.pdv .legend del::after{content:none}
.pdv ins.block,.pdv del.block{display:block;border-radius:2px;margin:10px 0;padding:0 6px}
.pdv ins.block{text-decoration:none;box-shadow:inset 3px 0 0 var(--pdv-ins)}
.pdv ins.block *{color:inherit}
.pdv del.block *{color:inherit;text-decoration:inherit}
.pdv .list-diff{list-style:none;padding-left:0}
.pdv .list-diff li{display:flex;gap:8px;margin:2px 0}
.pdv .list-diff li.d1{padding-left:22px}.pdv .list-diff li.d2{padding-left:44px}.pdv .list-diff li.d3{padding-left:66px}
.pdv .list-diff .mk{flex:none;min-width:1.2em;color:var(--muted)}
.pdv .code-diff .line{display:block}
.pdv .code-diff ins.line,.pdv .code-diff del.line{text-decoration:none}
.pdv .code-diff del.line{text-decoration:line-through}
.pdv .code-diff .mk{display:inline-block;width:1.4em;color:var(--muted);user-select:none}
.pdv tr.row-edited td{background:color-mix(in srgb,var(--pdv-ins-bg) 45%,transparent)}
.pdv tr.row-inserted td{background:var(--pdv-ins-bg)}
.pdv tr.row-struck td{background:var(--pdv-del-bg)}
.pdv .unchanged-disclosure{margin:6px 0;font-size:13px;color:var(--muted)}
.pdv .unchanged-disclosure>summary{cursor:pointer;padding:6px 0;border-top:1px dashed var(--line);border-bottom:1px dashed var(--line)}
.pdv .unchanged-disclosure[open]>summary{margin-bottom:8px}
.pdv .unchanged-disclosure .txt{font-size:15px;color:var(--ink)}
.pdv :target{scroll-margin-top:12px}
@media (max-width:1180px){.pdv .blk{grid-template-columns:minmax(0,1fr)}.pdv .side{grid-column:1;border-left:0;border-top:1px dashed var(--line);padding:8px 0 10px;margin:-2px 0 8px}}
@media (max-width:900px){.pdv .desk{grid-template-columns:minmax(0,1fr)}.pdv .contents-panel{position:static;max-height:none;background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:12px 14px}.pdv .paper{padding:8px 16px 20px}.pdv .blk.flag>.txt,.pdv .blk.changed>.txt{box-shadow:-10px 0 0 -7px var(--sc)}}
@media (prefers-reduced-motion:reduce){.pdv .chev{transition:none}}`;

/* ---------- The behaviour: the Tabs between the forms, the contents Panels, a place inside a folded run ---------- */
const JS = `(function planDocumentViews(){
  var KEY="dashboards-plandoc-form", PRE={plain:"",annotated:"pdv-a-",redline:"pdv-r-"};
  var tabs=[].slice.call(document.querySelectorAll(".pdv-tabs .tab")); if(!tabs.length) return;
  var panels={}; tabs.forEach(function(t){ panels[t.dataset.form]=document.getElementById(t.getAttribute("aria-controls")); });
  var current="plain";
  function remembered(){ try{ var f=localStorage.getItem(KEY); return panels[f]?f:null; }catch(e){ return null; } }
  function remember(f){ try{ localStorage.setItem(KEY,f); }catch(e){} }
  /* a place inside a folded run opens its folds first */
  function reveal(el){ var d=el.closest("details"); while(d){ d.open=true; d=d.parentElement&&d.parentElement.closest("details"); } }
  function go(id){ var el=document.getElementById(id); if(!el) return false; reveal(el); el.scrollIntoView({block:"start"}); try{ history.replaceState(null,"","#"+id); }catch(e){} return true; }
  /* the heading the reader is at in the form shown, without its form's prefix */
  function place(){ var p=panels[current]; if(!p) return null; var hs=p.querySelectorAll("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]"), best=null;
    for(var i=0;i<hs.length;i++){ if(!hs[i].getClientRects().length) continue; if(hs[i].getBoundingClientRect().top<=90) best=hs[i]; else break; }
    return best&&best.id.indexOf(PRE[current])===0&&!/contents$/.test(best.id)?best.id.slice(PRE[current].length):null; }
  function show(form,slug){ if(!panels[form]) return; current=form;
    tabs.forEach(function(t){ var on=t.dataset.form===form; t.setAttribute("aria-selected",String(on)); t.tabIndex=on?0:-1; panels[t.dataset.form].hidden=!on; });
    if(slug) go(PRE[form]+slug); else if(slug==="") window.scrollTo(0,0);
    spy(); }
  tabs.forEach(function(t,i){
    t.addEventListener("click",function(){ var at=place(); show(t.dataset.form,at||""); remember(t.dataset.form); if(!at){ try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){} } });
    t.addEventListener("keydown",function(e){ var k=e.key, j=k==="ArrowRight"?i+1:k==="ArrowLeft"?i-1:k==="Home"?0:k==="End"?tabs.length-1:null; if(j==null) return; e.preventDefault(); j=(j+tabs.length)%tabs.length; tabs[j].focus(); tabs[j].click(); }); });
  /* a link to a place in a form: its fold opened first */
  document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest(".pdv-form a[href^='#']"); if(!a||a.closest(".contents-panel")) return; var id=decodeURIComponent(a.getAttribute("href").slice(1)); if(document.getElementById(id)){ e.preventDefault(); go(id); } });
  /* the contents Panels: each contents Disclosure opens its subcontents in place, independently of the others; opening one goes to its section */
  [].slice.call(document.querySelectorAll(".pdv .contents-panel")).forEach(function(nav){
    nav.addEventListener("click",function(e){ var b=e.target.closest("button.contents-disclosure");
      if(b){ var open=b.getAttribute("aria-expanded")==="true", sub=document.getElementById(b.getAttribute("aria-controls")); b.setAttribute("aria-expanded",String(!open)); if(sub) sub.hidden=open; if(!open) go(b.dataset.target); return; }
      var a=e.target.closest("a[data-id]"); if(a){ e.preventDefault(); go(a.dataset.id); } });
    nav.addEventListener("keydown",function(e){ if(e.key!=="Escape") return; var sub=e.target.closest(".subcontents"); if(!sub) return; var b=nav.querySelector("[aria-controls='"+sub.id+"']"); if(b){ b.setAttribute("aria-expanded","false"); sub.hidden=true; b.focus(); } }); });
  /* where the reader is: the entry, and the sub-entry, of the last place above the top of the view; nothing opens by itself */
  var ticking=false;
  function spy(){ ticking=false; var p=panels[current]; if(!p||current==="plain") return; var nav=p.querySelector(".contents-panel"); if(!nav) return;
    var marks=[].slice.call(nav.querySelectorAll("[data-id],[data-target]")), best=null, bestId=null;
    marks.forEach(function(m){ var id=m.dataset.id||m.dataset.target, el=document.getElementById(id); if(!el||!el.getClientRects().length) return; if(el.getBoundingClientRect().top<=120&&(!best||(best.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING))){ best=el; bestId=id; } });
    [].slice.call(nav.querySelectorAll("[aria-current]")).forEach(function(x){ x.removeAttribute("aria-current"); });
    [].slice.call(nav.querySelectorAll(".contents-item.cur")).forEach(function(x){ x.classList.remove("cur"); });
    if(!bestId) return; var link=nav.querySelector(".subcontents a[data-id='"+bestId+"']"), owner=link||nav.querySelector("[data-target='"+bestId+"'],.contents-link[data-id='"+bestId+"']");
    if(!owner) return; var li=owner.closest(".contents-item"); if(li) li.classList.add("cur"); if(link&&link.closest("li:not(:first-child)")) link.setAttribute("aria-current","location");
    if(getComputedStyle(nav).position==="sticky"){ var t=(link&&!link.closest("[hidden]"))?link:(li||owner), nr=nav.getBoundingClientRect(), tr=t.getBoundingClientRect(); if(tr.top<nr.top||tr.bottom>nr.bottom) nav.scrollTop+=tr.top-nr.top-nr.height/3; } }
  addEventListener("scroll",function(){ if(!ticking){ ticking=true; setTimeout(spy,60); } },{passive:true});
  /* the form to open: the one the address names, else the reader's last, at the section the address names */
  var h=""; try{ h=decodeURIComponent(location.hash.slice(1)); }catch(e){}
  if(h==="pdv-annotated"||h==="pdv-redline") show(h.slice(4),"");
  else if(/^pdv-a-/.test(h)&&panels.annotated) show("annotated",h.slice(6));
  else if(/^pdv-r-/.test(h)&&panels.redline) show("redline",h.slice(6));
  else { var r=remembered(); if(r&&r!=="plain"&&(!h||document.getElementById(PRE[r]+h))) show(r,h); }
})();`;

module.exports = { planCopy, renderForms, latestReplaced, qualifies, compose, PAGE_LIMIT, CSS, JS };
