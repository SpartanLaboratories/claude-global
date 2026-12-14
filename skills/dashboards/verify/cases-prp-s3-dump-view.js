// The cases of the ABI dumps' change on an issue board and the API changes Cards' two tier Badges (the display build, wave A; verify/slots.json
// s02, s14, s70, s83), run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-s3-dump-view.js
// [--out <dir>].
// 1. The template's slots: the CSS (s02) and the script (s14) filled, the script registering its display and its three hooks
//    (impact-section, impact-api-tags, impact-legend); the feature probe (dump-change) finds it on the issue board template, misses it with
//    the script slot emptied, and is not for the other board types, each with its reason.
// 2. The script, run outside a browser over the contracts (verify/fixtures/prp-contracts/impact.dump.json, impact.api.extendTier.json) and
//    the template's own helpers: a changed dump's figures, its members' Bar, the new classes by kind, the check's mark (nothing removed; a
//    removal no entry records, red; one an entry records, yellow), the new top-level types named by an entry, the interfaces and abstract
//    classes new in the dump with their implementations, the members that take or return them, their tiers and gate from the entry naming
//    them and what the dump cannot show; the dumps unchanged; no dump; not recorded on a landed board, nothing before the landing; nothing on
//    a tracking board but the Badges; the two Badges ("call · …", "implement · …", closed, "not stated ?"); the Legend lists what was drawn;
//    the inspector's entry; a click or Enter on a new interface choosing it as the board's selection, a click on a Card letting it go; a
//    malformed dump drawn without throwing.
// 3. check.js: extendTier a tier, closed or null passes; any other value fails (the field is new); closed on a type the dump holds as a new
//    interface or abstract class is warned on.
// 4. This job's fixtures (verify/prp/s3-dump-view/) and fixture patch parse, carry impact.dump in each of its forms, and patch only extendTier.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm"), cp = require("child_process");

module.exports = function casesPrpS3DumpView(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/"))), targets = X.targets || [];
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x), copy = x => JSON.parse(JSON.stringify(x));
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const out = X.out || fs.mkdtempSync(path.join(os.tmpdir(), "prp-s3-dump-view-")), sc = path.join(out, "prp-s3-dump-view");
  fs.rmSync(sc, { recursive: true, force: true }); fs.mkdirSync(sc, { recursive: true });
  const S = require(sk("verify/slots.js")), F = require(sk("system/scripts/features.js"));
  const H = rd(tp("templates/work/dashboard.html")), B = S.bodiesOf(H);
  const contract = f => JSON.parse(rd(sk("verify/fixtures/prp-contracts/" + f))).example;
  const DUMP = contract("impact.dump.json"), EXT = contract("impact.api.extendTier.json");
  /* a new interface's selection key: its dump's path and its name, so it holds across a redraw that adds or moves a dump */
  const K0 = "dump-seam:webtools-http/api/webtools-http.api|";
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };

  /* ---------- 1. the slots and the probe ---------- */
  guard("the dump's change and the two tier Badges: the issue board template's slots and the feature probe (dump-change)", c => {
    const s14 = B.get("s14") || "", s02 = B.get("s02") || "";
    c.push(["the script slot registers the display and its three hooks", /addDisplay\(\{id:ID,/.test(s14) && /addHook\("impact-section",/.test(s14) && /addHook\("impact-api-tags",/.test(s14) && /addHook\("impact-legend",/.test(s14), s14.length]);
    c.push(["the script slot is guarded whole: an error in it never stops the board's script", /^\s*\/\*[\s\S]*?\*\/\s*try\{ \(function\(\)\{/.test(s14) && /\}\)\(\); \}catch\(e\)\{ displayError\(e\); \}\s*$/.test(s14)]);
    c.push(["the CSS slot styles the dump's Card, its Bar, the new interfaces' Rows and the Badges' selection, and stacks under 760 px", /\.dump-card\{/.test(s02) && /\.dump-bar\{/.test(s02) && /\.seam-row\{/.test(s02) && /\.badge\.tier-implement\.sel\{/.test(s02) && /@media \(max-width:760px\)\{[\s\S]*\.seam-row\{grid-template-columns:minmax\(0,1fr\)/.test(s02)]);
    c.push(["the CSS slot uses the palette's tokens only, no literal colour", !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(s02)]);
    const miss = F.probe(H, "plan-board").map(m => m.id);
    c.push(["the probe finds it on the issue board template", !miss.includes("dump-change"), js(miss)]);
    const empty = S.withBodies(H, new Map([["s14", "\n"]])), m2 = F.probe(empty, "plan-board").find(m => m.id === "dump-change");
    c.push(["the probe misses it with the script slot emptied, saying what is missing, dated by the wave (PRP_SINCE.A)", !!m2 && /impact-section/.test(m2.why) && /\(template since dashboards-skill\/(\d+|wave-A)\)/.test(F.line(m2)), m2 && F.line(m2)]);
    const f = F.FEATURES.find(x => x.id === "dump-change");
    /* a board drawn before the slots, or before the hook it draws through, passes until its next re-render (plan §5) */
    const noBlock = empty.replace(/\/\* displays:begin\b/g, "/* displays-gone"), noHook = empty.split('hook("impact-api-tags"').join('hook("impact-api-tags-gone"');
    c.push(["the probe passes a board drawn before the slots (no displays block) and one drawn before the impact-api-tags hook", f.test(noBlock) === true && f.test(noHook) === true && f.test(empty) !== true]);
    /* the Card's only tier: the API changes Cards' tags hold no tier Badge of their own, and the Consequences Legend no "stability tier" line, outside this display */
    const outside = S.outside(H), apiTags = (/\{key:"api",[\s\S]*?\]\},/.exec(outside) || [""])[0];
    c.push(["outside the slots, the API changes Card draws no tier Badge of its own and its Legend no stability tier line: the two Badges are its only tier", !!apiTags && !/IMP_TIER|tier not stated/.test(apiTags) && /hook\("impact-api-tags",x\)/.test(apiTags) && !/stability tier<\/span>/.test(outside), apiTags.slice(0, 300)]);
    c.push(["the probe is for issue and tracking boards only, each other type with its reason", !!f && js(f.types) === js(["plan-board"]) && ["system", "supersystem", "work-board"].every(k => f.notFor && typeof f.notFor[k] === "string" && f.notFor[k].length > 10) && !F.applicable("work-board").includes(f) && !F.applicable("org-work-board").includes(f)]);
  });

  /* ---------- 2. the script, outside a browser ---------- */
  const lift = name => { const m = new RegExp(`^const ${name}=.*$`, "m").exec(H); if (!m) throw new Error(`no const ${name}= in the template`); return m[0].replace(/^const /, "var "); };
  const compat = (() => { const a = H.indexOf("const COMPAT={"), b = H.indexOf("function compatOf("), e = H.indexOf("\n", b); if (a < 0 || b < 0) throw new Error("no COMPAT or compatOf() in the template"); return H.slice(a, e).replace(/^const /gm, "var "); })();
  const STUBS = `var DISPLAYS=[],HOOKS={},SELECTION=null,CALLS=[],IMPACT=null,TRACKING=false,LANDED=false,PLAN={status:"built"};
    var sysOf=s=>s==="webtools-udp"?{slug:s,name:"webtools-udp"}:null;
    function addDisplay(d){ DISPLAYS.push(d); return true; }
    function addHook(n,f){ (HOOKS[n]=HOOKS[n]||[]).push(f); return true; }
    function hook(n){ const a=[].slice.call(arguments,1); return (HOOKS[n]||[]).map(f=>f.apply(null,a)).join(""); }
    function selectKey(k,from){ SELECTION=k==null?null:{key:String(k),from:from||null}; CALLS.push(["select",k==null?null:String(k),from||null]); return SELECTION; }
    function goImpact(r){ CALLS.push(["go",r]); }
    function displayError(e){ CALLS.push(["error",String(e&&e.message||e)]); }
    var document={listeners:{},addEventListener(t,f){ (this.listeners[t]=this.listeners[t]||[]).push(f); }};`;
  const load = () => { const ctx = {}; vm.createContext(ctx);
    vm.runInContext([STUBS, lift("esc"), lift("plural"), lift("pill"), compat, lift("IMP_TIER"), lift("impItems"), lift("impSlug")].join("\n"), ctx);
    vm.runInContext(B.get("s14") || "", ctx, { filename: "slot-s14.js" }); return ctx; };
  const set = (ctx, v) => { Object.assign(ctx, v); };
  const sec = (ctx, key) => vm.runInContext(`hook("impact-section",${js(key || "api")},[])`, ctx);
  const tags = (ctx, i) => vm.runInContext(`hook("impact-api-tags",IMPACT.api[${i}])`, ctx);
  const leg = ctx => vm.runInContext(`hook("impact-legend")`, ctx);
  const balanced = h => (h.match(/<div\b/g) || []).length === (h.match(/<\/div>/g) || []).length && (h.match(/<span\b/g) || []).length === (h.match(/<\/span>/g) || []).length;
  /* the changed dump's API entries: the extendTier contract's three, renamed into the fixture's registry, and one naming two types with no extendTier */
  const ENTRIES = [...copy(EXT).map(x => ({ ...x, system: "webtools-udp", summary: x.surface === "`BudgetObserver`" ? "Implementing needs `@OptIn(ExperimentalForInheritanceWebToolsApi::class)`; passing one is Stable Core." : "A new type." })),
    { surface: "`CallBudget`, `Permit`", change: "added", tier: "stable-core", system: "webtools-udp", summary: "The budget and its permit." },
    { surface: "`FakeBudgetClock` (test fixture)", change: "added", tier: "stable-core", system: "webtools-udp", summary: "Not in the dump." }, { surface: "`HandshakeParse`", change: "added", tier: "internal", summary: "Internal." }];

  guard("the dump's change: a changed dump drawn from the contract (figures, Bar, kinds, check, the new types named by an entry, the new interfaces and abstract classes)", c => {
    const ctx = load(); set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) } });
    c.push(["the display and its three hooks registered once each", ctx.DISPLAYS.length === 1 && ctx.DISPLAYS[0].id === "s3-dump-view" && ["impact-section", "impact-api-tags", "impact-legend"].every(n => (ctx.HOOKS[n] || []).length === 1)]);
    c.push(["two listeners on the document, a click and a key", (ctx.document.listeners.click || []).length === 1 && (ctx.document.listeners.keydown || []).length === 1]);
    const h = sec(ctx);
    c.push(["only API changes takes it: the other sections draw nothing", sec(ctx, "downstream") === "" && sec(ctx, "adaptation") === "" && sec(ctx, "conversion") === ""]);
    c.push(["its figures: lines, classes and members before → after, with what was added and removed", h.includes("<code>webtools-http/api/webtools-http.api</code>") && h.includes("<span>557 → 892 lines</span>") && h.includes("<b>77 → 120</b> classes (+43 −0)") && h.includes("<b>326 → 532</b> members (+206 −0)"), h.slice(0, 600)]);
    c.push(["the commits it was read from", h.includes("at the base <code>8122af7</code> and at the merge <code>5f221ce</code>")]);
    c.push(["the members' Bar: at the base and added, no removed part when nothing was removed, its words for a screen reader", /<div class="dump-bar" role="img" aria-label="members: 326 at the base, 206 added, 0 removed"><i class="base" style="flex:326 1 0"><\/i><i class="added" style="flex:206 1 0"><\/i><\/div>/.test(h)]);
    c.push(["the new classes by kind, in their order, singular and plural", h.includes("New classes: 5 interfaces · 1 abstract class · 17 final classes · 20 nested classes.") && !/ by kind: /.test(h)]);
    c.push(["the check's mark: ✓ nothing removed, green", /verdict-pill good"><i aria-hidden="true">✓<\/i>nothing removed<\/span>/.test(h) && !h.includes("unrecorded")]);
    c.push(["named by an entry: the new top-level types (file facades apart) against the types the entries name, the rest listed", h.includes("<b>Named by an entry:</b> 5 of the 19 new top-level types (and 4 file facades for top-level functions).") && h.includes("Not named by any entry: <code>BudgetStore</code>") && !/Not named by any entry:[^<]*<code>BudgetObserver<\/code>/.test(h)]);
    c.push(["an added entry naming a type the dump does not hold as new is named, an internal one left out", h.includes("<b>Named by an added entry, not a new class in the dump:</b> <code>FakeBudgetClock</code>.") && !h.includes("HandshakeParse")]);
    const rows = h.match(/<div class="seam-row"/g) || [];
    c.push(["one Row per interface or abstract class new in the dump (six), each a button that is the board's selection by its key", rows.length === 6 && h.split(`role="button" tabindex="0" data-sel-key="${K0}`).length === 7 && /aria-pressed="false"/.test(h)]);
    const row = n => (h.split('<div class="seam-row"').find(x => x.includes(`<b class="seam-name">${n}</b>`)) || "");
    c.push(["its supplied implementations, a nested one shortened, each marked new where the change added it", row("BudgetObserver").includes('<span class="seam-chip">.None<small>new</small></span>') && row("BudgetStore").includes('<span class="seam-chip">InMemoryBudgetStore<small>new</small></span>')]);
    c.push(["the members that take it and those that return it (↩)", row("BudgetStore").includes('<span class="seam-chip">WindowedCallBudget.Builder.setStore</span>') && row("BudgetStore").includes('title="returns it">WindowedCallBudget.Builder.getStore ↩</span>')]);
    c.push(["none supplied, no member takes it: said in words, the Arrows muted", row("Permit").includes('<span class="seam-none">none supplied</span>') && row("Permit").includes("no member of the dump takes it") && (row("Permit").match(/seam-arrow none/g) || []).length === 2]);
    c.push(["its kind and its members", row("BudgetEvent").includes('<span class="seam-kind">abstract class · 1 member</span>') && row("CallBudget").includes('<span class="seam-kind">interface · 4 members</span>')]);
    c.push(["its two tiers from the entry naming it", row("BudgetObserver").includes("call · Stable Core</span>") && row("BudgetObserver").includes("implement · Experimental</span>")]);
    c.push(["the opt-in gate its entry names, as a CodeLabel, with the gap the dump leaves", row("BudgetObserver").includes("<code>@OptIn(ExperimentalForInheritanceWebToolsApi::class)</code>") && row("BudgetObserver").includes('<span class="seam-gap">⚠ gap: the dump does not record this gate</span>')]);
    c.push(["an implement tier that needs an opt-in and no gate named: the gap said; a stable one with no gate: no gap line", row("BudgetEvent").includes("the dump does not record an opt-in gate, and its entry names none") && !row("CallBudget").includes("seam-gap")]);
    c.push(["no entry naming it: its tiers not stated, and said so", row("BudgetStore").includes("call · not stated ?") && row("BudgetStore").includes("implement · not stated ?") && row("BudgetStore").includes("no API entry names it, so its tiers are not stated")]);
    c.push(["the bar of its Card in its entry's system colour, muted with no entry", row("BudgetObserver").includes('<div class="seam-card" data-sys="webtools-udp">') && row("BudgetStore").includes('<div class="seam-card" data-sys="">')]);
    c.push(["the markup is balanced", balanced(h)]);
    c.push(["no tier and no kind in a status colour", !/seam-[a-z]+ (good|warning|critical)|tier-[a-z]+ (good|warning|critical)/.test(h)]);
  });

  guard("the dump's change: the check's marks, the dumps unchanged, no dump, not recorded, a tracking board, a malformed record", c => {
    const ctx = load(), rem = () => { const d = copy(DUMP); d.dumps[0].classes.removed = ["Lane$Legacy"]; d.dumps[0].members.removed = ["Lane.legacy", "Permit.close"]; return d; };
    set(ctx, { IMPACT: { api: copy(ENTRIES), dump: rem() } }); let h = sec(ctx);
    c.push(["a removal no entry records: ✕ an unrecorded removal, red, with what was lost", /verdict-pill critical"><i aria-hidden="true">✕<\/i>an unrecorded removal<\/span><span>The dump lost 1 class and 2 members, and no API entry records a removal or a breaking change.<\/span>/.test(h)]);
    c.push(["the removed members a red part of the Bar, and their count in the figures", h.includes('<i class="removed" style="flex:2 1 0"></i>') && h.includes("(+206 −2)") && h.includes("(+43 −1)")]);
    set(ctx, { IMPACT: { api: [...copy(ENTRIES), { surface: "`Lane.legacy`", change: "removed", tier: "stable-core", summary: "Gone." }], dump: rem() } }); h = sec(ctx);
    c.push(["one an entry records as removed: ! a recorded removal, yellow", /verdict-pill warning"><i aria-hidden="true">!<\/i>a recorded removal<\/span>/.test(h) && !h.includes("unrecorded")]);
    set(ctx, { IMPACT: { api: [{ surface: "`Lane`", change: "changed", compat: "breaking", tier: "stable-core", summary: "Breaks." }], dump: rem() } }); h = sec(ctx);
    c.push(["one an entry records as breaking: yellow too", h.includes("a recorded removal")]);
    const same = { path: "webtools-udp/api/webtools-udp.api", changed: false, before: { lines: 412, classes: 31, members: 240 }, after: { lines: 412, classes: 31, members: 240 }, classes: { added: [], removed: [] }, members: { added: 0, removed: [] }, addedKinds: {}, seams: [] };
    set(ctx, { IMPACT: { api: [], dump: { computed: DUMP.computed, dumps: [same] } } }); h = sec(ctx);
    c.push(["the dumps did not change: said, with each dump's classes, and ✓ nothing removed", h.includes("The dumps did not change: <code>webtools-udp/api/webtools-udp.api</code> 31 classes; nothing added or removed.") && h.includes("nothing removed") && !h.includes("dump-bar")]);
    set(ctx, { IMPACT: { api: copy(ENTRIES), dump: { computed: DUMP.computed, dumps: [copy(DUMP.dumps[0]), same] } } }); h = sec(ctx);
    c.push(["one dump changed and another not: the other named in a line", h.includes("1 other dump did not change: <code>webtools-udp/api/webtools-udp.api</code> 31 classes") && (h.match(/<div class="dump-card">/g) || []).length === 1]);
    set(ctx, { IMPACT: { api: [], dump: { computed: DUMP.computed, dumps: [] } } }); h = sec(ctx);
    c.push(["no ABI dump in this repository: said, no figure and no check", h.includes("No ABI dump in this repository") && !h.includes("verdict-pill")]);
    set(ctx, { IMPACT: { api: [] }, LANDED: true }); h = sec(ctx);
    c.push(["a landed board with no record: not recorded", h.includes("The ABI dumps' change is not recorded on this board.")]);
    set(ctx, { IMPACT: { api: [] }, LANDED: false, PLAN: { status: "building" } }); h = sec(ctx);
    c.push(["before the landing: nothing drawn", h === ""]);
    set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) }, TRACKING: true, PLAN: { status: "built" } }); h = sec(ctx);
    c.push(["a tracking board: no dump figures (its units' are another slot's), the Badges still drawn, with no selection key", h === "" && tags(ctx, 0).includes("implement · Experimental") && !tags(ctx, 0).includes("data-sel-key")]);
    set(ctx, { TRACKING: false, IMPACT: { api: [null, { surface: 7 }], dump: { dumps: [null, { changed: true }, { changed: true, seams: [null, { name: "Foo" }], classes: { added: "x" } }] } } });
    let threw = null; try { h = sec(ctx) + leg(ctx) + tags(ctx, 1); } catch (e) { threw = e.message; }
    c.push(["a malformed record is drawn without throwing", threw === null && balanced(h), threw]);
  });

  guard("the two tier Badges on every API changes Card, and the Legend: exactly what was drawn", c => {
    const ctx = load(); set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) } });
    c.push(["call from tier, implement from extendTier, neutral Badges", tags(ctx, 0) === '<span class="badge tier-call" title="the tier to call it">call · Stable Core</span><span class="badge tier-implement" data-sel-key="dump-seam:webtools-http/api/webtools-http.api|BudgetObserver" title="the tier to implement or subclass it">implement · Experimental</span>', tags(ctx, 0)]);
    /* the whole tags of each API changes Card, as the template's own api section draws them (its change Badge, then the hook) */
    const apiTagsSrc = (/\{key:"api",[\s\S]*?tags:(x=>\[[^\n]*\])\},/.exec(H) || [])[1];
    vm.runInContext([lift("IMP_CHANGE"), lift("ibadge"), `var apiTags=${apiTagsSrc};`].join("\n"), ctx);
    const cardTags = i => vm.runInContext(`apiTags(IMPACT.api[${i}]).filter(Boolean).join("")`, ctx), once = (h, w) => h.split(w).length === 2;
    c.push(["each API changes Card shows call · … and implement · … once each, and no other tier Badge", !!apiTagsSrc && ENTRIES.every((x, i) => { const h = cardTags(i); return once(h, ">call · ") && once(h, ">implement · ") && !/Stable Core<\/span>/.test(h.replace(/call · Stable Core<\/span>/g, "")) && !h.includes("tier not stated"); }), apiTagsSrc ? cardTags(0) : "no api tags in the template"]);
    c.push(["closed: nothing can implement it", tags(ctx, 1).includes("implement · closed</span>") && !tags(ctx, 1).includes("data-sel-key")]);
    c.push(["no extendTier: not stated ?", tags(ctx, 3).includes("implement · not stated ?</span>") && tags(ctx, 3).includes("call · Stable Core")]);
    set(ctx, { IMPACT: { api: [{ surface: "`X`", change: "added", tier: null, extendTier: "bogus" }] } });
    c.push(["no tier, or one not of the list: not stated ? on both", tags(ctx, 0).includes("call · not stated ?") && tags(ctx, 0).includes("implement · not stated ?")]);
    set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) } }); let k = leg(ctx);
    c.push(["the Legend: the two Badges, closed and not stated ? where drawn", k.includes('<span class="badge tier-call">call · …</span><span class="badge tier-implement">implement · …</span> its stability tiers, to call it and to implement or subclass it') && k.includes("closed: nothing can implement it") && k.includes("not stated ?: none recorded")]);
    c.push(["the Legend: the Bar's parts drawn (no removed part), the ✓ mark, no red or yellow mark", k.includes('<i class="dump-key base"></i>members at the base') && k.includes('<i class="dump-key added"></i>members added') && !k.includes("dump-key removed") && k.includes("nothing removed") && !k.includes("verdict-pill critical") && !k.includes("verdict-pill warning")]);
    c.push(["the Legend: the new interfaces' Rows (implementation, new, Arrow, ↩, gate, gap, the Card's bar lit and muted)", ['a supplied implementation', 'the change added it', 'implements it, then is taken by a member', '↩ a member that returns it', 'the opt-in gate its API entry names', '⚠ gap: what the dump cannot show', 'data-sys="webtools-udp"></i>the left bar', 'muted: no API entry with a system names it'].every(w => k.includes(w))]);
    const d = copy(DUMP); d.dumps[0].members.removed = ["A.b"]; set(ctx, { IMPACT: { api: [{ surface: "`Z`", change: "added", tier: "stable-core", extendTier: "stable-core" }], dump: d } }); k = leg(ctx);
    c.push(["the Legend with a removal no entry records: the removed part and the red mark, no ✓, no closed or not stated ? beyond what was drawn", k.includes("dump-key removed") && k.includes("an unrecorded removal") && !k.includes("nothing removed") && !k.includes("closed: nothing")]);
    set(ctx, { IMPACT: { api: [] } });
    c.push(["nothing drawn, nothing in the Legend", leg(ctx) === ""]);
    set(ctx, { IMPACT: { api: [], dump: { dumps: [] } } });
    c.push(["no ABI dump: no Legend entry (the line says it in words)", leg(ctx) === ""]);
    set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) } }); k = leg(ctx);
    c.push(["the Legend's markup is balanced", balanced(k)]);
  });

  guard("a new interface or abstract class in the inspector, and the board's one selection", c => {
    const ctx = load(); set(ctx, { IMPACT: { api: copy(ENTRIES), dump: copy(DUMP) } });
    const ins = k => vm.runInContext(`DISPLAYS[0].inspect(${js(k)})`, ctx), h = ins(K0 + "BudgetObserver");
    c.push(["its entry: kind, name, its two Badges, the dump it is new in, its implementations, the members that take and return it", h.includes('<div class="kicker">ABI DUMP · NEW INTERFACE</div>') && h.includes("<code>BudgetObserver</code>") && h.includes("call · Stable Core") && h.includes("Interface new in <code>webtools-http/api/webtools-http.api</code>, with 1 member in the dump.") && h.includes("<code>BudgetObserver.None</code> (new)") && h.includes("<code>WindowedCallBudget.Builder.setObserver</code>") && h.includes("<dt>Returned by</dt>"), h]);
    c.push(["its gate as its entry names it, and a link to its API Card", h.includes("<code>@OptIn(ExperimentalForInheritanceWebToolsApi::class)</code>, as its API entry names it; the dump does not record it") && h.includes('<a href="#impact.api.0" data-dump-imp="api.0">BudgetObserver</a>')]);
    const h2 = ins(K0 + "BudgetStore");
    c.push(["one no entry names: said, and its gate none", h2.includes("no API entry names it") && h2.includes("the dump records none")]);
    c.push(["an abstract class: its kicker", ins(K0 + "BudgetEvent").includes("ABI DUMP · NEW ABSTRACT CLASS")]);
    c.push(["an unknown key: no entry", ins(K0 + "Nope") === "" && ins("dump-seam:elsewhere.api|BudgetStore") === "" && ins("other") === ""]);
    const el = (map, attrs) => ({ closest: s => map[s] || null, getAttribute: k => (attrs || {})[k] || null });
    const row = el({}, { "data-sel-key": K0 + "BudgetStore" }); const t = el({ ".seam-row[data-sel-key]": row });
    const ev = (target, key) => { const e = { target, key, prevented: false, preventDefault() { this.prevented = true; } }; return e; };
    ctx.CALLS.length = 0; ctx.document.listeners.click[0](ev(t));
    c.push(["a click on its Row chooses it as the board's selection, from this display", js(ctx.CALLS) === js([["select", K0 + "BudgetStore", "s3-dump-view"]]) && ctx.SELECTION.from === "s3-dump-view", js(ctx.CALLS)]);
    ctx.CALLS.length = 0; const card = el({ "#impact-body .icard": {} }); ctx.document.listeners.click[0](ev(card));
    c.push(["a click on an API Card lets this display's selection go", js(ctx.CALLS) === js([["select", null, null]]) && ctx.SELECTION === null]);
    ctx.CALLS.length = 0; ctx.document.listeners.click[0](ev(card));
    c.push(["a click on a Card with no selection of this display's changes nothing", ctx.CALLS.length === 0]);
    ctx.CALLS.length = 0; const k1 = ev(row, "Enter"); row.closest = s => s === ".seam-row[data-sel-key]" ? row : null; ctx.document.listeners.keydown[0](k1);
    c.push(["Enter on its Row chooses it too, and Space", k1.prevented && js(ctx.CALLS[0]) === js(["select", K0 + "BudgetStore", "s3-dump-view"]) && (() => { const k2 = ev(row, " "); ctx.document.listeners.keydown[0](k2); return k2.prevented; })()]);
    ctx.CALLS.length = 0; ctx.document.listeners.keydown[0](ev(row, "a"));
    c.push(["another key does nothing", ctx.CALLS.length === 0]);
    ctx.CALLS.length = 0; const a = el({}, { "data-dump-imp": "api.0" }), la = el({ "#insp-body a[data-dump-imp]": a }), e3 = ev(la); ctx.SELECTION = { key: K0 + "BudgetObserver", from: "s3-dump-view" }; ctx.document.listeners.click[0](e3);
    c.push(["the inspector's link opens the API Card and lets the selection go", e3.prevented && js(ctx.CALLS) === js([["go", "api.0"], ["select", null, null]])]);
    ctx.CALLS.length = 0; ctx.document.listeners.click[0](ev({}));
    c.push(["a click anywhere else changes nothing and throws nothing", ctx.CALLS.length === 0]);
    /* a live redraw: the data changes (a dump added before this one, the seams in another order, an entry added), the hooks draw again */
    const key = K0 + "BudgetStore", before = ins(key), d2 = copy(DUMP); d2.dumps[0].seams.reverse();
    d2.dumps.unshift({ path: "webtools-core/api/webtools-core.api", changed: false, before: { lines: 10, classes: 2, members: 4 }, after: { lines: 10, classes: 2, members: 4 }, classes: { added: [], removed: [] }, members: { added: 0, removed: [] }, addedKinds: {}, seams: [] });
    set(ctx, { IMPACT: { api: [...copy(ENTRIES), { surface: "`BudgetStore`", change: "added", tier: "experimental", extendTier: "experimental", system: "webtools-udp", summary: "Stores a budget." }], dump: d2 } });
    const h3 = sec(ctx), i3 = ins(key);
    c.push(["the selection survives a live redraw: the same key drawn on its Row and on its API entry's implement Badge, and the inspector's entry drawn again with the new data", h3.includes(`data-sel-key="${key}"`) && tags(ctx, ENTRIES.length).includes(`data-sel-key="${key}"`) && i3 !== "" && i3 !== before && i3.includes('data-dump-imp="api.' + ENTRIES.length + '"')]);
  });

  /* ---------- 3. check.js ---------- */
  guard("check.js: impact.api[].extendTier, its form and a closed type the dump holds as open", c => {
    const run = (f, a) => cp.spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env: { ...process.env, DASHBOARDS_NO_BROWSER: "1", DASHBOARDS_ADMIN_STATE: path.join(sc, "no-state.json") }, windowsHide: true, timeout: 100000 });
    const PB = H, EX = JSON.parse(rd(sk("plan/examples/38-handshake-empty-name/plan.json")));
    let n = 0;
    const board = d => { const root = path.join(sc, `t-${++n}`), dir = path.join(root, ...d.folder.split("/")); fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true }); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "plan.json"), JSON.stringify(d, null, 2) + "\n"); fs.writeFileSync(path.join(dir, "dashboard.html"), PB);
      const e = run(sk("plan/scripts/embed.js"), [dir]); if (e.status !== 0) throw new Error("embed: " + (e.stdout + e.stderr).slice(0, 300)); return dir; };
    const check = d => { const r = run(sk("plan/scripts/check.js"), [board(d)]); return { status: r.status, text: (r.stdout || "") + (r.stderr || "") }; };
    const ext = lines => lines.split(/\r?\n/).filter(l => /extendTier/.test(l));
    const base = check(copy(EX));
    const ok = copy(EX); ok.impact.api[0].extendTier = "stable-core"; ok.impact.api[1].extendTier = null; ok.impact.api[2].extendTier = "closed";
    const r1 = check(ok);
    c.push(["the example board passes as it stands", base.status === 0, base.text.slice(-400)]);
    c.push(["a tier, null and closed pass, with no word on the field", r1.status === 0 && !ext(r1.text).length, ext(r1.text).join(" | ") || `status ${r1.status} vs ${base.status}`]);
    const bad = copy(EX); bad.impact.api[0].extendTier = "sealed"; bad.impact.api[1].extendTier = 3;
    const r2 = check(bad), l2 = ext(r2.text);
    c.push(["any other value fails, naming the entry and the values allowed", r2.status === 1 && l2.some(l => /FAIL/.test(l) && l.includes('impact.api[0].extendTier must be one of stable-core, supported-extension, experimental, internal, closed, or null when not stated (got "sealed")')) && l2.some(l => l.includes("impact.api[1].extendTier must be one of") && l.includes("(got 3)")), l2.join(" | ")]);
    const op = copy(EX); op.impact.dump = copy(DUMP); op.impact.api.push({ surface: "`BudgetObserver`", change: "added", tier: "stable-core", extendTier: "closed", system: "webtools-udp", summary: "Observes a budget.", link: null }, { surface: "`BudgetSnapshot`", change: "added", tier: "stable-core", extendTier: "closed", system: "webtools-udp", summary: "A snapshot.", link: null });
    const r3 = check(op), l3 = ext(r3.text);
    c.push(["closed on a type the dump holds as a new interface: a warning naming it, not a failure; closed on a final type: nothing", r3.status === base.status && l3.length === 1 && /^\s*warn\b/i.test(l3[0]) && l3[0].includes("impact.api[3].extendTier is closed, but the ABI dump holds BudgetObserver as a new interface or abstract class") && !l3[0].includes("BudgetSnapshot"), l3.join(" | ") || r3.text.slice(-400)]);
  });

  /* ---------- 4. this job's fixtures and patch ---------- */
  guard("this job's fixtures and fixture patch", c => {
    const dir = sk("verify/prp/s3-dump-view"), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".plan.json")).sort() : [];
    c.push(["five fixtures, one per form of impact.dump", js(files) === js(["dump-changed.plan.json", "dump-none.plan.json", "dump-removal-recorded.plan.json", "dump-removal-unrecorded.plan.json", "dump-unchanged.plan.json"]), js(files)]);
    const P = Object.fromEntries(files.map(f => [f, JSON.parse(rd(path.join(dir, f)))]));
    const D = f => ((P[f] || {}).impact || {}).dump || {};
    c.push(["each an issue board with impact.dump in its form", files.every(f => P[f].schema === "plan-board/1" && P[f].kind === "issue" && Array.isArray(D(f).dumps)) && D("dump-none.plan.json").dumps.length === 0 && D("dump-unchanged.plan.json").dumps.every(d => !d.changed) && D("dump-changed.plan.json").dumps[0].changed && D("dump-removal-unrecorded.plan.json").dumps[0].members.removed.length === 2]);
    c.push(["the changed dump is the contract's", js(D("dump-changed.plan.json")) === js(DUMP)]);
    const pt = JSON.parse(rd(sk("verify/fixtures/prp-patches/s3-dump-view.json")));
    c.push(["the patch is this job's, and sets extendTier only, with values of its form", pt.owner === "s3-dump-view" && pt.set.length > 0 && pt.set.every(x => /^impact\.api\[\d+\]\.extendTier$/.test(x.path) && ["stable-core", "supported-extension", "experimental", "internal", "closed"].includes(x.value))]);
    c.push(["the patch applies to the standard fixtures, onto entries they hold", pt.set.every(x => { const o = JSON.parse(S.patchText(x.file, rd(sk(x.file)), [x])); const i = +/\[(\d+)\]/.exec(x.path)[1]; return o.impact.api[i] && o.impact.api[i].surface && o.impact.api[i].extendTier === x.value; })]);
  });

  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js): out/, the temp root and the stand-in team state, removed at exit unless kept */
  const SCR = require("./scratch.js").open("cases-prp-s3-dump-view");
  /* no live GitHub, no machine cache: the private repositories from the fixture list (system/scripts/privaterefs.js) */
  process.env.DASHBOARDS_VERIFY = "1"; process.env.DASHBOARDS_PRIVATES = process.env.DASHBOARDS_PRIVATES || path.join(__dirname, "fixtures", "private-repositories.json");
  const SKILL = path.resolve(__dirname, ".."), sk = p => path.join(SKILL, ...p.split("/"));
  const args = process.argv.slice(2), i = args.indexOf("--out"), out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out);
  let bad = 0;
  module.exports({ sk, out, targets: [{ name: "templates/work/dashboard.html", path: sk("templates/work/dashboard.html") }] }).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
