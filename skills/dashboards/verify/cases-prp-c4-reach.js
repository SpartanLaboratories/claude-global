// The cases of what waits on an issue, by distance (the display build's c4-reach; plan/RULES.md §2 "Landing Order", §5, §10), common to both of its
// waves, run by verify-templates.js (it passes its helpers in), or on its own with no browser: node verify/cases-prp-c4-reach.js.
// 1. The shared part (waits:begin … waits:end in the script, waits-css:begin … waits-css:end in the styles) is in the issue board template and the
//    same text in every template that holds it (the work boards' once wave B is joined).
// 2. The distances, on invented waits: each issue on the step of its longest chain of waits from the centre, never its fewest (an issue that waits
//    on the centre directly and through two others stands three out); the issue it waits through; its chain back to the centre; the count and the
//    longest chain; waits naming no node or the node itself left out; a loop in the waits stopped and said; a centre no node is reaches nothing.
// 3. The geometry: one half circle at 190 for one step, the innermost at 80 and the outermost at 300 or more; no two numbered circles overlapping,
//    nor any on the centre, from 1 to 60 on one half circle (two radii past what one holds, smaller where even two are crowded) and with three
//    and seven steps crowded; every one inside the drawing.
// 4. The drawing: a half circle and its number per step, a Button per issue (a Tab stop, its words), the centre; the chain of the one chosen as a
//    line through each step back to the centre; its Legend exactly what was drawn; text escaped.
// 5. The feature probes: on the issue board template (waits-landing-order) and, once joined, the work boards' (waits-ranked-tab); each passing a
//    board drawn before (drawnBefore(): no displays block, or not the hook it draws through; the work boards' also a board drawn on wave A's
//    template, its slots empty) and failing, naming what is missing, where its part is gone (waits-landing-order with this job's slots emptied;
//    waits-ranked-tab with its slot filled but its display's call or its styles taken out), dated by its wave (PRP_SINCE) and naming the types
//    it does not fit.
// Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

const CORE_RE = /\/\* waits:begin\.[\s\S]*?\/\* waits:end \*\//, CSS_RE = /\/\* waits-css:begin\.[\s\S]*?\/\* waits-css:end \*\//;
/* the shared part of a template, run on its own: waitsKit()'s functions */
function kitOf(html) { const m = CORE_RE.exec(String(html).replace(/\r\n/g, "\n")); if (!m) return null; return vm.runInNewContext(m[0] + "\nwaitsKit();", {}); }
/* no two circles overlapping: [[a, b, distance, needed]] */
function overlaps(L) { const ps = [...L.pos.entries()], out = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const [a, p] = ps[i], [b, q] = ps[j], d = Math.hypot(p.x - q.x, p.y - q.y); if (d + 0.01 < p.rc + q.rc) out.push([a, b, Math.round(d * 10) / 10, p.rc + q.rc]); }
  return out; }
const inside = L => [...L.pos.values()].every(p => p.x - p.rc >= 0 && p.x + p.rc <= L.W && p.y - p.rc >= 0 && p.y + p.rc <= L.H);
/* a centre "c" with n issues waiting on it directly, and steps more behind the first */
const fan = (n, steps) => { const nodes = [{ key: "c", order: 0, deps: [] }]; for (let i = 1; i <= n; i++) nodes.push({ key: "a" + i, order: i, deps: ["c"] }); let prev = "a1"; for (let s = 1; s <= (steps || 0); s++) { nodes.push({ key: "t" + s, order: 1000 + s, deps: [prev] }); prev = "t" + s; } return nodes; };

module.exports = function casesPrpC4Reach(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = X.sk || (p => path.join(SKILL, ...p.split("/")));
  const tp = name => ((X.targets || []).find(t => t.name === name) || {}).path || sk(name);
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const T = { plan: "templates/work/dashboard.html", work: "templates/work/board.html", org: "templates/work/org-board.html" };
  const H = Object.fromEntries(Object.entries(T).map(([k, f]) => [k, rd(tp(f))]));

  guard("c4-reach: the shared part, the same text in every template that holds it", c => {
    const core = CORE_RE.exec(H.plan), css = CSS_RE.exec(H.plan);
    c.push(["the issue board template holds the shared script and styles", !!core && !!css]);
    ["work", "org"].forEach(k => { const a = CORE_RE.exec(H[k]), b = CSS_RE.exec(H[k]);
      c.push([`${T[k]}: where it holds them (wave B), the same text as the issue board template's`, (!a || (core && a[0] === core[0])) && (!b || (css && b[0] === css[0])) && !!a === !!b, a ? "held" : "not held (wave A)"]); });
    c.push(["each template holds it once", Object.values(H).every(h => (h.match(/\/\* waits:begin\./g) || []).length <= 1 && (h.match(/\/\* waits-css:begin\./g) || []).length <= 1)]);
  });

  guard("c4-reach: the distances, by the longest chain of waits", c => {
    const W = kitOf(H.plan);
    /* b waits on c directly and on a, which waits on c; d waits on b and on c; e waits on d */
    const G = W.graph([{ key: "c", order: 0 }, { key: "a", order: 1, deps: ["c"] }, { key: "b", order: 2, deps: ["c", "a"] }, { key: "d", order: 3, deps: ["b", "c"] }, { key: "e", order: 4, deps: ["d", "zz", "e"] }, { key: "x", order: 5, deps: [] }]);
    const R = W.reach(G, "c"), D = Object.fromEntries([...R.dist]);
    c.push(["each on the step of its longest chain of waits from the centre, never its fewest (b 2, d 3, e 4)", js(D) === js({ c: 0, a: 1, b: 2, d: 3, e: 4 }), js(D)]);
    c.push(["the issue it waits through, on that chain", R.via.get("b") === "a" && R.via.get("d") === "b" && R.via.get("e") === "d" && R.via.get("a") === "c", js([...R.via])]);
    c.push(["its chain back to the centre, itself first", js(W.chain(R, "e")) === js(["e", "d", "b", "a", "c"]) && js(W.chain(R, "c")) === js(["c"]) && js(W.chain(R, "x")) === "[]", js(W.chain(R, "e"))]);
    c.push(["how many wait on it, the longest chain, and how many on each step", R.n === 4 && R.K === 4 && js(R.per) === js([1, 1, 1, 1]) && !R.loop, js([R.n, R.K, R.per])]);
    c.push(["a wait naming no node, or the node itself, is left out; a node nothing ties to the centre is not reached", !R.dist.has("x") && !R.dist.has("zz") && js(G.up.get("e") || []) === "[]"]);
    const R2 = W.reach(G, "b"); c.push(["from another centre, only what waits on it", js(Object.fromEntries([...R2.dist])) === js({ b: 0, d: 1, e: 2 }), js([...R2.dist])]);
    const Lp = W.graph([{ key: "c" }, { key: "p", deps: ["c", "q"] }, { key: "q", deps: ["p"] }]), RL = W.reach(Lp, "c");
    c.push(["a loop in the recorded waits ends, and is said", RL.loop === true && RL.dist.has("p") && RL.dist.has("q"), js([RL.loop, [...RL.dist]])]);
    const R0 = W.reach(G, "nobody"); c.push(["a centre that is no node reaches nothing", R0.n === 0 && R0.K === 0 && R0.dist.size === 0]);
    const Gk = W.graph([{ key: "2" }, { key: "3", deps: ["2"] }, { key: "4", deps: ["3"] }, { key: "5", deps: ["4"] }, { key: "16", deps: ["2", "5"] }]), Rk = W.reach(Gk, "2");
    c.push(["a release that waits on the centre directly and at the end of its chain stands at the end (the reason the longest chain was taken)", Rk.dist.get("16") === 4, js([...Rk.dist])]);
  });

  guard("c4-reach: the geometry, the party Orbit's, crowding staggered on two radii", c => {
    const W = kitOf(H.plan);
    const one = W.layout(W.graph(fan(3)), W.reach(W.graph(fan(3)), "c"));
    c.push(["one step: its half circle at 190, the drawing 300 out at least, the centre at its middle", one.rad[1] === 190 && one.W >= 2 * 300 && one.cx === one.W / 2, js([one.rad, one.W, one.H])]);
    const deep = W.reach(W.graph(fan(2, 3)), "c"), Ld = W.layout(W.graph(fan(2, 3)), deep);
    c.push(["several steps: the innermost at 80, the outermost at 300, evenly between", Ld.rad[1] === 80 && Math.round(Ld.rad[deep.K]) === 300 && deep.K === 4, js(Ld.rad)]);
    const bad = [];
    for (let n = 1; n <= 60; n++) { const G = W.graph(fan(n)), R = W.reach(G, "c"), L = W.layout(G, R), o = overlaps(L); if (o.length || !inside(L)) bad.push([n, o.slice(0, 2), inside(L)]); }
    c.push(["from 1 to 60 on one half circle: no two overlapping, none on the centre, all inside the drawing", !bad.length, js(bad.slice(0, 3))]);
    const G9 = W.graph(fan(20)), L9 = W.layout(G9, W.reach(G9, "c"));
    c.push(["more than fit on one: two radii, alternately (14 either side)", L9.two[1] === true && [...L9.pos.values()].filter(p => p.k === 1).some(p => Math.round(Math.hypot(p.x - L9.cx, p.y - L9.cy)) === 204), js(L9.two)]);
    /* crowded steps: many on the first step, many behind each */
    const crowd = (perStep, steps) => { const nodes = [{ key: "c", order: 0 }]; let prev = ["c"]; for (let s = 1; s <= steps; s++) { const now = []; for (let i = 0; i < perStep[s - 1]; i++) { const k = `s${s}n${i}`; nodes.push({ key: k, order: s * 100 + i, deps: [prev[i % prev.length]] }); now.push(k); } prev = now; } return nodes; };
    [[[12, 18, 24], 3], [[9, 9, 9, 9, 9, 9, 9], 7], [[30, 2, 30], 3], [[4, 40], 2]].forEach(([per, steps]) => { const G = W.graph(crowd(per, steps)), R = W.reach(G, "c"), L = W.layout(G, R), o = overlaps(L);
      c.push([`${steps} steps holding ${per.join(", ")}: no two overlapping, all inside the drawing`, !o.length && inside(L) && R.K === steps, js([o.slice(0, 2), L.rad.map(Math.round), L.W])]); });
    const G2 = W.graph([{ key: "c" }, { key: "p", order: 1, deps: ["c"] }, { key: "q", order: 2, deps: ["c"] }, { key: "pp", order: 3, deps: ["q"] }, { key: "qq", order: 4, deps: ["p"] }]), L2 = W.layout(G2, W.reach(G2, "c"));
    c.push(["a step's issues in the order of the issue each waits through, left to right", L2.pos.get("qq").x < L2.pos.get("pp").x, js([L2.pos.get("qq").x, L2.pos.get("pp").x])]);
  });

  guard("c4-reach: the drawing, its list and its Legend", c => {
    const W = kitOf(H.plan);
    const G = W.graph([{ key: "c", order: 0 }, { key: "a", order: 1, deps: ["c"] }, { key: "b", order: 2, deps: ["a"] }, { key: "<x>", order: 3, deps: ["c"] }]), R = W.reach(G, "c"), L = W.layout(G, R);
    const o = (pick) => ({ label: k => k === "c" ? "#1" : `#${k}`, cls: k => k === "a" ? "st-landed" : "st-pending", state: k => k === "a" ? "landed" : "not started", name: k => `<b>${W.E(k)}</b>`, centre: "#1", pick, sel: k => "r#" + k, title: "What waits on #1", aria: (k, s) => `${k}, ${s} from #1` });
    const s0 = W.svg(G, R, L, o(null)), s1 = W.svg(G, R, L, o("b"));
    c.push(["a half circle and its number per step", (s0.match(/class="wait-orbit"/g) || []).length === 2 && /class="wait-orbit-label"[^>]*>1</.test(s0) && /class="wait-orbit-label"[^>]*>2</.test(s0)]);
    c.push(["a Button per issue: a Tab stop, its words, its selection key; the centre once", (s0.match(/<g class="wait-chip[^"]*" data-wait="[^"]*" data-sel-key="r#[^"]*" role="button" tabindex="0" aria-label="[^"]+">/g) || []).length === 3 && (s0.match(/class="wait-centre"/g) || []).length === 1, (s0.match(/<g class="wait-chip[^>]*>/g) || []).join(" ")]);
    c.push(["text escaped in the drawing", s0.includes('data-wait="&lt;x&gt;"') && !s0.includes("<x>")]);
    const pts = (/<polyline class="wait-path" points="([^"]*)"/.exec(s1) || [, ""])[1].split(" ").filter(Boolean);
    c.push(["the one chosen: its chain drawn back to the centre, a point per step, itself marked, the others on it marked", pts.length === 3 && /<g class="wait-chip st-pending picked" data-wait="b"/.test(s1) && /<g class="wait-chip st-landed on" data-wait="a"/.test(s1) && !/wait-path/.test(s0.replace('class="wait-paths"', "")), js(pts)]);
    const l0 = W.list(G, R, o(null));
    c.push(["the list: nearest first, each with its state in words and how it waits on the centre", /data-wait="a"[\s\S]*data-wait="&lt;x&gt;"[\s\S]*data-wait="b"/.test(l0) && /waits on #1 directly/.test(l0) && /2 waits from #1 · via #a/.test(l0) && /<span class="wait-state">landed<\/span>/.test(l0)]);
    const words = { "st-landed": "landed", "st-work": "at work", "st-pending": "not started" }, k0 = W.legend(G, R, L, o(null), words), k1 = W.legend(G, R, L, o("b"), words);
    c.push(["the Legend: the centre, the half circles, only the states drawn; the chain only when one is chosen", /at the centre/.test(k0) && /a half circle round it/.test(k0) && /landed/.test(k0) && /not started/.test(k0) && !/at work/.test(k0) && !/its chain of waits/.test(k0) && /its chain of waits/.test(k1)]);
    const Gc = W.graph(fan(20)), Rc = W.reach(Gc, "c"), Lc = W.layout(Gc, Rc), oc = Object.assign(o(null), { label: k => k });
    c.push(["…two radii named only where drawn; another repository's letters named only where drawn", /two radii/.test(W.legend(Gc, Rc, Lc, oc, words)) && !/two radii/.test(k0) && !/XX#n/.test(k0) && /XX#n/.test(W.legend(G, R, L, Object.assign(o(null), { label: k => k === "a" ? "OK#5" : "#" + k }), words))]);
  });

  guard("c4-reach: the feature probes", c => {
    const F = require(sk("system/scripts/features.js")), S = require(sk("verify/slots.js"));
    const fa = F.FEATURES.find(f => f.id === "waits-landing-order"), fb = F.FEATURES.find(f => f.id === "waits-ranked-tab");
    const empty = (h, ids) => S.withBodies(h, new Map(ids.map(i => [i, "\n"])));
    c.push(["waits-landing-order: on the issue board template it passes; with this job's slots emptied it fails, naming what is missing", !!fa && fa.test(H.plan, "plan-board") === true && typeof fa.test(empty(H.plan, ["s04", "s16"]), "plan-board") === "string", fa ? String(fa.test(empty(H.plan, ["s04", "s16"]), "plan-board")) : "no probe"]);
    /* a board drawn before (plan §5, features.js drawnBefore()): passes until its next re-render */
    const noBlock = h => h.replace(/\/\* displays:begin/g, "/* displays-gone");
    c.push(["…a board drawn before the displays block, or before the chain-card hook, passes until its next re-render", !!fa && fa.test("<html><body></body></html>", "plan-board") === true && fa.test(noBlock(empty(H.plan, ["s04", "s16"])), "plan-board") === true && fa.test(empty(H.plan, ["s04", "s16"]).replace(/hook\("chain-card"/g, "x("), "plan-board") === true]);
    c.push(["…dated by its wave (PRP_SINCE.A until the join sets the number), for a plan-board, each other type with its reason", !!fa && /^(\d+|wave-A)$/.test(String(fa.since)) && js(fa.types) === js(["plan-board"]) && F.TYPES.every(t => fa.types.includes(t) || (fa.notFor || {})[t]), String(fa && fa.since)]);
    if (fb) {
      c.push(["waits-ranked-tab: on both work board templates it passes", ["work", "org"].every(k => fb.test(H[k], k === "org" ? "org-work-board" : "work-board") === true)]);
      c.push(["…a work board drawn on wave A's template (the displays block, this job's slots empty) passes until its next regeneration", fb.test(empty(H.work, ["s27", "s35"]), "work-board") === true && fb.test(empty(H.org, ["s41", "s48"]), "org-work-board") === true]);
      const noCall = (h, s) => h.split(`addDisplay({id:ID,host:"slot-${s}",has:`).join(`gone({id:ID,host:"slot-${s}",has:`);
      const miss = [noCall(H.work, "s35"), empty(H.work, ["s27"])].map(h => fb.test(h, "work-board")).concat([noCall(H.org, "s48"), empty(H.org, ["s41"])].map(h => fb.test(h, "org-work-board")));
      c.push(["…its slot filled without the Tab (its display's addDisplay call, or its styles, taken out): it fails on both work boards, naming what is missing", miss.every(r => typeof r === "string" && /no Tab of the open issues/.test(r)), js(miss)]);
      c.push(["…a work board drawn before the displays block passes until its next regeneration", fb.test(noBlock(empty(H.work, ["s27", "s35"])), "work-board") === true && fb.test(noBlock(empty(H.org, ["s41", "s48"])), "org-work-board") === true]);
      c.push(["…dated by its wave (PRP_SINCE.B until the join sets the number), for the work boards, each other type with its reason", /^(\d+|wave-B)$/.test(String(fb.since)) && fb.types.includes("work-board") && fb.types.includes("org-work-board") && F.TYPES.every(t => fb.types.includes(t) || (fb.notFor || {})[t]), String(fb.since)]);
    } else c.push(["waits-ranked-tab: not in this tree (wave A): the work board templates hold no part of it", !CORE_RE.test(H.work) && !CORE_RE.test(H.org)]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}
