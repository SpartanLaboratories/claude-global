// The cases of who reaches a system, on its own Tab of the system and supersystem boards (the display build's c6-view; system/RULES.md §3;
// state.json "consumers", verify/fixtures/prp-contracts/state.consumers.json), run by verify-templates.js (it passes its helpers in), or on its
// own with no browser: node verify/cases-prp-c6-view.js. The slot bodies in both templates, the same script but its first line, the CSS scoped
// to the host and in the neutral inks; the feature probe; and the display run against a stand-in for the page on the fixtures of
// verify/prp/c6-view/: the Tab only where the state records the reach in a system's form, never on the repository state board; four Orbits near
// to far, each party one entry Chip numbered as its line in the list; dashed only for a planned party; a repository the C4 model names drawn on
// the organization's Orbit, dashed, where no find stands for it; each line quoting the relationship or the find and naming where it was read;
// an empty Orbit said, a part not recorded said; the scan's counts with a private repository counted and never named, and its time base; the
// board's one selection and the inspector's entry for a party. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = function casesPrpC6View(X) {
  const SKILL = path.resolve(__dirname, ".."), sk = (X && X.sk) || (p => path.join(SKILL, ...p.split("/")));
  const tpl = name => { const t = ((X && X.targets) || []).find(x => x.name === name); return t ? t.path : sk(name); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const SYS = rd(tpl("templates/state/system.html")), SUP = rd(tpl("templates/state/supersystem.html"));
  const slot = (h, id) => { const b = `/* slot ${id} begin */`, e = `/* slot ${id} end */`, i = h.indexOf(b), j = h.indexOf(e); return i < 0 || j < i ? null : h.slice(i + b.length, j); };
  const block = h => { const a = h.indexOf("/* displays:begin"), b = h.indexOf("/* displays:end */"); return h.slice(a, b + "/* displays:end */".length); };
  /* the template's own time helpers (when(), the viewer's local time with the UTC value kept), so a time is drawn as the board draws it */
  const times = h => ["STAMP_RE", "utcIso", "LOCAL_FMT", "when", "esc"].map(n => (new RegExp(`^const ${n}=.*$`, "m").exec(h) || [""])[0]).join("\n");
  const FX = f => JSON.parse(rd(sk("verify/prp/c6-view/" + f)));
  const copy = x => JSON.parse(JSON.stringify(x));

  /* ---------- a stand-in for the page: the hosts, the inspector, the globals a state board's script defines ---------- */
  function page(kind, state, opts) {
    opts = opts || {};
    const els = {}, mkEl = id => { const e = { id, innerHTML: "", attrs: {}, listeners: {}, parentElement: null, hidden: false,
      getAttribute: k => k in e.attrs ? e.attrs[k] : null, setAttribute: (k, v) => { e.attrs[k] = String(v); }, hasAttribute: k => k in e.attrs, addEventListener: (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); },
      querySelectorAll: () => [], querySelector: () => null, classList: { toggle() {}, contains: () => false }, focus() {} }; els[id] = e; return e; };
    const host = mkEl(kind === "system" ? "slot-s56" : "slot-s66"), ib = mkEl("insp-body");
    const document = { getElementById: id => els[id] || null, querySelectorAll: () => [], querySelector: () => null, createElement: () => mkEl("x") };
    const shown = [];
    const ctx = { document, console: { error() {}, log() {} }, window: {}, STATE: state, inspect: h => shown.push(h) };
    if (kind === "supersystem") ctx.REG = opts.reg || FX("registry.json");
    vm.createContext(ctx);
    const H = kind === "system" ? SYS : SUP;
    vm.runInContext(times(H) + "\n" + block(H) + "\nfunction displayInspected(id,key){}\nfunction displayTabWired(T,btn){}\n" + slot(H, kind === "system" ? "s56" : "s66"), ctx);
    const D = vm.runInContext(`DISPLAYS.find(d=>d.id==="reach")`, ctx);
    return { ctx, D, host, ib, shown, A: D && D.api, run: s => vm.runInContext(s, ctx), drawn: () => (D.draw(host), host.innerHTML) };
  }
  const st = (slug, consumers) => ({ slug, version: null, asIs: { ref: "main", sha: "1a2b3c4", date: "2026-01-15" }, ...(consumers === undefined ? {} : { consumers }) });
  const el = attrs => ({ getAttribute: k => k in attrs ? attrs[k] : null, tagName: "G" });
  const ev = (key, extra) => Object.assign({ target: { closest: () => el({ "data-sel-key": key }) }, preventDefault() {} }, extra || {});
  const BUDGET = FX("reach-budget.json");

  guard("the reach's slots: both templates, one script, the CSS scoped to its host and in the neutral inks, the feature probe", c => {
    const a = slot(SYS, "s56"), b = slot(SUP, "s66"), ca = slot(SYS, "s52"), cb = slot(SUP, "s61");
    c.push(["the script's slots are filled, the same text but the line naming the board's kind and host", !!a && !!b && /\S/.test(a) && a.replace(/const KIND="system", ID="reach", HOST="slot-s56";/, "X") === b.replace(/const KIND="supersystem", ID="reach", HOST="slot-s66";/, "X")]);
    c.push(["the script is one function of its own (nothing it names reaches the other slots' scripts)", /^\s*\/\*[\s\S]*?\*\/\s*\(function\(\)\{\n"use strict";/.test(a) && /\n\}\)\(\);\s*$/.test(a)]);
    const rules = s => s.split("\n").filter(l => /\{/.test(l) && !/^\s*@media|^\s*\/\*|^\s{2,}\S.*\*\/$/.test(l) && /^\s*[^\s@}]/.test(l));
    c.push(["every CSS rule is scoped to its host, or to the inspector's aside", [[ca, "slot-s56"], [cb, "slot-s66"]].every(([s, h]) => rules(s).length > 20 && rules(s).every(l => l.trim().split("{")[0].split(/,(?![^()]*\))/).every(x => x.startsWith("#" + h + " ") || x.startsWith(".inspector ")))), rules(ca).filter(l => !/^\s*(#slot-s56 |\.inspector )/.test(l)).slice(0, 2).join(" | ")]);
    c.push(["the CSS is the same in both but its host, and holds no literal colour (the board's tokens only)", ca.replace(/slot-s56/g, "H") === cb.replace(/slot-s66/g, "H") && !/#[0-9a-f]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/i.test(ca.replace(/#slot-s\d+/g, ""))]);
    c.push(["neutral: no side, system slot or status colour anywhere in its CSS (a system board has no system slots)", !/--server|--client|--wire|--sys-|--good|--warning|--serious|--critical|--ph-/.test(ca)]);
    c.push(["dashed only where planned: every dashed rule is on a planned element", rules(ca).filter(l => /dashed|dasharray/.test(l)).every(l => /\.planned/.test(l.split("{")[0]))]);
    c.push(["every role=button it draws has its tabindex on the same line", a.split("\n").filter(l => /role="button"/.test(l)).every(l => /tabindex/.test(l)) && a.split("\n").some(l => /role="button"/.test(l))]);
    c.push(["its lede is one short line (130 characters at most)", (m => !!m && m[1].length <= 130)(/const LEDE="([^"]*)"/.exec(a))]);
    c.push(["it names no Tab label of its own: the renderer adds the Tab from the labels block (T-7), its host in DISPLAY_TABS", !/TAB_LABELS|⟦T-7⟧/.test(a) && [[SYS, "slot-s56"], [SUP, "slot-s66"]].every(([h, id]) => { const D = JSON.parse(h.match(/^const DISPLAY_TABS=(.*);$/m)[1]); const t = D.find(x => x.key === "T-7"); return !!t && js(t.hosts) === js([id]); })]);
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "reach-display");
    c.push(["the feature probe: the state boards only, each other type with its reason; its step the wave's (wave-S until the join sets the number)", !!f && js(f.types) === js(["system", "supersystem"]) && !!f.notFor["plan-board"] && !!f.notFor["work-board"] && (f.since === "wave-S" || /^\d+$/.test(String(f.since))), js(f && f.since)]);
    const probe = (h, k) => F.probe(h, k).filter(m => m.id === "reach-display");
    c.push(["…passes on both templates", !probe(SYS, "system").length && !probe(SUP, "supersystem").length, js([probe(SYS, "system"), probe(SUP, "supersystem")])]);
    c.push(["…passes a board whose slot stands empty (drawn on an earlier wave's template)", !probe(SYS.replace(slot(SYS, "s56"), "\n"), "system").length && !probe(SUP.replace(slot(SUP, "s66"), "\n"), "supersystem").length]);
    c.push(["…fails a board whose slot holds something else", probe(SYS.replace(slot(SYS, "s56"), "\naddDisplay({id:\"other\",draw(){}});\n"), "system").length === 1]);
    const old = rd(sk("system/examples/webtools-udp/index.html"));
    c.push(["…passes a board drawn before the displays block (it catches up at its next re-render)", !/\/\* displays:begin/.test(old) && !probe(old, "system").length]);
  });

  guard("the Tab only where the state records the reach in a system's form, never on the repository state board", c => {
    c.push(["a system board with the block: something to draw", page("system", BUDGET).D.has() === true]);
    c.push(["no block: nothing to draw, so no Tab", page("system", st("x")).D.has() === false]);
    c.push(["a malformed block (an array, a string, null): no Tab, no error", page("system", st("x", [])).D.has() === false && page("system", st("x", "x")).D.has() === false && page("system", st("x", null)).D.has() === false]);
    const R = JSON.parse(rd(sk("verify/fixtures/prp-contracts/state.consumers.json")));
    c.push(["the repository form (a systems list): no Tab, on either template", page("system", st("x", R.repositoryExample)).D.has() === false && page("supersystem", st("system-alpha", R.repositoryExample)).D.has() === false]);
    c.push(["a supersystem board with the block in a system's form: something to draw", page("supersystem", st("system-alpha", BUDGET.consumers)).D.has() === true]);
    c.push(["the repository state board (its registry entry of kind repo): nothing, whatever the form", page("supersystem", st("webtools", BUDGET.consumers)).D.has() === false]);
    const q = page("system", st("x")); q.D.draw(q.host);
    c.push(["drawn with no block, the host stays empty; no default text in the inspector", q.host.innerHTML === "" && q.D.idle === ""]);
    c.push(["its default text where it draws", /Click a numbered Chip or a line/.test(page("system", BUDGET).D.idle) && /Click a numbered Chip/.test(page("supersystem", st("system-alpha", BUDGET.consumers)).D.idle)]);
    const ex = page("system", st("webtools-http-budget", R.example)); let ok = true; try { ex.D.draw(ex.host); } catch (e) { ok = e.message; }
    c.push(["the contract's example draws without an error, its outside repository on the organization's Orbit", ok === true && /data-sel-key="reach:org:ExampleConsumer"/.test(ex.host.innerHTML) && !/reach:ext:softwareSystem:ExampleConsumer/.test(ex.host.innerHTML), String(ok)]);
  });

  guard("four Orbits near to far, each party one entry Chip numbered as its line in the list", c => {
    const p = page("system", BUDGET), M = p.A.model(), h = p.drawn();
    const want = [[0, "webtools-http-facades", true], [0, "js-commoncheck", false], [1, "webtools-http 1.0.0", false], [2, "ConsumerApp", false], [2, "PlannedClient", true], [2, "QuietLib", true], [3, "Consumer", false], [3, "Upstream API", false]];
    c.push(["the parties near to far, in the block's order, one per system, artifact, repository or outside party", js(M.parties.map(x => [x.orbit, x.name, x.planned])) === js(want), js(M.parties.map(x => [x.orbit, x.name, x.planned]))]);
    c.push(["numbered 1 to n in that order", M.parties.every((x, i) => x.n === i + 1)]);
    c.push(["a system with two relationships into it is one party, both quoted", M.parties[1].rels.length === 2 && /“Compiles it for js”; “Compiles its port for js”/.test(h)]);
    const chips = [...h.matchAll(/<g class="entry-chip( planned)?" data-sel-key="([^"]+)" tabindex="0" role="button" aria-label="(\d+): /g)], lines = [...h.matchAll(/<li class="reach-item( planned)?" data-sel-key="([^"]+)" tabindex="0" role="button" aria-pressed="false"><span class="entry-chip(?: planned)?" aria-hidden="true">(\d+)<\/span>/g)];
    c.push(["one entry Chip per party on the Orbits and one line per party in the list, the same key and number each", chips.length === 8 && lines.length === 8 && chips.every((m, i) => m[2] === lines[i][2] && m[3] === lines[i][3] && m[3] === String(i + 1)), js(chips.map(m => m[2]))]);
    c.push(["dashed (planned) only a planned party: the planned system, the repositories the C4 model names with no use found", js(chips.filter(m => m[1]).map(m => m[2])) === js(["reach:sys:webtools-http-facades", "reach:named:PlannedClient", "reach:named:QuietLib"]) && js(lines.filter(m => m[1]).map(m => m[2])) === js(chips.filter(m => m[1]).map(m => m[2]))]);
    c.push(["four Orbits, their Labels, the system at the centre", (h.match(/<path class="reach-orbit"/g) || []).length === 4 && /<text class="reach-label"[^>]*><tspan[^>]*>systems<\/tspan>/.test(h) && />external<\/tspan>/.test(h) && /<g class="centre-box"><title>webtools-http-budget<\/title>[\s\S]*?>budget<\/text>/.test(h)]);
    c.push(["the list in four parts, near to far, each headed", js([...h.matchAll(/<h3 class="reach-sub">([^<]+)<\/h3>/g)].map(m => m[1])) === js(["systems in this repository", "its published artifact", "the organization", "external"])]);
    c.push(["entry Chips neutral, locality a neutral-ramp Badge: ⌂ repo, ◇ org, ↗ external", /class="badge locality-badge l0">⌂ repo</.test(h) && /class="badge locality-badge l2">◇ org</.test(h) && /class="badge locality-badge l3">↗ external</.test(h) && !/style="--/.test(h)]);
    c.push(["the artifact with its audience, a neutral-ramp Tag (the registry's visibility, a Tag wherever a board draws it), never a Badge", /<span class="visibility-tag v2">◇ internal · org</.test(h) && !/visibility-badge|class="badge visibility/.test(h) && /class="badge state-badge">unreleased</.test(h)]);
    c.push(["…its Tag class carries the type word as a whole part (\"tag\"), in both templates' CSS, and the Legend draws the same Tag", [slot(SYS, "s52"), slot(SUP, "s61")].every(s => /\.visibility-tag\{/.test(s) && !/visibility-badge/.test(s)) && /<span><span class="visibility-tag v2">◇ internal · org<\/span> its artifact's audience/.test(h)]);
    c.push(["the Legend: the centre, the Orbits, a party, dashed planned, the states in words, the locality ramp, the audience", /<div class="legend">/.test(h) && /this system, at the centre/.test(h) && /<span class="planned"><i class="chip-key planned"><\/i>dashed: planned, not built/.test(h) && /locality, near to far: a neutral ramp/.test(h) && /its artifact's audience/.test(h) && /each party's state, in words/.test(h)]);
    const crowd = copy(BUDGET); crowd.consumers.inside = Array.from({ length: 20 }, (_, i) => ({ slug: "sys-" + i, element: "repo.s" + i, status: "built", rel: "Uses" }));
    const q = page("system", crowd), qh = q.drawn(), pts = [...qh.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="15"\/>/g)].map(m => [Number(m[1]), Number(m[2])]);
    const radii = new Set(pts.slice(0, 20).map(([x, y]) => Math.round(Math.hypot(x - 320, y - 318))));
    c.push(["more parties than an Orbit holds stagger on two radii, every Chip inside the drawing", js([...radii].sort()) === js([68, 92]) && pts.every(([x, y]) => x >= 15 && x <= 625 && y >= 15 && y <= 357), js([...radii])]);
  });

  guard("each line quotes the relationship or the find, and names where it was read", c => {
    const p = page("system", BUDGET), h = p.drawn();
    c.push(["a system of the repository: the C4 model's words, the stamp and the element", /“Would acquire a permit in the loader”<\/p><div class="reach-where">read in the C4 model at <code>5f221ce<\/code>: <code>webtools\.http\.facades<\/code>/.test(h)]);
    c.push(["the artifact: its coordinates and version, read in the build files and the registry", /<code>io\.github\.spartanlaboratories:webtools-http<\/code> · 1\.0\.0<\/p><div class="reach-where">read in the build files and the registry at <code>5f221ce<\/code>/.test(h)]);
    c.push(["a repository whose code reaches it: its finds, the class naming a type as its supertype first, with file and line; the rest counted", /<code>LoggingObserver<\/code> extends <code>BudgetObserver<\/code>, overrides <code>onEvent<\/code> <small><code>src\/main\/kotlin\/app\/Fetch\.kt:9<\/code><\/small><br><code>implementation\(&quot;io\.github\.spartanlaboratories:webtools-http:1\.0\.0&quot;\)<\/code> <small>a build file names its artifact · <code>build\.gradle\.kts:12<\/code><\/small><br><small>and 3 more<\/small>/.test(h), (h.match(/LoggingObserver[\s\S]{0,400}/) || [""])[0]]);
    c.push(["…read in that repository at its own commit, its default branch", /read in ConsumerApp at <code>5d6e7f8<\/code>, its default branch/.test(h)]);
    c.push(["a repository the C4 model names: on the organization's Orbit, dashed, \"named in the C4 model\", its words, and what its code shows", /data-sel-key="reach:named:QuietLib"[\s\S]*?class="badge state-badge planned">named in the C4 model<[\s\S]*?“Would wrap the budget”[\s\S]*?no use found in its code at <code>9a8b7c6<\/code>/.test(h) && /data-sel-key="reach:named:PlannedClient"[\s\S]*?its code not read: no checkout here/.test(h)]);
    c.push(["…and where a find stands for it, the repository is the one party found in code, never drawn twice nor on the outer Orbit", (h.match(/data-sel-key="reach:org:ConsumerApp"/g) || []).length === 2 && !/reach:named:ConsumerApp|reach:ext:softwareSystem:ConsumerApp/.test(h)]);
    c.push(["an outside party: the C4 model's words, one party per name, read in the C4 model", /“Builds WindowedCallBudget\(windows\) \{ \}, acquires and settles permits”; “Observes the budget's events”<\/p><div class="reach-where">read in the C4 model at <code>5f221ce<\/code>: a person/.test(h) && /“Its permits pace the calls to it”[\s\S]*?a software system/.test(h)]);
    const i = p.A.inspectKey(p.A.model(), "reach:org:ConsumerApp");
    c.push(["the inspector: every find in its form (a build file, an import with \"*\", an import naming an enclosing package, a supertype with its overrides)", /a build file names its artifact · <code>build\.gradle\.kts:12<\/code>/.test(i) && /<code>import com\.spartanlabs\.webtools\.http\.\*<\/code>/.test(i) && /<code>import com\.spartanlabs\.webtools\.BudgetStore<\/code> <small><code>src\/main\/kotlin\/app\/Old\.kt:5<\/code> · at this stamp the type is declared in <code>com\.spartanlabs\.webtools\.http<\/code>/.test(i) && /<code>LoggingObserver<\/code> extends <code>BudgetObserver<\/code>, overrides <code>onEvent<\/code>/.test(i)]);
    c.push(["…the C4 model's words for it too, and its time base: its own commit and default branch, when it was read, not at this board's stamp", /Named in the C4 model too<\/dt><dd>“Fetches through the call budget”/.test(i) && /ConsumerApp at <code>5d6e7f8<\/code>, its default branch, read <time datetime="2026-11-21T09:30:00Z" title="2026-11-21T09:30:00Z \(UTC\)">[^<]+<\/time>; not at this board's stamp, <code>5f221ce<\/code>/.test(i), i.slice(-400)]);
  });

  guard("an empty Orbit says so; a part the stamp did not record says \"not recorded\"", c => {
    const p = page("system", FX("reach-empty.json")), h = p.drawn();
    c.push(["no party anywhere: each Orbit says so on its arc", ["no system of the repository", "no published artifact", "no repository found", "none named"].every(w => new RegExp(`<text class="none-label"[^>]*>${w}</text>`).test(h)) && !/<g class="entry-chip/.test(h)]);
    c.push(["…and in the list, in words", /<p class="reach-none">No system of this repository has a relationship into it in the C4 model\.<\/p>/.test(h) && /<p class="reach-none">Its module publishes no artifact\.<\/p>/.test(h) && /<p class="reach-none">No repository of the organization reaches it: 1 read, 0 with no checkout here\.<\/p>/.test(h) && /<p class="reach-none">The C4 model names no person or system outside the organization/.test(h)]);
    c.push(["the Legend says what the italic line means", /<i class="none-key">none<\/i>italic, muted: an Orbit with no party, or a part not recorded/.test(h) && !/chip-key/.test(h)]);
    const q = page("system", FX("reach-partial.json")); let ok = true, qh = ""; try { qh = q.drawn(); } catch (e) { ok = e.message; }
    c.push(["parts left out of the block: each Orbit \"not recorded\", drawn without an error", ok === true && (qh.match(/<text class="none-label"[^>]*>not recorded<\/text>/g) || []).length === 4 && /systems in this repository: not recorded\./.test(qh) && /The organization's repositories were not recorded\./.test(qh), String(ok)]);
    c.push(["…the scan's counts too", /The organization's repositories: not recorded\./.test(qh)]);
  });

  guard("the scan: n read, m with no checkout here, a private repository counted and never named, its time base said", c => {
    const p = page("system", BUDGET), M = p.A.model(), h = p.drawn();
    c.push(["n read, m with no checkout here: the public ones by name, the rest counted", p.A.scanText(M) === "4 read (1 not named here), 3 with no checkout here: PlannedClient, 2 not named"]);
    c.push(["the time base: read at each repository's own default branch, when, not at this stamp", /<p class="reach-basis">Read at <code>5f221ce<\/code> from the C4 model and the build files\. The organization's repositories: 4 read \(1 not named here\), 3 with no checkout here: PlannedClient, 2 not named; each read at its own default branch, <time datetime="2026-11-21T09:30:00Z"[^>]*>[^<]+<\/time>, not at this stamp\. No use found in QuietLib, OtherLib\.<\/p>/.test(h), (h.match(/<p class="reach-basis">[\s\S]*?<\/p>/) || [""])[0]]);
    c.push(["no time drawn raw: the stamp of the scan is a <time> with its UTC value as its title", !/>2026-11-21T09:30:00Z</.test(h)]);
    const g = page("supersystem", FX("reach-gitonly.json")), gh = g.drawn();
    c.push(["read from git alone: none read, the ones with no checkout here counted, the public one named", /The organization's repositories: 0 read, 4 with no checkout here: ExampleTools, 3 not named\./.test(gh) && /No repository of the organization was read here: 0 read, 4 with no checkout here: ExampleTools, 3 not named\./.test(gh) && !/<time/.test(gh)]);
    c.push(["a public artifact: its audience at the far end of the ramp, released", /<span class="visibility-tag v3">↗ public</.test(gh) && /class="badge state-badge">released</.test(gh)]);
    const privates = JSON.parse(rd(sk("verify/fixtures/private-repositories.json"))).private.map(x => x.split("/")[1]);
    c.push(["nothing it draws names a private repository of the fixture list", [h, gh, p.A.inspectKey(M, "reach:org:ConsumerApp")].every(x => privates.every(n => !x.includes(n)))]);
  });

  guard("the board's one selection: a Chip or a line chooses the party, the inspector opens its entry", c => {
    const p = page("system", BUDGET); p.D.draw(p.host);
    p.host.listeners.click[0](ev("reach:named:QuietLib"));
    c.push(["a click on a Chip chooses its key for the board, from this display", p.run("SELECTION.key") === "reach:named:QuietLib" && p.run("SELECTION.from") === "reach"]);
    c.push(["…and the inspector shows its entry: its Orbit, its number, its state and locality, the C4 model's words, what its code shows", /THE ORGANIZATION · 6/.test(p.shown[p.shown.length - 1] || "") && /class="badge state-badge planned">named in the C4 model<\/span> <span class="badge locality-badge l2">◇ org<\/span>/.test(p.shown[p.shown.length - 1] || "") && /In its code<\/dt><dd>no use found in its code at <code>9a8b7c6<\/code>/.test(p.shown[p.shown.length - 1] || "")]);
    p.host.listeners.keydown[0](ev("reach:artifact", { key: "Enter" }));
    c.push(["Enter on a line chooses it too", p.run("SELECTION.key") === "reach:artifact" && /ITS PUBLISHED ARTIFACT · 3/.test(p.shown[p.shown.length - 1] || "") && /Its audience<\/dt><dd><span class="visibility-tag v2">◇ internal · org<\/span> consumed only by other repositories of this organization/.test(p.shown[p.shown.length - 1] || "")]);
    const n = p.shown.length; p.host.listeners.keydown[0](ev("reach:artifact", { key: "a" }));
    c.push(["another key does nothing", p.shown.length === n]);
    p.D.draw(p.host);
    c.push(["the selection is kept across a redraw, and its entry opened again", p.run("SELECTION.key") === "reach:artifact" && p.run("reselect()") === true && /ITS PUBLISHED ARTIFACT/.test(p.shown[p.shown.length - 1] || "")]);
    c.push(["a list of keys chosen elsewhere: the entry of its first party", /SYSTEMS IN THIS REPOSITORY · 1/.test(p.D.inspect(["t:Other", "reach:sys:webtools-http-facades"]))]);
    c.push(["an unknown key: nothing, so the inspector keeps what it shows", p.D.inspect("reach:none") === "" && p.D.inspect("t:BudgetStore") === ""]);
    const sy = p.A.inspectKey(p.A.model(), "reach:sys:js-commoncheck"), ex = p.A.inspectKey(p.A.model(), "reach:ext:person:Consumer");
    c.push(["a system's entry: each relationship with its element and state, its registry slug, read in the C4 model", /<li>“Compiles it for js” <small>from <code>webtools\.gradleBuild\.httpCheck<\/code>, built<\/small><\/li>/.test(sy) && /In the registry<\/dt><dd><code>js-commoncheck<\/code>/.test(sy) && /Read from<\/dt><dd>the C4 model at <code>5f221ce<\/code>/.test(sy)]);
    c.push(["an outside party's entry: who it is, its words", /a person outside the organization/.test(ex) && /“Observes the budget's events”/.test(ex) && /EXTERNAL · 7/.test(ex)]);
    c.push(["api.key(kind, name): the key its Chip and line carry, null for anything else", p.A.key("repository", "ConsumerApp") === "reach:org:ConsumerApp" && p.A.key("repository", "QuietLib") === "reach:named:QuietLib" && p.A.key("artifact") === "reach:artifact" && p.A.key("system", "js-commoncheck") === "reach:sys:js-commoncheck" && p.A.key("external", "Upstream API") === "reach:ext:softwareSystem:Upstream API" && p.A.key("type", "X") === null && p.A.key("repository", "Nobody") === null]);
    const s = page("supersystem", st("system-alpha", BUDGET.consumers)); s.D.draw(s.host); s.host.listeners.click[0](ev("reach:org:ConsumerApp"));
    c.push(["the same on a supersystem board", s.run("SELECTION.key") === "reach:org:ConsumerApp" && /THE ORGANIZATION · 4/.test(s.shown[s.shown.length - 1] || "")]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
